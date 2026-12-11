/**
 * Sites: Bench makes one folder per site in the workspace (`sites/`
 * beside the blockstudio-bench checkout, in the folder VS Code has open)
 * and pulls the theme into it. A site folder is:
 *
 *   <workspace>/<slug>/
 *     bench.json   what Bench knows: the name, the theme version, setup state
 *     theme/       blockstudio-theme at a release tag, renamed for the site
 *     design/      the site's design: design.json, the pick, the sketches
 *     designs/     studio runs (never inside the theme)
 *
 * Setup is a list of steps that each run one command; a failed step can be
 * run again from where it stopped. Nothing here uses a shell.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTRACT, compareVersions, versionAccepted } from './contract.js';
import { runProcess, type ProcResult } from './bridge/proc.js';
import { siteTool, studioCommand } from './bridge/studio-cli.js';
import { refreshSkills } from './skills.js';
import type { SiteSetup, SiteSummary } from '../shared/types.js';

export const THEME_SOURCE = 'https://github.com/webmultipliers/blockstudio-theme.git';
export const SLUG = /^[a-z][a-z0-9-]{0,39}$/;

export class SiteError extends Error {}

export interface SiteMeta {
	name: string;
	slug: string;
	created: string;
	themeTag: string | null;
	setup: SiteSetup;
}

/** The folder the bench checkout sits in: where VS Code was opened. */
export function benchParent(): string {
	const here = path.dirname( fileURLToPath( import.meta.url ) );
	let dir = here;
	while ( dir !== path.dirname( dir ) ) {
		if ( fs.existsSync( path.join( dir, 'package.json' ) ) && fs.existsSync( path.join( dir, 'CONTRACT.md' ) ) ) {
			return path.dirname( dir );
		}
		dir = path.dirname( dir );
	}
	return process.cwd();
}

/** Where sites go unless --workspace says otherwise: `sites/` in that folder. */
export function defaultWorkspace(): string {
	return path.join( benchParent(), 'sites' );
}

/**
 * Bench before 0.8 made each site straight in the folder VS Code has open.
 * Move those into the sites folder, keeping everything in them; a folder
 * with the same name already there is left where it is. Returns the slugs
 * moved and the ones left.
 */
export function moveLooseSites( from: string, to: string ): { moved: string[]; left: string[] } {
	const out = { moved: [] as string[], left: [] as string[] };
	if ( path.resolve( from ) === path.resolve( to ) ) {
		return out;
	}
	for ( const meta of listSites( from ) ) {
		const target = path.join( to, meta.slug );
		if ( fs.existsSync( target ) ) {
			out.left.push( meta.slug );
			continue;
		}
		fs.mkdirSync( to, { recursive: true } );
		fs.renameSync( path.join( from, meta.slug ), target );
		out.moved.push( meta.slug );
	}
	return out;
}

export function slugify( name: string ): string {
	let slug = name
		.normalize( 'NFKD' )
		.replace( /[\u0300-\u036f]/g, '' )
		.toLowerCase()
		.replace( /[^a-z0-9]+/g, '-' )
		.replace( /^-+|-+$/g, '' )
		.slice( 0, 40 )
		.replace( /-+$/, '' );
	if ( ! /^[a-z]/.test( slug ) ) {
		slug = `site-${ slug }`.replace( /-+$/, '' );
	}
	return slug;
}

/** The theme's PHP and block namespace: letters and digits, never `starter`. */
export function namespaceOf( slug: string ): string {
	const ns = slug.replace( /[^a-z0-9]/g, '' ).slice( 0, 30 );
	return ns === 'starter' || ! ns ? 'site' : ns;
}

export function sitePaths( workspace: string, slug: string ) {
	if ( ! SLUG.test( slug ) ) {
		throw new SiteError( 'Not a site name Bench made.' );
	}
	const root = path.join( workspace, slug );
	return { root, meta: path.join( root, 'bench.json' ), theme: path.join( root, 'theme' ), design: path.join( root, 'design' ), designs: path.join( root, 'designs' ) };
}

export function readSite( workspace: string, slug: string ): SiteMeta | null {
	try {
		const p = sitePaths( workspace, slug );
		if ( fs.lstatSync( p.root ).isSymbolicLink() ) {
			return null;
		}
		const raw = JSON.parse( fs.readFileSync( p.meta, 'utf8' ) ) as SiteMeta;
		return raw && raw.slug === slug && typeof raw.name === 'string' ? raw : null;
	} catch {
		return null;
	}
}

function writeSite( workspace: string, meta: SiteMeta ): void {
	const p = sitePaths( workspace, meta.slug );
	fs.writeFileSync( p.meta, `${ JSON.stringify( meta, null, '\t' ) }\n` );
}

export function listSites( workspace: string ): SiteMeta[] {
	let names: string[] = [];
	try {
		names = fs.readdirSync( workspace );
	} catch {
		return [];
	}
	return names
		.filter( ( n ) => SLUG.test( n ) )
		.map( ( n ) => readSite( workspace, n ) )
		.filter( ( s ): s is SiteMeta => Boolean( s ) )
		.sort( ( a, b ) => b.created.localeCompare( a.created ) );
}

export function summaryOf( workspace: string, meta: SiteMeta, runs: number, latest: SiteSummary[ 'latest' ] = null ): SiteSummary {
	const p = sitePaths( workspace, meta.slug );
	return { name: meta.name, slug: meta.slug, dir: p.root, theme: p.theme, designs: p.designs, created: meta.created, themeTag: meta.themeTag, setup: meta.setup, runs, latest };
}

/** The newest release tag of the theme that this Bench reads. */
export function pickTag( lsRemote: string ): string | null {
	const tags = [ ...lsRemote.matchAll( /refs\/tags\/v(\d+\.\d+\.\d+)$/gm ) ].map( ( m ) => m[ 1 ]! ).filter( versionAccepted );
	tags.sort( compareVersions );
	return tags.length ? `v${ tags[ tags.length - 1 ] }` : null;
}

/** The lines of a failed command worth showing: not blank, not a usage dump. */
export function lastWords( output: string ): string {
	return output
		.split( '\n' )
		.map( ( line ) => line.trim() )
		.filter( ( line ) => line && line.length < 300 && ! /^[\w:-]+ \[--/.test( line ) && ! /^In \S+ line \d+:$/.test( line ) )
		.slice( -1 )
		.join( ' ' );
}

export interface SetupDeps {
	workspace: string;
	source: string;
	env: NodeJS.ProcessEnv;
	onStep: ( slug: string, step: string, state: SiteSetup[ 'state' ] ) => void;
	onLine: ( slug: string, line: string ) => void;
	/** For tests: run a command without running it. */
	run?: ( bin: string, args: string[], cwd: string, timeoutMs: number ) => Promise<ProcResult>;
}

interface StepDef {
	id: string;
	label: ( meta: SiteMeta ) => string;
	run: ( meta: SiteMeta, x: ( bin: string, args: string[], cwd: string, timeoutMs: number ) => Promise<void> ) => Promise<void>;
}

export const SETUP_STEPS = ( deps: Pick<SetupDeps, 'workspace' | 'source'> ): StepDef[] => {
	const p = ( meta: SiteMeta ) => sitePaths( deps.workspace, meta.slug );
	return [
		{
			id: 'download',
			label: ( meta ) => `Downloading blockstudio-theme${ meta.themeTag ? ` ${ meta.themeTag }` : '' }`,
			run: async ( meta, x ) => {
				fs.rmSync( p( meta ).theme, { recursive: true, force: true } );
				await x( 'git', [ '-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', meta.themeTag!, deps.source, p( meta ).theme ], p( meta ).root, 300_000 );
				// The site is its own project, not a copy of the theme's history.
				fs.rmSync( path.join( p( meta ).theme, '.git' ), { recursive: true, force: true } );
			},
		},
		{
			id: 'name',
			label: ( meta ) => `Making it ${ meta.name }'s theme`,
			run: ( meta, x ) => x( 'php', [ siteTool( 'new-project.php' ), `--site=${ p( meta ).root }`, `--name=${ meta.name }`, `--slug=${ meta.slug }`, `--ns=${ namespaceOf( meta.slug ) }` ], p( meta ).root, 60_000 ),
		},
		{
			id: 'composer',
			label: () => 'Installing the theme\'s PHP tools (Composer)',
			run: ( meta, x ) => x( 'composer', [ 'update', '--lock', '--no-interaction', '--no-ansi', '--no-progress' ], p( meta ).theme, 600_000 ),
		},
		{
			id: 'git',
			label: () => 'Saving a first version with git',
			run: async ( meta, x ) => {
				const theme = p( meta ).theme;
				await x( 'git', [ 'init', '--quiet', '--initial-branch=main' ], theme, 30_000 );
				await x( 'git', [ 'add', '--all' ], theme, 60_000 );
				const message = `New site from blockstudio-theme ${ meta.themeTag }`;
				// Whatever the developer's global git config says, this first
				// commit must land: no signing (a gpg or 1Password signer that
				// cannot run here fails with "failed to write commit object"),
				// no hooks, and their git name when one is set, a placeholder
				// otherwise, so a fresh Mac does not stop here either.
				const commit = [ '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--no-verify', '--no-gpg-sign', '-m', message ];
				await x( 'git', commit, theme, 60_000 ).catch( () =>
					x( 'git', [ '-c', `user.name=${ meta.name }`, '-c', 'user.email=bench@localhost', ...commit ], theme, 60_000 )
				);
			},
		},
	];
};

/** The first line of every CLAUDE.md Bench writes, so it can tell its own from one the owner wrote. */
export const GUIDE_MARK = '<!-- Written by Blockstudio Bench. It rewrites this file when it starts; put your own notes in theme/. -->';

/**
 * The note the agent in the developer's editor reads first: what this
 * folder is, how to take the brief from the owner in the chat, how to
 * start and draw a design run where Bench will see it.
 */
export function siteGuide( name: string, p: ReturnType<typeof sitePaths>, studio: string = studioCommand(), playbook: string = siteTool( 'playbook.md' ) ): string {
	return `${ GUIDE_MARK }
# ${ name }

This folder was made by Blockstudio Bench, which is open in the owner's
browser and shows what you write here as it happens. Keep to this layout
so it can.

- \`theme/\`: the site's WordPress theme (blockstudio-theme). Read
  \`theme/AGENTS.md\` before changing anything in it, and run the theme's
  commands (\`composer ...\`) from inside \`theme/\`. Nothing about how
  the site was designed goes in it.
- \`design/\`: the site's design. \`design.json\` (what the site is
  about and how it is put together), the owner's pick (\`pick.json\`,
  \`lineage.json\`), the proposal's answers file and its sketch.
- \`designs/\`: design runs, one folder each (\`design-studio-<seed>\`),
  and the briefs they were rolled from. Never move or rename a run.
- \`bench.json\`: Bench's own record. Don't edit it.

## 1. Take the brief, in the chat

When the owner asks to design the site, get the brief from them in the
conversation. Ask, in one short message, for what is missing:

- what the business is and who it is for, in two or three sentences;
- the headline: the one line a visitor should read first;
- the main action: what a visitor should do (call, book, order…);
- facts: services, area, hours, prices, anything true the site can say;
- the voice: how it should sound.

Use their words. Never invent a fact; if something is unknown, leave it
out. Write it to \`${ p.designs }/brief-<seed>.md\`, starting with
\`# ${ name }\`, where \`<seed>\` is a random number from 1 to 999999 that no
folder in \`designs/\` uses yet. Show the owner the brief and let them
correct it before you roll.

## 2. Roll the run

Bench runs the design studio. Its command is

\`\`\`sh
${ studio }
\`\`\`

(below, \`studio\` stands for that whole line). Roll the run:

\`\`\`sh
studio roll --brief=${ p.designs }/brief-<seed>.md --seed=<seed> --studio=${ p.designs }/design-studio-<seed>
\`\`\`

Bench opens the run as soon as the folder appears. The command prints the
steps of the run; save that output as \`STEPS.md\` in the run folder, then
follow it in order.

## 3. Gather references, before anyone draws

Never a website: no page is screenshotted, a competitor's least of all.

- First ask the owner for their own photographs (the place, the work, the
  tools, the materials, the signs and paperwork). Put them in the run's
  \`owner/\` folder and describe each in \`owner/owner.json\` as the
  steps say, with who took it and how it is the owner's to give. Skip this
  if they have none.
- Then choose up to ten objects from open collections (the steps name
  them), searched with words from the brief and picked from well down the
  results, into the run's \`refs.json\`.
- Run \`studio refs --studio=<run folder>\`. It refuses anything whose
  licence is not open, and hands each designer its own share.

## 4. Draw, measure, judge

- Draw each design in its own folder from that folder's \`PROMPT.md\`,
  and nothing else: don't read the other designs, the theme, or this
  file while drawing. Use a separate subagent per folder when you can,
  so the designs stay independent.
- Measure: \`studio render --studio=<run folder>\`.
- Then the critic (\`critic/PROMPT.md\`), render again, and refine the
  survivors and any the critic sent to \`refine\` (\`REFINE.md\` in their
  folders), rendering after each.
- Tell the owner in one line when the designs are ready to look at in
  Bench. Never pick a design yourself: the owner chooses in Bench.

## Changing one design

When the owner asks for a change to one design (Design 1 is \`t1\`, and so
on), edit only that folder's \`thumb.html\`, keep its idea unless asked
otherwise, then \`studio render --studio=<run folder>\`.

## Building the site

Once the owner has chosen in Bench, the pick is recorded in
\`design/pick.json\`; the designs themselves stay in the run folder.
Build from them by Bench's playbook, \`${ playbook }\`, from this folder.
Bench has cut it into three skills in \`.claude/skills/\` here, one a
stage, so you read only the stage you are on: \`bench-propose\` (the
brief to the proposal), \`bench-build\` (applying it to a passing
check) and \`bench-review\` (the design review, and done). Use the one
for the stage; if this session has not loaded it, read its \`SKILL.md\`.
Those are for building: never while drawing a first screen.
The owner's choice in Bench is their pick: write one proposal, from that
design only, as an answers file in \`design/\`, and draw its sketch, named
after the design (\`studio design --answers=design/answers.json
--sketch=t3\` for \`t3\`). Bench shows \`design/<that id>.html\` as it
lands, and beside it the run's \`PROPOSAL.md\`: write there, in plain
words, what the proposal is, what you assumed, and a \`## Questions\`
section with only what you need from the owner to build: always every
fact the main action needs (a date, hours, prices, an address, how to get
in touch) that the brief does not give. A go-ahead without those answers
gets one more question naming each, never a site that says "coming soon"
(the playbook, "Facts before the build"). Once they say yes,
\`studio design --answers=design/answers.json\` applies it
(\`design/design.json\` \`status: "set"\`). Build the blocks and pages it
needs in \`theme/\`, and run \`studio check\` (the theme's own check, then
the design against \`design/design.json\`) until it passes. Then Bench
lets the owner run the site in a local WordPress and download the theme
as a zip. Once the site runs there, \`studio test\` runs the theme's
browser tests (\`tests/demo.spec.js\`, desktop and phone) against it
with Bench's own Playwright: nothing to install in \`theme/\`. When they
ask for the design review, follow \`bench-review\` (the playbook's step
9) on the pages that local site serves.

Commit in \`theme/\` on its current branch without relying on the
owner's git setup (signing, hooks), as Bench does:
\`git add -A && git -c commit.gpgsign=false commit --no-gpg-sign --no-verify -m "..."\`.
`;
}

/** Bring a site's CLAUDE.md up to this Bench's words, unless the owner wrote their own. */
export function refreshGuide( workspace: string, meta: SiteMeta ): void {
	const p = sitePaths( workspace, meta.slug );
	refreshSkills( p.root );
	const file = path.join( p.root, 'CLAUDE.md' );
	let current = '';
	try {
		current = fs.readFileSync( file, 'utf8' );
	} catch {
		// none yet
	}
	if ( current && ! current.startsWith( GUIDE_MARK ) && ! current.includes( 'This folder was made by Blockstudio Bench' ) ) {
		return;
	}
	const next = siteGuide( meta.name, p );
	if ( current !== next ) {
		fs.writeFileSync( file, next );
	}
}

export class Sites {
	private busy = new Set<string>();

	constructor( private deps: SetupDeps ) {}

	get workspace(): string {
		return this.deps.workspace;
	}

	isBusy( slug: string ): boolean {
		return this.busy.has( slug );
	}

	private exec = async ( slug: string, bin: string, args: string[], cwd: string, timeoutMs: number ): Promise<ProcResult> => {
		if ( this.deps.run ) {
			return this.deps.run( bin, args, cwd, timeoutMs );
		}
		return runProcess( bin, args, { cwd, env: this.deps.env, timeoutMs, onLine: ( line ) => this.deps.onLine( slug, line ) } );
	};

	/** Make the folder and start setup. Returns at once; progress goes out as events. */
	async create( name: string ): Promise<SiteMeta> {
		const clean = name.replace( /\s+/g, ' ' ).trim();
		if ( clean.length < 2 || clean.length > 80 || /["\\]/.test( clean ) ) {
			throw new SiteError( 'Give the site a name of 2 to 80 characters, without quotes or backslashes.' );
		}
		const slug = slugify( clean );
		if ( ! SLUG.test( slug ) ) {
			throw new SiteError( 'That name has no letters Bench can make a folder name from.' );
		}
		const p = sitePaths( this.workspace, slug );
		if ( fs.existsSync( p.root ) ) {
			throw new SiteError( `${ p.root } already exists. Open it from the list, or pick another name.` );
		}
		fs.mkdirSync( p.designs, { recursive: true } );
		fs.writeFileSync( path.join( p.root, 'CLAUDE.md' ), siteGuide( clean, p ) );
		refreshSkills( p.root );
		const meta: SiteMeta = { name: clean, slug, created: new Date().toISOString(), themeTag: null, setup: { state: 'running', step: 'Finding the newest theme version', done: [] } };
		writeSite( this.workspace, meta );
		this.start( meta );
		return meta;
	}

	/** Run setup again from the step that failed. */
	resume( slug: string ): SiteMeta {
		const meta = readSite( this.workspace, slug );
		if ( ! meta ) {
			throw new SiteError( 'No such site.' );
		}
		if ( this.busy.has( slug ) ) {
			throw new SiteError( 'Setup is already running.' );
		}
		// A retry starts clean: the last failure's message no longer applies.
		meta.setup = { state: 'running', step: meta.setup.step, done: meta.setup.done };
		writeSite( this.workspace, meta );
		this.start( meta );
		return meta;
	}

	private start( meta: SiteMeta ): void {
		this.busy.add( meta.slug );
		void this.setup( meta ).finally( () => this.busy.delete( meta.slug ) );
	}

	private async setup( meta: SiteMeta ): Promise<void> {
		const say = ( step: string, state: SiteSetup[ 'state' ] ) => {
			meta.setup = { ...meta.setup, step, state };
			writeSite( this.workspace, meta );
			this.deps.onStep( meta.slug, step, state );
		};
		const x = async ( bin: string, args: string[], cwd: string, timeoutMs: number ) => {
			const r = await this.exec( meta.slug, bin, args, cwd, timeoutMs );
			if ( ! r.ok ) {
				const tail = lastWords( r.stderr || r.stdout );
				// Name the subcommand, not an option before it (`git commit`, not `git -c`).
				const what = args.find( ( a, i ) => ! a.startsWith( '-' ) && args[ i - 1 ] !== '-c' ) ?? '';
				throw new SiteError( r.timedOut ? `${ bin } took too long and was stopped.` : r.error?.includes( 'ENOENT' ) ? `${ bin } is not installed.` : `${ bin } ${ what } failed${ tail ? `: ${ tail }` : '' }` );
			}
		};
		try {
			if ( ! meta.themeTag ) {
				say( 'Finding the newest theme version', 'running' );
				const r = await this.exec( meta.slug, 'git', [ 'ls-remote', '--tags', '--refs', this.deps.source ], this.workspace, 60_000 );
				const tag = r.ok ? pickTag( r.stdout ) : null;
				if ( ! tag ) {
					throw new SiteError( r.ok ? `No release of blockstudio-theme from ${ CONTRACT.min } to below ${ CONTRACT.below } at ${ this.deps.source }.` : `Could not reach ${ this.deps.source }: ${ ( r.stderr || r.error || '' ).trim().split( '\n' ).pop() }` );
				}
				meta.themeTag = tag;
			}
			for ( const step of SETUP_STEPS( this.deps ) ) {
				if ( meta.setup.done.includes( step.id ) ) {
					continue;
				}
				say( step.label( meta ), 'running' );
				await step.run( meta, x );
				meta.setup = { ...meta.setup, done: [ ...meta.setup.done, step.id ] };
			}
			meta.setup = { state: 'ready', step: 'Ready', done: meta.setup.done };
			writeSite( this.workspace, meta );
			this.deps.onStep( meta.slug, 'Ready', 'ready' );
		} catch ( error ) {
			meta.setup = { ...meta.setup, state: 'failed', error: ( error as Error ).message };
			writeSite( this.workspace, meta );
			this.deps.onStep( meta.slug, meta.setup.step, 'failed' );
		}
	}
}
