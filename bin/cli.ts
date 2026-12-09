#!/usr/bin/env node
/**
 * npm start [-- --workspace DIR] [--port 4173]
 *
 * Checks this computer's tools, then serves Bench on 127.0.0.1 only. If that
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
import { defaultWorkspace, listSites, moveLooseSites, refreshGuide, Sites, THEME_SOURCE } from '../src/server/sites.js';
import { Workbench } from '../src/server/workbench.js';
import { Previews } from '../src/server/preview.js';

const HOST = '127.0.0.1';

const { values } = parseArgs( {
	options: {
		workspace: { type: 'string' },
		port: { type: 'string', default: '4173' },
		'theme-source': { type: 'string' },
		help: { type: 'boolean', short: 'h', default: false },
	},
} );

if ( values.help ) {
	console.log( `Usage: npm start [-- --workspace DIR] [--port 4173]

  --workspace     Where Bench makes a folder for each site (default: sites/ in
                  the folder blockstudio-bench was cloned into, the one VS Code
                  has open).
  --port          Port on 127.0.0.1 (default 4173). Bench stops if it is taken.
  --theme-source  Where to get blockstudio-theme (default: its GitHub repository).` );
	process.exit( 0 );
}

const port = Number( values.port );
if ( ! Number.isInteger( port ) || port < 1024 || port > 65535 ) {
	console.error( `--port must be a number from 1024 to 65535, not ${ values.port }.` );
	process.exit( 1 );
}

const workspace = path.resolve( values.workspace ?? defaultWorkspace() );
if ( ! values.workspace ) {
	fs.mkdirSync( workspace, { recursive: true } );
	// Sites an older Bench made beside the checkout move into sites/.
	const { moved, left } = moveLooseSites( path.dirname( workspace ), workspace );
	for ( const slug of moved ) {
		console.log( `Moved ${ slug }/ into ${ workspace }. If VS Code had it open, open it again from there.` );
	}
	for ( const slug of left ) {
		console.log( `Left ${ path.join( path.dirname( workspace ), slug ) } where it is: ${ path.join( workspace, slug ) } already exists.` );
	}
}
if ( ! fs.existsSync( workspace ) || ! fs.statSync( workspace ).isDirectory() ) {
	console.error( `--workspace ${ workspace } is not a folder.` );
	process.exit( 1 );
}

const here = path.dirname( fileURLToPath( import.meta.url ) );
const clientDir = [ path.resolve( here, '../client' ), path.resolve( here, '../dist/client' ) ].find( ( dir ) => fs.existsSync( path.join( dir, 'index.html' ) ) ) ?? null;

const report = await preflight();
console.log( `Blockstudio Bench · sites in ${ workspace }` );
for ( const check of report.checks ) {
	console.log( `  ${ check.ok ? '✓' : check.level === 'error' ? '✗' : '!' } ${ check.label }: ${ check.detail }${ check.ok || ! check.fix ? '' : `\n      ${ check.fix }` }` );
}

const token = crypto.randomBytes( 24 ).toString( 'base64url' );
const origin = `http://${ HOST }:${ port }`;
const redact = makeRedactor( process.env, [ token ] );
const bus = new EventBus( redact );
const sites = new Sites( {
	workspace,
	source: values[ 'theme-source' ] ?? process.env.BENCH_THEME_SOURCE ?? THEME_SOURCE,
	env: process.env,
	onStep: ( slug, step, state ) => {
		bus.emit( { type: 'site', data: { slug, step, state } } );
		bus.emit( { type: 'log', data: `[${ slug }] ${ state === 'failed' ? '✗ ' : '▸ ' }${ step }` } );
	},
	onLine: ( slug, line ) => bus.emit( { type: 'log', data: `[${ slug }] ${ line }` } ),
} );
const bench = new Workbench( { sites, bus, env: process.env } );
// Sites made by an older Bench get this Bench's instructions for Claude.
for ( const meta of listSites( workspace ) ) {
	refreshGuide( workspace, meta );
}
bench.watch();
const previews = new Previews( { env: process.env, onChange: ( slug, state ) => bus.emit( { type: 'preview', data: { slug, ...state } } ) } );
for ( const signal of [ 'SIGINT', 'SIGTERM' ] as const ) {
	process.once( signal, () => {
		previews.stopAll();
		process.exit( 0 );
	} );
}
const app = createApp( { bench, bus, previews, token, origin, hosts: [ `${ HOST }:${ port }` ], clientDir } );

const server = serve( { fetch: app.fetch, hostname: HOST, port }, ( info ) => {
	if ( info.address !== HOST ) {
		console.error( `Bound to ${ info.address }, not ${ HOST }. Stopping.` );
		process.exit( 1 );
	}
	console.log( `\n  Bench is running. Open: ${ origin }\n  (Cmd-click the address. Leave this terminal open; Ctrl-C stops Bench.)${ clientDir ? '' : '\n  The UI is not built: run npm run build.' }` );
} );
server.on( 'error', ( error: NodeJS.ErrnoException ) => {
	console.error( error.code === 'EADDRINUSE' ? `${ HOST }:${ port } is in use. Stop what holds it or pass --port.` : `Could not listen on ${ HOST }:${ port }: ${ error.message }` );
	process.exit( 1 );
} );
