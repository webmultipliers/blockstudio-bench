/**
 * Finding studio runs on disk. Bench has no database: a run is a folder
 * `studio roll` wrote, holding studio.json (runs rolled by an older theme's
 * own studio read the same). Folders are found by name (`design-studio-<seed>`,
 * or `studio-<seed>` as the Bench spec named it) in each site's designs/
 * folder, plus the hand-off copy Bench's pick wrote to the site's
 * theme/docs/design/studio.json, read back only to show which run was picked.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { LockState, SessionSummary, StudioRecord } from '../shared/types.js';
import { ContractError, parseStudio } from './contract.js';
import { plainDirectory } from './bridge/fs-guard.js';

export const STUDIO_NAME = /^(?:design-)?studio-(\d{1,9})$/;

export interface ScanSite {
	slug: string;
	/** Scanned by name for studio folders. */
	designs: string;
	/** Its docs/design/studio.json is the kept run. */
	theme: string;
}

export interface ScanOptions {
	sites: ScanSite[];
	/** Other directories whose children are scanned by name (tests). */
	scanDirs?: string[];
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

function summarise( dir: string, file: string, source: SessionSummary[ 'source' ], site: string | null ): FoundSession | null {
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
		site,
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

function studioDirs( parent: string ): string[] {
	let names: string[] = [];
	try {
		names = fs.readdirSync( parent );
	} catch {
		return [];
	}
	return names
		.filter( ( name ) => STUDIO_NAME.test( name ) )
		.map( ( name ) => path.join( parent, name ) )
		.filter( ( dir ) => plainDirectory( dir ) )
		.map( ( dir ) => fs.realpathSync( dir ) );
}

export function scanSessions( options: ScanOptions ): FoundSession[] {
	const dirs = new Map<string, string | null>();
	for ( const parent of options.scanDirs ?? [] ) {
		for ( const dir of studioDirs( parent ) ) {
			dirs.set( dir, null );
		}
	}
	for ( const site of options.sites ) {
		for ( const dir of studioDirs( site.designs ) ) {
			dirs.set( dir, site.slug );
		}
	}

	const found: FoundSession[] = [];
	for ( const [ dir, site ] of dirs ) {
		const one = summarise( dir, path.join( dir, 'studio.json' ), 'studio', site );
		if ( one ) {
			found.push( one );
		}
	}
	for ( const site of options.sites ) {
		const kept = path.join( site.theme, 'docs', 'design', 'studio.json' );
		if ( ! fs.existsSync( kept ) ) {
			continue;
		}
		const keptRun = summarise( path.dirname( kept ), kept, 'kept', site.slug );
		if ( keptRun && ! found.some( ( f ) => f.summary.seed === keptRun.summary.seed ) ) {
			found.push( keptRun );
		}
	}
	return found.sort( ( a, b ) => b.summary.modified.localeCompare( a.summary.modified ) );
}

/** The newest readable studio folder for a seed, or null. */
export function findSession( options: ScanOptions, seed: number ): FoundSession | null {
	return scanSessions( options ).find( ( f ) => f.summary.seed === seed && f.record ) ?? null;
}
