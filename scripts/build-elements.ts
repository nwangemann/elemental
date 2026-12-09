// Regenerates src/data/elements.json from PubChem, Wikidata and the IAEA. Run with `npm run data`.
import { writeFile } from 'node:fs/promises';
import { toColumns } from '../src/core/columns.ts';
import {
  buildElements,
  groupWikidata,
  longestLived,
  validateElements,
  type PubChemTable,
  type WikidataBinding,
} from '../src/core/elements/normalize.ts';

const USER_AGENT = 'elemental-data-script/0.1 (periodic table build script)';
const OUT = new URL('../src/data/elements.json', import.meta.url);

const PUBCHEM_URL = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/JSON';

// P31 instance of, Q11344 chemical element, P1086 atomic number, P246 symbol,
// P61 discoverer or inventor, P138 named after.
const SPARQL = `
SELECT ?el ?num ?discLabel ?namedLabel WHERE {
  ?el wdt:P31 wd:Q11344; wdt:P1086 ?num; wdt:P246 ?sym.
  OPTIONAL { ?el wdt:P61 ?disc. }
  OPTIONAL { ?el wdt:P138 ?named. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
ORDER BY ?num ?disc ?named`;

// Every nuclide's ground state, as CSV (IAEA Live Chart of Nuclides, evaluated ENSDF values);
// the half-lives of the elements with no stable isotope come from it (ADR 29).
const IAEA_URL = 'https://nds.iaea.org/relnsd/v1/data?fields=ground_states&nuclides=all';

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${url}`);
  return res.text();
}

async function fetchJson<T>(url: string, accept = 'application/json'): Promise<T> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: accept } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${url}`);
  return (await res.json()) as T;
}

const [pubchem, wikidata, iaea] = await Promise.all([
  fetchJson<PubChemTable>(PUBCHEM_URL),
  fetchJson<{ results: { bindings: WikidataBinding[] } }>(
    `https://query.wikidata.org/sparql?query=${encodeURIComponent(SPARQL)}`,
    'application/sparql-results+json',
  ),
  fetchText(IAEA_URL),
]);

const elements = validateElements(
  buildElements(pubchem, groupWikidata(wikidata.results.bindings), longestLived(iaea)),
);
// Stored by column, so each field name ships once (ADR 3).
await writeFile(OUT, `${JSON.stringify(toColumns(elements), null, 2)}\n`);
console.log(`Wrote ${elements.length} elements to src/data/elements.json`);
