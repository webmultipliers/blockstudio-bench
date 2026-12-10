import { Hono } from 'hono';
import type { SiteDetail } from '../../shared/types.js';
import type { BenchContext } from '../context.js';
import { CONTRACT } from '../contract.js';
import { preflight, themeChecks } from '../preflight.js';
import { scanSessions } from '../sessions.js';
import { readSite, SiteError, sitePaths } from '../sites.js';
import { themeZip, ZipError } from '../theme-zip.js';
import { readiness } from '../build.js';
import { PreviewError } from '../preview.js';
import { takeScreenshot } from '../screenshot.js';

class NotReady extends Error {}

export function projectRoutes( ctx: BenchContext ): Hono {
	const app = new Hono();
	app.onError( ( error, c ) => c.json( { error: error.message }, error instanceof NotReady ? 409 : error instanceof SiteError || error instanceof SyntaxError || error instanceof ZipError || error instanceof PreviewError ? 400 : 500 ) );

	const readySite = ( slug: string ) => {
		const meta = readSite( ctx.bench.workspace, slug );
		if ( ! meta ) {
			throw new SiteError( 'No such site.' );
		}
		if ( meta.setup.state !== 'ready' ) {
			throw new SiteError( `${ meta.name } is not set up yet.` );
		}
		return { meta, paths: sitePaths( ctx.bench.workspace, slug ) };
	};

	app.get( '/project', async ( c ) => {
		const report = await preflight();
		return c.json( {
			workspace: ctx.bench.workspace,
			contract: { commit: CONTRACT.commit, accepts: `>= ${ CONTRACT.min } < ${ CONTRACT.below }` },
			checks: report.checks,
			ready: report.checks.every( ( check ) => check.ok || check.level !== 'error' ),
		} );
	} );

	app.get( '/sites', ( c ) => c.json( ctx.bench.summaries() ) );

	app.post( '/sites', async ( c ) => {
		const body = ( await c.req.json() ) as { name?: unknown };
		const meta = await ctx.bench.sites.create( typeof body.name === 'string' ? body.name : '' );
		return c.json( { slug: meta.slug }, 201 );
	} );

	app.get( '/sites/:slug', ( c ) => {
		const slug = c.req.param( 'slug' );
		const summary = ctx.bench.summaries().find( ( s ) => s.slug === slug );
		if ( ! summary ) {
			return c.json( { error: 'No such site.' }, 404 );
		}
		const theme = summary.setup.state === 'ready' ? themeChecks( summary.theme, summary.themeTag ) : { themeVersion: null, checks: [], ready: false };
		const sessions = scanSessions( ctx.bench.scan() )
			.filter( ( f ) => f.summary.site === slug )
			.map( ( f ) => f.summary );
		const detail: SiteDetail = { ...summary, ...theme, sessions };
		return c.json( detail );
	} );

	app.post( '/sites/:slug/setup', ( c ) => {
		ctx.bench.sites.resume( c.req.param( 'slug' ) );
		return c.json( { started: true }, 202 );
	} );

	// Step 6: the site in Cove, once the theme's check and the design check pass.
	const built = async ( site: string ) => {
		const r = await readiness( site, process.env );
		if ( ! r.passed ) {
			throw new NotReady( `Claude is still building the site: the site check finds ${ r.problems.length } thing${ r.problems.length === 1 ? '' : 's' } left. Try again when it passes.` );
		}
	};
	// The theme's screenshot.png, from the site in Cove or else the sketch. A failure is logged, never fatal.
	const screenshot = async ( slug: string, site: string, url: string | null ) => {
		const log = ( line: string ) => ctx.bus.emit( { type: 'log', data: `[${ slug }] ${ line }` } );
		try {
			const from = await takeScreenshot( site, url );
			if ( from ) {
				log( `screenshot.png taken from the ${ from === 'site' ? 'home page in Cove' : "proposal's sketch" } (1200×900).` );
			}
		} catch ( error ) {
			log( `Could not take screenshot.png, keeping the one there: ${ String( ( error as Error ).message ).split( '\n' )[ 0 ] }` );
		}
	};
	app.get( '/sites/:slug/preview', async ( c ) => {
		const { meta, paths } = readySite( c.req.param( 'slug' ) );
		return c.json( await ctx.previews.status( meta.slug, paths.theme ) );
	} );
	app.post( '/sites/:slug/preview', async ( c ) => {
		const { meta, paths } = readySite( c.req.param( 'slug' ) );
		await built( paths.root );
		const state = await ctx.previews.start( meta.slug, paths.theme );
		if ( state.state === 'ready' ) {
			await screenshot( meta.slug, paths.root, state.url );
		}
		return c.json( state );
	} );
	app.post( '/sites/:slug/preview/login', async ( c ) => {
		const { meta, paths } = readySite( c.req.param( 'slug' ) );
		return c.json( { url: await ctx.previews.login( meta.slug, paths.theme ) } );
	} );

	// Step 6: the theme as a zip to upload to any WordPress.
	app.get( '/sites/:slug/theme.zip', async ( c ) => {
		const { meta, paths } = readySite( c.req.param( 'slug' ) );
		await built( paths.root );
		const cove = await ctx.previews.status( meta.slug, paths.theme );
		await screenshot( meta.slug, paths.root, cove.state === 'ready' ? cove.url : null );
		ctx.bus.emit( { type: 'log', data: `[${ meta.slug }] Building the theme zip (composer install --no-dev)…` } );
		const zip = await themeZip( paths.theme, meta.slug, process.env, ( line ) => ctx.bus.emit( { type: 'log', data: `[${ meta.slug }] ${ line }` } ) );
		ctx.bus.emit( { type: 'log', data: `[${ meta.slug }] Theme zip ready (${ Math.round( zip.length / 1024 ) } KB).` } );
		return c.body( new Uint8Array( zip ), 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${ meta.slug }-theme.zip"` } );
	} );

	// Opens a site's theme in VS Code with its `code` command, the one editor Bench may start.
	return app;
}
