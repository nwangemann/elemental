import { damp } from './damp.ts';

/**
 * Procedural body motion for the character: idle breathing, a walk cycle driven by speed, and
 * three arm gestures layered over it: holding a formed compound aloft (both hands up over the
 * head in a narrow V), throwing the arms up and out while hopping or falling, and reaching up a
 * cliff face hand over hand while climbing it. A one-shot gesture plays over those: a reach down
 * for an atom being picked up, or a toss for one dropped (`startGesture`). A fourth blend,
 * `out`, holds the arms straight out to the sides: the end of a fly-to's leap, and balancing
 * while a lens moves the tile underfoot (`footingMoves`). Left standing, the figure now and then
 * looks around or waves (`still`). Pure and
 * allocation-free: `stepGait` and `stepArms` advance a state object and `poseOf` writes into a
 * pose the caller reuses every frame.
 */

export interface GaitParams {
  /** Speed (world units/s) at which the walk cycle is fully blended in. */
  walkSpeed: number;
  /** Distance covered by one full cycle (two steps). The cycle follows distance, so feet don't slide. */
  strideLength: number;
  /** How fast the walk blend follows speed, 1/s. */
  blendRate: number;
  /** Breaths per second when idle. */
  breathRate: number;
  /** Peak vertical stretch while breathing, as a fraction of body height. */
  breathAmount: number;
  /** Peak body bob per step, world units. */
  bobHeight: number;
  /** Extra vertical stretch at the top of each bob, a fraction of body height. */
  stepSquash: number;
  /** Peak foot lift, world units. */
  footLift: number;
  /** Peak arm swing, radians. */
  armSwing: number;
  /** Holding aloft: arms raised this far from hanging (radians, π is straight up) and spread out. */
  holdRaise: number;
  holdOut: number;
  /** How far the shoulders ride up the body with the arms fully raised, world units. */
  armReach: number;
  /** How fast the hold blend follows, 1/s. */
  holdRate: number;
  /** In the air: arms raised this far and spread out, radians. */
  airRaise: number;
  airOut: number;
  /** How fast the air blend rises on take-off and settles after landing, 1/s. */
  airRiseRate: number;
  airSettleRate: number;
  /** Arms out to the sides: how far from hanging, radians, and how fast they go out, 1/s. */
  sideOut: number;
  sideRate: number;
  /**
   * Idling: every `idlePeriod` s of standing still an act of `idleLength` s plays, by turns a
   * look to each side (`idleTurn`, radians) and a wave of one raised arm (`idleWave`, radians).
   */
  idlePeriod: number;
  idleLength: number;
  idleTurn: number;
  idleWave: number;
  /** A tile moving up or down faster than this under the feet, units/s, is balanced on. */
  balanceSpeed: number;
  /** Climbing: arms raised this far, each reaching this much further in turn, radians. */
  climbRaise: number;
  climbReach: number;
  /** One-shot gestures: how long each lasts, s. */
  gestureDuration: number;
  /** Reach: arms forward and down this far, radians, and the body dips this much, units. */
  reachRaise: number;
  reachDip: number;
  /** Toss: arms flick up this far, radians. */
  tossRaise: number;
}

export const GESTURE_NONE = 0;
export const GESTURE_REACH = 1;
export const GESTURE_TOSS = 2;
export type Gesture = typeof GESTURE_NONE | typeof GESTURE_REACH | typeof GESTURE_TOSS;

/** How much the body squashes at the bottom of a reach, a fraction of its height. */
const REACH_SQUASH = 0.1;

export interface GaitState {
  /** Seconds since start; drives breathing. */
  time: number;
  /** Seconds stood still, which times the idle acts; 0 while walking or when idling is off. */
  still: number;
  /** Walk cycle position in [0, 1). */
  phase: number;
  /** 0 standing, 1 walking at full speed or faster. */
  blend: number;
  /** 0 arms free, 1 holding a formed compound, or the atom (ADR 26), overhead. */
  hold: number;
  /** 0 on the ground, 1 arms up for a hop or a fall. */
  air: number;
  /** 0 off the wall, 1 climbing a cliff face. */
  climb: number;
  /** 0 arms free, 1 out to the sides. */
  out: number;
  /** The one-shot gesture playing, and seconds into it. */
  gesture: Gesture;
  gestureTime: number;
}

export interface Pose {
  /** Body lift above its rest height. */
  bob: number;
  /** Vertical scale of the body; horizontal scale is `1 / sqrt(scaleY)` to keep volume. */
  scaleY: number;
  scaleXZ: number;
  /** Feet offsets along the facing direction (+ forward) and up. */
  leftFootForward: number;
  leftFootLift: number;
  rightFootForward: number;
  rightFootLift: number;
  /** Arm rotation about the sideways axis, radians, + forward. */
  leftArm: number;
  rightArm: number;
  /** Arm rotation away from the body (about the forward axis), radians, + outward on each side. */
  leftArmOut: number;
  rightArmOut: number;
  /** How far the shoulders ride up while the arms are raised, so raised hands clear the head. */
  shoulderLift: number;
  /** Turn of the whole figure about its heading, radians: the idle look around. */
  turn: number;
}

const TAU = Math.PI * 2;

export function createGait(): GaitState {
  return {
    time: 0,
    still: 0,
    phase: 0,
    blend: 0,
    hold: 0,
    air: 0,
    climb: 0,
    out: 0,
    gesture: GESTURE_NONE,
    gestureTime: 0,
  };
}

export function createPose(): Pose {
  return {
    bob: 0,
    scaleY: 1,
    scaleXZ: 1,
    leftFootForward: 0,
    leftFootLift: 0,
    rightFootForward: 0,
    rightFootLift: 0,
    leftArm: 0,
    rightArm: 0,
    leftArmOut: 0,
    rightArmOut: 0,
    shoulderLift: 0,
    turn: 0,
  };
}

/**
 * Advances the gait by `dt` seconds at `speed` world units/s. Standing still counts toward the
 * idle acts unless `idle` is false (reduced motion).
 */
export function stepGait(
  state: GaitState,
  speed: number,
  dt: number,
  p: GaitParams,
  idle = true,
): void {
  const s = Math.max(0, speed);
  state.time += dt;
  state.still = idle && s === 0 ? state.still + dt : 0;
  state.phase = (state.phase + (s * dt) / p.strideLength) % 1;
  state.blend = damp(state.blend, Math.min(1, s / p.walkSpeed), p.blendRate, dt);
}

/**
 * True when a foot came down between two walk-cycle phases: the left foot lands a quarter of
 * the way round the cycle and the right three quarters. The phase only moves while walking.
 */
export function footfall(previous: number, phase: number): boolean {
  return Math.floor(((previous + 0.25) % 1) * 2) !== Math.floor(((phase + 0.25) % 1) * 2);
}

/** What the feet were on last frame: a tile number (0 for none) and the height of its top. */
export interface Footing {
  tile: number;
  top: number;
}

export function createFooting(): Footing {
  return { tile: 0, top: 0 };
}

/**
 * True while the tile stood on is moving under the feet: `tile` (0 when not standing on one) is
 * the same as last frame and its `top` has moved faster than `balanceSpeed`. Feed it the top
 * without the tile's own wake rise, so only a lens or a Combine context counts. The arms go out
 * to the sides for as long as it is true (`stepArms`' `out`), and settle a moment after.
 */
export function footingMoves(
  f: Footing,
  tile: number,
  top: number,
  dt: number,
  p: GaitParams,
): boolean {
  const moves = tile !== 0 && tile === f.tile && Math.abs(top - f.top) > p.balanceSpeed * dt;
  f.tile = tile;
  f.top = top;
  return moves;
}

/** Starts a one-shot gesture from its beginning, replacing any still playing. */
export function startGesture(state: GaitState, gesture: Gesture): void {
  state.gesture = gesture;
  state.gestureTime = 0;
  state.still = 0;
}

/**
 * Eases the arm gestures toward what is happening: `holding` while a formed compound floats
 * overhead, and `air` (0–1, `airLift` in `core/ledge.ts`) while hopping or falling: 1 for a
 * fall or a full hop, less for a micro-hop. The air blend rises fast, so even a short hop
 * shows the arms up, and settles more slowly after landing. `climbing` is true on a cliff face.
 * `out` (0–1) asks for the arms out to the sides. Also runs the one-shot gesture's clock, ending
 * it after `gestureDuration`.
 */
export function stepArms(
  state: GaitState,
  holding: boolean,
  air: number,
  climbing: boolean,
  dt: number,
  p: GaitParams,
  out = 0,
): void {
  state.hold = damp(state.hold, holding ? 1 : 0, p.holdRate, dt);
  state.air = damp(state.air, air, air > state.air ? p.airRiseRate : p.airSettleRate, dt);
  state.climb = damp(state.climb, climbing ? 1 : 0, p.airRiseRate, dt);
  state.out = damp(state.out, out, out > state.out ? p.sideRate : p.airSettleRate, dt);
  if (state.gesture !== GESTURE_NONE) {
    state.gestureTime += dt;
    if (state.gestureTime >= p.gestureDuration) state.gesture = GESTURE_NONE;
  }
}

/** Writes the pose for the current state into `out` and returns it. */
export function poseOf(state: GaitState, p: GaitParams, out: Pose): Pose {
  const w = state.blend;
  const angle = state.phase * TAU;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);

  // Two bobs per cycle, one per footfall; highest mid-stride.
  const step = Math.abs(cos);
  out.bob = p.bobHeight * step * w;

  // Breathing fades out as the walk fades in; each step adds a little stretch at its peak.
  const breath = Math.sin(state.time * TAU * p.breathRate) * p.breathAmount * (1 - w);
  out.scaleY = 1 + breath + p.stepSquash * (step - 0.5) * 2 * w;
  out.scaleXZ = 1 / Math.sqrt(out.scaleY);

  // Holding wins over the air gesture, and both over the climb, so a hop with a compound
  // overhead keeps it held and the hop over a cliff's lip throws the arms up.
  // Arms out to the sides take over from the air gesture and the climb, but not from a hold.
  const hold = state.hold;
  const side = state.out * (1 - hold);
  const air = state.air * (1 - hold) * (1 - state.out);
  const climb = state.climb * (1 - hold) * (1 - state.air) * (1 - state.out);
  // A one-shot gesture swells and fades over its length, in whatever the others leave free.
  const free = 1 - hold - air - climb - side;
  const shot =
    state.gesture === GESTURE_NONE
      ? 0
      : Math.sin((Math.PI * state.gestureTime) / p.gestureDuration) * free;
  const reachDown = state.gesture === GESTURE_REACH ? shot : 0;
  const toss = state.gesture === GESTURE_TOSS ? shot : 0;
  out.bob -= p.reachDip * reachDown;
  out.scaleY *= 1 - REACH_SQUASH * reachDown;
  out.scaleXZ = 1 / Math.sqrt(out.scaleY);

  // Feet swing opposite each other and lift only while moving forward. On a wall they step up
  // in place instead of reaching into it.
  const reach = (p.strideLength / 4) * w * (1 - climb);
  out.leftFootForward = reach * sin;
  out.rightFootForward = -reach * sin;
  out.leftFootLift = p.footLift * Math.max(0, cos) * w * (1 + climb);
  out.rightFootLift = p.footLift * Math.max(0, -cos) * w * (1 + climb);

  // Arms swing against the feet on the same side, less the more a gesture takes them over.
  // Climbing, each hand reaches up in turn with the foot on its side.
  const swing = p.armSwing * sin * w * (free - shot) + p.climbReach * cos * climb;
  const raise = -(
    p.holdRaise * hold +
    p.airRaise * air +
    p.climbRaise * climb +
    p.reachRaise * reachDown +
    p.tossRaise * toss
  );
  const spread = p.holdOut * hold + p.airOut * air + p.sideOut * side;
  // Idle acts, from the second period of standing still: odd ones look left then right, even
  // ones raise the right arm and wave it. They fade with whatever else has the arms.
  const periods = state.still / p.idlePeriod;
  const act = ((periods % 1) * p.idlePeriod) / p.idleLength;
  const idle = periods >= 1 && act < 1 ? free - shot : 0;
  const look = Math.floor(periods) % 2;
  out.turn = idle * look * p.idleTurn * Math.sin(TAU * act);
  const wave = idle * (1 - look) * Math.sin(Math.PI * act);
  out.leftArm = raise - swing;
  out.rightArm = raise + swing;
  out.leftArmOut = spread;
  out.rightArmOut = spread + wave * (p.idleWave + 0.3 * Math.sin(4 * TAU * act));
  out.shoulderLift =
    p.armReach * (hold + (p.airRaise * air + p.climbRaise * climb + p.tossRaise * toss) / Math.PI);
  return out;
}
