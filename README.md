# Blockstudio Bench

**Start here for a new site.** Bench makes a folder for each site, pulls [blockstudio-theme](https://github.com/webmultipliers/blockstudio-theme) into it and sets it up. You tell Claude about the business in VS Code's chat panel, and watch the designs it draws appear in Bench as they land. You choose one, and Bench gives you the prompt that has Claude build the real theme from it.

```
Create site  →  1 Tell Claude about it  →  2 Claude draws first screens  →  3 Choose a direction  →  4 Build it with Claude
(Bench)         (VS Code chat panel)      (chat panel; Bench shows them    (Bench)                   (chat panel)
                                           live)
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

1. **Create site.** Type the business name. Bench makes `sites/<name>/` beside the `blockstudio-bench` folder, downloads the newest blockstudio-theme release it supports into `theme/`, renames it for the site, installs its PHP tools and saves a first git commit. It takes a few minutes the first time; the page shows each step, and a failed step can be retried from where it stopped.
2. **Tell Claude about it.** Bench shows a first message to paste into the Claude chat panel in VS Code. Claude reads the site's `CLAUDE.md`, asks you about the business (what it is, the headline, the main action, the facts, the voice), shows you the brief, and rolls a run with Bench's studio command: four random starting points and a baseline in `designs/design-studio-<seed>/`. Bench opens the run as soon as the folder appears.
3. **Claude draws.** Still in the chat, Claude first asks whether you have photos of the business (the place, the work, the signs) and picks a few objects from open museum collections to look at; no website is ever copied. Then it draws each design, takes screenshots and checks them with Bench's studio command, and runs the critic. Allow the commands it asks to run. Each design shows up in Bench as it lands.
4. **Choose.** Click a design to see it on desktop or phone. To change one, tell Claude in the chat ("Change design 2: bigger headline"); the picture updates when Claude is done. Choose one or two and press **Build with Claude →**.
5. **Build.** Start a new chat in the Claude panel and paste the prompt Bench shows. Claude works in the site's `theme/` folder: it writes two proposals from what you chose, shows you a sketch of each to pick from, then turns that one into the theme's tokens, blocks and pages and runs the theme's checks.

Each site folder looks like this:

```
~/Sites/harbour-bakery/
  CLAUDE.md    how Claude takes the brief, rolls and draws here (Bench rewrites it when it starts)
  bench.json   Bench's record: name, theme version, setup state
  theme/       the site's WordPress theme, its own git repository
  designs/     one folder per design run
```

Your sites are listed on Bench's start page. Closing Bench loses nothing: everything is in those folders.

| Flag (after `npm start --`) | Default | |
| --- | --- | --- |
| `--workspace` | `sites/` in the folder `blockstudio-bench` is in | where site folders are made |
| `--port` | `4173` | Bench stops if the port is taken rather than pick another |
| `--theme-source` | the theme's GitHub repository | a git URL or local clone to pull the theme from (also `BENCH_THEME_SOURCE`) |

## How it works

Bench owns the design studio, everything before a design is chosen; the theme owns everything after. The studio is one command, `node <blockstudio-bench>/dist/bin/studio.js` (the site's `CLAUDE.md` gives it in full): `roll` makes a run folder with a random starting point per design, `refs` checks and hands out the references (your own photos and objects from open museum collections, never a website), `render` takes the screenshots and checks contrast and the phone layout, `more` rolls four more, and `pick` records your choice in the theme as `docs/design/studio.json` and `docs/design/lineage.json`. From there the theme's own `composer design -- --answers` and `composer check` take over. Bench runs the pick (and `more`); Claude in VS Code runs the roll and the rest, keeping what the roll printed as `STEPS.md` in the run folder. Runs made by the theme's old studio commands (before theme 0.14) still open. Bench polls the designs folders every second and a half and updates the page when anything changes. Bench never starts an agent itself: drawing happens in your chat with Claude. Exactly what Bench reads from the theme is pinned in [CONTRACT.md](CONTRACT.md).

What the designers can still see: your Claude Code user settings and memory (for example `~/.claude/CLAUDE.md`). Designers and critic also share one model's habits.

## Security

- Bench listens only on `127.0.0.1` and exits if it can't get that address.
- Every API call needs the per-launch token that the page carries, a matching `Host` header, and no foreign `Origin`.
- Designs are agent-written HTML. They are shown in sandboxed iframes with scripts off, served with `Content-Security-Policy: sandbox`.
- Files are read only inside run folders. Bench refuses `..` and symlinks that lead out.
- Processes start without a shell. Only `git`, `php`, `composer` and Bench's own studio (with this Node) are ever started.
- Bench strips secrets from the live log before sending it to the page.

## Develop

```sh
npm test            # vitest: contract, guard, redaction, the API, the page's two studio steps with a stand-in, the studio (render runs when Chromium is installed)
BENCH_INTEGRATION=1 npx vitest run tests/integration.test.ts  # a real site from the newest theme release, rolled and picked (needs PHP and Composer; CI runs it)
npm run typecheck
npm run build
npm run dev:client  # Vite on 5173, proxying /api to a Bench on 4173
```
