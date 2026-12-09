# 3. Bundle budget and a lazily loaded scene

- Status: accepted
- Date: 2026-11-26

## Where it stands

This section is the current state; the decision and its amendments below are the history, oldest first.

| Gzipped JavaScript                             | Budget | Ceiling in `size:check` | Measured (2026-12-09) |
| ---------------------------------------------- | ------ | ----------------------- | --------------------- |
| Shell (the entry chunk and its static imports) | 100 KB | 76 KB                   | 73 KB                 |
| All chunks together                            | 450 KB | 333 KB                  | 333.4 KB              |

- The budgets are the limits that matter to a visitor and have not changed since the decision. The ceilings sit just above the measured sizes, so growth is noticed, and are raised only on purpose, with an amendment here.
- `size:check` rounds to a whole kilobyte, so the total fails from 333.5 KB: about 0.1 KB is left.
- A feature larger than that starts with a trim or with an amendment that raises the total ceiling.

## Context

The standards set "initial JavaScript under 350 KB gzipped, including three". After the follow camera the app was one 360 KB chunk: three 154 KB, react-dom 62 KB, React Three Fiber 51 KB, the troika text family 53 KB, the rest about 10 KB. Runtime zod was already removed. Nothing large is left to cut: three, React Three Fiber and troika are the renderer (ADR 0002), and the plan still adds postprocessing (bloom), a store and the panel and explorer UI.

A single number also hides what the visitor waits for. Until the whole chunk has downloaded and run, the page shows nothing.

## Decision

- **Load the scene lazily.** `App.tsx` imports `scene/Scene.tsx` with `React.lazy`. The entry chunk holds React, react-dom and the DOM shell (heading, loading status, later the panel and explorer); three, React Three Fiber, troika and the element data come in a second chunk that the shell requests as soon as it renders.
- **Two budgets replace the single one:** the shell (the entry chunk and everything it imports statically) under 100 KB gzipped, and all JavaScript under 450 KB gzipped. The user-facing target stays: time to first move under 2 s on a fast connection.
- **`npm run size:check` enforces both,** reading the shell's chunks from the Vite manifest. Its ceilings sit just above today's sizes (shell 68 KB, total 361 KB → ceilings 80 KB and 380 KB) and are raised on purpose, in the change that needs it, never past the budget.

Alternatives considered: keeping one 350 KB budget would block bloom and the UI or force swapping out the renderer; raising it to 450 KB without splitting would keep a blank page until everything has loaded.

## Consequences

- The shell paints after about 68 KB; the scene adds one request after the entry has run. If that round trip shows up in the 2 s target, preload the scene chunk (a `modulepreload` hint from a small Vite plugin). Measured in ADR 0010: not needed, the first move comes at about 0.6 s. Tried in [ADR 15](0015-no-preload-hints.md): on a slow connection it delays the shell's first paint more than it speeds the first move, so there are no hints.
- UI that should be usable before the scene (the explorer, a text list of elements) belongs in the shell and counts against its 100 KB.
- Element data lives in the scene chunk today. If the shell needs it, split the data into its own chunk rather than pulling three into the shell.

## Amendment (2026-11-26): ceilings lowered

The optimisation pass cut the total from 361 KB to 289 KB: the curated `three` namespace (ADR 12), the baked label atlas in place of troika (ADR 13) and the trimmed element data (ADR 17). The shell is 71 KB. The ceilings now sit just above those sizes again, 76 KB for the shell and 300 KB in total, so the savings cannot drift back unnoticed. The budgets (100 KB and 450 KB) are unchanged. The element data has since moved to its own `elements` chunk, which the shell's list view can load without three.

## Amendment (2026-11-26): room for Combine mode

The discovery timeline (ADR 19) brought the total to 299 KB against the 300 KB ceiling; the shell is 71 KB. Combine mode (ADR 20) is estimated at 6–10 KB of code and about 6 KB of data, gzipped, all in its own lazy chunk. The total ceiling rises to 318 KB for that phase; once it is built, the ceiling drops back to just above the measured total. The shell ceiling stays at 76 KB, and the 450 KB budget is unchanged.

## Amendment (2026-11-26): forming ships the shapes

Forming (the ball-and-stick models, lattice chunks and ingots) brings the baked shapes into combine's lazy chunk: about 6 KB gzipped of coordinates and bonds for 39 compounds, plus about 2 KB of code. The total reached 321 KB against the 318 KB ceiling. Rounding the coordinates to 0.1 Å would save only about 1 KB, so the shapes keep their 0.01 Å precision and the total ceiling rises to 324 KB. Nothing new loads before Combine first opens. The shell ceiling (76 KB) and the 450 KB budget are unchanged; the drop back to just above the measured total still comes when the phase is built.

## Amendment (2026-11-27): contexts

Combine's contexts (Your body, Air, Kitchen, Earth & building) light their elements, raise tiles by each element's share by mass, and give the element panel a "Found in" list. The composition tables and the code that reads them are about 2 KB gzipped, in a small `contexts` chunk shared by the panel, the scene, the explorer's deep links and the tray, since all four need it. The total reached 326 KB against the 324 KB ceiling; the ceiling rises to 327 KB. Formula parsing moved out of the compound normaliser on the way, so this chunk does not pull in zod (which would have added 23 KB). The shell ceiling (76 KB) and the 450 KB budget are unchanged; the drop back to just above the measured total comes when the phase is built.

## Amendment (2026-11-27): data trim, headroom for the next phase

Combine's scale ladder left the total at 327 KB, exactly the ceiling. The generated data was trimmed rather than the ceiling raised, without changing a value the app reads:

- **Tables by column.** `elements.json` and `compounds.json` store one array per field instead of one object per row (`core/columns.ts`), so each field name ships once, not 118 or 40 times. This reverses ADR 17's choice of one object per element, which turned down the same 2 KB as not worth a decoder; at the ceiling it is. The app turns them back into rows as their chunks load. Element data 8.9 → 6.6 KB, compound set 5.8 → 5.4 KB.
- **Crystal bonds found, not stored.** A crystal chunk's bond list was longer than its atoms. `compound-shapes.json` now stores, per crystal, the longest bond for each element pair (the same rules the data script cut with), and `crystalBonds` (`core/forming.ts`) finds the bonds once when the forming chunk loads; a test checks every crystal gets the same bonds it was baked with. Shapes 6.3 → 5.0 KB.

The total is 324 KB. The ceiling stays at 327 KB on purpose: the 3 KB between them is room for the next phase, which lowers the ceiling to just above its measured total when it is built. The shell ceiling (76 KB) and the 450 KB budget are unchanged. The scene's error boundary and its no-WebGL fallback, added the same day, took about 1 KB of that room (total 325 KB).

## Amendment (2026-12-08): label metrics rounded

Character motion took the total to 326 KB. The label atlas's metrics (`label-atlas.json`, which ships inside the scene chunk) are now written to four decimals of an em, a fiftieth of an atlas pixel, instead of full doubles: 0.2 KB back, with no visible change to a label. The ceilings are unchanged.

The rest of that phase (balancing on a moving tile, idle acts) brought the total to 326.7 KB, which the check rounds to 327. The ceiling stays at 327 KB: it is now just above the measured total, as the 2026-11-27 amendment asked, and the room kept for the phase is used. The next feature trims first or raises the ceiling on purpose; storing the compound shapes' coordinates as integers (about 0.3 KB) is the next cheap trim.

## Amendment (2026-12-08): room for sound

Sound (ADR 22) is estimated at about 2.5 KB gzipped: 1 KB of pitch and timbre maths, 1 KB of engine and 0.5 KB for the mute control and its stored flag. The engine and the maths load in their own lazy chunk the first time sound is switched on; only the control is in the shell. The total is 326.7 KB against the 327 KB ceiling, and the one cheap trim left (integer coordinates in the compound shapes, about 0.3 KB) would not cover it, so the total ceiling rises to 330 KB for this phase and drops back to just above the measured total when it is built. The shell ceiling (76 KB) and the 450 KB budget are unchanged.

Built (2026-12-08): sound came to 2.6 KB, 1.8 KB of it in the lazy `engine` chunk. The total is 329.3 KB and the shell 73 KB. The ceiling stays at 330 KB, which is now just above the measured total; the next feature trims first or raises it on purpose. Integer coordinates in the compound shapes (about 0.3 KB) are still the next cheap trim.

## Amendment (2026-12-08): integer shape coordinates, room for reactions

Element reactions (ADR 23) are estimated at about 1.2 KB gzipped: 0.5 KB of rules and timing in `core`, 0.3 KB in the scene and 0.4 KB of sounds in the engine's lazy chunk. The total stood at 329.3 KB against the 330 KB ceiling.

The last cheap trim was taken first. `compound-shapes.json` now stores each coordinate as a whole number of hundredths of an ångström instead of a decimal (`-281`, not `-2.81`); `inAngstrom` (`core/forming.ts`) divides them back as the forming chunk loads, giving the same values as before. Shapes 5.0 → 4.7 KB, total 329.1 KB.

That does not cover the phase, so the total ceiling rises to 331 KB and drops back to just above the measured total when the phase is built. The shell ceiling (76 KB) and the 450 KB budget are unchanged. No cheap trim is left on the list; the next one has to be looked for.

Built (2026-12-08): reactions came to 0.9 KB, less than estimated, 0.2 KB of it in the lazy `engine` chunk. The total is 330.0 KB and the shell 73 KB. The ceiling goes back to 330 KB, where it stood before the phase: the trim paid for part of it. That leaves under half a kilobyte, so the next feature trims first or raises the ceiling on purpose.

## Amendment (2026-12-08): one combine scene chunk, no shader comments

Combine's candidate highlight ([ADR 20](0020-combine-mode.md) amendment) is estimated at about 0.7 KB gzipped, and the total stood at 330.0 KB, exactly the ceiling. Two trims in app code were found by splitting the build by source file:

- **One chunk for combine's scene parts.** The carried orbs and the table's suggestions loaded as two lazy chunks, always together. They now load as one (`scene/combineScene.ts`): one request fewer when Combine first opens, and the second chunk's import header and compression start-up are gone. 0.2 KB.
- **No comments inside shader text.** A comment inside a GLSL string ships as written. The three in the tile and label shaders moved into the TypeScript beside them. 0.1 KB.

The total is 329.7 KB. The ceilings are unchanged: the highlight has to fit in what the trims won back, or say why it cannot.

Built (2026-12-08): the highlight came to 0.35 KB, half the estimate, since it reuses the tiles' glow and the tray's summary. The total is 330.1 KB, which the check rounds to 330, and the shell 73 KB. The ceiling stays at 330 KB and is full again: the next feature trims first or raises it on purpose.

## Amendment (2026-12-08): room for family particles

Family particles ([ADR 24](0024-family-particles.md)) are estimated at about 1.3 KB gzipped: 0.5 KB of pool and motion in `core`, 0.4 KB of presets on the themes and 0.4 KB in the scene. The total stands at 330.1 KB against the 330 KB ceiling, and the trim hunt for the candidate highlight, the same day, took what app code offered cheaply. The total ceiling rises to 332 KB for this phase and drops back to just above the measured total when it is built. The shell ceiling (76 KB) and the 450 KB budget are unchanged.

Built (2026-12-08): particles came to 1.25 KB, as estimated. The total is 331.3 KB and the shell 73 KB. The ceiling drops to 331 KB, just above the measured total: the check rounds to a whole kilobyte, so it fails from 331.5 KB and about 0.2 KB is left. The next feature trims first or raises the ceiling on purpose.

## Amendment (2026-12-08): room for hero overrides

Hero overrides ([ADR 25](0025-hero-overrides.md)) are data on the themes: about 0.2 KB gzipped for the merge and its readers, and about 0.1 KB for each hero, of which some fifteen are planned, one at a time. The total stands at 331.3 KB against the 331 KB ceiling, with no cheap trim left on the list. The total ceiling rises to 332 KB for the series, so each hero does not need its own amendment. The shell ceiling (76 KB) and the 450 KB budget are unchanged.

Built (2026-12-08): the merge and gold, the first hero, came to 0.12 KB together. The total is 331.4 KB and the shell 73 KB. The ceiling stays at 332 KB for the heroes to come: the check fails from 332.5 KB, so about 1 KB is left.

## Amendment (2026-12-08): theme notes leave the bundle

Twelve heroes in, the total had reached 332.1 KB. Each theme carried a `note`, a sentence on what its surface is meant to suggest, which nothing read at run time: 22 strings shipped for the benefit of whoever reads the source. They are now comments beside each entry, and `Theme` has no `note` field. 0.55 KB: the total is 331.5 KB, and the 332 KB ceiling stands with room for the heroes still planned.

## Amendment (2026-12-08): room for the atom overhead

The atom overhead ([ADR 26](0026-atom-overhead.md)) came to 2.6 KB gzipped: 2.0 KB in its own lazy chunk (the mesh component, the model's maths, and three's torus geometry, which nothing else uses) and the rest in the scene and shell (its settings, the store field, the wiring). Two splits were avoided on the way: the panel hands the scene the shell counts through the store, so the configuration parser stays in the panel's chunk, and the model's spring is written out instead of imported from Combine's forming code. The total is 334.2 KB and the shell 73 KB. The total ceiling rises from 332 KB to 334 KB, just above the measured total. The shell ceiling (76 KB) and the 450 KB budget are unchanged.

## Amendment (2026-12-09): unused shader text leaves the build

With the total at its ceiling, a measurement by source file found the one large piece that could go: 26 KB of three is the GLSL of every built-in material and feature, which the bundler must keep because the renderer looks it up by name. The build now blanks the entries the app cannot reach ([ADR 27](0027-three-shader-trim.md)). The total drops from 334.2 to 327.4 KB and the ceiling follows it down to 328 KB, just above the measured total: the check fails from 328.5 KB, so about 1.1 KB is left. The shell (73 KB against 76 KB) and the budgets are unchanged.

Also measured, and not done: another minifier (0.4 KB at best) and an `esnext` build target (nothing). What is left in three that the app does not use is code, not text: the animation classes (about 3 KB, kept because they assign to prototypes at module level) and the WebXR manager (about 4 KB, built by the renderer's constructor). Taking either out means rewriting three's code in the build, which is a larger risk than blanking strings.

## Amendment (2026-12-09): room for the showcase mesh

The showcase mesh ([ADR 28](0028-showcase-mesh.md)) needs three's physical material and two shader chunks the trim had taken out, more than the 1.1 KB that was free. The total ceiling goes from 328 to 331 KB while it is built, and comes down to just above the measured size when it is done. Built, it came to 2.9 KB (330.3 KB in all): the physical material's class, the two shader chunks, the mesh and its placing, and the entries on the themes. The ceiling stays at 331 KB.

## Amendment (2026-12-09): room for half-lives

Half-lives ([ADR 29](0029-half-lives.md)) are estimated at about 0.8 KB gzipped: two short columns in the element data, the tick's scale, and the panel's row and wording. The total stood at 330.9 KB, 0.6 KB under the point where the check fails. The total ceiling goes from 331 to 332 KB while they are built, and is set again from the measured size when they are done. The shell ceiling (76 KB) and the budgets are unchanged.

Built (2026-12-09): half-lives came to 0.66 KB, under the estimate: the two data columns, the tick's scale and burst, and the panel's row, units and wording. The total is 331.5 KB and the shell 73 KB. The ceiling stays at 332 KB, just above the measured total.

## Amendment (2026-12-09): room for the sound follow-ups

The sounds ADR 22 left out (climbing, leaping, picking up and tossing atoms, a compound forming), a volume control and a hero's own chime voice ([ADR 22](0022-sound.md), amendment of 2026-12-09) are estimated at about 1.5 KB gzipped, most of it in the engine's lazy chunk, which a visitor who never switches sound on does not download. The total stood at 332.1 KB, 0.4 KB under the point where the check fails. The total ceiling goes from 332 to 334 KB while they are built, and is set again from the measured size when they are done. The shell ceiling (76 KB) and the budgets are unchanged.

Built (2026-12-09): the follow-ups came to 1.1 KB, under the 1.5 KB estimate (332.1 to 333.2 KB exact); the engine's lazy chunk is 1.7 KB gzipped on its own. The total ceiling is set back to 333 KB, so the check fails from 333.5 KB.
