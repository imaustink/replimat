/* GT2 pulley — toothed or smooth idler, with flanges and a set-screw hub. */
export default {
  id: 'replimat.gt2-pulley', name: 'GT2 pulley', version: '1.0.0', author: 'Replimat', category: 'Motion',
  description: 'GT2 timing pulley or smooth idler with flanges, a D-flat bore and an M3 set screw with a nut trap.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5" stroke-dasharray="2 1.4"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
  params: {
    type: ['toothed', 'idler'],
    teeth: { default: 20, min: 10, max: 80, when: p => p.type === 'toothed' },
    od: { default: 18, label: 'Idler Ø', when: p => p.type === 'idler' },
    belt: { default: '6', options: [{ value: '6', label: '6 mm belt' }, { value: '9', label: '9 mm belt' }], label: 'Belt' },
    bore: { default: 5, label: 'Bore Ø' },
    flat: { default: true, label: 'D-flat bore' },
    flanges: true,
    hubH: { default: 7, label: 'Hub height', min: 0 },
    fit: 'fit'
  },
  guard(p) { p.teeth = Math.round(p.teeth); return p; },
  summary: p => p.type === 'toothed' ? p.teeth + 'T GT2 · pitch Ø' + (p.teeth * 2 / Math.PI).toFixed(2) + ' · bore ' + p.bore : 'idler Ø' + p.od + ' · bore ' + p.bore,
  build(p, kit) {
    const tw = +p.belt + 1, fl = p.flanges ? 1.5 : 0;
    let OD, ring;
    if (p.type === 'toothed') {
      const n = p.teeth; OD = n * 2 / Math.PI - 0.508;
      const R = OD / 2, w = 0.6, dep = 0.76;
      ring = kit.extrude(kit.polar(t => {
        const a = ((t / (2 * Math.PI)) * n) % 1, s = Math.abs(a - 0.5) * 2 * Math.PI * R / n;
        return s < w ? R - dep * Math.sqrt(1 - (s / w) * (s / w)) : R;
      }, { segments: n * 24 }), { height: tw, z: fl });
    } else { OD = p.od; ring = kit.cylinder({ d: OD, h: tw, z: fl }); }
    const parts = [ring], z0 = 2 * fl + tw;
    if (p.flanges) parts.push(kit.cylinder({ d: OD + 3, d2: OD, h: fl }), kit.cylinder({ d: OD, d2: OD + 3, h: fl, z: fl + tw }));
    const hubD = Math.min(OD + 3, Math.max(p.bore + 10, 12));
    if (p.hubH > 0) parts.push(kit.cylinder({ d: hubD, h: p.hubH, z: z0 - 0.01 }));
    const H = z0 + p.hubH, r = p.bore / 2 + p.fit, cut = [];
    let bore = kit.cylinder({ d: 2 * r, h: H + 2, z: -1 });
    if (p.flat) bore = bore.intersect(kit.box(2 * r + 1 + (p.bore / 2 - 0.5 + p.fit), 2 * r + 2, H + 4).translate(-r - 1, -r - 1, -2));
    cut.push(bore);
    if (p.hubH >= 6 && hubD / 2 - p.bore / 2 >= 4.5) {
      const zc = z0 + p.hubH / 2, nx = (p.bore / 2 + hubD / 2) / 2, nt = 2.4 + 2 * p.fit, na = 5.5 + 2 * p.fit;
      cut.push(kit.cylinder({ d: 3 + 2 * p.fit, h: hubD / 2 + 1 }).rotateY(90).translate(0, 0, zc));
      cut.push(kit.box(nt, na, H - zc + na / 2 + 1).translate(nx - nt / 2, -na / 2, zc - na / 2));
    }
    return { pulley: kit.union(parts).subtract(cut) };
  }
};
