/**
 * Milestone 2: Bench runs the studio loop the theme describes in
 * `composer design -- --roll`'s output, step by step, with the theme's own
 * commands for every step that is the theme's, and an agent process per
 * folder for every step that is drawing or judging.
 *
 *   roll → (refs) → draw t1..t4 + control → render → critic → render → refine ×N → render
 *
 * Rules from the spec (§4.D):
 *  - each agent has its role's timeout; one that fails or times out is
 *    simply missing at render, and the run goes on;
 *  - the critic runs only when at least two candidates passed measurement;
 *  - a verdict.json that fails the check is retried once with the error;
 *    a second failure leaves the run unjudged for a manual pick;
 *  - retry re-draws only the ids asked for and keeps everyone else.
 *
 * Every job holds studio.lock for its studio and one job per studio runs
 * at a time. State is only ever on disk; a crash loses at most the step
 * that was running.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { StudioRecord } from '../shared/types.js';
import { ContractError, checkVerdict, parseStudio } from './contract.js';
import { acquireLock } from './bridge/lock.js';
import type { ThemeCli } from './bridge/theme-cli.js';
import type { AgentConfig } from './runners/cli-adapter.js';
import { runAgent } from './runners/cli-adapter.js';
import { TIMEOUTS, type AgentJob, type Role } from './runners/types.js';
import type { EventBus } from './stream.js';

export class BusyError extends Error {}
export class InputError extends Error {}

/**
 * One object from an open collection, as the theme's `--refs` reads it
 * (0.12.0). Never a URL: the theme refuses a reference that names a web page.
 */
export interface Reference {
	id: string;
	source: 'met' | 'artic' | 'cleveland';
	object: string;
	attribute: 'colour' | 'type' | 'density' | 'composition' | 'motif' | 'texture';
	reason: string;
	query: string;
	rank: number;
}

const SOURCES = [ 'met', 'artic', 'cleveland' ];
const ATTRIBUTES = [ 'colour', 'type', 'density', 'composition', 'motif', 'texture' ];

export interface RollInput {
	brief: string;
	seed?: number;
	references?: Reference[];
	run?: boolean;
	refine?: number;
}

export interface OrchestratorDeps {
	target: string;
	theme: ThemeCli;
	agent: AgentConfig | null;
	bus: EventBus;
	env: NodeJS.ProcessEnv;
	/** Where new studios go. Default os.tmpdir(), as the theme does. */
	studioParent?: string;
	/** For tests: run an agent job without a real CLI. */
	runAgentJob?: ( job: AgentJob ) => Promise<{ ok: boolean; error?: string }>;
}

const DRAW_PROMPT = 'Read PROMPT.md and do what it says.';
const REFINE_PROMPT = 'Read REFINE.md and do what it says.';

export class Orchestrator {
	private running = new Map<number, string>();

	constructor( private deps: OrchestratorDeps ) {}

	status(): Record<number, string> {
		return Object.fromEntries( this.running );
	}

	private step( seed: number, step: string, command?: string ) {
		this.running.set( seed, step );
		this.deps.bus.emit( { type: 'step', data: { seed, step, command } } );
	}

	private log( seed: number, source: string, line: string ) {
		this.deps.bus.emit( { type: 'log', data: `[${ seed } ${ source }] ${ line }` } );
	}

	private read( dir: string ): StudioRecord {
		return parseStudio( JSON.parse( fs.readFileSync( path.join( dir, 'studio.json' ), 'utf8' ) ), path.join( dir, 'studio.json' ) );
	}

	/** Run fn as the one job on this studio, holding its lock, reporting how it ended. */
	private job( seed: number, dir: string, name: string, fn: () => Promise<string> ): void {
		if ( this.running.has( seed ) ) {
			throw new BusyError( `Seed ${ seed } is already running: ${ this.running.get( seed ) }.` );
		}
		const release = acquireLock( dir );
		this.running.set( seed, name );
		this.deps.bus.emit( { type: 'job', data: { seed, running: true, name } } );
		void fn()
			.then(
				( summary ) => this.log( seed, 'bench', summary ),
				( error: Error ) => this.log( seed, 'bench', `Stopped: ${ error.message }` )
			)
			.finally( () => {
				release();
				this.running.delete( seed );
				this.deps.bus.emit( { type: 'job', data: { seed, running: false, name } } );
				this.deps.bus.emit( { type: 'sessions', data: { seed } } );
			} );
	}

	private async agent( seed: number, role: Role, cwd: string, label: string, prompt: string ): Promise<boolean> {
		const job: AgentJob = { role, cwd, prompt, label, timeoutMs: TIMEOUTS[ role ] };
		if ( this.deps.runAgentJob ) {
			const r = await this.deps.runAgentJob( job );
			this.log( seed, label, r.ok ? 'done' : `failed: ${ r.error }` );
			return r.ok;
		}
		if ( ! this.deps.agent ) {
			throw new InputError( 'No agent CLI. Install claude or codex, or start Bench with DESIGN_AGENT set.' );
		}
		const result = await runAgent( this.deps.agent, job, this.deps.env, this.deps.target, ( line ) => this.log( seed, label, line ) );
		this.log( seed, label, result.ok ? `done in ${ Math.round( result.durationMs / 1000 ) }s` : `failed: ${ result.error }` );
		return result.ok;
	}

	private async theme( seed: number, label: string, command: string, run: () => Promise<{ ok: boolean; error?: string; code: number | null; stderr: string }> ): Promise<void> {
		this.step( seed, label, command );
		const result = await run();
		if ( ! result.ok ) {
			throw new Error( `${ command } ${ result.error ?? `exited with ${ result.code }` }${ result.stderr ? `: ${ result.stderr.trim().split( '\n' ).slice( -3 ).join( ' / ' ) }` : '' }` );
		}
	}

	private async render( seed: number, dir: string ): Promise<StudioRecord> {
		await this.theme( seed, 'Taking screenshots and checking each design', this.deps.theme.describe( 'render', dir ), () => this.deps.theme.render( dir ) );
		return this.read( dir );
	}

	private async draw( seed: number, dir: string, ids: string[] ): Promise<void> {
		this.step( seed, ids.length === 1 ? `Claude is drawing design ${ ids[ 0 ]!.replace( 't', '' ) }` : `Claude is drawing ${ ids.length } designs at once`, `${ this.deps.agent?.display ?? 'agent' } "${ DRAW_PROMPT }"  (one process per folder)` );
		await Promise.all( ids.map( ( id ) => this.agent( seed, id === 'control' ? 'control' : 'designer', path.join( dir, id ), id, DRAW_PROMPT ) ) );
	}

	/** Critic, with one retry on a verdict that fails the check. Returns whether a valid verdict exists. */
	private async critic( seed: number, dir: string, record: StudioRecord ): Promise<boolean> {
		const folder = path.join( dir, 'critic' );
		const file = path.join( folder, 'verdict.json' );
		const ids = record.candidates.map( ( c ) => c.id );
		fs.rmSync( file, { force: true } );
		let prompt = DRAW_PROMPT;
		for ( let attempt = 1; attempt <= 2; attempt++ ) {
			this.step( seed, attempt === 1 ? 'A critic is comparing the designs' : 'The critic is trying again (its first answer was malformed)', `${ this.deps.agent?.display ?? 'agent' } "${ prompt.slice( 0, 60 ) }…"  (in critic/)` );
			await this.agent( seed, 'critic', folder, 'critic', prompt );
			try {
				checkVerdict( JSON.parse( fs.readFileSync( file, 'utf8' ) ), ids );
				return true;
			} catch ( error ) {
				const why = error instanceof ContractError ? error.message : fs.existsSync( file ) ? 'verdict.json is not valid JSON' : 'no verdict.json was written';
				this.log( seed, 'critic', `verdict rejected: ${ why }` );
				prompt = `${ DRAW_PROMPT } Your verdict.json was rejected: ${ why }. Write it again, exactly in the shape PROMPT.md gives.`;
			}
		}
		if ( fs.existsSync( file ) ) {
			fs.renameSync( file, path.join( folder, 'verdict.rejected.json' ) );
		}
		this.log( seed, 'critic', 'Unjudged (manual pick): the critic gave no valid verdict twice.' );
		return false;
	}

	private passing( record: StudioRecord ): string[] {
		return record.candidates.filter( ( c ) => ! c.control && c.measured?.result === 'pass' ).map( ( c ) => c.id );
	}

	/** render → critic if ≥2 pass → render → refine rounds. */
	private async judgeAndRefine( seed: number, dir: string, refine: number ): Promise<string> {
		let record = await this.render( seed, dir );
		const passing = this.passing( record );
		if ( passing.length < 2 ) {
			return `${ passing.length } candidate(s) passed measurement, fewer than two, so the critic did not run. Use Retry failed only.`;
		}
		const judged = await this.critic( seed, dir, record );
		record = await this.render( seed, dir );
		if ( ! judged ) {
			return 'Rendered. The critic gave no valid verdict: pick by hand.';
		}
		const survivors = ( record.critic?.picked ?? [] ).filter( ( id ) => passing.includes( id ) );
		for ( let round = 1; round <= refine && survivors.length; round++ ) {
			this.step( seed, `Polishing the best ${ survivors.length === 1 ? 'design' : 'two' } (round ${ round } of ${ refine })`, `${ this.deps.agent?.display ?? 'agent' } "${ REFINE_PROMPT }"` );
			await Promise.all( survivors.map( ( id ) => this.agent( seed, 'refine', path.join( dir, id ), `${ id } refine ${ round }`, REFINE_PROMPT ) ) );
			record = await this.render( seed, dir );
		}
		return `Done. Critic picked ${ survivors.join( ' and ' ) || 'none' }.${ survivors.length < 2 ? ' Fewer than two: roll another round.' : '' }`;
	}

	/** Roll a new studio with the theme. Resolves once the folder exists; the run, if asked, goes on in the background. */
	async roll( input: RollInput ): Promise<{ seed: number; dir: string }> {
		const brief = ( input.brief ?? '' ).trim();
		if ( brief.length < 20 || brief.length > 20_000 ) {
			throw new InputError( 'The brief must be 20 to 20,000 characters: the real name, headline and facts.' );
		}
		const seed = input.seed ?? Math.floor( Math.random() * 999_999 ) + 1;
		if ( ! Number.isInteger( seed ) || seed < 1 || seed > 999_999_999 ) {
			throw new InputError( 'Seed must be a whole number from 1 to 999999999.' );
		}
		const refs = input.references ?? [];
		if ( refs.length > 10 || refs.some( ( r ) => ! /^r\d{1,2}$/.test( r.id ) || ! SOURCES.includes( r.source ) || ! /^[A-Za-z0-9._-]{1,40}$/.test( r.object ) || ! ATTRIBUTES.includes( r.attribute ) || ! Number.isInteger( r.rank ) || r.rank < 1 || [ r.reason, r.query ].some( ( s ) => typeof s !== 'string' || ! s.trim() || s.length > 500 ) || 'url' in r ) ) {
			throw new InputError( `References: at most ten objects from open collections, each with an id (r1..r10), a source (${ SOURCES.join( ', ' ) }), an object id, one attribute (${ ATTRIBUTES.join( ', ' ) }), a reason and the search and rank it was found at. Never a web page.` );
		}
		const refine = input.refine ?? 1;
		if ( ! [ 0, 1, 2 ].includes( refine ) ) {
			throw new InputError( 'Refine rounds must be 0, 1 or 2.' );
		}
		if ( input.run !== false && ! this.deps.agent && ! this.deps.runAgentJob ) {
			throw new InputError( 'No agent CLI to draw with. Install claude or codex, or start Bench with DESIGN_AGENT set, or roll without running.' );
		}
		const parent = this.deps.studioParent ?? os.tmpdir();
		const dir = path.join( fs.realpathSync( parent ), `design-studio-${ seed }` );
		try {
			fs.lstatSync( dir );
			throw new BusyError( `${ dir } already exists. Resume it, or roll with another seed.` );
		} catch ( error ) {
			if ( ( error as NodeJS.ErrnoException ).code !== 'ENOENT' ) {
				throw error;
			}
		}
		let rolled = '';
		const scratch = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-brief-' ) );
		const briefFile = path.join( scratch, 'site.md' );
		fs.writeFileSync( briefFile, brief + '\n' );
		try {
			this.step( seed, 'Setting up four random starting points', this.deps.theme.describe( 'roll', dir, `--seed=${ seed }` ) );
			const result = await this.deps.theme.roll( { brief: briefFile, seed, studio: dir, designAgent: input.run === false ? '' : this.deps.agent?.display ?? '' } );
			if ( ! result.ok ) {
				throw new InputError( `Roll failed: ${ ( result.stderr || result.stdout || result.error || '' ).trim().split( '\n' ).slice( -3 ).join( ' / ' ) }` );
			}
			rolled = result.stdout;
		} finally {
			this.running.delete( seed );
			fs.rmSync( scratch, { recursive: true, force: true } );
		}
		const stat = fs.lstatSync( dir );
		if ( ! stat.isDirectory() || stat.isSymbolicLink() ) {
			throw new InputError( `${ dir } is not a plain folder after the roll.` );
		}
		this.read( dir );
		this.writeSteps( dir, rolled, 'First round' );
		if ( refs.length ) {
			fs.writeFileSync( path.join( dir, 'refs.json' ), JSON.stringify( refs, null, '\t' ) + '\n' );
		}
		if ( input.run !== false ) {
			this.job( seed, dir, 'Run', async () => {
				if ( refs.length ) {
					await this.theme( seed, 'Fetching your references from open collections (rights checked)', this.deps.theme.describe( 'refs', dir ), () => this.deps.theme.refs( dir ) );
				}
				const record = this.read( dir );
				await this.draw( seed, dir, record.candidates.map( ( c ) => c.id ) );
				return this.judgeAndRefine( seed, dir, refine );
			} );
		}
		this.deps.bus.emit( { type: 'sessions', data: { seed } } );
		return { seed, dir };
	}

	/**
	 * The theme prints what to do next after --roll and --more. Bench keeps
	 * it in the studio as STEPS.md, so the agent in the developer's editor
	 * can be told "read STEPS.md" and gets the theme's own words.
	 */
	private writeSteps( dir: string, printed: string, round: string ): void {
		const file = path.join( dir, 'STEPS.md' );
		const head = fs.existsSync( file ) ? fs.readFileSync( file, 'utf8' ) + '\n' : `# Design run steps\n\nWritten by blockstudio-theme; kept here by Blockstudio Bench, which shows this folder live.\nRun every command from the theme folder: ${ this.deps.target }\n\n`;
		fs.writeFileSync( file, `${ head }## ${ round }\n\n${ printed.trim() }\n` );
	}

	/** Four more starting points, with no agent: the theme rolls them and STEPS.md says what to draw. */
	async moreRound( seed: number, dir: string ): Promise<void> {
		if ( this.running.has( seed ) ) {
			throw new BusyError( `Seed ${ seed } is running: ${ this.running.get( seed ) }.` );
		}
		const release = acquireLock( dir );
		try {
			const result = await this.deps.theme.more( dir );
			if ( ! result.ok ) {
				throw new InputError( `${ this.deps.theme.describe( 'more', dir ) } failed: ${ ( result.stderr || result.error || '' ).trim().split( '\n' ).slice( -2 ).join( ' / ' ) }` );
			}
			this.writeSteps( dir, result.stdout, 'Second round' );
		} finally {
			release();
			this.deps.bus.emit( { type: 'sessions', data: { seed } } );
		}
	}

	/** Draw whatever is not drawn yet in an existing studio, then render, judge and refine. */
	run( seed: number, dir: string, refine = 1 ): void {
		if ( ! [ 0, 1, 2 ].includes( refine ) ) {
			throw new InputError( 'Refine rounds must be 0, 1 or 2.' );
		}
		const record = this.read( dir );
		const undrawn = record.candidates.filter( ( c ) => ! fs.existsSync( path.join( dir, c.id, 'thumb.html' ) ) ).map( ( c ) => c.id );
		this.job( seed, dir, 'Run', async () => {
			if ( undrawn.length ) {
				await this.draw( seed, dir, undrawn );
			}
			return this.judgeAndRefine( seed, dir, refine );
		} );
	}

	/** Re-draw only the named candidates that failed or are missing, keep the rest, then render and judge. */
	retry( seed: number, dir: string, ids: string[] ): void {
		const record = this.read( dir );
		const retryable = record.candidates.filter( ( c ) => ! c.control && c.measured && c.measured.result !== 'pass' ).map( ( c ) => c.id );
		if ( ! ids.length || ids.some( ( id ) => ! retryable.includes( id ) ) ) {
			throw new InputError( `Only candidates that failed or are missing can be retried: ${ retryable.join( ', ' ) || 'none' }.` );
		}
		this.job( seed, dir, 'Retry', async () => {
			for ( const id of ids ) {
				for ( const name of [ 'thumb.html', 'thumb-dark.html' ] ) {
					const file = path.join( dir, id, name );
					if ( fs.existsSync( file ) ) {
						fs.renameSync( file, path.join( dir, id, name.replace( '.html', '.failed.html' ) ) );
					}
				}
			}
			await this.draw( seed, dir, ids );
			return this.judgeAndRefine( seed, dir, 0 );
		} );
	}

	/** A second round of four, once, as the theme allows. */
	more( seed: number, dir: string, refine = 1 ): void {
		this.job( seed, dir, 'Another round', async () => {
			await this.theme( seed, 'Setting up four more starting points', this.deps.theme.describe( 'more', dir ), () => this.deps.theme.more( dir ) );
			const record = this.read( dir );
			const fresh = record.candidates.filter( ( c ) => c.round === 2 && ! fs.existsSync( path.join( dir, c.id, 'thumb.html' ) ) ).map( ( c ) => c.id );
			await this.draw( seed, dir, fresh );
			return this.judgeAndRefine( seed, dir, refine );
		} );
	}

	/**
	 * The owner asks for a change to one design, in their own words. The
	 * same kind of blind process makes it in that design's folder (it still
	 * sees nothing of the theme), then the design is measured again. The
	 * conversation is kept in the studio as bench-chat.json.
	 */
	revise( seed: number, dir: string, id: string, message: string ): void {
		const text = message.trim();
		if ( text.length < 3 || text.length > 2000 ) {
			throw new InputError( 'Say what to change in 3 to 2,000 characters.' );
		}
		const record = this.read( dir );
		if ( ! record.candidates.some( ( c ) => c.id === id && ! c.control ) || ! fs.existsSync( path.join( dir, id, 'thumb.html' ) ) ) {
			throw new InputError( `Design ${ id } has nothing drawn to change.` );
		}
		this.job( seed, dir, `Change ${ id }`, async () => {
			appendChat( dir, id, { role: 'you', text } );
			const first = fs.existsSync( path.join( dir, id, 'REFINE.md' ) ) ? REFINE_PROMPT : DRAW_PROMPT;
			const prompt = `${ first } The site's owner looked at your thumb.html and asks for this change, in their words, between the markers: <<<${ text.replace( /<<<|>>>/g, '' ) }>>>. Make it in thumb.html, keep everything else that works, keep the real words from site.md, and keep it working at phone width. Then reply with one or two sentences saying what you changed.`;
			this.step( seed, `Claude is changing design ${ id.slice( 1 ) }`, `${ this.deps.agent?.display ?? 'agent' } "…the owner's change…"  (in ${ id }/)` );
			const job: AgentJob = { role: 'refine', cwd: path.join( dir, id ), prompt, label: id, timeoutMs: TIMEOUTS.refine };
			let said = '';
			let ok: boolean;
			if ( this.deps.runAgentJob ) {
				ok = ( await this.deps.runAgentJob( job ) ).ok;
			} else {
				if ( ! this.deps.agent ) {
					throw new InputError( 'No agent CLI.' );
				}
				const r = await runAgent( this.deps.agent, job, this.deps.env, this.deps.target, ( line ) => this.log( seed, id, line ) );
				said = r.stdout.trim().split( '\n' ).slice( -6 ).join( '\n' ).slice( 0, 1200 );
				ok = r.ok;
			}
			await this.render( seed, dir );
			const measured = this.read( dir ).candidates.find( ( c ) => c.id === id )?.measured;
			const flagged = measured && measured.result !== 'pass' ? `\n\nThe checks now flag: ${ measured.why.join( '; ' ) }.` : '';
			appendChat( dir, id, { role: 'claude', text: ( ok ? said || 'Done.' : 'That did not finish (it failed or ran out of time). The design is as it was.' ) + flagged } );
			return `Changed ${ id }.`;
		} );
	}

	/** The owner's pick, recorded by the theme (into docs/design/studio.json too). */
	async pick( seed: number, dir: string, id: string ): Promise<void> {
		const record = this.read( dir );
		if ( ! record.candidates.some( ( c ) => c.id === id && ! c.control ) ) {
			throw new InputError( `No candidate ${ id } to pick (the control cannot be picked).` );
		}
		if ( this.running.has( seed ) ) {
			throw new BusyError( `Seed ${ seed } is running: ${ this.running.get( seed ) }.` );
		}
		const release = acquireLock( dir );
		try {
			// Quick and not a job: no step event, so the wizard does not go back to "drawing".
			const result = await this.deps.theme.pick( dir, id );
			if ( ! result.ok ) {
				throw new Error( `${ this.deps.theme.describe( 'pick', dir, id ) } failed: ${ ( result.stderr || result.error || '' ).trim().split( '\n' ).slice( -2 ).join( ' / ' ) }` );
			}
			this.log( seed, 'bench', `Picked ${ id }. The theme kept the run in docs/design/studio.json.` );
		} finally {
			release();
			this.deps.bus.emit( { type: 'sessions', data: { seed } } );
		}
	}
}

export interface ChatLine {
	role: 'you' | 'claude';
	text: string;
	at: string;
}

export function readChat( dir: string ): Record<string, ChatLine[]> {
	try {
		const data = JSON.parse( fs.readFileSync( path.join( dir, 'bench-chat.json' ), 'utf8' ) ) as unknown;
		return typeof data === 'object' && data !== null ? ( data as Record<string, ChatLine[]> ) : {};
	} catch {
		return {};
	}
}

function appendChat( dir: string, id: string, line: Omit<ChatLine, 'at'> ): void {
	const all = readChat( dir );
	all[ id ] = [ ...( all[ id ] ?? [] ), { ...line, at: new Date().toISOString() } ];
	fs.writeFileSync( path.join( dir, 'bench-chat.json' ), JSON.stringify( all, null, '\t' ) + '\n' );
}
