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
	verdict?: 'kept' | 'refine' | 'cut';
	reason?: string;
}

export interface StudioRecord {
	seed: number;
	isolation: Isolation;
	/**
	 * `{ asked, loaded }` from the roll; `refs` adds what it accepted, refused
	 * and warned about (theme 0.12 runs carry those without `loaded`).
	 */
	references: {
		asked: number;
		loaded?: number;
		owner?: number;
		accepted?: number;
		refused?: { id: string; file?: string; why: string[] }[];
		warnings?: string[];
	};
	/** `blockstudio-bench <version>` on a run Bench rolled; absent on one the theme rolled. */
	made_by?: string;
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
	/** Where Bench makes site folders: the folder VS Code has open. */
	workspace: string;
	contract: { commit: string; accepts: string };
	/** Tools this computer needs, each with the command that installs it. */
	checks: Check[];
	ready: boolean;
	/** The agent CLI chosen at launch, or null when none is usable. */
	agent: { kind: string; display: string } | null;
	/** Seeds with a job running in this Bench, and the step. */
	running: Record<number, string>;
}

export interface SiteSetup {
	state: 'running' | 'ready' | 'failed';
	/** The step running now, or the one that failed. */
	step: string;
	/** Step ids finished, so a retry starts where it stopped. */
	done: string[];
	error?: string;
}

export interface SiteSummary {
	name: string;
	slug: string;
	/** The site's folder, and the theme and designs folders in it. */
	dir: string;
	theme: string;
	designs: string;
	created: string;
	themeTag: string | null;
	setup: SiteSetup;
	/** Design runs in designs/. */
	runs: number;
	/** A design job is running for this site. */
	running: boolean;
}

export interface SiteDetail extends SiteSummary {
	themeVersion: string | null;
	/** The theme in this site against the contract. */
	checks: Check[];
	ready: boolean;
	sessions: SessionSummary[];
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
	/** The site's name from the brief's first line. */
	title: string;
	/** The site (slug) whose designs folder holds this run. */
	site: string | null;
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
	/** The owner's change requests per design and Claude's replies. */
	chat: Record<string, { role: 'you' | 'claude'; text: string; at: string }[]>;
	/** The site's theme folder, where Claude Code builds. */
	target: string;
	/** The site this run belongs to. */
	site: { slug: string; name: string; dir: string } | null;
	/** The site's name, from the first line of the brief. */
	title: string;
}
