/**
 * Step 7: the site's theme as a zip WordPress installs (Appearance →
 * Themes → Add New → Upload), built the way the theme's own release is
 * (blockstudio-theme `.github/workflows/release.yml`): the files git would
 * archive, minus everything `.gitattributes` marks `export-ignore`, plus
 * Blockstudio installed by `composer install --no-dev`. Unlike a release it
 * takes the working folder as it is now, so work Claude has not committed
 * is included. Built in a temporary folder; the theme is only read.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { zipSync } from 'fflate';
import { runProcess } from './bridge/proc.js';

const MAX_BYTES = 300 * 1024 * 1024;

export class ZipError extends Error {}

/** The files git would put in an archive of the working folder, by path relative to the theme. */
export async function shippedFiles( theme: string, env: NodeJS.ProcessEnv ): Promise<string[]> {
	const listed = await runProcess( 'git', [ 'ls-files', '-z', '--cached', '--others', '--exclude-standard' ], { cwd: theme, env, timeoutMs: 60_000 } );
	if ( ! listed.ok ) {
		throw new ZipError( `git could not list the theme's files: ${ ( listed.stderr || listed.error || '' ).trim() }` );
	}
	const files = [ ...new Set( listed.stdout.split( '\0' ).filter( Boolean ) ) ].filter( ( f ) => fs.existsSync( path.join( theme, f ) ) );
	// `git archive` leaves out a folder marked export-ignore with everything in it, so each file's folders are asked about too.
	const ancestors = ( f: string ) => f.split( '/' ).slice( 0, -1 ).map( ( _, i, parts ) => parts.slice( 0, i + 1 ).join( '/' ) );
	const asked = [ ...new Set( files.flatMap( ( f ) => [ ...ancestors( f ), f ] ) ) ];
	const attrs = await runProcess( 'git', [ 'check-attr', '-z', '--stdin', 'export-ignore' ], { cwd: theme, env, timeoutMs: 60_000, stdin: asked.join( '\0' ) + '\0' } );
	if ( ! attrs.ok ) {
		throw new ZipError( `git could not read .gitattributes: ${ ( attrs.stderr || attrs.error || '' ).trim() }` );
	}
	const ignored = new Set<string>();
	const parts = attrs.stdout.split( '\0' );
	for ( let i = 0; i + 2 < parts.length; i += 3 ) {
		if ( parts[ i + 2 ] === 'set' ) {
			ignored.add( parts[ i ]! );
		}
	}
	return files.filter( ( f ) => ! ignored.has( f ) && ! ancestors( f ).some( ( dir ) => ignored.has( dir ) ) );
}

export async function themeZip( theme: string, folder: string, env: NodeJS.ProcessEnv, onLine?: ( line: string ) => void ): Promise<Uint8Array> {
	const files = await shippedFiles( theme, env );
	const build = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-zip-' ) );
	try {
		const root = path.join( build, folder );
		for ( const rel of [ ...files, 'composer.json', 'composer.lock' ] ) {
			const from = path.join( theme, rel );
			const stat = fs.lstatSync( from, { throwIfNoEntry: false } );
			if ( ! stat?.isFile() ) {
				continue;
			}
			fs.mkdirSync( path.dirname( path.join( root, rel ) ), { recursive: true } );
			fs.copyFileSync( from, path.join( root, rel ) );
		}
		const installed = await runProcess( 'composer', [ 'install', `--working-dir=${ root }`, '--no-dev', '--optimize-autoloader', '--no-interaction', '--no-ansi', '--no-progress', '--prefer-dist' ], { cwd: root, env, timeoutMs: 600_000, onLine } );
		if ( ! installed.ok ) {
			throw new ZipError( `composer install failed: ${ ( installed.stderr || installed.error || '' ).trim().split( '\n' ).slice( -3 ).join( ' / ' ) }` );
		}
		fs.rmSync( path.join( root, 'composer.json' ), { force: true } );
		fs.rmSync( path.join( root, 'composer.lock' ), { force: true } );
		if ( ! fs.existsSync( path.join( root, 'vendor', 'autoload.php' ) ) || ! fs.existsSync( path.join( root, 'style.css' ) ) ) {
			throw new ZipError( 'The zip would be missing style.css or vendor/autoload.php.' );
		}
		const out: Record<string, Uint8Array> = {};
		let total = 0;
		const walk = ( rel: string ) => {
			for ( const entry of fs.readdirSync( path.join( build, rel ), { withFileTypes: true } ) ) {
				const child = rel ? `${ rel }/${ entry.name }` : entry.name;
				if ( entry.isDirectory() ) {
					walk( child );
				} else if ( entry.isFile() ) {
					const bytes = fs.readFileSync( path.join( build, child ) );
					total += bytes.length;
					if ( total > MAX_BYTES ) {
						throw new ZipError( `The theme is larger than ${ MAX_BYTES / 1024 / 1024 } MB.` );
					}
					out[ child ] = bytes;
				}
			}
		};
		walk( folder );
		return zipSync( out, { level: 6 } );
	} finally {
		fs.rmSync( build, { recursive: true, force: true } );
	}
}
