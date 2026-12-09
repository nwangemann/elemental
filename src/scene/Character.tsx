import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  CapsuleGeometry,
  MeshStandardMaterial,
  SphereGeometry,
  type Group,
  type Mesh,
} from 'three';
import { restTop, tileTop, type Activation } from '../core/activation.ts';
import { BOUNDARY, GROUND, outerBounds, surfaceAt } from '../core/boundary.ts';
import {
  blockCliffs,
  createClimb,
  holdClimb,
  holdOnHop,
  startClimb,
  type SurfaceHeight,
} from '../core/climb.ts';
import { CONFIG } from '../core/config.ts';
import { speedOf, stepController, type ControllerState } from '../core/controller.ts';
import type { FormClock } from '../core/forming.ts';
import {
  createFooting,
  createPose,
  footfall,
  footingMoves,
  GESTURE_REACH,
  GESTURE_TOSS,
  poseOf,
  rouse,
  startGesture,
  stepArms,
  stepGait,
  type GaitState,
} from '../core/gait.ts';
import { createIntent, moveIntent, type InputState } from '../core/input.ts';
import { LEAP_SPREAD, stepLeap, type Leap } from '../core/leap.ts';
import {
  airLift,
  LEDGE_CLIMB,
  LEDGE_HOP,
  LEDGE_STAND,
  standingOn,
  stepLedge,
  type LedgeState,
} from '../core/ledge.ts';
import { createReact, REACT_FLOAT, REACT_STOMP, REACT_TICK, stepReact } from '../core/reactions.ts';
import { steer, type Stick, type WalkTarget } from '../core/steering.ts';
import { CHARACTER_COLOR, EYE_COLOR } from '../core/palette.ts';
import { SOUND_BUS } from '../audio/bus.ts';
import { MOTION_CLIMB } from '../core/sound.ts';
import { useAppStore } from '../state/store.ts';

/** Longest frame step fed to the controller and gait, so a background tab does not jump. */
const MAX_DT = 0.1;
/** Footstep loudness at the slowest walk (a full walk is 1), and what a full landing adds. */
const SOFT_STEP = 0.4;
const LANDING_WEIGHT = 0.6;
/** Feet are flattened, slightly long spheres. */
const FOOT_SCALE: [number, number, number] = [1, 0.55, 1.35];
/** Frame priority: below the default 0, so the character moves before the camera follows it. */
export const CHARACTER_FRAME_PRIORITY = -1;

/**
 * The procedural bean: a capsule body with eyes, stub arms and two feet. Geometry comes from
 * `CONFIG.character` at mount. Every frame it reads the held keys, steps `core/controller.ts`
 * (position, heading, lean) and `core/gait.ts` (breathing, walk cycle) and writes the results to
 * refs. Keys win over the touch joystick, which wins over a clicked walk target
 * (`core/steering.ts`). Faces +z at heading 0. `controller`, `input`, `stick` and `target` are
 * owned by the parent, so a remount (the tuning panel changing sizes) keeps the character where
 * it is. Its height comes from `core/ledge.ts` over `surfaceAt`: it rides the tile under it as it
 * rises, drops to the ground off an edge and hops back up onto a tile, squashing a little on
 * landing, and micro-hops small steps up between tiles. The walk cycle pauses while it is in
 * the air. `ledge` is parent-owned too, because
 * `TileActivator` reads it to wake a tile only once the character is on top. Over a height lens
 * landscape, `core/climb.ts` stops it at any step up taller than `climbLimit`, and a body that
 * keeps moving into that face (walking or a walk target) climbs it: up the wall hand over hand,
 * then a hop over the lip. Letting go drops it.
 * The arms go up and out for each hop or fall, reach up the wall in a climb, and hold a formed
 * compound up over the head while Combine shows one (`stepArms`). When the carry grows it
 * reaches down for the atom, and when it shrinks it tosses one away (`startGesture`; not with
 * reduced motion). A fly-to is a leap (`core/leap.ts`): arms up as it leaves, out to the sides as
 * it comes down. While a lens or a Combine context moves the tile it stands on, it holds its arms
 * out to balance (`footingMoves`; not with reduced motion). Left standing, it looks around or
 * waves every few seconds; left longer it stretches, taps a foot and then sits until moved
 * (the gait's idle acts; not with reduced motion). A few tiles answer it
 * (`core/reactions.ts`, ADR 23): walking onto a gas lighter than air it floats up in a slow hop,
 * onto anything denser than lead it stomps, every landing is lighter or heavier to match, and an
 * element with no stable isotope sets off a burst of ticks, each a small shiver.
 */
export function Character({
  controller,
  input,
  stick,
  target,
  activation,
  ledge,
  gait,
  clock,
  leap,
}: {
  controller: ControllerState;
  input: InputState;
  stick: Stick;
  target: WalkTarget;
  activation: Activation;
  ledge: LedgeState;
  /** Parent-owned, like `controller`, so the carried orbs can bob with the walk. */
  gait: GaitState;
  /** Combine's form clock: while a compound is formed overhead, the arms hold it up (as they do the atom, ADR 26). */
  clock: FormClock;
  /** A fly-to's leap, started by `FlightHandler`; while one is on it moves the body. */
  leap: Leap;
}) {
  const c = CONFIG.character;
  const root = useRef<Group>(null);
  const tilt = useRef<Group>(null);
  const body = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftFoot = useRef<Mesh>(null);
  const rightFoot = useRef<Mesh>(null);
  /** For sound: whether a leap was on last frame, and the height a climb started from (−1: none). */
  const leaping = useRef(false);
  const climbFrom = useRef(-1);

  const pose = useMemo(() => createPose(), []);
  const intent = useMemo(() => createIntent(), []);
  const climb = useMemo(() => createClimb(), []);
  const footing = useMemo(() => createFooting(), []);
  const react = useMemo(() => createReact(standingOn(ledge)), [ledge]);
  const reduced = useMemo(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    [],
  );
  const bounds = useMemo(() => outerBounds(BOUNDARY.margin, c.radius), [c.radius]);
  const skin = useMemo(
    () => new MeshStandardMaterial({ color: CHARACTER_COLOR, roughness: 0.6 }),
    [],
  );
  const heightOf = useMemo<SurfaceHeight>(
    () => (support) => (support === GROUND ? 0 : tileTop(activation, support - 1)),
    [activation],
  );
  const ink = useMemo(() => new MeshStandardMaterial({ color: EYE_COLOR, roughness: 0.3 }), []);

  const footRadius = c.radius * 0.38;
  const footGeometry = useMemo(() => new SphereGeometry(footRadius, 14, 10), [footRadius]);
  const footY = footRadius * 0.55;
  const bodyY = footRadius * 1.1 + c.height / 2;
  const armRadius = c.radius * 0.22;
  const armLength = c.height * 0.32;
  const armGeometry = useMemo(
    () => new CapsuleGeometry(armRadius, armLength - armRadius * 2, 4, 10),
    [armRadius, armLength],
  );
  const shoulderX = c.radius + armRadius * 0.15;
  const shoulderY = c.height * 0.08;
  const eyeY = c.height * 0.2;
  const eyeX = c.radius * 0.36;
  const eyeZ = c.radius * 0.92;
  const footX = c.radius * 0.5;

  useEffect(
    () => () => {
      for (const d of [skin, ink, armGeometry, footGeometry]) d.dispose();
    },
    [skin, ink, armGeometry, footGeometry],
  );

  // Picking up reaches down, dropping tosses: once per change to the carry, outside the frame.
  useEffect(
    () =>
      useAppStore.subscribe((s, prev) => {
        const by = s.combine.carry.length - prev.combine.carry.length;
        if (by === 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
        startGesture(gait, by > 0 ? GESTURE_REACH : GESTURE_TOSS);
      }),
    [gait],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, MAX_DT);
    const p = CONFIG.character;
    // A leap carries the body to its tile; the controller waits until it has landed.
    const leapTile = leap.tile;
    const leapAt = stepLeap(leap, controller, ledge, dt, p);
    moveIntent(input, intent);
    steer(intent, stick, target, controller.x, controller.z, p);
    // A climb goes on while the move still faces the wall; it then presses square into it.
    let climbing = holdClimb(climb, intent, ledge.mode === LEDGE_CLIMB);
    const fromX = controller.x;
    const fromZ = controller.z;
    if (leapAt < 0) stepController(controller, intent, dt, p, bounds);
    // Against a cliff the reference is where the feet are, or the top they are hopping onto.
    // A climb goes up until what is left of the face is an ordinary hop.
    const blocked = blockCliffs(
      controller,
      fromX,
      fromZ,
      Math.max(ledge.y, heightOf(ledge.on)),
      climbing ? p.hopStep : p.climbLimit,
      p.radius - BOUNDARY.support,
      heightOf,
      climb,
    );
    if (blocked && !climbing && ledge.mode !== LEDGE_HOP) {
      climbing = startClimb(climb, intent.x, intent.z);
    }
    // A hop lands on the tile it was aimed at, however long it is in the air. A reaction's hop
    // on the spot holds nobody: the figure can walk off mid-float.
    if (ledge.mode === LEDGE_HOP && ledge.on !== GROUND && !ledge.inPlace) {
      holdOnHop(controller, fromX, fromZ, ledge.on);
    }
    const support = leapAt < 0 ? surfaceAt(controller.x, controller.z) : leapTile;
    const floor = heightOf(support);
    // The step a lens built between the tiles, so leaving an awake (risen) tile still hops up.
    const rise =
      support !== GROUND && ledge.on !== GROUND
        ? restTop(activation, support - 1) - restTop(activation, ledge.on - 1)
        : floor - ledge.y;
    const lift = ledge.mode === LEDGE_STAND || ledge.mode === LEDGE_CLIMB ? -1 : airLift(ledge, p);
    const stride = gait.phase;
    stepLedge(ledge, support, floor, dt, p, rise, climbing ? heightOf(climb.tile) : -1);
    // The tile's own answer (ADR 23): a float or a stomp when walked onto, a lighter or heavier
    // landing, a burst of ticks.
    stepReact(
      react,
      ledge,
      lift >= 0 && ledge.mode === LEDGE_STAND,
      !reduced,
      dt,
      CONFIG.reactions,
    );
    // The walk cycle pauses in the air and paces a climb.
    const onWall = ledge.mode === LEDGE_CLIMB;
    if (onWall) stepGait(gait, p.climbSpeed, dt, p);
    else if (ledge.mode === LEDGE_STAND) stepGait(gait, speedOf(controller), dt, p, !reduced);
    // Anything that moves the figure ends an idle act or a sit at once: a key or the stick
    // pressing (even into a wall), a hop, a fall or a leap.
    if (intent.x !== 0 || intent.z !== 0 || ledge.mode !== LEDGE_STAND || leapAt >= 0) {
      rouse(gait);
    }
    // Arms out to the sides: coming down from a leap, or balancing while a lens moves the tile
    // underfoot (not with reduced motion, where a lens moves it in one frame).
    const on = standingOn(ledge);
    // Sound (ADR 22), when its engine has loaded: each foot that comes down, softer at a slow
    // walk, and one heavier step for landing from a hop, a fall or a leap.
    if (SOUND_BUS.step && ledge.mode === LEDGE_STAND) {
      if (lift >= 0) SOUND_BUS.step(on, (1 + LANDING_WEIGHT * lift) * (react.weight || 1));
      else if (footfall(stride, gait.phase))
        SOUND_BUS.step(on, SOFT_STEP + (1 - SOFT_STEP) * gait.blend);
    }
    // A climb ticks with each hand and foot, higher the further up the face; a leap whooshes as
    // it takes off.
    if (!onWall) climbFrom.current = -1;
    else if (climbFrom.current < 0) climbFrom.current = ledge.y;
    if (SOUND_BUS.motion && onWall && footfall(stride, gait.phase)) {
      const face = heightOf(climb.tile) - climbFrom.current;
      SOUND_BUS.motion(MOTION_CLIMB, face > 0 ? (ledge.y - climbFrom.current) / face : 0);
    }
    if (leapAt >= 0 && !leaping.current) SOUND_BUS.leap?.(ledge.hopLength);
    leaping.current = leapAt >= 0;
    // A reaction's own sound: a rise as a float begins, a thump under a heavy landing, a click
    // per tick.
    if (SOUND_BUS.react) {
      if (react.began === REACT_FLOAT) SOUND_BUS.react(REACT_FLOAT, react.strength);
      if (react.weight > 1) SOUND_BUS.react(REACT_STOMP, react.weight - 1);
      if (react.ticked) SOUND_BUS.react(REACT_TICK, 1);
    }
    const balancing =
      footingMoves(footing, on, on === GROUND ? 0 : restTop(activation, on - 1), dt, p) && !reduced;
    stepArms(
      gait,
      clock.id !== null || useAppStore.getState().atomView !== null,
      airLift(ledge, p),
      onWall,
      dt,
      p,
      balancing || leapAt > LEAP_SPREAD ? 1 : 0,
    );
    poseOf(gait, p, pose);
    // Landing squash on top of the gait's own, keeping volume.
    const squashY = pose.scaleY * (1 - ledge.squash);
    const squashXZ = 1 / Math.sqrt(squashY);
    if (root.current) {
      root.current.position.set(controller.x, ledge.y, controller.z);
      root.current.rotation.y = controller.heading + pose.turn;
    }
    // Positive lean (turning toward +heading, the character's left) tips the top toward +x.
    if (tilt.current) tilt.current.rotation.z = -controller.lean;
    const b = body.current;
    if (b) {
      b.position.y = bodyY + pose.bob;
      b.scale.set(squashXZ, squashY, squashXZ);
    }
    // Euler XYZ turns the hanging arm outward (z) before raising it (x); +z is outward on the
    // left arm, at +x, and inward on the right.
    leftArm.current?.rotation.set(pose.leftArm, 0, pose.leftArmOut);
    rightArm.current?.rotation.set(pose.rightArm, 0, -pose.rightArmOut);
    leftArm.current?.position.setY(shoulderY + pose.shoulderLift);
    rightArm.current?.position.setY(shoulderY + pose.shoulderLift);
    if (leftFoot.current) {
      leftFoot.current.position.set(footX, footY + pose.leftFootLift, pose.leftFootForward);
    }
    if (rightFoot.current) {
      rightFoot.current.position.set(-footX, footY + pose.rightFootLift, pose.rightFootForward);
    }
  }, CHARACTER_FRAME_PRIORITY);

  return (
    <group
      ref={root}
      position={[controller.x, ledge.y, controller.z]}
      rotation-y={controller.heading}
    >
      <group ref={tilt}>
        <group ref={body} position-y={bodyY}>
          <mesh material={skin}>
            <capsuleGeometry args={[c.radius, c.height - c.radius * 2, 8, 20]} />
          </mesh>
          {[eyeX, -eyeX].map((x) => (
            <mesh key={x} material={ink} position={[x, eyeY, eyeZ]} scale={[1, 1.4, 0.6]}>
              <sphereGeometry args={[c.radius * 0.11, 12, 8]} />
            </mesh>
          ))}
          <group ref={leftArm} position={[shoulderX, shoulderY, 0]}>
            <mesh material={skin} position-y={-armLength / 2} geometry={armGeometry} />
          </group>
          <group ref={rightArm} position={[-shoulderX, shoulderY, 0]}>
            <mesh material={skin} position-y={-armLength / 2} geometry={armGeometry} />
          </group>
        </group>
        <mesh ref={leftFoot} material={skin} geometry={footGeometry} scale={FOOT_SCALE} />
        <mesh ref={rightFoot} material={skin} geometry={footGeometry} scale={FOOT_SCALE} />
      </group>
    </group>
  );
}
