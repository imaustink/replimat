/* Spacer — a round, hex or square spacer with a through hole. */
export default {
  id: 'example.spacer',
  name: 'Spacer',
  category: 'Hardware',
  version: '2.0.0',
  author: 'Replimat',
  description: 'Round, hex or square spacer or standoff with a through hole.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><ellipse cx="12" cy="6" rx="6.5" ry="2.6"/><path d="M5.5 6v12c0 1.4 2.9 2.6 6.5 2.6s6.5-1.2 6.5-2.6V6"/><ellipse cx="12" cy="6" rx="2.2" ry=".9"/></svg>',
  params: {
    shape: ['round', 'hex', 'square'],
    od: { default: 8, when: p => p.shape === 'round' },
    af: { default: 7, when: p => p.shape !== 'round' },
    hole: { default: 3.2, label: 'Hole Ø' },
    length: 10,
    count: { default: 1, max: 24, help: 'Identical spacers export as one STL with a quantity' }
  },
  guard(p) {
    p.hole = Math.min(p.hole, (p.shape === 'round' ? p.od : p.af) - 0.8);   // always leave a wall
    p.count = Math.round(p.count);
    return p;
  },
  summary: p => (p.shape === 'round' ? 'Ø' + p.od : p.af + ' a/f') + ' × ' + p.length + (p.count > 1 ? ' · ×' + p.count : ''),
  build(p, kit) {
    const outline = p.shape === 'round' ? kit.circle(p.od) : p.shape === 'hex' ? kit.hexagon(p.af) : kit.rect(p.af, p.af);
    let spacer = kit.extrude(outline, { height: p.length });
    if (p.hole > 0) spacer = spacer.subtract(kit.cylinder({ d: p.hole, h: p.length + 2, z: -1 }));
    return { spacer: Array(p.count).fill(spacer) };
  }
};
