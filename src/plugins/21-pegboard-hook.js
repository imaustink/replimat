/* Pegboard hook — for US pegboard (1/4" holes on 1" centres) or IKEA Skådis-style slotted boards. */
export default {
  id: 'replimat.pegboard-hook', name: 'Pegboard hook', version: '1.0.0', author: 'Replimat', category: 'Brackets & mounts',
  description: 'Peg hook that locks into US pegboard (1/4" or 1/8" board) or a Skådis-style slotted board. Check your board — sizes vary.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 3v18"/><path d="M4 5h4v4H6v10h12v-4"/><circle cx="4" cy="5" r=".5"/></svg>',
  params: {
    board: [{ value: 'us14', label: 'US ¼"' }, { value: 'us18', label: 'US ⅛"' }, { value: 'skadis', label: 'Skådis' }],
    reach: { default: 40, label: 'Peg length' },
    tipUp: { default: 8, label: 'Tip height' },
    arm: { default: 5, label: 'Arm thickness' },
    width: { default: 10, label: 'Width' },
    fit: 'fit'
  },
  summary: p => ({ us14: 'US ¼" board', us18: 'US ⅛" board', skadis: 'Skådis' })[p.board] + ' · ' + p.reach + ' mm',
  build(p, kit) {
    const B = { us14: { pitch: 25.4, board: 6.35, tab: 4.6, two: true }, us18: { pitch: 25.4, board: 3.2, tab: 4.6, two: true }, skadis: { pitch: 0, board: 5, tab: 4.4, two: false } }[p.board];
    const W = Math.max(p.width, B.tab), a = B.tab, t = 3, bd = B.board + p.fit, z0 = (W - a) / 2;
    const box = (xa, xb, ya, yb, za, zb) => kit.box(xb - xa, yb - ya, zb - za).translate(xa, ya, za);
    const yTop = 0, tabH = B.two ? a : 11, yBot = B.two ? -B.pitch - a / 2 : -tabH - 6;
    const parts = [
      box(0, t, yBot, yTop + a / 2 + 2, 0, W),                                     // back plate against the board
      box(-bd, t, yTop - tabH + a / 2, yTop + a / 2, z0, z0 + a),                  // through the hole
      box(-bd - a, -bd + 0.01, yTop - tabH + a / 2 - 6, yTop + a / 2, z0, z0 + a), // hooks down behind the board
      box(t - 0.01, t + p.reach, yBot, yBot + p.arm, 0, W),                         // the peg
      box(t + p.reach - p.arm, t + p.reach, yBot, yBot + p.arm + p.tipUp, 0, W)    // and its tip
    ];
    if (B.two) parts.push(box(-bd + 0.5, t, -B.pitch - a / 2, -B.pitch + a / 2, z0, z0 + a));   // stub in the hole below
    return { hook: kit.union(parts) };
  }
};
