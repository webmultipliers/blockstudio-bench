import { Hono } from 'hono';
import type { SiteDetail } from '../../shared/types.js';
import type { BenchContext } from '../context.js';
import { CONTRACT } from '../contract.js';
import { preflight, themeChecks } from '../preflight.js';
import { scanSessions } from '../sessions.js';
import { readSite, SiteError, sitePaths } from '../sites.js';
import { themeZip, ZipError } from '../theme-zip.js';

export function projectRoutes( ctx: BenchContext ): Hono {
	const app = new Hono();
	app.onError( ( error, c ) => c.json( { error: error.message }, error instanceof SiteError || error instanceof SyntaxError || error instanceof ZipError ? 400 : 500 ) );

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

	// Step 6: the site in a throwaway WordPress on this computer.
	app.get( '/sites/:slug/preview', ( c ) => c.json( ctx.previews.status( readySite( c.req.param( 'slug' ) ).meta.slug ) ) );
	app.post( '/sites/:slug/preview', async ( c ) => {
		const { meta, paths } = readySite( c.req.param( 'slug' ) );
		return c.json( await ctx.previews.start( meta.slug, paths.theme ), 202 );
	} );
	app.post( '/sites/:slug/preview/stop', ( c ) => {
		const { meta } = readySite( c.req.param( 'slug' ) );
		ctx.previews.stop( meta.slug );
		return c.json( ctx.previews.status( meta.slug ) );
	} );

	// Step 6: the theme as a zip to upload to any WordPress.
	app.get( '/sites/:slug/theme.zip', async ( c ) => {
		const { meta, paths } = readySite( c.req.param( 'slug' ) );
		ctx.bus.emit( { type: 'log', data: `[${ meta.slug }] Building the theme zip (composer install --no-dev)…` } );
		const zip = await themeZip( paths.theme, meta.slug, process.env, ( line ) => ctx.bus.emit( { type: 'log', data: `[${ meta.slug }] ${ line }` } ) );
		ctx.bus.emit( { type: 'log', data: `[${ meta.slug }] Theme zip ready (${ Math.round( zip.length / 1024 ) } KB).` } );
		return c.body( new Uint8Array( zip ), 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${ meta.slug }-theme.zip"` } );
	} );

	// Opens a site's theme in VS Code with its `code` command, the one editor Bench may start.
	return app;
}
