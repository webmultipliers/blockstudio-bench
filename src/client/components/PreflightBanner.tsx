import type { ProjectReport } from '../../shared/types';

export function PreflightBanner( { report }: { report: ProjectReport } ) {
	const failing = report.checks.filter( ( c ) => ! c.ok );
	if ( ! failing.length ) {
		return null;
	}
	const blocking = ! report.ready;
	return (
		<section aria-label="Preflight" className={ `rounded-lg p-4 text-sm ring-1 ${ blocking ? 'bg-rose-50 ring-rose-200' : 'bg-amber-50 ring-amber-200' }` }>
			<h2 className="font-semibold">{ blocking ? 'The theme does not meet the contract' : 'Ready to review. Before Bench can run a studio (Milestone 2):' }</h2>
			<ul className="mt-2 space-y-2">
				{ failing.map( ( check ) => (
					<li key={ check.id }>
						<span className={ check.level === 'error' ? 'text-rose-800' : 'text-amber-900' }>{ check.level === 'error' ? '✗' : '!' }</span> <strong>{ check.label }</strong>: { check.detail }
						{ check.fix && <code className="mt-0.5 block font-mono text-xs text-stone-700">{ check.fix }</code> }
					</li>
				) ) }
			</ul>
		</section>
	);
}
