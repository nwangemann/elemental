# 28. The showcase mesh: one physical material for the tile underfoot

- Status: accepted
- Date: 2026-12-09

## Context

All 118 tiles are one instanced mesh with one material ([ADR 2](0002-scene-rendering.md), [ADR 6](0006-family-themes.md)). Roughness, metalness and glow come per instance, which is enough for a family look and for a hero's colour ([ADR 25](0025-hero-overrides.md)), but not for what three keeps per material: a clear coat, thin-film iridescence. So gold wakes as coloured more than as polished, mercury gets its liquid look from a pulsing glow, and the lanthanides have no shimmer. ADR 6 named the answer when it was written: a dedicated mesh for the active tile.

Only one tile is ever fully awake, the one under the figure.

## Decision

- **One extra mesh, drawn over the tile underfoot.** It is an instanced mesh of a single instance, with the tiles' own geometry and the tiles' own shader patch on a `MeshPhysicalMaterial`. Each frame it copies that tile's instance values (matrix, colour, surface, glow colour, dim, phase) from the tiles' buffers, so with its extras at zero it is the tile, pixel for pixel, under every lens. A polygon offset puts it in front of the tile it covers; the label still sits above.
- **The extras are data on the theme.** A family or a hero may name a `showcase`: clear coat and its roughness, iridescence and its film thickness, and `liquid`, which makes the top ripple as a liquid tile does under the temperature lens. A theme without one has no showcase, and the mesh is hidden: no draw call.
- **Which tile, and how strongly, comes from the activation levels alone** (`core/showcase.ts`). The mesh sits on the tile whose level is above one half, and its strength runs from 0 at one half to 1 fully awake. The levels of any two tiles never add up to more than 1, so at most one tile qualifies and the mesh only ever changes tile at strength 0: no pop, and no state or easing of its own.
- **One shader program.** Clear coat and iridescence are never set to exactly 0, since three compiles another program when either crosses zero, and the program is compiled when the scene mounts, so the first step onto a tile does not wait for it.
- **The shader trim ([ADR 27](0027-three-shader-trim.md)) gives back two chunks**, the clear-coat normal and the iridescence fragment, which this material includes.

Left out: transmission and refraction for crystals and gases, which make three draw the whole scene a second time into a texture; anisotropy for brushed metal (more shader text, and tangents); a showcase for more than one tile at a time.

Alternatives: a mesh per family with a physical material (ten draw calls, and index bookkeeping between meshes); the same effects faked in the shared shader per instance (a second specular lobe and a thin-film term written by hand, kept in step with three's lighting by us); a mesh with its own state that eases between tiles (frames to schedule, and nothing the levels do not already say).

## Consequences

- One more draw call, only while the figure stands on a tile whose theme has a showcase.
- The physical material's shader is longer than the standard one for that one tile's pixels.
- [ADR 3](0003-bundle-budget.md)'s total ceiling is raised for the phase and set again from the measured size when it is built.
- The showcase reads the tiles' buffers, so it must run after `Tiles` in the frame.
- The values are tuned by eye, one family or hero at a time, like the heroes.
