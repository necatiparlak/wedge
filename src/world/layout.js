// Single source of truth for where everything is. 1 unit = 1 metre.
import { noise2, clamp, smoothstep } from './noise.js';

const D = Math.PI / 180;

export const CLOUD_LEVEL = -72;

export const REGIONS = [
  { id: 'arena', index: 0, name: 'STALLIONS', line: 'Spor İletişimi', a: 52, dist: 138, y: -5, r: 42 },
  { id: 'block', index: 1, name: 'FASHION', line: 'Junior Crime', a: 103, dist: 142, y: 9, r: 38 },
  { id: 'cubes', index: 2, name: 'TAK! TUK! KARE', line: 'Çocuk Kitabı', a: 152, dist: 146, y: 16, r: 38 },
  { id: 'tilt', index: 3, name: 'İHMAL', line: 'Erişilebilirlik', a: -152, dist: 146, y: 20, r: 39 },
  { id: 'foundry', index: 4, name: 'QUESO', line: 'Deneysel Tipografi', a: -103, dist: 142, y: 6, r: 40 },
  { id: 'soft', index: 5, name: 'CICI BEBE', line: 'Ambalaj Tasarımı', a: -52, dist: 138, y: -3, r: 38 },
];

export const ISLANDS = [
  { id: 'hub', name: 'THE FORUM', line: 'Six rings, one wedge', a: 0, dist: 0, y: 0, r: 52, depth: 74 },
  { id: 'threshold', name: 'Threshold', line: '', a: 0, dist: 166, y: 8, r: 27, depth: 44 },
  ...REGIONS.map((r) => ({ ...r, depth: 50 + (r.index % 3) * 7 })),
];

for (const [i, isl] of ISLANDS.entries()) {
  isl.seed = 11 + i * 17.3;
  isl.x = isl.dist * Math.sin(isl.a * D);
  isl.z = isl.dist * Math.cos(isl.a * D);
  // Local +Z of an island's architecture always points at the hub.
  isl.yaw = isl.id === 'hub' ? 0 : isl.a * D + Math.PI;
  isl.cuts = [];
  isl.paths = [];
}
export const byId = Object.fromEntries(ISLANDS.map((i) => [i.id, i]));

export const BRIDGES = [
  { a: 'threshold', b: 'hub', type: 'grand' },
  { a: 'arena', b: 'hub', type: 'frames', region: 'arena' },
  { a: 'block', b: 'hub', type: 'shards', region: 'block' },
  { a: 'cubes', b: 'hub', type: 'slab', region: 'cubes' },
  { a: 'tilt', b: 'hub', type: 'slab', region: 'tilt' },
  { a: 'foundry', b: 'hub', type: 'frames', region: 'foundry' },
  { a: 'soft', b: 'hub', type: 'arches', region: 'soft' },
  { a: 'arena', b: 'block', type: 'slab' },
  { a: 'block', b: 'cubes', type: 'frames' },
  { a: 'cubes', b: 'tilt', type: 'shards' },
  { a: 'tilt', b: 'foundry', type: 'slab' },
  { a: 'foundry', b: 'soft', type: 'arches' },
];

// Each bridge lands on a planar cut in the island rim.
for (const br of BRIDGES) {
  const A = byId[br.a], B = byId[br.b];
  const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz);
  const ux = dx / len, uz = dz / len;
  const da = A.r * 0.93, db = B.r * 0.93;
  A.cuts.push({ x: ux, z: uz, d: da });
  B.cuts.push({ x: -ux, z: -uz, d: db });
  br.p0 = { x: A.x + ux * da, y: A.y, z: A.z + uz * da };
  br.p1 = { x: B.x - ux * db, y: B.y, z: B.z - uz * db };
  br.width = br.type === 'grand' ? 7 : 4.6;
  const inner = (isl) => (isl.id === 'hub' ? 30 : isl.id === 'threshold' ? 0 : 9);
  A.paths.push({ x0: ux * da, z0: uz * da, x1: ux * inner(A), z1: uz * inner(A), w: br.width * 0.5 });
  B.paths.push({ x0: -ux * db, z0: -uz * db, x1: -ux * inner(B), z1: -uz * inner(B), w: br.width * 0.5 });
}

/** Rim radius of an island in world-aligned direction (ux, uz). */
export function outline(isl, ux, uz) {
  let r = isl.r * (1 + 0.16 * noise2(ux * 1.7 + isl.seed, uz * 1.7) + 0.06 * noise2(ux * 6 + isl.seed, uz * 6 + 9));
  r = Math.max(r, isl.r * 0.9);
  for (const c of isl.cuts) {
    const k = ux * c.x + uz * c.z;
    if (k > 0.05) r = Math.min(r, c.d / k);
  }
  return r;
}

export function pathDistance(isl, x, z) {
  let best = 1e9;
  for (const p of isl.paths) {
    const dx = p.x1 - p.x0, dz = p.z1 - p.z0;
    const t = clamp(((x - p.x0) * dx + (z - p.z0) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - p.x0 - dx * t, z - p.z0 - dz * t) - p.w);
  }
  return best;
}

/** Rectangular pits in an island's own frame. */
byId.tilt.pits = [{ x0: -13, x1: 13, z0: 0, z1: 20.8, depth: 9.6 }];
byId.soft.pits = [{ x0: -3.7, x1: 3.7, z0: -2.5, z1: 4.9, depth: 1.9 }];

/** Terrain height relative to island.y; x and z are world-aligned offsets from the island centre. */
export function terrainHeight(isl, x, z) {
  const d = Math.hypot(x, z) || 1e-6;
  const rim = outline(isl, x / d, z / d);
  const t = d / rim;
  const path = smoothstep(0.3, 5, pathDistance(isl, x, z));
  let flat = path;
  for (const p of isl.pads ?? []) flat = Math.min(flat, smoothstep(0, 4.5, Math.hypot(x - p.x, z - p.z) - p.r));
  const wild = smoothstep(0.66, 0.92, t) * flat;
  let h = wild * (0.5 + 1.1 * noise2(x * 0.09 + isl.seed, z * 0.09) + 0.45 * noise2(x * 0.28, z * 0.28 + isl.seed));
  h += 0.05 * noise2(x * 0.5, z * 0.5) * flat;
  h -= 0.7 * smoothstep(0.955, 1, t) * path; // eroded lip
  if (isl.relief) h += isl.relief(x, z);
  if (isl.id === 'hub' && d < 34) h = -0.35;
  for (const p of isl.pits ?? []) { const c = Math.cos(isl.yaw), s = Math.sin(isl.yaw), lx = x * c - z * s, lz = x * s + z * c, e = Math.min(lx - p.x0, p.x1 - lx, lz - p.z0, p.z1 - lz); h -= p.depth * smoothstep(0.1, 2.0, e); }
  return h;
}
