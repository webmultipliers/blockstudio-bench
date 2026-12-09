/**
 * What must be true, each with the command that fixes it. Two lists:
 * this computer's tools (Bench needs them to set a site up and draw), and
 * one site's theme against the contract (Bench pulled it in, so this
 * only fails when someone changed it by hand).
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Check } from '../shared/types.js';
import { CONTRACT, themeVersion, versionAccepted } from './contract.js';

function run( bin: string, args: string[] ): Promise<string | null> {
	return new Promise( ( resolve ) => {
		execFile( bin, args, { timeout: 5000, shell: false, windowsHide: true }, ( error, stdout, stderr ) => {
			resolve( error ? null : ( stdout || stderr ).trim().split( '\n' )[ 0 ] ?? '' );
		} );
	} );
}

function read( file: string ): string | null {
	try {
		return fs.readFileSync( file, 'utf8' );
	} catch {
		return null;
	}
}

export async function preflight(): Promise<{ checks: Check[]; ready: boolean }> {
	const checks: Check[] = [];
	const add = ( check: Check ) => checks.push( check );

	const nodeMajor = parseInt( process.versions.node, 10 );
	add( { id: 'node', label: 'Node 20 or later', ok: nodeMajor >= 20, level: 'error', detail: `Node ${ process.versions.node }`, fix: 'brew install node' } );

	const [ git, php, composer ] = await Promise.all( [ run( 'git', [ '--version' ] ), run( 'php', [ '-v' ] ), run( 'composer', [ '--version', '--no-ansi' ] ) ] );
	add( { id: 'git', label: 'Git (downloads the theme)', ok: Boolean( git ), level: 'error', detail: git ?? 'git not found on PATH', fix: 'xcode-select --install' } );
	add( { id: 'php', label: 'PHP 8.2 or later (the theme\'s tools)', ok: Boolean( php ), level: 'error', detail: php ?? 'php not found on PATH', fix: 'brew install php' } );
	add( { id: 'composer', label: 'Composer (the theme\'s PHP packages)', ok: Boolean( composer ), level: 'error', detail: composer ?? 'composer not found on PATH', fix: 'brew install composer' } );

	const browser = screenshotBrowser();
	add( { id: 'browser', label: 'Screenshot browser (draws and measures each design)', ok: Boolean( browser ), level: 'error', detail: browser ?? 'Chromium for Playwright is not installed', fix: 'cd blockstudio-bench && npx playwright install chromium' } );

	return { checks, ready: checks.every( ( c ) => c.ok || c.level !== 'error' ) };
}

/** The Chromium Bench's studio renders with, when it is on this computer. */
export function screenshotBrowser(): string | null {
	const named = process.env.BENCH_CHROMIUM;
	if ( named ) {
		return fs.existsSync( named ) ? named : null;
	}
	try {
		const file = ( createRequire( import.meta.url )( 'playwright' ) as { chromium: { executablePath(): string } } ).chromium.executablePath();
		return fs.existsSync( file ) ? file : null;
	} catch {
		return null;
	}
}

/**
 * One site's theme folder against what this Bench reads. A new project
 * restarts its own version at 0.1.0, so the version that counts is the
 * release Bench pulled in (bench.json), when there is one.
 */
export function themeChecks( theme: string, startedFrom: string | null = null ): { themeVersion: string | null; checks: Check[]; ready: boolean } {
	const checks: Check[] = [];
	const style = read( path.join( theme, 'style.css' ) );
	const version = startedFrom ? startedFrom.replace( /^v/, '' ) : style ? themeVersion( style ) : null;
	checks.push( {
		id: 'contract',
		label: `blockstudio-theme ${ CONTRACT.min } to below ${ CONTRACT.below }`,
		ok: Boolean( version && versionAccepted( version ) ),
		level: 'error',
		detail: ! style ? `No theme in ${ theme }` : version ? `${ startedFrom ? 'Started from' : 'Theme' } ${ version }` : 'No Version: in style.css',
		fix: 'Make a new site; Bench pulls in a theme it reads.',
	} );
	// The studio is Bench's own (0.5): the theme needs only to take the pick.
	const design = read( path.join( theme, 'scripts', 'design.php' ) );
	checks.push( {
		id: 'design-tool',
		label: 'The theme takes a design (composer design -- --answers)',
		ok: Boolean( design?.includes( "'answers:'" ) ),
		level: 'error',
		detail: design?.includes( "'answers:'" ) ? 'present' : 'scripts/design.php is missing or has no --answers',
		fix: 'Make a new site; Bench pulls in a theme that has it.',
	} );
	return { themeVersion: version, checks, ready: checks.every( ( c ) => c.ok ) };
}
