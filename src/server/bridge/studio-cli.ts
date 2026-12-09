/**
 * Bench's own studio command (bin/studio.ts), run as a child process with
 * arguments Bench built from validated values: the same command the site's
 * CLAUDE.md gives the agent in the developer's editor, so both write the
 * same files the same way. The page runs only `more` and `pick`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProcResult } from './proc.js';
import { runProcess } from './proc.js';

export interface StudioCli {
	more( studio: string ): Promise<ProcResult>;
	pick( studio: string, id: string ): Promise<ProcResult>;
	/** The command line a call runs, for the CLI mirror. */
	describe( name: 'more' | 'pick', studio: string, extra?: string ): string;
}

/** dist/bin/studio.js, from wherever this file was built to. */
export function studioScript(): string {
	const here = path.dirname( fileURLToPath( import.meta.url ) );
	const found = [ path.resolve( here, '../../../bin/studio.js' ), path.resolve( here, '../../../dist/bin/studio.js' ) ].find( ( f ) => fs.existsSync( f ) );
	return found ?? path.resolve( here, '../../../dist/bin/studio.js' );
}

/** How a person types it: `node "<bench>/dist/bin/studio.js"`. */
export const studioCommand = () => `node "${ studioScript() }"`;

export function studioCli( theme: string, env: NodeJS.ProcessEnv, onLine: ( line: string ) => void ): StudioCli {
	const run = ( args: string[], timeoutMs: number ) =>
		runProcess( process.execPath, [ studioScript(), ...args ], { cwd: path.dirname( theme ), env, timeoutMs, onLine } );
	return {
		more: ( dir ) => run( [ 'more', `--studio=${ dir }` ], 120_000 ),
		pick: ( dir, id ) => run( [ 'pick', `--studio=${ dir }`, `--id=${ id }`, `--theme=${ theme }` ], 120_000 ),
		describe: ( name, dir, extra = '' ) =>
			( {
				more: `studio more --studio=${ dir }`,
				pick: `studio pick --studio=${ dir } --id=${ extra }`,
			} )[ name ].replace( /\s+/g, ' ' ),
	};
}
