/**
 * The habit check: what a first screen has in common with every page an
 * agent makes when nobody decided anything (the usual fonts, gradient
 * text, a chip above the headline...). Bench does not carry these rules.
 * It runs Impeccable's detector (https://github.com/pbakaus/impeccable,
 * Apache-2.0) as a program of its own, by `npx`, and reads what it prints;
 * none of its code is in Bench.
 *
 * The findings are advice. They never fail a design and the critic never
 * sees them: they go into `measured.json` as `habits`, where the designer's
 * second pass reads them (REFINE.md says how). When the detector cannot
 * run (no network, no npx), designs are measured without it.
 *
 * BENCH_HABITS is the command to run in place of the default, or `off`.
 */
import { execFile } from 'node:child_process';

/** The release Bench was written against. Raise it on purpose, with a look at what the rules now say. */
export const IMPECCABLE = 'impeccable@4.13.8';
const MOST = 8;

export type HabitRun = ( file: string ) => Promise<{ code: number; stdout: string }>;

/** The command, or null when the check is switched off. */
export function habitCommand( env: NodeJS.ProcessEnv = process.env ): string[] | null {
	const set = ( env.BENCH_HABITS ?? '' ).trim();
	if ( set === 'off' ) {
		return null;
	}
	return set ? set.split( /\s+/ ) : [ 'npx', '--yes', IMPECCABLE ];
}

function runner( command: string[] ): HabitRun {
	return ( file ) =>
		new Promise( ( resolve, reject ) => {
			execFile(
				command[ 0 ]!,
				[ ...command.slice( 1 ), 'detect', '--json', '--no-config', file ],
				// Nothing about the run leaves the machine: no telemetry, no update check.
				{ timeout: 180_000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, DO_NOT_TRACK: '1' }, shell: process.platform === 'win32' },
				( error, stdout ) => {
					const code = error ? ( typeof error.code === 'number' ? error.code : -1 ) : 0;
					// 0 is clean and 2 is "findings"; anything else did not scan.
					if ( code !== 0 && code !== 2 ) {
						reject( new Error( String( error?.message ?? 'the detector failed' ).split( '\n' )[ 0 ] ) );
						return;
					}
					resolve( { code, stdout } );
				}
			);
		} );
}

/** One line per finding, the same rule named once, at most eight. */
export function readHabits( stdout: string ): string[] {
	const found: unknown = JSON.parse( stdout.trim() || '[]' );
	if ( ! Array.isArray( found ) ) {
		throw new Error( 'the detector did not print a list' );
	}
	const lines = new Map<string, string>();
	for ( const one of found ) {
		if ( ! one || typeof one !== 'object' ) {
			continue;
		}
		const f = one as Record<string, unknown>;
		const id = typeof f.antipattern === 'string' ? f.antipattern : '';
		if ( ! id || lines.has( id ) ) {
			continue;
		}
		const name = typeof f.name === 'string' && f.name ? f.name : id;
		const what = typeof f.snippet === 'string' ? f.snippet.replace( /\s+/g, ' ' ).trim().slice( 0, 100 ) : '';
		lines.set( id, what ? `${ name }: ${ what }` : name );
	}
	return [ ...lines.values() ].slice( 0, MOST );
}

/**
 * A checker for one render. After the first failure it stops trying, so a
 * machine without network waits once, not once per design. `why` says what
 * went wrong, for the log.
 */
export function habitChecker( run: HabitRun | null = ( ( command ) => ( command ? runner( command ) : null ) )( habitCommand() ) ): { check: ( file: string ) => Promise<string[] | undefined>; why: () => string } {
	let broken = run ? '' : 'off';
	return {
		check: async ( file ) => {
			if ( ! run || broken ) {
				return undefined;
			}
			try {
				return readHabits( ( await run( file ) ).stdout );
			} catch ( error ) {
				broken = String( ( error as Error ).message ).split( '\n' )[ 0 ]!;
				return undefined;
			}
		},
		why: () => ( broken === 'off' ? '' : broken ),
	};
}
