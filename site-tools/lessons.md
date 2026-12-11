# Lessons from designing sites

Why Bench's site tools and playbook are the way they are. Each entry is
something that went wrong on a real build, and what the tools do about
it (*Here:*). The version in brackets is the blockstudio-theme release
that made the change, from before the design tools moved to Bench
(theme 0.15.0). The theme's own lessons, about building a theme, are in
the theme's `docs/lessons.md`.

**A starting point is not a look.** Sites an agent built from this theme
came out as the theme itself with a new primary colour: the same Archivo
type, the same hero, cards, FAQ and CTA in the same order, the same header
and footer. The playbook asked for the smallest site that passed the checks,
the only design instruction was "set the palette", and each block had
one layout, so sameness was the cheapest correct answer every time.
*Here:* a design step comes before any page (`studio design`): the owner
picks one of two designs an agent proposes, the seed (`design.json`)
records the layouts and the home page's story with a job per section.
The check fails a site whose parts or home page wander from the
seed, and a site
that still matches the boilerplate's frozen fingerprint on two of palette,
type and home (0.8.0).

**A list to pick from is a look, however long.** The design step first
offered directions (a type pairing, a palette recipe, a rhythm), then
home page outlines and a font library, and each time sites looked alike
the answer was more to pick from: more directions, more fonts, named
grounds and button kinds. Sites built from the same list shared it. The
codebase had filled with opinions on what to design. *Here:* the theme
ships no direction, outline, font library or named preset. The playbook
says how to decide each value for the site in front of you, the agent
writes the values, and the tools only check what can be checked: every
token name has a value, contrast passes, the site's blocks are its own
(0.10.0).

**Blocks to place become the site.** Three sites built after the design
step each passed
every check, wrote two blocks of their own, and still read as one theme in
three skins. Each had the same header, the same opening (eyebrow, heading,
line of text, two links beside an empty image slot), the same full-width
bands stacked down the page and the same footer, because the seed chose
among the boilerplate's layouts and the playbook said to reach for its
blocks first. The two own blocks sat inside the boilerplate's band, so
they changed a section and not the page. Measured afterwards, no site
block was a copy of a boilerplate block; the sameness was the page made
from the same parts. *Here:* the boilerplate's blocks are worked examples
of the methods. A new project keeps them in `reference/`, outside the
running theme, so the first thing on the screen is not theirs. The seed
starts from a concept with moves a visitor can point at; the header and
the home page's opening are always the site's own, other sections are
the site's own unless `reuse` gives a reason (at most a third), and each
proposal is shown to the owner as a sketch before anything is built. The
browser tests know a header by its landmarks and `data-header-action`,
not by one block's class names, so a header a site writes is held to the
same behaviour (0.9.0).

**Measure before writing a rule.** The plan for those three sites included
a check that a site's block is not a copy of the boilerplate's. Measured
first, on all six blocks the three sites had written: none was close (the
nearest shared three quarters of its elements in order and under half its
classes with a boilerplate block), and two of the boilerplate's own
blocks are more alike than that. A rule tuned to catch those sites would
have failed honest work and still missed the cause, which was the page
and not any block. *Here:* the rule that shipped is narrow, a block with
the same elements in the same order (0.90) and the same classes (0.70) as
a reference block, which only copy and rename reaches; its two
calibration cases are unit tests, and its docblock says what it does not
judge (0.9.1).

**What every page carries is the frame, not the design.** The first site
built with its own blocks throughout (eight
blocks and none of the boilerplate's) showed what the boilerplate still
put on every site. The design step scaffolded each inner page as a bare
heading and a paragraph, so the build invented a title block and a text
column unprompted, and a page made of only those two passed the rule that
asks each page for a section of the site's own. Its name in the header
was the boilerplate's bold sans until the site overrode the brand
component in CSS, and the light and dark switch was a pill on a site with
square corners. The browser tab said the installer's name, the page the
main action led to had no way to get in touch because nobody had asked
for one, and the stylebook showed none of the site's blocks. *Here:* the
seed names the title and text column (`inner.title`, `inner.body`),
`--apply` writes them as working stubs and scaffolds pages inside them,
and the check does not count them as a page's section. The `brand`
component sets no type or colour and the switch takes its corners from
the radius tokens and its type from around it. The deploy sets the site's
title from `site.name`; `site.contact` is in the seed, asked for before
building, and a seed without it is not applied; `--apply` lists the
site's blocks on the stylebook (0.9.3).

**A command that succeeds must not have deleted work, or guessed.** An
outside review ran the tools the way an author does and found three
successes that were not. A home page with one heading changed, in a theme
then adopted and applied, came back as placeholders: the design step
decided a page was still the boilerplate's by its sections and their
order, and a page someone wrote can have both. A designed site installed
from the release zip never got its title, because the deploy read the
seed and the zip leaves the seed out. And a deploy whose sync printed
something other than its report counted zero changes and said it was
done. The unit tests compared lists in the tools' source; none ran them.
*Here:* `--apply` replaces the home page only in a new project, only
while the file is byte for byte the one the project started with (its
hash is in the seed until then), and never in an adopted theme. The
deploy reads the title from `scripts/deploy.json`, which `--apply` writes
and the zip carries. `scripts/post-deploy.sh` checks every stage and
stops, naming it and what was already written, on a report it cannot
read. `site-tools/tests/LifecycleTest.php` runs new project, apply, edit and
apply again on a throwaway copy, and the theme's `tests/php/DeployTest.php` runs the
deploy against a stand-in for WP-CLI (0.9.6).

**What a designer looks at is someone's work.** The studio's first runs
gave its designers screenshots of live websites the agent found by search:
an encyclopedia article, a catalogue, a typography book's site. Nobody who
made those pages had agreed, nothing credited them, and in one run a
diagram on one of them became four of five first screens. A rule against
competitors and a critic shown the pages narrowed it but could prove
nothing. *Here:* the studio (Bench) never takes a page's
address: the owner's own material first, then objects from open
collections passed only for CC0, public domain or CC BY. Every input is
recorded in `design/lineage.json`, and `studio check` fails on a
reference marked to ship, a shipped asset without a credit, or a site
without its credits page.

**Copy states facts.** No invented social proof, no customer counts
until there is a source, no filler. A fact the brief does not hold is a
question for the owner, not a sentence to make up.

**A gap printed is not a gap left out.** A build can pass `studio
check`, the theme's check, the browser tests and Lighthouse while its
main action leads to "Date coming soon" and its inner pages are lists of
"Names coming soon". The brief lacked the facts, a go-ahead came without
them, and "mark the gap" read as permission to print it; the main-task
test asserted a heading a stand-in also has. *Here:* `studio check`
fails on copy that stands in for a fact (`Design\stand_ins()`), the
playbook asks for the facts the main action needs before the build and
once more on a bare go-ahead, and the main-task test asserts the fact
itself (0.11.2).

**Commit without the owner's git setup.** A signing key in a locked
password manager stops `git commit`, and work left staged on a side
branch is work the owner has to rescue. *Here:* site work is committed
the way Bench makes a new site's first commit, with signing and hooks
off for that one command (0.11.2).

**Set up in Cove stopped before the pages.** `wp rewrite structure`
flushes hard by re-running WP-CLI as a child of the PHP running it; under
Cove that PHP is FrankenPHP, which refuses and exits 1 after the
structure is set. Set up stopped before the theme's deploy and left the
theme active with no pages, no front page and dead links, and after a
restart Bench called it ready because the theme link was in place.
*Here:* Bench sets `permalink_structure` with `wp option update`, runs
the deploy, then `wp rewrite flush` (soft), and calls a site ready only
when its front page is a page (0.11.2).

**A number in a page is a number in the block.** Blockstudio stores a
page's attributes as JSON, so `lit="2"` written in a page reaches the
block as the int 2, and the boilerplate's `Blocks\text()` (v0.15.1)
reads only strings: the block silently falls back to its default. No
check renders a page, so nothing saw it until the site was opened in
WordPress. *Here:* `studio check` fails on a numeric page attribute while
the theme's `text()` reads only strings, and Done asks for the site seen
in Cove (0.11.2).
