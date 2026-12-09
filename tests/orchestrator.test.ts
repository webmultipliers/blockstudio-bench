/**
 * The run loop with the theme's commands and the agents replaced by
 * stand-ins that write what the real ones write. The real thing is
 * checked by hand against a theme checkout (README, Develop).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Orchestrator } from '../src/server/orchestrator.js';
import { EventBus } from '../src/server/stream.js';
import type { StudioCli } from '../src/server/bridge/studio-cli.js';
import type { ProcResult } from '../src/server/bridge/proc.js';
import { acquireLock, LockedError } from '../src/server/bridge/lock.js';
import { runProcess, splitWords } from '../src/server/bridge/proc.js';
import { scrubEnv } from '../src/server/runners/cli-adapter.js';
import type { AgentJob } from '../src/server/runners/types.js';

const ok: ProcResult = { ok: true, code: 0, timedOut: false, durationMs: 1, stdout: '', stderr: '' };
let parent: string;
let calls: string[];
let lines: string[];

/** A theme stand-in: roll writes studio.json like the theme; render marks a candidate pass when its thumb.html says PASS. */
function fakeTheme(): StudioCli {
	const record = ( dir: string ) => JSON.parse( fs.readFileSync( path.join( dir, 'studio.json' ), 'utf8' ) );
	const write = ( dir: string, data: unknown ) => fs.writeFileSync( path.join( dir, 'studio.json' ), JSON.stringify( data ) );
	return {
		describe: ( name ) => name,
		roll: async ( { seed, studio, designAgent } ) => {
			calls.push( `roll ${ seed } ${ designAgent }` );
			fs.mkdirSync( studio );
			const ids = [ 't1', 't2', 't3', 't4', 'control', 'critic' ];
			ids.forEach( ( id ) => fs.mkdirSync( path.join( studio, id ) ) );
			const out = { ...ok, stdout: `Studio: ${ studio } (seed ${ seed })\n2. Draw. One process per folder.\n` };
			write( studio, {
				seed,
				isolation: designAgent ? 'process' : 'prompt-only',
				references: { asked: 0, loaded: 0 },
				candidates: [ ...[ 't1', 't2', 't3', 't4' ].map( ( id ) => ( { id, round: 1, control: false, roll: { headline: [ 0, 0 ], field: 0.5, type_ratio: 3 } } ) ), { id: 'control', round: 1, control: true } ],
				picked: null,
			} );
			return out;
		},
		refs: async () => ok,
		render: async ( dir ) => {
			calls.push( 'render' );
			const r = record( dir );
			for ( const c of r.candidates ) {
				const file = path.join( dir, c.id, 'thumb.html' );
				const html = fs.existsSync( file ) ? fs.readFileSync( file, 'utf8' ) : '';
				c.measured = ! html ? { result: 'missing', why: [ 'no thumb.html' ] } : html.includes( 'PASS' ) ? { result: 'pass', why: [] } : { result: 'fail', why: [ 'thumb.html scrolls sideways at phone width' ] };
			}
			const verdict = path.join( dir, 'critic', 'verdict.json' );
			if ( fs.existsSync( verdict ) ) {
				const v = JSON.parse( fs.readFileSync( verdict, 'utf8' ) );
				r.critic = { picked: v.picked, apart: v.apart };
			}
			write( dir, r );
			return ok;
		},
		more: async () => ( { ...ok, stdout: 'Second round, four more: t5 t6 t7 t8' } ),
		pick: async ( dir, id ) => {
			calls.push( `pick ${ id }` );
			write( dir, { ...record( dir ), picked: id } );
			return ok;
		},
	};
}

/** Agents: designers write thumb.html (t3 fails until retried), the critic writes a bad verdict first, then a good one. */
function fakeAgents( criticBadTimes = 1 ) {
	let critic = 0;
	const drawn: Record<string, number> = {};
	return async ( job: AgentJob ) => {
		const id = path.basename( job.cwd );
		calls.push( `${ job.role } ${ id }` );
		if ( job.role === 'critic' ) {
			critic++;
			fs.writeFileSync( path.join( job.cwd, 'verdict.json' ), critic <= criticBadTimes ? '{"candidates": "nope"}' : JSON.stringify( { candidates: [ { id: 't1', group: 'a', verdict: 'kept', reason: 'r' }, { id: 't2', group: 'b', verdict: 'kept', reason: 'r' } ], picked: [ 't1', 't2' ], apart: 'x' } ) );
			return { ok: true };
		}
		if ( job.role === 'refine' ) {
			fs.appendFileSync( path.join( job.cwd, 'thumb.html' ), '<!-- refined -->' );
			return { ok: true };
		}
		drawn[ id ] = ( drawn[ id ] ?? 0 ) + 1;
		if ( id === 't4' ) {
			return { ok: false, error: 'timed out after 180s' };
		}
		fs.writeFileSync( path.join( job.cwd, 'thumb.html' ), id === 't3' && drawn[ id ] === 1 ? '<p>wide</p>' : '<p>PASS</p>' );
		return { ok: true };
	};
}

function make( agents = fakeAgents() ) {
	const bus = new EventBus( ( s ) => s );
	bus.subscribe( ( line ) => lines.push( line ) );
	return new Orchestrator( { target: '/nowhere', studio: fakeTheme(), agent: { kind: 'custom', bin: '/bin/true', args: [], display: 'fake-agent' }, bus, env: {}, studioParent: parent, runAgentJob: agents } );
}

const until = async ( orch: Orchestrator, seed: number ) => {
	for ( let i = 0; i < 200 && orch.status()[ seed ]; i++ ) {
		await new Promise( ( r ) => setTimeout( r, 5 ) );
	}
	expect( orch.status()[ seed ] ).toBeUndefined();
};

beforeEach( () => {
	parent = fs.mkdtempSync( path.join( os.tmpdir(), 'orch-' ) );
	calls = [];
	lines = [];
} );
afterEach( () => fs.rmSync( parent, { recursive: true, force: true } ) );

describe( 'orchestrator', () => {
	it( 'rolls, draws, measures, retries the critic once, refines the survivors', async () => {
		const orch = make();
		const { seed, dir } = await orch.roll( { brief: 'Harbour Bakery. Bread at six. Order for pickup.', seed: 42 } );
		expect( dir ).toBe( path.join( fs.realpathSync( parent ), 'design-studio-42' ) );
		await until( orch, seed );
		expect( calls[ 0 ] ).toBe( 'roll 42 fake-agent' );
		expect( calls.filter( ( c ) => c.startsWith( 'designer' ) || c.startsWith( 'control' ) ).sort() ).toEqual( [ 'control control', 'designer t1', 'designer t2', 'designer t3', 'designer t4' ] );
		expect( calls.filter( ( c ) => c === 'critic critic' ) ).toHaveLength( 2 );
		expect( calls.filter( ( c ) => c.startsWith( 'refine' ) ).sort() ).toEqual( [ 'refine t1', 'refine t2' ] );
		const record = JSON.parse( fs.readFileSync( path.join( dir, 'studio.json' ), 'utf8' ) );
		expect( record.isolation ).toBe( 'process' );
		expect( record.critic.picked ).toEqual( [ 't1', 't2' ] );
		expect( fs.existsSync( path.join( dir, 'studio.lock' ) ) ).toBe( false );
		expect( lines.join( '\n' ) ).toMatch( /verdict rejected/ );
	} );

	it( 'hands a run to the editor: rolls with no agent, keeps the theme\'s steps in STEPS.md', async () => {
		const orch = make();
		const { seed, dir } = await orch.roll( { brief: 'Harbour Bakery. Bread at six. Order for pickup.', seed: 50, run: false } );
		expect( orch.status()[ seed ] ).toBeUndefined();
		expect( calls ).toEqual( [ 'roll 50 ' ] );
		const steps = fs.readFileSync( path.join( dir, 'STEPS.md' ), 'utf8' );
		expect( steps ).toContain( 'Run every command from the theme folder: /nowhere' );
		expect( steps ).toContain( '## First round' );
		expect( steps ).toContain( '2. Draw. One process per folder.' );
		await orch.moreRound( seed, dir );
		expect( fs.readFileSync( path.join( dir, 'STEPS.md' ), 'utf8' ) ).toMatch( /## First round[\s\S]*## Second round\n\nSecond round, four more/ );
		expect( fs.existsSync( path.join( dir, 'studio.lock' ) ) ).toBe( false );
	} );

	it( 'leaves the run unjudged after two bad verdicts', async () => {
		const orch = make( fakeAgents( 2 ) );
		const { seed, dir } = await orch.roll( { brief: 'Harbour Bakery. Bread at six. Order for pickup.', seed: 43 } );
		await until( orch, seed );
		expect( fs.existsSync( path.join( dir, 'critic', 'verdict.json' ) ) ).toBe( false );
		expect( fs.existsSync( path.join( dir, 'critic', 'verdict.rejected.json' ) ) ).toBe( true );
		expect( calls.some( ( c ) => c.startsWith( 'refine' ) ) ).toBe( false );
		expect( lines.join( '\n' ) ).toMatch( /Unjudged \(manual pick\)/ );
	} );

	it( 'retries only the failed candidates and keeps the rest', async () => {
		const orch = make();
		const { seed, dir } = await orch.roll( { brief: 'Harbour Bakery. Bread at six. Order for pickup.', seed: 44, refine: 0 } );
		await until( orch, seed );
		calls = [];
		expect( () => orch.retry( seed, dir, [ 't1' ] ) ).toThrow( /Only candidates that failed/ );
		orch.retry( seed, dir, [ 't3' ] );
		await until( orch, seed );
		expect( calls.filter( ( c ) => c.startsWith( 'designer' ) ) ).toEqual( [ 'designer t3' ] );
		expect( fs.existsSync( path.join( dir, 't3', 'thumb.failed.html' ) ) ).toBe( true );
		const record = JSON.parse( fs.readFileSync( path.join( dir, 'studio.json' ), 'utf8' ) );
		expect( record.candidates.find( ( c: { id: string } ) => c.id === 't3' ).measured.result ).toBe( 'pass' );
	} );

	it( 'skips the critic when fewer than two pass', async () => {
		const agents = async ( job: AgentJob ) => {
			calls.push( `${ job.role } ${ path.basename( job.cwd ) }` );
			if ( path.basename( job.cwd ) === 't1' ) {
				fs.writeFileSync( path.join( job.cwd, 'thumb.html' ), 'PASS' );
			}
			return { ok: true };
		};
		const orch = make( agents );
		const { seed } = await orch.roll( { brief: 'Harbour Bakery. Bread at six. Order for pickup.', seed: 45 } );
		await until( orch, seed );
		expect( calls ).not.toContain( 'critic critic' );
		expect( lines.join( '\n' ) ).toMatch( /fewer than two, so the critic did not run/ );
	} );

	it( 'refuses an existing folder, a second job and a short brief', async () => {
		const orch = make();
		await expect( orch.roll( { brief: 'short', seed: 1 } ) ).rejects.toThrow( /20 to 20,000/ );
		const brief = 'Harbour Bakery. Bread at six. Order for pickup.';
		const object = { id: 'r1', source: 'cleveland', object: '1978.6', attribute: 'texture', reason: 'the grain of a bread board', query: 'oak board', rank: 43 } as const;
		await expect( orch.roll( { brief, seed: 2, references: [ { ...object, url: 'https://example.com' } as never ] } ) ).rejects.toThrow( /Never a web page/ );
		await expect( orch.roll( { brief, seed: 2, references: [ { ...object, source: 'pinterest' } as never ] } ) ).rejects.toThrow( /open collections/ );
		fs.mkdirSync( path.join( parent, 'design-studio-46' ) );
		await expect( orch.roll( { brief: 'Harbour Bakery. Bread at six. Order for pickup.', seed: 46 } ) ).rejects.toThrow( /already exists/ );
		const { seed, dir } = await orch.roll( { brief: 'Harbour Bakery. Bread at six. Order for pickup.', seed: 47 } );
		expect( () => orch.run( seed, dir ) ).toThrow( /already running/ );
		await until( orch, seed );
		await orch.pick( seed, dir, 't1' );
		expect( calls ).toContain( 'pick t1' );
		await expect( orch.pick( seed, dir, 'control' ) ).rejects.toThrow( /control cannot be picked/ );
	} );
} );

describe( 'plumbing', () => {
	it( 'locks a studio and recovers a stale lock', () => {
		const dir = fs.mkdtempSync( path.join( parent, 'lock-' ) );
		const release = acquireLock( dir );
		expect( () => acquireLock( dir ) ).toThrow( LockedError );
		release();
		fs.writeFileSync( path.join( dir, 'studio.lock' ), JSON.stringify( { pid: 2 ** 22 + 7, startedAt: 'then' } ) );
		expect( () => acquireLock( dir )() ).not.toThrow();
	} );

	it( 'kills a process at its timeout', async () => {
		const r = await runProcess( process.execPath, [ '-e', 'setTimeout(()=>{}, 10000)' ], { cwd: parent, env: process.env, timeoutMs: 200 } );
		expect( r.ok ).toBe( false );
		expect( r.timedOut ).toBe( true );
		expect( r.error ).toMatch( /timed out/ );
	} );

	it( 'splits a command line without a shell', () => {
		expect( splitWords( `claude -p --model "opus 5" 'a b' c\\ d` ) ).toEqual( [ 'claude', '-p', '--model', 'opus 5', 'a b', 'c d' ] );
		expect( () => splitWords( 'x "y' ) ).toThrow();
	} );

	it( 'gives an agent no pointer to the theme', () => {
		const env = scrubEnv( { PATH: '/usr/bin', HOME: '/home/x', ANTHROPIC_API_KEY: 'k', INIT_CWD: '/work/theme', npm_package_name: 'x', THEME_DIR: '/work/theme', LANG: 'en', CLAUDE_CODE_X: '/work/theme/x' }, '/work/theme' );
		expect( env ).toEqual( { PATH: '/usr/bin', HOME: '/home/x', ANTHROPIC_API_KEY: 'k', LANG: 'en' } );
	} );
} );
