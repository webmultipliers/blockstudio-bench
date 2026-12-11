import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProcResult } from '../src/server/bridge/proc.js';
import { spawnSync } from 'node:child_process';
import { GUIDE_MARK, listSites, moveLooseSites, namespaceOf, pickTag, readSite, refreshGuide, SETUP_STEPS, Sites, slugify } from '../src/server/sites.js';
import { siteTool } from '../src/server/bridge/studio-cli.js';
import { SETUP_LIST } from '../src/shared/types.js';
import { Workbench } from '../src/server/workbench.js';
import { EventBus } from '../src/server/stream.js';

const ok = ( stdout = '' ): ProcResult => ( { ok: true, code: 0, timedOut: false, durationMs: 1, stdout, stderr: '' } );
const LS = [ 'aaa\trefs/tags/v0.14.1', 'bbb\trefs/tags/v0.15.0', 'ccc\trefs/tags/v0.15.2', 'ddd\trefs/tags/v0.16.0', 'eee\trefs/tags/v0.15.10-rc' ].join( '\n' );

let ws: string;
let calls: string[];
let failOn: string | null;
let steps: string[];

function make() {
	return new Sites( {
		workspace: ws,
		source: 'https://example.test/theme.git',
		env: {},
		onStep: ( _slug, step, state ) => steps.push( `${ state }: ${ step }` ),
		onLine: () => undefined,
		run: async ( bin, args, cwd ) => {
			calls.push( `${ bin } ${ args.join( ' ' ) }` );
			if ( failOn && `${ bin } ${ args[ 0 ] }` === failOn ) {
				return { ...ok(), ok: false, code: 1, stderr: 'composer: could not reach packagist' };
			}
			if ( args[ 0 ] === 'ls-remote' ) {
				return ok( LS );
			}
			if ( args.includes( 'clone' ) ) {
				const dest = args[ args.length - 1 ]!;
				fs.mkdirSync( path.join( dest, '.git' ), { recursive: true } );
				fs.writeFileSync( path.join( dest, 'style.css' ), '/* Version: 0.11.3 */' );
			}
			expect( fs.existsSync( cwd ) ).toBe( true );
			return ok();
		},
	} );
}

const settle = async ( sites: Sites, slug: string ) => {
	for ( let i = 0; i < 200 && sites.isBusy( slug ); i++ ) {
		await new Promise( ( r ) => setTimeout( r, 5 ) );
	}
};

beforeEach( () => {
	ws = fs.mkdtempSync( path.join( os.tmpdir(), 'ws-' ) );
	calls = [];
	steps = [];
	failOn = null;
} );
afterEach( () => fs.rmSync( ws, { recursive: true, force: true } ) );

describe( 'sites', () => {
	it( 'names folders and namespaces from the site name', () => {
		expect( slugify( 'Quayside Joinery & Co.' ) ).toBe( 'quayside-joinery-co' );
		expect( slugify( 'Café Noir' ) ).toBe( 'cafe-noir' );
		expect( slugify( '42 Bakers' ) ).toBe( 'site-42-bakers' );
		expect( namespaceOf( 'quayside-joinery' ) ).toBe( 'quaysidejoinery' );
		expect( namespaceOf( 'starter' ) ).toBe( 'site' );
	} );

	it( 'takes the newest release this Bench reads', () => {
		expect( pickTag( LS ) ).toBe( 'v0.15.2' );
		expect( pickTag( 'x\trefs/tags/v0.14.1' ) ).toBeNull();
		expect( pickTag( LS + '\nfff\trefs/tags/v0.15.3' ) ).toBe( 'v0.15.3' );
	} );

	it( 'makes the folder, pulls the theme at the tag and sets it up', async () => {
		const sites = make();
		const meta = await sites.create( 'Quayside Joinery' );
		await settle( sites, meta.slug );
		const root = path.join( ws, 'quayside-joinery' );
		expect( fs.existsSync( path.join( root, 'designs' ) ) ).toBe( true );
		const guide = fs.readFileSync( path.join( root, 'CLAUDE.md' ), 'utf8' );
		expect( guide.startsWith( GUIDE_MARK ) ).toBe( true );
		expect( guide ).toContain( `--studio=${ path.join( root, 'designs' ) }/design-studio-<seed>` );
		expect( guide ).toContain( 'Take the brief, in the chat' );
		expect( guide ).toContain( 'bench-propose' );
		expect( fs.readFileSync( path.join( root, '.claude', 'skills', 'bench-build', 'SKILL.md' ), 'utf8' ) ).toContain( '### 4.' );
		expect( fs.existsSync( path.join( root, 'theme', '.git' ) ) ).toBe( false );
		expect( calls[ 0 ] ).toBe( 'git ls-remote --tags --refs https://example.test/theme.git' );
		expect( calls[ 1 ] ).toBe( `git -c advice.detachedHead=false clone --quiet --depth 1 --branch v0.15.2 https://example.test/theme.git ${ path.join( root, 'theme' ) }` );
		expect( calls ).toContain( `php ${ siteTool( 'new-project.php' ) } --site=${ root } --name=Quayside Joinery --slug=quayside-joinery --ns=quaysidejoinery` );
		expect( guide ).toContain( 'studio check' );
		expect( guide ).toContain( siteTool( 'playbook.md' ) );
		expect( calls ).toContain( 'composer update --lock --no-interaction --no-ansi --no-progress' );
		expect( calls.some( ( c ) => c.startsWith( 'npm ' ) || c.startsWith( 'npx ' ) ) ).toBe( false );
		const saved = readSite( ws, 'quayside-joinery' )!;
		expect( saved.setup.state ).toBe( 'ready' );
		expect( saved.themeTag ).toBe( 'v0.15.2' );
		expect( listSites( ws ).map( ( s ) => s.slug ) ).toEqual( [ 'quayside-joinery' ] );
	} );

	it( 'lists on the page exactly the steps it runs', () => {
		const meta = { name: 'Harbour Bakery', slug: 'harbour-bakery', created: '', themeTag: 'v1.0.0', setup: { state: 'running' as const, step: '', done: [] } };
		const labels = SETUP_STEPS( { workspace: ws, source: '' } ).map( ( s ) => s.label( meta ) );
		expect( labels.length + 1 ).toBe( SETUP_LIST.length );
		expect( labels.at( -1 ) ).toBe( SETUP_LIST.at( -1 ) );
	} );

	it( 'saves the first version whatever the global git config asks for', async () => {
		// A Mac set to sign every commit with a signer that cannot run here,
		// and with no git name: the commit must still land.
		const home = fs.mkdtempSync( path.join( os.tmpdir(), 'home-' ) );
		const global = path.join( home, '.gitconfig' );
		fs.writeFileSync( global, '[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = /nonexistent/gpg\n' );
		const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, GIT_CONFIG_GLOBAL: global, GIT_CONFIG_NOSYSTEM: '1' };
		for ( const key of [ 'GIT_AUTHOR_NAME', 'GIT_COMMITTER_NAME', 'GIT_AUTHOR_EMAIL', 'GIT_COMMITTER_EMAIL', 'EMAIL' ] ) {
			delete env[ key ];
		}
		const theme = path.join( ws, 'harbour-bakery', 'theme' );
		fs.mkdirSync( theme, { recursive: true } );
		fs.writeFileSync( path.join( theme, 'style.css' ), '/* Version: 1.0.0 */' );
		const meta = { name: 'Harbour Bakery', slug: 'harbour-bakery', created: '', themeTag: 'v1.0.0', setup: { state: 'running' as const, step: '', done: [] } };
		const git = SETUP_STEPS( { workspace: ws, source: '' } ).find( ( s ) => s.id === 'git' )!;
		await git.run( meta, async ( bin, args, cwd ) => {
			const r = spawnSync( bin, args, { cwd, env, encoding: 'utf8' } );
			if ( r.status !== 0 ) {
				throw new Error( r.stderr );
			}
		} );
		const log = spawnSync( 'git', [ 'log', '--format=%s' ], { cwd: theme, env, encoding: 'utf8' } );
		expect( log.stdout.trim() ).toBe( 'New site from blockstudio-theme v1.0.0' );
		fs.rmSync( home, { recursive: true, force: true } );
	} );

	it( 'moves sites an older Bench made beside the checkout into sites/', async () => {
		const sites = make();
		await sites.create( 'Ash & Tallow' );
		await settle( sites, 'ash-tallow' );
		fs.mkdirSync( path.join( ws, 'blockstudio-bench' ) );
		fs.mkdirSync( path.join( ws, 'sites', 'taken' ), { recursive: true } );
		fs.cpSync( path.join( ws, 'ash-tallow' ), path.join( ws, 'taken' ), { recursive: true } );
		fs.writeFileSync( path.join( ws, 'taken', 'bench.json' ), JSON.stringify( { ...readSite( ws, 'ash-tallow' ), slug: 'taken' } ) );
		const result = moveLooseSites( ws, path.join( ws, 'sites' ) );
		expect( result ).toEqual( { moved: [ 'ash-tallow' ], left: [ 'taken' ] } );
		expect( readSite( path.join( ws, 'sites' ), 'ash-tallow' )?.setup.state ).toBe( 'ready' );
		expect( fs.existsSync( path.join( ws, 'ash-tallow' ) ) ).toBe( false );
		expect( fs.existsSync( path.join( ws, 'blockstudio-bench' ) ) ).toBe( true );
		expect( moveLooseSites( ws, path.join( ws, 'sites' ) ).moved ).toEqual( [] );
	} );

	it( 'stops at a failed step and picks up there on retry', async () => {
		failOn = 'composer update';
		const sites = make();
		await sites.create( 'Harbour Bakery' );
		await settle( sites, 'harbour-bakery' );
		let saved = readSite( ws, 'harbour-bakery' )!;
		expect( saved.setup.state ).toBe( 'failed' );
		expect( saved.setup.error ).toContain( 'could not reach packagist' );
		expect( saved.setup.done ).toEqual( [ 'download', 'name' ] );
		failOn = null;
		calls = [];
		sites.resume( 'harbour-bakery' );
		// While it retries, the last failure's message is gone.
		expect( readSite( ws, 'harbour-bakery' )!.setup ).toEqual( expect.objectContaining( { state: 'running' } ) );
		expect( readSite( ws, 'harbour-bakery' )!.setup.error ).toBeUndefined();
		await settle( sites, 'harbour-bakery' );
		saved = readSite( ws, 'harbour-bakery' )!;
		expect( saved.setup.state ).toBe( 'ready' );
		expect( calls.some( ( c ) => c.includes( 'clone' ) || c.includes( 'ls-remote' ) ) ).toBe( false );
	} );

	it( 'rewrites its own CLAUDE.md, never one the owner wrote', async () => {
		const sites = make();
		const meta = await sites.create( 'Acme' );
		await settle( sites, 'acme' );
		const file = path.join( ws, 'acme', 'CLAUDE.md' );
		fs.writeFileSync( file, '# Acme\n\nThis folder was made by Blockstudio Bench, an old version.\n' );
		refreshGuide( ws, meta );
		expect( fs.readFileSync( file, 'utf8' ).startsWith( GUIDE_MARK ) ).toBe( true );
		fs.writeFileSync( file, '# My own notes\n' );
		refreshGuide( ws, meta );
		expect( fs.readFileSync( file, 'utf8' ) ).toBe( '# My own notes\n' );
	} );

	it( 'refuses a name it cannot use or a folder that exists', async () => {
		const sites = make();
		await expect( sites.create( 'x' ) ).rejects.toThrow( /2 to 80/ );
		await expect( sites.create( '"quoted"' ) ).rejects.toThrow( /quotes/ );
		fs.mkdirSync( path.join( ws, 'taken' ) );
		await expect( sites.create( 'Taken' ) ).rejects.toThrow( /already exists/ );
	} );

	it( 'notices when an agent writes in a designs folder', async () => {
		const sites = make();
		await sites.create( 'Acme' );
		await settle( sites, 'acme' );
		const bench = new Workbench( { sites, bus: new EventBus( ( s ) => s ), env: {} } );
		const before = bench.fingerprint();
		fs.mkdirSync( path.join( ws, 'acme', 'designs', 'design-studio-5', 't1' ), { recursive: true } );
		expect( bench.fingerprint() ).not.toBe( before );
		expect( () => bench.orchestrator( 'nope' ) ).toThrow( /No such site/ );
		expect( bench.orchestrator( 'acme' ) ).toBe( bench.orchestrator( 'acme' ) );
	} );
} );
