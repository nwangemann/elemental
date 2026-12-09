# 23. Element reactions: three rules read from the data

- Status: accepted
- Date: 2026-12-08

## Context

Stepping on a tile wakes it (it rises, takes its family's surface, chimes), but the figure does the same thing on every one of the 118. A few elements have a property a visitor can feel without a word of explanation: some gases are lighter than air, some metals are far heavier than anything in a kitchen, some atoms fall apart. Letting the figure answer those would make the table itself say something about them. The risk is the opposite one: 118 bespoke animations, or a table that fidgets on every step.

## Options

- **A hand-written list of special elements**, each with its own animation. The most expressive, and the scope trap the theme system already avoided (ADR 6): every entry is a judgement call that has to be defended and maintained.
- **Rules over the data the app already ships.** A reaction happens where a number says it should, and how strongly follows the number. Fewer, plainer reactions, but each one is true and none needs curating.

## Decision

Reactions are rules over the committed element data, computed in `src/core/reactions.ts`.

- **Float: a gas lighter than air.** `standardState` is gas and `density` is below that of dry air at 0 °C and 1 atm (0.001292 g/cm³, the conditions the gas densities are given at). That is hydrogen, helium, nitrogen and neon. Oganesson, a predicted gas with no measured density, does not float. Strength is the buoyancy, `1 − density / air`: hydrogen 0.93, helium 0.86, neon 0.30, nitrogen 0.03, which is next to nothing, as it should be.
- **Stomp: denser than lead.** `density` above lead's own value in the data (11.34 g/cm³), whatever the state. Strength runs from 0 at lead to 1 at the densest element in the data, osmium. The superheavy elements have no measured density and do not stomp.
- **Tick: no stable isotope.** Technetium, promethium, and everything from polonium on. The data has no isotope table, so this is one rule on the atomic number (43, 61, or 84 and above) rather than a field; bismuth, whose only natural isotope decays over about 10¹⁹ years, counts as stable, as it does in ordinary use. Strength is 1: without half-lives there is nothing honest to scale it by.
- **An element can have more than one.** Uranium and plutonium stomp and tick. Float and stomp cannot meet.
- **A weak reaction starts no hop.** Below a strength of 0.1 (nitrogen; thallium, thorium and the lighter platinum metals) only the landing weight applies.
- **What the figure does.** Walking onto a floating tile, it drifts up in a slow, soft hop; onto a stomping tile, it does a short, quick hop that lands heavy. Arriving any other way (a hop from the ground, a leap, a drop) plays no extra hop: the landing it is already making is lighter or heavier instead (a hop onto a floating tile is also stretched, see the 2026-12-09 amendment on arriving hops), in its squash and in its footstep. On a ticking tile a short burst of ticks starts fast and thins out to nothing, like a counter settling; each tick is a tiny shiver.
- **Subtle on purpose.** One reaction per arrival, sized by the strength, and nothing repeats while the figure stands still. A reaction never stops the walk: the figure can leave a tile mid-float.
- **Reduced motion.** No reaction hops and no shivers. Landing weight stays (a landing already squashes), and the sounds stay, since sound is opt-in and is not motion (ADR 22).
- **Sound.** One small sound each on the existing engine: an airy rise for a float, a low thump under a stomp's landing, a click per tick. They follow the same rules as the rest: nothing loads or plays until sound is switched on.
- **Left out.** Per-element special cases, reactions between the figure and a carried atom, particles, and anything that changes the tile itself. Reactivity (alkali metals, halogens) is not in the data as a number and is not guessed.

## Consequences

- No new data and no new dependency; two reference values (the density of air, the stable-isotope rule) are recorded in `docs/data-sources.md`.
- The set of reacting elements changes if the data does: a refreshed density moves an element across a threshold without anyone editing a list. Tests pin today's sets so such a change is noticed.
- Built, reactions are 0.9 KB of gzipped JavaScript, 0.2 KB of it sound in the engine's lazy chunk. ADR 3 was amended to make room and its ceiling is back where it was.
- Today 3 elements float with a hop (hydrogen, helium, neon), 16 stomp with one, and 37 tick; uranium, neptunium, plutonium and four more actinides do both of the last two.
- A reaction hop keeps its tile awake: the ledge counts a hop on the spot as standing (`standingOn`), so the panel, the chime and the tile's glow do not blink while the figure is in the air over it.
- Frame work is unchanged (0.3 ms median); a reaction draws nothing new.
- Tests cover the rules, the timing and that the sounds are created (exactly nine ticks and one thump on uranium, none on iron). The figure was watched frame by frame in a headless browser; whether the reactions feel right, and how they sound, has not been judged by a person.
- How the reactions feel (heights, timings, how often a tick comes) is judged by eye and ear and tuned through `?tune`.

## Amendment (2026-12-09): the tick follows the half-life

The element data now carries the half-life of each unstable element's longest-lived isotope ([ADR 29](0029-half-lives.md)), so the tick has something honest to scale by. Its strength runs from 0 at the longest half-life (bismuth) to 1 at the shortest (oganesson), evenly in the logarithm. A burst has `tickCount` ticks (nine) in the middle of that scale and `tickSpread` moves the count with the strength: six on thorium, seven on uranium, nine on radium, twelve on radon, sixteen on oganesson. Every burst lasts about three seconds, so more ticks also fall closer together. The rule on the atomic number is gone; the same 37 elements tick, and bismuth, at the quiet end of the scale, still does not. The browser test now counts seven ticks on uranium.

## Amendment (2026-12-09): a float on an arriving hop

Under the height lens most moves between tiles are hops or micro-hops, so the figure seldom walks onto a floating tile and the float all but vanished. Now a hop, micro-hop or leap that takes off toward a floating tile (hydrogen, helium, neon) is stretched as it leaves: its apex grows by the float hop's height and its length by the float hop's length, both by the float strength, and the float's rising tone plays. The time already flown grows with the length, so the arc and a leap's path carry on from where they were. It lands with the float's softer landing, and no second float follows on the spot. A drop onto a floating tile is not stretched, a stomp still only lands heavier, and with reduced motion nothing is stretched. Built, it adds 0.1 KB of gzipped JavaScript.
