/* Flat spring — a serpentine flexure with mounting tabs. */
export default {
  id: 'replimat.flat-spring', name: 'Flat spring', version: '1.0.0', author: 'Replimat', category: 'Hardware',
  description: 'Zig-zag flexure spring with screw tabs at both ends. PETG or nylon springs back best.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 12h2l2-6 3 12 3-12 3 12 3-12 2 6h2"/></svg>',
  params: {
    length: { default: 40, label: 'Spring length' },
    amp: { default: 12, label: 'Spring width' },
    turns: { default: 5, min: 2, max: 20 },
    thick: { default: 1.2, label: 'Strip thickness', step: 0.1 },
    width: { default: 6, label: 'Height' },
    holeD: { default: 3.2, label: 'End hole Ø' }
  },
  guard(p) { p.turns = Math.round(p.turns); p.amp = Math.max(p.amp, p.length / p.turns + 2 * p.thick); return p; },
  summary: p => p.turns + ' turns · ' + p.length + ' × ' + p.amp,
  build(p, kit) {
    const n = p.turns, pitch = p.length / n, t = p.thick, rr = pitch / 2, yb = p.amp / 2 - rr, W = p.width, parts = [];
    const ex = (o, holes) => kit.extrude(o, { height: W, holes });
    for (let i = 0; i <= n; i++) parts.push(ex(kit.rect(t, 2 * yb + 0.02, { x: i * pitch - p.length / 2 })));
    for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * pitch - p.length / 2, cy = i % 2 ? -yb : yb;
      parts.push(ex(kit.circle(2 * (rr + t / 2), { x: cx, y: cy }), [kit.circle(2 * (rr - t / 2), { x: cx, y: cy })])
        .intersect(kit.box(2 * rr + t + 2, rr + t, W + 2).translate(cx - rr - t / 2 - 1, i % 2 ? cy - rr - t : cy, -1)));
    }
    const tab = (x, y, dir) => { const R = p.holeD / 2 + 2, cy = y + dir * R;
      return [ex(kit.circle(2 * R, { x, y: cy }), [kit.circle(p.holeD, { x, y: cy })])]; };
    const endY = n % 2 ? yb : -yb;
    parts.push(...tab(-p.length / 2, -yb, -1), ...tab(p.length / 2, endY, endY > 0 ? 1 : -1));
    return { spring: kit.union(parts) };
  }
};
