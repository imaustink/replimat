/* Cable clip — screw-down or stick-on clips for one or more cables. */
export default {
  id: 'replimat.cable-clip', name: 'Cable clip', version: '1.0.0', author: 'Replimat', category: 'Brackets & mounts',
  description: 'Snap-in clip for one or more cables, with a screw ear or a flat base for tape.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 19h20"/><path d="M5 19v-5a4 4 0 0 1 8 0v5"/><circle cx="17.5" cy="17" r="1.2"/></svg>',
  params: {
    cable: { default: 6, label: 'Cable Ø' },
    count: { default: 1, max: 8 },
    width: 8,
    wall: { default: 1.6, step: 0.1 },
    holeD: { default: 3.5, label: 'Screw Ø', min: 0, help: '0 for a flat stick-on clip' }
  },
  guard(p) { p.count = Math.round(p.count); return p; },
  summary: p => p.count + ' × Ø' + p.cable + (p.holeD > 0 ? ' · screw' : ' · stick-on'),
  build(p, kit) {
    const R = p.cable / 2, w = p.wall, base = 1.6, pitch = 2 * R + w, W = p.width, ex = (o, z, h) => kit.extrude(o, { height: h || W, z: z || 0 });
    const x0 = -(p.count - 1) * pitch / 2, yc = base + R - 0.2, parts = [], cut = [];
    for (let i = 0; i < p.count; i++) {
      const x = x0 + i * pitch;
      parts.push(ex(kit.circle(2 * (R + w), { x, y: yc })));
      cut.push(ex(kit.circle(2 * R, { x, y: yc }), -1, W + 2), kit.box(p.cable * 0.72, R + w + 2, W + 2).translate(x - p.cable * 0.36, yc + R * 0.35, -1));
    }
    const ear = p.holeD > 0 ? p.holeD + 6 : 0, xa = x0 - R - w, xb = x0 + (p.count - 1) * pitch + R + w + ear;
    parts.push(ex(kit.rect(xb - xa, base, { x: (xa + xb) / 2, y: base / 2 })));
    if (ear) cut.push(kit.cylinder({ d: p.holeD, h: base + 2, z: -1 }).rotateX(-90).translate(xb - ear / 2, 0, W / 2));
    return { clip: kit.union(parts).subtract(cut) };
  }
};
