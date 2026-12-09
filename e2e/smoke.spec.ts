import { type Page, expect, test } from '@playwright/test';

// CI runners draw with a software GPU, often below 10 fps. Walking caps each frame's step at
// 0.1 s, so there it moves slower than real time: give anything that waits on the scene longer.
const slow = (ms: number) => (process.env.CI ? ms * 4 : ms);

// The build blanks the part of three's shader library the app does not use (ADR 27). A shader
// that needed a blanked chunk fails to compile, and three only says so in the console: every
// test here fails if it does.
const shaderErrors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const found: string[] = [];
  shaderErrors.set(page, found);
  page.on('console', (message) => {
    const text = message.text();
    if (/Shader Error|program not valid/.test(text)) found.push(text.slice(0, 200));
  });
});
test.afterEach(({ page }) => {
  expect(shaderErrors.get(page) ?? []).toEqual([]);
});

test('the app loads', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'elemental' })).toBeVisible();
});

test('the panel shows the element under the character', async ({ page }) => {
  await page.goto('/');
  const panel = page.getByRole('complementary', { name: 'Hydrogen' });
  await expect(panel).toBeVisible({ timeout: slow(15_000) });
  await panel.getByRole('tab', { name: 'Properties' }).click();
  await expect(panel.getByText('Melting point', { exact: true })).toBeVisible();
  await expect(panel.getByRole('list', { name: 'Highlights' })).toContainText(
    'Least dense of all elements',
  );
});

test('a superheavy element says why its properties are unknown and how briefly it lasts', async ({
  page,
}) => {
  await page.goto('/#/Og');
  const panel = page.getByRole('complementary', { name: 'Oganesson' });
  await expect(panel).toBeVisible({ timeout: slow(15_000) });
  await panel.getByRole('tab', { name: 'Properties' }).click();
  await expect(panel.getByText(/half gone in 0\.58 milliseconds/)).toBeVisible();
  await expect(panel.getByText('0.58 milliseconds (oganesson-294)')).toBeVisible();
  await page.evaluate(() => (location.hash = '#/Lr'));
  const lr = page.getByRole('complementary', { name: 'Lawrencium' });
  await expect(lr.getByText('Melting point', { exact: true })).toBeVisible({
    timeout: slow(15_000),
  });
  await expect(lr.getByText(/a few atoms at a time/)).toHaveCount(0);
  await expect(lr.getByText('11 hours (lawrencium-266)')).toBeVisible();
});

test('clicking the tile below hydrogen walks onto lithium', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  // Let the establishing shot settle, so the camera frames hydrogen at the centre.
  await page.waitForTimeout(3_000);
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2 + box.height * 0.22);
  await expect(status).toHaveAttribute('data-tile', '3', { timeout: slow(5_000) });
  await expect(page.getByRole('complementary', { name: 'Lithium' })).toBeVisible();
});

test('a deep link starts on its element', async ({ page }) => {
  await page.goto('/#/Au');
  await expect(page.getByRole('complementary', { name: 'Gold' })).toBeVisible({
    timeout: slow(15_000),
  });
});

test('the explorer finds an element and flies there', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  await page.keyboard.press('/');
  const search = page.getByRole('combobox', { name: /search/i });
  await expect(search).toBeFocused();
  await search.fill('neon');
  await expect(
    page.getByRole('listbox', { name: 'Elements' }).getByRole('option').first(),
  ).toContainText('Neon');
  await page.keyboard.press('Enter');
  await expect(status).toHaveAttribute('data-tile', '10');
  await expect(page.getByRole('complementary', { name: 'Neon' })).toBeVisible();
  await expect(page).toHaveURL(/#\/Ne$/);
});

// Three of the heroes stand for all of them here (gold, carbon with its separate accent, and
// uranium from a third family); the unit tests check every entry.
test('a hero element turns the panel its own colour, its neighbour keeps the family accent', async ({
  page,
}) => {
  const heroes = [
    ['Au', 'Gold', '#ffc530'],
    ['C', 'Carbon', '#d9f3ff'],
    ['U', 'Uranium', '#c6f53a'],
  ] as const;
  for (const [symbol, name, accent] of heroes) {
    await page.goto(`/#/${symbol}`);
    const panel = page.getByRole('complementary', { name });
    await expect(panel).toBeVisible({ timeout: slow(15_000) });
    await expect(panel).toHaveAttribute('style', new RegExp(`--accent: ?${accent}`));
  }
  await page.goto('/#/Pd');
  const palladium = page.getByRole('complementary', { name: 'Palladium' });
  await expect(palladium).toBeVisible({ timeout: slow(15_000) });
  await expect(palladium).toHaveAttribute('style', /--accent: ?#a5b8cc/);
});

test('the keyboard alone tours tiles and reads a panel', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });

  // Tab reaches the focusable table.
  const scene = page.getByRole('application', { name: /periodic table/i });
  for (let i = 0; i < 10 && (await page.locator('#scene:focus').count()) === 0; i++)
    await page.keyboard.press('Tab');
  await expect(scene).toBeFocused();

  // H → Li → Be → B (over the transition gap) → C.
  for (const [key, tile] of [
    ['k', '3'],
    ['l', '4'],
    ['l', '5'],
    ['l', '6'],
  ] as const) {
    await page.keyboard.press(key);
    await expect(status).toHaveAttribute('data-tile', tile, { timeout: slow(10_000) });
  }

  // Esc closes the panel; Enter opens it with focus inside.
  const panel = page.getByRole('complementary', { name: 'Carbon' });
  await expect(panel).toHaveAttribute('data-open', 'true');
  await page.keyboard.press('Escape');
  await expect(panel).toHaveAttribute('data-open', 'false');
  await page.keyboard.press('Enter');
  await expect(panel).toHaveAttribute('data-open', 'true');
  await expect(panel).toBeFocused();
  // Add to Combine comes first, then the tabs.
  await page.keyboard.press('Tab');
  await expect(panel.getByRole('button', { name: /Add to Combine/ })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  await expect(panel.getByRole('tab', { name: 'Properties' })).toBeFocused();
  await expect(panel.getByText('Melting point', { exact: true })).toBeVisible();
  // Esc from inside the panel returns to the table.
  await page.keyboard.press('Escape');
  await expect(scene).toBeFocused();

  // `?` shows the key map; Esc closes it.
  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keys' });
  await expect(help).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
});

test('walking off the table and pressing R returns to the last tile', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });

  // Hydrogen sits on the left edge: walk left off it onto the ground.
  await page.keyboard.down('ArrowLeft');
  await expect(status).toHaveAttribute('data-off', 'true', { timeout: slow(5_000) });
  await page.keyboard.up('ArrowLeft');
  await expect(status).toHaveText('Off the table. Press R to return.');
  await expect(status).toHaveAttribute('data-tile', '');
  await expect(page.getByRole('button', { name: /back to the table/i })).toBeVisible({
    timeout: slow(5_000),
  });

  await page.keyboard.press('r');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(10_000) });
  await expect(status).toHaveAttribute('data-off', 'false');
  await expect(page.getByRole('button', { name: /back to the table/i })).toBeHidden();
});

test('] and [ step by atomic number', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  await page.keyboard.press(']');
  await expect(status).toHaveAttribute('data-tile', '2', { timeout: slow(10_000) });
  await expect(page.getByRole('complementary', { name: 'Helium' })).toBeVisible();
  await page.keyboard.press('[');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(10_000) });
});

test('the height lens follows the deep link, the H key and the list', async ({ page }) => {
  await page.goto('/#/Fe?lens=density');
  await expect(page.getByRole('complementary', { name: 'Iron' })).toBeVisible({
    timeout: slow(15_000),
  });
  const lens = page.getByRole('combobox', { name: /height/i });
  await expect(lens).toHaveValue('density');

  // H cycles to the next lens, keeps the element in the link and is announced.
  await page.locator('#scene').focus();
  await page.keyboard.press('h');
  await expect(lens).toHaveValue('electronegativity');
  await expect(page).toHaveURL(/#\/Fe\?lens=electronegativity$/);
  await expect(page.locator('.lens-control [role=status]')).toHaveText(
    'Height lens: Electronegativity',
  );

  // The list gains a column for the lens; flat removes the lens from the link.
  await page.getByRole('button', { name: 'List' }).click();
  await expect(page.getByRole('columnheader', { name: 'Electronegativity' })).toBeVisible();
  await page.keyboard.press('Escape');
  await lens.selectOption('');
  await expect(page).toHaveURL(/#\/Fe$/);
});

test('the colour lens follows the deep link and the G key, with a legend', async ({ page }) => {
  await page.goto('/#/Fe?colour=meltingPoint');
  await expect(page.getByRole('complementary', { name: 'Iron' })).toBeVisible({
    timeout: slow(15_000),
  });
  const colour = page.getByRole('combobox', { name: /colour/i });
  await expect(colour).toHaveValue('meltingPoint');
  const legend = page.getByRole('figure', { name: 'Melting point' });
  await expect(legend).toContainText('Lowest: 0.95 K (−272.2 °C)');
  await expect(legend).toContainText('Highest: 3823 K (3550 °C)');
  await expect(legend).toContainText('No data (15)');

  // G cycles to the next lens and is announced; Shift G goes back; the link keeps up.
  await page.locator('#scene').focus();
  await page.keyboard.press('g');
  await expect(colour).toHaveValue('boilingPoint');
  await expect(page).toHaveURL(/#\/Fe\?colour=boilingPoint$/);
  await expect(page.locator('.lens-control [role=status]')).toHaveText(
    'Colour lens: Boiling point',
  );
  await page.keyboard.press('Shift+G');
  await expect(colour).toHaveValue('meltingPoint');

  // Density reads on a log scale; family colours remove the legend and the parameter.
  await colour.selectOption('density');
  await expect(page.getByRole('figure', { name: /Density/ })).toContainText('log scale');
  await colour.selectOption('');
  await expect(page.getByRole('figure')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/Fe$/);
});

test('the temperature lens follows the deep link, the T key and its presets', async ({ page }) => {
  await page.goto('/#/Ga?t=310.15');
  const panel = page.getByRole('complementary', { name: 'Gallium' });
  await expect(panel).toBeVisible({ timeout: slow(15_000) });
  await expect(panel.getByText('At 310 K')).toBeVisible();
  await expect(panel.locator('dt', { hasText: 'At 310 K' }).locator('+ dd')).toHaveText('Liquid');
  const slider = page.getByRole('slider', { name: 'Temperature' });
  await expect(slider).toHaveAttribute('aria-valuetext', '310.1 K (37 °C), body');
  await expect(page.getByRole('button', { name: 'Body' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.scrub-summary')).toHaveText('87 solid, 4 liquid, 11 gas, 16 unknown');

  // A preset moves the slider and the link; the counts are announced once it settles.
  await page.getByRole('button', { name: 'Water boils' }).click();
  await expect(page).toHaveURL(/#\/Ga\?t=373\.15$/);
  await expect(page.locator('.temp-lens [aria-live]')).toHaveText(/\d+ solid, \d+ liquid/);

  // T turns the lens off from the table, which drops the parameter and the panel line...
  await page.locator('#scene').focus();
  await page.keyboard.press('t');
  await expect(slider).toHaveCount(0);
  await expect(page).toHaveURL(/#\/Ga$/);
  await expect(page.locator('.lens-control [role=status]')).toHaveText('Temperature lens off');
  await expect(panel.getByText('At 373 K')).toHaveCount(0);

  // ...and back on at the last temperature, with focus on the slider, whose keys move it.
  await page.keyboard.press('t');
  await expect(slider).toBeFocused();
  await expect(page).toHaveURL(/#\/Ga\?t=373\.15$/);
  await page.keyboard.press('ArrowRight');
  await expect(page).not.toHaveURL(/t=373\.15$/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#scene')).toBeFocused();

  // A link edited by hand to carry all three lenses keeps them all.
  await page.evaluate(() => {
    location.hash = '#/Fe?lens=density&colour=meltingPoint&t=1200';
  });
  await expect(page).toHaveURL(/#\/Fe\?lens=density&colour=meltingPoint&t=1200$/);
  await expect(slider).toHaveAttribute('aria-valuetext', /^1200 K/);
});

test('the discovery timeline follows the deep link, the Y key and its presets', async ({
  page,
}) => {
  await page.goto('/#/Ne?year=1869');
  const panel = page.getByRole('complementary', { name: 'Neon' });
  await expect(panel).toBeVisible({ timeout: slow(15_000) });
  await expect(panel.locator('dt', { hasText: 'In 1869' }).locator('+ dd')).toHaveText(
    'Not yet discovered',
  );
  const slider = page.getByRole('slider', { name: 'Discovery' });
  await expect(slider).toHaveAttribute('aria-valuetext', "1869, mendeleev's table");
  await expect(page.getByRole('button', { name: "Mendeleev's table" })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.era-lens .scrub-summary').first()).toHaveText('63 known, 55 to come');

  // A preset moves the slider and the link; the counts are announced once it settles.
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(page).toHaveURL(/#\/Ne\?year=2010$/);
  await expect(panel.locator('dt', { hasText: 'In 2010' }).locator('+ dd')).toHaveText('Known');
  await expect(page.locator('.era-lens [aria-live]')).toHaveText(/^118 known, 0 to come/);

  // Y turns the lens off from the table, which drops the parameter and the panel line...
  await page.locator('#scene').focus();
  await page.keyboard.press('y');
  await expect(slider).toHaveCount(0);
  await expect(page).toHaveURL(/#\/Ne$/);
  await expect(page.locator('.lens-control [role=status]')).toHaveText('Discovery lens off');
  await expect(panel.getByText('In 2010')).toHaveCount(0);

  // ...and back on at the last year, with focus on the slider; Home goes to Antiquity.
  await page.keyboard.press('y');
  await expect(slider).toBeFocused();
  await expect(page.locator('.lens-control [role=status]')).toHaveText('Discovery lens: 2010');
  await page.keyboard.press('Home');
  await expect(page).toHaveURL(/#\/Ne\?year=antiquity$/);
  await expect(slider).toHaveAttribute('aria-valuetext', 'Antiquity, antiquity');
  await page.keyboard.press('Escape');
  await expect(page.locator('#scene')).toBeFocused();
});

test('the timeline plays to today, and the slider pauses it', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/#/Ne?year=antiquity');
  const slider = page.getByRole('slider', { name: 'Discovery' });
  await expect(slider).toBeVisible({ timeout: slow(15_000) });
  const status = page.locator('.lens-control [role=status]');
  const play = page.locator('.era-play');

  // Play announces its start, moves the year on, and any slider input pauses it.
  await play.click();
  await expect(status).toHaveText('Playing the timeline from Antiquity');
  await expect(play).toHaveText('Pause');
  await expect(page).toHaveURL(/year=1[6-9]\d\d$/, { timeout: slow(10_000) });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(play).toHaveText('Play');
  await expect(status).toHaveText(/^Timeline paused at \d{4}$/);

  // Played again, it reaches today and says so; the counts stay quiet until then.
  await play.click();
  await expect(status).toHaveText(/^Playing the timeline from \d{4}$/);
  await expect(page).toHaveURL(/year=2010$/, { timeout: slow(25_000) });
  await expect(status).toHaveText('Timeline reached today');
  await expect(play).toHaveText('Play');
  await expect(page.locator('.era-lens .scrub-summary').first()).toHaveText('118 known, 0 to come');
});

test('with reduced motion the timeline plays a decade at a time', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/Ne?year=antiquity');
  await expect(page.getByRole('slider', { name: 'Discovery' })).toBeVisible({
    timeout: slow(15_000),
  });
  await page.locator('.era-play').click();
  await expect(page).toHaveURL(/year=1650$/, { timeout: slow(5_000) });
  await expect(page).toHaveURL(/year=1660$/, { timeout: slow(5_000) });
  await page.locator('.era-play').click();
  await expect(page.locator('.lens-control [role=status]')).toHaveText(
    /^Timeline paused at 16[67]0$/,
  );
});

test('walking a density landscape climbs small steps and scales a cliff', async ({ page }) => {
  const status = page.locator('[data-tile]');

  // Potassium to iron rises a little at each tile: the walk climbs on through.
  await page.goto('/#/K?lens=density');
  await expect(status).toHaveAttribute('data-tile', '19', { timeout: slow(15_000) });
  await page.waitForTimeout(1_000);
  // The walk keeps going past iron, faster than `expect` polls: watch every frame instead.
  const reachedIron = page.waitForFunction(
    () => document.querySelector('[data-tile]')?.getAttribute('data-tile') === '26',
    null,
    { polling: 'raf', timeout: slow(10_000) },
  );
  await page.keyboard.down('ArrowRight');
  await reachedIron;
  await page.keyboard.up('ArrowRight');

  // Krypton is a gas, bromine a liquid far denser: walking left from krypton meets a cliff
  // and climbs its face while the key is held.
  await page.goto('/#/Kr?lens=density');
  await expect(status).toHaveAttribute('data-tile', '36', { timeout: slow(15_000) });
  await page.waitForTimeout(1_000);
  const reachedBromine = page.waitForFunction(
    () => document.querySelector('[data-tile]')?.getAttribute('data-tile') === '35',
    null,
    { polling: 'raf', timeout: slow(5_000) },
  );
  await page.keyboard.down('ArrowLeft');
  await reachedBromine;
  await page.keyboard.up('ArrowLeft');

  // A walk target climbs a cliff in its way too: a keyboard tile step always arrives.
  await page.goto('/#/Kr?lens=density');
  await expect(status).toHaveAttribute('data-tile', '36', { timeout: slow(15_000) });
  await page.keyboard.press('j');
  await expect(status).toHaveAttribute('data-tile', '35', { timeout: slow(10_000) });
});

test('walking back from the ground climbs a tall edge tile', async ({ page }) => {
  const status = page.locator('[data-tile]');
  // Uranium is dense and sits on the bottom edge: from the ground it is far over the climb limit.
  await page.goto('/#/U?lens=density');
  await expect(status).toHaveAttribute('data-tile', '92', { timeout: slow(15_000) });
  await page.waitForTimeout(1_000);
  await page.keyboard.down('ArrowDown');
  await expect(status).toHaveAttribute('data-off', 'true', { timeout: slow(5_000) });
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowDown');

  const reachedUranium = page.waitForFunction(
    () => document.querySelector('[data-tile]')?.getAttribute('data-tile') === '92',
    null,
    { polling: 'raf', timeout: slow(5_000) },
  );
  await page.keyboard.down('ArrowUp');
  await reachedUranium;
  await page.keyboard.up('ArrowUp');
});

test('the atom tab draws chromium and notes its filling-rule exception', async ({ page }) => {
  await page.goto('/#/Cr');
  const panel = page.getByRole('complementary', { name: 'Chromium' });
  await expect(panel).toBeVisible({ timeout: slow(15_000) });
  await panel.getByRole('tab', { name: 'Atom' }).click();
  const diagram = panel.getByRole('img', { name: '2, 8, 13, 1 electrons; outer shell 1' });
  await expect(diagram).toBeVisible();
  await expect(diagram.locator('.atom-electron')).toHaveCount(24);
  await expect(panel.getByText('Chromium breaks the filling rule')).toBeVisible();
});

test('the atom tab floats the atom over the figure, and another tab takes it away', async ({
  page,
}) => {
  // The perf overlay's draw calls are the scene's own count: the model is three meshes, and a
  // family particle in the air is one more or less.
  await page.goto('/?perf#/C');
  const panel = page.getByRole('complementary', { name: 'Carbon' });
  await expect(panel).toBeVisible({ timeout: slow(15_000) });
  const calls = async () => Number(await page.locator('[data-calls]').getAttribute('data-calls'));
  await expect.poll(calls, { timeout: slow(10_000) }).toBeGreaterThan(0);
  await page.waitForTimeout(slow(2_000));
  const before = await calls();
  await panel.getByRole('tab', { name: 'Atom' }).click();
  await expect.poll(calls, { timeout: slow(10_000) }).toBeGreaterThanOrEqual(before + 2);
  await panel.getByRole('tab', { name: 'Overview' }).click();
  await expect.poll(calls, { timeout: slow(10_000) }).toBeLessThanOrEqual(before + 1);
  // Closing the panel on the Atom tab takes it away too.
  await panel.getByRole('tab', { name: 'Atom' }).click();
  await expect.poll(calls, { timeout: slow(10_000) }).toBeGreaterThanOrEqual(before + 2);
  await page.keyboard.press('Escape');
  await expect.poll(calls, { timeout: slow(10_000) }).toBeLessThanOrEqual(before + 1);
});

test('the showcase mesh draws over a tile that has a showcase, and not over one without', async ({
  page,
}) => {
  // Gold names a showcase (ADR 28) and iron, as rust, does not. A family particle in the air is
  // one draw call more or less on either, so compare the most each tile reaches over a while.
  const most = async (symbol: string, name: string) => {
    await page.goto(`/?perf#/${symbol}`);
    await expect(page.getByRole('complementary', { name })).toBeVisible({
      timeout: slow(15_000),
    });
    await page.waitForTimeout(slow(1_500));
    let max = 0;
    for (let i = 0; i < 30; i++) {
      max = Math.max(max, Number(await page.locator('[data-calls]').getAttribute('data-calls')));
      await page.waitForTimeout(slow(100));
    }
    return max;
  };
  const iron = await most('Fe', 'Iron');
  const gold = await most('Au', 'Gold');
  expect(gold).toBe(iron + 1);
});

test('C picks up atoms into the Combine tray, which steps, clears and closes', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });

  await page.keyboard.press('c');
  await page.keyboard.press('c');
  const tray = page.getByRole('region', { name: 'Combine' });
  await expect(tray).toBeVisible();
  const carried = tray.getByRole('list', { name: 'Carried' });
  await expect(carried).toHaveText(/H 2/);
  // The table's glow is also said in words: the brightest candidates, oxygen among them.
  await expect(tray.getByRole('status')).toHaveText(
    'Carrying H 2. Makes hydrogen gas. Could become water with one O. Glowing tiles lead somewhere. Brightest: hydrogen, carbon and oxygen.',
  );

  await tray.getByRole('button', { name: 'One more hydrogen' }).click();
  await expect(carried).toHaveText(/H 3/);
  await tray.getByRole('button', { name: 'One fewer hydrogen' }).click();
  await tray.getByRole('button', { name: 'One fewer hydrogen' }).click();
  await expect(carried).toHaveText(/H 1/);

  await tray.getByRole('button', { name: 'Clear' }).click();
  await expect(tray.getByRole('list', { name: 'Starters' })).toContainText('Water');
  await expect(tray.getByRole('status')).toHaveText(
    'Carrying nothing. Try water, table salt or carbon dioxide. Glowing tiles lead somewhere. Brightest: oxygen, hydrogen and carbon.',
  );

  // Clear removed its own button, so focus moved to Close. Esc there closes the tray and
  // returns to the table; C opens it again.
  await expect(tray.getByRole('button', { name: 'Close Combine' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(tray).toBeHidden();
  await expect(page.locator('#scene')).toBeFocused();
  await page.keyboard.press('c');
  await expect(carried).toHaveText(/H 1/);
  await tray.getByRole('button', { name: 'Close Combine' }).click();
  await expect(tray).toBeHidden();
});

test('the tray suggests the nearest compounds and fills in the right amounts', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  await page.keyboard.press('c');
  const tray = page.getByRole('region', { name: 'Combine' });
  await expect(tray.getByRole('list', { name: 'Nearest compounds' })).toContainText(
    'Hydrogen gas — 1 more H',
  );

  // Fly to oxygen and pick one up: H 1, O 1 is water's elements in the wrong amounts.
  await page.keyboard.press('/');
  await page.getByRole('combobox', { name: /search/i }).fill('oxygen');
  await expect(
    page.getByRole('listbox', { name: 'Elements' }).getByRole('option').first(),
  ).toContainText('Oxygen');
  await page.keyboard.press('Enter');
  await expect(status).toHaveAttribute('data-tile', '8', { timeout: slow(10_000) });
  await page.keyboard.press('c');
  await expect(tray).toContainText('Water is H₂O: 2 hydrogen, 1 oxygen.');
  await tray.getByRole('button', { name: 'Fill in water' }).click();
  await expect(tray.getByRole('list', { name: 'Carried' })).toHaveText(/H 2.*O 1/s);
  await expect(tray.getByRole('status')).toContainText('Makes water.');
});

test('a matching carry forms, and one formula offers each of its compounds', async ({ page }) => {
  await page.goto('/#/C');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '6', { timeout: slow(15_000) });
  await page.keyboard.press('c');
  await page.keyboard.press('c');
  for (const [symbol, number] of [
    ['H', '1'],
    ['O', '8'],
  ] as const) {
    await page.evaluate((s) => (window.location.hash = `#/${s}`), symbol);
    await expect(status).toHaveAttribute('data-tile', number);
    await page.keyboard.press('c');
  }
  const tray = page.getByRole('region', { name: 'Combine' });
  for (let i = 0; i < 5; i++) await tray.getByRole('button', { name: 'One more hydrogen' }).click();
  await expect(tray.getByRole('status')).toContainText('Makes ethanol or dimethyl ether.');

  const choice = tray.getByRole('group', { name: 'Show which compound' });
  const ethanol = choice.getByRole('button', { name: 'Ethanol' });
  const ether = choice.getByRole('button', { name: 'Dimethyl ether' });
  await expect(ethanol).toHaveAttribute('aria-pressed', 'true');
  await ether.click();
  await expect(ether).toHaveAttribute('aria-pressed', 'true');
  await expect(ethanol).toHaveAttribute('aria-pressed', 'false');

  // One more atom and nothing forms: the choice goes away.
  await tray.getByRole('button', { name: 'One more oxygen' }).click();
  await expect(choice).toHaveCount(0);
});

test('Show me gathers water, its card opens, and Recently made reopens it', async ({ page }) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  await page.evaluate(() => localStorage.removeItem('elemental:recent'));
  await page.keyboard.press('c');
  await page.keyboard.press('Backspace');

  const tray = page.getByRole('region', { name: 'Combine' });
  await tray.getByRole('button', { name: 'Show me water' }).click();
  // The tour picks up H 2 here, then walks or flies to oxygen.
  const card = tray.getByRole('article', { name: /Water/ });
  await expect(card).toBeVisible({ timeout: slow(20_000) });
  await expect(status).toHaveAttribute('data-tile', '8');
  await expect(tray.getByRole('list', { name: 'Carried' })).toHaveText(/H 2.*O 1/);
  await expect(card).toContainText('Shares electrons');
  await expect(card).toContainText('Where you meet it');
  await expect(tray.getByRole('button', { name: 'Close Combine' })).toBeFocused();

  // Made of flies to a tile; the carry stays, so the card does too.
  await card.getByRole('button', { name: 'Hydrogen, 2: go to its tile' }).click();
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(10_000) });
  await expect(card).toBeVisible();

  // Only water is remembered, not the hydrogen gas formed on the way.
  await tray.getByRole('button', { name: 'Clear' }).click();
  await expect(card).toBeHidden();
  const recent = tray.getByRole('list', { name: 'Recently made' });
  await expect(recent.getByRole('button')).toHaveText(['Water']);
  await recent.getByRole('button', { name: 'Water' }).click();
  await expect(tray.getByRole('heading', { name: /Water/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(card).toBeHidden();
  await expect(tray).toBeVisible();

  // It survives a reload, and Clear empties it.
  await page.reload();
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  await page.keyboard.press('c');
  await page.keyboard.press('Backspace');
  await expect(recent.getByRole('button', { name: 'Water' })).toBeVisible();
  await tray.getByRole('button', { name: 'Clear recently made' }).click();
  await expect(recent).toHaveCount(0);
});

test('a card climbs its scale ladder, links its isomer and opens the Atom tab', async ({
  page,
}) => {
  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  await page.evaluate(() =>
    localStorage.setItem('elemental:recent', JSON.stringify(['calcium-carbonate', 'ethanol'])),
  );
  await page.reload();
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  await page.keyboard.press('c');
  await page.keyboard.press('Backspace');
  const tray = page.getByRole('region', { name: 'Combine' });
  const recent = tray.getByRole('list', { name: 'Recently made' });

  // Limestone → Quicklime → Concrete, with Quicklime opening its own card.
  await recent.getByRole('button', { name: 'Calcium carbonate' }).click();
  const ladder = tray.getByRole('list').filter({ hasText: 'Concrete' });
  await expect(ladder.getByRole('listitem')).toHaveCount(3);
  await expect(ladder.locator('[aria-current="step"]')).toContainText('Limestone');
  await ladder.getByRole('button', { name: 'Quicklime' }).click();
  await expect(tray.getByRole('heading', { name: /^Quicklime/ })).toBeFocused();

  // Ethanol and dimethyl ether link each other.
  await page.keyboard.press('Escape');
  await recent.getByRole('button', { name: 'Ethanol' }).click();
  await tray.getByRole('button', { name: 'Dimethyl ether' }).click();
  await expect(tray.getByRole('heading', { name: /Dimethyl ether/ })).toBeFocused();

  // The electrons link flies to oxygen and opens its Atom tab.
  await tray.getByRole('button', { name: "Oxygen's electron shells" }).click();
  await expect(status).toHaveAttribute('data-tile', '8', { timeout: slow(10_000) });
  const panel = page.getByRole('complementary', { name: 'Oxygen' });
  await expect(panel.getByRole('tab', { name: 'Atom' })).toHaveAttribute('aria-selected', 'true');
  await expect(panel.getByText('Electrons per shell')).toBeVisible();
});

test('a context lights its elements, lists its compounds and goes into the link', async ({
  page,
}) => {
  await page.goto('/#/O?context=body');
  const panel = page.getByRole('complementary', { name: 'Oxygen' });
  await expect(panel).toBeVisible({ timeout: slow(15_000) });
  await expect(panel.getByRole('list', { name: 'Found in' })).toHaveText(
    /Your body: 64 % by mass.*Air: 23 % by mass.*Kitchen: in its compounds.*Earth's crust: 46 % by mass/,
  );

  const tray = page.getByRole('region', { name: 'Combine' });
  const picker = tray.getByRole('group', { name: 'Where to look' });
  await expect(picker.getByRole('button', { name: 'Your body' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(tray.getByRole('list', { name: 'Your body compounds' })).toContainText('Urea');
  // The body's shares set the heights, so the Height menu says so and cannot be changed.
  const height = page.getByRole('combobox', { name: 'Height' });
  await expect(height).toBeDisabled();
  await expect(height.locator('option:checked')).toHaveText('By share (Combine)');

  // Another context swaps the list and the link; pressing it again clears both.
  await picker.getByRole('button', { name: 'Kitchen' }).click();
  await expect(page).toHaveURL(/#\/O\?context=kitchen$/);
  // The kitchen has no shares: the height lens is the player's again.
  await expect(height).toBeEnabled();
  await expect(height.locator('option:checked')).toHaveText('Flat');
  await expect(tray.getByRole('button', { name: /Show me sugar/i })).toBeVisible();
  await picker.getByRole('button', { name: 'Kitchen' }).click();
  await expect(page).toHaveURL(/#\/O$/);
  await expect(tray.getByRole('list', { name: 'Starters' })).toBeVisible();

  // Closing Combine drops the context from the link.
  await picker.getByRole('button', { name: 'Air' }).click();
  await tray.getByRole('button', { name: 'Close Combine' }).click();
  await expect(page).toHaveURL(/#\/O$/);
});

test('a figure left standing sits down, and a key stands it up and walks on', async ({ page }) => {
  // The production build has no tuning seam, and the default sit comes after 45 s. Serve the
  // config chunk with short timings instead, and fail loudly if its defaults change shape.
  const defaults = 'idlePeriod:8,';
  const boredom = 'boredAfter:24,sitAfter:45,sitTime:.9';
  let rewritten = 0;
  await page.route('**/assets/*.js', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (!body.includes(boredom)) return route.fulfill({ response, body });
    rewritten += 1;
    const short = body
      .replace(defaults, 'idlePeriod:3,')
      .replace(boredom, 'boredAfter:3,sitAfter:11.5,sitTime:.9');
    return route.fulfill({ response, body: short });
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  const status = page.locator('[data-tile]');
  await expect(status).toHaveAttribute('data-tile', '1', { timeout: slow(15_000) });
  expect(rewritten).toBe(1);

  // Stand through the stretch (3 s), a look (6 s), the tap (9 s) and the sit (11.5 s), as the
  // frame sheets do: the pose is not in the page, so the core tests prove each pose and
  // this proves the scene runs through them without a fault.
  await page.waitForTimeout(slow(13_000));
  expect(errors).toEqual([]);

  // Seated, a step key still lands on the next element: rousing hands the figure back at once.
  await page.keyboard.press(']');
  await expect(status).toHaveAttribute('data-tile', '2', { timeout: slow(10_000) });
  expect(errors).toEqual([]);
});
