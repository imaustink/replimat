/* L bracket — a corner bracket with screw holes, countersinks and ribs. */
export default {
  id: 'replimat.l-bracket', name: 'L bracket', version: '1.0.0', author: 'Replimat', category: 'Brackets & mounts',
  description: 'Right-angle bracket with countersunk screw holes and optional side ribs. Prints on its side for strength.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 3v17h17v-4H8V3z"/><circle cx="6" cy="8" r="1"/><circle cx="15" cy="18" r="1"/></svg>',
  params: {
    legA: { default: 40, label: 'Leg A' }, legB: { default: 40, label: 'Leg B' },
    width: 20, thick: 4,
    holes: { default: 2, min: 0, max: 6, label: 'Holes per leg' },
    holeD: { default: 4.5, label: 'Hole Ø', when: p => p.holes > 0 },
    countersink: { default: true, when: p => p.holes > 0 },
    ribs: true
  },
  guard(p) { p.holes = Math.round(p.holes); return p; },
  summary: p => p.legA + ' × ' + p.legB + ' × ' + p.width + (p.holes ? ' · ' + 2 * p.holes + ' holes' : ''),
  build(p, kit) {
    const t = p.thick, W = p.width, box = (xa, xb, ya, yb, za, zb) => kit.box(xb - xa, yb - ya, zb - za).translate(xa, ya, za);
    const parts = [box(0, p.legA, 0, t, 0, W), box(0, t, 0, p.legB, 0, W)];
    if (p.ribs && W >= 12) { const m = Math.min(p.legA, p.legB) * 0.7, tri = [[t - 0.01, t - 0.01], [m, t - 0.01], [t - 0.01, m]];
      parts.push(kit.extrude(tri, { height: 2.4 }), kit.extrude(tri, { height: 2.4, z: W - 2.4 })); }
    const cut = [], hd = p.holeD;
    for (let i = 0; i < p.holes; i++) {
      const a = t + 3 + (p.legA - t - 3) * (i + 0.5) / p.holes, b = t + 3 + (p.legB - t - 3) * (i + 0.5) / p.holes;
      cut.push(kit.cylinder({ d: hd, h: t + 2, z: -1 }).rotateX(-90).translate(a, 0, W / 2));
      cut.push(kit.cylinder({ d: hd, h: t + 2, z: -1 }).rotateY(90).translate(0, b, W / 2));
      if (p.countersink) {
        cut.push(kit.cylinder({ d: hd, d2: 2 * hd + 0.2, h: hd / 2 + 0.1 }).rotateX(-90).translate(a, t - hd / 2, W / 2));
        cut.push(kit.cylinder({ d: hd, d2: 2 * hd + 0.2, h: hd / 2 + 0.1 }).rotateY(90).translate(t - hd / 2, b, W / 2));
      }
    }
    return { bracket: kit.union(parts).subtract(cut) };
  }
};
