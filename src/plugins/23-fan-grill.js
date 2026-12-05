/* Fan grill — finger guard for standard PC fans. */
export default {
  id: 'replimat.fan-grill', name: 'Fan grill', version: '1.0.0', author: 'Replimat', category: 'Electronics',
  description: 'Finger guard for 40–140 mm fans with ring, honeycomb or slot patterns and the standard screw spacing.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="4"/><path d="M12 5v14M5 12h14"/></svg>',
  params: {
    fan: { default: '40', options: ['40', '60', '80', '92', '120', '140'], label: 'Fan size' },
    pattern: ['rings', 'honeycomb', 'slots'],
    thick: 2,
    bar: { default: 1.6, label: 'Bar width', step: 0.1 },
    open: { default: 4, label: 'Opening', help: 'Size of each opening — keep under ~6 mm to keep fingers out' }
  },
  summary: p => p.fan + ' mm · ' + p.pattern,
  build(p, kit) {
    const [s, hs, hd] = { 40: [40, 32, 3.4], 60: [60, 50, 4.4], 80: [80, 71.5, 4.4], 92: [92, 82.5, 4.4], 120: [120, 105, 4.4], 140: [140, 124.5, 4.4] }[p.fan];
    const R = s / 2 - 1.5, b = p.bar, o = p.open, plate = kit.rect(s, s, { radius: 3 });
    const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, c]) => kit.circle(hd, { x: a * hs / 2, y: c * hs / 2 }));
    if (p.pattern === 'honeycomb') {
      const af = o + b, rc = af / Math.sqrt(3), dx = 1.5 * rc, holes = [];
      for (let i = -Math.ceil(R / dx); i <= Math.ceil(R / dx); i++)
        for (let j = -Math.ceil(R / af) - 1; j <= Math.ceil(R / af) + 1; j++) {
          const x = i * dx, y = j * af + (i % 2 ? af / 2 : 0), hx = kit.hexagon(o, { x, y });
          if (hx.every(q => Math.hypot(q[0], q[1]) < R - b / 2)) holes.push(hx);
        }
      return { grill: kit.extrude(plate, { height: p.thick }).subtract(holes.concat(corners).map(h => kit.extrude(h, { height: p.thick + 2, z: -1 }))) };
    }
    if (p.pattern === 'slots') {
      const holes = [];
      for (let y = -R + b + o / 2; y <= R - b - o / 2; y += o + b) {
        const half = Math.sqrt(R * R - (Math.abs(y) + o / 2) ** 2) - b;
        if (half > o) holes.push(kit.move2(kit.rotate2(kit.slot(o, 2 * half), 90), 0, y));
      }
      return { grill: kit.extrude(plate, { height: p.thick }).subtract(holes.concat(corners).map(h => kit.extrude(h, { height: p.thick + 2, z: -1 }))) };
    }
    const parts = [kit.extrude(plate, { height: p.thick, holes: [kit.circle(2 * R)].concat(corners) }), kit.cylinder({ d: o + 2 * b, h: p.thick })];
    for (let r = o / 2 + b + o + b / 2; r < R - b / 2; r += o + b)
      parts.push(kit.extrude(kit.circle(2 * r + b), { height: p.thick, holes: [kit.circle(2 * r - b)] }));
    [0, 45, 90, 135].forEach(a => parts.push(kit.extrude(kit.rotate2(kit.rect(2 * R + 1, b), a), { height: p.thick })));
    return { grill: kit.union(parts) };
  }
};
