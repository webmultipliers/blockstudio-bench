/**
 * The two steps the page runs on a run (another round, the owner's pick),
 * with the studio command replaced by a stand-in that writes what the real
 * one writes, and the process plumbing under them.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Orchestrator } from '../src/server/orchestrator.js';
import { EventBus } from '../src/server/stream.js';
import type { StudioCli } from '../src/server/bridge/studio-cli.js';
import type { ProcResult } from '../src/server/bridge/proc.js';
import { acquireLock, LockedError } from '../src/server/bridge/lock.js';
import { runProcess } from '../src/server/bridge/proc.js';

const ok: ProcResult = { ok: true, code: 0, timedOut: false, durationMs: 1, stdout: '', stderr: '' };
let parent: string;
let calls: string[];
let lines: string[];

function fakeStudio(): StudioCli {
	const record = ( dir: string ) => JSON.parse( fs.readFileSync( path.join( dir, 'studio.json' ), 'utf8' ) );
	return {
		describe: ( name ) => name,
		more: async () => {
			calls.push( 'more' );
			return { ...ok, stdout: 'Second round, four more: t5 t6 t7 t8' };
		},
		pick: async ( dir, id ) => {
			calls.push( `pick ${ id }` );
			fs.writeFileSync( path.join( dir, 'studio.json' ), JSON.stringify( { ...record( dir ), picked: id } ) );
			return ok;
		},
	};
}

function make() {
	const bus = new EventBus( ( s ) => s );
	bus.subscribe( ( line ) => lines.push( line ) );
	return new Orchestrator( { target: '/nowhere/theme', studio: fakeStudio(), bus } );
}

/** A run as `studio roll` leaves it. */
function run( seed = 4242 ): string {
	const dir = path.join( parent, `design-studio-${ seed }` );
	fs.mkdirSync( dir );
	fs.writeFileSync(
		path.join( dir, 'studio.json' ),
		JSON.stringify( {
			seed,
			isolation: 'prompt-only',
			references: { asked: 0, loaded: 0 },
			candidates: [ ...[ 't1', 't2', 't3', 't4' ].map( ( id ) => ( { id, round: 1, control: false, roll: { headline: [ 0, 0 ], field: 0.5, type_ratio: 3 } } ) ), { id: 'control', round: 1, control: true } ],
			picked: null,
		} )
	);
	fs.writeFileSync( path.join( dir, 'STEPS.md' ), '# Design run steps\n\n## First round\n\nDraw t1..t4.\n' );
	return dir;
}

beforeEach( () => {
	parent = fs.mkdtempSync( path.join( os.tmpdir(), 'orch-' ) );
	calls = [];
	lines = [];
} );
afterEach( () => fs.rmSync( parent, { recursive: true, force: true } ) );

describe( 'orchestrator', () => {
	it( 'rolls another round and keeps its steps under the first', async () => {
		const dir = run();
		await make().moreRound( 4242, dir );
		expect( calls ).toEqual( [ 'more' ] );
		const steps = fs.readFileSync( path.join( dir, 'STEPS.md' ), 'utf8' );
		expect( steps ).toContain( '## First round' );
		expect( steps ).toContain( '## Second round\n\nSecond round, four more: t5 t6 t7 t8' );
		expect( fs.existsSync( path.join( dir, 'studio.lock' ) ) ).toBe( false );
	} );

	it( 'records the pick, never the control', async () => {
		const dir = run();
		const orch = make();
		await orch.pick( 4242, dir, 't2' );
		expect( JSON.parse( fs.readFileSync( path.join( dir, 'studio.json' ), 'utf8' ) ).picked ).toBe( 't2' );
		expect( lines.some( ( l ) => l.includes( 'Picked t2' ) ) ).toBe( true );
		await expect( orch.pick( 4242, dir, 'control' ) ).rejects.toThrow( /control cannot be picked/ );
		await expect( orch.pick( 4242, dir, 't9' ) ).rejects.toThrow( /No candidate t9/ );
	} );

	it( 'waits for the editor\'s agent: a held lock refuses both steps', async () => {
		const dir = run();
		const release = acquireLock( dir );
		const orch = make();
		await expect( orch.pick( 4242, dir, 't1' ) ).rejects.toThrow( LockedError );
		await expect( orch.moreRound( 4242, dir ) ).rejects.toThrow( LockedError );
		release();
		expect( calls ).toEqual( [] );
	} );
} );

describe( 'plumbing', () => {
	it( 'locks a studio and recovers a stale lock', () => {
		const dir = fs.mkdtempSync( path.join( parent, 'lock-' ) );
		const release = acquireLock( dir );
		expect( () => acquireLock( dir ) ).toThrow( LockedError );
		release();
		fs.writeFileSync( path.join( dir, 'studio.lock' ), JSON.stringify( { pid: 2 ** 22 + 7, startedAt: 'then' } ) );
		expect( () => acquireLock( dir )() ).not.toThrow();
	} );

	it( 'kills a process at its timeout', async () => {
		const r = await runProcess( process.execPath, [ '-e', 'setTimeout(()=>{}, 10000)' ], { cwd: parent, env: process.env, timeoutMs: 200 } );
		expect( r.ok ).toBe( false );
		expect( r.timedOut ).toBe( true );
		expect( r.error ).toMatch( /timed out/ );
	} );
} );
