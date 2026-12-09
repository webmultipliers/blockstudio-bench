export type Phase = 'roll' | 'studio' | 'compiler';

const PHASES: { id: Phase; label: string; note?: string }[] = [
	{ id: 'roll', label: '1. Roll & Routing' },
	{ id: 'studio', label: '2. Blind Studio' },
	{ id: 'compiler', label: '3. Blockstudio Compiler', note: 'Milestone 4' },
];

export function Stepper( { phase, onChange }: { phase: Phase; onChange: ( phase: Phase ) => void } ) {
	return (
		<nav aria-label="Phases" className="flex gap-1">
			{ PHASES.map( ( p ) => (
				<button
					key={ p.id }
					type="button"
					disabled={ Boolean( p.note ) }
					aria-current={ phase === p.id ? 'step' : undefined }
					onClick={ () => onChange( p.id ) }
					className="rounded-md px-3 py-1.5 text-sm font-medium text-stone-600 hover:bg-stone-200 aria-[current=step]:bg-stone-900 aria-[current=step]:text-white disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
					title={ p.note ? `${ p.label } arrives in ${ p.note }` : undefined }
				>
					{ p.label }
					{ p.note && <span className="ml-1.5 text-xs font-normal">({ p.note })</span> }
				</button>
			) ) }
		</nav>
	);
}
