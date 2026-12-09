import { useCallback, useEffect, useState } from 'react';
import type { ProjectReport, SessionSummary, StudioDetail } from '../shared/types';
import { ApiError, getJson, token } from './api';
import { IsolationBadge } from './components/badges';
import { CliMirror } from './components/CliMirror';
import { PreflightBanner } from './components/PreflightBanner';
import { Stepper, type Phase } from './components/Stepper';
import { Terminal } from './components/Terminal';
import { BlindStudio } from './pages/BlindStudio';
import { SetupRoll } from './pages/SetupRoll';

/** The open run lives in the address (#/81734/studio), so a reload resumes it. */
function readHash(): { seed: number | null; phase: Phase } {
	const [ , seed, phase ] = window.location.hash.split( '/' );
	return { seed: seed && /^\d+$/.test( seed ) ? Number( seed ) : null, phase: phase === 'roll' ? 'roll' : 'studio' };
}

export function App() {
	const [ report, setReport ] = useState<ProjectReport | null>( null );
	const [ sessions, setSessions ] = useState<SessionSummary[] | null>( null );
	const [ state, setState ] = useState( readHash );
	const [ detail, setDetail ] = useState<StudioDetail | null>( null );
	const [ error, setError ] = useState<string | null>( null );

	const go = useCallback( ( seed: number | null, phase: Phase = 'studio' ) => {
		window.location.hash = seed === null ? '' : `/${ seed }/${ phase }`;
	}, [] );

	useEffect( () => {
		const onHash = () => setState( readHash() );
		window.addEventListener( 'hashchange', onHash );
		return () => window.removeEventListener( 'hashchange', onHash );
	}, [] );

	const refresh = useCallback( () => {
		getJson<ProjectReport>( '/api/project' ).then( setReport, ( e: Error ) => setError( e.message ) );
		getJson<SessionSummary[]>( '/api/studio/sessions' ).then( setSessions, ( e: Error ) => setError( e.message ) );
	}, [] );
	useEffect( refresh, [ refresh ] );

	useEffect( () => {
		setDetail( null );
		if ( state.seed === null ) {
			return;
		}
		getJson<StudioDetail>( `/api/studio/${ state.seed }` ).then(
			( d ) => {
				setError( null );
				setDetail( d );
			},
			( e: ApiError ) => setError( e.contract ? `This studio does not match the theme contract: ${ e.message }` : e.message )
		);
	}, [ state.seed ] );

	if ( ! token ) {
		return <p className="p-8">Open Bench from the address it printed in the terminal: the page needs the launch token the server writes into it.</p>;
	}

	const command = detail?.commands.find( ( c ) => c.label === 'Measured with' )?.command ?? 'npm run studio -- render DIR';

	return (
		<div className="mx-auto max-w-[1600px] space-y-4 p-4 pb-20 lg:p-6">
			<header className="flex flex-wrap items-center gap-x-6 gap-y-3">
				<h1 className="text-lg font-bold tracking-tight">
					<button type="button" onClick={ () => go( null ) }>
						Blockstudio Bench
					</button>
				</h1>
				{ detail && <Stepper phase={ state.phase } onChange={ ( p ) => go( detail.record.seed, p ) } /> }
				<div className="ml-auto flex min-w-0 max-w-full items-center gap-3">
					{ report && <span className="text-xs text-stone-500">theme { report.themeVersion ?? '?' } · contract { report.contract.accepts }</span> }
					<CliMirror command={ command } />
				</div>
			</header>

			{ report && <PreflightBanner report={ report } /> }
			{ error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200">{ error }</p> }

			<section aria-label="Studio runs" className="flex flex-wrap items-center gap-2">
				<span className="text-sm text-stone-600">Studios on disk:</span>
				{ sessions === null && <span className="text-sm text-stone-500">looking…</span> }
				{ sessions?.length === 0 && <span className="text-sm text-stone-500">none found. Roll one with composer design -- --roll --brief=FILE, or start Bench with --studio DIR.</span> }
				{ sessions?.map( ( s ) => (
					<button
						key={ `${ s.dir }-${ s.seed }` }
						type="button"
						disabled={ Boolean( s.error ) }
						aria-current={ s.seed === state.seed ? 'true' : undefined }
						onClick={ () => go( s.seed ) }
						title={ s.error ?? s.dir }
						className="flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm shadow-sm ring-1 ring-stone-200 hover:ring-stone-400 aria-[current=true]:ring-2 aria-[current=true]:ring-stone-900 disabled:opacity-60"
					>
						<span className="font-medium">{ s.seed === state.seed ? 'Seed' : 'Resume seed' } { s.seed >= 0 ? s.seed : '?' }</span>
						<span className="text-xs text-stone-500">
							{ s.error ? 'unreadable' : [ s.source === 'kept' ? 'kept in theme' : null, s.picked ? `picked ${ s.picked }` : s.judged ? 'judged' : s.measured ? 'measured' : 'rolled', new Date( s.modified ).toLocaleString() ].filter( Boolean ).join( ' · ' ) }
						</span>
						{ s.lock?.alive && <span className="text-xs text-amber-700">locked</span> }
					</button>
				) ) }
				<button type="button" onClick={ refresh } className="text-sm text-stone-600 underline">
					Rescan
				</button>
			</section>

			{ detail && (
				<>
					<div className="flex flex-wrap items-center gap-3 text-sm">
						<h2 className="text-xl font-semibold">Seed { detail.record.seed }</h2>
						<IsolationBadge isolation={ detail.record.isolation } />
						<span className="font-mono text-xs break-all text-stone-500">{ detail.summary.dir }</span>
					</div>
					{ state.phase === 'roll' ? <SetupRoll detail={ detail } /> : <BlindStudio detail={ detail } /> }
				</>
			) }
			{ ! detail && state.seed === null && sessions && sessions.length > 0 && <p className="text-sm text-stone-600">Choose a studio above to open its contact sheet.</p> }

			<Terminal />
		</div>
	);
}
