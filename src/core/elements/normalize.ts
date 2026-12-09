import { positionOf } from './position.ts';
import { elementsSchema, type Category, type Element } from './schema.ts';

/** PubChem's periodic table response: column names plus rows of strings. */
export interface PubChemTable {
  Table: { Columns: { Column: string[] }; Row: { Cell: string[] }[] };
}

/** One row of a Wikidata SPARQL JSON result (see `scripts/build-elements.ts` for the query). */
export interface WikidataBinding {
  el: { value: string };
  num: { value: string };
  discLabel?: { value: string };
  namedLabel?: { value: string };
}

export interface WikidataFacts {
  wikidataId: string;
  discoverers: string[];
  namedAfter: string[];
}

const PUBCHEM_CATEGORIES: Record<string, Category> = {
  'Alkali metal': 'alkali',
  'Alkaline earth metal': 'alkaline-earth',
  'Transition metal': 'transition',
  'Post-transition metal': 'post-transition',
  Metalloid: 'metalloid',
  Nonmetal: 'nonmetal',
  Halogen: 'halogen',
  'Noble gas': 'noble-gas',
  Lanthanide: 'lanthanide',
  Actinide: 'actinide',
};

/** Empty string means "not known". Anything else must be a number. */
export function parseNumber(raw: string): number | null {
  const s = raw.trim();
  if (s === '') return null;
  const n = Number(s);
  if (!Number.isFinite(n)) throw new Error(`Not a number: "${raw}"`);
  return n;
}

export function parseOxidationStates(raw: string): number[] {
  if (raw.trim() === '') return [];
  return raw.split(',').map((part) => {
    const n = Number(part.trim());
    if (!Number.isInteger(n)) throw new Error(`Bad oxidation state: "${raw}"`);
    return n;
  });
}

export function parseState(raw: string): { state: Element['standardState']; predicted: boolean } {
  const match = /^(Expected to be an? )?(Solid|Liquid|Gas)$/.exec(raw.trim());
  if (!match) throw new Error(`Unknown state: "${raw}"`);
  return {
    state: match[2]!.toLowerCase() as Element['standardState'],
    predicted: match[1] !== undefined,
  };
}

export function parseConfiguration(raw: string): { configuration: string; predicted: boolean } {
  const predicted = /\(predicted\)/i.test(raw);
  return { configuration: raw.replace(/\(predicted\)/i, '').trim(), predicted };
}

export function parseCategory(raw: string): Category {
  const category = PUBCHEM_CATEGORIES[raw.trim()];
  if (!category) throw new Error(`Unknown category: "${raw}"`);
  return category;
}

/**
 * Wikidata returns the bare QID as the label when there is no English label, and a
 * `.well-known/genid` URL for "unknown value". Neither is a name, so drop both.
 */
export function isRealLabel(label: string): boolean {
  return !/^Q\d+$/.test(label) && !label.startsWith('http');
}

/**
 * Groups SPARQL rows (one per discoverer × named-after pair) into one record per element.
 * Hypothetical elements beyond 118 are ignored. Labels keep their first-seen order.
 */
export function groupWikidata(bindings: WikidataBinding[]): Map<number, WikidataFacts> {
  const byNumber = new Map<number, WikidataFacts>();
  for (const b of bindings) {
    const number = Number(b.num.value);
    if (!Number.isInteger(number) || number < 1 || number > 118) continue;
    const wikidataId = b.el.value.slice(b.el.value.lastIndexOf('/') + 1);
    let facts = byNumber.get(number);
    if (!facts) {
      facts = { wikidataId, discoverers: [], namedAfter: [] };
      byNumber.set(number, facts);
    }
    if (facts.wikidataId !== wikidataId)
      throw new Error(`Two Wikidata items for element ${number}`);
    addUnique(facts.discoverers, b.discLabel?.value);
    addUnique(facts.namedAfter, b.namedLabel?.value);
  }
  return byNumber;
}

function addUnique(list: string[], label: string | undefined): void {
  if (label && isRealLabel(label) && !list.includes(label)) list.push(label);
}

/**
 * Discovery years where PubChem dates a compound's first use, not the element. The project
 * dates every element by when it was first recognised as a new substance; for these three
 * that is the isolation (ADR 0019, sources in `docs/data-sources.md`). Other early years were
 * audited and kept: they mark that recognition (P 1669, Co 1735, Pt 1735, Zn 1746, or an oxide
 * shown to hold a new element, like Be 1798 and U 1789). As and Sb stay as antiquity: both
 * were known before 1650, where the timeline starts.
 */
export const DISCOVERY_OVERRIDES: ReadonlyMap<number, number> = new Map([
  [9, 1886], // F: PubChem 1670 (fluorspar glass etching); isolated by Moissan
  [13, 1825], // Al: PubChem "Ancient" (alum); isolated by Ørsted
  [20, 1808], // Ca: PubChem "Ancient" (lime); isolated by Davy
]);

/**
 * Isotopes the half-lives skip, as "atomic number-mass number": all eight come from one decay
 * chain reported in 2016 and not seen again, and each would otherwise be its element's
 * longest-lived by far (ADR 29). Look at this list whenever the data is refreshed.
 */
export const UNCONFIRMED_ISOTOPES: ReadonlySet<string> = new Set([
  '107-278', // Bh
  '108-278', // Hs
  '109-282', // Mt
  '110-282', // Ds
  '111-286', // Rg
  '112-286', // Cn
  '113-290', // Nh
  '114-290', // Fl
]);

/** The longest-lived isotope of an element with no stable one. */
export interface LongestLived {
  /** Half-life, s. */
  seconds: number;
  /** Mass number. */
  mass: number;
}

/**
 * Reads the IAEA Live Chart's ground-state table (CSV, one nuclide per row; see
 * `scripts/build-elements.ts`) and gives, for each element with no stable isotope, its
 * longest-lived one. Rows whose half-life is only a limit ("greater than") are passed over.
 */
export function longestLived(csv: string): Map<number, LongestLived> {
  const [header = '', ...rows] = csv.trim().split('\n');
  const columns = header.split(',');
  const col = (name: string): number => {
    const i = columns.indexOf(name);
    if (i === -1) throw new Error(`IAEA column missing: ${name}`);
    return i;
  };
  const c = {
    z: col('z'),
    n: col('n'),
    halfLife: col('half_life'),
    operator: col('operator_hl'),
    seconds: col('half_life_sec'),
  };
  const stable = new Set<number>();
  const longest = new Map<number, LongestLived>();
  for (const row of rows) {
    const cell = row.split(',');
    const z = Number(cell[c.z]);
    const mass = z + Number(cell[c.n]);
    if (cell[c.halfLife] === 'STABLE') stable.add(z);
    const seconds = Number(cell[c.seconds]);
    if (!(seconds > 0) || /^[GL][TE]$/.test(cell[c.operator] ?? '')) continue;
    if (UNCONFIRMED_ISOTOPES.has(`${z}-${mass}`)) continue;
    if (seconds > (longest.get(z)?.seconds ?? 0)) longest.set(z, { seconds, mass });
  }
  for (const z of stable) longest.delete(z);
  return longest;
}

/** Merges the sources into validated elements, sorted by atomic number. */
export function buildElements(
  table: PubChemTable,
  wikidata: Map<number, WikidataFacts>,
  halfLives: Map<number, LongestLived>,
): Element[] {
  const columns = table.Table.Columns.Column;
  const col = (name: string): number => {
    const i = columns.indexOf(name);
    if (i === -1) throw new Error(`PubChem column missing: ${name}`);
    return i;
  };
  const c = {
    number: col('AtomicNumber'),
    symbol: col('Symbol'),
    name: col('Name'),
    mass: col('AtomicWeight'),
    config: col('ElectronConfiguration'),
    electronegativity: col('Electronegativity'),
    radius: col('AtomicRadius'),
    ionization: col('IonizationEnergy'),
    affinity: col('ElectronAffinity'),
    oxidation: col('OxidationStates'),
    state: col('StandardState'),
    melt: col('MeltingPoint'),
    boil: col('BoilingPoint'),
    density: col('Density'),
    block: col('GroupBlock'),
    year: col('YearDiscovered'),
  };

  const elements = table.Table.Row.map(({ Cell: cell }): Element => {
    const get = (i: number): string => cell[i] ?? '';
    const number = Number(get(c.number));
    const { period, group, block } = positionOf(number);
    const state = parseState(get(c.state));
    const config = parseConfiguration(get(c.config));
    const override = DISCOVERY_OVERRIDES.get(number);
    const year = override === undefined ? get(c.year).trim() : String(override);
    const facts = wikidata.get(number);
    if (!facts) throw new Error(`No Wikidata facts for element ${number}`);
    const mass = parseNumber(get(c.mass));
    if (mass === null) throw new Error(`No atomic mass for element ${number}`);
    const longest = halfLives.get(number);

    return {
      number,
      symbol: get(c.symbol).trim(),
      name: get(c.name).trim(),
      atomicMass: mass,
      period,
      group,
      block,
      category: parseCategory(get(c.block)),
      standardState: state.state,
      standardStateIsPredicted: state.predicted,
      electronConfiguration: config.configuration,
      electronConfigurationIsPredicted: config.predicted,
      meltingPoint: parseNumber(get(c.melt)),
      boilingPoint: parseNumber(get(c.boil)),
      density: parseNumber(get(c.density)),
      electronegativity: parseNumber(get(c.electronegativity)),
      atomicRadius: parseNumber(get(c.radius)),
      ionizationEnergy: parseNumber(get(c.ionization)),
      electronAffinity: parseNumber(get(c.affinity)),
      oxidationStates: parseOxidationStates(get(c.oxidation)),
      yearDiscovered: year === 'Ancient' ? null : parseNumber(year),
      discoveredInAntiquity: year === 'Ancient',
      discoverers: facts.discoverers,
      namedAfter: facts.namedAfter,
      // Five significant figures: more than any of these is known to.
      halfLife: longest ? Number(longest.seconds.toPrecision(5)) : null,
      halfLifeIsotope: longest?.mass ?? null,
    };
  });

  return elements.toSorted((a, b) => a.number - b.number);
}

/** Validates the full dataset: 118 elements, schema-valid, numbers 1–118 and unique symbols. */
export function validateElements(data: unknown): Element[] {
  const elements = elementsSchema.parse(data);
  elements.forEach((e, i) => {
    if (e.number !== i + 1) throw new Error(`Expected element ${i + 1}, found ${e.number}`);
  });
  if (new Set(elements.map((e) => e.symbol)).size !== elements.length)
    throw new Error('Duplicate symbols');
  return elements;
}
