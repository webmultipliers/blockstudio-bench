/**
 * The theme's own commands, and only these, with arguments Bench built
 * from validated values. Bench never re-implements what they do.
 */
import type { ProcResult } from './proc.js';
import { runProcess } from './proc.js';

export interface ThemeCli {
	roll( input: { brief: string; seed: number; studio: string; designAgent: string } ): Promise<ProcResult>;
	refs( studio: string ): Promise<ProcResult>;
	render( studio: string ): Promise<ProcResult>;
	more( studio: string ): Promise<ProcResult>;
	pick( studio: string, id: string ): Promise<ProcResult>;
	/** The command line a call runs, for the CLI mirror. */
	describe( name: 'roll' | 'refs' | 'render' | 'more' | 'pick', studio: string, extra?: string ): string;
}

export function themeCli( target: string, env: NodeJS.ProcessEnv, onLine: ( line: string ) => void ): ThemeCli {
	const composer = ( args: string[], extraEnv: NodeJS.ProcessEnv = {}, timeoutMs = 120_000 ) =>
		runProcess( 'composer', [ '--no-interaction', '--no-ansi', 'design', '--', ...args ], { cwd: target, env: { ...env, DESIGN_OFFLINE: '1', ...extraEnv }, timeoutMs, onLine } );
	const studio = ( command: 'render', dir: string, timeoutMs: number ) => runProcess( 'npm', [ 'run', '--silent', 'studio', '--', command, dir ], { cwd: target, env, timeoutMs, onLine } );
	return {
		roll: ( { brief, seed, studio: dir, designAgent } ) => composer( [ '--roll', `--brief=${ brief }`, `--seed=${ seed }`, `--studio=${ dir }` ], { DESIGN_AGENT: designAgent } ),
		refs: ( dir ) => composer( [ '--refs', `--studio=${ dir }` ], {}, 300_000 ),
		render: ( dir ) => studio( 'render', dir, 600_000 ),
		more: ( dir ) => composer( [ '--more', `--studio=${ dir }` ] ),
		pick: ( dir, id ) => composer( [ `--pick=${ id }`, `--studio=${ dir }` ] ),
		describe: ( name, dir, extra = '' ) =>
			( {
				roll: `composer design -- --roll --brief=FILE ${ extra } --studio=${ dir }`,
				refs: `composer design -- --refs --studio=${ dir }`,
				render: `npm run studio -- render ${ dir }`,
				more: `composer design -- --more --studio=${ dir }`,
				pick: `composer design -- --pick=${ extra } --studio=${ dir }`,
			} )[ name ].replace( /\s+/g, ' ' ),
	};
}
