/* Replimat plugin — one file that describes a parametric part.
 *
 *   export default {
 *     name: 'Spacer',                                  // also: id, version, description, author, icon (<svg>)
 *     params: { length: 20, shape: ['round', 'hex'], bolt: false },
 *     build: (p, kit, ctx) => ({ spacer: kit.cylinder({ d: 10, h: p.length }) })
 *   }
 *
 * Install it from the Plugins tab or drop the .js on the window. “Live edit…” links the file instead:
 * every save reloads it, keeping your settings and view. Plugins run in a sandbox — no page, no
 * network, no storage. Units are mm, Z is up, the print bed is z = 0, sizes are DIAMETERS (Ø).
 * Editor autocomplete: Plugins tab → Types saves replimat.d.ts; keep it next to this file.
 *
 * params — the sidebar. The default decides the control:
 *   length: 20                  a number (label "Length"; unit, icon and step guessed from the name)
 *   shape: ['round', 'hex']     a choice (the first is the default)
 *   bolt: false                 on / off
 *   label: 'Hello'              a text box
 *   clearance: 'fit'            a number that starts at the Printer fit (Plugins tab), so parts fit first time
 *   hole: { default: 3.2, label: 'Hole Ø', min: 0, max: 20, step: 0.1, unit, icon, group, help,
 *           when: p => p.bolt }     the full form: any of these, all optional
 *
 * build(p, kit, ctx) returns the parts:
 *   a Solid  ·  { name: solid }  ·  { name: [solid, solid] }  ·  { name: { solid, at: [x, y, z] } }
 *   Keys name the STL files. The same Solid more than once exports once with a quantity (spacer_x3.stl).
 *   at only places a part in the preview. ctx.mode is the arrangement picked under the view (see modes).
 *
 * The blueprint is automatic: Front, Top and Right are traced from the model, and each number param
 * that sets a size you can measure (a width, a height, a hole Ø, a step) becomes an editable dimension.
 * Params that change the part some other way (counts, fits) get a callout. Steer it with
 *   dims: { od: 'top', fit: false }     only in these views / never
 *
 * Optional:  category: 'Brackets & mounts'   groups the plugin in the list
 *            guard(p, kit) → p    fix values before building (e.g. keep a hole inside its wall)
 *            summary(p) → string   the card's subtitle
 *            modes: [{ value, label, icon }]   arrangement buttons under the view
 *
 * kit — 2D outlines are arrays of [x, y]:
 *   circle(d, {x, y, segments})   rect(w, h, {x, y, radius})   polygon(n, d, {rotate})   hexagon(acrossFlats)
 *   slot(w, l)   polar(t => radius)   gear({ teeth, module, pressureAngle, backlash })   move2(o, dx, dy)   rotate2(o, deg)
 * kit — solids (all closed, so they work with booleans):
 *   extrude(outline, { height, z, holes: [outline…], twist, scaleTop })   revolve([[r, z], …])
 *   cylinder({ d, d2, h, z })   prism(sides, d, h)   box(w, d, h, { center, radius })   tube({ od, id, h })   sphere({ d })
 *   bolt({ size: 'M6', length, head: 'hex' | 'dome' | 'cylinder' | 'flat' })   nut({ size, clearance, round })
 *   threadedRod({ size, length })   washer({ size })   iso('M6') → { d, pitch, af, headH, nutH, … }
 *   union(a, b, …)   difference(a, b, …)   intersection(a, b, …)   hull(a, b, …)
 *   offset(outline, d, { join: 'round' | 'miter' | 'square' })   grow (+) or shrink (−) an outline;
 *       offset(offset(o, r), -r) fillets inside corners, offset(offset(o, -r), r) rounds outside ones
 *   text('Hello', { size, height, z, align: 'center' | 'left' | 'right', valign, spacing })   raised letters;
 *       size is the capital height; textWidth(str, { size }) measures a line.   fit → the printer fit
 *   mesh() → { wall(loop, z0, z1, { inward }), cap(outline, holes, z, up), tri, quad, solid() }   surfaces by hand
 * Solid:
 *   .subtract(…)  .union(…)  .intersect(…)  .hull()        exact booleans (Manifold); return a new solid
 *   .translate(x, y, z)  .rotateX/Y/Z(deg)  .scale(s)  .mirror('x')  .clone()  .bounds()   change it in place
 *   Let cutters poke out past the faces they cut (z: -1, h: height + 2) for clean holes.
 *
 * Plugins written for the first version (parts(), a list of params, blueprint()) still work.
 */
