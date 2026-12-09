/**
 * What must be true before the studio can be used, each with the fix.
 * Milestone 1 only reads a studio, so only the theme contract blocks it;
 * the tools Milestone 2 will run (PHP, Composer, Playwright, an agent CLI)
 * are reported as warnings now so nobody is surprised later.
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Check, ProjectReport } from '../shared/types.js';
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

export async function preflight( target: string, env: NodeJS.ProcessEnv = process.env ): Promise<ProjectReport> {
	const checks: Check[] = [];
	const add = ( check: Check ) => checks.push( check );

	const nodeMajor = parseInt( process.versions.node, 10 );
	add( { id: 'node', label: 'Node 20 or later', ok: nodeMajor >= 20, level: 'error', detail: `Node ${ process.versions.node }`, fix: 'Install Node 20 or later.' } );

	const style = read( path.join( target, 'style.css' ) );
	const version = style ? themeVersion( style ) : null;
	add( {
		id: 'theme',
		label: 'blockstudio-theme at --target',
		ok: Boolean( style ),
		level: 'error',
		detail: style ? `${ path.join( target, 'style.css' ) }` : `No style.css in ${ target }`,
		fix: 'Start Bench with --target pointing at a blockstudio-theme checkout.',
	} );
	add( {
		id: 'contract',
		label: `Theme version ${ CONTRACT.min } to below ${ CONTRACT.below }`,
		ok: Boolean( version && versionAccepted( version ) ),
		level: 'error',
		detail: version ? `Theme ${ version }` : 'No Version: in style.css',
		fix: version && ! versionAccepted( version ) ? `This Bench reads the studio of theme ${ CONTRACT.min } to ${ CONTRACT.below } (CONTRACT.md). Use a matching Bench, or update the theme.` : 'Point --target at a theme with the 0.11 studio tools.',
	} );

	const design = read( path.join( target, 'scripts', 'design.php' ) );
	const studio = fs.existsSync( path.join( target, 'scripts', 'design', 'studio.mjs' ) );
	const pkg = read( path.join( target, 'package.json' ) );
	const hasStudioScript = Boolean( pkg && /"studio"\s*:/.test( pkg ) );
	add( {
		id: 'studio-tools',
		label: 'Studio tools (--roll, npm run studio)',
		ok: Boolean( design?.includes( "'roll'" ) ) && studio && hasStudioScript,
		level: 'error',
		detail: [ design?.includes( "'roll'" ) ? 'composer design -- --roll' : 'no --roll in scripts/design.php', studio && hasStudioScript ? 'npm run studio' : 'no npm run studio' ].join( ', ' ),
		fix: 'Update the theme to 0.11.0 or later.',
	} );

	const [ php, composer, claude, codex ] = await Promise.all( [ run( 'php', [ '-v' ] ), run( 'composer', [ '--version', '--no-ansi' ] ), run( 'claude', [ '--version' ] ), run( 'codex', [ '--version' ] ) ] );
	add( { id: 'php', label: 'PHP 8.2 or later', ok: Boolean( php ), level: 'warn', detail: php ?? 'php not found on PATH', fix: 'Install PHP 8.2+ (needed to roll a studio from Bench, Milestone 2).' } );
	add( { id: 'composer', label: 'Composer', ok: Boolean( composer ), level: 'warn', detail: composer ?? 'composer not found on PATH', fix: 'Install Composer (needed to roll a studio from Bench, Milestone 2).' } );
	const playwright = fs.existsSync( path.join( target, 'node_modules', '@playwright', 'test', 'package.json' ) );
	add( { id: 'playwright', label: 'Playwright in the theme', ok: playwright, level: 'warn', detail: playwright ? 'node_modules/@playwright/test' : 'not installed in the theme', fix: `cd ${ target } && npm ci && npx playwright install chromium` } );

	const agent = ( env.DESIGN_AGENT ?? '' ).trim();
	const clis = [ claude && `claude (${ claude })`, codex && `codex (${ codex })` ].filter( Boolean );
	add( {
		id: 'agents',
		label: 'An agent CLI for blind designers',
		ok: Boolean( agent ) || clis.length > 0,
		level: 'warn',
		detail: [ agent ? `DESIGN_AGENT=${ agent.split( /\s+/ )[ 0 ] }…` : 'DESIGN_AGENT not set', ...clis ].join( '; ' ) || 'none found',
		fix: 'Install claude or codex, and set DESIGN_AGENT to the headless command, so runs are recorded as process-isolated.',
	} );

	return {
		target,
		themeVersion: version,
		contract: { commit: CONTRACT.commit, accepts: `>= ${ CONTRACT.min } < ${ CONTRACT.below }` },
		checks,
		ready: checks.every( ( c ) => c.ok || c.level !== 'error' ),
	};
}
