import { describe, expect, it } from 'vitest';
import { CONFIG_DEFAULTS } from './config.ts';
import {
  ACT_LOOK,
  ACT_NONE,
  ACT_STRETCH,
  ACT_TAP,
  ACT_WAVE,
  actAt,
  createFooting,
  createGait,
  createPose,
  footfall,
  GESTURE_NONE,
  GESTURE_REACH,
  GESTURE_TOSS,
  footingMoves,
  idleActing,
  poseOf,
  startGesture,
  stepArms,
  rouse,
  seatedAt,
  stepGait,
  type GaitParams,
} from './gait.ts';

const P: GaitParams = CONFIG_DEFAULTS.character;

function run(speed: number, seconds: number, fps = 60) {
  const g = createGait();
  for (let i = 0; i < seconds * fps; i++) stepGait(g, speed, 1 / fps, P);
  return g;
}

describe('gait', () => {
  it('stays put and breathes when standing', () => {
    const g = run(0, 3);
    expect(g.phase).toBe(0);
    expect(g.blend).toBe(0);
    const pose = poseOf(g, P, createPose());
    expect(pose.bob).toBe(0);
    expect(pose.leftFootLift).toBe(0);
    expect(pose.leftArm).toBeCloseTo(0, 10);
    expect(Math.abs(pose.scaleY - 1)).toBeLessThanOrEqual(P.breathAmount);
  });

  it('blends the walk in with speed', () => {
    expect(run(P.walkSpeed / 2, 3).blend).toBeCloseTo(0.5, 2);
    expect(run(P.walkSpeed * 3, 3).blend).toBeCloseTo(1, 2);
  });

  it('advances one cycle per stride length travelled', () => {
    const g = createGait();
    stepGait(g, P.strideLength / 4, 1, P);
    expect(g.phase).toBeCloseTo(0.25);
    stepGait(g, P.strideLength, 1, P);
    expect(g.phase).toBeCloseTo(0.25);
  });

  it('does not depend on frame rate', () => {
    const a = run(P.walkSpeed, 2, 30);
    const b = run(P.walkSpeed, 2, 144);
    expect(a.phase).toBeCloseTo(b.phase, 6);
    expect(a.blend).toBeCloseTo(b.blend, 6);
  });

  it('moves the feet in opposition and keeps volume', () => {
    const g = run(P.walkSpeed, 3);
    g.phase = 0.25;
    const pose = poseOf(g, P, createPose());
    expect(pose.leftFootForward).toBeCloseTo(-pose.rightFootForward);
    expect(pose.leftFootForward).toBeGreaterThan(0);
    expect(pose.leftArm).toBeLessThan(0);
    expect(pose.scaleY * pose.scaleXZ ** 2).toBeCloseTo(1);
  });

  it('lifts one foot at a time', () => {
    const g = run(P.walkSpeed, 3);
    for (const phase of [0, 0.1, 0.3, 0.5, 0.7, 0.9]) {
      g.phase = phase;
      const pose = poseOf(g, P, createPose());
      expect(Math.min(pose.leftFootLift, pose.rightFootLift)).toBe(0);
    }
  });

  it('reuses the output object', () => {
    const out = createPose();
    expect(poseOf(createGait(), P, out)).toBe(out);
  });

  it('raises both arms over the head in a V, shoulders up, while holding a compound', () => {
    const g = run(0, 1);
    for (let i = 0; i < 60; i++) stepArms(g, true, 0, false, 1 / 60, P);
    expect(g.hold).toBeGreaterThan(0.99);
    const pose = poseOf(g, P, createPose());
    expect(pose.leftArm).toBeCloseTo(-P.holdRaise, 1);
    expect(pose.rightArm).toBeCloseTo(-P.holdRaise, 1);
    expect(pose.leftArmOut).toBeCloseTo(P.holdOut, 1);
    expect(pose.shoulderLift).toBeCloseTo(P.armReach, 2);
  });

  it('keeps held arms still while walking', () => {
    const g = run(P.walkSpeed, 1);
    for (let i = 0; i < 120; i++) stepArms(g, true, 0, false, 1 / 60, P);
    const pose = poseOf(g, P, createPose());
    expect(Math.abs(pose.leftArm - pose.rightArm)).toBeLessThan(0.01);
  });

  it('throws the arms up and out within a short hop, and settles after', () => {
    const g = createGait();
    const hop = CONFIG_DEFAULTS.character.hopDuration;
    for (let t = 0; t < hop / 2; t += 1 / 60) stepArms(g, false, 1, false, 1 / 60, P);
    expect(g.air).toBeGreaterThan(0.9);
    const up = poseOf(g, P, createPose());
    expect(up.leftArm).toBeLessThan(-P.airRaise * 0.9);
    expect(up.leftArmOut).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) stepArms(g, false, 0, false, 1 / 60, P);
    expect(g.air).toBeLessThan(0.01);
  });

  it('keeps holding through a hop', () => {
    const g = createGait();
    for (let i = 0; i < 120; i++) stepArms(g, true, 1, false, 1 / 60, P);
    const pose = poseOf(g, P, createPose());
    expect(pose.leftArm).toBeCloseTo(-P.holdRaise, 1);
    expect(pose.leftArmOut).toBeCloseTo(P.holdOut, 1);
  });

  it('lifts the arms only part way for a small hop', () => {
    const g = createGait();
    for (let i = 0; i < 30; i++) stepArms(g, false, 0.4, false, 1 / 60, P);
    expect(g.air).toBeCloseTo(0.4, 2);
  });

  it('reaches up the wall hand over hand while climbing, feet stepping in place', () => {
    const g = createGait();
    const raised: number[] = [];
    const gaps: number[] = [];
    for (let i = 0; i < 90; i++) {
      stepGait(g, CONFIG_DEFAULTS.character.climbSpeed, 1 / 60, P);
      stepArms(g, false, 0, true, 1 / 60, P);
      if (i < 30) continue;
      const pose = poseOf(g, P, createPose());
      raised.push(Math.max(pose.leftArm, pose.rightArm));
      gaps.push(pose.leftArm - pose.rightArm);
      expect(pose.leftFootForward).toBeCloseTo(0, 2);
      // The hand goes up with the foot on its side.
      if (pose.leftFootLift > 0.01) expect(pose.leftArm).toBeLessThan(pose.rightArm);
    }
    expect(g.climb).toBeGreaterThan(0.99);
    // Both arms stay well up, and they alternate.
    expect(Math.max(...raised)).toBeLessThan(-(P.climbRaise - P.climbReach) * 0.95);
    expect(Math.max(...gaps)).toBeGreaterThan(P.climbReach);
    expect(Math.min(...gaps)).toBeLessThan(-P.climbReach);
  });

  it('lets the hop over the lip and a held compound take the arms from the climb', () => {
    const g = createGait();
    for (let i = 0; i < 60; i++) stepArms(g, false, 0, true, 1 / 60, P);
    for (let i = 0; i < 30; i++) stepArms(g, false, 1, false, 1 / 60, P);
    expect(poseOf(g, P, createPose()).leftArm).toBeCloseTo(-P.airRaise, 1);
    const h = createGait();
    for (let i = 0; i < 120; i++) stepArms(h, true, 0, true, 1 / 60, P);
    expect(poseOf(h, P, createPose()).leftArm).toBeCloseTo(-P.holdRaise, 1);
  });

  it('reaches down for an atom and comes back up, once', () => {
    const g = createGait();
    startGesture(g, GESTURE_REACH);
    const half = Math.round((P.gestureDuration / 2) * 60);
    for (let i = 0; i < half; i++) stepArms(g, false, 0, false, 1 / 60, P);
    const low = poseOf(g, P, createPose());
    expect(low.leftArm).toBeCloseTo(-P.reachRaise, 1);
    expect(low.rightArm).toBeCloseTo(low.leftArm);
    expect(low.bob).toBeCloseTo(-P.reachDip, 2);
    expect(low.scaleY).toBeLessThan(0.95);
    for (let i = 0; i < half + 2; i++) stepArms(g, false, 0, false, 1 / 60, P);
    expect(g.gesture).toBe(GESTURE_NONE);
    expect(poseOf(g, P, createPose()).leftArm).toBeCloseTo(0);
  });

  it('flicks the arms up for a toss, and leaves a held compound alone', () => {
    const g = createGait();
    startGesture(g, GESTURE_TOSS);
    const half = Math.round((P.gestureDuration / 2) * 60);
    for (let i = 0; i < half; i++) stepArms(g, false, 0, false, 1 / 60, P);
    const up = poseOf(g, P, createPose());
    expect(up.leftArm).toBeCloseTo(-P.tossRaise, 1);
    expect(up.bob).toBeCloseTo(0);
    const h = createGait();
    for (let i = 0; i < 120; i++) stepArms(h, true, 0, false, 1 / 60, P);
    startGesture(h, GESTURE_REACH);
    for (let i = 0; i < half; i++) stepArms(h, true, 0, false, 1 / 60, P);
    expect(poseOf(h, P, createPose()).leftArm).toBeCloseTo(-P.holdRaise, 1);
  });

  it('holds the arms out to the sides when asked, but not over a hold', () => {
    const g = createGait();
    for (let i = 0; i < 60; i++) stepArms(g, false, 1, false, 1 / 60, P, 1);
    const pose = poseOf(g, P, createPose());
    expect(pose.leftArmOut).toBeCloseTo(P.sideOut, 2);
    expect(pose.rightArmOut).toBeCloseTo(P.sideOut, 2);
    expect(Math.abs(pose.leftArm)).toBeLessThan(0.01);
    expect(pose.shoulderLift).toBeLessThan(0.001);
    for (let i = 0; i < 60; i++) stepArms(g, false, 0, false, 1 / 60, P);
    expect(poseOf(g, P, createPose()).leftArmOut).toBeLessThan(0.01);
    const h = createGait();
    for (let i = 0; i < 120; i++) stepArms(h, true, 0, false, 1 / 60, P, 1);
    expect(poseOf(h, P, createPose()).leftArmOut).toBeCloseTo(P.holdOut, 2);
  });

  it('balances while the tile underfoot moves, not when the feet change tile', () => {
    const f = createFooting();
    const dt = 1 / 60;
    expect(footingMoves(f, 5, 0.18, dt, P)).toBe(false);
    // A lens raising the tile, and lowering it.
    expect(footingMoves(f, 5, 0.18 + 2 * P.balanceSpeed * dt, dt, P)).toBe(true);
    expect(footingMoves(f, 5, 0.18, dt, P)).toBe(true);
    // At rest, or creeping more slowly than the threshold.
    expect(footingMoves(f, 5, 0.18, dt, P)).toBe(false);
    expect(footingMoves(f, 5, 0.18 + 0.5 * P.balanceSpeed * dt, dt, P)).toBe(false);
    // Onto a taller tile, off the table and back: the height changed but nothing moved.
    expect(footingMoves(f, 6, 1, dt, P)).toBe(false);
    expect(footingMoves(f, 0, 0, dt, P)).toBe(false);
    expect(footingMoves(f, 0, 0.5, dt, P)).toBe(false);
    expect(footingMoves(f, 6, 1, dt, P)).toBe(false);
  });

  it('looks around and waves by turns when left standing, and stops on moving', () => {
    const at = (still: number) => {
      const g = createGait();
      g.still = still;
      return poseOf(g, P, createPose());
    };
    // Nothing in the first period, nor between acts.
    expect(at(P.idlePeriod * 0.9).turn).toBeCloseTo(0, 10);
    expect(at(P.idlePeriod + P.idleLength + 0.1).turn).toBeCloseTo(0, 10);
    expect(at(P.idlePeriod + P.idleLength + 0.1).rightArmOut).toBeCloseTo(0, 10);
    // The first act looks one way, then the other, and leaves the arms alone.
    const left = at(P.idlePeriod + P.idleLength / 4);
    const right = at(P.idlePeriod + (3 * P.idleLength) / 4);
    expect(left.turn).toBeCloseTo(P.idleTurn, 5);
    expect(right.turn).toBeCloseTo(-P.idleTurn, 5);
    expect(left.rightArmOut).toBeCloseTo(0, 10);
    // The next raises the right arm only.
    const wave = at(2 * P.idlePeriod + P.idleLength / 2);
    expect(wave.turn).toBeCloseTo(0, 10);
    expect(wave.rightArmOut).toBeGreaterThan(P.idleWave - 0.31);
    expect(wave.leftArmOut).toBeCloseTo(0, 10);

    // A stop that eases the speed toward 0 without reaching it still counts as standing.
    const eased = createGait();
    for (let i = 0; i < 60; i++) stepGait(eased, 1e-6, 1 / 60, P);
    expect(eased.still).toBeCloseTo(1, 5);
    const g = run(0, P.idlePeriod + 0.5);
    expect(g.still).toBeCloseTo(P.idlePeriod + 0.5, 1);
    stepGait(g, 1, 1 / 60, P);
    expect(g.still).toBe(0);
    const h = createGait();
    for (let i = 0; i < 600; i++) stepGait(h, 0, 1 / 60, P, false);
    expect(h.still).toBe(0);
    h.still = 5;
    startGesture(h, GESTURE_REACH);
    expect(h.still).toBe(0);
  });
});

/** The pose after `still` seconds of standing. */
function poseAfter(still: number) {
  const g = createGait();
  g.still = still;
  return poseOf(g, P, createPose());
}

/** Half way through an act of `length` s in the `n`th idle period. */
function mid(n: number, length: number) {
  return n * P.idlePeriod + length / 2;
}

describe('boredom', () => {
  const at = poseAfter;
  it('grows from looks and waves to stretches and taps, then only looks once seated', () => {
    const kinds = [];
    for (let n = 0; n < 10; n++) {
      kinds.push(actAt(n * P.idlePeriod + 0.1, P));
    }
    expect(kinds.slice(0, 7)).toEqual([
      ACT_NONE,
      ACT_LOOK,
      ACT_WAVE,
      ACT_STRETCH,
      ACT_LOOK,
      ACT_TAP,
      ACT_NONE,
    ]);
    // Seated (the sixth period starts after `sitAfter`), only odd periods look.
    expect(kinds.slice(7)).toEqual([ACT_LOOK, ACT_NONE, ACT_LOOK]);
    // Each act ends after its own length.
    expect(actAt(3 * P.idlePeriod + P.stretchLength + 0.01, P)).toBe(ACT_NONE);
    expect(actAt(5 * P.idlePeriod + P.tapLength - 0.01, P)).toBe(ACT_TAP);
  });

  it('stretches with both arms up and the body drawn tall', () => {
    const rest = at(3 * P.idlePeriod - 0.5);
    const s = at(mid(3, P.stretchLength));
    expect(s.leftArm).toBeCloseTo(-P.stretchRaise, 5);
    expect(s.rightArm).toBeCloseTo(-P.stretchRaise, 5);
    expect(s.scaleY).toBeGreaterThan(rest.scaleY + P.stretchAmount * 0.9);
    expect(s.shoulderLift).toBeGreaterThan(0);
    expect(s.leftFootLift).toBe(0);
  });

  it('taps the right foot with hands on hips', () => {
    const lifts = [];
    for (let i = 1; i < 40; i++) lifts.push(at(5 * P.idlePeriod + (P.tapLength * i) / 40));
    const peak = Math.max(...lifts.map((q) => q.rightFootLift));
    expect(peak).toBeGreaterThan(P.tapLift * 0.8);
    expect(peak).toBeLessThanOrEqual(P.tapLift + 1e-9);
    // It comes back down between taps, and the left foot stays put.
    expect(lifts.filter((q) => q.rightFootLift < P.tapLift * 0.2).length).toBeGreaterThan(3);
    expect(lifts.every((q) => q.leftFootLift === 0)).toBe(true);
    const middle = at(mid(5, P.tapLength));
    expect(middle.leftArmOut).toBeGreaterThan(0.4);
    expect(middle.leftArm).toBeLessThan(0);
  });

  it('sits down from sitAfter and stays seated', () => {
    expect(seatedAt(P.sitAfter - 1, P)).toBe(0);
    expect(seatedAt(P.sitAfter + P.sitTime / 2, P)).toBeCloseTo(0.5, 5);
    const seated = at(P.sitAfter + 30 * P.idlePeriod + 0.5 * P.idlePeriod);
    expect(seated.bob).toBeCloseTo(-P.sitDrop, 5);
    expect(seated.leftFootForward).toBeCloseTo(P.sitFeet, 5);
    expect(seated.rightFootForward).toBeCloseTo(P.sitFeet, 5);
  });

  it('fades an act out quickly when moved, instead of snapping', () => {
    const g = createGait();
    g.still = P.sitAfter + P.idlePeriod * 2 + 1;
    expect(poseOf(g, P, createPose()).bob).toBeCloseTo(-P.sitDrop, 5);
    stepGait(g, 1, 1 / 60, P);
    expect(g.still).toBe(0);
    const first = poseOf(g, P, createPose());
    expect(first.bob).toBeLessThan(-P.sitDrop * 0.6);
    expect(idleActing(g, P)).toBe(true);
    for (let i = 0; i < 60; i++) stepGait(g, 1, 1 / 60, P);
    const later = poseOf(g, P, createPose());
    expect(Math.abs(later.leftFootForward - later.rightFootForward * -1)).toBeLessThan(0.01);
    expect(g.rouse).toBe(0);
    expect(idleActing(g, P)).toBe(false);
    // `rouse` alone does the same, and does nothing to a figure already moving.
    const h = createGait();
    rouse(h);
    expect(h.rouse).toBe(0);
  });

  it('keeps the frame rate up only for the tap, the sit easing in and a fade', () => {
    const acting = (still: number) => {
      const g = createGait();
      g.still = still;
      return idleActing(g, P);
    };
    expect(acting(mid(1, P.idleLength))).toBe(false);
    expect(acting(mid(2, P.idleLength))).toBe(false);
    expect(acting(mid(3, P.stretchLength))).toBe(false);
    expect(acting(mid(5, P.tapLength))).toBe(true);
    expect(acting(P.sitAfter + P.sitTime / 2)).toBe(true);
    expect(acting(P.sitAfter + P.sitTime + 1)).toBe(false);
  });

  it('plays none of it with reduced motion', () => {
    const g = createGait();
    for (let i = 0; i < (P.sitAfter + 5) * 20; i++) stepGait(g, 0, 1 / 20, P, false);
    const pose = poseOf(g, P, createPose());
    expect(pose.bob).toBe(0);
    expect(pose.turn).toBe(0);
    expect(idleActing(g, P)).toBe(false);
  });
});

describe('footfall', () => {
  it('lands two feet per cycle while walking and none while standing', () => {
    const count = (speed: number) => {
      const g = createGait();
      let falls = 0;
      for (let i = 0; i < 600; i++) {
        const before = g.phase;
        stepGait(g, speed, 1 / 60, P);
        if (footfall(before, g.phase)) falls++;
      }
      return { falls, cycles: (speed * 10) / P.strideLength };
    };
    expect(count(0).falls).toBe(0);
    const walk = count(P.walkSpeed);
    expect(Math.abs(walk.falls - 2 * walk.cycles)).toBeLessThanOrEqual(1);
  });

  it('lands as the lifted foot comes down, across the wrap too', () => {
    expect(footfall(0.24, 0.26)).toBe(true);
    expect(footfall(0.74, 0.76)).toBe(true);
    expect(footfall(0.26, 0.74)).toBe(false);
    expect(footfall(0.98, 0.02)).toBe(false);
    expect(footfall(0.76, 0.24)).toBe(false);
  });
});
