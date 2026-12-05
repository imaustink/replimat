/* Name plate — raised or engraved lettering on a plate or tag. */
export default {
  id: 'replimat.label', name: 'Name plate', version: '1.0.0', author: 'Replimat', category: 'Labels',
  description: 'Raised or engraved text on a plate or key tag — or letters on their own. Use | for a new line. Raised letters can export separately for two-colour prints.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="6" width="20" height="12" rx="2.5"/><path d="M6 15l2-6 2 6M6.7 13h2.6M13 9v6h2.2a1.5 1.5 0 0 0 0-3H13h1.8a1.5 1.5 0 0 0 0-3H13"/></svg>',
  params: {
    text: 'Replimat',
    size: { default: 10, label: 'Letter height' },
    style: [{ value: 'raised', label: 'Raised' }, { value: 'engraved', label: 'Engraved' }, { value: 'letters', label: 'Letters only' }],
    plate: { default: 'rounded', options: [{ value: 'rounded', label: 'Rounded' }, { value: 'rect', label: 'Square' }, { value: 'tag', label: 'Key tag' }], when: p => p.style !== 'letters' },
    margin: { default: 4, when: p => p.style !== 'letters' },
    thick: { default: 2, label: 'Plate thickness' },
    depth: { default: 1, label: 'Letter depth', icon: 'kdepth', step: 0.2 },
    separate: { default: false, label: 'Letters as own STL', help: 'For two-colour printing: plate and letters export as two files that line up', when: p => p.style === 'raised' }
  },
  guard(p) { p.text = String(p.text || ' ').slice(0, 120); p.depth = Math.min(p.depth, p.style === 'engraved' ? p.thick - 0.4 : 10); return p; },
  summary: p => '“' + p.text.replace(/\s*\|\s*/g, ' / ') + '” · ' + p.size + ' mm',
  build(p, kit) {
    const txt = p.text.replace(/\s*\|\s*/g, '\n');
    if (!txt.trim()) return [];
    if (p.style === 'letters') return { letters: kit.text(txt, { size: p.size, height: p.thick }) };
    const lines = txt.split('\n').length, tw = kit.textWidth(txt, { size: p.size }), th = p.size * (1 + (lines - 1) * 1.4);
    const W = tw + 2 * p.margin, H = th + 2 * p.margin;
    let plate;
    if (p.plate === 'tag') plate = kit.extrude(kit.rect(W + 9, H, { x: -4.5, radius: Math.min(H / 2, 6) }), { height: p.thick }).subtract(kit.cylinder({ d: 4, h: p.thick + 2, z: -1 }).translate(-W / 2 - 4.5, 0, 0));
    else plate = kit.extrude(kit.rect(W, H, { radius: p.plate === 'rounded' ? Math.min(4, H / 3) : 0 }), { height: p.thick });
    if (p.style === 'engraved') return { plate: plate.subtract(kit.text(txt, { size: p.size, height: p.depth + 1, z: p.thick - p.depth })) };
    const letters = kit.text(txt, { size: p.size, height: p.depth, z: p.thick - 0.01 });
    if (p.separate) return { plate: { solid: plate, at: [0, 0, 0] }, letters: { solid: letters.translate(0, 0, 0.01), at: [0, 0, 0] } };
    return { plate: plate.union(letters) };
  }
};
