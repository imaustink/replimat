/* build.mjs: inlining, embed(), the safety checks, and the shape of the real dist/index.html. */
import { test, expect } from '@playwright/test';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { bundle } from '../../build.mjs';

/* a throwaway src/ folder: { 'index.html': '…', 'app/a.js': '…' } */
function fixture(files) {
  const dir = mkdtempSync(join(tmpdir(), 'replimat-build-'));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  return dir;
}
const page = body => `<!DOCTYPE html><html><head><link rel="stylesheet" href="s.css"></head><body>${body}</body></html>`;

test.describe('bundling', () => {
  test('inlines stylesheets and scripts, keeping other attributes', () => {
    const html = bundle(fixture({
      'index.html': page('<script id="core" src="a.js"></script>'),
      's.css': 'body{color:red}', 'a.js': 'var a=1;',
    }));
    expect(html).toContain('<style>body{color:red}</style>');
    expect(html).toContain('<script id="core">var a=1;</script>');
    expect(html).not.toMatch(/\bsrc=|href="s\.css"/);
  });

  test('a folder becomes one script, its .js files joined in file-name order', () => {
    const html = bundle(fixture({
      'index.html': page('<script src="app/"></script>'), 's.css': '',
      'app/10-b.js': 'var b=a+1;\n', 'app/00-a.js': 'var a=1;\n', 'app/notes.txt': 'ignored',
    }));
    expect(html).toContain('<script>var a=1;\nvar b=a+1;\n</script>');
  });

  test('base64 scripts carry the file bytes exactly', () => {
    const bytes = Buffer.from([0, 97, 115, 109, 255, 1, 2, 3]);
    const dir = fixture({ 'index.html': page('<script type="text/plain" id="w" src="x.wasm" data-encoding="base64"></script>'), 's.css': '' });
    writeFileSync(join(dir, 'x.wasm'), bytes);
    const m = /<script type="text\/plain" id="w">([^<]*)<\/script>/.exec(bundle(dir));
    expect(Buffer.from(m[1], 'base64')).toEqual(bytes);
  });

  test('embed() turns a file into a string literal and a folder into an array of them', () => {
    const html = bundle(fixture({
      'index.html': page('<script src="a.js"></script>'), 's.css': '',
      'a.js': "var one=embed('t.txt'), all=embed('p/');",
      't.txt': 'He said "hi"\n`back` ${x} \\ </script> <!-- c -->',
      'p/1.js': 'export default 1', 'p/2.js': 'export default 2',
    }));
    const src = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
    expect(src).not.toMatch(/<\/script|<!--/i);                      // could not end or comment out the tag
    const ctx = {}; vm.createContext(ctx); vm.runInContext(src, ctx);
    expect(ctx.one).toBe('He said "hi"\n`back` ${x} \\ </script> <!-- c -->');
    expect(ctx.all).toEqual(['export default 1', 'export default 2']);
  });

  test('refuses a script that would close its <script> tag early', () => {
    const dir = fixture({ 'index.html': page('<script src="a.js"></script>'), 's.css': '', 'a.js': 'var s="</script>";' });
    expect(() => bundle(dir)).toThrow(/a\.js contains "<\/script"/);
  });

  test('a syntax error names the source file and line, not the joined script', () => {
    const dir = fixture({
      'index.html': page('<script src="app/"></script>'), 's.css': '',
      'app/00-a.js': 'var a=1;\nvar b=2;\n', 'app/01-b.js': 'var c=3;\nfunction (\n',
    });
    expect(() => bundle(dir)).toThrow(/^app\/01-b\.js:2: /);
  });

  test('text/plain scripts are not syntax-checked (they are data)', () => {
    const dir = fixture({ 'index.html': page('<script type="text/plain" id="d" src="d.json"></script>'), 's.css': '', 'd.json': '{"a": [1, 2' });
    expect(() => bundle(dir)).not.toThrow();
  });

  test('refuses to leave a reference to a local file in the page', () => {
    const dir = fixture({ 'index.html': page('<img src="logo.png">'), 's.css': '' });
    expect(() => bundle(dir)).toThrow(/refers to a local file/);
  });

  test('a missing file fails the build', () => {
    expect(() => bundle(fixture({ 'index.html': page('<script src="nope.js"></script>'), 's.css': '' }))).toThrow(/ENOENT/);
  });
});

test.describe('the real build', () => {
  const html = bundle();
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map(m => ({ attrs: m[1], body: m[2] }));

  test('is one self-contained file', () => {
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    const markup = html.replace(/<script([^>]*)>[\s\S]*?<\/script>/g, '<script$1></script>').replace(/<style>[\s\S]*?<\/style>/g, '<style></style>');
    expect(markup.match(/<(script|img|iframe|link)\b[^>]*>/g).filter(t => /\s(src|href)="(?!data:)/.test(t))).toEqual([]);
  });

  test('keeps the strict Content-Security-Policy: no network, no remote code', () => {
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
    const rules = Object.fromEntries(csp.split(';').map(r => r.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    expect(rules['default-src']).toEqual(["'none'"]);
    expect(rules['connect-src']).toEqual(["'none'"]);
    expect(rules['script-src']).toEqual(["'unsafe-inline'", "'wasm-unsafe-eval'", 'blob:']);
    expect(rules['worker-src']).toEqual(['blob:']);
    for (const k of ['img-src', 'font-src']) expect(rules[k].every(v => /^(data:|blob:)$/.test(v)), k).toBe(true);
    for (const k of ['object-src', 'frame-src', 'form-action', 'base-uri']) expect(rules[k]).toEqual(["'none'"]);
  });

  test('has the script elements the plugin sandbox is assembled from', () => {
    for (const id of ['three-src', 'font-data', 'mf-js', 'mf-wasm', 'geo-core']) expect(html).toContain(`id="${id}"`);
    const font = scripts.find(s => s.attrs.includes('id="font-data"'));
    expect(JSON.parse(font.body).g).toBeTruthy();
    const wasm = Buffer.from(scripts.find(s => s.attrs.includes('id="mf-wasm"')).body, 'base64');
    expect(wasm.subarray(0, 4).toString('latin1')).toBe('\0asm');
    expect(wasm.equals(readFileSync(new URL('../../vendor/manifold.wasm', import.meta.url)))).toBe(true);
  });

  test('every executable script compiles', () => {
    for (const s of scripts.filter(s => !s.attrs.includes('text/plain'))) expect(() => new vm.Script(s.body)).not.toThrow();
  });

  test('embeds every built-in plugin, in file order', () => {
    const files = readdirSync(new URL('../../src/plugins/', import.meta.url)).filter(f => f.endsWith('.js')).sort();
    const app = scripts.at(-1).body, at = app.indexOf('const PLUG_EXAMPLES='), end = app.indexOf('\nconst PLUG_TEMPLATE', at);
    const list = vm.runInNewContext(app.slice(at, end).replace('const PLUG_EXAMPLES=', 'globalThis.list=') + '\nlist');
    expect(list.length).toBe(files.length);
    files.forEach((f, i) => expect(list[i]).toBe(readFileSync(new URL('../../src/plugins/' + f, import.meta.url), 'utf8')));
  });
});
