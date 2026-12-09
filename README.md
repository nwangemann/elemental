# elemental

A walkable periodic table. A small figure strolls across a 3D table of the elements; each tile wakes up as you step onto it (gold turns to polished gold, neon glows like a sign) and opens that element's data.

**Try it:** https://nwangemann.github.io/elemental/ (the latest release).

![The figure stands on gold: its tile has turned gold among the blue-grey transition metals, and the element panel beside the table shows gold's data under a gold accent.](docs/images/walk-gold.png)

What each release added is in the [changelog](CHANGELOG.md).

## What it does

- **Walk the table.** All 118 elements are tiles on open ground. A small figure walks across them with a follow camera, and moves like it means it: it hops, climbs, leaps, reaches for atoms, balances when its tile moves and looks around when left alone; left longer, it stretches, taps a foot and at last sits down until you move it. Each tile wakes into its family's material as it is stepped on (brushed metal, chalky mineral, neon glow, radioactive pulse) and gives off its family's particles (sparks, dust, vapour, rays), and the element panel opens in the family's accent colour.
- **Meet the heroes.** Fifteen elements wake into a look of their own, with the tile, its particles and the panel changing together: copper, silver and gold turn the metal's own colour, mercury shimmers like quicksilver, iron rusts, carbon turns to graphite with glints of diamond, and neon lights up like the sign. The others are sodium, uranium, platinum, chlorine, silicon, oxygen, hydrogen and helium.
- **Stand on it and look.** The tile underfoot gets a surface of its own: metals wake into a polished bar the light slides across, mercury ripples like the liquid it is, carbon and silicon are cut into facets, and the lanthanides shimmer.
- **Read an element.** The panel ranks the element against the rest ("Densest of all elements"), compares it with the last one you stood on, and has three tabs: an overview (including where it is found, with its share by mass), its properties (with a half-life for every element that has no stable isotope, and a note on why the heaviest have nothing else measured), and its atom, the electron shells drawn from the measured configuration, with a note when it breaks the usual filling order (chromium, copper and 17 others).
- **See the atom.** With the panel on its Atom tab, the element's atom floats over the figure's raised arms: a tilted ring for each shell with every electron running round it, from hydrogen's one to oganesson's 118.
- **Find an element.** The explorer searches by name, symbol or number, sorts and filters, and sends the figure there in one leap; its filters also dim the tiles they leave out. The element list shows every element as a plain table. Links name an element and the lenses (below).
- **Read the whole table with lenses.** Height raises every tile by a property (density, melting point, discovery year and more), turning the table into a landscape to climb: small steps are hopped up, and the figure climbs the face of anything taller. Colour tints every tile from teal (lowest) to yellow (highest), with a key. Temperature shows each element as solid, liquid (rippling) or gas (floating, see-through) at a temperature from 0 to 6,000 K. Discovery shows the table as chemists knew it in a year from antiquity to 2010, and can play forward so the table assembles itself. Elements with no known value stay flat or turn grey.
- **Combine atoms into compounds.** Pick up atoms of the elements you stand on; they follow the figure as small coloured orbs. A tray says what they make or could become and suggests what to add, and on the table the elements that lead to a compound glow, brighter the more they lead to, while those that lead nowhere dim. When the atoms match one of 40 everyday compounds exactly, they spring together into its real 3D shape over the figure's head: a ball-and-stick molecule, a crystal chunk for salts and minerals, a metal ingot for steel and bronze. Its card explains it in plain words: how it holds together (with links to each element's electron shells), where you meet it, its isomers, and for some a scale ladder of what it builds up into (glucose → starch → bread). **Show me** walks (or flies) the figure to each element and gathers the atoms for you. Contexts (your body, air, the kitchen, the Earth's crust) light the elements each is made of and raise the tiles by their share of its mass.
- **Feel what an element is like.** A few tiles answer the figure, each because of a number in its data: on hydrogen, helium and neon, gases lighter than air, it drifts up in a slow, soft hop, and a hop or leap onto one floats down onto it; on gold, osmium, uranium and the other metals denser than lead it stomps and lands heavy; and on technetium, promethium and everything from polonium on, elements with no stable isotope, a burst of ticks runs through it and dies away like a counter settling. The shorter the element's half-life, the more ticks and the closer together: a few slow ones on uranium, a crackle on oganesson. With reduced motion the figure stays put. With sound on, each has its own small sound: a soft rise, a low thump, a run of clicks.
- **Hear it.** Switch sound on and every tile chimes as it wakes: hydrogen highest, each heavier element lower down a five-note scale, so any walk makes a tune, with a voice per family (metals ring like bells, noble gases hum) and a brighter bell for gold. Footsteps change with the family underfoot; a climb ticks on the way up, a long leap whooshes, picking up an atom pops, tossing one falls away, and a compound forming strikes a chord of its atoms. All of it is made in the browser as it plays; there are no audio files, and it is off until you ask.

![The same table under two lenses: every tile raised by its density and tinted by its melting point, from teal to yellow, with a key.](docs/images/lens-density.png)

The table under two lenses: height by density, colour by melting point.

## Controls

- Walk: WASD or the arrow keys; hold Shift to walk slowly. Walk into a tile too tall to step onto and the figure climbs its face; let go and it drops back down. Or click or tap a tile and the figure walks to it, climbing whatever is in the way.
- Touch: drag on the scene and a joystick appears under your thumb (phones), or use the pad at the bottom left (larger touch screens). Tap a tile to walk there; pinch to zoom. On a phone the element sheet folds to its header: tap its handle or swipe it down, and tap or swipe up to open it again.
- Step tile to tile: I, J, K, L. Step by atomic number: `[` and `]`.
- Back to the table: R or Home (a "Back to the table" button also appears after a couple of seconds off it).
- Zoom: mouse wheel, pinch, or `+` / `-`.
- Element panel: Enter or Space opens it and moves focus into it; Esc closes it. Arrow keys move between its tabs.
- Explore: `⌘K` / `Ctrl K`, `/` or the Explore button. List: the List button.
- Lenses: `H` height, `G` colour (Shift goes backward through the properties), `T` temperature, `Y` discovery year.
- Sound: `M` or the **Sound** button switches it on or off. It is off to begin with, and the choice is remembered. While it is on, the **Volume** slider beside the button sets the level (arrow keys move it once it has focus), and the level is remembered too.
- Combine: `C` or the panel's **Add to Combine** picks up one atom of the element underfoot (up to 5 elements and 24 atoms); `Backspace` drops the last one; Esc closes the card, then the tray, and keeps what you carry.
- All keys: `?` or the Keys button.

Links: `#/Au` (or `#/79`, `#/gold`) starts on an element. Add `?lens=` to raise the tiles, `?colour=` to tint them, `?t=` for a temperature in kelvin, `?year=` for a year (or `antiquity`) and `?context=` to open Combine on a context (`body`, `air`, `kitchen` or `earth`), for example `#/Au?lens=density&colour=meltingPoint`, `#/Ga?t=310.15`, `#/Ne?year=1869` or `#/O?context=body`.

## Accessibility and browsers

Everything the scene shows is also available as text: a status line tells screen readers which tile is underfoot, the panel holds the data, and the element list is a plain table. The interface works from the keyboard alone, meets WCAG 2.2 AA (checked by an automated audit in the browser tests) and follows the system's reduced-motion setting. The table needs WebGL2, which current desktop and mobile browsers have; where it is missing, the page says so and the panel, explorer and list still work.

## Stack

- [three.js](https://threejs.org/) through [React Three Fiber](https://r3f.docs.pmnd.rs/) for the scene, React 19 for the interface
- Vite 8, TypeScript 7 (strict), oxlint, Prettier
- Vitest for unit tests, Playwright for the browser tests (feature walkthroughs and an accessibility audit) and performance runs

## Data

| Source                                                                                    | What the app uses it for                                            | Terms                                                                                                                      |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [PubChem](https://pubchem.ncbi.nlm.nih.gov/) (NIH)                                        | Element properties; compound formulas and 3D shapes in combine mode | US government work, public domain                                                                                          |
| [Wikidata](https://www.wikidata.org/)                                                     | Discoverers, and what each element is named after                   | CC0                                                                                                                        |
| [IAEA Live Chart of Nuclides](https://www-nds.iaea.org/relnsd/vcharthtml/VChartHTML.html) | Half-lives of the elements with no stable isotope                   | [IAEA terms of use](https://www.iaea.org/about/terms-of-use): free reuse with the IAEA credited and no endorsement implied |
| [Crystallography Open Database](https://www.crystallography.net/)                         | Crystal structures of the salts and minerals in combine mode        | CC0                                                                                                                        |

All of it is fetched at build time and committed; the app makes no requests to these sources while it runs. Fields and versions are in [docs/data-sources.md](docs/data-sources.md), credits in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Run it

Requires Node 24 or later.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

## Check it

```bash
npm run check      # types, lint, formatting, unit tests, docs, bundle size
npm run test:e2e   # production build in headless Chromium, incl. an accessibility audit
npm run perf       # time to first move and frame work, see docs/performance.md
```

CI runs `check` and the browser tests on every push and pull request (`.github/workflows/check.yml`), and again on a release before it is deployed.

## Release it

Move the changelog's Unreleased entries under a new version heading, set `version` in `package.json`, then tag and push, for example `git tag v0.3.1 && git push origin v0.3.1`. The tag deploys itself to GitHub Pages once it passes the check and the browser tests (`.github/workflows/deploy.yml`, [ADR 21](docs/adr/0021-pages-deploy.md)); `main` alone never goes live.

## Docs

- [Architecture](docs/architecture.md)
- [Decisions (ADRs)](docs/adr/README.md)
- [Standards](docs/standards.md)
- [Performance](docs/performance.md)
- [Dependencies](docs/dependencies.md)
- [Data sources](docs/data-sources.md)
- [How it was built with an AI agent](docs/ai-workflow.md)

## Licence

MIT. Third-party data and assets are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
