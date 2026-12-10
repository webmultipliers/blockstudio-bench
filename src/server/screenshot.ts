/**
 * The theme's own screenshot.png: the picture WordPress shows for it under
 * Appearance → Themes. A new site starts with the boilerplate's, so Bench
 * takes the site's own in step 6, at WordPress's recommended 1200×900: from
 * the home page in Cove when the site is set up there (after Set up / Update
 * pages, and before a zip), otherwise from the proposal's sketch of the
 * design the owner picked (the site's `design/pick.json` `picked`). It writes
 * only `theme/screenshot.png`; committing it is left to the theme's git, like
 * every other file Claude changes there.
 */
import fs from 'node:fs';
import path from 'node:path';
import { SKETCH, sketchPage } from './build.js';

export const SHOT = { width: 1200, height: 900 } as const;

/** The picked design's sketch, as one self-contained page, or null. */
export function pickedSketch( site: string ): string | null {
	try {
		const picked = ( JSON.parse( fs.readFileSync( path.join( site, 'design', 'pick.json' ), 'utf8' ) ) as { picked?: unknown } ).picked;
		return typeof picked === 'string' && SKETCH.test( picked ) ? sketchPage( site, picked ) : null;
	} catch {
		return null;
	}
}

/**
 * Write <site>/theme/screenshot.png from the running site (url) or, without one, the
 * picked sketch. Returns what it was taken from, or null when there was
 * neither. Throws when the browser cannot start or the page cannot load.
 */
export async function takeScreenshot( site: string, url: string | null, env: NodeJS.ProcessEnv = process.env ): Promise<'site' | 'sketch' | null> {
	const html = url ? null : pickedSketch( site );
	if ( ! url && ! html ) {
		return null;
	}
	const { chromium } = await import( 'playwright' );
	const browser = await chromium.launch( { executablePath: env.BENCH_CHROMIUM || undefined } );
	try {
		// Cove signs *.localhost with its own local authority, which Playwright's browser does not know.
		const page = await browser.newPage( { viewport: SHOT, deviceScaleFactor: 1, ignoreHTTPSErrors: true } );
		if ( url ) {
			await page.goto( url, { waitUntil: 'networkidle', timeout: 30_000 } );
		} else {
			// Like Bench's own view of a sketch: its scripts off, nothing fetched from outside.
			await page.route( /^https?:/, ( route ) => route.abort() );
			await page.setContent( html!, { waitUntil: 'load', timeout: 30_000 } );
		}
		await page.evaluate( () => document.fonts.ready );
		const png = await page.screenshot( { type: 'png', clip: { x: 0, y: 0, ...SHOT } } );
		fs.writeFileSync( path.join( site, 'theme', 'screenshot.png' ), png );
		return url ? 'site' : 'sketch';
	} finally {
		await browser.close();
	}
}
