import { GROUND } from './boundary.ts';
import { ELEMENTS, type Element } from './elements/index.ts';
import { LEDGE_HOP, standingOn, startHopInPlace, type LedgeState } from './ledge.ts';

/**
 * Element reactions (ADR 23): what a few tiles do to the figure, read from the element data.
 *
 * - **Float:** a gas lighter than air. Walking onto it, the figure drifts up in a slow hop.
 * - **Stomp:** denser than lead. Walking onto it, the figure does a quick hop that lands heavy.
 * - **Tick:** no stable isotope. A burst of ticks that thins out, each a tiny shiver; the shorter
 *   the half-life, the more ticks and the closer together (ADR 29).
 *
 * Arriving by a landing plays no extra hop. A hop, micro-hop or leap aimed at a float tile is
 * stretched instead, as it takes off: its apex and its length grow by the float hop's, so the
 * float still shows where a lens has raised the tiles. A drop is not stretched, and a stomp keeps
 * only its heavier landing: every landing on a tile is lighter or heavier by `landingWeight`.
 * Pure and allocation-free per frame.
 */

/**
 * Dry air at 0 °C and 1 atm, g/cm³ (ideal gas, 28.96 g/mol): the conditions the gas densities in
 * the data are given at.
 */
export const AIR_DENSITY = 0.001292;
/** Reactions weaker than this change a landing's weight but start no hop. */
export const REACTION_MIN = 0.1;

export interface Reaction {
  /** Each 0–1; 0 is none. */
  float: number;
  stomp: number;
  tick: number;
}

type Reacting = Pick<Element, 'density' | 'standardState' | 'halfLife'>;

const LEAD = ELEMENTS[81]!.density!;
const DENSEST = Math.max(...ELEMENTS.map((e) => e.density ?? 0));

// The half-lives span thirty orders of magnitude, so the tick's scale is their logarithm.
const HALF_LIVES = ELEMENTS.flatMap((e) => (e.halfLife === null ? [] : Math.log(e.halfLife)));
const LONGEST = Math.max(...HALF_LIVES);
const SHORTEST = Math.min(...HALF_LIVES);

/**
 * An element's reactions: float by buoyancy in air, stomp from lead (0) to the densest (1), tick
 * from the longest half-life in the table (0) to the shortest (1).
 */
export function reactionOf(e: Reacting): Reaction {
  const d = e.density;
  return {
    float: d !== null && e.standardState === 'gas' && d < AIR_DENSITY ? 1 - d / AIR_DENSITY : 0,
    stomp: d !== null && d > LEAD ? (d - LEAD) / (DENSEST - LEAD) : 0,
    tick: e.halfLife === null ? 0 : (LONGEST - Math.log(e.halfLife)) / (LONGEST - SHORTEST),
  };
}

const NONE: Reaction = { float: 0, stomp: 0, tick: 0 };
const REACTIONS: readonly Reaction[] = ELEMENTS.map(reactionOf);

/** The reactions of tile `tile` (an atomic number); none for the ground. */
export function reactionAt(tile: number): Reaction {
  return REACTIONS[tile - 1] ?? NONE;
}

export interface ReactionParams {
  /** Float hop at full strength: apex, units, and length, s; and how much softer a landing is. */
  floatHeight: number;
  floatTime: number;
  floatSoft: number;
  /** Stomp hop: apex and length; and how much heavier a landing is at full strength. */
  stompHeight: number;
  stompTime: number;
  stompWeight: number;
  /**
   * Ticks in a burst at a middling half-life, how far the count moves with the half-life, the
   * first gap, s, the growth of each gap, and the squash of a shiver.
   */
  tickCount: number;
  tickSpread: number;
  tickGap: number;
  tickGrow: number;
  tickShiver: number;
}

/** How much a landing on a tile with reaction `r` squashes and sounds, against 1 for a plain one. */
export function landingWeight(r: Reaction, p: ReactionParams): number {
  return 1 + p.stompWeight * r.stomp - p.floatSoft * r.float;
}

/** Kinds of reaction, as `began` reports them and as the sound engine is told (`audio/bus.ts`). */
export const REACT_FLOAT = 1;
export const REACT_STOMP = 2;
export const REACT_TICK = 3;

export interface ReactState {
  /** The tile last arrived on, or `GROUND`. */
  on: number;
  /** Ticks in this tile's burst, how many are still to come, and seconds until the next. */
  burst: number;
  ticks: number;
  wait: number;
  /** What this frame brought: a hop that began (`REACT_FLOAT`, `REACT_STOMP`, else 0) … */
  began: number;
  /** … its strength, the weight of a landing (0 when there was none), and whether a tick fell. */
  strength: number;
  weight: number;
  ticked: boolean;
  /** True once the hop in the air (not one on the spot) has been looked at for a float. */
  hopSeen: boolean;
}

export function createReact(on: number): ReactState {
  return {
    on,
    burst: 0,
    ticks: 0,
    wait: 0,
    began: 0,
    strength: 0,
    weight: 0,
    ticked: false,
    hopSeen: false,
  };
}

function beginFloat(s: ReactState, f: number): void {
  s.began = REACT_FLOAT;
  s.strength = f;
}

/**
 * How many ticks a burst has at tick level `tick`: none below `REACTION_MIN`, `tickCount` in the
 * middle of the scale, fewer for a longer half-life and more for a shorter one.
 */
export function tickBurst(tick: number, p: ReactionParams): number {
  return tick < REACTION_MIN ? 0 : Math.round(p.tickCount * (1 + p.tickSpread * (tick - 0.5)));
}

/**
 * The gap before tick `k` (0 first) of a burst of `burst` ticks on `tile`: growing, and uneven
 * like a counter. Every burst lasts about as long, so one with more ticks is also quicker.
 */
export function tickGap(k: number, tile: number, burst: number, p: ReactionParams): number {
  const uneven = 0.6 + 0.8 * ((k * 0.618 + tile * 0.37) % 1);
  const pace = p.tickCount / burst;
  return p.tickGap * pace * p.tickGrow ** (k * pace) * uneven;
}

/**
 * Advances the reactions by one frame, after `stepLedge`. `landed` says the body came down this
 * frame; `motion` is false with reduced motion, which keeps the weights and the ticks' timing but
 * starts no hop and no shiver. It starts hops and shivers on `ledge`, stretches a hop that took
 * off this frame toward a float tile, and leaves what happened in
 * `began`, `strength`, `weight` and `ticked` for the caller (sound).
 */
export function stepReact(
  s: ReactState,
  ledge: LedgeState,
  landed: boolean,
  motion: boolean,
  dt: number,
  p: ReactionParams,
): void {
  const on = standingOn(ledge);
  const r = reactionAt(on);
  s.began = 0;
  s.ticked = false;
  s.weight = landed && on !== GROUND ? landingWeight(r, p) : 0;
  if (s.weight > 0) ledge.squash *= s.weight;
  if (ledge.mode !== LEDGE_HOP || ledge.inPlace) s.hopSeen = false;
  else if (!s.hopSeen) {
    s.hopSeen = true;
    const f = reactionAt(ledge.on).float;
    if (motion && f >= REACTION_MIN) {
      beginFloat(s, f);
      // The time into the hop grows with its length, so the arc (and a leap's path) stays put.
      const k = 1 + (p.floatTime * (0.5 + 0.5 * f)) / ledge.hopLength;
      ledge.hopApex += p.floatHeight * f;
      ledge.hopLength *= k;
      ledge.hopTime *= k;
    }
  }
  if (on !== s.on) {
    s.on = on;
    s.burst = s.ticks = tickBurst(r.tick, p);
    s.wait = tickGap(0, on, s.burst, p);
    if (!landed && motion) {
      if (r.float >= REACTION_MIN) {
        beginFloat(s, r.float);
        startHopInPlace(ledge, p.floatHeight * r.float, p.floatTime * (0.5 + 0.5 * r.float));
      } else if (r.stomp >= REACTION_MIN) {
        s.began = REACT_STOMP;
        s.strength = r.stomp;
        startHopInPlace(ledge, p.stompHeight, p.stompTime);
      }
    }
  }
  if (s.ticks > 0) {
    s.wait -= dt;
    if (s.wait <= 0) {
      s.ticked = true;
      s.ticks -= 1;
      s.wait += tickGap(s.burst - s.ticks, on, s.burst, p);
      if (motion) ledge.squash = Math.max(ledge.squash, p.tickShiver);
    }
  }
}
