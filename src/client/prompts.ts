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

/** The hand-off: one proposal from the design chosen, sketched where Bench shows it, with what Claude still needs written down. */
export function buildPrompt( detail: StudioDetail, chosen: string ): string {
	const w = where( detail );
	return `Build ${ w.name }'s site from the design I chose in Bench.

Work in ${ w.site }. Read its CLAUDE.md first: it gives the \`studio\` command. Then follow the bench-propose skill (${ w.site }/.claude/skills/bench-propose/SKILL.md; read that file if this session has not loaded the skill) and read ${ w.theme }/AGENTS.md.

The design run is ${ w.run } (seed ${ detail.record.seed }). I chose ${ nameOf( chosen ) } (${ w.run }/${ chosen }). Bench recorded the pick in ${ w.site }/design/pick.json; everything about the design is in that run folder.

My choice in Bench is my pick, so write one proposal, from that design only:
1. Look at desktop.png and phone.png in its folder, and read thumb.html and notes.json. That picture is the first screen: keep its idea, its layout and its type scale.
2. Write the proposal as that skill says (concept, tokens, header, home sections, inner pages) as ${ w.site }/design/answers.json, and draw its sketch with \`studio design --answers=design/answers.json --sketch=${ chosen }\`. Bench shows design/${ chosen }.html to me as soon as it is written.
3. Write ${ w.run }/PROPOSAL.md for me, in plain words: what a visitor sees first, the layout, the home sections, type and imagery, what you assumed, and a "## Questions" section with only what you need from me before building (how people get in touch, missing facts). Bench shows it beside the sketch.

Then ask me those questions here, in one short message. When I've answered and said go ahead, follow the bench-build skill (${ w.site }/.claude/skills/bench-build/SKILL.md): apply it with \`studio design --answers=design/answers.json\`, build the blocks and pages it needs in ${ w.theme }, and run \`studio check\` until it passes. Bench then lets me review the site in a local WordPress.`;
}

/** Step 4: go ahead with the proposal once the owner has answered Claude's questions. */
export function approvePrompt( detail: StudioDetail, name: string, answers: string ): string {
	const w = where( detail );
	const said = answers.trim();
	return `Go ahead with the proposal (${ w.site }/design/${ name }.html) for ${ w.name }.${ said ? `

My answers to your questions:
${ said }` : '' }

Read ${ w.site }/CLAUDE.md for the \`studio\` command and follow the bench-build skill (${ w.site }/.claude/skills/bench-build/SKILL.md; read that file if this session has not loaded the skill). From ${ w.site }, apply it with \`studio design --answers=<its file>\`, build the blocks and pages it needs in ${ w.theme }, and run \`studio check\` until it passes. Commit the work in ${ w.theme } when the check passes, and tell me in one line when it is done.`;
}

/** Step 4: change the proposal's sketch before building. */
export function reviseProposalPrompt( detail: StudioDetail, name: string, change: string ): string {
	const w = where( detail );
	return `Change the proposal for ${ w.name } before building it.

What I want:
${ change.trim() }

Update its answers file and redraw the sketch with \`studio design --answers=<its file> --sketch=${ name }\`, from ${ w.site } (Bench shows ${ w.site }/design/${ name }.html again when it changes), update ${ w.run }/PROPOSAL.md to match, and tell me in one line what changed. Don't apply it yet.`;
}

/**
 * Step 6: a design review of the built pages by a reviewer that did not build them (the playbook's step 9).
 * Meant for a new chat: pasted into the chat that drew and built the site, it inherits that chat's
 * design run and its agents, and the review is no longer by someone who did not build the pages.
 */
export function reviewPrompt( detail: StudioDetail, url: string ): string {
	const w = where( detail );
	return `Review the design of ${ w.name }'s built site, which is running at ${ url }. This is a review of the built pages only: don't draw, roll, refine or judge designs, don't open the design run in ${ w.site }/designs/, and don't use the bench-propose or bench-build skills.

Work in ${ w.site }. Read its CLAUDE.md, then follow step 9 ("Review the design") of the bench-review skill (${ w.site }/.claude/skills/bench-review/SKILL.md; read that file if this session has not loaded the skill) exactly: install the review skill it names, run its critique and its audit once per page, on the home page and on the page the main action leads to, each run covering desktop and phone width (four runs in all). The critique starts its own two reviewers; start no other agents. Answer the questions it ends with yourself, by the rules in step 9, and run none of the other commands it suggests. Fix what step 9 says to fix the theme's way, and keep what is a decision of the design I picked. Don't restyle anything I chose, and ask me before a fix that changes what I saw in the sketch.

When \`studio check\` passes again, run \`studio test\` (the site's browser tests, desktop and phone, against ${ url }) and fix what fails. Then remove what the skill installed as that step says and tell me, in plain words: what the review found, what you fixed, what you kept and why, and how many browser tests passed and failed.`;
}
