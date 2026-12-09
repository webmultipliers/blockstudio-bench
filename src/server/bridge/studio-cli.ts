/**
 * Bench's own studio commands (bin/studio.ts), run as a child process with
 * arguments Bench built from validated values: the same command the site's
 * CLAUDE.md gives the agent in the developer's editor, so both write the
 * same files the same way. Until 0.5 these were the theme's
 * `composer design -- --roll` and friends.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProcResult } from './proc.js';
import { runProcess } from './proc.js';

export interface StudioCli {
	roll( input: { brief: string; seed: number; studio: string; designAgent: string } ): Promise<ProcResult>;
	refs( studio: string ): Promise<ProcResult>;
	render( studio: string ): Promise<ProcResult>;
	more( studio: string ): Promise<ProcResult>;
	pick( studio: string, id: string ): Promise<ProcResult>;
	/** The command line a call runs, for the CLI mirror. */
	describe( name: 'roll' | 'refs' | 'render' | 'more' | 'pick', studio: string, extra?: string ): string;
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
	const run = ( args: string[], timeoutMs: number, extraEnv: NodeJS.ProcessEnv = {} ) =>
		runProcess( process.execPath, [ studioScript(), ...args ], { cwd: path.dirname( theme ), env: { ...env, ...extraEnv }, timeoutMs, onLine } );
	return {
		roll: ( { brief, seed, studio, designAgent } ) => run( [ 'roll', `--brief=${ brief }`, `--seed=${ seed }`, `--studio=${ studio }` ], 120_000, { DESIGN_AGENT: designAgent } ),
		refs: ( dir ) => run( [ 'refs', `--studio=${ dir }` ], 300_000 ),
		render: ( dir ) => run( [ 'render', `--studio=${ dir }` ], 600_000 ),
		more: ( dir ) => run( [ 'more', `--studio=${ dir }` ], 120_000 ),
		pick: ( dir, id ) => run( [ 'pick', `--studio=${ dir }`, `--id=${ id }`, `--theme=${ theme }` ], 120_000 ),
		describe: ( name, dir, extra = '' ) =>
			( {
				roll: `studio roll --brief=FILE ${ extra } --studio=${ dir }`,
				refs: `studio refs --studio=${ dir }`,
				render: `studio render --studio=${ dir }`,
				more: `studio more --studio=${ dir }`,
				pick: `studio pick --studio=${ dir } --id=${ extra }`,
			} )[ name ].replace( /\s+/g, ' ' ),
	};
}
