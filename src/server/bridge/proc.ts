/**
 * The one place Bench starts a process. Always execFile-style (no shell),
 * always with a timeout, output streamed line by line to a callback and
 * kept (capped) for the result. A process that outlives its timeout is
 * sent SIGTERM, then SIGKILL five seconds later.
 */
import { spawn } from 'node:child_process';

export interface ProcOptions {
	cwd: string;
	env: NodeJS.ProcessEnv;
	timeoutMs: number;
	onLine?: ( line: string, stream: 'stdout' | 'stderr' ) => void;
	stdin?: string;
}

export interface ProcResult {
	ok: boolean;
	code: number | null;
	timedOut: boolean;
	durationMs: number;
	stdout: string;
	stderr: string;
	error?: string;
}

const KEEP = 64 * 1024;

export function runProcess( bin: string, args: string[], options: ProcOptions ): Promise<ProcResult> {
	const started = Date.now();
	return new Promise( ( resolve ) => {
		let stdout = '';
		let stderr = '';
		let timedOut = false;
		let settled = false;
		const child = spawn( bin, args, { cwd: options.cwd, env: options.env, shell: false, windowsHide: true, stdio: [ options.stdin === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe' ] } );
		const finish = ( result: Omit<ProcResult, 'durationMs' | 'stdout' | 'stderr' | 'timedOut'> ) => {
			if ( settled ) {
				return;
			}
			settled = true;
			clearTimeout( timer );
			clearTimeout( killer );
			resolve( { ...result, timedOut, durationMs: Date.now() - started, stdout, stderr } );
		};
		const pipe = ( stream: NodeJS.ReadableStream | null, name: 'stdout' | 'stderr' ) => {
			let partial = '';
			stream?.setEncoding( 'utf8' );
			stream?.on( 'data', ( chunk: string ) => {
				if ( name === 'stdout' ) {
					stdout = ( stdout + chunk ).slice( -KEEP );
				} else {
					stderr = ( stderr + chunk ).slice( -KEEP );
				}
				const lines = ( partial + chunk ).split( /\r?\n/ );
				partial = lines.pop() ?? '';
				for ( const line of lines ) {
					options.onLine?.( line, name );
				}
			} );
			stream?.on( 'end', () => partial && options.onLine?.( partial, name ) );
		};
		pipe( child.stdout, 'stdout' );
		pipe( child.stderr, 'stderr' );
		if ( options.stdin !== undefined ) {
			child.stdin?.end( options.stdin );
		}
		let killer: NodeJS.Timeout | undefined;
		const timer = setTimeout( () => {
			timedOut = true;
			child.kill( 'SIGTERM' );
			killer = setTimeout( () => child.kill( 'SIGKILL' ), 5000 );
		}, options.timeoutMs );
		child.on( 'error', ( error ) => finish( { ok: false, code: null, error: error.message } ) );
		child.on( 'close', ( code ) => finish( { ok: code === 0 && ! timedOut, code, error: timedOut ? `timed out after ${ Math.round( options.timeoutMs / 1000 ) }s` : undefined } ) );
	} );
}

/** Split a command line into words the way a shell would for plain quoting, without running a shell. */
export function splitWords( line: string ): string[] {
	const words: string[] = [];
	let word = '';
	let quote: '"' | "'" | null = null;
	let has = false;
	for ( let i = 0; i < line.length; i++ ) {
		const ch = line[ i ]!;
		if ( quote ) {
			if ( ch === quote ) {
				quote = null;
			} else if ( ch === '\\' && quote === '"' && i + 1 < line.length ) {
				word += line[ ++i ];
			} else {
				word += ch;
			}
		} else if ( ch === '"' || ch === "'" ) {
			quote = ch;
			has = true;
		} else if ( ch === '\\' && i + 1 < line.length ) {
			word += line[ ++i ];
			has = true;
		} else if ( /\s/.test( ch ) ) {
			if ( has || word ) {
				words.push( word );
			}
			word = '';
			has = false;
		} else {
			word += ch;
			has = true;
		}
	}
	if ( quote ) {
		throw new Error( 'unclosed quote' );
	}
	if ( has || word ) {
		words.push( word );
	}
	return words;
}
