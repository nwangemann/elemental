import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './elements/categories.ts';
import {
  CATEGORY_COLORS,
  LABEL_COLOR,
  LABEL_LIGHT,
  PANEL_COLOR,
  PANEL_MUTED,
  PANEL_TEXT,
  contrastRatio,
} from './palette.ts';
import { ELEMENTS } from './elements/index.ts';
import { HEROES, THEMES, accentTokens, surfaceAt, themeFor, themeOf } from './themes.ts';

const HEX = /^#[0-9a-f]{6}$/;

const heroes = Object.values(HEROES).filter((t) => t !== undefined);

describe('THEMES', () => {
  it('has a theme for every family, built on the family colour', () => {
    expect(Object.keys(THEMES).toSorted()).toEqual(CATEGORIES.toSorted());
    for (const category of CATEGORIES) {
      expect(themeOf(category).color).toBe(CATEGORY_COLORS[category]);
      expect(themeOf(category).wake).toBe(CATEGORY_COLORS[category]);
    }
  });

  it('keeps every surface value in range', () => {
    for (const { awake, accent, accentInk } of [...Object.values(THEMES), ...heroes]) {
      for (const v of [awake.roughness, awake.metalness, awake.pulse]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      expect(awake.glow).toBeGreaterThanOrEqual(0);
      expect(awake.glow).toBeLessThanOrEqual(2);
      for (const c of [awake.glowColor, accent, accentInk]) expect(c).toMatch(HEX);
    }
  });
});

describe('accentTokens', () => {
  it('comes from the theme', () => {
    for (const category of CATEGORIES) {
      expect(accentTokens(category)).toEqual({
        accent: THEMES[category].accent,
        accentInk: THEMES[category].accentInk,
      });
    }
  });

  it('gives every woken tile the label ink that reads on it (WCAG AA, 4.5:1)', () => {
    for (const { wake, lightLabel } of [...Object.values(THEMES), ...heroes]) {
      const dark = contrastRatio(wake, LABEL_COLOR);
      const light = contrastRatio(wake, LABEL_LIGHT);
      expect(lightLabel === true, wake).toBe(light > dark);
      expect(Math.max(dark, light), wake).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps accent text and panel text readable on the panel (WCAG AA, 4.5:1)', () => {
    expect(contrastRatio(PANEL_TEXT, PANEL_COLOR)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(PANEL_MUTED, PANEL_COLOR)).toBeGreaterThanOrEqual(4.5);
    for (const category of CATEGORIES) {
      const { accent, accentInk } = accentTokens(category);
      expect(contrastRatio(accent, PANEL_COLOR)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, accentInk)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('HEROES', () => {
  const bySymbol = new Map(ELEMENTS.map((e) => [e.symbol, e]));

  it('holds fifteen heroes, each in its own colour', () => {
    expect(Object.keys(HEROES).toSorted()).toEqual([
      'Ag',
      'Au',
      'C',
      'Cl',
      'Cu',
      'Fe',
      'H',
      'He',
      'Hg',
      'Na',
      'Ne',
      'O',
      'Pt',
      'Si',
      'U',
    ]);
    expect(new Set(heroes.map((h) => h.wake)).size).toBe(heroes.length);
  });

  it('names real elements, which keep their family colour at rest and wake into their own', () => {
    for (const [symbol, hero] of Object.entries(HEROES)) {
      const element = bySymbol.get(symbol);
      expect(element, symbol).toBeDefined();
      expect(hero!.color).toBe(CATEGORY_COLORS[element!.category]);
      expect(hero!.wake).toMatch(HEX);
      expect(hero!.wake).not.toBe(hero!.color);
      expect(hero!.particles.color).toMatch(HEX);
      expect(themeFor(element!)).toBe(hero);
    }
  });

  it('leaves every other element with its family theme itself', () => {
    for (const element of ELEMENTS) {
      if (!(element.symbol in HEROES)) expect(themeFor(element)).toBe(THEMES[element.category]);
    }
  });

  it('keeps a hero accent readable on the panel and under its ink (WCAG AA, 4.5:1)', () => {
    for (const { accent, accentInk } of heroes) {
      expect(contrastRatio(accent, PANEL_COLOR)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(accent, accentInk)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('gives a hero particles within the range the families use', () => {
    const presets = Object.values(THEMES).map((t) => t.particles);
    const most = (key: 'burst' | 'rate' | 'speed' | 'life' | 'size') =>
      Math.max(...presets.map((p) => p[key]));
    for (const { particles } of heroes) {
      for (const key of ['burst', 'rate', 'speed', 'life', 'size'] as const) {
        expect(particles[key]).toBeGreaterThan(0);
        expect(particles[key]).toBeLessThanOrEqual(most(key));
      }
    }
  });
});

describe('surfaceAt', () => {
  const awake = { roughness: 0.2, metalness: 1, glow: 0.8, glowColor: '#ffffff', pulse: 0.5 };
  const base = { roughness: 0.6, metalness: 0 };
  const out = new Float32Array(8);

  it('sits part way toward the family at rest, without glow', () => {
    surfaceAt(awake, base, 0.25, 0, out);
    expect(out[0]).toBeCloseTo(0.5);
    expect(out[1]).toBeCloseTo(0.25);
    expect(out[2]).toBe(0);
    expect(out[3]).toBe(0);
  });

  it('reaches the awake surface at full activation', () => {
    surfaceAt(awake, base, 0.25, 1, out, 4);
    expect([...out.subarray(4)].map((v) => +v.toFixed(5))).toEqual([0.2, 1, 0.8, 0.5]);
  });

  it('blends monotonically in between', () => {
    surfaceAt(awake, base, 0.25, 0.5, out);
    expect(out[0]).toBeLessThan(0.5);
    expect(out[0]).toBeGreaterThan(0.2);
    expect(out[2]).toBeCloseTo(0.4);
  });
});
