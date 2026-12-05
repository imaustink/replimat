/* Mesh checks shared by the unit and browser tests. A mesh is a flat triangle list:
 * [ax,ay,az, bx,by,bz, cx,cy,cz, …] (what geo-core's MB builds and what an STL holds). */

/* Every directed edge a→b must be matched by exactly one b→a somewhere else: then the surface is
 * closed (no holes) and consistently wound. Overlapping closed shells (a bolt head and its shank)
 * still pass, which is what a slicer needs. Vertices are compared after rounding to `q` mm.
 * Self-contained (no outside references): it is also run inside the page by App.previewStats(). */
export function meshStats(pos, q = 1e-4) {
  const nv = pos.length / 3, nt = pos.length / 9;
  /* vertex ids: rounded coordinates in an open-addressing hash table (much faster than string keys) */
  let cap = 1; while (cap < nv * 2) cap <<= 1;
  const mask = cap - 1, slot = new Int32Array(cap).fill(-1), keys = new Int32Array(nv * 3), ids = new Int32Array(nv);
  let count = 0, nonFinite = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) { nonFinite++; ids[v] = -1; continue; }
    if (x < min[0]) min[0] = x; if (x > max[0]) max[0] = x;
    if (y < min[1]) min[1] = y; if (y > max[1]) max[1] = y;
    if (z < min[2]) min[2] = z; if (z > max[2]) max[2] = z;
    const a = Math.round(x / q) | 0, b = Math.round(y / q) | 0, c = Math.round(z / q) | 0;
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & mask;
    for (;;) {
      const s = slot[h];
      if (s < 0) { slot[h] = count; keys[count * 3] = a; keys[count * 3 + 1] = b; keys[count * 3 + 2] = c; ids[v] = count++; break; }
      if (keys[s * 3] === a && keys[s * 3 + 1] === b && keys[s * 3 + 2] === c) { ids[v] = s; break; }
      h = (h + 1) & mask;
    }
  }
  /* edge balance: +1 for a→b, −1 for b→a; a closed, consistently wound mesh ends with every count at 0 */
  const open = new Map(), K = 2 ** 26;
  let volume = 0, degenerate = 0;
  for (let t = 0; t < nt; t++) {
    const i = ids[t * 3], j = ids[t * 3 + 1], k = ids[t * 3 + 2];
    if (i < 0 || j < 0 || k < 0) continue;
    if (i === j || j === k || i === k) { degenerate++; continue; }
    for (const [a, b] of [[i, j], [j, k], [k, i]]) {
      const back = b * K + a, n = open.get(back);
      if (n) { if (n === 1) open.delete(back); else open.set(back, n - 1); }
      else { const f = a * K + b; open.set(f, (open.get(f) || 0) + 1); }
    }
    const o = t * 9, ax = pos[o], ay = pos[o + 1], az = pos[o + 2], bx = pos[o + 3], by = pos[o + 4], bz = pos[o + 5], cx = pos[o + 6], cy = pos[o + 7], cz = pos[o + 8];
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  let openEdges = 0; for (const n of open.values()) openEdges += n;
  return { triangles: nt, openEdges, degenerate, nonFinite, volume, size: max.map((m, i) => m - min[i]), min, max };
}

/* numbers rounded for golden snapshots: enough to catch a real change, not float noise */
export function summary(pos) {
  const s = meshStats(pos), r = (x, d = 2) => +x.toFixed(d);
  return { triangles: s.triangles, volume: r(s.volume, 1), size: s.size.map(x => r(x)) };
}

/* binary STL → { header, count, pos: Float32Array, normals: Float32Array } */
export function parseStl(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length < 84) throw new Error('STL shorter than its header');
  const count = dv.getUint32(80, true);
  if (u8.length !== 84 + count * 50) throw new Error(`STL size ${u8.length} ≠ 84 + 50 × ${count}`);
  const pos = new Float32Array(count * 9), normals = new Float32Array(count * 3);
  for (let t = 0, o = 84; t < count; t++, o += 50) {
    for (let j = 0; j < 3; j++) normals[t * 3 + j] = dv.getFloat32(o + j * 4, true);
    for (let j = 0; j < 9; j++) pos[t * 9 + j] = dv.getFloat32(o + 12 + j * 4, true);
  }
  return { header: u8.slice(0, 80), count, pos, normals };
}

/* store-only ZIP (what the app writes) → [{ name, data: Uint8Array, crc }] */
export function parseZip(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), out = [];
  let o = 0;
  while (o + 4 <= u8.length && dv.getUint32(o, true) === 0x04034b50) {
    const method = dv.getUint16(o + 8, true), crc = dv.getUint32(o + 14, true), size = dv.getUint32(o + 18, true);
    const nlen = dv.getUint16(o + 26, true), xlen = dv.getUint16(o + 28, true);
    if (method !== 0) throw new Error('compressed ZIP entries are not expected');
    const name = new TextDecoder().decode(u8.subarray(o + 30, o + 30 + nlen)), start = o + 30 + nlen + xlen;
    out.push({ name, crc, data: u8.slice(start, start + size) });
    o = start + size;
  }
  if (dv.getUint32(u8.length - 22, true) !== 0x06054b50) throw new Error('ZIP has no end-of-central-directory record');
  if (dv.getUint16(u8.length - 12, true) !== out.length) throw new Error('ZIP central directory count does not match');
  return out;
}

export function crc32(u8) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) { c ^= u8[i]; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; }
  return (c ^ 0xFFFFFFFF) >>> 0;
}
