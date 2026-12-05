/* The built-in plugins in src/plugins/ and the plugin API files, checked as source. (They are built and
 * exported in a real browser by tests/e2e/plugins.spec.mjs.) */
import { test, expect } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const dir = new URL('../../src/plugins/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.js')).sort();
const read = f => readFileSync(new URL(f, dir), 'utf8');

/* evaluate a plugin's description the way the sandbox does (export default → a value), without a kit */
function describe(src) {
  const code = '(function(){ const __exports={};\n' + src.replace(/^\s*export\s+default\s+/m, '__exports.default=') + '\n;return __exports.default; })()';
  return vm.runInNewContext(code, {}, { timeout: 1000 });
}

test('file names are numbered, unique and in order', () => {
  expect(files.length).toBeGreaterThan(0);
  files.forEach((f, i) => expect(f, 'renumber the files if one was removed').toMatch(new RegExp(`^${String(i + 1).padStart(2, '0')}-[a-z0-9-]+\\.js$`)));
});

test('the first plugin is the Spacer, which the starter template is made from', () => {
  const src = read(files[0]);
  /* src/app/12-plugin-content.js rewrites these exact strings to make my-part.js */
  for (const s of ['export default {', "id: 'example.spacer'", "name: 'Spacer',\n  category: 'Hardware'", "author: 'Replimat'", "version: '2.0.0'"])
    expect(src, `PLUG_TEMPLATE looks for ${JSON.stringify(s)}`).toContain(s);
});

const seen = new Map();
for (const f of files) {
  test(`${f} is a well-formed plugin`, () => {
    const src = read(f);
    expect(src.startsWith('/* '), 'starts with a one-line description comment').toBe(true);
    expect(src.match(/^\s*export\s+default\s+/gm), 'exactly one `export default`').toHaveLength(1);
    expect(src, 'no other import/export (the sandbox only supports export default)').not.toMatch(/^\s*(import\s|export\s+(?!default))/m);
    expect(src).not.toMatch(/<\/script/i);

    const d = describe(src);
    expect(d.id).toMatch(/^(example|replimat)\.[a-z0-9-]+$/);
    expect(f.replace(/^\d+-|\.js$/g, ''), 'file name matches the id').toBe(d.id.split('.').pop());
    expect(seen.has(d.id), 'id is unique').toBe(false); seen.set(d.id, f);
    expect(typeof d.name).toBe('string'); expect(d.name.length).toBeGreaterThan(0); expect(d.name.length).toBeLessThanOrEqual(60);
    expect(d.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(d.author).toBe('Replimat');
    expect(typeof d.category).toBe('string');
    expect(typeof d.description).toBe('string'); expect(d.description.length).toBeLessThanOrEqual(300);
    expect(typeof (d.build || d.parts)).toBe('function');
    if (d.icon != null) expect(d.icon).toMatch(/^<svg[\s>][\s\S]*<\/svg>$/);
    if (d.modes) for (const m of d.modes) expect(typeof m.value).toBe('string');
    const params = Array.isArray(d.params) ? d.params : Object.entries(d.params || {});
    expect(params.length, 'has params for the sidebar').toBeGreaterThan(0);
  });
}

test('replimat.d.ts and the template header document the same kit', () => {
  const dts = readFileSync(new URL('../../src/plugin-api/replimat.d.ts', import.meta.url), 'utf8');
  const doc = readFileSync(new URL('../../src/plugin-api/doc.js', import.meta.url), 'utf8');
  expect(doc.startsWith('/*') && doc.trimEnd().endsWith('*/'), 'doc.js is a single comment').toBe(true);
  for (const fn of ['circle', 'rect', 'polygon', 'hexagon', 'slot', 'extrude', 'revolve', 'cylinder', 'box', 'tube', 'sphere',
    'bolt', 'nut', 'threadedRod', 'washer', 'union', 'difference', 'intersection', 'hull', 'offset', 'text', 'mesh']) {
    expect(doc, `doc.js mentions kit.${fn}`).toMatch(new RegExp(`\\b${fn}\\(`));
    expect(dts, `replimat.d.ts declares kit.${fn}`).toMatch(new RegExp(`\\b${fn}\\s*[(<]`));
  }
});
