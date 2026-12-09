/**
 * Every path Bench reads goes through here. A path is allowed only when its
 * real location, symlinks resolved, is inside one of the roots: the target
 * theme or a studio folder Bench found. `..` and links that lead out are
 * refused, as is anything that is not a regular file.
 */
import fs from 'node:fs';
import path from 'node:path';

export class GuardError extends Error {
	status = 403 as const;
}

export function isInside( root: string, candidate: string ): boolean {
	const rel = path.relative( root, candidate );
	return rel === '' || ( ! rel.startsWith( '..' ) && ! path.isAbsolute( rel ) );
}

/**
 * Resolve `rel` inside `root` and return the real path of a regular file.
 * Throws GuardError for anything outside, and returns null when the file
 * simply does not exist.
 */
export function guardedFile( root: string, rel: string ): string | null {
	if ( rel.includes( '\0' ) || path.isAbsolute( rel ) || rel.split( /[\\/]/ ).includes( '..' ) ) {
		throw new GuardError( `refused path ${ JSON.stringify( rel ) }` );
	}
	const realRoot = fs.realpathSync( root );
	const joined = path.join( realRoot, rel );
	let real: string;
	try {
		real = fs.realpathSync( joined );
	} catch {
		return null;
	}
	if ( ! isInside( realRoot, real ) ) {
		throw new GuardError( `${ rel } leads outside ${ realRoot }` );
	}
	const stat = fs.statSync( real );
	return stat.isFile() ? real : null;
}

/** A directory that exists, is not a symlink and is owned by this user (where owners exist). */
export function plainDirectory( dir: string ): boolean {
	try {
		const stat = fs.lstatSync( dir );
		if ( ! stat.isDirectory() || stat.isSymbolicLink() ) {
			return false;
		}
		return typeof process.getuid !== 'function' || stat.uid === process.getuid();
	} catch {
		return false;
	}
}
