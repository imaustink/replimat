/* Bumper foot — round or square feet, domed, tapered or flat. */
export default {
  id: 'replimat.bumper-foot', name: 'Bumper foot', version: '1.0.0', author: 'Replimat', category: 'Household',
  description: 'Feet for boxes and devices — domed, tapered or flat, with a counterbored screw hole or a plain base for glue. TPU works well.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 18h18"/><path d="M5 18v-4a7 4 0 0 1 14 0v4"/><path d="M12 10v8"/></svg>',
  params: {
    shape: ['round', 'square'],
    d: { default: 16, label: 'Size' },
    h: 6,
    style: ['dome', 'taper', 'flat'],
    screw: { default: true, label: 'Screw hole' },
    holeD: { default: 3.5, label: 'Hole Ø', when: p => p.screw },
    count: { default: 4, max: 16 }
  },
  guard(p) { p.count = Math.round(p.count); p.h = Math.max(p.h, 2.5); return p; },
  summary: p => p.count + ' × ' + p.shape + ' ' + p.d + ' × ' + p.h,
  build(p, kit) {
    const R = p.d / 2, h = p.h;
    let foot;
    if (p.shape === 'round') {
      // the outside as an [r, z] profile; with a screw, the hole and counterbore are part of the same profile
      const rh = p.screw ? p.holeD / 2 : 0, rc = p.screw ? p.holeD + 0.3 : 0, zc = Math.min(2, h - 0.8);
      const top = r => p.style === 'dome' ? (r >= R ? h * 0.35 : h * 0.35 + h * 0.65 * Math.sqrt(1 - (r / R) ** 2))
        : p.style === 'taper' ? (r <= R * 0.75 ? h : h - (r - R * 0.75) / (R * 0.25) * h) : (r <= R - 0.8 ? h : h - (r - R + 0.8));
      const prof = [[rh, 0], [R, 0]];
      for (let i = 0; i <= 24; i++) { const r = R - (R - rc) * i / 24; prof.push([r, top(r)]); }
      if (p.screw) prof.push([rc, zc], [rh, zc]);
      foot = kit.revolve(prof);
    } else {
      const o = kit.rect(p.d, p.d, { radius: Math.min(3, p.d / 4) });
      foot = p.style === 'flat' ? kit.extrude(o, { height: h }) : kit.extrude(o, { height: h, scaleTop: p.style === 'dome' ? 0.6 : 0.75 });
    }
    if (p.screw && p.shape !== 'round') foot = foot.subtract(kit.cylinder({ d: p.holeD, h: h + 2, z: -1 }), kit.cylinder({ d: p.holeD * 2 + 0.6, h: h, z: Math.min(2, h - 0.8) }));
    return { foot: Array(p.count).fill(foot) };
  }
};
