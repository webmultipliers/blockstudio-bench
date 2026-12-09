#!/usr/bin/env node
/**
 * Bench's design studio, from the command line. The site's CLAUDE.md gives
 * the full command; Bench runs the same one.
 *
 *   studio.js roll   --brief=FILE --studio=DIR [--seed=N]
 *   studio.js refs   --studio=DIR
 *   studio.js render --studio=DIR
 *   studio.js more   --studio=DIR
 *   studio.js pick   --studio=DIR --id=tN [--theme=DIR]
 *
 * DESIGN_AGENT, when set, is the command that starts a headless agent in a
 * folder; the steps then print one line per designer and the run is
 * recorded as `isolation: "process"`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { defaultEnv, gatherRefs, moreStudio, pickStudio, rollStudio, StudioError, themeBeside } from '../src/server/studio/commands.js';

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
  ${ env.command } pick   --studio=DIR --id=tN [--theme=DIR]`;

const [ command, ...rest ] = process.argv.slice( 2 );
const { values } = parseArgs( {
	args: rest,
	options: { brief: { type: 'string' }, studio: { type: 'string' }, seed: { type: 'string' }, id: { type: 'string' }, theme: { type: 'string' } },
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
			console.log( pickStudio( studio, values.id ?? '', values.theme ? path.resolve( values.theme ) : themeBeside( studio ) ) );
			break;
		default:
			console.error( USAGE );
			process.exit( 1 );
	}
} catch ( error ) {
	console.error( error instanceof StudioError ? error.message : String( ( error as Error ).stack ?? error ) );
	process.exit( 1 );
}
