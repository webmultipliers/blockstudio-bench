import type { StudioDetail } from '../shared/types';

export type Step = 1 | 2 | 3 | 4;

export const STEPS: { n: Step; title: string; blurb: string }[] = [
	{ n: 1, title: 'Tell Claude about the site', blurb: 'In the chat panel' },
	{ n: 2, title: 'Claude draws first screens', blurb: 'Shown here as they land' },
	{ n: 3, title: 'Choose a direction', blurb: 'Pick one or two' },
	{ n: 4, title: 'Build it with Claude', blurb: 'Hand off to Claude Code' },
];

/** Where a run stands, from what is on disk: drawn and measured means it is time to choose; picked means build. */
export function stepOf( detail: StudioDetail | null, running: boolean, chosen: string[] ): Step {
	if ( ! detail ) {
		return 1;
	}
	if ( running ) {
		return 2;
	}
	const measured = detail.record.candidates.every( ( c ) => c.measured );
	if ( ! measured ) {
		return 2;
	}
	// Built already: the theme's pick is one of the designs chosen here.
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
