import { describe, expect, it } from 'vitest';
import { GROUND } from './boundary.ts';
import { CONFIG_DEFAULTS } from './config.ts';
import { createController } from './controller.ts';
import { createLeap, LEAP_MIN, leapLength, startLeap, stepLeap } from './leap.ts';
import { airLift, createLedge, LEDGE_HOP, LEDGE_STAND, standingOn, stepLedge } from './ledge.ts';

const P = CONFIG_DEFAULTS.character;
const DT = 1 / 60;

/** Runs a leap from (0, 0) at height `from` to tile 7 at (`x`, `z`), whose top is at `top`. */
function fly(x: number, z: number, from = 0.18, top = 0.18) {
  const c = createController(0, 0);
  c.vx = 2;
  const ledge = createLedge(from, 1);
  const leap = createLeap();
  expect(startLeap(leap, c, ledge, 7, x, z, P)).toBe(true);
  const path: { u: number; x: number; z: number; y: number }[] = [];
  for (let t = 0; t < 3 && leap.tile !== GROUND; t += DT) {
    const tile = leap.tile;
    const u = stepLeap(leap, c, ledge, DT, P);
    stepLedge(ledge, tile, top, DT, P);
    path.push({ u, x: c.x, z: c.z, y: ledge.y });
  }
  return { c, ledge, leap, path };
}

describe('leap', () => {
  it('lasts longer the further it goes, up to a cap', () => {
    expect(leapLength(0, P)).toBe(P.leapDuration);
    expect(leapLength(5, P)).toBeGreaterThan(leapLength(1, P));
    expect(leapLength(1000, P)).toBe(P.leapMax);
  });

  it('does not start when the body is already on the spot', () => {
    const c = createController(1, 1);
    const ledge = createLedge(0.18, 3);
    const leap = createLeap();
    expect(startLeap(leap, c, ledge, 3, 1 + LEAP_MIN / 2, 1, P)).toBe(false);
    expect(leap.tile).toBe(GROUND);
    expect(ledge.mode).toBe(LEDGE_STAND);
    expect(stepLeap(leap, c, ledge, DT, P)).toBe(-1);
  });

  it('stops the walk and takes off with the arms all the way up', () => {
    const c = createController(0, 0);
    c.vx = 2;
    const ledge = createLedge(0.18, 1);
    startLeap(createLeap(), c, ledge, 7, 6, 0, P);
    expect(c.vx).toBe(0);
    expect(ledge.mode).toBe(LEDGE_HOP);
    expect(standingOn(ledge)).toBe(GROUND);
    expect(airLift(ledge, P)).toBe(1);
  });

  it('travels in one arc and lands on the centre of the tile, standing', () => {
    const { c, ledge, leap, path } = fly(6, -3);
    expect(leap.tile).toBe(GROUND);
    expect(c.x).toBeCloseTo(6, 10);
    expect(c.z).toBeCloseTo(-3, 10);
    expect(ledge.mode).toBe(LEDGE_STAND);
    expect(standingOn(ledge)).toBe(7);
    expect(ledge.y).toBe(0.18);
    expect(ledge.squash).toBeGreaterThan(0);
    expect(path.length * DT).toBeCloseTo(leapLength(Math.hypot(6, 3), P), 1);
    // Always forward, and well clear of the tiles mid-way.
    for (let i = 1; i < path.length; i++) expect(path[i]!.u).toBeGreaterThan(path[i - 1]!.u);
    expect(Math.max(...path.map((s) => s.y))).toBeGreaterThan(0.18 + P.leapHeight);
  });

  it('lands on a tile far above or below where it left', () => {
    expect(fly(4, 0, 0.18, 1.4).ledge.y).toBe(1.4);
    expect(fly(4, 0, 1.4, 0.18).ledge.y).toBe(0.18);
  });

  it('turns to face the way it is going', () => {
    const { c } = fly(-8, 0);
    expect(c.heading).toBeCloseTo(-Math.PI / 2, 2);
  });

  it('ends when the hop is taken away from it', () => {
    const c = createController(0, 0);
    const ledge = createLedge(0.18, 1);
    const leap = createLeap();
    startLeap(leap, c, ledge, 7, 6, 0, P);
    stepLeap(leap, c, ledge, DT, P);
    ledge.mode = LEDGE_STAND;
    expect(stepLeap(leap, c, ledge, DT, P)).toBe(-1);
    expect(leap.tile).toBe(GROUND);
  });
});
