#!/usr/bin/env node
/**
 * Bench's command line: the design studio, and the site tools that take a
 * picked design into the site's theme. The site's CLAUDE.md gives the full
 * command; Bench runs the same one.
 *
 *   studio.js roll   --brief=FILE --studio=DIR [--seed=N]
 *   studio.js refs   --studio=DIR
 *   studio.js render --studio=DIR
 *   studio.js more   --studio=DIR
 *   studio.js pick   --studio=DIR --id=tN [--site=DIR]
 *
 *   studio.js design [--site=DIR] --answers=FILE [--sketch=ID] | --apply | --prune | --credits
 *   studio.js check  [--site=DIR]
 *   studio.js test   [--site=DIR] [--url=URL] [--spec=tests/x.spec.js ...]
 *   studio.js new-project --site=DIR --name=NAME --slug=SLUG --ns=NS
 *
 * The last three run Bench's PHP tools (site-tools/) on a site's folder:
 * the one holding theme/ and design/. Without --site they work on the
 * folder they are typed in, or the site around it. `check` runs the
 * theme's own scripts/check.php first, then the design check. `test` runs
 * the theme's browser tests with Bench's own Playwright against the site
 * as Cove serves it (src/server/site-test.ts).
 *
 * DESIGN_AGENT, when set, is the command that starts a headless agent in a
 * folder; the steps then print one line per designer and the run is
 * recorded as `isolation: "process"`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { defaultEnv, gatherRefs, moreStudio, pickStudio, rollStudio, siteOfRun, StudioError } from '../src/server/studio/commands.js';

const here = path.dirname( fileURLToPath( import.meta.url ) );
const root = [ path.resolve( here, '..' ), path.resolve( here, '../..' ) ].find( ( dir ) => fs.existsSync( path.join( dir, 'package.json' ) ) )!;
const version = ( JSON.parse( fs.readFileSync( path.join( root, 'package.json' ), 'utf8' ) ) as { version: string } ).version;
const self = path.join( root, 'dist', 'bin', 'studio.js' );
const env = defaultEnv( `node "${ self }"`, version );

const USAGE = `Usage, from any folder:
  ${ env.command } roll   --brief=FILE --studio=DIR [--seed=N]
  ${ env.command } refs   --studio=DIR
  ${ env.command } render --studio=DIR
  ${ env.command } more   --studio=DIR
  ${ env.command } pick   --studio=DIR --id=tN [--site=DIR]
From a site's folder (or with --site=DIR):
  ${ env.command } design --answers=FILE [--sketch=ID] | --apply | --prune | --credits | --help
  ${ env.command } check
  ${ env.command } test   [--url=URL] [--spec=tests/x.spec.js ...]
  ${ env.command } new-project --site=DIR --name=NAME --slug=SLUG --ns=NS`;

const [ command, ...rest ] = process.argv.slice( 2 );

/** Run one of the PHP site tools with the arguments as typed, and exit with its code. */
function php( tool: string, args: string[] ): number {
	const r = spawnSync( 'php', [ path.join( root, 'site-tools', tool ), ...args ], { stdio: 'inherit' } );
	if ( r.error ) {
		console.error( `php could not run: ${ r.error.message }` );
		return 1;
	}
	return r.status ?? 1;
}

/** The site's folder from --site, the folder typed in, or the one around a theme/ typed in. */
function siteFrom( args: string[] ): string {
	const given = args.find( ( a ) => a.startsWith( '--site=' ) );
	const from = path.resolve( given ? given.slice( 7 ) : process.cwd() );
	return fs.existsSync( path.join( from, 'theme', 'style.css' ) ) ? from : path.dirname( from );
}

if ( command === 'design' || command === 'new-project' ) {
	process.exit( php( command === 'design' ? 'design.php' : 'new-project.php', rest ) );
}
if ( command === 'check' ) {
	const site = siteFrom( rest );
	const theme = spawnSync( 'php', [ 'scripts/check.php' ], { cwd: path.join( site, 'theme' ), stdio: 'inherit' } );
	const design = php( 'check.php', [ `--site=${ site }` ] );
	process.exit( theme.status === 0 && design === 0 ? 0 : 1 );
}

if ( command === 'test' ) {
	const { values: t } = parseArgs( { args: rest, options: { site: { type: 'string' }, url: { type: 'string' }, spec: { type: 'string', multiple: true } }, allowPositionals: false } );
	const { runSiteTests, SiteTestError } = await import( '../src/server/site-test.js' );
	try {
		const result = await runSiteTests( { site: siteFrom( t.site ? [ `--site=${ t.site }` ] : [] ), url: t.url, specs: t.spec, onLine: ( line ) => console.log( line ) } );
		console.log( `\n${ result.summary }` );
		process.exit( result.ok ? 0 : 1 );
	} catch ( error ) {
		console.error( error instanceof SiteTestError ? error.message : String( ( error as Error ).stack ?? error ) );
		process.exit( 1 );
	}
}

const { values } = parseArgs( {
	args: rest,
	options: { brief: { type: 'string' }, studio: { type: 'string' }, seed: { type: 'string' }, id: { type: 'string' }, site: { type: 'string' } },
	allowPositionals: false,
} );
const studio = values.studio ? path.resolve( values.studio ) : '';

try {
	switch ( command ) {
		case 'roll': {
			const seed = values.seed === undefined ? undefined : Number( values.seed );
			const out = rollStudio( { brief: values.brief ? path.resolve( values.brief ) : '', studio, seed }, env );
			process.stdout.write( out.steps );
			break;
		}
		case 'refs':
			console.log( ( await gatherRefs( studio ) ).report );
			break;
		case 'render': {
			const { renderStudio } = await import( '../src/server/studio/render.js' );
			await renderStudio( studio );
			break;
		}
		case 'more':
			process.stdout.write( moreStudio( studio, env ).steps );
			break;
		case 'pick':
			console.log( pickStudio( studio, values.id ?? '', values.site ? path.resolve( values.site ) : siteOfRun( studio ) ) );
			break;
		default:
			console.error( USAGE );
			process.exit( 1 );
	}
} catch ( error ) {
	console.error( error instanceof StudioError ? error.message : String( ( error as Error ).stack ?? error ) );
	process.exit( 1 );
}
