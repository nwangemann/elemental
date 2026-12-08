import { wrapAngle, type ControllerState } from './controller.ts';
import { damp } from './damp.ts';
import { GROUND } from './boundary.ts';
import { LEDGE_HOP, startLeapHop, type LedgeState } from './ledge.ts';

/**
 * A fly-to as a leap: the figure jumps from where it stands and travels in one arc to the centre
 * of the tile asked for, instead of being cut there. The arc's height is a hop of `core/ledge.ts`
 * with its own apex and length (longer and higher in step the further it goes, to a cap), so landing,
 * squash and the raised arms come from the hop; this module carries the body across the table
 * while that hop is in the air, and turns it to face the way it is going. Pure and
 * allocation-free.
 */

export interface LeapParams {
  /** Apex above the straight line, units, and length, s, of the shortest leap. */
  leapHeight: number;
  leapDuration: number;
  /** Extra seconds per unit of distance, and the longest a leap lasts, s. */
  leapPace: number;
  leapMax: number;
  /** How fast the body turns to face the leap, 1/s. */
  turnRate: number;
}

export interface Leap {
  /** The tile being leapt to, or `GROUND` when no leap is on. */
  tile: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
}

/** A leap shorter than this (the body is already on the tile) is not worth a jump. */
export const LEAP_MIN = 0.3;
/** From this share of the way the arms come down from overhead and out to the sides. */
export const LEAP_SPREAD = 0.6;

export function createLeap(): Leap {
  return { tile: GROUND, fromX: 0, fromZ: 0, toX: 0, toZ: 0 };
}

/** How long a leap over `distance` units lasts, s. */
export function leapLength(distance: number, p: LeapParams): number {
  return Math.min(p.leapMax, p.leapDuration + p.leapPace * distance);
}

/**
 * Starts a leap from where the body is to (`x`, `z`), the centre of `tile`: the body stops
 * walking and the ledge begins the hop that carries it. Returns false, and starts nothing, when
 * the body is already there.
 */
export function startLeap(
  leap: Leap,
  c: ControllerState,
  ledge: LedgeState,
  tile: number,
  x: number,
  z: number,
  p: LeapParams,
): boolean {
  const distance = Math.hypot(x - c.x, z - c.z);
  if (distance < LEAP_MIN) return false;
  leap.tile = tile;
  leap.fromX = c.x;
  leap.fromZ = c.z;
  leap.toX = x;
  leap.toZ = z;
  c.vx = 0;
  c.vz = 0;
  c.lean = 0;
  const length = leapLength(distance, p);
  startLeapHop(ledge, tile, (p.leapHeight * length) / p.leapDuration, length);
  return true;
}

/**
 * Moves the body to where the leap will be after the next `dt` of its hop, and turns it toward
 * the landing. Call before `stepLedge`, feeding that the leap's tile as its support. Returns how
 * far along the leap is, 0–1, or −1 when none is on (also once the hop has ended any other way).
 */
export function stepLeap(
  leap: Leap,
  c: ControllerState,
  ledge: LedgeState,
  dt: number,
  p: LeapParams,
): number {
  if (leap.tile === GROUND) return -1;
  if (ledge.mode !== LEDGE_HOP || ledge.on !== leap.tile) {
    leap.tile = GROUND;
    return -1;
  }
  const u = ledge.hopLength > 0 ? Math.min(1, (ledge.hopTime + dt) / ledge.hopLength) : 1;
  const dx = leap.toX - leap.fromX;
  const dz = leap.toZ - leap.fromZ;
  // Eased at both ends: the take-off is seen before the body is gone, and the camera, which
  // follows on a spring, has caught up by the time it comes down.
  const along = u * u * (3 - 2 * u);
  c.x = leap.fromX + dx * along;
  c.z = leap.fromZ + dz * along;
  c.heading = wrapAngle(
    c.heading + wrapAngle(Math.atan2(dx, dz) - c.heading) * (1 - damp(1, 0, p.turnRate, dt)),
  );
  if (u >= 1) leap.tile = GROUND;
  return u;
}
