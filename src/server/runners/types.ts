/** One agent process: its role, where it runs, what it is told, how long it may take. */
export type Role = 'designer' | 'control' | 'critic' | 'refine';

export interface AgentJob {
	role: Role;
	/** The process's working folder: a studio subfolder, never the theme. */
	cwd: string;
	/** The one line the agent is started with. The tool-written PROMPT.md / REFINE.md says the rest. */
	prompt: string;
	timeoutMs: number;
	/** Shown in logs: t1, control, critic. */
	label: string;
}

export interface AgentResult {
	ok: boolean;
	isolation: 'process';
	provider: string;
	durationMs: number;
	stdout: string;
	stderr: string;
	error?: string;
}

/** Spec §4.D. */
export const TIMEOUTS: Record<Role, number> = {
	designer: 180_000,
	control: 180_000,
	critic: 120_000,
	refine: 180_000,
};
