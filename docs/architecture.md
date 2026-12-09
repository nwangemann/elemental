# Architecture

The app is a DOM shell that paints first, a 3D scene that loads after it, and a pure TypeScript core that both draw on. This page gives the layers; each part has its own page:

- [Core modules](architecture/core.md): the maths, layout, data shaping and rules in `src/core`.
- [Scene](architecture/scene.md): the React Three Fiber components in `src/scene`.
- [Interface](architecture/interface.md): the element panel, sound switch, key map, Combine tray, explorer, lens controls, element list, tab order and tuning panel.
- [Testing](architecture/testing.md): unit tests, the checks in `npm run check`, and the browser tests.

## Layers

- `src/core`: pure TypeScript. Maths, layout, data shaping, rules. No React, no three, no DOM, so everything here is unit-tested in Node.
- `src/scene`: React Three Fiber components (see [ADR 2](adr/0002-scene-rendering.md)). Per-frame work happens in `useFrame` and mutates refs; it never sets React state.
- `src/state`: the app store (zustand, [ADR 4](adr/0004-app-state.md)), shared by the scene and the DOM interface. Its fields:
  - `activeTile` is the tile under the character (number, name and symbol), or null; the scene writes it only when that changes.
  - `flight` is the latest fly-to request (`flyTo(number)`), from the explorer or a deep link.
  - `panelClosed` is true while the player has closed the panel with Esc on the current tile; entering another tile resets it.
  - `panelTab` is the latest request to show a panel tab (`showTab(number, tab)`, from the compound card's electrons links): it flies to the element, reopens the panel and counts up `seq`, so asking twice works.
  - `atomView` is the atom the open panel's Atom tab shows (`setAtomView`: the element's number, its electrons per shell and the outer shell's index), or null on another tab or with the panel closed; the scene floats it over the figure ([ADR 26](adr/0026-atom-overhead.md)).
  - `lastTile` is the last tile stood on (kept while off the table) and `offTable` is true while the character is on the ground (ADR 0009); both change only on change.
  - `returnSeq` counts return requests (`requestReturn()`).
  - `walk` is the latest walk request (`walkTo(number)`, Combine's Show me), carried out like a return.
  - `lens` is how the table is read (`core/lens.ts`, [ADR 11](adr/0011-lenses.md)): the property the height and colour lenses show (`setLensHeight`, `setLensColour`), the temperature lens's kelvin or null (`setLensTemperature`), the discovery lens's year or null (`setLensYear`, `ANTIQUITY` for the stop) and the explorer's filters (`setLensFilters`), written only when the player changes them.
  - `combine` is combine mode's state ([ADR 20](adr/0020-combine-mode.md)): `open`, and `carry`, the atoms carried as symbols in the order picked up (`core/carry.ts`). `pickUpAtom(symbol)` opens Combine and adds one atom if the carry limit allows, and otherwise records `refused` (the symbol and `canAdd`'s reason) for the tray to explain; `dropLastAtom`, `setCarry` and `setCombineOpen` do the rest, and any change to the carry clears `refused`.
  - `context` is the context picked in the tray (`setCombineContext`, null for none); it counts only while Combine is open.
- `src/ui`: DOM interface. The element panel (`ElementPanel.tsx`), a screen-reader status that announces the tile under the character (`TileStatus.tsx`, "Standing on Hydrogen"), the explorer (`Explorer.tsx`), the key map overlay (`KeyHelp.tsx`), the plain-text element list (`ElementList.tsx`), the return key and button (`BackToTable.tsx`), combine mode's keys (`CombineKeys.tsx`), combine mode's tray (`CombineTray.tsx`), the scene's error boundary (`SceneBoundary.tsx`) and the dev-only tuning panel. When the scene cannot start (no WebGL, a failed chunk), `SceneBoundary` shows `SceneFallback.tsx`, loaded only then: a notice that the table can't be drawn, and the scene's part in fly-to requests, so the explorer, the list, an edited link and the card's links set the panel's element (and the address) directly.
- `src/audio`: sound (ADR 22). `engine.ts` is the only code that touches WebAudio and loads as its own chunk the first time sound is switched on; `bus.ts` is the small hook the scene calls for footsteps, empty until the engine fills it. What to play is worked out in `core/sound.ts`. The bus also carries element reactions (`react(kind, strength)`, ADR 23): the character reports a float as it begins, a heavy landing and each tick, and the engine plays `reactionSound` for it.
- `src/data`: generated element data (`elements.json`) and combine mode's compound set (`compounds.json`), both stored by column (`core/columns.ts`, [ADR 3](adr/0003-bundle-budget.md)), and its atom colours, molecule shapes and crystal chunks (`compound-shapes.json`; crystals store bond rules per element pair, not bonds), committed. Built by `scripts/build-elements.ts` and `scripts/build-compounds.ts`; see [data sources](data-sources.md).
- `src/assets`: the tile label atlas (`label-atlas.png`, a greyscale signed distance field, and `label-atlas.json`, its metrics), committed. Built by `npm run atlas` (`scripts/build-label-atlas.ts`): Chromium from the Playwright dev dependency rasterises each glyph the labels use from Inter Bold at 4× supersampling, `scripts/sdf.ts` turns coverage into an exact distance field, and `scripts/png.ts` writes the PNG. Re-run it when the font or the element symbols change; a unit test fails if a label needs a glyph the atlas lacks.
