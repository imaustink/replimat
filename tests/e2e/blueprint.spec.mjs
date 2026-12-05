/* Blueprint view: a dimensioned 2D drawing whose dimensions are editable and stay in sync with the sidebar. */
import { test, expect, openCard } from '../helpers/app.mjs';

const dims = page => page.locator('#bp input.dim');
/* the on-drawing input bound to a sidebar field of the open card */
const dimFor = (page, key) => page.locator('#bp input.dim').evaluateAll((els, k) => els.findIndex(e => {
  const f = document.getElementById(e.dataset.dim); return f && f.dataset.k === k && f.closest('.card.open'); }), key);

for (const [tab, setup] of [
  ['fast', async () => {}],
  ['gear', async app => app.setApp('gear')],
  ['box', async app => app.setApp('box')],
  ['plugin', async app => app.openPlugin('example.spacer')],
]) {
  test(`${tab}: the drawing has outlines and dimensions in every view`, async ({ app, page }) => {
    await setup(app);
    await app.toggleBlueprint(true);
    await expect(page.locator('#bp')).toBeVisible();
    await expect(page.locator('#gl')).toBeHidden();
    for (const axis of ['front', 'top', 'right']) {
      const btn = page.locator(`#axistab button[data-a="${axis}"]`);
      if (await btn.isVisible()) { await btn.click(); await app.settle(); }
      await expect(page.locator('#bp svg path, #bp svg polyline, #bp svg line').first()).toBeAttached();
      expect(await page.locator('#bp input.dim, #bp .dim.ro').count(), axis).toBeGreaterThan(0);
    }
    await app.toggleBlueprint(false);
    await expect(page.locator('#gl')).toBeVisible();
  });
}

test('typing a dimension on the drawing edits the part', async ({ app, page }) => {
  await openCard(page, 0);
  await app.toggleBlueprint(true);
  const i = await dimFor(page, 'len');
  expect(i, 'the bolt length is an editable dimension').toBeGreaterThanOrEqual(0);
  const dim = dims(page).nth(i);
  await dim.fill('35');
  await dim.press('Enter');
  await app.settle();
  expect(await app.exportNames()).toContain('bolt_M6x35.stl');
  expect(await app.fieldValue('len')).toBe('35');
  await expect(dims(page).nth(i)).toHaveValue('35');
});

test('arrow keys nudge a dimension by its step (Shift ×10)', async ({ app, page }) => {
  await openCard(page, 0);
  await app.toggleBlueprint(true);
  const i = await dimFor(page, 'len');
  await dims(page).nth(i).focus();
  await page.keyboard.press('ArrowUp'); await app.settle();
  expect(await app.fieldValue('len')).toBe('25');
  await dims(page).nth(i).focus();
  await page.keyboard.press('Shift+ArrowDown'); await app.settle();
  expect(await app.fieldValue('len')).toBe('20');                       // snaps to the ×10 grid, like a number field
});

test('sidebar edits redraw the drawing', async ({ app, page }) => {
  await openCard(page, 0);
  await app.toggleBlueprint(true);
  const i = await dimFor(page, 'len');
  await app.setField('len', 40);
  await expect(dims(page).nth(i)).toHaveValue('40');
});

test.describe('on a screen the app recognises (13" MacBook)', () => {
  test.use({ screen: { width: 1440, height: 900 }, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' });

  test('scale: actual size, stepping down when the part is too big, or fit to the window', async ({ app, page }) => {
    await app.toggleBlueprint(true);
    await expect(page.locator('#bpscale')).toBeVisible();
    await expect(page.locator('#bpScaleTxt')).toHaveText(/^1:\d+$/);
    await page.locator('#bpScaleSel').selectOption('fit'); await app.settle();
    await expect(page.locator('#bpScaleSel')).toHaveValue('fit');
    await page.locator('#bpScaleSel').selectOption('actual'); await app.settle();
    await expect(page.locator('#bpScaleTxt')).toHaveText('1:1');           // an M6 bolt fits at true size
  });
});

test('on an unknown screen the scale control is hidden and the drawing fits the window', async ({ app, page }) => {
  await app.toggleBlueprint(true);
  await expect(page.locator('#bpscale')).toBeHidden();
  await expect(page.locator('#bp svg')).toBeAttached();
});

test('a plugin’s automatic dimensions edit its parameters', async ({ app, page }) => {
  await app.openPlugin('example.spacer');
  await app.toggleBlueprint(true);
  await expect.poll(() => dims(page).count()).toBeGreaterThan(0);
  const i = await dimFor(page, 'length');
  expect(i).toBeGreaterThanOrEqual(0);
  await dims(page).nth(i).fill('14');
  await dims(page).nth(i).press('Enter');
  await app.settle();
  expect(await app.state(() => PL.params.length)).toBe(14);
});
