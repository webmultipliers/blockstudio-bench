#!/usr/bin/env node
/**
 * npx blockstudio-bench [--target DIR] [--port 4173] [--studio DIR ...]
 *
 * Checks the target theme, then serves Bench on 127.0.0.1 only. If that
 * address and port cannot be had, it stops: it never falls back to
 * another interface or a random port the developer did not ask for.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { serve } from '@hono/node-server';
import { createApp } from '../src/server/index.js';
import { preflight } from '../src/server/preflight.js';
import { EventBus, makeRedactor } from '../src/server/stream.js';
import { Orchestrator } from '../src/server/orchestrator.js';
import { resolveAgent } from '../src/server/runners/cli-adapter.js';
import { themeCli } from '../src/server/bridge/theme-cli.js';

const HOST = '127.0.0.1';

const { values } = parseArgs( {
	options: {
		target: { type: 'string', default: process.cwd() },
		port: { type: 'string', default: '4173' },
		studio: { type: 'string', multiple: true, default: [] },
		agent: { type: 'string' },
		help: { type: 'boolean', short: 'h', default: false },
	},
} );

if ( values.help ) {
	console.log( `Usage: blockstudio-bench [--target THEME_DIR] [--port 4173] [--studio STUDIO_DIR ...]

  --target   A blockstudio-theme checkout (default: the current folder).
  --port     Port on 127.0.0.1 (default 4173). Bench stops if it is taken.
  --studio   A studio folder made with composer design -- --roll --studio=DIR,
             when it is not in the temp folder. Repeat for more.
  --agent    claude or codex: the CLI that draws and judges (default: DESIGN_AGENT
             if set, else claude, else codex). Each runs as its own process in
             its own studio folder.` );
	process.exit( 0 );
}

const port = Number( values.port );
if ( ! Number.isInteger( port ) || port < 1024 || port > 65535 ) {
	console.error( `--port must be a number from 1024 to 65535, not ${ values.port }.` );
	process.exit( 1 );
}

const target = path.resolve( values.target! );
if ( ! fs.existsSync( target ) ) {
	console.error( `--target ${ target } does not exist.` );
	process.exit( 1 );
}

const here = path.dirname( fileURLToPath( import.meta.url ) );
const clientDir = [ path.resolve( here, '../client' ), path.resolve( here, '../dist/client' ) ].find( ( dir ) => fs.existsSync( path.join( dir, 'index.html' ) ) ) ?? null;

const report = await preflight( target );
console.log( `Blockstudio Bench · theme ${ report.themeVersion ?? '(unknown)' } at ${ target }` );
for ( const check of report.checks ) {
	console.log( `  ${ check.ok ? '✓' : check.level === 'error' ? '✗' : '!' } ${ check.label }: ${ check.detail }${ check.ok || ! check.fix ? '' : `\n      ${ check.fix }` }` );
}
if ( ! report.ready ) {
	console.log( '\nThe theme does not meet the contract; Bench opens to show what is missing.' );
}

if ( values.agent && ! [ 'claude', 'codex' ].includes( values.agent ) ) {
	console.error( '--agent must be claude or codex. For any other command, set DESIGN_AGENT.' );
	process.exit( 1 );
}
let agent: ReturnType<typeof resolveAgent> = null;
try {
	agent = resolveAgent( values.agent );
} catch ( error ) {
	console.error( `DESIGN_AGENT could not be read: ${ ( error as Error ).message }` );
	process.exit( 1 );
}
console.log( agent ? `  ✓ Agent: ${ agent.display }` : `  ! No agent CLI${ values.agent ? ` (${ values.agent } not found)` : '' }: Bench can review studios but not run them. Install claude or codex, or set DESIGN_AGENT.` );

const token = crypto.randomBytes( 24 ).toString( 'base64url' );
const origin = `http://${ HOST }:${ port }`;
const redact = makeRedactor( process.env, [ token ] );
const bus = new EventBus( redact );
const orchestrator = new Orchestrator( {
	target,
	agent,
	bus,
	env: process.env,
	theme: themeCli( target, process.env, ( line ) => bus.emit( { type: 'log', data: `[theme] ${ line }` } ) ),
} );
const app = createApp( {
	target,
	scan: { target, studios: ( values.studio ?? [] ).map( ( dir ) => path.resolve( dir ) ) },
	bus,
	orchestrator,
	agent,
	token,
	origin,
	hosts: [ `${ HOST }:${ port }` ],
	clientDir,
} );

const server = serve( { fetch: app.fetch, hostname: HOST, port }, ( info ) => {
	if ( info.address !== HOST ) {
		console.error( `Bound to ${ info.address }, not ${ HOST }. Stopping.` );
		process.exit( 1 );
	}
	console.log( `\nBench: ${ origin }\nSession token (the page holds it already): ${ token }${ clientDir ? '' : '\nThe UI is not built: run npm run build.' }` );
} );
server.on( 'error', ( error: NodeJS.ErrnoException ) => {
	console.error( error.code === 'EADDRINUSE' ? `${ HOST }:${ port } is in use. Stop what holds it or pass --port.` : `Could not listen on ${ HOST }:${ port }: ${ error.message }` );
	process.exit( 1 );
} );
