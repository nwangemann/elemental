import type { Category } from './elements/categories.ts';

/**
 * What the table sounds like, as numbers (ADR 22). A chime for a tile that wakes: its pitch
 * falls as atomic number rises, and its family gives it a voice. A footstep for each footfall:
 * a short burst of filtered noise that depends on the family underfoot. Nothing here touches
 * WebAudio; the engine (`src/audio/engine.ts`) turns these specs into nodes.
 */

export interface SoundParams {
  /** Master level, 0–1. */
  volume: number;
  /** Hydrogen's pitch, Hz, and how many octaves the table spans below it. */
  chimeTop: number;
  chimeOctaves: number;
  /** Level of a chime and of a footstep before the master, 0–1. */
  chimeGain: number;
  stepGain: number;
  /** Multiplier on every voice's ring time. */
  chimeRing: number;
  /** Level of a reaction's sound before the master, 0–1. */
  reactGain: number;
  /** Level of a motion's sound (climb, leap, pick-up, toss) before the master, 0–1. */
  motionGain: number;
  /** Seconds between the notes of a forming chord. */
  chordSpread: number;
}

/** A major pentatonic scale, in semitones above its root: any two notes of it sit well together. */
const SCALE = [0, 2, 4, 7, 9];
const HEAVIEST = 118;
/** Partials above this are left out: inaudible to many, and harsh on small speakers. */
const MAX_PARTIAL_HZ = 10_000;

/**
 * How many scale steps below hydrogen an element's chime sits. It follows the square root of
 * the atomic number, so the light, familiar elements are spread out and the heavy ones share.
 */
export function chimeStep(number: number, octaves: number): number {
  const level = (Math.sqrt(number) - 1) / (Math.sqrt(HEAVIEST) - 1);
  return Math.round(Math.min(1, Math.max(0, level)) * octaves * SCALE.length);
}

/** The chime's fundamental, Hz: `chimeTop` for hydrogen, `chimeOctaves` lower for oganesson. */
export function chimePitch(number: number, p: SoundParams): number {
  const up = p.chimeOctaves * SCALE.length - chimeStep(number, p.chimeOctaves);
  const semitones = 12 * Math.floor(up / SCALE.length) + SCALE[up % SCALE.length]!;
  return (p.chimeTop / 2 ** p.chimeOctaves) * 2 ** (semitones / 12);
}

/** A family's chime: partials as [frequency ratio, level], attack and ring time in seconds. */
interface Voice {
  partials: readonly (readonly [number, number])[];
  attack: number;
  ring: number;
}

/** Partials of a struck free bar, which is what makes a tone read as metal. */
const BAR = [2.76, 5.4, 8.93, 13.34] as const;

/**
 * A chime voice by name: every family has one, and a hero (`Theme.voice`, ADR 25) may name one
 * of its own.
 */
export type VoiceName = Category | 'gold';

const VOICES: Readonly<Record<VoiceName, Voice>> = {
  // Warm and soft, a little out of tune with itself.
  alkali: {
    partials: [
      [1, 1],
      [2, 0.4],
      [3.01, 0.15],
    ],
    attack: 0.004,
    ring: 0.9,
  },
  // A chalky knock: one high partial that is gone at once.
  'alkaline-earth': {
    partials: [
      [1, 1],
      [4, 0.2],
    ],
    attack: 0.002,
    ring: 0.4,
  },
  // A bell.
  transition: {
    partials: [
      [1, 1],
      [BAR[0], 0.45],
      [BAR[1], 0.25],
      [BAR[2], 0.1],
    ],
    attack: 0.002,
    ring: 1.6,
  },
  // Gold: the transition bell made brighter, its bar partials louder and a fifth above them,
  // ringing a little longer.
  gold: {
    partials: [
      [1, 1],
      [BAR[0], 0.6],
      [BAR[1], 0.4],
      [BAR[2], 0.22],
      [BAR[3], 0.12],
    ],
    attack: 0.002,
    ring: 1.9,
  },
  // A duller bell.
  'post-transition': {
    partials: [
      [1, 1],
      [BAR[0], 0.25],
      [BAR[1], 0.08],
    ],
    attack: 0.003,
    ring: 1,
  },
  // Glassy: odd partials.
  metalloid: {
    partials: [
      [1, 1],
      [3, 0.3],
      [5.04, 0.12],
    ],
    attack: 0.002,
    ring: 1.2,
  },
  // Soft and nearly pure.
  nonmetal: {
    partials: [
      [1, 1],
      [2, 0.12],
    ],
    attack: 0.008,
    ring: 0.7,
  },
  // Thin and bright.
  halogen: {
    partials: [
      [1, 0.8],
      [3, 0.3],
      [4.2, 0.2],
    ],
    attack: 0.003,
    ring: 0.6,
  },
  // A pure tone that swells in and beats slowly against a close twin, like a lit tube humming.
  'noble-gas': {
    partials: [
      [1, 1],
      [1.006, 0.7],
    ],
    attack: 0.04,
    ring: 2,
  },
  // A shimmer of slightly stretched harmonics.
  lanthanide: {
    partials: [
      [1, 1],
      [2.005, 0.4],
      [3.01, 0.2],
      [4.02, 0.1],
    ],
    attack: 0.004,
    ring: 1.4,
  },
  // Heavy and uneasy: a fifth and a bar partial over the note.
  actinide: {
    partials: [
      [1, 1],
      [1.5, 0.3],
      [BAR[0], 0.2],
    ],
    attack: 0.004,
    ring: 1.1,
  },
};

export interface Partial {
  /** Hz. */
  frequency: number;
  /** Peak level, 0–1; a chime's partials add up to its `chimeGain`. */
  gain: number;
  /** Seconds to fade to silence after the attack. */
  decay: number;
}

export interface Chime {
  /** Seconds from silence to peak. */
  attack: number;
  partials: Partial[];
}

/**
 * The chime for element `number` in `voice`: its family's, or a hero's own (`Theme.voice`).
 * Higher partials die away sooner.
 */
export function chimeOf(number: number, name: VoiceName, p: SoundParams): Chime {
  const voice = VOICES[name];
  const pitch = chimePitch(number, p);
  const audible = voice.partials.filter(([ratio]) => pitch * ratio <= MAX_PARTIAL_HZ);
  const total = audible.reduce((sum, [, level]) => sum + level, 0);
  return {
    attack: voice.attack,
    partials: audible.map(([ratio, level]) => ({
      frequency: pitch * ratio,
      gain: (level / total) * p.chimeGain,
      decay: (voice.ring * p.chimeRing) / Math.sqrt(ratio),
    })),
  };
}

/** A footstep: noise through a band-pass filter, with an optional short tone on top. */
export interface Footstep {
  /** The filter's centre, Hz, and its sharpness. */
  frequency: number;
  q: number;
  /** Seconds. */
  length: number;
  /** Level of the noise before `stepGain`, 0–1. */
  gain: number;
  /** A struck tone, Hz and level; 0 for none. */
  tone: number;
  toneGain: number;
}

function step(frequency: number, q: number, length: number, gain: number, tone = 0, toneGain = 0) {
  return { frequency, q, length, gain, tone, toneGain };
}

/** The ground beside the table: a dull thud. */
const GROUND_STEP: Footstep = step(180, 0.8, 0.09, 1);

const STEPS: Readonly<Record<Category, Footstep>> = {
  alkali: step(420, 1.2, 0.07, 0.8),
  'alkaline-earth': step(900, 1.5, 0.05, 0.8),
  // Metals clink: a narrow band and a struck tone.
  transition: step(1800, 4, 0.06, 0.7, 2400, 0.25),
  'post-transition': step(1200, 3, 0.06, 0.7, 1500, 0.15),
  metalloid: step(2600, 6, 0.04, 0.7, 3200, 0.15),
  nonmetal: step(500, 0.9, 0.08, 0.8),
  // Gases hiss and puff: high, wide and soft.
  halogen: step(3200, 1.2, 0.07, 0.5),
  'noble-gas': step(4500, 0.7, 0.1, 0.4),
  lanthanide: step(1500, 3, 0.06, 0.7, 1900, 0.2),
  actinide: step(700, 2, 0.08, 0.9, 520, 0.2),
};

/** The footstep for the family underfoot; null is the ground. */
export function footstepOf(category: Category | null): Footstep {
  return category === null ? GROUND_STEP : STEPS[category];
}

/** A reaction's sound (ADR 23): one sine gliding between two pitches under a short envelope. */
export interface Blip {
  /** Hz at the start and at the end. */
  from: number;
  to: number;
  /** Seconds in all, and from silence to peak. */
  length: number;
  attack: number;
  /** Peak level, 0–1. */
  gain: number;
}

/** By kind (`REACT_FLOAT`, `REACT_STOMP`, `REACT_TICK` in `reactions.ts`, from 1): from, to, length, attack, level. */
const BLIPS: readonly (readonly [number, number, number, number, number])[] = [
  // Float: a soft rise, an octave up.
  [420, 840, 0.5, 0.12, 0.3],
  // Stomp: a thump falling under the landing step.
  [150, 55, 0.2, 0.005, 1],
  // Tick: a click.
  [2600, 1300, 0.02, 0.001, 0.5],
];

/** The sound of reaction `kind` at `strength` (0–1 and a little over for a heavy landing). */
export function reactionSound(kind: number, strength: number, p: SoundParams): Blip {
  const [from, to, length, attack, level] = BLIPS[kind - 1]!;
  return { from, to, length, attack, gain: level * Math.min(1, strength) * p.reactGain };
}

/** Motion sounds (ADR 22, 2026-12-09), for `motionSound`: a climb step, an atom picked up or tossed. */
export const MOTION_CLIMB = 1;
export const MOTION_PICK = 2;
export const MOTION_TOSS = 3;

/** By motion kind, as for `BLIPS`: from, to, length, attack, level. */
const MOTIONS: readonly (readonly [number, number, number, number, number])[] = [
  // Climb: a small tick that rises a little; `motionSound` lifts it with the height climbed.
  [900, 1100, 0.04, 0.002, 0.5],
  // Pick-up: a quick upward pop.
  [600, 1400, 0.06, 0.002, 0.6],
  // Toss: a soft fall.
  [500, 180, 0.15, 0.005, 0.5],
];

/**
 * The sound of motion `kind`. `amount` (0–1) is how far up the face a climb has got, which
 * raises its tick by up to an octave, so a climb is heard to go up; the other kinds ignore it.
 */
export function motionSound(kind: number, amount: number, p: SoundParams): Blip {
  const [from, to, length, attack, level] = MOTIONS[kind - 1]!;
  const lift = kind === MOTION_CLIMB ? 2 ** Math.min(1, Math.max(0, amount)) : 1;
  return { from: from * lift, to: to * lift, length, attack, gain: level * p.motionGain };
}

/** A leap's whoosh: noise through a band-pass whose centre sweeps from `low` up to `high` and back. */
export interface Whoosh {
  low: number;
  high: number;
  q: number;
  /** Seconds in all; the peak is a third of the way in. */
  length: number;
  gain: number;
}

/** The whoosh for a leap of `length` seconds, kept between a quarter of a second and two. */
export function whooshOf(length: number, p: SoundParams): Whoosh {
  return {
    low: 300,
    high: 2400,
    q: 1.4,
    length: Math.min(2, Math.max(0.25, length)),
    gain: 0.7 * p.motionGain,
  };
}

/** One note of a chord, `delay` seconds after the first. */
export interface ChordNote {
  delay: number;
  chime: Chime;
}

/** The most notes a forming chord plays: more would blur into a cluster. */
export const CHORD_NOTES = 4;

/**
 * The chord for a compound forming: the chime of each distinct element carried, lightest
 * (highest) first, at most `CHORD_NOTES` of them, `chordSpread` s apart like a strummed chord.
 * The notes share the chime's level, so a big compound is no louder than a single chime.
 */
export function formChord(
  elements: readonly (readonly [number, Category])[],
  p: SoundParams,
): ChordNote[] {
  const seen = new Map<number, Category>();
  for (const [number, category] of elements) seen.set(number, category);
  const notes = [...seen].toSorted((a, b) => a[0] - b[0]).slice(0, CHORD_NOTES);
  const shared = { ...p, chimeGain: p.chimeGain / Math.sqrt(notes.length) };
  return notes.map(([number, category], i) => ({
    delay: i * p.chordSpread,
    chime: chimeOf(number, category, shared),
  }));
}
