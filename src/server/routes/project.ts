import { Hono } from 'hono';
import type { SiteDetail } from '../../shared/types.js';
import type { BenchContext } from '../context.js';
import { CONTRACT } from '../contract.js';
import { preflight, themeChecks } from '../preflight.js';
import { scanSessions } from '../sessions.js';
import { readSite, SiteError, sitePaths } from '../sites.js';
import { runProcess } from '../bridge/proc.js';
import { onPath } from '../runners/cli-adapter.js';

export function projectRoutes( ctx: BenchContext ): Hono {
	const app = new Hono();
	app.onError( ( error, c ) => c.json( { error: error.message }, error instanceof SiteError || error instanceof SyntaxError ? 400 : 500 ) );

	app.get( '/project', async ( c ) => {
		const report = await preflight();
		return c.json( {
			workspace: ctx.bench.workspace,
			contract: { commit: CONTRACT.commit, accepts: `>= ${ CONTRACT.min } < ${ CONTRACT.below }` },
			checks: report.checks,
			ready: report.checks.every( ( check ) => check.ok || check.level !== 'error' ),
			agent: ctx.agent ? { kind: ctx.agent.kind, display: ctx.agent.display } : null,
			running: ctx.bench.status(),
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

	// Opens a site's theme in VS Code with its `code` command, the one editor Bench may start.
	app.post( '/open-editor', async ( c ) => {
		const body = ( await c.req.json() ) as { site?: unknown };
		const meta = typeof body.site === 'string' ? readSite( ctx.bench.workspace, body.site ) : null;
		if ( ! meta ) {
			throw new SiteError( 'No such site.' );
		}
		const theme = sitePaths( ctx.bench.workspace, meta.slug ).theme;
		const bin = onPath( 'code' );
		if ( ! bin ) {
			return c.json( { error: 'The `code` command is not installed. In VS Code: Command Palette → "Shell Command: Install \'code\' command in PATH".' }, 400 );
		}
		const result = await runProcess( bin, [ '--new-window', theme ], { cwd: theme, env: process.env, timeoutMs: 15_000 } );
		return result.ok ? c.json( { opened: theme } ) : c.json( { error: result.error ?? result.stderr }, 500 );
	} );

	app.get( '/studio/sessions', ( c ) => c.json( scanSessions( ctx.bench.scan() ).map( ( f ) => f.summary ) ) );
	return app;
}
