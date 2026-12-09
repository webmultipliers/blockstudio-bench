import type { StudioDetail } from '../../shared/types';
import { CopyBlock, StepHeader } from '../components/ui';
import { drawPrompt } from '../prompts';

/**
 * Claude in VS Code draws; Bench watches the run's folder and fills in
 * each design as its files land.
 */
export function StepDraw( { detail }: { detail: StudioDetail } ) {
	const { record, files } = detail;
	const label = ( id: string ) => ( id === 'control' ? 'Baseline' : `Design ${ id.slice( 1 ) }` );
	const drawn = files.filter( ( f ) => f.thumb ).length;
	return (
		<div>
			<StepHeader n={ 2 } title="Have Claude draw the first screens">
				<p>Bench has set up the run: four random starting points and a baseline (the obvious page, for comparison). Claude in VS Code draws them.</p>
			</StepHeader>
			<ol className="space-y-5">
				<li>
					<p className="text-sm font-semibold">1. Open the Claude panel in VS Code</p>
					<p className="mt-1 text-sm text-stone-600">The Claude icon in the sidebar, or Command Palette → “Claude Code: Open”. Any folder can be open; the prompt names the site's folders in full.</p>
				</li>
				<li>
					<p className="text-sm font-semibold">2. Paste this and send it</p>
					<div className="mt-2">
						<CopyBlock text={ drawPrompt( detail ) } label="Prompt for Claude" rows={ 12 } />
					</div>
					<p className="mt-2 text-sm text-stone-600">Let it run commands when it asks: it draws each design, takes screenshots with the theme's tools and checks them. Usually 5 to 10 minutes.</p>
				</li>
				<li>
					<p className="text-sm font-semibold">3. Watch the designs appear here</p>
					<p className="mt-1 text-sm text-stone-600">Bench updates by itself as Claude writes. When every design is checked, it moves on to choosing.</p>
				</li>
			</ol>
			<p className="mt-6 text-xs font-semibold tracking-wide text-stone-500 uppercase">
				{ drawn } of { record.candidates.length } drawn
			</p>
			<ul className="mt-2 divide-y divide-black/5 rounded-xl bg-white ring-1 ring-black/5">
				{ record.candidates.map( ( c ) => {
					const f = files.find( ( x ) => x.id === c.id );
					const state = c.measured ? ( c.measured.result === 'pass' ? 'Checked ✓' : c.measured.result === 'missing' ? 'Not drawn' : 'Did not pass' ) : f?.thumb ? 'Drawn, waiting for screenshots' : 'Waiting for Claude';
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
