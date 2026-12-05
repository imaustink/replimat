/* src/geo-core.js: the fastener, gear and 2D-outline geometry, run in Node exactly as the page runs it.
 * The core promise: every builder returns a closed, consistently wound solid of the right size. */
import { test, expect } from '@playwright/test';
import { loadGeo, metric } from '../helpers/geo.mjs';
import { meshStats, summary, parseStl } from '../helpers/mesh.mjs';

const G = loadGeo();
const SIZES = Object.keys(G.PRESETS);
const near = (a, b, tol) => expect(Math.abs(a - b), `${a} ≈ ${b} (±${tol})`).toBeLessThanOrEqual(tol);

function expectSolid(mb, label = '') {
  const s = meshStats(mb.p, 1e-5);
  expect(s.triangles, label + ' has triangles').toBeGreaterThan(0);
  expect(s.nonFinite, label + ' has NaN/Infinity coordinates').toBe(0);
  expect(s.openEdges, label + ' is not closed').toBe(0);
  expect(s.volume, label + ' is inside out').toBeGreaterThan(0);
  return s;
}

/* builder inputs as the app makes them for a size (see partParams / ISO defaults in src/app) */
const P = {
  washer: size => { const p = G.PRESETS[size]; return { wo: p.wo, wi: p.wi, wt: p.wt }; },
  nut: (size, x = {}) => { const p = G.PRESETS[size]; return metric(G, size, { nutTh: p.nt, nutAF: p.af, nutBody: 'hex', ...x }); },
  rod: (size, x = {}) => metric(G, size, { len: 20, tipCh: 'none', ...x }),
  bolt: (size, x = {}) => { const p = G.PRESETS[size];
    return metric(G, size, { len: 20, headStyle: 'hex', headH: p.hb, headAF: p.af, headDia: p.af * 1.08, headCh: 'none', headChSize: 0.5,
      tipCh: 'none', tipChSize: 0.5, knurl: 'none', knurlDepth: 0.3, knurlLines: 24, knurlAngle: 45, ...x }); },
  shcs: (size, x = {}) => { const p = G.PRESETS[size];
    return metric(G, size, { len: 20, shd: p.shd, shh: p.shh, saf: p.saf, sd: p.shh * 0.6, tipCh: 'none', tipChSize: 0.5, ...x }); },
  gear: (x = {}) => ({ teeth: 20, mod: 1.5, pa: 20, bl: 0.1, bore: 'round', boreD: 5, type: 'spur', hand: 1, helix: 20, th: 6,
    hub: 'none', hubD: 12, hubH: 5, ss: 'none', ssD: 3, ...x }),
};

test.describe('ISO reference table', () => {
  test('lists M2 to M12 with the ISO coarse pitches', () => {
    expect(SIZES).toEqual(['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12']);
    const coarse = { M2: 0.4, 'M2.5': 0.45, M3: 0.5, M4: 0.7, M5: 0.8, M6: 1, M8: 1.25, M10: 1.5, M12: 1.75 };
    for (const s of SIZES) expect(G.PRESETS[s].p, s).toBe(coarse[s]);
  });

  test('every size is self-consistent: hex wider than the thread, washer hole clears it', () => {
    for (const s of SIZES) {
      const p = G.PRESETS[s];
      expect(p.d, s).toBe(+s.slice(1));
      expect(p.af, s + ' across-flats').toBeGreaterThan(p.d);
      expect(p.wi, s + ' washer hole').toBeGreaterThan(p.d);
      expect(p.wo, s + ' washer outside').toBeGreaterThan(p.wi);
      expect(p.shd, s + ' cap-screw head').toBeGreaterThan(p.d);
      expect(p.saf, s + ' socket').toBeLessThan(p.shd);
      for (const v of Object.values(p)) expect(v, s).toBeGreaterThan(0);
    }
  });

  test('sizes grow monotonically', () => {
    for (let i = 1; i < SIZES.length; i++)
      for (const k of ['d', 'p', 'af', 'wo', 'wi', 'shd'])
        expect(G.PRESETS[SIZES[i]][k], `${SIZES[i]}.${k}`).toBeGreaterThanOrEqual(G.PRESETS[SIZES[i - 1]][k]);
  });
});

test.describe('thread profile', () => {
  test('ISO depth is 5/8 of the fundamental triangle height', () => {
    for (const P of [0.4, 1, 1.75]) near(G.isoDepth(P), (5 / 8) * P * Math.sqrt(3) / 2, 1e-12);
  });

  test('ISO 30° flanks give the 5/16 · 1/8 · 1/4 split across one pitch', () => {
    const f = G.threadFlanks(1, G.isoDepth(1), 30);
    near(f.a, 5 / 16, 1e-9); near(f.c, 1 / 8, 1e-9);
    near(1 - 2 * f.a - f.c, 1 / 4, 1e-9);
  });

  test('flank width is clamped so a pitch always has some flat', () => {
    expect(G.threadFlanks(1, 10, 60).a).toBe(0.475);
    expect(G.threadFlanks(1, 0, 30).a).toBe(0.01);
  });

  test('profile rises 0→1, holds the crest, falls back and stays in [0, 1]', () => {
    const f = G.threadFlanks(1, G.isoDepth(1), 30);
    expect(G.profile(0, f)).toBe(0);
    expect(G.profile(f.a + f.c / 2, f)).toBe(1);
    expect(G.profile(0.99, f)).toBe(0);
    for (let p = 0; p < 1; p += 0.01) { const v = G.profile(p, f); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });

  test('hexR is the across-flats radius on a flat and the corner radius between', () => {
    near(G.hexR(0, 10), 5, 1e-12);
    near(G.hexR(Math.PI / 6, 10), 5 / Math.cos(Math.PI / 6), 1e-12);
    near(G.hexR(Math.PI / 3, 10), 5, 1e-12);
  });

  test('chamfer sets need a face and an edge to be active', () => {
    expect(G.chSet('top,inner')).toEqual({ top: true, bottom: false, outer: false, inner: true });
    expect(G.chActive('top,inner')).toBeTruthy();
    expect(G.chActive('top,bottom')).toBeFalsy();
    expect(G.chActive('')).toBeFalsy();
  });
});

test.describe('fastener solids', () => {
  for (const size of SIZES) {
    test(`${size}: washer, nut, rod, bolt and cap screw are closed solids of the right size`, () => {
      const p = G.PRESETS[size];

      const w = expectSolid(G.BUILDERS.washer(P.washer(size)), 'washer');
      near(w.size[0], p.wo, 1e-6); near(w.size[2], p.wt, 1e-9);
      near(w.volume, Math.PI * ((p.wo / 2) ** 2 - (p.wi / 2) ** 2) * p.wt, w.volume * 0.005);

      const n = expectSolid(G.BUILDERS.hexnut(P.nut(size)), 'nut');
      near(n.size[2], p.nt, 1e-9);
      near(n.size[0], p.af, 1e-6);                                     // flats face ±x
      near(n.size[1], p.af / Math.cos(Math.PI / 6), 1e-6);            // corners at ±y
      const hex = (Math.sqrt(3) / 2) * p.af ** 2 * p.nt;
      expect(n.volume).toBeLessThan(hex - Math.PI * (p.d / 2 - G.isoDepth(p.p)) ** 2 * p.nt);
      expect(n.volume).toBeGreaterThan(hex - Math.PI * (p.d / 2 + 0.2) ** 2 * p.nt);

      const r = expectSolid(G.BUILDERS.rod(P.rod(size)), 'rod');
      near(r.size[2], 20, 1e-9); near(r.size[0], p.d, 0.01);
      const minor = p.d / 2 - G.isoDepth(p.p);
      expect(r.volume).toBeGreaterThan(Math.PI * minor ** 2 * 20);
      expect(r.volume).toBeLessThan(Math.PI * (p.d / 2) ** 2 * 20);

      const b = expectSolid(G.BUILDERS.hexbolt(P.bolt(size)), 'bolt');
      near(b.size[2], p.hb + 20 - 0.01, 1e-6);
      expect(b.volume).toBeGreaterThan(r.volume);

      const c = expectSolid(G.BUILDERS.shcs(P.shcs(size)), 'cap screw');
      near(c.size[2], 20 + p.shh, 1e-6); near(c.size[0], p.shd, 0.01);
    });
  }

  test('left-hand threads mirror right-hand ones: same size and volume', () => {
    for (const k of ['rod', 'nut']) {
      const B = k === 'rod' ? G.BUILDERS.rod : G.BUILDERS.hexnut;
      const r = meshStats(B(P[k]('M6', { hand: 'r' })).p), l = meshStats(B(P[k]('M6', { hand: 'l' })).p);
      expect(l.openEdges).toBe(0);
      near(l.volume, r.volume, r.volume * 1e-3);                      // sampled from the other side
      l.size.forEach((v, i) => near(v, r.size[i], 1e-3));
    }
  });

  test('nut clearance opens the bore: more clearance, less material', () => {
    const vols = [0, 0.2, 0.4].map(clr => expectSolid(G.BUILDERS.hexnut(P.nut('M6', { clr }))).volume);
    expect(vols[0]).toBeGreaterThan(vols[1]); expect(vols[1]).toBeGreaterThan(vols[2]);
  });

  test('an explicit thread depth and flank angle still give closed threads', () => {
    for (const [depth, angle] of [[0.3, 30], [0.5, 45], [0.2, 15], [0.6, 45]]) {
      expectSolid(G.BUILDERS.rod(P.rod('M6', { depth, angle })), `rod ${depth}/${angle}°`);
      expectSolid(G.BUILDERS.hexnut(P.nut('M6', { depth, angle })), `nut ${depth}/${angle}°`);
    }
  });

  test('a domed head faces outward, with or without a collar (regression: it was wound inside out)', () => {
    for (const headH of [4, 0.3]) {
      const s = expectSolid(G.BUILDERS.hexbolt(P.bolt('M6', { headStyle: 'dome', headDia: 10.8, headH })), 'dome ' + headH);
      expect(s.volume).toBeGreaterThan(meshStats(G.BUILDERS.rod(P.rod('M6')).p).volume);
    }
  });

  /* one test per head style × knurl, so the 96 combinations spread over the workers */
  for (const headStyle of ['hex', 'dome', 'cyl', 'csk'])
    for (const knurl of ['none', 'straight', 'diamond'])
      test(`every chamfer combination is closed: ${headStyle} head, ${knurl} knurl`, { tag: '@sweep' }, () => {
        for (const headCh of ['none', 'top', 'bottom', 'both'])
          for (const tipCh of ['none', 'both'])
            expectSolid(G.BUILDERS.hexbolt(P.bolt('M5', { headStyle, knurl, headCh, tipCh })), `${headStyle}/${knurl}/${headCh}/${tipCh}`);
      });

  test('every nut body, knurl and chamfer combination is closed', { tag: '@sweep' }, () => {
    const chamfers = ['', 'top,outer', 'bottom,inner', 'top,bottom,outer', 'top,bottom,outer,inner'];
    for (const nutBody of ['hex', 'round'])
      for (const nutKnurl of ['none', 'straight', 'diamond'])
        for (const nutCh of chamfers)
          expectSolid(G.BUILDERS.hexnut(P.nut('M8', { nutBody, nutKnurl, nutKnurlLines: 30, nutCh, nutChSize: 0.5 })), `${nutBody}/${nutKnurl}/${nutCh}`);
  });

  test('rod tip chamfers keep the length and stay closed', () => {
    for (const tipCh of ['none', 'top', 'both']) {
      const s = expectSolid(G.BUILDERS.rod(P.rod('M8', { tipCh, tipChSize: 0.8 })), tipCh);
      near(s.size[2], 20, 1e-9);
    }
  });
});

test.describe('preview resolution', () => {
  test('applyRes steps detail up from draft to max, and every level stays closed', () => {
    const tiers = ['draft', 'std', 'high', 'ultra', 'max'];
    const counts = tiers.map(t => { G.applyRes(t); return expectSolid(G.BUILDERS.hexnut(P.nut('M4')), t).triangles; });
    G.applyRes('std');
    for (let i = 1; i < counts.length; i++) expect(counts[i], tiers[i]).toBeGreaterThan(counts[i - 1]);
  });

  test('segment counts are multiples of 12, so hex corners land on vertices', () => {
    for (const t of ['draft', 'std', 'high', 'ultra', 'max']) { G.applyRes(t); expect(G.res().SEG % 12, t).toBe(0); }
    G.applyRes('std');
    expect(G.res()).toEqual({ SEG: 120, ROWS_PER_PITCH: 22, DOME_BANDS: 28 });
  });
});

test.describe('gears', () => {
  test('the outline has one tip per tooth, between the root and outside circles', () => {
    for (const z of [8, 13, 20, 47]) {
      const m = 2, o = G.gearOutline(z, m, 20, 0);
      const r = o.map(([x, y]) => Math.hypot(x, y)), rMax = Math.max(...r), rMin = Math.min(...r);
      near(rMax, m * z / 2 + m, 0.05);                                // addendum = module
      expect(rMin).toBeLessThan(m * z / 2 - m);                       // dedendum is deeper than the addendum
      let tips = 0;
      for (let i = 0; i < r.length; i++) if (r[i] > rMax - 1e-6 && r[(i + r.length - 1) % r.length] <= rMax - 1e-6) tips++;
      expect(tips, `${z} teeth`).toBe(z);
      expect(G.polyArea(o), 'outline is counter-clockwise').toBeGreaterThan(0);
    }
  });

  test('backlash thins the teeth', () => {
    expect(G.polyArea(G.gearOutline(20, 1, 20, 0.2))).toBeLessThan(G.polyArea(G.gearOutline(20, 1, 20, 0)));
  });

  test('spur, helical and herringbone gears are closed with the right thickness', () => {
    for (const type of ['spur', 'helical', 'herring'])
      for (const hand of [1, -1]) {
        const s = expectSolid(G.buildGear(P.gear({ type, hand })), `${type} ${hand}`);
        near(s.size[2], 6, 1e-9);
        near(s.size[0], 1.5 * 20 + 2 * 1.5, 0.1);
      }
  });

  test('twisting a gear does not change its volume', () => {
    const spur = meshStats(G.buildGear(P.gear()).p).volume;
    for (const type of ['helical', 'herring']) near(meshStats(G.buildGear(P.gear({ type })).p).volume, spur, spur * 0.002);
  });

  test('every bore shape is closed, and the bore removes its own area', () => {
    const area = { round: Math.PI * 2.5 ** 2 };
    const solid = meshStats(G.buildGear(P.gear({ boreD: 0.001 })).p).volume;
    for (const bore of ['round', 'd', 'hex', 'key']) {
      const s = expectSolid(G.buildGear(P.gear({ bore })), bore);
      const holeArea = Math.abs(G.polyArea(G.borePoly(bore, 5, 40)));
      near(s.volume, solid - holeArea * 6, solid * 0.002);
      if (area[bore]) near(holeArea, area[bore], area[bore] * 0.01);
      expect(G.boreMaxR(bore, 5)).toBeGreaterThanOrEqual(2.5);
    }
  });

  test('a hub with and without a set-screw hole stays closed and adds its height', () => {
    for (const ss of ['none', 'hole']) {
      const s = expectSolid(G.buildGear(P.gear({ hub: 'hub', ss })), 'hub ' + ss);
      near(s.size[2], 6 + 5, 1e-6);
    }
  });
});

test.describe('2D outlines', () => {
  test('areas of the basic shapes', () => {
    near(G.polyArea(G.rectPoly(0, 0, 4, 3)), 12, 1e-12);
    near(G.polyArea(G.circlePoly(0, 0, 5, 720)), Math.PI * 25, 0.01);
    near(G.polyArea(G.rrPoly(5, 3, 1, 32)), 10 * 6 - (4 - Math.PI), 0.01);
    near(G.polyArea(G.slotPoly(0, 0, 4, 10, 64)), 4 * 6 + Math.PI * 4, 0.02);
    expect(G.bbox2(G.rectPoly(1, 2, 4, 6))).toEqual([-1, -1, 3, 5]);
  });

  test('clipHalf keeps the side nx·x + ny·y ≤ c', () => {
    const half = G.clipHalf(G.rectPoly(0, 0, 4, 4), 1, 0, 0);
    near(G.polyArea(half), 8, 1e-9);
    for (const [x] of half) expect(x).toBeLessThanOrEqual(1e-9);
  });

  test('cleanLoop drops repeated and collinear points', () => {
    const loop = [[0, 0], [1, 0], [2, 0], [2, 0], [2, 2], [0, 2], [0, 1]];
    const c = G.cleanLoop(loop);
    expect(c.length).toBe(4);
    near(G.polyArea(c), 4, 1e-12);
  });

  test('chainSegs joins touching segments into polylines', () => {
    const lines = G.chainSegs([[0, 0, 1, 0], [1, 0, 1, 1], [5, 5, 6, 6], [1, 1, 0, 1]]);
    expect(lines.length).toBe(2);
    expect(lines.map(l => l.length).sort()).toEqual([2, 4]);
  });

  test('extrude makes a closed prism with holes; its volume is area × height', () => {
    const mb = new G.MB();
    G.extrude(mb, G.rectPoly(0, 0, 10, 10), [G.circlePoly(0, 0, 2, 64).reverse()], [0, 3]);
    const s = expectSolid(mb, 'extrusion');
    near(s.volume, (100 - Math.abs(G.polyArea(G.circlePoly(0, 0, 2, 64)))) * 3, 1e-6);
  });
});

test.describe('STL writer', () => {
  test('writes a valid binary STL that reads back to the same triangles', () => {
    const mb = G.BUILDERS.washer(P.washer('M3'));
    const buf = G.stlBuffer(mb.p), stl = parseStl(new Uint8Array(buf));
    expect(buf.byteLength).toBe(84 + 50 * (mb.p.length / 9));
    expect(stl.count).toBe(mb.p.length / 9);
    for (let i = 0; i < mb.p.length; i++) near(stl.pos[i], mb.p[i], 1e-5);
    expect(meshStats(stl.pos).openEdges).toBe(0);
  });

  test('normals are unit length and follow the winding (outward)', () => {
    const mb = new G.MB();
    G.extrude(mb, G.rectPoly(0, 0, 2, 2), [], [0, 1]);
    const stl = parseStl(new Uint8Array(G.stlBuffer(mb.p)));
    for (let t = 0; t < stl.count; t++) {
      const n = stl.normals.slice(t * 3, t * 3 + 3), c = [0, 1, 2].map(j => (stl.pos[t * 9 + j] + stl.pos[t * 9 + 3 + j] + stl.pos[t * 9 + 6 + j]) / 3);
      near(Math.hypot(...n), 1, 1e-6);
      expect(n[0] * c[0] + n[1] * c[1] + n[2] * (c[2] - 0.5), 'normal points away from the centre').toBeGreaterThan(0);
    }
  });

  test('an empty mesh is a valid empty STL', () => {
    const stl = parseStl(new Uint8Array(G.stlBuffer([])));
    expect(stl.count).toBe(0);
  });
});

test.describe('golden geometry', () => {
  /* Triangle counts, volumes and sizes of standard parts. A change here means the geometry changed:
   * if that was intended, run `npm run test:update` and commit the new snapshot. */
  test('standard M6 parts', () => {
    const golden = {
      washer: summary(G.BUILDERS.washer(P.washer('M6')).p),
      nut: summary(G.BUILDERS.hexnut(P.nut('M6')).p),
      rod: summary(G.BUILDERS.rod(P.rod('M6')).p),
      bolt: summary(G.BUILDERS.hexbolt(P.bolt('M6')).p),
      capScrew: summary(G.BUILDERS.shcs(P.shcs('M6')).p),
      spurGear: summary(G.buildGear(P.gear()).p),
      helicalGear: summary(G.buildGear(P.gear({ type: 'helical' })).p),
      herringboneGear: summary(G.buildGear(P.gear({ type: 'herring', hub: 'hub', ss: 'hole', bore: 'd' })).p),
    };
    expect(JSON.stringify(golden, null, 1)).toMatchSnapshot('m6-parts.json');
  });
});
