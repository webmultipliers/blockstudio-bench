/**
 * Steps 5 and 6: reading the proposals Claude sketched, serving a sketch
 * self-contained, the Cove site and the readiness check, the files a theme zip takes,
 * and where the wizard stands.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildState, readiness, sketchPage } from '../src/server/build.js';
import { firstUrl, Previews } from '../src/server/preview.js';
import { shippedFiles } from '../src/server/theme-zip.js';
import { pickedSketch, takeScreenshot } from '../src/server/screenshot.js';
import { screenshotBrowser } from '../src/server/preflight.js';
import http from 'node:http';
import { stepOf } from '../src/client/wizard.js';
import { approvePrompt, buildPrompt } from '../src/client/prompts.js';
import type { StudioDetail } from '../src/shared/types.js';

let tmp: string;
/** The site's folder: theme/ beside design/ and designs/. */
let site: string;
let theme: string;
let design: string;
let run: string;

beforeAll( () => {
	tmp = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-build-' ) );
	site = path.join( tmp, 'site' );
	theme = path.join( site, 'theme' );
	design = path.join( site, 'design' );
	run = path.join( site, 'designs', 'design-studio-5' );
	fs.mkdirSync( design, { recursive: true } );
	fs.mkdirSync( path.join( theme, 'assets', 'fonts' ), { recursive: true } );
	fs.mkdirSync( run, { recursive: true } );
	fs.writeFileSync( path.join( theme, 'assets', 'fonts', 'archivo.woff2' ), Buffer.from( [ 1, 2, 3 ] ) );
	fs.writeFileSync( path.join( design, 't3.css' ), "@font-face { font-family: X; src: url('../theme/assets/fonts/archivo.woff2') format('woff2'); }\n:root { --wp--preset--color--base: #fff; }" );
	fs.writeFileSync(
		path.join( design, 't3.html' ),
		'<!doctype html><html><head><title>Proposal A: Ash &amp; Tallow</title><link rel="stylesheet" href="t3.css"></head><body><img src="../theme/assets/fonts/archivo.woff2"><a href="#x">x</a><img src="https://example.com/x.png"></body></html>'
	);
	// A sketch for a design the owner did not pick is not shown.
	fs.writeFileSync( path.join( design, 't4.css' ), '' );
	fs.writeFileSync( path.join( design, 't4.html' ), '<title>Other</title>' );
	fs.writeFileSync( path.join( run, 'PROPOSAL.md' ), '# Proposal A\n\n## Questions\n\n- How do people get in touch?\n' );
	fs.writeFileSync( path.join( design, 'design.json' ), '{"status":"new"}' );
} );

afterAll( () => fs.rmSync( tmp, { recursive: true, force: true } ) );

describe( 'buildState', () => {
	it( 'finds the sketch of the picked design only, the note, and whether it is applied', () => {
		const state = buildState( site, run, 't3' );
		expect( state.proposal ).toMatchObject( { name: 't3', title: 'Proposal A: Ash & Tallow' } );
		expect( buildState( site, run, null ).proposal ).toBeNull();
		expect( buildState( site, run, 't5' ).proposal ).toBeNull();
		expect( state.note ).toContain( 'How do people get in touch?' );
		expect( state.applied ).toBe( false );
		fs.writeFileSync( path.join( design, 'design.json' ), '{"status":"set"}' );
		expect( buildState( site, run, 't3' ).applied ).toBe( true );
		fs.writeFileSync( path.join( design, 'design.json' ), '{"status":"new"}' );
	} );

	it( 'is empty for a theme with no proposals yet', () => {
		const bare = path.join( tmp, 'bare' );
		fs.mkdirSync( bare );
		expect( buildState( bare, bare, 't3' ) ).toEqual( { proposal: null, note: null, applied: false, ready: null } );
	} );
} );

describe( 'sketchPage', () => {
	it( 'inlines the stylesheet and the files it points at inside the site, the theme\'s fonts included', () => {
		const html = sketchPage( site, 't3' )!;
		expect( html ).not.toContain( '<link' );
		expect( html ).toContain( '--wp--preset--color--base' );
		expect( html ).toContain( 'url("data:font/woff2;base64,AQID")' );
		expect( html ).toContain( 'src="data:font/woff2;base64,AQID"' );
		expect( html ).toContain( 'href="#x"' );
		expect( html ).toContain( 'https://example.com/x.png' );
	} );

	it( 'never reads outside the site', () => {
		fs.writeFileSync( path.join( tmp, 'secret.txt' ), 'secret' );
		fs.writeFileSync( path.join( design, 'b.css' ), "body { background: url('../../secret.txt'); }" );
		fs.writeFileSync( path.join( design, 'b.html' ), '<link rel="stylesheet" href="../../secret.css"><link rel="stylesheet" href="b.css"><img src="../../secret.txt">' );
		const html = sketchPage( site, 'b' )!;
		expect( html ).not.toContain( 'c2VjcmV0' );
		expect( html ).toContain( '../../secret.css' );
		expect( sketchPage( site, '../t3' ) ).toBeNull();
		expect( sketchPage( site, 'missing' ) ).toBeNull();
	} );
} );

describe( 'readiness', () => {
	it( "passes when the theme's check and the design check do, and lists what each finds when it fails", async () => {
		const ready = path.join( tmp, 'ready' );
		fs.mkdirSync( path.join( ready, 'theme', 'scripts' ), { recursive: true } );
		const check = path.join( ready, 'theme', 'scripts', 'check.php' );
		const designCheck = path.join( tmp, 'design-check.php' );
		fs.writeFileSync( check, '<?php fwrite( STDERR, "pages/about/index.php: places x\\n1 problem(s).\\n" ); exit( 1 );' );
		fs.writeFileSync( designCheck, '<?php fwrite( STDERR, "theme/pages/about/index.php: still has [write: ...]\\ndesign/design.json: no opening of its own\\n\\n2 design problem(s).\\n" ); exit( 1 );' );
		expect( await readiness( ready, process.env, designCheck ) ).toEqual( {
			passed: false,
			problems: [ 'theme/pages/about/index.php: places x', 'theme/pages/about/index.php: still has [write: ...]', 'design/design.json: no opening of its own' ],
		} );
		fs.writeFileSync( check, '<?php echo "ok\\n";' );
		fs.writeFileSync( designCheck, '<?php echo "ok\\n";' );
		expect( await readiness( ready, process.env, designCheck ) ).toEqual( { passed: true, problems: [] } );
	} );
} );

describe( 'cove site', () => {
	const fake = path.join( os.tmpdir(), `bench-cove-${ process.pid }` );
	const cove = path.join( fake, 'cove' );
	const log = path.join( fake, 'calls.log' );
	const site = path.join( fake, 'workspace', 'ash-tallow', 'theme' );

	beforeAll( () => {
		fs.mkdirSync( path.join( site, 'scripts' ), { recursive: true } );
		fs.writeFileSync( path.join( site, 'scripts', 'post-deploy.sh' ), `echo "deploy WP_CLI=$WP_CLI $*" >> ${ log }\necho page > ${ path.join( fake, 'front' ) }\n` );
		fs.writeFileSync( cove, [
			'#!/bin/bash',
			`echo "$*" >> ${ log }`,
			`dir=${ fake }/Sites/$2.localhost/public`,
			'case "$1" in',
			'  version) echo "cove 1.0" ;;',
			'  path) echo "$dir" ;;',
			'  url) echo "https://$2.localhost" ;;',
			'  add) mkdir -p "$dir/wp-content/themes" && touch "$dir/wp-config.php" ;;',
			'  login) echo "https://$2.localhost/wp-login.php?once=abc" ;;',
			// A stand-in for WordPress: the deploy gives the site its front page;
			// `rewrite structure` fails the way it does under Cove's FrankenPHP.
			`  wp) case "$3 $4 $5" in "rewrite structure"*) echo 'Error: unknown command "wp" for "frankenphp"' >&2; exit 1 ;; "option get show_on_front") cat ${ fake }/front 2>/dev/null || echo posts ;; esac ;;`,
			'esac',
		].join( '\n' ) );
		fs.chmodSync( cove, 0o755 );
	} );
	afterAll( () => fs.rmSync( fake, { recursive: true, force: true } ) );

	it( 'makes the Cove site once, links the workspace theme into it and runs the theme deploy', async () => {
		const previews = new Previews( { env: process.env, onChange: () => undefined, cove } );
		expect( ( await previews.status( 'ash-tallow', site ) ).state ).toBe( 'stopped' );
		const done = await previews.start( 'ash-tallow', site );
		expect( done ).toEqual( expect.objectContaining( { state: 'ready', url: 'https://ash-tallow.localhost' } ) );
		const link = path.join( fake, 'Sites', 'ash-tallow.localhost', 'public', 'wp-content', 'themes', 'ash-tallow' );
		expect( fs.realpathSync( link ) ).toBe( fs.realpathSync( site ) );
		expect( ( await previews.status( 'ash-tallow', site ) ).state ).toBe( 'ready' );
		await previews.start( 'ash-tallow', site );
		const calls = fs.readFileSync( log, 'utf8' );
		expect( calls.match( /^add /gm ) ).toHaveLength( 1 );
		expect( calls ).toContain( 'wp ash-tallow theme activate ash-tallow' );
		expect( calls ).toContain( 'wp ash-tallow option update permalink_structure /%postname%/' );
		expect( calls ).not.toContain( 'rewrite structure' );
		expect( calls.indexOf( 'wp ash-tallow rewrite flush' ) ).toBeGreaterThan( calls.indexOf( 'deploy WP_CLI=' ) );
		expect( calls ).toContain( `deploy WP_CLI=${ cove } wp ash-tallow --path=${ path.dirname( path.dirname( path.dirname( link ) ) ) }` );
		expect( await previews.login( 'ash-tallow', site ) ).toBe( 'https://ash-tallow.localhost/wp-login.php?once=abc' );
	} );

	it( 'reports a linked site whose pages were never added as not set up', async () => {
		const previews = new Previews( { env: process.env, onChange: () => undefined, cove } );
		fs.writeFileSync( path.join( fake, 'front' ), 'posts\n' );
		const r = await previews.status( 'ash-tallow', site );
		expect( r.state ).toBe( 'stopped' );
		expect( r.detail ).toMatch( /pages are not/ );
		fs.writeFileSync( path.join( fake, 'front' ), 'page\n' );
		expect( ( await previews.status( 'ash-tallow', site ) ).state ).toBe( 'ready' );
	} );

	it( 'reports a link that points at another theme as not set up', async () => {
		const previews = new Previews( { env: process.env, onChange: () => undefined, cove } );
		const other = path.join( fake, 'other' );
		fs.mkdirSync( other, { recursive: true } );
		expect( ( await previews.status( 'ash-tallow', other ) ).state ).toBe( 'stopped' );
	} );

	it( 'says so when Cove is not installed', async () => {
		const previews = new Previews( { env: process.env, onChange: () => undefined, cove: path.join( fake, 'no-cove' ) } );
		const r = await previews.start( 'ash-tallow', site );
		expect( r.state ).toBe( 'failed' );
		expect( r.detail ).toMatch( /Cove is not installed/ );
	} );

	it( 'finds the address in what a command prints', () => {
		expect( firstUrl( '\x1b[32mhttps://a.localhost\x1b[0m.' ) ).toBe( 'https://a.localhost' );
		expect( firstUrl( 'nothing' ) ).toBeNull();
	} );
} );

describe( 'screenshot.png', () => {
	const size = ( file: string ) => {
		const png = fs.readFileSync( file );
		return { width: png.readUInt32BE( 16 ), height: png.readUInt32BE( 20 ) };
	};

	it( 'finds the sketch of the picked design only', () => {
		expect( pickedSketch( site ) ).toBeNull();
		fs.writeFileSync( path.join( design, 'pick.json' ), '{"picked":"../x"}' );
		expect( pickedSketch( site ) ).toBeNull();
		fs.writeFileSync( path.join( design, 'pick.json' ), '{"seed":1,"picked":"t3"}' );
		expect( pickedSketch( site ) ).toContain( '--wp--preset--color--base' );
	} );

	it( 'does nothing without a site or a sketch', async () => {
		const bare = path.join( tmp, 'no-shot' );
		fs.mkdirSync( bare );
		expect( await takeScreenshot( bare, null ) ).toBeNull();
		expect( fs.existsSync( path.join( bare, 'theme', 'screenshot.png' ) ) ).toBe( false );
	} );

	it.runIf( screenshotBrowser() || process.env.CI )( 'takes 1200×900 from the site, or else the sketch', async () => {
		expect( await takeScreenshot( site, null ) ).toBe( 'sketch' );
		expect( size( path.join( theme, 'screenshot.png' ) ) ).toEqual( { width: 1200, height: 900 } );
		const server = http.createServer( ( _req, res ) => res.end( '<h1 style="height:3000px">Home</h1>' ) );
		await new Promise<void>( ( done ) => server.listen( 0, '127.0.0.1', done ) );
		try {
			const { port } = server.address() as { port: number };
			fs.rmSync( path.join( theme, 'screenshot.png' ) );
			expect( await takeScreenshot( site, `http://127.0.0.1:${ port }/` ) ).toBe( 'site' );
			expect( size( path.join( theme, 'screenshot.png' ) ) ).toEqual( { width: 1200, height: 900 } );
		} finally {
			server.close();
		}
	}, 60_000 );
} );

describe( 'theme zip', () => {
	it( 'takes the working folder, minus what .gitattributes keeps out of a release', async () => {
		const repo = path.join( tmp, 'repo' );
		fs.mkdirSync( path.join( repo, 'docs' ), { recursive: true } );
		fs.writeFileSync( path.join( repo, '.gitattributes' ), '/docs export-ignore\n/AGENTS.md export-ignore\n/.gitattributes export-ignore\n' );
		fs.writeFileSync( path.join( repo, '.gitignore' ), '/vendor/\n' );
		fs.writeFileSync( path.join( repo, 'style.css' ), '/* x */' );
		fs.writeFileSync( path.join( repo, 'AGENTS.md' ), 'x' );
		fs.writeFileSync( path.join( repo, 'docs', 'playbook.md' ), 'x' );
		const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
		execFileSync( 'git', [ 'init', '-q' ], { cwd: repo, env } );
		execFileSync( 'git', [ 'add', '.' ], { cwd: repo, env } );
		// Not committed yet, and not ignored: still shipped.
		fs.writeFileSync( path.join( repo, 'functions.php' ), '<?php' );
		fs.mkdirSync( path.join( repo, 'vendor' ) );
		fs.writeFileSync( path.join( repo, 'vendor', 'autoload.php' ), '<?php' );
		expect( ( await shippedFiles( repo, env ) ).sort() ).toEqual( [ '.gitignore', 'functions.php', 'style.css' ] );
	} );
} );

describe( 'the wizard after a pick', () => {
	const sketch = { name: 't3', title: 'A', modified: '' };
	const detail = ( build: StudioDetail[ 'build' ], picked: string | null = 't3' ) =>
		( {
			record: { seed: 5, isolation: 'prompt-only', references: { asked: 0 }, candidates: [ { id: 't3', round: 1, control: false, measured: { result: 'pass', why: [] } } ], picked },
			build,
			summary: { dir: '/s/designs/design-studio-5' },
			target: '/s/theme',
			site: { slug: 's', name: 'Ash', dir: '/s' },
			title: 'Ash',
		} ) as unknown as StudioDetail;

	it( 'keeps the proposal in one step, builds once it is applied, and reviews and exports once the checks pass', () => {
		// Sent to Claude, then sketched: both are step 4, Propose.
		expect( stepOf( detail( { proposal: null, note: null, applied: false, ready: null } ), 't3' ) ).toBe( 4 );
		expect( stepOf( detail( { proposal: sketch, note: null, applied: false, ready: null } ), null ) ).toBe( 4 );
		// Applied: step 5, Build, until the site check passes.
		expect( stepOf( detail( { proposal: sketch, note: null, applied: true, ready: null } ), null ) ).toBe( 5 );
		expect( stepOf( detail( { proposal: sketch, note: null, applied: true, ready: { passed: false, problems: [ 'x' ] } } ), null ) ).toBe( 5 );
		// Passed: Review and Export are both open.
		expect( stepOf( detail( { proposal: sketch, note: null, applied: true, ready: { passed: true, problems: [] } } ), null ) ).toBe( 7 );
		expect( stepOf( detail( { proposal: sketch, note: null, applied: true, ready: null }, null ), null ) ).toBe( 3 );
	} );

	it( 'asks for one proposal from the design chosen, sketched under its id', () => {
		const one = buildPrompt( detail( null ), 't3' );
		expect( one ).toContain( 'write one proposal, from that design only' );
		expect( one ).toContain( '--sketch=t3' );
		expect( one ).toContain( 'PROPOSAL.md' );
		expect( approvePrompt( detail( null ), 'a', 'Email: hi@example.com' ) ).toContain( 'My answers to your questions:\nEmail: hi@example.com' );
	} );
} );
