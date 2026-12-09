import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import {
  DROPPED_CHUNKS,
  DROPPED_FEATURES,
  DROPPED_MATERIALS,
  DROPPED_WITH_MATERIALS,
  OFF_SYMBOLS,
  blankChunks,
} from './three-shaders.ts';

// The production build blanks part of three's shader library (three-shaders.ts, ADR 27), while the
// dev server and these tests see all of it. These checks stop a blanked chunk from being one the
// app needs: after a three upgrade that moves GLSL about, or a feature that starts using one.

const root = join(import.meta.dirname, '..');
const chunks = ShaderChunk as Record<string, string>;
const dropped = new Set(DROPPED_CHUNKS);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name.startsWith('__') ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : [];
  });
}
const appSource = sourceFiles(join(root, 'src')).map(
  (file) => [file.slice(root.length + 1), readFileSync(file, 'utf8')] as const,
);
// three's add-ons are app code as far as the trim goes: whatever they draw with must stay.
const addons = [
  ...new Set(
    appSource.flatMap(([, text]) =>
      [...text.matchAll(/from 'three\/(?:examples\/jsm|addons)\/([\w/.-]+)'/g)].map(
        (m) => m[1] ?? '',
      ),
    ),
  ),
].map((path) => {
  const file = join('node_modules', 'three', 'examples', 'jsm', path);
  return [file, readFileSync(join(root, file), 'utf8')] as const;
});

const includes = (glsl: string) => [...glsl.matchAll(/#include <(\w+)>/g)].map((m) => m[1] ?? '');

/** The condition of the one `#if` a chunk sits wholly inside, or null if it does not. */
function soleGuard(glsl: string): string | null {
  const lines = glsl
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const first = lines[0] ?? '';
  if (!/^#if(def)?\b/.test(first)) return null;
  let depth = 0;
  for (const [i, line] of lines.entries()) {
    if (line.startsWith('#if')) depth += 1;
    else if (/^#(else|elif)/.test(line) && depth === 1) return null;
    else if (line.startsWith('#endif')) {
      depth -= 1;
      if (depth === 0 && i < lines.length - 1) return null;
    }
  }
  return depth === 0 ? first : null;
}

describe('three shader trim', () => {
  it('names only chunks three has, each once', () => {
    expect(DROPPED_CHUNKS.filter((name) => typeof chunks[name] !== 'string')).toEqual([]);
    expect(dropped.size).toBe(DROPPED_CHUNKS.length);
  });

  it('drops a feature chunk only when it sits wholly inside an #if on symbols that are off', () => {
    const unsafe = DROPPED_FEATURES.filter((name) => {
      const guard = soleGuard(chunks[name] ?? '');
      if (!guard) return true;
      const symbols = guard.match(/\b[A-Z][A-Z0-9_]+\b/g) ?? [];
      return symbols.length === 0 || symbols.some((symbol) => !(symbol in OFF_SYMBOLS));
    });
    expect(unsafe).toEqual([]);
  });

  it('keeps every chunk that a kept material shader includes outside such an #if', () => {
    const unguarded = new Set<string>([
      ...DROPPED_WITH_MATERIALS,
      ...DROPPED_MATERIALS.flatMap((name) => [`${name}_vert`, `${name}_frag`]),
    ]);
    const broken: string[] = [];
    for (const [name, glsl] of Object.entries(chunks)) {
      if (dropped.has(name)) continue;
      for (const included of includes(glsl))
        if (unguarded.has(included)) broken.push(`${name} includes ${included}`);
    }
    expect(broken).toEqual([]);
  });

  it('finds no dropped material, feature or unguarded chunk in the app or the add-ons it imports', () => {
    expect(addons.length).toBeGreaterThan(0);
    const materials = DROPPED_MATERIALS.map((name) =>
      name === 'linedashed' ? 'LineDashedMaterial' : `${name.replace(/^mesh/, 'Mesh')}Material`,
    );
    const words = [...materials, ...Object.values(OFF_SYMBOLS).flat()];
    const word = new RegExp(`\\b(${words.join('|')})\\b`, 'i');
    const found: string[] = [];
    for (const [file, text] of [...appSource, ...addons]) {
      const hit = word.exec(text);
      if (hit) found.push(`${file}: ${hit[0]}`);
      for (const included of includes(text))
        if (dropped.has(included) && !DROPPED_FEATURES.includes(included as never))
          found.push(`${file}: #include <${included}>`);
    }
    expect(found).toEqual([]);
  });

  it('blanks an entry and refuses a name three does not have', () => {
    const code = 'const ShaderChunk = {\n\taomap_fragment: aomap_fragment,\n\tcommon: common\n};';
    expect(blankChunks(code, ['aomap_fragment', 'common'])).toBe(
      'const ShaderChunk = {\n\taomap_fragment: "",\n\tcommon: ""\n};',
    );
    expect(() => blankChunks(code, ['nothing_fragment'])).toThrow(/nothing_fragment/);
  });

  it('matches the installed three build file', () => {
    const file = join(root, 'node_modules', 'three', 'build', 'three.module.js');
    expect(() => blankChunks(readFileSync(file, 'utf8'))).not.toThrow();
  });
});
