/* Saving models, the library, model files, and unsaved work surviving a reload. */
import { test, expect, openCard } from '../helpers/app.mjs';

const dirty = page => page.locator('#dirtyDot');

async function saveAs(app, page, name) {
  await page.locator('#modelName').fill(name);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#toast')).toContainText(`Saved “${name}”`);
  await expect(dirty(page)).toBeHidden();
}
async function openLibrary(page) {
  if (await page.locator('#lib').isHidden()) await page.locator('#libBtn').click();   // (a reload on #library opens it)
  await expect(page.locator('#lib')).toBeVisible();
  await page.locator('#libKinds [data-kind="all"]').click();
}
/* the open model is the whole workspace, so a second model starts with New (as a user would) */
async function newModel(app, page, kind) {
  await openLibrary(page);
  await page.locator(`#libKinds [data-kind="${kind}"]`).click();
  app.onNextDialog();                                                     // "Discard unsaved changes?" if any
  await page.locator('#libNew').click();
  await expect(page.locator('#lib')).toBeHidden();
  await app.settle();
}
const cards = page => page.locator('#libGrid .mcard');

test('saving clears the unsaved dot; an edit brings it back', async ({ app, page }) => {
  await saveAs(app, page, 'Bracket bolt');
  await openCard(page, 0);
  await app.setField('len', 30);
  await expect(dirty(page)).toBeVisible();
  await page.keyboard.press('ControlOrMeta+s');
  await expect(page.locator('#toast')).toContainText('Saved “Bracket bolt”');
  await expect(dirty(page)).toBeHidden();
});

test('saved models are listed, survive a reload, and reopen exactly', async ({ app, page }) => {
  await openCard(page, 0);
  await app.setField('len', 30);
  await saveAs(app, page, 'Long bolt');
  await newModel(app, page, 'gear');
  await app.fill('#gMod', 2);
  await saveAs(app, page, 'Big gears');

  await app.open({ reload: true });
  await openLibrary(page);
  await expect(cards(page)).toHaveCount(2);
  await expect(page.locator('#libKinds')).toContainText('Fasteners 1');
  await expect(page.locator('#libKinds')).toContainText('Gears 1');
  await expect(cards(page).first().locator('img')).toHaveAttribute('src', /^data:image\//);   // a thumbnail was taken

  await cards(page).filter({ hasText: 'Long bolt' }).click();
  await expect(page.locator('#lib')).toBeHidden();
  await app.settle();
  expect(await app.exportNames()).toEqual(['bolt_M6x30.stl', 'nut_M6.stl']);
  await expect(page.locator('#modelName')).toHaveValue('Long bolt');
  await expect(dirty(page)).toBeHidden();
});

test('opening another model asks before discarding unsaved changes', async ({ app, page }) => {
  await saveAs(app, page, 'First');
  await openCard(page, 0);
  await app.setField('len', 40);
  await openLibrary(page);
  page.once('dialog', d => { expect(d.message()).toContain('Discard unsaved changes'); d.dismiss(); });
  await cards(page).first().click();
  await expect(page.locator('#lib')).toBeVisible();                       // dismissed → nothing happened
  app.onNextDialog();
  await cards(page).first().click();
  await expect(page.locator('#lib')).toBeHidden();
  await app.settle();
  expect((await app.exportNames())[0]).toBe('bolt_M6x24.stl');
});

test('library search, kind filter and sort', async ({ app, page }) => {
  await saveAs(app, page, 'Zeta bolt');
  await newModel(app, page, 'box');
  await saveAs(app, page, 'Alpha box');
  await openLibrary(page);
  await page.locator('#libQ').fill('box');
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).locator('mark')).toHaveText('box');
  await page.locator('#libQ').fill('nothing-like-this');
  await expect(page.locator('#libGrid')).toContainText('Nothing matches');
  await page.locator('#libQ').fill('');
  await page.locator('#libKinds [data-kind="fast"]').click();
  await expect(cards(page)).toHaveCount(1);
  await page.locator('#libKinds [data-kind="all"]').click();
  await page.locator('#libSort').selectOption('name');
  await expect(cards(page).first()).toContainText('Alpha box');
});

test('rename, duplicate and delete from the library', async ({ app, page }) => {
  await saveAs(app, page, 'Original');
  await openLibrary(page);
  app.onNextDialog('Renamed');
  await cards(page).first().locator('[data-act="rename"]').click();
  await expect(cards(page).first()).toContainText('Renamed');
  await expect(page.locator('#modelName')).toHaveValue('Renamed');          // it is the open model

  await cards(page).first().locator('[data-act="dup"]').click();
  await expect(cards(page)).toHaveCount(2);
  await expect(page.locator('#libGrid')).toContainText('Renamed copy');

  app.onNextDialog();
  await cards(page).filter({ hasText: 'Renamed copy' }).locator('[data-act="del"]').click();
  await expect(cards(page)).toHaveCount(1);
  await app.open({ reload: true });
  await openLibrary(page);
  await expect(cards(page)).toHaveCount(1);
});

test('a model exports as a file and imports back (drop it on the window)', async ({ app, page }) => {
  await app.withoutFilePickers();
  await openCard(page, 0);
  await app.setField('len', 33);
  await saveAs(app, page, 'Shared bolt');
  await openLibrary(page);
  const file = await app.download(() => cards(page).first().locator('[data-act="export"]').click());
  expect(file.name).toBe('Shared-bolt.replimat.json');
  const m = JSON.parse(file.text);
  expect(m).toMatchObject({ format: 'replimat', version: 1, name: 'Shared bolt', app: 'fast' });
  expect(m.parts).toEqual(['bolt_M6x33.stl', 'nut_M6.stl']);

  /* a fresh browser profile: nothing saved, then drop the file */
  await page.evaluate(() => new Promise(r => { wipReady = false;           // (or the page saves its work again on unload)
    IDB.all().then(ms => Promise.all(ms.map(m => IDB.del(m.id)))).then(() => { localStorage.clear(); r(); }); }));
  await app.open();                                                       // load / (the library closed)
  expect((await app.exportNames())[0]).toBe('bolt_M6x24.stl');
  await app.drop([{ name: file.name, content: file.text, type: 'application/json' }]);
  await expect(page.locator('#toast')).toContainText('Imported 1 model');
  await app.settle();
  expect((await app.exportNames())[0]).toBe('bolt_M6x33.stl');               // one model dropped → it opens
  await expect(page.locator('#modelName')).toHaveValue('Shared bolt');
});

test('export all writes a library file that imports with the Import button', async ({ app, page }) => {
  await app.withoutFilePickers();
  await saveAs(app, page, 'One');
  await newModel(app, page, 'gear');
  await saveAs(app, page, 'Two');
  await openLibrary(page);
  const lib = await app.download(() => page.locator('#libExportAll').click());
  expect(lib.name).toBe('replimat-library.json');
  const parsed = JSON.parse(lib.text);
  expect(parsed.format).toBe('replimat-library');
  expect(parsed.models.map(m => m.name).sort()).toEqual(['One', 'Two']);

  await app.chooseFiles(() => page.locator('#libImport').click(), [{ name: 'replimat-library.json', content: lib.text }]);
  await expect(page.locator('#toast')).toContainText('Imported 2 models');
  await expect(cards(page)).toHaveCount(4);                                 // same ids → imported as new copies
});

test('importing junk, or a file from the old Part Forge name', async ({ app, page }) => {
  await app.withoutFilePickers();
  await openLibrary(page);
  await app.chooseFiles(() => page.locator('#libImport').click(), [{ name: 'junk.json', content: '{"hello": "world"}' }]);
  await expect(page.locator('#toast')).toContainText('No Replimat models in that file');
  await app.chooseFiles(() => page.locator('#libImport').click(), [{ name: 'broken.json', content: '{not json' }]);
  await expect(page.locator('#toast')).toContainText('No Replimat models');

  const old = { format: 'partforge', id: 'old-1', name: 'From Part Forge', app: 'fast',
    state: await page.evaluate(() => { S.app = 'fast'; return workspaceState(); }) };
  await app.chooseFiles(() => page.locator('#libImport').click(), [{ name: 'old.json', content: JSON.stringify(old) }]);
  await expect(page.locator('#toast')).toContainText('Imported 1 model');
  await expect(cards(page).filter({ hasText: 'From Part Forge' })).toHaveCount(1);
});

test('New starts a blank model of the chosen kind', async ({ app, page }) => {
  await openCard(page, 0);
  await app.setField('len', 50);
  await saveAs(app, page, 'Something');
  await openLibrary(page);
  await page.locator('#libKinds [data-kind="gear"]').click();
  await page.locator('#libNew').click();
  await expect(page.locator('#lib')).toBeHidden();
  await app.settle();
  expect(await app.state(() => S.app)).toBe('gear');
  await expect(page.locator('#modelName')).toHaveValue('');
});

test('a model made with a plugin reopens that plugin with its settings', async ({ app, page }) => {
  await app.openPlugin('example.spacer');
  await app.setField('length', 17);
  await saveAs(app, page, 'Spacer 17');
  await app.setApp('fast');
  await app.open({ reload: true });
  await openLibrary(page);
  app.onNextDialog();                                                     // switching tabs counts as an unsaved change
  await cards(page).first().click();
  await expect(page.locator('#lib')).toBeHidden();
  await app.settle();
  expect(await app.state(() => [S.app, PL.cur, PL.params.length])).toEqual(['plug', 'example.spacer', 17]);
});

test('unsaved work in every tab, and the view, survive a reload', async ({ app, page }) => {
  await openCard(page, 0);
  await app.setField('len', 31);
  await app.setApp('gear');
  await app.fill('#gMod', 2.5);
  await app.setApp('box');
  await openCard(page, 0);
  await app.setField('w', 77);
  await app.openPlugin('example.spacer');
  await app.setField('length', 23);
  await app.setApp('gear');
  await app.toggleBlueprint(true);
  await app.flushWip();                                                    // the snapshot is written 250 ms after a change

  await app.open({ reload: true });
  expect(await app.state(() => S.app)).toBe('gear');
  await expect(page.locator('#bp')).toBeVisible();
  expect((await app.exportNames())[0]).toMatch(/_m2\.5\.stl$/);
  await app.toggleBlueprint(false);
  await app.setApp('fast');
  expect((await app.exportNames())[0]).toBe('bolt_M6x31.stl');
  await app.setApp('box');
  expect((await app.exportNames())[0]).toMatch(/^box_77x/);
  await app.setApp('plug');
  expect(await app.state(() => [PL.cur, PL.params.length])).toEqual(['example.spacer', 23]);
});

test('if restoring unsaved work keeps crashing the page, the next load starts fresh', async ({ app, page }) => {
  await openCard(page, 0);
  await app.setField('len', 31);
  await app.flushWip();
  await page.evaluate(() => localStorage.setItem('replimat.wip.boots', '2'));   // two loads died while restoring
  await app.open({ reload: true });
  await expect(page.locator('#toast')).toContainText('Started fresh');
  expect((await app.exportNames())[0]).toBe('bolt_M6x24.stl');
});
