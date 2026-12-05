/* Fit test — find the clearance your printer needs. */
export default {
  id: 'replimat.fit-test', name: 'Fit test', version: '1.0.0', author: 'Replimat', category: 'Calibration',
  description: 'Holes with growing gaps and a peg to try in each. The tightest one that slides is your printer fit.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="8" width="19" height="8" rx="1.5"/><circle cx="7" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.9"/><circle cx="17" cy="12" r="2.3"/></svg>',
  params: {
    peg: { default: 8, label: 'Peg Ø' },
    from: { default: 0.05, label: 'Smallest gap', icon: 'clear', step: 0.05 },
    to: { default: 0.4, label: 'Largest gap', icon: 'clear', step: 0.05 },
    step: { default: 0.05, label: 'Gap step', icon: 'clear', min: 0.01, step: 0.01 },
    thick: { default: 4, label: 'Plate thickness' }
  },
  dims: { from: false, to: false, step: false },
  guard(p) {
    p.step = Math.max(0.01, p.step); p.to = Math.max(p.to, p.from);
    if ((p.to - p.from) / p.step > 11) p.to = +(p.from + 11 * p.step).toFixed(3);
    return p;
  },
  summary: p => 'gaps ' + p.from + '–' + p.to + ' mm · then set Printer fit',
  build(p, kit) {
    const gaps = [];
    for (let g = p.from; g <= p.to + 1e-6; g += p.step) gaps.push(+g.toFixed(3));
    const pitch = p.peg + 2 * p.to + 6, L = gaps.length * pitch + 4, W = p.peg + 16;
    const cut = [];
    gaps.forEach((g, i) => {
      const x = -L / 2 + 2 + pitch * (i + 0.5);
      cut.push(kit.cylinder({ d: p.peg + 2 * g, h: p.thick + 2, z: -1 }).translate(x, 2.5, 0));
      cut.push(kit.text(String(g).replace(/^0\./, '.'), { size: 3, height: 1, z: p.thick - 0.6 }).translate(x, -W / 2 + 3.4, 0));
    });
    const plate = kit.extrude(kit.rect(L, W, { radius: 3 }), { height: p.thick }).subtract(cut);
    const peg = kit.union(kit.cylinder({ d: p.peg + 6, h: 2 }), kit.cylinder({ d: p.peg, h: p.thick + 6, z: 2 }));
    return { fit_plate: plate, fit_peg: peg };
  }
};
