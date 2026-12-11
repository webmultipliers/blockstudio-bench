import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp, UI_CSP } from '../src/server/index.js';
import { Previews } from '../src/server/preview.js';
import { EventBus, makeRedactor } from '../src/server/stream.js';
import { PREVIEW_CSP } from '../src/server/routes/studio.js';
import { studioCommand } from '../src/server/bridge/studio-cli.js';
import type { BenchContext } from '../src/server/context.js';
import { Sites } from '../src/server/sites.js';
import { Workbench } from '../src/server/workbench.js';

const fixtures = path.resolve( 'tests/fixtures' );
const ORIGIN = 'http://127.0.0.1:4173';
const TOKEN = 'test-token-0123456789';
let tmp: string;
let ctx: BenchContext;
let studioDir: string;

beforeAll( () => {
	tmp = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-test-' ) );
	fs.writeFileSync( path.join( tmp, 'secret.txt' ), 'secret' );
	// A workspace with one site Bench made, holding the fixture run in its designs folder.
	const site = path.join( tmp, 'acme' );
	const theme = path.join( site, 'theme' );
	fs.mkdirSync( path.join( site, 'designs' ), { recursive: true } );
	fs.mkdirSync( theme );
	fs.writeFileSync( path.join( theme, 'style.css' ), '/*\n * Theme Name: Starter\n * Version: 0.11.1\n */\n' );
	fs.writeFileSync( path.join( site, 'bench.json' ), JSON.stringify( { name: 'Acme', slug: 'acme', created: '2026-12-09T00:00:00Z', themeTag: 'v0.11.1', setup: { state: 'ready', step: 'Ready', done: [] } } ) );
	fs.cpSync( path.join( fixtures, 'design-studio-81734' ), path.join( site, 'designs', 'design-studio-81734' ), { recursive: true } );
	studioDir = fs.realpathSync( path.join( site, 'designs', 'design-studio-81734' ) );
	const bus = new EventBus( makeRedactor( {}, [ TOKEN ] ) );
	const sites = new Sites( { workspace: tmp, source: 'nowhere', env: {}, onStep: () => undefined, onLine: () => undefined } );
	ctx = {
		bench: new Workbench( { sites, bus, env: {} } ),
		bus,
		previews: new Previews( { env: {}, onChange: () => undefined } ),
		token: TOKEN,
		origin: ORIGIN,
		hosts: [ '127.0.0.1:4173' ],
		clientDir: null,
	};
} );

afterAll( () => fs.rmSync( tmp, { recursive: true, force: true } ) );

const call = ( url: string, init: RequestInit & { headers?: Record<string, string> } = {} ) =>
	createApp( ctx ).request( url, { ...init, headers: { host: '127.0.0.1:4173', 'x-bench-token': TOKEN, ...init.headers } } );

describe( 'the door', () => {
	it( 'refuses an unknown Host (DNS rebinding)', async () => {
		expect( ( await call( '/api/sites', { headers: { host: 'evil.test:4173' } } ) ).status ).toBe( 403 );
	} );
	it( 'refuses a request without the token', async () => {
		expect( ( await call( '/api/sites', { headers: { 'x-bench-token': '' } } ) ).status ).toBe( 401 );
	} );
	it( 'refuses another origin even with the token', async () => {
		expect( ( await call( '/api/sites', { method: 'POST', headers: { origin: 'http://localhost:3000' } } ) ).status ).toBe( 403 );
	} );
	it( 'refuses a cross-site fetch', async () => {
		expect( ( await call( '/api/sites', { headers: { 'sec-fetch-site': 'cross-site' } } ) ).status ).toBe( 403 );
	} );
	it( 'refuses a POST without the token', async () => {
		expect( ( await call( '/api/studio/81734/pick', { method: 'POST', headers: { 'x-bench-token': 'nope', origin: ORIGIN } } ) ).status ).toBe( 401 );
	} );
} );

describe( 'the page itself', () => {
	it( 'lets step 6 frame the Cove site and nothing else off the machine', () => {
		// Cove serves each site at https://<slug>.localhost; without it in
		// frame-src the browser blanks step 6's preview (0.11.1).
		const frameSrc = /frame-src ([^;]+)/.exec( UI_CSP )?.[ 1 ].split( ' ' ) ?? [];
		expect( frameSrc ).toContain( 'https://*.localhost' );
		expect( frameSrc.every( ( s ) => s === "'self'" || /^https?:\/\/(127\.0\.0\.1|\*\.localhost)(:\*)?$/.test( s ) ) ).toBe( true );
	} );
} );

describe( 'reading a studio', () => {
	it( 'lists the fixture run under its site', async () => {
		const site = await ( await call( '/api/sites/acme' ) ).json();
		expect( site.sessions ).toEqual( [ expect.objectContaining( { seed: 81734, isolation: 'prompt-only', candidates: 5, measured: true, judged: true, picked: null } ) ] );
	} );
	it( 'returns the record, files and verdict', async () => {
		const detail = await ( await call( '/api/studio/81734' ) ).json();
		expect( detail.record.critic.picked ).toEqual( [ 't1' ] );
		expect( detail.files.find( ( f: { id: string } ) => f.id === 't1' ).images ).toEqual( { desktop: 't1/desktop.png', phone: 't1/phone.png' } );
		expect( detail.files.find( ( f: { id: string } ) => f.id === 't4' ).thumb ).toBe( false );
		expect( detail.commands.map( ( c: { command: string } ) => c.command ) ).toContain( `${ studioCommand() } pick --studio=${ studioDir } --id=t1` );
	} );
	it( 'refuses a seed that is not digits', async () => {
		expect( ( await call( '/api/studio/81734x' ) ).status ).toBe( 403 );
	} );
	it( 'answers 404 for an unknown seed', async () => {
		expect( ( await call( '/api/studio/1' ) ).status ).toBe( 404 );
	} );
} );

describe( 'pictures and pages', () => {
	it( 'serves a rendered PNG without the token, same-origin only', async () => {
		const res = await call( '/api/studio/81734/images/t1/desktop.png', { headers: { 'x-bench-token': '' } } );
		expect( res.status ).toBe( 200 );
		expect( res.headers.get( 'content-type' ) ).toBe( 'image/png' );
		expect( res.headers.get( 'cross-origin-resource-policy' ) ).toBe( 'same-origin' );
	} );
	it( 'refuses anything that is not a studio picture', async () => {
		for ( const p of [ 'studio.json', 't1/thumb.html', '..%2F..%2Fsecret.txt', 't1/..%2F..%2Fsecret.txt' ] ) {
			expect( ( await call( `/api/studio/81734/images/${ p }` ) ).status, p ).toBe( 403 );
		}
	} );
	it( 'serves a candidate page in a sandbox with scripts off', async () => {
		const res = await call( '/api/studio/81734/preview/t1', { headers: { 'x-bench-token': '' } } );
		expect( res.status ).toBe( 200 );
		expect( res.headers.get( 'content-security-policy' ) ).toBe( PREVIEW_CSP );
		expect( PREVIEW_CSP ).toMatch( /^sandbox;/ );
		expect( PREVIEW_CSP ).not.toMatch( /allow-scripts|allow-same-origin|script-src/ );
		expect( await res.text() ).toContain( 'data-action' );
	} );
	it( 'refuses a page id outside the allow-list', async () => {
		expect( ( await call( '/api/studio/81734/preview/critic' ) ).status ).toBe( 403 );
	} );
	it( 'packs the folder as a zip', async () => {
		const res = await call( '/api/studio/81734/export' );
		expect( res.headers.get( 'content-type' ) ).toBe( 'application/zip' );
		const names = Object.keys( unzipSync( new Uint8Array( await res.arrayBuffer() ) ) );
		expect( names ).toContain( 'studio-pack-81734/studio.json' );
		expect( names ).toContain( 'studio-pack-81734/contact-sheet.png' );
		expect( names ).toContain( 'studio-pack-81734/critic/verdict.json' );
		expect( names.some( ( n ) => n.includes( '/design/' ) ) ).toBe( false );
	} );
	it( 'packs the site\'s pick and approved proposal with the run it came from', async () => {
		const design = path.join( tmp, 'acme', 'design' );
		fs.mkdirSync( design, { recursive: true } );
		fs.writeFileSync( path.join( design, 'pick.json' ), JSON.stringify( { seed: 81734, picked: 't2' } ) );
		fs.writeFileSync( path.join( design, 't2.html' ), '<!doctype html>' );
		try {
			const names = Object.keys( unzipSync( new Uint8Array( await ( await call( '/api/studio/81734/export' ) ).arrayBuffer() ) ) );
			expect( names ).toContain( 'studio-pack-81734/design/pick.json' );
			expect( names ).toContain( 'studio-pack-81734/design/t2.html' );
			fs.writeFileSync( path.join( design, 'pick.json' ), JSON.stringify( { seed: 5, picked: 't1' } ) );
			const other = Object.keys( unzipSync( new Uint8Array( await ( await call( '/api/studio/81734/export' ) ).arrayBuffer() ) ) );
			expect( other.some( ( n ) => n.includes( '/design/' ) ) ).toBe( false );
		} finally {
			fs.rmSync( design, { recursive: true, force: true } );
		}
	} );
} );

describe( 'actions', () => {
	it( 'starts no agent: the runner\'s old routes are gone', async () => {
		for ( const p of [ '/api/studio/roll', '/api/studio/run', '/api/studio/81734/retry', '/api/studio/81734/more', '/api/studio/81734/revise', '/api/open-editor' ] ) {
			const res = await call( p, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: '{}' } );
			expect( res.status, p ).toBe( 404 );
		}
	} );
	it( 'refuses picking the control', async () => {
		const res = await call( '/api/studio/81734/pick', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify( { id: 'control' } ) } );
		expect( res.status ).toBe( 403 );
	} );
} );

describe( 'sites', () => {
	it( 'lists the site with its run, and shows the site', async () => {
		const list = await ( await call( '/api/sites' ) ).json();
		expect( list ).toEqual( [ expect.objectContaining( { slug: 'acme', name: 'Acme', runs: 1 } ) ] );
		const site = await ( await call( '/api/sites/acme' ) ).json();
		expect( site.themeVersion ).toBe( '0.11.1' );
		expect( site.sessions.map( ( s: { seed: number } ) => s.seed ) ).toEqual( [ 81734 ] );
		expect( ( await call( '/api/sites/nope' ) ).status ).toBe( 404 );
	} );
	it( "gives each site's card its newest designs: where they stand and a drawn picture", async () => {
		const [ acme ] = await ( await call( '/api/sites' ) ).json();
		expect( acme.latest.seed ).toBe( 81734 );
		expect( [ 'choose', 'picked' ] ).toContain( acme.latest.stage );
		// The pick when there is one, else the critic's first pick; never the baseline or one not drawn.
		expect( acme.latest.cover ).toBe( `${ acme.latest.picked ?? 't1' }/desktop.png` );
	} );
	it( 'ties a run to its site', async () => {
		const detail = await ( await call( '/api/studio/81734' ) ).json();
		expect( detail.site ).toEqual( expect.objectContaining( { slug: 'acme', name: 'Acme' } ) );
		expect( detail.target ).toMatch( /acme[\\/]theme$/ );
	} );
	it( 'refuses a site name it cannot use', async () => {
		const res = await call( '/api/sites', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify( { name: 'x' } ) } );
		expect( res.status ).toBe( 400 );
	} );
} );

describe( 'steps 5 and 6', () => {
	it( 'reports no proposal before a pick and a sketch', async () => {
		const detail = await ( await call( '/api/studio/81734' ) ).json();
		expect( detail.build ).toEqual( { proposal: null, note: null, applied: false, ready: null } );
		expect( ( await call( '/api/studio/81734/sketch/t1' ) ).status ).toBe( 404 );
	} );
	it( 'serves the picked design\'s sketch without the token, sandboxed, and no other', async () => {
		const design = path.join( tmp, 'acme', 'design' );
		fs.mkdirSync( design, { recursive: true } );
		fs.writeFileSync( path.join( design, 't1.css' ), 'body { color: #111; }' );
		fs.writeFileSync( path.join( design, 't1.html' ), '<title>Proposal</title><link rel="stylesheet" href="t1.css"><h1>Hi</h1>' );
		fs.writeFileSync( path.join( design, 't2.css' ), '' );
		fs.writeFileSync( path.join( design, 't2.html' ), '<h1>Other</h1>' );
		const file = path.join( studioDir, 'studio.json' );
		const record = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		fs.writeFileSync( file, JSON.stringify( { ...record, picked: 't1' } ) );
		try {
			const detail = await ( await call( '/api/studio/81734' ) ).json();
			expect( detail.build.proposal ).toEqual( expect.objectContaining( { name: 't1', title: 'Proposal' } ) );
			const res = await call( '/api/studio/81734/sketch/t1', { headers: { 'x-bench-token': '' } } );
			expect( res.status ).toBe( 200 );
			expect( res.headers.get( 'content-security-policy' ) ).toMatch( /^sandbox;/ );
			expect( await res.text() ).toContain( 'body { color: #111; }' );
			expect( ( await call( '/api/studio/81734/sketch/t2' ) ).status ).toBe( 404 );
			expect( ( await call( '/api/studio/81734/sketch/..%2Ft1' ) ).status ).toBe( 403 );
		} finally {
			fs.writeFileSync( file, JSON.stringify( record ) );
		}
	} );
	it( 'says the site is not running yet, and needs the token for it', async () => {
		expect( await ( await call( '/api/sites/acme/preview' ) ).json() ).toEqual( { state: 'stopped', url: null, detail: '', log: [] } );
		expect( ( await call( '/api/sites/acme/preview', { method: 'POST', headers: { 'x-bench-token': '' } } ) ).status ).toBe( 401 );
		expect( ( await call( '/api/sites/acme/theme.zip', { headers: { 'x-bench-token': '' } } ) ).status ).toBe( 401 );
	} );
	it( 'refuses to set up or download a site before its design is applied', async () => {
		const res = await call( '/api/sites/acme/preview', { method: 'POST', headers: { origin: ORIGIN } } );
		expect( res.status ).toBe( 409 );
		expect( ( await call( '/api/sites/acme/theme.zip' ) ).status ).toBe( 409 );
	} );
} );
