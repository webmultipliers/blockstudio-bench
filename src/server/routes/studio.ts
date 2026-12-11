/**
 * One studio run: its record, its pictures, a candidate's page in a
 * sandbox and the whole folder as a zip, plus the two steps the page runs
 * (another round, the owner's pick).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { CandidateFiles, StudioDetail } from '../../shared/types.js';
import type { BenchContext } from '../context.js';
import { checkSchemaVersion, ContractError } from '../contract.js';
import { GuardError, guardedFile } from '../bridge/fs-guard.js';
import { findSession, type FoundSession } from '../sessions.js';
import { studioPack } from '../export.js';
import { buildState, readiness, sketchPage, SKETCH } from '../build.js';
import { InputError } from '../orchestrator.js';
import { LockedError } from '../bridge/lock.js';
import { studioCommand } from '../bridge/studio-cli.js';
import { readSite, SiteError, sitePaths } from '../sites.js';
import type { Orchestrator } from '../orchestrator.js';

const SEED = /^\d{1,9}$/;
const ID = /^(t\d{1,2}|control)$/;
const PICKABLE = /^t\d{1,2}$/;
const IMAGE = /^(t\d{1,2}|control|critic)\/(desktop|phone)(-dark)?\.png$|^critic\/(t\d{1,2}|control)-(desktop|phone)\.png$|^contact-sheet\.png$|^refs\/r?[A-Za-z0-9_-]{1,40}\.(png|jpg)$/;

/**
 * The page of a candidate is an agent's HTML. It is served with scripts off
 * and a unique opaque origin, so it can never call the Bench API or read
 * the token: CSP sandbox without allow-scripts or allow-same-origin.
 * Styles and fonts may come from https, as the theme's prompt asks.
 */
export const PREVIEW_CSP = "sandbox; default-src 'none'; style-src 'unsafe-inline' https:; font-src https: data:; img-src https: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

function session( ctx: BenchContext, c: Context ): FoundSession {
	const seed = c.req.param( 'seed' ) ?? '';
	if ( ! SEED.test( seed ) ) {
		throw new GuardError( 'seed must be digits' );
	}
	const found = findSession( ctx.bench.scan(), Number( seed ) );
	if ( ! found || ! found.record ) {
		throw new NotFound( `No readable studio for seed ${ seed }` );
	}
	return found;
}

class NotFound extends Error {}

function commandsFor( found: FoundSession ): StudioDetail[ 'commands' ] {
	const dir = found.summary.dir;
	const record = found.record!;
	const q = ( s: string ) => ( /^[\w./-]+$/.test( s ) ? s : `'${ s.replace( /'/g, "'\\''" ) }'` );
	const out = [
		{ label: 'Rolled with', command: `${ studioCommand() } roll --brief=FILE --seed=${ record.seed } --studio=${ q( dir ) }` },
		{ label: 'Measured with', command: `${ studioCommand() } render --studio=${ q( dir ) }` },
	];
	if ( ! record.picked ) {
		const survivors = record.critic?.picked ?? [];
		for ( const id of survivors ) {
			out.push( { label: `Owner picks ${ id }`, command: `${ studioCommand() } pick --studio=${ q( dir ) } --id=${ id }` } );
		}
	}
	return out;
}

function filesFor( dir: string, ids: string[] ): CandidateFiles[] {
	return ids.map( ( id ) => {
		const images: CandidateFiles[ 'images' ] = {};
		for ( const name of [ 'desktop', 'phone', 'desktop-dark', 'phone-dark' ] as const ) {
			if ( fs.existsSync( path.join( dir, id, `${ name }.png` ) ) ) {
				images[ name ] = `${ id }/${ name }.png`;
			}
		}
		return { id, images, thumb: fs.existsSync( path.join( dir, id, 'thumb.html' ) ), thumbDark: fs.existsSync( path.join( dir, id, 'thumb-dark.html' ) ) };
	} );
}

/** The first line of the brief, for the run's name. */
function siteTitle( dir: string ): string {
	try {
		const first = fs.readFileSync( path.join( dir, 'site.md' ), 'utf8' ).split( '\n' ).find( ( line ) => line.trim() ) ?? '';
		return first.replace( /^#+\s*/, '' ).trim().slice( 0, 80 );
	} catch {
		return '';
	}
}

export function studioRoutes( ctx: BenchContext ): Hono {
	const app = new Hono();

	app.onError( ( error, c ) => {
		if ( error instanceof GuardError ) {
			return c.json( { error: error.message }, 403 );
		}
		if ( error instanceof NotFound ) {
			return c.json( { error: error.message }, 404 );
		}
		if ( error instanceof LockedError ) {
			return c.json( { error: error.message }, 409 );
		}
		if ( error instanceof InputError || error instanceof SyntaxError || error instanceof SiteError ) {
			return c.json( { error: error.message }, 400 );
		}
		if ( error instanceof ContractError ) {
			return c.json( { error: error.message, contract: true }, 422 );
		}
		return c.json( { error: error.message }, 500 );
	} );

	const body = async ( c: Context ): Promise<Record<string, unknown>> => {
		const data: unknown = await c.req.json();
		if ( typeof data !== 'object' || data === null || Array.isArray( data ) ) {
			throw new InputError( 'Send a JSON object.' );
		}
		return data as Record<string, unknown>;
	};
	const studioOf = ( found: FoundSession ) => found.summary.dir;
	const siteOf = ( found: FoundSession ): Orchestrator => {
		if ( ! found.summary.site ) {
			throw new InputError( 'That run is not in a site Bench made.' );
		}
		return ctx.bench.orchestrator( found.summary.site );
	};
	// Another round for the editor's agent to draw: `studio more` rolls it, STEPS.md says what to do.
	app.post( '/:seed/round', async ( c ) => {
		const found = session( ctx, c );
		await siteOf( found ).moreRound( found.record!.seed, studioOf( found ) );
		return c.json( { seed: found.record!.seed } );
	} );

	app.post( '/:seed/pick', async ( c ) => {
		const found = session( ctx, c );
		const b = await body( c );
		if ( typeof b.id !== 'string' || ! PICKABLE.test( b.id ) ) {
			throw new GuardError( 'id must be a candidate id (not the control)' );
		}
		await siteOf( found ).pick( found.record!.seed, studioOf( found ), b.id );
		return c.json( { seed: found.record!.seed, picked: b.id } );
	} );

	app.get( '/:seed', async ( c ) => {
		const found = session( ctx, c );
		const dir = found.summary.dir;
		const site = found.summary.site ? readSite( ctx.bench.workspace, found.summary.site ) : null;
		let verdict: unknown = null;
		const file = guardedFile( dir, 'critic/verdict.json' );
		if ( file ) {
			try {
				verdict = JSON.parse( fs.readFileSync( file, 'utf8' ) );
			} catch {
				verdict = { unreadable: 'critic/verdict.json is not valid JSON' };
			}
			checkSchemaVersion( verdict, 'critic/verdict.json' );
		}
		const detail: StudioDetail = {
			summary: found.summary,
			record: found.record!,
			files: filesFor( dir, found.record!.candidates.map( ( one ) => one.id ) ),
			verdict,
			commands: commandsFor( found ),
			target: site ? sitePaths( ctx.bench.workspace, site.slug ).theme : '',
			site: site ? { slug: site.slug, name: site.name, dir: sitePaths( ctx.bench.workspace, site.slug ).root } : null,
			title: siteTitle( dir ) || site?.name || '',
			build: site ? buildState( sitePaths( ctx.bench.workspace, site.slug ).root, dir, found.record!.picked ) : null,
		};
		if ( detail.build?.applied && site ) {
			detail.build.ready = await readiness( sitePaths( ctx.bench.workspace, site.slug ).root, process.env );
		}
		return c.json( detail );
	} );

	app.get( '/:seed/images/*', ( c ) => {
		const found = session( ctx, c );
		const rel = decodeURIComponent( c.req.path.split( '/images/' )[ 1 ] ?? '' );
		if ( ! IMAGE.test( rel ) ) {
			throw new GuardError( 'not a studio picture' );
		}
		const file = guardedFile( found.summary.dir, rel );
		if ( ! file ) {
			throw new NotFound( `${ rel } has not been rendered` );
		}
		return c.body( fs.readFileSync( file ), 200, { 'Content-Type': rel.endsWith( '.jpg' ) ? 'image/jpeg' : 'image/png', 'Cache-Control': 'no-cache' } );
	} );

	app.get( '/:seed/preview/:id', ( c ) => {
		const found = session( ctx, c );
		const id = c.req.param( 'id' );
		if ( ! ID.test( id ) ) {
			throw new GuardError( 'not a candidate id' );
		}
		const file = guardedFile( found.summary.dir, `${ id }/${ c.req.query( 'dark' ) === '1' ? 'thumb-dark.html' : 'thumb.html' }` );
		if ( ! file ) {
			throw new NotFound( `${ id } has no page` );
		}
		return c.body( fs.readFileSync( file ), 200, {
			'Content-Type': 'text/html; charset=utf-8',
			'Content-Security-Policy': PREVIEW_CSP,
			'Cache-Control': 'no-store',
		} );
	} );

	// A proposal's sketch from the site's design/ folder, made self-contained and shown like a candidate: sandboxed, no scripts.
	app.get( '/:seed/sketch/:name', ( c ) => {
		const found = session( ctx, c );
		const name = c.req.param( 'name' );
		if ( ! SKETCH.test( name ) ) {
			throw new GuardError( 'not a sketch name' );
		}
		// Only the proposal for the design the owner picked.
		if ( name !== found.record!.picked ) {
			throw new NotFound( `No sketch ${ name } for this run's pick` );
		}
		if ( ! found.summary.site ) {
			throw new NotFound( 'That run is not in a site Bench made.' );
		}
		const html = sketchPage( sitePaths( ctx.bench.workspace, found.summary.site ).root, name );
		if ( html === null ) {
			throw new NotFound( `No sketch ${ name }` );
		}
		return c.body( html, 200, {
			'Content-Type': 'text/html; charset=utf-8',
			'Content-Security-Policy': PREVIEW_CSP,
			'Cache-Control': 'no-store',
		} );
	} );

	app.get( '/:seed/export', ( c ) => {
		const found = session( ctx, c );
		const name = `studio-pack-${ found.record!.seed }`;
		// A site's run sits in <site>/designs/design-studio-<seed>; its pick is <site>/design.
		const design = path.join( found.summary.dir, '..', '..', 'design' );
		let picked = false;
		try {
			picked = Number( JSON.parse( fs.readFileSync( path.join( design, 'pick.json' ), 'utf8' ) ).seed ) === Number( found.record!.seed );
		} catch {
			// not a site's run, or nothing picked yet
		}
		const zip = studioPack( found.summary.dir, name, picked ? design : undefined );
		return c.body( new Uint8Array( zip ), 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${ name }.zip"` } );
	} );

	return app;
}
