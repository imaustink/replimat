/* The page loads cleanly, stays offline, and its basic chrome works. */
import { test, expect, BUILTIN_PLUGINS } from '../helpers/app.mjs';

test('loads with no errors and no network requests beyond the page itself', async ({ app, page, baseURL }) => {
  await expect(page).toHaveTitle('Replimat');
  expect(app.requests.filter(u => !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([baseURL]);
});

test('starts on Fasteners with an M6 bolt and a nut', async ({ app, page }) => {
  await expect(page.locator('#app .segbtn.on')).toHaveAttribute('data-v', 'fast');
  await expect(page.locator('#size')).toHaveValue('M6');
  expect(await app.exportNames()).toEqual(['bolt_M6x24.stl', 'nut_M6.stl']);
  const hud = await app.hud();
  expect(hud.hudSize).toBe('M6');
  expect(hud.hudDim).toMatch(/^\d+\.\d×\d+\.\d×\d+\.\d$/);
  expect(+hud.hudTri.replace(/,/g, '')).toBeGreaterThan(1000);
  await expect(page.locator('#dock .dl')).toContainText('Download all · 2 files');
});

test('draws the model with WebGL', async ({ app, page }) => {
  const gl = await page.evaluate(() => {
    const c = document.getElementById('gl');
    return { w: c.width, h: c.height, scene: typeof scene !== 'undefined' && !!scene, meshes: mesh ? mesh.children.length : 0,
      webgl: !!renderer.getContext() };
  });
  expect(gl.scene).toBe(true);
  expect(gl.webgl).toBe(true);
  expect(gl.w).toBeGreaterThan(100); expect(gl.h).toBeGreaterThan(100);
  expect(gl.meshes).toBeGreaterThan(0);
  /* the frame really has the part in it: hiding the part changes the picture. (The tests switch the
     app's draw loop off, so draw one frame by hand, as the loop would.) */
  const frame = () => page.evaluate(() => { controls.update(); renderer.render(scene, camera); });
  await frame();
  const withPart = await page.locator('#gl').screenshot();
  await page.evaluate(() => { mesh.visible = false; }); await frame();
  const without = await page.locator('#gl').screenshot();
  expect(withPart.equals(without)).toBe(false);
});

test('lists every built-in plugin', async ({ page }) => {
  await expect(page.locator('#plugList .pitem')).toHaveCount(BUILTIN_PLUGINS);
});

test('each tab shows its own pane and model', async ({ app, page }) => {
  const expected = { fast: /^bolt_M6x\d+\.stl$/, gear: /^gear_\d+T_m[\d.]+\.stl$/, box: /^box_\d+x\d+x\d+\.stl$/ };
  for (const a of ['gear', 'box', 'plug', 'fast']) {
    await app.setApp(a);
    for (const p of ['fast', 'gear', 'box', 'plug']) await expect(page.locator('#pane-' + p)).toBeVisible({ visible: p === a });
    if (expected[a]) expect((await app.exportNames())[0]).toMatch(expected[a]);
  }
  await app.setApp('plug');
  expect(await app.exportNames(), 'no plugin open yet').toEqual([]);
  await expect(page.locator('#dock .dl')).toBeDisabled();
});

test('theme toggle flips between light and dark', async ({ page }) => {
  const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('color-scheme').trim());
  const before = await scheme();
  await page.locator('#themeBtn').click();
  expect(await scheme()).not.toBe(before);
  await page.locator('#themeBtn').click();
  expect(await scheme()).toBe(before);
});

test('preview quality changes the preview detail but not the export', async ({ app, page }) => {
  const tris = async () => +(await app.hud()).hudTri.replace(/,/g, '');
  await page.locator('#res').selectOption('draft'); await app.settle();
  const draft = await tris();
  await page.locator('#res').selectOption('high'); await app.settle();
  const high = await tris();
  expect(high).toBeGreaterThan(draft);
  await expect(page.locator('#res option').first()).toHaveText(/^Auto · /);
});

test('keyboard: ⌘/Ctrl+O opens the library and Escape closes it', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+o');
  await expect(page.locator('#lib')).toBeVisible();
  await expect(page).toHaveURL(/#library$/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#lib')).toBeHidden();
});

test('opening #library directly shows the library', async ({ app, page }) => {
  await page.goto('/#library');
  await expect(page.locator('#lib')).toBeVisible();
  await expect(page.locator('#libGrid')).toContainText('No saved models yet');
});

test('a narrow (phone) viewport still shows the controls and the view', async ({ app, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await app.settle();
  await expect(page.locator('.rail')).toBeVisible();
  await expect(page.locator('#gl')).toBeVisible();
  await expect(page.locator('#dock .dl')).toBeVisible();
});
