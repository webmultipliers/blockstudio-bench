/**
 * Bench against the real theme, end to end: make a site the way the
 * Create site button does (the newest blockstudio-theme release in the
 * contract's range, Bench's new-project, Composer, git), roll a run in its
 * designs folder, pick a design into the site's design/ folder, then run
 * Bench's site tools and the theme's own check on the result. Slow and
 * online, so it runs only with BENCH_INTEGRATION=1 (CI's `theme` job sets
 * it).
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { siteTool } from '../src/server/bridge/studio-cli.js';
import { readSite, Sites, sitePaths } from '../src/server/sites.js';
import { pickStudio, readRun, rollStudio } from '../src/server/studio/commands.js';

const source = process.env.BENCH_THEME_SOURCE ?? 'https://github.com/webmultipliers/blockstudio-theme.git';
const workspace = fs.realpathSync( fs.mkdtempSync( path.join( os.tmpdir(), 'bench-integration-' ) ) );
afterAll( () => fs.rmSync( workspace, { recursive: true, force: true } ) );

const php = ( cwd: string, ...args: string[] ) => {
	const r = spawnSync( 'php', args, { cwd, encoding: 'utf8', env: { ...process.env, DESIGN_OFFLINE: '1' } } );
	return { code: r.status, out: `${ r.stdout }${ r.stderr }` };
};

describe.runIf( process.env.BENCH_INTEGRATION === '1' )( 'a real site from the newest theme release', () => {
	it( 'is made, takes a pick, and the site tools and the theme accept it', async () => {
		const done = new Promise<string>( ( resolve ) => {
			const sites = new Sites( {
				workspace,
				source,
				env: process.env,
				onStep: ( _slug, step, state ) => state !== 'running' && resolve( state ),
				onLine: () => undefined,
			} );
			void sites.create( 'Harbour Bakery' );
		} );
		const state = await done;
		const meta = readSite( workspace, 'harbour-bakery' )!;
		expect( meta.setup.error ?? '', `setup stopped at: ${ meta.setup.step }` ).toBe( '' );
		expect( state ).toBe( 'ready' );
		expect( meta.themeTag ).toMatch( /^v\d+\.\d+\.\d+$/ );
		const p = sitePaths( workspace, meta.slug );
		expect( fs.existsSync( path.join( p.theme, 'vendor' ) ) ).toBe( true );
		// The theme carries no design tools; the site's seed is beside it.
		expect( fs.existsSync( path.join( p.theme, 'scripts', 'design.php' ) ) ).toBe( false );
		expect( fs.existsSync( path.join( p.theme, 'design.json' ) ) ).toBe( false );
		expect( JSON.parse( fs.readFileSync( path.join( p.design, 'design.json' ), 'utf8' ) ).status ).toBe( 'new' );
		expect( fs.existsSync( path.join( p.theme, 'reference', 'blockstudio', 'hero' ) ) ).toBe( true );

		fs.writeFileSync( path.join( p.designs, 'brief-7.md' ), '# Harbour Bakery\nBread at six. Order for pickup.\n' );
		const { studio } = rollStudio( { brief: path.join( p.designs, 'brief-7.md' ), studio: path.join( p.designs, 'design-studio-7' ), seed: 7 }, { command: 'studio', designAgent: '', version: '0.7.0' } );
		fs.writeFileSync( path.join( studio, 'lineage.json' ), JSON.stringify( { entries: [
			{ id: 'r1', kind: 'reference', ships: false, title: 'A jug', credit: 'A jug. The Met, CC0.' },
			{ id: 'own-1', kind: 'owner', ships: true, what: 'The shop front', credit: 'Photo: Harbour Bakery.' },
		] } ) );
		pickStudio( studio, 't1', p.root );
		expect( readRun( studio ).picked ).toBe( 't1' );

		const kept = JSON.parse( fs.readFileSync( path.join( p.design, 'pick.json' ), 'utf8' ) );
		expect( Object.keys( kept ).sort() ).toEqual( [ 'made_by', 'picked', 'picked_at', 'seed' ] );
		expect( [ kept.seed, kept.picked ] ).toEqual( [ 7, 't1' ] );

		// Bench's tools read the pick: the credits page comes from
		// lineage.json, and the design check finds nothing wrong in it. A
		// new site fails the checks until a design lands, so only these lines count.
		const credits = php( p.root, siteTool( 'design.php' ), '--credits' );
		expect( credits.code, credits.out ).toBe( 0 );
		expect( fs.readdirSync( path.join( p.theme, 'pages' ) ) ).toContain( 'credits' );
		const lineageLines = ( out: string ) => out.split( '\n' ).filter( ( line ) => /design\/lineage\.json/.test( line ) );
		const designCheck = () => php( p.root, siteTool( 'check.php' ) ).out;
		expect( designCheck() ).toMatch( /status is "new"/ );
		expect( lineageLines( designCheck() ) ).toEqual( [] );
		// The theme's own check runs on the renamed theme and knows nothing of the design.
		expect( php( p.theme, 'scripts/check.php' ).out ).not.toMatch( /design\.json|lineage/ );
		// And it does read them: a reference marked as shipping is refused.
		const lineage = path.join( p.design, 'lineage.json' );
		const entries = JSON.parse( fs.readFileSync( lineage, 'utf8' ) ).entries;
		fs.writeFileSync( lineage, JSON.stringify( { entries: entries.map( ( e: { kind: string } ) => e.kind === 'reference' ? { ...e, ships: true } : e ) } ) );
		expect( lineageLines( designCheck() ).join( '\n' ) ).toMatch( /ships reference r1/ );
	}, 900_000 );
} );
