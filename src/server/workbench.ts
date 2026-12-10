/**
 * Everything Bench holds for the sites in its workspace: the site list,
 * one orchestrator per site (its theme folder runs the commands, its
 * designs folder holds the studios), and the scan of their runs.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { LatestRun, SiteSummary } from '../shared/types.js';
import { studioCli } from './bridge/studio-cli.js';
import { Orchestrator, type OrchestratorDeps } from './orchestrator.js';
import { scanSessions, type FoundSession, type ScanOptions } from './sessions.js';
import { listSites, readSite, sitePaths, summaryOf, SiteError, type Sites } from './sites.js';
import type { EventBus } from './stream.js';

export interface WorkbenchDeps {
	sites: Sites;
	bus: EventBus;
	env: NodeJS.ProcessEnv;
	/** For tests: build a site's orchestrator another way. */
	makeOrchestrator?: ( deps: Pick<OrchestratorDeps, 'target'> ) => Orchestrator;
}

export class Workbench {
	private orchestrators = new Map<string, Orchestrator>();

	constructor( private deps: WorkbenchDeps ) {}

	get sites(): Sites {
		return this.deps.sites;
	}

	get workspace(): string {
		return this.deps.sites.workspace;
	}

	scan(): ScanOptions {
		return { sites: listSites( this.workspace ).map( ( s ) => ( { slug: s.slug, ...sitePaths( this.workspace, s.slug ) } ) ) };
	}

	/** The orchestrator of a site that finished setup. */
	orchestrator( slug: string ): Orchestrator {
		const meta = readSite( this.workspace, slug );
		if ( ! meta ) {
			throw new SiteError( 'No such site.' );
		}
		if ( meta.setup.state !== 'ready' ) {
			throw new SiteError( `${ meta.name } is not set up yet: ${ meta.setup.step }.` );
		}
		let one = this.orchestrators.get( slug );
		if ( ! one ) {
			const p = sitePaths( this.workspace, slug );
			const base = { target: p.theme };
			one =
				this.deps.makeOrchestrator?.( base ) ??
				new Orchestrator( {
					target: base.target,
					bus: this.deps.bus,
					studio: studioCli( p.theme, this.deps.env, ( line ) => this.deps.bus.emit( { type: 'log', data: `[${ slug }] ${ line }` } ) ),
				} );
			this.orchestrators.set( slug, one );
		}
		return one;
	}

	summaries(): SiteSummary[] {
		const runs = scanSessions( this.scan() );
		return listSites( this.workspace ).map( ( meta ) => {
			const mine = runs.filter( ( r ) => r.summary.site === meta.slug );
			return summaryOf( this.workspace, meta, mine.length, latestRun( mine ) );
		} );
	}

	/**
	 * What is on disk in every designs folder, two levels down, as one
	 * string: names, sizes and times. It changes when an agent writes.
	 */
	fingerprint(): string {
		const parts: string[] = [];
		const walk = ( dir: string, depth: number ) => {
			let names: string[] = [];
			try {
				names = fs.readdirSync( dir ).sort();
			} catch {
				return;
			}
			for ( const name of names ) {
				const file = path.join( dir, name );
				let stat: fs.Stats;
				try {
					stat = fs.lstatSync( file );
				} catch {
					continue;
				}
				parts.push( `${ file }:${ stat.size }:${ stat.mtimeMs }` );
				if ( stat.isDirectory() && depth < 2 ) {
					walk( file, depth + 1 );
				}
			}
		};
		for ( const site of this.scan().sites ) {
			parts.push( site.slug );
			walk( site.designs, 0 );
			// The proposal's sketch and the applied design, for steps 5 and 6.
			if ( ! site.theme ) {
				continue;
			}
			walk( path.join( site.theme, 'docs', 'design' ), 2 );
			for ( const file of [ path.join( site.theme, 'design.json' ) ] ) {
				try {
					const stat = fs.statSync( file );
					parts.push( `${ file }:${ stat.size }:${ stat.mtimeMs }` );
				} catch {
					// not there yet
				}
			}
		}
		return parts.join( '\n' );
	}

	/** Tell the page whenever the designs folders change, so it shows the agent's work as it lands. */
	watch( everyMs = 1500 ): () => void {
		let last = this.fingerprint();
		const timer = setInterval( () => {
			const now = this.fingerprint();
			if ( now !== last ) {
				last = now;
				this.deps.bus.emit( { type: 'sessions', data: {} } );
			}
		}, everyMs );
		timer.unref();
		return () => clearInterval( timer );
	}
}

/** The newest readable run of a site (runs come newest first), for its card on the sites list. */
export function latestRun( runs: FoundSession[] ): LatestRun | null {
	const found = runs.find( ( r ) => r.record );
	if ( ! found?.record ) {
		return null;
	}
	const { record, summary } = found;
	const drawn = record.candidates.filter( ( c ) => ! c.control && fs.existsSync( path.join( summary.dir, c.id, 'desktop.png' ) ) ).map( ( c ) => c.id );
	const first = [ record.picked, ...( record.critic?.picked ?? [] ), ...drawn ].find( ( id ): id is string => Boolean( id && drawn.includes( id ) ) );
	const measured = record.candidates.length > 0 && record.candidates.every( ( c ) => c.measured );
	return {
		seed: record.seed,
		stage: record.picked ? 'picked' : measured ? 'choose' : 'drawing',
		picked: record.picked,
		cover: first ? `${ first }/desktop.png` : null,
	};
}
