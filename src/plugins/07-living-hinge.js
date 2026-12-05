/* Living hinge — a lattice of slots that lets a flat panel bend. */
export default {
  id: 'replimat.living-hinge', name: 'Living hinge panel', version: '1.0.0', author: 'Replimat', category: 'Joints & hinges',
  description: 'A flat panel with a lattice of staggered slots so it bends — for wraps, covers and flexible lids. Best in PETG or nylon.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="5" width="20" height="14" rx="1"/><path d="M9 5v6M11 9v7M13 5v6M15 9v7M9 14v5M13 14v5"/></svg>',
  params: {
    length: 80, width: 40,
    thick: { default: 1.6, label: 'Thickness', step: 0.1 },
    zone: { default: 30, label: 'Hinge zone' },
    slotLen: { default: 12, label: 'Slot length' },
    slotW: { default: 0.8, label: 'Slot width', step: 0.1 },
    pitch: { default: 1.8, label: 'Row spacing', step: 0.1 },
    bridge: { default: 2.5, label: 'Bridge' }
  },
  guard(p) { p.zone = Math.min(p.zone, p.length - 4); p.pitch = Math.max(p.pitch, p.slotW + 0.6); return p; },
  summary: p => p.length + ' × ' + p.width + ' · ' + Math.floor(p.zone / p.pitch) + ' rows',
  build(p, kit) {
    const rows = Math.max(1, Math.floor(p.zone / p.pitch)), cut = [], period = p.slotLen + p.bridge;
    for (let r = 0; r < rows; r++) {
      const x = (r - (rows - 1) / 2) * p.pitch, shift = r % 2 ? period / 2 : 0;
      for (let y = -p.width / 2 - p.slotLen + shift; y < p.width / 2; y += period)
        if (y + p.slotLen > -p.width / 2) cut.push(kit.extrude(kit.rect(p.slotW, p.slotLen, { x, y: y + p.slotLen / 2 }), { height: p.thick + 2, z: -1 }));
    }
    return { panel: kit.extrude(kit.rect(p.length, p.width, { radius: 2 }), { height: p.thick }).subtract(cut) };
  }
};
