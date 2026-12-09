/**
 * Everything Bench holds for the sites in its workspace: the site list,
 * one orchestrator per site (its theme folder runs the commands, its
 * designs folder holds the studios), and the scan of their runs.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { SiteSummary } from '../shared/types.js';
import { studioCli } from './bridge/studio-cli.js';
import { Orchestrator, type OrchestratorDeps } from './orchestrator.js';
import type { AgentConfig } from './runners/cli-adapter.js';
import { scanSessions, type ScanOptions } from './sessions.js';
import { listSites, readSite, sitePaths, summaryOf, SiteError, type Sites } from './sites.js';
import type { EventBus } from './stream.js';

export interface WorkbenchDeps {
	sites: Sites;
	agent: AgentConfig | null;
	bus: EventBus;
	env: NodeJS.ProcessEnv;
	/** For tests: build a site's orchestrator another way. */
	makeOrchestrator?: ( deps: Pick<OrchestratorDeps, 'target' | 'studioParent'> ) => Orchestrator;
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
			const base = { target: p.theme, studioParent: p.designs };
			one =
				this.deps.makeOrchestrator?.( base ) ??
				new Orchestrator( {
					...base,
					agent: this.deps.agent,
					bus: this.deps.bus,
					env: this.deps.env,
					studio: studioCli( p.theme, this.deps.env, ( line ) => this.deps.bus.emit( { type: 'log', data: `[${ slug }] ${ line }` } ) ),
				} );
			this.orchestrators.set( slug, one );
		}
		return one;
	}

	/** Seeds running in any site, and the step. */
	status(): Record<number, string> {
		return Object.assign( {}, ...[ ...this.orchestrators.values() ].map( ( o ) => o.status() ) ) as Record<number, string>;
	}

	summaries(): SiteSummary[] {
		const runs = scanSessions( this.scan() );
		return listSites( this.workspace ).map( ( meta ) => {
			const mine = runs.filter( ( r ) => r.summary.site === meta.slug && r.summary.source === 'studio' );
			const running = Object.keys( this.orchestrators.get( meta.slug )?.status() ?? {} ).length > 0;
			return summaryOf( this.workspace, meta, mine.length, running );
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
			const kept = path.join( site.theme, 'docs', 'design', 'studio.json' );
			try {
				parts.push( `${ kept }:${ fs.statSync( kept ).mtimeMs }` );
			} catch {
				// no kept run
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
