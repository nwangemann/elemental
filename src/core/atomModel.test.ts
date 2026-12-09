import { describe, expect, it } from 'vitest';
import { atomOf } from './atom.ts';
import {
  MAX_ELECTRONS,
  MAX_NUCLEONS,
  MAX_SHELLS,
  appearDuration,
  electronPoints,
  electronRadius,
  nucleonCount,
  nucleonPoints,
  ringBasis,
  ringGrow,
  ringRadii,
} from './atomModel.ts';
import { CONFIG_DEFAULTS } from './config.ts';
import { ELEMENTS } from './elements/index.ts';

const P = CONFIG_DEFAULTS.atom;
const dot = (b: Float32Array, i: number, j: number) =>
  b[i * 3]! * b[j * 3]! + b[i * 3 + 1]! * b[j * 3 + 1]! + b[i * 3 + 2]! * b[j * 3 + 2]!;

describe('ringRadii', () => {
  it('spreads a few shells and fits seven inside the radius', () => {
    const out = new Float32Array(MAX_SHELLS);
    ringRadii(2, P, out);
    expect(out[0]).toBeCloseTo(P.inner);
    expect(out[1]).toBeCloseTo(P.inner + P.maxStep);
    ringRadii(7, P, out);
    expect(out[6]).toBeLessThanOrEqual(P.radius + 1e-6);
    for (let i = 1; i < 7; i++) expect(out[i]!).toBeGreaterThan(out[i - 1]!);
  });
});

describe('ringBasis', () => {
  it('gives three unit vectors at right angles, at any time', () => {
    const b = new Float32Array(9);
    for (let i = 0; i < MAX_SHELLS; i++) {
      for (const t of [0, 1.7, 40]) {
        ringBasis(i, t, P, b);
        for (let a = 0; a < 3; a++) {
          expect(dot(b, a, a)).toBeCloseTo(1, 5);
          expect(dot(b, a, (a + 1) % 3)).toBeCloseTo(0, 5);
        }
      }
    }
  });

  it('tilts every ring its own way and never lays one flat', () => {
    const b = new Float32Array(9);
    const axes: number[][] = [];
    for (let i = 0; i < MAX_SHELLS; i++) {
      ringBasis(i, 0, P, b);
      expect(b[7]!).toBeLessThan(0.95);
      axes.push([b[6]!, b[7]!, b[8]!]);
    }
    for (let i = 0; i < axes.length; i++)
      for (let j = i + 1; j < axes.length; j++) {
        const [a, c] = [axes[i]!, axes[j]!];
        expect(Math.abs(a[0]! * c[0]! + a[1]! * c[1]! + a[2]! * c[2]!)).toBeLessThan(0.98);
      }
  });
});

describe('electronPoints', () => {
  const radii = new Float32Array(MAX_SHELLS);
  const grow = new Float32Array(MAX_SHELLS).fill(1);
  const out = new Float32Array(MAX_ELECTRONS * 3);

  it('puts every electron of every element on its ring', () => {
    for (const e of ELEMENTS) {
      const shells = atomOf(e.electronConfiguration).shells.map((s) => s.electrons);
      ringRadii(shells.length, P, radii);
      expect(electronPoints(shells, radii, grow, 3.3, P, out)).toBe(e.number);
      let k = 0;
      shells.forEach((count, i) => {
        for (let j = 0; j < count; j++, k++)
          expect(Math.hypot(out[k * 3]!, out[k * 3 + 1]!, out[k * 3 + 2]!)).toBeCloseTo(radii[i]!);
      });
    }
  });

  it('moves the electrons with time and scales a ring by its growth', () => {
    ringRadii(1, P, radii);
    electronPoints([2], radii, grow, 0, P, out);
    const x0 = out[0]!;
    electronPoints([2], radii, grow, 0.5, P, out);
    expect(out[0]).not.toBeCloseTo(x0);
    // Two electrons sit opposite each other.
    expect(out[0]! + out[3]!).toBeCloseTo(0);
    electronPoints([2], radii, new Float32Array(MAX_SHELLS).fill(0.5), 0.5, P, out);
    expect(Math.hypot(out[0]!, out[1]!, out[2]!)).toBeCloseTo(P.inner / 2);
  });
});

describe('electronRadius', () => {
  it('shrinks electrons on a crowded ring and never grows them', () => {
    expect(electronRadius(2, P.radius, P)).toBe(P.electron);
    const crowded = electronRadius(32, P.inner, P);
    expect(crowded).toBeLessThan(P.electron);
    // Neighbours do not touch.
    expect(crowded * 2).toBeLessThan((Math.PI * 2 * P.inner) / 32);
  });
});

describe('ringGrow', () => {
  it('starts at nothing, inner rings first, and ends in place', () => {
    expect(ringGrow(0, 0, P)).toBe(0);
    expect(ringGrow(3, P.stagger * 2, P)).toBe(0);
    expect(ringGrow(0, P.appear / 2, P)).toBeGreaterThan(ringGrow(3, P.appear / 2, P));
    expect(ringGrow(6, appearDuration(7, P), P)).toBe(1);
  });
});

describe('the nucleus', () => {
  it('is one nucleon for hydrogen and a capped cluster after', () => {
    expect(nucleonCount(1)).toBe(1);
    expect(nucleonCount(2)).toBe(4);
    expect(nucleonCount(118)).toBe(MAX_NUCLEONS);
  });

  it('keeps the cluster inside its radius, a lone nucleon at the centre', () => {
    const out = new Float32Array(MAX_NUCLEONS * 3);
    nucleonPoints(1, P, out);
    expect(Math.hypot(out[0]!, out[1]!, out[2]!)).toBe(0);
    nucleonPoints(MAX_NUCLEONS, P, out);
    for (let k = 0; k < MAX_NUCLEONS; k++)
      expect(Math.hypot(out[k * 3]!, out[k * 3 + 1]!, out[k * 3 + 2]!)).toBeLessThanOrEqual(
        P.nucleus + 1e-6,
      );
  });
});
