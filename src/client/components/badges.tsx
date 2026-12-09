import type { Candidate, Isolation, StudioRecord } from '../../shared/types';

type Tone = 'green' | 'red' | 'amber' | 'stone' | 'blue' | 'violet';
const TONES: Record<Tone, string> = {
	green: 'bg-emerald-100 text-emerald-900 ring-emerald-300',
	red: 'bg-rose-100 text-rose-900 ring-rose-300',
	amber: 'bg-amber-100 text-amber-900 ring-amber-300',
	stone: 'bg-stone-200 text-stone-800 ring-stone-300',
	blue: 'bg-sky-100 text-sky-900 ring-sky-300',
	violet: 'bg-violet-100 text-violet-900 ring-violet-300',
};

export function Pill( { tone, children, title }: { tone: Tone; children: React.ReactNode; title?: string } ) {
	return (
		<span title={ title } className={ `inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide ring-1 ring-inset ${ TONES[ tone ] }` }>
			{ children }
		</span>
	);
}

/**
 * One badge for where a candidate stands, read straight from the record:
 * the owner's pick, then the control, then a failed measurement, then the
 * critic's verdict. Nothing is inferred that the record does not say.
 */
export function verdictBadge( candidate: Candidate, record: StudioRecord ): { tone: Tone; text: string } {
	const result = candidate.measured?.result;
	if ( record.picked === candidate.id ) {
		return { tone: 'violet', text: 'PICKED BY OWNER' };
	}
	if ( candidate.control ) {
		return { tone: 'stone', text: 'CONTROL' };
	}
	if ( result === 'fail' || result === 'missing' ) {
		return { tone: 'red', text: result === 'missing' ? 'CUT • NOT DRAWN' : 'CUT • FAILED MEASUREMENT' };
	}
	if ( result === 'unmeasured' ) {
		return { tone: 'amber', text: 'UNMEASURED • FONTS' };
	}
	if ( candidate.verdict === 'kept' ) {
		return record.critic?.picked.includes( candidate.id ) ? { tone: 'green', text: 'KEPT • CRITIC’S PICK' } : { tone: 'green', text: 'KEPT' };
	}
	if ( candidate.verdict === 'cut' ) {
		return { tone: 'red', text: 'CUT • CRITIC' };
	}
	return result ? { tone: 'blue', text: 'UNJUDGED' } : { tone: 'stone', text: 'NOT MEASURED YET' };
}

export function IsolationBadge( { isolation }: { isolation: Isolation | null } ) {
	if ( isolation === 'process' ) {
		return (
			<Pill tone="green" title="Each designer ran as its own process in its own folder (DESIGN_AGENT). User-level CLI config and memory can still reach it, and designers and critic share a model family's habits.">
				Process isolation
			</Pill>
		);
	}
	if ( isolation === 'prompt-only' ) {
		return (
			<Pill tone="amber" title="DESIGN_AGENT was not set when this studio was rolled: designers were kept apart by instruction only.">
				⚠ Non-isolated fallback run
			</Pill>
		);
	}
	return <Pill tone="stone">Isolation unknown</Pill>;
}
