/**
 * The shapes Bench reads from blockstudio-theme, as CONTRACT.md records
 * them, and the shapes the Bench API answers with. Shared by the server
 * and the UI so neither invents a field.
 */

export type Isolation = 'process' | 'prompt-only';
export type MeasuredResult = 'pass' | 'fail' | 'unmeasured' | 'missing';

export interface Roll {
	headline: [ number, number ];
	field: number;
	type_ratio: number;
}

export interface Candidate {
	id: string;
	round: number;
	control: boolean;
	roll?: Roll;
	measured?: { result: MeasuredResult; why: string[] };
	idea?: string;
	kept?: Partial<Record<keyof Roll, boolean>>;
	broke?: string;
	refs?: string[];
	fonts?: string[];
	group?: string;
	verdict?: 'kept' | 'cut';
	reason?: string;
}

export interface StudioRecord {
	seed: number;
	isolation: Isolation;
	references: { asked: number; loaded: number };
	candidates: Candidate[];
	picked: string | null;
	critic?: { picked: string[]; apart: string };
}

export interface Check {
	id: string;
	label: string;
	ok: boolean;
	/** `error` blocks the studio; `warn` is shown and does not. */
	level: 'error' | 'warn';
	detail: string;
	fix?: string;
}

export interface ProjectReport {
	target: string;
	themeVersion: string | null;
	contract: { commit: string; accepts: string };
	checks: Check[];
	ready: boolean;
}

export interface LockState {
	pid: number;
	startedAt: string;
	alive: boolean;
}

export interface SessionSummary {
	seed: number;
	dir: string;
	/** `studio` is a folder from --roll; `kept` is the theme's docs/design/studio.json. */
	source: 'studio' | 'kept';
	modified: string;
	isolation: Isolation | null;
	candidates: number;
	measured: boolean;
	judged: boolean;
	picked: string | null;
	lock: LockState | null;
	error?: string;
}

/** One picture or file a candidate has on disk, by the names render gives them. */
export interface CandidateFiles {
	id: string;
	images: Partial<Record<'desktop' | 'phone' | 'desktop-dark' | 'phone-dark', string>>;
	thumb: boolean;
	thumbDark: boolean;
}

export interface StudioDetail {
	summary: SessionSummary;
	record: StudioRecord;
	files: CandidateFiles[];
	/** The critic's verdict.json as written, when there is one. */
	verdict: unknown;
	/** The commands that produced or would continue this run, shown, not run. */
	commands: { label: string; command: string }[];
}
