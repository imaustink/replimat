/* The plugin typings (src/plugin-api/replimat.d.ts) must accept the starter template users download and
 * every built-in plugin, as VS Code checks them with `// @ts-check`. */
import { test, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';

const src = new URL('../../src/', import.meta.url);
const tsc = new URL('../../node_modules/typescript/bin/tsc', import.meta.url).pathname;

/* run src/app/12-plugin-content.js as the build would, with embed() reading the files */
function pluginContent() {
  const embed = p => p.endsWith('/')
    ? readdirSync(new URL(p, src)).filter(f => f.endsWith('.js')).sort().map(f => readFileSync(new URL(p + f, src), 'utf8'))
    : readFileSync(new URL(p, src), 'utf8');
  const ctx = { embed }; vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('app/12-plugin-content.js', src), 'utf8') + ';globalThis.out={PLUG_TEMPLATE,PLUG_EXAMPLES,PLUG_DTS};', ctx);
  return ctx.out;
}

function typecheck(files) {
  const dir = mkdtempSync(join(tmpdir(), 'replimat-types-'));
  copyFileSync(new URL('plugin-api/replimat.d.ts', src), join(dir, 'replimat.d.ts'));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  try {
    execFileSync(process.execPath, [tsc, '--noEmit', '--allowJs', '--checkJs', '--strict', 'false',   // what // @ts-check does by default
      '--target', 'es2022', '--module', 'es2022', '--moduleResolution', 'bundler', ...Object.keys(files)], { cwd: dir, encoding: 'utf8' });
    return '';
  } catch (e) { return String(e.stdout || e.message); }
}

const { PLUG_TEMPLATE, PLUG_EXAMPLES, PLUG_DTS } = pluginContent();

test('the app serves the same replimat.d.ts that is checked here', () => {
  expect(PLUG_DTS).toBe(readFileSync(new URL('plugin-api/replimat.d.ts', src), 'utf8'));
});

test('the starter template (my-part.js) type-checks cleanly', () => {
  const t = PLUG_TEMPLATE();
  expect(t.startsWith('// @ts-check\n')).toBe(true);
  expect(t).toContain("/** @type {import('./replimat').Plugin} */\nexport default {");
  expect(t).toContain("id: 'me.my-part'");
  expect(typecheck({ 'my-part.js': t })).toBe('');
});

test('every built-in plugin type-checks against the published typings', () => {
  const files = {};
  PLUG_EXAMPLES.forEach((s, i) => {
    files[`p${i}.js`] = "// @ts-check\n" + s.replace(/^export default \{/m, "/** @type {import('./replimat').Plugin} */\nexport default {");
  });
  expect(typecheck(files)).toBe('');
});
