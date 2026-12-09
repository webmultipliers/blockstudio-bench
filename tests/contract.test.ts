import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ContractError, compareVersions, parseStudio, themeVersion, versionAccepted } from '../src/server/contract.js';
import { GuardError, guardedFile } from '../src/server/bridge/fs-guard.js';
import { makeRedactor } from '../src/server/stream.js';

const record = () => JSON.parse( fs.readFileSync( 'tests/fixtures/design-studio-81734/studio.json', 'utf8' ) );

describe( 'contract', () => {
	it( 'reads the record render wrote', () => {
		const parsed = parseStudio( record() );
		expect( parsed.candidates.map( ( c ) => c.measured?.result ) ).toEqual( [ 'pass', 'pass', 'fail', 'missing', 'pass' ] );
	} );
	it( 'reads a fresh roll before render', () => {
		const fresh = record();
		fresh.candidates = fresh.candidates.map( ( c: Record<string, unknown> ) => ( { id: c.id, round: c.round, control: c.control, roll: c.roll } ) );
		delete fresh.critic;
		expect( () => parseStudio( fresh ) ).not.toThrow();
	} );
	it( 'refuses a schema_version it does not know', () => {
		expect( () => parseStudio( { ...record(), schema_version: '0.12.0' } ) ).toThrow( /schema_version "0.12.0"/ );
	} );
	it( 'names the first wrong field', () => {
		const bad = record();
		bad.candidates[ 2 ].measured.result = 'maybe';
		expect( () => parseStudio( bad ) ).toThrow( ContractError );
		expect( () => parseStudio( bad ) ).toThrow( /candidates\[2\]\.measured/ );
		expect( () => parseStudio( { ...record(), isolation: 'api' } ) ).toThrow( /isolation is "api"/ );
	} );
	it( 'accepts 0.11.x to 0.13.x', () => {
		expect( [ '0.10.4', '0.11.0', '0.11.1', '0.11.12', '0.12.0', '0.13.2', '0.14.0', '0.14.3', '0.15.0' ].map( versionAccepted ) ).toEqual( [ false, true, true, true, true, true, true, true, false ] );
		expect( compareVersions( '0.11.10', '0.11.9' ) ).toBeGreaterThan( 0 );
		expect( themeVersion( '/*\n * Theme Name: x\n * Version: 0.11.1\n */' ) ).toBe( '0.11.1' );
	} );
} );

describe( 'fs-guard', () => {
	it( 'refuses traversal and links that lead out', () => {
		const root = fs.mkdtempSync( path.join( os.tmpdir(), 'guard-' ) );
		const outside = fs.mkdtempSync( path.join( os.tmpdir(), 'outside-' ) );
		fs.writeFileSync( path.join( outside, 'x.png' ), 'x' );
		fs.symlinkSync( path.join( outside, 'x.png' ), path.join( root, 'link.png' ) );
		fs.writeFileSync( path.join( root, 'ok.png' ), 'ok' );
		expect( guardedFile( root, 'ok.png' ) ).toBe( fs.realpathSync( path.join( root, 'ok.png' ) ) );
		expect( guardedFile( root, 'none.png' ) ).toBeNull();
		expect( () => guardedFile( root, '../x.png' ) ).toThrow( GuardError );
		expect( () => guardedFile( root, '/etc/passwd' ) ).toThrow( GuardError );
		expect( () => guardedFile( root, 'link.png' ) ).toThrow( GuardError );
	} );
} );

describe( 'redaction', () => {
	it( 'takes out key values and key shapes', () => {
		const redact = makeRedactor( { ANTHROPIC_API_KEY: 'abcdefgh12345678', HOME: '/home/x' }, [ 'launch-token-123' ] );
		expect( redact( 'k=abcdefgh12345678 t=launch-token-123 g=AIzaSyA1234567890123456789012345678901 h=/home/x' ) ).toBe( 'k=[redacted] t=[redacted] g=[redacted] h=/home/x' );
	} );
} );
