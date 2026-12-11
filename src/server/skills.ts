/**
 * Bench's own skills: the playbook, a stage at a time. An agent told to
 * read all of `site-tools/playbook.md` reads how to write a proposal while
 * it is fixing a failed check, and holds less of either. So each site
 * folder gets three skills in `.claude/skills/`, cut from the playbook's
 * own headings: the rails and "When to ask" in each, and only that
 * stage's steps. The playbook stays the one place the words are written;
 * these files are rewritten from it whenever Bench starts.
 *
 * They say how a site is built, which a designer drawing a first screen
 * must not know, so each description says when it applies and that it
 * never applies while drawing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { siteTool } from './bridge/studio-cli.js';

export const SKILL_MARK = '<!-- Written by Blockstudio Bench from its playbook. It rewrites this file when it starts. -->';
const NEVER = 'Never while drawing a first screen in a design run folder.';

export const STAGES = [
	{
		name: 'bench-propose',
		steps: [ 1, 2, 3 ],
		title: 'Write the proposal',
		description: `Turn the design the owner chose in Blockstudio Bench into one proposal: the brief, the concept and its moves, the tokens and the sketch. Use when the owner asks to build their site from the design they chose, before anything is applied or built. ${ NEVER }`,
	},
	{
		name: 'bench-build',
		steps: [ 4, 5, 6, 7, 8 ],
		title: 'Build the site',
		description: `Build a Blockstudio Bench site from its approved proposal: apply the design, write the site's blocks, pages and copy, and get \`studio check\` to pass. Use when the owner says go ahead with the proposal, or when the site check fails. ${ NEVER }`,
	},
	{
		name: 'bench-review',
		steps: [ 9, 10 ],
		title: 'Review and finish',
		description: `Review the design of a built Blockstudio Bench site as its local WordPress serves it, fix what is weak, and decide whether the site is done. Use when the owner asks for the design review or asks whether the site is finished. ${ NEVER }`,
	},
] as const;

export class PlaybookError extends Error {}

interface Parts {
	intro: string;
	rails: string;
	steps: Map<number, string>;
	ask: string;
}

/** The playbook by its own headings. A step runs to the next numbered step, so an unnumbered heading stays with the step above it. */
export function cutPlaybook( text: string ): Parts {
	const at = ( heading: string ) => {
		const i = text.indexOf( `\n${ heading }\n` );
		if ( i < 0 ) {
			throw new PlaybookError( `The playbook has no "${ heading }" heading, so Bench cannot cut it into skills.` );
		}
		return i + 1;
	};
	const rails = at( '## The rails' );
	const workflow = at( '## The workflow' );
	const ask = at( '## When to ask' );
	const steps = new Map<number, string>();
	const body = text.slice( workflow, ask );
	const heads = [ ...body.matchAll( /^### (\d+)\. .*$/gm ) ];
	heads.forEach( ( head, i ) => {
		steps.set( Number( head[ 1 ] ), body.slice( head.index, heads[ i + 1 ]?.index ?? body.length ).trimEnd() );
	} );
	return {
		// Without the title: each skill has its own.
		intro: text.slice( 0, rails ).replace( /^# .*\n+/, '' ).trimEnd(),
		rails: text.slice( rails, workflow ).trimEnd(),
		steps,
		ask: text.slice( ask ).trimEnd(),
	};
}

/** The three skills, as { name, text }. Fails when a step in the playbook belongs to no skill, or a skill names a step that is gone. */
export function siteSkills( playbook: string, playbookPath: string ): { name: string; text: string }[] {
	const parts = cutPlaybook( playbook );
	const owned: number[] = STAGES.flatMap( ( stage ) => [ ...stage.steps ] );
	const stray = [ ...parts.steps.keys() ].filter( ( n ) => ! owned.includes( n ) );
	const gone = owned.filter( ( n ) => ! parts.steps.has( n ) );
	if ( stray.length || gone.length ) {
		throw new PlaybookError( `The playbook's steps and Bench's skills disagree (${ [ ...stray.map( ( n ) => `step ${ n } is in no skill` ), ...gone.map( ( n ) => `step ${ n } is not in the playbook` ) ].join( '; ' ) }). Change STAGES in src/server/skills.ts with the playbook.` );
	}
	const others = ( name: string ) =>
		STAGES.filter( ( stage ) => stage.name !== name )
			.map( ( stage ) => `\`${ stage.name }\` (steps ${ stage.steps[ 0 ] } to ${ stage.steps[ stage.steps.length - 1 ] })` )
			.join( ' and ' );
	return STAGES.map( ( stage ) => ( {
		name: stage.name,
		text:
			`---\nname: ${ stage.name }\ndescription: ${ JSON.stringify( stage.description ) }\n---\n\n${ SKILL_MARK }\n\n` +
			`# ${ stage.title }\n\n` +
			`Steps ${ stage.steps[ 0 ] } to ${ stage.steps[ stage.steps.length - 1 ] } of Bench's playbook, with the rails that hold at every step. A step this file names but does not hold is in ${ others( stage.name ) }, beside this folder, or in the whole playbook at \`${ playbookPath }\`.\n\n` +
			`${ parts.intro }\n\n${ parts.rails }\n\n## The workflow\n\n` +
			stage.steps.map( ( n ) => parts.steps.get( n )! ).join( '\n\n' ) +
			`\n\n${ parts.ask }\n`,
	} ) );
}

export const skillFile = ( site: string, name: string ) => path.join( site, '.claude', 'skills', name, 'SKILL.md' );

/** Write a site's skills, or bring them up to this Bench's playbook. A file the owner wrote in their place is left alone. */
export function refreshSkills( site: string, playbookPath: string = siteTool( 'playbook.md' ) ): void {
	for ( const skill of siteSkills( fs.readFileSync( playbookPath, 'utf8' ), playbookPath ) ) {
		const file = skillFile( site, skill.name );
		let current = '';
		try {
			current = fs.readFileSync( file, 'utf8' );
		} catch {
			// none yet
		}
		if ( current && ! current.includes( SKILL_MARK ) ) {
			continue;
		}
		if ( current !== skill.text ) {
			fs.mkdirSync( path.dirname( file ), { recursive: true } );
			fs.writeFileSync( file, skill.text );
		}
	}
}
