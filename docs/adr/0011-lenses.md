# 11. Lenses: one normalised level per tile, drawn as instance attributes

- Status: accepted
- Date: 2026-11-26

## Context

Several planned features read the whole table at once by one property: tile height by a property (a 3D bar chart to walk over), a colour heat map, a discovery timeline and the explorer's filters shown on the table. Each needs the same steps: pick a property, turn every element's value into something a renderer can use, give unknown values (13–23 elements per property, mostly superheavies) their own look, and draw it without extra draw calls.

## Decision

- **One pure module, `core/lens.ts`.** A lens maps a numeric property to a level in [0, 1] per tile over the range of known values. Each property has a default scale: density is logarithmic (it spans six orders of magnitude, from hydrogen gas to osmium), the rest linear. Unknown values get `NO_DATA` (−1) rather than 0, so a renderer can tell "lowest" from "unknown". Elements known since antiquity count as the earliest discovery.
- **One store field, `lens`**, holding the property each lens shows (`height`, `colour`, null when off) and the explorer's filters. It changes only when the player changes it; the scene subscribes and recomputes targets, never re-rendering per frame.
- **Filters dim instead of hide.** The first lens is the explorer's filters: excluded tiles fade to a darker grey through a per-instance `aDim` attribute on the tile material, so it costs no draw call. The tile under the character is lifted out of the dim as it wakes, so stepping onto a filtered-out tile still shows it. The dimming persists after the explorer closes, with a "Filtered" mark on its button as the visible cause.
- **Later lenses write into the same instance data:** height into the tile matrices already written per tile, colour into the instance colour. Levels are normalised in core, so the scene never needs to know the units.

## Consequences

- New lenses are a key in `LENS_KEYS` plus a renderer; the maths and the "no data" rule are already tested.
- Labels on dimmed tiles stay at full brightness (they are one troika batch; recolouring members would rebuild it). The baked label atlas (ADR 13) can dim them per instance. Since 2026-12-08 they do: each glyph carries its tile's dim and fades by `CONFIG.labels.dimFade` (0.6), still in one draw call.
- The fade rewrites the 118-float `aDim` buffer only while a fade runs or a tile changes.

## Addendum: the height lens

- **The lift lives in the activation state** (`activation.lift`), and `tileTop` adds it. Tiles, labels, the tap marker and the figure's footing already read heights through `tileTop` and rewrite only dirty tiles, so the lens needed no new path in any renderer: the ease marks the tiles it moves dirty.
- **The whole table eases together** from its old heights to the new ones (about 0.6 s, smoothstepped), rather than each tile at its own rate, so a lens change reads as one motion. Reduced motion snaps.
- **Unknown values stay at rest height**; the lowest known value sits a little above it (`lensFloor`), so "unknown" and "lowest" stay apart.
- **The lens is part of the deep link** as a query in the hash (`#/Au?lens=density`), so links stay static-host friendly and older `#/Au` links still work.
- For now the figure rides any height difference with its standing smoothing; tap-to-walk aims at the resting plane, and the camera does not follow the figure's height. Cliffs that block, hops that scale with the step and tap targets on raised tiles come with climbing.

## Addendum: the colour lens ramp

- **The ramp is the light half of viridis** (`COLOUR_RAMP` in `core/palette.ts`, seven stops from teal `#21918c` to yellow `#fde725`). Viridis is perceptually even and stays readable for the common colour-vision deficiencies. Its dark half is dropped because tile labels are dark ink (`LABEL_COLOR`): every stop, and every blend between them, keeps a WCAG contrast of at least 4.5 with the labels (the lowest is about 4.8). Full viridis, or any ramp that starts near black, would make low values unreadable.
- **Luminance rises along the whole ramp**, so it still reads as low to high in greyscale. Stops are blended in linear light (`rampColour`), which makes luminance strictly rising between stops as well as at them. Tests sample the ramp to check this.
- **Higher values are lighter.** On the dark ground the high end stands out most, which suits a heat map.
- **Unknown values get a neutral grey** (`NO_DATA_COLOUR`, `#8a8f96`). It is the one unsaturated colour in the lens, it stays well apart from every ramp colour and every family colour, and labels on it keep AA contrast.
- **The colour lens has its own deep-link parameter**, `?colour=`, beside `?lens=` for height, so one link can carry both (`#/Fe?lens=density&colour=meltingPoint`).
- **The legend reads from the data** (`lensLegend`): the lowest and highest elements' values with their own units (a gas's density in g/L, the earliest discoveries as "Antiquity"), the value halfway along the scale (the geometric middle for density, which the legend flags as log scale), and how many elements have no value.
