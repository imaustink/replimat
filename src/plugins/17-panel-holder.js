/* Panel holder — clamps a panel (acrylic, plywood, glass) against an extrusion. */
export default {
  id: 'replimat.panel-holder', name: 'Extrusion panel holder', version: '1.0.0', author: 'Replimat', category: 'Aluminium extrusion',
  description: 'Z-clip that bolts into the slot and holds a panel flat against the frame.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 18h10v-6h10v-3H9v6H2z"/><path d="M13 15h9" stroke-dasharray="2 1.5"/></svg>',
  params: {
    series: ['2020', '3030', '4040'],
    panel: { default: 3, label: 'Panel thickness' },
    lip: { default: 6, label: 'Overlap' },
    width: 12, thick: 3,
    fit: 'fit'
  },
  summary: p => p.series + ' · ' + p.panel + ' mm panel',
  build(p, kit) {
    const bolt = { '2020': 5.3, '3030': 6.4, '4040': 8.4 }[p.series], t = p.thick, P = p.panel + p.fit, bw = bolt + 8 + t;
    const prof = [[0, 0], [bw, 0], [bw, P], [bw + p.lip, P], [bw + p.lip, P + t], [bw - t, P + t], [bw - t, t], [0, t]];
    return { panel_holder: kit.extrude(prof, { height: p.width })
      .subtract(kit.cylinder({ d: bolt, h: t + 2, z: -1 }).rotateX(-90).translate((bw - t) / 2, 0, p.width / 2)) };
  }
};
