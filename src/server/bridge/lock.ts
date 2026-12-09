/**
 * studio.lock: { pid, startedAt } in a studio folder while Bench runs
 * something there, so two Bench instances never work one studio at once.
 * A lock whose process is gone is stale and is taken over.
 */
import fs from 'node:fs';
import path from 'node:path';

export class LockedError extends Error {}

function alive( pid: number ): boolean {
	try {
		process.kill( pid, 0 );
		return true;
	} catch ( error ) {
		return ( error as NodeJS.ErrnoException ).code === 'EPERM';
	}
}

export function acquireLock( dir: string ): () => void {
	const file = path.join( dir, 'studio.lock' );
	const body = JSON.stringify( { pid: process.pid, startedAt: new Date().toISOString() } ) + '\n';
	for ( let attempt = 0; attempt < 2; attempt++ ) {
		try {
			fs.writeFileSync( file, body, { flag: 'wx' } );
			return () => {
				try {
					const held = JSON.parse( fs.readFileSync( file, 'utf8' ) ) as { pid?: number };
					if ( held.pid === process.pid ) {
						fs.rmSync( file );
					}
				} catch {
					// Already gone.
				}
			};
		} catch ( error ) {
			if ( ( error as NodeJS.ErrnoException ).code !== 'EEXIST' ) {
				throw error;
			}
			let pid = NaN;
			try {
				pid = Number( ( JSON.parse( fs.readFileSync( file, 'utf8' ) ) as { pid?: unknown } ).pid );
			} catch {
				// Unreadable lock: treat as stale.
			}
			if ( Number.isInteger( pid ) && pid > 0 && alive( pid ) ) {
				throw new LockedError( `Studio is locked by process ${ pid }${ pid === process.pid ? ' (this Bench, already running something here)' : '' }.` );
			}
			fs.rmSync( file, { force: true } );
		}
	}
	throw new LockedError( 'Could not take studio.lock.' );
}
