# Theme contract

Bench owns the design studio (since Bench 0.5): everything that happens
before the owner chooses a design. `blockstudio-theme` owns everything
after. This file pins the line between them: the files the studio writes,
the two files the pick hands to the theme, and the theme commands Bench
still runs. When either side changes one of these, this file and
`src/server/contract.ts` change in the same pull request.

| | |
| --- | --- |
| Theme | `webmultipliers/blockstudio-theme` |
| Pinned commit | `819511d6a4ef2c6b2d2fc5b0f5bd1fbf2cd1c3fa` (0.12.0, PR #48, 2026-12-09) |
| Versions Bench accepts | `>= 0.11.0` and `< 0.15.0` (0.13.x hands the studio to Bench; 0.14.x has no studio left, only the hand-off files), read from `Version:` in the theme's `style.css` (new sites start from the newest tag in range) |
| Studio moved from | the theme's `composer design -- --roll/--refs/--more/--pick`, `npm run studio -- render`, `docs/design/brief.md` (0.12.0); removed from the theme in 0.14.0 |
| `schema_version` | **None emitted.** See "Versioning" below. |

## The studio (Bench's)

`node <bench>/dist/bin/studio.js <command>` (`bin/studio.ts`,
`src/server/studio/`). The agent in the developer's editor runs it as the
site's `CLAUDE.md` says; Bench's own runner runs the same command.

| Command | What it does | Writes |
| --- | --- | --- |
| `roll --brief=FILE --studio=DIR [--seed=N]` | Draws four candidate rolls from the seed, creates the run folder (refuses one under a theme, or one that already holds `studio.json`) and prints the steps | `DIR/studio.json` (with `made_by: "blockstudio-bench <version>"`), `DIR/{site,brief}.md`, `DIR/refs.json`, `DIR/owner/owner.json`, a folder per process (`t1`..`t4`, `control`, `critic`) each with `PROMPT.md`, `site.md`, `brief.md`; designers also `roll.json` |
| `refs --studio=DIR` | Reads the owner's files (`owner/`, `owner/owner.json`) and the open-collection objects in `refs.json` (`met`, `artic`, `cleveland`, by object id, never a URL), refuses any whose rights are not CC0, public domain or CC BY, and hands every designer the owner's files and a different two objects, the critic all of them | `DIR/refs/<id>.jpg`, `DIR/lineage.json`, `DIR/<id>/refs/` and `DIR/<id>/refs.json`, `studio.json` `references` and each candidate's `dealt` |
| `render --studio=DIR` | Renders and measures every candidate at both profiles, merges `notes.json` and `critic/verdict.json`, writes the contact sheet | per candidate `desktop.png`, `phone.png` (`-dark` variants when `thumb-dark.html` exists), `measured.json`, `REFINE.md`; `critic/<id>-<profile>.png` for passing candidates and the control; `contact-sheet.{html,png}`; updates `studio.json` |
| `more --studio=DIR` | A second round of four (`t5`..`t8`, `round: 2`), once | `studio.json`, new folders |
| `pick --studio=DIR --id=tN [--theme=DIR]` | Records the owner's pick (never the control); the theme defaults to `<site>/theme` beside `<site>/designs/<run>` | `DIR/studio.json` `picked`; **the hand-off**: `<theme>/docs/design/studio.json` and `<theme>/docs/design/lineage.json` (merged by entry id) |

The seed generator is Bench's own (`src/server/studio/roll.ts`): the same
seed always draws the same roll in Bench, but not the roll the theme's PHP
tool drew for that seed. Runs rolled by the theme still open; they carry no
`made_by`.

`DESIGN_AGENT` (environment) is the command that starts a headless agent in
a folder. With it set, `roll` records `isolation: "process"`; without it,
`"prompt-only"`.

Device profiles are the theme's two browser-test profiles: `desktop`
(Playwright's "Desktop Chrome") and `phone` ("Pixel 7"). Picture files are
named after them. The browser is Playwright's Chromium, installed by
`npm install` in Bench (`BENCH_CHROMIUM` names another).

## What Bench needs from the theme

All run from the site's `theme/`, `shell: false`.

| Command | What it does | Reads from the hand-off |
| --- | --- | --- |
| `php scripts/new-project.php --name --slug --ns` | Makes the clone the site's own theme | |
| `composer design -- --answers=FILE [--sketch=NAME]` | Writes the seed (or only a sketch) and applies it | `docs/design/studio.json` `seed` and `picked`, recorded in `design.json` as `roll` |
| `composer design -- --credits` | Writes `pages/credits` | `docs/design/lineage.json` entries marked `ships` |
| `composer check` | Repo rules, PHPUnit, PHPCS, PHPStan; fails on a shipped reference or an uncredited shipped asset in `docs/design/lineage.json` | `docs/design/lineage.json` |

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

The other rules of `docs/design/brief.md` (true copy, no stock photographs,
open-licence fonts, the action findable) are left to the critic and the
owner; keyboard and disclosure behaviour is measured only later, by the
theme's browser tests on a real site.

## Versioning

The theme emits no `schema_version`. Bench therefore:

1. reads `Version:` from the target's `style.css` and refuses a theme
   outside the range above, with the version it found;
2. checks every `studio.json` it opens against the shape above and refuses
   one that does not match, naming the first field that is wrong;
3. refuses any `studio.json` or `verdict.json` that carries a
   `schema_version` it does not know, rather than guess.

## Where the spec and the theme differ

The Bench spec (December 2026) assumed shapes the theme did not ship.
Bench follows the theme. Each gap, and what would close it:

| Spec | Theme 0.11.1 | Bench today |
| --- | --- | --- |
| `schema_version: '0.11.0'` in `studio.json` and `verdict.json` | none | version range + shape check (above) |
| `/tmp/studio-<seed>/` | `$TMPDIR/design-studio-<seed>/` or any `--studio` | scans both names, plus `--studio` folders |
| Verdict: `layout_group`, `close_to_control`, `differing_axes`, `survivors`, `retry_recommended`, `similarity_notes` | `group`, `verdict`, `reason`, `picked`, `apart` | shows the theme's fields; derives nothing |
| Keyed check output for 7 rules | `measured.result` + sentences, 4 machine checks | shows the sentences verbatim |
| `cut_by: "playwright"`, `promoted: true` | not recorded | badges a failed measurement as such from `measured.result`; promote waits for the theme to record it |
| `isolation: 'process' \| 'api'` | `'process' \| 'prompt-only'` | `prompt-only` shows the "Non-isolated fallback run" warning |
| `studio.lock` | not written by the theme | Bench-owned; reported when present (Milestone 2 writes it) |
| `composer design -- --answers=... --apply` copies `studio.json` | `--pick` copies it; `--answers` carries the roll | read-only in Milestone 1 |

## Site folders

Bench makes each site at `<workspace>/<slug>/` from a release tag of the theme (the newest `vX.Y.Z` inside the range above, from `git ls-remote --tags`): `git clone --depth 1 --branch <tag>`, the clone's `.git` removed, then `php scripts/new-project.php --name --slug --ns`, `composer update --lock`, `npm ci`, `npx playwright install chromium` and a fresh `git init` and commit. A new project restarts its own version at 0.1.0, so Bench checks the contract against the tag it started from (`bench.json` `themeTag`), not `style.css`. Studios go in `<workspace>/<slug>/designs/`, outside the theme as the theme requires.

## What Bench adds to a studio folder

Bench writes into the theme only at the pick (the two hand-off files above). Into a run folder, besides what the studio commands write, it adds only these:

- `STEPS.md`, what `roll` (and `more`) printed, for the agent in the developer's editor (the agent writes it when it rolls).

Besides run folders, a site's `designs/` holds `brief-<seed>.md`, the brief each run was rolled from.
- `studio.lock` (`{ pid, startedAt }`), held while it runs something there and removed afterwards.
- `bench-chat.json`, holding the owner's change requests for each design and the agent's replies.
- `<id>/thumb.failed.html`, the previous drawing of a design that was redrawn by "Redraw the ones that failed".
- `critic/verdict.rejected.json`, a verdict that failed the shape check twice, kept for reading. Render never merges it.

Agent processes are started in `<studio>/<id>/` with the first line of the prompt only. `PROMPT.md` or `REFINE.md`, which the studio wrote, says everything else. An owner's change request is appended to that line between `<<<` and `>>>`.
