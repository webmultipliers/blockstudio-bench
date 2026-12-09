import type { StudioDetail } from '../shared/types';

export type Step = 1 | 2 | 3 | 4 | 5 | 6;

export const STEPS: { n: Step; title: string; blurb: string }[] = [
	{ n: 1, title: 'Tell Claude about the site', blurb: 'In the chat panel' },
	{ n: 2, title: 'Claude draws first screens', blurb: 'Shown here as they land' },
	{ n: 3, title: 'Choose a direction', blurb: 'Pick one or two' },
	{ n: 4, title: 'Hand it to Claude', blurb: 'Claude sketches the proposal' },
	{ n: 5, title: 'Review the proposal', blurb: 'Answer what Claude asks' },
	{ n: 6, title: 'Try the site', blurb: 'Run it here, or download it' },
];

/**
 * Where a run stands, from what is on disk: drawn and measured means it is
 * time to choose; picked means hand it over; sketches in the theme mean
 * review them; a proposal applied means the site can be tried.
 */
export function stepOf( detail: StudioDetail | null, chosen: string[] ): Step {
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
	if ( detail.record.picked && detail.build?.proposals.length ) {
		return 5;
	}
	// Handed over already: the theme's pick is one of the designs chosen here.
	return detail.record.picked && chosen.includes( detail.record.picked ) ? 4 : 3;
}

const key = ( seed: number ) => `bench-chosen-${ seed }`;
export const loadChosen = ( seed: number ): string[] => {
	try {
		const v = JSON.parse( localStorage.getItem( key( seed ) ) ?? '[]' ) as unknown;
		return Array.isArray( v ) ? v.filter( ( x ): x is string => typeof x === 'string' ) : [];
	} catch {
		return [];
	}
};
export const saveChosen = ( seed: number, ids: string[] ) => localStorage.setItem( key( seed ), JSON.stringify( ids ) );
