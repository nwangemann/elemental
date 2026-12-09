import { damp } from './damp.ts';

/**
 * Procedural body motion for the character: idle breathing, a walk cycle driven by speed, and
 * three arm gestures layered over it: holding a formed compound aloft (both hands up over the
 * head in a narrow V), throwing the arms up and out while hopping or falling, and reaching up a
 * cliff face hand over hand while climbing it. A one-shot gesture plays over those: a reach down
 * for an atom being picked up, or a toss for one dropped (`startGesture`). A fourth blend,
 * `out`, holds the arms straight out to the sides: the end of a fly-to's leap, and balancing
 * while a lens moves the tile underfoot (`footingMoves`). Left standing, the figure now and then
 * looks around or waves (`still`); left longer it stretches, taps a foot and at last sits down
 * until it is moved (`actAt`, `rouse`). Pure and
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
  /**
   * Boredom: acts that start `boredAfter` s or more into standing still take turns as a
   * stretch, a look, a foot tap and a wave; from `sitAfter` s the figure sits down over
   * `sitTime` s and stays seated, only looking around now and then.
   */
  boredAfter: number;
  sitAfter: number;
  sitTime: number;
  /** Stretch: length, s; arms raised this far, radians; the body drawn this much taller. */
  stretchLength: number;
  stretchRaise: number;
  stretchAmount: number;
  /** Foot tap: length, s, and how high the right foot lifts, units. */
  tapLength: number;
  tapLift: number;
  /** Sitting: how far the body drops, and the feet come forward, units. */
  sitDrop: number;
  sitFeet: number;
  /** How fast an act or the sit fades when the figure is moved, 1/s. */
  rouseRate: number;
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

export const ACT_NONE = 0;
export const ACT_LOOK = 1;
export const ACT_WAVE = 2;
export const ACT_STRETCH = 3;
export const ACT_TAP = 4;
/** The acts' turns once bored, from the first period that starts at `boredAfter`. */
const BORED = [ACT_STRETCH, ACT_LOOK, ACT_TAP, ACT_WAVE];
/**
 * Below this speed, units/s, the figure counts as standing: a stop eases the velocity toward 0
 * without ever reaching it, so an exact 0 would never come after the first walk.
 */
const STILL_SPEED = 1e-3;
/** Taps in one foot-tap act. */
const TAPS = 5;
/** Hands on hips for a tap: arms back and out, radians. */
const HIPS_BACK = 0.35;
const HIPS_OUT = 0.55;
/** Seated: arms forward and out a little, radians, and the body squashes this much. */
const SIT_ARMS = 0.35;
const SIT_SQUASH = 0.06;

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
  /** An interrupted act or sit fading out (1 to 0), and the stillness it was evaluated at. */
  rouse: number;
  rouseFrom: number;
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
    rouse: 0,
    rouseFrom: 0,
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
  if (idle && s < STILL_SPEED) state.still += dt;
  else rouse(state);
  state.rouse = state.rouse > 1e-3 ? damp(state.rouse, 0, p.rouseRate, dt) : 0;
  state.phase = (state.phase + (s * dt) / p.strideLength) % 1;
  state.blend = damp(state.blend, Math.min(1, s / p.walkSpeed), p.blendRate, dt);
}

/**
 * Ends standing still: whatever act or sit was under way fades out over a fraction of a second
 * instead of snapping back. Call it on anything that moves the figure.
 */
export function rouse(state: GaitState): void {
  if (state.still > 0) {
    state.rouseFrom = state.still;
    state.rouse = 1;
  }
  state.still = 0;
}

function actLength(kind: number, p: GaitParams): number {
  return kind === ACT_STRETCH ? p.stretchLength : kind === ACT_TAP ? p.tapLength : p.idleLength;
}

/** Start of the idle period `still` seconds fall in. */
function periodStart(still: number, p: GaitParams): number {
  return Math.floor(still / p.idlePeriod) * p.idlePeriod;
}

/**
 * The act playing after `still` seconds of standing: none in the first period, then one at the
 * start of each period: looks and waves by turns, the bored turns from `boredAfter`, and only
 * looks once seated.
 */
export function actAt(still: number, p: GaitParams): number {
  const n = Math.floor(still / p.idlePeriod);
  if (n < 1) return ACT_NONE;
  const start = n * p.idlePeriod;
  const first = Math.ceil(p.boredAfter / p.idlePeriod);
  const kind =
    start >= p.sitAfter
      ? n % 2
        ? ACT_LOOK
        : ACT_NONE
      : n >= first
        ? (BORED[(n - first) % BORED.length] ?? ACT_NONE)
        : n % 2
          ? ACT_LOOK
          : ACT_WAVE;
  return still - start < actLength(kind, p) ? kind : ACT_NONE;
}

/** How far into sitting down, 0–1, after `still` seconds, eased. */
export function seatedAt(still: number, p: GaitParams): number {
  return smooth((still - p.sitAfter) / p.sitTime);
}

/**
 * True while an idle act too quick for the idle frame rate plays: a foot tap, the sit easing in,
 * or anything fading out after the figure was moved. Looks, waves and stretches are slow enough
 * to stay at the idle rate (ADR 16), and so is sitting once seated.
 */
export function idleActing(state: GaitState, p: GaitParams): boolean {
  const t = state.still;
  return (
    state.rouse > 0 ||
    (t > 0 && (actAt(t, p) === ACT_TAP || (t > p.sitAfter && t < p.sitAfter + p.sitTime)))
  );
}

function smooth(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/** 0 at both ends of an act, easing to 1 over `edge` of its length and holding between. */
function plateau(a: number, edge: number): number {
  return smooth(a / edge) * smooth((1 - a) / edge);
}

/**
 * Adds the idle act and the sit at `still` seconds of standing, at weight `k`, to a pose; `arms`
 * is how much of the arms the other gestures leave free.
 */
function addAct(out: Pose, still: number, k: number, arms: number, p: GaitParams): void {
  const sit = k * seatedAt(still, p);
  out.bob -= p.sitDrop * sit;
  out.scaleY *= 1 - SIT_SQUASH * sit;
  out.leftFootForward += p.sitFeet * sit;
  out.rightFootForward += p.sitFeet * sit;
  out.leftArm += SIT_ARMS * sit * arms;
  out.rightArm += SIT_ARMS * sit * arms;
  out.leftArmOut += SIT_ARMS * sit * arms;
  out.rightArmOut += SIT_ARMS * sit * arms;
  const kind = actAt(still, p);
  if (kind === ACT_NONE) return;
  const a = (still - periodStart(still, p)) / actLength(kind, p);
  const w = k * arms;
  if (kind === ACT_LOOK) out.turn += w * p.idleTurn * Math.sin(TAU * a);
  else if (kind === ACT_WAVE) {
    out.rightArmOut += w * Math.sin(Math.PI * a) * (p.idleWave + 0.3 * Math.sin(4 * TAU * a));
  } else if (kind === ACT_STRETCH) {
    const e = w * plateau(a, 0.35);
    out.leftArm -= p.stretchRaise * e;
    out.rightArm -= p.stretchRaise * e;
    out.leftArmOut += 0.3 * e;
    out.rightArmOut += 0.3 * e;
    out.scaleY *= 1 + p.stretchAmount * e;
    out.shoulderLift += (p.armReach * p.stretchRaise * e) / Math.PI;
  } else {
    const e = w * plateau(a, 0.2);
    out.leftArm -= HIPS_BACK * e;
    out.rightArm -= HIPS_BACK * e;
    out.leftArmOut += HIPS_OUT * e;
    out.rightArmOut += HIPS_OUT * e;
    out.rightFootForward += 0.03 * e;
    out.rightFootLift += p.tapLift * e * Math.abs(Math.sin(TAPS * Math.PI * a));
  }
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
  rouse(state);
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
  out.turn = 0;
  out.leftArm = raise - swing;
  out.rightArm = raise + swing;
  out.leftArmOut = spread;
  out.rightArmOut = spread;
  out.shoulderLift =
    p.armReach * (hold + (p.airRaise * air + p.climbRaise * climb + p.tossRaise * toss) / Math.PI);
  // Idle acts and the sit (`actAt`), faded with whatever else has the arms; one cut short by
  // moving fades out on top.
  if (state.still > 0) addAct(out, state.still, 1, free - shot, p);
  if (state.rouse > 0) addAct(out, state.rouseFrom, state.rouse, free - shot, p);
  out.scaleXZ = 1 / Math.sqrt(out.scaleY);
  return out;
}
