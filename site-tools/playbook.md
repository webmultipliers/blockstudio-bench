# Playbook: from a prompt to a site

For an agent (or a person) handed a short brief, such as "a farm-to-table
restaurant in Portland called Hearth & Vine", who has to turn a site
Bench made into that site. Bench's playbook: it lives in Bench
(`site-tools/playbook.md`), not in the theme. Paths below are from the
site's folder: `theme/` is the WordPress theme (blockstudio-theme, renamed
for the site) and `design/` holds the site's design (`design.json`, the
pick, the sketches). Read `theme/AGENTS.md` first, `theme/docs/methods.md`
before you write a block, and `theme/docs/lessons.md` (the theme's) or
Bench's `site-tools/lessons.md` (designing sites) when a rule surprises
you. When this file and the code disagree, the code and `studio check`
win.

`studio` is Bench's command, `node "<bench>/dist/bin/studio.js"`; the
site's `CLAUDE.md` gives it in full. `composer ...` commands run in
`theme/`.

The theme gives you rails: tokens, templates, checks, accessibility,
deploys. Its blocks are worked examples of the methods, not parts to
assemble a site from (in a new site they sit in `theme/reference/`,
outside the running theme). A site that comes out as the boilerplate in new
colours has failed, however green its checks are.

## The rails

Never break these. `theme/AGENTS.md` has each in full; they are listed here
because a site built without them fails late and expensively.

1. **Nothing about the look comes with the theme.** There is nothing to
   pick from: every colour, typeface, size and section is decided for the
   site in front of you, from its brief and its concept (step 3).
   `design/design.json` records what the site is about and how it is put
   together; `studio check` holds the theme to it.
2. **`theme.json` is the only place a value lives.** No colour literal
   anywhere else (the check fails); no new CSS file for something a token
   or a block already does.
3. **Everything is a file.** Pages in `pages/`, templates in `templates/`,
   parts in `parts/`, patterns in `bs-patterns/`, blocks in `blockstudio/`,
   links in `inc/nav.php`. Nothing is built by clicking in wp-admin.
4. **Pages reach WordPress only through the deploy's sync**
   (`scripts/post-deploy.sh`). Never write page content into the database.
5. **No build step.** No bundler, no CSS compile. Tailwind classes go
   literally in markup and Blockstudio compiles them on the server.
6. **Dark mode is a second palette** in `theme.json` (or none, for a
   light-only scheme), never `dark:` variants.
7. **JavaScript only enhances.** Every page works without it.
8. **Copy states facts.** No invented testimonials, client logos, awards,
   counts, prices, opening hours, addresses or quotes, and no stock photos.
   An empty-looking section is not a reason to make one up: leave it out,
   or write copy that is true without a source. Never print the gap
   itself ("Date coming soon", "Names coming soon", "TBA"): a visitor
   reads it as a site that is not finished, and `studio check` fails on it.
9. **Done means green**: `studio check` and the browser tests pass. A
   site that looks right and has not been checked is not done.

## The workflow

Work through it in order. Each step ends in files.

### 1. Read the brief

Write down, in one place you will put in the pull request:

- the business, its name exactly as given, and what a visitor should do
  (book, call, enquire, read, buy elsewhere);
- the pages the site needs (usually 3 to 6);
- what the brief says, or implies, about look and voice;
- every assumption you made, so the owner can correct it.

### 2. The site's folder

Bench made it: it downloaded the newest theme release into `theme/`, ran
`studio new-project` (the namespace renamed everywhere, the boilerplate's
content blocks, header, footer and patterns moved to `theme/reference/`
(see step 5), the sample About page removed) and wrote
`design/design.json` with `status: "new"`, so `studio check` fails until
step 4. Nothing here is done by hand.

`design/design.json` keeps the theme release the site started from
(`origin`). `studio design` prints it and, when a newer release is out,
says so. Rules that changed since still apply at the end, so read the
theme's changelog and bring them in before sketching, not after.

### 3. Propose designs, and wait

A design is a **concept** first: one organising idea, said in a
sentence, that decides at least three of what the first screen shows,
the order of the page, how the main action is treated and what the
imagery is. It need not be an object or a place. A page built on one
huge word, on a field of one colour, on the owner's photographs, on a
single number from the brief or on how the business's day runs has a
concept as much as one built on a thing from the trade; a concept that
turns the page into a paper document from the trade is the habit, and
it is used only when a first screen drawn that way wins on its merits
(below). From the concept come three to six **moves**, things a visitor
can see and point at, each with the place it shows and the block that
carries it. Type and colour serve the concept, not the other way round.

#### Draw first screens before you decide

Two proposals written by one agent in one sitting are one idea twice:
the same reading of the brief, the same habits, and everything this
repository says about tokens and blocks already in mind. So the first
screens are drawn before the concept is settled, by processes that know
none of it, and the proposals are written from what was drawn.

Bench's design studio draws them; how it is run is in the site's
`CLAUDE.md`. When the owner picks in Bench, two files land in `design/`:

- `design/pick.json`: the pick alone, as `seed`, `picked`,
  `made_by` and `picked_at`. The designs themselves stay in the run
  folder in `designs/`. The next `studio design --answers` records `seed`
  and `picked` in `design.json` as `roll`.
- `design/lineage.json`: every input the designers were shown, with
  its rights. A reference never ships (the check fails if one is marked
  `ships`); an owner's photograph that ships needs a `credit`, and
  `studio design --credits` writes `theme/pages/credits` from them.

How many proposals depends on who chose. When the owner chose a design
in Bench, that choice is their pick: write **one proposal, from that
design only**, and name its sketch after it (`--sketch=t3`). Never add
one from a design they did not choose, which would ask them the same
question again. Show it and its sketch, ask only for what the build
still needs (how people get in touch, facts the brief left out), and go
on once the owner says yes. Without Bench, write two, from two first
screens in different layouts, and the owner picks between them. A proposal never grows
from a baseline the studio drew only for comparison.

A site of one page, or an owner who has already given the design, skips
the studio: say so with the proposals. What follows applies to a
proposal however it was reached, and it is where the rails come back:
a thumbnail is a picture of a first screen, and the proposal is that
picture made into something this theme can build.

A move can be an ornament (a sawn edge on a bar, a mark beside a
heading), but ornaments alone give the familiar page in new clothes:
full-width bands, each a centred column with its heading at the top
left. So at least one move is about **how the page is laid out**,
taken from the concept: what crosses the column, where the image sits
against the words, what the grid is, how one section meets the next
("the prices run down the left edge of every section"; "each section
starts on a full screen of one colour"; "the headline runs off the
right edge and the next section finishes it"). The sketch draws it, and
the build keeps it at phone width.

The concept does not stop at the home page. At least one move is on an
inner page, carried by a block that page has of its own, which does
there what the concept does on the home page. A
home section placed again does not count, and neither do the title and
text column every inner page stands in: without such a move, every
inner page comes out as a title, a column of prose and a home block
repeated.

The opening is where the concept is seen first, so the headline and
whatever carries the concept share the first screen, at desktop and at
phone width. A headline on an empty ground with the image in a strip
below it has put the concept second. On a phone that usually means a
shorter lede, the image behind or beside the headline, or the image
first; check the phone screenshot of the sketch, not only the desktop
one.

How the opening is arranged is a decision too. The habit is a headline at
the top left, a paragraph, a button beside an underlined link, and the
art to the right or below: the familiar page again, whatever the art.
Take the arrangement from the concept and from the thumbnail the
proposal grew from, and when there are two, do not give both the same one. The header already carries the
main action on a phone, so the opening does not repeat it there as the
next thing on the screen.

Two proposals are two decisions, not one page in two skins. Both use
the same real headline, the same main action and the same piece of
evidence from the brief, so what differs is the design. The home page's
sections are part of that design: which questions it answers, in what
order and how many come from each concept, so two proposals with the same
outline in the same order have made one decision twice. For each, say in
one sentence what a visitor sees first, what they learn from it, and why
that makes the next step easier. If the difference could not be described
with the name and the colours hidden, redo one before sending either.

A home page is as long as what the brief can support. For each section
you propose, name the visitor's question and the fact, object or
instruction from the owner that answers it. Two sections resting on the
same evidence are one section; a section with none is left out, or the
material is asked for. No outline is supplied: the sections, their order
and their number come from this business, and a home page need not walk
a visitor down to one request. The same goes for imagery: say what each
image is for, and check it is a kind the site can carry (methods,
section 9). A drawing is one the method can draw ("What can be drawn");
a concept whose object can only be shown as a
likeness (the instrument, the dish, the building) shows it as a slot
for the owner's photograph, designed and captioned, with diagrams and
marks around it; a sketch that draws the likeness is redone before it
is sent.

Write the proposals (one, from the design the owner chose in Bench;
otherwise two), each with:

- the concept, what stands in for photographs, and what it avoids;
- the moves, and the header: what it is for this site and why;
- its tokens (below), and where each choice came from;
- the home page as jobs, with the block you would write for each;
- a **sketch**: `studio design --answers=a.json --sketch=a` writes
  `design/a.css` (this proposal's tokens and fonts; it says what is
  missing or below its contrast floor) and
  `design/a.html`, which starts with short names for the tokens, a
  reset and the concept's moves as comments. Draw the header, the opening
  and one home section in it as plain HTML, with the art, and below them
  the top of the inner page a move is on; every move in the header, on
  the home page or on that page is drawn, so the owner judges what
  the concept says and not a description of it. It changes nothing else,
  so two sketches sit side by side. Send the owner screenshots of each,
  taken at the same two widths (desktop and phone).

#### Decide the tokens

Each proposal carries its own `tokens`: the design's values, in
theme.json's own shape (`settings` and `styles`), laid over theme.json
when the proposal is applied. The boilerplate's theme.json shows the
shape and the names; its values are the demo's, and a site keeps none of
them by default. Decide each from the concept and the brief. Ask what
the concept needs of each: which colour has to cover a whole screen and
still hold text, how large the largest line has to go, how tightly the
page is set. A proposal grown from a thumbnail starts from the colours,
families and sizes that thumbnail used, corrected until the pairs pass.

- **Colour** (`settings.color.palette`): nine roles, a `#hex` each.
  `base` is the page and `surface` a quiet band on it; `contrast` is the
  text and `muted` the secondary text; `line` is rules and borders;
  `primary` is links and the main button, with `on-primary` for words on
  it; `accent` is the second colour, with `on-accent` for words on it.
  Start from what the business already has (a sign, a product, a
  material, a logo) and from the concept, not from a favourite.
  `settings.custom.dark` holds the same nine for the dark palette and
  `settings.custom.scheme` says how the two are used: `light-dark` (light,
  with a switch), `light` (set `custom.dark` to `null`) or `dark` (always
  dark on screen and in the editor; the light palette is what prints).
  The pairs in `settings.custom.contrast` are measured: when one fails,
  change a colour, never the floor. Seven are always required (text and
  secondary text on the page and on the quiet band, the words on
  `primary` and on `accent`, and `primary` on the page at 3:1 for the
  focus ring). `primary` and `accent` must also pass as text on `base`
  and `surface` once they are set as a text colour: links are `primary`
  until the proposal's `styles` say otherwise, so a `primary` meant only
  as a bright ground sets links in another role.
- **Type** (`settings.typography.fontFamilies`): three families, `sans`
  (running text), `display` (headings) and `mono` (code: theme.json sets
  `<code>` and `<pre>` in it). Choose the typefaces this business would be
  set in. `mono` is not a label face: small labels, dates and figures are
  set in the site's own families unless the concept is about something
  typed or stamped, and a system stack is enough for code. A monospaced label in
  spaced capitals on every site is the same detail on every site. Any font under an open licence will do:
  put its `.woff2` (a variable file and the Latin subset, where they
  exist) in `assets/fonts/` with its licence file beside it, and name it
  in the family's `fontFace` (`"src": ["file:./assets/fonts/<file>"]`). A
  system stack needs no file. `studio design --prune` deletes font
  files theme.json no longer names. The Lighthouse budget
  (`tests/lighthouse-budget.json`) allows three font files, 100 KB
  together: one variable file per family, or an italic in place of one
  family's file with that family on a system stack.
- **Sizes** (`settings.typography.fontSizes`): six, `small`, `medium`,
  `large`, `x-large`, `xx-large`, `huge`. Each has a `size`; the larger
  ones a `fluid` `min` and `max` so they shrink on a phone. How far
  `huge` is from `medium` is a decision: a poster and a ledger differ
  here more than anywhere.
- **Space** (`settings.spacing.spacingSizes`): six steps, `xs` to `xxl`,
  and the two widths in `settings.layout` (`contentSize`, `wideSize`).
- **Shape**: `settings.custom.radius` (`sm`, `md`, `lg`, `full`; `0` is
  a value), `settings.shadow.presets` (`sm`, `md`; `none` is a value) and
  `settings.custom.heading` (weight, case, tracking, line height).
- **Styles**: `styles.elements.button` is every button and button-looking
  link on the site, `styles.typography.lineHeight` the running text.
  Change anything else in `styles` the concept needs (links, captions,
  quotes, separators).

The tool checks only that each name has a value and that the contrast
pairs pass. Whether the values are right for this business is your
judgement and the owner's.

Then **wait for the owner's pick.** Never choose for them, even when one
looks obvious. If they reject what you sent, ask what they disliked and
propose again (with Bench, they can choose other designs there). If a
proposal is weak in your own judgement, say so and redo it before
sending it.

### 4. Land the design

Write an answers file with what the owner chose, then apply it:

```json
{
	"site": { "name": "Hearth & Vine", "business": "A farm-to-table restaurant in Portland.", "action": { "label": "Book a table", "url": "/visit/" }, "contact": { "method": "phone", "value": "503 555 0142" } },
	"concept": {
		"idea": "<the design's one organising idea, in a sentence>",
		"stands_in": "<what the imagery is, and what is owed by the owner>",
		"avoids": "<what this site must not look like>",
		"moves": [
			{ "what": "<a thing a visitor can see and point at>", "where": "home#open", "block": "<the block that carries it>" },
			{ "what": "<one about how the page is laid out>", "where": "header", "block": "<the header block>" },
			{ "what": "<one on an inner page>", "where": "menu", "block": "<a block that page has of its own>" }
		]
	},
	"voice": "<how the site speaks, in a sentence>",
	"tokens": {
		"settings": {
			"color": { "palette": [ { "slug": "base", "name": "Base", "color": "#<hex>" }, "... the other eight roles" ] },
			"custom": { "dark": null, "scheme": "light", "radius": { "sm": "<size>", "md": "<size>", "lg": "<size>", "full": "9999px" } },
			"typography": { "fontFamilies": [ "... sans, display, mono" ], "fontSizes": [ "... six sizes" ] }
		},
		"styles": { "elements": { "button": { "border": { "radius": "<size>" } } } }
	},
	"header": { "block": "<the header block>", "action": true },
	"footer": { "block": "<the footer block>" },
	"inner": { "title": "<the block for a page's title>", "body": "<the block for its column of words>" },
	"reuse": { "faq": "<why this reference block is right unchanged>" },
	"home": {
		"entries": [
			{ "id": "open", "block": "<block>", "job": "<what this section does for a visitor>" },
			{ "id": "<id>", "block": "<block>", "job": "<...>" },
			{ "id": "questions", "block": "faq", "job": "<...>" }
		]
	},
	"pages": [
		{ "slug": "menu", "title": "Menu", "purpose": "<what the page is for>" },
		{ "slug": "visit", "title": "Visit", "purpose": "<...>", "plain": "<why a title and a column are enough here>" }
	]
}
```

```sh
studio design --answers=answers.json --apply
```

The rules the check holds a designed site to (`status: "set"`):

- **A concept with three to six moves**, each naming a block of this
  site's and where it shows (`header`, `footer`, `home#<entry id>` or a
  page slug). The block must be placed there. One of them is on an inner
  page, in a block that is neither a home section nor the inner frame.
- **The header and the home page's opening are always the site's own.**
  `header.block` and the first home entry never name a reference block.
- **Other home sections are the site's own by default.** A reference
  block used unchanged is named in `reuse` with the reason, and at most a
  third of the home sections may be reused ones. A site section wrapped
  in the boilerplate's band counts as a band, not as the site's.
- **A job is not the boilerplate's.** A home entry whose `job` is the
  sentence Bench's `site-tools/reference.json` gives for a reference block is
  that block with a new name.
- **Every other page** has a section from a block of this site's (one
  written for it, or one shared from the home page with `shares` and the
  reason), or is `plain` with the reason. The two blocks that frame every
  inner page (`inner.title`, `inner.body`; `theme/docs/methods.md`, section 7)
  are not such a section.

Two things the seed carries that no check can supply:

- **`site.contact`**: how people reach the business (`method`: `email`,
  `phone`, `form`, `address` or `none`; `value`: the address, the number,
  or the page the form is on). The page the main action leads to needs
  it. If the brief does not say, ask (see "When to ask"); the seed cannot
  be applied without it, and `none` is an answer the owner gives.
  `--apply` writes it to `theme/site.json`, which the theme zip carries;
  a block that shows it prints it with the theme's `Site\contact()`
  (`\Hearthvine\Site\contact()` after the rename: the method, the value
  and a ready `href`), and the check fails a block or part that types
  the value itself.
- **`site.name`** becomes the site's title on deploy: `--apply` writes it
  to `theme/scripts/deploy.json`, which the theme's
  `scripts/post-deploy.sh` reads. Spell it the way the header should.

The answers file is the input (keep it in `design/`). Everything in it
but `tokens` becomes `design/design.json`, which is all the check reads; re-running `--answers`
rebuilds it. The tokens are laid over `theme.json` (a list, such as the
palette, replaces the whole list; `null` removes a key), and from then on
a value is changed in `theme/theme.json`, followed by `composer tokens`.
Nothing is filled in for a site: a proposal without tokens, with a name
missing, or with a pair below its contrast floor is refused whole, and
nothing is written. A relative path is read from the folder you typed
the command in.

`--apply`:

- with `--answers`, writes the proposal's tokens to `theme.json`; always
  regenerates `tailwind.css` (with the theme's own `scripts/tokens.php`);
- moves each `reuse` block back from `theme/reference/` to `blockstudio/`, with
  the component it renders;
- points `parts/header` and `parts/footer` at the seed's blocks;
- writes a stub in `blockstudio/` for every block the seed names that
  does not exist yet. A stub holds a `[design: ...]` line with the block's
  job, and the check fails while one is left. The two that frame the
  inner pages (`page-title` and `page-body` unless the answers name
  them) already work as stubs;
- scaffolds `pages/home/index.php` from `home.entries`, once, in a new
  project whose home page is still exactly the file
  `studio new-project` left; a home page anyone has edited is kept,
  and the check then says where it and the seed disagree. It creates
  missing pages inside the title and text column blocks, with
  `[write: ...]` markers where copy goes. It never rewrites a page after
  that; to change the story later, edit the page and the seed together;
- lists the site's blocks on `pages/stylebook`, under the tokens, once
  (not the home page's opening, which carries that page's `<h1>`).

Read what it prints: the list of what is left.
Commit `theme/theme.json`, `tailwind.css` and the fonts together (the
theme is its own git repository; `design/` is the site's record, beside
it).

### 5. Design the site's blocks

Every block the seed names is one you design: `blockstudio/<name>/`, one
job, drawn from the concept. Replace each stub.

**Read `theme/docs/methods.md` first.** It is the nine methods a block is made
by here (one job, fields with defaults, classes written out and variants
by data attribute, every value a token, no JavaScript needed, the header's
landmarks, full width, content once, drawn art), each shown in a
reference block with a screenshot.

`theme/reference/blockstudio/` holds the boilerplate's blocks (`hero`,
`section`, `features`, `cards`, `media`, `steps`, `gallery`, `quote`,
`faq`, `cta`, `site-header`, `site-footer`, `placeholder`) and
`theme/reference/bs-patterns/` its patterns. WordPress and Blockstudio do not
load that folder. They show **how**; what a block looks like, how it is
laid out and what it is called come from the site's concept.

Work in this order, because the first three decide whether the site is
its own:

1. **The header** (`header.block`). Methods, section 6, lists what the
   browser tests hold any header to.
2. **The home page's opening.** The move a visitor sees first.
3. **The other blocks the moves name**, the inner page's one included,
   then the rest of `home.entries`,
   then the footer, then the inner pages' title and text column
   (methods, section 7).
4. Look at the home page beside the sketch the owner picked, at desktop
   and phone width. Where they differ, the page is wrong or the owner
   hears why. Then look at it with the words blurred: if every section
   is the same band (a full-width ground, a centred column, a heading at
   its top left) the layout move has been lost.

Do not copy a reference block and rename it: the check compares markup
(the same elements in the same order with the same classes fails). To
use one exactly as it is, name it in `reuse` with the reason and apply
again. Do not wrap the site's sections in the reference `section` band:
the check counts a wrapped section as the band.

**Imagery.** A site's imagery is whatever its concept calls for: a
field of colour, type, the owner's photographs, a pattern, a drawing,
or none. Methods, section 9, has the rule for each. What stands in until the owner's photographs arrive is drawn
for this site, from `concept.stands_in`, where the method can draw it,
and is a designed slot for the photograph where it cannot. The same
section says how it is made; what can be drawn and the bar it has to
meet are below. No check measures that bar: whether
art is good is a judgement the owner makes at the sketch and again at
the finished page, and the pull request shows the art in light and dark.
Run `npm run lighthouse` with the art in place.

Content shown on more than one page (a product range on the home page
and on its own page) lives once (methods, section 8).
Living once is not showing twice. When the home page summarises
something an inner page covers in full, the inner page shows the full
version and the summary links to it; it does not open with the summary
and then say the same things again below. Two pages share a block when
they show the same thing for the same reason (a product range on the
home page and on the order page), not to fill a page.

#### What can be drawn

The method draws diagrams, not likenesses: a few straight lines, circles
and arcs on a coarse grid, in one stroke. That is enough for a plan, a
section, a schedule, a scale or a ruler, a count, a map, a mark, lettering,
or the business's process as boxes and lines. It is not enough for a
likeness of a thing: an instrument, a tool, a vehicle, a building, food,
an animal, a person, a hand. Those are recognised by curves that have to
be right, and a drawing that gets them almost right looks wrong to the
people the site is for.

Before drawing, ask of each piece of art:

- **Can it be drawn on the 600 by 400 grid in about a dozen elements,
  with a ruler and a compass?** A pipe with holes along it, yes; the horn
  those holes are in, no.
- **Is it a diagram of the object or a picture of it?** Draw the parts
  the work is about (the holes, the seams, the layers, the steps) and
  leave out the outline that says what the whole thing looks like.
- **Would someone who knows the object wince?** If the answer might be
  yes, it is not drawn.

When the site's object fails these, it is a photograph owed, not a
drawing to attempt. Ask the owner for it, and design the slot it will fill: a frame at the photograph's shape, in
the site's own rules and type, with a caption that says what will be
there ("Fig. 2: the bench, keys off"). The drawn art then works around
it: the measures, labels and marks that a diagram can carry. A slot that
is plainly waiting for a photograph reads as intended; a drawing that
almost works reads as a mistake.

The bar for a site's art, where it draws any:

- it is a diagram or a mark the method can draw, not a likeness (above);
- it comes from the site's own idea. A wave, a grid or a dot
  pattern that would suit any business does not count;
- it appears in at least two places on the home page, in different forms
  (a scene in the opening and a small mark on a section; two scenes in
  one hand);
- every colour is a token, so it follows the palette and the dark palette.

Blocks the templates already place, so a page never needs them:
`brand`, `theme-toggle`, `list-intro`, `author-intro`, `category-intro`,
`tag-intro`, `date-intro`, `post-meta`, `post-nav`, `empty-state`,
`search-form`, `attachment`, `stylebook`.

After adding blocks or pages: `composer agents` in `theme/`, and commit
`theme/docs/blockstudio-contract.md`. Add any block written since `--apply` to
`pages/stylebook/index.php`, so the owner sees each one beside the
tokens.

### 6. Pages and navigation

- `pages/home` is the front page and `pages/blog` the posts page; keep
  those names. Delete `blog` only if the site has no posts, and say so.
- Keep `pages/stylebook` (private; it is how the owner checks the design).
- Inner pages carry the concept too, by the rule in step 4. The owner
  judges them as well as the home page.
- A site whose content is posts (reviews, articles, news): the posts page
  and a single post are where the main action leads, so they are designed
  like any page the owner judges, on the grid of the opening, not left to
  the boilerplate's centred column. A post ends with the site's own way on
  (the next piece, the way back to the list), not only the theme's
  previous and next links. Leave `core/comments` out of the single
  template unless the brief asks for comments, and name that in the
  assumptions either way: a stock "Leave a Reply" form under a post is
  the boilerplate speaking.
- Categories and tags the design relies on (a block that lists sections,
  a label read from a tag) live in the database, and the theme's deploy
  does not make them: a fresh install of the zip has none. Each block that
  reads one works without it, and the report lists every term with its
  name and slug as setup the live site needs.
- Links go in `inc/nav.php` (`primary` for the header, `footer`).

### 7. Write the copy

#### Facts before the build

Before writing a block, list the facts the main action needs: what a
visitor must find on the page it leads to to do what they came for (the
date and hours for an event, the prices and booking link for a class,
the address and opening hours for a shop), and how they get in touch.
Each one is either in the brief or the owner's answers, or it is a
question in `PROPOSAL.md`'s `## Questions`.

When the owner says go ahead without answering them, ask once more,
naming each fact the main action needs and what the page will lack
without it. Do not build stand-ins for them. If they still have none:

- leave each unknown out, and the section or page whose point it is
  (a list page with nothing to list is not a page);
- say plainly, in the report and its first line, that the site is a
  draft: which facts are missing and which page cannot do its job yet.
  The checks passing does not make it done (step 10).

In the seed's `voice`, everywhere: short paragraphs, concrete words, the
business name spelled the same way. Specific advice the brief did not give
(care instructions, timings, measurements) goes in the seed's
`assumptions` for the owner to confirm, like prices and hours. Replace every `[write: ...]` (the
check fails while one is left). Each home section does the `job` the seed
gives it.

#### Words that read as machine-made

Copy written by a model drifts to the phrasing that would fit any
business, and a visitor hears it. One of these proves little; several on
a page is the sound of nobody having decided. Read every page for them
before step 8:

- **A word standing in for a fact.** "Seamless", "effortless",
  "elevate", "unlock", "world-class", "bespoke", "curated", "passion":
  each is where a fact should be. Say the fact (the steps, the price,
  the years), or cut the sentence. A word that is literal for the trade
  stays (bespoke tailoring).
- **Lines any site could carry.** "Welcome to...", "Whether you're A or
  B", "Look no further", "More than just a...", "Where X meets Y", "in
  the heart of". Name the street, the thing, the person.
- **Invented detail.** A time, a batch number, a percentage that the
  brief does not hold, written because detail persuades. Rail 8: the
  brief's details only, and a plainer line without them.
- **Shapes that repeat.** Headings in two fragments ("Twelve rooms.
  Three ways to stay."), "not X but Y" and its cousins ("rather than",
  "without the"), runs of "No this, no that", a question answered at
  once ("The result? ..."), a row of three or four figures each over a
  one-word label. Once on a site at most; say the positive fact alone.
- **Praise of ourselves.** "Honest", "genuine", "thoughtful", "simple"
  said about the business. Show the thing that would make a visitor say
  it.
- **Punctuation habits.** Em dashes through the copy, exclamation marks
  in running text, an arrow after every link.
- **One voice for every client.** Warm, wry and a little literary is the
  model's own voice. The seed's `voice` comes from how this owner
  talks; read the copy aloud as them.

Banning a habit brings its nearest substitute, so each fix is the
specific thing from the brief, never a synonym. (The list draws on the
copy references of taste-skill, MIT, by Leonxlnx.)

Words that belong to one page are written in that page, as the block's
attributes or inner content, so `pages/` holds the site's words and an
editor finds them there. A block's field defaults are for content shown
on more than one page (methods, section 8), and otherwise only for a
short sample in the stylebook: a page made of bare block tags whose
words all live in `block.json` hides its copy from the check and from
whoever edits it next.

**Images.** List the photographs the owner owes in `imagery.owed` in the
seed, each with what it should show, so the pull request can name them.
Until they arrive, the site's drawn art or a slot designed for the
photograph stands in (step 5).

### 8. Check, fix, repeat

```sh
studio check                       # the theme's rules, then the design against design/design.json
composer check                     # in theme/: theme rules, unit tests, PHPCS, PHPStan
studio test                        # once the site runs in Cove: tests/demo.spec.js, desktop and phone
SITE_URL=https://<slug>.localhost npm run lighthouse   # in theme/, before launch, and after adding images
```

`studio test` runs the theme's own config and specs with Bench's
Playwright and axe, against the site as Cove serves it, signed in with
Cove's link: install nothing in `theme/`, and never report the browser
tests as "not run because Playwright isn't installed". Until the owner
has set the site up in Cove (Bench's Test step) it says nothing answers
there; the tests run after that, in step 10 at the latest. A test that
fails is fixed in the site, never loosened. The theme's `README.md`
(Checks) has the options the other commands take, and why
`tests/theme.spec.js` and its fixtures run in CI or on a throwaway
install, never on a site you will show anyone (`studio test` leaves it
out). Replace `tests/demo.spec.js` with one `checkPage()`
per page the site ships, and one test of the site's main task as a
visitor does it: from the home page at phone width, follow the main
action, and assert that the page it leads to carries the fact the visitor
came for (the date itself, the price itself, not a heading above where
it would go) and shows the approved way to get in touch (the `mailto:`,
`tel:` or form from `site.contact`). A test that passes on a page saying
"coming soon" tests nothing. A site whose point is reading tests finding the piece
instead; keep `tests/theme.spec.js` (a template you add
gets one line in its list).

When the check fails on the design, the message names the cause and the
file. The fix is always in the seed or the page, never in the check:

| The check says | Cause | Fix |
| --- | --- | --- |
| `settings.x has no ...` | theme.json lacks a name the blocks read | Give it a value of this site's in `theme.json`, then `composer tokens` |
| `parts/header does not place header.block` | a part was edited away from the seed | Change `header`/`footer` in the seed, apply |
| `sections are [...] but design.json home.entries are [...]` | the home page and its recorded story disagree | Make the page tell the seed's story, or change the entries |
| `the home page opens with "x", which is not a block written for this site` | the opening is a reference block or a core block | Design the opening (step 5) |
| `N of M home sections are not this site's own` | more than a third reused, or wrapped in the boilerplate's band | Design them for this site |
| `is the boilerplate's block, used unchanged, with no reason` | a reference block in `blockstudio/` the seed does not name | Add it to `reuse` with the reason, or write the site's own |
| `concept.moves[N] is at ..., carried by "x", but ...` | a move with nothing behind it | Place the block there, or change the move |
| `concept.moves has none on an inner page` | the concept stops at the home page | Give one move a page slug and a block of that page's own, and sketch it |
| `types the site's contact` | the address copied into a block's default | Print it with the theme's `Site\contact()` |
| `has the job of the boilerplate's x, word for word` | a reference block under a new name | Say what a visitor comes away with, and design for it |
| `pages/x has no section from a block of this site's` | an inner page made only of prose | Design or share a section, or mark the page `plain` with the reason |
| `pages/x places y, also on the home page` | a shared section with no reason | Give the page `shares` with the reason |
| `is still the stub from studio design` | a block not designed yet | Design it (step 5) |
| `has the markup of the boilerplate's x` | a reference block copied and renamed | Design the block from the concept, or reuse `x` as it is with a reason |
| `still the boilerplate on palette and type` (or home) | the site is too close to the boilerplate | See below |
| `[write: ...] placeholders` | scaffolded copy left | Write it, or remove the section |
| `stands in for a fact the owner has not given` | "coming soon", "TBA", "goes up here" in a page or block | Ask the owner (step 7, "Facts before the build"); until then leave the fact, and the section that is only about it, out |

### How different is different

The check compares the site with Bench's `site-tools/baseline.json`, the
boilerplate's frozen fingerprint, on three axes, and fails when more than
one is unchanged:

- **palette**: the primary moved, and at least two other roles moved by
  more than a barely visible step;
- **type**: a different display or body family, or a different size
  scale;
- **home**: at least two sections differ, position by position.

It is a floor, not the goal, and it measures tokens and block names, not
how a page is composed. Two sites must read as two businesses: that is
what the concept, the site's own header and opening, and the owner's
look at the sketches are for.

### 9. Review the design

The checks say the site works. None of them says it is well made, and
whoever built a page is the last to see what is ordinary about it. So
once `studio check` passes and the site runs in Cove (Bench's step 6),
the built pages are reviewed by something that did not build them:
[Impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0), a
design skill, installed for this step and removed after it. Bench
carries none of its code.

From the site's folder (not `theme/`):

```sh
DO_NOT_TRACK=1 npx --yes impeccable@4.13.8 install -y --providers=claude --scope=project --no-hooks
```

`--no-hooks` because its hook judges every edit by rules written for
other stacks; `DO_NOT_TRACK=1` because nothing about a site leaves the
owner's machine. It asks for a `PRODUCT.md`: write it yourself, in the
site's folder, from the brief and `design/design.json`, and do not ask
the owner again for what they already said.

Run it in a new session, not the one that drew or built the site: the
review is worth having because the reviewer did not build the pages, and
a session that drew the designs still carries the design run (its
designers, critic and refining passes) and goes back to it. This step
reviews the built pages and nothing else: no design is drawn, rolled,
refined or judged.

Then run two of its commands on the pages as Cove serves them, once per
page, the home page first, then the page the main action leads to, each
run covering desktop and phone width (four runs in all):

- `/impeccable critique <url>`: a scored review, with what to fix first.
  It starts two reviewers of its own (a design review and the detector),
  which is how it stays fair; start no other agents.
- `/impeccable audit <url>`: accessibility, performance, theming and
  responsive behaviour.

If the session does not know `/impeccable`, read
`.claude/skills/impeccable/SKILL.md` and follow what it says for those
two commands. Only those two, and `polish` at the end: its commands that
restyle a page (`bolder`, `quieter`, `colorize`, `overdrive`, `live`,
`shape`, anything that starts new work) would replace the design the
owner picked. The critique ends with questions and suggested commands:
answer the questions yourself by the rules below, and run none of the
commands it suggests.

A finding is advice, weighed against the design:

- **Fix** everything it ranks blocking or serious, and every plain
  defect (text that is hard to read, a control out of reach, spacing
  that collapses, a heading out of order), the theme's way: values in
  `theme.json`, classes in the block's markup, never a colour literal or
  a new stylesheet. The rails win over any fix it suggests.
- **Keep** what it flags that is a decision of this design: a move in
  `design.json`, the typeface the proposal chose, the layout of the
  first screen the owner picked. Say so in the report, with the reason.
- **Ask the owner** before a fix that would change what they saw in the
  sketch.

Run `studio check` again, look at the pages again in Cove, and write in
the report what the review found, what was fixed and what was kept and
why. Then delete what the step installed (`.claude/skills/impeccable`,
its agents `.claude/agents/impeccable-*.md`, and `.impeccable/` in the
site's folder, and `~/.impeccable` if the install made it): the studio refuses to draw while a design skill or its
agents are there, because a designer would load them.

### 10. Done

- `studio check` passes with no findings (no errors and no warnings).
- The design review (step 9) has been run on the built pages, and each
  finding is fixed or answered in the report.
- `studio test` passes: every test in `tests/demo.spec.js` at desktop
  and phone width. A run that could not start is not a pass: fix what
  stopped it, or put in the report's first line that the site is not
  done because its browser tests have not run.
- Every page from the brief exists in `pages/` and, where it should, in
  `inc/nav.php`.
- `studio design --credits` has written `pages/credits` (the fonts,
  and every entry `design/lineage.json` marks `ships` with its
  `credit`: an owner's photograph says who took it), and the footer
  links to it.
- A person who has not read the seed can finish the site's main task
  from the home page on a phone. A main action that leads nowhere useful
  is not done, whatever the checks say.
- The site has been looked at as a visitor sees it, in Cove (Bench's
  step 6, which runs the theme's `post-deploy.sh`, so the pages and the
  front page are the deploy's), every page at desktop and phone width.
- The work is committed in `theme/`, on its current branch, in a way that
  does not depend on the owner's global git setup (a signing key in a
  locked password manager, hooks):

  ```sh
  git add -A && git -c commit.gpgsign=false commit --no-gpg-sign --no-verify -m "..."
  ```

  This is the same commit Bench makes for a new site. Never leave work
  staged on a side branch for the owner to commit.
- The busiest inner page, or the page the main action leads to, has been
  looked at beside the sketch at a narrow phone width with the longest
  real heading: no clipped text, no sideways scroll, no control out of
  reach. Whether the hierarchy and the art still work is the owner's
  call.
- The home page tells the story in `design.json` in blocks of the site's
  own, every move in the concept can be pointed at on the page it names,
  and the inner pages carry the same concept.
- The pull request has: the proposal the owner picked and why, with every
  sketch they saw; each reused block and its reason; where each token's value
  came from; what was hard (the moves that were difficult to build, and
  anything the boilerplate made the build work around, so it can be fixed
  there); screenshots
  of the home page and one inner page at desktop and phone width, light
  and dark (in the pull request, not committed); the assumptions; and the
  gaps left for the owner (real images from `imagery.owed`, hours, prices,
  contact details).
- The report matches the files: every link destination it names is the
  one in the code, and test results are given as passed, expected
  failures (each naming the issue it waits on) and failed, never one
  "all pass". A build handed over as a zip or folder carries its evidence
  (screenshots, the test output, where to log in) or says where it is.
- A field you set that does not show on the site is recorded when you see
  it, in the assumptions and the report: the block, the field, the value
  and the page, and what you did instead. Without that, nobody can reproduce it.
- A test in `tests/demo.spec.js` that works around the boilerplate's
  behaviour rather than checking the site carries a comment starting
  `// Boilerplate:` that says what it works around and the version, so it
  changes when the boilerplate does.

## When to ask

The design is always the owner's pick (step 3). Beyond that, ask only
where a wrong guess is expensive to undo:

- the kind of business or the site's main goal is unclear;
- brand colours or light-only versus dark matter to them and aren't given;
- a page they clearly need can't be inferred;
- how people get in touch is not in the brief (`site.contact`, step 4):
  an invented one is worse than none;
- any fact the main action needs is not in the brief (step 7, "Facts
  before the build"): a go-ahead without them gets one more question
  naming each, not a site of stand-ins;
- the brief asks for something the theme leaves to plugins (forms, shop,
  booking engine, SEO, analytics, consent).

Otherwise choose a reasonable option, name it in your list of assumptions,
and carry on.
