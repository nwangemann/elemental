import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './elements/categories.ts';
import {
  createParticlePool,
  dueParticles,
  emitParticles,
  particleScale,
  seededRandom,
  stepParticles,
  type ParticlePreset,
} from './particles.ts';
import { THEMES } from './themes.ts';

const SPARK: ParticlePreset = {
  burst: 10,
  rate: 4,
  speed: 2,
  spread: 0.5,
  pull: -4,
  life: 1,
  size: 0.02,
  color: '#ffffff',
};
const WHITE = { r: 1, g: 1, b: 1 };
const emit = (pool: ReturnType<typeof createParticlePool>, count: number, seed = 1) =>
  emitParticles(pool, SPARK, WHITE, 3, 0.5, -2, 0.4, count, seededRandom(seed));

describe('seededRandom', () => {
  it('repeats for a seed and stays in 0–1', () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(seededRandom(8)()).not.toBe(seededRandom(7)());
  });
});

describe('emitParticles', () => {
  it('starts particles on the tile top, inside its reach, moving up', () => {
    const pool = createParticlePool(32);
    expect(emit(pool, 10)).toBe(10);
    expect(pool.count).toBe(10);
    for (let i = 0; i < 10; i++) {
      expect(Math.abs(pool.position[i * 3]! - 3)).toBeLessThanOrEqual(0.4);
      expect(pool.position[i * 3 + 1]).toBe(0.5);
      expect(Math.abs(pool.position[i * 3 + 2]! + 2)).toBeLessThanOrEqual(0.4);
      expect(pool.velocity[i * 3 + 1]).toBeGreaterThan(0);
      expect(Math.hypot(pool.velocity[i * 3]!, pool.velocity[i * 3 + 2]!)).toBeLessThanOrEqual(1);
      expect(pool.life[i]).toBeGreaterThan(0.59);
      expect(pool.life[i]).toBeLessThanOrEqual(1);
      expect(pool.size[i]).toBeLessThanOrEqual(0.02);
    }
  });

  it('drops what a full pool cannot hold instead of growing', () => {
    const pool = createParticlePool(8);
    expect(emit(pool, 6)).toBe(6);
    expect(emit(pool, 6)).toBe(2);
    expect(emit(pool, 6)).toBe(0);
    expect(pool.count).toBe(8);
    expect(pool.position.length).toBe(24);
    expect(emitParticles(createParticlePool(0), SPARK, WHITE, 0, 0, 0, 0, 5, Math.random)).toBe(0);
  });

  it('is the same burst for the same seed', () => {
    const a = createParticlePool(16);
    const b = createParticlePool(16);
    emit(a, 12, 42);
    emit(b, 12, 42);
    expect([...a.position]).toEqual([...b.position]);
    expect([...a.velocity]).toEqual([...b.velocity]);
  });
});

describe('stepParticles', () => {
  it('moves particles, pulls them and ends every life', () => {
    const pool = createParticlePool(16);
    emit(pool, 12);
    const y0 = pool.position[1]!;
    const vy0 = pool.velocity[1]!;
    expect(stepParticles(pool, 0.1)).toBe(12);
    expect(pool.velocity[1]).toBeCloseTo(vy0 - 0.4);
    expect(pool.position[1]).toBeCloseTo(y0 + (vy0 - 0.4) * 0.1);
    let alive = 12;
    for (let t = 0; t < 12; t++) {
      const next = stepParticles(pool, 0.1);
      expect(next).toBeLessThanOrEqual(alive);
      alive = next;
    }
    expect(alive).toBe(0);
  });

  it('keeps the survivors packed and intact when others die', () => {
    const pool = createParticlePool(4);
    emit(pool, 4);
    pool.life.set([0.05, 10, 0.05, 10]);
    pool.size.set([1, 2, 3, 4]);
    expect(stepParticles(pool, 0.1)).toBe(2);
    expect(Array.from(pool.size.subarray(0, 2)).toSorted()).toEqual([2, 4]);
    expect(Array.from(pool.life.subarray(0, 2))).toEqual([10, 10]);
  });
});

describe('particleScale', () => {
  it('pops in, is full early and shrinks to nothing', () => {
    expect(particleScale(0, 1)).toBe(0);
    expect(particleScale(0.075, 1)).toBeCloseTo(0.5);
    expect(particleScale(0.15, 1)).toBeCloseTo(1);
    expect(particleScale(0.6, 1)).toBeLessThan(particleScale(0.3, 1));
    expect(particleScale(1, 1)).toBe(0);
    expect(particleScale(2, 1)).toBe(0);
    expect(particleScale(0.5, 0)).toBe(0);
  });
});

describe('dueParticles', () => {
  it('pays out whole particles at the rate and keeps the fraction', () => {
    const owed = { value: 0 };
    let total = 0;
    for (let i = 0; i < 60; i++) total += dueParticles(owed, 2.5, 1 / 60);
    expect(total).toBe(2);
    expect(owed.value).toBeCloseTo(0.5);
    expect(dueParticles(owed, 0, 1)).toBe(0);
  });
});

describe('family presets', () => {
  it('gives every family particles whose numbers are in range', () => {
    for (const category of CATEGORIES) {
      const p = THEMES[category].particles;
      expect(p.burst, category).toBeGreaterThan(0);
      expect(p.burst, category).toBeLessThanOrEqual(24);
      expect(p.rate, category).toBeGreaterThan(0);
      expect(p.speed, category).toBeGreaterThan(0);
      expect(p.spread, category).toBeGreaterThanOrEqual(0);
      expect(p.spread, category).toBeLessThanOrEqual(1);
      expect(p.life, category).toBeGreaterThan(0.2);
      expect(p.life, category).toBeLessThanOrEqual(3);
      expect(p.size, category).toBeGreaterThan(0.005);
      expect(p.size, category).toBeLessThanOrEqual(0.08);
      expect(p.color, category).toMatch(/^#[0-9a-f]{6}$/);
      // A family's standing trickle and one burst fit the default pool with room for a neighbour's.
      expect(p.burst + p.rate * p.life, category).toBeLessThan(48);
    }
  });

  it('keeps a burst over its own tile: nothing lands more than a tile away', () => {
    for (const category of CATEGORIES) {
      const preset = THEMES[category].particles;
      const pool = createParticlePool(64);
      emitParticles(pool, preset, WHITE, 0, 0, 0, 0.4, 24, seededRandom(3));
      for (let t = 0; t < 200 && stepParticles(pool, 1 / 60) > 0; t++)
        for (let i = 0; i < pool.count; i++) {
          expect(Math.abs(pool.position[i * 3]!), category).toBeLessThan(1.5);
          expect(Math.abs(pool.position[i * 3 + 2]!), category).toBeLessThan(1.5);
          expect(pool.position[i * 3 + 1]!, category).toBeLessThan(2);
        }
      expect(pool.count, category).toBe(0);
    }
  });
});
