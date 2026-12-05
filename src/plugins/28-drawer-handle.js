/* Drawer handle — a bar pull with standard hole spacing. */
export default {
  id: 'replimat.drawer-handle', name: 'Drawer handle', version: '1.0.0', author: 'Replimat', category: 'Knobs & handles',
  description: 'Bar pull with filleted corners and blind screw holes at standard 64 / 96 / 128 mm spacing — or any other.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 19h4v-8h10v8h4V8a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z"/></svg>',
  params: {
    cc: { default: 96, label: 'Hole spacing', help: 'Centre to centre — 64, 96 and 128 mm are common' },
    height: { default: 30 },
    grip: { default: 10, label: 'Bar thickness' },
    width: 12,
    holeD: { default: 3.4, label: 'Screw hole Ø', help: '3.4 lets an M4 machine screw cut its own thread' },
    depth: { default: 12, label: 'Screw depth' }
  },
  guard(p) { p.height = Math.max(p.height, p.grip + 12); p.depth = Math.min(p.depth, p.height - p.grip / 2); return p; },
  summary: p => p.cc + ' mm centres · ' + p.height + ' tall',
  build(p, kit) {
    const c = p.cc / 2, g = p.grip, h = p.height;
    let o = [[-c - g / 2, 0], [-c + g / 2, 0], [-c + g / 2, h - g], [c - g / 2, h - g], [c - g / 2, 0], [c + g / 2, 0], [c + g / 2, h], [-c - g / 2, h]];
    o = kit.offset(kit.offset(o, g * 0.6), -g * 0.6);
    o = kit.offset(kit.offset(o, -g * 0.3), g * 0.3);
    const hole = x => kit.cylinder({ d: p.holeD, h: p.depth + 1, z: -1 }).rotateX(-90).translate(x, 0, p.width / 2);
    return { handle: kit.extrude(o, { height: p.width }).subtract(hole(-c), hole(c)) };
  }
};
