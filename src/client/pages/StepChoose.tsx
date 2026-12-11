import { useEffect, useState } from 'react';
import type { Candidate, StudioDetail } from '../../shared/types';
import { imageUrl, postJson } from '../api';
import { DesignPreview, DeviceToggle, type Device } from '../components/DesignPreview';
import { Button, CopyBlock, StepHeader } from '../components/ui';
import { changePrompt, morePrompt, redrawPrompt } from '../prompts';
import { RollMicroDiagram } from '../components/RollMicroDiagram';

export const nameOf = ( id: string ) => ( id === 'control' ? 'Baseline' : `Design ${ id.slice( 1 ) }` );

/** A short, plain status for a design: what the checks and the critic said. */
export function statusOf( c: Candidate, criticPicks: string[] ): { text: string; tone: string } {
	if ( c.control ) {
		return { text: 'The obvious page, for comparison', tone: 'text-stone-500' };
	}
	if ( ! c.measured ) {
		return { text: 'Not checked yet', tone: 'text-stone-500' };
	}
	if ( c.measured?.result === 'missing' ) {
		return { text: 'Not drawn', tone: 'text-rose-700' };
	}
	if ( c.measured?.result === 'fail' ) {
		return { text: 'Failed the checks', tone: 'text-rose-700' };
	}
	if ( criticPicks.includes( c.id ) ) {
		return { text: '★ Critic’s pick', tone: 'text-accent' };
	}
	if ( c.verdict === 'refine' ) {
		return { text: 'Critic: worth one more try', tone: 'text-amber-700' };
	}
	if ( c.verdict === 'cut' ) {
		return { text: 'Critic: too close to the others', tone: 'text-amber-700' };
	}
	return { text: 'Passed the checks', tone: 'text-emerald-700' };
}

interface Props {
	detail: StudioDetail;
	chosen: string | null;
	setChosen: ( id: string | null ) => void;
	focus: string | null;
	setFocus: ( id: string | null ) => void;
	onContinue: () => void;
}

/** The left panel of step 3: the list when nothing is open, a design's details and its conversation when one is. */
export function ChoosePanel( { detail, chosen, setChosen, focus, setFocus, onContinue }: Props ) {
	const { record } = detail;
	const picks = record.critic?.picked ?? [];
	const [ message, setMessage ] = useState( '' );
	const [ asked, setAsked ] = useState<string | null>( null );
	const [ extra, setExtra ] = useState<'redraw' | 'more' | null>( null );
	const [ error, setError ] = useState<string | null>( null );
	const failed = record.candidates.filter( ( c ) => ! c.control && c.measured && c.measured.result !== 'pass' );
	const toggle = ( id: string ) => setChosen( chosen === id ? null : id );

	const c = focus ? record.candidates.find( ( x ) => x.id === focus ) : null;
	if ( c ) {
		const st = statusOf( c, picks );
		const usable = ! c.control && c.measured?.result === 'pass';
		return (
			<div className="flex h-full flex-col">
				<button type="button" className="mb-4 self-start text-sm font-medium text-stone-500 hover:text-ink" onClick={ () => setFocus( null ) }>
					← All designs
				</button>
				<h2 className="text-2xl font-semibold tracking-tight">{ nameOf( c.id ) }</h2>
				<p className={ `mt-1 text-sm font-medium ${ st.tone }` }>{ st.text }</p>
				{ c.idea && <p className="mt-3 text-[15px] leading-relaxed text-stone-700">“{ c.idea }”</p> }
				{ c.roll && (
					<details className="mt-3 text-sm">
						<summary className="cursor-pointer text-stone-500">The random starting point it was given</summary>
						<div className="mt-2 rounded-lg bg-white p-3 ring-1 ring-black/5">
							<RollMicroDiagram roll={ c.roll } kept={ c.kept } />
							{ c.broke && <p className="mt-2 text-xs text-stone-600">It broke one: { c.broke }</p> }
						</div>
					</details>
				) }
				{ c.reason && (
					<p className="mt-3 rounded-lg bg-paper p-3 text-sm text-stone-600">
						<span className="font-semibold text-ink">Critic:</span> { c.reason }
					</p>
				) }
				{ c.measured && c.measured.why.length > 0 && (
					<ul className="mt-3 space-y-1 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
						{ c.measured.why.map( ( w ) => (
							<li key={ w }>• { w }</li>
						) ) }
					</ul>
				) }
				{ c.measured?.habits && c.measured.habits.length > 0 && (
					<details className="mt-3 rounded-lg bg-paper p-3 text-sm text-stone-600">
						<summary className="cursor-pointer font-semibold text-ink">{ c.measured.habits.length === 1 ? '1 common habit spotted' : `${ c.measured.habits.length } common habits spotted` }</summary>
						<p className="mt-2">Things many AI-made pages share. Not a failure: Claude weighs each one when it refines the design.</p>
						<ul className="mt-2 space-y-1">
							{ c.measured.habits.map( ( h ) => (
								<li key={ h }>• { h }</li>
							) ) }
						</ul>
					</details>
				) }
				{ ! c.control && (
					<div className="mt-6">
						<p className="text-sm font-semibold">Want something changed?</p>
						<p className="mt-0.5 text-sm text-stone-500">Tell Claude in the chat, for example “Change design { c.id.slice( 1 ) }: make the headline bigger”. Or type it here for a fuller prompt to paste. The picture updates here when Claude is done.</p>
						<textarea value={ message } onChange={ ( e ) => { setMessage( e.target.value ); setAsked( null ); } } rows={ 3 } placeholder="For example: make the headline bigger and move the button up" className="mt-2 w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-black/10 focus:ring-2 focus:ring-accent focus:outline-none" />
						{ asked === c.id && message.trim() ? (
							<div className="mt-2">
								<CopyBlock text={ changePrompt( detail, c.id, message ) } label="Paste into the chat" rows={ 10 } />
							</div>
						) : (
							<Button tone="secondary" className="mt-2" disabled={ message.trim().length < 3 } onClick={ () => setAsked( c.id ) }>
								Make the prompt
							</Button>
						) }
					</div>
				) }
				{ error && <p role="alert" className="mt-2 text-sm text-rose-800">{ error }</p> }
				<div className="mt-6 border-t border-black/5 pt-4">
					{ usable ? (
						<Button tone={ chosen === c.id ? 'secondary' : 'primary' } className="w-full" onClick={ () => toggle( c.id ) }>
							{ chosen === c.id ? '✓ Chosen (click to undo)' : 'Choose this direction' }
						</Button>
					) : (
						! c.control && <p className="text-sm text-stone-500">Ask Claude for a change above, or redraw it from the list, before choosing it.</p>
					) }
				</div>
			</div>
		);
	}

	return (
		<div className="flex h-full flex-col">
			<StepHeader n={ 3 } title="Choose a design">
				<p>Click a design to see it full size on desktop and phone, or to ask Claude for changes. Choose the one you want, then send it to Claude. ★ marks the critic's picks: the strongest designs that differ most from each other.</p>
			</StepHeader>
			{ record.critic?.apart && <p className="-mt-2 mb-4 rounded-lg bg-accent-soft p-3 text-sm text-indigo-950">{ record.critic.apart }</p> }
			<div className="space-y-2">
				{ failed.length > 0 && (
					<Button tone="secondary" className="w-full" onClick={ () => setExtra( extra === 'redraw' ? null : 'redraw' ) }>
						↻ Redraw the { failed.length } that failed
					</Button>
				) }
				{ extra === 'redraw' && <CopyBlock text={ redrawPrompt( detail, failed.map( ( f ) => f.id ) ) } label="Paste into the chat" rows={ 8 } /> }
				{ ! record.candidates.some( ( x ) => x.round > 1 ) && (
					<Button
						tone="secondary"
						className="w-full"
						onClick={ () => {
							setError( null );
							postJson( `/api/studio/${ record.seed }/round`, {} ).then( () => setExtra( 'more' ), ( e: Error ) => setError( e.message ) );
						} }
					>
						+ Four more designs
					</Button>
				) }
				{ extra === 'more' && <CopyBlock text={ morePrompt( detail ) } label="Paste into the chat" rows={ 6 } /> }
			</div>
			{ error && <p role="alert" className="mt-2 text-sm text-rose-800">{ error }</p> }
			<div className="mt-auto border-t border-black/5 pt-4">
				<p className="mb-2 text-sm text-stone-600">{ chosen ? `Chosen: ${ nameOf( chosen ) }` : 'Nothing chosen yet.' }</p>
				<Button className="w-full" disabled={ ! chosen } onClick={ onContinue }>
					Send it to Claude →
				</Button>
			</div>
		</div>
	);
}

/** The right side of step 3: every design as a card, or the open one live. */
export function ChooseCanvas( { detail, chosen, focus, setFocus, onChoose }: { detail: StudioDetail; chosen: string | null; focus: string | null; setFocus: ( id: string | null ) => void; onChoose?: ( id: string ) => void } ) {
	const { record, files } = detail;
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	const picks = record.critic?.picked ?? [];
	const v = detail.summary.modified;
	const usable = ( c: Candidate ) => ! c.control && c.measured?.result === 'pass';
	// Best first: the critic's picks, the rest that passed, then those still to fix, the baseline last.
	const order = [
		...record.candidates.filter( ( c ) => picks.includes( c.id ) ),
		...record.candidates.filter( ( c ) => ! picks.includes( c.id ) && ! c.control && ( usable( c ) || ! c.measured ) ),
		...record.candidates.filter( ( c ) => ! c.control && c.measured && ! usable( c ) ),
		...record.candidates.filter( ( c ) => c.control ),
	];
	const at = focus ? order.findIndex( ( c ) => c.id === focus ) : -1;
	// Step through the designs in the order the cards show them, wrapping at the ends.
	const step = ( by: number ) => {
		if ( at < 0 || order.length < 2 ) {
			return;
		}
		const next = order[ ( at + by + order.length ) % order.length ];
		if ( next ) {
			setFocus( next.id );
		}
	};
	useEffect( () => {
		if ( ! focus ) {
			return undefined;
		}
		const onKey = ( e: KeyboardEvent ) => {
			const t = e.target as HTMLElement | null;
			if ( e.altKey || e.ctrlKey || e.metaKey || ( t && ( t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test( t.tagName ) ) ) ) {
				return;
			}
			if ( e.key === 'ArrowLeft' || e.key === 'ArrowRight' ) {
				e.preventDefault();
				step( e.key === 'ArrowLeft' ? -1 : 1 );
			}
		};
		window.addEventListener( 'keydown', onKey );
		return () => window.removeEventListener( 'keydown', onKey );
	} );
	if ( focus ) {
		const arrow = 'flex h-8 w-8 items-center justify-center rounded-lg bg-black/5 text-stone-600 hover:bg-black/10 hover:text-ink disabled:opacity-40 disabled:hover:bg-black/5';
		return (
			<div className="flex h-full flex-col gap-4">
				<div className="flex items-center justify-between gap-3">
					<DeviceToggle device={ device } onChange={ setDevice } />
					<div className="flex items-center gap-2" role="group" aria-label="Move between designs">
						<span className="text-sm text-stone-500" aria-live="polite">
							{ nameOf( focus ) } · { at + 1 } of { order.length }
						</span>
						<button type="button" className={ arrow } onClick={ () => step( -1 ) } disabled={ order.length < 2 } aria-label="Previous design" title="Previous design (← key)">
							<svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
						</button>
						<button type="button" className={ arrow } onClick={ () => step( 1 ) } disabled={ order.length < 2 } aria-label="Next design" title="Next design (→ key)">
							<svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
						</button>
					</div>
				</div>
				<div className="min-h-0 flex-1">
					{ files.find( ( f ) => f.id === focus )?.thumb ? <DesignPreview seed={ record.seed } id={ focus } device={ device } version={ v } /> : <p className="p-10 text-center text-stone-500">This design was not drawn.</p> }
				</div>
			</div>
		);
	}
	return (
		<div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
			{ order.map( ( c ) => {
				const shot = files.find( ( f ) => f.id === c.id )?.images.desktop;
				const st = statusOf( c, picks );
				const dim = c.control || ( c.measured && ! usable( c ) );
				return (
					<div key={ c.id } className={ `group relative overflow-hidden rounded-2xl bg-white shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg ${ chosen === c.id ? 'ring-2 ring-accent' : 'ring-black/5' } ${ dim ? 'opacity-70 hover:opacity-100' : '' }` }>
						<button type="button" onClick={ () => setFocus( c.id ) } className="block w-full text-left" aria-label={ `Open ${ nameOf( c.id ) }` }>
							<div className="aspect-video overflow-hidden bg-paper">
								{ shot ? <img src={ `${ imageUrl( record.seed, shot ) }?v=${ encodeURIComponent( v ) }` } alt="" className="h-full w-full object-cover object-top transition group-hover:scale-[1.01]" /> : <div className={ `flex h-full items-center justify-center text-sm text-stone-400 ${ c.measured ? '' : 'animate-pulse bg-gradient-to-br from-stone-100 to-stone-200' }` }>{ c.measured ? 'Not drawn' : files.find( ( f ) => f.id === c.id )?.thumb ? 'Drawn, screenshot coming…' : 'Waiting for Claude…' }</div> }
							</div>
							<div className="flex items-center justify-between gap-2 px-4 py-3">
								<span className="font-semibold">{ nameOf( c.id ) }</span>
								<span className={ `text-xs font-medium ${ st.tone }` }>{ st.text }</span>
							</div>
						</button>
						{ onChoose && usable( c ) && (
							<button type="button" onClick={ () => onChoose( c.id ) } className={ `absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-semibold shadow-sm transition ${ chosen === c.id ? 'bg-accent text-white' : 'bg-white/95 text-ink opacity-0 ring-1 ring-black/10 group-hover:opacity-100 focus:opacity-100' }` }>
								{ chosen === c.id ? '✓ Chosen' : 'Choose' }
							</button>
						) }
					</div>
				);
			} ) }
		</div>
	);
}
