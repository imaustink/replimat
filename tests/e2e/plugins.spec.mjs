/* Plugins tab: every built-in plugin builds, sweeps its parameters and exports closed STLs; installing,
 * replacing and removing plugins; the starter template; the printer fit. */
import { readdirSync, readFileSync } from 'node:fs';
import { test, expect, closed } from '../helpers/app.mjs';
import { meshStats, summary } from '../helpers/mesh.mjs';

const dir = new URL('../../src/plugins/', import.meta.url);
const BUILTINS = readdirSync(dir).filter(f => f.endsWith('.js')).sort().map(f => {
  const src = readFileSync(new URL(f, dir), 'utf8');
  return { file: f, src, id: /\bid:\s*'([^']+)'/.exec(src)[1] };
});

const pluginError = app => app.state(() => PL.err);

/* a small plugin for install tests */
const myPlugin = (version = '1.0.0', extra = '') => `/* Test block */
export default {
  id: 'test.block', name: 'Test block', version: '${version}', category: 'Tests',
  params: { width: 20, depth: 10, height: { default: 5, min: 1, max: 50 }, round: false },
  summary: p => p.width + ' × ' + p.depth,
  build(p, kit) { ${extra}
    return { block: p.round ? kit.cylinder({ d: p.width, h: p.height }) : kit.box(p.width, p.depth, p.height) };
  }
};
`;

test.describe('every built-in plugin', () => {
  for (const { id, file } of BUILTINS) {
    test(`${file}: builds, and exports closed STLs (golden) in every mode`, async ({ app, page }) => {
      await app.openPlugin(id);
      expect(await pluginError(app)).toBeNull();
      closed(await app.previewStats());

      /* export at full resolution: closed, finite, and the same as last time */
      const dl = await app.download();
      const files = dl.files.map(f => {
        const s = meshStats(f.pos);
        expect(s.openEdges, f.name + ' is closed').toBe(0);
        expect(s.nonFinite, f.name).toBe(0);
        expect(s.volume, f.name).toBeGreaterThan(0);
        return [f.name, summary(f.pos)];
      });
      expect(JSON.stringify({ download: dl.name, files }, null, 1)).toMatchSnapshot(id + '.json');

      /* every arrangement mode */
      for (const m of await page.locator('#pairMode .segbtn').evaluateAll(bs => bs.map(b => b.dataset.v))) {
        await app.pick('pairMode', m);
        expect(await pluginError(app), 'mode ' + m).toBeNull();
        closed(await app.previewStats());
      }
    });

    test(`${file}: survives every parameter`, { tag: '@sweep' }, async ({ app }) => {
      await app.openPlugin(id);
      /* every parameter: each choice, both states of a switch, the declared limits, and half / double the default */
      const params = await app.state(() => plugDef().params.map(q => ({ key: q.key, type: q.type, min: q.min, max: q.max, def: q.default })));
      for (const q of params) {
        await app.resetPlugin();                                         // back to defaults
        const el = app.field(q.key);
        if (!(await el.count())) continue;                               // shown only for some other choice
        const tries = q.type === 'choice' || q.type === 'bool'
          ? await el.evaluate(e => e.options.map(o => o.value))
          : q.type === 'text' ? ['Test 123', 'Ünïcode ✓', '']
          : [...new Set([q.min, q.max, q.def / 2, q.def * 2].filter(v => v != null && Number.isFinite(v)).map(v => +(+v).toFixed(3)))]
              .filter(v => (q.min == null || v >= q.min) && (q.max == null || v <= q.max));
        for (const v of tries) {
          if (!(await el.count())) break;
          await app.setField(q.key, v);
          const err = await pluginError(app), stats = await app.previewStats(), what = `${q.key} = ${JSON.stringify(v)}`;
          /* never a silently broken mesh, whatever the value */
          for (const s of stats) expect.soft(s.openEdges, `${s.name} closed with ${what}`).toBe(0);
          /* 0 (or an emptied label) may fairly be refused, with a message, or leave nothing to build;
             any positive size, choice or switch must build */
          if (v === '' || (typeof v === 'number' && v <= 0)) continue;
          expect.soft(err, what).toBeNull();
          expect.soft(stats.length, `${what} builds something`).toBeGreaterThan(0);
        }
      }
    });
  }
});

test('the plugin list can be searched', async ({ app, page }) => {
  await app.setApp('plug');
  await page.locator('#plugQ').fill('hinge');
  const items = await page.locator('#plugList .pitem').allTextContents();
  expect(items.length).toBeLessThan(31);
  expect(await app.state(() => PL.list.filter(e => (e.man.name + e.man.description + e.man.category + e.id).toLowerCase().includes('hinge')).length))
    .toBe(items.length);                                                // name, description, category or id
  expect(items.join(' ')).toContain('Print-in-place hinge');
  expect(items.join(' ')).toContain('Living hinge');
  await page.locator('#plugQ').fill('zzzz-nothing');
  await expect(page.locator('#plugList')).toContainText('No plugins match');
});

test('a built-in plugin downloads as its exact source file', async ({ app, page }) => {
  await app.setApp('plug');
  const { id, src } = BUILTINS[3];
  const dl = await app.download(() => page.locator(`#plugList .pitem[data-pid="${id}"] [data-act="src"]`).click());
  expect(dl.name).toBe(id.replace(/[^\w.-]/g, '') + '.js');
  expect(dl.text).toBe(src);
});

test('built-in plugins cannot be removed', async ({ app, page }) => {
  await app.setApp('plug');
  await expect(page.locator('#plugList .pitem [data-act="rm"]')).toHaveCount(0);
});

test('the starter template downloads, installs and builds', async ({ app, page }) => {
  await app.setApp('plug');
  const tpl = await app.download(() => page.locator('#plugTemplate').click());
  expect(tpl.name).toBe('my-part.js');
  expect(tpl.text).toMatch(/^\/\/ @ts-check\n\/\* Replimat plugin/);
  await app.installPlugin(tpl.text, 'my-part.js');
  expect(await app.state(() => PL.cur)).toBe('me.my-part');
  await expect(page.locator('#toast')).toContainText('Installed “My part” 0.1.0');
  closed(await app.previewStats());
});

test('the typings download matches replimat.d.ts', async ({ app, page }) => {
  await app.setApp('plug');
  const dts = await app.download(() => page.locator('#plugTypes').click());
  expect(dts.name).toBe('replimat.d.ts');
  expect(dts.text).toBe(readFileSync(new URL('../../src/plugin-api/replimat.d.ts', import.meta.url), 'utf8'));
});

test('an installed plugin persists across reloads and can be removed', async ({ app, page }) => {
  await app.installPlugin(myPlugin(), 'block.js');
  expect(await app.state(() => PL.cur)).toBe('test.block');
  expect(await app.exportNames()).toEqual(['block.stl']);
  await app.setField('width', 30);
  expect((await app.previewStats())[0].size[0]).toBeCloseTo(30, 3);

  await app.open({ reload: true });
  await app.pluginList();
  const item = page.locator('#plugList .pitem[data-pid="test.block"]');
  await expect(item).toBeVisible();
  await expect(item).not.toContainText('built-in');

  app.onNextDialog();                                                     // "Remove the plugin?" → OK
  await item.locator('[data-act="rm"]').click();
  await expect(item).toHaveCount(0);
  await app.open({ reload: true });
  await app.pluginList();
  await expect(page.locator('#plugList .pitem[data-pid="test.block"]')).toHaveCount(0);
});

test('installing a newer version replaces the old one after confirming', async ({ app, page }) => {
  await app.installPlugin(myPlugin('1.0.0'), 'block.js');
  app.onNextDialog();                                                     // "Replace … with version 2.0.0?" → OK
  await app.installPlugin(myPlugin('2.0.0'), 'block.js');
  await expect(page.locator('#plugList .pitem[data-pid="test.block"]')).toHaveCount(1);
  expect(await app.state(() => plugById('test.block').man.version)).toBe('2.0.0');
});

test('a plugin cannot take a built-in plugin’s id', async ({ app, page }) => {
  await app.installPlugin(myPlugin().replace("id: 'test.block'", "id: 'example.spacer'"), 'evil.js');
  await expect(page.locator('#toast')).toContainText('is the id of a built-in plugin');
  expect(await app.state(() => plugById('example.spacer').builtin)).toBe(true);
});

test('a syntax error is reported with its line, and nothing is installed', async ({ app, page }) => {
  const bad = myPlugin().replace('summary: p =>', 'summary: p => =>');
  await app.installPlugin(bad, 'broken.js');
  await expect(page.locator('#toast')).toContainText('Couldn’t install broken.js');
  await expect(page.locator('#toast')).toContainText(/line \d+/);
  expect(await app.state(() => !!plugById('test.block'))).toBe(false);
});

test('files that are not plugins are refused with a reason', async ({ app, page }) => {
  for (const [src, msg] of [
    ['export default 42;', 'export default'],
    ['export default { name: "x" };', 'build'],
    ['import x from "y"; export default { build(){} };', 'export default'],
    ['', 'empty'],
  ]) {
    await app.installPlugin(src, 'x.js');
    await expect(page.locator('#toast'), JSON.stringify(src)).toContainText(msg);
  }
  expect(await app.state(() => PL.list.length)).toBe(BUILTINS.length);
});

test('an error inside build() is shown on the card, with its line, and the app keeps working', async ({ app, page }) => {
  test.info().annotations.push({ type: 'allow-errors' });
  await app.installPlugin(myPlugin('1.0.0', "if (p.width > 25) throw new Error('too wide');"), 'block.js');
  await app.setField('width', 30);
  await expect(page.locator('#plugNote')).toContainText('too wide');
  await expect(page.locator('#plugNote')).toContainText(/line \d+/);
  await app.setField('width', 20);
  expect(await app.state(() => PL.err)).toBeNull();
  await app.setApp('fast');
  closed(await app.previewStats());
});

test('the printer fit moves untouched clearances and is remembered', async ({ app, page }) => {
  await app.setApp('plug');
  await app.fill('#prefFit', 0.35);
  await expect(page.locator('#toast')).toContainText('Printer fit: 0.35 mm');
  await app.setApp('fast');
  await expect(page.locator('#clr')).toHaveValue('0.35');
  await app.openPlugin('replimat.fit-test');
  await app.open({ reload: true });
  expect(await app.state(() => localStorage.getItem('replimat.fit'))).toBe('0.35');
  await expect(page.locator('#prefFit')).toHaveValue('0.35');
});

test('the kit and Solid at runtime match what replimat.d.ts declares', async ({ app }) => {
  const probe = `export default { id: 'test.kit', name: 'Kit probe', params: { a: 1 },
    build(p, kit) { const s = kit.box(1, 1, 1), out = {};                  // report the names as part names
      Object.getOwnPropertyNames(kit).forEach(k => { out['k:' + k] = s; });
      Object.getOwnPropertyNames(Object.getPrototypeOf(s)).forEach(k => { out['s:' + k] = s; });
      return out; } };`;
  await app.installPlugin(probe, 'kit.js');
  const names = await app.state(() => PL.res.parts.map(p => p.name));
  const got = { kit: names.filter(n => n.startsWith('k:')).map(n => n.slice(2)).sort(),
    solid: names.filter(n => n.startsWith('s:')).map(n => n.slice(2)).filter(k => k !== 'constructor' && !k.startsWith('_')).sort() };
  const dts = readFileSync(new URL('../../src/plugin-api/replimat.d.ts', import.meta.url), 'utf8');
  const members = name => {
    const body = new RegExp(`export interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(dts)[1];
    return [...body.matchAll(/^\s*(?:readonly\s+)?([A-Za-z_]\w*)\??\s*[(:<]/gm)].map(m => m[1]).sort();
  };
  expect(got.kit, 'kit members (add new ones to replimat.d.ts)').toEqual(members('Kit'));
  expect(got.solid.filter(k => !members('Solid').includes(k)), 'Solid methods missing from replimat.d.ts').toEqual([]);
});
