import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/index.js';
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
		bench: new Workbench( { sites, agent: null, bus, env: {} } ),
		bus,
		agent: null,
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
		expect( ( await call( '/api/studio/sessions', { headers: { host: 'evil.test:4173' } } ) ).status ).toBe( 403 );
	} );
	it( 'refuses a request without the token', async () => {
		expect( ( await call( '/api/studio/sessions', { headers: { 'x-bench-token': '' } } ) ).status ).toBe( 401 );
	} );
	it( 'refuses another origin even with the token', async () => {
		expect( ( await call( '/api/studio/sessions', { method: 'POST', headers: { origin: 'http://localhost:3000' } } ) ).status ).toBe( 403 );
	} );
	it( 'refuses a cross-site fetch', async () => {
		expect( ( await call( '/api/studio/sessions', { headers: { 'sec-fetch-site': 'cross-site' } } ) ).status ).toBe( 403 );
	} );
	it( 'refuses a POST without the token', async () => {
		expect( ( await call( '/api/studio/roll', { method: 'POST', headers: { 'x-bench-token': 'nope', origin: ORIGIN } } ) ).status ).toBe( 401 );
	} );
} );

describe( 'reading a studio', () => {
	it( 'lists the fixture run', async () => {
		const list = await ( await call( '/api/studio/sessions' ) ).json();
		expect( list ).toEqual( [ expect.objectContaining( { seed: 81734, isolation: 'prompt-only', candidates: 5, measured: true, judged: true, picked: null, source: 'studio' } ) ] );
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
	} );
} );

describe( 'actions', () => {
	it( 'rejects a roll with no brief before running anything', async () => {
		const res = await call( '/api/studio/roll', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify( { brief: 'short' } ) } );
		expect( res.status ).toBe( 400 );
	} );
	it( 'rejects a retry of a candidate that passed', async () => {
		const res = await call( '/api/studio/81734/retry', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify( { ids: [ 't1' ] } ) } );
		expect( res.status ).toBe( 400 );
		expect( ( await res.json() ).error ).toMatch( /t3, t4/ );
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
	it( 'ties a run to its site', async () => {
		const detail = await ( await call( '/api/studio/81734' ) ).json();
		expect( detail.site ).toEqual( expect.objectContaining( { slug: 'acme', name: 'Acme' } ) );
		expect( detail.target ).toMatch( /acme[\\/]theme$/ );
	} );
	it( 'wants a site for a new run, and a site that exists', async () => {
		const post = ( body: unknown ) => call( '/api/studio/roll', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify( body ) } );
		expect( ( await post( { brief: 'Acme makes anvils for roadrunners.' } ) ).status ).toBe( 400 );
		expect( ( await post( { site: 'nope', brief: 'Acme makes anvils for roadrunners.' } ) ).status ).toBe( 400 );
		expect( ( await post( { site: 'acme', seed: 81734, brief: 'Acme makes anvils for roadrunners.' } ) ).status ).toBe( 409 );
	} );
	it( 'refuses a site name it cannot use', async () => {
		const res = await call( '/api/sites', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify( { name: 'x' } ) } );
		expect( res.status ).toBe( 400 );
	} );
} );
