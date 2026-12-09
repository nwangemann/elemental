# 25. Hero overrides: single elements that wake into their own look

- Status: accepted
- Date: 2026-12-08

## Context

Family themes ([ADR 6](0006-family-themes.md)) give every element a look, and family particles ([ADR 24](0024-family-particles.md)) something to give off. A few elements are known by sight on their own: gold is not "a transition metal" to anyone walking across it. ADR 6 left room for hero overrides on the theme shape. The table's colours are also its legend: at rest, a tile's colour says which family it belongs to.

## Decision

- **A hero is a partial theme keyed by symbol**, in `core/themes.ts` beside the families (`HEROES`). It names only what differs: the colour the tile wakes into, the awake surface, the particle preset, the interface accent. `themeFor(element)` merges it over the element's family theme; an element without an entry gets its family theme itself.
- **At rest a hero looks like its family.** The resting colour stays the family colour, so the table remains a faithful family key and the legend needs no new entry. The hero shows as the tile wakes under the figure: the colour blends from the family's to the hero's, on the same path that already returns a lens-tinted tile to its theme.
- **Everything reads the merged theme.** The tile's surface and glow colour, the particles and the panel's accent all come from `themeFor`, so the panel turns gold with the tile. The explorer's list keeps the family accent, since it is a key like the table.
- **Heroes are added one at a time**, each tuned by eye. Gold is the first.

Left out: per-material effects such as a liquid mirror for mercury or refraction for diamond, which need the dedicated showcase mesh ADR 6 describes; a legend or list of heroes. Hero sounds were left out at first; a hero may now name a chime voice (below).

Alternatives: a hero colour at rest (breaks the family key, and under no lens gold would be the one odd tile in its block); a separate hero material or mesh (a draw call and a code path per hero, for what data on the shared material can show).

## Consequences

- No new draw call, mesh or per-frame work: a hero costs its entry, about 0.1 KB gzipped.
- A hero's accent must pass the same contrast test as a family's; the unit tests check every entry.
- Under a colour lens the waking hero tile leaves the lens ramp for its own colour, as every waking tile does for its family's.
- ADR 3's total ceiling is 332 KB, sized for the series rather than for gold alone.
- Built (2026-12-08): the merge, its readers and gold's entry came to 0.12 KB gzipped. Frame work while walking is unchanged (0.3 ms median, 0.4 ms p95) and so are the draw calls (11, or 12 with a particle in the air).
- Gold's particles are paler than the tile (`#fff1b8` on `#ffc530`): in the tile's own colour they were lost against it. A hero whose wake colour is bright needs the same.
- Copper followed the same day (`#e8834a`, flecks `#ffd2ad`), as data only: one entry and no other change. Silver too (`#eef2f6`): its sparkles are a cool blue (`#9fd4ff`), since white ones, the family's, do not show on a tile that pale.
- Mercury (`#8a949f`) shows what data on the shared material can and cannot do. A paler quicksilver could not be told from silver or from the family, so it wakes darker and gets its liquid look from a strong white glow that pulses (0.35, pulse 0.8) and from heavy beads. The true liquid mirror still needs the showcase mesh.
- Iron wakes as rust (`#c96a41`, roughness 0.9, metalness 0.25, flakes `#8a3d1c`): the first hero that is matte, which is what separates it from copper, the nearest colour. A darker rust failed the accent contrast test on the panel (4.2:1), so the test set the floor on how dark a hero can be.
- Carbon, the first non-metal, wakes as graphite (`#5a5f67`, darkened from `#72777f`, a mid grey on which neither dark nor light label ink reached 4.5:1; its label turns light as it wakes, `Theme.lightLabel`) and gives off diamond glints (`#eafcff`), so one entry shows both forms. Graphite is too dark to be an accent on the panel, so a hero may name its accent apart from its wake colour (carbon's is the diamond's, `#d9f3ff`). The tile's label is dark ink, which also limits how dark a hero's tile can go: graphite was lightened until the label read.
- Neon keeps its family's surface and held motes and changes only the light: the red-orange a neon tube gives (`#ff5e3a`, glow `#ff3a1c` at 1.2), where the family glows violet. It is the brightest tile on the table; its motes are pale (`#ffe3d6`) for the same reason gold's are.
- Sodium glows the yellow of sodium light (`#ffe04a`, glow `#ffc400` at 0.9) and throws its family's sparks faster. Its yellow is near gold's: they are told apart by sodium being paler and lit from within where gold is amber and metallic, and by sitting at opposite ends of the table. Two heroes that close in colour should not be neighbours.
- Uranium is its family turned up, not a different look: the actinides stay tan under a green glow, and uranium's whole tile turns yellow-green like uranium glass (`#c6f53a`, glow `#a6ff00` at 1.1) with more rays. A hero whose family is already striking differs from it by degree.
- Platinum (`#e6dfd2`, motes `#d6b27c`) is the third pale metal after silver and mercury. The three are told apart by temperature and motion more than by lightness: silver cool white with quick blue sparkles, mercury dark with a pulsing sheen, platinum warm with slow motes. That is about as many grey-white metals as the shared material can keep distinct.
- Chlorine takes the pale yellow-green of the gas (`#d6e383`, vapour `#a5c93a`) in place of the halogens' red. It is the second yellow-green after uranium; chlorine is pale and matte with slow puffs, uranium bright and lit with rays. Awake it is also close to the nonmetals' green beside it, and the vapour is what marks it.
- Silicon is a polished wafer (`#7684a8`) with mint bits going straight up (`#5cffc8`, which is also its panel accent, `#7df0cf`). A first pass with a mint glow on a greyer tile mixed to the metalloids' own teal and could not be told from germanium: a hero's glow colour tints the whole tile, so it has to pull away from the family colour, not toward it.
- Oxygen is liquid oxygen's pale blue (`#9ccfff`, glow `#6fbfff` at 0.25 with a slow pulse, so it breathes; smooth and partly reflective so its ripple shows, [ADR 28](0028-showcase-mesh.md)) with pale bubbles that rise (`#eaf7ff`, pull above zero). It is the only blue tile on the table, awake or at rest.
- Hydrogen glows the pink-magenta of a hydrogen discharge tube (`#f07ae8`, glow `#ff3fd0` at 0.9), the second hero after neon that takes the colour of its own light, with small pale wisps that rise fast (`#ffe6fb`, pull 1.2). It is brighter and more magenta than the lanthanides' dusty pink, the nearest family colour, which sits at the far side of the table.
- Helium glows the peach of a helium discharge tube (`#ffb37a`, glow `#ff8a3d` at 1.1) with slow pale motes that rise (`#fff3dc`, pull 0.35). Two paler passes (`#ffd9a8`, `#ffc890`) came out as a cream tile that could be taken for platinum or for unlit: on the shared material a strong glow washes a pale colour toward white, so a pale lit hero needs a more saturated wake colour than the look it is after. It is the third hero lit in its own discharge colour, after neon below it and hydrogen across the row.
- Under a colour lens whose ramp passes near the hero's colour (density puts the heavy metals in yellow) the hero stands out less; the particles and the panel still mark it.
- A hero may name its own chime voice (`Theme.voice`, a `VoiceName` from `core/sound.ts`); without one it chimes in its family's. Gold is the first (2026-12-09): the transition metals' bell made brighter, with louder bar partials, a fifth one above them (the free bar's 13.34) and a longer ring. Platinum, beside it, falls on the same note, so the two can be compared directly; the browser test counts gold's five partials against platinum's four. Forming chords keep the family voices.
