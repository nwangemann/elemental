import { expect, test, type Page } from '@playwright/test';

const slow = (ms: number) => (process.env.CI ? ms * 4 : ms);

/**
 * Counts what the page does with WebAudio, since a test cannot hear it: contexts made,
 * oscillators and noise sources created, and how long each oscillator was asked to play (ms, from
 * its start to its stop), which tells a tick (20) and a stomp's thump (200) from chimes and step
 * tones, and how many looped noise sources started (a leap's whoosh; a footstep plays a slice). A
 * string, because this folder is checked without the DOM library.
 */
const PROBE = `
  window.soundProbe = { contexts: [], oscillators: 0, noises: 0, loops: 0, peak: 0, stops: [] };
  const play = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.loop) window.soundProbe.loops++;
    return play.apply(this, args);
  };
  // Measured from the oscillator's own start time, not from the clock: under load the audio
  // clock moves on between the app reading it and this probe reading it, and 200 becomes 195.
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (when) {
    this.probeStart = when ?? this.context.currentTime;
    return start.call(this, when);
  };
  const stop = OscillatorNode.prototype.stop;
  OscillatorNode.prototype.stop = function (when) {
    const from = this.probeStart ?? this.context.currentTime;
    window.soundProbe.stops.push(Math.round((when - from) * 1000));
    return stop.call(this, when);
  };
  const Real = window.AudioContext;
  // Whatever reaches the speakers also reaches an analyser, which keeps the loudest sample seen.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && !this.context.probeTap) {
      const tap = (this.context.probeTap = this.context.createAnalyser());
      const samples = new Float32Array(tap.fftSize);
      setInterval(() => {
        tap.getFloatTimeDomainData(samples);
        for (const s of samples) window.soundProbe.peak = Math.max(window.soundProbe.peak, Math.abs(s));
      }, 20);
      connect.call(this, tap);
    }
    return connect.call(this, to, ...rest);
  };
  window.AudioContext = class extends Real {
    constructor(options) {
      super(options);
      window.soundProbe.contexts.push(this);
    }
    createOscillator() {
      window.soundProbe.oscillators++;
      return super.createOscillator();
    }
    createBufferSource() {
      window.soundProbe.noises++;
      return super.createBufferSource();
    }
  };
`;

interface Probe {
  contexts: number;
  state: string | null;
  oscillators: number;
  noises: number;
  loops: number;
  peak: number;
  stops: number[];
}

const probe = (page: Page) =>
  page.evaluate<Probe>(`({
    contexts: window.soundProbe.contexts.length,
    state: window.soundProbe.contexts[0]?.state ?? null,
    oscillators: window.soundProbe.oscillators,
    noises: window.soundProbe.noises,
    loops: window.soundProbe.loops,
    peak: window.soundProbe.peak,
    stops: window.soundProbe.stops,
  })`);

async function ready(page: Page, path = '/', tile = '1') {
  await page.addInitScript(PROBE);
  await page.goto(path);
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', tile, {
    timeout: slow(15_000),
  });
}

test('sound is off to begin with: no audio context and no engine chunk', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'script') scripts.push(r.url());
  });
  await ready(page);
  const button = page.getByRole('button', { name: /^Sound/ });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowRight');
  expect((await probe(page)).contexts).toBe(0);
  expect(scripts.filter((url) => /engine/.test(url))).toEqual([]);
});

test('M switches sound on with a chime, and the choice survives a reload', async ({ page }) => {
  await ready(page);
  const button = page.getByRole('button', { name: /^Sound/ });
  await page.keyboard.press('m');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-sound]')).toHaveText('Sound on');
  await expect.poll(async () => (await probe(page)).state).toBe('running');
  // The chime of the tile underfoot confirms the switch.
  await expect.poll(async () => (await probe(page)).oscillators).toBeGreaterThan(0);
  expect((await probe(page)).contexts).toBe(1);

  // A visit that starts with sound on makes no context until the first press.
  await page.reload();
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', '1', {
    timeout: slow(15_000),
  });
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  expect((await probe(page)).contexts).toBe(0);
  await page.keyboard.press('Shift');
  await expect.poll(async () => (await probe(page)).state).toBe('running');

  // Off again: the context is suspended, and the next visit starts silent.
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await probe(page)).state).toBe('suspended');
  await page.reload();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('a tile that wakes chimes, once, and only with sound on', async ({ page }) => {
  await ready(page);
  const status = page.locator('[data-tile]');
  // Silent: stepping onto lithium makes nothing.
  await page.keyboard.press('k');
  await expect(status).toHaveAttribute('data-tile', '3', { timeout: slow(10_000) });
  expect((await probe(page)).contexts).toBe(0);

  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).oscillators).toBeGreaterThan(0);
  const before = (await probe(page)).oscillators;
  // Back onto hydrogen, a nonmetal: its chime has two partials, and the float it sets off
  // (a gas lighter than air) adds its one rising tone.
  await page.keyboard.press('i');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(10_000) });
  await expect.poll(async () => (await probe(page)).oscillators).toBe(before + 3);
  // Standing there adds nothing.
  await page.waitForTimeout(500);
  expect((await probe(page)).oscillators).toBe(before + 3);
});

test('gold chimes a brighter bell, one partial more than platinum on the same note', async ({
  page,
}) => {
  // Switching sound on while standing chimes the tile underfoot and nothing else.
  const partials = async () => {
    const before = (await probe(page)).oscillators;
    await page.keyboard.press('m');
    await expect.poll(async () => (await probe(page)).oscillators).toBeGreaterThan(before);
    await page.waitForTimeout(300);
    const { oscillators } = await probe(page);
    await page.keyboard.press('m');
    await expect.poll(async () => (await probe(page)).state).toBe('suspended');
    return oscillators - before;
  };
  await ready(page, '/#/Pt', '78');
  expect(await partials()).toBe(4);
  // A fly-to with sound off makes nothing.
  await page.evaluate("location.hash = '#/Au'");
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', '79', {
    timeout: slow(15_000),
  });
  expect(await partials()).toBe(5);
});

test('walking makes footsteps, and none once sound is off again', async ({ page }) => {
  await ready(page);
  const walk = async () => {
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(slow(700));
    await page.keyboard.up('ArrowDown');
  };
  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('running');
  await walk();
  expect((await probe(page)).noises).toBeGreaterThan(0);
  // A chime and some steps were really rendered: not silent, and nowhere near clipping.
  const { peak } = await probe(page);
  expect(peak).toBeGreaterThan(0.01);
  expect(peak).toBeLessThan(0.7);

  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('suspended');
  // Counted only now: the figure may still land a last step between the key coming up and M.
  const after = (await probe(page)).noises;
  await walk();
  expect((await probe(page)).noises).toBe(after);
});

test('the volume slider beside Sound sets the level, and the level is kept', async ({ page }) => {
  await ready(page);
  const volume = page.getByRole('slider', { name: 'Volume' });
  const walk = async () => {
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(slow(700));
    await page.keyboard.up('ArrowDown');
  };
  const quiet = async () => {
    await page.waitForTimeout(300);
    await page.evaluate('window.soundProbe.peak = 0');
  };
  // Shown only while sound is on.
  await expect(volume).toHaveCount(0);
  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('running');
  await expect(volume).toHaveValue('100');
  await expect(volume).toHaveAttribute('aria-valuetext', '100%');

  // At zero the footsteps reach nothing; back at full they are heard again.
  await volume.fill('0');
  await expect(volume).toHaveAttribute('aria-valuetext', '0%');
  await quiet();
  await volume.blur();
  await walk();
  expect((await probe(page)).noises).toBeGreaterThan(0);
  expect((await probe(page)).peak).toBeLessThan(0.001);
  await volume.fill('100');
  await quiet();
  await volume.blur();
  await walk();
  expect((await probe(page)).peak).toBeGreaterThan(0.01);

  // The arrow keys move it, not the figure, and the level survives a reload.
  await volume.focus();
  const tile = await page.locator('[data-tile]').getAttribute('data-tile');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(volume).toHaveValue('90');
  await page.waitForTimeout(500);
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', tile ?? '');
  await page.reload();
  await expect(volume).toHaveValue('90');
  await page.getByRole('button', { name: /^Sound/ }).click();
  await expect(volume).toHaveCount(0);
});

test('uranium thumps under the stomp and ticks a burst that ends; iron does neither', async ({
  page,
}) => {
  await ready(page, '/#/Pa', '91');
  const status = page.locator('[data-tile]');
  const count = async (ms: number) => (await probe(page)).stops.filter((s) => s === ms).length;
  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('running');
  // Standing where the visit began is no arrival: nothing ticks.
  await page.waitForTimeout(500);
  expect(await count(20)).toBe(0);

  // Onto uranium: denser than lead, so it stomps, and with no stable isotope, so it ticks:
  // seven times, few for its long half-life.
  await page.keyboard.press('l');
  await expect(status).toHaveAttribute('data-tile', '92', { timeout: slow(10_000) });
  await expect.poll(() => count(20), { timeout: slow(10_000) }).toBe(7);
  expect(await count(200)).toBe(1);
  // The burst is over: standing there adds no more.
  await page.waitForTimeout(1000);
  expect(await count(20)).toBe(7);

  await page.evaluate("location.hash = '#/Mn'");
  await expect(status).toHaveAttribute('data-tile', '25', { timeout: slow(10_000) });
  await page.keyboard.press('l');
  await expect(status).toHaveAttribute('data-tile', '26', { timeout: slow(10_000) });
  await page.waitForTimeout(600);
  expect(await count(20)).toBe(7);
  expect(await count(200)).toBe(1);
});

test('picking up pops, tossing falls, and a compound forming strikes its chord', async ({
  page,
}) => {
  await ready(page);
  const count = async (ms: number) => (await probe(page)).stops.filter((s) => s === ms).length;
  const oscillators = async () => (await probe(page)).oscillators;
  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('running');
  await expect.poll(oscillators).toBeGreaterThan(0);
  await page.waitForTimeout(300);

  // One hydrogen: a 60 ms pop and nothing else.
  let before = await oscillators();
  await page.keyboard.press('c');
  await expect.poll(() => count(60)).toBe(1);
  expect(await oscillators()).toBe(before + 1);
  // A second makes H₂: another pop, and the chord of its one element, hydrogen's two partials.
  before = await oscillators();
  await page.keyboard.press('c');
  await expect.poll(oscillators).toBe(before + 3);
  expect(await count(60)).toBe(2);
  // Dropping one is a 150 ms fall, and no chord: nothing formed.
  before = await oscillators();
  await page.keyboard.press('Backspace');
  await expect.poll(() => count(150)).toBe(1);
  await page.waitForTimeout(300);
  expect(await oscillators()).toBe(before + 1);

  // Muted, the carry still changes but makes nothing.
  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('suspended');
  before = await oscillators();
  await page.keyboard.press('c');
  await page.keyboard.press('Backspace');
  await page.waitForTimeout(300);
  expect(await oscillators()).toBe(before);
});

test('a fly-to leap whooshes once as it takes off, and not while muted', async ({ page }) => {
  await ready(page);
  const status = page.locator('[data-tile]');
  const loops = async () => (await probe(page)).loops;
  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('running');
  await page.evaluate("location.hash = '#/Fe'");
  await expect(status).toHaveAttribute('data-tile', '26', { timeout: slow(10_000) });
  expect(await loops()).toBe(1);

  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('suspended');
  await page.evaluate("location.hash = '#/H'");
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(10_000) });
  expect(await loops()).toBe(1);
});

test('climbing a cliff ticks on the way up', async ({ page }) => {
  // Krypton is a gas, bromine a far denser liquid: stepping left from krypton climbs a face.
  await ready(page, '/#/Kr?lens=density', '36');
  const ticks = async () => (await probe(page)).stops.filter((s) => s === 40).length;
  await page.keyboard.press('m');
  await expect.poll(async () => (await probe(page)).state).toBe('running');
  await page.waitForTimeout(1_000);
  expect(await ticks()).toBe(0);
  await page.keyboard.press('j');
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', '35', {
    timeout: slow(10_000),
  });
  expect(await ticks()).toBeGreaterThan(0);
});
