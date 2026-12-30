// The broken floor of The Tilt: a grid of slabs over a pit. Walkable cells always connect; everything else is
// closed by invisible walls, so nobody can fall and nobody can be cut off.
import { BRIDGES, byId } from './layout.js';
import { trs, tubeSoup, prismSoup } from './kit.js';
import { rng } from './noise.js';
import * as THREE from 'three';

export const CELL = 2.6, X0 = -13, Z0 = 20.8;
/** Rows run from the hub side (z = 20.8) towards the hall (z = 0).  # floor  T floor with tactile path  x fragile, falls  . void */
export const MAP = [
  '####.T####',
  '#..##T#..#',
  '#x.#.T.x##',
  '##.x.T##.#',
  '.#..#T.#x#',
  'T##.xT#x#T',
  'T.###T#.TT',
  'TTTTTTTTT#',
];
export const cell = (c, r) => MAP[r]?.[c] ?? '#', walk = (c, r) => cell(c, r) === '#' || cell(c, r) === 'T';
export const centre = (c, r) => [X0 + (c + 0.5) * CELL, Z0 - (r + 0.5) * CELL];
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Every walkable cell must be reachable from outside. Used by the tests. */
export function reachable() {
  const seen = new Set(), q = []; const push = (c, r) => { const k = `${c},${r}`; if (c >= 0 && r >= 0 && c < 10 && r < 8 && walk(c, r) && !seen.has(k)) { seen.add(k); q.push([c, r]); } };
  push(5, 0); while (q.length) { const [c, r] = q.pop(); push(c + 1, r); push(c - 1, r); push(c, r + 1); push(c, r - 1); } let all = 0; for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) if (walk(c, r)) all++; return { reached: seen.size, all };
}

/** Where a neighbour's bridge lands, in the frame of the region. */
export function landing(id, from) {
  const isl = byId[id], br = BRIDGES.find((q) => (q.a === from && q.b === id) || (q.b === from && q.a === id)), p = br.a === id ? br.p0 : br.p1, x = p.x - isl.x, z = p.z - isl.z, c = Math.cos(isl.yaw), s = Math.sin(isl.yaw); return [x * c - z * s, x * s + z * c];
}

/** A run of yellow guiding plates. y may be a function of the distance along the run. */
export function tactile(b, x0, z0, x1, z1, y = 0.05) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.62)), d = L / n, h = typeof y === 'function' ? y : () => y;
  for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, a = h((k - 0.5 / n) * L), e = h((k + 0.5 / n) * L); b.within(trs(x0 + (x1 - x0) * k, (a + e) / 2, z0 + (z1 - z0) * k, Math.atan2(x1 - x0, z1 - z0), -Math.atan2(e - a, d)), () => { b.box('tactile_base', 0, -0.02, 0, 0.66, 0.035, d - 0.03, { c: 0, nc: true }); for (let j = -1.5; j <= 1.5; j++) b.box('tactile', j * 0.155, 0.015, 0, 0.055, 0.018, d - 0.1, { c: 0, nc: true }); }); }
}

export function buildTiltGround(b) {
  const R = rng(404), W = CELL * 10, D = CELL * 8, mid = Z0 - D / 2;
  // Apron hides the lip of the pit
  for (const [x, z, w, d] of [[0, Z0 + 1.3, W + 5.2, 2.6], [0, Z0 - D - 1.3, W + 5.2, 2.6], [-W / 2 - 1.3, mid, 2.6, D], [W / 2 + 1.3, mid, 2.6, D]]) b.box('concrete', x, -1.6, z, w, 1.65, d, { c: 0.03 });
  for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) {
    const [x, z] = centre(c, r); if (!walk(c, r)) continue; const th = 0.35 + R() * 0.5; b.box(R() < 0.3 ? 'board' : 'concrete', x, 0.05 - th, z, CELL - 0.03, th, CELL - 0.03, { c: 0.03 });
    if (R() < 0.45) b.box('board', x + (R() - 0.5) * 0.8, -11, z + (R() - 0.5) * 0.8, 0.7 + R() * 0.5, 11 - th, 0.7 + R() * 0.4, { nc: true });
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc > 9 || rr > 7 || walk(cc, rr)) continue;
      const ex = x + dc * CELL / 2, ez = z - dr * CELL / 2, h = CELL / 2; b.barrier(ex - Math.abs(dr) * h, ez - Math.abs(dc) * h, ex + Math.abs(dr) * h, ez + Math.abs(dc) * h, -1, 5);
      // Torn edge: snapped reinforcement and a ragged lip
      for (let i = 0; i < 3; i++) { const o = (R() - 0.5) * 2.2, l = 0.25 + R() * 0.7, p = V(ex + Math.abs(dr) * o, -0.12 - R() * 0.2, ez + Math.abs(dc) * o); b.add('metal', tubeSoup([p, p.clone().add(V(dc * l * 0.6, 0.02, -dr * l * 0.6)), p.clone().add(V(dc * l, -0.2 * R() - 0.05, -dr * l))], [0.014, 0.014, 0.012], 5), null, null); }
      if (R() < 0.7) b.add('concrete', prismSoup([[-0.8 * R() - 0.3, 0], [0.5 * R() + 0.2, 0], [0.1, 0.5 + R() * 0.3]], th * 0.8), trs(ex, 0.03 - th * 0.45, ez, Math.atan2(dc, -dr) + Math.PI, Math.PI / 2 + 0.05).multiply(trs((R() - 0.5) * 1.4, -0.02, 0)), null);
    }
  }
  // Outer voids are closed on the apron side too
  for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) if (!walk(c, r)) { const [x, z] = centre(c, r), h = CELL / 2; if (c === 0) b.barrier(x - h, z - h, x - h, z + h, -1, 5); if (c === 9) b.barrier(x + h, z - h, x + h, z + h, -1, 5); if (r === 0) b.barrier(x - h, z + h, x + h, z + h, -1, 5); if (r === 7) b.barrier(x - h, z - h, x + h, z - h, -1, 5); }
  // Rubble at the bottom
  for (let i = 0; i < 46; i++) { const s = 0.5 + R() * 1.9; b.box(R() < 0.5 ? 'concrete' : 'board', X0 + 2 + R() * (W - 4), -9.6 + R() * 0.5, Z0 - 2 - R() * (D - 4), s, s * (0.3 + R() * 0.4), s * (0.6 + R() * 0.6), { ry: R() * 6, rx: (R() - 0.5) * 0.9, rz: (R() - 0.5) * 0.9, nc: true }); }
  // Tactile path: from every marked cell to its marked neighbours, and out to the three landings
  for (let r = 0; r < 8; r++) for (let c = 0; c < 10; c++) if (cell(c, r) === 'T') { const [x, z] = centre(c, r); if (c === 5 && r === 5) continue; b.box('tactile_base', x, 0.03, z, 0.66, 0.035, 0.66, { c: 0, nc: true }); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) b.box('tactile', x + i * 0.2, 0.06, z + j * 0.2, 0.09, 0.02, 0.09, { c: 0, nc: true });
    if (cell(c + 1, r) === 'T' && c < 9 && !(c === 4 && r === 5)) { const e = c + 1 === 5 && r === 5 ? 0.9 : 0.36; tactile(b, x + 0.36, z, x + CELL - e, z); } if (r < 7 && cell(c, r + 1) === 'T') { const e = c === 5 && r + 1 === 5 ? 0.9 : 0.36; tactile(b, x, z - 0.36, x, z - CELL + e); } }
  { const [x, z] = centre(5, 5); tactile(b, x, z - 0.9, x, z - CELL + 0.36); }
  const out = (from, c, r, dx, dz) => { const [lx, lz] = landing('tilt', from), [x, z] = centre(c, r), ex = x + dx * 0.36, ez = z + dz * 0.36, kx = x + dx * 3.4, kz = z + dz * 3.4; tactile(b, ex, ez, kx, kz); tactile(b, kx, kz, lx, lz, 0.045); };
  out('cubes', 9, 5, 1, 0); out('foundry', 0, 5, -1, 0); out('hub', 5, 0, 0, 1);
}
