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
			<StepHeader n={ 2 } title="Claude is drawing the first screens">
				<p>Claude set up four random starting points and a baseline (the obvious page, for comparison), and is drawing them in the chat panel in VS Code. Each design appears here as soon as it's drawn, then gets screenshotted on desktop and phone and checked. Usually 5 to 10 minutes.</p>
			</StepHeader>
			<div className="rounded-xl bg-white p-4 ring-1 ring-black/5">
				<p className="text-sm font-semibold">While you wait</p>
				<p className="mt-1 text-sm text-stone-600">Leave the chat open. When Claude asks to run a command (drawing tools, screenshots), allow it. Claude tells you in the chat when the designs are ready.</p>
				<details className="mt-3 text-sm">
					<summary className="cursor-pointer font-medium text-accent">Claude stopped, or you closed the chat?</summary>
					<p className="mt-2 text-stone-600">Paste this into the chat to carry on from where it stopped:</p>
					<div className="mt-2">
						<CopyBlock text={ drawPrompt( detail ) } label="Paste into the chat" rows={ 8 } />
					</div>
				</details>
			</div>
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
