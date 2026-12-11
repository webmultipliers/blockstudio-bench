/**
 * Bench's design studio (moved from blockstudio-theme 0.12.0): the roll,
 * the prompts, the licence gate and dealing, and the commands end to end
 * on a temporary folder, with collection APIs replaced by a stand-in.
 * render is run for real when a Chromium is on this machine.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gatherRefs, moreStudio, pickStudio, readRun, rollStudio, siteOfRun, StudioError } from '../src/server/studio/commands.js';
import { studioPrompt } from '../src/server/studio/prompts.js';
import { boardWarnings, deal, licenceVerdict, ownerProblems, refFromRecord, refProblems } from '../src/server/studio/refs.js';
import { roll, ROLL_AXES } from '../src/server/studio/roll.js';
import { parseStudio } from '../src/server/contract.js';
import { screenshotBrowser } from '../src/server/preflight.js';

const env = { command: 'studio', designAgent: '', version: '0.5.0' };
let root: string;
let site: string;

beforeEach( () => {
	root = fs.realpathSync( fs.mkdtempSync( path.join( os.tmpdir(), 'bench-studio-' ) ) );
	site = path.join( root, 'harbour-bakery' );
	fs.mkdirSync( path.join( site, 'designs' ), { recursive: true } );
	fs.mkdirSync( path.join( site, 'theme' ) );
	fs.writeFileSync( path.join( site, 'theme', 'style.css' ), '/* Version: 0.1.0 */' );
	fs.writeFileSync( path.join( site, 'designs', 'brief-42.md' ), '# Harbour Bakery\nBread at six. Order for pickup.\n' );
} );
afterEach( () => fs.rmSync( root, { recursive: true, force: true } ) );

const rollHere = ( seed = 42 ) => rollStudio( { brief: path.join( site, 'designs', 'brief-42.md' ), studio: path.join( site, 'designs', `design-studio-${ seed }` ), seed }, env );

describe( 'the roll', () => {
	it( 'repeats from its seed and spreads its candidates', () => {
		expect( roll( 81734 ) ).toEqual( roll( 81734 ) );
		expect( roll( 81734 ) ).not.toEqual( roll( 81735 ) );
		for ( const seed of [ 1, 42, 81734, 999999 ] ) {
			const r = roll( seed );
			expect( new Set( r.map( ( one ) => one.headline.join( ',' ) ) ).size, `seed ${ seed }: no shared headline cell` ).toBe( 4 );
			expect( new Set( r.map( ( one ) => Math.min( 3, Math.floor( ( one.field - 0.001 ) / 0.25 ) ) ) ).size ).toBeGreaterThanOrEqual( 3 );
			for ( const one of r ) {
				expect( one.field ).toBeGreaterThanOrEqual( 0 );
				expect( one.field ).toBeLessThanOrEqual( 1 );
				expect( one.type_ratio ).toBeGreaterThanOrEqual( 1.2 );
				expect( one.type_ratio ).toBeLessThanOrEqual( 12 );
			}
			const ratios = r.map( ( one ) => one.type_ratio );
			expect( Math.max( ...ratios ) / Math.min( ...ratios ), `seed ${ seed }: type ratios spread` ).toBeGreaterThan( 2 );
		}
		expect( new Set( roll( 7, 8 ).map( ( one ) => one.headline.join( ',' ) ) ).size ).toBe( 8 );
	} );

	it( 'tells a designer its roll and nothing about the theme', () => {
		for ( const axis of Object.keys( ROLL_AXES ) ) {
			expect( studioPrompt( 'designer' ) ).toContain( `\`${ axis }\`` );
		}
		for ( const role of [ 'designer', 'control', 'critic' ] as const ) {
			expect( studioPrompt( role ) ).not.toMatch( /AGENTS|playbook|methods|theme\.json|Tailwind|Blockstudio|WordPress|Bench/i );
		}
		expect( studioPrompt( 'control' ) ).not.toContain( 'roll.json' );
		expect( studioPrompt( 'critic' ) ).not.toContain( 'roll' );
		expect( studioPrompt( 'critic' ) ).toContain( '`refine`' );
		expect( studioPrompt( 'critic' ) ).toContain( '`refs` folder' );
	} );
} );

describe( 'what the designers may look at', () => {
	it.each( [
		[ 'CC0', true ], [ 'true', true ], [ 'Public Domain Mark 1.0', true ], [ 'CC BY 4.0', true ], [ 'CC BY-SA 3.0', true ],
		[ 'CC BY-NC 4.0', false ], [ 'CC BY-ND 4.0', false ], [ 'CC BY-NC-SA 2.0', false ], [ 'All rights reserved', false ],
		[ 'Rights unknown', false ], [ 'false', false ], [ '', false ], [ 'Copyright the museum', false ],
	] )( 'the licence gate on %j', ( raw, ok ) => {
		expect( licenceVerdict( raw ).ok ).toBe( ok );
	} );

	it( 'judges a collection record by its own rights field', () => {
		const cma = { data: { title: 'Tea Storage Jar', url: 'https://clevelandart.org/art/1978.6', share_license_status: 'CC0', images: { web: { url: 'https://openaccess-cdn.clevelandart.org/1978.6/1978.6_web.jpg' } } } };
		const found = refFromRecord( 'cleveland', '1978.6', cma );
		expect( [ found.problem, found.licence, found.rights_raw ] ).toEqual( [ '', 'CC0-1.0', 'share_license_status=CC0' ] );
		expect( refFromRecord( 'cleveland', '1', { data: { ...cma.data, share_license_status: 'Copyrighted' } } ).problem ).not.toBe( '' );
		const { share_license_status: _, ...unsaid } = cma.data;
		expect( refFromRecord( 'cleveland', '1', { data: unsaid } ).problem ).toContain( 'no rights field' );
		expect( refFromRecord( 'cleveland', '1', { data: { ...cma.data, images: { web: { url: 'https://example.com/jar.jpg' } } } } ).problem ).toContain( 'not where' );
		expect( refFromRecord( 'met', '1', { isPublicDomain: false, primaryImageSmall: 'https://images.metmuseum.org/a.jpg' } ).problem ).not.toBe( '' );
		expect( refFromRecord( 'met', '1', { isPublicDomain: true, primaryImageSmall: 'https://images.metmuseum.org/a.jpg' } ).licence ).toBe( 'public domain' );
		expect( refFromRecord( 'artic', '20392', { data: { is_public_domain: true, image_id: 'abc' } } ).image ).toBe( 'https://www.artic.edu/iiif/2/abc/full/843,/0/default.jpg' );
		expect( refFromRecord( 'pinterest', '1', {} ).problem ).toContain( 'not a collection' );
	} );

	it( 'takes a reference that names an object and the one thing it gives, never a url', () => {
		const ref = { source: 'met', object: '436535', attribute: 'texture', reason: 'The brushwork.', query: 'field', rank: 44 };
		expect( refProblems( ref ) ).toEqual( [] );
		expect( refProblems( { ...ref, url: 'https://example.com/' } ).join( '\n' ) ).toContain( 'not a reference' );
		expect( refProblems( { ...ref, attribute: 'look' } ) ).not.toEqual( [] );
		expect( refProblems( { ...ref, rank: 0 } ) ).not.toEqual( [] );
	} );

	it( 'warns about a board from one collection or the top of the results', () => {
		const r = ( source: string, rank: number ) => ( { source, rank } );
		expect( boardWarnings( [ r( 'met', 40 ), r( 'artic', 5 ), r( 'cleveland', 60 ) ] ) ).toEqual( [] );
		expect( boardWarnings( [ r( 'met', 40 ), r( 'met', 50 ), r( 'cleveland', 60 ) ] ).join( '\n' ) ).toContain( 'from met' );
		expect( boardWarnings( [ r( 'met', 4 ), r( 'artic', 5 ), r( 'cleveland', 60 ) ] ).join( '\n' ) ).toContain( 'first 20' );
		expect( boardWarnings( [ r( 'met', 40 ) ] ).join( '\n' ) ).toContain( 'thin' );
	} );

	it( "needs a basis for an owner's photograph and a release for people", () => {
		fs.writeFileSync( path.join( root, 'a.jpg' ), '' );
		const item = { file: 'a.jpg', what: 'The bench', basis: 'owner' };
		expect( ownerProblems( item, root ) ).toEqual( [] );
		expect( ownerProblems( { ...item, basis: '' }, root ).join( '\n' ) ).toContain( 'no rights basis' );
		expect( ownerProblems( { ...item, basis: 'licence', photographer: 'A' }, root ).join( '\n' ) ).toContain( 'no copy' );
		expect( ownerProblems( { ...item, people: true }, root ).join( '\n' ) ).toContain( 'no release' );
		expect( ownerProblems( { ...item, people: true, redacted: true }, root ) ).toEqual( [] );
		expect( ownerProblems( { ...item, file: '../a.jpg' }, root ) ).not.toEqual( [] );
	} );

	it( 'deals each designer a different pair', () => {
		const dealt = deal( [ 'r1', 'r2', 'r3', 'r4' ], [ 't1', 't2', 't3', 't4' ] );
		expect( new Set( Object.values( dealt ).map( ( p ) => p.join( '+' ) ) ).size ).toBe( 4 );
		const counts: Record<string, number> = {};
		Object.values( dealt ).flat().forEach( ( r ) => ( counts[ r ] = ( counts[ r ] ?? 0 ) + 1 ) );
		expect( Object.values( counts ) ).toEqual( [ 2, 2, 2, 2 ] );
		expect( deal( [ 'r1', 'r2' ], [ 't1' ] ) ).toEqual( { t1: [ 'r1', 'r2' ] } );
	} );
} );

describe( 'the commands', () => {
	it( 'rolls a run Bench reads, outside any theme, once per folder', () => {
		const { studio, steps } = rollHere();
		const run = parseStudio( readRun( studio ) );
		expect( run.made_by ).toBe( 'blockstudio-bench 0.5.0' );
		expect( run.candidates.map( ( c ) => c.id ) ).toEqual( [ 't1', 't2', 't3', 't4', 'control' ] );
		expect( fs.readFileSync( path.join( studio, 't1', 'PROMPT.md' ), 'utf8' ) ).toBe( studioPrompt( 'designer' ) );
		expect( fs.readFileSync( path.join( studio, 'brief.md' ), 'utf8' ) ).toContain( 'Seven things a design cannot break' );
		expect( steps ).toContain( `studio refs --studio=${ studio }` );
		expect( steps ).toContain( 'Never a website' );
		expect( () => rollHere() ).toThrow( /already holds a run/ );
		fs.writeFileSync( path.join( site, 'theme', 'AGENTS.md' ), '' );
		expect( () => rollStudio( { brief: path.join( site, 'designs', 'brief-42.md' ), studio: path.join( site, 'theme', 'studio' ), seed: 1 }, env ) ).toThrow( /inside the theme/ );
	} );

	it( 'adds one second round, never two', () => {
		const { studio } = rollHere();
		expect( moreStudio( studio, env ).ids ).toEqual( [ 't5', 't6', 't7', 't8' ] );
		expect( readRun( studio ).candidates.filter( ( c ) => c.round === 2 ) ).toHaveLength( 4 );
		expect( () => moreStudio( studio, env ) ).toThrow( StudioError );
	} );

	it( 'will not draw while a design skill sits where a designer would load it', () => {
		const skill = path.join( site, '.claude', 'skills', 'impeccable' );
		fs.mkdirSync( skill, { recursive: true } );
		expect( () => rollHere() ).toThrow( /design skill is installed/ );
		fs.rmSync( path.join( site, '.claude' ), { recursive: true } );
		const { studio } = rollHere();
		fs.mkdirSync( skill, { recursive: true } );
		expect( () => moreStudio( studio, env ) ).toThrow( /design skill is installed/ );
	} );

	it( "fetches open objects, refuses the rest, deals them out with the owner's files", async () => {
		const { studio } = rollHere();
		fs.writeFileSync( path.join( studio, 'owner', 'oven.jpg' ), 'jpeg' );
		fs.writeFileSync( path.join( studio, 'owner', 'owner.json' ), JSON.stringify( [ { file: 'oven.jpg', what: 'The oven at six', basis: 'owner' }, { file: 'crowd.jpg', what: 'Queue', basis: 'owner' } ] ) );
		const ref = ( id: string, source: string, object: string, rank: number ) => ( { id, source, object, attribute: 'texture', reason: 'crust', query: 'bread', rank } );
		fs.writeFileSync( path.join( studio, 'refs.json' ), JSON.stringify( [ ref( 'r1', 'cleveland', '1978.6', 43 ), ref( 'r2', 'met', '1', 60 ), ref( 'r3', 'artic', '9', 31 ), ref( 'r4', 'met', '2', 70 ), { id: 'r5', url: 'https://example.com' } ] ) );
		const jpeg = Buffer.from( [ 0xff, 0xd8, 0xff, 0xe0 ] );
		const records: Record<string, unknown> = {
			'https://openaccess-api.clevelandart.org/api/artworks/1978.6': { data: { title: 'Jar', share_license_status: 'CC0', images: { web: { url: 'https://openaccess-cdn.clevelandart.org/j.jpg' } } } },
			'https://collectionapi.metmuseum.org/public/collection/v1/objects/1': { isPublicDomain: true, title: 'Loaf', primaryImageSmall: 'https://images.metmuseum.org/l.jpg' },
			'https://collectionapi.metmuseum.org/public/collection/v1/objects/2': { isPublicDomain: false, primaryImageSmall: 'https://images.metmuseum.org/x.jpg' },
		};
		const fetched: string[] = [];
		const fetcher = async ( url: string ) => {
			fetched.push( url );
			if ( url.startsWith( 'https://api.artic.edu/' ) ) {
				return Buffer.from( JSON.stringify( { data: { is_public_domain: true, image_id: 'abc', title: 'Bowl' } } ) );
			}
			return records[ url ] ? Buffer.from( JSON.stringify( records[ url ] ) ) : url.endsWith( '.jpg' ) ? jpeg : null;
		};
		const out = await gatherRefs( studio, fetcher, () => new Date( '2026-12-09T12:00:00Z' ) );
		expect( [ out.owner, out.accepted ] ).toEqual( [ 1, 3 ] );
		expect( out.refused.map( ( r ) => r.id ).sort() ).toEqual( [ 'own-002', 'r4', 'r5' ] );
		expect( fetched.some( ( u ) => u.includes( 'example.com' ) ) ).toBe( false );
		const lineage = JSON.parse( fs.readFileSync( path.join( studio, 'lineage.json' ), 'utf8' ) );
		expect( lineage.entries.map( ( e: { id: string } ) => e.id ) ).toEqual( [ 'own-001', 'r1', 'r2', 'r3' ] );
		expect( lineage.entries.every( ( e: { ships: boolean } ) => e.ships === false ) ).toBe( true );
		const t1 = JSON.parse( fs.readFileSync( path.join( studio, 't1', 'refs.json' ), 'utf8' ) );
		expect( t1.map( ( r: { id: string } ) => r.id ) ).toHaveLength( 3 );
		expect( t1[ 0 ] ).toMatchObject( { id: 'own-001', from: 'the business itself' } );
		expect( fs.readdirSync( path.join( studio, 'critic', 'refs' ) ) ).toHaveLength( 4 );
		expect( fs.existsSync( path.join( studio, 'control', 'refs' ) ) ).toBe( false );
		const run = parseStudio( readRun( studio ) );
		expect( run.references ).toMatchObject( { asked: 5, loaded: 4, owner: 1, accepted: 3 } );

		// A second pass keeps what was fetched.
		fetched.length = 0;
		await gatherRefs( studio, fetcher );
		expect( fetched.filter( ( u ) => ! u.includes( '/objects/2' ) ) ).toEqual( [] );
	} );

	it( 'records the pick in the site\'s design folder, never the theme, never the control', async () => {
		const { studio } = rollHere();
		fs.writeFileSync( path.join( studio, 'lineage.json' ), JSON.stringify( { entries: [ { id: 'r1', kind: 'reference', ships: false } ] } ) );
		expect( siteOfRun( studio ) ).toBe( site );
		expect( () => pickStudio( studio, 'control', siteOfRun( studio ) ) ).toThrow( /control cannot be picked/ );
		pickStudio( studio, 't2', siteOfRun( studio ) );
		// The site gets the pick only; the run stays in designs/ with its pick recorded.
		expect( fs.existsSync( path.join( site, 'theme', 'docs', 'design' ) ) ).toBe( false );
		const kept = JSON.parse( fs.readFileSync( path.join( site, 'design', 'pick.json' ), 'utf8' ) );
		expect( Object.keys( kept ).sort() ).toEqual( [ 'made_by', 'picked', 'picked_at', 'seed' ] );
		expect( [ kept.seed, kept.picked, kept.made_by ] ).toEqual( [ 42, 't2', 'blockstudio-bench 0.5.0' ] );
		expect( kept.picked_at ).toMatch( /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/ );
		expect( readRun( studio ).picked ).toBe( 't2' );
		const handed = path.join( site, 'design', 'lineage.json' );
		expect( JSON.parse( fs.readFileSync( handed, 'utf8' ) ).entries ).toHaveLength( 1 );
		// What the build decided about an input survives a second pick.
		fs.writeFileSync( handed, JSON.stringify( { entries: [ { id: 'own-1', kind: 'owner', ships: true, credit: 'Photo: the owner.' }, { id: 'r1', kind: 'reference', ships: false } ] } ) );
		fs.writeFileSync( path.join( studio, 'lineage.json' ), JSON.stringify( { entries: [ { id: 'own-1', kind: 'owner', ships: false, what: 'the shop' }, { id: 'r1', kind: 'reference', ships: false, title: 'A jug' } ] } ) );
		pickStudio( studio, 't1', siteOfRun( studio ) );
		const after = JSON.parse( fs.readFileSync( handed, 'utf8' ) ).entries;
		expect( after ).toEqual( [ { id: 'own-1', kind: 'owner', ships: true, what: 'the shop', credit: 'Photo: the owner.' }, { id: 'r1', kind: 'reference', ships: false, title: 'A jug' } ] );
	} );

	it.runIf( screenshotBrowser() || process.env.CI )( 'renders, measures and passes only what holds up on a phone', async () => {
		const { studio } = rollHere();
		const good = '<!doctype html><meta name=viewport content="width=device-width"><style>body{margin:0;font:18px system-ui;background:#fff;color:#111}a{display:inline-block;padding:12px;background:#063;color:#fff}</style><h1>Harbour Bakery</h1><a data-action href=#>Order for pickup</a>';
		fs.writeFileSync( path.join( studio, 't1', 'thumb.html' ), good );
		fs.writeFileSync( path.join( studio, 'control', 'thumb.html' ), good );
		fs.writeFileSync( path.join( studio, 't2', 'thumb.html' ), '<!doctype html><style>body{margin:0;background:#fff;color:#ddd;width:2000px}</style><h1>Too wide</h1>' );
		fs.writeFileSync( path.join( studio, 'critic', 'verdict.json' ), JSON.stringify( { candidates: [ { id: 't1', group: 'a', verdict: 'refine', reason: 'Bigger loaf.' } ], picked: [], apart: 'only one' } ) );
		const { renderStudio } = await import( '../src/server/studio/render.js' );
		const { habitChecker } = await import( '../src/server/studio/habits.js' );
		const habits = habitChecker( async ( file ) => ( { code: 2, stdout: JSON.stringify( file.includes( `${ path.sep }t1${ path.sep }` ) ? [ { antipattern: 'overused-font', name: 'Overused font', snippet: 'font: system-ui' } ] : [] ) } ) );
		await renderStudio( studio, () => undefined, habits );
		const run = parseStudio( readRun( studio ) );
		const by = Object.fromEntries( run.candidates.map( ( c ) => [ c.id, c ] ) );
		expect( by.t1!.measured!.result ).toBe( 'pass' );
		expect( by.t1!.verdict ).toBe( 'refine' );
		// Advice from the habit check rides along and never fails a design.
		expect( by.t1!.measured!.habits ).toEqual( [ 'Overused font: font: system-ui' ] );
		expect( JSON.parse( fs.readFileSync( path.join( studio, 't1', 'measured.json' ), 'utf8' ) ).habits ).toHaveLength( 1 );
		expect( by.control!.measured!.habits ).toBeUndefined();
		expect( by.t2!.measured!.why.join( ' ' ) ).toMatch( /sideways.*data-action|data-action/ );
		expect( by.t3!.measured!.result ).toBe( 'missing' );
		expect( fs.readdirSync( path.join( studio, 'critic' ) ).filter( ( f ) => f.endsWith( '.png' ) ).sort() ).toEqual( [ 'control-desktop.png', 'control-phone.png', 't1-desktop.png', 't1-phone.png' ] );
		expect( fs.readFileSync( path.join( studio, 't1', 'REFINE.md' ), 'utf8' ) ).toContain( 'Bigger loaf.' );
		expect( fs.existsSync( path.join( studio, 'contact-sheet.png' ) ) ).toBe( true );
	}, 120_000 );
	it( 'reads the habit check as advice: one line a rule, and gives up after one failure', async () => {
		const { habitChecker, habitCommand, readHabits } = await import( '../src/server/studio/habits.js' );
		expect( habitCommand( { BENCH_HABITS: 'off' } ) ).toBeNull();
		expect( habitCommand( {} )!.slice( 0, 2 ) ).toEqual( [ 'npx', '--yes' ] );
		expect( habitCommand( { BENCH_HABITS: '/opt/impeccable --flag' } ) ).toEqual( [ '/opt/impeccable', '--flag' ] );
		expect( readHabits( '' ) ).toEqual( [] );
		expect( readHabits( JSON.stringify( [ { antipattern: 'gradient-text', name: 'Gradient text', snippet: ' h1 {\n background-clip: text } ' }, { antipattern: 'gradient-text', name: 'Gradient text', snippet: 'again' }, { antipattern: 'side-tab' }, 7 ] ) ) ).toEqual( [ 'Gradient text: h1 { background-clip: text }', 'side-tab' ] );
		expect( () => readHabits( '{}' ) ).toThrow();
		let calls = 0;
		const failing = habitChecker( async () => {
			calls++;
			throw new Error( 'npx: not found\nmore' );
		} );
		expect( await failing.check( 'a.html' ) ).toBeUndefined();
		expect( await failing.check( 'b.html' ) ).toBeUndefined();
		expect( [ calls, failing.why() ] ).toEqual( [ 1, 'npx: not found' ] );
		const off = habitChecker( null );
		expect( [ await off.check( 'a.html' ), off.why() ] ).toEqual( [ undefined, '' ] );
	} );
} );
