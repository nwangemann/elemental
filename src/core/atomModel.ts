/**
 * The atom overhead (ADR 26): the Atom tab's shells as a turning model. Each shell is a ring
 * tilted its own way, drifting slowly, with its electrons running round it (inner shells
 * faster); a small cluster stands for the nucleus. It is the panel's shell diagram given depth
 * and motion, not a picture of where electrons are. Pure and allocation-free: everything is
 * written into buffers the caller owns.
 */
export interface AtomParams {
  inner: number;
  radius: number;
  maxStep: number;
  nucleus: number;
  electron: number;
  crowd: number;
  orbit: number;
  precess: number;
  appear: number;
  stagger: number;
}

/** Seven shells at most (period 7), and no shell holds more than 32 electrons. */
export const MAX_SHELLS = 7;
/** Every electron of the heaviest element. */
export const MAX_ELECTRONS = 118;
/** Nucleons drawn: enough to read as a cluster, far fewer than a heavy nucleus holds. */
export const MAX_NUCLEONS = 14;

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const GOLDEN = 0.6180339887;
/** A ring's tilt from level, rad: never flat (it would hide edge-on rings behind each other). */
const TILT_MIN = 0.45;
const TILT_MAX = 1.35;

/** Ring radii, innermost first: spread up to `maxStep` apart, squeezed to fit seven in `radius`. */
export function ringRadii(shells: number, p: AtomParams, out: Float32Array): void {
  const step = shells > 1 ? Math.min(p.maxStep, (p.radius - p.inner) / (shells - 1)) : 0;
  for (let i = 0; i < shells; i++) out[i] = p.inner + i * step;
}

/**
 * Ring `i`'s frame at time `t`, written as three unit vectors (9 floats): `u` and `v` span the
 * ring's plane and `n` is its axis. Each ring tilts by its own amount and its axis drifts
 * round the vertical, alternate rings the other way.
 */
export function ringBasis(i: number, t: number, p: AtomParams, out: Float32Array): void {
  const tilt = TILT_MIN + (TILT_MAX - TILT_MIN) * ((i * GOLDEN + 0.3) % 1);
  const turn = i * GOLDEN_ANGLE + t * p.precess * (i % 2 ? -1 : 1);
  const st = Math.sin(tilt);
  const ct = Math.cos(tilt);
  const sp = Math.sin(turn);
  const cp = Math.cos(turn);
  // n is the vertical tipped by `tilt` toward `turn`; u lies level; v = n × u.
  out[0] = -sp;
  out[1] = 0;
  out[2] = cp;
  out[3] = ct * cp;
  out[4] = -st;
  out[5] = ct * sp;
  out[6] = st * cp;
  out[7] = ct;
  out[8] = st * sp;
}

/** How far ring `i` has sprung out at `t` seconds, 0–1 with a small overshoot; inner rings lead. */
export function ringGrow(i: number, t: number, p: AtomParams): number {
  const x = (t - i * p.stagger) / Math.max(p.appear, 1e-3);
  if (x <= 0) return 0;
  // The formed compound's spring (`springEase` in `forming.ts`), written out here so this chunk
  // does not pull Combine's forming code in with it.
  return x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(9 * x) * (1 - x);
}

/** Seconds until every ring of `shells` has sprung out. */
export function appearDuration(shells: number, p: AtomParams): number {
  return p.appear + Math.max(0, shells - 1) * p.stagger;
}

const BASIS = new Float32Array(9);

/**
 * Every electron's place at time `t` (x, y, z from the nucleus), shell by shell: evenly spaced
 * round its ring and running at `orbit` rad/s on the first shell, slower further out, alternate
 * rings the other way. `grow` (one per shell) scales each ring from the centre. Returns the
 * number of electrons written.
 */
export function electronPoints(
  shells: readonly number[],
  radii: Float32Array,
  grow: Float32Array,
  t: number,
  p: AtomParams,
  out: Float32Array,
): number {
  let k = 0;
  for (let i = 0; i < shells.length; i++) {
    const count = shells[i]!;
    const r = radii[i]! * grow[i]!;
    ringBasis(i, t, p, BASIS);
    const run = ((t * p.orbit) / Math.sqrt(i + 1)) * (i % 2 ? -1 : 1) + i;
    for (let j = 0; j < count; j++) {
      const a = run + (j / count) * TAU;
      const c = Math.cos(a) * r;
      const s = Math.sin(a) * r;
      out[k * 3] = BASIS[0]! * c + BASIS[3]! * s;
      out[k * 3 + 1] = BASIS[1]! * c + BASIS[4]! * s;
      out[k * 3 + 2] = BASIS[2]! * c + BASIS[5]! * s;
      k++;
    }
  }
  return k;
}

/** An electron's radius on a ring of `radius` holding `count`: smaller where they crowd. */
export function electronRadius(count: number, radius: number, p: AtomParams): number {
  return Math.min(p.electron, ((TAU * radius) / Math.max(count, 1)) * p.crowd);
}

/** Nucleons drawn for atomic number `z`: one for hydrogen, then two per proton up to the cap. */
export function nucleonCount(z: number): number {
  return z <= 1 ? 1 : Math.min(MAX_NUCLEONS, z * 2);
}

/**
 * Places `count` nucleons in a ball of `p.nucleus` (a spiral over nested spheres, the same every
 * time); a lone one sits at the centre. Even places are protons, odd ones neutrons.
 */
export function nucleonPoints(count: number, p: AtomParams, out: Float32Array): void {
  for (let k = 0; k < count; k++) {
    const r = count === 1 ? 0 : p.nucleus * Math.cbrt((k + 0.5) / count);
    const y = 1 - (2 * (k + 0.5)) / count;
    const level = Math.sqrt(Math.max(0, 1 - y * y));
    out[k * 3] = Math.cos(k * GOLDEN_ANGLE) * level * r;
    out[k * 3 + 1] = y * r;
    out[k * 3 + 2] = Math.sin(k * GOLDEN_ANGLE) * level * r;
  }
}
