---
name: elemental-dev
description: Run, check and preview the elemental web app. Use before running any npm or npx command in this repo, and when the preview misbehaves.
---

# Working on elemental

## Environment

Node 24+ must be on PATH.

## Shared know-how

Load the `web-stack` skill first (a user-level skill, kept outside this repository). It covers Node on PATH, lint, formatting, commit hooks, Vite, the preview pane and Playwright. Its `three.md` covers three.js and React Three Fiber. This file holds only what is particular to elemental.

## Commands

- `npm run dev`: dev server at http://localhost:5173.
- `npm run check`: types, lint, formatting, unit tests and docs. Required before finishing.
- `npm run test:e2e`: builds, serves on port 4173 and runs the Playwright browser tests (about a minute).
- `npx playwright test --config playwright.perf.config.ts --trace off -g "lens|walking"`: runs only the frame-work perf tests (`perf:frames`, `perf:tint`, `perf:temp`), about 35 s; `npm run perf` also runs the slow load tests.
- `npx prettier --write <files>`: fixes formatting failures.

## Preview pane

The repo's `.claude/launch.json` defines `elemental-web` on port 5174, so it does not clash with another Vite app on 5173. Open `http://localhost:5174/?perf` for the draw-call and frame-time overlay.

If `preview_start` fails with "Port 5174 is already in use", another session's server is serving this folder: open `http://localhost:5174/` with `preview_start {url}` instead; it serves the same files with HMR.

`elemental-build` (port 4174) builds and serves the production build. Use it for anything that differs between dev and build: React Three Fiber's curated `three` namespace (a JSX element missing from `src/scene/threeCatalogue.ts` breaks only the build; `npm test` catches it first).

With `?tune` the dev server shows a leva panel over `CONFIG`; it never exists in a production build.


## Gotchas

- To drive `CONFIG` from the page console, import `config.ts` at the exact URL the app loaded (after an edit Vite adds `?t=…`; list it with `performance.getEntriesByType('resource')`). Another URL gives a second module instance whose `setConfig` changes nothing on screen.

- `npm run data` hits PubChem and Wikidata live. Run it only when refreshing data; tests use the fixtures in `src/core/elements/__fixtures__/`.
- Tile labels draw from a committed atlas (`src/assets/label-atlas.*`). A label character the atlas lacks fails `npm test`; run `npm run atlas` (about 5 s, launches Playwright's Chromium) and commit both files.
- `npm run check` ends with `size:check`, which builds the app (about a second) and fails above its ceilings (shell 76 KB, total 334 KB of gzipped JS, ADR 0003). The check rounds to a whole kilobyte, so it fails half a kilobyte above the ceiling; ADR 0003's "Where it stands" table has the current numbers. For the exact total and the cost by source file, build with `--sourcemap hidden` into the scratchpad and split the chunks with `source-map-js`.
- In a hidden pane, lens eases (0.4 s) take seconds to finish, so a screenshot right after a hash change shows the old state. Wait about 8 s before judging a lens visually.
- `src/data/elements.json` and `compounds.json` are stored by column (ADR 3). Read them through `ELEMENTS` and `COMPOUNDS` (which decode with `fromColumns`), never by importing the JSON; `compound-shapes.json` crystals hold bond rules, so take bonds from `crystalBonds`, and its coordinates are whole hundredths of an ångström, so read them through `inAngstrom`.
- `dev/plan.md` is long (well over 100 KB). Read its "Next" line and `grep -n` the current phase rather than printing the whole file.
- Drive walking from the page console with `KeyboardEvent`s dispatched on `window` (keydown by `code`, wait, keyup); clicking the canvas is a tap-to-walk.
- To set up a Combine carry quickly: in the page console, import `src/state/store.ts` at the URL the app loaded (as for `config.ts`) and call `useAppStore.getState().setCarry(['H','H','O'])` after `setCombineOpen(true)`. In e2e, set `location.hash = '#/Cl'` to fly to a tile: the store survives, so press `c` there (see the forming perf test). Forming's clock caps each frame at 0.1 s, so in a hidden pane a lattice takes many seconds to finish growing.
- CI's browser tests run on a software GPU, often below 10 fps, with one worker. Every scene step caps dt at 0.1 s, so walks take several times longer there than locally: wrap any e2e timeout that waits on the scene in `slow()` (`e2e/smoke.spec.ts`, ×4 on CI). A test that passes locally and times out on CI part way along a walk is this, not a bug. Read a failed run's `error-context.md` from its `playwright-report` artifact (`gh run download <id> -n playwright-report`) to see how far it got.
- Releases deploy to GitHub Pages from a `v*` tag (`.github/workflows/deploy.yml`, ADR 0021); `gh workflow run deploy -f ref=<tag>` redeploys. The deploy first runs `check.yml` (check and browser tests) on that commit and stops if it is red. The Pages build sets `--base /elemental/`, so a hard-coded absolute asset URL works locally and breaks live.
- `elemental-pages` (port 4180) builds with the Pages base path and serves it at http://localhost:4180/elemental/, to check a deploy before tagging.
- Sound (ADR 22) cannot be heard from the preview pane or headless Chromium. `e2e/sound.spec.ts` injects a probe (`window.soundProbe`: contexts, oscillators, noise sources, peak output level) before the page loads; reuse it rather than judging by ear. Call its `ready()` once per test: a second `addInitScript` wraps the prototypes again and counts every oscillator twice; to compare two tiles, fly with `location.hash` and count the difference. Switching sound on while standing chimes the tile underfoot and nothing else, which makes a clean count of a chime's partials. The engine chunk loads only after sound is switched on (`M`), and the pane keeps the stored flag between visits (`localStorage` `elemental:sound`): switch it off again after a check.
- Element reactions (ADR 23) are too quick to judge from one screenshot. In `e2e/sound.spec.ts` the probe's `stops` lists how long each oscillator was asked to play, in ms: 20 is a tick, 200 a stomp's thump. To see a float or a stomp, screenshot every 30 ms or so from a scratch Playwright script on the GPU while walking onto the tile (Ne → He, Re → Os, Mn → Fe as the control) and lay the frames out in one sheet; a tick's shiver is a few pixels, so raise `tickShiver` for the look and put it back.
- Family particles (ADR 24) are over in about a second, and the tile status (`data-tile`) changes after the burst has started. To see them, screenshot every 40 ms from the key press that steps onto the tile, in headless Chromium on the GPU, and lay the frames out in one sheet. Lens and context parameters go after the hash (`#/Na?colour=density`), not in the page's query. With `?perf` the draw calls read 11 or 12 depending on whether a particle is in the air at that instant.
- Frame-sheet scripts are kept in `dev/shots/` (git-ignored): `fam.mjs` walks onto a tile and lays the frames out, `panel.mjs` screenshots the panel on a symbol. Both need the dev server on 5174. To step one tile, hold the arrow key for about 450 ms: a bare `keyboard.press` is too short to leave the tile.
- A hero element (ADR 25) rests in its family colour, so a screenshot of the idle table never shows it: look at it from a frame sheet of the figure stepping on (Pt → Au).
- The build blanks three's unused shader text (ADR 27, `scripts/three-shaders.ts`). Before using a new three material or material feature, take it off the list there; a shader error shows only in the production build's console, which the browser tests watch.
- The showcase mesh (ADR 28) covers only the tile underfoot. `dev/shots/stand.mjs` (`S=<dir> OUT=<name> node dev/shots/stand.mjs Au Hg Si`, dev server on 5174) gives a close crop of the figure standing on each tile; `HASHQ='?t=700'` adds a lens. With `?perf` the draw calls read 12 or 13 on a showcase tile, depending on whether a particle is in the air.
- The figure keeps breathing with reduced motion, so two screenshots of it never match. To prove a tile is still, compare a small patch of the tile clear of the figure.
- Idle acts (`core/gait.ts`) need tens of seconds of standing. `dev/shots/bored.mjs` (dev server on 5174) sets short timings through `setConfig` (`idlePeriod` 3, `boredAfter` 6, `sitAfter` 14.5), lays out a frame every 0.33 s and prints frames per second, so the pacer's busy spans show. The default camera is behind the figure: judge the sit by the feet coming out, not by the face.
- For the exact gzipped total, `npx vite build --outDir <scratch>` and sum `gzipSync` of each `assets/*.js` (the check rounds to whole KB).
