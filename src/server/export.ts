/**
 * The Studio Pack: a studio folder as a .zip, regular files only, nothing
 * that a symlink points at, with a size ceiling so a stray file cannot
 * make Bench read gigabytes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';

const MAX_BYTES = 200 * 1024 * 1024;

export function studioPack( dir: string, name: string ): Uint8Array {
	const files: Record<string, Uint8Array> = {};
	let total = 0;
	const walk = ( rel: string ) => {
		for ( const entry of fs.readdirSync( path.join( dir, rel ), { withFileTypes: true } ) ) {
			const childRel = rel ? `${ rel }/${ entry.name }` : entry.name;
			if ( entry.isDirectory() ) {
				walk( childRel );
			} else if ( entry.isFile() ) {
				const bytes = fs.readFileSync( path.join( dir, childRel ) );
				total += bytes.length;
				if ( total > MAX_BYTES ) {
					throw new Error( `The studio is larger than ${ MAX_BYTES / 1024 / 1024 } MB; zip it by hand.` );
				}
				files[ `${ name }/${ childRel }` ] = bytes;
			}
		}
	};
	walk( '' );
	return zipSync( files, { level: 6 } );
}
