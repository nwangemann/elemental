# 26. The atom overhead: a turning shell model over the figure

- Status: accepted
- Date: 2026-12-08

## Context

The element panel's Atom tab draws the element's shells as a flat diagram ([`core/atom.ts`](../architecture/core.md)). The scene shows nothing of it: the figure stands on the tile while the panel does the telling. Combine mode already floats a formed compound over the figure's head, turning, with the arms held up under it ([ADR 20](0020-combine-mode.md)), and that reads well. The same place can show the atom while its tab is open.

What to draw was the open question, settled for looks: whichever form is most interesting to watch.

## Options

- **Tilted shell rings with running electrons.** The classic atom: a ring per shell, each tilted its own way, electrons running round. It moves in every part, is recognisable at the size of a few tiles, and is drawn from the same shell counts as the panel's diagram. It is the old, wrong picture of where electrons are.
- **Orbital shapes** (s spheres, p and d lobes as clouds). Closer to the physics, but at this size a heavy atom is a blur of overlapping lobes, nothing in it moves, and it needs volumetric or many-particle drawing: far more code and frame work.
- **The flat diagram stood up as a disc.** Cheap, but it adds nothing the panel does not already show.

## Decision

- **Tilted rings.** One ring per shell at a growing radius, each tilted by its own fixed amount and drifting slowly round the vertical; every electron of the shell runs round its ring, inner shells faster, alternate rings the other way. A small cluster of spheres stands for the nucleus (one for hydrogen, at most fourteen). The outer shell's ring and electrons, and the protons, take the element's accent, the hero's where it has one ([ADR 25](0025-hero-overrides.md)); the rest are pale. The whole model turns slowly.
- **It is the panel's diagram, given depth and motion,** and is described that way: a shell model, not a picture of where the electrons are. The counts come from the stored configuration, so the exceptions (chromium, gold) come out as measured.
- **Shown while the open panel is on its Atom tab.** The panel puts the shell counts in the store (`atomView`); another tab, Esc, or walking off the table clears it. Walking to another element with the tab still chosen swaps the model.
- **The figure holds its arms up under it,** the gesture it already has for a formed compound.
- **A formed compound wins the place.** While Combine holds one up, the atom is hidden.
- **It springs out ring by ring** (the compound's spring), nucleus first. With reduced motion it is in place at once and nothing turns.
- **Its own lazy chunk,** fetched the first time the tab shows, so a visitor who never opens the tab pays nothing. The maths is in `core/atomModel.ts`, pure and unit-tested; the scene part writes instance matrices from it.
- **Full frame rate while it shows.** The model counts as motion for the frame pacer ([ADR 16](0016-idle-frame-pacing.md)): at the idle rate the electrons would stutter. With reduced motion it is still, and the scene idles as usual.

## Consequences

- Three draw calls while shown (nucleons, electrons, rings as instanced meshes), none otherwise: 15 against 12 standing on a tile.
- About 0.1 ms more frame work with oganesson's 118 electrons (1.1 ms median against 1.0 ms, each frame timed with `gl.finish`, headless Chromium on the GPU, production build).
- 2.6 KB gzipped in all, 2.0 KB of it in the lazy chunk; the total ceiling rises to 334 KB ([ADR 3](0003-bundle-budget.md)).
- A scene left on the Atom tab keeps drawing at the display's rate until the tab changes or the page is hidden, where a still figure otherwise drops to the idle rate.
- A heavy atom is crowded: electrons shrink where a ring is full, and seven rings share the radius four would have.
- The tuning panel has an `atom` group (`CONFIG.atom`): sizes, speeds, the spring.
