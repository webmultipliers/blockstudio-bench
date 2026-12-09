import { Hono } from 'hono';
import type { BenchContext } from '../context.js';
import { preflight } from '../preflight.js';
import { scanSessions } from '../sessions.js';
import { runProcess } from '../bridge/proc.js';
import { onPath } from '../runners/cli-adapter.js';

export function projectRoutes( ctx: BenchContext ): Hono {
	const app = new Hono();
	app.get( '/project', async ( c ) => {
		const report = await preflight( ctx.target );
		const agentCheck = report.checks.find( ( check ) => check.id === 'agents' );
		if ( agentCheck ) {
			agentCheck.ok = Boolean( ctx.agent );
			agentCheck.detail = ctx.agent ? `Bench will run: ${ ctx.agent.display }` : agentCheck.detail;
		}
		return c.json( { ...report, agent: ctx.agent ? { kind: ctx.agent.kind, display: ctx.agent.display } : null, running: ctx.orchestrator.status() } );
	} );
	// Opens the theme in VS Code with its `code` command, the one editor Bench may start.
	app.post( '/open-editor', async ( c ) => {
		const bin = onPath( 'code' );
		if ( ! bin ) {
			return c.json( { error: 'The `code` command is not installed. In VS Code: Command Palette → "Shell Command: Install \'code\' command in PATH".' }, 400 );
		}
		const result = await runProcess( bin, [ ctx.target ], { cwd: ctx.target, env: process.env, timeoutMs: 15_000 } );
		return result.ok ? c.json( { opened: ctx.target } ) : c.json( { error: result.error ?? result.stderr }, 500 );
	} );
	app.get( '/studio/sessions', ( c ) => c.json( scanSessions( ctx.scan ).map( ( f ) => f.summary ) ) );
	return app;
}
