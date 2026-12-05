/* Slot nut — slides into an extrusion slot and holds a hex nut. */
export default {
  id: 'replimat.slot-nut', name: 'Extrusion slot nut', version: '1.0.0', author: 'Replimat', category: 'Aluminium extrusion',
  description: 'T-shaped nut that slides into the slot with a trap for a steel hex nut, or a tight hole to self-tap.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 16h18v-3l-2-2h-4V6H9v5H5l-2 2z"/><path d="M12 6v10" stroke-dasharray="2 1.5"/></svg>',
  params: {
    series: ['2020', '3030', '4040'],
    length: 10,
    bolt: { default: 'M5', options: ['M3', 'M4', 'M5', 'M6'] },
    trap: { default: true, label: 'Hex nut trap', help: 'Off: a tight hole the bolt cuts its own thread in' },
    fit: 'fit'
  },
  summary: p => p.series + ' · ' + p.bolt + (p.trap ? ' nut' : ' self-tap'),
  build(p, kit) {
    const E = { '2020': { slot: 6.2, lip: 1.8, inner: 11, depth: 6.1 }, '3030': { slot: 8.2, lip: 2.2, inner: 16.5, depth: 9 }, '4040': { slot: 8.2, lip: 4.3, inner: 20, depth: 12.2 } }[p.series];
    const N = { M3: [3, 5.5, 2.4], M4: [4, 7, 3.2], M5: [5, 8, 4], M6: [6, 10, 5] }[p.bolt];
    const hw = E.inner - 2 * p.fit - 0.6, hh = E.depth - E.lip - 0.6, nw = E.slot - 2 * p.fit, nh = E.lip - 0.3, c = Math.min(1.2, hh * 0.4);
    const prof = [[-hw / 2, 0], [hw / 2, 0], [hw / 2, hh - c], [hw / 2 - c, hh], [nw / 2, hh], [nw / 2, hh + nh], [-nw / 2, hh + nh], [-nw / 2, hh], [-hw / 2 + c, hh], [-hw / 2, hh - c]];
    const body = kit.extrude(prof, { height: p.length }).rotateX(90).translate(0, p.length / 2, 0), H = hh + nh;
    const cut = p.trap ? [kit.cylinder({ d: N[0] + 0.4, h: H + 2, z: -1 }), kit.prism(6, (N[1] + 2 * p.fit) / Math.cos(Math.PI / 6), Math.min(N[2] + 0.3, H - 1) + 1, { z: -1 })]
                       : [kit.cylinder({ d: N[0] * 0.85, h: H + 2, z: -1 })];
    return { slot_nut: body.subtract(cut) };
  }
};
