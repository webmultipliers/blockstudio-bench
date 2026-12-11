// `studio test`: the theme's own Playwright config and specs, run with
// Bench's Playwright, against a site, with nothing installed in theme/.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configSource, playwrightFor, runSiteTests, siteSlug, SiteTestError } from '../src/server/site-test.js';

let server: http.Server;
let url = '';
let site = '';

// A theme's test setup as blockstudio-theme ships it: a config that reads
// SITE_URL and IGNORE_HTTPS_ERRORS, a password sign-in Bench must replace,
// and specs that require @playwright/test and @axe-core/playwright by name.
function makeSite( spec: string ): string {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-site-test-' ) );
	const theme = path.join( dir, 'theme' );
	fs.mkdirSync( path.join( theme, 'tests' ), { recursive: true } );
	fs.writeFileSync( path.join( dir, 'bench.json' ), JSON.stringify( { slug: 'sample-site' } ) );
	fs.writeFileSync( path.join( theme, 'playwright.config.js' ), `const { defineConfig, devices } = require( '@playwright/test' );
module.exports = defineConfig( {
	testDir: 'tests',
	globalSetup: require.resolve( './tests/global-setup.js' ),
	use: { baseURL: process.env.SITE_URL || 'http://127.0.0.1:8080', ignoreHTTPSErrors: process.env.IGNORE_HTTPS_ERRORS === '1' },
	projects: [ { name: 'desktop', use: { ...devices[ 'Desktop Chrome' ] } }, { name: 'phone', use: { ...devices[ 'Pixel 7' ] } } ],
} );
` );
	fs.writeFileSync( path.join( theme, 'tests', 'global-setup.js' ), `module.exports = async () => { throw new Error( 'the password sign-in ran' ); };
module.exports.statePath = require( 'node:path' ).join( require( 'node:os' ).tmpdir(), 'bench-site-test-state.json' );
` );
	fs.writeFileSync( path.join( theme, 'tests', 'demo.spec.js' ), spec );
	fs.writeFileSync( path.join( theme, 'tests', 'theme.spec.js' ), `const { test } = require( '@playwright/test' ); test( 'needs fixtures', () => { throw new Error( 'theme.spec ran' ); } );` );
	return dir;
}

const PASSING = `const { test, expect } = require( '@playwright/test' );
const { default: AxeBuilder } = require( '@axe-core/playwright' );
test( 'home', async ( { page } ) => {
	await page.goto( '/' );
	await expect( page.locator( 'h1' ) ).toHaveText( 'Sample' );
	const { violations } = await new AxeBuilder( { page } ).analyze();
	expect( violations.map( ( v ) => v.id ) ).toEqual( [] );
} );
`;

beforeAll( async () => {
	server = http.createServer( ( _req, res ) => {
		res.writeHead( 200, { 'content-type': 'text/html' } );
		res.end( '<!doctype html><html lang="en"><head><title>Sample</title></head><body><main><h1>Sample</h1></main></body></html>' );
	} );
	await new Promise<void>( ( resolve ) => server.listen( 0, '127.0.0.1', resolve ) );
	url = `http://127.0.0.1:${ ( server.address() as AddressInfo ).port }`;
} );

afterAll( () => {
	server.close();
	if ( site ) {
		fs.rmSync( site, { recursive: true, force: true } );
	}
} );

describe( 'studio test', () => {
	it( 'uses the site name Bench gave it', () => {
		site = makeSite( PASSING );
		expect( siteSlug( site ) ).toBe( 'sample-site' );
	} );

	it( "runs with Bench's Playwright when the theme has none of its own", () => {
		const { cli, nodePath } = playwrightFor( path.join( site, 'theme' ) );
		expect( cli ).toMatch( /@playwright[\\/]test[\\/]cli\.js$/ );
		expect( fs.existsSync( path.join( nodePath, '@axe-core', 'playwright' ) ) ).toBe( true );
	} );

	it( "keeps the theme's config but points it at the site", () => {
		const source = configSource( '/x/theme', [ 'tests/demo.spec.js' ], 'https://a.localhost', '/tmp/out' );
		expect( source ).toContain( 'require( "/x/theme/playwright.config.js" )' );
		expect( source ).toContain( 'ignoreHTTPSErrors: true' );
		expect( source ).toContain( 'testMatch: ["demo.spec.js"]' );
	} );

	it( 'runs the site spec at desktop and phone, and only that spec', async () => {
		const lines: string[] = [];
		const result = await runSiteTests( { site, url, onLine: ( l ) => lines.push( l ) } );
		expect( result.summary, lines.join( '\n' ) ).toContain( '2 passed, 0 failed' );
		expect( result.ok ).toBe( true );
		expect( fs.readdirSync( path.join( site, 'theme' ) ).sort() ).toEqual( [ 'playwright.config.js', 'tests' ] );
	}, 120_000 );

	it( 'reports a failing test as a failure, not a pass', async () => {
		fs.writeFileSync( path.join( site, 'theme', 'tests', 'demo.spec.js' ), PASSING.replace( "'Sample' )", "'Something else' )" ) );
		const result = await runSiteTests( { site, url } );
		expect( result.ok ).toBe( false );
		expect( result.summary ).toContain( '0 passed, 2 failed' );
	}, 120_000 );

	it( 'refuses when nothing answers at the address', async () => {
		await expect( runSiteTests( { site, url: 'http://127.0.0.1:9' } ) ).rejects.toThrow( SiteTestError );
	} );
} );
