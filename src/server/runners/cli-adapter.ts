/**
 * Local CLI agents, each started as its own process in its own studio
 * folder, so the theme's AGENTS.md and docs are never in its working tree.
 *
 * What still reaches it is said in the UI: the CLI's user-level config and
 * memory (for claude, ~/.claude/CLAUDE.md), and a model family's habits.
 * For claude Bench turns off what it can from the command line: project
 * and local settings, MCP servers, session saving.
 *
 * The agent command is chosen once at launch (--agent claude|codex, or
 * DESIGN_AGENT), never from an HTTP request.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { AgentJob, AgentResult } from './types.js';
import { runProcess, splitWords } from '../bridge/proc.js';

export interface AgentConfig {
	kind: 'claude' | 'codex' | 'custom';
	bin: string;
	/** Words around the prompt; the prompt goes at promptIndex (default: last). */
	args: string[];
	promptIndex?: number;
	/** Shown to the user, and passed to `studio roll` as DESIGN_AGENT so the run records process isolation. */
	display: string;
}

export function onPath( bin: string, env: NodeJS.ProcessEnv = process.env ): string | null {
	if ( bin.includes( '/' ) ) {
		return fs.existsSync( bin ) ? path.resolve( bin ) : null;
	}
	for ( const dir of ( env.PATH ?? '' ).split( path.delimiter ) ) {
		const full = path.join( dir, bin );
		try {
			fs.accessSync( full, fs.constants.X_OK );
			return full;
		} catch {
			// Next.
		}
	}
	return null;
}

const PRESETS: Record<'claude' | 'codex', string[]> = {
	claude: [ '-p', '--permission-mode', 'acceptEdits', '--allowedTools', 'Read,Write,Edit,Glob,Grep', '--setting-sources', 'user', '--strict-mcp-config', '--no-session-persistence' ],
	codex: [ 'exec', '--skip-git-repo-check', '--full-auto' ],
};

/**
 * Pick the agent: an explicit --agent, else DESIGN_AGENT, else claude,
 * else codex. Returns null when none is usable; the UI then says how.
 */
export function resolveAgent( choice: string | undefined, env: NodeJS.ProcessEnv = process.env ): AgentConfig | null {
	const custom = ( env.DESIGN_AGENT ?? '' ).trim();
	const order = choice ? [ choice ] : [ custom ? 'custom' : '', 'claude', 'codex' ].filter( Boolean );
	for ( const kind of order ) {
		if ( kind === 'custom' || ( kind !== 'claude' && kind !== 'codex' ) ) {
			const line = kind === 'custom' ? custom : kind;
			const words = splitWords( line );
			const bin = words[ 0 ] && onPath( words[ 0 ], env );
			if ( bin ) {
				return { kind: 'custom', bin, args: words.slice( 1 ), display: line };
			}
			continue;
		}
		const bin = onPath( kind, env );
		if ( bin ) {
			const args = PRESETS[ kind ];
			// claude's --allowedTools takes a list, so the prompt goes straight after -p.
			const promptIndex = kind === 'claude' ? 1 : undefined;
			return { kind, bin, args, promptIndex, display: [ kind, ...args ].join( ' ' ) };
		}
	}
	return null;
}

/** Variables a blind process keeps: enough to find its binary, its login and a locale. Nothing that points at the theme. */
const KEEP = /^(PATH|HOME|USER|LOGNAME|SHELL|LANG|LC_[A-Z]+|TERM|TMPDIR|TZ|XDG_[A-Z_]+|SSL_CERT_FILE|NODE_EXTRA_CA_CERTS|HTTPS?_PROXY|https?_proxy|NO_PROXY|no_proxy|ANTHROPIC_[A-Z_]+|CLAUDE_CODE_[A-Z_]+|OPENAI_[A-Z_]+|CODEX_[A-Z_]+|AWS_[A-Z_]+|GOOGLE_[A-Z_]+|CLOUD_ML_REGION)$/;

export function scrubEnv( env: NodeJS.ProcessEnv, target: string ): NodeJS.ProcessEnv {
	const out: NodeJS.ProcessEnv = {};
	for ( const [ name, value ] of Object.entries( env ) ) {
		if ( value !== undefined && KEEP.test( name ) && ! value.includes( target ) ) {
			out[ name ] = value;
		}
	}
	return out;
}

export async function runAgent( agent: AgentConfig, job: AgentJob, env: NodeJS.ProcessEnv, target: string, onLine: ( line: string ) => void ): Promise<AgentResult> {
	const args = [ ...agent.args ];
	args.splice( agent.promptIndex ?? args.length, 0, job.prompt );
	const result = await runProcess( agent.bin, args, {
		cwd: job.cwd,
		env: { ...scrubEnv( env, target ), PWD: job.cwd },
		timeoutMs: job.timeoutMs,
		onLine,
	} );
	return {
		ok: result.ok,
		isolation: 'process',
		provider: `cli:${ agent.kind === 'custom' ? path.basename( agent.bin ) : agent.kind }`,
		durationMs: result.durationMs,
		stdout: result.stdout,
		stderr: result.stderr,
		error: result.error ?? ( result.ok ? undefined : `exited with ${ result.code }` ),
	};
}
