/* Extrusion end cap — closes the open end of an aluminium extrusion. */
export default {
  id: 'replimat.ext-cap', name: 'Extrusion end cap', version: '1.0.0', author: 'Replimat', category: 'Aluminium extrusion',
  description: 'End cap that plugs into the slots and the centre bore — 2020, 2040, 3030, 4040 and longer profiles.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/><circle cx="12" cy="12" r="1.8"/></svg>',
  params: {
    series: ['2020', '3030', '4040'],
    cells: { default: 1, min: 1, max: 4, label: 'Profile length', help: '1 = square, 2 = a 2040-style double profile, …' },
    thick: 2,
    plugs: { default: 4, label: 'Plug depth' },
    fit: 'fit'
  },
  guard(p) { p.cells = Math.round(p.cells); return p; },
  summary: p => p.series[0] + p.series[1] + (+p.series.slice(0, 2) * p.cells) + ' cap',
  build(p, kit) {
    const E = { '2020': { s: 20, slot: 6.2, lip: 1.8, core: 4.2 }, '3030': { s: 30, slot: 8.2, lip: 2.2, core: 6.8 }, '4040': { s: 40, slot: 8.2, lip: 4.3, core: 10.5 } }[p.series];
    const w = E.s * p.cells, h = E.s, tw = E.slot - 2 * p.fit, depth = E.lip + 1.5, z = p.thick - 0.01, parts = [kit.extrude(kit.rect(w, h, { radius: 1.5 }), { height: p.thick })];
    const tab = (cx, cy, horiz) => kit.extrude(horiz ? kit.rect(tw, depth - 0.3, { x: cx, y: cy }) : kit.rect(depth - 0.3, tw, { x: cx, y: cy }), { height: p.plugs, z });
    for (let i = 0; i < p.cells; i++) {
      const cx = -w / 2 + E.s * (i + 0.5);
      parts.push(tab(cx, h / 2 - depth / 2 - 0.15, true), tab(cx, -h / 2 + depth / 2 + 0.15, true));
      parts.push(kit.cylinder({ d: E.core - 2 * p.fit - 0.2, h: p.plugs, z }).translate(cx, 0, 0));
    }
    parts.push(tab(w / 2 - depth / 2 - 0.15, 0, false), tab(-w / 2 + depth / 2 + 0.15, 0, false));
    return { cap: kit.union(parts) };
  }
};
