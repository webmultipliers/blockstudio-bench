/**
 * Demo mode (`npm run build:demo`): the real UI with the Bench server
 * played by a script in the page, for showing the flow where Bench cannot
 * run (a shared link). The designs are real output of the theme's studio
 * tools, drawn by a stand-in agent; nothing here calls Claude.
 */
import record from '../../demo/designs/studio.json';
import type { Candidate, ProjectReport, SessionSummary, SiteDetail, SiteSummary, StudioDetail, StudioRecord } from '../shared/types';

export const DEMO = import.meta.env.MODE === 'demo';

const SEED = 7301;
const WORKSPACE = '~/Sites';
let SLUG = 'quayside-joinery';
const siteDir = () => `${ WORKSPACE }/${ SLUG }`;
const dirOf = () => `${ siteDir() }/designs/design-studio-${ SEED }`;
const full = record as unknown as StudioRecord;

interface State {
	site: string | null;
	setupAt: number;
	rolled: boolean;
	title: string;
	drawn: Set<string>;
	measured: Set<string>;
	judged: boolean;
	revised: boolean;
	t3Fixed: boolean;
	picked: string | null;
	chat: StudioDetail[ 'chat' ];
	modified: string;
}
const state: State = { site: null, setupAt: 0, rolled: false, title: 'Quayside Joinery', drawn: new Set(), measured: new Set(), judged: false, revised: false, t3Fixed: false, picked: null, chat: {}, modified: new Date().toISOString() };

type Listener = ( data: string ) => void;
const listeners = new Set<Listener>();
const emit = ( type: string, data: unknown ) => {
	state.modified = new Date().toISOString();
	for ( const l of listeners ) {
		l( JSON.stringify( { type, data } ) );
	}
};
const wait = ( ms: number ) => new Promise( ( r ) => setTimeout( r, ms ) );
const log = ( line: string ) => emit( 'log', `[${ SEED }] ${ line }` );
const done = () => emit( 'sessions', { seed: SEED } );

function candidates(): Candidate[] {
	return full.candidates.map( ( c ) => {
		const out: Candidate = { id: c.id, round: c.round, control: c.control, roll: c.roll };
		if ( state.drawn.has( c.id ) ) {
			Object.assign( out, { idea: c.idea, kept: c.kept, broke: c.broke, fonts: c.fonts } );
		}
		if ( state.measured.has( c.id ) ) {
			out.measured = c.id === 't3' && state.t3Fixed ? { result: 'pass', why: [] } : c.measured;
		}
		if ( state.judged && c.verdict ) {
			Object.assign( out, { group: c.group, verdict: c.verdict, reason: c.reason } );
		}
		if ( c.id === 't1' && state.revised ) {
			out.idea = 'The promise in huge type on a warm brick ground';
		}
		return out;
	} );
}

function detail(): StudioDetail {
	const rec: StudioRecord = { ...full, candidates: candidates(), picked: state.picked, critic: state.judged ? full.critic : undefined };
	return {
		summary: summary(),
		record: rec,
		files: full.candidates.map( ( c ) => ( { id: c.id, images: state.measured.has( c.id ) ? { desktop: `${ c.id }/desktop.png` } : {}, thumb: state.drawn.has( c.id ), thumbDark: false } ) ),
		verdict: null,
		commands: [],
		chat: state.chat,
		target: `${ siteDir() }/theme`,
		site: { slug: SLUG, name: state.site ?? '', dir: siteDir() },
		title: state.title,
	};
}

function summary(): SessionSummary {
	return { seed: SEED, dir: dirOf(), source: 'studio', modified: state.modified, isolation: 'prompt-only', candidates: 5, measured: state.measured.size > 0, judged: state.judged, picked: state.picked, lock: null, title: state.title, site: SLUG };
}

const SETUP = [ 'Finding the newest theme version', 'Downloading blockstudio-theme v0.11.3', 'Making it the site\'s theme', 'Installing the theme\'s PHP tools (Composer)', 'Installing the screenshot tools (npm)', 'Installing the browser that takes screenshots', 'Saving a first version with git' ];
const IDS = [ 'download', 'name', 'composer', 'npm', 'browser', 'git' ];

function siteSummary(): SiteSummary {
	const ready = state.setupAt >= SETUP.length;
	return {
		name: state.site ?? '',
		slug: SLUG,
		dir: siteDir(),
		theme: `${ siteDir() }/theme`,
		designs: `${ siteDir() }/designs`,
		created: new Date().toISOString(),
		themeTag: state.setupAt > 0 ? 'v0.11.3' : null,
		setup: { state: ready ? 'ready' : 'running', step: ready ? 'Ready' : SETUP[ state.setupAt ]!, done: IDS.slice( 0, Math.max( 0, state.setupAt - 1 ) ) },
		runs: state.rolled ? 1 : 0,
		running: false,
	};
}

function siteDetail(): SiteDetail {
	const ready = state.setupAt >= SETUP.length;
	return { ...siteSummary(), themeVersion: ready ? '0.11.3' : null, checks: [], ready, sessions: state.rolled ? [ summary() ] : [] };
}

async function setUp() {
	for ( let i = 0; i < SETUP.length; i++ ) {
		emit( 'log', `[${ SLUG }] ▸ ${ SETUP[ i ] }` );
		await wait( i === 0 ? 600 : 900 );
		state.setupAt = i + 1;
		emit( 'site', { slug: SLUG } );
	}
	emit( 'log', `[${ SLUG }] ▸ Ready` );
	// Stands in for the chat: after a while, "Claude" has the brief and rolls the run.
	await wait( 12000 );
	state.title = state.site ?? state.title;
	emit( 'log', `Demo: playing back what Claude does after you answer its questions in the chat.` );
	emit( 'log', `[${ SLUG }] composer design -- --roll --brief=designs/brief-${ SEED }.md --seed=${ SEED } --studio=${ dirOf() }` );
	state.rolled = true;
	emit( 'sessions', { seed: SEED } );
	void runStudio();
}

const report: ProjectReport = {
	workspace: WORKSPACE,
	contract: { commit: '7d5c518', accepts: '>= 0.11.0 < 0.12.0' },
	checks: [],
	ready: true,
	agent: { kind: 'claude', display: 'claude -p' },
	running: {},
};

async function runStudio() {
	await wait( 2500 );
	for ( const id of [ 't2', 'control', 't1', 't4', 't3' ] ) {
		await wait( 1300 );
		state.drawn.add( id );
		log( `${ id }: done` );
		emit( 'sessions', { seed: SEED } );
	}
	for ( const id of [ 't1', 't2', 't3', 't4', 'control' ] ) {
		await wait( 700 );
		state.measured.add( id );
		emit( 'sessions', { seed: SEED } );
	}
	log( 't3: thumb.html scrolls sideways at phone width' );
	await wait( 2500 );
	state.judged = true;
	log( 'Critic picked t1 and t2.' );
	done();
}

const json = ( data: unknown, status = 200 ) => new Response( JSON.stringify( data ), { status, headers: { 'Content-Type': 'application/json' } } );

async function api( url: string, init?: RequestInit ): Promise<Response> {
	const path = url.replace( /\?.*$/, '' );
	const body = init?.body ? ( JSON.parse( String( init.body ) ) as Record<string, unknown> ) : {};
	if ( path === '/api/project' ) {
		return json( report );
	}
	if ( path === '/api/sites' && init?.method === 'POST' ) {
		if ( state.site ) {
			return json( { error: 'This demo makes one site. Reload the page to start again.' }, 409 );
		}
		state.site = String( body.name ?? '' ).trim() || 'Quayside Joinery';
		SLUG = state.site.toLowerCase().replace( /[^a-z0-9]+/g, '-' ).replace( /^-+|-+$/g, '' ) || 'site';
		if ( ! /^[a-z]/.test( SLUG ) ) {
			SLUG = `site-${ SLUG }`;
		}
		void setUp();
		return json( { slug: SLUG }, 201 );
	}
	if ( path === '/api/sites' ) {
		return json( state.site ? [ siteSummary() ] : [] );
	}
	if ( path === `/api/sites/${ SLUG }` && state.site ) {
		return json( siteDetail() );
	}
	if ( path === '/api/studio/sessions' ) {
		return json( state.rolled ? [ summary() ] : [] );
	}
	if ( path === '/api/studio/roll' ) {
		if ( state.rolled ) {
			return json( { error: 'This demo has one run. Reload the page to start again.' }, 409 );
		}
		state.title = state.site ?? state.title;
		emit( 'log', `[${ SLUG }] composer design -- --roll --seed=${ SEED } --studio=${ dirOf() }` );
		await wait( 900 );
		state.rolled = true;
		void runStudio();
		return json( { seed: SEED, dir: dirOf() }, 201 );
	}
	if ( path === `/api/studio/${ SEED }` ) {
		return state.rolled ? json( detail() ) : json( { error: 'Not started' }, 404 );
	}
	if ( path === `/api/studio/${ SEED }/round` ) {
		return json( { error: 'Four more works in the real app; this demo has one round.' }, 400 );
	}
	if ( path === `/api/studio/${ SEED }/pick` ) {
		state.picked = String( body.id );
		return json( { picked: state.picked } );
	}
	return json( { error: 'Not in the demo.' }, 404 );
}

/** Pictures and pages are files shipped beside the demo page. */
export const demoImage = ( rel: string ) => {
	const id = rel.split( '/' )[ 0 ];
	return `designs/${ id === 't1' && state.revised ? 't1-revised' : id }.png`;
};
export const demoPage = ( id: string ) => `designs/${ id === 't1' && state.revised ? 't1-revised' : id === 't3' && state.t3Fixed ? 't3-fixed' : id }.html`;

class FakeEventSource {
	onmessage: ( ( event: { data: string } ) => void ) | null = null;
	private listener: Listener = ( data ) => this.onmessage?.( { data } );
	constructor() {
		listeners.add( this.listener );
	}
	close() {
		listeners.delete( this.listener );
	}
}

export function installDemo() {
	const meta = document.querySelector<HTMLMetaElement>( 'meta[name="bench-token"]' );
	if ( meta ) {
		meta.content = 'demo';
	}
	const real = window.fetch.bind( window );
	window.fetch = ( input: RequestInfo | URL, init?: RequestInit ) => {
		const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
		return url.startsWith( '/api/' ) ? api( url, init ) : real( input, init );
	};
	( window as unknown as { EventSource: unknown } ).EventSource = FakeEventSource;
	history.replaceState( null, '', location.pathname + location.search );
}
