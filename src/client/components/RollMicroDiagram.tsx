import type { Candidate, Roll } from '../../shared/types';

/**
 * The three numbers of a roll, drawn so they can be compared at a glance:
 * the headline's cell on a 3x3 grid, the colour field as a filled bar,
 * and the type ratio as a large letter beside a small one.
 */
export function RollMicroDiagram( { roll, kept }: { roll?: Roll; kept?: Candidate[ 'kept' ] } ) {
	if ( ! roll ) {
		return <p className="text-xs text-stone-500">No roll: the page anyone would make.</p>;
	}
	const flag = ( axis: keyof Roll ) =>
		kept && axis in kept ? (
			<span className={ `ml-1 rounded px-1 text-[10px] font-semibold uppercase ${ kept[ axis ] ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800' }` }>{ kept[ axis ] ? 'kept' : 'broken' }</span>
		) : null;
	const [ col, row ] = roll.headline;
	const big = Math.min( 40, 4 * roll.type_ratio + 6 );
	return (
		<div className="grid grid-cols-3 gap-3 text-[11px] text-stone-600">
			<figure>
				<div className="grid aspect-[4/3] w-14 grid-cols-3 grid-rows-3 gap-px rounded-sm bg-stone-300 p-px" role="img" aria-label={ `Headline starts in column ${ col + 1 }, row ${ row + 1 } of 3` }>
					{ Array.from( { length: 9 }, ( _, i ) => (
						<span key={ i } className={ i === row * 3 + col ? 'bg-stone-900' : 'bg-white' } />
					) ) }
				</div>
				<figcaption className="mt-1">
					headline { col },{ row }
					{ flag( 'headline' ) }
				</figcaption>
			</figure>
			<figure>
				<div className="h-[42px] w-14 overflow-hidden rounded-sm border border-stone-300 bg-white" role="img" aria-label={ `Colour field ${ Math.round( roll.field * 100 ) }% of the first screen` }>
					<div className="w-full bg-stone-900" style={ { height: `${ roll.field * 100 }%` } } />
				</div>
				<figcaption className="mt-1">
					field { Math.round( roll.field * 100 ) }%{ flag( 'field' ) }
				</figcaption>
			</figure>
			<figure>
				<div className="flex h-[42px] w-14 items-end gap-0.5 overflow-hidden leading-none" role="img" aria-label={ `Largest type ${ roll.type_ratio } times the running text` }>
					<span className="font-serif font-bold" style={ { fontSize: big } }>
						A
					</span>
					<span className="font-serif" style={ { fontSize: 7 } }>
						a
					</span>
				</div>
				<figcaption className="mt-1">
					type ×{ roll.type_ratio }
					{ flag( 'type_ratio' ) }
				</figcaption>
			</figure>
		</div>
	);
}
