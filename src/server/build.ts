/**
 * Steps 5 and 6, what Bench reads once a design is chosen, all in the
 * site's folder and none of it in the theme: the proposal Claude sketched
 * from it (`design/<id>.html` and `.css`, what `studio design --sketch=<id>`
 * writes), the note Claude leaves in the run for the owner (`PROPOSAL.md`),
 * and whether the proposal has been applied (`design/design.json` `status:
 * "set"`). Readiness runs the theme's own check and then Bench's design
 * check (site-tools/check.php).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { BuildState } from '../shared/types.js';
import { guardedFile } from './bridge/fs-guard.js';
import { runProcess } from './bridge/proc.js';
import { siteTool } from './bridge/studio-cli.js';

export const SKETCH = /^[a-z0-9][a-z0-9-]{0,39}$/;
const NOTE_MAX = 64 * 1024;
const ASSET_MAX = 4 * 1024 * 1024;

const MIME: Record<string, string> = {
	'.woff2': 'font/woff2',
	'.woff': 'font/woff',
	'.ttf': 'font/ttf',
	'.otf': 'font/otf',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.webp': 'image/webp',
	'.gif': 'image/gif',
	'.svg': 'image/svg+xml',
};

function readSmall( file: string | null, max: number ): string | null {
	if ( ! file ) {
		return null;
	}
	const stat = fs.statSync( file );
	return stat.size > max ? null : fs.readFileSync( file, 'utf8' );
}

function safeGuarded( root: string, rel: string ): string | null {
	try {
		return guardedFile( root, rel );
	} catch {
		return null;
	}
}

/**
 * The proposal for the design the owner picked (its sketch is named after
 * it: `t3` → `design/t3.html` in the site's folder), Claude's note in the
 * run, and whether it is applied. Other sketches are not Bench's to show.
 */
export function buildState( site: string, run: string, picked: string | null ): BuildState {
	let proposal: BuildState[ 'proposal' ] = null;
	if ( picked && SKETCH.test( picked ) && safeGuarded( site, `design/${ picked }.css` ) ) {
		const html = safeGuarded( site, `design/${ picked }.html` );
		const text = readSmall( html, ASSET_MAX );
		if ( html && text !== null ) {
			const title = decode( ( /<title>([^<]*)<\/title>/i.exec( text )?.[ 1 ] ?? '' ).trim() );
			proposal = { name: picked, title: title || 'The proposal', modified: fs.statSync( html ).mtime.toISOString() };
		}
	}
	let applied = false;
	try {
		const seed = JSON.parse( readSmall( safeGuarded( site, 'design/design.json' ), NOTE_MAX * 4 ) ?? '{}' ) as { status?: unknown };
		applied = seed.status === 'set';
	} catch {
		// unreadable: not applied as far as Bench can tell
	}
	const note = readSmall( safeGuarded( run, 'PROPOSAL.md' ), NOTE_MAX );
	return { proposal, note, applied, ready: null };
}

function decode( text: string ): string {
	return text.replace( /&amp;/g, '&' ).replace( /&lt;/g, '<' ).replace( /&gt;/g, '>' ).replace( /&quot;/g, '"' ).replace( /&#0?39;/g, "'" );
}

/** A file next to `from` (relative to the site's folder), as a data: URL, or null when it is not one Bench inlines. */
function dataUrl( site: string, fromDir: string, ref: string ): string | null {
	if ( /^(?:[a-z]+:|\/\/|#|\/)/i.test( ref ) ) {
		return null;
	}
	const clean = ref.split( /[?#]/ )[ 0 ]!;
	const rel = path.posix.normalize( path.posix.join( fromDir, clean ) );
	if ( rel.startsWith( '..' ) ) {
		return null;
	}
	const type = MIME[ path.extname( rel ).toLowerCase() ];
	if ( ! type ) {
		return null;
	}
	const file = safeGuarded( site, rel );
	if ( ! file || fs.statSync( file ).size > ASSET_MAX ) {
		return null;
	}
	return `data:${ type };base64,${ fs.readFileSync( file ).toString( 'base64' ) }`;
}

function inlineCss( site: string, fromDir: string, css: string ): string {
	return css.replace( /url\(\s*(['"]?)([^'")]+)\1\s*\)/g, ( whole, _q: string, ref: string ) => {
		const url = dataUrl( site, fromDir, ref.trim() );
		return url ? `url("${ url }")` : whole;
	} );
}

/**
 * A proposal's sketch as one self-contained page: its stylesheets, fonts
 * and pictures from inside the site's folder (the theme's fonts included)
 * inlined, so the sandboxed frame needs nothing from Bench. Anything else
 * stays as written (and the frame's CSP decides whether it loads).
 */
export function sketchPage( site: string, name: string ): string | null {
	if ( ! SKETCH.test( name ) ) {
		return null;
	}
	const file = safeGuarded( site, `design/${ name }.html` );
	const html = readSmall( file, ASSET_MAX );
	if ( html === null ) {
		return null;
	}
	const here = 'design';
	let out = html.replace( /<link\b[^>]*>/gi, ( tag ) => {
		if ( ! /rel\s*=\s*["']?stylesheet/i.test( tag ) ) {
			return tag;
		}
		const href = /href\s*=\s*["']([^"']+)["']/i.exec( tag )?.[ 1 ];
		if ( ! href || /^(?:[a-z]+:|\/\/|\/)/i.test( href ) || ! href.endsWith( '.css' ) ) {
			return tag;
		}
		const rel = path.posix.normalize( path.posix.join( here, href ) );
		const css = rel.startsWith( '..' ) ? null : readSmall( safeGuarded( site, rel ), ASSET_MAX );
		return css === null ? tag : `<style>\n${ inlineCss( site, path.posix.dirname( rel ), css ).replace( /<\/style/gi, '<\\/style' ) }\n</style>`;
	} );
	out = out.replace( /<style\b([^>]*)>([\s\S]*?)<\/style>/gi, ( _w, attrs: string, css: string ) => `<style${ attrs }>${ inlineCss( site, here, css ) }</style>` );
	out = out.replace( /(\s(?:src|href)\s*=\s*)(["'])([^"']+)\2/gi, ( whole, lead: string, q: string, ref: string ) => {
		const url = dataUrl( site, here, ref );
		return url ? `${ lead }${ q }${ url }${ q }` : whole;
	} );
	return out;
}

/** What is on disk in the site's theme and design folders (names, sizes, times), leaving out what Composer and npm installed. */
function siteFingerprint( site: string ): string {
	const parts: string[] = [];
	const walk = ( dir: string ) => {
		let entries: fs.Dirent[] = [];
		try {
			entries = fs.readdirSync( dir, { withFileTypes: true } );
		} catch {
			return;
		}
		for ( const entry of entries ) {
			if ( [ 'vendor', 'node_modules', '.git' ].includes( entry.name ) ) {
				continue;
			}
			const file = path.join( dir, entry.name );
			if ( entry.isDirectory() ) {
				walk( file );
			} else if ( entry.isFile() ) {
				const stat = fs.statSync( file );
				parts.push( `${ file }:${ stat.size }:${ stat.mtimeMs }` );
			}
		}
	};
	walk( path.join( site, 'theme' ) );
	walk( path.join( site, 'design' ) );
	return parts.join( '\n' );
}

const checked = new Map<string, { fingerprint: string; result: Readiness }>();

export interface Readiness {
	passed: boolean;
	/** What the checks still find, one line each, as they printed them. */
	problems: string[];
}

/** The lines a failed check printed, without its count. */
function linesOf( r: { stderr: string; stdout: string; error?: string }, prefix: string ): string[] {
	return ( r.stderr || r.stdout || r.error || '' )
		.split( '\n' )
		.map( ( line ) => line.trim() )
		.filter( ( line ) => line && ! /^\d+ (design )?problem\(s\)\.$/.test( line ) )
		.map( ( line ) => ( prefix && /^[\w./-]+: /.test( line ) ? prefix + line : line ) );
}

/**
 * Whether the site is built: the theme's own `php scripts/check.php` and
 * then Bench's design check (`studio check` runs the same two; no
 * WordPress, a second or two) both pass. While Claude is still building, it
 * lists what is left. Run again only when a file in theme/ or design/
 * changed.
 */
export async function readiness( site: string, env: NodeJS.ProcessEnv, designCheck: string = siteTool( 'check.php' ) ): Promise<Readiness> {
	const fingerprint = siteFingerprint( site );
	const cached = checked.get( site );
	if ( cached && cached.fingerprint === fingerprint ) {
		return cached.result;
	}
	const themeCheck = await runProcess( 'php', [ 'scripts/check.php' ], { cwd: path.join( site, 'theme' ), env, timeoutMs: 60_000 } );
	const design = await runProcess( 'php', [ designCheck, `--site=${ site }` ], { cwd: site, env, timeoutMs: 60_000 } );
	const problems = [
		...( themeCheck.ok ? [] : linesOf( themeCheck, 'theme/' ) ),
		...( design.ok ? [] : linesOf( design, '' ) ),
	];
	const passed = themeCheck.ok && design.ok;
	const result = { passed, problems: passed ? [] : problems.length ? problems : [ 'The site check failed without saying why.' ] };
	checked.set( site, { fingerprint, result } );
	return result;
}
