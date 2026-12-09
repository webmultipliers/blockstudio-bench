/**
 * Finding studio runs on disk. Bench has no database: a run is a folder
 * `composer design -- --roll` wrote, holding studio.json. Folders are found
 * by name in the temp directories (`design-studio-<seed>`, what the theme
 * writes, and `studio-<seed>`, what the Bench spec named), plus any folder
 * given with --studio at launch, plus the run the theme kept in
 * docs/design/studio.json after a pick.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { LockState, SessionSummary, StudioRecord } from '../shared/types.js';
import { ContractError, parseStudio } from './contract.js';
import { plainDirectory } from './bridge/fs-guard.js';

export const STUDIO_NAME = /^(?:design-)?studio-(\d{1,9})$/;

export interface ScanOptions {
	target: string;
	/** Directories whose children are scanned by name. Default: os.tmpdir() and /tmp. */
	scanDirs?: string[];
	/** Studio folders named at launch. */
	studios?: string[];
}

export interface FoundSession {
	summary: SessionSummary;
	record: StudioRecord | null;
}

function readLock( dir: string ): LockState | null {
	try {
		const raw = JSON.parse( fs.readFileSync( path.join( dir, 'studio.lock' ), 'utf8' ) ) as { pid?: unknown; startedAt?: unknown };
		const pid = Number( raw.pid );
		let alive = false;
		if ( Number.isInteger( pid ) && pid > 0 ) {
			try {
				process.kill( pid, 0 );
				alive = true;
			} catch ( error ) {
				alive = ( error as NodeJS.ErrnoException ).code === 'EPERM';
			}
		}
		return { pid, startedAt: String( raw.startedAt ?? '' ), alive };
	} catch {
		return null;
	}
}

function briefTitle( dir: string ): string {
	try {
		const first = fs.readFileSync( path.join( dir, 'site.md' ), 'utf8' ).split( '\n' ).find( ( line ) => line.trim() ) ?? '';
		return first.replace( /^#+\s*/, '' ).trim().slice( 0, 80 );
	} catch {
		return '';
	}
}

function summarise( dir: string, file: string, source: SessionSummary[ 'source' ] ): FoundSession | null {
	let stat: fs.Stats;
	try {
		stat = fs.statSync( file );
	} catch {
		return null;
	}
	const base: Omit<SessionSummary, 'seed'> = {
		dir,
		source,
		modified: stat.mtime.toISOString(),
		isolation: null,
		candidates: 0,
		measured: false,
		judged: false,
		picked: null,
		lock: source === 'studio' ? readLock( dir ) : null,
		title: source === 'studio' ? briefTitle( dir ) : 'Kept in the theme',
	};
	try {
		const record = parseStudio( JSON.parse( fs.readFileSync( file, 'utf8' ) ), file );
		return {
			record,
			summary: {
				...base,
				seed: record.seed,
				isolation: record.isolation,
				candidates: record.candidates.length,
				measured: record.candidates.some( ( c ) => c.measured ),
				judged: Boolean( record.critic ) || record.candidates.some( ( c ) => c.verdict ),
				picked: record.picked,
			},
		};
	} catch ( error ) {
		const seed = Number( path.basename( dir ).match( STUDIO_NAME )?.[ 1 ] ?? -1 );
		const message = error instanceof ContractError ? error.message : `${ file } could not be read as JSON`;
		return { record: null, summary: { ...base, seed, error: message } };
	}
}

export function scanSessions( options: ScanOptions ): FoundSession[] {
	const scanDirs = options.scanDirs ?? [ ...new Set( [ os.tmpdir(), '/tmp' ] ) ];
	const dirs = new Set<string>();
	for ( const parent of scanDirs ) {
		let names: string[] = [];
		try {
			names = fs.readdirSync( parent );
		} catch {
			continue;
		}
		for ( const name of names ) {
			const dir = path.join( parent, name );
			if ( STUDIO_NAME.test( name ) && plainDirectory( dir ) ) {
				dirs.add( fs.realpathSync( dir ) );
			}
		}
	}
	for ( const dir of options.studios ?? [] ) {
		if ( plainDirectory( dir ) ) {
			dirs.add( fs.realpathSync( dir ) );
		}
	}

	const found: FoundSession[] = [];
	for ( const dir of dirs ) {
		const one = summarise( dir, path.join( dir, 'studio.json' ), 'studio' );
		if ( one ) {
			found.push( one );
		}
	}
	const kept = path.join( options.target, 'docs', 'design', 'studio.json' );
	const keptRun = summarise( path.dirname( kept ), kept, 'kept' );
	if ( keptRun && ! found.some( ( f ) => f.summary.seed === keptRun.summary.seed ) ) {
		found.push( keptRun );
	}
	return found.sort( ( a, b ) => b.summary.modified.localeCompare( a.summary.modified ) );
}

/** The newest readable studio folder for a seed, or null. */
export function findSession( options: ScanOptions, seed: number ): FoundSession | null {
	return scanSessions( options ).find( ( f ) => f.summary.seed === seed && f.record ) ?? null;
}
