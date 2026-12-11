import { useState } from 'react';
import type { StudioDetail } from '../../shared/types';
import { DesignPreview, DeviceToggle, type Device } from '../components/DesignPreview';
import { Markdown } from '../components/Markdown';
import { Button, CopyBlock, StepHeader } from '../components/ui';
import { approvePrompt, buildPrompt, reviseProposalPrompt } from '../prompts';
import { nameOf } from './StepChoose';

export const sketchUrl = ( seed: number, name: string, version: string ) => `/api/studio/${ seed }/sketch/${ encodeURIComponent( name ) }?v=${ encodeURIComponent( version ) }`;

/**
 * Step 4, left: the proposal, start to finish. Until Claude's sketch lands,
 * the prompt that sends your pick to Claude; then its note, its questions,
 * changes, and the go-ahead that starts the build.
 */
export function ProposePanel( { detail, chosen, onBack }: { detail: StudioDetail; chosen: string; onBack: () => void } ) {
	const proposal = detail.build?.proposal;
	return (
		<div>
			<button type="button" className="mb-4 text-sm font-medium text-stone-500 hover:text-ink" onClick={ onBack }>
				← Back to the designs
			</button>
			{ proposal ? <Settle detail={ detail } chosen={ chosen } /> : <Send detail={ detail } chosen={ chosen } /> }
		</div>
	);
}

/** Before the sketch: send the pick to Claude in a new chat. */
function Send( { detail, chosen }: { detail: StudioDetail; chosen: string } ) {
	return (
		<>
			<StepHeader n={ 4 } title="Send your pick to Claude">
				<p>You've chosen { nameOf( chosen ) }. Claude turns it into a proposal: the real header, opening and a home section in the site's own colours and fonts, with a note and any questions for you.</p>
			</StepHeader>
			<ol className="space-y-5">
				<li>
					<p className="text-sm font-semibold">1. Start a new chat in the Claude panel in VS Code</p>
					<p className="mt-1 text-sm text-stone-600">A fresh conversation, so it starts from the theme's own instructions. The site's code is in <code className="font-mono text-xs">{ detail.target }</code>.</p>
				</li>
				<li>
					<p className="text-sm font-semibold">2. Paste this and send it</p>
					<div className="mt-2">
						<CopyBlock text={ buildPrompt( detail, chosen ) } label="Prompt for Claude" rows={ 16 } />
					</div>
				</li>
				<li>
					<p className="text-sm font-semibold">3. Wait for the proposal here</p>
					<p className="mt-1 text-sm text-stone-600">As soon as Claude's sketch lands, this step shows it on the right with Claude's note and questions, so you can settle it.</p>
				</li>
			</ol>
		</>
	);
}

/** Once the sketch is there: Claude's note, answers, changes, and the go-ahead. */
function Settle( { detail, chosen }: { detail: StudioDetail; chosen: string } ) {
	const name = detail.build?.proposal?.name ?? detail.record.picked ?? '';
	const [ answers, setAnswers ] = useState( '' );
	const [ change, setChange ] = useState( '' );
	const [ asked, setAsked ] = useState<'go' | 'change' | null>( null );
	const note = detail.build?.note;
	return (
		<>
			<StepHeader n={ 4 } title="Settle the proposal">
				<p>Claude turned { nameOf( chosen ) } into a proposal: the real header, opening and a home section, in the site's own colours and fonts, with the copy from your brief. It is on the right. Nothing is built until you say go.</p>
			</StepHeader>

			<section className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
				<h2 className="mb-2 text-xs font-semibold tracking-widest text-stone-500 uppercase">What Claude says about it</h2>
				{ note ? <Markdown text={ note } /> : <p className="text-sm text-stone-500">Claude hasn't written its note yet (PROPOSAL.md in the run folder). Its questions are in the chat panel meanwhile.</p> }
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
							<CopyBlock text={ reviseProposalPrompt( detail, name, change ) } label="Paste into the Claude chat panel" rows={ 10 } />
							<p className="mt-2 text-xs text-stone-500">The sketch on the right updates when Claude redraws it.</p>
						</div>
					) }
				</li>
				<li>
					<p className="text-sm font-semibold">3. Happy with it? Approve it</p>
					<Button className="mt-2" onClick={ () => setAsked( 'go' ) }>
						Approve and build →
					</Button>
					{ asked === 'go' && (
						<div className="mt-3">
							<CopyBlock text={ approvePrompt( detail, name, answers ) } label="Paste into the Claude chat panel" rows={ 12 } />
							<p className="mt-2 text-xs text-stone-500">Claude applies the proposal, then builds the blocks and pages. Bench moves to step 5, Build, as soon as the proposal is applied, and lists what is left until the site checks pass.</p>
						</div>
					) }
				</li>
			</ol>
		</>
	);
}

/** Steps 4 and 5, right: the proposal's sketch, live, at desktop or phone width; before it lands, the design chosen. */
export function ProposeCanvas( { detail, chosen }: { detail: StudioDetail; chosen: string } ) {
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	const proposal = detail.build?.proposal;
	if ( ! proposal ) {
		return (
			<div className="flex h-full flex-col gap-4">
				<div className="flex items-center justify-center gap-4">
					<p className="text-sm font-semibold">{ nameOf( chosen ) }</p>
					<DeviceToggle device={ device } onChange={ setDevice } />
				</div>
				<div className="min-h-[420px] flex-1">
					<DesignPreview seed={ detail.record.seed } id={ chosen } device={ device } version={ detail.summary.modified } />
				</div>
			</div>
		);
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
