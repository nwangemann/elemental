// Family particles (ADR 24): one fixed pool of particles that all move the same way, by the
// numbers of the preset they were emitted with. Pure state and maths in flat arrays, so a frame
// allocates nothing; `scene/Particles.tsx` draws the live ones as one instanced mesh.
import type { Rgb } from './palette.ts';

/**
 * How one family's tile gives off particles. Lengths are world units (a tile is about one unit
 * wide), times are seconds.
 */
export interface ParticlePreset {
  /** How many leave at once when the tile wakes, and how many a second while the figure stays. */
  burst: number;
  rate: number;
  /** Launch speed, and how much of it goes sideways: 0 straight up, 1 anywhere above the tile. */
  speed: number;
  spread: number;
  /** Vertical pull, units/s²: below zero they fall back (sparks, dust), above they rise (vapour). */
  pull: number;
  /** How long one lives at most, and its radius at full size. */
  life: number;
  size: number;
  /** `#rrggbb` (sRGB). */
  color: string;
}

export interface ParticlePool {
  /** How many are alive: they occupy the first `count` slots of every array. */
  count: number;
  readonly capacity: number;
  /** xyz per particle. */
  readonly position: Float32Array;
  readonly velocity: Float32Array;
  /** Linear rgb per particle. */
  readonly color: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly size: Float32Array;
  readonly pull: Float32Array;
}

export function createParticlePool(capacity: number): ParticlePool {
  const n = Math.max(0, Math.floor(capacity));
  const floats = (per: number) => new Float32Array(n * per);
  return {
    count: 0,
    capacity: n,
    position: floats(3),
    velocity: floats(3),
    color: floats(3),
    age: floats(1),
    life: floats(1),
    size: floats(1),
    pull: floats(1),
  };
}

/** A small seeded generator (mulberry32) returning 0–1, so tests and frame sheets repeat. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Emits up to `count` particles of `preset` from a square of half-width `reach` centred on
 * (x, y, z), a tile's top. A full pool drops the rest, so a burst never grows the pool or
 * replaces a particle mid-flight. Returns how many were emitted.
 */
export function emitParticles(
  pool: ParticlePool,
  preset: ParticlePreset,
  rgb: Rgb,
  x: number,
  y: number,
  z: number,
  reach: number,
  count: number,
  random: () => number,
): number {
  const n = Math.min(Math.floor(count), pool.capacity - pool.count);
  for (let k = 0; k < n; k++) {
    const i = pool.count++;
    const turn = random() * Math.PI * 2;
    const sideways = preset.speed * preset.spread * random();
    pool.position[i * 3] = x + (random() * 2 - 1) * reach;
    pool.position[i * 3 + 1] = y;
    pool.position[i * 3 + 2] = z + (random() * 2 - 1) * reach;
    pool.velocity[i * 3] = Math.cos(turn) * sideways;
    pool.velocity[i * 3 + 1] = preset.speed * (1 - preset.spread * random());
    pool.velocity[i * 3 + 2] = Math.sin(turn) * sideways;
    pool.color[i * 3] = rgb.r;
    pool.color[i * 3 + 1] = rgb.g;
    pool.color[i * 3 + 2] = rgb.b;
    pool.age[i] = 0;
    pool.life[i] = preset.life * (0.6 + 0.4 * random());
    pool.size[i] = preset.size * (0.7 + 0.3 * random());
    pool.pull[i] = preset.pull;
  }
  return Math.max(0, n);
}

function moveSlot(pool: ParticlePool, from: number, to: number): void {
  for (const a of [pool.position, pool.velocity, pool.color])
    a.copyWithin(to * 3, from * 3, from * 3 + 3);
  for (const a of [pool.age, pool.life, pool.size, pool.pull]) a[to] = a[from]!;
}

/**
 * Advances every live particle by `dt` seconds and removes the ones whose life is over (the last
 * live particle takes a dead one's slot, so the live ones stay packed). Returns how many live.
 */
export function stepParticles(pool: ParticlePool, dt: number): number {
  for (let i = pool.count - 1; i >= 0; i--) {
    pool.age[i]! += dt;
    if (pool.age[i]! >= pool.life[i]!) {
      pool.count--;
      if (i < pool.count) moveSlot(pool, pool.count, i);
      continue;
    }
    pool.velocity[i * 3 + 1]! += pool.pull[i]! * dt;
    for (let k = 0; k < 3; k++) pool.position[i * 3 + k]! += pool.velocity[i * 3 + k]! * dt;
  }
  return pool.count;
}

/** Share of its life a particle spends growing in; it shrinks for the rest. */
const GROW = 0.15;

/**
 * A particle's size as a share of its full size, by how far through its life it is: it pops in
 * quickly and shrinks away, which is how it fades (nothing is transparent).
 */
export function particleScale(age: number, life: number): number {
  const t = life > 0 ? age / life : 1;
  if (t <= 0 || t >= 1) return 0;
  return t < GROW ? t / GROW : 1 - ((t - GROW) / (1 - GROW)) ** 2;
}

/**
 * The standing trickle: adds `rate × dt` particles to what is owed and returns the whole ones
 * due now, keeping the fraction for later frames.
 */
export function dueParticles(owed: { value: number }, rate: number, dt: number): number {
  owed.value += rate * dt;
  const due = Math.floor(owed.value);
  owed.value -= due;
  return due;
}
