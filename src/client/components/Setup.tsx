import type { ProjectReport } from '../../shared/types';
import { CopyBlock } from './ui';

/** What must be installed before Bench can draw, each with the command that fixes it. */
export function Setup( { report }: { report: ProjectReport } ) {
	const missing = report.checks.filter( ( c ) => ! c.ok && ( c.level === 'error' || [ 'php', 'composer', 'playwright', 'agents' ].includes( c.id ) ) );
	if ( ! missing.length && report.agent ) {
		return null;
	}
	return (
		<div className="mb-8 rounded-2xl bg-amber-50 p-5 ring-1 ring-amber-200">
			<h2 className="font-semibold text-amber-950">Before the first run</h2>
			<p className="mt-1 text-sm text-amber-900">Bench needs these on this computer. Run the commands in Terminal, then restart Bench.</p>
			<ul className="mt-4 space-y-4">
				{ missing.map( ( c ) => (
					<li key={ c.id }>
						<p className="text-sm font-semibold text-amber-950">{ c.label }</p>
						<p className="text-sm text-amber-900">{ c.detail }</p>
						{ c.fix && (
							<div className="mt-2">
								<CopyBlock text={ c.fix } label="Fix" />
							</div>
						) }
					</li>
				) ) }
			</ul>
		</div>
	);
}
