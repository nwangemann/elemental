# 28. The showcase mesh: one physical material for the tile underfoot

- Status: accepted
- Date: 2026-12-09

## Context

All 118 tiles are one instanced mesh with one material ([ADR 2](0002-scene-rendering.md), [ADR 6](0006-family-themes.md)). Roughness, metalness and glow come per instance, which is enough for a family look and for a hero's colour ([ADR 25](0025-hero-overrides.md)), but not for what three keeps per material: a clear coat, thin-film iridescence. So gold wakes as coloured more than as polished, mercury gets its liquid look from a pulsing glow, and the lanthanides have no shimmer. ADR 6 named the answer when it was written: a dedicated mesh for the active tile.

Only one tile is ever fully awake, the one under the figure.

## Decision

- **One extra mesh, drawn over the tile underfoot.** It is an instanced mesh of a single instance, with the tiles' own geometry and the tiles' own shader patch on a `MeshPhysicalMaterial`. Each frame it copies that tile's instance values (matrix, colour, surface, glow colour, dim, phase) from the tiles' buffers, so with its extras at zero it is the tile, pixel for pixel, under every lens. A polygon offset puts it in front of the tile it covers; the label still sits above.
- **The extras are data on the theme.** A family or a hero may name a `showcase`. Relief first: `dome` shades the flat top as a polished ingot, `facets` as cut crystal, and `liquid` makes it ripple as a liquid tile does under the temperature lens. Then what only a physical material has: a clear coat, which follows the relief, and thin-film iridescence with its film thickness. A theme without one has no showcase, and the mesh is hidden: no draw call.
- **Relief is shading, not geometry.** The tile shader's ripple already tilts the top face's normal; the dome and the facets are two more tilts in the same place, behind two uniforms that are 0 on the tiles. The top stays flat, so labels and footing do not change.
- **Which tile, and how strongly, comes from the activation levels alone** (`core/showcase.ts`). The mesh sits on the tile whose level is above one half, and its strength runs from 0 at one half to 1 fully awake. The levels of any two tiles never add up to more than 1, so at most one tile qualifies and the mesh only ever changes tile at strength 0: no pop, and no state or easing of its own.
- **One shader program.** Clear coat and iridescence are never set to exactly 0, since three compiles another program when either crosses zero, and the program is compiled when the scene mounts, so the first step onto a tile does not wait for it.
- **The shader trim ([ADR 27](0027-three-shader-trim.md)) gives back two chunks**, the clear-coat normal and the iridescence fragment, which this material includes.

Left out: transmission and refraction for crystals and gases, which make three draw the whole scene a second time into a texture; anisotropy for brushed metal (more shader text, and tangents); a showcase for more than one tile at a time.

Alternatives: real geometry for the tile underfoot (a bevelled or cut mesh: more triangles, and the label and the figure's footing would have to follow it); a mesh per family with a physical material (ten draw calls, and index bookkeeping between meshes); the same effects faked in the shared shader per instance (a second specular lobe and a thin-film term written by hand, kept in step with three's lighting by us); a mesh with its own state that eases between tiles (frames to schedule, and nothing the levels do not already say).

## Consequences

- One more draw call, only while the figure stands on a tile whose theme has a showcase.
- The physical material's shader is longer than the standard one for that one tile's pixels.
- [ADR 3](0003-bundle-budget.md)'s total ceiling is raised for the phase and set again from the measured size when it is built.
- The showcase reads the tiles' buffers, so it must run after `Tiles` in the frame.
- The values are tuned by eye, one family or hero at a time, like the heroes.
- Relief is what shows. The first build had the clear coat and the iridescence alone, and from the camera's height a flat top looked the same with them as without: one normal reflects one patch of the room, and a film seen at one angle is one colour. Tilting the normal across the top is what makes gold read as polished (the room's lights slide over the dome) and silicon as a wafer (each facet takes another colour from the film). The clear coat adds little on a bright metal and is kept for the dark and the wet tiles.
- The relief alone could have gone into the shared material per instance, with no extra mesh; the mesh is what lets iridescence and the coat ride with it, and keeps the tiles' shader from paying for them.
- Built (2026-12-09): 2.9 KB gzipped, so the total is 330.3 KB under a ceiling of 331. Frame work while walking is unchanged (0.3 ms median, 0.5 ms p95). Under the colour lens the showcase keeps the waking tile's own colour, and under the temperature lens a boiled tile keeps its screen-door fade and a melted one its ripple, with the dome under it.
- First entries: a dome for the transition and post-transition metals (stronger for gold, silver, copper and platinum), for the lanthanides with iridescence, and for the noble gases with a coat; facets for the metalloids, for carbon and for silicon, the last two with iridescence; liquid for mercury and oxygen. Iron, as rust, has none.
- Tuned after the first release (2026-12-09), from close crops of the figure standing on each tile. Oxygen's ripple hardly showed on a matte tile with no metal in it, because a ripple is seen only in what the surface reflects: its woken surface is now smoother and partly reflective (roughness 0.1, metalness 0.45), and it glows less (0.25). The noble gases' glow fell from 1 to 0.6, since at 1 the light washed the tile near white and hid the dome. Neon, helium and hydrogen, heroes that at first named no showcase, take the noble gases' glass (a dome and a clear coat), each being a lit tube.
