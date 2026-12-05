/* Shaft knob — for potentiometers, encoders and other D or round shafts. */
export default {
  id: 'replimat.shaft-knob', name: 'Shaft knob', version: '1.0.0', author: 'Replimat', category: 'Knobs & handles',
  description: 'Knob for a D-shaft or round shaft (pots, encoders) with ribs or knurling, a skirt and a pointer line.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 19h16"/><path d="M6 19v-9a6 6 0 0 1 12 0v9"/><path d="M12 4v5"/></svg>',
  params: {
    shaftD: { default: 6, label: 'Shaft Ø' },
    flat: { default: 1.5, label: 'Flat depth', icon: 'kdepth', step: 0.1, help: 'How much the D-flat cuts off the shaft. 0 = round shaft (adds a set-screw hole).' },
    d: 20, h: 14,
    grip: ['ribs', 'knurl', 'smooth'],
    skirt: true, pointer: true,
    fit: 'fit'
  },
  guard(p) { p.d = Math.max(p.d, p.shaftD + 6); p.h = Math.max(p.h, 6); return p; },
  summary: p => 'Ø' + p.d + ' × ' + p.h + ' · ' + (p.flat > 0 ? 'D-shaft ' : 'round ') + p.shaftD,
  build(p, kit) {
    const R = p.d / 2;
    let body;
    if (p.grip === 'ribs') { const n = Math.max(8, Math.round(Math.PI * p.d / 3)); body = kit.extrude(kit.polar(t => R - 0.6 * (0.5 - 0.5 * Math.cos(n * t)), { segments: n * 12 }), { height: p.h }); }
    else if (p.grip === 'knurl') {
      const n = Math.max(12, Math.round(Math.PI * p.d / 2.2)), o = kit.polar(t => R - 0.5 * (0.5 - 0.5 * Math.cos(n * t)), { segments: n * 8 }), tw = p.h / (Math.PI * p.d) * 360;
      body = kit.extrude(o, { height: p.h, twist: tw }).intersect(kit.extrude(o, { height: p.h, twist: -tw }));
    } else body = kit.cylinder({ d: p.d, h: p.h });
    const knob = p.skirt ? kit.union(body, kit.cylinder({ d: p.d + 6, d2: p.d + 2, h: 2 })) : body;
    const r = p.shaftD / 2 + p.fit, depth = p.h - 2, cut = [];
    let bore = kit.cylinder({ d: 2 * r, h: depth + 1, z: -1 });
    if (p.flat > 0) bore = bore.intersect(kit.box(r + 1 + p.shaftD / 2 - p.flat + p.fit, 2 * r + 2, depth + 4).translate(-r - 1, -r - 1, -2));
    else cut.push(kit.cylinder({ d: 2.5, h: R + 3 }).rotateY(90).translate(0, 0, Math.min(depth / 2, 5)));
    cut.push(bore);
    if (p.pointer) cut.push(kit.box(R - 2.3, 1.2, 2).translate(1.5, -0.6, p.h - 0.8));
    return { knob: knob.subtract(cut) };
  }
};
