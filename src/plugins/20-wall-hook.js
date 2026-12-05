/* Wall hook — a J hook with countersunk screw holes. */
export default {
  id: 'replimat.wall-hook', name: 'Wall hook', version: '1.0.0', author: 'Replimat', category: 'Household',
  description: 'J-shaped hook with filleted corners and countersunk screw holes. Prints on its side for strength.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 3v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/><circle cx="5" cy="6" r=".8"/></svg>',
  params: {
    height: 40, reach: 25,
    tip: { default: 10, label: 'Tip height' },
    width: 15, thick: 4,
    holeD: { default: 4, label: 'Screw Ø' },
    countersink: true
  },
  guard(p) { p.reach = Math.max(p.reach, 2 * p.thick + 2); p.tip = Math.max(p.tip, p.thick); p.height = Math.max(p.height, p.thick + p.holeD * 2 + 6); return p; },
  summary: p => p.height + ' tall · ' + p.reach + ' reach',
  build(p, kit) {
    const t = p.thick, W = p.width;
    let o = [[0, 0], [p.reach, 0], [p.reach, p.tip], [p.reach - t, p.tip], [p.reach - t, t], [t, t], [t, p.height], [0, p.height]];
    o = kit.offset(kit.offset(o, Math.min(4, p.reach / 4)), -Math.min(4, p.reach / 4));   // fillet the inside corners
    o = kit.offset(kit.offset(o, -t / 3), t / 3);                                            // round the outside ones
    const cut = [], ys = p.height - t - 4 - p.holeD > 2 * p.holeD + 8 ? [p.height - p.holeD - 3, t + p.holeD + 6] : [p.height - p.holeD - 3];
    ys.forEach(y => {
      cut.push(kit.cylinder({ d: p.holeD, h: t + 2, z: -1 }).rotateY(90).translate(0, y, W / 2));
      if (p.countersink) cut.push(kit.cylinder({ d: p.holeD, d2: 2 * p.holeD + 0.2, h: p.holeD / 2 + 0.1 }).rotateY(90).translate(t - p.holeD / 2, y, W / 2));
    });
    return { hook: kit.extrude(o, { height: W }).subtract(cut) };
  }
};
