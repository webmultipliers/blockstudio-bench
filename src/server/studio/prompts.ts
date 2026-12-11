/**
 * The words each studio process is started with. Bench writes them, so the
 * agent running the studio adds nothing of its own, and nothing about how
 * the theme is built reaches a designer.
 */
import { ROLL_AXES } from './roll.js';

export type Role = 'designer' | 'control' | 'critic';

const FILES = 'Work only in this folder. Read nothing outside it and ask for nothing else.\n\n';
const THUMB =
	'Write `thumb.html`: one free-standing HTML file with its own CSS inside it, showing the first screen of the home page as a visitor would meet it, at desktop width and at phone width. Use the real name, headline and words from `site.md`; write no placeholder text. Put `data-action` on the one link or button that is the main action. Load fonts by URL from where they are published. If the site is to have a dark mode, also write `thumb-dark.html`.\n\n';

export function studioPrompt( role: Role ): string {
	switch ( role ) {
		case 'designer': {
			const axes = Object.entries( ROLL_AXES )
				.map( ( [ axis, meaning ] ) => `- \`${ axis }\`: ${ meaning }\n` )
				.join( '' );
			return (
				`# Design a first screen\n\n${ FILES }` +
				"Read `site.md` (the site's brief), `brief.md` (the seven things a design cannot break, and what is open), `roll.json` and, if there is a `refs` folder, the pictures in it with `refs.json` beside it: the business's own photographs, and objects from museum collections dealt to you alone.\n\n" +
				`\`roll.json\` holds three constraints drawn at random for you alone. They are not a style; they are a starting position you did not choose.\n\n${ axes }\n` +
				'At least two of the three must be plain to see on the first screen. You may break one, if keeping it would harm the site.\n\n' +
				"The business's own photographs are the most important thing you are given: what the place, the work and the materials really look like. A collection object gives one thing only, named in its `attribute` (a colour relationship, the character of its lettering, how dense it is, how it is composed, a motif, a texture), with the reason it was chosen; take that and nothing else. None is a layout to reproduce or an image to redraw: decide what this site shows from `site.md`.\n\n" +
				THUMB +
				'Then write `notes.json`: `{"idea": "the design\'s one organising idea, in a sentence", "kept": {"headline": true, "field": true, "type_ratio": true}, "broke": "which constraint you broke, what you built instead and why, or an empty string", "refs": ["the id of each reference you drew on"], "fonts": ["each family and where it is published"]}`.\n'
			);
		}
		case 'control':
			return (
				`# Design a first screen\n\n${ FILES }` +
				"Read `site.md` (the site's brief) and `brief.md` (the seven things a design cannot break).\n\n" +
				'Draw the first screen you would expect a good site for this brief to have.\n\n' +
				THUMB +
				'Then write `notes.json`: `{"idea": "the design\'s one organising idea, in a sentence", "fonts": ["each family and where it is published"]}`.\n'
			);
		case 'critic':
			return (
				`# Choose two\n\n${ FILES }` +
				'Read `site.md` and `brief.md`. The pictures here are first screens proposed for that site, each as `<id>-desktop.png` and `<id>-phone.png`. You are told nothing else about them. `control` is the page anyone would have made; it is here to be measured against, and cannot be chosen.\n\n' +
				'Judge by what the pictures show, in this order:\n\n' +
				'1. Group the candidates by how the first screen is laid out: where the headline sits, what the image is and how much room it takes, how colour is used, how large the type is.\n' +
				"2. Cut any candidate that could be mistaken for `control` at a glance. If there is a `refs` folder, its pictures are what the designers were shown: the business's own photographs, and objects from museum collections. Cut any candidate that copies a collection object (redraws it, lifts its composition whole, or could be taken for it), and name the object in `reason`. Taking one quality from an object is the point; reproducing it is not. Using the business's own photographs is expected.\n" +
				'3. A candidate that is different but weak is the one most worth saving. If one change would mend it (the wrong words are the largest, a stretch of the screen is empty, the action sits too low), give it `refine` and say that change in `reason`: its designer gets one more try and you will see it again. Cut it only if it is hard to read throughout or careless.\n' +
				'4. Of those kept, choose the two that are furthest apart on at least two of: headline position, use of colour, type scale, what the image is made of. Two that show the same kind of image are one idea about what this site shows: if a candidate kept or sent to refine shows something else, wait for it and pick fewer for now. If none does, say in `apart` that the two share their image. Both must serve the brief.\n\n' +
				'Write `verdict.json`: `{"candidates": [{"id": "t1", "group": "a few words naming its layout group", "verdict": "kept", "reason": "one sentence"}], "picked": ["two ids"], "apart": "what each of the two does that the other does not"}`. `verdict` is `kept`, `refine` or `cut`. If fewer than two are worth choosing, pick fewer and say so in `apart`: the ones sent to refine come back, or another round is drawn.\n'
			);
	}
}

/** The second pass, written beside the pictures it is about after each render. */
export function refinePrompt( criticSays?: string ): string {
	return (
		`# Look, then change\n\n${ FILES }` +
		'`desktop.png` and `phone.png` are your `thumb.html` as a browser drew it, and `measured.json` is what was measured on it. Look at both pictures before you read your own file again.\n\n' +
		( criticSays ? `Someone who saw only the pictures said: ${ criticSays } Fix that first, and keep what makes this design unlike the others.\n\n` : '' ) +
		"Say what a designer from another field (a poster, a book, a building's signs) would change, then change it in `thumb.html`. Fix anything `measured.json` reports as failing. If it lists `habits`, a tool found marks of a page made by habit, not by decision; the tool is sometimes wrong. For each, change it, or keep it only if this design's idea needs it and say so in `notes.json` as `habits_kept`. Keep what `roll.json` asked for and what `notes.json` says you kept; update `notes.json` if either changes.\n"
	);
}
