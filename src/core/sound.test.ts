import { describe, expect, it } from 'vitest';
import { CONFIG_DEFAULTS } from './config.ts';
import { CATEGORIES } from './elements/categories.ts';
import { themeFor } from './themes.ts';
import {
  CHORD_NOTES,
  MOTION_CLIMB,
  MOTION_PICK,
  MOTION_TOSS,
  chimeOf,
  chimePitch,
  chimeStep,
  footstepOf,
  formChord,
  motionSound,
  reactionSound,
  whooshOf,
} from './sound.ts';

const P = CONFIG_DEFAULTS.sound;
const NUMBERS = Array.from({ length: 118 }, (_, i) => i + 1);

describe('chime pitch', () => {
  it('runs from the top for hydrogen to the set octaves lower for oganesson', () => {
    expect(chimePitch(1, P)).toBeCloseTo(P.chimeTop);
    expect(chimePitch(118, P)).toBeCloseTo(P.chimeTop / 2 ** P.chimeOctaves);
  });

  it('never rises as atomic number rises', () => {
    for (const n of NUMBERS.slice(1))
      expect(chimePitch(n, P)).toBeLessThanOrEqual(chimePitch(n - 1, P));
  });

  it('tells hydrogen from helium, and each of the first four rows from the next', () => {
    expect(chimePitch(2, P)).toBeLessThan(chimePitch(1, P));
    for (const [a, b] of [
      [2, 10],
      [10, 18],
      [18, 36],
    ] as const)
      expect(chimePitch(b, P)).toBeLessThan(chimePitch(a, P));
  });

  it('stays audible on small speakers', () => {
    expect(chimePitch(118, P)).toBeGreaterThanOrEqual(110);
    expect(chimePitch(1, P)).toBeLessThanOrEqual(2000);
  });

  it('uses only notes of the pentatonic scale', () => {
    const allowed = new Set([0, 2, 4, 7, 9]);
    for (const n of NUMBERS) {
      const semitones = 12 * Math.log2(chimePitch(n, P) / chimePitch(118, P));
      expect(semitones).toBeCloseTo(Math.round(semitones), 6);
      expect(allowed.has(Math.round(semitones) % 12)).toBe(true);
    }
  });

  it('gives no run of more than a dozen elements one note', () => {
    let run = 1;
    let longest = 1;
    for (const n of NUMBERS.slice(1)) {
      run = chimeStep(n, P.chimeOctaves) === chimeStep(n - 1, P.chimeOctaves) ? run + 1 : 1;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeLessThanOrEqual(12);
  });
});

describe('chime voices', () => {
  it('gives every family a voice whose partials add up to the chime level', () => {
    for (const category of CATEGORIES)
      for (const n of [1, 26, 118]) {
        const chime = chimeOf(n, category, P);
        expect(chime.attack).toBeGreaterThan(0);
        expect(chime.partials.length).toBeGreaterThan(0);
        expect(chime.partials.reduce((sum, x) => sum + x.gain, 0)).toBeCloseTo(P.chimeGain);
        expect(chime.partials[0]!.frequency).toBeCloseTo(chimePitch(n, P));
        for (const partial of chime.partials) {
          expect(partial.frequency).toBeLessThanOrEqual(10_000);
          expect(partial.decay).toBeGreaterThan(0.05);
          expect(partial.decay).toBeLessThanOrEqual(3);
        }
      }
  });

  it('lets higher partials die away sooner', () => {
    const { partials } = chimeOf(79, 'transition', P);
    expect(partials.length).toBe(4);
    for (let i = 1; i < partials.length; i++)
      expect(partials[i]!.decay).toBeLessThan(partials[i - 1]!.decay);
  });

  it('gives gold a brighter bell than the transition metals', () => {
    const gold = chimeOf(79, 'gold', P);
    const bell = chimeOf(79, 'transition', P);
    expect(gold.partials.length).toBe(bell.partials.length + 1);
    expect(gold.partials.reduce((sum, x) => sum + x.gain, 0)).toBeCloseTo(P.chimeGain);
    // More of its level sits above the fundamental, and it rings longer.
    expect(gold.partials[0]!.gain).toBeLessThan(bell.partials[0]!.gain);
    expect(gold.partials[0]!.decay).toBeGreaterThan(bell.partials[0]!.decay);
    expect(gold.partials.at(-1)!.frequency).toBeLessThanOrEqual(10_000);
    expect(themeFor({ symbol: 'Au', category: 'transition' }).voice).toBe('gold');
    expect(themeFor({ symbol: 'Pt', category: 'transition' }).voice).toBeUndefined();
  });

  it('scales the ring with chimeRing', () => {
    const long = chimeOf(10, 'noble-gas', { ...P, chimeRing: 2 });
    expect(long.partials[0]!.decay).toBeCloseTo(chimeOf(10, 'noble-gas', P).partials[0]!.decay * 2);
  });

  it('sounds different for different families on the same note', () => {
    const seen = new Set(CATEGORIES.map((c) => JSON.stringify(chimeOf(26, c, P))));
    expect(seen.size).toBe(CATEGORIES.length);
  });
});

describe('footsteps', () => {
  it('gives the ground and every family a short, bounded step', () => {
    for (const category of [null, ...CATEGORIES]) {
      const s = footstepOf(category);
      expect(s.frequency).toBeGreaterThanOrEqual(100);
      expect(s.frequency).toBeLessThanOrEqual(6000);
      expect(s.q).toBeGreaterThan(0);
      expect(s.length).toBeGreaterThan(0.02);
      expect(s.length).toBeLessThanOrEqual(0.15);
      expect(s.gain).toBeGreaterThan(0);
      expect(s.gain).toBeLessThanOrEqual(1);
      expect(s.toneGain).toBeLessThanOrEqual(0.3);
      expect(s.tone > 0).toBe(s.toneGain > 0);
    }
  });

  it('differs by family, and the ground is the dullest', () => {
    const steps = CATEGORIES.map((c) => footstepOf(c));
    expect(new Set(steps.map((s) => JSON.stringify(s))).size).toBe(CATEGORIES.length);
    for (const s of steps) expect(s.frequency).toBeGreaterThan(footstepOf(null).frequency);
  });
});

describe('reaction sounds', () => {
  it('rises for a float, falls low for a stomp and clicks for a tick', () => {
    const [float, stomp, tick] = [1, 2, 3].map((kind) => reactionSound(kind, 1, P));
    expect(float!.to).toBeGreaterThan(float!.from);
    expect(stomp!.to).toBeLessThan(stomp!.from);
    expect(stomp!.from).toBeLessThan(float!.from);
    expect(tick!.length).toBeLessThan(0.05);
    expect(tick!.from).toBeGreaterThan(1000);
  });

  it('stays audible, short and bounded, and scales with strength', () => {
    for (const kind of [1, 2, 3]) {
      const full = reactionSound(kind, 1, P);
      expect(Math.min(full.from, full.to)).toBeGreaterThanOrEqual(50);
      expect(Math.max(full.from, full.to)).toBeLessThanOrEqual(4000);
      expect(full.attack).toBeLessThan(full.length);
      expect(full.length).toBeLessThanOrEqual(0.6);
      expect(full.gain).toBeGreaterThan(0);
      expect(full.gain).toBeLessThanOrEqual(P.reactGain);
      expect(reactionSound(kind, 0.5, P).gain).toBeCloseTo(full.gain / 2);
      // A heavy landing's strength can pass 1; the level does not.
      expect(reactionSound(kind, 1.5, P).gain).toBe(full.gain);
    }
  });
});

describe('motion sounds', () => {
  it('pops up for a pick-up and falls for a toss', () => {
    const pick = motionSound(MOTION_PICK, 0, P);
    const toss = motionSound(MOTION_TOSS, 0, P);
    expect(pick.to).toBeGreaterThan(pick.from);
    expect(toss.to).toBeLessThan(toss.from);
  });

  it('raises a climb tick as the climb goes up, by an octave at most', () => {
    const low = motionSound(MOTION_CLIMB, 0, P);
    const high = motionSound(MOTION_CLIMB, 1, P);
    expect(high.from).toBeCloseTo(low.from * 2);
    expect(motionSound(MOTION_CLIMB, 5, P).from).toBeCloseTo(high.from);
    expect(motionSound(MOTION_PICK, 1, P).from).toBe(motionSound(MOTION_PICK, 0, P).from);
  });

  it('stays short, quieter than a chime and scales with motionGain', () => {
    for (const kind of [MOTION_CLIMB, MOTION_PICK, MOTION_TOSS]) {
      const blip = motionSound(kind, 0.5, P);
      expect(blip.length).toBeLessThanOrEqual(0.2);
      expect(blip.attack).toBeLessThan(blip.length);
      expect(blip.gain).toBeGreaterThan(0);
      expect(blip.gain).toBeLessThan(P.chimeGain);
      expect(motionSound(kind, 0.5, { ...P, motionGain: 0 }).gain).toBe(0);
    }
  });

  it('sweeps a leap whoosh upward, for about the leap, and bounds its length', () => {
    const w = whooshOf(0.8, P);
    expect(w.high).toBeGreaterThan(w.low);
    expect(w.length).toBe(0.8);
    expect(whooshOf(0, P).length).toBe(0.25);
    expect(whooshOf(9, P).length).toBe(2);
    expect(w.gain).toBeLessThan(P.chimeGain);
  });
});

describe('forming chord', () => {
  it('plays each element once, lightest first, a strum apart', () => {
    const chord = formChord(
      [
        [8, 'nonmetal'],
        [1, 'nonmetal'],
        [1, 'nonmetal'],
      ],
      P,
    );
    expect(chord).toHaveLength(2);
    expect(chord[0]!.chime.partials[0]!.frequency).toBe(chimePitch(1, P));
    expect(chord[1]!.delay).toBeCloseTo(P.chordSpread);
  });

  it('caps the notes and keeps the whole chord no louder than a chime', () => {
    const many = NUMBERS.slice(0, 9).map((n) => [n, CATEGORIES[n % CATEGORIES.length]!] as const);
    const chord = formChord(many, P);
    expect(chord).toHaveLength(CHORD_NOTES);
    const each = chord.map((n) => n.chime.partials.reduce((sum, q) => sum + q.gain, 0));
    for (const level of each) expect(level).toBeCloseTo(P.chimeGain / Math.sqrt(CHORD_NOTES));
    expect(formChord([], P)).toEqual([]);
  });
});
