/**
 * Step 6: the site on this computer, in Cove (https://cove.run), the local
 * WordPress the owner already uses. Each Bench site gets a Cove site of the
 * same name (`https://<slug>.localhost`), set up the way the theme's README
 * says a local WordPress is:
 *
 *   cove add <slug>                      (once, when Cove has no such site)
 *   <cove path>/wp-content/themes/<slug> → a link to the site's theme/
 *   cove wp <slug> theme activate <slug>; … option update permalink_structure '/%postname%/'
 *   WP_CLI="cove wp <slug>" bash theme/scripts/post-deploy.sh --path=<cove path>
 *   cove wp <slug> rewrite flush
 *
 * Not `wp rewrite structure`: it flushes hard, which re-runs WP-CLI as a
 * child of the PHP that runs it, and under Cove that PHP is FrankenPHP,
 * which refuses the command and exits 1 after the structure is set. Set
 * up stopped there, before the deploy, and left a site with the theme on
 * and none of its pages (0.11). The deploy syncs the pages
 * and sets the front page; the flush after it is for a theme whose deploy
 * does not flush yet.
 *
 * The link means a file Claude changes shows on the next reload; pressing
 * Set up again re-syncs pages/. Cove keeps the site, its database and its
 * uploads between runs; Bench never deletes one. Bench writes into Cove's
 * site folder only the link, and runs only `cove` (its own WP-CLI with
 * `cove wp`) and the theme's post-deploy script, each on the owner's
 * request. Cove keeps its sites in ~/Cove/Sites and the database in its
 * own MariaDB; neither can move, so the theme is the only part of the site
 * in the workspace, and the only part anyone edits.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { PreviewState } from '../shared/types.js';
import { runProcess, type ProcResult } from './bridge/proc.js';

const KEEP_LINES = 40;

export class PreviewError extends Error {}

const tail = ( r: ProcResult ) => ( r.stderr || r.stdout || r.error || '' ).trim().split( '\n' ).slice( -3 ).join( ' / ' );
export const firstUrl = ( text: string ) => /https?:\/\/\S+/.exec( text.replace( /\x1b\[[0-9;]*[A-Za-z]/g, '' ) )?.[ 0 ]?.replace( /[)\].,]+$/, '' ) ?? null;

export class Previews {
	private states = new Map<string, PreviewState>();
	private busy = new Set<string>();

	constructor( private deps: { env: NodeJS.ProcessEnv; onChange: ( slug: string, state: PreviewState ) => void; cove?: string } ) {}

	private get cove() {
		return this.deps.cove ?? this.deps.env.BENCH_COVE ?? 'cove';
	}

	private run( bin: string, args: string[], cwd: string, onLine?: ( line: string ) => void, env: NodeJS.ProcessEnv = {} ) {
		return runProcess( bin, args, { cwd, env: { ...this.deps.env, ...env }, timeoutMs: 300_000, onLine } );
	}

	/** Cove's folder for the site, or null when Cove has none (or is not installed). */
	private async covePath( slug: string, cwd: string ): Promise<string | null> {
		const r = await this.run( this.cove, [ 'path', slug ], cwd );
		const dir = r.ok ? ( r.stdout.trim().split( '\n' ).pop() ?? '' ).trim() : '';
		return dir && fs.existsSync( path.join( dir, 'wp-config.php' ) ) ? dir : null;
	}

	private async coveUrl( slug: string, cwd: string ): Promise<string> {
		const r = await this.run( this.cove, [ 'url', slug ], cwd );
		return ( r.ok && firstUrl( r.stdout ) ) || `https://${ slug }.localhost`;
	}

	/** What Cove has for this site now: set up (with its address) when Cove has the site and its theme link points here. */
	async status( slug: string, theme: string ): Promise<PreviewState> {
		const known = this.states.get( slug );
		if ( this.busy.has( slug ) && known ) {
			return known;
		}
		const dir = await this.covePath( slug, theme );
		let linked = false;
		try {
			linked = Boolean( dir && fs.realpathSync( path.join( dir, 'wp-content', 'themes', slug ) ) === fs.realpathSync( theme ) );
		} catch {
			// no link yet
		}
		if ( known?.state === 'failed' ) {
			return known;
		}
		if ( dir && linked ) {
			// Linked is not set up: the deploy may not have run (or failed
			// before Bench last started). A site with its pages has a page
			// for a front page; one without shows WordPress's posts.
			const front = await this.run( this.cove, [ 'wp', slug, 'option', 'get', 'show_on_front' ], theme );
			if ( front.ok && 'page' === front.stdout.trim() ) {
				return { state: 'ready', url: await this.coveUrl( slug, theme ), detail: '', log: known?.log ?? [] };
			}
			return { state: 'stopped', url: null, detail: 'The site is in Cove but its pages are not: press Set up again to add them.', log: known?.log ?? [] };
		}
		return { state: 'stopped', url: null, detail: '', log: [] };
	}

	private set( slug: string, patch: Partial<PreviewState> ): PreviewState {
		const now = { ...( this.states.get( slug ) ?? { state: 'stopped', url: null, detail: '', log: [] } ), ...patch } as PreviewState;
		this.states.set( slug, now );
		this.deps.onChange( slug, now );
		return now;
	}

	/** Make (or refresh) the Cove site. Resolves when it is set up or has failed; progress arrives as changes. */
	async start( slug: string, theme: string ): Promise<PreviewState> {
		if ( this.busy.has( slug ) ) {
			throw new PreviewError( 'Already setting this site up.' );
		}
		this.busy.add( slug );
		const log: string[] = [];
		const onLine = ( line: string ) => {
			const text = line.replace( /\x1b\[[0-9;]*[A-Za-z]/g, '' ).trimEnd();
			if ( text.trim() ) {
				log.push( text );
				this.set( slug, { log: log.slice( -KEEP_LINES ) } );
			}
		};
		const step = ( detail: string ) => this.set( slug, { state: 'starting', url: null, detail, log: log.slice( -KEEP_LINES ) } );
		const fail = ( detail: string ) => this.set( slug, { state: 'failed', url: null, detail, log: log.slice( -KEEP_LINES ) } );
		try {
			step( 'Looking for the site in Cove…' );
			const version = await this.run( this.cove, [ 'version' ], theme );
			if ( ! version.ok ) {
				return fail( 'Cove is not installed, or not on the PATH. Install it from https://cove.run, then press Set up again.' );
			}
			let dir = await this.covePath( slug, theme );
			if ( ! dir ) {
				step( `Making ${ slug }.localhost in Cove…` );
				const made = await this.run( this.cove, [ 'add', slug ], theme, onLine );
				dir = await this.covePath( slug, theme );
				if ( ! dir ) {
					return fail( `cove add ${ slug } did not make a WordPress site: ${ tail( made ) }` );
				}
			}
			const themes = path.join( dir, 'wp-content', 'themes' );
			const link = path.join( themes, slug );
			const existing = fs.lstatSync( link, { throwIfNoEntry: false } );
			if ( existing && ! existing.isSymbolicLink() ) {
				return fail( `${ link } is a folder, not Bench's link to this theme. Move it away, then press Set up again.` );
			}
			if ( existing ) {
				fs.unlinkSync( link );
			}
			fs.mkdirSync( themes, { recursive: true } );
			fs.symlinkSync( theme, link, 'dir' );

			step( 'Activating the theme…' );
			for ( const args of [ [ 'theme', 'activate', slug ], [ 'option', 'update', 'permalink_structure', '/%postname%/' ] ] ) {
				const r = await this.run( this.cove, [ 'wp', slug, ...args ], theme, onLine );
				if ( ! r.ok ) {
					return fail( `cove wp ${ slug } ${ args.join( ' ' ) } failed: ${ tail( r ) }` );
				}
			}
			step( "Adding the pages (the theme's post-deploy script)…" );
			// The theme's deploy calls WP-CLI as WP_CLI says; Cove's runs on the PHP the site runs on.
			const deploy = await this.run( 'bash', [ path.join( theme, 'scripts', 'post-deploy.sh' ), `--path=${ dir }` ], theme, onLine, { WP_CLI: `${ this.cove } wp ${ slug }` } );
			if ( ! deploy.ok ) {
				return fail( `The theme's post-deploy script failed: ${ tail( deploy ) }` );
			}
			const flush = await this.run( this.cove, [ 'wp', slug, 'rewrite', 'flush' ], theme, onLine );
			if ( ! flush.ok ) {
				return fail( `cove wp ${ slug } rewrite flush failed: ${ tail( flush ) }` );
			}
			return this.set( slug, { state: 'ready', url: await this.coveUrl( slug, theme ), detail: '', log: log.slice( -KEEP_LINES ) } );
		} catch ( error ) {
			return fail( ( error as Error ).message );
		} finally {
			this.busy.delete( slug );
		}
	}

	/** A one-time WordPress admin sign-in link, from `cove login`. */
	async login( slug: string, theme: string ): Promise<string> {
		const r = await this.run( this.cove, [ 'login', slug, '--plain' ], theme );
		const url = r.ok ? firstUrl( r.stdout ) : null;
		if ( ! url ) {
			throw new PreviewError( `cove login ${ slug } gave no link: ${ tail( r ) }` );
		}
		return url;
	}
}
