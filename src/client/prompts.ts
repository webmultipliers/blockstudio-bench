/**
 * What Bench asks you to paste into Claude in VS Code at each step. Every
 * prompt names folders in full, so it works whatever folder VS Code has
 * open, and points Claude at the site's CLAUDE.md, which says where to
 * write so Bench sees it.
 */
import type { SiteSummary, StudioDetail } from '../shared/types';

const nameOf = ( id: string ) => ( id === 'control' ? 'the baseline' : `design ${ id.slice( 1 ) } (${ id })` );

function where( detail: StudioDetail ) {
	const site = detail.site?.dir ?? detail.target;
	return { site, run: detail.summary.dir, theme: detail.target, name: detail.site?.name || detail.title || 'this site' };
}

/** The first message in the chat: Claude reads the site's CLAUDE.md, asks for the brief and starts a run. */
export function startPrompt( site: Pick<SiteSummary, 'name' | 'dir'> ): string {
	return `Let's design the site for ${ site.name }. Read ${ site.dir }/CLAUDE.md first, then ask me what you need for the brief and start a design run.`;
}

/** For a run Claude stopped part-way through, or a chat that was closed. */
export function drawPrompt( detail: StudioDetail ): string {
	const w = where( detail );
	return `Carry on with the design run in ${ w.run } for ${ w.name }, from where it stopped. Read ${ w.site }/CLAUDE.md first and follow sections 3 and 4 (references, then draw, measure, judge). Don't redraw designs that are already drawn, and don't pick one: I choose in Bench.`;
}

export function redrawPrompt( detail: StudioDetail, ids: string[] ): string {
	const w = where( detail );
	return `In the design run ${ w.run }, redraw ${ ids.map( nameOf ).join( ', ' ) }: each from its own PROMPT.md, as ${ w.site }/CLAUDE.md says. They failed the checks; measured.json and REFINE.md in each folder say why. Then render the run as that file says. Leave the other designs alone.`;
}

export function changePrompt( detail: StudioDetail, id: string, change: string ): string {
	const w = where( detail );
	return `Change ${ nameOf( id ) } in ${ w.run }/${ id }. Read ${ w.site }/CLAUDE.md first.

What I want:
${ change.trim() }

Edit only ${ w.run }/${ id }/thumb.html and keep the design's idea unless I said otherwise. Then render the run as ${ w.site }/CLAUDE.md says and tell me in one line what you changed.`;
}

export function morePrompt( detail: StudioDetail ): string {
	const w = where( detail );
	return `Bench has rolled four more starting points in ${ w.run }. Read ${ w.site }/CLAUDE.md, then hand them references, draw the new designs (t5 to t8), measure and judge again as its sections 3 and 4 say. The steps printed for this round are at the end of ${ w.run }/STEPS.md.`;
}

/** The hand-off: one proposal per design chosen, sketched where Bench shows it, with what Claude still needs written down. */
export function buildPrompt( detail: StudioDetail, chosen: string[] ): string {
	const w = where( detail );
	const names = chosen.map( ( id ) => `${ nameOf( id ) } (${ w.run }/${ id })` );
	const two = chosen.length > 1;
	const letters = chosen.map( ( _, i ) => String.fromCharCode( 97 + i ) );
	return `Build ${ w.name }'s site from the design${ two ? 's' : '' } I chose in Bench.

Work in ${ w.theme }. Read its AGENTS.md and docs/playbook.md first and follow them.

The design run is ${ w.run } (seed ${ detail.record.seed }). I chose ${ names.join( ' and ' ) }. Bench recorded the pick in docs/design/studio.json; everything about the designs is in the run folder.

My choice in Bench is my pick. Write ${ two ? 'one proposal for each of the two designs I chose' : 'one proposal, from the design I chose' }, and none from a design I didn't choose:
1. Look at desktop.png and phone.png in ${ two ? 'each design\'s' : 'its' } folder, and read thumb.html and notes.json. That picture is the first screen: keep its idea, its layout and its type scale.
2. Write ${ two ? 'each' : 'the' } proposal as the playbook says (concept, tokens, header, home sections, inner pages) and draw its sketch with \`composer design -- --answers=<file> --sketch=<name>\`, naming the sketch${ two ? 'es' : '' } ${ letters.join( ' and ' ) }. Bench shows docs/design/<name>.html to me as soon as it is written, so I look at ${ two ? 'them' : 'it' } there.
3. Write ${ w.run }/PROPOSALS.md for me, in plain words: a short paragraph per proposal (what a visitor sees first, the layout, the home sections, type, imagery), what you assumed, and a "## Questions" section with only what you need from me before building (how people get in touch, missing facts). Bench shows this file beside the sketch${ two ? 'es' : '' }.

Then ask me those questions here, in one short message. When I've answered${ two ? ' and said which proposal' : ' and said go ahead' }, apply it with \`composer design -- --answers=<file>\`, build the blocks and pages it needs, and run \`composer check\` until it passes. Bench then lets me try the site in a local WordPress.`;
}

/** Step 5: go ahead with a proposal once the owner has answered Claude's questions. */
export function approvePrompt( detail: StudioDetail, name: string, answers: string ): string {
	const w = where( detail );
	const said = answers.trim();
	return `Go ahead with proposal ${ name.toUpperCase() } (${ w.theme }/docs/design/${ name }.html) for ${ w.name }.${ said ? `

My answers to your questions:
${ said }` : '' }

Apply it with \`composer design -- --answers=<its file>\`, build the blocks and pages it needs, and run \`composer check\` until it passes. Commit the work in ${ w.theme } when the check passes, and tell me in one line when it is done.`;
}

/** Step 5: change a proposal's sketch before building. */
export function reviseProposalPrompt( detail: StudioDetail, name: string, change: string ): string {
	const w = where( detail );
	return `Change proposal ${ name.toUpperCase() } for ${ w.name } before building it.

What I want:
${ change.trim() }

Update its answers file and redraw the sketch with \`composer design -- --answers=<its file> --sketch=${ name }\` (Bench shows ${ w.theme }/docs/design/${ name }.html again when it changes), update ${ w.run }/PROPOSALS.md to match, and tell me in one line what changed. Don't apply it yet.`;
}
