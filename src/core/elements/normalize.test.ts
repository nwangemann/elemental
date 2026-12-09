import { describe, expect, it } from 'vitest';
import pubchem from './__fixtures__/pubchem.json' with { type: 'json' };
import wikidata from './__fixtures__/wikidata.json' with { type: 'json' };
import iaea from './__fixtures__/iaea.csv?raw';
import {
  DISCOVERY_OVERRIDES,
  UNCONFIRMED_ISOTOPES,
  buildElements,
  longestLived,
  groupWikidata,
  isRealLabel,
  parseConfiguration,
  parseNumber,
  parseOxidationStates,
  parseState,
  validateElements,
  type PubChemTable,
} from './normalize.ts';
import { ELEMENTS } from './index.ts';

describe('field parsers', () => {
  it('treats empty as unknown and rejects junk', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber(' 1.008 ')).toBe(1.008);
    expect(() => parseNumber('n/a')).toThrow();
  });

  it('parses oxidation states', () => {
    expect(parseOxidationStates('+1, -1')).toEqual([1, -1]);
    expect(parseOxidationStates('0')).toEqual([0]);
    expect(parseOxidationStates('')).toEqual([]);
  });

  it('marks predicted states and configurations', () => {
    expect(parseState('Gas')).toEqual({ state: 'gas', predicted: false });
    expect(parseState('Expected to be a Solid')).toEqual({ state: 'solid', predicted: true });
    expect(parseConfiguration('[Rn]7s2 7p6 5f14 6d10 (predicted)')).toEqual({
      configuration: '[Rn]7s2 7p6 5f14 6d10',
      predicted: true,
    });
  });

  it('drops Wikidata placeholders that are not names', () => {
    expect(isRealLabel('Henry Cavendish')).toBe(true);
    expect(isRealLabel('Q12345')).toBe(false);
    expect(isRealLabel('http://www.wikidata.org/.well-known/genid/abc')).toBe(false);
  });
});

describe('groupWikidata', () => {
  const grouped = groupWikidata(wikidata);

  it('ignores hypothetical elements past 118', () => {
    expect(grouped.has(119)).toBe(false);
  });

  it('collects every discoverer once, in order', () => {
    expect(grouped.get(2)?.discoverers).toEqual([
      'Norman Lockyer',
      'Pierre Janssen',
      'William Ramsay',
    ]);
    expect(grouped.get(2)?.namedAfter).toEqual(['Helios']);
  });
});

describe('buildElements', () => {
  const elements = buildElements(
    pubchem as PubChemTable,
    groupWikidata(wikidata),
    longestLived(iaea),
  );
  const byNumber = new Map(elements.map((e) => [e.number, e]));

  it('merges both sources', () => {
    expect(byNumber.get(1)).toMatchObject({
      symbol: 'H',
      name: 'Hydrogen',
      category: 'nonmetal',
      standardState: 'gas',
      discoverers: ['Henry Cavendish'],
    });
  });

  it('keeps unknown values as null, never zero', () => {
    const og = byNumber.get(118);
    expect(og?.meltingPoint).toBeNull();
    expect(og?.standardStateIsPredicted).toBe(true);
  });

  it('records antiquity instead of a year', () => {
    expect(byNumber.get(79)).toMatchObject({ yearDiscovered: null, discoveredInAntiquity: true });
  });
});

describe('longestLived', () => {
  const longest = longestLived(iaea);

  it('gives the longest half-life of an element with no stable isotope', () => {
    expect(longest.get(92)).toEqual({ seconds: 1.4099634525447706e17, mass: 238 });
    expect(longest.get(118)).toEqual({ seconds: 0.00058, mass: 294 });
  });

  it('gives nothing for an element with a stable isotope', () => {
    expect(longest.has(1)).toBe(false);
    expect(longest.has(46)).toBe(false);
    expect(longest.has(79)).toBe(false);
  });

  it('skips the unconfirmed isotopes and half-lives that are only a limit', () => {
    expect(UNCONFIRMED_ISOTOPES.has('107-278')).toBe(true);
    expect(longest.get(107)).toEqual({ seconds: 60, mass: 270 });
    expect(longest.has(81)).toBe(false);
  });

  it('feeds the merged elements, rounded', () => {
    const elements = buildElements(pubchem as PubChemTable, groupWikidata(wikidata), longest);
    expect(elements.find((e) => e.number === 118)).toMatchObject({
      halfLife: 0.00058,
      halfLifeIsotope: 294,
    });
    expect(elements.find((e) => e.number === 79)).toMatchObject({
      halfLife: null,
      halfLifeIsotope: null,
    });
  });
});

describe('committed dataset', () => {
  it('has all 118 elements, valid and in order', () => {
    expect(validateElements(ELEMENTS)).toHaveLength(118);
  });

  it('dates the overridden elements by isolation', () => {
    for (const [number, year] of DISCOVERY_OVERRIDES)
      expect(ELEMENTS[number - 1]).toMatchObject({
        yearDiscovered: year,
        discoveredInAntiquity: false,
      });
  });

  it('gives a half-life to the elements with no stable isotope, and only them', () => {
    const unstable = ELEMENTS.filter((e) => e.halfLife !== null);
    expect(unstable.map((e) => e.number)).toEqual([
      43,
      61,
      ...Array.from({ length: 36 }, (_, i) => 83 + i),
    ]);
    for (const e of ELEMENTS) expect(e.halfLifeIsotope === null).toBe(e.halfLife === null);
    for (const e of unstable)
      expect(UNCONFIRMED_ISOTOPES.has(`${e.number}-${e.halfLifeIsotope}`)).toBe(false);
    expect(ELEMENTS[91]).toMatchObject({ halfLife: 1.41e17, halfLifeIsotope: 238 });
    expect(ELEMENTS[82]).toMatchObject({ halfLifeIsotope: 209 });
    expect(ELEMENTS[117]).toMatchObject({ halfLife: 0.00058, halfLifeIsotope: 294 });
  });

  it('includes gold where expected', () => {
    expect(ELEMENTS[78]).toMatchObject({ symbol: 'Au', group: 11, period: 6, density: 19.282 });
  });
});
