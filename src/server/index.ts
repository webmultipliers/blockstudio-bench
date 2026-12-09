/**
 * The Bench server: the API under /api and the built UI at /.
 *
 * Three locks on the door, because any web page the developer opens can
 * send requests to 127.0.0.1:
 *  - the Host header must name this server (no DNS rebinding);
 *  - a request from another origin is refused (Origin, Sec-Fetch-Site);
 *  - the API wants the per-launch token, which only the served UI holds.
 * Pictures and candidate pages are loaded by <img> and <iframe>, which
 * cannot send a header, so they skip the token but keep the other two and
 * are marked same-origin only.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { BenchContext } from './context.js';
import { projectRoutes } from './routes/project.js';
import { studioRoutes } from './routes/studio.js';

export const UI_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

const TOKENLESS = /^\/api\/studio\/\d{1,9}\/(images\/|preview\/)/;

export function tokensMatch( given: string | undefined, token: string ): boolean {
	if ( ! given ) {
		return false;
	}
	const a = Buffer.from( given );
	const b = Buffer.from( token );
	return a.length === b.length && crypto.timingSafeEqual( a, b );
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

export function createApp( ctx: BenchContext ): Hono {
	const app = new Hono();

	app.use( '*', async ( c, next ) => {
		const host = c.req.header( 'host' ) ?? '';
		if ( ! ctx.hosts.includes( host ) ) {
			return c.text( 'Unknown host', 403 );
		}
		await next();
		c.header( 'X-Content-Type-Options', 'nosniff' );
		c.header( 'Referrer-Policy', 'no-referrer' );
	} );

	app.use( '/api/*', async ( c, next ) => {
		const origin = c.req.header( 'origin' );
		if ( origin && origin !== ctx.origin ) {
			return c.json( { error: 'Cross-origin request refused' }, 403 );
		}
		if ( c.req.header( 'sec-fetch-site' ) === 'cross-site' ) {
			return c.json( { error: 'Cross-site request refused' }, 403 );
		}
		const isEvents = c.req.path === '/api/events';
		const tokenless = c.req.method === 'GET' && TOKENLESS.test( c.req.path );
		const given = isEvents ? c.req.query( 'token' ) : c.req.header( 'x-bench-token' );
		if ( ! tokenless && ! tokensMatch( given, ctx.token ) ) {
			return c.json( { error: 'Missing or wrong X-Bench-Token. Reload Bench from the address it printed.' }, 401 );
		}
		await next();
		c.header( 'Cross-Origin-Resource-Policy', 'same-origin' );
	} );

	app.route( '/api', projectRoutes( ctx ) );
	app.route( '/api/studio', studioRoutes( ctx ) );

	app.get( '/api/events', ( c ) =>
		streamSSE( c, async ( stream ) => {
			const unsubscribe = ctx.bus.subscribe( ( line ) => {
				void stream.writeSSE( { data: line } );
			} );
			stream.onAbort( unsubscribe );
			await stream.writeSSE( { data: JSON.stringify( { type: 'log', data: 'Connected. Milestone 1 reads studios; it runs no commands.' } ) } );
			while ( ! stream.aborted ) {
				await stream.sleep( 15000 );
				await stream.writeSSE( { event: 'ping', data: '' } );
			}
		} )
	);

	app.all( '/api/*', ( c ) => c.json( { error: 'Not found' }, 404 ) );

	app.get( '*', ( c ) => {
		const dir = ctx.clientDir;
		c.header( 'Content-Security-Policy', UI_CSP );
		if ( ! dir ) {
			return c.text( 'Bench UI is not built. Run npm run build.', 503 );
		}
		const rel = decodeURIComponent( c.req.path ).replace( /^\/+/, '' );
		let file = path.join( dir, rel );
		if ( ! file.startsWith( dir + path.sep ) || ! fs.existsSync( file ) || ! fs.statSync( file ).isFile() ) {
			file = path.join( dir, 'index.html' );
		}
		const ext = path.extname( file );
		if ( ext === '.html' ) {
			const html = fs.readFileSync( file, 'utf8' ).replace( '%BENCH_TOKEN%', ctx.token );
			return c.body( html, 200, { 'Content-Type': TYPES[ '.html' ]!, 'Cache-Control': 'no-store' } );
		}
		return c.body( fs.readFileSync( file ), 200, { 'Content-Type': TYPES[ ext ] ?? 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' } );
	} );

	return app;
}
