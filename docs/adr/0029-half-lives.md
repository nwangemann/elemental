# 29. Half-lives: how long each unstable element lasts, as data

- Status: accepted
- Date: 2026-12-09

## Context

Element reactions ([ADR 23](0023-element-reactions.md)) make a tile with no stable isotope tick like a Geiger counter. The data had no isotopes, so that was one rule on the atomic number, and every radioactive tile ticked the same: uranium, which outlasts the Earth, like oganesson, which is gone in a millisecond. The panel could not say how long any of them lasts, and the fifteen heaviest, which have no measured properties at all, could only say that "none of them lasts".

## Decision

- **Two fields on an element:** `halfLife`, in seconds, and `halfLifeIsotope`, a mass number. They describe the longest-lived known isotope of an element that has no stable one, and are null for every element that has a stable isotope. One number per element, not an isotope table.
- **The source is the IAEA's Live Chart of Nuclides** (its data API, ground states, which serves the evaluated ENSDF values). The data script reads every nuclide, sets aside the elements that have a stable one, and keeps the longest half-life of each of the rest.
- **Not Wikidata**, where the element names and discoverers come from. Its isotope half-lives were checked first: einsteinium's longest-lived isotope came out as one that lasts minutes, entered as years; oganesson had none; lawrencium and rutherfordium were out of date.
- **Eight isotopes are left out by name:** bohrium-278, hassium-278, meitnerium-282, darmstadtium-282, roentgenium-286, copernicium-286, nihonium-290 and flerovium-290. All come from one decay chain reported in 2016 and not seen again, and would otherwise make six elements look minutes old where the confirmed isotopes last seconds. The list is in `core/elements/normalize.ts`, with the reason.
- **Bismuth has one.** Bismuth-209 is the only bismuth in nature and decays over 2 × 10¹⁹ years. The data says so; what follows from it is below.
- **The tick follows the half-life.** A tile's tick level runs from 0 at the longest half-life in the table (bismuth) to 1 at the shortest (oganesson), evenly in the logarithm of the half-life. The level sets how many ticks a burst has and how close together they fall. At level 0 there is no burst, so bismuth stays as quiet as ADR 23 left it, and the rule on the atomic number is gone.
- **The panel shows it.** The Properties tab gains a Half-life row for these elements, in everyday units with the isotope named ("4.47 billion years (uranium-238)"), and the note over the fifteen unmeasured elements gives the figure.

Left out: a half-life lens for height or colour and a half-life sort in the explorer (both would need a scale that reads across 30 orders of magnitude, and a lens with 80 tiles of "no data"); isotope lists, decay modes and abundances; half-lives for the unstable isotopes of elements that have a stable one (potassium-40, carbon-14).

Alternatives: Wikidata with a list of corrections (the list would be as long as the superheavy rows, and silently stale); NUBASE2020's table file (the same evaluations, as a fixed-width file to parse); a hand-written table (no script to rerun, and no source a reader can check).

## Consequences

- The data script makes one more request, to a second government-style source; `docs/data-sources.md` records it.
- The values for the heaviest elements rest on a handful of atoms and carry wide uncertainty; they change when new evaluations are published, and the left-out list needs a look whenever the data is refreshed.
- A burst is no longer the same length on every radioactive tile, so tests count ticks per element.
- [ADR 3](0003-bundle-budget.md)'s total ceiling is raised for the phase and set again from the measured size when it is built.
- Built, it is 0.66 KB of gzipped JavaScript. 38 elements carry a half-life, from oganesson-294 (0.58 ms) to bismuth-209 (2.01 × 10¹⁹ years); 37 of them tick, with six ticks on thorium and sixteen on oganesson. Frame work is unchanged (0.3 ms median).
- Tests pin which elements carry a half-life, the units the panel writes, and the tick counts; how the different bursts sound and feel has not been judged by a person.
