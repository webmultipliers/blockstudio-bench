import { useState } from 'react';
import type { StudioDetail } from '../../shared/types';
import { DeviceToggle, type Device } from '../components/DesignPreview';
import { Markdown } from '../components/Markdown';
import { Button, CopyBlock, StepHeader } from '../components/ui';
import { approvePrompt, reviseProposalPrompt } from '../prompts';

export const sketchUrl = ( seed: number, name: string, version: string ) => `/api/studio/${ seed }/sketch/${ encodeURIComponent( name ) }?v=${ encodeURIComponent( version ) }`;

/** Step 5, left: Claude's note about the proposal, its questions, and the go-ahead to paste. */
export function ReviewPanel( { detail, shown, setShown, onBack }: { detail: StudioDetail; shown: string; setShown: ( name: string ) => void; onBack: () => void } ) {
	const proposals = detail.build?.proposals ?? [];
	const [ answers, setAnswers ] = useState( '' );
	const [ change, setChange ] = useState( '' );
	const [ asked, setAsked ] = useState<'go' | 'change' | null>( null );
	const two = proposals.length > 1;
	const note = detail.build?.note;
	return (
		<div>
			<button type="button" className="mb-4 text-sm font-medium text-stone-500 hover:text-ink" onClick={ onBack }>
				← Back to the hand-off prompt
			</button>
			<StepHeader n={ 5 } title={ two ? 'Review the proposals' : 'Review the proposal' }>
				<p>
					Claude turned { two ? 'the designs you chose into two proposals' : 'the design you chose into a proposal' }: the real header, opening and a home section, in the site's own colours and fonts, with the copy from your brief. { two ? 'Look at each on the right.' : 'It is on the right.' }
				</p>
			</StepHeader>

			{ two && (
				<div className="mb-5 flex gap-2" role="group" aria-label="Proposal">
					{ proposals.map( ( p ) => (
						<button key={ p.name } type="button" aria-pressed={ shown === p.name } onClick={ () => setShown( p.name ) } className="rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-black/10 aria-pressed:bg-ink aria-pressed:text-white">
							Proposal { p.name.toUpperCase() }
						</button>
					) ) }
				</div>
			) }

			<section className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
				<h2 className="mb-2 text-xs font-semibold tracking-widest text-stone-500 uppercase">What Claude says about it</h2>
				{ note ? <Markdown text={ note } /> : <p className="text-sm text-stone-500">Claude hasn't written its note yet (PROPOSALS.md in the run folder). Its questions are in the chat panel meanwhile.</p> }
			</section>

			<ol className="mt-6 space-y-5">
				<li>
					<p className="text-sm font-semibold">1. Answer Claude's questions</p>
					<p className="mt-1 text-sm text-stone-600">Reply in the chat panel, or type your answers here and they go into the prompt below.</p>
					<textarea value={ answers } onChange={ ( e ) => setAnswers( e.target.value ) } rows={ 3 } placeholder="e.g. People get in touch by email: hello@example.com" className="mt-2 w-full rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-black/10 focus:ring-2 focus:ring-accent focus:outline-none" />
				</li>
				<li>
					<p className="text-sm font-semibold">2. Want something different? Say what</p>
					<textarea value={ change } onChange={ ( e ) => setChange( e.target.value ) } rows={ 2 } placeholder="e.g. Make the headline larger and the dark block warmer" className="mt-2 w-full rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-black/10 focus:ring-2 focus:ring-accent focus:outline-none" />
					<Button tone="secondary" className="mt-2" disabled={ ! change.trim() } onClick={ () => setAsked( 'change' ) }>
						Get the prompt for this change
					</Button>
					{ asked === 'change' && change.trim() && (
						<div className="mt-3">
							<CopyBlock text={ reviseProposalPrompt( detail, shown, change ) } label="Paste into the Claude chat panel" rows={ 10 } />
							<p className="mt-2 text-xs text-stone-500">The sketch on the right updates when Claude redraws it.</p>
						</div>
					) }
				</li>
				<li>
					<p className="text-sm font-semibold">3. Happy with { two ? `proposal ${ shown.toUpperCase() }` : 'it' }? Tell Claude to build it</p>
					<Button className="mt-2" onClick={ () => setAsked( 'go' ) }>
						Build { two ? `proposal ${ shown.toUpperCase() }` : 'this proposal' } →
					</Button>
					{ asked === 'go' && (
						<div className="mt-3">
							<CopyBlock text={ approvePrompt( detail, shown, answers ) } label="Paste into the Claude chat panel" rows={ 12 } />
							<p className="mt-2 text-xs text-stone-500">Claude applies it, builds the blocks and pages and runs the theme's checks. Bench moves to step 6 as soon as the design is applied, so you can try the site while Claude finishes.</p>
						</div>
					) }
				</li>
			</ol>
		</div>
	);
}

/** Step 5, right: the sketch itself, live, at desktop or phone width. */
export function ReviewCanvas( { detail, shown }: { detail: StudioDetail; shown: string } ) {
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	const proposal = detail.build?.proposals.find( ( p ) => p.name === shown ) ?? detail.build?.proposals[ 0 ];
	if ( ! proposal ) {
		return <p className="text-stone-500">No sketch yet.</p>;
	}
	const src = sketchUrl( detail.record.seed, proposal.name, proposal.modified );
	return (
		<div className="flex h-full flex-col gap-4">
			<div className="flex items-center justify-center gap-4">
				<p className="text-sm font-semibold">{ proposal.title }</p>
				<DeviceToggle device={ device } onChange={ setDevice } />
			</div>
			<div className="min-h-[480px] flex-1">
				{ device === 'phone' ? (
					<div className="flex h-full items-start justify-center overflow-auto py-2">
						<div className="rounded-[2.5rem] bg-ink p-3 shadow-2xl">
							<iframe title={ `${ proposal.title } on a phone` } sandbox="" src={ src } className="h-[780px] w-[390px] rounded-[1.9rem] bg-white" />
						</div>
					</div>
				) : (
					<div className="flex h-full flex-col overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10">
						<iframe title={ `${ proposal.title } on a desktop` } sandbox="" src={ src } className="w-full flex-1 bg-white" />
					</div>
				) }
			</div>
		</div>
	);
}
