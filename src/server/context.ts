import type { ScanOptions } from './sessions.js';
import type { EventBus } from './stream.js';
import type { Orchestrator } from './orchestrator.js';
import type { AgentConfig } from './runners/cli-adapter.js';

/** What every route is given: where the theme is, where studios are, and the event bus. */
export interface BenchContext {
	target: string;
	scan: ScanOptions;
	bus: EventBus;
	token: string;
	/** The exact origin the UI is served from, e.g. http://127.0.0.1:4173. */
	origin: string;
	/** Host header values accepted (DNS rebinding guard). */
	hosts: string[];
	/** Built UI folder; null serves a note instead (tests, dev). */
	clientDir: string | null;
	orchestrator: Orchestrator;
	agent: AgentConfig | null;
}
