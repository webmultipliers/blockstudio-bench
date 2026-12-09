import type { EventBus } from './stream.js';
import type { Previews } from './preview.js';
import type { Workbench } from './workbench.js';

/** What every route is given: the sites and their runs, and the event bus. */
export interface BenchContext {
	bench: Workbench;
	bus: EventBus;
	/** Each site's WordPress, running in Playground (step 6). */
	previews: Previews;
	token: string;
	/** The exact origin the UI is served from, e.g. http://127.0.0.1:4173. */
	origin: string;
	/** Host header values accepted (DNS rebinding guard). */
	hosts: string[];
	/** Built UI folder; null serves a note instead (tests, dev). */
	clientDir: string | null;
}
