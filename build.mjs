#!/usr/bin/env node
/* Builds dist/index.html: src/index.html with every local stylesheet and script inlined, so the app
 * ships as one self-contained file (it works offline, and the page's CSP can forbid all network access).
 *
 *   node build.mjs           build once
 *   node build.mjs --watch   rebuild whenever src/ or vendor/ changes
 *
 * What it understands, all relative to src/:
 *   <link rel="stylesheet" href="x.css">       → <style>…</style>
 *   <script src="x.js"></script>               → <script>…</script> (other attributes are kept)
 *   <script src="dir/"></script>               → every .js file in dir, in file-name order, as one script
 *   <script src="x.bin" data-encoding="base64"> → the file's bytes as base64 (for the WebAssembly)
 *   embed('x') inside a script                 → the file's text as a string literal
 *   embed('dir/')                              → an array of string literals, one per .js file
 * No dependencies: plain Node 18+.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, watch } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = dirname(fileURLToPath(import.meta.url));

/* a JS string literal that is also safe inside <script> */
const literal = s => JSON.stringify(s).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

function noCloser(text, file) {
  if (/<\/script/i.test(text)) throw new Error(`${file} contains "</script", which would end the inlined <script> early`);
  return text;
}

/* builds src/index.html into one HTML string; `src` is the source folder */
export function bundle(src = join(ROOT, 'src')) {
  const read = (p, enc = 'utf8') => readFileSync(resolve(src, p), enc);
  const jsFiles = dir => readdirSync(resolve(src, dir)).filter(f => f.endsWith('.js')).sort().map(f => join(dir, f));

  function scriptBody(file, attrs) {
    if (/data-encoding="base64"/.test(attrs)) return read(file, null).toString('base64');
    const files = file.endsWith('/') ? jsFiles(file) : [file];
    let text = files.map(f => noCloser(read(f), f)).join('');
    text = text.replace(/\bembed\('([^']+)'\)/g, (_, p) =>
      p.endsWith('/') ? '[' + jsFiles(p).map(f => literal(read(f))).join(',\n') + ']' : literal(read(p)));
    if (!/type="text\/plain"/.test(attrs)) syntaxCheck(text, files);
    return text;
  }

  /* compile without running; on failure, name the source file and line rather than the joined script's */
  function syntaxCheck(text, files) {
    try { new vm.Script(text); } catch (e) {
      let line = +(/evalmachine\.<anonymous>:(\d+)/.exec(e.stack) || [])[1] || 0;
      for (const f of files) {
        const n = read(f).split('\n').length - 1;
        if (line <= n || f === files.at(-1)) throw new Error(`${f}:${line}: ${e.message}`);
        line -= n;
      }
    }
  }

  const html = read('index.html')
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) => `<style>${noCloser(read(href), href)}</style>`)
    .replace(/<script([^>]*?) src="([^"]+)"([^>]*)><\/script>/g, (_, a, file, b) => {
      const body = scriptBody(file, a + b);
      return `<script${(a + b).replace(/ data-encoding="base64"/, '')}>${body}</script>`;
    });
  if (/\b(src|href)="(?!data:|#|https?:)/.test(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')))
    throw new Error('the page still refers to a local file, which its CSP would block');
  return html;
}

export function build(src = join(ROOT, 'src'), out = join(ROOT, 'dist', 'index.html')) {
  const t0 = Date.now(), html = bundle(src);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`built ${out.replace(ROOT + '/', '')} (${(html.length / 1024).toFixed(0)} KB) in ${Date.now() - t0} ms`);
  return html;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { build(); } catch (e) { console.error('Error: ' + e.message); process.exit(1); }
  if (process.argv.includes('--watch')) {
    let timer;
    const again = () => { clearTimeout(timer); timer = setTimeout(() => { try { build(); } catch (e) { console.error('Error: ' + e.message); } }, 50); };
    for (const dir of ['src', 'vendor']) watch(join(ROOT, dir), { recursive: true }, again);
    console.log('watching src/ and vendor/ …');
  }
}
