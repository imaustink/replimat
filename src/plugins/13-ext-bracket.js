/* Extrusion corner bracket — 90° bracket for 2020 / 3030 / 4040 aluminium extrusion. */
export default {
  id: 'replimat.ext-bracket', name: 'Extrusion corner bracket', version: '1.0.0', author: 'Replimat', category: 'Aluminium extrusion',
  description: '90° corner bracket with side ribs and keys that drop into the slot to keep the frame square.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 3v17h17v-4H8V3z"/><path d="M8 16l7-7"/></svg>',
  params: {
    series: ['2020', '3030', '4040'],
    leg: { default: 25, label: 'Leg length' },
    thick: 4,
    ribs: { default: true, label: 'Side ribs' },
    key: { default: true, label: 'Slot keys', help: 'Tongues that sit in the slot and keep the bracket square' },
    fit: 'fit'
  },
  summary: p => p.series + ' · ' + p.leg + ' mm legs',
  build(p, kit) {
    const E = { '2020': { s: 20, slot: 6.2, lip: 1.8, bolt: 5.3 }, '3030': { s: 30, slot: 8.2, lip: 2.2, bolt: 6.4 }, '4040': { s: 40, slot: 8.2, lip: 4.3, bolt: 8.4 } }[p.series];
    const w = E.s, t = p.thick, L = Math.max(p.leg, t + E.bolt + 8), box = (xa, xb, ya, yb, za, zb) => kit.box(xb - xa, yb - ya, zb - za).translate(xa, ya, za);
    const parts = [box(0, L, 0, t, 0, w), box(0, t, 0, L, 0, w)];
    if (p.ribs) { const tri = [[t - 0.01, t - 0.01], [L - 1, t - 0.01], [t - 0.01, L - 1]]; parts.push(kit.extrude(tri, { height: 2.4 }), kit.extrude(tri, { height: 2.4, z: w - 2.4 })); }
    if (p.key) { const kw = E.slot - 2 * p.fit, kh = Math.min(1.5, E.lip), z0 = (w - kw) / 2;
      parts.push(box(t + 1, L - 1, -kh, 0.01, z0, z0 + kw), box(-kh, 0.01, t + 1, L - 1, z0, z0 + kw)); }
    const c = t + (L - t) / 2;
    return { bracket: kit.union(parts).subtract(
      kit.cylinder({ d: E.bolt, h: t + 4, z: -2 }).rotateX(-90).translate(c, 0, w / 2),
      kit.cylinder({ d: E.bolt, h: t + 4, z: -2 }).rotateY(90).translate(0, c, w / 2)) };
  }
};
