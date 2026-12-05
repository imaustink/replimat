/* Cam — eccentric, snail (drop) or heart (uniform rise and fall). */
export default {
  id: 'replimat.cam', name: 'Cam', version: '1.0.0', author: 'Replimat', category: 'Motion',
  description: 'Eccentric, snail-drop or heart cam on a hub with a D-flat bore and set-screw hole.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3c5 0 8.5 3.5 8.5 8.5S16 21 11 21s-7.5-4-7.5-8.5S7 3 12 3z"/><circle cx="11" cy="12" r="2"/></svg>',
  params: {
    type: ['eccentric', 'snail', 'heart'],
    base: { default: 30, label: 'Base Ø' },
    rise: 6, thick: 8,
    bore: { default: 5, label: 'Bore Ø' },
    flat: { default: 0.5, label: 'Flat depth', icon: 'kdepth', step: 0.1 },
    hub: true,
    fit: 'fit'
  },
  guard(p) { p.base = Math.max(p.base, p.bore + 6); return p; },
  summary: p => p.type + ' · base Ø' + p.base + ' · rise ' + p.rise,
  build(p, kit) {
    const R = p.base / 2, e = p.rise / 2, Rc = R + e;
    const r = { eccentric: t => e * Math.cos(t) + Math.sqrt(Rc * Rc - e * e * Math.sin(t) ** 2),
                snail: t => R + p.rise * t / (2 * Math.PI),
                heart: t => R + p.rise * (t < Math.PI ? t / Math.PI : 2 - t / Math.PI) }[p.type];
    const parts = [kit.extrude(kit.polar(r, { segments: 360 }), { height: p.thick })];
    const hubH = p.hub ? 6 : 0;
    if (hubH) parts.push(kit.cylinder({ d: p.bore + 10, h: hubH, z: p.thick - 0.01 }));
    const H = p.thick + hubH, rb = p.bore / 2 + p.fit;
    let bore = kit.cylinder({ d: 2 * rb, h: H + 2, z: -1 });
    if (p.flat > 0) bore = bore.intersect(kit.box(rb + 1 + p.bore / 2 - p.flat + p.fit, 2 * rb + 2, H + 4).translate(-rb - 1, -rb - 1, -2));
    const cut = [bore];
    if (hubH) cut.push(kit.cylinder({ d: 2.5, h: p.bore / 2 + 6 }).rotateY(90).translate(0, 0, p.thick + hubH / 2));
    return { cam: kit.union(parts).subtract(cut) };
  }
};
