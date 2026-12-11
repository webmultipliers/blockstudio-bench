/**
 * The Studio Pack: a studio folder as a .zip, regular files only, nothing
 * that a symlink points at, with a size ceiling so a stray file cannot
 * make Bench read gigabytes.
 *
 * When the run belongs to a site and is the one the owner picked from, the
 * site's design/ folder goes in too, under design/: the pick, the approved
 * proposal (answers.json, design.json) and its sketch. Without it the pack
 * holds every design but not which one was chosen or what was built.
 */
import fs from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';

const MAX_BYTES = 200 * 1024 * 1024;

export function studioPack( dir: string, name: string, design?: string ): Uint8Array {
	const files: Record<string, Uint8Array> = {};
	let total = 0;
	const walk = ( root: string, rel: string, into: string ) => {
		for ( const entry of fs.readdirSync( path.join( root, rel ), { withFileTypes: true } ) ) {
			const childRel = rel ? `${ rel }/${ entry.name }` : entry.name;
			if ( entry.isDirectory() ) {
				walk( root, childRel, into );
			} else if ( entry.isFile() ) {
				const bytes = fs.readFileSync( path.join( root, childRel ) );
				total += bytes.length;
				if ( total > MAX_BYTES ) {
					throw new Error( `The studio is larger than ${ MAX_BYTES / 1024 / 1024 } MB; zip it by hand.` );
				}
				files[ `${ name }/${ into }${ childRel }` ] = bytes;
			}
		}
	};
	walk( dir, '', '' );
	if ( design && fs.statSync( design, { throwIfNoEntry: false } )?.isDirectory() ) {
		walk( design, '', 'design/' );
	}
	return zipSync( files, { level: 6 } );
}
