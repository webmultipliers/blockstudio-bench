/**
 * What Bench asks you to paste into Claude in VS Code at each step. Every
 * prompt names folders in full, so it works whatever folder VS Code has
 * open, and points Claude at the site's CLAUDE.md, which says where to
 * write so Bench sees it.
 */
import type { StudioDetail } from '../shared/types';

const nameOf = ( id: string ) => ( id === 'control' ? 'the baseline' : `design ${ id.slice( 1 ) } (${ id })` );

function where( detail: StudioDetail ) {
	const site = detail.site?.dir ?? detail.target;
	return { site, run: detail.summary.dir, theme: detail.target, name: detail.site?.name || detail.title || 'this site' };
}

export function drawPrompt( detail: StudioDetail ): string {
	const w = where( detail );
	return `Draw the first screens for ${ w.name }.

Read ${ w.site }/CLAUDE.md first. Then follow every step in ${ w.run }/STEPS.md, in order: draw each design from its own PROMPT.md (a separate subagent per folder), measure, run the critic, measure again, and refine the survivors. Run the theme's commands from ${ w.theme }.

Don't pick a design. I choose in Bench.`;
}

export function redrawPrompt( detail: StudioDetail, ids: string[] ): string {
	const w = where( detail );
	return `In the design run ${ w.run }, redraw ${ ids.map( nameOf ).join( ', ' ) }: each from its own PROMPT.md, as ${ w.site }/CLAUDE.md says. They failed the checks; render.json in each folder says why. Then run \`npm run studio -- render ${ w.run }\` from ${ w.theme }. Leave the other designs alone.`;
}

export function changePrompt( detail: StudioDetail, id: string, change: string ): string {
	const w = where( detail );
	return `Change ${ nameOf( id ) } in ${ w.run }/${ id }. Read ${ w.site }/CLAUDE.md first.

What I want:
${ change.trim() }

Edit only ${ w.run }/${ id }/thumb.html and keep the design's idea unless I said otherwise. Then run \`npm run studio -- render ${ w.run }\` from ${ w.theme } and tell me in one line what you changed.`;
}

export function morePrompt( detail: StudioDetail ): string {
	const w = where( detail );
	return `Bench has rolled four more starting points in ${ w.run }. Read ${ w.site }/CLAUDE.md, then follow the "Second round" section of ${ w.run }/STEPS.md: draw the new designs, measure, and judge again.`;
}

/** The hand-off: build the real theme from what was chosen. */
export function buildPrompt( detail: StudioDetail, chosen: string[] ): string {
	const w = where( detail );
	const names = chosen.map( ( id ) => `${ nameOf( id ) } (${ w.run }/${ id })` );
	const two = chosen.length > 1;
	return `Build ${ w.name }'s site from the design I chose in Bench.

Work in ${ w.theme }. Read its AGENTS.md and docs/playbook.md first and follow them.

The design run is ${ w.run } (seed ${ detail.record.seed }). I chose ${ names.join( ' and ' ) }. The run is kept in docs/design/studio.json.

For ${ two ? 'each chosen design' : 'the chosen design' }:
1. Look at desktop.png and phone.png in its folder, and read its thumb.html and notes.json. That picture is the first screen: keep its idea, its layout and its type scale.
2. Write a proposal from it as the playbook says (concept, tokens, header, home sections, inner pages), and draw its sketch with \`composer design -- --answers=<file> --sketch=<name>\`.

Show me ${ two ? 'both sketches' : 'the sketch' }. When I say go, apply ${ two ? 'the one I choose' : 'it' } with \`composer design -- --answers=<file>\`, build the blocks it needs, and run \`composer check\` until it passes.`;
}
