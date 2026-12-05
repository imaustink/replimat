/* Shaft coupler — joins two shafts, with set screws in captive nuts. */
export default {
  id: 'replimat.coupler', name: 'Shaft coupler', version: '1.0.0', author: 'Replimat', category: 'Motion',
  description: 'Rigid coupler for two shafts (e.g. 5 mm motor to 8 mm leadscrew) with set screws in side-loading nut traps.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M10 3v9M14 12v9M12 12h4M6 7.5h2.5M6 16.5h2.5"/></svg>',
  params: {
    boreA: { default: 5, label: 'Bore A Ø' },
    boreB: { default: 8, label: 'Bore B Ø' },
    length: 25,
    od: { default: 20, label: 'Outer Ø' },
    screw: ['M3', 'M4'],
    fit: 'fit'
  },
  guard(p) { const af = p.screw === 'M4' ? 7 : 5.5; p.od = Math.max(p.od, Math.max(p.boreA, p.boreB) + 2 * (af + 2)); return p; },
  summary: p => p.boreA + ' → ' + p.boreB + ' mm · Ø' + p.od + ' × ' + p.length,
  build(p, kit) {
    const S = p.screw === 'M4' ? { d: 4, af: 7, t: 3.2 } : { d: 3, af: 5.5, t: 2.4 }, f = p.fit, L = p.length, R = p.od / 2;
    const cut = [kit.cylinder({ d: p.boreA + 2 * f, h: L / 2 + 1, z: -1 }), kit.cylinder({ d: p.boreB + 2 * f, h: L / 2 + 1, z: L / 2 })];
    [[L / 4, p.boreA], [3 * L / 4, p.boreB]].forEach(([zc, b]) => {
      const nx = (b / 2 + R) / 2, nt = S.t + 2 * f, na = S.af + 2 * f, nc = na / Math.cos(Math.PI / 6);
      cut.push(kit.cylinder({ d: S.d + 2 * f, h: R + 1 }).rotateY(90).translate(0, 0, zc));   // set screw
      cut.push(kit.box(nt, R + 1 + nc / 2, na).translate(nx - nt / 2, -nc / 2, zc - na / 2)); // nut slides in from the side
    });
    return { coupler: kit.cylinder({ d: p.od, h: L }).subtract(cut) };
  }
};
