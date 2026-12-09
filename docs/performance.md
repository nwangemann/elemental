# Performance

Budgets and how to measure them. The decisions behind them are in [ADR 3](adr/0003-bundle-budget.md) (bundle) and [ADR 10](adr/0010-performance-pass.md) (this pass).

## Budgets

| What                                   | Budget                  | Enforced by     |
| -------------------------------------- | ----------------------- | --------------- |
| Shell JavaScript (gzipped)             | 100 KB (ceiling 76 KB)  | `npm run check` |
| All JavaScript (gzipped)               | 450 KB (ceiling 334 KB) | `npm run check` |
| Time to first move, fast connection    | 2 s                     | `npm run perf`  |
| Frame work while walking, p95          | 8 ms                    | `npm run perf`  |
| Frame rate on an integrated-GPU laptop | 60 fps                  | manual check    |

## Measuring

- `npm run size:check` (part of `npm run check`) builds the app, fails above the ceilings and prints the gzipped JavaScript by npm package, with the chunks each package lands in. It splits each minified chunk by its sourcemap and gzips each package's part alone, so the parts add up to a few KB more than the real total; read them as shares. Bytes no source maps to are listed per chunk: in `elements` that is the element data JSON (ADR 17), in `compounds` and `combineScene` the compound set and its shapes, in `Scene` the label atlas metrics and a little bundler runtime.
- `npm run perf` builds the app, serves it and runs `e2e/perf/perf.spec.ts` in Chromium. It prints nine JSON lines. `perf:load` holds the median time to first move on the fast connection and, per load, first paint, the scene chunk's request and arrival, the first scene frame and the first move, in milliseconds from navigation. `perf:load-slow` holds the same on a slow connection (1.6 Mbps down, 150 ms round trip, Lighthouse's mobile profile); it has no budget and is the baseline for load work. `perf:frames` holds the median, p95 and worst frame work while walking, the draw calls and the pixel ratio. `perf:tint` holds the same while walking with a colour lens on and switching it four times, so the whole table eases. `perf:temp` holds the same while walking with the temperature lens on and sweeping it from room temperature to 6,000 K and back, so tiles melt, boil (float and fade) and condense. `perf:era` holds the same while walking with the discovery lens on and sweeping the year from Antiquity to today and back, so tiles rise, settle, sink and grey. `perf:play` holds the same while walking during six seconds of the Play sweep, which also re-renders the lens row and rewrites the link several times a second. `perf:form` holds the same while walking as calcium carbonate (51 atoms, the biggest chunk in the set) springs together over the figure and the table arcs draw; its draw calls are read while the arcs still show. `perf:idle` counts frames drawn over five still seconds, after the establishing shot and the idle settle time ([ADR 16](adr/0016-idle-frame-pacing.md)).
- `?perf` on any build shows draw calls, triangles, mean and p95 frame interval and the pixel ratio in an overlay. While the scene is still the interval is the idle rate (about 50 ms); walk to read frame cost. The numbers are also on its `data-*` attributes.
- `?quality=off` pins the pixel ratio. Use it when the browser throttles the frame loop (headless, embedded previews), which the adaptive resolution would otherwise read as a slow GPU.

## Latest numbers

M1 Pro, headless Chromium, production build. The load times and the first frame-work line were measured 2026-11-26 and have not been re-measured since; every later line carries its own date.

- Time to first move, fast connection: 0.60 s median (scene chunk arrives at 0.32 s, first frame at 0.58 s).
- Time to first move, slow connection: 2.27 s median. First paint at 0.73 s; the scene chunk is requested then and arrives at 2.1 s. The connection is bandwidth-bound: preloading the scene was measured and rejected ([ADR 15](adr/0015-no-preload-hints.md)).
- Frame work while walking: 0.3 ms median, 0.4 ms p95; 11 draw calls. The same while the colour lens eases, while the temperature lens sweeps, while the discovery year sweeps and while the timeline plays (0.2–0.3 ms median, 0.4 ms p95).
- Carrying atoms (combine mode, measured in the browser pane on the dev server, each frame timed with `gl.finish`): 0.5 ms median, 1.3 ms p95 while walking with three orbs; 12 draw calls. The orbs' code is 1.1 KB gzipped, in one lazy chunk with the table's suggestions. With the table's suggestion dimming (8 s walk headless, production build, picking up an atom at four tiles so the dim re-targets each time): 0.3 ms median, 0.5 ms p95, 12 draw calls, the same as walking without carrying. Suggestions are computed only when the carry changes.
- Forming (8 s walk headless, production build, calcium carbonate forming): 0.4 ms median, 0.5 ms p95; 14 draw calls while the model and the table arcs show (ADR 20 allows 15). The forming animation and the arcs keep frames coming for about 3 s; after that the model turns at the idle frame rate.
- Character motion (2026-12-08: climbing, the fly-to leap, balancing, idle acts): frame work while walking unchanged at 0.3 ms median, 0.4–0.5 ms p95, 11 draw calls. All of it is arithmetic on the one figure; it adds no draw calls.
- Idle: 23–24 fps headless, 21 fps in a 120 Hz browser pane (was the display rate).
- JavaScript: 73 KB shell, 333 KB total (333.4 KB exact; ceilings 76 and 333 KB, and the check fails from 333.5; measured 2026-12-09, after the shader trim, the showcase mesh, the phone sheet, half-lives, the figure's boredom acts, the sound follow-ups and the float on an arriving hop, ADR 0003, [ADR 27](adr/0027-three-shader-trim.md) and [ADR 28](adr/0028-showcase-mesh.md)). Plus the 32 KB label atlas image, fetched with the scene.
- Combine's candidate highlight (2026-12-08): frame work unchanged at 0.3 ms median, 0.4 ms p95 while walking and 0.4 ms, 0.5 ms p95 while forming; 11 draw calls, 14 while a compound is formed. The glow is written into the per-tile surface values a waking tile already uses, for all 118 tiles only while it eases (a quarter of a second after the carry changes), so it adds no draw call, attribute or shader work.
- Element reactions (2026-12-08): frame work while walking unchanged at 0.3 ms median, 0.4–0.5 ms p95, 11 draw calls. A reaction is one more function call per frame on the one figure and draws nothing new.
- Sound (2026-12-08): frame work while walking unchanged at 0.3 ms median, 0.5 ms p95, 11 draw calls, measured with sound off as shipped; switched on, the scene's extra work is one function call per footfall. In headless Chromium a chime plus a few footsteps peak at 0.23 of full scale at the output.
- Family particles (2026-12-08): frame work while walking unchanged at 0.3 ms median, 0.5 ms p95 (0.3 and 0.4 ms with the colour or temperature lens on, 0.4 and 0.5 ms while forming). Draw calls are 11, and 12 whenever a particle is in the air; a quiet family leaves gaps in its trickle, so either can be read while standing on a tile. Forming peaks at 15, the limit ADR 20 set. Idle is 24 fps over five still seconds on hydrogen with its trickle running: the trickle does not keep frames coming. The pool holds 96 particles, stepped in flat arrays and drawn as one instanced mesh.
- Hero overrides (2026-12-08, [ADR 25](adr/0025-hero-overrides.md)): data only, so nothing moved. Frame work while walking 0.3 ms median, 0.4 ms p95, the same with the colour or temperature lens on; 11 draw calls, 12 with a particle in the air; 0.12 KB of JavaScript for the merge and gold, and under 0.1 KB for each further hero. Twelve heroes came to about 0.75 KB; moving the themes' unused notes into comments won back 0.55 KB (ADR 0003), and the last three added about 0.1 KB between them.
- The showcase mesh (2026-12-09, [ADR 28](adr/0028-showcase-mesh.md)): one more draw call while the figure stands on a tile whose theme names a showcase (12, or 13 with a particle in the air), none otherwise. Frame work while walking 0.3 ms median, 0.5 ms p95, as before. 2.9 KB of JavaScript. Its shader is compiled on the first frame.

Gzipped JavaScript by package (`npm run size:check`, each part gzipped alone, so they add up to a little more than the total; measured 2026-12-09):

| Package                                                     | KB    | Chunk        |
| ----------------------------------------------------------- | ----- | ------------ |
| three                                                       | 126.3 | Scene        |
| react-dom                                                   | 62.2  | shell        |
| app code (all of `src`, including the code around the data) | 59.4  | all          |
| @react-three/fiber                                          | 51.1  | Scene        |
| element data JSON (by column)                               | 6.6   | elements     |
| compound set JSON (by column)                               | 5.4   | compounds    |
| compound shapes JSON (whole-number coordinates)             | 4.8   | combineScene |
| react, scheduler                                            | 4.5   | shell        |
| label atlas metrics, bundler runtime                        | 4.1   | Scene, shell |
| small React Three Fiber helpers, zustand                    | 3.4   | Scene, shell |

Family particles are 1.25 KB of the app code, all in the scene chunk: the pool and its motion, the ten presets on the themes and the instanced mesh that draws them (ADR 0003 estimated 1.3 KB). Combine's candidate highlight is 0.35 KB of the app code, after two trims that won back 0.3 KB (one lazy chunk for combine's scene parts instead of two, and no comments inside shader text; ADR 0003). Element reactions are 0.9 KB of the app code: 0.6 KB of rules and wiring in the scene chunk, 0.2 KB of sounds in the `engine` chunk and the rest configuration. Sound is 2.8 KB: 2.0 KB in the `engine` chunk (the engine and the pitch and timbre tables), fetched only when sound is first switched on, and the rest the switch and its stored flag in the shell. The follow-ups (climbs, leaps, pick-ups, tosses, forming chords, the volume slider and gold's voice) added 1.1 KB to the total, most of it in the `engine` chunk, which is 1.7 KB gzipped on its own.

Tile labels cost no library: they draw from a baked atlas (ADR 13), which replaced 44 KB of troika text code and its 31 KB font fetch. three is tree-shaken: in the production build React Three Fiber sees a curated `three` namespace instead of the whole one (ADR 0012). Its shader library cannot be tree-shaken, so the build blanks the GLSL of the materials and features the app never uses, 6.8 KB ([ADR 27](adr/0027-three-shader-trim.md)).

- The atom overhead (2026-12-08, [ADR 26](adr/0026-atom-overhead.md)): 15 draw calls while it shows against 12 standing on a tile, and about 0.1 ms more frame work with oganesson's 118 electrons (1.1 ms median, 2.2 ms p95, against 1.0 and 2.0 ms walking without it; each frame timed with `gl.finish` in headless Chromium on the GPU at 1280 × 720, production build, a coarser clock than the perf run's). While it shows the scene draws every display frame.
