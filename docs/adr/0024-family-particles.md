# 24. Family particles: a burst when a tile wakes, presets as data

- Status: accepted
- Date: 2026-12-08

## Context

A tile wakes into its family's surface when the figure steps on it (ADR 6): brushed metal, chalk, a neon glow. The surface says what the family looks like, but nothing leaves the tile. The theme notes already describe more than a surface can show: an alkali metal's "restless fizz", a halogen's "coloured vapour hanging over the tile". Particles were planned with the themes and left for later. The constraints are the ones every scene feature has: the idle scene draws 11 calls and sleeps at a low frame rate when nothing moves (ADR 16), the bundle is at its ceiling (ADR 3), and motion has to respect reduced motion.

## Options

- **A particle library or a GPU simulation.** More particles and richer motion than this scene needs, a dependency or a second shader to maintain, and well past the bundle room.
- **Code per family**: a spark system, a vapour system, a ray system. Each reads well, and each is its own thing to test and tune; ten of them is the scope trap ADR 6 avoided.
- **One small system whose behaviour is numbers.** A pool of particles that all move the same way (a start speed, a spread, a pull up or down, a lifetime, a size), with one set of numbers per family. Sparks, dust, vapour and rays are then points in the same space.

## Decision

One particle system, in `src/core/particles.ts`, with a preset per family on its theme.

- **When.** A burst the moment a tile wakes under the figure, from the tile's top. While the figure stays, a sparse trickle keeps the tile alive. Leaving stops the trickle; particles already in the air finish their lives.
- **Presets are data.** Each family's theme (`core/themes.ts`) carries one: how many in a burst and per second after, how fast they leave and how widely, the pull on them (down for sparks and dust, up for vapour), how long they live, how big they are and their colour. The system has no family names in it. Hero overrides for single elements will be able to carry a preset of their own.
- **What each family suggests.** Alkali metals throw warm sparks that fall back. Alkaline earths puff pale dust that settles. Transition and post-transition metals give a few bright glints. Metalloids shed slow crystal motes. Nonmetals let light motes drift up. Halogens raise slow, larger puffs of coloured vapour. Noble gases hold glowing motes over the tile. Lanthanides glint pink. Actinides throw fast, straight rays. These are looks, like the surfaces: they suggest a family, they do not measure anything, and they are separate from the reactions that are read from the data (ADR 23).
- **Drawing.** One pooled `InstancedMesh` of tiny low-poly solids in a plain unlit material with a colour per instance. A particle fades by shrinking, so nothing is transparent and nothing needs sorting. The scene already ships every three class this uses. The mesh draws only while particles are alive: one more draw call whenever a particle is in the air, none otherwise (a quiet family between two trickled particles, the ground beside the table, reduced motion).
- **Pacing.** A burst counts as motion and keeps frames coming for its life, about a second. The trickle does not: it is stepped at whatever rate frames arrive, like the active tile's glow, so a figure left standing still lets the scene sleep.
- **Reduced motion.** No particles at all.
- **Left out.** Hero overrides and character emotes (still in the backlog), particles for reactions or for Combine, collisions with tiles or the figure, and a quality switch: a pool this small costs the GPU next to nothing, and the resolution governor already protects slow devices.

## Consequences

- No new dependency and no new data source.
- The scene's draw-call count is no longer one number: 11, and 12 whenever a particle is in the air. The performance tests accept both and nothing else.
- Adding or retuning a family's particles means changing numbers in its theme; `?tune` scales the amount for every family at once.
- ADR 3 is amended to make room in the bundle.
- How the families read (different from each other at a walk, not distracting beside the panel) is judged by eye.
- Built, particles are 1.25 KB of gzipped JavaScript in the scene chunk. ADR 3's ceiling stands at 331 KB, just above the measured total.
- Frame work is unchanged (0.3 ms median, 0.5 ms p95 while walking) and the scene still idles at about 24 frames a second with a trickle running. Forming a compound while particles are in the air draws 15 calls, the limit ADR 20 set, so the next thing drawn in Combine has to share a call or the limit has to be argued again.
- A particle keeps its family colour whatever the table shows. Under a colour lens and in a Combine context the tile underfoot wakes into its family look as before, so the particles match the tile they leave and stand out from its recoloured or dimmed neighbours.
- The ten families were tuned from frame sheets taken in a headless browser on the GPU, with and without a colour lens and a context. Whether they read as different at a walk, whether the trickle distracts beside the panel and how they look on a phone have not been judged by a person.
