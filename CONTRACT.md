# Theme contract

Bench owns designing a site (the studio since Bench 0.5, the whole design
workflow since 0.11): drawing the designs, the owner's choice, the
proposal, the design seed and its checks, and turning a fresh theme into a
site's own. `blockstudio-theme` is the theme itself: blocks, templates,
tokens, its own checks and its deploy. This file pins the line between
them: what Bench runs and reads in a theme, what its tools write there,
and every other point where
Bench touches a theme (listed in full under "Every point where Bench
touches the theme"; anything not listed there is a violation). When either side changes one of these, this file and
`src/server/contract.ts` change in the same pull request.

| | |
| --- | --- |
| Theme | `webmultipliers/blockstudio-theme` |
| Pinned commit | `7710a92a01e6afd2700753bc686cb0639b1b8c5a` (v0.15.0, PR #57, 2026-12-10) |
| Versions Bench accepts | `>= 0.15.0` and `< 0.16.0` (0.15.0 is the first theme with no design workflow in it), read from the tag a site started from (new sites start from the newest tag in range) |
| Studio moved from | the theme's `composer design -- --roll/--refs/--more/--pick`, `npm run studio -- render`, `docs/design/brief.md` (0.12.0); removed from the theme in 0.14.0 |
| Design workflow moved from | the theme's `scripts/design.php` (`composer design`), `scripts/design/`, `scripts/new-project.php`, `design.json`, `docs/playbook.md`, `docs/baseline/`, the design check in `scripts/check.php` (0.14.x); removed from the theme in 0.15.0. Now `site-tools/` in Bench. |
| `schema_version` | **None emitted.** See "Versioning" below. |

## The studio (Bench's)

`node <bench>/dist/bin/studio.js <command>` (`bin/studio.ts`,
`src/server/studio/`). The agent in the developer's editor runs it as the
site's `CLAUDE.md` says. The page itself runs only `more` and `pick`.

| Command | What it does | Writes |
| --- | --- | --- |
| `roll --brief=FILE --studio=DIR [--seed=N]` | Draws four candidate rolls from the seed, creates the run folder (refuses one under a theme, one that already holds `studio.json`, or one with a design skill installed above it; `more` refuses that too) and prints the steps | `DIR/studio.json` (with `made_by: "blockstudio-bench <version>"`), `DIR/{site,brief}.md`, `DIR/refs.json`, `DIR/owner/owner.json`, a folder per process (`t1`..`t4`, `control`, `critic`) each with `PROMPT.md`, `site.md`, `brief.md`; designers also `roll.json` |
| `refs --studio=DIR` | Reads the owner's files (`owner/`, `owner/owner.json`) and the open-collection objects in `refs.json` (`met`, `artic`, `cleveland`, by object id, never a URL), refuses any whose rights are not CC0, public domain or CC BY, and hands every designer the owner's files and a different two objects, the critic all of them | `DIR/refs/<id>.jpg`, `DIR/lineage.json`, `DIR/<id>/refs/` and `DIR/<id>/refs.json`, `studio.json` `references` and each candidate's `dealt` |
| `render --studio=DIR` | Renders and measures every candidate at both profiles, runs the habit check on each `thumb.html` (below), merges `notes.json` and `critic/verdict.json`, writes the contact sheet | per candidate `desktop.png`, `phone.png` (`-dark` variants when `thumb-dark.html` exists), `measured.json`, `REFINE.md`; `critic/<id>-<profile>.png` for passing candidates and the control; `contact-sheet.{html,png}`; updates `studio.json` |
| `more --studio=DIR` | A second round of four (`t5`..`t8`, `round: 2`), once | `studio.json`, new folders |
| `pick --studio=DIR --id=tN [--site=DIR]` | Records the owner's pick (never the control); the site defaults to the one holding `<site>/designs/<run>` | `DIR/studio.json` `picked`; `<site>/design/pick.json` (the pick only, below) and `<site>/design/lineage.json` (merged by entry id) |
| `design --answers=FILE --sketch=ID` / `design --answers=FILE` / `--prune` / `--credits` | The design workflow (`site-tools/design.php`; `site-tools/playbook.md` says when): a proposal's sketch, applying it, unused fonts, the credits page | `--sketch`: `<site>/design/ID.{html,css}`. Applying: `<site>/design/design.json`, and in the theme `theme.json`, `tailwind.css` (by the theme's own `scripts/tokens.php`), `scripts/deploy.json`, `site.json`, `style.css` `Description`, `parts/header`, `parts/footer`, the reference blocks the seed reuses, new block folders. `--credits`: `theme/pages/credits/`. |
| `check` | The design check (`site-tools/check.php`): the seed against the theme and the baseline. Exits 1 with one line per problem. | nothing |
| `new-project --site=DIR --name --slug --ns` | Turns `<site>/theme/`, a fresh copy of the theme, into the site's own (`site-tools/new-project.php`) | every text file in `theme/` renamed; the starter's content blocks, header, footer and patterns moved to `theme/reference/` (left out of WordPress, PHPCS, PHPStan and the zip); `<site>/design/design.json` with `status: "new"` |

The design tools are PHP (8.2+, no packages) and run from the site folder or
its `theme/`. They read the theme as a developer would: `theme.json` (with
`site-tools/tokens.php`, Bench's copy of the theme's token reader),
`functions.php` for the namespace (`define( 'X_NS', 'x' )`), `blockstudio/`,
`parts/`, `pages/`, `reference/`. Their unit tests (`site-tools/tests`,
CI's `site-tools` job) run against a checkout of the theme.

Bench's skills (`src/server/skills.ts`): each site folder holds
`.claude/skills/bench-{propose,build,review}/SKILL.md`, cut from
`site-tools/playbook.md` by its headings (steps 1 to 3, 4 to 8, 9 and 10;
the rails and "When to ask" in each) and rewritten when Bench starts,
unless the owner replaced one. They are in the site's folder, never in
`theme/`. A playbook step that belongs to no skill fails Bench's tests.

The habit check (`src/server/studio/habits.ts`) is an outside program,
Impeccable's detector (Apache-2.0), run as `npx --yes impeccable@4.13.8
detect --json --no-config <thumb.html>` with `DO_NOT_TRACK=1`; none of its
code is in Bench. Its findings land in `measured.json` and `studio.json`
as `measured.habits` (a list of strings, absent when there are none or the
check did not run). They never change `measured.result`, and the critic is
not shown them; `REFINE.md` tells the designer to weigh each. `BENCH_HABITS`
is another command to run, or `off`. A design skill (`impeccable`,
`design-taste-frontend`, `taste-skill`, `frontend-design`) found in
`.claude/skills` or `.agents/skills` of any folder from the run up to, not
including, the user's home makes `roll` and `more` refuse: a designer would
load it. The playbook's step 9 installs Impeccable in the site's folder for
the review of the built site and removes it again.

The seed generator is Bench's own (`src/server/studio/roll.ts`): the same
seed always draws the same roll in Bench, but not the roll the theme's PHP
tool drew for that seed. Runs rolled by the theme still open; they carry no
`made_by`.

`DESIGN_AGENT` (environment) is the command that starts a headless agent in
a folder. With it set, `roll` records `isolation: "process"`; without it,
`"prompt-only"`.

Device profiles are Bench's own: `desktop` (Playwright's "Desktop
Chrome") and `phone` ("Pixel 7"). They happen to match the theme's
browser-test profiles; nothing reads them from the theme. Picture files
are named after them. The browser is Playwright's Chromium, installed by
`npm install` in Bench (`BENCH_CHROMIUM` names another).

## Every point where Bench touches the theme

This list is exhaustive. Bench knows nothing else about a theme's files,
commands or structure.

**Commands Bench runs**, from the site's `theme/`, `shell: false`, only
while making a site:

| Command | Why |
| --- | --- |
| `php <bench>/site-tools/new-project.php --site=<site> --name --slug --ns`, in the site folder | Makes the clone the site's own theme. `--ns` is never `starter`, the theme's placeholder namespace. |
| `composer update --lock --no-interaction --no-ansi --no-progress` | Installs the theme's PHP tools for the agent that builds it. |

Whenever a site's run is opened after its design is applied (`design/design.json` `status: "set"`), and again whenever a file in `theme/` or `design/` changes:

| Command | Why |
| --- | --- |
| `php scripts/check.php`, in `theme/`, then `php <bench>/site-tools/check.php`, in the site folder | Readiness. The Review and Export steps (6 and 7: Cove and the zip) stay off until both exit 0; their stderr lines are shown as what is still to do. The server refuses those routes with 409 too. |

And on the owner's request in steps 6 and 7 (never on its own):

| Command | Why |
| --- | --- |
| `git ls-files -z --cached --others --exclude-standard` and `git check-attr -z --stdin export-ignore`, in `theme/` | The files a theme zip takes: what `git archive` would (the theme's release does), from the working folder, minus `export-ignore` paths and folders. |
| `composer install --no-dev --optimize-autoloader ...`, in a temporary copy | Blockstudio in the zip's `vendor/`, as the release does. The theme folder is only read. |
| `cove version`, `cove path <slug>`, `cove url <slug>`, `cove add <slug>` (only when Cove has no such site) | Step 6's local site, in Cove (https://cove.run), at `https://<slug>.localhost`. WordPress and its database stay in `~/Cove`; Bench links `<cove path>/wp-content/themes/<slug>` to `sites/<slug>/theme`, the only thing it writes there. |
| `cove wp <slug> theme activate <slug>`, `cove wp <slug> rewrite structure /%postname%/` | What the theme's README asks of a local WordPress. |
| `bash scripts/post-deploy.sh --path=<cove path>`, in `theme/`, with `WP_CLI="cove wp <slug>"` | The theme's own deploy: the site title from `scripts/deploy.json`, then the pages. Run again by **Update pages**. |
| `cove login <slug> --plain` | A one-time sign-in link for WordPress admin. |
| `studio test`: Bench's `@playwright/test` (the version the theme pins) on the theme's `playwright.config.js` and `tests/demo.spec.js`, through a config in a temporary folder | The site's browser tests at desktop and phone against `https://<slug>.localhost` (certificate errors ignored; signed in with `cove login`, not the theme's password sign-in). NODE_PATH points at Bench's node_modules so the theme's specs find Playwright and axe; a theme with its own `node_modules` runs its own copy. Writes nothing in the theme. Typed by Claude or the owner, never run by Bench on its own. |
| Playwright's Chromium (Bench's own), 1200×900, at `https://<slug>.localhost/` (certificate errors ignored: Cove's local authority) or else the picked sketch with outside requests blocked | Writes `theme/screenshot.png`, the only file Bench writes in the theme outside `pick`. After Set up / Update pages, and before a zip. A failure is logged and the old picture kept. |

**Files Bench reads**:

| File | Why |
| --- | --- |
| `style.css` (`Version:` only) | The version range above. |
| `AGENTS.md` and `style.css` existing | Recognising a theme folder: `roll` refuses a run inside one. |
| `assets/` files a sketch links (fonts, pictures) | Inlined into step 4's sketch. |
| `scripts/deploy.json` `site_title` only | The local site's title, as the theme's deploy sets it. |
| `vendor/autoload.php` existing | The local site needs the theme's PHP packages (Blockstudio). |

**Files Bench reads in the site's `design/`** (Bench's own, not the theme's):

| File | Why |
| --- | --- |
| `<id>.html` with `<id>.css`, `<id>` the picked design | Step 4 (Propose): the proposal's sketch, as `studio design --answers=FILE --sketch=<id>` writes it. No other sketch is read or served. Shown sandboxed; its `<title>` names it; stylesheets, fonts and pictures it links inside the site are inlined. |
| `design.json` `status` only | Step 5 (Build) opens when it is `"set"` (a proposal applied with `--answers`). |
| `pick.json` `picked` | The picked design, for the sketch and the screenshot. |

**Files Bench's server writes in the theme**: `screenshot.png` (below).
The design tools the agent runs write what the `studio` table above says.
The run itself (candidates, measurements, the critic) never enters the
theme; it stays in `<site>/designs/`. The owner chooses exactly one design.

**What Bench's words tell the agent to use** (the site's `CLAUDE.md` and
the build prompt; Bench never runs these itself): `theme/AGENTS.md`,
Bench's `site-tools/playbook.md`, `studio design --answers=FILE
[--sketch=NAME]`, `studio check` and the theme's `composer check`. The
owner's choice in Bench is the pick, so the prompt asks for one proposal,
from that design, its sketch named after it (`--sketch=t3`).

**What the theme reads of Bench**: nothing. A site's theme carries no
design seed, sketch, pick or lineage; those stay in `<site>/design/`.

## `design/pick.json`

Written by `pick` (it was the theme's `docs/design/studio.json` before
Bench 0.11). `studio design --answers` reads `seed` and `picked` and
records them in `design.json` as `roll`.

```ts
interface Handoff {
  seed: number;        // the run's seed
  picked: string;      // the candidate id the owner chose, t1..t8
  made_by: string;     // who made the run, e.g. "blockstudio-bench 0.7.0"
  picked_at: string;   // ISO 8601, UTC, seconds
}
```

`made_by` and `picked_at` are for a person reading the file.

## `lineage.json`

Written by `refs` in the run folder; merged into the site's
`design/lineage.json` by `pick`.

```ts
interface Lineage {
  entries: LineageEntry[];
}

interface LineageEntry {
  id: string;                       // own-NNN or rN; pick merges by it
  kind: 'owner' | 'reference';
  ships: boolean;                   // Bench always writes false
  credit?: string;                  // never written by Bench
  // and what Bench recorded about the input: file, what, photographer,
  // basis, source, object_id, title, creator, licence, licence_url, ...
}
```

`ships` and `credit` are the site's. The agent building the site
sets them for an asset the site uses; a repeat `pick` keeps the site's
values for an entry that already exists. `studio check` fails on a
`kind: "reference"` entry with `ships: true`, and on a shipped entry with
no `credit`; `studio design --credits` writes the credits page from it.

## `studio.json`

Written by `roll`, extended by `refs`, `render`, `more` and `pick`.

```ts
interface StudioRecord {
  seed: number;
  isolation: 'process' | 'prompt-only';
  made_by?: string;                // "blockstudio-bench 0.5.0"; absent on a run the theme rolled
  references: { asked: number; loaded?: number; owner?: number; accepted?: number;
                refused?: { id: string; file?: string; why: string[] }[]; warnings?: string[] };
  candidates: Candidate[];
  picked: string | null;            // owner's pick, set by pick
  critic?: { picked: string[]; apart: string };   // after render reads verdict.json
}

interface Candidate {
  id: string;                       // t1..t8 or "control"
  round: 1 | 2;
  control: boolean;
  roll?: {                          // absent on the control
    headline: [number, number];     // [column, row] of a 3x3 grid, [0,0] top left
    field: number;                  // 0..1 share of the first screen that is a colour field
    type_ratio: number;             // largest type / running text, 1.2..12
  };
  measured?: {                      // after render
    result: 'pass' | 'fail' | 'unmeasured' | 'missing';
    why: string[];                  // human sentences, one per failure
  };
  // merged from the designer's notes.json by render:
  idea?: string;
  kept?: { headline?: boolean; field?: boolean; type_ratio?: boolean };
  broke?: string;
  refs?: string[];
  fonts?: string[];
  // merged from critic/verdict.json by render:
  group?: string;
  verdict?: 'kept' | 'cut';
  reason?: string;
}
```

## `critic/verdict.json`

Written by the critic process, read by `render`.

```ts
interface Verdict {
  candidates: Array<{ id: string; group: string; verdict: 'kept' | 'refine' | 'cut'; reason: string }>;
  picked: string[];                 // up to two ids; fewer means "draw another round"
  apart: string;                    // what each picked one does that the other does not
}
```

## Checks

`render` measures, per candidate, at both profiles:

- contrast (axe `color-contrast`), at desktop and phone;
- sideways scroll at phone width;
- the element marked `data-action` inside the phone's first screen;
- fonts and stylesheets loaded (a failure makes the result `unmeasured`).

It reports them as `measured.result` and a list of sentences in
`measured.why`. There are no check keys. Bench shows the result and each
sentence as written, and does not parse them into its own categories.

The other rules of Bench's designer brief (`src/server/studio/brief.ts`:
true copy, no stock photographs, open-licence fonts, the action findable)
are left to the critic and the owner; keyboard and disclosure behaviour is measured only later, by the
theme's browser tests on a real site.

## Versioning

The theme emits no `schema_version`. Bench therefore:

1. checks the tag a site starts from (`bench.json` `themeTag`) against the
   range above, and refuses a theme outside it, with the version it found;
2. checks every `studio.json` it opens against the shape above and refuses
   one that does not match, naming the first field that is wrong;
3. refuses any `studio.json` or `verdict.json` that carries a
   `schema_version` it does not know, rather than guess.

CI's `theme` job (`tests/integration.test.ts`) holds Bench to the real
theme on every push: it makes a site from the newest release in the range
exactly as Create site does (download, `new-project`, Composer, git),
rolls and picks a run, runs `studio design --credits` and `studio check` on
what `pick` wrote, and the theme's own `scripts/check.php`. A theme release
that the design tools no longer understand fails there, and so does a theme
that still carries design tools. CI's `site-tools` job runs the design
tools' unit tests against the theme's `main`.

## Where the spec and the studio differ

The Bench spec (December 2026) assumed shapes the studio did not ship when
it was still the theme's (0.11.1). Bench kept the shipped shapes, so runs
from that time still open. Each gap:

| Spec | Studio as shipped | Bench today |
| --- | --- | --- |
| `schema_version: '0.11.0'` in `studio.json` and `verdict.json` | none | version range + shape check (above) |
| `/tmp/studio-<seed>/` | `$TMPDIR/design-studio-<seed>/` or any `--studio` | scans both names, plus `--studio` folders |
| Verdict: `layout_group`, `close_to_control`, `differing_axes`, `survivors`, `retry_recommended`, `similarity_notes` | `group`, `verdict`, `reason`, `picked`, `apart` | shows those fields; derives nothing |
| Keyed check output for 7 rules | `measured.result` + sentences, 4 machine checks | shows the sentences verbatim |
| `cut_by: "playwright"`, `promoted: true` | not recorded | badges a failed measurement as such from `measured.result`; promote is not recorded |
| `isolation: 'process' \| 'api'` | `'process' \| 'prompt-only'` | `prompt-only` shows the "Non-isolated fallback run" warning |
| `studio.lock` | not written | Bench-owned; held while the page runs `more` or `pick` |
| `composer design -- --answers=... --apply` copies `studio.json` | `--answers` carries the roll | Bench's `pick` writes `design/pick.json`; `studio design --answers` carries the roll |

## Site folders

Bench makes each site at `<workspace>/<slug>/` (the workspace is `sites/` beside the Bench checkout unless `--workspace` names another; since 0.8, sites an older Bench made beside the checkout are moved in when Bench starts) from a release tag of the theme (the newest `vX.Y.Z` inside the range above, from `git ls-remote --tags`): `git clone --depth 1 --branch <tag>` into `theme/`, the clone's `.git` removed, then `studio new-project` (which writes `design/design.json`), `composer update --lock` and a fresh `git init` and commit in `theme/`. A new project restarts its own version at 0.1.0, so Bench checks the contract against the tag it started from (`bench.json` `themeTag`), not `style.css`. Studios go in `<workspace>/<slug>/designs/`, and the chosen design's files in `<workspace>/<slug>/design/`, both outside the theme.

## What Bench adds to a studio folder

Into a run folder, besides what the studio commands write, it adds only these:

- `STEPS.md`, what `roll` (and `more`) printed, for the agent in the developer's editor (the agent writes it when it rolls; Bench adds the second round).
- `studio.lock` (`{ pid, startedAt }`), held while it runs `more` or `pick` there and removed afterwards.

The agent adds one file Bench reads, because the build prompt asks for it: `PROPOSAL.md`, Claude's note to the owner about the proposal, with a `## Questions` section. Bench shows it in step 4 as plain Markdown (rendered as text, never as HTML).

Besides run folders, a site's `designs/` holds `brief-<seed>.md`, the brief each run was rolled from.
