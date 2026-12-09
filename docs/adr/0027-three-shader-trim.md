# 27. Shader text the app never uses leaves the build

- Status: accepted
- Date: 2026-12-09

## Context

The bundle sat at its ceiling (334.2 KB of gzipped JavaScript against 334 KB, [ADR 3](0003-bundle-budget.md)), so the next feature needed room first. A measurement by source file showed where the weight is: three is 133 KB, and the largest single piece of it, 26 KB, is `ShaderChunk`, the GLSL text of every built-in material and feature.

The bundler cannot drop any of that text. The renderer builds each shader at run time by looking chunks up by name (`#include <name>`), so every entry of the object counts as used. Yet the app draws with four materials (standard, basic, line and its own shader materials) and uses none of transmission, iridescence, clearcoat, skinning, morph targets, clipping planes, bump, displacement, light or ambient-occlusion maps, batching, light probe grids, alpha hash or the logarithmic depth buffer.

Two other trims were measured and turned down: another minifier (terser and SWC save at most 0.4 KB, esbuild costs 10 KB), and a build target of `esnext` (no change).

## Decision

- **In the production build, the entries of `ShaderChunk` the app cannot reach are blanked.** A small Vite plugin (`scripts/three-shaders.ts`, build only) rewrites `name: variable` to `name: ""` in three's build file, and the bundler then drops the string nothing refers to. The lists live in that file, in three groups:
  - the vertex and fragment shaders of the built-in materials nothing draws with (toon, Phong, matcap, normal, points, sprite, shadow, dashed line);
  - the chunks only those materials include;
  - feature chunks that sit wholly inside one `#if` on a symbol the renderer never sets for this app, so they already compile to nothing.
- **Only whole chunks go.** Unused branches inside a chunk that is otherwise needed (clearcoat and sheen inside the physical lighting chunk, for one) stay: cutting them means parsing GLSL conditionals, for less gain and more risk.
- **The dev server and the unit tests keep the whole library,** as with the curated namespace of [ADR 12](0012-three-catalogue.md).
- **Three guards stop a blanked chunk from being one the app needs:**
  - `scripts/three-shaders.test.ts` (in `npm run check`) checks that every name exists in the installed three, that each feature chunk really sits inside one `#if` on the listed symbols, that no kept shader includes a blanked chunk outside such an `#if`, and that neither `src` nor the three add-ons it imports name a dropped material or feature.
  - The plugin stops the build if three no longer has an entry it is told to blank.
  - Every browser test fails on a shader compile error in the console. The browser tests run against the production build.

## Consequences

- The total drops from 334.2 to 327.4 KB (6.8 KB), three from about 133 to 126 KB. The scene draws the same: screenshots of eight states (plain, three heroes, the atom overhead and each lens) match the build before the trim to within the few pixels by which two runs of one build differ.
- Using a dropped material or feature means taking it off the list in `scripts/three-shaders.ts` first; the unit test names the word it found. The first draft dropped the Lambert material and the test missed it, because three's room environment add-on, not the app, draws with it. The pixel comparison showed the shader error; the test now reads the add-ons too, and the browser tests watch the console.
- A feature switched on in a way the test's word list does not see (a new three add-on that sets a material property under another name) would compile to a shader error in the build only. The browser tests are the net for that.
- A three upgrade that renames or restructures chunks fails `npm run check` or the build, not the running app. If the plugin ever stops matching three's build file at all, nothing is blanked and `size:check` fails on the total.
- Drop this if three makes its shader library tree-shakeable, or moves to a renderer that builds shaders another way (the WebGPU renderer does).
- The showcase mesh ([ADR 28](0028-showcase-mesh.md)) uses clear coat and iridescence, so the two chunks those need (the clear-coat normal and the iridescence fragment) came off the list the same day, as the test asks.
