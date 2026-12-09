import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  type BufferAttribute,
  type InterleavedBufferAttribute,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Object3D,
  PMREMGenerator,
  type InstancedMesh,
  type MeshStandardMaterial,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { easeLevel, tileTop, type Activation } from '../core/activation.ts';
import { CONFIG } from '../core/config.ts';
import { eraGrey, type EraEase } from '../core/discovery.ts';
import { ELEMENTS } from '../core/elements/index.ts';
import { NO_FILTERS, type Filters } from '../core/explorer.ts';
import {
  filterDim,
  mergeDim,
  takeDimLayer,
  type DimLayer,
  type ShownDim,
  shownDim,
  stepDim,
  tintAt,
  type TintEase,
} from '../core/lens.ts';
import { linearRgb, type Rgb } from '../core/palette.ts';
import { LAYOUT, TILES } from '../core/layout.ts';
import type { PhaseEase } from '../core/temperature.ts';
import { surfaceAt, themeFor } from '../core/themes.ts';
import { useAppStore } from '../state/store.ts';
import {
  createTileMaterial,
  DIM_ATTRIBUTE,
  GLOW_COLOR_ATTRIBUTE,
  PHASE_ATTRIBUTE,
  SURFACE_ATTRIBUTE,
  updateTileMaterial,
} from './tileMaterial.ts';

const THEME_OF_TILE = ELEMENTS.map(themeFor);
/**
 * The colour each tile wakes into, in linear light: its family colour, or a hero's own (ADR 25).
 * The tile underfoot blends to it from its resting colour or its lens tint.
 */
const THEME_COLOURS = new Float32Array(
  THEME_OF_TILE.flatMap((t) => {
    const { r, g, b } = linearRgb(t.wake);
    return [r, g, b];
  }),
);
const TINT: Rgb = { r: 0, g: 0, b: 0 };

/** Writes tile i's instance colour: its colour-lens tint, back toward its theme as it wakes. */
function writeColour(out: Float32Array, tint: TintEase, activation: Activation, i: number): void {
  tintAt(tint, THEME_COLOURS, i, easeLevel(activation.levels[i]!), TINT);
  out[i * 3] = TINT.r;
  out[i * 3 + 1] = TINT.g;
  out[i * 3 + 2] = TINT.b;
}

const prefersReducedMotion = (): boolean =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Each tile's dim: where it is now, what the explorer's filters want, and the target, the
 * stronger of the filters and combine mode's suggestions (`DimLayer`).
 */
interface Dim {
  levels: Float32Array;
  /** Each tile's candidate highlight as shown, eased toward the layer's `glow`. */
  glow: Float32Array;
  filter: Float32Array;
  targets: Float32Array;
  moving: boolean;
}

/** Dim state that starts at its targets: tiles already dimmed on mount appear dimmed. */
function createDim(filters: Filters, suggest: DimLayer | null): Dim {
  const filter = filterDim(ELEMENTS, filters);
  const targets = suggest
    ? mergeDim(filter, suggest, new Float32Array(filter.length))
    : filter.slice();
  return {
    levels: targets.slice(),
    glow: new Float32Array(filter.length),
    filter,
    targets,
    moving: true,
  };
}

const EMPTY_DIM = createDim(NO_FILTERS, null);

/**
 * Writes every tile's shown dim into the `aDim` buffer: the strongest of the filters' dim, the
 * temperature lens's unknown dim (`CONFIG.tiles.unknownDim` of it) and the discovery lens's grey
 * (`CONFIG.tiles.eraDim` of it), lifted as the tile wakes. `shown.levels` is that buffer, which
 * the labels read too.
 */
function writeDim(
  shown: ShownDim,
  dim: Dim,
  phase: PhaseEase,
  era: EraEase,
  activation: Activation,
): void {
  const { unknownDim, eraDim } = CONFIG.tiles;
  const out = shown.levels;
  shown.version++;
  for (let i = 0; i < out.length; i++) {
    const level = Math.max(
      dim.levels[i]!,
      phase.unknown[i]! * unknownDim,
      eraGrey(era.levels[i]!) * eraDim,
    );
    out[i] = shownDim(level, easeLevel(activation.levels[i]!));
  }
}

/** Copies the temperature lens's shown phase into the `aPhase` buffer. */
function writePhase(
  attribute: BufferAttribute | InterleavedBufferAttribute,
  phase: PhaseEase,
): void {
  (attribute.array as Float32Array).set(phase.levels);
  attribute.needsUpdate = true;
}

function writeTile(m: InstancedMesh, dummy: Object3D, activation: Activation, i: number): void {
  const tile = TILES[i]!;
  const top = tileTop(activation, i);
  dummy.position.set(tile.x, top / 2, tile.z);
  dummy.scale.set(1, top / CONFIG.tiles.height, 1);
  dummy.updateMatrix();
  m.setMatrixAt(i, dummy.matrix);
}

/**
 * Writes tile i's surface: its family's look by how awake it is, or combine mode's candidate
 * highlight (`glow`, 0–1) where that is the stronger light. `pulse` is how deep a highlight breathes.
 */
function writeSurface(
  surface: Float32Array,
  activation: Activation,
  glow: Float32Array,
  pulse: number,
  i: number,
): void {
  const { roughness, metalness, restMix } = CONFIG.tiles;
  const at = i * 4;
  surfaceAt(
    THEME_OF_TILE[i]!.awake,
    { roughness, metalness },
    restMix,
    easeLevel(activation.levels[i]!),
    surface,
    at,
  );
  const lit = glow[i]! * CONFIG.combine.highlightGlow;
  if (lit <= surface[at + 2]!) return;
  surface[at + 2] = lit;
  surface[at + 3] = Math.max(surface[at + 3]!, pulse);
}

/** Where the scene keeps the tiles' mesh for the showcase mesh to read (ADR 28). */
export interface TilesHandle {
  mesh: InstancedMesh | null;
}

function setHandle(handle: TilesHandle, mesh: InstancedMesh | null): void {
  handle.mesh = mesh;
}

/** A procedural studio environment (three's `RoomEnvironment`), prefiltered for reflections. */
function createStudioEnvironment(gl: WebGLRenderer): Texture {
  const pmrem = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const texture = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  return texture;
}

/** The tile box plus its per-instance surface (dynamic) and glow colour (fixed) attributes. */
function createTileGeometry(dimLevels: Float32Array): BoxGeometry {
  const geometry = new BoxGeometry(LAYOUT.tileSize, CONFIG.tiles.height, LAYOUT.tileSize);
  const surface = new InstancedBufferAttribute(new Float32Array(TILES.length * 4), 4);
  const glow = new Float32Array(TILES.length * 3);
  const color = new Color();
  for (let i = 0; i < TILES.length; i++)
    color.set(THEME_OF_TILE[i]!.awake.glowColor).toArray(glow, i * 3);
  geometry.setAttribute(SURFACE_ATTRIBUTE, surface.setUsage(DynamicDrawUsage));
  geometry.setAttribute(GLOW_COLOR_ATTRIBUTE, new InstancedBufferAttribute(glow, 3));
  const dim = new InstancedBufferAttribute(dimLevels, 1);
  geometry.setAttribute(DIM_ATTRIBUTE, dim.setUsage(DynamicDrawUsage));
  const phase = new InstancedBufferAttribute(new Float32Array(TILES.length), 1);
  geometry.setAttribute(PHASE_ATTRIBUTE, phase.setUsage(DynamicDrawUsage));
  return geometry;
}

/**
 * All 118 tiles in one instanced mesh: one draw call. Each tile takes its family's theme
 * (`core/themes.ts`): the base colour, and a surface (roughness, metalness, glow) that blends from
 * a shared resting look into the family's awake look as the tile activates. An active tile also
 * rises by stretching upward from the ground, so no gap opens under it. Only dirty tiles are
 * rewritten. Metals reflect a procedural studio environment (three's `RoomEnvironment`), set on
 * this material only, so nothing is downloaded and the rest of the scene is lit as before.
 * Tiles the explorer's filters exclude, and while carrying in combine mode the tiles that lead
 * nowhere (`suggest`, partly for weak suggestions), fade to a grey, darker look (`aDim`, `core/lens.ts`) over
 * `CONFIG.tiles.dimDuration` (at once with reduced motion); the tile underfoot keeps its colour.
 * Combine's candidates also glow by how much they lead to (the layer's `glow`, eased like the dim
 * and written into the same per-tile glow a waking tile uses; steady with reduced motion).
 * Instance colours come from the colour lens's `tint` (`ColourLens`): all of them while it eases,
 * otherwise only tiles whose activation changed, since the tile underfoot blends back to its theme.
 * The temperature lens's `phase` (`TemperatureLens`) fills `aPhase`, which fades gas tiles by a
 * screen door and ripples liquid ones (`CONFIG.tiles.ripple`, off with reduced motion), and dims
 * tiles whose state is unknown; both attributes are rewritten only while it moves. The discovery
 * lens's `era` (`DiscoveryLens`) greys tiles not yet discovered through the same dim; their sink
 * comes through `tileTop`.
 */
export function Tiles({
  activation,
  tint,
  phase,
  era,
  suggest,
  shown,
  handle,
}: {
  activation: Activation;
  tint: TintEase;
  phase: PhaseEase;
  era: EraEase;
  /** Combine mode's suggestion dim and candidate glow, written by `Suggestions`. */
  suggest: DimLayer;
  /** The dim as drawn, written here every time it changes and read by `Labels`. */
  shown: ShownDim;
  /** Given the tiles' mesh while it is mounted, so the showcase mesh can copy a tile (ADR 28). */
  handle: TilesHandle;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const gl = useThree((s) => s.gl);

  const material = useMemo(() => createTileMaterial(createStudioEnvironment(gl)), [gl]);
  const geometry = useMemo(() => createTileGeometry(shown.levels), [shown]);
  const dimRef = useRef<Dim>(EMPTY_DIM);

  // Targets come from the store's filters now and whenever the player changes one; no re-render.
  useEffect(() => {
    dimRef.current = createDim(useAppStore.getState().lens.filters, suggest);
    return useAppStore.subscribe((s, prev) => {
      if (s.lens.filters === prev.lens.filters) return;
      const dim = dimRef.current;
      filterDim(ELEMENTS, s.lens.filters, dim.filter);
      mergeDim(dim.filter, suggest, dim.targets);
      dim.moving = true;
    });
  }, [suggest]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.envMap?.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    const dim = dimRef.current;
    if (takeDimLayer(dim.filter, suggest, dim.targets)) dim.moving = true;
    const { dimDuration } = CONFIG.tiles;
    const reduced = prefersReducedMotion();
    updateTileMaterial(m.material as MeshStandardMaterial, clock.elapsedTime, reduced);
    const dimChanged = dim.moving;
    if (dim.moving) {
      const duration = reduced ? 0 : dimDuration;
      const glowing = stepDim(dim.glow, suggest.glow, dt, duration);
      dim.moving = stepDim(dim.levels, dim.targets, dt, duration) || glowing;
    }
    if (dimChanged || phase.moved || era.moved || activation.anyDirty) {
      writeDim(shown, dim, phase, era, activation);
      m.geometry.getAttribute(DIM_ATTRIBUTE).needsUpdate = true;
    }
    if (phase.moved) writePhase(m.geometry.getAttribute(PHASE_ATTRIBUTE), phase);
    const colours = m.instanceColor;
    if (colours && (tint.moved || activation.anyDirty)) {
      const out = colours.array as Float32Array;
      for (let i = 0; i < TILES.length; i++)
        if (tint.moved || activation.dirty[i]) writeColour(out, tint, activation, i);
      colours.needsUpdate = true;
    }
    if (!activation.anyDirty && !dimChanged) return;
    const surface = m.geometry.getAttribute(SURFACE_ATTRIBUTE) as InstancedBufferAttribute;
    const pulse = reduced ? 0 : CONFIG.combine.highlightPulse;
    for (let i = 0; i < TILES.length; i++) {
      if (activation.dirty[i]) writeTile(m, dummy, activation, i);
      if (activation.dirty[i] || dimChanged)
        writeSurface(surface.array as Float32Array, activation, dim.glow, pulse, i);
    }
    if (activation.anyDirty) m.instanceMatrix.needsUpdate = true;
    surface.needsUpdate = true;
  });

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const surface = m.geometry.getAttribute(SURFACE_ATTRIBUTE) as InstancedBufferAttribute;
    const color = new Color();
    for (let i = 0; i < TILES.length; i++) {
      writeTile(m, dummy, activation, i);
      writeSurface(surface.array as Float32Array, activation, dimRef.current.glow, 0, i);
      m.setColorAt(i, color); // creates `instanceColor`; the tint writes the real colour below
      writeColour(m.instanceColor!.array as Float32Array, tint, activation, i);
    }
    writeDim(shown, dimRef.current, phase, era, activation);
    m.geometry.getAttribute(DIM_ATTRIBUTE).needsUpdate = true;
    writePhase(m.geometry.getAttribute(PHASE_ATTRIBUTE), phase);
    m.instanceMatrix.needsUpdate = true;
    surface.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    setHandle(handle, m);
    return () => setHandle(handle, null);
  }, [activation, dummy, tint, phase, era, shown, handle]);

  // The height lens moves tiles after the bounds are computed; the table is always in view anyway.
  return (
    <instancedMesh ref={mesh} args={[geometry, material, TILES.length]} frustumCulled={false} />
  );
}
