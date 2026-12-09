import { Hono } from 'hono';
import type { BenchContext } from '../context.js';
import { preflight } from '../preflight.js';
import { scanSessions } from '../sessions.js';

export function projectRoutes( ctx: BenchContext ): Hono {
	const app = new Hono();
	app.get( '/project', async ( c ) => c.json( await preflight( ctx.target ) ) );
	app.get( '/studio/sessions', ( c ) => c.json( scanSessions( ctx.scan ).map( ( f ) => f.summary ) ) );
	return app;
}
