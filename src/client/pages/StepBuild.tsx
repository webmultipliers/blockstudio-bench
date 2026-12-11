import type { StudioDetail } from '../../shared/types';
import { StepHeader } from '../components/ui';

/**
 * Step 5, left: Claude building the approved proposal into the theme. The
 * list is the site check (the theme's own, then the design check), rerun
 * whenever the theme or the design changes; the step is done once it passes.
 */
export function BuildPanel( { detail, onBack }: { detail: StudioDetail; onBack: () => void } ) {
	const ready = detail.build?.ready;
	const built = Boolean( ready?.passed );
	return (
		<div>
			<button type="button" className="mb-4 text-sm font-medium text-stone-500 hover:text-ink" onClick={ onBack }>
				← Back to the proposal
			</button>
			<StepHeader n={ 5 } title="Claude builds the site">
				<p>{ built ? `${ detail.site?.name ?? 'The site' } is built and passes the site checks. Go on to step 6 to try it and get a design review.` : 'Claude is applying the proposal and building its blocks and pages in the theme. Let it work in the chat panel; this list shows what is left and updates as it goes.' }</p>
			</StepHeader>

			{ built ? (
				<section className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
					<h2 className="text-sm font-semibold text-emerald-950">✓ The site checks pass</h2>
					<p className="mt-1 text-xs text-emerald-900">The theme's own check and the design check found nothing left to do.</p>
				</section>
			) : (
				<section className="rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
					<h2 className="text-sm font-semibold text-amber-950">{ ready ? `Still to do: ${ ready.problems.length } thing${ ready.problems.length === 1 ? '' : 's' }` : 'Checking the theme…' }</h2>
					{ ready && (
						<ul className="mt-2 max-h-80 space-y-1.5 overflow-auto text-xs leading-relaxed text-amber-950">
							{ ready.problems.map( ( line, i ) => (
								<li key={ i }>{ line }</li>
							) ) }
						</ul>
					) }
					<p className="mt-3 text-xs text-amber-900">This list is the site check (the theme's own check, then the design check; <code className="font-mono">studio check</code> runs the same). If Claude has stopped before it is empty, ask it to run <code className="font-mono">studio check</code> and fix what is left.</p>
				</section>
			) }
		</div>
	);
}
