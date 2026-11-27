import { GROUND, surfaceAt } from './boundary.ts';
import type { ControllerState } from './controller.ts';
import { LAYOUT, TILES } from './layout.ts';

/**
 * Walking over a landscape of tiles at different heights (ADR 0014). A step up no taller than
 * `climbLimit` is climbed (`core/ledge.ts` hops it); a taller one is a cliff that blocks walking
 * like a wall, so the figure never ends up inside or on top of a column it could not climb.
 * Steps down are never blocked: the figure walks off and falls. Walking (keys or joystick) that
 * keeps pushing into a cliff climbs it after a moment (`stepClimbPush`), so no tile is a wall.
 * Pure and allocation-free.
 */

/** Height of the top of `support` (a tile number or `GROUND`), as the scene draws it now. */
export type SurfaceHeight = (support: number) => number;

/**
 * True when the surface under (x, z) rises more than `limit` above `reference` (the height the
 * feet are at or heading for). The tile `except` (a tapped walk's own target) is never a cliff,
 * so a walk can always climb onto the tile it was sent to.
 */
export function isCliff(
  x: number,
  z: number,
  reference: number,
  limit: number,
  heightOf: SurfaceHeight,
  except: number = GROUND,
): boolean {
  const support = surfaceAt(x, z);
  return support !== GROUND && support !== except && heightOf(support) - reference > limit;
}

/**
 * Undoes the part of the move from (`fromX`, `fromZ`) to the controller's position that walks
 * into a cliff, one axis at a time, so the figure slides along a cliff face instead of sticking
 * to it. Each axis probes `probe` ahead of the body's centre in the direction it moved (the body
 * radius less the tiles' support overhang puts the stop at about the cliff's face). The blocked
 * axis keeps its old position and loses its velocity. The tile `except` is climbable whatever its
 * height (see `isCliff`). Returns true when any axis was blocked.
 */
export function blockCliffs(
  s: ControllerState,
  fromX: number,
  fromZ: number,
  reference: number,
  limit: number,
  probe: number,
  heightOf: SurfaceHeight,
  except: number = GROUND,
): boolean {
  let blocked = false;
  const dx = s.x - fromX;
  if (dx !== 0 && isCliff(s.x + Math.sign(dx) * probe, fromZ, reference, limit, heightOf, except)) {
    s.x = fromX;
    s.vx = 0;
    blocked = true;
  }
  const dz = s.z - fromZ;
  if (dz !== 0 && isCliff(s.x, s.z + Math.sign(dz) * probe, reference, limit, heightOf, except)) {
    s.z = fromZ;
    s.vz = 0;
    blocked = true;
  }
  return blocked;
}

/**
 * Push to climb: walking held into a cliff for `delay` seconds lets the figure over it, so a tall
 * tile stops a walk at its face for a moment and then is hopped onto (`core/ledge.ts` scales the
 * hop to the step). Blocking stays on for ordinary walking, so the landscape still has shape.
 */
export interface ClimbPush {
  /** Seconds the current push has been held against a cliff. */
  time: number;
  /** True from the moment the push wins until the figure lands on a new surface. */
  climbing: boolean;
  /** The surface the figure stood on when the climb began (a tile number or `GROUND`). */
  from: number;
  /** True once the climb has left the ground: the next landing ends it. */
  lifted: boolean;
}

/** Passed as `surface` to `stepClimbPush` while the figure is hopping or falling. */
export const AIRBORNE = -1;

export function createClimbPush(): ClimbPush {
  return { time: 0, climbing: false, from: GROUND, lifted: false };
}

/**
 * Advances a push to climb by `dt`. `pushing` is true while walking input (keys or joystick, not
 * a walk target) is held, `blocked` whether `blockCliffs` stopped this frame's move, and
 * `surface` what the figure stands on, or `AIRBORNE`. Letting go resets the push; a climb ends
 * once the figure lands, or stands on a surface other than the one it climbed from, so the next
 * cliff needs a push of its own. Returns `climbing`:
 * when true, the next frame's move should skip `blockCliffs`.
 */
export function stepClimbPush(
  s: ClimbPush,
  pushing: boolean,
  blocked: boolean,
  surface: number,
  dt: number,
  delay: number,
): boolean {
  if (!pushing) {
    s.time = 0;
    s.climbing = false;
    return false;
  }
  if (s.climbing) {
    if (surface === AIRBORNE) s.lifted = true;
    else if (s.lifted || surface !== s.from) {
      s.climbing = false;
      s.time = 0;
    }
    return s.climbing;
  }
  s.time = blocked ? s.time + dt : 0;
  if (blocked && s.time >= delay && surface !== AIRBORNE) {
    s.climbing = true;
    s.from = surface;
    s.lifted = false;
  }
  return s.climbing;
}

/**
 * Keeps a hop on the tile it is aimed at: undoes, one axis at a time, any part of the move from
 * (`fromX`, `fromZ`) that would take the body's centre off tile `onto` before it lands. A tall
 * climb hops for most of a second, long enough to cross a whole tile at walking speed and fall
 * off its far side, so without this, walking up a cliff could skip the tile it climbed. Returns
 * true when any axis was held.
 */
export function holdOnHop(s: ControllerState, fromX: number, fromZ: number, onto: number): boolean {
  let held = false;
  if (s.x !== fromX && surfaceAt(s.x, fromZ) !== onto) {
    s.x = fromX;
    s.vx = 0;
    held = true;
  }
  if (s.z !== fromZ && surfaceAt(s.x, s.z) !== onto) {
    s.z = fromZ;
    s.vz = 0;
    held = true;
  }
  return held;
}

/** A point on the table that a ray hit. */
export interface SurfaceHit {
  x: number;
  y: number;
  z: number;
}

const HALF_TILE = LAYOUT.tileSize / 2;

/**
 * Where a ray from (ox, oy, oz) along (dx, dy, dz) first meets the table: the nearest tile box
 * (its square footprint, from the ground up to `heightOf`) it enters, or else the ground plane.
 * So a tap on a raised tile's top or side picks that tile, and one past it picks what is behind.
 * Writes into `out` and returns true, or false when the ray never comes down to the ground.
 * Loops over the 118 tiles; meant for a tap, not for every frame.
 */
export function pickSurface(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  heightOf: SurfaceHeight,
  out: SurfaceHit,
): boolean {
  let best = dy < 0 ? -oy / dy : Infinity;
  for (const tile of TILES) {
    const t = rayBox(ox, oy, oz, dx, dy, dz, tile.x, tile.z, heightOf(tile.number));
    if (t < best) best = t;
  }
  if (!Number.isFinite(best)) return false;
  out.x = ox + dx * best;
  out.y = oy + dy * best;
  out.z = oz + dz * best;
  return true;
}

/** Entry distance of the ray into a tile's box (slab method), or Infinity when it misses. */
function rayBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cz: number,
  top: number,
): number {
  const range = { near: 0, far: Infinity };
  if (!slab(ox, dx, cx - HALF_TILE, cx + HALF_TILE, range)) return Infinity;
  if (!slab(oy, dy, 0, top, range)) return Infinity;
  if (!slab(oz, dz, cz - HALF_TILE, cz + HALF_TILE, range)) return Infinity;
  return range.near;
}

/** Narrows `range` to where the ray is between `lo` and `hi` on one axis; false once it is empty. */
function slab(
  o: number,
  d: number,
  lo: number,
  hi: number,
  range: { near: number; far: number },
): boolean {
  if (d === 0) return o >= lo && o <= hi;
  const a = (lo - o) / d;
  const b = (hi - o) / d;
  range.near = Math.max(range.near, Math.min(a, b));
  range.far = Math.min(range.far, Math.max(a, b));
  return range.near <= range.far;
}
