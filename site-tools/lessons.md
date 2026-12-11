# Lessons from designing sites

Why Bench's site tools and playbook are the way they are. Each entry is
a way a build goes wrong, and what the tools do about it (*Here:*). The
version in brackets is the release that made the change: a
blockstudio-theme release up to 0.15.0, when the design tools moved to
Bench, and a Bench release after it. The theme's own lessons, about
building a theme, are in the theme's `docs/lessons.md`.

**A starting point is not a look.** Asked for the smallest site that
passes the checks, with "set the palette" as the only design
instruction and one layout per block, an agent builds the boilerplate
with a new primary colour: the same type, hero, cards, FAQ and CTA in
the same order, the same header and footer. Sameness is the cheapest
correct answer every time. *Here:* a design step comes before any page
(`studio design`): the owner picks a proposal, the seed (`design.json`)
records the layouts and the home page's story with a job per section,
and the check fails a site whose parts or home page wander from the
seed, and a site that still matches the boilerplate's frozen
fingerprint on two of palette, type and home (0.8.0).

**A list to pick from is a look, however long.** Directions, outlines,
font libraries and named presets each look like variety, and each time
sites share what they picked from. Adding more to the list only moves
the sameness. *Here:* the theme ships no direction, outline, font
library or named preset. The playbook says how to decide each value for
the site in front of you, the agent writes the values, and the tools
check only what can be checked: every token name has a value, contrast
passes, the site's blocks are its own (0.10.0).

**Blocks to place become the site.** When the seed chooses among the
boilerplate's layouts and the playbook says to reach for its blocks
first, sites pass every check and still read as one theme in several
skins: the same header, the same opening (eyebrow, heading, a line of
text, two links beside an empty image slot), the same full-width bands
and the same footer. A site's own block placed inside the boilerplate's
band changes a section, not the page. The sameness is the page made from
the same parts, not any one copied block. *Here:* the boilerplate's
blocks are worked examples of the methods. A new project keeps them in
`reference/`, outside the running theme. The seed starts from a concept
with moves a visitor can point at; the header and the home page's
opening are always the site's own, other sections are the site's own
unless `reuse` gives a reason (at most a third), and each proposal is
shown to the owner as a sketch before anything is built. The browser
tests know a header by its landmarks and `data-header-action`, not by
one block's class names, so a header a site writes is held to the same
behaviour (0.9.0).

**Measure before writing a rule.** A rule written from a suspicion
("sites copy the boilerplate's blocks") can fail honest work and still
miss the cause. Measured, blocks sites write rarely come close to a
reference block, and some reference blocks are closer to each other than
that. *Here:* the copy rule is narrow, a block with the same elements in
the same order (0.90) and the same classes (0.70) as a reference block,
which only copy and rename reaches; its calibration cases are unit
tests, and its docblock says what it does not judge (0.9.1).

**What every page carries is the frame, not the design.** A site whose
blocks are all its own still inherits what the boilerplate puts on every
page: inner pages scaffolded as a bare heading and paragraph (so the
build invents a title block and a text column, and a page of only those
passes), a brand component with the boilerplate's type, a theme switch
with the boilerplate's corners, the installer's site title, no way to
get in touch on the page the main action leads to, and a stylebook that
shows none of the site's blocks. *Here:* the seed names the title and
text column (`inner.title`, `inner.body`), `--apply` writes them as
working stubs and scaffolds pages inside them, and the check does not
count them as a page's section. The `brand` component sets no type or
colour and the switch takes its corners from the radius tokens and its
type from around it. The deploy sets the site's title from `site.name`;
`site.contact` is in the seed, asked for before building, and a seed
without it is not applied; `--apply` lists the site's blocks on the
stylebook (0.9.3).

**A command that succeeds must not have deleted work, or guessed.** A
tool can report success after doing the wrong thing: replacing a home
page someone wrote because its sections looked like the boilerplate's,
leaving a site installed from the release zip without its title because
the deploy read a file the zip leaves out, or counting zero changes when
a sync printed something other than its report. Unit tests that compare
lists in the source do not catch this; running the tools does. *Here:*
`--apply` replaces the home page only in a new project, only while the
file is byte for byte the one the project started with (its hash is in
the seed until then), and never in an adopted theme. The deploy reads
the title from `scripts/deploy.json`, which `--apply` writes and the zip
carries. `scripts/post-deploy.sh` checks every stage and stops, naming
it and what was already written, on a report it cannot read.
`site-tools/tests/LifecycleTest.php` runs new project, apply, edit and
apply again on a throwaway copy, and the theme's
`tests/php/DeployTest.php` runs the deploy against a stand-in for WP-CLI
(0.9.6).

**What a designer looks at is someone's work.** Screenshots of live
websites found by search are other people's work, shown without their
agreement or credit, and one striking image in them can take over most
of the first screens drawn from it. A rule against competitors, or a
critic shown the pages, narrows that but proves nothing. *Here:* the
studio (Bench) never takes a page's address: the owner's own material
first, then objects from open collections passed only for CC0, public
domain or CC BY. Every input is recorded in `design/lineage.json`, and
`studio check` fails on a reference marked to ship, a shipped asset
without a credit, or a site without its credits page.

**Copy states facts.** No invented social proof, no customer counts
until there is a source, no filler. A fact the brief does not hold is a
question for the owner, not a sentence to make up.

**A gap printed is not a gap left out.** Every check can pass while the
page the main action leads to says "Coming soon" where its one fact
should be. When the brief lacks the facts and a go-ahead comes without
them, "mark the gap" reads as permission to print it, and a main-task
test that asserts a heading passes on the stand-in. *Here:* `studio
check` fails on copy that stands in for a fact (`Design\stand_ins()`),
the playbook asks for the facts the main action needs before the build
and once more on a bare go-ahead, and the main-task test asserts the
fact itself (0.11.2).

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
page's attributes as JSON, so `columns="2"` written in a page reaches the
block as the int 2, and the boilerplate's `Blocks\text()` (v0.15.1)
reads only strings: the block silently falls back to its default. No
check renders a page, so nothing shows it until the site is opened in
WordPress. *Here:* `studio check` fails on a numeric page attribute while
the theme's `text()` reads only strings, and Done asks for the site seen
in Cove (0.11.2).

**Nothing judged whether a site is well made.** The checks cover what a
machine can prove (contrast, the phone layout, the rails), and the one
who built a page is the last to see what is ordinary about it. Outside
design skills exist for this, but one loaded by a designer gives every
site that skill's taste, which is the thing the studio's separate
designers are there to prevent. *Here:* a design skill is used only to
look at work that exists. Its detector's findings reach a designer's
second pass as advice that never fails a design; its review commands run
on the built site (playbook, step 9); and the studio refuses to draw
while such a skill is installed where a designer would load it (0.12.0).

**A whole playbook, read at every step.** One file told an agent how to
read a brief, write a proposal, build blocks, write copy, pass the check
and finish, and each prompt said to read all of it. The longer it grew,
the less of the step in hand was kept. *Here:* the playbook stays the one
place the words are written, and Bench cuts it into three skills in each
site's folder, a stage each, with the rails in all of them. A test fails
when a step belongs to no skill (0.13.0).

**Copy that could be anyone's.** The checks catch a placeholder and a
stand-in for a missing fact, not a page whose every sentence would fit
another business: words standing in for facts, headings in two
fragments, detail invented because detail persuades. *Here:* step 7
lists what reads as machine-made, with the fix for each, which is always
the specific thing from the brief (0.13.0).

**A review pasted into the chat that built the site.** Bench's review
prompt said nothing about which chat to use, so it went into the one
that had drawn the designs and built the pages: a reviewer that knew the
work, carrying the whole design run (its designers, critic and refining
passes, all in the same agent list). The review skill also leaves agents
of its own behind, which the clean-up missed. *Here:* Bench says to
start a new chat, the prompt keeps the review to the built pages (one
critique and one audit per page, no other agents, no commands the
critique suggests), and the clean-up and the studio's refusal cover the
skill's agents too (0.13.1).
