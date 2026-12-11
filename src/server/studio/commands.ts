/**
 * The design studio: where first screens are drawn before anything about a
 * site is decided, by agents told nothing about how its theme is built.
 *
 * None of it touches the site until the pick, which writes two files in
 * the site's design/ folder (`pick.json`, `lineage.json`) and nothing else.
 * `studio design` reads them there; the theme never sees them.
 *
 *   roll   a run folder with a roll per candidate, the control and the critic
 *   refs   the owner's files and open-collection objects, rights checked, dealt out
 *   more   a second round of four, once
 *   pick   the owner's choice, recorded in the site's design/ folder
 *   render (render.ts) screenshots, measurements, the contact sheet
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Candidate, Roll } from '../../shared/types.js';
import { DESIGNER_BRIEF } from './brief.js';
import { studioPrompt, type Role } from './prompts.js';
import { boardWarnings, deal, fetchUrl, ownerProblems, REF_ATTRIBUTES, REF_SOURCES, refFromRecord, refProblems, str, type Fetcher } from './refs.js';
import { roll } from './roll.js';

export class StudioError extends Error {}

type Json = Record<string, unknown>;
const isObject = ( v: unknown ): v is Json => typeof v === 'object' && v !== null && ! Array.isArray( v );

export const MADE_BY = 'blockstudio-bench';

export function readJson<T = unknown>( file: string ): T {
	try {
		return JSON.parse( fs.readFileSync( file, 'utf8' ) ) as T;
	} catch {
		throw new StudioError( `Could not read ${ file } as JSON.` );
	}
}

export const writeJson = ( file: string, data: unknown ) => fs.writeFileSync( file, JSON.stringify( data, null, '\t' ) + '\n' );

/** How a person or agent runs these commands on this machine; printed in the steps. */
export interface StudioEnv {
	/** e.g. `node "/Users/me/Sites/blockstudio-bench/dist/bin/studio.js"` */
	command: string;
	/** The command that starts a headless agent in a folder, or ''. */
	designAgent: string;
	version: string;
}

export function defaultEnv( command: string, version: string ): StudioEnv {
	return { command, designAgent: ( process.env.DESIGN_AGENT ?? '' ).trim(), version };
}

/** A folder holding a theme: an agent started under it is given the theme's AGENTS.md before it draws. */
function themeAbove( dir: string ): string | null {
	let at = dir;
	for ( ;; ) {
		if ( fs.existsSync( path.join( at, 'AGENTS.md' ) ) && fs.existsSync( path.join( at, 'style.css' ) ) ) {
			return at;
		}
		const up = path.dirname( at );
		if ( up === at ) {
			return null;
		}
		at = up;
	}
}

/** Design skills an agent loads on its own when asked to draw a page. A designer that has one draws that skill's taste, not this site. */
export const DESIGN_SKILLS = [ 'impeccable', 'design-taste-frontend', 'taste-skill', 'frontend-design' ];

/** A design skill installed in a folder above the run, where an agent drawing in the run would find it. */
export function designSkillAbove( dir: string ): string | null {
	let at = dir;
	for ( ;; ) {
		// The user's own folder is theirs: a skill they installed for every project is not Bench's to refuse.
		if ( at === os.homedir() ) {
			return null;
		}
		for ( const home of [ '.claude', '.agents' ] ) {
			const found = DESIGN_SKILLS.map( ( name ) => path.join( at, home, 'skills', name ) ).find( ( one ) => fs.existsSync( one ) );
			if ( found ) {
				return found;
			}
			// A skill's installer can leave agents of its own beside it (Impeccable's `impeccable-*.md`), which a session can start just as well.
			const agents = path.join( at, home, 'agents' );
			const agent = fs.existsSync( agents ) ? fs.readdirSync( agents ).find( ( file ) => DESIGN_SKILLS.some( ( name ) => file.startsWith( `${ name }-` ) || file === `${ name }.md` ) ) : undefined;
			if ( agent ) {
				return path.join( agents, agent );
			}
		}
		const up = path.dirname( at );
		if ( up === at ) {
			return null;
		}
		at = up;
	}
}

function refuseDesignSkill( studio: string ): void {
	const skill = designSkillAbove( studio );
	if ( skill ) {
		throw new StudioError( `A design skill is installed at ${ skill }. A designer started in this run would load it and draw its taste, not this site. Delete it, then run this again; the playbook's review step (step 9) puts the skill back when the site is built.` );
	}
}

function folder( studio: string, id: string, role: Role, r?: Roll ): void {
	const dir = path.join( studio, id );
	fs.mkdirSync( dir, { recursive: true } );
	fs.writeFileSync( path.join( dir, 'PROMPT.md' ), studioPrompt( role ) );
	fs.copyFileSync( path.join( studio, 'site.md' ), path.join( dir, 'site.md' ) );
	fs.copyFileSync( path.join( studio, 'brief.md' ), path.join( dir, 'brief.md' ) );
	if ( r ) {
		writeJson( path.join( dir, 'roll.json' ), r );
	}
}

/** How to start each process, printed for whoever runs the studio. */
function lines( env: StudioEnv, studio: string, ids: string[] ): string {
	return ids
		.map( ( id ) => {
			const dir = path.join( studio, id );
			return env.designAgent
				? `  ( cd '${ dir.replace( /'/g, "'\\''" ) }' && ${ env.designAgent } "Read PROMPT.md and do what it says." )\n`
				: `  ${ dir }: a fresh agent told only "Read PROMPT.md in ${ dir } and do what it says. Read nothing else."\n`;
		} )
		.join( '' );
}

export function readRun( studio: string ): Json & { seed: number; candidates: Candidate[] } {
	const file = path.join( studio, 'studio.json' );
	if ( ! studio || ! fs.existsSync( file ) ) {
		throw new StudioError( `No studio.json in ${ studio || '(no folder given)' }. Give the run folder \`roll\` made: --studio=DIR.` );
	}
	const run = readJson<Json>( file );
	if ( ! Number.isInteger( run.seed ) || ! Array.isArray( run.candidates ) || ! run.candidates.length ) {
		throw new StudioError( `${ file } holds no seed or no candidates. Start again with roll.` );
	}
	return run as Json & { seed: number; candidates: Candidate[] };
}

export interface RollArgs {
	brief: string;
	studio: string;
	seed?: number;
}

/** Start a run. Returns the steps, which the agent keeps as STEPS.md. */
export function rollStudio( args: RollArgs, env: StudioEnv ): { studio: string; seed: number; steps: string } {
	if ( ! args.brief || ! fs.existsSync( args.brief ) ) {
		throw new StudioError( `Usage: roll --brief=FILE --studio=DIR [--seed=N]. FILE is the site's brief as the owner gave it, with the real name, headline and facts.` );
	}
	const seed = args.seed ?? 1 + Math.floor( Math.random() * 999_999 );
	if ( ! Number.isInteger( seed ) || seed < 1 || seed > 999_999_999 ) {
		throw new StudioError( 'Seed must be a whole number from 1 to 999999999.' );
	}
	fs.mkdirSync( args.studio || path.join( os.tmpdir(), `design-studio-${ seed }` ), { recursive: true } );
	const studio = fs.realpathSync( args.studio || path.join( os.tmpdir(), `design-studio-${ seed }` ) );
	const theme = themeAbove( studio );
	if ( theme ) {
		throw new StudioError( `The run folder ${ studio } is inside the theme at ${ theme }. An agent started there is given AGENTS.md before it draws anything; choose a folder outside the theme.` );
	}
	refuseDesignSkill( studio );
	if ( fs.existsSync( path.join( studio, 'studio.json' ) ) ) {
		throw new StudioError( `${ studio } already holds a run. \`more --studio=${ studio }\` adds a round to it; another folder starts a new one.` );
	}

	fs.copyFileSync( args.brief, path.join( studio, 'site.md' ) );
	fs.writeFileSync( path.join( studio, 'brief.md' ), DESIGNER_BRIEF );
	fs.writeFileSync( path.join( studio, 'refs.json' ), '[]\n' );
	fs.mkdirSync( path.join( studio, 'owner' ), { recursive: true } );
	fs.writeFileSync( path.join( studio, 'owner', 'owner.json' ), '[]\n' );
	const isolation = env.designAgent ? 'process' : 'prompt-only';
	const candidates: Candidate[] = roll( seed ).map( ( r, i ) => {
		const id = `t${ i + 1 }`;
		folder( studio, id, 'designer', r );
		return { id, round: 1, control: false, roll: r };
	} );
	folder( studio, 'control', 'control' );
	folder( studio, 'critic', 'critic' );
	candidates.push( { id: 'control', round: 1, control: true } );
	writeJson( path.join( studio, 'studio.json' ), {
		made_by: `${ MADE_BY } ${ env.version }`,
		seed,
		isolation,
		references: { asked: 0, loaded: 0 },
		candidates,
		picked: null,
	} );

	const c = env.command;
	const steps =
		`Studio: ${ studio } (seed ${ seed }, isolation: ${ isolation })\n\n` +
		"1. References, before anyone draws. Never a website: no page is screenshotted, a competitor's least of all.\n" +
		`   First the owner's own material: photographs of the place, the work, the tools, the materials, the signs and the paperwork, in ${ studio }/owner/ and described in ${ studio }/owner/owner.json as\n` +
		'   [ { "file": "bench.jpg", "what": "...", "photographer": "...", "basis": "owner|employee|licence|assignment", "document": "the licence, for licence or assignment", "people": false } ]\n' +
		`   Then up to ten objects from open collections (${ Object.keys( REF_SOURCES ).join( ', ' ) }), found by searching them with words from the brief (its materials, objects, place, era, process) and chosen from well down the results, in ${ studio }/refs.json as\n` +
		`   [ { "id": "r1", "source": "cleveland", "object": "1978.6", "attribute": "${ REF_ATTRIBUTES.join( '|' ) }", "reason": "the one thing it gives, and why", "query": "the search", "rank": 43 } ]\n` +
		`   then: ${ c } refs --studio=${ studio }\n` +
		`   It reads each object's own rights field, refuses anything not CC0, public domain or CC BY, records every source in ${ studio }/lineage.json, hands each designer the owner's files and a different two objects, and the critic all of them.\n\n` +
		`2. Draw. One process per folder, none seeing another:\n${ lines( env, studio, [ 't1', 't2', 't3', 't4', 'control' ] ) }\n` +
		`3. Measure: ${ c } render --studio=${ studio }\n   It cuts what fails contrast, scrolls sideways on a phone or hides the action, writes ${ studio }/contact-sheet.png for the owner and the pairs the critic sees.\n\n` +
		`4. Judge:\n${ lines( env, studio, [ 'critic' ] ) }   then \`${ c } render --studio=${ studio }\` again to put the verdicts on the contact sheet. A candidate the critic sends to \`refine\` goes back to its designer (step 5) and then to the critic once more.\n\n` +
		'5. Refine each survivor, and each candidate sent to refine, in its own folder (render writes REFINE.md there), at most two rounds, rendering after each.\n' +
		( isolation === 'prompt-only'
			? '\nDESIGN_AGENT is not set, so the designers are kept apart by instruction only and the record says so. Set it to the command that starts a headless agent here (with the flags that let it write files without asking) for a blind run.\n'
			: '' );
	return { studio, seed, steps };
}

/** A second round of four, once. */
export function moreStudio( studio: string, env: StudioEnv ): { ids: string[]; steps: string } {
	const run = readRun( studio );
	refuseDesignSkill( studio );
	const drawn = run.candidates.filter( ( c ) => ! c.control );
	if ( drawn.some( ( c ) => c.round > 1 ) ) {
		throw new StudioError( 'This run has had its second round. Two rounds that give fewer than two designs worth choosing is a result: tell the owner, with the contact sheet.' );
	}
	const ids: string[] = [];
	roll( run.seed + 1 ).forEach( ( r, i ) => {
		const id = `t${ drawn.length + i + 1 }`;
		folder( studio, id, 'designer', r );
		run.candidates.push( { id, round: 2, control: false, roll: r } );
		ids.push( id );
	} );
	writeJson( path.join( studio, 'studio.json' ), run );
	return { ids, steps: `Second round, four more. Hand them references first: ${ env.command } refs --studio=${ studio }\n${ lines( env, studio, ids ) }Then render and judge again.\n` };
}

/** The owner's files and the collection objects, each checked, fetched and dealt out. */
export async function gatherRefs( studio: string, fetcher: Fetcher = fetchUrl, now = () => new Date() ): Promise<{ report: string; owner: number; accepted: number; refused: { id: string; why: string[] }[]; warnings: string[] }> {
	const run = readRun( studio );
	const lineageFile = path.join( studio, 'lineage.json' );
	const kept: Record<string, Json> = {};
	if ( fs.existsSync( lineageFile ) ) {
		const old = readJson<Json>( lineageFile );
		for ( const entry of Array.isArray( old.entries ) ? old.entries : [] ) {
			if ( isObject( entry ) && str( entry, 'id' ) ) {
				kept[ str( entry, 'id' ) ] = entry;
			}
		}
	}

	// The owner's own material first.
	const refused: { id: string; file?: string; why: string[] }[] = [];
	const owner: Json[] = [];
	const ownerDir = path.join( studio, 'owner' );
	const ownerFile = path.join( ownerDir, 'owner.json' );
	const ownerIn = fs.existsSync( ownerFile ) ? readJson<unknown[]>( ownerFile ) : [];
	( Array.isArray( ownerIn ) ? ownerIn : [] ).filter( isObject ).forEach( ( item, i ) => {
		const id = `own-${ String( i + 1 ).padStart( 3, '0' ) }`;
		const problems = ownerProblems( item, ownerDir );
		if ( problems.length ) {
			refused.push( { id, file: str( item, 'file' ), why: problems } );
			return;
		}
		const entry: Json = {
			id,
			kind: 'owner',
			file: `owner/${ str( item, 'file' ) }`,
			what: str( item, 'what' ),
			photographer: str( item, 'photographer' ),
			basis: str( item, 'basis' ),
			document: str( item, 'document' ),
			people: item.people === true,
			releases: Array.isArray( item.releases ) ? item.releases : [],
			redacted: item.redacted === true,
			ships: false,
		};
		owner.push( Object.fromEntries( Object.entries( entry ).filter( ( [ , v ] ) => v !== '' && ! ( Array.isArray( v ) && ! v.length ) ) ) );
	} );

	// Then the collections, each object fetched from its record by id.
	const listIn = readJson<unknown[]>( path.join( studio, 'refs.json' ) );
	const list = ( Array.isArray( listIn ) ? listIn : [] ).filter( isObject );
	const refs: Json[] = [];
	fs.mkdirSync( path.join( studio, 'refs' ), { recursive: true } );
	for ( const [ i, ref ] of list.entries() ) {
		const id = /^r\d+$/.test( str( ref, 'id' ) ) ? str( ref, 'id' ) : `r${ i + 1 }`;
		const problems = refProblems( ref );
		if ( problems.length ) {
			refused.push( { id, why: problems } );
			continue;
		}
		const source = str( ref, 'source' );
		const object = str( ref, 'object' );
		const file = `refs/${ id }.jpg`;
		let entry = kept[ id ] ?? {};
		if ( str( entry, 'source' ) !== source || str( entry, 'object_id' ) !== object || ! fs.existsSync( path.join( studio, file ) ) ) {
			const known = REF_SOURCES[ source ]!;
			const body = await fetcher( known.record.replace( '%s', encodeURIComponent( object ) ) );
			let record: unknown = null;
			try {
				record = body ? JSON.parse( body.toString( 'utf8' ) ) : null;
			} catch {
				record = null;
			}
			if ( ! isObject( record ) ) {
				refused.push( { id, why: [ `the record for ${ source } ${ object } could not be read` ] } );
				continue;
			}
			const found = refFromRecord( source, object, record );
			if ( found.problem ) {
				refused.push( { id, why: [ found.problem ] } );
				continue;
			}
			const image = await fetcher( found.image );
			if ( ! image || image[ 0 ] !== 0xff || image[ 1 ] !== 0xd8 || image[ 2 ] !== 0xff ) {
				refused.push( { id, why: [ 'its image could not be fetched' ] } );
				continue;
			}
			fs.writeFileSync( path.join( studio, file ), image );
			entry = {
				id,
				kind: 'reference',
				source_type: 'collection',
				source,
				source_name: known.name,
				object_id: object,
				source_url: found.page,
				image_url: found.image,
				title: found.title,
				creator: found.creator,
				date: found.date,
				rights_raw: found.rights_raw,
				licence: found.licence,
				licence_url: found.licence_url,
				fetched_at: now().toISOString().replace( /\.\d+Z$/, 'Z' ),
				file,
				ships: false,
			};
		}
		refs.push( { ...entry, query: str( ref, 'query' ), rank: ref.rank, attribute_contributed: str( ref, 'attribute' ), reason: str( ref, 'reason' ) } );
	}

	// Hand out: every designer the owner's files and a different two objects; the critic everything.
	const designers = run.candidates.filter( ( c ) => ! c.control ).map( ( c ) => c.id );
	const byId: Record<string, Json> = Object.fromEntries( [ ...refs, ...owner ].map( ( e ) => [ str( e, 'id' ), e ] ) );
	const dealt = deal( refs.map( ( r ) => str( r, 'id' ) ), designers );
	const given: Record<string, string[]> = {};
	for ( const id of [ ...designers, 'critic' ] ) {
		const ids = id === 'critic' ? Object.keys( byId ) : [ ...owner.map( ( o ) => str( o, 'id' ) ), ...( dealt[ id ] ?? [] ) ];
		const dir = path.join( studio, id, 'refs' );
		fs.rmSync( dir, { recursive: true, force: true } );
		fs.mkdirSync( dir, { recursive: true } );
		const out = ids.map( ( refId ) => {
			const e = byId[ refId ]!;
			fs.copyFileSync( path.join( studio, str( e, 'file' ) ), path.join( dir, path.basename( str( e, 'file' ) ) ) );
			const isOwner = str( e, 'kind' ) === 'owner';
			const item: Json = {
				id: refId,
				file: `refs/${ path.basename( str( e, 'file' ) ) }`,
				what: isOwner ? str( e, 'what' ) : [ str( e, 'title' ), str( e, 'creator' ), str( e, 'date' ) ].filter( Boolean ).join( ', ' ),
				from: isOwner ? 'the business itself' : str( e, 'source_name' ),
				attribute: str( e, 'attribute_contributed' ),
				reason: str( e, 'reason' ),
			};
			return Object.fromEntries( Object.entries( item ).filter( ( [ , v ] ) => v !== '' ) );
		} );
		writeJson( path.join( studio, id, 'refs.json' ), out );
		given[ id ] = ids;
	}

	const warnings = boardWarnings( refs );
	if ( ! owner.length ) {
		warnings.push( "Nothing from the owner. The business's own photographs, objects, signs and paperwork come first: ask for them, and put them in owner/ with owner/owner.json." );
	}
	const entries = [ ...owner, ...refs, ...Object.values( kept ).filter( ( e ) => ! [ 'owner', 'reference' ].includes( str( e, 'kind' ) ) ) ];
	writeJson( lineageFile, { entries } );
	for ( const c of run.candidates as ( Candidate & { dealt?: string[] } )[] ) {
		if ( given[ c.id ] ) {
			c.dealt = given[ c.id ];
		}
	}
	run.references = { asked: list.length, loaded: owner.length + refs.length, owner: owner.length, accepted: refs.length, refused, warnings };
	writeJson( path.join( studio, 'studio.json' ), run );

	const report = [
		`${ owner.length } of the owner's files and ${ refs.length } collection references accepted. Each designer has the owner's files and a different two references; the critic has all of them.`,
		...refused.map( ( one ) => `  refused ${ one.id }: ${ one.why.join( '; ' ) }` ),
		...warnings.map( ( w ) => `  ${ w }` ),
	].join( '\n' );
	return { report, owner: owner.length, accepted: refs.length, refused, warnings };
}

/** What `pick` writes as the site's design/pick.json (CONTRACT.md, "The pick"). */
export interface Handoff {
	seed: number;
	picked: string;
	made_by: string;
	picked_at: string;
}

export function handoff( run: { seed: number; made_by?: string }, id: string, at: Date ): Handoff {
	return { seed: run.seed, picked: id, made_by: run.made_by ?? MADE_BY, picked_at: at.toISOString().replace( /\.\d+Z$/, 'Z' ) };
}

/** The site a Bench run belongs to: <site>/designs/<run> → <site>, when <site>/theme is a theme. */
export function siteOfRun( studio: string ): string | null {
	const guess = path.resolve( studio, '..', '..' );
	return fs.existsSync( path.join( guess, 'theme', 'style.css' ) ) ? guess : null;
}

/** Record the owner's pick in the run, and in the site's design/ folder with where its inputs came from. */
export function pickStudio( studio: string, id: string, site: string | null, now = () => new Date() ): string {
	const run = readRun( studio );
	const candidate = run.candidates.find( ( c ) => c.id === id );
	if ( ! candidate || candidate.control ) {
		throw new StudioError( `No candidate \`${ id }\` in ${ studio }/studio.json. The control cannot be picked.` );
	}
	if ( ! site || ! fs.existsSync( path.join( site, 'theme', 'style.css' ) ) ) {
		throw new StudioError( `Give the site's folder, the one holding theme/: --site=DIR${ site ? ` (no theme/style.css in ${ site })` : '' }.` );
	}
	run.picked = id;
	writeJson( path.join( studio, 'studio.json' ), run );
	const docs = path.join( site, 'design' );
	fs.mkdirSync( docs, { recursive: true } );
	// The site gets the pick, not the run: the run stays in designs/.
	writeJson( path.join( docs, 'pick.json' ), handoff( run, id, now() ) );
	const theirs = path.join( studio, 'lineage.json' );
	if ( fs.existsSync( theirs ) ) {
		const oursFile = path.join( docs, 'lineage.json' );
		const ours = fs.existsSync( oursFile ) ? readJson<Json>( oursFile ) : {};
		const entries = new Map<string, Json>();
		for ( const entry of Array.isArray( ours.entries ) ? ours.entries : [] ) {
			if ( isObject( entry ) && str( entry, 'id' ) ) {
				entries.set( str( entry, 'id' ), entry );
			}
		}
		// The run's record of each input wins, except what the build decided:
		// whether the site ships it, and its credit line.
		for ( const entry of ( readJson<Json>( theirs ).entries as unknown[] ) ?? [] ) {
			if ( isObject( entry ) && str( entry, 'id' ) ) {
				const before = entries.get( str( entry, 'id' ) );
				entries.set( str( entry, 'id' ), before ? { ...entry, ships: before.ships === true, ...( 'credit' in before ? { credit: before.credit } : {} ) } : entry );
			}
		}
		writeJson( oursFile, { entries: [ ...entries.values() ] } );
	}
	const lineage = fs.existsSync( theirs ) ? ` and where its inputs came from in ${ docs }/lineage.json` : '';
	return `Picked ${ id }. Recorded in ${ docs }/pick.json${ lineage }.`;
}
