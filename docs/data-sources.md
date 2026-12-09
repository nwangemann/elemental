# Data sources

Element data is fetched at build time by `npm run data` (`scripts/build-elements.ts`), validated, and committed as `src/data/elements.json`, stored by column (one array per field, ADR 3). The app makes no runtime API calls. Re-run the script to refresh; the output is sorted and stable, so the diff shows exactly what changed.

| Source                                                                                                                                | Licence                                                                                                                                                             | Fields taken                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [PubChem periodic table](https://pubchem.ncbi.nlm.nih.gov/periodic-table/) (NIH, `pug/periodictable/JSON`, keyless)                   | US government work, public                                                                                                                                          | Name, symbol, atomic weight, electron configuration, electronegativity, atomic radius, first ionization energy, electron affinity, oxidation states, standard state, melting and boiling points, density, family, year discovered |
| [Wikidata](https://www.wikidata.org/) (SPARQL endpoint)                                                                               | CC0                                                                                                                                                                 | Discoverers (P61), named after (P138); the item ID only joins rows and is not kept                                                                                                                                                |
| [IAEA Live Chart of Nuclides](https://www-nds.iaea.org/relnsd/vcharthtml/VChartHTML.html) (data API, `fields=ground_states`, keyless) | [IAEA terms of use](https://www.iaea.org/about/terms-of-use): free to reuse, commercial or not, with the IAEA acknowledged as the source and no endorsement implied | Half-life in seconds and mass number of each nuclide's ground state, from the evaluated ENSDF files; kept only as the longest-lived isotope of each element with no stable one                                                    |

Only fields the app reads are kept (ADR 17): PubChem's CPK colour is not taken into `elements.json` (combine mode keeps it for the elements its compounds use, below).

Derived in code, not fetched: period, group and block, from the atomic number (`src/core/elements/position.ts`). The layout follows IUPAC, with lutetium and lawrencium in group 3, so the f-block rows are La–Yb and Ac–No.

## Compounds (combine mode)

Combine mode's compound set ([ADR 20](adr/0020-combine-mode.md)) is built by `npm run data:compounds` (`scripts/build-compounds.ts`) and committed as `src/data/compounds.json`. The list, display formulas and card copy are curated in `src/core/compounds/source.ts`; the script looks each compound up by name and fails if PubChem's formula disagrees with the display formula. It takes, per compound, PubChem's CID and molecular formula (PUG-REST), and per molecule its computed 3D conformer (`record_type=3d`), baked into `src/data/compound-shapes.json` with the CPK colours of the elements the set uses (from the periodic table endpoint above). These are computed by PubChem itself and fall under [NCBI's molecular data policy](https://www.ncbi.nlm.nih.gov/home/about/policies/), which places no restriction on use or redistribution. PubChem also carries text from hundreds of depositors under their own terms ([PubChem downloads, data usage and licensing](https://pubchem.ncbi.nlm.nih.gov/docs/downloads)); none of it is taken. Compound card copy is written for this project. PubChem has no conformer for hydrogen gas or nitrogen dioxide; those two are drawn by hand from experimental geometries in [NIST's CCCBDB](https://cccbdb.nist.gov/) (H–H 0.741 Å; N–O 1.193 Å at 134.1°), in `HAND_SHAPES` (`src/core/compounds/shapes.ts`). Scripted requests stay under PubChem's rate limit.

Lattices (salts and minerals) are drawn as small chunks of their real crystal. The script fetches each one's CIF from the [Crystallography Open Database](https://www.crystallography.net/) (CC0), fills the unit cell from its symmetry operations, checks the cell holds whole formula units, and cuts the atoms within a few ångström of one centre atom. Only the parsed cell, operations and sites are kept, as a test fixture. A partly filled site (hydroxyapatite's hydroxide column) keeps that share of its positions, in one ordered arrangement.

| Compound          | COD entry                                                   | Structure                           |
| ----------------- | ----------------------------------------------------------- | ----------------------------------- |
| Table salt        | [1000041](https://www.crystallography.net/cod/1000041.html) | Rock salt                           |
| Quicklime         | [1000044](https://www.crystallography.net/cod/1000044.html) | Rock salt                           |
| Calcium carbonate | [9000965](https://www.crystallography.net/cod/9000965.html) | Calcite                             |
| Quartz            | [9000775](https://www.crystallography.net/cod/9000775.html) | α-quartz                            |
| Rust              | [9000139](https://www.crystallography.net/cod/9000139.html) | Hematite                            |
| Corundum          | [1000017](https://www.crystallography.net/cod/1000017.html) | Corundum                            |
| Magnetite         | [1011032](https://www.crystallography.net/cod/1011032.html) | Spinel                              |
| Titanium dioxide  | [9004141](https://www.crystallography.net/cod/9004141.html) | Rutile                              |
| Pyrite            | [9000594](https://www.crystallography.net/cod/9000594.html) | Pyrite                              |
| Baking soda       | [1011016](https://www.crystallography.net/cod/1011016.html) | Nahcolite (with hydrogen positions) |
| Hydroxyapatite    | [9002213](https://www.crystallography.net/cod/9002213.html) | Hydroxylapatite (synthetic sample)  |

Three chunks are built by hand in `HAND_CRYSTALS` (`src/core/compounds/shapes.ts`). Bleach: solid sodium hypochlorite is not stable without water, so it is one ion pair (Cl–O 1.69 Å). Steel: body-centred cubic iron (a = 2.8665 Å) with one carbon in an octahedral gap. Bronze: face-centred cubic copper (a = 3.6149 Å) with tin on two of 19 sites.

Bone mineral is hydroxyapatite, Ca₅(PO₄)₃(OH), rather than tricalcium phosphate, Ca₃(PO₄)₂, so the body context uses hydroxyapatite.

### Contexts

Three of combine mode's contexts carry each element's share by mass, transcribed by hand into `src/core/compounds/contexts.ts`. The kitchen context is a list of compounds only.

| Context          | Source                                                                                                                                                                                                                                                                                                | Kept                                                                                                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Your body        | Mass of each element in a 70 kg adult, from Emsley, _Nature's Building Blocks_ (2011), as tabulated in Wikipedia's [Composition of the human body](https://en.wikipedia.org/wiki/Composition_of_the_human_body)                                                                                       | Elements of 1 g or more (15). Smaller amounts differ between sources by orders of magnitude and would not show as height.                                                                                                                            |
| Air              | Dry air by volume from the [NASA Earth Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html) (updated 15 November 2024; CO₂ 420 ppm)                                                                                                                                            | All nine gases listed. Mass shares are computed from the standard atomic weights; they match the mass column of _Allen's Astrophysical Quantities_ (4th ed., 2002) to within 0.05 percentage points. Water vapour (about 1 %, variable) is left out. |
| Earth & building | Continental crust in mg/kg from the CRC Handbook of Chemistry and Physics, 97th ed. (2016), "Abundance of Elements in the Earth's Crust and in the Sea", as tabulated in Wikipedia's [Abundance of elements in Earth's crust](https://en.wikipedia.org/wiki/Abundance_of_elements_in_Earth%27s_crust) | Every element with a value (92). The rarest vary with place by orders of magnitude.                                                                                                                                                                  |

The body and crust figures were read from the Wikipedia tables, which cite the books; the books themselves were not checked. The body table's fraction-of-mass column averages several uncited references, so only its kilogram column, cited to Emsley, is used.

## Half-lives

`halfLife` (seconds) and `halfLifeIsotope` (a mass number) describe the longest-lived known isotope of an element that has no stable one: technetium, promethium, and bismuth onward, 38 elements. Both are null for the other 80 ([ADR 29](adr/0029-half-lives.md)). The script reads every nuclide from the IAEA table, drops the elements with a nuclide marked stable, and keeps the longest half-life of each of the rest, rounded to five significant figures. Half-lives given only as a limit are passed over.

- **Eight isotopes are left out:** bohrium-278, hassium-278, meitnerium-282, darmstadtium-282, roentgenium-286, copernicium-286, nihonium-290 and flerovium-290. They come from one decay chain reported in 2016 that has not been confirmed, and would otherwise be their elements' longest-lived by a wide margin. The list is `UNCONFIRMED_ISOTOPES` in `src/core/elements/normalize.ts`.
- **The heaviest values are rough.** From about rutherfordium on, a half-life rests on a few atoms: oganesson-294's 0.58 ms is quoted with an uncertainty of +0.44 and −0.18 ms.
- **Wikidata was checked first and not used:** its isotope half-lives gave einsteinium a wrong longest-lived isotope, had none for oganesson and were out of date for lawrencium and rutherfordium.
- Values were fetched on 2026-12-09.

## Element reactions

Element reactions ([ADR 23](adr/0023-element-reactions.md)) add no data; they read `density`, `standardState` and `halfLife` from the element data above and use two reference values, both in `src/core/reactions.ts`:

- **Density of air: 0.001292 g/cm³.** Dry air at 0 °C and 1 atm, the conditions PubChem's gas densities are given at, worked out from the ideal gas law with a mean molar mass of 28.96 g/mol. A gas below it floats: hydrogen, helium, neon, and nitrogen by a hair.
- **No stable isotope** is no longer a rule on the atomic number: a tile ticks by its `halfLife` (above), on a scale from the longest in the data to the shortest. Bismuth-209, the longest at about 2 × 10¹⁹ years, sits at the quiet end and does not tick.

"Denser than lead" compares against lead's own density in the element data, so it needs no outside value.

## Units

Melting and boiling points in kelvin, as normally quoted (1 atm; the temperature lens, ADR 18, corrects helium, whose melting point is at about 25 atm, and treats arsenic's boiling point below its melting point as sublimation); density in g/cm³ for every state; atomic radius in picometres (van der Waals); ionization energy and electron affinity in eV; electronegativity on the Pauling scale. Unknown values are `null`.

## Known gaps and corrections

- Wikidata lists no discoverer for elements known since antiquity, nor yet for polonium, radium and uranium; no "named after" for curium and some ancient elements.
- Discovery years date when an element was first recognised as a new substance. PubChem dates three by a compound's first use instead; the data script overrides them with the isolation year (`DISCOVERY_OVERRIDES` in `src/core/elements/normalize.ts`, ADR 19), each checked against the [Royal Society of Chemistry periodic table](https://www.rsc.org/periodic-table):
  - Fluorine: PubChem 1670 (fluorspar used to etch glass); isolated by Henri Moissan in 1886 ([RSC](https://www.rsc.org/periodic-table/element/9/fluorine)).
  - Aluminium: PubChem "Ancient" (alum); isolated by Hans Christian Ørsted in 1825 ([RSC](https://www.rsc.org/periodic-table/element/13/aluminium)).
  - Calcium: PubChem "Ancient" (lime); isolated by Humphry Davy in 1808 ([RSC](https://www.rsc.org/periodic-table/element/20/calcium)).

  Every antiquity and pre-1750 year was audited for the same problem and kept: phosphorus 1669, cobalt 1735, platinum 1735 and zinc 1746 date the element's identification, and arsenic and antimony were known as substances before 1650, where the discovery timeline starts. Years for elements first found in an oxide (beryllium 1798, uranium 1789 and others) date that identification, not the later isolation of the metal.

- Values for the superheavy elements are predictions where they exist; `standardStateIsPredicted` and `electronConfigurationIsPredicted` say so.

Reference values are checked against [IUPAC](https://iupac.org/) and [NIST](https://www.nist.gov/pml/atomic-spectra-database).
