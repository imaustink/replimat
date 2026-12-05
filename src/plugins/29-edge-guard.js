/* Edge and corner guards — soft bumpers for table edges, shelves and box corners. */
export default {
  id: 'replimat.edge-guard', name: 'Edge & corner guard', version: '1.0.0', author: 'Replimat', category: 'Household',
  description: 'U-profile edge guard or three-face corner cap for a board of any thickness. Print in TPU for a soft bumper.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M20 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14"/><path d="M20 8H8v8h12" stroke-dasharray="2 1.5"/></svg>',
  params: {
    type: ['edge', 'corner'],
    board: { default: 18, label: 'Board thickness' },
    lip: { default: 12, label: 'Wrap' },
    thick: 2,
    length: { default: 40, when: p => p.type === 'edge' },
    fit: 'fit'
  },
  summary: p => p.type + ' guard · ' + p.board + ' mm board',
  build(p, kit) {
    const t = p.thick, B = p.board + 2 * p.fit, L = p.lip + t;
    if (p.type === 'edge') {
      let o = [[0, 0], [L, 0], [L, t], [t, t], [t, t + B], [L, t + B], [L, B + 2 * t], [0, B + 2 * t]];
      o = kit.offset(kit.offset(o, -t * 0.45), t * 0.45);
      return { guard: kit.extrude(o, { height: p.length }) };
    }
    return { guard: kit.box(L, L, B + 2 * t).subtract(kit.box(L, L, B).translate(t, t, t)) };
  }
};
