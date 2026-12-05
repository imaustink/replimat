/* Browser-test helpers. Everything that reaches into the app's internals (its globals such as S, PL
 * and exportGroups) lives here, so a refactor of src/app/ only has to touch this file. */
import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseStl, parseZip, meshStats } from './mesh.mjs';

export const BUILTIN_PLUGINS = 31;
export const APPS = ['fast', 'gear', 'box', 'plug'];

/* `app` fixture: a freshly loaded page plus every console error, page error and network request it
 * made. Each test gets its own browser context, so storage starts empty. Tests fail on any error. */
export const test = base.extend({
  draw: [false, { option: true }],
  app: [async ({ page, draw }, use, info) => {
    const errors = [], requests = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('request', r => requests.push(r.url()));
    /* The app redraws the 3D view every frame, and test browsers draw WebGL in software (SwiftShader): a big
     * model blocks the page for ~300 ms after every change. The scene is still built (and checked); it just
     * isn't drawn, unless a test asks for it with test.use({ draw: true }). */
    if (!draw) await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    const app = new App(page, errors, requests);
    await app.open();
    /* Auto quality adapts to the frame rate, which makes preview geometry depend on machine load. Pin it to
     * the lightest tier: exports are always rebuilt at full resolution anyway. */
    await page.locator('#res').selectOption('draft');
    await app.settle();
    await use(app);
    if (!info.annotations.some(a => a.type === 'allow-errors'))
      expect(errors, 'console errors during the test').toEqual([]);
  }, { auto: true }],
});
export { expect };

export const closed = stats => { for (const s of stats) { expect(s.openEdges, s.name + ' is closed').toBe(0); expect(s.volume, s.name).toBeGreaterThan(0); } };

/* open a card by its position (0 = the base part); returns its locator, pinned by card id */
export async function openCard(page, i) {
  const cid = await page.locator('#cards .card').nth(i).getAttribute('data-cid');
  return reopen(page, cid);
}
async function reopen(page, cid) {
  const card = page.locator(`#cards .card[data-cid="${cid}"]`);
  if (!(await card.evaluate(c => c.classList.contains('open')))) await card.locator('.card-h').click();
  await expect(card).toHaveClass(/\bopen\b/);
  return card;
}

/* click through every option of every picker on the open card, checking the model after each */
export async function sweepPickers(app, page) {
  const cid = await page.locator('#cards .card.open').getAttribute('data-cid');
  const card = page.locator(`#cards .card[data-cid="${cid}"]`);
  const pickers = await card.locator('.field icon-picker').evaluateAll(ps => ps.map(p => ({
    key: p.closest('.field').dataset.k, multiple: p.hasAttribute('multiple'), value: p.value, options: p.options.map(o => o.value) })));
  let checked = 0;
  for (const pk of pickers) {
    const el = card.locator(`.field[data-k="${pk.key}"] icon-picker`);
    for (const v of pk.options) {
      await reopen(page, cid);
      if (!(await el.count()) || await el.evaluate(e => e.disabled)) continue;      // hidden or locked by an earlier choice
      await app.pick(el, v);
      closed(await app.previewStats()); checked++;
      if (pk.multiple) { await reopen(page, cid); await app.pick(el, v); }          // toggle back
    }
    await reopen(page, cid);
    if (!pk.multiple && await el.count()) await app.pick(el, pk.value);
  }
  return checked;
}

export class App {
  constructor(page, errors, requests) { Object.assign(this, { page, errors, requests }); }

  /* load (or reload) and wait until the UI, the built-in plugins and the first render are ready */
  async open({ reload = false } = {}) {
    if (reload) await this.page.reload(); else await this.page.goto('/');
    await this.page.waitForFunction(n => typeof PL !== 'undefined' && PL.list.length >= n
      && document.querySelectorAll('#plugList .pitem').length >= n, BUILTIN_PLUGINS, { timeout: 30_000, polling: 10 });
    await this.settle();
  }

  /* wait until the app is idle: no edit waiting out its debounce, the open plugin's build is for the current
   * inputs, and (in the blueprint) the plugin's drawing for the current view has arrived. No fixed sleeps.
   * Polls every 10 ms, not per frame (requestAnimationFrame is switched off in tests). */
  async settle() {
    await this.page.waitForFunction(() => {
      if (typeof wipReady === 'undefined' || !wipReady || _deb) return false;
      if (S.app !== 'plug' || !PL.cur) return true;
      if (PL.busy) return false;
      if (PL.err) return true;
      if (!PL.res || PL.res.id !== PL.cur || PL.res.sig !== plugSig(Q.tier)) return false;
      if (!bpVisible) return true;
      return !PL.bpBusy && !!PL.bp[PL.res.sig + '|' + bpAxis];
    }, null, { timeout: 45_000, polling: 10 });
  }

  /* wait for the unsaved-work snapshot (written 250 ms after the last change) to reach localStorage */
  async flushWip() {
    await this.page.waitForFunction(() => !wipT, null, { polling: 10 });
  }

  state(fn, arg) { return this.page.evaluate(fn, arg); }

  async setApp(name) {
    await this.page.locator(`#app .segbtn[data-v="${name}"]`).click();
    await this.settle();
  }

  /* pick an option of an <icon-picker> by its id (or a locator) */
  async pick(picker, value) {
    const p = typeof picker === 'string' ? this.page.locator('#' + picker) : picker;
    await p.locator(`.segbtn[data-v="${value}"]`).click();
    await this.settle();
  }

  /* type into a sidebar field and commit it (blur), as a user would */
  async fill(locator, value) {
    const el = typeof locator === 'string' ? this.page.locator(locator) : locator;
    await el.fill(String(value));
    await el.press('Tab');
    await this.settle();
  }

  /* a field of the open part card, by its parameter key: the <input>, or the <icon-picker> for choices */
  field(key) { return this.page.locator(`#cards .card.open .field[data-k="${key}"]`).locator('input, icon-picker').first(); }

  /* the open part card's value for a field, as shown */
  fieldValue(key) { return this.field(key).evaluate(el => el.value); }

  async setField(key, value) {
    const el = this.field(key);
    if (await el.evaluate(e => e.tagName === 'ICON-PICKER')) return this.pick(el, value);
    return this.fill(el, value);
  }

  async openPlugin(id) {
    if (await this.state(() => S.app) !== 'plug') await this.setApp('plug');
    if (await this.state(() => !!PL.cur)) { await this.page.locator('#plugBack').click(); }
    await this.page.locator(`#plugList .pitem[data-pid="${id}"]`).click();
    await this.settle();
  }

  /* put the open plugin back to its defaults, keeping its worker (closing would restart it and reload the WASM) */
  async resetPlugin() {
    await this.state(() => plugOpen(PL.cur));
    await this.settle();
  }

  /* the Plugins tab's list (not an open plugin's editor) */
  async pluginList() {
    if (await this.state(() => S.app) !== 'plug') await this.setApp('plug');
    if (await this.state(() => !!PL.cur)) { await this.page.locator('#plugBack').click(); await this.settle(); }
  }

  builtinPluginIds() { return this.state(() => PL.list.filter(e => e.builtin).map(e => e.id)); }

  hud() {
    return this.state(() => Object.fromEntries(['hudSize', 'hudDim', 'hudTri'].map(id => [id, document.getElementById(id).textContent])));
  }

  /* the names of the files "Download" would produce, without downloading */
  exportNames() { return this.state(() => exportGroups.map(g => g.name)); }

  /* click the dock's download button and return what was saved: [{ name, pos }] (a ZIP is unpacked) */
  async download(trigger) {
    const [dl] = await Promise.all([
      this.page.waitForEvent('download', { timeout: 120_000 }),
      trigger ? trigger() : this.page.locator('#dock .dl').click(),
    ]);
    const buf = await readFile(await dl.path()), name = dl.suggestedFilename();
    if (name.endsWith('.zip')) return { name, files: parseZip(buf).map(f => ({ name: f.name, crc: f.crc, raw: f.data, ...parseStl(f.data) })) };
    if (name.endsWith('.stl')) return { name, files: [{ name, ...parseStl(buf) }] };
    return { name, text: buf.toString('utf8') };
  }

  /* mesh stats of the preview geometry, computed in the page (no transfer of big arrays) */
  previewStats() {
    return this.page.evaluate(`exportGroups.map(g => ({ name: g.name, ...(${meshStats})(g.pos) }))`);
  }

  /* drop files on the window, as dragging them in from the desktop does */
  async drop(files) {
    await this.page.evaluate(fs => {
      const dt = new DataTransfer();
      for (const f of fs) dt.items.add(new File([f.content], f.name, { type: f.type || '' }));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, files);
  }

  /* install a plugin from source by dropping its file; resolves once it is listed (or a toast explains why not) */
  async installPlugin(source, name = 'plugin.js') {
    const id = (/\bid\s*:\s*['"]([^'"]+)['"]/.exec(source) || [])[1];
    const before = await this.state(() => [PL.rev, document.getElementById('toast')?.textContent]);
    await this.drop([{ name, content: source, type: 'text/javascript' }]);
    /* installed and opened, or refused with a "Couldn't install" toast */
    await this.page.waitForFunction(([id, rev, txt]) => {
      const t = document.getElementById('toast'), refused = t && !t.classList.contains('off') && t.textContent !== txt && /Couldn/.test(t.textContent);
      return refused || (PL.rev > rev && (id ? PL.cur === id : !!PL.cur));
    }, [id, ...before], { polling: 10 });
    await this.settle();
  }

  toast() { return this.page.locator('#toast'); }

  /* reload without the File System Access pickers (native dialogs can't be automated): the app then uses
   * plain downloads and <input type=file>, the path Firefox and Safari always take */
  async withoutFilePickers() {
    await this.page.addInitScript(() => { for (const k of ['showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker']) delete window[k]; });
    await this.open({ reload: true });
  }

  /* answer the next <input type=file> the app opens with these files: [{ name, content }] */
  async chooseFiles(trigger, files) {
    const [fc] = await Promise.all([this.page.waitForEvent('filechooser'), trigger()]);
    await fc.setFiles(files.map(f => ({ name: f.name, mimeType: f.type || 'application/json', buffer: Buffer.from(f.content) })));
  }

  async toggleBlueprint(on = true) {
    await this.page.locator(`#viewtab button[data-v="${on ? 'bp' : '3d'}"]`).click();
    await this.settle();
  }

  /* dismiss (accept) the next confirm()/prompt() with an optional answer */
  onNextDialog(answer) {
    this.page.once('dialog', d => (d.type() === 'prompt' ? d.accept(answer) : d.accept()));
  }
}
