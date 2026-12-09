/**
 * What the studio's designers may look at: the owner's own material, and
 * objects from open collections fetched by id, each item's own rights field
 * read and passed only for CC0, public domain or CC BY. Never a web page:
 * screenshots of other people's sites were what the studio used first, and
 * nobody had agreed to it. Moved from blockstudio-theme 0.12.0
 * (scripts/design/lib.php) so Bench owns the studio.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface Source {
	name: string;
	/** Where an object's record is read; `%s` is the object id. */
	record: string;
	/** The only hosts its images may come from. */
	images: string[];
	/** The field each item's rights are read from. */
	rights: string;
}

/** A collection is added here, with its reader in refFromRecord() and a test, never by giving a URL. */
export const REF_SOURCES: Record<string, Source> = {
	met: {
		name: 'The Metropolitan Museum of Art',
		record: 'https://collectionapi.metmuseum.org/public/collection/v1/objects/%s',
		images: [ 'images.metmuseum.org' ],
		rights: 'isPublicDomain',
	},
	artic: {
		name: 'Art Institute of Chicago',
		record: 'https://api.artic.edu/api/v1/artworks/%s?fields=id,title,artist_display,date_display,is_public_domain,image_id',
		images: [ 'www.artic.edu' ],
		rights: 'is_public_domain',
	},
	cleveland: {
		name: 'Cleveland Museum of Art',
		record: 'https://openaccess-api.clevelandart.org/api/artworks/%s',
		images: [ 'openaccess-cdn.clevelandart.org' ],
		rights: 'share_license_status',
	},
};

/** The one thing a reference may give a design. Each reference names one. */
export const REF_ATTRIBUTES = [ 'colour', 'type', 'density', 'composition', 'motif', 'texture' ] as const;

/** How an owner's photograph may be theirs to give. */
export const OWNER_BASES = [ 'owner', 'employee', 'licence', 'assignment' ] as const;

type Json = Record<string, unknown>;
const isObject = ( v: unknown ): v is Json => typeof v === 'object' && v !== null && ! Array.isArray( v );

/** A string at a dotted path, or ''. */
export function str( data: unknown, key: string ): string {
	let at: unknown = data;
	for ( const part of key.split( '.' ) ) {
		at = isObject( at ) ? at[ part ] : undefined;
	}
	return typeof at === 'string' ? at : typeof at === 'number' ? String( at ) : '';
}

/**
 * Whether a rights value lets a business use an item as design input, and
 * the licence it is. Accepts CC0, public domain and CC BY (CC BY-SA too, but
 * it is never shipped). Refuses non-commercial, no-derivatives, all rights
 * reserved, unknown and empty: a business site is commercial use, and
 * cropping or recolouring is an adaptation.
 */
export function licenceVerdict( raw: string ): { ok: boolean; licence: string; url: string } {
	const value = raw.trim().toLowerCase();
	const words = ` ${ value.replace( /[^a-z0-9.]+/g, ' ' ) } `;
	const no = ( licence: string ) => ( { ok: false, licence, url: '' } );
	if ( ! value || words.includes( ' unknown ' ) || words.includes( ' false ' ) ) {
		return no( 'no open licence on this item' );
	}
	if ( words.includes( ' nc ' ) || value.includes( 'noncommercial' ) || value.includes( 'non-commercial' ) ) {
		return no( 'non-commercial only, and a business site is commercial use' );
	}
	if ( words.includes( ' nd ' ) || value.includes( 'noderiv' ) || value.includes( 'no deriv' ) ) {
		return no( 'no derivatives, and cropping or recolouring is one' );
	}
	if ( value.includes( 'all rights reserved' ) || value.includes( 'copyrighted' ) ) {
		return no( 'all rights reserved' );
	}
	if ( words.includes( ' cc0 ' ) || value.includes( 'publicdomain/zero' ) ) {
		return { ok: true, licence: 'CC0-1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' };
	}
	if ( value.includes( 'public domain' ) || words.includes( ' pdm ' ) || value.includes( 'publicdomain/mark' ) || words.includes( ' true ' ) ) {
		return { ok: true, licence: 'public domain', url: 'https://creativecommons.org/publicdomain/mark/1.0/' };
	}
	let found = value.match( /\bcc[ -]?by[ -]?sa\b(?:[ -]?(\d\.\d))?/ );
	if ( found ) {
		const version = found[ 1 ] ?? '4.0';
		return { ok: true, licence: `CC-BY-SA-${ version }`, url: `https://creativecommons.org/licenses/by-sa/${ version }/` };
	}
	found = value.match( /\bcc[ -]?by\b(?:[ -]?(\d\.\d))?/ );
	if ( found ) {
		const version = found[ 1 ] ?? '4.0';
		return { ok: true, licence: `CC-BY-${ version }`, url: `https://creativecommons.org/licenses/by/${ version }/` };
	}
	return no( 'not a licence the gate accepts (CC0, public domain, CC BY)' );
}

export interface Found {
	title: string;
	creator: string;
	date: string;
	page: string;
	image: string;
	rights_raw: string;
	licence: string;
	licence_url: string;
	problem: string;
}

/**
 * What one collection record says about the object, its rights read from
 * that item's own field. A record without the field is refused rather than
 * guessed.
 */
export function refFromRecord( source: string, object: string, record: unknown ): Found {
	const out: Found = { title: '', creator: '', date: '', page: '', image: '', rights_raw: '', licence: '', licence_url: '', problem: '' };
	const known = REF_SOURCES[ source ];
	const rec = isObject( record ) ? record : {};
	const data: Json = source === 'met' ? rec : isObject( rec.data ) ? rec.data : {};
	switch ( source ) {
		case 'met':
			out.title = str( data, 'title' );
			out.creator = str( data, 'artistDisplayName' );
			out.date = str( data, 'objectDate' );
			out.page = str( data, 'objectURL' );
			out.image = str( data, 'primaryImageSmall' ) || str( data, 'primaryImage' );
			out.rights_raw = `isPublicDomain=${ data.isPublicDomain === true ? 'true' : 'false' }`;
			break;
		case 'artic':
			out.title = str( data, 'title' );
			out.creator = str( data, 'artist_display' );
			out.date = str( data, 'date_display' );
			out.page = `https://www.artic.edu/artworks/${ encodeURIComponent( object ) }`;
			out.image = str( data, 'image_id' ) ? `https://www.artic.edu/iiif/2/${ encodeURIComponent( str( data, 'image_id' ) ) }/full/843,/0/default.jpg` : '';
			out.rights_raw = `is_public_domain=${ data.is_public_domain === true ? 'true' : 'false' }`;
			break;
		case 'cleveland': {
			out.title = str( data, 'title' );
			const creators = Array.isArray( data.creators ) ? data.creators : [];
			out.creator = str( creators[ 0 ], 'description' );
			out.date = str( data, 'creation_date' );
			out.page = str( data, 'url' );
			out.image = str( data, 'images.web.url' );
			out.rights_raw = `share_license_status=${ str( data, 'share_license_status' ) }`;
			break;
		}
		default:
			out.problem = `"${ source }" is not a collection the studio reads (${ Object.keys( REF_SOURCES ).join( ', ' ) })`;
			return out;
	}
	if ( ! known || ! ( known.rights in data ) ) {
		out.problem = `the record has no rights field (${ known?.rights ?? '' }), so its rights are unknown`;
		return out;
	}
	const verdict = licenceVerdict( out.rights_raw.replace( /^[^=]*=/, '' ) );
	if ( ! verdict.ok ) {
		out.problem = verdict.licence;
		return out;
	}
	out.licence = verdict.licence;
	out.licence_url = verdict.url;
	let host = '';
	try {
		host = new URL( out.image ).host;
	} catch {
		host = '';
	}
	if ( ! out.image ) {
		out.problem = 'the record has no image';
	} else if ( ! known.images.includes( host ) || ! out.image.startsWith( 'https://' ) ) {
		out.problem = `its image is on ${ host }, which is not where ${ known.name } publishes images`;
	}
	return out;
}

/** What is wrong with a reference as the agent listed it, before anything is fetched. */
export function refProblems( ref: Json ): string[] {
	const out: string[] = [];
	if ( 'url' in ref ) {
		out.push( "gives a url. A page's address is not a reference: name a collection and an object in it" );
	}
	if ( ! REF_SOURCES[ str( ref, 'source' ) ] ) {
		out.push( `\`source\` must be one of ${ Object.keys( REF_SOURCES ).join( ', ' ) }` );
	}
	if ( ! /^[\w.-]+$/.test( str( ref, 'object' ) ) ) {
		out.push( '`object` must be the id the collection gives the object' );
	}
	if ( ! ( REF_ATTRIBUTES as readonly string[] ).includes( str( ref, 'attribute' ) ) ) {
		out.push( `\`attribute\` must be the one thing it gives: ${ REF_ATTRIBUTES.join( ', ' ) }` );
	}
	for ( const key of [ 'reason', 'query' ] ) {
		if ( ! str( ref, key ).trim() ) {
			out.push( `\`${ key }\` is missing` );
		}
	}
	if ( ! Number.isInteger( ref.rank ) || ( ref.rank as number ) < 1 ) {
		out.push( '`rank` must be where it came in its search, from 1' );
	}
	return out;
}

/** Search ranks whatever is loud, and one collection leans one way, so a board spreads across both. */
export function boardWarnings( refs: Json[] ): string[] {
	const out: string[] = [];
	if ( refs.length < 3 ) {
		out.push( `${ refs.length } references were accepted; fewer than three is a thin board, and the record says so.` );
		return out;
	}
	const sources: Record<string, number> = {};
	for ( const ref of refs ) {
		sources[ str( ref, 'source' ) ] = ( sources[ str( ref, 'source' ) ] ?? 0 ) + 1;
	}
	for ( const [ source, count ] of Object.entries( sources ) ) {
		if ( count / refs.length > 0.4 ) {
			out.push( `${ count } of ${ refs.length } references come from ${ source }. No collection should give more than 40%.` );
		}
	}
	const top = refs.filter( ( ref ) => Number.isInteger( ref.rank ) && ( ref.rank as number ) <= 20 ).length;
	if ( top * 2 > refs.length ) {
		out.push( `${ top } of ${ refs.length } references were in the first 20 results of their search. Look further down: at most half should be.` );
	}
	return out;
}

/** A photograph is the photographer's until the owner shows it is theirs to give, and a person in it needs a release. */
export function ownerProblems( item: Json, ownerDir: string ): string[] {
	const out: string[] = [];
	const file = str( item, 'file' );
	if ( ! file || file.includes( '..' ) || path.isAbsolute( file ) || ! fs.existsSync( path.join( ownerDir, file ) ) || ! fs.statSync( path.join( ownerDir, file ) ).isFile() ) {
		out.push( `\`file\` must name a file in ${ ownerDir }` );
	}
	if ( ! str( item, 'what' ).trim() ) {
		out.push( '`what` is missing: say what it shows' );
	}
	const basis = str( item, 'basis' );
	if ( ! ( OWNER_BASES as readonly string[] ).includes( basis ) ) {
		out.push( `has no rights basis (\`basis\`: ${ OWNER_BASES.join( ', ' ) }). A photograph belongs to whoever took it until the owner shows otherwise` );
	} else if ( ( basis === 'licence' || basis === 'assignment' ) && ! str( item, 'document' ) ) {
		out.push( `is used under a ${ basis }, but \`document\` names no copy of it` );
	}
	if ( ! str( item, 'photographer' ).trim() && basis !== 'owner' ) {
		out.push( '`photographer` is missing' );
	}
	const releases = Array.isArray( item.releases ) ? item.releases : [];
	if ( item.people === true && ! releases.length && item.redacted !== true ) {
		out.push( 'shows people who can be recognised, with no release: file the releases, or crop or blur them and set `redacted`' );
	}
	return out;
}

/**
 * Two references for each designer: no two designers the same pair while
 * pairs last, and each reference handed out as evenly as the count allows.
 * When every designer saw the same references, every designer drew the
 * picture one of them showed.
 */
export function deal( refs: string[], candidates: string[] ): Record<string, string[]> {
	const out: Record<string, string[]> = {};
	if ( refs.length < 3 ) {
		for ( const c of candidates ) {
			out[ c ] = [ ...refs ];
		}
		return out;
	}
	const all: [ string, string ][] = [];
	refs.forEach( ( one, i ) => refs.slice( i + 1 ).forEach( ( two ) => all.push( [ one, two ] ) ) );
	let pairs = [ ...all ];
	const used: Record<string, number> = Object.fromEntries( refs.map( ( r ) => [ r, 0 ] ) );
	const load = ( pair: [ string, string ] ) => used[ pair[ 0 ] ]! + used[ pair[ 1 ] ]!;
	for ( const c of candidates ) {
		let best = 0;
		pairs.forEach( ( pair, i ) => {
			if ( load( pair ) < load( pairs[ best ]! ) ) {
				best = i;
			}
		} );
		const pick = pairs[ best ]!;
		pairs.splice( best, 1 );
		if ( ! pairs.length ) {
			pairs = [ ...all ];
		}
		used[ pick[ 0 ] ]!++;
		used[ pick[ 1 ] ]!++;
		out[ c ] = [ ...pick ];
	}
	return out;
}

export type Fetcher = ( url: string ) => Promise<Buffer | null>;

/** Fetch one URL, or null: no redirects, a timeout, and a name collections can see. */
export const fetchUrl: Fetcher = async ( url ) => {
	try {
		const response = await fetch( url, { redirect: 'error', signal: AbortSignal.timeout( 20_000 ), headers: { 'User-Agent': 'blockstudio-bench design studio (reference fetcher)' } } );
		return response.ok ? Buffer.from( await response.arrayBuffer() ) : null;
	} catch {
		return null;
	}
};
