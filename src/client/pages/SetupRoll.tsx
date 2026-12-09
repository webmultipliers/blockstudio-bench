import type { StudioDetail } from '../../shared/types';
import { IsolationBadge } from '../components/badges';
import { RollMicroDiagram } from '../components/RollMicroDiagram';

/**
 * Phase 1 in Milestone 1: what the roll gave each candidate and how the
 * run was isolated, read from studio.json. Rolling and routing from here
 * is Milestone 2.
 */
export function SetupRoll( { detail }: { detail: StudioDetail } ) {
	const { record, summary } = detail;
	return (
		<div className="space-y-6">
			<section className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-stone-200">
				<h2 className="text-base font-semibold">Sandbox</h2>
				<dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
					<dt className="text-stone-500">Studio folder</dt>
					<dd className="font-mono break-all">{ summary.dir }</dd>
					<dt className="text-stone-500">Recorded isolation</dt>
					<dd className="space-y-1">
						<IsolationBadge isolation={ record.isolation } />
						{ record.isolation === 'process' && <p className="text-xs text-stone-600">Blocked: every file in the theme (AGENTS.md, the playbook, theme.json). Can still reach a designer: your user-level CLI config and memory (e.g. ~/.claude/CLAUDE.md), and the habits of a model family shared by designers and critic.</p> }
						{ record.isolation === 'prompt-only' && <p className="text-xs text-stone-600">DESIGN_AGENT was not set at --roll, so designers were told not to read outside their folder but nothing stopped them.</p> }
					</dd>
					<dt className="text-stone-500">References</dt>
					<dd>
						{ record.references.loaded } of { record.references.asked } loaded{ record.references.asked > 0 && record.references.loaded < 3 ? ' (thin: fewer than three)' : '' }
					</dd>
					<dt className="text-stone-500">Lock</dt>
					<dd>{ summary.lock ? `${ summary.lock.alive ? 'held' : 'stale' } by pid ${ summary.lock.pid } since ${ summary.lock.startedAt }` : 'none' }</dd>
				</dl>
			</section>
			<section>
				<h2 className="mb-3 text-base font-semibold">Roll · seed { record.seed }</h2>
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
					{ record.candidates
						.filter( ( c ) => ! c.control )
						.map( ( c ) => (
							<div key={ c.id } className="rounded-lg bg-white p-3 shadow-sm ring-1 ring-stone-200">
								<h3 className="mb-2 font-mono text-sm font-bold">
									{ c.id }
									{ c.round > 1 && <span className="ml-1 text-xs font-normal text-stone-500">round { c.round }</span> }
								</h3>
								<RollMicroDiagram roll={ c.roll } kept={ c.kept } />
							</div>
						) ) }
				</div>
				<p className="mt-3 max-w-3xl text-xs text-stone-600">
					The theme guards each round: no two candidates share a headline cell, and each takes its field share and type ratio from a different quarter of the range. A designer must keep two of the three and may break one, saying why.
				</p>
			</section>
			<section className="rounded-lg bg-white p-4 text-sm shadow-sm ring-1 ring-stone-200">
				<h2 className="font-semibold">Routing</h2>
				<p className="mt-1 text-stone-600">Every role runs on a local CLI agent (claude -p or codex) in Milestone 2. Per-role direct API models, such as a critic from another model family, come in Milestone 3.</p>
			</section>
		</div>
	);
}
