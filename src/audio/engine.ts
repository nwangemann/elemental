import { CONFIG } from '../core/config.ts';
import { ELEMENTS, type Category } from '../core/elements/index.ts';
import { carriedCounts, carryStep, type Carry } from '../core/carry.ts';
import { exactMatches } from '../core/combine.ts';
import { COMPOUNDS } from '../core/compounds/index.ts';
import { pickFormed } from '../core/forming.ts';
import { themeFor } from '../core/themes.ts';
import {
  chimeOf,
  footstepOf,
  formChord,
  motionSound,
  MOTION_PICK,
  MOTION_TOSS,
  reactionSound,
  whooshOf,
  type Blip,
  type ChordNote,
} from '../core/sound.ts';
import { useAppStore, type AppState } from '../state/store.ts';
import { SOUND_BUS } from './bus.ts';

/**
 * The sound engine (ADR 22): turns the specs from `core/sound.ts` into WebAudio nodes. This
 * module is its own chunk, fetched the first time sound is switched on, and it creates the
 * `AudioContext` only then, inside or after a user gesture. Everything plays through one master
 * gain and a compressor that acts as a limiter.
 */

interface Engine {
  context: AudioContext;
  master: GainNode;
  /** Half a second of white noise that every footstep plays a slice of. */
  noise: AudioBuffer;
}

let engine: Engine | null = null;
let enabled = false;
/** The chime still ringing, so the next one can cut it short instead of piling on top. */
let ringing: { bus: GainNode; sources: OscillatorNode[] } | null = null;

/** How fast the last chime fades once another starts, and when its oscillators stop, s. */
const DUCK = 0.08;
const DUCK_STOP = 0.5;

function create(): Engine {
  const context = new AudioContext({ latencyHint: 'interactive' });
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 12;
  limiter.connect(context.destination);
  const master = context.createGain();
  master.connect(limiter);
  const noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return { context, master, noise };
}

/** The master level: the configured level times the player's volume (the slider beside Sound). */
function masterLevel(): number {
  return CONFIG.sound.volume * useAppStore.getState().volume;
}

/** Browsers start a context suspended unless a gesture is in progress; the next press resumes it. */
function resume(): void {
  if (enabled && engine && engine.context.state === 'suspended' && !document.hidden)
    void engine.context.resume().catch(() => {});
}

/**
 * Rings `notes` (one chime, or a forming chord's notes a few ms apart) on one bus. Whatever was
 * still ringing fades out first; the notes of one chord do not cut each other.
 */
function strike(notes: readonly ChordNote[]): void {
  if (!enabled || !engine || engine.context.state !== 'running') return;
  const { context, master } = engine;
  const now = context.currentTime;
  master.gain.value = masterLevel();
  if (ringing) {
    ringing.bus.gain.setTargetAtTime(0, now, DUCK);
    for (const source of ringing.sources) source.stop(now + DUCK_STOP);
  }
  const bus = context.createGain();
  bus.connect(master);
  const sources: OscillatorNode[] = [];
  for (const { delay, chime } of notes) {
    const at = now + delay;
    for (const partial of chime.partials) {
      const source = context.createOscillator();
      source.frequency.value = partial.frequency;
      const level = context.createGain();
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(partial.gain, at + chime.attack);
      // An exponential fall that is inaudible by the end of `decay`.
      level.gain.setTargetAtTime(0, at + chime.attack, partial.decay / 5);
      source.connect(level).connect(bus);
      source.start(at);
      source.stop(at + chime.attack + partial.decay);
      sources.push(source);
    }
  }
  ringing = { bus, sources };
}

/** One footfall on `tile` (0 for the ground): a slice of noise through the family's filter. */
function playStep(tile: number, strength: number): void {
  if (!enabled || !engine || engine.context.state !== 'running') return;
  const { context, master, noise } = engine;
  const spec = footstepOf(ELEMENTS[tile - 1]?.category ?? null);
  const now = context.currentTime;
  const peak = spec.gain * CONFIG.sound.stepGain * strength;
  master.gain.value = masterLevel();
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = spec.frequency;
  filter.Q.value = spec.q;
  const level = context.createGain();
  level.gain.setValueAtTime(peak, now);
  level.gain.exponentialRampToValueAtTime(0.001, now + spec.length);
  const source = context.createBufferSource();
  source.buffer = noise;
  source.connect(filter).connect(level).connect(master);
  source.start(now, Math.random() * (noise.duration - spec.length), spec.length);
  if (spec.tone > 0) {
    // Metals ring a little after the step itself.
    const ring = spec.length * 2;
    const tone = context.createOscillator();
    tone.frequency.value = spec.tone;
    const toneLevel = context.createGain();
    toneLevel.gain.setValueAtTime(peak * spec.toneGain, now);
    toneLevel.gain.exponentialRampToValueAtTime(0.001, now + ring);
    tone.connect(toneLevel).connect(master);
    tone.start(now);
    tone.stop(now + ring);
  }
}

/** One sine gliding between two pitches: an element reaction (ADR 23) or a motion. */
function playBlip(blip: Blip): void {
  if (!enabled || !engine || engine.context.state !== 'running') return;
  const { context, master } = engine;
  const now = context.currentTime;
  const end = now + blip.length;
  master.gain.value = masterLevel();
  const tone = context.createOscillator();
  tone.frequency.setValueAtTime(blip.from, now);
  tone.frequency.exponentialRampToValueAtTime(blip.to, end);
  const level = context.createGain();
  level.gain.setValueAtTime(0, now);
  level.gain.linearRampToValueAtTime(blip.gain, now + blip.attack);
  level.gain.exponentialRampToValueAtTime(0.001, end);
  tone.connect(level).connect(master);
  tone.start(now);
  tone.stop(end);
}

function playReaction(kind: number, strength: number): void {
  playBlip(reactionSound(kind, strength, CONFIG.sound));
}

function playMotion(kind: number, amount: number): void {
  playBlip(motionSound(kind, amount, CONFIG.sound));
}

/** A leap's whoosh: looped noise through a band-pass swept up and back down, loudest at the top. */
function playLeap(seconds: number): void {
  if (!enabled || !engine || engine.context.state !== 'running') return;
  const { context, master, noise } = engine;
  const spec = whooshOf(seconds, CONFIG.sound);
  const now = context.currentTime;
  const top = now + spec.length / 3;
  const end = now + spec.length;
  master.gain.value = masterLevel();
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = spec.q;
  filter.frequency.setValueAtTime(spec.low, now);
  filter.frequency.exponentialRampToValueAtTime(spec.high, top);
  filter.frequency.exponentialRampToValueAtTime(spec.low, end);
  const level = context.createGain();
  level.gain.setValueAtTime(0.001, now);
  level.gain.exponentialRampToValueAtTime(spec.gain, top);
  level.gain.exponentialRampToValueAtTime(0.001, end);
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.connect(filter).connect(level).connect(master);
  source.start(now);
  source.stop(end);
}

/** The compound the carry forms now, as the scene shows it (`useFormed`), or null. */
function formedId(s: AppState): string | null {
  const c = s.combine;
  if (!c.open || c.carry.length === 0) return null;
  return pickFormed(exactMatches(carriedCounts(c.carry), COMPOUNDS), c.pick)?.id ?? null;
}

/** The carried atoms' chimes, struck together as the compound forms. */
function playForm(carry: Carry): void {
  const atoms: [number, Category][] = [];
  for (const symbol of carry) {
    const element = ELEMENTS.find((e) => e.symbol === symbol);
    if (element) atoms.push([element.number, element.category]);
  }
  strike(formChord(atoms, CONFIG.sound));
}

/** Combine heard from the store: a pop for an atom picked up, a fall for one tossed, a chord as a compound forms. */
function hearCombine(s: AppState, before: AppState): void {
  if (s.combine.carry !== before.combine.carry) {
    const step = carryStep(before.combine.carry, s.combine.carry);
    if (step) playMotion(step.by === 1 ? MOTION_PICK : MOTION_TOSS, 0);
  }
  const id = formedId(s);
  if (id !== null && id !== formedId(before)) playForm(s.combine.carry);
}

function chimeTile(number: number | undefined): void {
  const element = number === undefined ? undefined : ELEMENTS[number - 1];
  if (element)
    strike([
      {
        delay: 0,
        chime: chimeOf(element.number, themeFor(element).voice ?? element.category, CONFIG.sound),
      },
    ]);
}

function chimeUnderfoot(): void {
  chimeTile(useAppStore.getState().activeTile?.number);
}

/**
 * Switches sound on or off. On, it creates the audio context if there is none yet, plays the
 * chime of the tile underfoot, so the switch is heard to have worked, and from then on chimes
 * for every tile that wakes, plays the footsteps, reactions, climbs and leaps the character
 * reports (`bus.ts`) and hears Combine's pick-ups, tosses and forming from the store; off, it suspends the
 * context, which silences anything still ringing.
 */
export function setSoundEnabled(on: boolean): void {
  enabled = on;
  if (!on) {
    void engine?.context.suspend().catch(() => {});
    return;
  }
  if (!engine) {
    engine = create();
    // A context made outside a gesture starts suspended: resume on the next press, and when
    // the tab comes back. A hidden tab makes no sound.
    SOUND_BUS.step = playStep;
    SOUND_BUS.react = playReaction;
    SOUND_BUS.motion = playMotion;
    SOUND_BUS.leap = playLeap;
    // Every tile that wakes chimes: the store changes only when the tile underfoot does.
    useAppStore.subscribe((s, before) => {
      if (s.activeTile?.number !== before.activeTile?.number) chimeTile(s.activeTile?.number);
      hearCombine(s, before);
      // The slider takes effect at once, on whatever is still ringing, without a click.
      if (engine && s.volume !== before.volume)
        engine.master.gain.setTargetAtTime(masterLevel(), engine.context.currentTime, 0.02);
    });
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void engine?.context.suspend().catch(() => {});
      else resume();
    });
  }
  if (engine.context.state === 'running') chimeUnderfoot();
  else void engine.context.resume().then(chimeUnderfoot, () => {});
}
