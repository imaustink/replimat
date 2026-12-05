/* DIN rail clip — mounts a board or box on a 35 mm top-hat rail. */
export default {
  id: 'replimat.din-clip', name: 'DIN rail clip', version: '1.0.0', author: 'Replimat', category: 'Electronics',
  description: 'Clip for 35 mm top-hat (TS35) DIN rail: a fixed hook on one side, a springy latch with a pull tab on the other.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 8h20v3H2z"/><path d="M5 11v3h3M19 11v3h-3"/><path d="M6 18h12" stroke-dasharray="2 1.5"/></svg>',
  params: {
    width: 15,
    plate: { default: 46, label: 'Plate length' },
    thick: 3,
    holes: { default: true, label: 'M3 mounting holes' },
    fit: 'fit'
  },
  guard(p) { p.plate = Math.max(p.plate, 46); return p; },
  summary: p => 'TS35 · ' + p.plate + ' × ' + p.width,
  build(p, kit) {
    const t = p.thick, W = p.width, e = 17.5 + p.fit, lip = 1 + p.fit, hd = 1.6, L = p.plate;
    const box = (xa, xb, ya, yb) => kit.box(xb - xa, yb - ya, W).translate(xa, ya, 0);
    const parts = [box(-L / 2, L / 2, 0, t),
      box(-e - 2, -e + 0.01, -(lip + hd), 0.01), box(-e - 2, -17.5 + 1.4, -(lip + hd), -lip)];          // fixed hook
    const latch = [[e, 0.01], [e + 2, 0.01], [e + 2, -(lip + hd)], [17.5 - 0.4, -(lip + hd)], [17.5 - 1.4, -lip - hd + 1], [17.5 - 1.4, -lip], [e, -lip]];
    parts.push(kit.extrude(latch, { height: W }));
    const cut = [kit.box(e - 9, t - 1.4, W + 2).translate(9, 1.4, -1)];                                 // thin the plate so the latch side flexes
    if (p.holes) [-5, 5].forEach(x => cut.push(kit.cylinder({ d: 3.2, h: t + 2, z: -1 }).rotateX(-90).translate(x, 0, W / 2)));
    return { din_clip: kit.union(parts).subtract(cut) };
  }
};
