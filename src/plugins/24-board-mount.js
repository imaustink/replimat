/* Board mount — a plate with standoffs for common dev boards. */
export default {
  id: 'replimat.board-mount', name: 'Board mount', version: '1.0.0', author: 'Replimat', category: 'Electronics',
  description: 'Mounting plate with standoffs for a Raspberry Pi, Pi Zero, Arduino Uno or any four-hole board.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="5" width="20" height="14" rx="2"/><rect x="6" y="8" width="12" height="8" rx="1" stroke-dasharray="2 1.5"/><circle cx="5" cy="8" r="1"/><circle cx="19" cy="16" r="1"/></svg>',
  params: {
    board: [{ value: 'pi', label: 'Raspberry Pi 4/5' }, { value: 'zero', label: 'Pi Zero' }, { value: 'uno', label: 'Arduino Uno' }, { value: 'custom', label: 'Custom' }],
    holesX: { default: 58, label: 'Hole spacing X', when: p => p.board === 'custom' },
    holesY: { default: 49, label: 'Hole spacing Y', when: p => p.board === 'custom' },
    standoff: { default: 5, label: 'Standoff height' },
    standoffD: { default: 6, label: 'Standoff Ø' },
    holeD: { default: 2.2, label: 'Screw hole Ø', help: '2.2 for M2.5 self-tapping screws, 3.5 for M2.5 heat-set inserts' },
    plate: { default: 2, label: 'Plate thickness' },
    margin: 5,
    mount: { default: true, label: 'Plate screw holes' }
  },
  summary: p => ({ pi: 'Raspberry Pi 4/5', zero: 'Pi Zero', uno: 'Arduino Uno', custom: p.holesX + ' × ' + p.holesY })[p.board] + ' · ' + p.standoff + ' mm standoffs',
  build(p, kit) {
    const B = { pi: [85, 56, [[3.5, 3.5], [61.5, 3.5], [3.5, 52.5], [61.5, 52.5]]], zero: [65, 30, [[3.5, 3.5], [61.5, 3.5], [3.5, 26.5], [61.5, 26.5]]],
      uno: [68.6, 53.3, [[13.97, 2.54], [15.24, 50.8], [66.04, 7.62], [66.04, 35.56]]],
      custom: [p.holesX + 7, p.holesY + 7, [[3.5, 3.5], [3.5 + p.holesX, 3.5], [3.5, 3.5 + p.holesY], [3.5 + p.holesX, 3.5 + p.holesY]]] }[p.board];
    const [bw, bh, H] = B, W = bw + 2 * p.margin, D = bh + 2 * p.margin, pts = H.map(q => [q[0] - bw / 2, q[1] - bh / 2]);
    const parts = [kit.extrude(kit.rect(W, D, { radius: 3 }), { height: p.plate })];
    pts.forEach(([x, y]) => parts.push(kit.cylinder({ d: p.standoffD, h: p.standoff, z: p.plate - 0.01 }).translate(x, y, 0)));
    const cut = pts.map(([x, y]) => kit.cylinder({ d: p.holeD, h: p.plate + p.standoff + 2, z: -1 }).translate(x, y, 0));
    if (p.mount && p.margin >= 4) [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => cut.push(kit.cylinder({ d: 3.5, h: p.plate + 2, z: -1 }).translate(a * (W / 2 - 3.5), b * (D / 2 - 3.5), 0)));
    return { board_mount: kit.union(parts).subtract(cut) };
  }
};
