import { CONFIG } from '../core/config.ts';
import { ELEMENTS } from '../core/elements/index.ts';
import { chimeOf, type Chime } from '../core/sound.ts';
import { useAppStore } from '../state/store.ts';

/**
 * The sound engine (ADR 22): turns the specs from `core/sound.ts` into WebAudio nodes. This
 * module is its own chunk, fetched the first time sound is switched on, and it creates the
 * `AudioContext` only then, inside or after a user gesture. Everything plays through one master
 * gain and a compressor that acts as a limiter.
 */

interface Engine {
  context: AudioContext;
  master: GainNode;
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
  return { context, master };
}

/** Browsers start a context suspended unless a gesture is in progress; the next press resumes it. */
function resume(): void {
  if (enabled && engine && engine.context.state === 'suspended' && !document.hidden)
    void engine.context.resume().catch(() => {});
}

function playChime(chime: Chime): void {
  if (!enabled || !engine || engine.context.state !== 'running') return;
  const { context, master } = engine;
  const now = context.currentTime;
  master.gain.value = CONFIG.sound.volume;
  if (ringing) {
    ringing.bus.gain.setTargetAtTime(0, now, DUCK);
    for (const source of ringing.sources) source.stop(now + DUCK_STOP);
  }
  const bus = context.createGain();
  bus.connect(master);
  const sources: OscillatorNode[] = [];
  for (const partial of chime.partials) {
    const source = context.createOscillator();
    source.frequency.value = partial.frequency;
    const level = context.createGain();
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(partial.gain, now + chime.attack);
    // An exponential fall that is inaudible by the end of `decay`.
    level.gain.setTargetAtTime(0, now + chime.attack, partial.decay / 5);
    source.connect(level).connect(bus);
    source.start(now);
    source.stop(now + chime.attack + partial.decay);
    sources.push(source);
  }
  ringing = { bus, sources };
}

function chimeTile(number: number | undefined): void {
  const element = number === undefined ? undefined : ELEMENTS[number - 1];
  if (element) playChime(chimeOf(element.number, element.category, CONFIG.sound));
}

function chimeUnderfoot(): void {
  chimeTile(useAppStore.getState().activeTile?.number);
}

/**
 * Switches sound on or off. On, it creates the audio context if there is none yet, plays the
 * chime of the tile underfoot, so the switch is heard to have worked, and from then on chimes
 * for every tile that wakes; off, it suspends the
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
    // Every tile that wakes chimes: the store changes only when the tile underfoot does.
    useAppStore.subscribe((s, before) => {
      if (s.activeTile?.number !== before.activeTile?.number) chimeTile(s.activeTile?.number);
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
