import type { Plugin } from 'vite';

// three keeps the GLSL of every built-in material and feature in one object, `ShaderChunk`, which
// the bundler cannot tree-shake: the renderer looks chunks up by name at run time. About a quarter
// of that text is for materials and features this app never uses. The production build blanks
// those entries (docs/adr/0027-three-shader-trim.md); `three-shaders.test.ts` checks that every
// one is safe to blank and that `src` uses none of what was dropped.

/**
 * Built-in materials nothing draws with: not the app, and not the three add-ons it imports (the
 * room environment lights itself with the Lambert material, so that one stays). Their
 * `<name>_vert` and `<name>_frag` are blanked.
 */
export const DROPPED_MATERIALS = [
  'linedashed',
  'meshmatcap',
  'meshnormal',
  'meshphong',
  'meshtoon',
  'points',
  'shadow',
  'sprite',
] as const;

/** Chunks only the dropped materials include. */
export const DROPPED_WITH_MATERIALS = [
  'gradientmap_pars_fragment',
  'lights_phong_fragment',
  'lights_phong_pars_fragment',
  'lights_toon_fragment',
  'lights_toon_pars_fragment',
  'map_particle_fragment',
  'map_particle_pars_fragment',
] as const;

/**
 * Preprocessor symbols the renderer never sets for this app, each with the words in `src` that
 * would switch it on (matched whole and without regard to case). A chunk in `DROPPED_FEATURES`
 * sits wholly inside one `#if` on these symbols, so it compiles to nothing here anyway.
 */
export const OFF_SYMBOLS: Record<string, readonly string[]> = {
  USE_TRANSMISSION: ['transmission'],
  USE_IRIDESCENCE: ['iridescence'],
  USE_CLEARCOAT: ['clearcoat'],
  USE_CLEARCOAT_NORMALMAP: ['clearcoatNormalMap'],
  NUM_LIGHT_PROBE_GRIDS: ['LightProbeGrid'],
  NUM_CLIPPING_PLANES: ['clippingPlanes', 'clipIntersection'],
  USE_ALPHAHASH: ['alphaHash'],
  USE_BUMPMAP: ['bumpMap'],
  USE_DISPLACEMENTMAP: ['displacementMap'],
  USE_LIGHTMAP: ['lightMap'],
  USE_AOMAP: ['aoMap'],
  USE_MORPHTARGETS: ['morphAttributes', 'morphTargetInfluences'],
  USE_MORPHNORMALS: [],
  USE_MORPHCOLORS: [],
  USE_INSTANCING_MORPH: ['setMorphAt'],
  USE_SKINNING: ['SkinnedMesh'],
  USE_BATCHING: ['BatchedMesh'],
  USE_LOGARITHMIC_DEPTH_BUFFER: ['logarithmicDepthBuffer'],
};

/** Chunks that sit wholly inside one `#if` on `OFF_SYMBOLS`. */
export const DROPPED_FEATURES = [
  'alphahash_fragment',
  'alphahash_pars_fragment',
  'aomap_fragment',
  'aomap_pars_fragment',
  'batching_vertex',
  'bumpmap_pars_fragment',
  'clearcoat_normal_fragment_begin',
  'clearcoat_normal_fragment_maps',
  'clipping_planes_fragment',
  'clipping_planes_pars_fragment',
  'clipping_planes_pars_vertex',
  'clipping_planes_vertex',
  'displacementmap_pars_vertex',
  'displacementmap_vertex',
  'iridescence_fragment',
  'lightmap_pars_fragment',
  'lightprobes_pars_fragment',
  'logdepthbuf_fragment',
  'logdepthbuf_pars_fragment',
  'logdepthbuf_pars_vertex',
  'logdepthbuf_vertex',
  'morphcolor_vertex',
  'morphinstance_vertex',
  'morphnormal_vertex',
  'morphtarget_pars_vertex',
  'morphtarget_vertex',
  'skinbase_vertex',
  'skinning_pars_vertex',
  'skinning_vertex',
  'skinnormal_vertex',
  'transmission_fragment',
  'transmission_pars_fragment',
] as const;

/** Every `ShaderChunk` key the build blanks. */
export const DROPPED_CHUNKS: readonly string[] = [
  ...DROPPED_MATERIALS.flatMap((name) => [`${name}_vert`, `${name}_frag`]),
  ...DROPPED_WITH_MATERIALS,
  ...DROPPED_FEATURES,
];

/** The file that holds `ShaderChunk` in three's published build. */
const THREE_RENDERER = /[\\/]node_modules[\\/]three[\\/]build[\\/]three\.module\.js$/;

/**
 * Blanks `DROPPED_CHUNKS` in three's `ShaderChunk`: `name: variable,` becomes `name: "",`, and the
 * bundler then drops the string nothing refers to. A name three no longer has stops the build.
 */
export function blankChunks(code: string, names: readonly string[] = DROPPED_CHUNKS): string {
  for (const name of names) {
    const entry = new RegExp(`^(\\s*)${name}: [\\w$]+(,?)$`, 'm');
    if (!entry.test(code)) throw new Error(`three-shaders: ShaderChunk has no entry "${name}"`);
    code = code.replace(entry, `$1${name}: ""$2`);
  }
  return code;
}

/** Build only: the dev server and the unit tests keep three's whole shader library. */
export function threeShaders(): Plugin {
  return {
    name: 'elemental:three-shaders',
    apply: 'build',
    transform(code, id) {
      if (!THREE_RENDERER.test(id)) return null;
      return { code: blankChunks(code), map: null };
    },
  };
}
