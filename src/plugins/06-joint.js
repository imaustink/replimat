/* Dovetail and puzzle joints — split a part that is too big for the bed. */
export default {
  id: 'replimat.joint', name: 'Dovetail joint', version: '1.0.0', author: 'Replimat', category: 'Joints & hinges',
  description: 'A tail and a matching socket — dovetail or puzzle key — with clearance from your printer fit.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 6h9v3l-2 6h2v3H2z"/><path d="M22 6h-9v3l2 6h-2v3h9z"/></svg>',
  modes: [
    { value: 'print', label: 'Print layout', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="8" width="8" height="8"/><rect x="14" y="8" width="8" height="8"/></svg>' },
    { value: 'assembled', label: 'Assembled', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="8" width="16" height="8"/><path d="M12 8v8"/></svg>' }
  ],
  params: {
    type: ['dovetail', 'puzzle'],
    width: 30, depth: 20, thick: 6,
    neck: { default: 8, label: 'Neck width' },
    angle: { default: 15, label: 'Flare', when: p => p.type === 'dovetail' },
    key: { default: 8, label: 'Key length' },
    fit: 'fit'
  },
  guard(p) { p.neck = Math.min(p.neck, p.width * 0.6); if (p.type === 'puzzle') p.key = Math.max(p.key, p.neck * 1.9); return p; },
  summary: p => p.type + ' · ' + p.width + ' × ' + p.thick + ' · fit ' + p.fit,
  build(p, kit, ctx) {
    const n = p.neck / 2, k = p.key;
    let keys;
    if (p.type === 'dovetail') { const f = n + k * Math.tan(p.angle * Math.PI / 180); keys = [[[-1, -n], [k, -f], [k, f], [-1, n]]]; }
    else { const r = 0.9 * p.neck, cx = k - r; keys = [kit.rect(cx + 1, p.neck, { x: (cx - 1) / 2 }), kit.circle(2 * r, { x: cx })]; }
    const tail = kit.union(kit.extrude(kit.rect(p.depth, p.width, { x: -p.depth / 2 }), { height: p.thick }), keys.map(o => kit.extrude(o, { height: p.thick })));
    const socket = kit.extrude(kit.rect(p.depth, p.width, { x: p.depth / 2 }), { height: p.thick })
      .subtract(keys.map(o => kit.extrude(kit.offset(o, p.fit), { height: p.thick + 2, z: -1 })));
    return { tail: { solid: tail, at: [0, 0, 0] }, socket: { solid: socket, at: ctx.mode === 'assembled' ? [0, 0, 0] : [k + 8, 0, 0] } };
  }
};
