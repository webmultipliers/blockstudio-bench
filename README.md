# Blockstudio Bench

**Start here.** Bench is the first step of a new WordPress site built on [blockstudio-theme](https://github.com/webmultipliers/blockstudio-theme). You describe the business. Claude draws four quite different first screens, and you see them side by side on desktop and phone. You can ask Claude to change any of them, then choose one. Bench then gives you the exact prompt to paste into Claude Code in VS Code, and Claude Code builds the site in the theme from your choice.

```
 1 Describe the site  →  2 Claude draws first screens  →  3 Choose a direction  →  4 Build it with Claude
   (in Bench)             (in Bench, 3–6 minutes)          (in Bench, chat to change)  (in VS Code)
```

Why not ask Claude directly? Asked once, an agent draws the same safe page every time. Bench runs the theme's design studio for you. Each design comes from a separate Claude process that has never seen the theme. Each one is pushed into a different random layout. All of them are measured for contrast and phone layout, and a critic compares them against the "obvious" page. The result is real choices, not one guess.

## Setup (once)

You need a Mac or Linux machine with Node 20+, PHP 8.2+, Composer and Claude Code. Bench runs on your computer only (http://127.0.0.1:4173).

```sh
# 1. Tools (macOS with Homebrew; skip what you have)
brew install node php composer
npm install -g @anthropic-ai/claude-code
claude            # log in once, then type /exit

# 2. The theme, with its screenshot tools
git clone https://github.com/webmultipliers/blockstudio-theme
cd blockstudio-theme
composer install
npm ci && npx playwright install chromium
cd ..

# 3. Bench
git clone https://github.com/webmultipliers/blockstudio-bench
cd blockstudio-bench
npm ci && npm run build
```

## Run it

```sh
cd blockstudio-bench
node dist/bin/cli.js --target ../blockstudio-theme
```

Open **http://127.0.0.1:4173**. If anything from Setup is missing, the page lists it with the command that fixes it.

1. **Describe the site.** Paste the brief: the business name, what it does, the headline, the main action and true facts. Press **Draw first screens**.
2. **Wait while Claude draws.** Designs appear on the right as they finish. Each one is screenshotted and checked, and a critic marks the two best and most different with ★.
3. **Choose.** Click a design to see it full size on desktop or phone. Type a change in the box ("warmer background", "bigger headline") and Claude redraws it. Choose one or two, then press **Build with Claude →**.
4. **Build.** Click **Open in VS Code**, start Claude Code in the theme folder, and paste the prompt Bench shows. Claude turns the chosen design into the theme's tokens, blocks and pages, shows you a sketch to approve, and runs the theme's checks.

Earlier runs are listed on the start page. Closing Bench loses nothing, because a run is just a folder on disk.

| Flag | Default | |
| --- | --- | --- |
| `--target` | current folder | the theme checkout |
| `--port` | `4173` | Bench stops if the port is taken rather than pick another |
| `--agent` | `claude` | `claude` or `codex`; or set `DESIGN_AGENT` to any headless command |
| `--studio` | none | a run folder made outside the temp folder, repeatable |

## How it works

Bench never re-implements the theme. Every step is one of the theme's own commands. A roll is `composer design -- --roll`, the screenshots and checks are `npm run studio -- render`, and a pick is `composer design -- --pick`. Bench starts an agent process for each design, for the baseline and for the critic, each in its own folder with a cleaned environment and a time limit. Exactly what Bench reads from the theme is pinned in [CONTRACT.md](CONTRACT.md).

What the designers can still see: your Claude Code user settings and memory (for example `~/.claude/CLAUDE.md`). Designers and critic also share one model's habits.

## Security

- Bench listens only on `127.0.0.1` and exits if it can't get that address.
- Every API call needs the per-launch token that the page carries, a matching `Host` header, and no foreign `Origin`.
- Designs are agent-written HTML. They are shown in sandboxed iframes with scripts off, served with `Content-Security-Policy: sandbox`.
- Files are read only inside run folders. Bench refuses `..` and symlinks that lead out.
- Processes start without a shell. Only `composer`, `npm`, the chosen agent and `code` are ever started.
- Bench strips secrets from the live log before sending it to the page.

## Develop

```sh
npm test            # vitest: contract, guard, redaction, the API, the run loop with stand-ins
npm run typecheck
npm run build
npm run dev:client  # Vite on 5173, proxying /api to a Bench on 4173
```
