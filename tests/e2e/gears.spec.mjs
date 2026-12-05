/* Gears tab: involute spur, helical and herringbone gears that mesh. */
import { test, expect, closed, openCard, sweepPickers } from '../helpers/app.mjs';
import { meshStats, summary } from '../helpers/mesh.mjs';

test.beforeEach(async ({ app }) => { await app.setApp('gear'); });

test('the default pair downloads as two closed STLs (golden)', async ({ app }) => {
  const dl = await app.download();
  expect(dl.name).toBe('gears_m1.5.zip');
  expect(dl.files.map(f => f.name)).toEqual(['gear_20T_m1.5.stl', 'gear_40T_m1.5.stl']);
  for (const f of dl.files) expect(meshStats(f.pos).openEdges, f.name).toBe(0);
  expect(JSON.stringify(Object.fromEntries(dl.files.map(f => [f.name, summary(f.pos)])), null, 1)).toMatchSnapshot('default-export.json');
});

test('the gears sit at the standard centre distance: module × (z1 + z2) / 2', async ({ app, page }) => {
  const modes = await page.locator('#pairMode .segbtn').evaluateAll(bs => bs.map(b => b.dataset.v));
  expect(modes).toContain('meshed');
  await app.pick('pairMode', 'meshed');
  const [a, b] = await app.state(() => lastParts.map(p => p.off));
  expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(1.5 * (20 + 40) / 2, 3);
  await expect(page.locator('#gearNote')).not.toBeEmpty();
});

test('each tooth form builds closed gears', async ({ app, page }) => {
  for (const type of ['spur', 'helical', 'herring']) {
    await app.pick('gType', type);
    await expect(page.locator('#f-gHelix')).toBeVisible({ visible: type !== 'spur' });
    closed(await app.previewStats());
  }
});

test('module and tooth count drive size and file names', async ({ app, page }) => {
  await app.fill('#gMod', 2);
  expect(await app.exportNames()).toEqual(['gear_20T_m2.stl', 'gear_40T_m2.stl']);
  await openCard(page, 0);
  await app.setField('teeth', 15);
  const [g] = await app.previewStats();
  expect(g.name).toBe('gear_15T_m2.stl');
  expect(g.size[0]).toBeCloseTo(2 * 15 + 2 * 2, 0);
});

test('a new gear repeats an existing one (exported with a quantity) until it is changed', async ({ app, page }) => {
  await page.locator('[data-add="gear"]').click(); await app.settle();
  await expect(page.locator('#cards .card')).toHaveCount(3);
  const names = await app.exportNames();
  expect(names.length).toBe(2);
  expect(names.filter(n => n.endsWith('_x2.stl')).length).toBe(1);
  await openCard(page, 2);
  await app.setField('teeth', 12);
  expect(await app.exportNames()).toEqual(['gear_20T_m1.5.stl', 'gear_40T_m1.5.stl', 'gear_12T_m1.5.stl']);
  closed(await app.previewStats());
  await page.locator('#cards .card').nth(2).locator('[data-act="del"]').click(); await app.settle();
  expect(await app.exportNames()).toEqual(['gear_20T_m1.5.stl', 'gear_40T_m1.5.stl']);
});

test('pressure angle, helix and backlash keep gears closed', async ({ app }) => {
  await app.pick('gType', 'helical');
  for (const [sel, v] of [['#gPA', 25], ['#gHelix', 35], ['#gBl', 0.3], ['#gBl', 0]]) {
    await app.fill(sel, v);
    closed(await app.previewStats());
  }
});

test('every option on a gear card keeps the model valid', { tag: '@sweep' }, async ({ app, page }) => {
  test.slow();
  await openCard(page, 0);
  expect(await sweepPickers(app, page)).toBeGreaterThan(2);
});
