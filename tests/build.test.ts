/**
 * Steps 5 and 6: reading the proposals Claude sketched, serving a sketch
 * self-contained, the Playground blueprint, the files a theme zip takes,
 * and where the wizard stands.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildState, sketchPage } from '../src/server/build.js';
import { blueprint, siteTitle } from '../src/server/preview.js';
import { shippedFiles } from '../src/server/theme-zip.js';
import { stepOf } from '../src/client/wizard.js';
import { approvePrompt, buildPrompt } from '../src/client/prompts.js';
import type { StudioDetail } from '../src/shared/types.js';

let tmp: string;
let theme: string;
let run: string;

beforeAll( () => {
	tmp = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-build-' ) );
	theme = path.join( tmp, 'theme' );
	run = path.join( tmp, 'designs', 'design-studio-5' );
	fs.mkdirSync( path.join( theme, 'docs', 'design' ), { recursive: true } );
	fs.mkdirSync( path.join( theme, 'assets', 'fonts' ), { recursive: true } );
	fs.mkdirSync( run, { recursive: true } );
	fs.writeFileSync( path.join( theme, 'assets', 'fonts', 'archivo.woff2' ), Buffer.from( [ 1, 2, 3 ] ) );
	fs.writeFileSync( path.join( theme, 'docs', 'design', 'a.css' ), "@font-face { font-family: X; src: url('../../assets/fonts/archivo.woff2') format('woff2'); }\n:root { --wp--preset--color--base: #fff; }" );
	fs.writeFileSync(
		path.join( theme, 'docs', 'design', 'a.html' ),
		'<!doctype html><html><head><title>Proposal A: Ash &amp; Tallow</title><link rel="stylesheet" href="a.css"></head><body><img src="../../assets/fonts/archivo.woff2"><a href="#x">x</a><img src="https://example.com/x.png"></body></html>'
	);
	// An HTML file without its stylesheet is not a sketch; nor is a studio.json.
	fs.writeFileSync( path.join( theme, 'docs', 'design', 'notes.html' ), '<p>no css</p>' );
	fs.writeFileSync( path.join( theme, 'docs', 'design', 'studio.json' ), '{}' );
	fs.writeFileSync( path.join( run, 'PROPOSALS.md' ), '# Proposal A\n\n## Questions\n\n- How do people get in touch?\n' );
	fs.writeFileSync( path.join( theme, 'design.json' ), '{"status":"new"}' );
} );

afterAll( () => fs.rmSync( tmp, { recursive: true, force: true } ) );

describe( 'buildState', () => {
	it( 'lists sketches with their stylesheet, the note, and whether one is applied', () => {
		const state = buildState( theme, run );
		expect( state.proposals.map( ( p ) => [ p.name, p.title ] ) ).toEqual( [ [ 'a', 'Proposal A: Ash & Tallow' ] ] );
		expect( state.note ).toContain( 'How do people get in touch?' );
		expect( state.applied ).toBe( false );
		fs.writeFileSync( path.join( theme, 'design.json' ), '{"status":"set"}' );
		expect( buildState( theme, run ).applied ).toBe( true );
		fs.writeFileSync( path.join( theme, 'design.json' ), '{"status":"new"}' );
	} );

	it( 'is empty for a theme with no proposals yet', () => {
		const bare = path.join( tmp, 'bare' );
		fs.mkdirSync( bare );
		expect( buildState( bare, bare ) ).toEqual( { proposals: [], note: null, applied: false } );
	} );
} );

describe( 'sketchPage', () => {
	it( 'inlines the stylesheet and the files it points at inside the theme', () => {
		const html = sketchPage( theme, 'a' )!;
		expect( html ).not.toContain( '<link' );
		expect( html ).toContain( '--wp--preset--color--base' );
		expect( html ).toContain( 'url("data:font/woff2;base64,AQID")' );
		expect( html ).toContain( 'src="data:font/woff2;base64,AQID"' );
		expect( html ).toContain( 'href="#x"' );
		expect( html ).toContain( 'https://example.com/x.png' );
	} );

	it( 'never reads outside the theme', () => {
		fs.writeFileSync( path.join( tmp, 'secret.txt' ), 'secret' );
		fs.writeFileSync( path.join( theme, 'docs', 'design', 'b.css' ), "body { background: url('../../../secret.txt'); }" );
		fs.writeFileSync( path.join( theme, 'docs', 'design', 'b.html' ), '<link rel="stylesheet" href="../../../secret.css"><link rel="stylesheet" href="b.css"><img src="../../../secret.txt">' );
		const html = sketchPage( theme, 'b' )!;
		expect( html ).not.toContain( 'c2VjcmV0' );
		expect( html ).toContain( '../../../secret.css' );
		expect( sketchPage( theme, '../a' ) ).toBeNull();
		expect( sketchPage( theme, 'missing' ) ).toBeNull();
	} );
} );

describe( 'preview', () => {
	it( 'activates the theme, sets the title from deploy.json and syncs the pages', () => {
		expect( siteTitle( theme ) ).toBeNull();
		fs.mkdirSync( path.join( theme, 'scripts' ), { recursive: true } );
		fs.writeFileSync( path.join( theme, 'scripts', 'deploy.json' ), '{"site_title":"Ash & Tallow"}' );
		const title = siteTitle( theme );
		expect( title ).toBe( 'Ash & Tallow' );
		const bp = blueprint( 'ash-tallow', title ) as { steps: Record<string, unknown>[] };
		expect( bp.steps ).toEqual( [
			{ step: 'activateTheme', themeFolderName: 'ash-tallow' },
			{ step: 'setSiteOptions', options: { blogname: 'Ash & Tallow' } },
			{ step: 'wp-cli', command: 'wp bs pages sync --format=json' },
		] );
		expect( ( blueprint( 'x', null ) as { steps: unknown[] } ).steps ).toHaveLength( 2 );
	} );
} );

describe( 'theme zip', () => {
	it( 'takes the working folder, minus what .gitattributes keeps out of a release', async () => {
		const repo = path.join( tmp, 'repo' );
		fs.mkdirSync( path.join( repo, 'docs' ), { recursive: true } );
		fs.writeFileSync( path.join( repo, '.gitattributes' ), '/docs export-ignore\n/AGENTS.md export-ignore\n/.gitattributes export-ignore\n' );
		fs.writeFileSync( path.join( repo, '.gitignore' ), '/vendor/\n' );
		fs.writeFileSync( path.join( repo, 'style.css' ), '/* x */' );
		fs.writeFileSync( path.join( repo, 'AGENTS.md' ), 'x' );
		fs.writeFileSync( path.join( repo, 'docs', 'playbook.md' ), 'x' );
		const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
		execFileSync( 'git', [ 'init', '-q' ], { cwd: repo, env } );
		execFileSync( 'git', [ 'add', '.' ], { cwd: repo, env } );
		// Not committed yet, and not ignored: still shipped.
		fs.writeFileSync( path.join( repo, 'functions.php' ), '<?php' );
		fs.mkdirSync( path.join( repo, 'vendor' ) );
		fs.writeFileSync( path.join( repo, 'vendor', 'autoload.php' ), '<?php' );
		expect( ( await shippedFiles( repo, env ) ).sort() ).toEqual( [ '.gitignore', 'functions.php', 'style.css' ] );
	} );
} );

describe( 'the wizard after a pick', () => {
	const detail = ( build: StudioDetail[ 'build' ], picked: string | null = 't3' ) =>
		( {
			record: { seed: 5, isolation: 'prompt-only', references: { asked: 0 }, candidates: [ { id: 't3', round: 1, control: false, measured: { result: 'pass', why: [] } } ], picked },
			build,
			summary: { dir: '/s/designs/design-studio-5' },
			target: '/s/theme',
			site: { slug: 's', name: 'Ash', dir: '/s' },
			title: 'Ash',
		} ) as unknown as StudioDetail;

	it( 'moves to review when a sketch lands, and to trying the site once it is applied', () => {
		expect( stepOf( detail( { proposals: [], note: null, applied: false } ), [ 't3' ] ) ).toBe( 4 );
		expect( stepOf( detail( { proposals: [ { name: 'a', title: 'A', modified: '' } ], note: null, applied: false } ), [] ) ).toBe( 5 );
		expect( stepOf( detail( { proposals: [ { name: 'a', title: 'A', modified: '' } ], note: null, applied: true } ), [] ) ).toBe( 6 );
		expect( stepOf( detail( { proposals: [ { name: 'a', title: 'A', modified: '' } ], note: null, applied: true }, null ), [] ) ).toBe( 3 );
	} );

	it( 'asks for one proposal per design chosen, and none from another', () => {
		const one = buildPrompt( detail( null ), [ 't3' ] );
		expect( one ).toContain( 'one proposal, from the design I chose' );
		expect( one ).toContain( 'PROPOSALS.md' );
		expect( one ).not.toContain( 'one other design' );
		expect( buildPrompt( detail( null ), [ 't3', 't4' ] ) ).toContain( 'one proposal for each of the two designs I chose' );
		expect( approvePrompt( detail( null ), 'a', 'Email: hi@example.com' ) ).toContain( 'My answers to your questions:\nEmail: hi@example.com' );
	} );
} );
