/* Fasteners tab: bolts, cap screws, rods, nuts and washers, through the UI, down to the exported STL. */
import { test, expect, closed, openCard, sweepPickers } from '../helpers/app.mjs';
import { meshStats, summary, crc32 } from '../helpers/mesh.mjs';

test('the default bolt and nut download as a ZIP of two closed STLs (golden)', async ({ app }) => {
  const dl = await app.download();
  expect(dl.name).toBe('fasteners_M6.zip');
  expect(dl.files.map(f => f.name)).toEqual(['bolt_M6x24.stl', 'nut_M6.stl']);
  for (const f of dl.files) {
    expect(crc32(f.raw), f.name + ' CRC').toBe(f.crc);
    const s = meshStats(f.pos);
    expect(s.openEdges, f.name).toBe(0); expect(s.nonFinite).toBe(0); expect(s.volume).toBeGreaterThan(0);
  }
  expect(JSON.stringify(Object.fromEntries(dl.files.map(f => [f.name, summary(f.pos)])), null, 1)).toMatchSnapshot('default-export.json');
});

test('export is full resolution whatever the preview quality', async ({ app, page }) => {
  await page.locator('#res').selectOption('draft'); await app.settle();
  const draftPreview = (await app.previewStats())[1].triangles;
  const dl = await app.download(() => page.locator('#cards .card').nth(1).locator('[data-act="dl"]').click());
  expect(dl.name).toBe('nut_M6.stl');
  expect(dl.files[0].count).toBeGreaterThan(draftPreview * 2);
});

test('each base part: bolt, cap screw, rod and lone nut', async ({ app, page }) => {
  const want = { bolt: ['bolt_M6x24.stl', 'nut_M6.stl'], screw: [/^capscrew_M6x\d+\.stl$/, 'nut_M6.stl'], rod: [/^rod_M6x\d+\.stl$/, 'nut_M6.stl'], none: ['nut_M6.stl'] };
  for (const [base, names] of Object.entries(want)) {
    await app.pick('base', base);
    const got = await app.exportNames();
    expect(got.length, base).toBe(names.length);
    names.forEach((n, i) => (typeof n === 'string' ? expect(got[i]).toBe(n) : expect(got[i]).toMatch(n)));
    closed(await app.previewStats());
  }
});

test('every standard size builds closed parts with the right diameter', { tag: '@sweep' }, async ({ app, page }) => {
  const sizes = await page.locator('#size option').evaluateAll(os => os.map(o => o.value));
  expect(sizes).toEqual(['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12']);
  await app.pick('base', 'rod');
  for (const size of sizes) {
    await page.locator('#size').selectOption(size); await app.settle();
    expect((await app.hud()).hudSize).toBe(size);
    await expect(page.locator('#dia')).toHaveValue(size.slice(1));
    const [rod, nut] = await app.previewStats();
    closed([rod, nut]);
    expect(rod.name).toMatch(new RegExp(`^rod_${size.replace('.', '\\.')}x`));
    expect(Math.abs(rod.size[0] - +size.slice(1))).toBeLessThan(0.05);
  }
});

test('bolt length field changes the part and its file name', async ({ app, page }) => {
  await openCard(page, 0);
  const before = (await app.previewStats())[0];
  await app.setField('len', 30);
  const after = (await app.previewStats())[0];
  expect(after.name).toBe('bolt_M6x30.stl');
  expect(after.size[2] - before.size[2]).toBeCloseTo(6, 3);
  expect(await app.fieldValue('len')).toBe('30');
});

test('adding nuts and washers adds files; identical parts export once with a quantity', async ({ app, page }) => {
  await page.locator('[data-add="washer"]').click(); await app.settle();
  expect(await app.exportNames()).toEqual(['bolt_M6x24.stl', 'nut_M6.stl', 'washer_12x6.4x1.6.stl']);
  await page.locator('[data-add="nut"]').click(); await app.settle();
  expect(await app.exportNames()).toEqual(['bolt_M6x24.stl', 'nut_M6_x2.stl', 'washer_12x6.4x1.6.stl']);
  await expect(page.locator('#dock .dl')).toContainText('3 files');
  closed(await app.previewStats());
});

test('removing a card removes its part', async ({ app, page }) => {
  await page.locator('[data-add="washer"]').click(); await app.settle();
  const card = await openCard(page, 2);
  await card.locator('[data-act="del"]').click(); await app.settle();
  expect(await app.exportNames()).toEqual(['bolt_M6x24.stl', 'nut_M6.stl']);
});

test('nut clearance changes the nut but never the bolt', async ({ app, page }) => {
  const [bolt0, nut0] = await app.previewStats();
  await app.fill('#clr', 0.5);
  const [bolt1, nut1] = await app.previewStats();
  expect(bolt1.volume).toBe(bolt0.volume);
  expect(nut1.volume).toBeLessThan(nut0.volume);
});

test('left-hand threads build closed parts of the same size', async ({ app, page }) => {
  const r = await app.previewStats();
  await app.pick('hand', 'l');
  const l = await app.previewStats();
  closed(l);
  l.forEach((s, i) => expect(Math.abs(s.volume - r[i].volume) / r[i].volume).toBeLessThan(0.002));
});

test('thread depth and flank angle can be set and re-linked to ISO', async ({ app, page }) => {
  const iso = await page.locator('#depth').inputValue();
  await app.fill('#depth', 0.4);
  await app.fill('#angle', 45);
  closed(await app.previewStats());
  await app.fill('#angle', '');                                        // emptying re-links to ISO
  await app.fill('#depth', '');                                        // (ISO depth depends on the angle)
  await expect(page.locator('#angle')).toHaveValue('30');
  await expect(page.locator('#depth')).toHaveValue(iso);
});

test('arrangement modes move parts but never change what is exported', async ({ app, page }) => {
  const modes = await page.locator('#pairMode .segbtn').evaluateAll(bs => bs.map(b => b.dataset.v));
  expect(modes.length).toBeGreaterThan(1);
  const base = JSON.stringify(await app.previewStats());
  for (const m of modes) {
    await app.pick('pairMode', m);
    expect(JSON.stringify(await app.previewStats()), m).toBe(base);
  }
});

test('nonsense input is clamped, not crashed on', async ({ app, page }) => {
  await app.fill('#dia', 0);
  expect(+(await page.locator('#dia').inputValue())).toBeGreaterThanOrEqual(0.5);
  await app.fill('#pitch', -3);
  expect(+(await page.locator('#pitch').inputValue())).toBeGreaterThan(0);
  await app.fill('#dia', '');                                          // an emptied diameter keeps its value
  expect(+(await page.locator('#dia').inputValue())).toBeGreaterThanOrEqual(0.5);
  closed(await app.previewStats());
  await openCard(page, 0);
  await app.setField('len', -10);
  expect(+(await app.fieldValue('len'))).toBeGreaterThan(0);
  closed(await app.previewStats());
});

test('every option on the bolt card keeps the model valid', { tag: '@sweep' }, async ({ app, page }) => {
  test.slow();
  await openCard(page, 0);
  expect(await sweepPickers(app, page)).toBeGreaterThan(5);
});

test('every option on the cap screw and rod cards keeps the model valid', { tag: '@sweep' }, async ({ app, page }) => {
  test.slow();
  for (const base of ['screw', 'rod']) {
    await app.pick('base', base);
    await openCard(page, 0);
    await sweepPickers(app, page);
  }
});

test('every option on the nut card keeps the model valid', { tag: '@sweep' }, async ({ app, page }) => {
  test.slow();
  await openCard(page, 1);
  expect(await sweepPickers(app, page)).toBeGreaterThan(3);
});
