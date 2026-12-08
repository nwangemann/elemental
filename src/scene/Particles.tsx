import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  InstancedBufferAttribute,
  MeshBasicMaterial,
  SphereGeometry,
  type InstancedMesh,
} from 'three';
import { restTop, type Activation } from '../core/activation.ts';
import { CONFIG } from '../core/config.ts';
import { ELEMENTS } from '../core/elements/index.ts';
import { LAYOUT, TILES } from '../core/layout.ts';
import { linearRgb } from '../core/palette.ts';
import {
  createParticlePool,
  dueParticles,
  emitParticles,
  particleScale,
  stepParticles,
  type ParticlePool,
} from '../core/particles.ts';
import { THEMES } from '../core/themes.ts';

/** Each tile's particle preset and its colour in linear light. */
const PRESETS = ELEMENTS.map((e) => THEMES[e.category].particles);
const COLOURS = PRESETS.map((p) => linearRgb(p.color));
/** Particles start inside the tile's edge, so none is born hanging over the gap. */
const REACH = LAYOUT.tileSize * 0.4;
/** The longest step simulated in one frame, so a slow frame does not fling particles away. */
const MAX_DT = 0.1;

/** What the pacer reads: true while a burst is still in the air. */
export interface ParticleFlag {
  moving: boolean;
}

/** What `Particles` keeps between frames. */
interface Emitter {
  pool: ParticlePool;
  /** The tile the last burst came from (its index), -1 for none. */
  tile: number;
  /** Seconds of the last burst still to run, and the trickle's unpaid fraction. */
  burst: number;
  owed: { value: number };
}

/** Writes the live particles' places and sizes into the mesh's instance matrices. */
function writeParticles(pool: ParticlePool, out: Float32Array): void {
  for (let i = 0; i < pool.count; i++) {
    const s = pool.size[i]! * particleScale(pool.age[i]!, pool.life[i]!);
    const at = i * 16;
    out[at] = out[at + 5] = out[at + 10] = s;
    out[at + 12] = pool.position[i * 3]!;
    out[at + 13] = pool.position[i * 3 + 1]!;
    out[at + 14] = pool.position[i * 3 + 2]!;
    out[at + 15] = 1;
  }
}

/** One frame of the emitter: a burst when the figure's tile changes, the trickle, then motion. */
function stepEmitter(e: Emitter, activation: Activation, flag: ParticleFlag, delta: number): void {
  const dt = Math.min(delta, MAX_DT);
  const tile = activation.current === null ? -1 : activation.current - 1;
  const amount = CONFIG.particles.amount;
  const emit = (count: number) => {
    const at = TILES[tile]!;
    emitParticles(
      e.pool,
      PRESETS[tile]!,
      COLOURS[tile]!,
      at.x,
      // Where the top will be once the tile has risen: born lower, a burst would start inside it.
      restTop(activation, tile) + CONFIG.tiles.rise,
      at.z,
      REACH,
      count,
      Math.random,
    );
  };
  if (tile !== e.tile) {
    e.tile = tile;
    e.owed.value = 0;
    if (tile >= 0) {
      emit(PRESETS[tile]!.burst * amount);
      e.burst = PRESETS[tile]!.life;
    }
  } else if (tile >= 0) emit(dueParticles(e.owed, PRESETS[tile]!.rate * amount, dt));
  e.burst = Math.max(0, e.burst - dt);
  flag.moving = e.burst > 0;
  stepParticles(e.pool, dt);
}

/**
 * Family particles (ADR 24): the tile the figure wakes gives off a burst of its family's
 * particles (`Theme.particles`), then a sparse trickle while the figure stays. One pooled
 * instanced mesh of tiny solids that fade by shrinking: one draw call while any are alive, none
 * at rest. The instance colours are the pool's own array. A burst sets `flag.moving` for its
 * life so `FramePacer` keeps frames coming; the trickle rides whatever frames arrive. Nothing
 * is emitted with reduced motion. A tuning-panel change remounts it, like the tiles.
 */
export function Particles({ activation, flag }: { activation: Activation; flag: ParticleFlag }) {
  const mesh = useRef<InstancedMesh>(null);
  const emitter = useMemo<Emitter>(
    () => ({
      pool: createParticlePool(CONFIG.particles.pool),
      tile: -1,
      burst: 0,
      owed: { value: 0 },
    }),
    [],
  );
  const geometry = useMemo(() => new SphereGeometry(1, 6, 4), []);
  const material = useMemo(() => new MeshBasicMaterial({ toneMapped: false }), []);
  const reduced = useMemo(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    [],
  );
  useEffect(() => {
    const m = mesh.current;
    if (m) m.instanceColor = new InstancedBufferAttribute(emitter.pool.color, 3);
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [emitter, geometry, material]);

  useFrame((_, delta) => {
    const m = mesh.current;
    if (!m || reduced) return;
    const { pool } = emitter;
    if (pool.count === 0 && activation.current === null && emitter.tile < 0) return;
    stepEmitter(emitter, activation, flag, delta);
    m.count = pool.count;
    m.visible = pool.count > 0;
    if (pool.count === 0) return;
    writeParticles(pool, m.instanceMatrix.array as Float32Array);
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, emitter.pool.capacity]}
      visible={false}
      frustumCulled={false}
    />
  );
}
