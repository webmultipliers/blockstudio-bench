/**
 * Steps 5 and 6, what Bench reads once a design is chosen: the proposals
 * Claude sketched in the theme (`docs/design/<name>.html` and `.css`, what
 * the theme's `composer design -- --sketch` writes), the note Claude
 * leaves in the run for the owner (`PROPOSALS.md`), and whether a proposal
 * has been applied (`design.json` `status: "set"`). All read-only;
 * CONTRACT.md lists each file.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { BuildState } from '../shared/types.js';
import { guardedFile } from './bridge/fs-guard.js';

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

/** The proposals in the theme, the owner's note in the run, and whether one is applied. */
export function buildState( theme: string, run: string ): BuildState {
	const proposals: BuildState[ 'proposals' ] = [];
	const dir = path.join( theme, 'docs', 'design' );
	let names: string[] = [];
	try {
		names = fs.readdirSync( dir ).sort();
	} catch {
		// no proposals yet
	}
	for ( const file of names ) {
		const name = file.replace( /\.html$/, '' );
		if ( ! file.endsWith( '.html' ) || ! SKETCH.test( name ) || ! names.includes( `${ name }.css` ) ) {
			continue;
		}
		const html = safeGuarded( theme, `docs/design/${ file }` );
		if ( ! html ) {
			continue;
		}
		const text = readSmall( html, ASSET_MAX ) ?? '';
		const title = ( /<title>([^<]*)<\/title>/i.exec( text )?.[ 1 ] ?? '' ).trim();
		proposals.push( { name, title: decode( title ) || `Proposal ${ name.toUpperCase() }`, modified: fs.statSync( html ).mtime.toISOString() } );
	}
	let applied = false;
	try {
		const seed = JSON.parse( readSmall( safeGuarded( theme, 'design.json' ), NOTE_MAX * 4 ) ?? '{}' ) as { status?: unknown };
		applied = seed.status === 'set';
	} catch {
		// unreadable: not applied as far as Bench can tell
	}
	const note = readSmall( safeGuarded( run, 'PROPOSALS.md' ), NOTE_MAX );
	return { proposals, note, applied };
}

function decode( text: string ): string {
	return text.replace( /&amp;/g, '&' ).replace( /&lt;/g, '<' ).replace( /&gt;/g, '>' ).replace( /&quot;/g, '"' ).replace( /&#0?39;/g, "'" );
}

/** A file next to `from` (relative to the theme), as a data: URL, or null when it is not one Bench inlines. */
function dataUrl( theme: string, fromDir: string, ref: string ): string | null {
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
	const file = safeGuarded( theme, rel );
	if ( ! file || fs.statSync( file ).size > ASSET_MAX ) {
		return null;
	}
	return `data:${ type };base64,${ fs.readFileSync( file ).toString( 'base64' ) }`;
}

function inlineCss( theme: string, fromDir: string, css: string ): string {
	return css.replace( /url\(\s*(['"]?)([^'")]+)\1\s*\)/g, ( whole, _q: string, ref: string ) => {
		const url = dataUrl( theme, fromDir, ref.trim() );
		return url ? `url("${ url }")` : whole;
	} );
}

/**
 * A proposal's sketch as one self-contained page: its stylesheets, fonts
 * and pictures from inside the theme inlined, so the sandboxed frame needs
 * nothing from Bench. Anything else stays as written (and the frame's CSP
 * decides whether it loads).
 */
export function sketchPage( theme: string, name: string ): string | null {
	if ( ! SKETCH.test( name ) ) {
		return null;
	}
	const file = safeGuarded( theme, `docs/design/${ name }.html` );
	const html = readSmall( file, ASSET_MAX );
	if ( html === null ) {
		return null;
	}
	const here = 'docs/design';
	let out = html.replace( /<link\b[^>]*>/gi, ( tag ) => {
		if ( ! /rel\s*=\s*["']?stylesheet/i.test( tag ) ) {
			return tag;
		}
		const href = /href\s*=\s*["']([^"']+)["']/i.exec( tag )?.[ 1 ];
		if ( ! href || /^(?:[a-z]+:|\/\/|\/)/i.test( href ) || ! href.endsWith( '.css' ) ) {
			return tag;
		}
		const rel = path.posix.normalize( path.posix.join( here, href ) );
		const css = rel.startsWith( '..' ) ? null : readSmall( safeGuarded( theme, rel ), ASSET_MAX );
		return css === null ? tag : `<style>\n${ inlineCss( theme, path.posix.dirname( rel ), css ).replace( /<\/style/gi, '<\\/style' ) }\n</style>`;
	} );
	out = out.replace( /<style\b([^>]*)>([\s\S]*?)<\/style>/gi, ( _w, attrs: string, css: string ) => `<style${ attrs }>${ inlineCss( theme, here, css ) }</style>` );
	out = out.replace( /(\s(?:src|href)\s*=\s*)(["'])([^"']+)\2/gi, ( whole, lead: string, q: string, ref: string ) => {
		const url = dataUrl( theme, here, ref );
		return url ? `${ lead }${ q }${ url }${ q }` : whole;
	} );
	return out;
}
