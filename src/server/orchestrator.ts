/**
 * The two studio steps the page itself runs on a site's run, with the
 * studio commands (bin/studio.ts): another round of starting points, and
 * the owner's pick. Everything else (the roll, drawing, references,
 * render, the critic) is run by Claude in the developer's editor, as the
 * site's CLAUDE.md says; Bench never starts an agent.
 *
 * Each step holds studio.lock for its run, so it never overlaps the
 * editor's agent working in the same folder. State is only ever on disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { StudioRecord } from '../shared/types.js';
import { parseStudio } from './contract.js';
import { acquireLock } from './bridge/lock.js';
import type { StudioCli } from './bridge/studio-cli.js';
import type { EventBus } from './stream.js';

export class InputError extends Error {}

export interface OrchestratorDeps {
	/** The site's theme folder. */
	target: string;
	studio: StudioCli;
	bus: EventBus;
}

export class Orchestrator {
	constructor( private deps: OrchestratorDeps ) {}

	private read( dir: string ): StudioRecord {
		return parseStudio( JSON.parse( fs.readFileSync( path.join( dir, 'studio.json' ), 'utf8' ) ), path.join( dir, 'studio.json' ) );
	}

	/**
	 * `studio more` prints what to draw next. Bench keeps it in the run as
	 * STEPS.md, beside what `studio roll` printed, so the agent in the
	 * developer's editor can be told "read STEPS.md".
	 */
	private writeSteps( dir: string, printed: string, round: string ): void {
		const file = path.join( dir, 'STEPS.md' );
		const head = fs.existsSync( file ) ? fs.readFileSync( file, 'utf8' ) + '\n' : `# Design run steps\n\nPrinted by Blockstudio Bench's studio command; Bench shows this folder live.\nThe site's theme folder: ${ this.deps.target }\n\n`;
		fs.writeFileSync( file, `${ head }## ${ round }\n\n${ printed.trim() }\n` );
	}

	/** Four more starting points: `studio more` rolls them and STEPS.md says what to draw. */
	async moreRound( seed: number, dir: string ): Promise<void> {
		const release = acquireLock( dir );
		try {
			const result = await this.deps.studio.more( dir );
			if ( ! result.ok ) {
				throw new InputError( `${ this.deps.studio.describe( 'more', dir ) } failed: ${ ( result.stderr || result.error || '' ).trim().split( '\n' ).slice( -2 ).join( ' / ' ) }` );
			}
			this.writeSteps( dir, result.stdout, 'Second round' );
		} finally {
			release();
			this.deps.bus.emit( { type: 'sessions', data: { seed } } );
		}
	}

	/** The owner's pick, handed to the theme as docs/design/studio.json and lineage.json. */
	async pick( seed: number, dir: string, id: string ): Promise<void> {
		const record = this.read( dir );
		if ( ! record.candidates.some( ( c ) => c.id === id && ! c.control ) ) {
			throw new InputError( `No candidate ${ id } to pick (the control cannot be picked).` );
		}
		const release = acquireLock( dir );
		try {
			const result = await this.deps.studio.pick( dir, id );
			if ( ! result.ok ) {
				throw new Error( `${ this.deps.studio.describe( 'pick', dir, id ) } failed: ${ ( result.stderr || result.error || '' ).trim().split( '\n' ).slice( -2 ).join( ' / ' ) }` );
			}
			this.deps.bus.emit( { type: 'log', data: `[${ seed } bench] Picked ${ id }. Handed to the theme as docs/design/studio.json.` } );
		} finally {
			release();
			this.deps.bus.emit( { type: 'sessions', data: { seed } } );
		}
	}
}
