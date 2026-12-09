import { useCallback, useEffect, useState } from 'react';
import type { ProjectReport, SessionSummary, StudioDetail } from '../shared/types';
import { ApiError, download, getJson, postJson, token } from './api';
import { Setup } from './components/Setup';
import { Terminal } from './components/Terminal';
import { useBenchEvents } from './events';
import { StepBrief } from './pages/StepBrief';
import { ChooseCanvas, ChoosePanel } from './pages/StepChoose';
import { StepDraw } from './pages/StepDraw';
import { BuildCanvas, BuildPanel } from './pages/StepBuild';
import { DEMO } from './demo';
import { STEPS, loadChosen, saveChosen, stepOf, type Step } from './wizard';

/** The open run lives in the address (#/81734), so a reload comes back to it. */
const readSeed = () => {
	const seed = window.location.hash.split( '/' )[ 1 ];
	return seed && /^\d+$/.test( seed ) ? Number( seed ) : null;
};

function Logo() {
	return (
		<a href="#" className="flex items-center gap-2.5 font-semibold tracking-tight">
			<span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-sm text-white">B</span>
			Blockstudio Bench
		</a>
	);
}

function Rail( { step, reachable, onPick }: { step: Step; reachable: Step; onPick: ( n: Step ) => void } ) {
	return (
		<ol className="space-y-1">
			{ STEPS.map( ( s ) => {
				const state = s.n === step ? 'now' : s.n < step || s.n <= reachable ? 'done' : 'later';
				return (
					<li key={ s.n }>
						<button type="button" disabled={ state === 'later' } onClick={ () => onPick( s.n ) } className={ `flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm ${ state === 'now' ? 'bg-white shadow-sm ring-1 ring-black/5' : '' } disabled:cursor-default` }>
							<span className={ `grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${ state === 'done' ? 'bg-emerald-600 text-white' : state === 'now' ? 'bg-accent text-white' : 'bg-black/5 text-stone-400' }` }>{ state === 'done' ? '✓' : s.n }</span>
							<span className={ state === 'later' ? 'text-stone-400' : 'font-medium' }>{ s.title }</span>
						</button>
					</li>
				);
			} ) }
		</ol>
	);
}

export function App() {
	const [ report, setReport ] = useState<ProjectReport | null>( null );
	const [ sessions, setSessions ] = useState<SessionSummary[]>( [] );
	const [ seed, setSeed ] = useState( readSeed );
	const [ detail, setDetail ] = useState<StudioDetail | null>( null );
	const [ error, setError ] = useState<string | null>( null );
	const [ chosen, setChosenState ] = useState<string[]>( [] );
	const [ focus, setFocus ] = useState<string | null>( null );
	const [ view, setView ] = useState<Step | null>( null );

	useEffect( () => {
		const onHash = () => setSeed( readSeed() );
		window.addEventListener( 'hashchange', onHash );
		return () => window.removeEventListener( 'hashchange', onHash );
	}, [] );

	const refresh = useCallback( () => {
		getJson<ProjectReport>( '/api/project' ).then( setReport, ( e: Error ) => setError( e.message ) );
		getJson<SessionSummary[]>( '/api/studio/sessions' ).then( setSessions, () => undefined );
	}, [] );
	useEffect( refresh, [ refresh ] );

	const load = useCallback( ( s: number | null ) => {
		if ( s === null ) {
			setDetail( null );
			return;
		}
		getJson<StudioDetail>( `/api/studio/${ s }` ).then(
			( d ) => {
				setError( null );
				setDetail( d );
			},
			( e: ApiError ) => setError( e.contract ? `This run doesn't match what this version of Bench reads: ${ e.message }` : e.message )
		);
	}, [] );
	useEffect( () => {
		setDetail( null );
		setFocus( null );
		setView( null );
		setChosenState( seed === null ? [] : loadChosen( seed ) );
		load( seed );
	}, [ seed, load ] );

	const { lines, steps } = useBenchEvents( ( s ) => {
		refresh();
		if ( s === null || s === seed ) {
			load( seed );
		}
	} );
	const running = seed !== null ? steps[ seed ] : undefined;
	const setChosen = ( ids: string[] ) => {
		setChosenState( ids );
		if ( seed !== null ) {
			saveChosen( seed, ids );
		}
	};

	if ( ! token ) {
		return <p className="p-10">Open Bench from the address it printed in Terminal.</p>;
	}

	const auto = stepOf( detail, Boolean( running ), chosen );
	// A change request runs while you look at the design: stay on step 3 for it.
	const revising = Boolean( running?.step.startsWith( 'Claude is changing' ) );
	// Step 4 opens when you ask for it (Build, or the rail once a pick exists), never by itself.
	const step: Step = view === 4 && auto >= 3 && chosen.length ? 4 : view && view <= auto ? view : revising ? 3 : ( Math.min( auto, 3 ) as Step );
	const canRun = Boolean( report?.agent && report.ready );

	const continueToBuild = async () => {
		if ( ! detail ) {
			return;
		}
		try {
			// The theme keeps one pick; the first chosen is recorded last so it is the one kept.
			for ( const id of [ ...chosen ].reverse() ) {
				await postJson( `/api/studio/${ detail.record.seed }/pick`, { id } );
			}
			setDetail( await getJson<StudioDetail>( `/api/studio/${ detail.record.seed }` ) );
			setView( 4 );
		} catch ( e ) {
			setError( ( e as Error ).message );
		}
	};

	const banner = DEMO && (
		<div className="bg-ink px-4 py-2 text-center text-sm text-white">
			<strong>Demo.</strong> This is the real Bench interface with example designs. Nothing here calls Claude; the drawing is replayed. Run Bench on your computer to design your own site.
		</div>
	);

	// Home: one big question, like starting a new project anywhere else.
	if ( seed === null ) {
		return (
			<div className="min-h-screen">
				{ banner }
				<header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
					<Logo />
					{ report && <span className="text-xs text-stone-500">Theme { report.themeVersion } · { report.target }</span> }
				</header>
				<main className="mx-auto max-w-3xl px-6 pt-6 pb-24">
					
					{ report && <Setup report={ report } /> }
					{ error && <p role="alert" className="mb-6 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{ error }</p> }
					{ report && <StepBrief report={ report } onRolled={ ( s ) => ( window.location.hash = `/${ s }` ) } /> }
					{ sessions.length > 0 && (
						<section className="mt-12">
							<h2 className="text-sm font-semibold text-stone-500">Earlier runs</h2>
							<ul className="mt-3 divide-y divide-black/5 rounded-2xl bg-white ring-1 ring-black/5">
								{ sessions.map( ( s ) => (
									<li key={ `${ s.dir }-${ s.seed }` }>
										<button type="button" disabled={ Boolean( s.error ) } onClick={ () => ( window.location.hash = `/${ s.seed }` ) } className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm hover:bg-paper disabled:opacity-50">
											<span className="font-medium">{ s.title || `Run ${ s.seed }` }</span>
											<span className="text-stone-500">{ s.error ? "can't be read" : `${ s.picked ? 'chosen' : s.judged ? 'ready to choose' : s.measured ? 'drawn' : 'started' } · ${ new Date( s.modified ).toLocaleString() }` }</span>
										</button>
									</li>
								) ) }
							</ul>
						</section>
					) }
				</main>
			</div>
		);
	}

	// A run: steps and the step's panel on the left, the designs large on the right.
	return (
		<div className="flex h-screen flex-col">
			{ banner }
			<header className="flex items-center gap-4 border-b border-black/5 bg-white/70 px-5 py-3 backdrop-blur">
				<Logo />
				<span className="text-stone-300">/</span>
				<span className="truncate font-medium">{ detail?.title || `Run ${ seed }` }</span>
				<div className="ml-auto flex items-center gap-2">
					{ detail && ! DEMO && (
						<button type="button" className="rounded-lg px-3 py-1.5 text-sm text-stone-600 hover:bg-black/5" onClick={ () => void download( `/api/studio/${ detail.record.seed }/export`, `studio-${ detail.record.seed }.zip` ) }>
							Download run
						</button>
					) }
					<a href="#" className="rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-white">
						+ New site
					</a>
				</div>
			</header>
			<div className="flex min-h-0 flex-1">
				<aside className="flex w-[400px] shrink-0 flex-col gap-6 overflow-auto border-r border-black/5 bg-paper p-5 pb-20">
					<Rail step={ step } reachable={ auto } onPick={ ( n ) => setView( n ) } />
					{ error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{ error }</p> }
					{ detail && (
						<div className="min-h-0 flex-1">
							{ step === 2 && <StepDraw detail={ detail } running={ running } canRun={ canRun } /> }
							{ step === 3 && <ChoosePanel detail={ detail } busy={ Boolean( running ) } canRun={ canRun } chosen={ chosen } setChosen={ setChosen } focus={ focus } setFocus={ setFocus } onContinue={ () => void continueToBuild() } /> }
							{ step === 4 && <BuildPanel detail={ detail } chosen={ chosen.length ? chosen : detail.record.picked ? [ detail.record.picked ] : [] } onBack={ () => setView( 3 ) } /> }
						</div>
					) }
				</aside>
				<main className="min-w-0 flex-1 overflow-auto bg-[radial-gradient(circle_at_1px_1px,rgba(0,0,0,0.06)_1px,transparent_0)] [background-size:20px_20px] p-8">
					{ ! detail && ! error && <p className="text-stone-500">Loading…</p> }
					{ detail && step === 2 && <DrawCanvas detail={ detail } /> }
					{ detail && step === 3 && <ChooseCanvas detail={ detail } chosen={ chosen } focus={ focus } setFocus={ setFocus } /> }
					{ detail && step === 4 && <BuildCanvas detail={ detail } chosen={ chosen.length ? chosen : detail.record.picked ? [ detail.record.picked ] : [] } /> }
				</main>
			</div>
			<Terminal lines={ lines } busy={ Boolean( running ) } />
		</div>
	);
}

/** While drawing, the canvas shows the designs as they arrive. */
function DrawCanvas( { detail }: { detail: StudioDetail } ) {
	return <ChooseCanvas detail={ detail } chosen={ [] } focus={ null } setFocus={ () => undefined } />;
}
