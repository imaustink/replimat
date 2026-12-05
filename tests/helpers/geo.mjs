/* Loads src/geo-core.js (and the Three.js it uses for triangulation) into a fresh VM context, the
 * way the page and the plugin worker do, and hands back its top-level functions. Each call gets its
 * own context, so resolution changes (applyRes) don't leak between tests. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
const three = readFileSync(new URL('vendor/three.min.js', root), 'utf8');
const core = readFileSync(new URL('src/geo-core.js', root), 'utf8');
const NAMES = ['PRESETS', 'BUILDERS', 'applyRes', 'isoDepth', 'threadFlanks', 'profile', 'hexR', 'chSet', 'chActive', 'MB',
  'stlBuffer', 'polyArea', 'bbox2', 'circlePoly', 'rectPoly', 'rrPoly', 'slotPoly', 'clipHalf', 'cleanLoop', 'extrude',
  'gearOutline', 'borePoly', 'boreMaxR', 'buildGear', 'chainSegs', 'clampv'];

export function loadGeo() {
  const ctx = { console }; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(three, ctx, { filename: 'three.min.js' });
  vm.runInContext(core + `\n;globalThis.__geo={${NAMES.join(',')}, res:()=>({SEG,ROWS_PER_PITCH,DOME_BANDS})};`, ctx, { filename: 'geo-core.js' });
  return ctx.__geo;
}

/* builder inputs for a standard metric size, shaped like the app's own (see partParams in src/app/) */
export function metric(G, size, extra = {}) {
  const p = G.PRESETS[size];
  return { dia: p.d, pitch: p.p, depth: 0, angle: 30, hand: 'r', clr: 0.2, ...extra };
}
