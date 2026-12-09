import { MeshPhysicalMaterial, MeshStandardMaterial, type IUniform, type Texture } from 'three';
import { CONFIG } from '../core/config.ts';

/** Per-instance attribute names the tile shader reads. */
export const SURFACE_ATTRIBUTE = 'aSurface';
export const GLOW_COLOR_ATTRIBUTE = 'aGlowColor';
export const DIM_ATTRIBUTE = 'aDim';
export const PHASE_ATTRIBUTE = 'aPhase';

export interface TileUniforms {
  uTime: IUniform<number>;
  uGlowScale: IUniform<number>;
  uPulseSpeed: IUniform<number>;
  uDimStrength: IUniform<number>;
  uGasFade: IUniform<number>;
  uRipple: IUniform<number>;
  uRippleSpeed: IUniform<number>;
  uDome: IUniform<number>;
  uFacets: IUniform<number>;
}

/**
 * The tiles' one material: a standard PBR material whose roughness, metalness and glow come per
 * instance instead of per material, so every family's surface fits in a single draw call.
 *
 * `aSurface` (vec4) is `[roughness, metalness, glow, pulse]`, written by `surfaceAt` from the
 * tile's activation; `aGlowColor` (vec3, linear) is the family's glow colour. The glow breathes
 * by `pulse` at `uPulseSpeed`. The shader is patched at the three chunks that set these values
 * (`roughnessmap_fragment`, `metalnessmap_fragment`, `emissivemap_fragment`), so lighting, fog
 * and tone mapping stay three's own. The environment map adds reflections only
 * (`lights_fragment_maps` drops its diffuse irradiance), so it makes metals read as metal without
 * paling every family colour. `aDim` (float, 0–1) greys and darkens a tile by `uDimStrength`
 * and fades its glow, for tiles the explorer's filters exclude (`core/lens.ts`) and tiles whose
 * state the temperature lens cannot tell. `aPhase` (float, 0 solid → 1 liquid → 2 gas) makes gas
 * tiles see-through by a screen door: a 4×4 ordered-dither pattern in screen space drops up to
 * `uGasFade` of their pixels, so they stay in the one opaque draw call with no sorting. Liquid
 * tiles (`aPhase` near 1) ripple: rings spreading from the centre of the top face, plus a slower
 * cross wave, tilt its normal by up to `uRipple` at `uRippleSpeed`. Shading only, no geometry, so
 * labels and footing are unchanged. `uDome` and `uFacets` tilt the top's normal too, outward from
 * the centre and by a fixed direction per cell of a triangle grid: relief for the showcase mesh,
 * 0 on the tiles themselves.
 *
 * With `physical` the same patch goes on a `MeshPhysicalMaterial`, for the showcase mesh (ADR 28):
 * fed a tile's instance values it draws that tile exactly, plus the clear coat and iridescence
 * only a physical material has.
 */
export function createTileMaterial(envMap: Texture | null): MeshStandardMaterial;
export function createTileMaterial(envMap: Texture | null, physical: true): MeshPhysicalMaterial;
export function createTileMaterial(envMap: Texture | null, physical = false): MeshStandardMaterial {
  const uniforms: TileUniforms = {
    uTime: { value: 0 },
    uGlowScale: { value: 1 },
    uPulseSpeed: { value: 0 },
    uDimStrength: { value: 0 },
    uGasFade: { value: 0 },
    uRipple: { value: 0 },
    uRippleSpeed: { value: 0 },
    uDome: { value: 0 },
    uFacets: { value: 0 },
  };
  const material = new (physical ? MeshPhysicalMaterial : MeshStandardMaterial)({ envMap });
  material.userData.uniforms = uniforms;
  material.customProgramCacheKey = () => 'elemental-tiles';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    // GLSL comments would ship in the bundle, so the notes on the shader text are kept here.
    // `vRipple` is the offset from the tile's centre in the ground plane, and 1 on the top face.
    // `BAYER` holds 4x4 ordered-dither thresholds, centred in (0, 1).
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 ${SURFACE_ATTRIBUTE};
attribute vec3 ${GLOW_COLOR_ATTRIBUTE};
attribute float ${DIM_ATTRIBUTE};
attribute float ${PHASE_ATTRIBUTE};
varying vec4 vSurface;
varying vec3 vGlowColor;
varying float vDim;
varying float vPhase;
varying vec3 vRipple;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vSurface = ${SURFACE_ATTRIBUTE};
vGlowColor = ${GLOW_COLOR_ATTRIBUTE};
vDim = ${DIM_ATTRIBUTE};
vPhase = ${PHASE_ATTRIBUTE};
#ifdef USE_INSTANCING
vRipple = vec3((instanceMatrix * vec4(position, 1.0)).xz - instanceMatrix[3].xz, step(0.5, normal.y));
#else
vRipple = vec3(position.xz, step(0.5, normal.y));
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform float uGlowScale;
uniform float uPulseSpeed;
uniform float uDimStrength;
uniform float uGasFade;
uniform float uRipple;
uniform float uRippleSpeed;
uniform float uDome;
uniform float uFacets;
varying vec4 vSurface;
varying vec3 vGlowColor;
varying float vDim;
varying float vPhase;
varying vec3 vRipple;
const float BAYER[16] = float[16](
  0.5, 8.5, 2.5, 10.5, 12.5, 4.5, 14.5, 6.5, 3.5, 11.5, 1.5, 9.5, 15.5, 7.5, 13.5, 5.5);`,
      )
      // Gas tiles turn see-through by a screen door: drop the pixels under the dither threshold.
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
float gas = smoothstep(0.0, 1.0, clamp(vPhase - 1.0, 0.0, 1.0));
ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
if (gas * uGasFade * 16.0 > BAYER[cell.y * 4 + cell.x]) discard;`,
      )
      // Dimmed tiles (filtered out by the explorer) go grey and dark; metals' reflections follow,
      // since their specular colour is this diffuse colour.
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float dimmed = vDim * uDimStrength;
float grey = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey), dimmed) * (1.0 - 0.75 * dimmed);`,
      )
      // Liquid tiles ripple: tilt the top face's normal by the slope of rings from its centre and
      // a slower cross wave. The showcase's dome tilts it outward, and its facets by a direction
      // hashed from the cell of a skewed (triangle) grid. Shading only; the face stays flat.
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
vec2 tilt = vec2(0.0);
float rippleK = clamp(1.0 - abs(vPhase - 1.0), 0.0, 1.0) * vRipple.z * uRipple;
if (rippleK > 0.0) {
  vec2 d = vRipple.xy;
  float r = max(length(d), 1e-3);
  tilt = cos(r * 22.0 - uTime * uRippleSpeed) * d / r;
  tilt += 0.5 * cos(dot(d, vec2(15.0, 8.0)) + uTime * uRippleSpeed * 0.6) * vec2(0.88, 0.47);
  tilt *= rippleK;
}
if (vRipple.z * (uDome + uFacets) > 0.0) {
  vec2 s = vec2(vRipple.x + vRipple.y * 0.577, vRipple.y * 1.155) * 3.0;
  vec2 f = fract(s);
  float a = fract(sin(dot(floor(s), vec2(7.0, 113.0)) + step(1.0, f.x + f.y) * 31.0) * 43758.5) * 6.283;
  tilt += vRipple.xy * uDome + vec2(cos(a), sin(a)) * uFacets;
}
if (tilt != vec2(0.0)) {
  vec3 tilted = normalize(vec3(-tilt.x, 1.0, -tilt.y));
  normal = normalize((viewMatrix * vec4(tilted, 0.0)).xyz);
}`,
      )
      // The clear coat (physical material only) follows the relief, so a wet or cut top shows in it.
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#ifdef USE_CLEARCOAT
clearcoatNormal = normal;
#endif`,
      )
      // Reflections only: the environment's diffuse light would wash out the family colours.
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
iblIrradiance = vec3(0.0);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurface.y;')
      .replace(
        '#include <emissivemap_fragment>',
        `float breath = 1.0 - vSurface.w * 0.5 * (1.0 + sin(uTime * uPulseSpeed));
totalEmissiveRadiance = vGlowColor * vSurface.z * uGlowScale * breath * (1.0 - dimmed);`,
      );
  };
  return material;
}

/**
 * Per-frame values for a tile material: time for the pulse and the ripple, and the live tuning
 * values from `CONFIG.tiles`. With `reduced` (reduced motion) nothing ripples and the glow holds
 * steady at the middle of its pulse.
 */
export function updateTileMaterial(
  material: MeshStandardMaterial,
  time: number,
  reduced: boolean,
): void {
  const { glowScale, pulseSpeed, envIntensity, dimStrength, gasFade, ripple, rippleSpeed } =
    CONFIG.tiles;
  const uniforms = material.userData.uniforms as TileUniforms;
  uniforms.uDimStrength.value = dimStrength;
  uniforms.uGasFade.value = gasFade;
  uniforms.uRipple.value = reduced ? 0 : ripple;
  uniforms.uRippleSpeed.value = rippleSpeed;
  uniforms.uTime.value = time;
  uniforms.uGlowScale.value = glowScale;
  uniforms.uPulseSpeed.value = reduced ? 0 : pulseSpeed;
  material.envMapIntensity = envIntensity;
}

/** The showcase's relief (ADR 28): how far the top is shaded as a dome and as cut facets. */
export function setTileRelief(material: MeshStandardMaterial, dome: number, facets: number): void {
  const uniforms = material.userData.uniforms as TileUniforms;
  uniforms.uDome.value = dome;
  uniforms.uFacets.value = facets;
}
