/**
 * `studio test`: the site's browser tests, run against the site as Cove
 * serves it, with nothing to install in the theme.
 *
 * The theme ships its browser checks (`tests/*.spec.js`, Playwright with
 * axe) and a package.json for them, but a site Bench makes has no
 * node_modules in theme/, so `npx playwright test` there fails and a build
 * could end with "the browser tests weren't run". Bench already carries the
 * same Playwright and axe the theme pins, so it runs the theme's own specs
 * and config with them:
 *
 *   - its own `@playwright/test` command, with NODE_PATH pointing at Bench's
 *     node_modules so the theme's `require( '@playwright/test' )` and
 *     `require( '@axe-core/playwright' )` find the same copies (one copy of
 *     Playwright, or it refuses to run). When theme/node_modules has its
 *     own, that copy runs instead and NODE_PATH is left alone;
 *   - a config in a temporary folder that spreads the theme's
 *     playwright.config.js and changes only where it runs: the site's
 *     address, Cove's local certificate accepted, the results kept out of
 *     the theme, and a sign-in from `cove login` (a one-time link) in place
 *     of the theme's password sign-in, which needs a password Bench does
 *     not know;
 *   - only `tests/demo.spec.js` by default: the site's own pages and its
 *     main task. `tests/theme.spec.js` needs the fixtures `tests/fixtures.sh`
 *     writes into WordPress, which do not belong on a site the owner looks
 *     at; CI runs it on a throwaway install.
 *
 * Both projects run, desktop and phone, as the theme's config defines them.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { runProcess, type ProcResult } from './bridge/proc.js';

export class SiteTestError extends Error {}

export interface SiteTestOptions {
	/** The site's folder: the one holding theme/ and bench.json. */
	site: string;
	/** The site's address; without it, `cove url <slug>`, then https://<slug>.localhost. */
	url?: string;
	/** Spec files, relative to theme/ (default tests/demo.spec.js). */
	specs?: string[];
	env?: NodeJS.ProcessEnv;
	/** The `cove` command (BENCH_COVE, else cove). */
	cove?: string;
	onLine?: ( line: string ) => void;
}

export interface SiteTestResult {
	ok: boolean;
	url: string;
	passed: number;
	failed: number;
	skipped: number;
	summary: string;
}

const require = createRequire( import.meta.url );

/** The site's Cove name: bench.json's slug, else the folder's name. */
export function siteSlug( site: string ): string {
	try {
		const slug = ( JSON.parse( fs.readFileSync( path.join( site, 'bench.json' ), 'utf8' ) ) as { slug?: unknown } ).slug;
		if ( typeof slug === 'string' && /^[a-z0-9-]+$/.test( slug ) ) {
			return slug;
		}
	} catch {
		// no bench.json: a site made by hand
	}
	return path.basename( site );
}

/** The Playwright test command to run, and the NODE_PATH it needs ('' when the theme brings its own). */
export function playwrightFor( theme: string ): { cli: string; nodePath: string } {
	const own = path.join( theme, 'node_modules', '@playwright', 'test', 'cli.js' );
	if ( fs.existsSync( own ) ) {
		return { cli: own, nodePath: '' };
	}
	const pkg = require.resolve( '@playwright/test/package.json' );
	// …/node_modules/@playwright/test/package.json → …/node_modules
	return { cli: path.join( path.dirname( pkg ), 'cli.js' ), nodePath: path.resolve( path.dirname( pkg ), '..', '..' ) };
}

const firstUrl = ( text: string ) => /https?:\/\/\S+/.exec( text.replace( /\x1b\[[0-9;]*[A-Za-z]/g, '' ) )?.[ 0 ]?.replace( /[)\].,]+$/, '' ) ?? null;

/** The config Bench runs the theme's tests with: the theme's own, pointed at the site. */
export function configSource( theme: string, specs: string[], url: string, out: string ): string {
	const j = JSON.stringify;
	return `// Written by Blockstudio Bench for one run of \`studio test\`; deleted after it.
const path = require( 'node:path' );
const base = require( ${ j( path.join( theme, 'playwright.config.js' ) ) } );
const executablePath = process.env.BENCH_CHROMIUM || undefined;
const use = ( u ) => ( { ...u, baseURL: ${ j( url ) }, ignoreHTTPSErrors: true, trace: 'off', ...( executablePath ? { launchOptions: { ...( u && u.launchOptions ), executablePath } } : {} ) } );
module.exports = {
	...base,
	testDir: ${ j( path.join( theme, 'tests' ) ) },
	testMatch: ${ j( specs.map( ( s ) => path.basename( s ) ) ) },
	globalSetup: path.join( __dirname, 'sign-in.cjs' ),
	outputDir: ${ j( path.join( out, 'results' ) ) },
	reporter: [ [ 'list' ], [ 'json', { outputFile: ${ j( path.join( out, 'report.json' ) ) } } ] ],
	retries: 0,
	use: use( base.use ),
	projects: ( base.projects || [ { name: 'desktop' } ] ).map( ( p ) => ( { ...p, use: use( p.use ) } ) ),
};
`;
}

/** The sign-in Bench runs instead of the theme's: Cove's one-time link, saved where the theme's tests look for it. */
export function signInSource( theme: string ): string {
	const j = JSON.stringify;
	return `// Written by Blockstudio Bench: sign in with Cove's one-time link, not a password.
const fs = require( 'node:fs' );
const { chromium } = require( '@playwright/test' );
module.exports = async () => {
	const link = process.env.BENCH_LOGIN_URL;
	let statePath = '';
	try {
		statePath = require( ${ j( path.join( theme, 'tests', 'global-setup.js' ) ) } ).statePath || '';
	} catch {
		return;
	}
	if ( ! link || ! statePath ) {
		return;
	}
	const browser = await chromium.launch( { executablePath: process.env.BENCH_CHROMIUM || undefined } );
	try {
		const page = await browser.newPage( { ignoreHTTPSErrors: true } );
		await page.goto( link );
		await page.waitForURL( /wp-admin/, { timeout: 30000 } );
		fs.writeFileSync( statePath, JSON.stringify( await page.context().storageState() ) );
	} catch ( error ) {
		console.warn( 'Could not sign in with the Cove link, so tests that need a signed-in editor will fail: ' + error.message );
	} finally {
		await browser.close();
	}
};
`;
}

interface JsonReport {
	stats?: { expected?: number; unexpected?: number; flaky?: number; skipped?: number };
}

/** Run the site's browser tests. Throws only when they cannot start; failing tests come back as ok: false. */
export async function runSiteTests( options: SiteTestOptions ): Promise<SiteTestResult> {
	const env = { ...( options.env ?? process.env ) };
	const cove = options.cove ?? env.BENCH_COVE ?? 'cove';
	const site = path.resolve( options.site );
	const theme = path.join( site, 'theme' );
	if ( ! fs.existsSync( path.join( theme, 'playwright.config.js' ) ) ) {
		throw new SiteTestError( `${ theme } has no playwright.config.js, so there are no browser tests to run. Is this a Bench site's folder?` );
	}
	const specs = options.specs?.length ? options.specs : [ 'tests/demo.spec.js' ];
	for ( const spec of specs ) {
		if ( ! fs.existsSync( path.join( theme, spec ) ) ) {
			throw new SiteTestError( `${ path.join( theme, spec ) } does not exist.` );
		}
	}
	const slug = siteSlug( site );
	const quiet = async ( args: string[] ): Promise<ProcResult | null> => {
		const r = await runProcess( cove, args, { cwd: site, env, timeoutMs: 60_000 } );
		return r.error ? null : r;
	};
	let url = options.url;
	if ( ! url ) {
		const r = await quiet( [ 'url', slug ] );
		url = ( r?.ok && firstUrl( r.stdout ) ) || `https://${ slug }.localhost`;
	}
	url = url.replace( /\/+$/, '' );
	if ( ! ( await answers( url ) ) ) {
		throw new SiteTestError( `Nothing answers at ${ url }. Set the site up in Cove first (Bench's Test step, "Set up"), then run this again.` );
	}
	const login = options.url ? null : await quiet( [ 'login', slug, '--plain' ] );
	const loginUrl = login?.ok ? firstUrl( login.stdout ) : null;

	const out = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-test-' ) );
	try {
		fs.writeFileSync( path.join( out, 'playwright.config.cjs' ), configSource( theme, specs, url, out ) );
		fs.writeFileSync( path.join( out, 'sign-in.cjs' ), signInSource( theme ) );
		const { cli, nodePath } = playwrightFor( theme );
		const runEnv: NodeJS.ProcessEnv = { ...env, SITE_URL: url, IGNORE_HTTPS_ERRORS: '1', FORCE_COLOR: '0' };
		if ( nodePath ) {
			runEnv.NODE_PATH = [ nodePath, env.NODE_PATH ].filter( Boolean ).join( path.delimiter );
		}
		if ( loginUrl ) {
			runEnv.BENCH_LOGIN_URL = loginUrl;
		}
		const r = await runProcess( process.execPath, [ cli, 'test', `--config=${ path.join( out, 'playwright.config.cjs' ) }` ], { cwd: theme, env: runEnv, timeoutMs: 900_000, onLine: options.onLine } );
		let stats: JsonReport[ 'stats' ] = {};
		try {
			stats = ( JSON.parse( fs.readFileSync( path.join( out, 'report.json' ), 'utf8' ) ) as JsonReport ).stats ?? {};
		} catch {
			throw new SiteTestError( `Playwright did not finish a run (${ r.timedOut ? 'timed out' : `exit ${ r.code }` }): ${ ( r.stderr || r.stdout || r.error || '' ).trim().split( '\n' ).slice( -5 ).join( ' / ' ) }` );
		}
		const passed = ( stats.expected ?? 0 ) + ( stats.flaky ?? 0 );
		const failed = stats.unexpected ?? 0;
		const skipped = stats.skipped ?? 0;
		const ok = r.ok && failed === 0 && passed > 0;
		const summary = `Browser tests (${ specs.join( ', ' ) }, desktop and phone) at ${ url }: ${ passed } passed, ${ failed } failed${ skipped ? `, ${ skipped } skipped` : '' }.${ ok ? '' : passed === 0 && failed === 0 ? ' No test ran, which is not a pass.' : ' The site is not done until they pass.' }`;
		return { ok, url, passed, failed, skipped, summary };
	} finally {
		fs.rmSync( out, { recursive: true, force: true } );
	}
}

/** Whether anything answers at the address, Cove's local certificate accepted. */
async function answers( url: string ): Promise<boolean> {
	const { request } = await import( 'playwright' );
	const context = await request.newContext( { ignoreHTTPSErrors: true } );
	try {
		const response = await context.get( url + '/', { timeout: 15_000, maxRedirects: 5 } );
		return response.status() < 500;
	} catch {
		return false;
	} finally {
		await context.dispose();
	}
}
