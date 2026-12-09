import { useState } from 'react';
import type { Candidate, StudioDetail } from '../../shared/types';
import { imageUrl, postJson } from '../api';
import { DesignPreview, DeviceToggle, type Device } from '../components/DesignPreview';
import { Button, StepHeader } from '../components/ui';
import { RollMicroDiagram } from '../components/RollMicroDiagram';

export const nameOf = ( id: string ) => ( id === 'control' ? 'Baseline' : `Design ${ id.slice( 1 ) }` );

/** A short, plain status for a design: what the checks and the critic said. */
export function statusOf( c: Candidate, criticPicks: string[] ): { text: string; tone: string } {
	if ( c.control ) {
		return { text: 'The obvious page, for comparison', tone: 'text-stone-500' };
	}
	if ( ! c.measured ) {
		return { text: 'Drawing…', tone: 'text-stone-500' };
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
	if ( c.verdict === 'cut' ) {
		return { text: 'Critic: too close to the others', tone: 'text-amber-700' };
	}
	return { text: 'Passed the checks', tone: 'text-emerald-700' };
}

interface Props {
	detail: StudioDetail;
	busy: boolean;
	canRun: boolean;
	chosen: string[];
	setChosen: ( ids: string[] ) => void;
	focus: string | null;
	setFocus: ( id: string | null ) => void;
	onContinue: () => void;
}

/** The left panel of step 3: the list when nothing is open, a design's details and its conversation when one is. */
export function ChoosePanel( { detail, busy, canRun, chosen, setChosen, focus, setFocus, onContinue }: Props ) {
	const { record } = detail;
	const picks = record.critic?.picked ?? [];
	const [ message, setMessage ] = useState( '' );
	const [ error, setError ] = useState<string | null>( null );
	const act = ( url: string, body: unknown ) => {
		setError( null );
		postJson( url, body ).catch( ( e: Error ) => setError( e.message ) );
	};
	const failed = record.candidates.filter( ( c ) => ! c.control && c.measured && c.measured.result !== 'pass' );
	const toggle = ( id: string ) => setChosen( chosen.includes( id ) ? chosen.filter( ( x ) => x !== id ) : [ ...chosen, id ].slice( -2 ) );

	const c = focus ? record.candidates.find( ( x ) => x.id === focus ) : null;
	if ( c ) {
		const st = statusOf( c, picks );
		const chat = detail.chat[ c.id ] ?? [];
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
				{ ! c.control && (
					<div className="mt-6 flex min-h-0 flex-1 flex-col">
						<p className="text-sm font-semibold">Ask Claude to change it</p>
						<div className="mt-2 min-h-0 flex-1 space-y-2 overflow-auto">
							{ chat.length === 0 && <p className="text-sm text-stone-500">For example: “Make the headline bigger and move the button up”, or “Try a warmer background”.</p> }
							{ chat.map( ( line, i ) => (
								<div key={ i } className={ `max-w-[90%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${ line.role === 'you' ? 'ml-auto bg-accent text-white' : 'bg-paper text-ink' }` }>
									{ line.text }
								</div>
							) ) }
							{ busy && <div className="w-fit rounded-2xl bg-paper px-3 py-2 text-sm text-stone-500">Claude is working…</div> }
						</div>
						<form
							className="mt-3 flex gap-2"
							onSubmit={ ( e ) => {
								e.preventDefault();
								if ( message.trim() ) {
									act( `/api/studio/${ record.seed }/revise`, { id: c.id, message } );
									setMessage( '' );
								}
							} }
						>
							<input value={ message } onChange={ ( e ) => setMessage( e.target.value ) } disabled={ busy || ! canRun || ! c.measured || c.measured.result === 'missing' } placeholder="Describe a change…" className="min-w-0 flex-1 rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-black/10 focus:ring-2 focus:ring-accent focus:outline-none" />
							<Button type="submit" disabled={ busy || ! message.trim() }>
								Send
							</Button>
						</form>
					</div>
				) }
				{ error && <p role="alert" className="mt-2 text-sm text-rose-800">{ error }</p> }
				<div className="mt-6 border-t border-black/5 pt-4">
					{ usable ? (
						<Button tone={ chosen.includes( c.id ) ? 'secondary' : 'primary' } className="w-full" onClick={ () => toggle( c.id ) }>
							{ chosen.includes( c.id ) ? '✓ Chosen (click to undo)' : 'Choose this direction' }
						</Button>
					) : (
						! c.control && <p className="text-sm text-stone-500">Fix it by asking Claude for a change above, or redraw it from the list, before choosing it.</p>
					) }
				</div>
			</div>
		);
	}

	return (
		<div className="flex h-full flex-col">
			<StepHeader n={ 3 } title="Choose a direction">
				<p>Click a design to see it full size, on desktop and phone, and to ask Claude for changes. Choose one or two to build. The critic's picks are marked ★: the strongest designs that differ most from each other.</p>
			</StepHeader>
			{ record.critic?.apart && <p className="-mt-2 mb-4 rounded-lg bg-accent-soft p-3 text-sm text-indigo-950">{ record.critic.apart }</p> }
			<div className="space-y-2">
				{ failed.length > 0 && canRun && (
					<Button tone="secondary" className="w-full" disabled={ busy } onClick={ () => act( `/api/studio/${ record.seed }/retry`, { ids: failed.map( ( f ) => f.id ) } ) }>
						↻ Redraw the { failed.length } that failed
					</Button>
				) }
				{ canRun && picks.length < 2 && ! record.candidates.some( ( x ) => x.round > 1 ) && (
					<Button tone="secondary" className="w-full" disabled={ busy } onClick={ () => act( `/api/studio/${ record.seed }/more`, {} ) }>
						+ Draw four more
					</Button>
				) }
			</div>
			{ error && <p role="alert" className="mt-2 text-sm text-rose-800">{ error }</p> }
			<div className="mt-auto border-t border-black/5 pt-4">
				<p className="mb-2 text-sm text-stone-600">{ chosen.length ? `Chosen: ${ chosen.map( nameOf ).join( ' and ' ) }` : 'Nothing chosen yet.' }</p>
				<Button className="w-full" disabled={ ! chosen.length || busy } onClick={ onContinue }>
					Build with Claude →
				</Button>
			</div>
		</div>
	);
}

/** The right side of step 3: every design as a card, or the open one live. */
export function ChooseCanvas( { detail, chosen, focus, setFocus }: { detail: StudioDetail; chosen: string[]; focus: string | null; setFocus: ( id: string | null ) => void } ) {
	const { record, files } = detail;
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	const picks = record.critic?.picked ?? [];
	const v = detail.summary.modified;
	if ( focus ) {
		return (
			<div className="flex h-full flex-col gap-4">
				<div className="flex justify-center">
					<DeviceToggle device={ device } onChange={ setDevice } />
				</div>
				<div className="min-h-0 flex-1">
					{ files.find( ( f ) => f.id === focus )?.thumb ? <DesignPreview seed={ record.seed } id={ focus } device={ device } version={ v } /> : <p className="p-10 text-center text-stone-500">This design was not drawn.</p> }
				</div>
			</div>
		);
	}
	const order = [ ...record.candidates.filter( ( c ) => picks.includes( c.id ) ), ...record.candidates.filter( ( c ) => ! picks.includes( c.id ) && ! c.control ), ...record.candidates.filter( ( c ) => c.control ) ];
	return (
		<div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
			{ order.map( ( c ) => {
				const shot = files.find( ( f ) => f.id === c.id )?.images.desktop;
				const st = statusOf( c, picks );
				return (
					<button key={ c.id } type="button" onClick={ () => setFocus( c.id ) } className={ `group overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg ${ chosen.includes( c.id ) ? 'ring-2 ring-accent' : 'ring-black/5' } ${ c.control ? 'opacity-80' : '' }` }>
						<div className="aspect-[16/10] overflow-hidden bg-paper">
							{ shot ? <img src={ `${ imageUrl( record.seed, shot ) }?v=${ encodeURIComponent( v ) }` } alt="" className="h-full w-full object-cover object-top transition group-hover:scale-[1.01]" /> : <div className={ `flex h-full items-center justify-center text-sm text-stone-400 ${ c.measured ? '' : 'animate-pulse bg-gradient-to-br from-stone-100 to-stone-200' }` }>{ c.measured ? 'Not drawn' : 'Drawing…' }</div> }
						</div>
						<div className="flex items-center justify-between gap-2 px-4 py-3">
							<span className="font-semibold">
								{ nameOf( c.id ) }
								{ chosen.includes( c.id ) && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-xs text-white">Chosen</span> }
							</span>
							<span className={ `text-xs font-medium ${ st.tone }` }>{ st.text }</span>
						</div>
					</button>
				);
			} ) }
		</div>
	);
}
