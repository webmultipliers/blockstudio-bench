import type { StudioDetail } from '../../shared/types';
import { postJson } from '../api';
import { Button, Card, StepHeader } from '../components/ui';
import type { StepEvent } from '../events';

/**
 * While Claude draws: one tile per design, filling in as pictures arrive,
 * the stage the run is on in plain words, and the live log one click away.
 */
export function StepDraw( { detail, running, canRun }: { detail: StudioDetail; running?: StepEvent; canRun: boolean } ) {
	const { record, files } = detail;
	const stage = running?.step ?? '';
	const label = ( id: string ) => ( id === 'control' ? 'Baseline' : `Design ${ id.slice( 1 ) }` );
	return (
		<div>
			<StepHeader n={ 2 } title={ running ? 'Claude is drawing first screens' : 'Drawing stopped before the end' }>
				{ running ? (
					<p>
						Each design is drawn by its own Claude process that has never seen this theme, so they can't all copy the same habits. The <strong>baseline</strong> is the page anyone would make; it's there so you can see how far the others went. Then every design is screenshotted on desktop and phone, checked for contrast, sideways scrolling and a visible main button, and a critic picks the two most different good ones. Usually 3 to 6 minutes.
					</p>
				) : (
					<p>Some designs were not drawn or measured. Run it again to finish the ones that are missing; finished designs are kept.</p>
				) }
			</StepHeader>
			{ running && (
				<Card className="mb-6 flex items-center gap-3 p-4">
					<span className="relative flex h-3 w-3">
						<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
						<span className="relative inline-flex h-3 w-3 rounded-full bg-accent" />
					</span>
					<span className="text-sm font-medium">{ stage }</span>
					
				</Card>
			) }
			{ ! running && canRun && (
				<Button className="mb-6" onClick={ () => void postJson( '/api/studio/run', { seed: record.seed } ) }>
					Finish drawing →
				</Button>
			) }
			<ul className="divide-y divide-black/5 rounded-xl bg-white ring-1 ring-black/5">
				{ record.candidates.map( ( c ) => {
					const f = files.find( ( x ) => x.id === c.id );
					const state = c.measured ? ( c.measured.result === 'pass' ? 'Checked ✓' : 'Did not pass' ) : f?.thumb ? 'Drawn' : stage.includes( 'drawing' ) ? 'Drawing…' : 'Waiting';
					return (
						<li key={ c.id } className="flex items-center justify-between px-4 py-2.5 text-sm">
							<span className="font-medium">{ label( c.id ) }</span>
							<span className={ c.measured?.result === 'pass' ? 'text-emerald-700' : c.measured ? 'text-rose-700' : 'text-stone-500' }>{ state }</span>
						</li>
					);
				} ) }
			</ul>
		</div>
	);
}
