import { GROUND, surfaceAt } from './boundary.ts';
import type { ControllerState } from './controller.ts';
import { LAYOUT, TILES } from './layout.ts';

/**
 * Walking over a landscape of tiles at different heights (ADR 0014). A step up no taller than
 * `climbLimit` is hopped (`core/ledge.ts`); a taller one is a cliff. A cliff stops the body at
 * its face, and a body that keeps moving into the face climbs it: straight up the wall, then an
 * ordinary hop over the lip (`startClimb`, `holdClimb`). So no tile is a wall, for walking or
 * for a walk target, and a tall one costs the time it takes to climb. Moving along a face
 * slides instead. Steps down are never blocked: the figure walks off and falls.
 * Pure and allocation-free.
 */

/** Height of the top of `support` (a tile number or `GROUND`), as the scene draws it now. */
export type SurfaceHeight = (support: number) => number;

/** A climb in progress, and what `blockCliffs` ran into this frame. */
export interface Climb {
  /** The tile whose face is being climbed, or `GROUND` when not climbing. */
  tile: number;
  /** Unit direction into that face. */
  nx: number;
  nz: number;
  /** The cliffs that stopped this frame's move along x and along z, or `GROUND`. */
  hitX: number;
  hitZ: number;
}

export function createClimb(): Climb {
  return { tile: GROUND, nx: 0, nz: 0, hitX: GROUND, hitZ: GROUND };
}

/** The cliff under (x, z), or `GROUND`: a tile standing more than `limit` above `reference`. */
export function cliffAt(
  x: number,
  z: number,
  reference: number,
  limit: number,
  heightOf: SurfaceHeight,
): number {
  const support = surfaceAt(x, z);
  return support !== GROUND && heightOf(support) - reference > limit ? support : GROUND;
}

/**
 * Undoes the part of the move from (`fromX`, `fromZ`) to the controller's position that walks
 * into a cliff, one axis at a time, so the figure slides along a cliff face instead of sticking
 * to it. Each axis probes `probe` ahead of the body's centre in the direction it moved (the body
 * radius less the tiles' support overhang puts the stop at about the cliff's face). The blocked
 * axis keeps its old position and loses its velocity. `reference` is the height the feet are at
 * or heading for. Records the cliffs it hit in `hit` and returns true when any axis was blocked.
 */
export function blockCliffs(
  s: ControllerState,
  fromX: number,
  fromZ: number,
  reference: number,
  limit: number,
  probe: number,
  heightOf: SurfaceHeight,
  hit: Climb = SCRATCH,
): boolean {
  const dx = s.x - fromX;
  hit.hitX =
    dx === 0 ? GROUND : cliffAt(s.x + Math.sign(dx) * probe, fromZ, reference, limit, heightOf);
  if (hit.hitX !== GROUND) {
    s.x = fromX;
    s.vx = 0;
  }
  const dz = s.z - fromZ;
  hit.hitZ =
    dz === 0 ? GROUND : cliffAt(s.x, s.z + Math.sign(dz) * probe, reference, limit, heightOf);
  if (hit.hitZ !== GROUND) {
    s.z = fromZ;
    s.vz = 0;
  }
  return hit.hitX !== GROUND || hit.hitZ !== GROUND;
}

const SCRATCH = createClimb();

/**
 * How squarely a move must face a cliff to climb it, as the cosine of the angle between them:
 * within 60°. A shallower move slides along the face.
 */
const INTO = 0.5;

/**
 * Starts a climb when the move (`ix`, `iz`), just stopped by `blockCliffs`, faces a cliff it hit
 * squarely enough. With cliffs on both axes (an inside corner) it takes the one the move faces
 * more. Returns true when a climb began.
 */
export function startClimb(c: Climb, ix: number, iz: number): boolean {
  const alongX = c.hitX !== GROUND && (c.hitZ === GROUND || Math.abs(ix) >= Math.abs(iz));
  const tile = alongX ? c.hitX : c.hitZ;
  const into = Math.abs(alongX ? ix : iz);
  if (tile === GROUND || into === 0 || into < INTO * Math.hypot(ix, iz)) return false;
  c.tile = tile;
  c.nx = alongX ? Math.sign(ix) : 0;
  c.nz = alongX ? 0 : Math.sign(iz);
  return true;
}

/**
 * Carries a climb into the next frame. It goes on while the body is still on the wall (`onWall`,
 * the ledge's climb mode) and the move still faces it; the move is then turned square to the
 * face, so the body stays pressed against it and walks on over the lip at the top. Otherwise the
 * climb ends (letting go drops the figure). Returns true while climbing.
 */
export function holdClimb(c: Climb, move: { x: number; z: number }, onWall: boolean): boolean {
  if (c.tile === GROUND) return false;
  const length = Math.hypot(move.x, move.z);
  if (!onWall || length === 0 || move.x * c.nx + move.z * c.nz < INTO * length) {
    c.tile = GROUND;
    return false;
  }
  move.x = c.nx * length;
  move.z = c.nz * length;
  return true;
}

/**
 * Keeps a hop on the tile it is aimed at: undoes, one axis at a time, any part of the move from
 * (`fromX`, `fromZ`) that would take the body's centre off tile `onto` before it lands, so a
 * long hop (a fly-to onto a tall tile with a key held) cannot sail over the tile it is landing
 * on. Returns true when any axis was held.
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
