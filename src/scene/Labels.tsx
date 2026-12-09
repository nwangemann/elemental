import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  ShaderMaterial,
  TextureLoader,
  UniformsLib,
  UniformsUtils,
  type Texture,
} from 'three';
import atlasUrl from '../assets/label-atlas.png';
import atlasMetrics from '../assets/label-atlas.json';
import { easeLevel, tileTop, type Activation } from '../core/activation.ts';
import { CONFIG } from '../core/config.ts';
import { ELEMENTS } from '../core/elements/index.ts';
import {
  labelInstances,
  type AtlasMetrics,
  type LabelInstances,
  type LabelSpec,
} from '../core/labelLayout.ts';
import { LAYOUT, TILES } from '../core/layout.ts';
import type { ShownDim } from '../core/lens.ts';
import { LABEL_COLOR, LABEL_LIGHT } from '../core/palette.ts';
import { themeFor } from '../core/themes.ts';

// JSON imports widen tuples to arrays; `npm run atlas` writes this file to `AtlasMetrics`.
const METRICS = atlasMetrics as unknown as AtlasMetrics;

/** Tiles whose label turns light as they wake (`Theme.lightLabel`). */
const LIGHT = ELEMENTS.map((e) => themeFor(e).lightLabel === true);

const VERTEX = /* glsl */ `
attribute vec4 aRect;
attribute vec4 aUv;
attribute float aTop;
attribute float aDim;
attribute float aInk;
varying vec2 vUv;
varying float vDim;
varying float vInk;
#include <fog_pars_vertex>
void main() {
  vUv = mix(aUv.xy, aUv.zw, position.xy);
  vDim = aDim;
  vInk = aInk;
  vec3 world = vec3(mix(aRect.x, aRect.z, position.x), aTop, mix(aRect.y, aRect.w, position.y));
  vec4 mvPosition = modelViewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

// `w` is half a screen pixel of field either side of the edge: crisp when near, soft when far.
// (Noted here, not in the GLSL: a shader comment ships in the bundle.)
const FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
uniform vec3 uColor;
uniform vec3 uLight;
uniform float uDimFade;
varying vec2 vUv;
varying float vDim;
varying float vInk;
#include <fog_pars_fragment>
void main() {
  float field = texture2D(uAtlas, vUv).r;
  float w = max(fwidth(field) * 0.5, 1e-4);
  float alpha = smoothstep(0.5 - w, 0.5 + w, field) * (1.0 - vDim * uDimFade);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(mix(uColor, uLight, vInk), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** One shared atlas texture: loaded once, kept for the app's life (remounts reuse it). */
let atlas: Texture | undefined;
function atlasTexture(): Texture {
  if (atlas) return atlas;
  atlas = new TextureLoader().load(atlasUrl);
  atlas.flipY = false;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.magFilter = LinearFilter;
  return atlas;
}

/** Symbol centred on each tile, atomic number in its top-left corner. */
function tileLabels(): LabelSpec[] {
  const corner = LAYOUT.tileSize / 2 - CONFIG.labels.numberInset;
  return TILES.flatMap((tile) => {
    const i = tile.number - 1;
    return [
      {
        tile: i,
        text: ELEMENTS[i]!.symbol,
        size: CONFIG.labels.symbolSize,
        anchorX: 'center',
        anchorY: 'middle',
        x: tile.x,
        z: tile.z + 0.06,
      },
      {
        tile: i,
        text: String(tile.number),
        size: CONFIG.labels.numberSize,
        anchorX: 'left',
        anchorY: 'top',
        x: tile.x - corner,
        z: tile.z - corner,
      },
    ] satisfies LabelSpec[];
  });
}

/** Writes each glyph's height (its tile's top plus the lift); only dirty tiles unless `all`. */
function writeTops(
  top: Float32Array,
  glyphs: LabelInstances,
  activation: Activation,
  all: boolean,
): void {
  for (let g = 0; g < glyphs.count; g++) {
    const i = glyphs.tile[g]!;
    if (all || activation.dirty[i]) top[g] = tileTop(activation, i) + CONFIG.labels.lift;
  }
}

/** Writes each glyph's ink, 0 dark to 1 light: a light-label tile's follows how awake it is. */
function writeInks(
  ink: Float32Array,
  glyphs: LabelInstances,
  activation: Activation,
  all: boolean,
): void {
  for (let g = 0; g < glyphs.count; g++) {
    const i = glyphs.tile[g]!;
    if (LIGHT[i] && (all || activation.dirty[i])) ink[g] = easeLevel(activation.levels[i]!);
  }
}

/** Copies each glyph's tile's dim, as the tiles draw it. */
function writeDims(out: Float32Array, glyphs: LabelInstances, dim: ShownDim): void {
  for (let g = 0; g < glyphs.count; g++) out[g] = dim.levels[glyphs.tile[g]!]!;
}

function createLabelMesh(glyphs: LabelInstances, activation: Activation): Mesh {
  const geometry = new InstancedBufferGeometry();
  // A unit quad in (x, y) = (across, down the text); the shader maps it onto each glyph's rect.
  geometry.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aRect', new InstancedBufferAttribute(glyphs.rect, 4));
  geometry.setAttribute('aUv', new InstancedBufferAttribute(glyphs.uv, 4));
  const top = new Float32Array(glyphs.count);
  writeTops(top, glyphs, activation, true);
  geometry.setAttribute('aTop', new InstancedBufferAttribute(top, 1).setUsage(DynamicDrawUsage));
  const dims = new InstancedBufferAttribute(new Float32Array(glyphs.count), 1);
  geometry.setAttribute('aDim', dims.setUsage(DynamicDrawUsage));
  const ink = new Float32Array(glyphs.count);
  writeInks(ink, glyphs, activation, true);
  geometry.setAttribute('aInk', new InstancedBufferAttribute(ink, 1).setUsage(DynamicDrawUsage));
  geometry.instanceCount = glyphs.count;

  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uColor: { value: new Color(LABEL_COLOR) },
        uLight: { value: new Color(LABEL_LIGHT) },
        uAtlas: { value: null },
        uDimFade: { value: CONFIG.labels.dimFade },
      },
    ]),
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  // UniformsUtils.merge clones values; the texture must be the shared one.
  material.uniforms.uAtlas!.value = atlasTexture();

  const mesh = new Mesh(geometry, material);
  // Glyph positions live in instance attributes, so three's bounds cannot see them; the labels
  // cover the table and are drawn whenever it is. They are never a tap target either.
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

/**
 * Symbol and atomic number on every tile, drawn from a baked signed-distance-field atlas
 * (`npm run atlas`, ADR 0013) as one instanced quad per glyph: one draw call, nothing fetched but
 * the atlas image, no workers. Each glyph knows its tile and rides it: its height is a per-instance
 * attribute rewritten for dirty tiles, and so is its ink: dark, or light on a tile that wakes dark
 * (`Theme.lightLabel`). A label fades with its tile's dim (`dim`, which `Tiles`
 * writes; `CONFIG.labels.dimFade`), copied per glyph only when the tiles rewrote it.
 */
export function Labels({ activation, dim }: { activation: Activation; dim: ShownDim }) {
  const glyphs = useMemo(() => labelInstances(METRICS, tileLabels()), []);
  const mesh = useMemo(() => createLabelMesh(glyphs, activation), [glyphs, activation]);

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as ShaderMaterial).dispose();
    },
    [mesh],
  );

  // The version the glyphs last copied; −1 so the first frame copies whatever is there.
  const seen = useRef(-1);

  useFrame(() => {
    if (seen.current !== dim.version) {
      seen.current = dim.version;
      const dims = mesh.geometry.getAttribute('aDim') as InstancedBufferAttribute;
      writeDims(dims.array as Float32Array, glyphs, dim);
      dims.needsUpdate = true;
    }
    if (!activation.anyDirty) return;
    const top = mesh.geometry.getAttribute('aTop') as InstancedBufferAttribute;
    writeTops(top.array as Float32Array, glyphs, activation, false);
    top.needsUpdate = true;
    const ink = mesh.geometry.getAttribute('aInk') as InstancedBufferAttribute;
    writeInks(ink.array as Float32Array, glyphs, activation, false);
    ink.needsUpdate = true;
  });

  return <primitive object={mesh} />;
}
