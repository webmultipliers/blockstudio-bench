import type { StudioDetail } from '../shared/types';

export type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** One job per step, in the order the work happens. */
export const STEPS: { n: Step; title: string; short: string; blurb: string }[] = [
	{ n: 1, title: 'Tell Claude about the site', short: 'Brief', blurb: 'In the chat panel' },
	{ n: 2, title: 'Claude draws first screens', short: 'Draw', blurb: 'Shown here as they land' },
	{ n: 3, title: 'Choose a design', short: 'Choose', blurb: 'Pick one' },
	{ n: 4, title: 'Settle the proposal', short: 'Propose', blurb: 'Claude turns your pick into a proposal; you approve it' },
	{ n: 5, title: 'Claude builds the site', short: 'Build', blurb: 'Until the site checks pass' },
	{ n: 6, title: 'Try and review the site', short: 'Review', blurb: 'In Cove, with a design review' },
	{ n: 7, title: 'Export the theme', short: 'Export', blurb: 'A zip for any WordPress' },
];

/**
 * How far a run has got, from what is on disk: drawn and measured means it
 * is time to choose; picked means the proposal (sent, sketched, approved);
 * a proposal applied means Claude is building; the site check passing means
 * it can be reviewed and exported (7 is reachable, 6 is where it opens).
 */
export function stepOf( detail: StudioDetail | null, chosen: string | null ): Step {
	if ( ! detail ) {
		return 1;
	}
	const measured = detail.record.candidates.every( ( c ) => c.measured );
	if ( ! measured ) {
		return 2;
	}
	if ( detail.record.picked && detail.build?.applied ) {
		return detail.build.ready?.passed ? 7 : 5;
	}
	if ( detail.record.picked && detail.build?.proposal ) {
		return 4;
	}
	// Sent to Claude already: the theme's pick is the design chosen here.
	return detail.record.picked && chosen === detail.record.picked ? 4 : 3;
}

const key = ( seed: number ) => `bench-chosen-${ seed }`;
/** The design chosen on this run, kept in the browser until it is picked. (Older Benches kept a list: its first entry.) */
export const loadChosen = ( seed: number ): string | null => {
	try {
		const v = JSON.parse( localStorage.getItem( key( seed ) ) ?? 'null' ) as unknown;
		const first = Array.isArray( v ) ? v[ 0 ] : v;
		return typeof first === 'string' ? first : null;
	} catch {
		return null;
	}
};
/** Whether this browser has made (or undone) a choice on this run. */
export const hasChosen = ( seed: number ): boolean => localStorage.getItem( key( seed ) ) !== null;
export const saveChosen = ( seed: number, id: string | null ) => localStorage.setItem( key( seed ), JSON.stringify( id ) );
