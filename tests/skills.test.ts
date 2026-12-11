import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { siteTool } from '../src/server/bridge/studio-cli.js';
import { cutPlaybook, PlaybookError, refreshSkills, siteSkills, skillFile, SKILL_MARK, STAGES } from '../src/server/skills.js';
import { designSkillAbove } from '../src/server/studio/commands.js';

const file = siteTool( 'playbook.md' );
const playbook = fs.readFileSync( file, 'utf8' );

describe( "Bench's skills, cut from the playbook", () => {
	it( 'puts every step of the playbook in exactly one skill, whole', () => {
		const parts = cutPlaybook( playbook );
		const skills = siteSkills( playbook, file );
		expect( skills.map( ( s ) => s.name ) ).toEqual( STAGES.map( ( s ) => s.name ) );
		for ( const [ n, text ] of parts.steps ) {
			expect( skills.filter( ( s ) => s.text.includes( text ) ), `step ${ n }` ).toHaveLength( 1 );
		}
		// Nothing of the playbook is lost: the steps together are the workflow.
		const workflow = playbook.slice( playbook.indexOf( '\n### 1. ' ) + 1, playbook.indexOf( '\n## When to ask' ) ).trimEnd();
		expect( [ ...parts.steps.values() ].join( '\n\n' ) ).toBe( workflow );
		for ( const skill of skills ) {
			expect( skill.text ).toMatch( /^---\nname: bench-[a-z]+\ndescription: ".+"\n---\n/ );
			expect( skill.text ).toContain( '## The rails' );
			expect( skill.text ).toContain( '## When to ask' );
			expect( skill.text ).toContain( 'Never while drawing a first screen' );
			expect( skill.text.length ).toBeLessThan( playbook.length );
		}
		// An unnumbered heading stays with the step above it.
		expect( skills[ 1 ]!.text ).toContain( '### How different is different' );
		expect( skills[ 2 ]!.text ).toContain( '### 9. Review the design' );
	} );

	it( 'fails loudly when the playbook and the skills drift apart', () => {
		expect( () => siteSkills( playbook.replace( '\n## When to ask', '\n### 11. Something new\n\nWords.\n\n## When to ask' ), file ) ).toThrow( /step 11 is in no skill/ );
		expect( () => siteSkills( playbook.replace( '### 9. Review the design', '### Review the design' ), file ) ).toThrow( /step 9 is not in the playbook/ );
		expect( () => cutPlaybook( '# Nothing' ) ).toThrow( PlaybookError );
	} );

	it( "writes them in a site, rewrites its own, and leaves the owner's alone", () => {
		const site = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-skills-' ) );
		refreshSkills( site );
		const build = skillFile( site, 'bench-build' );
		expect( fs.readFileSync( build, 'utf8' ) ).toContain( SKILL_MARK );
		fs.writeFileSync( build, `${ SKILL_MARK }\nold` );
		fs.writeFileSync( skillFile( site, 'bench-review' ), '# Mine\n' );
		refreshSkills( site );
		expect( fs.readFileSync( build, 'utf8' ) ).toContain( '### 5.' );
		expect( fs.readFileSync( skillFile( site, 'bench-review' ), 'utf8' ) ).toBe( '# Mine\n' );
		// Bench's own skills are not what the studio refuses to draw beside.
		expect( designSkillAbove( path.join( site, 'designs', 'run' ) ) ).toBeNull();
		fs.rmSync( site, { recursive: true } );
	} );

	it( "refuses to draw beside a design skill's leftover agents", () => {
		const site = fs.mkdtempSync( path.join( os.tmpdir(), 'bench-agents-' ) );
		const agents = path.join( site, '.claude', 'agents' );
		fs.mkdirSync( agents, { recursive: true } );
		fs.writeFileSync( path.join( agents, 'my-own.md' ), '# Mine\n' );
		expect( designSkillAbove( path.join( site, 'designs', 'run' ) ) ).toBeNull();
		fs.writeFileSync( path.join( agents, 'impeccable-finish-reviewer.md' ), '# Theirs\n' );
		expect( designSkillAbove( path.join( site, 'designs', 'run' ) ) ).toBe( path.join( agents, 'impeccable-finish-reviewer.md' ) );
		fs.rmSync( site, { recursive: true } );
	} );

	it( 'keeps the design review to the built pages, in a new chat', () => {
		const review = siteSkills( playbook, file ).find( ( s ) => s.name === 'bench-review' )!.text;
		expect( review ).toContain( 'Run it in a new session' );
		expect( review ).toContain( 'start no other agents' );
		expect( review ).toContain( '.claude/agents/impeccable-*.md' );
	} );
} );
