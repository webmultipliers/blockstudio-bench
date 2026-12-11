import { useCallback, useEffect, useRef, useState } from 'react';
import type { PreviewState, ProjectReport, SessionSummary, SiteDetail, SiteSummary, StudioDetail } from '../shared/types';
import { SETUP_LIST } from '../shared/types';
import { ApiError, download, getJson, imageUrl, postJson, token } from './api';
import { Activity } from './components/Activity';
import { Setup } from './components/Setup';
import { Button, Card } from './components/ui';
import { useBenchEvents } from './events';
import { StartCanvas, StartPanel } from './pages/StepStart';
import { ChooseCanvas, ChoosePanel } from './pages/StepChoose';
import { StepDraw } from './pages/StepDraw';
import { ProposeCanvas, ProposePanel } from './pages/StepPropose';
import { BuildPanel } from './pages/StepBuild';
import { ReviewPanel, SiteCanvas } from './pages/StepReview';
import { ExportPanel } from './pages/StepExport';
import { STEPS, hasChosen, loadChosen, saveChosen, stepOf, type Step } from './wizard';

/** Where you are lives in the address: #/ (sites), #/acme (a site), #/acme/81734 (a design run). */
function readRoute(): { site: string | null; seed: number | null } {
	const [ , site, seed ] = window.location.hash.split( '/' );
	return { site: site && /^[a-z][a-z0-9-]*$/.test( site ) ? site : null, seed: seed && /^\d+$/.test( seed ) ? Number( seed ) : null };
}
const go = ( site?: string, seed?: number ) => ( window.location.hash = site ? ( seed ? `/${ site }/${ seed }` : `/${ site }` ) : '/' );

function Logo() {
	return (
		<a href="#/" className="flex shrink-0 items-center gap-2.5 font-semibold tracking-tight">
			<span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-sm text-white">B</span>
			<span className="hidden sm:inline">Blockstudio Bench</span>
		</a>
	);
}

/** One line icon per step, 24px, drawn in the current colour. */
const ICONS: Record<Step, React.ReactNode> = {
	1: <path d="M4 5h16v11H9l-5 4z" />,
	2: (
		<>
			<path d="M4 20l4-1 11-11-3-3L5 16z" />
			<path d="M14 7l3 3" />
		</>
	),
	3: (
		<>
			<rect x="4" y="4" width="7" height="7" rx="1.5" />
			<rect x="13" y="4" width="7" height="7" rx="1.5" />
			<rect x="4" y="13" width="7" height="7" rx="1.5" />
			<path d="M14 16.5l2 2 3.5-4" />
		</>
	),
	4: <path d="M4 12l16-8-6 16-3-6z M11 14l9-10" />,
	5: (
		<>
			<rect x="3" y="13" width="8" height="7" rx="1" />
			<rect x="13" y="13" width="8" height="7" rx="1" />
			<rect x="8" y="4" width="8" height="7" rx="1" />
		</>
	),
	6: (
		<>
			<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
			<circle cx="12" cy="12" r="3" />
		</>
	),
	7: <path d="M12 4v11 M7.5 10.5 12 15l4.5-4.5 M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />,
};

/** The steps as a full-height icon bar down the left edge, like an app's main navigation. */
function Rail( { step, reachable, onPick }: { step: Step; reachable: Step; onPick: ( n: Step ) => void } ) {
	return (
		<nav aria-label="Steps" className="flex w-[76px] shrink-0 flex-col items-center gap-1 border-r border-black/5 bg-white py-3">
			<a href="#/" title="All sites" className="mb-3 grid h-9 w-9 place-items-center rounded-xl bg-ink text-sm font-semibold text-white">
				B
			</a>
			<ol className="flex w-full flex-1 flex-col gap-1 px-2">
				{ STEPS.map( ( s ) => {
					// Steps before the furthest one reached are done; that one is open but not ticked.
					const state = s.n === step ? 'now' : s.n < reachable ? 'done' : s.n === reachable ? 'open' : 'later';
					return (
						<li key={ s.n }>
							<button type="button" title={ `${ s.n }. ${ s.title }` } disabled={ state === 'later' } aria-current={ state === 'now' ? 'step' : undefined } onClick={ () => onPick( s.n ) } className={ `group relative flex w-full flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-medium transition ${ state === 'now' ? 'bg-accent-soft text-accent' : state === 'done' || state === 'open' ? 'text-stone-600 hover:bg-black/[0.04] hover:text-ink' : 'text-stone-300' } disabled:cursor-default` }>
								<svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
									{ ICONS[ s.n ] }
								</svg>
								{ s.short }
								{ state === 'done' && <span className="absolute top-1.5 right-2.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-emerald-600 text-[8px] leading-none text-white">✓</span> }
								{ state === 'now' && <span className="absolute top-2 bottom-2 -left-2 w-1 rounded-r bg-accent" /> }
							</button>
						</li>
					);
				} ) }
			</ol>
		</nav>
	);
}

const Alert = ( { children }: { children: React.ReactNode } ) => <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{ children }</p>;

/** The sites list and setup pages: one centred column. */
function Shell( { crumbs, children, lines }: { crumbs?: React.ReactNode; children: React.ReactNode; lines: string[] } ) {
	return (
		<div className="min-h-screen">
			<header className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-5">
				<Logo />
				{ crumbs }
				<div className="ml-auto">
					<Activity lines={ lines } />
				</div>
			</header>
			<main className="mx-auto max-w-5xl px-6 pt-4 pb-16">{ children }</main>
		</div>
	);
}

const STAGE: Record<string, string> = { none: 'Next: tell Claude about it', drawing: 'Claude is drawing designs', choose: 'Next: choose a design', picked: 'Design chosen: proposal and build with Claude' };

/** Home: your sites, each with a picture and where it stands, and a new one. */
function Home( { report, sites, onCreated }: { report: ProjectReport; sites: SiteSummary[]; onCreated: ( slug: string ) => void } ) {
	const [ name, setName ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ adding, setAdding ] = useState( false );
	const [ error, setError ] = useState<string | null>( null );
	const create = async ( event: React.FormEvent ) => {
		event.preventDefault();
		setBusy( true );
		setError( null );
		try {
			onCreated( ( await postJson<{ slug: string }>( '/api/sites', { name } ) ).slug );
		} catch ( e ) {
			setError( ( e as Error ).message );
			setBusy( false );
		}
	};
	const form = (
		<form onSubmit={ create }>
			<label className="block">
				<span className="block text-sm font-semibold">The business's name</span>
				<span className="block text-sm text-stone-500">Bench makes the site's folder from it, then pulls in the theme and installs what it needs.</span>
				<div className="mt-3 flex gap-2">
					<input autoFocus required minLength={ 2 } maxLength={ 80 } value={ name } onChange={ ( e ) => setName( e.target.value ) } placeholder="Harbour Bakery" className="min-w-0 flex-1 rounded-lg border-0 bg-white px-3 py-2 text-sm ring-1 ring-black/10 placeholder:text-stone-400 focus:ring-2 focus:ring-accent focus:outline-none" />
					<Button type="submit" disabled={ busy || ! report.ready || name.trim().length < 2 }>
						{ busy ? 'Creating…' : 'Create site' }
					</Button>
				</div>
			</label>
			{ error && <div className="mt-3"><Alert>{ error }</Alert></div> }
		</form>
	);
	if ( ! sites.length ) {
		return (
			<>
				<Setup report={ report } />
				<div className="pt-10 text-center">
					<h1 className="text-4xl font-semibold tracking-tight">Start a new site</h1>
					<p className="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-stone-600">Name it, tell Claude about the business in VS Code, and pick from the designs it draws here. Bench walks you through each step.</p>
				</div>
				<Card className="mx-auto mt-8 max-w-lg p-5 text-left">{ form }</Card>
			</>
		);
	}
	return (
		<>
			<Setup report={ report } />
			<div className="flex items-end justify-between gap-4">
				<h1 className="text-3xl font-semibold tracking-tight">Your sites</h1>
				{ ! adding && (
					<Button onClick={ () => setAdding( true ) } disabled={ ! report.ready }>
						+ New site
					</Button>
				) }
			</div>
			{ adding && (
				<Card className="mt-6 p-5">
					{ form }
					<button type="button" className="mt-3 text-sm text-stone-500 hover:text-ink" onClick={ () => setAdding( false ) }>
						Cancel
					</button>
				</Card>
			) }
			<ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
				{ sites.map( ( s ) => {
					const latest = s.latest;
					const status = s.setup.state === 'running' ? `Setting up: ${ s.setup.step }…` : s.setup.state === 'failed' ? 'Setup stopped: open it to try again' : STAGE[ latest?.stage ?? 'none' ];
					return (
						<li key={ s.slug }>
							<a href={ latest && s.setup.state === 'ready' ? `#/${ s.slug }/${ latest.seed }` : `#/${ s.slug }` } className="group block overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-lg">
								<div className="aspect-video overflow-hidden bg-gradient-to-br from-stone-100 to-stone-200/70">
									{ latest?.cover ? (
										<img src={ imageUrl( latest.seed, latest.cover ) } alt="" className="h-full w-full object-cover object-top" />
									) : (
										<div className="grid h-full place-items-center text-3xl font-semibold text-stone-300">{ s.name.slice( 0, 1 ) }</div>
									) }
								</div>
								<div className="px-4 py-3">
									<p className="truncate font-semibold">{ s.name }</p>
									<p className={ `mt-0.5 truncate text-sm ${ s.setup.state === 'failed' ? 'text-rose-700' : s.setup.state === 'running' ? 'text-accent' : 'text-stone-500' }` }>{ status }</p>
								</div>
							</a>
						</li>
					);
				} ) }
			</ul>
			<p className="mt-10 text-center text-xs text-stone-400">Sites are kept in { report.workspace }</p>
		</>
	);
}

/** A site while Bench sets it up, or after setup stopped. */
function SetupPage( { site }: { site: SiteDetail } ) {
	const [ error, setError ] = useState<string | null>( null );
	const failed = site.setup.state === 'failed';
	// Finished: the version lookup once a tag is known, then each step id in order.
	const at = ( site.themeTag ? 1 : 0 ) + site.setup.done.length;
	return (
		<div className="mx-auto max-w-xl">
			<h1 className="text-3xl font-semibold tracking-tight">{ failed ? `Setting up ${ site.name } stopped` : `Setting up ${ site.name }` }</h1>
			<p className="mt-2 text-sm text-stone-600">{ failed ? 'Fix what the message says, then try again. Finished steps are kept.' : 'A few minutes the first time. You can leave this page; it carries on.' }</p>
			<Card className="mt-6 p-5">
				<ol className="space-y-2.5">
					{ SETUP_LIST.map( ( label, i ) => {
						const state = i < at ? 'done' : i === at ? ( failed ? 'failed' : 'now' ) : 'later';
						return (
							<li key={ label } className="flex items-center gap-3 text-sm">
								<span className={ `grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${ state === 'done' ? 'bg-emerald-600 text-white' : state === 'now' ? 'animate-pulse bg-accent text-white' : state === 'failed' ? 'bg-rose-600 text-white' : 'bg-black/5 text-stone-400' }` }>{ state === 'done' ? '✓' : state === 'failed' ? '!' : i + 1 }</span>
								<span className={ state === 'later' ? 'text-stone-400' : 'font-medium' }>{ label }</span>
							</li>
						);
					} ) }
				</ol>
				{ failed && (
					<div className="mt-5 border-t border-black/5 pt-4">
						<p className="rounded-lg bg-rose-50 p-3 text-sm break-words text-rose-900">{ site.setup.error }</p>
						<Button className="mt-3" onClick={ () => postJson( `/api/sites/${ site.slug }/setup`, {} ).catch( ( e: Error ) => setError( e.message ) ) }>
							Try again
						</Button>
						{ error && <p className="mt-2 text-sm text-rose-800">{ error }</p> }
					</div>
				) }
			</Card>
			<p className="mt-4 text-xs text-stone-400">In { site.dir }</p>
		</div>
	);
}

/** Every step of a site: the steps and the step's panel on the left, the step's pictures large on the right. */
function Workspace( { site, siteName, runs, seed, lines, onDownload, rail, panel, canvas }: { site: string; siteName: string; runs: SessionSummary[]; seed: number | null; lines: string[]; onDownload?: () => void; rail: React.ReactNode; panel: React.ReactNode; canvas: React.ReactNode } ) {
	const readable = runs.filter( ( r ) => ! r.error );
	return (
		<div className="flex h-screen">
			{ rail }
			<div className="flex min-w-0 flex-1 flex-col">
				<header className="relative z-20 flex items-center gap-3 border-b border-black/5 bg-white/80 px-5 py-3 backdrop-blur">
					<a href="#/" className="text-sm text-stone-500 hover:text-ink">
						Sites
					</a>
					<span className="text-stone-300">/</span>
					<a href={ `#/${ site }` } className="truncate font-semibold">
						{ siteName }
					</a>
					{ seed !== null && readable.length > 1 && (
						<select aria-label="Which designs" value={ seed } onChange={ ( e ) => go( site, Number( e.target.value ) ) } className="ml-1 rounded-lg border-0 bg-black/5 py-1 pr-7 pl-2 text-sm text-stone-700 focus:ring-2 focus:ring-accent">
							{ readable.map( ( r, i ) => (
								<option key={ r.seed } value={ r.seed }>
									{ i === 0 ? 'Latest designs' : 'Earlier designs' } · { new Date( r.modified ).toLocaleDateString( undefined, { month: 'short', day: 'numeric' } ) }
								</option>
							) ) }
						</select>
					) }
					<div className="ml-auto flex items-center gap-1">
						{ onDownload && (
							<button type="button" className="rounded-lg px-3 py-1.5 text-sm text-stone-600 hover:bg-black/5" onClick={ onDownload }>
								Download designs
							</button>
						) }
						<Activity lines={ lines } />
					</div>
				</header>
				<div className="flex min-h-0 flex-1">
					<aside className="w-[380px] shrink-0 overflow-auto border-r border-black/5 bg-paper p-6">{ panel }</aside>
					<main className="min-w-0 flex-1 overflow-auto bg-[radial-gradient(circle_at_1px_1px,rgba(0,0,0,0.06)_1px,transparent_0)] [background-size:20px_20px] p-8">{ canvas }</main>
				</div>
			</div>
		</div>
	);
}

export function App() {
	const [ route, setRoute ] = useState( readRoute );
	const [ report, setReport ] = useState<ProjectReport | null>( null );
	const [ sites, setSites ] = useState<SiteSummary[]>( [] );
	const [ site, setSite ] = useState<SiteDetail | null>( null );
	const [ detail, setDetail ] = useState<StudioDetail | null>( null );
	const [ error, setError ] = useState<string | null>( null );
	const [ chosen, setChosenState ] = useState<string | null>( null );
	const [ focus, setFocus ] = useState<string | null>( null );
	const [ view, setView ] = useState<Step | null>( null );
	const [ preview, setPreview ] = useState<PreviewState | null>( null );
	const { site: slug, seed } = route;
	const known = useRef<{ slug: string; seeds: Set<number> } | null>( null );

	useEffect( () => {
		const onHash = () => setRoute( readRoute() );
		window.addEventListener( 'hashchange', onHash );
		return () => window.removeEventListener( 'hashchange', onHash );
	}, [] );

	const refresh = useCallback( () => {
		getJson<ProjectReport>( '/api/project' ).then( setReport, ( e: Error ) => setError( e.message ) );
		getJson<SiteSummary[]>( '/api/sites' ).then( setSites, () => undefined );
		if ( slug ) {
			getJson<SiteDetail>( `/api/sites/${ slug }` ).then( setSite, ( e: Error ) => setError( e.message ) );
		}
		if ( seed !== null ) {
			getJson<StudioDetail>( `/api/studio/${ seed }` ).then(
				( d ) => {
					setError( null );
					setDetail( d );
					// Opened in a browser that never chose here: the design already handed over is the choice.
					setChosenState( ( c ) => c ?? ( hasChosen( d.record.seed ) ? null : d.record.picked ) );
					if ( d.site ) {
						getJson<PreviewState>( `/api/sites/${ d.site.slug }/preview` ).then( setPreview, () => undefined );
					}
				},
				( e: ApiError ) => setError( e.contract ? `This run doesn't match what this version of Bench reads: ${ e.message }` : e.message )
			);
		}
	}, [ slug, seed ] );

	useEffect( () => {
		setError( null );
		setSite( null );
		setDetail( null );
		setFocus( null );
		setView( null );
		setPreview( null );
		setChosenState( seed === null ? null : loadChosen( seed ) );
		known.current = null;
		refresh();
	}, [ slug, seed, refresh ] );

	const { lines } = useBenchEvents( () => refresh() );

	// When Claude starts a run while you're on the site's page, open it.
	useEffect( () => {
		if ( ! site || seed !== null || site.slug !== slug ) {
			return;
		}
		const seeds = new Set( site.sessions.filter( ( s ) => ! s.error ).map( ( s ) => s.seed ) );
		if ( known.current?.slug === slug ) {
			const fresh = [ ...seeds ].find( ( s ) => ! known.current!.seeds.has( s ) );
			if ( fresh !== undefined ) {
				go( slug, fresh );
			}
		}
		known.current = { slug, seeds };
	}, [ site, slug, seed ] );
	const setChosen = ( id: string | null ) => {
		setChosenState( id );
		if ( seed !== null ) {
			saveChosen( seed, id );
		}
	};

	if ( ! token ) {
		return <p className="p-10">Open Bench from the address it printed in the terminal.</p>;
	}

	if ( ! slug ) {
		return (
			<Shell lines={ lines }>
				{ error && <div className="mb-6"><Alert>{ error }</Alert></div> }
				{ report ? <Home report={ report } sites={ sites } onCreated={ ( s ) => go( s ) } /> : ! error && <p className="text-stone-500">Loading…</p> }
			</Shell>
		);
	}

	const siteName = site?.name ?? detail?.site?.name ?? slug;
	const runs = site?.sessions ?? [];

	// Being set up (or stopped): the setup page, not the steps yet.
	if ( ! site || site.setup.state !== 'ready' ) {
		return (
			<Shell
				lines={ lines }
				crumbs={
					<>
						<span className="text-stone-300">/</span>
						<span className="truncate font-medium">{ siteName }</span>
					</>
				}
			>
				{ error && <div className="mb-6"><Alert>{ error }</Alert></div> }
				{ site ? <SetupPage site={ site } /> : ! error && <p className="text-stone-500">Loading…</p> }
			</Shell>
		);
	}

	const latest = runs.find( ( r ) => ! r.error );

	// Step 1: no design run open.
	if ( seed === null ) {
		return (
			<Workspace
				site={ slug }
				siteName={ siteName }
				runs={ runs }
				seed={ null }
				lines={ lines }
				rail={ <Rail step={ 1 } reachable={ latest ? ( latest.picked ? 4 : 3 ) : 1 } onPick={ ( n ) => n > 1 && latest && go( slug, latest.seed ) } /> }
				panel={
					<>
						{ error && <div className="mb-4"><Alert>{ error }</Alert></div> }
						<StartPanel site={ site } />
						<SiteFolder site={ site } />
					</>
				}
				canvas={ <StartCanvas site={ site } onOpen={ ( s ) => go( slug, s ) } /> }
			/>
		);
	}

	const auto = stepOf( detail, chosen );
	// Each step opens as soon as what it waits for is on disk: 4 once your pick is sent (and stays
	// there while Claude sketches), 5 when the proposal is applied, 6 when the site checks pass.
	// 7 (Export) is reachable from then on but only opens when you pick it.
	const landing: Step = auto === 7 ? 6 : auto;
	const step: Step = view === 4 && auto >= 3 && chosen ? 4 : view && view <= auto ? view : landing;
	const continueToBuild = async () => {
		if ( ! detail || ! chosen ) {
			return;
		}
		try {
			await postJson( `/api/studio/${ detail.record.seed }/pick`, { id: chosen } );
			setDetail( await getJson<StudioDetail>( `/api/studio/${ detail.record.seed }` ) );
			setView( 4 );
		} catch ( e ) {
			setError( ( e as Error ).message );
		}
	};
	const picked = chosen ?? detail?.record.picked ?? null;

	return (
		<Workspace
			site={ slug }
			siteName={ siteName }
			runs={ runs }
			seed={ seed }
			lines={ lines }
			onDownload={ detail ? () => void download( `/api/studio/${ detail.record.seed }/export`, `${ slug }-designs-${ detail.record.seed }.zip` ) : undefined }
			rail={ <Rail step={ step } reachable={ auto } onPick={ ( n ) => ( n === 1 ? go( slug ) : setView( n ) ) } /> }
			panel={
				<>
					{ error && <div className="mb-4"><Alert>{ error }</Alert></div> }
					{ detail && step === 2 && <StepDraw detail={ detail } /> }
					{ detail && step === 3 && <ChoosePanel detail={ detail } chosen={ chosen } setChosen={ setChosen } focus={ focus } setFocus={ setFocus } onContinue={ () => void continueToBuild() } /> }
					{ detail && step === 4 && picked && <ProposePanel detail={ detail } chosen={ picked } onBack={ () => setView( 3 ) } /> }
					{ detail && step === 5 && <BuildPanel detail={ detail } onBack={ () => setView( 4 ) } /> }
					{ detail && step === 6 && <ReviewPanel detail={ detail } preview={ preview } onBack={ () => setView( 5 ) } /> }
					{ detail && step === 7 && <ExportPanel detail={ detail } onBack={ () => setView( 6 ) } /> }
				</>
			}
			canvas={
				<>
					{ ! detail && ! error && <p className="text-stone-500">Loading…</p> }
					{ detail && step === 2 && <ChooseCanvas detail={ detail } chosen={ null } focus={ null } setFocus={ () => undefined } /> }
					{ detail && step === 3 && <ChooseCanvas detail={ detail } chosen={ chosen } focus={ focus } setFocus={ setFocus } onChoose={ ( id ) => setChosen( chosen === id ? null : id ) } /> }
					{ detail && step === 4 && picked && <ProposeCanvas detail={ detail } chosen={ picked } /> }
					{ detail && step === 5 && picked && <ProposeCanvas detail={ detail } chosen={ picked } /> }
					{ detail && step === 6 && <SiteCanvas detail={ detail } preview={ preview } /> }
					{ detail && step === 7 && <SiteCanvas detail={ detail } preview={ preview } idle="The site shows here while it runs in Cove (step 6). You don't need it running to export." /> }
				</>
			}
		/>
	);
}

/** Where this site lives on disk, for when you want to open it yourself. */
function SiteFolder( { site }: { site: SiteDetail } ) {
	return (
		<details className="mt-8 text-xs text-stone-500">
			<summary className="cursor-pointer hover:text-ink">This site's folder</summary>
			<p className="mt-2 font-mono break-all">{ site.dir }</p>
			<p className="mt-1">
				<code className="font-mono">theme/</code> is the WordPress theme (blockstudio-theme { site.themeVersion }), <code className="font-mono">designs/</code> holds what Claude draws.
			</p>
		</details>
	);
}
