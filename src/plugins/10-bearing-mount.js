/* Bearing mount — a pillow block or flange for common ball and linear bearings. */
export default {
  id: 'replimat.bearing-mount', name: 'Bearing mount', version: '1.0.0', author: 'Replimat', category: 'Motion',
  description: 'Pillow block or flange that presses a 608, 625, 688, 623, 6001, 6200 or LM8UU bearing into a printed seat.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 20h18M5 20v-3h3M19 20v-3h-3"/><circle cx="12" cy="11" r="7"/><circle cx="12" cy="11" r="3.5"/></svg>',
  params: {
    bearing: ['608', '625', '688', '623', '6001', '6200', 'LM8UU'],
    style: [{ value: 'pillow', label: 'Pillow block' }, { value: 'flange', label: 'Flange' }],
    press: { default: 0.05, label: 'Press fit', icon: 'clear', step: 0.01, help: 'Room on each side of the bearing. Small = tight press fit.' },
    wall: 3,
    bolt: ['M3', 'M4', 'M5']
  },
  summary(p) { const B = { '608': '22×8×7', '625': '16×5×5', '688': '16×8×5', '623': '10×3×4', '6001': '28×12×8', '6200': '30×10×9', LM8UU: '15×8×24' }; return p.bearing + ' (' + B[p.bearing] + ') · ' + p.style; },
  build(p, kit) {
    const [OD, ID, W] = { '608': [22, 8, 7], '625': [16, 5, 5], '688': [16, 8, 5], '623': [10, 3, 4], '6001': [28, 12, 8], '6200': [30, 10, 9], LM8UU: [15, 8, 24] }[p.bearing];
    const bd = { M3: 3.4, M4: 4.5, M5: 5.5 }[p.bolt], seat = OD + 2 * p.press, thru = ID + (OD - ID) * 0.45, Ro = OD / 2 + p.wall, hl = W + 1.5;
    if (p.style === 'flange') {
      const sq = 2 * Ro + 2 * (bd + 4), hx = sq / 2 - bd / 2 - 2.5, holes = [];
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => holes.push(kit.cylinder({ d: bd, h: 10, z: -1 }).translate(a * hx, b * hx, 0)));
      return { mount: kit.union(kit.extrude(kit.rect(sq, sq, { radius: 3 }), { height: 4 }), kit.cylinder({ d: 2 * Ro, h: hl }))
        .subtract(kit.cylinder({ d: seat, h: W + 1, z: hl - W }), kit.cylinder({ d: thru, h: hl + 2, z: -1 }), holes) };
    }
    const zc = Ro, cylY = (d, y0, y1) => kit.cylinder({ d, h: y1 - y0, z: y0 }).rotateX(-90).translate(0, 0, zc);
    const Lb = Ro + bd + 5, hx = Ro + 2.5 + bd / 2;
    const body = kit.union(cylY(2 * Ro, -hl / 2, hl / 2), kit.box(2 * Ro, hl, zc).translate(-Ro, -hl / 2, 0), kit.box(2 * Lb, hl, 4).translate(-Lb, -hl / 2, 0));
    return { mount: body.subtract(cylY(seat, -hl / 2 - 1, hl / 2 - 1.5), cylY(thru, -hl, hl),
      kit.cylinder({ d: bd, h: 10, z: -1 }).translate(hx, 0, 0), kit.cylinder({ d: bd, h: 10, z: -1 }).translate(-hx, 0, 0)) };
  }
};
