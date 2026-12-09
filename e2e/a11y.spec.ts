import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { contrastFailures } from './contrast.ts';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** Loads the app and waits until the character stands on its first tile and the camera settles. */
async function ready(page: Page, path = '/', tile = '1') {
  await page.goto(path);
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', tile, { timeout: 15_000 });
  await page.waitForTimeout(3_000);
}

/** axe finds nothing, and text over the scene (which axe cannot judge) meets AA too. */
async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
  expect(await contrastFailures(page)).toEqual([]);
}

test('the interface passes an accessibility audit with the panel open', async ({ page }) => {
  await ready(page);
  await expect(page.getByRole('complementary', { name: 'Hydrogen' })).toHaveAttribute(
    'data-open',
    'true',
  );
  await audit(page);
  // The scene follows the HUD in the DOM; the title must still be drawn on top of it.
  const onTop = await page.getByRole('heading', { name: 'elemental' }).evaluate((h) => {
    // The HUD ignores the pointer; let it be hit for this probe only.
    h.style.pointerEvents = 'auto';
    const r = h.getBoundingClientRect();
    const hit = h.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    h.style.pointerEvents = '';
    return hit;
  });
  expect(onTop).toBe(true);
});

test('a transition metal panel passes too', async ({ page }) => {
  await ready(page, '/#/Au', '79');
  await audit(page);
});

test('the colour lens legend passes an accessibility audit', async ({ page }) => {
  await ready(page, '/#/Fe?colour=density', '26');
  await expect(page.getByRole('figure', { name: /Density/ })).toBeVisible();
  await audit(page);
});

test('the temperature lens row passes an accessibility audit', async ({ page }) => {
  await ready(page, '/#/Ga?t=310.15', '31');
  await expect(page.getByRole('slider', { name: 'Temperature' })).toBeVisible();
  await expect(page.locator('.scrub-summary')).toBeVisible();
  await audit(page);
});

test('the discovery lens row passes an accessibility audit', async ({ page }) => {
  await ready(page, '/#/Ne?year=1869', '10');
  await expect(page.getByRole('slider', { name: 'Discovery' })).toBeVisible();
  await expect(page.locator('.era-lens .scrub-summary').first()).toBeVisible();
  await audit(page);
});

test('the volume slider passes an accessibility audit and follows Sound in tab order', async ({
  page,
}) => {
  await ready(page);
  await page.keyboard.press('m');
  const volume = page.getByRole('slider', { name: 'Volume' });
  await expect(volume).toBeVisible();
  await audit(page);
  await page.getByRole('button', { name: /^Sound/ }).focus();
  await page.keyboard.press('Tab');
  await expect(volume).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'List' })).toBeFocused();
});

test('the explorer, key map and element list pass an accessibility audit', async ({ page }) => {
  await ready(page);
  await page.keyboard.press('/');
  await expect(page.getByRole('dialog', { name: /explore/i })).toBeVisible();
  await audit(page);
  await page.keyboard.press('Escape');

  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keys' })).toBeVisible();
  await audit(page);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'List' }).click();
  await expect(page.getByRole('dialog', { name: /all 118 elements/i })).toBeVisible();
  await audit(page);
});

test('the Combine tray passes an accessibility audit, empty and carrying', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: /Add to Combine/ }).click();
  const tray = page.getByRole('region', { name: 'Combine' });
  await expect(tray.getByRole('list', { name: 'Carried' })).toHaveText(/H 1/);
  await expect(tray.getByRole('list', { name: 'Nearest compounds' })).toBeVisible();
  await audit(page);
  await tray.getByRole('button', { name: 'Clear' }).click();
  await expect(tray.getByRole('list', { name: 'Starters' })).toBeVisible();
  await audit(page);
});

test('tab order runs from the title buttons to the table, then the panel', async ({ page }) => {
  await ready(page);
  const order: string[] = [];
  for (let i = 0; i < 11; i++) {
    await page.keyboard.press('Tab');
    order.push(
      await page.evaluate(() => {
        const a = document.activeElement;
        if (a?.tagName === 'SELECT' || a?.tagName === 'INPUT') return 'lens';
        return a?.id === 'scene' ? 'scene' : a?.textContent?.trim() || '';
      }),
    );
  }
  // Four lens stops: the height and colour selects, the temperature and discovery toggles.
  expect(order.slice(0, 9)).toEqual([
    expect.stringMatching(/^Explore/),
    expect.stringMatching(/^Keys/),
    expect.stringMatching(/^Sound/),
    'List',
    'lens',
    'lens',
    'lens',
    'lens',
    'scene',
  ]);
  // After the table, focus moves into the open panel: Add to Combine, then its selected tab.
  expect(order[9]).toMatch(/^Add to Combine/);
  expect(order[10]).toBe('Overview');
});

test('the element list reads the table as text and walks to a choice', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'List' }).click();
  const list = page.getByRole('dialog', { name: /all 118 elements/i });
  const table = list.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(119);
  await expect(table.getByRole('row', { name: /Hydrogen/ })).toHaveAttribute(
    'aria-current',
    'location',
  );
  await expect(table.getByRole('row', { name: /Gold/ })).toContainText('Transition metal');

  await table.getByRole('button', { name: 'Gold' }).click();
  await expect(list).toBeHidden();
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', '79', { timeout: 10_000 });
  await expect(page.getByRole('complementary', { name: 'Gold' })).toBeVisible();
});

/** No CSS transition is running (the phone sheet's slide has ended). A string: e2e has no DOM types. */
const SETTLED = `document.getAnimations().every((a) => a.constructor.name !== 'CSSTransition')`;

test('on a phone the sheet folds to its header and opens again, and there is no Keys button', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page, '/#/Au', '79');
  await expect(page.getByRole('button', { name: 'Keys' })).toBeHidden();
  const handle = page.getByRole('button', { name: 'Details' });
  const tabs = page.getByRole('tablist');
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await expect(tabs).toBeVisible();

  // A swipe down on the grip folds it and a swipe up opens it.
  const grip = (await handle.boundingBox())!;
  const [x, y] = [grip.x + grip.width / 2, grip.y + grip.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 60);
  await page.mouse.up();
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  // The sheet slides down as it folds; measure the grip once it has settled.
  await page.waitForFunction(SETTLED);
  await expect(page.locator('#panel-details')).toHaveCSS('grid-template-rows', '0px');
  const folded = (await handle.boundingBox())!;
  await page.mouse.move(x, folded.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, folded.y - 50);
  await page.mouse.up();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');

  await handle.click();
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(tabs).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Gold' })).toBeVisible();
  await audit(page);

  // The fold holds on the next tile, and a tap on the header opens the sheet again.
  await page.keyboard.press(']');
  await expect(page.getByRole('heading', { name: 'Mercury' })).toBeVisible();
  await expect(tabs).toBeHidden();
  await page.getByRole('heading', { name: 'Mercury' }).click();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await expect(tabs).toBeVisible();
  await audit(page);

  // The fold is kept for the next visit: folded, reloaded, still folded; opened, reloaded, open.
  await handle.click();
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await page.reload();
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', '80', { timeout: 15_000 });
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
  await expect(tabs).toBeHidden();
  await handle.click();
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', '80', { timeout: 15_000 });
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
});
