/* Extrusion cable clip — snaps into the slot and holds a cable bundle. */
export default {
  id: 'replimat.ext-cable-clip', name: 'Extrusion cable clip', version: '1.0.0', author: 'Replimat', category: 'Aluminium extrusion',
  description: 'Clip that pushes into an extrusion slot and holds a cable or bundle.',
  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9.5 5.5a5 5 0 1 0 5 0"/><path d="M10 16v3h-1l1 2h4l1-2h-1v-3"/></svg>',
  params: {
    series: ['2020', '3030', '4040'],
    cable: { default: 6, label: 'Bundle Ø' },
    width: 8,
    wall: { default: 1.6, step: 0.1 }
  },
  summary: p => p.series + ' · cable Ø' + p.cable,
  build(p, kit) {
    const E = { '2020': { slot: 6.2, lip: 1.8 }, '3030': { slot: 8.2, lip: 2.2 }, '4040': { slot: 8.2, lip: 4.3 } }[p.series];
    const R = p.cable / 2, w = p.wall, yc = 1.2 + R + w - 0.2, nw = E.slot - 0.3, lip = E.lip, bw = (E.slot + 1.2) / 2, W = p.width;
    const ex = o => kit.extrude(o, { height: W });
    const ring = ex(kit.circle(2 * (R + w), { y: yc })).subtract(ex(kit.circle(2 * R, { y: yc })).translate(0, 0, 0), kit.box(p.cable * 0.7, R + w + 2, W + 2).translate(-p.cable * 0.35, yc, -1));
    const barb = [[-nw / 2, -lip - 2.6], [nw / 2, -lip - 2.6], [bw, -lip - 0.9], [bw, -lip - 0.3], [-bw, -lip - 0.3], [-bw, -lip - 0.9]];
    const clip = kit.union(ring, ex(kit.rect(Math.max(E.slot + 4, 2 * R), 1.2, { y: 0.6 })), ex(kit.rect(nw, lip + 0.4, { y: -lip / 2 + 0.1 })), ex(barb))
      .subtract(kit.box(1.2, lip + 3, W + 2).translate(-0.6, -lip - 3, -1));
    return { cable_clip: clip };
  }
};
