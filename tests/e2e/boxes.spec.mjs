/* Boxes tab: a project box with a lid, screws, cutouts and standoffs. */
import { test, expect, closed, openCard, sweepPickers } from '../helpers/app.mjs';
import { meshStats, summary } from '../helpers/mesh.mjs';

test.beforeEach(async ({ app }) => { await app.setApp('box'); });

test('the default box downloads as box, lid and screws, all closed (golden)', async ({ app }) => {
  const dl = await app.download();
  expect(dl.name).toBe('box_60x40x25.zip');
  expect(dl.files.map(f => f.name)).toEqual(['box_60x40x25.stl', 'lid_screws_60x40x25.stl', 'screw_M3x11_x4.stl']);
  for (const f of dl.files) expect(meshStats(f.pos).openEdges, f.name).toBe(0);
  expect(JSON.stringify(Object.fromEntries(dl.files.map(f => [f.name, summary(f.pos)])), null, 1)).toMatchSnapshot('default-export.json');
});

test('inside dimensions drive the size and the file names', async ({ app, page }) => {
  await openCard(page, 0);
  await app.setField('w', 80);
  await app.setField('d', 50);
  await app.setField('h', 30);
  const [box] = await app.previewStats();
  expect(box.name).toBe('box_80x50x30.stl');
  const wall = +(await app.fieldValue('wall'));
  expect(box.size[0]).toBeCloseTo(80 + 2 * wall, 1);
  expect(box.size[1]).toBeCloseTo(50 + 2 * wall, 1);
});

test('cutouts, standoffs and screws can be added and removed', async ({ app, page }) => {
  for (const kind of ['cutout', 'standoff', 'screw']) {
    const before = await page.locator('#cards .card').count();
    await page.locator(`[data-add="${kind}"]`).click(); await app.settle();
    await expect(page.locator('#cards .card')).toHaveCount(before + 1);
    closed(await app.previewStats());
  }
  const n = await page.locator('#cards .card').count();
  await page.locator('#cards .card').nth(n - 1).locator('[data-act="del"]').click(); await app.settle();
  await expect(page.locator('#cards .card')).toHaveCount(n - 1);
});

test('a cutout removes material from the box', async ({ app, page }) => {
  const [before] = await app.previewStats();
  await page.locator('[data-add="cutout"]').click(); await app.settle();
  const [after] = await app.previewStats();
  expect(after.volume).toBeLessThan(before.volume);
  expect(after.openEdges).toBe(0);
});

test('every option on the lid card keeps the model valid', { tag: '@sweep' }, async ({ app, page }) => {
  test.slow();
  await openCard(page, 1);
  expect(await sweepPickers(app, page)).toBeGreaterThan(1);
});

for (const kind of ['cutout', 'standoff', 'screw']) {
  test(`every option on a ${kind} card keeps the model valid`, { tag: '@sweep' }, async ({ app, page }) => {
    test.slow();
    await page.locator(`[data-add="${kind}"]`).click(); await app.settle();
    await openCard(page, (await page.locator('#cards .card').count()) - 1);
    expect(await sweepPickers(app, page)).toBeGreaterThan(0);
  });
}

test('arrangement modes never change what is exported', async ({ app, page }) => {
  const base = JSON.stringify(await app.previewStats());
  for (const m of ['exploded', 'assembled', 'apart']) {
    await app.pick('pairMode', m);
    expect(JSON.stringify(await app.previewStats()), m).toBe(base);
  }
});

test('the download does not depend on the preview quality (regression: box params baked in the preview resolution)', async ({ app, page }) => {
  test.slow();
  const shot = async q => { await page.locator('#res').selectOption(q); await app.settle();
    return JSON.stringify((await app.download()).files.map(f => [f.name, summary(f.pos)])); };
  const draft = await shot('draft');
  expect(await shot('max')).toBe(draft);
  expect(await shot('std')).toBe(draft);
});
