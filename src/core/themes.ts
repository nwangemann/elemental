import type { Category } from './elements/categories.ts';
import type { Element } from './elements/schema.ts';
import { CATEGORY_COLORS, LABEL_COLOR } from './palette.ts';
import type { ParticlePreset } from './particles.ts';
import type { VoiceName } from './sound.ts';

/**
 * How a tile's surface looks when fully awake. `roughness` and `metalness` are the usual PBR
 * values; `glow` is the emissive strength (0 = none) in `glowColor`; `pulse` (0–1) is how deeply
 * that glow breathes over time, for the restless families.
 */
export interface TileSurface {
  roughness: number;
  metalness: number;
  glow: number;
  glowColor: string;
  pulse: number;
}

/**
 * One element family's look, as data. The tile's base colour, the surface it wakes into when the
 * character steps on it, and the accent tokens the DOM interface takes from it, so the panel
 * "turns" with the tile, and the particles the tile gives off as it wakes (ADR 24). A hero
 * (`HEROES`, ADR 25) is the same shape for one element.
 */
export interface Theme {
  /** Tile base colour at rest, `#rrggbb` (sRGB). Also the legend colour of the family. */
  color: string;
  /** The colour the tile wakes into: the family's own, except for a hero. */
  wake: string;
  awake: TileSurface;
  /** What leaves the tile when it wakes and while the figure stands on it (`core/particles.ts`). */
  particles: ParticlePreset;
  /** Interface accent (headings, rules, the symbol) and the ink for text on an accent fill. */
  accent: string;
  accentInk: string;
  /** What the showcase mesh adds while the figure stands on the tile (ADR 28); none if left out. */
  showcase?: Showcase;
  /** The woken tile is dark, so its label turns to `LABEL_LIGHT` as it wakes; dark ink if left out. */
  lightLabel?: true;
  /** A hero's own chime voice (`core/sound.ts`); the family's if left out. */
  voice?: VoiceName;
}

/**
 * What the showcase mesh adds to the tile underfoot (`scene/Showcase.tsx`, ADR 28), each at full
 * strength and 0 if left out. Relief, which shades the flat top as if it had a shape: `dome`
 * (a polished ingot, so reflections slide across it), `facets` (cut crystal) and `liquid` (a solid
 * tile's top ripples as a liquid one does). And what only a physical material has: a clear `coat`
 * (0–1) with its roughness, and thin-film `iridescence` (0–1) with the `film`'s thickness in
 * nanometres (400 if left out), which sets its colours.
 */
export interface Showcase {
  dome: number;
  facets: number;
  liquid: number;
  coat: number;
  coatRoughness: number;
  iridescence: number;
  film: number;
}

const NO_SHOWCASE: Showcase = {
  dome: 0,
  facets: 0,
  liquid: 0,
  coat: 0,
  coatRoughness: 0,
  iridescence: 0,
  film: 400,
};

type Awake = Omit<TileSurface, 'glowColor'> & { glowColor?: string };
/** `[burst, rate, speed, spread, pull, life, size]` and a colour, the wake colour if left out. */
type Particles = [number, number, number, number, number, number, number, string?];

/**
 * A family's theme, or with `wake` a hero's: an element of that family which wakes into its own
 * colour, and takes its glow, particles and accent from it unless they say otherwise (`accent`
 * for a wake colour too dark to read on the panel).
 */
function family(
  category: Category,
  awake: Awake,
  particles: Particles,
  wake: string = CATEGORY_COLORS[category],
  accent: string = wake,
  show?: Partial<Showcase>,
  lightLabel?: true,
): Theme {
  const [burst, rate, speed, spread, pull, life, size, particleColor = wake] = particles;
  return {
    color: CATEGORY_COLORS[category],
    wake,
    awake: { ...awake, glowColor: awake.glowColor ?? wake },
    particles: { burst, rate, speed, spread, pull, life, size, color: particleColor },
    accent,
    accentInk: LABEL_COLOR,
    ...(show && { showcase: { ...NO_SHOWCASE, ...show } }),
    ...(lightLabel && { lightLabel }),
  };
}

/** Every family's theme. Values are first passes, meant to be tuned by eye. */
export const THEMES: Readonly<Record<Category, Theme>> = {
  alkali: family(
    'alkali',
    // Reactive soft metal with a warm, restless fizz.
    {
      roughness: 0.35,
      metalness: 0.55,
      glow: 0.25,
      glowColor: '#ffb066',
      pulse: 0.6,
    },
    // Warm sparks thrown up, falling back.
    [16, 6, 1.5, 0.6, -3.5, 0.9, 0.045, '#ff8a1f'],
  ),
  'alkaline-earth': family(
    'alkaline-earth',
    // Chalky mineral: matte and pale.
    {
      roughness: 0.95,
      metalness: 0,
      glow: 0.05,
      pulse: 0,
    },
    // Pale dust puffed out low, settling.
    [12, 2, 0.5, 0.9, -0.8, 1.2, 0.05, '#ffffff'],
  ),
  transition: family(
    'transition',
    // Brushed metal that catches the light.
    {
      roughness: 0.28,
      metalness: 1,
      glow: 0,
      pulse: 0,
    },
    // A few bright glints.
    [6, 1.5, 0.3, 0.6, 0, 0.9, 0.035, '#ffffff'],
    undefined,
    undefined,
    // A bar of metal: the light slides over it.
    { dome: 0.4 },
  ),
  'post-transition': family(
    'post-transition',
    // Soft, duller metal.
    {
      roughness: 0.45,
      metalness: 0.8,
      glow: 0,
      pulse: 0,
    },
    // Fewer, duller glints.
    [4, 1, 0.25, 0.6, 0, 0.9, 0.03, '#f2f6fb'],
    undefined,
    undefined,
    // A duller bar.
    { dome: 0.3 },
  ),
  metalloid: family(
    'metalloid',
    // Glassy crystal with sharp highlights.
    {
      roughness: 0.08,
      metalness: 0.35,
      glow: 0.08,
      pulse: 0,
    },
    // Slow crystal motes.
    [7, 1.5, 0.35, 0.4, 0, 1.4, 0.04, '#1fbfa8'],
    undefined,
    undefined,
    // Glass over the crystal.
    { facets: 0.25, coat: 1, coatRoughness: 0.03 },
  ),
  nonmetal: family(
    'nonmetal',
    // Organic and airy, a soft living glow.
    {
      roughness: 0.75,
      metalness: 0,
      glow: 0.2,
      pulse: 0.25,
    },
    // Light motes drifting up.
    [8, 2, 0.3, 0.5, 0.25, 1.8, 0.035, '#4fc81e'],
  ),
  halogen: family(
    'halogen',
    // Coloured vapour hanging over the tile.
    {
      roughness: 0.5,
      metalness: 0,
      glow: 0.4,
      pulse: 0.35,
    },
    // Slow, larger puffs of coloured vapour.
    [10, 3, 0.2, 0.7, 0.3, 2.2, 0.07, '#e0465f'],
  ),
  'noble-gas': family(
    'noble-gas',
    // A neon tube switched on.
    {
      roughness: 0.2,
      metalness: 0,
      glow: 0.6,
      glowColor: '#c9a8ff',
      pulse: 0.08,
    },
    // Glowing motes held over the tile.
    [8, 2.5, 0.15, 0.8, 0.05, 2.4, 0.045, '#8a4dff'],
    undefined,
    undefined,
    // The glass of the tube.
    { dome: 0.5, coat: 1, coatRoughness: 0.05 },
  ),
  lanthanide: family(
    'lanthanide',
    // Rare-earth metal with a pink sheen.
    {
      roughness: 0.22,
      metalness: 0.75,
      glow: 0.15,
      glowColor: '#ffb3e1',
      pulse: 0,
    },
    // Pink glints.
    [7, 1.5, 0.3, 0.6, 0, 0.9, 0.035, '#ff4fb8'],
    undefined,
    undefined,
    // Rare-earth shimmer: colours that shift with the angle.
    { dome: 0.4, iridescence: 1, film: 420 },
  ),
  actinide: family(
    'actinide',
    // Radioactive: a slow, pulsing green glow.
    {
      roughness: 0.4,
      metalness: 0.6,
      glow: 0.6,
      glowColor: '#9dff7a',
      pulse: 0.7,
    },
    // Fast, straight rays.
    [14, 5, 1.8, 1, 0, 0.6, 0.035, '#4dff00'],
  ),
};

export function themeOf(category: Category): Theme {
  return THEMES[category];
}

/**
 * Hero overrides (ADR 25), by symbol: single elements that wake into their own look instead of
 * their family's. At rest a hero keeps its family colour, so the table stays a family key.
 */
export const HEROES: Readonly<Partial<Record<string, Theme>>> = {
  Au: {
    ...family(
      'transition',
      // Polished gold, warm and bright.
      {
        roughness: 0.16,
        metalness: 1,
        glow: 0.12,
        pulse: 0,
      },
      // Flecks of gold leaf tossed up, glittering down.
      [14, 3, 0.9, 0.7, -1.6, 1.3, 0.04, '#fff1b8'],
      '#ffc530',
      undefined,
      // Polished: a sharp clear coat over the brushed gold.
      { dome: 0.6 },
    ),
    // A brighter bell than the other transition metals.
    voice: 'gold',
  },
  Cu: family(
    'transition',
    // Polished copper, warm and red.
    {
      roughness: 0.2,
      metalness: 1,
      glow: 0.1,
      pulse: 0,
    },
    // Fewer, slower flecks than gold, in pale copper.
    [10, 2, 0.6, 0.7, -1.2, 1.2, 0.04, '#ffd2ad'],
    '#e8834a',
    undefined,
    // Polished.
    { dome: 0.6 },
  ),
  Ag: family(
    'transition',
    // Polished silver, bright and cool.
    {
      roughness: 0.1,
      metalness: 1,
      glow: 0.1,
      pulse: 0,
    },
    // Quick, cool sparkles: the tile is too pale for white ones to show.
    [12, 3, 0.7, 0.8, -0.8, 1, 0.04, '#9fd4ff'],
    '#eef2f6',
    undefined,
    // A mirror polish.
    { dome: 0.6 },
  ),
  Hg: family(
    'transition',
    // Quicksilver: a liquid mirror with a slow shimmer.
    {
      roughness: 0.02,
      metalness: 1,
      glow: 0.35,
      glowColor: '#ffffff',
      pulse: 0.8,
    },
    // Heavy bright beads that hop and drop straight back.
    [10, 3, 1.1, 0.9, -3, 1.2, 0.06, '#ffffff'],
    '#8a949f',
    undefined,
    // A liquid mirror: a sharp coat on a top that ripples.
    { liquid: 1, coat: 1, coatRoughness: 0.02 },
  ),
  Fe: family(
    'transition',
    // Rusted iron: matte, rough and red-brown.
    {
      roughness: 0.9,
      metalness: 0.25,
      glow: 0,
      pulse: 0,
    },
    // Flakes of rust shaken loose, settling low.
    [14, 2, 0.45, 0.9, -1.2, 1.3, 0.04, '#8a3d1c'],
    '#c96a41',
  ),
  C: family(
    'nonmetal',
    // Graphite, dark with a dull sheen, giving off glints of diamond.
    {
      roughness: 0.5,
      metalness: 0.55,
      glow: 0,
      pulse: 0,
    },
    // Diamond glints that hang and drift up.
    [12, 3, 0.35, 0.7, 0.15, 1.6, 0.04, '#eafcff'],
    '#5a5f67',
    // Graphite is too dark for text on the panel: the accent is the diamond's.
    '#d9f3ff',
    // Diamond: a hard gloss with fire in it.
    { facets: 0.25, coat: 1, coatRoughness: 0.02, iridescence: 0.6, film: 450 },
    // And too dark for the label's dark ink.
    true,
  ),
  Ne: family(
    'noble-gas',
    // A neon sign, in the red-orange neon really glows.
    {
      roughness: 0.2,
      metalness: 0,
      glow: 1.2,
      glowColor: '#ff3a1c',
      pulse: 0.08,
    },
    // Glowing motes held over the tile, like its family's, in neon's own light.
    [10, 3, 0.15, 0.8, 0.05, 2.4, 0.045, '#ffe3d6'],
    '#ff5e3a',
    undefined,
    // The glass of the tube.
    { dome: 0.5, coat: 1, coatRoughness: 0.05 },
  ),
  Na: family(
    'alkali',
    // Sodium light: the yellow of a street lamp, fizzing.
    {
      roughness: 0.35,
      metalness: 0.3,
      glow: 0.9,
      glowColor: '#ffc400',
      pulse: 0.6,
    },
    // The family's sparks, faster and yellow-white.
    [16, 6, 1.8, 0.6, -3.5, 0.9, 0.045, '#fff6b0'],
    '#ffe04a',
  ),
  U: family(
    'actinide',
    // Uranium glass: the whole tile lit yellow-green from within.
    {
      roughness: 0.15,
      metalness: 0.1,
      glow: 1.1,
      glowColor: '#a6ff00',
      pulse: 0.7,
    },
    // The family's rays, more of them and paler, so they show against the tile.
    [16, 6, 1.8, 1, 0, 0.6, 0.035, '#f2ffb8'],
    '#c6f53a',
  ),
  Pt: family(
    'transition',
    // Platinum: a warm, pale, satin metal that does not show off.
    {
      roughness: 0.3,
      metalness: 1,
      glow: 0.05,
      pulse: 0,
    },
    // A few slow champagne motes that linger.
    [6, 1.5, 0.2, 0.6, 0.05, 2, 0.045, '#d6b27c'],
    '#e6dfd2',
    undefined,
    // A satin polish, softer than silver's.
    { dome: 0.5 },
  ),
  Cl: family(
    'halogen',
    // Chlorine gas: a pale yellow-green haze.
    {
      roughness: 0.5,
      metalness: 0,
      glow: 0.3,
      pulse: 0.35,
    },
    // The family's vapour, thicker, in a deeper green so it shows over the tile.
    [14, 4, 0.2, 0.8, 0.3, 2.2, 0.07, '#a5c93a'],
    '#d6e383',
  ),
  Si: family(
    'metalloid',
    // A polished silicon wafer: a blue-grey mirror, alive with signals.
    {
      roughness: 0.05,
      metalness: 0.9,
      glow: 0.12,
      glowColor: '#9fb6ff',
      pulse: 0,
    },
    // Quick mint bits going straight up, like signals leaving a chip.
    [14, 6, 0.9, 0.1, 0, 1, 0.04, '#5cffc8'],
    '#7684a8',
    // The wafer's blue-grey is too dark for panel text: the accent is the signal's mint.
    '#7df0cf',
    // A wafer: the thin oxide film throws colours.
    { facets: 0.2, coat: 1, coatRoughness: 0.03, iridescence: 1, film: 380 },
  ),
  O: family(
    'nonmetal',
    // Liquid oxygen's pale blue, breathing slowly.
    {
      roughness: 0.1,
      metalness: 0.45,
      glow: 0.25,
      glowColor: '#6fbfff',
      pulse: 0.3,
    },
    // Pale bubbles that rise and keep rising.
    [10, 3, 0.25, 0.5, 0.45, 2, 0.05, '#eaf7ff'],
    '#9ccfff',
    undefined,
    // Liquid oxygen: a wet top that ripples.
    { liquid: 1, coat: 1, coatRoughness: 0.03 },
  ),
  H: family(
    'nonmetal',
    // A hydrogen discharge tube: the pink-magenta the gas glows when lit.
    {
      roughness: 0.25,
      metalness: 0,
      glow: 0.9,
      glowColor: '#ff3fd0',
      pulse: 0.15,
    },
    // The lightest thing there is: small pale wisps that shoot straight up and are gone.
    [10, 4, 0.5, 0.3, 1.2, 1.2, 0.03, '#ffe6fb'],
    '#f07ae8',
    undefined,
    // The glass of the tube.
    { dome: 0.5, coat: 1, coatRoughness: 0.05 },
  ),
  He: family(
    'noble-gas',
    // A helium discharge tube: a pale peach light, steadier than its family's violet.
    {
      roughness: 0.2,
      metalness: 0,
      glow: 1.1,
      glowColor: '#ff8a3d',
      pulse: 0.08,
    },
    // Slow pale motes that drift up and keep going, like balloons let go.
    [8, 2.5, 0.15, 0.6, 0.35, 2.4, 0.055, '#fff3dc'],
    '#ffb37a',
    undefined,
    // The glass of the tube.
    { dome: 0.5, coat: 1, coatRoughness: 0.05 },
  ),
};

/** An element's theme: its hero override if it has one, else its family's. */
export function themeFor(element: Pick<Element, 'symbol' | 'category'>): Theme {
  return HEROES[element.symbol] ?? THEMES[element.category];
}

/**
 * Colour tokens the DOM interface takes from the element under the character: `accent` for
 * headings, rules and the symbol, `accentInk` for text on an accent-filled surface.
 */
export interface AccentTokens {
  accent: string;
  accentInk: string;
}

export function accentTokens(category: Category): AccentTokens {
  const { accent, accentInk } = THEMES[category];
  return { accent, accentInk };
}

/** The surface every tile shares at rest, before its family's character mixes in. */
export interface BaseSurface {
  roughness: number;
  metalness: number;
}

/**
 * A tile's surface at activation `level` (0 at rest, 1 awake; pass it already eased). At rest the
 * tile sits `restMix` of the way from the shared base surface toward its family's, so families
 * differ a little even asleep, and it has no glow. Waking blends the rest of the way and fades the
 * glow and its pulse in. Writes `[roughness, metalness, glow, pulse]` into `out` at `offset`, so
 * renderers can fill an instance buffer without allocating.
 */
export function surfaceAt(
  awake: TileSurface,
  base: BaseSurface,
  restMix: number,
  level: number,
  out: Float32Array,
  offset = 0,
): void {
  const mix = restMix + (1 - restMix) * level;
  out[offset] = base.roughness + (awake.roughness - base.roughness) * mix;
  out[offset + 1] = base.metalness + (awake.metalness - base.metalness) * mix;
  out[offset + 2] = awake.glow * level;
  out[offset + 3] = awake.pulse * level;
}
