import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  type Group,
  type InstancedMesh,
} from 'three';
import { CARRY_LIMIT, carriedCounts, carryStep, type Carry } from '../core/carry.ts';
import { CONFIG } from '../core/config.ts';
import type { ControllerState } from '../core/controller.ts';
import { createPose, poseOf, type GaitState } from '../core/gait.ts';
import type { LedgeState } from '../core/ledge.ts';
import {
  orbAppear,
  orbSlots,
  orbToss,
  snapOrbFollow,
  stackTop,
  stepOrbFollow,
  type OrbFollow,
} from '../core/orbs.ts';
import type { FormClock } from '../core/forming.ts';
import { useAppStore } from '../state/store.ts';
import { FormArcs, FormedModel } from './Formed.tsx';
import { orbColour, prefersReducedMotion } from './orbLook.ts';
import { useFormed } from './useFormed.ts';

const MAX_DT = 0.1;

/**
 * The one orb in motion after a single-atom change to the carry: a picked-up orb popping out
 * at slot `index` (`by` 1), or a dropped one tossed away from where it floated (`by` −1), drawn
 * as one extra instance at `index`. `by` 0: nothing is moving.
 */
interface OrbMove {
  by: -1 | 0 | 1;
  index: number;
  time: number;
  x: number;
  y: number;
  z: number;
}

/** Writes one orb's instance matrix: at (x, y, z), `scale` of the orb radius. */
function placeOrb(
  m: InstancedMesh,
  dummy: Object3D,
  i: number,
  x: number,
  y: number,
  z: number,
  scale: number,
): void {
  dummy.position.set(x, y, z);
  dummy.scale.setScalar(CONFIG.combine.orbRadius * scale);
  dummy.updateMatrix();
  m.setMatrixAt(i, dummy.matrix);
}

const TOSS = new Float32Array(3);

/**
 * Advances the moving orb by `dt` and writes its matrix. A pick-up waits out the first half of
 * the figure's reach, then pops; a toss arcs up and back, shrinking, and gives its instance back
 * at the end. Returns true while it is still moving.
 */
function stepOrbMove(move: OrbMove, m: InstancedMesh, dummy: Object3D, dt: number): boolean {
  if (move.by === 0) return false;
  const c = CONFIG.combine;
  move.time += dt;
  const delay = CONFIG.character.gestureDuration / 2;
  const length = move.by === 1 ? delay + c.orbPop : c.orbTossTime;
  const done = move.time >= length;
  if (move.by === 1) {
    placeOrb(m, dummy, move.index, move.x, move.y, move.z, orbAppear(move.time, delay, c.orbPop));
  } else if (done) {
    m.count = move.index;
  } else {
    const [rise, back, scale] = orbToss(move.time / length, c.orbTossHeight, TOSS);
    placeOrb(m, dummy, move.index, move.x, move.y + rise!, move.z - back!, scale!);
  }
  m.instanceMatrix.needsUpdate = true;
  if (done) move.by = 0;
  return !done;
}

/** Marks the orbs as moving, so `FramePacer` keeps frames coming for a pop or a toss. */
function keepMoving(follow: OrbFollow): void {
  follow.moving = true;
}

/**
 * Combine mode's carried atoms (ADR 20): one instanced mesh of up to 24 small spheres in CPK
 * colours, stacked by element behind the figure (`core/orbs.ts`). The stacks are laid out
 * only when the carry changes; each frame the group eases after the figure's position and
 * heading (`stepOrbFollow`) and bobs with its walk (still with reduced motion). A single atom
 * picked up pops out as the figure's reach comes down for it, and one dropped is tossed up and
 * back (`stepOrbMove`; neither with reduced motion). A tuning-panel
 * change remounts it, like the tiles. Hidden while Combine is closed
 * or nothing is carried. When the carry forms a compound the orbs hide and `FormedModel`
 * springs them together in the same frame (`FormArcs` draws the recipe on the table). Loaded
 * with combine's chunk on first open, so it costs a visitor who never opens Combine nothing:
 * one draw call while orbs show, three or four while a compound is formed.
 */
export default function Orbs({
  controller,
  ledge,
  gait,
  follow,
  clock,
}: {
  controller: ControllerState;
  ledge: LedgeState;
  gait: GaitState;
  /** Parent-owned, so `FramePacer` sees when the orbs are still catching up. */
  follow: OrbFollow;
  /** Parent-owned too: the pacer keeps frames coming while forming animates. */
  clock: FormClock;
}) {
  const open = useAppStore((s) => s.combine.open);
  const carry = useAppStore((s) => s.combine.carry);
  const group = useRef<Group>(null);
  const mesh = useRef<InstancedMesh>(null);
  const geometry = useMemo(() => new SphereGeometry(1, 16, 12), []);
  const material = useMemo(() => new MeshStandardMaterial({ roughness: 0.35 }), []);
  const pose = useMemo(() => createPose(), []);
  const dummy = useMemo(() => new Object3D(), []);
  const slots = useMemo(() => new Float32Array(CARRY_LIMIT.atoms * 3), []);
  const move = useRef<OrbMove>({ by: 0, index: 0, time: 0, x: 0, y: 0, z: 0 });
  const last = useRef<Carry>(carry);
  const shown = open && carry.length > 0;
  const formed = useFormed();
  const shownFormed = shown ? formed : undefined;

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const c = CONFIG.combine;
    const mv = move.current;
    const step = prefersReducedMotion() ? null : carryStep(last.current, carry);
    mv.by = 0;
    if (step?.by === -1) {
      // The dropped orb leaves from where it floated: read its slot before the new layout.
      const before = carriedCounts(last.current);
      const from = stackTop([...before.values()], [...before.keys()].indexOf(step.symbol));
      mv.x = slots[from * 3]!;
      mv.y = slots[from * 3 + 1]!;
      mv.z = slots[from * 3 + 2]!;
    }
    last.current = carry;
    const counts = carriedCounts(carry);
    const n = orbSlots([...counts.values()], c, slots);
    const colour = new Color();
    let k = 0;
    for (const [symbol, count] of counts) {
      colour.set(orbColour(symbol));
      for (let j = 0; j < count; j++) m.setColorAt(k++, colour);
    }
    for (let i = 0; i < n; i++) {
      placeOrb(m, dummy, i, slots[i * 3]!, slots[i * 3 + 1]!, slots[i * 3 + 2]!, 1);
    }
    m.count = n;
    if (step) {
      mv.by = step.by;
      mv.time = 0;
      if (step.by === 1) {
        mv.index = stackTop([...counts.values()], [...counts.keys()].indexOf(step.symbol));
        mv.x = slots[mv.index * 3]!;
        mv.y = slots[mv.index * 3 + 1]!;
        mv.z = slots[mv.index * 3 + 2]!;
        placeOrb(m, dummy, mv.index, mv.x, mv.y, mv.z, 0);
      } else {
        // One more instance for the tossed orb, after the ones still carried.
        mv.index = n;
        m.setColorAt(n, colour.set(orbColour(step.symbol)));
        placeOrb(m, dummy, n, mv.x, mv.y, mv.z, 1);
        m.count = n + 1;
      }
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [carry, dummy, slots]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    // The last orb dropped is still tossed, though nothing is carried any more.
    const live = shown || (open && move.current.by === -1);
    g.visible = live;
    if (mesh.current) mesh.current.visible = !shownFormed;
    if (!live) {
      snapOrbFollow(follow, controller.x, ledge.y, controller.z, controller.heading);
      return;
    }
    const c = CONFIG.combine;
    const dt = Math.min(delta, MAX_DT);
    stepOrbFollow(follow, controller.x, ledge.y, controller.z, controller.heading, c.orbFollow, dt);
    const bob = prefersReducedMotion() ? 0 : poseOf(gait, CONFIG.character, pose).bob * c.orbBob;
    g.position.set(follow.x, follow.y + bob, follow.z);
    g.rotation.y = follow.heading;
    if (mesh.current && stepOrbMove(move.current, mesh.current, dummy, dt)) keepMoving(follow);
  });

  return (
    <>
      <group ref={group} visible={false}>
        <instancedMesh
          ref={mesh}
          args={[geometry, material, CARRY_LIMIT.atoms]}
          frustumCulled={false}
        />
        <FormedModel compound={shownFormed} clock={clock} />
      </group>
      <FormArcs compound={shownFormed} clock={clock} />
    </>
  );
}
