/**
 * Reading one studio run: its record, its pictures, a candidate's page in
 * a sandbox, and the whole folder as a zip. Nothing here writes.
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

const SEED = /^\d{1,9}$/;
const ID = /^(t\d{1,2}|control)$/;
const IMAGE = /^(t\d{1,2}|control|critic)\/(desktop|phone)(-dark)?\.png$|^critic\/(t\d{1,2}|control)-(desktop|phone)\.png$|^contact-sheet\.png$|^refs\/r?[A-Za-z0-9_-]{1,40}\.png$/;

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
	const found = findSession( ctx.scan, Number( seed ) );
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
		{ label: 'Rolled with', command: `composer design -- --roll --brief=FILE --seed=${ record.seed } --studio=${ q( dir ) }` },
		{ label: 'Measured with', command: `npm run studio -- render ${ q( dir ) }` },
	];
	if ( found.summary.source === 'studio' && ! record.picked ) {
		const survivors = record.critic?.picked ?? [];
		for ( const id of survivors ) {
			out.push( { label: `Owner picks ${ id }`, command: `composer design -- --pick=${ id } --studio=${ q( dir ) }` } );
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

export function studioRoutes( ctx: BenchContext ): Hono {
	const app = new Hono();

	app.onError( ( error, c ) => {
		if ( error instanceof GuardError ) {
			return c.json( { error: error.message }, 403 );
		}
		if ( error instanceof NotFound ) {
			return c.json( { error: error.message }, 404 );
		}
		if ( error instanceof ContractError ) {
			return c.json( { error: error.message, contract: true }, 422 );
		}
		return c.json( { error: error.message }, 500 );
	} );

	app.get( '/:seed', ( c ) => {
		const found = session( ctx, c );
		const dir = found.summary.dir;
		let verdict: unknown = null;
		if ( found.summary.source === 'studio' ) {
			const file = guardedFile( dir, 'critic/verdict.json' );
			if ( file ) {
				try {
					verdict = JSON.parse( fs.readFileSync( file, 'utf8' ) );
				} catch {
					verdict = { unreadable: 'critic/verdict.json is not valid JSON' };
				}
				checkSchemaVersion( verdict, 'critic/verdict.json' );
			}
		}
		const detail: StudioDetail = {
			summary: found.summary,
			record: found.record!,
			files: found.summary.source === 'studio' ? filesFor( dir, found.record!.candidates.map( ( one ) => one.id ) ) : [],
			verdict,
			commands: commandsFor( found ),
		};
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
		return c.body( fs.readFileSync( file ), 200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' } );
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

	app.get( '/:seed/export', ( c ) => {
		const found = session( ctx, c );
		if ( found.summary.source !== 'studio' ) {
			throw new NotFound( 'The kept record has no folder to pack; export the studio folder it came from.' );
		}
		const name = `studio-pack-${ found.record!.seed }`;
		const zip = studioPack( found.summary.dir, name );
		return c.body( new Uint8Array( zip ), 200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${ name }.zip"` } );
	} );

	return app;
}
