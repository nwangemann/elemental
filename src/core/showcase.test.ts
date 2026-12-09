import { describe, expect, it } from 'vitest';
import { createActivation, stepActivation } from './activation.ts';
import { ELEMENTS } from './elements/index.ts';
import { TILES } from './layout.ts';
import {
  createShowcase,
  placeShowcase,
  SHOWCASE_FLOOR,
  showcasePhase,
  showcaseValue,
} from './showcase.ts';
import { HEROES, themeFor, THEMES, type Showcase } from './themes.ts';

const LIQUID: Showcase = {
  dome: 0,
  facets: 0,
  liquid: 1,
  coat: 1,
  coatRoughness: 0,
  iridescence: 0,
  film: 400,
};

describe('placeShowcase', () => {
  it('is nowhere while no tile is more than half awake', () => {
    const s = createShowcase();
    placeShowcase(s, new Float32Array([0, 0.5, 0.2]));
    expect(s).toEqual({ tile: -1, strength: 0 });
  });

  it('sits on the tile above one half, from 0 there to 1 fully awake', () => {
    const s = createShowcase();
    placeShowcase(s, new Float32Array([0, 0.75, 0.25]));
    expect(s.tile).toBe(1);
    expect(s.strength).toBeCloseTo(0.5);
    placeShowcase(s, new Float32Array([0, 0, 1]));
    expect(s).toEqual({ tile: 2, strength: 1 });
    placeShowcase(s, new Float32Array([0, 0.501, 0]));
    expect(s.strength).toBeLessThan(1e-4);
  });

  it('changes tile only at strength 0, however the figure wanders', () => {
    const a = createActivation();
    const s = createShowcase();
    // A seeded walk that turns back and forth between neighbours part way through each fade.
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let at = 0;
    let last = -1;
    let lastStrength = 0;
    let moves = 0;
    for (let step = 0; step < 4000; step++) {
      if (random() < 0.15)
        at = Math.max(0, Math.min(TILES.length - 1, at + (random() < 0.5 ? 1 : -1)));
      const tile = TILES[at]!;
      stepActivation(a, tile.x, tile.z, 0.013, 0.25, random() < 0.05 ? 0 : tile.number);
      let above = 0;
      for (const level of a.levels) if (level > 0.5) above++;
      expect(above).toBeLessThanOrEqual(1);
      placeShowcase(s, a.levels);
      if (s.tile !== last && s.tile !== -1 && last !== -1) {
        moves++;
        expect(lastStrength).toBeLessThan(0.05);
        expect(s.strength).toBeLessThan(0.05);
      }
      if (s.tile !== -1) last = s.tile;
      lastStrength = s.strength;
    }
    expect(moves).toBeGreaterThan(20);
  });
});

describe('showcase values', () => {
  it('never reach zero, so the material keeps one shader program', () => {
    expect(showcaseValue(0, 1)).toBe(SHOWCASE_FLOOR);
    expect(showcaseValue(1, 0)).toBe(SHOWCASE_FLOOR);
    expect(showcaseValue(0.8, 0.5)).toBeCloseTo(0.4);
  });

  it('a liquid showcase melts a solid top, and leaves a melted or boiled tile alone', () => {
    expect(showcasePhase(0, LIQUID, 1)).toBe(1);
    expect(showcasePhase(0, LIQUID, 0.5)).toBe(0.5);
    expect(showcasePhase(0, { ...LIQUID, liquid: 0 }, 1)).toBe(0);
    expect(showcasePhase(1.6, LIQUID, 1)).toBe(1.6);
    expect(showcasePhase(2, LIQUID, 1)).toBe(2);
  });
});

const of = (symbol: string) => themeFor(ELEMENTS.find((e) => e.symbol === symbol)!).showcase;

describe('showcase entries', () => {
  const entries = [...Object.entries(THEMES), ...Object.entries(HEROES)].flatMap(([name, theme]) =>
    theme?.showcase ? [[name, theme.showcase] as const] : [],
  );

  it('are in range', () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [name, show] of entries) {
      for (const key of [
        'dome',
        'facets',
        'liquid',
        'coat',
        'coatRoughness',
        'iridescence',
      ] as const) {
        expect(show[key], `${name} ${key}`).toBeGreaterThanOrEqual(0);
        expect(show[key], `${name} ${key}`).toBeLessThanOrEqual(1);
      }
      if (show.iridescence > 0) {
        expect(show.film, `${name} film`).toBeGreaterThanOrEqual(100);
        expect(show.film, `${name} film`).toBeLessThanOrEqual(1200);
      }
      expect(
        show.dome + show.facets + show.liquid + show.coat + show.iridescence,
        `${name} shows something`,
      ).toBeGreaterThan(0);
    }
  });

  it('reach the elements through themeFor: gold has one, iron does not', () => {
    expect(of('Au')?.dome).toBeGreaterThan(0);
    expect(of('Hg')?.liquid).toBeGreaterThan(0);
    expect(of('Ce')?.iridescence).toBeGreaterThan(0);
    expect(of('Fe')).toBeUndefined();
  });
});
