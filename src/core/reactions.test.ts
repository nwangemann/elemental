import { describe, expect, it } from 'vitest';
import { GROUND } from './boundary.ts';
import { CONFIG_DEFAULTS } from './config.ts';
import { ELEMENTS } from './elements/index.ts';
import {
  createLedge,
  LEDGE_HOP,
  LEDGE_STAND,
  standingOn,
  startLeapHop,
  stepLedge,
} from './ledge.ts';
import {
  createReact,
  landingWeight,
  REACT_FLOAT,
  REACT_STOMP,
  REACTION_MIN,
  reactionAt,
  reactionOf,
  stepReact,
  tickBurst,
  tickGap,
} from './reactions.ts';

const P = CONFIG_DEFAULTS.reactions;
const C = CONFIG_DEFAULTS.character;
const DT = 1 / 60;
const TOP = 0.18;
const number = (symbol: string) => ELEMENTS.find((e) => e.symbol === symbol)!.number;
const of = (symbol: string) => reactionAt(number(symbol));
const symbols = (pick: (r: ReturnType<typeof reactionAt>) => number) =>
  ELEMENTS.filter((e) => pick(reactionAt(e.number)) > 0).map((e) => e.symbol);

describe('reactionOf', () => {
  it('floats exactly the gases lighter than air, hydrogen most', () => {
    expect(symbols((r) => r.float)).toEqual(['H', 'He', 'N', 'Ne']);
    expect(of('H').float).toBeGreaterThan(of('He').float);
    expect(of('He').float).toBeGreaterThan(of('Ne').float);
    expect(of('Ne').float).toBeGreaterThan(REACTION_MIN);
    // Nitrogen is all but neutral in air: too weak for a hop.
    expect(of('N').float).toBeLessThan(REACTION_MIN);
    expect(of('H').float).toBeLessThan(1);
  });

  it('stomps what is denser than lead, osmium hardest, and never a gas', () => {
    const stomping = symbols((r) => r.stomp);
    expect(stomping).toContain('Au');
    expect(stomping).toContain('Hg');
    expect(stomping).toContain('U');
    expect(stomping).not.toContain('Pb');
    expect(stomping).not.toContain('Fe');
    expect(of('Os').stomp).toBe(1);
    for (const e of ELEMENTS) {
      const r = reactionAt(e.number);
      expect(r.stomp).toBeLessThanOrEqual(1);
      if (e.standardState === 'gas') expect(r.stomp).toBe(0);
      expect(r.float * r.stomp).toBe(0);
    }
    expect(of('W').stomp).toBeGreaterThan(of('Hg').stomp);
  });

  it('ticks where there is no stable isotope', () => {
    const ticking = symbols((r) => r.tick);
    expect(ticking.slice(0, 4)).toEqual(['Tc', 'Pm', 'Po', 'At']);
    expect(ticking).toHaveLength(2 + 118 - 83);
    expect(of('Pb').tick).toBe(0);
    expect(of('U').stomp).toBeGreaterThan(0);
  });

  it('ticks harder the shorter the half-life, from bismuth (none) to oganesson', () => {
    expect(of('Bi').tick).toBe(0);
    expect(of('Og').tick).toBe(1);
    for (const [slow, quick] of [
      ['Th', 'U'],
      ['U', 'Pu'],
      ['Pu', 'Ra'],
      ['Ra', 'Rn'],
      ['Rn', 'Fr'],
      ['Fr', 'Fl'],
      ['Fl', 'Og'],
    ])
      expect(of(quick!).tick).toBeGreaterThan(of(slow!).tick);
    expect(of('U').tick).toBeCloseTo(0.32, 2);
  });

  it('sizes the burst by the tick level', () => {
    expect(tickBurst(of('Bi').tick, P)).toBe(0);
    expect(tickBurst(0.5, P)).toBe(P.tickCount);
    expect(tickBurst(of('U').tick, P)).toBe(7);
    expect(tickBurst(of('Ra').tick, P)).toBe(9);
    expect(tickBurst(of('Og').tick, P)).toBe(16);
    for (const e of ELEMENTS.filter((x) => x.halfLife !== null && x.number !== 83))
      expect(tickBurst(reactionAt(e.number).tick, P)).toBeGreaterThanOrEqual(6);
    expect(tickBurst(1, { ...P, tickSpread: 0 })).toBe(P.tickCount);
  });

  it('gives nothing to an element with no measured density, or to the ground', () => {
    expect(reactionOf({ density: null, standardState: 'gas', halfLife: null })).toEqual({
      float: 0,
      stomp: 0,
      tick: 0,
    });
    expect(of('Og')).toEqual({ float: 0, stomp: 0, tick: 1 });
    expect(reactionAt(GROUND)).toEqual({ float: 0, stomp: 0, tick: 0 });
  });
});

describe('landingWeight', () => {
  it('is 1 on a plain tile, lighter on a float, heavier on a stomp, and never negative', () => {
    expect(landingWeight(of('Fe'), P)).toBe(1);
    expect(landingWeight(of('He'), P)).toBeLessThan(0.5);
    expect(landingWeight(of('Os'), P)).toBe(1 + P.stompWeight);
    for (const e of ELEMENTS) expect(landingWeight(reactionAt(e.number), P)).toBeGreaterThan(0);
  });
});

/** Walks the figure from `from` onto `to` on a flat table and runs `seconds`, logging events. */
function arrive(to: number, { landed = false, motion = true, seconds = 6 } = {}) {
  const ledge = createLedge(TOP, landed ? GROUND : number('Fe'));
  if (landed) ledge.y = 0;
  const react = createReact(standingOn(ledge));
  const log = { began: 0, strength: 0, weights: [] as number[], ticks: [] as number[], peak: TOP };
  let wasUp = false;
  for (let t = 0; t < seconds; t += DT) {
    stepLedge(ledge, to, TOP, DT, C);
    const down = wasUp && ledge.mode === LEDGE_STAND;
    wasUp = ledge.mode !== LEDGE_STAND;
    stepReact(react, ledge, down, motion, DT, P);
    // A hop that began this frame counts as up for the next.
    wasUp = ledge.mode !== LEDGE_STAND;
    if (react.began) {
      log.began = react.began;
      log.strength = react.strength;
    }
    if (react.weight > 0) log.weights.push(react.weight);
    if (react.ticked) log.ticks.push(t);
    log.peak = Math.max(log.peak, ledge.y);
  }
  return { ledge, react, log };
}

describe('stepReact', () => {
  it('floats up slowly on helium and lands softly, the tile awake throughout', () => {
    const ledge = createLedge(TOP, number('Li'));
    const react = createReact(number('Li'));
    const he = number('He');
    stepLedge(ledge, he, TOP, DT, C);
    stepReact(react, ledge, false, true, DT, P);
    expect(react.began).toBe(REACT_FLOAT);
    expect(ledge.mode).toBe(LEDGE_HOP);
    expect(standingOn(ledge)).toBe(he);
    let frames = 0;
    let peak = 0;
    while (ledge.mode === LEDGE_HOP) {
      stepLedge(ledge, he, TOP, DT, C);
      expect(standingOn(ledge)).toBe(he);
      peak = Math.max(peak, ledge.y - TOP);
      frames += 1;
    }
    stepReact(react, ledge, true, true, DT, P);
    expect(peak).toBeCloseTo(P.floatHeight * reactionAt(he).float, 2);
    expect(frames * DT).toBeGreaterThan(2 * C.hopDuration);
    expect(react.began).toBe(0);
    expect(ledge.squash).toBeLessThan(C.landSquash / 2);
  });

  it('stomps on osmium: a short hop and a heavy landing', () => {
    const { log, ledge } = arrive(number('Os'), { seconds: 1 });
    expect(log.began).toBe(REACT_STOMP);
    expect(log.strength).toBe(1);
    expect(log.peak - TOP).toBeLessThan(C.hopHeight);
    expect(log.weights).toEqual([1 + P.stompWeight]);
    expect(ledge.mode).toBe(LEDGE_STAND);
  });

  it('does nothing on a plain tile or a weak reaction', () => {
    for (const symbol of ['Fe', 'N', 'Tl']) {
      const { log } = arrive(number(symbol), { seconds: 1 });
      expect(log.began).toBe(0);
      expect(log.peak).toBeCloseTo(TOP);
    }
  });

  it('plays no hop when the figure lands on the tile, only the weight', () => {
    const { log } = arrive(number('Os'), { landed: true, seconds: 1.5 });
    expect(log.began).toBe(0);
    expect(log.weights).toEqual([1 + P.stompWeight]);
  });

  it('with reduced motion keeps the weight and the ticks but starts nothing', () => {
    const { log, ledge } = arrive(number('U'), { motion: false });
    expect(log.began).toBe(0);
    expect(log.peak).toBeCloseTo(TOP);
    expect(log.ticks).toHaveLength(7);
    expect(ledge.squash).toBe(0);
  });

  it('ticks a burst that thins out and ends', () => {
    const { log, react } = arrive(number('Tc'));
    expect(log.ticks).toHaveLength(tickBurst(of('Tc').tick, P));
    expect(react.ticks).toBe(0);
    const gaps = log.ticks.slice(1).map((t, i) => t - log.ticks[i]!);
    expect(gaps.at(-1)!).toBeGreaterThan(3 * gaps[0]!);
    expect(log.ticks.at(-1)!).toBeLessThan(5);
    for (let k = 0; k < 8; k++) expect(tickGap(k, 43, 8, P)).toBeGreaterThan(0.03);
  });

  it("packs a short half-life's many ticks into about the same time", () => {
    const slow = arrive(number('Th'), { seconds: 8 }).log.ticks;
    const quick = arrive(number('Og'), { seconds: 8 }).log.ticks;
    expect(slow).toHaveLength(6);
    expect(quick).toHaveLength(16);
    expect(quick.at(-1)!).toBeLessThan(5);
    expect(quick.at(-1)! / slow.at(-1)!).toBeGreaterThan(0.6);
    expect(quick.at(-1)! / slow.at(-1)!).toBeLessThan(1.6);
    for (let k = 0; k < 16; k++) expect(tickGap(k, 118, 16, P)).toBeGreaterThan(0.02);
  });

  it('stops ticking when the figure leaves', () => {
    const ledge = createLedge(TOP, number('U'));
    const react = createReact(number('Np'));
    stepReact(react, ledge, false, false, DT, P);
    expect(react.ticks).toBe(7);
    stepLedge(ledge, number('Pa'), TOP, DT, C);
    stepReact(react, ledge, false, false, DT, P);
    expect(react.ticks).toBe(tickBurst(of('Pa').tick, P));
    const fe = createLedge(TOP, number('Fe'));
    stepReact(react, fe, false, false, DT, P);
    expect(react.ticks).toBe(0);
  });

  it('lets the figure walk off mid-float and drop onto the next tile', () => {
    const he = number('He');
    const ne = number('Ne');
    const ledge = createLedge(TOP, number('Li'));
    const react = createReact(number('Li'));
    stepLedge(ledge, he, TOP, DT, C);
    stepReact(react, ledge, false, true, DT, P);
    for (let i = 0; i < 12; i++) stepLedge(ledge, he, TOP, DT, C);
    expect(ledge.y).toBeGreaterThan(TOP + 0.05);
    let frames = 0;
    while (ledge.mode !== LEDGE_STAND && frames++ < 120) stepLedge(ledge, ne, TOP, DT, C);
    expect(ledge.inPlace).toBe(false);
    expect(standingOn(ledge)).toBe(ne);
    stepReact(react, ledge, true, true, DT, P);
    // It landed there, so neon gives a soft landing and no second float.
    expect(react.began).toBe(0);
    expect(react.weight).toBeLessThan(1);
  });

  describe('a hop that arrives on a float tile', () => {
    it('stretches a hop from the ground: higher, longer and soft, with the float tone', () => {
      const plain = hopOnto(number('Li'), 1);
      const h = hopOnto(number('H'), 1);
      const f = of('H').float;
      expect(plain.began).toBe(0);
      expect(h.began).toBe(REACT_FLOAT);
      expect(h.strength).toBe(f);
      expect(h.peak - plain.peak).toBeCloseTo(P.floatHeight * f, 1);
      expect(h.seconds - plain.seconds).toBeCloseTo(P.floatTime * (0.5 + 0.5 * f), 1);
      expect(h.weight).toBeCloseTo(landingWeight(of('H'), P));
      // It lands with the float spent: no second float on the spot.
      expect(h.lift).toBe(false);
      expect(h.ledge.mode).toBe(LEDGE_STAND);
      expect(standingOn(h.ledge)).toBe(number('H'));
    });

    it('stretches a micro-hop between tiles, more for a stronger float', () => {
      const ne = hopOnto(number('Ne'), TOP + 0.04, true, number('F'), TOP);
      const he = hopOnto(number('He'), TOP + 0.04, true, number('Li'), TOP);
      expect(ne.began).toBe(REACT_FLOAT);
      expect(he.peak).toBeGreaterThan(ne.peak);
      expect(he.seconds).toBeGreaterThan(ne.seconds);
      expect(ne.seconds).toBeGreaterThan(2 * C.microHopDuration);
    });

    it('leaves a stomp, a weak float and reduced motion alone', () => {
      const plain = hopOnto(number('Li'), 1);
      for (const symbol of ['Os', 'N']) {
        const r = hopOnto(number(symbol), 1);
        expect(r.began).toBe(0);
        expect(r.seconds).toBeCloseTo(plain.seconds);
      }
      const still = hopOnto(number('H'), 1, false);
      expect(still.began).toBe(0);
      expect(still.seconds).toBeCloseTo(plain.seconds);
      expect(still.weight).toBeLessThan(1);
    });

    it('stretches a leap without moving it back along its path', () => {
      const ledge = createLedge(TOP, number('Li'));
      const react = createReact(number('Li'));
      startLeapHop(ledge, number('He'), 0.4, 1);
      stepLedge(ledge, number('He'), TOP, DT, C);
      const at = ledge.hopTime / ledge.hopLength;
      stepReact(react, ledge, false, true, DT, P);
      expect(react.began).toBe(REACT_FLOAT);
      expect(ledge.hopLength).toBeGreaterThan(1.5);
      expect(ledge.hopApex).toBeGreaterThan(0.6);
      expect(ledge.hopTime / ledge.hopLength).toBeCloseTo(at, 6);
      // Only once per hop.
      stepLedge(ledge, number('He'), TOP, DT, C);
      const length = ledge.hopLength;
      stepReact(react, ledge, false, true, DT, P);
      expect(react.began).toBe(0);
      expect(ledge.hopLength).toBe(length);
    });
  });
});

/** Hops from `from` (ground or a tile) at height `y0` onto `to` at `top`; logs the flight. */
function hopOnto(to: number, top: number, motion = true, from = GROUND, y0 = 0) {
  const ledge = createLedge(y0, from);
  const react = createReact(from);
  let began = 0;
  let strength = 0;
  let peak = 0;
  let frames = 0;
  let weight = 0;
  let lift = false;
  while (frames < 600) {
    const was = ledge.mode;
    stepLedge(ledge, to, top, DT, C);
    stepReact(react, ledge, was === LEDGE_HOP && ledge.mode === LEDGE_STAND, motion, DT, P);
    if (react.began) [began, strength] = [react.began, react.strength];
    if (react.weight) weight = react.weight;
    lift ||= react.began === REACT_FLOAT && ledge.inPlace;
    peak = Math.max(peak, ledge.y);
    frames += 1;
    if (was === LEDGE_HOP && ledge.mode === LEDGE_STAND) break;
  }
  return { began, strength, peak, seconds: frames * DT, weight, lift, ledge, react };
}
