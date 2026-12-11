/// <reference lib="dom" />
/**
 * The studio's eyes: draw each candidate's `thumb.html` (and
 * `thumb-dark.html`) at desktop and phone size and measure what a machine
 * measures better than an eye: contrast (axe), sideways scroll on the phone,
 * and the element marked `data-action` inside the phone's first screen. A
 * candidate that fails is not shown to the critic. One whose fonts did not
 * load is `unmeasured`, not passed: the numbers would be a fallback font's.
 * Beside those, `habits` (habits.ts): advice that never fails a design.
 * Run again after the critic has written `critic/verdict.json` to put the
 * verdicts on the contact sheet.
 *
 * The browser is Playwright's Chromium (`npm install` in Bench fetches it);
 * BENCH_CHROMIUM names another Chromium binary to use instead.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Candidate } from '../../shared/types.js';
import { readRun, StudioError, writeJson } from './commands.js';
import { habitChecker } from './habits.js';
import { refinePrompt } from './prompts.js';

/** Bench's two device profiles (Playwright device names). Chosen to match the widths a theme is usually tested at; nothing reads them from the theme. */
export const PROFILES = { desktop: 'Desktop Chrome', phone: 'Pixel 7' } as const;
type Profile = keyof typeof PROFILES;

interface Measured {
	contrast: string[];
	overflow: boolean;
	action: 'missing' | 'in view' | 'out of view';
	fonts: boolean;
}

const readJsonOr = <T>( file: string, fallback: T ): T => {
	try {
		return JSON.parse( fs.readFileSync( file, 'utf8' ) ) as T;
	} catch {
		return fallback;
	}
};

export async function renderStudio( studio: string, log: ( line: string ) => void = console.log, habits: ReturnType<typeof habitChecker> = habitChecker() ): Promise<void> {
	const record = readRun( studio );
	const { chromium, devices } = await import( 'playwright' );
	const { default: AxeBuilder } = await import( '@axe-core/playwright' );
	const executablePath = process.env.BENCH_CHROMIUM || undefined;
	let browser;
	try {
		browser = await chromium.launch( { executablePath } );
	} catch ( error ) {
		throw new StudioError( `Could not start the screenshot browser. In the blockstudio-bench folder run \`npx playwright install chromium\`, then try again. (${ String( ( error as Error ).message ).split( '\n' )[ 0 ] })` );
	}
	const profiles = Object.fromEntries( Object.entries( PROFILES ).map( ( [ name, device ] ) => {
		const { defaultBrowserType: _, ...use } = devices[ device ]!;
		return [ name, use ];
	} ) ) as Record<Profile, object>;

	const measure = async ( file: string, profile: Profile, shot: string ): Promise<Measured> => {
		const context = await browser.newContext( profiles[ profile ] );
		const page = await context.newPage();
		let failed = 0;
		page.on( 'requestfailed', ( request ) => {
			failed += [ 'font', 'stylesheet' ].includes( request.resourceType() ) ? 1 : 0;
		} );
		page.on( 'response', ( response ) => {
			failed += response.status() >= 400 && [ 'font', 'stylesheet' ].includes( response.request().resourceType() ) ? 1 : 0;
		} );
		await page.goto( pathToFileURL( file ).href, { waitUntil: 'load', timeout: 30_000 } );
		const fontsLoaded = await page.evaluate( async () => {
			await Promise.race( [ document.fonts.ready, new Promise( ( done ) => setTimeout( done, 8000 ) ) ] );
			return [ ...document.fonts ].every( ( face ) => face.status !== 'error' );
		} );
		await page.screenshot( { path: shot } );
		const axe = await new AxeBuilder( { page } ).withRules( [ 'color-contrast' ] ).analyze();
		const contrast = axe.violations.flatMap( ( violation ) =>
			violation.nodes.map( ( node ) => `${ ( ( node.failureSummary ?? '' ).split( '\n' ).pop()!.trim().match( /contrast of [\d.]+/ ) ?? [ 'contrast too low' ] )[ 0 ] } on "${ node.html.replace( /<[^>]+>/g, '' ).trim().slice( 0, 40 ) }"` )
		);
		const layout = await page.evaluate( () => {
			const root = document.documentElement;
			const action = document.querySelector( '[data-action]' );
			const box = action ? action.getBoundingClientRect() : null;
			return {
				overflow: root.scrollWidth > root.clientWidth + 1,
				action: ( ! box ? 'missing' : box.width > 0 && box.height > 0 && box.top >= 0 && box.left >= 0 && box.bottom <= window.innerHeight + 1 && box.right <= window.innerWidth + 1 ? 'in view' : 'out of view' ) as Measured[ 'action' ],
			};
		} );
		await context.close();
		return { contrast, ...layout, fonts: fontsLoaded && failed === 0 };
	};

	try {
		const critic = path.join( studio, 'critic' );
		fs.mkdirSync( critic, { recursive: true } );
		for ( const old of fs.readdirSync( critic ).filter( ( name ) => name.endsWith( '.png' ) ) ) {
			fs.rmSync( path.join( critic, old ) );
		}
		const verdict = readJsonOr<{ candidates?: { id: string; group?: string; verdict?: Candidate[ 'verdict' ]; reason?: string }[]; picked?: string[]; apart?: string } | null>( path.join( critic, 'verdict.json' ), null );

		for ( const candidate of record.candidates ) {
			const dir = path.join( studio, candidate.id );
			const files = ( [ [ 'thumb.html', '' ], [ 'thumb-dark.html', '-dark' ] ] as const ).filter( ( [ name ] ) => fs.existsSync( path.join( dir, name ) ) );
			if ( ! files.length ) {
				candidate.measured = { result: 'missing', why: [ 'no thumb.html' ] };
				continue;
			}
			const why: string[] = [];
			let fonts = true;
			for ( const [ name, suffix ] of files ) {
				for ( const profile of Object.keys( PROFILES ) as Profile[] ) {
					const got = await measure( path.join( dir, name ), profile, path.join( dir, `${ profile }${ suffix }.png` ) );
					fonts = fonts && got.fonts;
					if ( got.contrast.length ) {
						why.push( `${ name } at ${ profile } width: ${ got.contrast.length } text below its contrast floor (${ got.contrast[ 0 ] })` );
					}
					if ( profile === 'phone' && got.overflow ) {
						why.push( `${ name } scrolls sideways at phone width` );
					}
					if ( profile === 'phone' && got.action !== 'in view' ) {
						why.push( got.action === 'missing' ? `${ name } marks no element data-action` : `${ name }: the main action is not on the phone's first screen` );
					}
				}
			}
			candidate.measured = {
				result: why.length ? 'fail' : fonts ? 'pass' : 'unmeasured',
				why: why.length || fonts ? why : [ "a font or stylesheet did not load, so the numbers are a fallback font's" ],
			};
			// Advice for the designer's second pass; it never changes the result.
			const found = await habits.check( path.join( dir, 'thumb.html' ) );
			if ( found?.length ) {
				candidate.measured.habits = found;
			}
			writeJson( path.join( dir, 'measured.json' ), candidate.measured );

			const notes = readJsonOr<Record<string, unknown>>( path.join( dir, 'notes.json' ), {} );
			for ( const key of [ 'idea', 'kept', 'broke', 'refs', 'fonts' ] as const ) {
				if ( key in notes ) {
					( candidate as unknown as Record<string, unknown> )[ key ] = notes[ key ];
				}
			}
			// The critic sees what passed, and the control whatever it measured.
			if ( candidate.control || candidate.measured.result === 'pass' ) {
				for ( const profile of Object.keys( PROFILES ) ) {
					fs.copyFileSync( path.join( dir, `${ profile }.png` ), path.join( critic, `${ candidate.id }-${ profile }.png` ) );
				}
			}
			const judged = verdict?.candidates?.find( ( one ) => one.id === candidate.id );
			if ( judged ) {
				candidate.group = judged.group;
				candidate.verdict = judged.verdict;
				candidate.reason = judged.reason;
			}
			fs.writeFileSync( path.join( dir, 'REFINE.md' ), refinePrompt( judged?.verdict === 'refine' ? judged.reason : undefined ) );
		}
		if ( verdict ) {
			( record as Record<string, unknown> ).critic = { picked: verdict.picked ?? [], apart: verdict.apart ?? '' };
		}
		writeJson( path.join( studio, 'studio.json' ), record );

		// The contact sheet: every candidate, cut ones included, with its record.
		const escape = ( text: unknown ) => String( text ?? '' ).replace( /[&<>"]/g, ( c ) => ( { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } )[ c ]! );
		const criticRecord = ( record as Record<string, unknown> ).critic as { picked: string[]; apart: string } | undefined;
		const refs = ( record as Record<string, unknown> ).references as { asked?: number; loaded?: number } | undefined;
		const rows = record.candidates
			.map( ( c ) => {
				const dir = path.join( studio, c.id );
				const shots = Object.keys( PROFILES )
					.filter( ( p ) => fs.existsSync( path.join( dir, `${ p }.png` ) ) )
					.map( ( p ) => `<img class="${ p }" src="${ pathToFileURL( path.join( dir, `${ p }.png` ) ).href }" alt="">` )
					.join( '' );
				const lines = [
					c.roll ? `headline cell ${ c.roll.headline.join( ',' ) } · field ${ Math.round( c.roll.field * 100 ) }% · type ×${ c.roll.type_ratio }` : 'no roll: the page anyone would make',
					c.kept ? Object.entries( c.kept ).map( ( [ axis, held ] ) => `${ axis } ${ held ? 'kept' : 'broken' }` ).join( ', ' ) : '',
					c.broke ? `Broke: ${ c.broke }` : '',
					c.idea ? `Idea: ${ c.idea }` : '',
					`Measured: ${ c.measured!.result }${ c.measured!.why.length ? ` (${ c.measured!.why.join( '; ' ) })` : '' }`,
					c.measured!.habits?.length ? `Habits a tool found (advice, not a failure): ${ c.measured!.habits.join( '; ' ) }` : '',
					c.verdict ? `Critic: ${ c.verdict }${ c.group ? `, group "${ c.group }"` : '' }. ${ c.reason ?? '' }` : '',
				].filter( Boolean );
				const picked = criticRecord?.picked.includes( c.id );
				return `<section${ picked ? ' class="picked"' : '' }><h2>${ escape( c.id ) }${ picked ? ' · chosen by the critic' : '' }</h2><div class="shots">${ shots }</div>${ lines.map( ( l ) => `<p>${ escape( l ) }</p>` ).join( '' ) }</section>`;
			} )
			.join( '' );
		const sheet = `<!doctype html><meta charset="utf-8"><title>Contact sheet</title><style>
body{margin:24px;font:15px/1.45 system-ui,sans-serif;color:CanvasText;background:Canvas}
h1{font-size:20px;margin:0 0 4px}h2{font-size:16px;margin:0 0 8px}p{margin:2px 0;max-width:110ch}
section{border-top:1px solid GrayText;padding:16px 0}section.picked{border-top:4px solid CanvasText}
.shots{display:flex;gap:16px;align-items:flex-start;margin-bottom:8px}
img{border:1px solid GrayText;display:block}img.desktop{width:880px}img.phone{width:230px}
</style><h1>Contact sheet · seed ${ escape( record.seed ) } · isolation: ${ escape( ( record as Record<string, unknown> ).isolation ) } · references ${ escape( refs?.loaded ?? 0 ) } of ${ escape( refs?.asked ?? 0 ) }</h1>${ criticRecord ? `<p>${ escape( criticRecord.apart ) }</p>` : '' }${ rows }`;
		fs.writeFileSync( path.join( studio, 'contact-sheet.html' ), sheet );
		const context = await browser.newContext( { viewport: { width: 1200, height: 900 } } );
		const page = await context.newPage();
		await page.goto( pathToFileURL( path.join( studio, 'contact-sheet.html' ) ).href );
		await page.screenshot( { path: path.join( studio, 'contact-sheet.png' ), fullPage: true } );
		await context.close();

		for ( const c of record.candidates ) {
			log( `${ c.id.padEnd( 8 ) } ${ c.measured!.result }${ c.measured!.why.length ? `: ${ c.measured!.why.join( '; ' ) }` : '' }` );
		}
		if ( habits.why() ) {
			log( `\nThe habit check did not run (${ habits.why() }), so the designs were measured without it. It needs npx and, the first time, the network; BENCH_HABITS=off switches it off.` );
		}
		const shown = record.candidates.filter( ( c ) => ! c.control && c.measured?.result === 'pass' ).length;
		log( `\n${ shown } candidate(s) and the control are in ${ critic } for the critic. Contact sheet: ${ path.join( studio, 'contact-sheet.png' ) }` );
	} finally {
		await browser.close();
	}
}
