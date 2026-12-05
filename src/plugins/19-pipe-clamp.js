/* Pipe clamp — a two-ear saddle strap for pipe, tube or conduit. */
export default {
  id: 'replimat.pipe-clamp', name: 'Pipe clamp', version: '1.0.0', author: 'Replimat', category: 'Brackets & mounts',
  description: 'Saddle strap that screws down over a pipe, tube, rod or conduit.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 19h5v-6a5 5 0 0 1 10 0v6h5"/><circle cx="12" cy="14" r="3"/></svg>',
  params: {
    pipe: { default: 20, label: 'Pipe Ø' },
    width: 12, thick: 3,
    ear: { default: 10, label: 'Ear length' },
    holeD: { default: 4.5, label: 'Hole Ø' },
    fit: 'fit'
  },
  summary: p => 'for Ø' + p.pipe + ' · ' + p.width + ' wide',
  build(p, kit) {
    const R = p.pipe / 2 + p.fit, T = p.thick, yc = p.pipe / 2, W = p.width, box = (xa, xb, ya, yb) => kit.box(xb - xa, yb - ya, W).translate(xa, ya, 0);
    const arch = kit.extrude(kit.circle(2 * (R + T), { y: yc }), { height: W, holes: [kit.circle(2 * R, { y: yc })] }).intersect(box(-R - T - 1, R + T + 1, yc, yc + R + T + 1));
    const parts = [arch, box(R, R + T, 0, yc + 0.01), box(-R - T, -R, 0, yc + 0.01), box(R, R + T + p.ear, 0, T), box(-R - T - p.ear, -R, 0, T)];
    const hx = R + T + p.ear / 2, hole = x => kit.cylinder({ d: p.holeD, h: T + 2, z: -1 }).rotateX(-90).translate(x, 0, W / 2);
    return { clamp: kit.union(parts).subtract(hole(hx), hole(-hx)) };
  }
};
