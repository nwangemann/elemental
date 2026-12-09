import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  type InstancedMesh,
  type MeshPhysicalMaterial,
  type MeshStandardMaterial,
} from 'three';
import type { Activation } from '../core/activation.ts';
import { CONFIG } from '../core/config.ts';
import { ELEMENTS } from '../core/elements/index.ts';
import { LAYOUT } from '../core/layout.ts';
import { createShowcase, placeShowcase, showcasePhase, showcaseValue } from '../core/showcase.ts';
import { themeFor } from '../core/themes.ts';
import type { TilesHandle } from './Tiles.tsx';
import {
  createTileMaterial,
  DIM_ATTRIBUTE,
  GLOW_COLOR_ATTRIBUTE,
  PHASE_ATTRIBUTE,
  setTileRelief,
  SURFACE_ATTRIBUTE,
  updateTileMaterial,
} from './tileMaterial.ts';

const SHOWCASE_OF_TILE = ELEMENTS.map((element) => themeFor(element).showcase);
/** The per-instance attributes copied from the tiles, with the width of each. */
const COPIED = [
  [SURFACE_ATTRIBUTE, 4],
  [GLOW_COLOR_ATTRIBUTE, 3],
  [DIM_ATTRIBUTE, 1],
] as const;

const prefersReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** One tile's worth of the tiles' geometry: the same box, and one instance of each attribute. */
function createShowcaseGeometry(): BoxGeometry {
  const geometry = new BoxGeometry(LAYOUT.tileSize, CONFIG.tiles.height, LAYOUT.tileSize);
  for (const [name, size] of [...COPIED, [PHASE_ATTRIBUTE, 1] as const])
    geometry.setAttribute(
      name,
      new InstancedBufferAttribute(new Float32Array(size), size).setUsage(DynamicDrawUsage),
    );
  return geometry;
}

/** Copies instance `from` of `source` into the single instance of `target`. */
function copyInstance(
  target: InstancedBufferAttribute,
  source: InstancedBufferAttribute,
  from: number,
  size: number,
): void {
  const array = source.array as Float32Array;
  (target.array as Float32Array).set(array.subarray(from * size, (from + 1) * size));
  target.needsUpdate = true;
}

/** How far the showcase stands out from the tile it covers, in world units: under the label's lift. */
const SKIN = 0.001;

/** Grows a tile's matrix (a scale and a place, no rotation) by `SKIN` on the top and each side. */
function inflate(matrix: Float32Array): void {
  const grow = 1 + (2 * SKIN) / LAYOUT.tileSize;
  matrix[0]! *= grow;
  matrix[10]! *= grow;
  matrix[5]! += SKIN / CONFIG.tiles.height;
  matrix[13]! += SKIN / 2;
}

/**
 * The showcase mesh (ADR 28): one more tile, drawn over the tile under the figure with a physical
 * material, so that tile can have relief (a dome, facets, a liquid top), a clear coat and
 * iridescence, which the tiles' shared material cannot give one instance. It is an instanced mesh of one instance with the
 * tiles' shader patch, and each frame it copies its tile's instance values from the tiles' own
 * buffers (`tiles`), so with its extras at nothing it is that tile exactly, under every lens; it
 * is a hair larger (`SKIN`), which puts it in front of the tile and still under the label. `placeShowcase` says which tile and how strongly, from the
 * activation alone. Hidden, and no draw call, unless the tile's theme names a `showcase`.
 * Mount it after `Tiles`. Its shader is compiled on the first frame, not on the first step.
 */
export function Showcase({ activation, tiles }: { activation: Activation; tiles: TilesHandle }) {
  const mesh = useRef<InstancedMesh>(null);
  const state = useMemo(() => createShowcase(), []);
  const geometry = useMemo(() => createShowcaseGeometry(), []);
  const material = useMemo(() => createTileMaterial(null, true), []);
  const compiled = useRef(false);

  useLayoutEffect(() => {
    mesh.current?.setColorAt(0, new Color()); // creates `instanceColor`
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose(); // the environment map is the tiles' to dispose
    },
    [geometry, material],
  );

  useFrame(({ clock, gl, camera, scene }) => {
    const m = mesh.current;
    const source = tiles.mesh;
    if (!m || !source?.instanceColor) return;
    const physical = m.material as MeshPhysicalMaterial;
    const sourceMaterial = source.material as MeshStandardMaterial;
    if (physical.envMap !== sourceMaterial.envMap) {
      physical.envMap = sourceMaterial.envMap;
      physical.needsUpdate = true;
    }
    if (!compiled.current) {
      compiled.current = true;
      m.visible = true;
      gl.compile(m, camera, scene);
    }
    placeShowcase(state, activation.levels);
    const show = state.tile < 0 ? undefined : SHOWCASE_OF_TILE[state.tile];
    m.visible = show !== undefined && state.strength > 0;
    if (!show || !m.visible) return;
    const { tile, strength } = state;
    physical.clearcoat = showcaseValue(show.coat, strength);
    physical.clearcoatRoughness = show.coatRoughness;
    physical.iridescence = showcaseValue(show.iridescence, strength);
    physical.iridescenceThicknessMaximum = show.film;
    updateTileMaterial(physical, clock.elapsedTime, prefersReducedMotion());
    setTileRelief(physical, show.dome * strength, show.facets * strength);
    copyInstance(m.instanceMatrix, source.instanceMatrix, tile, 16);
    inflate(m.instanceMatrix.array as Float32Array);
    copyInstance(m.instanceColor!, source.instanceColor, tile, 3);
    for (const [name, size] of COPIED)
      copyInstance(
        m.geometry.getAttribute(name) as InstancedBufferAttribute,
        source.geometry.getAttribute(name) as InstancedBufferAttribute,
        tile,
        size,
      );
    const phase = m.geometry.getAttribute(PHASE_ATTRIBUTE) as InstancedBufferAttribute;
    phase.setX(
      0,
      showcasePhase(source.geometry.getAttribute(PHASE_ATTRIBUTE).getX(tile), show, strength),
    );
    phase.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, material, 1]}
      frustumCulled={false}
      visible={false}
    />
  );
}
