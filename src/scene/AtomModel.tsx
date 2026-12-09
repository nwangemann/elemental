import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type Group,
  type InstancedMesh,
} from 'three';
import {
  MAX_ELECTRONS,
  MAX_NUCLEONS,
  MAX_SHELLS,
  appearDuration,
  electronPoints,
  electronRadius,
  nucleonCount,
  nucleonPoints,
  ringBasis,
  ringGrow,
  ringRadii,
} from '../core/atomModel.ts';
import { CONFIG } from '../core/config.ts';
import type { ControllerState } from '../core/controller.ts';
import { elementByNumber } from '../core/elements/index.ts';
import type { FormClock } from '../core/forming.ts';
import type { LedgeState } from '../core/ledge.ts';
import { themeFor } from '../core/themes.ts';
import { useAppStore, type AtomView } from '../state/store.ts';
import type { ParticleFlag } from './Particles.tsx';

const MAX_DT = 0.1;
/** Inner shells and neutrons: a pale blue-white, so the accent marks the outer shell. */
const PALE = '#b9c8e6';
const NEUTRON = '#aeb8c8';

/** What one element's model needs, built when the element changes. */
interface Plan extends AtomView {
  nucleons: number;
  accent: string;
}

function planFor(view: AtomView): Plan {
  const e = elementByNumber(view.number);
  return { ...view, nucleons: nucleonCount(view.number), accent: e ? themeFor(e).accent : PALE };
}

/** The model's clock: seconds since it appeared, and the element it appeared for. */
interface Shown {
  t: number;
  number: number;
}

/** Writes instance `i` as a sphere of radius `s` at (x, y, z), straight into the matrix array. */
function place(m: InstancedMesh, i: number, x: number, y: number, z: number, s: number): void {
  const a = m.instanceMatrix.array;
  const o = i * 16;
  a.fill(0, o, o + 16);
  a[o] = a[o + 5] = a[o + 10] = s;
  a[o + 12] = x;
  a[o + 13] = y;
  a[o + 14] = z;
  a[o + 15] = 1;
}

/** Restarts the model's clock for a new element, or when it comes back into view. */
function restart(shown: Shown, number: number): void {
  shown.t = 0;
  shown.number = number;
}

function setMoving(flag: ParticleFlag, moving: boolean): void {
  flag.moving = moving;
}

interface Scratch {
  radii: Float32Array;
  grow: Float32Array;
  points: Float32Array;
  basis: Float32Array;
}

/** One frame of the model: advances its clock and writes the rings' and electrons' matrices. */
function draw(
  plan: Plan,
  s: Shown,
  scratch: Scratch,
  g: Group,
  e: InstancedMesh,
  r: InstancedMesh,
  n: InstancedMesh | null,
  faint: MeshBasicMaterial,
  controller: ControllerState,
  ledge: LedgeState,
  reduced: boolean,
  delta: number,
): void {
  const p = CONFIG.atom;
  if (s.number !== plan.number) restart(s, plan.number);
  s.t += Math.min(delta, MAX_DT);
  // Reduced motion: every ring in place, nothing turning.
  const t = reduced ? 0 : s.t;
  const grown = reduced ? appearDuration(MAX_SHELLS, p) : s.t;
  g.position.set(controller.x, ledge.y + p.lift, controller.z);
  g.rotation.y = t * p.spin;
  const { radii, grow, points, basis } = scratch;
  const shells = plan.shells;
  ringRadii(shells.length, p, radii);
  const ringArray = r.instanceMatrix.array;
  for (let i = 0; i < shells.length; i++) {
    grow[i] = ringGrow(i, grown, p);
    ringBasis(i, t, p, basis);
    const size = Math.max(radii[i]! * grow[i]!, 1e-4);
    const o = i * 16;
    ringArray.fill(0, o, o + 16);
    // The torus lies in its own x–y plane: its axes become the ring's u, v and n.
    for (let c = 0; c < 3; c++)
      for (let k = 0; k < 3; k++) ringArray[o + c * 4 + k] = basis[c * 3 + k]! * size;
    ringArray[o + 15] = 1;
  }
  r.instanceMatrix.needsUpdate = true;
  electronPoints(shells, radii, grow, t, p, points);
  let k = 0;
  for (let i = 0; i < shells.length; i++) {
    const size = Math.max(electronRadius(shells[i]!, radii[i]!, p) * Math.min(1, grow[i]!), 1e-4);
    for (let j = 0; j < shells[i]!; j++, k++)
      place(e, k, points[k * 3]!, points[k * 3 + 1]!, points[k * 3 + 2]!, size);
  }
  e.instanceMatrix.needsUpdate = true;
  faint.opacity = p.ringOpacity;
  n?.scale.setScalar(Math.max(grow[0]!, 1e-4));
}

/**
 * The atom overhead (ADR 26): while the element panel shows its Atom tab, the element's shells
 * float over the figure as a turning model (`core/atomModel.ts`): a nucleus cluster, one tilted
 * ring per shell and every electron running round its ring, the outer shell in the element's
 * accent. It springs out ring by ring, rides with the figure and turns for as long as the tab
 * shows; a formed compound takes its place while Combine holds one up. Three instanced meshes
 * (nucleons, electrons, rings), drawn only while shown. Reduced motion: in place at once and
 * still. Sets `flag.moving` while it turns, so `FramePacer` keeps frames coming. Loaded as its
 * own chunk the first time the tab shows.
 */
export default function AtomModel({
  controller,
  ledge,
  form,
  flag,
}: {
  controller: ControllerState;
  ledge: LedgeState;
  /** Combine's form clock: a formed compound has the place over the head. */
  form: FormClock;
  flag: ParticleFlag;
}) {
  const view = useAppStore((s) => s.atomView);
  const plan = useMemo(() => (view ? planFor(view) : null), [view]);
  const group = useRef<Group>(null);
  const nucleons = useRef<InstancedMesh>(null);
  const electrons = useRef<InstancedMesh>(null);
  const rings = useRef<InstancedMesh>(null);
  const sphere = useMemo(() => new SphereGeometry(1, 12, 8), []);
  const torus = useMemo(() => new TorusGeometry(1, CONFIG.atom.ringTube, 6, 64), []);
  const lit = useMemo(() => new MeshStandardMaterial({ roughness: 0.4 }), []);
  const bright = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  const faint = useMemo(
    () => new MeshBasicMaterial({ toneMapped: false, transparent: true, depthWrite: false }),
    [],
  );
  const shown = useRef<Shown>({ t: 0, number: 0 });
  const scratch = useMemo<Scratch>(
    () => ({
      radii: new Float32Array(MAX_SHELLS),
      grow: new Float32Array(MAX_SHELLS),
      points: new Float32Array(MAX_ELECTRONS * 3),
      basis: new Float32Array(9),
    }),
    [],
  );

  useEffect(
    () => () => {
      sphere.dispose();
      torus.dispose();
      lit.dispose();
      bright.dispose();
      faint.dispose();
      setMoving(flag, false);
    },
    [sphere, torus, lit, bright, faint, flag],
  );

  // Colours, counts and the nucleus change only with the element.
  useEffect(() => {
    const [n, e, r] = [nucleons.current, electrons.current, rings.current];
    if (!n || !e || !r || !plan) return;
    const p = CONFIG.atom;
    const accent = new Color(plan.accent);
    const pale = new Color(PALE);
    const neutron = new Color(NEUTRON);
    nucleonPoints(plan.nucleons, p, scratch.points);
    for (let k = 0; k < plan.nucleons; k++) {
      const s = scratch.points;
      place(n, k, s[k * 3]!, s[k * 3 + 1]!, s[k * 3 + 2]!, p.nucleon);
      n.setColorAt(k, k % 2 ? neutron : accent);
    }
    n.count = plan.nucleons;
    let k = 0;
    plan.shells.forEach((count, i) => {
      r.setColorAt(i, i === plan.valence ? accent : pale);
      for (let j = 0; j < count; j++) e.setColorAt(k++, i === plan.valence ? accent : pale);
    });
    e.count = k;
    r.count = plan.shells.length;
    n.instanceMatrix.needsUpdate = true;
    for (const m of [n, e, r]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [plan, scratch]);

  useFrame((_, delta) => {
    const g = group.current;
    const [e, r] = [electrons.current, rings.current];
    if (!g || !e || !r) return;
    const live = plan !== null && form.id === null;
    g.visible = live;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    setMoving(flag, live && !reduced);
    const s = shown.current;
    if (!live) {
      s.number = 0;
      return;
    }
    draw(plan, s, scratch, g, e, r, nucleons.current, faint, controller, ledge, reduced, delta);
  });

  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={nucleons} args={[sphere, lit, MAX_NUCLEONS]} frustumCulled={false} />
      <instancedMesh ref={electrons} args={[sphere, bright, MAX_ELECTRONS]} frustumCulled={false} />
      <instancedMesh ref={rings} args={[torus, faint, MAX_SHELLS]} frustumCulled={false} />
    </group>
  );
}
