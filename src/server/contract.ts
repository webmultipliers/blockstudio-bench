/**
 * The theme contract in code: the version range Bench accepts and a shape
 * check for studio.json. CONTRACT.md is the same thing in words; change
 * both together.
 *
 * The theme emits no schema_version, so a record is accepted when the
 * theme's version is in range and the record has the shape below. A record
 * that does carry a schema_version Bench does not know is refused: Bench
 * never guesses at a newer shape.
 */
import type { Candidate, StudioRecord } from '../shared/types.js';

export const CONTRACT = {
	commit: '7710a92a01e6afd2700753bc686cb0639b1b8c5a',
	min: '0.15.0',
	below: '0.16.0',
	/** schema_version values Bench reads. The theme emits none yet. */
	schemaVersions: [] as string[],
} as const;

export class ContractError extends Error {}

/** Compare two dotted versions: negative, zero or positive. */
export function compareVersions( a: string, b: string ): number {
	const pa = a.split( '.' ).map( ( n ) => parseInt( n, 10 ) || 0 );
	const pb = b.split( '.' ).map( ( n ) => parseInt( n, 10 ) || 0 );
	for ( let i = 0; i < Math.max( pa.length, pb.length ); i++ ) {
		const d = ( pa[ i ] ?? 0 ) - ( pb[ i ] ?? 0 );
		if ( d ) {
			return d;
		}
	}
	return 0;
}

export function versionAccepted( version: string ): boolean {
	return compareVersions( version, CONTRACT.min ) >= 0 && compareVersions( version, CONTRACT.below ) < 0;
}

/** `Version:` from a theme's style.css header. */
export function themeVersion( styleCss: string ): string | null {
	const match = styleCss.match( /^\s*\*?\s*Version:\s*([0-9][0-9.]*)\s*$/m );
	return match?.[ 1 ] ?? null;
}

const isObject = ( v: unknown ): v is Record<string, unknown> => typeof v === 'object' && v !== null && ! Array.isArray( v );
const isNumber = ( v: unknown ): v is number => typeof v === 'number' && Number.isFinite( v );
const isStringList = ( v: unknown ): v is string[] => Array.isArray( v ) && v.every( ( s ) => typeof s === 'string' );

/** Refuse a schema_version Bench does not know; accept none. */
export function checkSchemaVersion( data: unknown, where: string ): void {
	if ( isObject( data ) && 'schema_version' in data ) {
		const v = String( data.schema_version );
		if ( ! ( CONTRACT.schemaVersions as readonly string[] ).includes( v ) ) {
			throw new ContractError( `${ where } has schema_version "${ v }", which this Bench does not read (it reads ${ CONTRACT.schemaVersions.length ? CONTRACT.schemaVersions.join( ', ' ) : 'records without one' }). Update Bench and CONTRACT.md before opening it.` );
		}
	}
}

function candidate( raw: unknown, i: number ): Candidate {
	const at = `candidates[${ i }]`;
	if ( ! isObject( raw ) ) {
		throw new ContractError( `${ at } is not an object` );
	}
	if ( typeof raw.id !== 'string' || ! /^(t\d+|control)$/.test( raw.id ) ) {
		throw new ContractError( `${ at }.id is not t<n> or control` );
	}
	if ( typeof raw.control !== 'boolean' ) {
		throw new ContractError( `${ at }.control is not a boolean` );
	}
	if ( ! isNumber( raw.round ) ) {
		throw new ContractError( `${ at }.round is not a number` );
	}
	if ( raw.roll !== undefined ) {
		const r = raw.roll;
		if ( ! isObject( r ) || ! Array.isArray( r.headline ) || r.headline.length !== 2 || ! r.headline.every( isNumber ) || ! isNumber( r.field ) || ! isNumber( r.type_ratio ) ) {
			throw new ContractError( `${ at }.roll is not { headline: [col, row], field, type_ratio }` );
		}
	}
	if ( raw.measured !== undefined ) {
		const m = raw.measured;
		if ( ! isObject( m ) || ! [ 'pass', 'fail', 'unmeasured', 'missing' ].includes( m.result as string ) || ! isStringList( m.why ) || ( m.habits !== undefined && ! isStringList( m.habits ) ) ) {
			throw new ContractError( `${ at }.measured is not { result: pass|fail|unmeasured|missing, why: string[], habits?: string[] }` );
		}
	}
	if ( raw.verdict !== undefined && ! [ 'kept', 'refine', 'cut' ].includes( raw.verdict as string ) ) {
		throw new ContractError( `${ at }.verdict is not kept, refine or cut` );
	}
	if ( raw.kept !== undefined && ( ! isObject( raw.kept ) || ! Object.values( raw.kept ).every( ( v ) => typeof v === 'boolean' ) ) ) {
		throw new ContractError( `${ at }.kept is not a map of axis to boolean` );
	}
	return raw as unknown as Candidate;
}

/** Check a parsed studio.json against the contract and return it typed. */
export function parseStudio( data: unknown, where = 'studio.json' ): StudioRecord {
	checkSchemaVersion( data, where );
	if ( ! isObject( data ) ) {
		throw new ContractError( `${ where } is not an object` );
	}
	if ( ! isNumber( data.seed ) || ! Number.isInteger( data.seed ) || data.seed < 0 ) {
		throw new ContractError( `${ where }: seed is not a whole number` );
	}
	if ( data.isolation !== 'process' && data.isolation !== 'prompt-only' ) {
		throw new ContractError( `${ where }: isolation is "${ String( data.isolation ) }", not process or prompt-only` );
	}
	if ( ! isObject( data.references ) || ! isNumber( data.references.asked ) || ( ! isNumber( data.references.loaded ) && ! isNumber( data.references.accepted ) ) ) {
		throw new ContractError( `${ where }: references is not { asked, loaded } or { asked, accepted }` );
	}
	if ( ! Array.isArray( data.candidates ) || ! data.candidates.length ) {
		throw new ContractError( `${ where }: candidates is not a non-empty list` );
	}
	data.candidates.forEach( candidate );
	if ( data.picked !== null && typeof data.picked !== 'string' ) {
		throw new ContractError( `${ where }: picked is not a candidate id or null` );
	}
	if ( data.critic !== undefined && ( ! isObject( data.critic ) || ! isStringList( data.critic.picked ) || typeof data.critic.apart !== 'string' ) ) {
		throw new ContractError( `${ where }: critic is not { picked: string[], apart }` );
	}
	return data as unknown as StudioRecord;
}

/**
 * critic/verdict.json as the theme's critic PROMPT.md asks for it. Checked
 * before render merges it, so a malformed verdict never reaches studio.json.
 */
export function checkVerdict( data: unknown, ids: string[] ): void {
	checkSchemaVersion( data, 'critic/verdict.json' );
	if ( ! isObject( data ) ) {
		throw new ContractError( 'verdict.json is not a JSON object' );
	}
	if ( ! Array.isArray( data.candidates ) || ! data.candidates.length ) {
		throw new ContractError( 'verdict.json: "candidates" must be a non-empty list' );
	}
	data.candidates.forEach( ( one, i ) => {
		if ( ! isObject( one ) || typeof one.id !== 'string' || ! ids.includes( one.id ) ) {
			throw new ContractError( `verdict.json: candidates[${ i }].id must be one of ${ ids.join( ', ' ) }` );
		}
		if ( ! [ 'kept', 'refine', 'cut' ].includes( one.verdict as string ) ) {
			throw new ContractError( `verdict.json: candidates[${ i }].verdict must be "kept", "refine" or "cut"` );
		}
		if ( typeof one.group !== 'string' || typeof one.reason !== 'string' ) {
			throw new ContractError( `verdict.json: candidates[${ i }] needs "group" and "reason" strings` );
		}
	} );
	if ( ! isStringList( data.picked ) || data.picked.length > 2 || data.picked.some( ( id ) => ! ids.includes( id ) || id === 'control' ) ) {
		throw new ContractError( 'verdict.json: "picked" must list at most two candidate ids, never the control' );
	}
	if ( typeof data.apart !== 'string' ) {
		throw new ContractError( 'verdict.json: "apart" must be a string' );
	}
}
