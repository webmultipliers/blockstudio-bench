import type { StudioDetail } from '../shared/types';

export type Step = 1 | 2 | 3 | 4 | 5 | 6;

export const STEPS: { n: Step; title: string; short: string; blurb: string }[] = [
	{ n: 1, title: 'Tell Claude about the site', short: 'Brief', blurb: 'In the chat panel' },
	{ n: 2, title: 'Claude draws first screens', short: 'Draw', blurb: 'Shown here as they land' },
	{ n: 3, title: 'Choose a direction', short: 'Choose', blurb: 'Pick one' },
	{ n: 4, title: 'Hand it to Claude', short: 'Hand off', blurb: 'Claude sketches the proposal' },
	{ n: 5, title: 'Review the proposal', short: 'Review', blurb: 'Answer what Claude asks' },
	{ n: 6, title: 'Try the site', short: 'Try it', blurb: 'Run it here, or download it' },
];

/**
 * Where a run stands, from what is on disk: drawn and measured means it is
 * time to choose; picked means hand it over; sketches in the theme mean
 * review them; a proposal applied means the site can be tried.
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
		return 6;
	}
	if ( detail.record.picked && detail.build?.proposal ) {
		return 5;
	}
	// Handed over already: the theme's pick is the design chosen here.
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
