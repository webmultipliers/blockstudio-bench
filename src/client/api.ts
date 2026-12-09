import { DEMO, demoImage, demoPage, installDemo } from './demo';

if ( DEMO ) {
	installDemo();
}

/** The per-launch token the server wrote into index.html, sent with every API call. */
const meta = document.querySelector<HTMLMetaElement>( 'meta[name="bench-token"]' );
export const token = meta?.content && meta.content !== '%BENCH_TOKEN%' ? meta.content : '';

export class ApiError extends Error {
	constructor( message: string, public status: number, public contract = false ) {
		super( message );
	}
}

async function call( url: string ): Promise<Response> {
	const res = await fetch( url, { headers: { 'X-Bench-Token': token } } );
	if ( ! res.ok ) {
		const body = ( await res.json().catch( () => ( {} ) ) ) as { error?: string; contract?: boolean };
		throw new ApiError( body.error ?? res.statusText, res.status, Boolean( body.contract ) );
	}
	return res;
}

export const getJson = async <T,>( url: string ): Promise<T> => ( await call( url ) ).json() as Promise<T>;

/** Fetch with the token and hand the browser the file. */
export async function download( url: string, name: string ): Promise<void> {
	const blob = await ( await call( url ) ).blob();
	const link = document.createElement( 'a' );
	link.href = URL.createObjectURL( blob );
	link.download = name;
	link.click();
	setTimeout( () => URL.revokeObjectURL( link.href ), 1000 );
}

export const imageUrl = ( seed: number, rel: string ) => DEMO ? demoImage( rel ) : `/api/studio/${ seed }/images/${ rel.split( '/' ).map( encodeURIComponent ).join( '/' ) }`;
export const previewUrl = ( seed: number, id: string, dark = false ) => DEMO ? demoPage( id ) : `/api/studio/${ seed }/preview/${ id }${ dark ? '?dark=1' : '' }`;
export const eventsUrl = () => `/api/events?token=${ encodeURIComponent( token ) }`;

export async function postJson<T,>( url: string, body: unknown ): Promise<T> {
	const res = await fetch( url, { method: 'POST', headers: { 'X-Bench-Token': token, 'Content-Type': 'application/json' }, body: JSON.stringify( body ) } );
	const data = ( await res.json().catch( () => ( {} ) ) ) as T & { error?: string; contract?: boolean };
	if ( ! res.ok ) {
		throw new ApiError( data.error ?? res.statusText, res.status, Boolean( data.contract ) );
	}
	return data;
}
