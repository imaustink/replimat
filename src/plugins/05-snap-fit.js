/* Snap-fit clip — a cantilever hook and the plate it catches. */
export default {
  id: 'replimat.snap-fit', name: 'Snap-fit clip', version: '1.0.1', author: 'Replimat', category: 'Joints & hinges',
  description: 'Cantilever snap hook with a matching catch plate. Checks the hook depth against what the plastic can bend.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 4h4v16H3zM7 10h11l3 3h-5v1H7z"/><path d="M14 3v6M14 15v6"/></svg>',
  params: {
    length: { default: 12, label: 'Beam length' },
    thick: { default: 1.6, label: 'Beam thickness', min: 0.4, step: 0.1 },
    width: 8,
    undercut: { default: 0.8, label: 'Hook depth', icon: 'kdepth', step: 0.1 },
    leadIn: { default: 35, label: 'Lead-in angle', min: 10, max: 70 },
    material: ['PLA', 'PETG', 'ABS', 'Nylon'],
    plate: { default: 2, label: 'Catch thickness' },
    fit: 'fit'
  },
  guard(p) { p.length = Math.max(p.length, p.plate + p.undercut / Math.tan(p.leadIn * Math.PI / 180) + 1.6); return p; },
  summary(p) {
    const strain = { PLA: 0.02, PETG: 0.03, ABS: 0.025, Nylon: 0.04 }[p.material];
    const max = 0.67 * strain * p.length * p.length / p.thick;
    return 'hook ' + p.undercut + ' mm · ' + p.material + ' bends ' + max.toFixed(2) + (p.undercut > max ? ' ⚠ too deep' : ' ✓');
  },
  build(p, kit) {
    const L = p.length, t = p.thick, u = p.undercut, run = u / Math.tan(p.leadIn * Math.PI / 180), fl = 0.6, top = t + u + 3;
    const outline = [[-6, -3], [0, -3], [0, 0], [L, 0], [L, t], [L - run, t + u], [L - run - fl, t + u], [L - run - fl, t], [0, t], [0, top], [-6, top]];
    const clip = kit.extrude(outline, { height: p.width });
    const wy = t + 2 * p.fit, wz = p.width + 2 * p.fit;
    const plate = kit.extrude(kit.rect(wy + 12, wz + 12, { radius: 2 }), { height: p.plate })
      .subtract(kit.extrude(kit.rect(wy, wz), { height: p.plate + 2, z: -1 }));
    return { clip, catch: plate };
  }
};
