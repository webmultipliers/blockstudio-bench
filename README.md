# Blockstudio Bench

A localhost workbench for [blockstudio-theme](https://github.com/webmultipliers/blockstudio-theme)'s design studio. It reads a studio run that the theme's own tools made, then shows the contact sheet at Desktop Chrome and Pixel 7 sizes, each candidate's roll, what `npm run studio` measured, and the critic's record. It never re-implements a theme rule. What it reads is pinned in [CONTRACT.md](CONTRACT.md).

**Status: Milestone 1, a read-only reviewer.** Bench runs no theme commands yet. You roll, draw, render and judge with the theme's CLI, and Bench shows the result. Running the studio from Bench (roll, designers, render, critic, retry) is Milestone 2.

## Prerequisites

- Node 20 or later.
- A checkout of `blockstudio-theme` at **0.11.x**. Bench refuses other versions (see CONTRACT.md).
- At least one studio folder made with `composer design -- --roll` and measured with `npm run studio -- render`. For those you also need PHP 8.2+, Composer and the theme's Playwright (`npm ci` in the theme). Bench's preflight lists anything missing and how to fix it.

## Quickstart

```sh
git clone https://github.com/webmultipliers/blockstudio-bench
cd blockstudio-bench
npm ci && npm run build
node dist/bin/cli.js --target ../blockstudio-theme
```

Open the address it prints (`http://127.0.0.1:4173`). Bench finds studios in the temp folder by name (`design-studio-<seed>`, the theme's default). For a studio you rolled elsewhere with `--studio=DIR`, add `--studio DIR` (you can repeat it). The open run is kept in the address bar, so a reload brings you back to it.

| Flag | Default | |
| --- | --- | --- |
| `--target` | current folder | the theme checkout |
| `--port` | `4173` | Bench stops if the port is taken rather than pick another |
| `--studio` | none | extra studio folders, repeatable |

## What you see

- **Roll & Routing:** the studio folder, the isolation the run *recorded* (`process`, or `prompt-only` with a "Non-isolated fallback run" warning), the references loaded, and each candidate's three rolled numbers drawn as micro-diagrams with the designer's kept/broken flags.
- **Blind Studio:** the contact sheet (T1 to T4 and any second round, plus the control), the result of each measurement and every sentence `npm run studio` gave as written, the critic's group, verdict and reason, the rubric the critic was given, the raw `studio.json`, a sandboxed view of each candidate's own page, and **Export Studio Pack (.zip)**. When the owner has not picked yet, the exact `composer design -- --pick=…` command is shown next to each candidate the critic chose.

## Security

Bench listens only on `127.0.0.1`. If it cannot get that address it exits, and it never falls back to another one.

- The API wants the per-launch token. The server writes it into the page it serves, and every request must also carry a matching `Host` header and no foreign `Origin` (this blocks other web pages and DNS rebinding).
- Pictures and candidate pages are served same-origin only. Candidate HTML, which an agent wrote, is served with `Content-Security-Policy: sandbox` and shown in an `<iframe sandbox="">`, so its scripts don't run and it can't reach the API.
- File reads are limited to the studio folders Bench found. Bench refuses `..`, absolute paths and symlinks that lead out of a studio, and only serves files by the names the theme gives them.
- Bench never writes API keys anywhere. Anything sent over the event stream has key-shaped strings and key-named environment values removed first.

## Develop

```sh
npm test            # vitest: contract, guard, redaction, the API against tests/fixtures
npm run typecheck
npm run build       # UI to dist/client, server to dist/
npm run dev:client  # Vite on 5173, proxying /api to a Bench on 4173
```

`tests/fixtures/design-studio-81734` is a real studio. It was rolled by theme 0.11.1, given hand-written thumbnails (one passes, one is cut by the critic, one scrolls sideways on a phone, one was never drawn), and then rendered and judged with the theme's own `npm run studio -- render`.

## Roadmap

1. **Preflight and read-only reviewer** (this release).
2. Local CLI orchestrator: roll, run, retry from Bench, `studio.lock`, process-isolated agents, live log.
3. Direct API adapter and a critic from another model family, with a spend cap.
4. Compiler view (`--apply`, `composer check`, live or static preview, file inspector) and `npx` packaging.
