/**
 * Constraints for a round of first screens, drawn from a seed.
 *
 * Three numbers per candidate push each design away from the habitual
 * page: where the headline starts on a 3 by 3 grid, how much of the first
 * screen is a solid colour field, and how many times larger the largest
 * type is than the running text. They are not a look.
 *
 * The same seed gives the same draw on any machine (Bench's own generator,
 * so a seed rolled by the theme's 0.12 tool draws differently here). The
 * draws are spread on purpose: no two candidates of a round share a
 * headline cell (up to nine), and each takes its field share and its type
 * ratio from a different quarter of the range.
 */
import type { Roll } from '../../shared/types.js';

/** The three things a roll constrains, with what each number means. */
export const ROLL_AXES: Record<keyof Roll, string> = {
	headline: 'The cell of a 3 by 3 grid laid over the first screen that the headline starts in, as [column, row]; [0, 0] is the top left.',
	field: "The share of the first screen, from 0 to 1, that is a solid field of colour other than the page's ground.",
	type_ratio: 'The largest type on the first screen divided by the running text, at desktop width.',
};

/** A small seeded generator (mulberry32): whole numbers from min to max, inclusive. */
export function seeded( seed: number ): ( min: number, max: number ) => number {
	let state = seed >>> 0;
	return ( min, max ) => {
		state = ( state + 0x6d2b79f5 ) >>> 0;
		let t = state;
		t = Math.imul( t ^ ( t >>> 15 ), t | 1 );
		t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );
		const unit = ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;
		return min + Math.floor( unit * ( max - min + 1 ) );
	};
}

/** The numbers 0 to n-1 in a drawn order (Fisher and Yates). */
function permutation( int: ( min: number, max: number ) => number, n: number ): number[] {
	const items = Array.from( { length: n }, ( _, i ) => i );
	for ( let i = n - 1; i > 0; i-- ) {
		const j = int( 0, i );
		[ items[ i ], items[ j ] ] = [ items[ j ]!, items[ i ]! ];
	}
	return items;
}

const round = ( n: number, places: number ) => Math.round( n * 10 ** places ) / 10 ** places;

export function roll( seed: number, candidates = 4 ): Roll[] {
	const int = seeded( seed );
	const cells = permutation( int, 9 );
	const field = permutation( int, 4 );
	const type = permutation( int, 4 );
	const low = Math.log( 1.2 );
	const high = Math.log( 12 );
	const out: Roll[] = [];
	for ( let i = 0; i < candidates; i++ ) {
		const cell = cells[ i % 9 ]!;
		const quarter = ( type[ i % 4 ]! + int( 0, 100 ) / 100 ) / 4;
		out.push( {
			headline: [ cell % 3, Math.floor( cell / 3 ) ],
			field: round( ( field[ i % 4 ]! * 5 + int( 0, 5 ) ) * 0.05, 2 ),
			type_ratio: round( Math.exp( low + quarter * ( high - low ) ), 1 ),
		} );
	}
	return out;
}
