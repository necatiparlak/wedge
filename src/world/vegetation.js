// Trees, shrubs, hanging growth and grass. Everything is instanced.
import * as THREE from 'three';
import { rng, noise2, smoothstep } from './noise.js';
import { outline, terrainHeight, pathDistance } from './layout.js';
import { Soup, tubeSoup, trs, prismSoup } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Atlas cells in foliage.webp (4 x 2)
const CELL = { leafA: [0, 1], leafB: [1, 1], pine: [2, 1], vine: [3, 1], grass: [0, 0], flower: [1, 0], fern: [2, 0], shrub: [3, 0] };

export function card(s, c, right, up, w, h, cell, nrm) {
  const [cx, cy] = CELL[cell] ?? cell, e = 0.006, u0 = cx / 4 + e, u1 = (cx + 1) / 4 - e, v0 = cy / 2 + e, v1 = (cy + 1) / 2 - e;
  const P = (a, b) => c.clone().addScaledVector(right, a * w * 0.5).addScaledVector(up, b * h * 0.5);
  const pts = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], n = pts.map((p) => (nrm ? nrm(p) : V(0, 1, 0)).toArray());
  s.quad(...pts.map((p) => p.toArray()), n[0], n[1], n[2], n[3], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
}

export function cluster(s, R, c, rad, n, size, cell) {
  const nrm = (p) => p.clone().sub(c).divide(V(rad.x, rad.y, rad.z)).normalize().add(V(0, 0.45, 0)).normalize();
  for (let i = 0; i < n; i++) {
    const d = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), k = 0.45 + 0.55 * Math.cbrt(R());
    const p = c.clone().add(V(d.x * rad.x, d.y * rad.y, d.z * rad.z).multiplyScalar(k));
    const f = d.clone().add(V(R() - 0.5, R() - 0.5 + 0.35, R() - 0.5).multiplyScalar(0.9)).normalize();
    const right = f.clone().cross(V(R() - 0.5, 1, R() - 0.5)).normalize(), up = right.clone().cross(f), sz = size * (0.75 + R() * 0.6);
    card(s, p, right, up, sz, sz, cell, nrm);
  }
}

function makeTree(kind, seed) {
  const R = rng(seed), wood = new Soup(), leaf = new Soup(), ends = [];
  const add = (a) => { wood.p.push(...a.p); wood.n.push(...a.n); wood.u.push(...a.u); };
  const limb = (from, dir, len, r0, r1, bend, n = 6) => {
    const pts = [], rad = [], p = from.clone(), d = dir.clone().normalize();
    for (let i = 0; i <= n; i++) { pts.push(p.clone()); rad.push(r0 + (r1 - r0) * (i / n)); d.add(V((R() - 0.5) * bend, (R() - 0.42) * bend * 0.6, (R() - 0.5) * bend)).normalize(); p.addScaledVector(d, len / n); }
    add(tubeSoup(pts, rad, 7)); return { end: pts[n], dir: d, pts };
  };
  if (kind === 'pine') {
    const H = 7.5 + R() * 3.5, lean = V((R() - 0.5) * 0.35, 1, (R() - 0.5) * 0.35);
    const t = limb(V(0, -0.6, 0), lean, H, 0.32, 0.13, 0.22, 9);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R(), out = 1.7 + R() * 1.6, from = t.pts[5 + (i % 4)];
      const b = limb(from, V(Math.cos(a), 0.75, Math.sin(a)), out * 1.25, 0.1, 0.035, 0.25, 4); ends.push(b.end);
      cluster(leaf, R, b.end.clone().add(V(0, 0.35, 0)), V(1.85, 0.5, 1.85), 40, 1.12, 'pine');
    }
    cluster(leaf, R, t.end.clone().add(V(0, 0.4, 0)), V(2.2, 0.65, 2.2), 56, 1.15, 'pine');
  } else if (kind === 'broad') {
    const H = 2.6 + R() * 1.4, t = limb(V(0, -0.5, 0), V((R() - 0.5) * 0.3, 1, (R() - 0.5) * 0.3), H, 0.26, 0.15, 0.25, 6), n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R() * 0.8, b = limb(t.pts[4 + (i % 3)], V(Math.cos(a), 0.7 + R() * 0.8, Math.sin(a)), 1.7 + R() * 1.1, 0.11, 0.04, 0.35, 4); ends.push(b.end);
      cluster(leaf, R, b.end, V(1.45, 1.1, 1.45), 46, 0.9, i % 2 ? 'leafA' : 'leafB');
    }
    cluster(leaf, R, t.end.clone().add(V(0, 1.5, 0)), V(1.7, 1.35, 1.7), 64, 0.95, 'leafA');
  } else if (kind === 'dead') {
    const grow = (from, dir, len, r, lvl) => {
      const b = limb(from, dir, len, r, r * 0.55, 0.42, 6); if (lvl === 0) return;
      const k = 2 + (R() < 0.6 ? 1 : 0);
      for (let i = 0; i < k; i++) { const d = b.dir.clone().add(V(R() - 0.5, R() * 0.5 - 0.1, R() - 0.5).multiplyScalar(1.9)); grow(b.pts[Math.min(6, 3 + i + Math.floor(R() * 2))], d, len * (0.55 + R() * 0.2), r * 0.5, lvl - 1); }
    };
    grow(V(0, -0.5, 0), V((R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5), 3.4 + R(), 0.27, 4);
  } else if (kind === 'shrub') {
    cluster(leaf, R, V(0, 0.45, 0), V(0.85, 0.55, 0.85), 26, 0.85, 'shrub');
  } else if (kind === 'fern') {
    for (let i = 0; i < 4; i++) { const a = i * 0.785; card(leaf, V(0, 0.42, 0), V(Math.cos(a), 0, Math.sin(a)), V(0, 1, 0), 1.3, 0.95, 'fern'); }
  }
  if (kind === 'pine' || kind === 'broad') { // roots that grip the ground, twigs that carry the leaves; own random numbers, so the trees keep their shape
    const Q = rng(seed * 7 + 3), pine = kind === 'pine', r = pine ? 0.32 : 0.26;
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + Q() * 0.7, l = 0.55 + Q() * 0.75, c = Math.cos(a), s = Math.sin(a); add(tubeSoup([V(c * r * 0.35, 0.75, s * r * 0.35), V(c * r * 0.95, 0.24, s * r * 0.95), V(c * (r + l * 0.5), 0.05, s * (r + l * 0.5)), V(c * (r + l), -0.16, s * (r + l))], [r * 0.42, r * 0.40, r * 0.26, 0.02], 6)); }
    for (const e of ends) for (let i = 0; i < 5; i++) { const a = Q() * 6.283, d = V(Math.cos(a), 0.15 + Q() * 0.7, Math.sin(a)).normalize(), l = (pine ? 1.25 : 0.95) * (0.6 + Q() * 0.5), m = e.clone().addScaledVector(d, l * 0.55).add(V(0, 0.08, 0)); add(tubeSoup([e, m, e.clone().addScaledVector(d, l)], [0.032, 0.02, 0.006], 4)); }
  }
  return { wood, leaf };
}

const RECIPE = {
  hub: { pine: 12, broad: 15, shrub: 96, fern: 90 }, threshold: { pine: 6, shrub: 18, fern: 14 },
  arena: { broad: 8, pine: 3, shrub: 20, fern: 10 }, block: { pine: 4, dead: 3, shrub: 8, fern: 8 },
  cubes: { broad: 11, shrub: 26, fern: 12 }, tilt: { dead: 11, shrub: 6, fern: 8 },
  foundry: { pine: 9, shrub: 22, fern: 18 }, soft: { broad: 12, shrub: 34, fern: 26 },
};

export function plant(islands, masks, mats, group, colliderBuilder, density = 1, own = {}) {
  const R = rng(909), bins = {}, spot = [], spots = {}; // own: materials for single islands
  for (const isl of islands) {
    const mask = masks[isl.id].userData;
    for (const [kind, n] of Object.entries(RECIPE[isl.id] ?? {})) {
      const tree = kind !== 'shrub' && kind !== 'fern';
      let placed = 0;
      for (let tries = 0; placed < n && tries < n * 60; tries++) {
        const a = R() * 6.283, ux = Math.sin(a), uz = Math.cos(a), rim = outline(isl, ux, uz), d = rim * ((tree ? 0.56 : 0.4) + R() * (tree ? 0.34 : 0.52)), x = ux * d, z = uz * d;
        if (isl.id === 'hub' && d < 37) continue;
        const [p, , b] = mask.sample(x, z);
        if (p > 0.05 || b > (tree ? 0.02 : 0.3) || pathDistance(isl, x, z) < (tree ? 2.2 : 0.7)) continue;
        if (tree && spot.some((s) => Math.hypot(s[0] - x - isl.x, s[1] - z - isl.z) < 3.6)) continue;
        const open = tree && isl.id === 'foundry' && Math.hypot(x * Math.cos(isl.yaw) - z * Math.sin(isl.yaw) - 8, x * Math.sin(isl.yaw) + z * Math.cos(isl.yaw) - 30) < 10; // keeps the view from the landing to the QUESO house
        if (tree) spot.push([x + isl.x, z + isl.z]);
        const v = `${kind}${Math.floor(R() * (tree ? 3 : 2))}`, s = 0.8 + R() * 0.5, y = isl.y + terrainHeight(isl, x, z);
        const M = trs(x + isl.x, y - 0.03, z + isl.z, R() * 6.283).scale(V(s, s, s)); if (open) { placed++; continue; } ((bins[own[isl.id] ? isl.id : ''] ??= {})[v] ??= []).push(M); (spots[isl.id] ??= []).push({ kind, m: M }); placed++;
        if (tree) colliderBuilder.add(null, prismSoup([[-0.28, -0.28], [0.28, -0.28], [0.28, 0.28], [-0.28, 0.28]], 3), trs(x + isl.x, y + 1.4, z + isl.z, 0, Math.PI / 2));
      }
    }
  }
  for (const isl of islands) for (const { v, m } of isl.garden?.plants ?? []) ((bins[''] ??= {})[v] ??= []).push(m);
  const shapes = {}; for (const [id, set] of Object.entries(bins)) for (const [v, list] of Object.entries(set)) {
    const kind = v.slice(0, -1), t = (shapes[v] ??= makeTree(kind, 40 + v.charCodeAt(v.length - 1) * 13 + kind.length * 7)), mm = own[id] ?? mats;
    for (const [k, mat] of [['wood', mm.bark], ['leaf', mm.leaves]]) {
      if (!t[k].p.length) continue;
      const m = new THREE.InstancedMesh(t[k].toGeometry(), mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x));
      m.name = `Plant_${id}${v}_${k}`; m.castShadow = true; m.receiveShadow = true; m.computeBoundingSphere(); group.add(m);
    }
  }
  // Growth spilling over the rims
  const vine = new Soup(); card(vine, V(0, -1.0, 0.1), V(1, 0, 0), V(0, 1, 0.12).normalize(), 2.6, 3.0, 'vine', () => V(0, 0.4, 1).normalize());
  const vm = [];
  for (const isl of islands) for (let i = 0; i < (isl.id === 'tilt' || isl.id === 'block' ? 16 : 46); i++) {
    const a = R() * 6.283, ux = Math.sin(a), uz = Math.cos(a), rim = outline(isl, ux, uz) - 0.15; if (pathDistance(isl, ux * rim, uz * rim) < 1.4) continue;
    if (noise2(ux * 3 + isl.seed, uz * 3) < -0.15) continue;
    const s = 0.7 + R() * 0.9; vm.push(trs(isl.x + ux * rim, isl.y + terrainHeight(isl, ux * rim, uz * rim) + 0.2, isl.z + uz * rim, a + (R() - 0.5) * 0.7).scale(V(s, s * (0.8 + R() * 0.7), s)));
  }
  for (const isl of islands) vm.push(...(isl.garden?.ivy ?? []));
  const vi = new THREE.InstancedMesh(vine.toGeometry(), mats.leaves, vm.length); vm.forEach((x, i) => vi.setMatrixAt(i, x)); vi.name = 'Plant_vines'; vi.receiveShadow = true; vi.castShadow = true; vi.computeBoundingSphere(); group.add(vi);

  // Grass, one instanced mesh per island so distant islands can be skipped.
  const tuft = (cell) => { const s = new Soup(); for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; card(s, V(0, 0.5, 0), V(Math.cos(a), 0, Math.sin(a)), V(0, 1, 0), 1.15, 1, cell); } return s.toGeometry(); };
  const gG = tuft('grass'), gF = tuft('flower'), fields = [];
  for (const isl of islands) {
    const mask = masks[isl.id].userData, sparse = { tilt: 0.5, block: 0.35, arena: 0.8 }[isl.id] ?? 1, lists = [[], []], n = Math.round(Math.PI * isl.r * isl.r * 4.2 * density * sparse);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * isl.r * 1.12, x = Math.sin(a) * d, z = Math.cos(a) * d;
      if (d > outline(isl, Math.sin(a), Math.cos(a)) - 0.3 || (isl.id === 'hub' && d < 34.6)) continue;
      const [p, g, b] = mask.sample(x, z); if (p > 0.3 || g > 0.2) continue;
      const w = noise2(x * 0.13 + isl.seed, z * 0.13); if (w < -0.3 + R() * 0.5 && b < 0.05) continue;
      const h = (0.26 + 0.34 * R() + 0.25 * smoothstep(-0.2, 0.8, w)) * (1 - p) * (1 + b * 0.8), fl = R() < (isl.id === 'soft' ? 0.16 : 0.035);
      lists[fl ? 1 : 0].push(trs(x + isl.x, isl.y + terrainHeight(isl, x, z) - 0.04, z + isl.z, R() * 6.283).scale(V(0.75 + R() * 0.5, fl ? h * 1.25 : h, 0.75 + R() * 0.5)));
    }
    const Q = rng(isl.seed * 31 | 0); for (const { kind, m } of spots[isl.id] ?? []) if (kind !== 'fern') { // longer grass where nobody walks: around trunks and shrubs
      const cx = m.elements[12] - isl.x, cz = m.elements[14] - isl.z, c = Math.round((kind === 'shrub' ? 9 : 16) * density * sparse); for (let i = 0; i < c; i++) { const a = Q() * 6.283, d = (kind === 'shrub' ? 0.7 : 0.35) + Q() * 1.1, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d, [p, g] = mask.sample(x, z); if (p > 0.15 || g > 0.2) continue; lists[0].push(trs(x + isl.x, isl.y + terrainHeight(isl, x, z) - 0.04, z + isl.z, Q() * 6.283).scale(V(0.7 + Q() * 0.4, 0.5 + Q() * 0.42, 0.7 + Q() * 0.4))); } }
    for (const { flower, m } of isl.garden?.grass ?? []) lists[flower ? 1 : 0].push(m);
    lists.forEach((l, i) => {
      if (!l.length) return; const m = new THREE.InstancedMesh(i ? gF : gG, (own[isl.id] ?? mats).grass, l.length); l.forEach((x, k) => m.setMatrixAt(k, x));
      m.name = `Grass_${isl.id}_${i}`; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.island = isl; group.add(m); fields.push(m);
    });
  }
  return { spots, update(cam) { for (const f of fields) { const i = f.userData.island; f.visible = Math.hypot(cam.x - i.x, cam.y - i.y, cam.z - i.z) < i.r + 105; } } };
}
