/* LED strip channel — a U channel with a slide-in diffuser. */
export default {
  id: 'replimat.led-channel', name: 'LED strip channel', version: '1.0.1', author: 'Replimat', category: 'Electronics',
  description: 'Channel for LED strip with grooves for a slide-in diffuser (print it in clear or white) and screw holes.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 9v8h18V9"/><path d="M5 9h14" stroke-dasharray="2 1.5"/><circle cx="8" cy="14" r="1"/><circle cx="12" cy="14" r="1"/><circle cx="16" cy="14" r="1"/></svg>',
  params: {
    strip: { default: 10, label: 'Strip width' },
    length: 100,
    depth: { default: 6, label: 'Channel depth' },
    wall: { default: 1.2, min: 1.2, step: 0.1, help: 'At least 1.2 mm: the diffuser grooves are 0.8 mm deep' },
    diffuser: true,
    holes: { default: 2, min: 0, max: 10, label: 'Screw holes' },
    fit: 'fit'
  },
  guard(p) { p.holes = Math.round(p.holes); p.depth = Math.max(p.depth, 4); return p; },
  summary: p => p.strip + ' mm strip · ' + p.length + ' long',
  build(p, kit) {
    const a = p.strip / 2 + 0.4, A = a + p.wall, f = p.wall, Ht = f + p.depth, gh = 1.4, gd = 0.8, zg = Ht - 2.2, L = p.length;
    const prof = [[-A, 0], [A, 0], [A, Ht], [a, Ht], [a, zg + gh], [a + gd, zg + gh], [a + gd, zg], [a, zg], [a, f], [-a, f], [-a, zg], [-a - gd, zg], [-a - gd, zg + gh], [-a, zg + gh], [-a, Ht], [-A, Ht]];
    const bar = o => kit.extrude(o, { height: L }).rotateX(90).translate(0, L / 2, 0);
    const cut = [];
    for (let i = 0; i < p.holes; i++) {
      const y = -L / 2 + L * (i + 0.5) / p.holes;
      cut.push(kit.cylinder({ d: 3.2, h: f + 2, z: -1 }).translate(0, y, 0), kit.cylinder({ d: 3.2, d2: 6.6, h: 1.7, z: f - 1.69 }).translate(0, y, 0));
    }
    const out = { channel: bar(prof).subtract(cut) };
    if (p.diffuser) out.diffuser = bar(kit.rect(2 * (a + gd) - 2 * p.fit - 0.2, gh - 2 * p.fit - 0.1, { y: (gh - 2 * p.fit - 0.1) / 2 }));
    return out;
  }
};
