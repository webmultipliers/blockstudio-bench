/**
 * Demo mode (`npm run build:demo`): the real UI with the Bench server
 * played by a script in the page, for showing the flow where Bench cannot
 * run (a shared link). The designs are real output of the theme's studio
 * tools, drawn by a stand-in agent; nothing here calls Claude.
 */
import record from '../../demo/designs/studio.json';
import type { Candidate, ProjectReport, SessionSummary, StudioDetail, StudioRecord } from '../shared/types';

export const DEMO = import.meta.env.MODE === 'demo';

const SEED = 7301;
const DIR = '/tmp/design-studio-7301';
const TARGET = '~/Sites/blockstudio-theme';
const full = record as unknown as StudioRecord;

interface State {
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
const state: State = { rolled: false, title: 'Quayside Joinery', drawn: new Set(), measured: new Set(), judged: false, revised: false, t3Fixed: false, picked: null, chat: {}, modified: new Date().toISOString() };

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
const step = ( text: string, command?: string ) => {
	emit( 'step', { seed: SEED, step: text, command } );
	log( `▸ ${ text }` );
};
const done = () => {
	emit( 'job', { seed: SEED, running: false } );
	emit( 'sessions', { seed: SEED } );
};
let running = '';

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
		target: TARGET,
		title: state.title,
	};
}

function summary(): SessionSummary {
	return { seed: SEED, dir: DIR, source: 'studio', modified: state.modified, isolation: 'process', candidates: 5, measured: state.measured.size > 0, judged: state.judged, picked: state.picked, lock: null, title: state.title };
}

const report: ProjectReport = {
	target: TARGET,
	themeVersion: '0.11.1',
	contract: { commit: '7d5c518', accepts: '>= 0.11.0 < 0.12.0' },
	checks: [],
	ready: true,
	agent: { kind: 'claude', display: 'claude -p' },
	running: {},
};

async function runStudio() {
	running = 'Run';
	step( 'Setting up four random starting points', 'composer design -- --roll' );
	await wait( 1200 );
	state.rolled = true;
	emit( 'sessions', { seed: SEED } );
	step( 'Claude is drawing 5 designs at once', 'claude -p "Read PROMPT.md and do what it says."' );
	for ( const id of [ 't2', 'control', 't1', 't4', 't3' ] ) {
		await wait( 1300 );
		state.drawn.add( id );
		log( `${ id }: done` );
		emit( 'sessions', { seed: SEED } );
	}
	step( 'Taking screenshots and checking each design', 'npm run studio -- render' );
	for ( const id of [ 't1', 't2', 't3', 't4', 'control' ] ) {
		await wait( 700 );
		state.measured.add( id );
		emit( 'sessions', { seed: SEED } );
	}
	log( 't3: thumb.html scrolls sideways at phone width' );
	step( 'A critic is comparing the designs', 'claude -p "Read PROMPT.md…" (in critic/)' );
	await wait( 2500 );
	state.judged = true;
	step( 'Polishing the best two (round 1 of 1)', 'claude -p "Read REFINE.md and do what it says."' );
	await wait( 2500 );
	log( 'Done. Critic picked t1 and t2.' );
	running = '';
	done();
}

async function revise( id: string, message: string ) {
	running = 'Change';
	( state.chat[ id ] ??= [] ).push( { role: 'you', text: message, at: new Date().toISOString() } );
	step( `Claude is changing design ${ id.slice( 1 ) }`, `claude -p "…the owner's change…" (in ${ id }/)` );
	await wait( 3500 );
	const answer =
		id === 't1'
			? 'I moved the page to a warm brick red ground with cream type, and kept the layout and the button.'
			: 'In the real app Claude redraws this design. In this demo only Design 1 has a recorded change, so this one stays as it was.';
	if ( id === 't1' ) {
		state.revised = true;
	}
	state.chat[ id ]!.push( { role: 'claude', text: answer, at: new Date().toISOString() } );
	running = '';
	done();
}

async function retry() {
	running = 'Retry';
	step( 'Claude is drawing design 3', 'claude -p "Read PROMPT.md and do what it says."' );
	await wait( 2500 );
	step( 'Taking screenshots and checking each design', 'npm run studio -- render' );
	await wait( 1500 );
	state.t3Fixed = true;
	running = '';
	done();
}

const json = ( data: unknown, status = 200 ) => new Response( JSON.stringify( data ), { status, headers: { 'Content-Type': 'application/json' } } );

async function api( url: string, init?: RequestInit ): Promise<Response> {
	const path = url.replace( /\?.*$/, '' );
	const body = init?.body ? ( JSON.parse( String( init.body ) ) as Record<string, unknown> ) : {};
	if ( path === '/api/project' ) {
		return json( { ...report, running: running ? { [ SEED ]: running } : {} } );
	}
	if ( path === '/api/studio/sessions' ) {
		return json( state.rolled ? [ summary() ] : [] );
	}
	if ( path === '/api/studio/roll' ) {
		if ( running || state.rolled ) {
			return json( { error: 'This demo has one run. Reload the page to start again.' }, 409 );
		}
		const first = String( body.brief ?? '' ).split( '\n' ).find( ( l ) => l.trim() );
		state.title = first ? first.replace( /^#+\s*/, '' ).slice( 0, 60 ) : state.title;
		void runStudio();
		await wait( 300 );
		return json( { seed: SEED, dir: DIR }, 201 );
	}
	if ( path === `/api/studio/${ SEED }` ) {
		return state.rolled ? json( detail() ) : json( { error: 'Not started' }, 404 );
	}
	if ( path === `/api/studio/${ SEED }/revise` ) {
		void revise( String( body.id ), String( body.message ?? '' ) );
		return json( { started: true }, 202 );
	}
	if ( path === `/api/studio/${ SEED }/retry` ) {
		void retry();
		return json( { started: true }, 202 );
	}
	if ( path === `/api/studio/${ SEED }/more` ) {
		return json( { error: 'Drawing four more works in the real app; this demo has one round.' }, 400 );
	}
	if ( path === `/api/studio/${ SEED }/pick` ) {
		state.picked = String( body.id );
		return json( { picked: state.picked } );
	}
	if ( path === '/api/open-editor' ) {
		return json( { error: 'In the real app this opens the theme in VS Code.' }, 400 );
	}
	if ( path === '/api/studio/run' ) {
		return json( { error: 'Not in the demo.' }, 400 );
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
