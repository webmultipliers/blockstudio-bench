/**
 * Step 6: the site running on this computer, in WordPress Playground.
 *
 * Playground is WordPress compiled to WebAssembly, started with Node: no
 * PHP server, no database, nothing installed. Bench starts it with the
 * site's theme folder mounted (live: a file Claude changes shows on the
 * next reload), activates the theme, sets the site's title from
 * `scripts/deploy.json` when the theme has one, and syncs `pages/` with
 * `wp bs pages sync`, which is what the theme's own deploy runs. It needs
 * the internet the first time: WordPress from wordpress.org (`BENCH_WP`
 * names another version or zip) and WP-CLI from playground.wordpress.net. The
 * WordPress inside lives in memory, so stopping it throws it away; the
 * theme's files are never written by it.
 *
 * One per site, on the first free port from 9400. Stopped when Bench stops.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import type { PreviewState } from '../shared/types.js';
import { guardedFile } from './bridge/fs-guard.js';

const KEEP_LINES = 40;
const READY = /Ready! WordPress is running on (http:\/\/\S+)/;
const START_TIMEOUT_MS = 10 * 60_000;

/** The Playground command line that ships with Bench. */
export function playgroundCli(): string {
	const require = createRequire( import.meta.url );
	return path.join( path.dirname( require.resolve( '@wp-playground/cli/package.json' ) ), 'wp-playground.js' );
}

export function freePort( from = 9400, tries = 50 ): Promise<number> {
	return new Promise( ( resolve, reject ) => {
		const attempt = ( port: number, left: number ) => {
			const probe = net.createServer();
			probe.once( 'error', () => ( left > 0 ? attempt( port + 1, left - 1 ) : reject( new Error( `No free port from ${ from }.` ) ) ) );
			probe.listen( port, '127.0.0.1', () => probe.close( () => resolve( port ) ) );
		};
		attempt( from, tries );
	} );
}

/** The site's title as the theme's deploy sets it, when the design wrote one. */
export function siteTitle( theme: string ): string | null {
	try {
		const file = guardedFile( theme, 'scripts/deploy.json' );
		if ( ! file ) {
			return null;
		}
		const data = JSON.parse( fs.readFileSync( file, 'utf8' ) ) as { site_title?: unknown };
		return typeof data.site_title === 'string' && data.site_title.trim() ? data.site_title.trim() : null;
	} catch {
		return null;
	}
}

/** The Blueprint Playground runs once WordPress is installed. */
export function blueprint( folder: string, title: string | null ): Record<string, unknown> {
	const steps: Record<string, unknown>[] = [ { step: 'activateTheme', themeFolderName: folder } ];
	if ( title ) {
		steps.push( { step: 'setSiteOptions', options: { blogname: title } } );
	}
	// Playground downloads WP-CLI for this step (from playground.wordpress.net).
	steps.push( { step: 'wp-cli', command: 'wp bs pages sync --format=json' } );
	// The versions come from the command line (--wp, --php), so a blueprint never overrides BENCH_WP.
	return { landingPage: '/', steps };
}

interface Running {
	child: ChildProcess | null;
	state: PreviewState;
}

export class Previews {
	private runs = new Map<string, Running>();

	constructor( private deps: { env: NodeJS.ProcessEnv; onChange: ( slug: string, state: PreviewState ) => void; cli?: string } ) {
		process.once( 'exit', () => this.stopAll() );
	}

	status( slug: string ): PreviewState {
		return this.runs.get( slug )?.state ?? { state: 'stopped', url: null, detail: '', log: [] };
	}

	private set( slug: string, run: Running, patch: Partial<PreviewState> ) {
		run.state = { ...run.state, ...patch };
		this.deps.onChange( slug, run.state );
	}

	/** Start (or restart) the site's WordPress. Resolves once it is starting; readiness arrives as a change. */
	async start( slug: string, theme: string ): Promise<PreviewState> {
		this.stop( slug );
		if ( ! fs.existsSync( path.join( theme, 'vendor', 'autoload.php' ) ) ) {
			throw new Error( "The theme's PHP tools are not installed (theme/vendor is missing). Run `composer install` in the theme folder, then start again." );
		}
		const run: Running = { child: null, state: { state: 'starting', url: null, detail: 'Starting WordPress (the first time downloads it, about a minute)…', log: [] } };
		this.runs.set( slug, run );
		this.deps.onChange( slug, run.state );

		const port = await freePort();
		const env = this.deps.env;
		const mounts: string[] = [ '--mount-dir', theme, `/wordpress/wp-content/themes/${ slug }` ];
		const file = path.join( os.tmpdir(), `bench-preview-${ slug }.json` );
		fs.writeFileSync( file, JSON.stringify( blueprint( slug, siteTitle( theme ) ), null, '\t' ) );
		const args = [ this.deps.cli ?? playgroundCli(), 'server', `--port=${ port }`, `--wp=${ env.BENCH_WP || 'latest' }`, '--php=8.3', ...mounts, `--blueprint=${ file }` ];
		const child = spawn( process.execPath, args, { cwd: os.tmpdir(), env, shell: false, windowsHide: true, stdio: [ 'ignore', 'pipe', 'pipe' ] } );
		run.child = child;
		const timer = setTimeout( () => {
			if ( run.state.state === 'starting' ) {
				this.set( slug, run, { state: 'failed', detail: 'WordPress took more than ten minutes to start.' } );
				child.kill();
			}
		}, START_TIMEOUT_MS );
		timer.unref();
		const onLine = ( line: string ) => {
			const text = line.replace( /\x1b\[[0-9;]*[A-Za-z]/g, '' ).trimEnd();
			if ( ! text.trim() || this.runs.get( slug ) !== run ) {
				return;
			}
			const log = [ ...run.state.log, text ].slice( -KEEP_LINES );
			const ready = READY.exec( text );
			if ( ready ) {
				clearTimeout( timer );
				this.set( slug, run, { state: 'ready', url: ready[ 1 ]!.replace( /\/$/, '' ), detail: '', log } );
			} else if ( /^Error\b/.test( text ) && run.state.state === 'starting' ) {
				this.set( slug, run, { state: 'failed', detail: text, log } );
			} else {
				run.state = { ...run.state, log };
			}
		};
		for ( const stream of [ child.stdout, child.stderr ] ) {
			let partial = '';
			stream?.setEncoding( 'utf8' );
			stream?.on( 'data', ( chunk: string ) => {
				const lines = ( partial + chunk ).split( /\r?\n|\r/ );
				partial = lines.pop() ?? '';
				lines.forEach( onLine );
			} );
		}
		child.on( 'error', ( error ) => this.runs.get( slug ) === run && this.set( slug, run, { state: 'failed', detail: error.message } ) );
		child.on( 'close', ( code ) => {
			clearTimeout( timer );
			if ( this.runs.get( slug ) !== run ) {
				return;
			}
			run.child = null;
			if ( run.state.state === 'failed' ) {
				return;
			}
			const last = run.state.log.filter( ( l ) => /error|fail|could not/i.test( l ) ).slice( -1 )[ 0 ];
			this.set( slug, run, { state: run.state.state === 'ready' ? 'stopped' : 'failed', url: null, detail: run.state.state === 'ready' ? `WordPress stopped (exit ${ code }).` : last ?? `WordPress stopped before it was ready (exit ${ code }).` } );
		} );
		return run.state;
	}

	stop( slug: string ): void {
		const run = this.runs.get( slug );
		if ( ! run ) {
			return;
		}
		this.runs.delete( slug );
		run.child?.kill();
		this.deps.onChange( slug, this.status( slug ) );
	}

	stopAll(): void {
		for ( const slug of [ ...this.runs.keys() ] ) {
			this.stop( slug );
		}
	}
}
