# Blockstudio Bench

**Start here for a new site.** Bench makes a folder for each site, pulls [blockstudio-theme](https://github.com/webmultipliers/blockstudio-theme) into it and sets it up. You tell Claude about the business in VS Code's chat panel, and watch the designs it draws appear in Bench as they land. You choose one, Claude turns it into a proposal you settle in Bench, builds it, and you review the site in a local WordPress and export the theme.

```
Create site → 1 Brief → 2 Draw → 3 Choose → 4 Propose → 5 Build → 6 Review → 7 Export
(Bench)       tell      Claude    one        Claude      Claude    the site   the theme
              Claude    draws     design     sketches,   builds    in Cove,   as a zip
              (chat)    first                you answer  until     a design
                        screens              & approve   checks    review
                                                         pass
```

Why not ask Claude directly? Asked once, an agent draws the same safe page every time. Bench's design studio pushes each design into a different random layout, has each drawn without seeing the others, measures all of them for contrast and phone layout, and has a critic compare them against the "obvious" page. Bench sets that up, gives Claude the steps, and shows you the results.

## Start (once per computer)

You need Node 20+, Git, PHP 8.2+, Composer, VS Code and the Claude Code extension. On a Mac with Homebrew:

```sh
brew install node php composer
```

1. Make a folder for your sites (for example `~/Sites`) and open it in VS Code: **File → Open Folder…**
2. Open the terminal in VS Code (**Terminal → New Terminal**) and pull in Bench:

```sh
git clone https://github.com/webmultipliers/blockstudio-bench.git && cd blockstudio-bench && npm install
```

`npm install` also downloads the browser Bench takes screenshots with, so the first time takes a few minutes.

3. Start it:

```sh
npm start
```

4. Cmd-click the address it prints (http://127.0.0.1:4173). Leave that terminal open; Ctrl-C stops Bench.

Next time, only steps 3 and 4 (`cd blockstudio-bench && npm start`). To update Bench: `git pull && npm install`.

## Make a site

1. **Create site.** Type the business name. Bench makes `sites/<name>/` beside the `blockstudio-bench` folder, downloads the newest blockstudio-theme release it supports into `theme/`, renames it for the site with Bench's `new-project` tool, installs its PHP tools and saves a first git commit. It takes a few minutes the first time; the page shows each step, and a failed step can be retried from where it stopped.
2. **Tell Claude about it.** Bench shows a first message to paste into the Claude chat panel in VS Code. Claude reads the site's `CLAUDE.md`, asks you about the business (what it is, the headline, the main action, the facts, the voice), shows you the brief, and rolls a run with Bench's studio command: four random starting points and a baseline in `designs/design-studio-<seed>/`. Bench opens the run as soon as the folder appears.
3. **Claude draws.** Still in the chat, Claude first asks whether you have photos of the business (the place, the work, the signs) and picks a few objects from open museum collections to look at; no website is ever copied. Then it draws each design, takes screenshots and checks them with Bench's studio command, and runs the critic. Allow the commands it asks to run. Each design shows up in Bench as it lands.
4. **Choose.** Click a design to see it on desktop or phone. To change one, tell Claude in the chat ("Change design 2: bigger headline"); the picture updates when Claude is done. Choose one and press **Send it to Claude →**.
5. **Propose.** First, send your pick: start a new chat in the Claude panel and paste the prompt Bench shows. Claude follows Bench's design playbook: your choice is the pick, so it writes one proposal from that design and sketches it into the site's `design/` folder. As soon as the sketch lands, the same step shows it at desktop or phone width with Claude's note and the questions it needs answered (how people get in touch, missing facts). Answer them in the chat, or type them into Bench and paste the prompt it gives you. Ask for changes the same way. Press **Approve and build →** and paste that prompt when you're happy.
6. **Build.** Claude applies the proposal with Bench's `studio design`, builds the blocks and pages in `theme/`, and runs the checks. Bench opens this step once the proposal is applied and runs the theme's own check (`php scripts/check.php`) and its design check (`studio check`) whenever the theme or the design changes, listing what is left ("Still to do: 3 things") until both pass.
7. **Review.** Opens once the checks pass. **Set up the site in Cove** makes a site of the same name in [Cove](https://cove.run) (`https://<name>.localhost`; install Cove first), links the theme into it and adds the pages with the theme's own deploy script. The theme stays in your workspace: Cove keeps only WordPress and its database in `~/Cove`, and reads the theme through the link, so a file Claude changes shows when you reload. **Update pages** loads pages Claude added since. **WordPress admin** signs you in with `cove login`. With the site running, Bench gives you a prompt for a design review in a new chat: a reviewer that didn't build the pages checks them and fixes what is weak. Each time the site is set up or its pages updated, and before a zip, Bench retakes the theme's `screenshot.png` (the picture under Appearance → Themes, 1200×900) from the home page in Cove, or from the proposal's sketch when the site isn't in Cove yet.
8. **Export.** **Download the theme (.zip)** builds an installable theme the way the theme's releases are made (Blockstudio included, dev files left out), for **Appearance → Themes → Add New Theme → Upload Theme** on any WordPress.

Each site folder looks like this:

```
~/Sites/harbour-bakery/
  CLAUDE.md    how Claude takes the brief, rolls and draws here (Bench rewrites it when it starts)
  bench.json   Bench's record: name, theme version, setup state
  .claude/     Bench's skills for Claude: the playbook, one stage each
  theme/       the site's WordPress theme, its own git repository
  design/      the chosen design: the seed (design.json), the pick, credits for references, the proposal's sketch
  designs/     one folder per design run
```

Your sites are listed on Bench's start page, each with a picture of its latest designs and what comes next; clicking one opens it at the step it is on. Every step of a site has the same layout: a slim icon bar down the left edge for the seven steps (Brief, Draw, Choose, Propose, Build, Review, Export), what to do beside it, the designs, sketch or site large on the right. **Activity** at the top right shows what Bench has run (setup, the pick, Cove, the zip). Closing Bench loses nothing: everything is in those folders.

| Flag (after `npm start --`) | Default | |
| --- | --- | --- |
| `--workspace` | `sites/` in the folder `blockstudio-bench` is in | where site folders are made |
| `--port` | `4173` | Bench stops if the port is taken rather than pick another |
| `--theme-source` | the theme's GitHub repository | a git URL or local clone to pull the theme from (also `BENCH_THEME_SOURCE`) |

`BENCH_HABITS` (environment) is the habit check that runs when designs are screenshotted: `off` switches it off, anything else is the command to run in place of `npx --yes impeccable@4.13.8`. `BENCH_WP` (environment) picks the WordPress that **Start the site** runs: a version such as `7.1`, or a URL to a WordPress zip. The default is the latest release.

## How it works

Bench does the designing; the theme is only the theme (blocks, templates, tokens, its checks and its deploy) and carries none of the design tools. The studio is one command, `node <blockstudio-bench>/dist/bin/studio.js` (the site's `CLAUDE.md` gives it in full): `roll` makes a run folder with a random starting point per design, `refs` checks and hands out the references (your own photos and objects from open museum collections, never a website), `render` takes the screenshots and checks contrast and the phone layout, `more` rolls four more, `pick` records your choice in the site's `design/pick.json` and `design/lineage.json`, `design` writes the proposal's sketch and then applies it to the theme (`site-tools/playbook.md` is the whole workflow), `check` checks the theme against the design, `test` runs the site's browser tests (the theme's `tests/demo.spec.js`, desktop and phone) against the site in Cove with Bench's own Playwright, so nothing needs installing in `theme/`, and `new-project` renames a fresh theme for the site. Bench runs the pick (and `more`); Claude in VS Code runs the roll and the rest, keeping what the roll printed as `STEPS.md` in the run folder. Runs made by the theme's old studio commands (before theme 0.14) still open. Bench polls the designs folders every second and a half and updates the page when anything changes. Bench never starts an agent itself: drawing happens in your chat with Claude. Exactly what Bench reads from the theme is pinned in [CONTRACT.md](CONTRACT.md).

Claude builds a site by Bench's playbook (`site-tools/playbook.md`). Bench cuts it into three skills in each site's `.claude/skills/`, rewritten from the playbook whenever Bench starts: `bench-propose` (the brief to the proposal), `bench-build` (applying it, the blocks, pages and copy, to a passing check) and `bench-review` (the design review, and done). Each holds the rules that never bend plus only its own steps, so Claude reads the stage it is on and not the whole workflow. The prompts Bench gives you name the skill's file in full, so they work whatever folder VS Code has open.

Two places use an outside design skill, [Impeccable](https://github.com/pbakaus/impeccable) (Apache-2.0), run as a program of its own and never copied into Bench. When designs are screenshotted, its detector looks at each first screen for the marks of a page made by habit (the usual fonts, gradient text and the like); what it finds is advice the designer weighs on its second pass, never a failure, and the critic never sees it. It needs `npx` and, the first time, the network; without them designs are measured as before. And once a site is built and running in Cove, step 6 (Review) offers a prompt for a design review of the real pages (the playbook's step 9): the skill is installed in the site's folder for that step and removed after, because the studio refuses to draw while a design skill is where a designer would load it.

What the designers can still see: your Claude Code user settings and memory (for example `~/.claude/CLAUDE.md`). Designers and critic also share one model's habits.

## Security

- Bench listens only on `127.0.0.1` and exits if it can't get that address.
- Every API call needs the per-launch token that the page carries, a matching `Host` header, and no foreign `Origin`.
- Designs are agent-written HTML. They are shown in sandboxed iframes with scripts off, served with `Content-Security-Policy: sandbox`.
- Files are read only inside run folders. Bench refuses `..` and symlinks that lead out.
- Processes start without a shell. Only `git`, `php`, `composer`, `cove`, `bash` (the theme's own `scripts/post-deploy.sh`) and Bench's own studio (with this Node) are ever started.
- The proposal's sketch is shown like a design: sandboxed, scripts off, their stylesheet and fonts inlined from inside the theme only. The site runs in Cove at `https://<name>.localhost`, a different origin from Bench, so it cannot call Bench's API. In Cove's folder Bench writes only the link `wp-content/themes/<slug>` → `sites/<slug>/theme`, and it never deletes a Cove site.
- Bench strips secrets from the live log before sending it to the page.

## Develop

```sh
npm test            # vitest: contract, guard, redaction, the API, the page's two studio steps with a stand-in, the studio (render runs when Chromium is installed)
(cd site-tools && composer install && BENCH_THEME=/path/to/blockstudio-theme composer test)  # the PHP design tools
BENCH_INTEGRATION=1 npx vitest run tests/integration.test.ts  # a real site from the newest theme release, rolled and picked (needs PHP and Composer; CI runs it)
npm run typecheck
npm run build
npm run dev:client  # Vite on 5173, proxying /api to a Bench on 4173
```
