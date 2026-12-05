/* Thumb knob — a lobed knob with a hex trap for a nut or a bolt head. */
export default {
  id: 'example.thumb-knob',
  name: 'Thumb knob',
  category: 'Knobs & handles',
  version: '2.0.0',
  author: 'Replimat',
  description: 'Lobed knob with a hex trap for a nut or bolt head — optionally with a printed bolt.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.2l2.3 2.1 3.1-.4.6 3 2.7 1.6-1.4 2.8 1.4 2.8-2.7 1.6-.6 3-3.1-.4L12 21.4l-2.3-2.1-3.1.4-.6-3L3.3 15.1l1.4-2.8-1.4-2.8L6 7.9l.6-3 3.1.4z"/><path d="M10.3 9.1h3.4l1.7 3-1.7 3h-3.4l-1.7-3z"/></svg>',
  modes: [
    { value: 'print', label: 'Print layout', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="12" width="9" height="7" rx="1"/><rect x="14.5" y="6" width="3.5" height="13" rx="1"/></svg>' },
    { value: 'assembled', label: 'Assembled', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="4" y="13" width="16" height="6" rx="1"/><rect x="10.3" y="3" width="3.4" height="14" rx="1"/></svg>' }
  ],
  params: {
    size: { default: 'M4', options: ['M3', 'M4', 'M5', 'M6', 'M8'], label: 'Thread' },
    d: { default: 24, group: 'Knob' },
    h: { default: 9, group: 'Knob' },
    lobes: { default: 6, min: 3, max: 16, group: 'Knob' },
    grip: { default: 2.5, label: 'Lobe depth', icon: 'kdepth', step: 0.25, group: 'Knob' },
    fit: { default: 0.2, max: 1, group: 'Knob', help: 'Added around the hex trap and bolt hole so the hardware presses in' },
    bolt: { default: false, label: 'Printed bolt', group: 'Bolt' },
    boltLen: { default: 20, min: 4, step: 1, group: 'Bolt', when: p => p.bolt }
  },
  guard(p, kit) {
    const iso = kit.iso(p.size);
    p.d = Math.max(p.d, iso.af / Math.cos(Math.PI / 6) + 2 * p.fit + 3);   // keep a wall around the trap
    p.grip = Math.min(p.grip, p.d / 2 - iso.af / 2 - 2);
    p.lobes = Math.round(p.lobes);
    return p;
  },
  summary: p => p.size + ' · Ø' + p.d + ' × ' + p.h + ' · ' + p.lobes + ' lobes' + (p.bolt ? ' · bolt ' + p.boltLen : ''),
  build(p, kit, ctx) {
    const iso = kit.iso(p.size), R = p.d / 2;
    const trapH = Math.min(Math.max(iso.nutH, iso.headH) + 0.4, p.h - 1.2);
    const knob = kit.extrude(kit.polar(t => R - p.grip * (0.5 - 0.5 * Math.cos(p.lobes * t))), { height: p.h })
      .subtract(
        kit.prism(6, (iso.af + 2 * p.fit) / Math.cos(Math.PI / 6), trapH + 1, { z: -1 }),   // hex trap
        kit.cylinder({ d: iso.d + 2 * p.fit, h: p.h + 2, z: -1 }));                          // bore
    /** @type {Record<string, import('./replimat').Part>} */
    const parts = { ['knob_' + p.size]: knob };
    if (p.bolt) parts['bolt_' + p.size + 'x' + p.boltLen] = {
      solid: kit.bolt({ size: p.size, length: p.boltLen }),
      at: ctx.mode === 'assembled' ? [0, 0, 0] : [R + iso.af + 4, 0, 0] };
    return parts;
  }
};
