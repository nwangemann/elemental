import { describe, expect, it } from 'vitest';
import { GROUND } from './boundary.ts';
import { BOUNDARY, outerBounds, surfaceAt } from './boundary.ts';
import {
  blockCliffs,
  cliffAt,
  createClimb,
  holdClimb,
  holdOnHop,
  pickSurface,
  startClimb,
  type SurfaceHeight,
  type SurfaceHit,
} from './climb.ts';
import { CONFIG_DEFAULTS } from './config.ts';
import { createController, stepController } from './controller.ts';
import { PITCH, TILES } from './layout.ts';
import {
  createLedge,
  LEDGE_CLIMB,
  LEDGE_FALL,
  LEDGE_HOP,
  LEDGE_STAND,
  stepLedge,
} from './ledge.ts';

const tile = (n: number) => TILES[n - 1]!;
const LIMIT = 0.45;
const PROBE = 0.1;
const REST = 0.18;
/** Every tile at rest except Be (4), a tall column. */
const heights =
  (tall = 4, h = 1.2) =>
  (n: number) =>
    n === GROUND ? 0 : n === tall ? h : REST;

describe('cliffAt', () => {
  it('names the tile only where the surface rises more than the limit', () => {
    const be = tile(4);
    expect(cliffAt(be.x, be.z, REST, LIMIT, heights())).toBe(4);
    expect(cliffAt(be.x, be.z, 1, LIMIT, heights())).toBe(GROUND);
    expect(cliffAt(tile(3).x, tile(3).z, REST, LIMIT, heights())).toBe(GROUND);
    // The ground is never a cliff, whatever is around.
    expect(cliffAt(tile(1).x - 2, tile(1).z, REST, LIMIT, heights())).toBe(GROUND);
  });
});

describe('blockCliffs', () => {
  it('stops a walk from Li into tall Be at its face, and drops the velocity', () => {
    const li = tile(3);
    const s = createController(li.x, li.z);
    s.vx = 2;
    let x = li.x;
    for (let i = 0; i < 60; i++) {
      const fromX = s.x;
      s.x += 2 / 60;
      blockCliffs(s, fromX, s.z, REST, LIMIT, PROBE, heights());
      x = s.x;
    }
    expect(s.vx).toBe(0);
    // Stopped short of the Be tile's support, about a body radius from its face.
    expect(x).toBeLessThan(tile(4).x - 0.5);
    expect(x).toBeGreaterThan(li.x + 0.3);
  });

  it('slides along a cliff face: the blocked axis stops, the other keeps moving', () => {
    const li = tile(3);
    const s = createController(tile(4).x - 0.5 - 0.2, li.z);
    const fromX = s.x;
    const fromZ = s.z;
    s.x += 0.05;
    s.z += 0.05;
    s.vx = 1;
    s.vz = 1;
    expect(blockCliffs(s, fromX, fromZ, REST, LIMIT, PROBE, heights())).toBe(true);
    expect(s.x).toBe(fromX);
    expect(s.z).toBeCloseTo(fromZ + 0.05);
    expect(s.vz).toBe(1);
  });

  it('lets a step up within the limit and any step down through', () => {
    const li = tile(3);
    const s = createController(li.x, li.z);
    s.x += PITCH;
    expect(blockCliffs(s, li.x, li.z, REST, LIMIT, PROBE, heights(4, REST + 0.3))).toBe(false);
    const t = createController(tile(4).x, tile(4).z);
    t.x -= PITCH;
    expect(blockCliffs(t, tile(4).x, tile(4).z, 1.2, LIMIT, PROBE, heights())).toBe(false);
  });

  it('records which cliff stopped each axis', () => {
    const be = tile(4);
    const fromZ = be.z - PITCH;
    const hit = createClimb();
    const s = createController(be.x, fromZ);
    s.z += 0.7;
    expect(blockCliffs(s, be.x, fromZ, 0, LIMIT, PROBE, heights(4, 1.38), hit)).toBe(true);
    expect(s.z).toBe(fromZ);
    expect(hit.hitZ).toBe(4);
    expect(hit.hitX).toBe(GROUND);
    s.x += 0.01;
    expect(blockCliffs(s, be.x, fromZ, 0, LIMIT, PROBE, heights(4, 1.38), hit)).toBe(false);
    expect(hit.hitZ).toBe(GROUND);
  });
});

describe('pickSurface', () => {
  const hit: SurfaceHit = { x: 0, y: 0, z: 0 };

  it('hits a resting tile top from straight above', () => {
    const c = tile(26);
    expect(pickSurface(c.x, 10, c.z, 0, -1, 0, heights(), hit)).toBe(true);
    expect(hit.y).toBeCloseTo(REST);
    expect(hit.x).toBeCloseTo(c.x);
  });

  it('hits the side of a tall tile in front of the point the ray aims at', () => {
    // A ray sloping down along +x toward the ground in the notch just past tall Be (4).
    const be = tile(4);
    const ox = be.x - 3;
    const oy = 2;
    const dx = be.x + 1.5 - ox;
    const dy = -oy;
    const len = Math.hypot(dx, dy);
    expect(pickSurface(ox, oy, be.z, dx / len, dy / len, 0, heights(), hit)).toBe(true);
    expect(hit.x).toBeCloseTo(be.x - 0.5);
    expect(hit.y).toBeGreaterThan(REST);
    expect(hit.y).toBeLessThan(1.2);
  });

  it('falls back to the ground off the table, and misses a ray going up', () => {
    const h = tile(1);
    expect(pickSurface(h.x - 3, 5, h.z, 0, -1, 0, heights(), hit)).toBe(true);
    expect(hit.y).toBeCloseTo(0);
    expect(pickSurface(h.x, 5, h.z, 0, 1, 0, heights(), hit)).toBe(false);
  });
});

/** A climb state as `blockCliffs` leaves it after hitting these cliffs. */
const hitting = (hitX: number, hitZ: number) => ({ ...createClimb(), hitX, hitZ });

describe('startClimb and holdClimb', () => {
  it('climbs a cliff the move faces within 60°, and slides along it otherwise', () => {
    const c = hitting(4, GROUND);
    expect(startClimb(c, 0.4, 0.9)).toBe(false);
    expect(c.tile).toBe(GROUND);
    expect(startClimb(c, -0.6, 0.6)).toBe(true);
    expect(c).toMatchObject({ tile: 4, nx: -1, nz: 0 });
    expect(startClimb(hitting(GROUND, GROUND), 1, 0)).toBe(false);
    expect(startClimb(hitting(4, GROUND), 0, 0)).toBe(false);
  });

  it('in an inside corner takes the cliff the move faces more', () => {
    const c = hitting(4, 12);
    expect(startClimb(c, 0.5, -0.8)).toBe(true);
    expect(c).toMatchObject({ tile: 12, nx: 0, nz: -1 });
    expect(startClimb(c, 0.8, -0.5)).toBe(true);
    expect(c).toMatchObject({ tile: 4, nx: 1, nz: 0 });
  });

  it('holds while the move faces the wall, turning it square to the face', () => {
    const c = hitting(4, GROUND);
    startClimb(c, 1, 0);
    const move = { x: 0.6, z: 0.3 };
    expect(holdClimb(c, move, true)).toBe(true);
    expect(move.x).toBeCloseTo(Math.hypot(0.6, 0.3));
    expect(move.z).toBeCloseTo(0);
  });

  it('ends when the move lets go, turns away, or the body has left the wall', () => {
    for (const [x, z, onWall] of [
      [0, 0, true],
      [-1, 0, true],
      [0.3, 0.9, true],
      [1, 0, false],
    ] as const) {
      const c = hitting(4, GROUND);
      startClimb(c, 1, 0);
      const move = { x, z };
      expect(holdClimb(c, move, onWall)).toBe(false);
      expect(c.tile).toBe(GROUND);
      expect(move).toEqual({ x, z });
    }
    expect(holdClimb(createClimb(), { x: 1, z: 0 }, true)).toBe(false);
  });
});

describe('climbing, as the scene steps it', () => {
  const P = CONFIG_DEFAULTS.character;
  const DT = 1 / 60;
  const u = tile(92);
  const TOP = 1.38;
  const heightOf: SurfaceHeight = heights(92, TOP);
  const BOUNDS = outerBounds(BOUNDARY.margin, P.radius);

  /** One frame of the character's movement, in the order `scene/Character.tsx` runs it. */
  function world(x: number, z: number) {
    const body = createController(x, z);
    const ledge = createLedge(0, surfaceAt(x, z));
    const climb = createClimb();
    const move = { x: 0, z: 0, slow: false };
    return {
      body,
      ledge,
      frame(ix: number, iz: number) {
        move.x = ix;
        move.z = iz;
        let climbing = holdClimb(climb, move, ledge.mode === LEDGE_CLIMB);
        const fromX = body.x;
        const fromZ = body.z;
        stepController(body, move, DT, P, BOUNDS);
        const blocked = blockCliffs(
          body,
          fromX,
          fromZ,
          Math.max(ledge.y, heightOf(ledge.on)),
          climbing ? P.hopStep : P.climbLimit,
          P.radius - BOUNDARY.support,
          heightOf,
          climb,
        );
        if (blocked && !climbing && ledge.mode !== LEDGE_HOP) {
          climbing = startClimb(climb, move.x, move.z);
        }
        if (ledge.mode === LEDGE_HOP && ledge.on !== GROUND)
          holdOnHop(body, fromX, fromZ, ledge.on);
        const support = surfaceAt(body.x, body.z);
        const floor = heightOf(support);
        stepLedge(ledge, support, floor, DT, P, floor - ledge.y, climbing ? heightOf(92) : -1);
      },
    };
  }

  it('walks from the ground up a sheer tile without a pause and ends standing on it', () => {
    // On the ground below uranium, on the table's bottom edge; −z walks at it.
    const w = world(u.x, u.z + 1.2);
    const modes: number[] = [];
    let last = 0;
    let frames = 0;
    for (; frames < 240 && !(w.ledge.mode === LEDGE_STAND && w.ledge.on === 92); frames++) {
      w.frame(0, -1);
      if (modes.at(-1) !== w.ledge.mode) modes.push(w.ledge.mode);
      // On the wall the feet rise every frame: no halt.
      if (w.ledge.mode === LEDGE_CLIMB) expect(w.ledge.y).toBeGreaterThan(last);
      last = w.ledge.y;
    }
    expect(modes).toEqual([LEDGE_STAND, LEDGE_CLIMB, LEDGE_HOP, LEDGE_STAND]);
    expect(w.ledge.y).toBeCloseTo(TOP);
    expect(surfaceAt(w.body.x, w.body.z)).toBe(92);
    // About a second for the climb and under two in all.
    expect(frames * DT).toBeLessThan(2);
  });

  it('drops back down when the climb is let go, and can catch the wall again', () => {
    const w = world(u.x, u.z + 1.2);
    for (let i = 0; i < 240 && w.ledge.y < 0.7; i++) w.frame(0, -1);
    expect(w.ledge.mode).toBe(LEDGE_CLIMB);
    w.frame(0, 0);
    expect(w.ledge.mode).toBe(LEDGE_FALL);
    w.frame(0, -1);
    w.frame(0, -1);
    expect(w.ledge.mode).toBe(LEDGE_CLIMB);
    for (let i = 0; i < 5; i++) w.frame(0, 0);
    for (let i = 0; i < 120 && w.ledge.mode !== LEDGE_STAND; i++) w.frame(0, 0);
    expect(w.ledge.y).toBe(0);
    expect(w.ledge.on).toBe(GROUND);
  });

  it('slides along the face when the walk only brushes it', () => {
    const w = world(u.x - 0.3, u.z + 1.2);
    for (let i = 0; i < 90; i++) {
      w.frame(0.9, -0.4);
      expect(w.ledge.mode).not.toBe(LEDGE_CLIMB);
    }
    expect(w.body.x).toBeGreaterThan(u.x + 0.5);
  });
});

describe('holdOnHop', () => {
  it('keeps the body on the tile it hops onto, and lets moves within it through', () => {
    const u = tile(92);
    const s = createController(u.x, u.z);
    s.z -= 0.3;
    s.vz = -2;
    expect(holdOnHop(s, u.x, u.z, 92)).toBe(false);
    expect(s.z).toBeCloseTo(u.z - 0.3);
    const edge = u.z - 0.5;
    const t = createController(u.x, edge - 0.2);
    t.vz = -2;
    expect(holdOnHop(t, u.x, edge, 92)).toBe(true);
    expect(t.z).toBe(edge);
    expect(t.vz).toBe(0);
  });
});
