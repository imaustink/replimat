/* Print-in-place hinge — two leaves and a captive pin, printed as one piece. */
export default {
  id: 'replimat.hinge', name: 'Print-in-place hinge', version: '1.0.0', author: 'Replimat', category: 'Joints & hinges',
  description: 'Two leaves and a captive pin printed as one piece — it moves straight off the bed.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="16" rx="1"/><path d="M10 6.5h4M10 12h4M10 17.5h4" stroke-width="2.4"/></svg>',
  params: {
    length: 40,
    leaf: { default: 15, label: 'Leaf width' },
    thick: { default: 2.4, label: 'Leaf thickness' },
    knuckles: { default: 5, min: 3, max: 15, help: 'Rounded to an odd number so both ends belong to the same leaf' },
    pinD: { default: 3, label: 'Pin Ø' },
    gap: { default: 0.35, icon: 'clear', step: 0.05, help: 'Space around the pin and between knuckles. Print-in-place needs more than a press fit — 0.3–0.4 mm on most printers.' },
    holes: { default: 2, min: 0, max: 6, label: 'Screw holes' },
    holeD: { default: 3.5, label: 'Hole Ø', when: p => p.holes > 0 }
  },
  guard(p) { p.knuckles = Math.round(p.knuckles); if (p.knuckles % 2 === 0) p.knuckles++; p.holes = Math.round(p.holes); return p; },
  summary: p => p.length + ' × ' + (2 * p.leaf) + ' · ' + p.knuckles + ' knuckles · gap ' + p.gap,
  build(p, kit) {
    const g = p.gap, D = Math.max(p.pinD + 2 * g + 2.4, p.thick), R = D / 2, n = p.knuckles, seg = p.length / n, x0 = -p.length / 2;
    const cylX = (d, a, b) => kit.cylinder({ d, h: b - a, z: a }).rotateY(90).translate(0, 0, R);
    const box = (xa, xb, ya, yb, za, zb) => kit.box(xb - xa, yb - ya, zb - za).translate(xa, ya, za);
    const A = [], B = [], clrA = [], clrB = [];
    for (let i = 0; i < n; i++) {
      const a = x0 + i * seg, b = a + seg, mine = i % 2 === 0;
      (mine ? A : B).push(cylX(D, a + (i ? g / 2 : 0), b - (i < n - 1 ? g / 2 : 0)));
      (mine ? clrA : clrB).push(cylX(D + 2 * g, a - g / 2, b + g / 2));
    }
    const holes = side => { const out = [];
      for (let i = 0; i < p.holes; i++) out.push(kit.cylinder({ d: p.holeD, h: p.thick + 2, z: -1 })
        .translate(x0 + p.length * (i + 0.5) / p.holes, side * (R + g + (p.leaf - R - g) / 2), 0));
      return out; };
    const leafA = kit.union(box(x0, -x0, -p.leaf, 0, 0, p.thick), A).subtract(clrB, holes(-1)).union(cylX(p.pinD, x0 + 0.5, -x0 - 0.5));
    const leafB = kit.union(box(x0, -x0, 0, p.leaf, 0, p.thick), B).subtract(clrA, cylX(p.pinD + 2 * g, x0 - 1, -x0 + 1), holes(1));
    return { hinge: kit.union(leafA, leafB) };
  }
};
