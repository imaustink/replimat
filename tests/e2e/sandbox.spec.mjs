/* Plugins are untrusted code. They run in a Web Worker with network, storage and messaging removed, under
 * the page's Content-Security-Policy, and everything they hand back is treated as untrusted data. */
import { test, expect, closed } from '../helpers/app.mjs';

/* report values from inside the worker as part names (the page shows those, escaped) */
const reporter = body => `export default { id: 'test.probe', name: 'Probe', params: { n: 1 },
  build(p, kit) { const r = {}; ${body}; const s = kit.box(1, 1, 1), out = {};
    for (const k in r) out[k + '=' + String(r[k]).slice(0, 40)] = s; return out; } };`;
const reported = app => app.state(() => Object.fromEntries(PL.res.parts.map(p => { const i = p.name.indexOf('='); return [p.name.slice(0, i), p.name.slice(i + 1)]; })));

test('the worker has no network, storage, messaging or page access', async ({ app }) => {
  const names = ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebTransport', 'EventSource', 'importScripts', 'Worker', 'SharedWorker',
    'BroadcastChannel', 'indexedDB', 'caches', 'cookieStore', 'navigator', 'RTCPeerConnection', 'FileReaderSync', 'Request',
    'Response', 'Headers', 'postMessage', 'close', 'document', 'window', 'localStorage', 'sessionStorage', 'parent', 'opener'];
  await app.installPlugin(reporter(`
    for (const k of ${JSON.stringify(names)}) r[k] = typeof self[k];
    let o = self, n = 0; while ((o = Object.getPrototypeOf(o))) { n++; r['proto' + n + '.fetch'] = typeof o.fetch; r['proto' + n + '.postMessage'] = typeof o.postMessage; }
    r.ctorFetch = typeof (self.constructor && self.constructor.prototype && self.constructor.prototype.fetch);`), 'probe.js');
  const got = await reported(app);
  for (const k of names) expect(got[k], k).toBe('undefined');
  for (const [k, v] of Object.entries(got)) if (k.startsWith('proto') || k === 'ctorFetch') expect(v, k).toBe('undefined');
});

test('dynamic import() of remote or data: code is blocked by the CSP before any request is made', async ({ app, page, context }) => {
  test.info().annotations.push({ type: 'allow-errors' });                  // the browser logs the CSP violations
  /* serve real JavaScript for the probe host: if the policy let an import through, it would load */
  const served = [], failed = [];
  await context.route('https://sandbox-probe.example/**', r => { served.push(r.request().url()); r.fulfill({ contentType: 'text/javascript', body: 'export default 1;' }); });
  page.on('requestfailed', r => failed.push(r.failure()?.errorText));
  await app.installPlugin(`
    self.__r = self.__r || {};
    import('https://sandbox-probe.example/evil.js').then(() => { self.__r.remote = 'loaded'; }, () => { self.__r.remote = 'blocked'; });
    import('data:text/javascript,export default 1').then(() => { self.__r.data = 'loaded'; }, () => { self.__r.data = 'blocked'; });
    export default { id: 'test.importer', name: 'Importer', params: { n: 1 },
      build(p, kit) { const s = kit.box(1, 1, 1), out = {}; for (const k in self.__r) out[k + '=' + self.__r[k]] = s; out.x = s; return out; } };`, 'importer.js');
  /* the imports settle in the worker after the first build: rebuild until both have reported */
  let n = 1, names = [];
  await expect.poll(async () => {
    await app.setField('n', ++n);
    names = await app.state(() => PL.res.parts.map(p => p.name));
    return names.filter(x => x.includes('=')).length;
  }).toBe(2);
  expect(names).toContain('remote=blocked');
  expect(names).toContain('data=blocked');
  expect(served, 'nothing reached the network').toEqual([]);
  expect(failed.length).toBeGreaterThan(0);
  expect(new Set(failed)).toEqual(new Set(['csp']));
});

test('the page itself cannot reach the network (connect-src none)', async ({ app, page, context }) => {
  test.info().annotations.push({ type: 'allow-errors' });
  const seen = [];
  await context.route('https://sandbox-probe.example/**', r => { seen.push(r.request().url()); r.fulfill({ body: 'ok' }); });
  const result = await page.evaluate(() => fetch('https://sandbox-probe.example/x').then(() => 'sent', () => 'blocked'));
  expect(result).toBe('blocked');
  const img = await page.evaluate(() => new Promise(res => { const i = new Image(); i.onload = () => res('loaded'); i.onerror = () => res('blocked'); i.src = 'https://sandbox-probe.example/i.png'; }));
  expect(img).toBe('blocked');
  expect(seen).toEqual([]);
});

test('text from a plugin is shown as text, never as markup', async ({ app, page }) => {
  const evil = '<img src=x onerror=window.__pwned=1>';
  await app.installPlugin(`export default {
    id: 'test.xss', name: ${JSON.stringify(evil)}, description: ${JSON.stringify(evil)}, category: ${JSON.stringify(evil)},
    version: '1.0.0', author: ${JSON.stringify(evil)},
    params: { a: { default: 1, label: ${JSON.stringify(evil)}, help: ${JSON.stringify(evil)} },
              pick: { options: [{ value: 'x', label: ${JSON.stringify(evil)} }, 'y'] } },
    summary: () => ${JSON.stringify(evil)},
    build(p, kit) { return { [${JSON.stringify(evil)}]: kit.box(1, 1, 1) }; } };`, 'xss.js');
  expect(await page.locator('img[src="x"]').count()).toBe(0);              // never inserted, so it can never fire
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  await expect(page.locator('#cards')).toContainText('<img src=x');      // visible, literally
  await app.pluginList();
  await expect(page.locator('#plugList')).toContainText('<img src=x');
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
});

test('plugin icons are sanitised SVG: no scripts, handlers, links or foreign content', async ({ app, page }) => {
  const icon = `<svg viewBox="0 0 24 24" onload="window.__pwned=1"><script>window.__pwned=2</script>`
    + `<circle cx="12" cy="12" r="5" onclick="window.__pwned=3"/><image href="https://sandbox-probe.invalid/i.png"/>`
    + `<a href="javascript:window.__pwned=4"><path d="M0 0h1"/></a><foreignObject><div>x</div></foreignObject>`
    + `<rect width="5" height="5" fill="url(https://sandbox-probe.invalid/#g)" style="background:url(x)"/></svg>`;
  await app.installPlugin(`export default { id: 'test.icon', name: 'Icon', icon: ${JSON.stringify(icon)}, params: { a: 1 },
    build(p, kit) { return kit.box(1, 1, 1); } };`, 'icon.js');
  await app.pluginList();
  const svg = await page.locator('#plugList .pitem[data-pid="test.icon"] svg').first().evaluate(s => s.outerHTML);
  expect(svg).toContain('<circle');
  expect(svg).not.toMatch(/onload|onclick|<script|<image|<a\b|javascript:|foreignObject|url\(|style=/i);
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
});

test('a plugin stuck in an endless loop is stopped with a message, and the app stays usable meanwhile', async ({ app, page }) => {
  /* (regression: the watchdog's message was swallowed, so the hang went unreported)
   * The watchdog gives a build 30 s. Here it gets 2 s, so the test doesn't sit out the full 30. */
  expect(await app.state(() => /ms\|\|30000/.test(PlugHost.prototype.build.toString())), 'the default is still 30 s').toBe(true);
  await app.state(() => { const build = PlugHost.prototype.build; PlugHost.prototype.build = function (msg, ms) { return build.call(this, msg, ms || 2000); }; });
  await app.installPlugin(`export default { id: 'test.loop', name: 'Loop', params: { spin: false },
    build(p, kit) { if (p.spin) for (;;) {} return kit.box(1, 1, 1); } };`, 'loop.js');
  await app.field('spin').locator('.segbtn[data-v="on"]').click();          // starts the endless build
  await app.setApp('fast');                                                // the page is not blocked
  closed(await app.previewStats());
  await page.locator('#app .segbtn[data-v="plug"]').click();            // (not setApp: that waits for the build)
  await expect(page.locator('#plugNote')).toContainText(/stopped after 2 s without finishing/);
  await app.pick(app.field('spin'), 'off');                                // and the plugin recovers
  await expect.poll(() => app.state(() => PL.err)).toBeNull();
  closed(await app.previewStats());
});

test('non-finite geometry from a plugin never reaches the preview or a download', async ({ app }) => {
  test.info().annotations.push({ type: 'allow-errors' });
  await app.installPlugin(`export default { id: 'test.nan', name: 'NaN', params: { a: 1 },
    build(p, kit) { const m = kit.mesh(); m.tri([0, 0, 0], [1, 0, 0], [0, NaN, 0]); m.tri([0, 0, 0], [Infinity, 1, 0], [0, 1, 0]);
      let bad; try { bad = m.solid(); } catch (e) { bad = null; }
      return bad ? { bad, good: kit.box(2, 2, 2) } : { good: kit.box(2, 2, 2) }; } };`, 'nan.js');
  for (const s of await app.previewStats()) expect(s.nonFinite, s.name).toBe(0);
  const dl = await app.download();
  for (const f of dl.files) expect([...f.pos].every(Number.isFinite), f.name).toBe(true);
});
