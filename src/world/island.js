// Floating landmasses: terrain top, stratified underside with planar cuts, ground mask, debris.
import * as THREE from 'three';
import { fbm3, noise2, noise3, rng, clamp, smoothstep } from './noise.js';
import { outline, terrainHeight, pathDistance, ISLANDS } from './layout.js';
import { Soup } from './kit.js';

const SEG = 180;

function indexed(pos, idx, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Ground mask: R path, G built footprint, B blurred contact shade. */
export function bakeMask(isl, builder) {
  const N = 256, half = isl.r * 1.22, G = new Float32Array(N * N), S = N / (2 * half);
  const mark = (x, z) => { const i = Math.floor((x + half) * S), j = Math.floor((z + half) * S); if (i >= 0 && j >= 0 && i < N && j < N) G[j * N + i] = 1; };
  const step = 0.7 / S;
  for (const part of builder.parts.values()) {
    const p = part.p;
    for (let i = 0; i < p.length; i += 9) {
      const y0 = Math.min(p[i + 1], p[i + 4], p[i + 7]) - isl.y, y1 = Math.max(p[i + 1], p[i + 4], p[i + 7]) - isl.y;
      if (y0 > 5.4 || y1 < 0.02) continue;
      const ax = p[i] - isl.x, az = p[i + 2] - isl.z, bx = p[i + 3] - isl.x, bz = p[i + 5] - isl.z, cx = p[i + 6] - isl.x, cz = p[i + 8] - isl.z;
      const n = Math.min(160, Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / step) + 1);
      for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
        const a = u / n, b = v / n; mark(ax + (bx - ax) * a + (cx - ax) * b, az + (bz - az) * a + (cz - az) * b);
      }
    }
  }
  let B = G.slice();
  for (let pass = 0; pass < 3; pass++) for (const [sx, sy] of [[1, 0], [0, 1]]) {
    const o = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0; for (let k = -2; k <= 2; k++) s += B[clamp(j + k * sy, 0, N - 1) * N + clamp(i + k * sx, 0, N - 1)];
      o[j * N + i] = s / 5;
    }
    B = o;
  }
  const d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / S - half, z = (j + 0.5) / S - half, k = j * N + i;
    let path = smoothstep(0.7, -0.5, pathDistance(isl, x, z));
    for (const c of isl.plazas ?? []) path = Math.max(path, smoothstep(0.8, -0.6, Math.hypot(x - c.x, z - c.z) - c.r));
    d[k * 4] = path * 255; d[k * 4 + 1] = G[k] * 255; d[k * 4 + 2] = B[k] * 255; d[k * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  t.userData = { half, N, S, data: d };
  t.userData.sample = (x, z) => { const i = clamp(Math.floor((x + half) * S), 0, N - 1), j = clamp(Math.floor((z + half) * S), 0, N - 1), k = (j * N + i) * 4; return [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255]; };
  return t;
}

export function terrainGeometry(isl) {
  const r0 = isl.id === 'hub' ? 15.6 : 0, R = 58, pos = [], idx = [], uv = [];
  for (let i = 0; i <= R; i++) for (let k = 0; k < SEG; k++) {
    const a = (k / SEG) * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a), rim = outline(isl, ux, uz);
    const d = r0 + (rim - r0) * Math.pow(i / R, 0.86), x = ux * d, z = uz * d;
    pos.push(isl.x + x, isl.y + terrainHeight(isl, x, z), isl.z + z); uv.push(x / 4, z / 4);
  }
  for (let i = 0; i < R; i++) for (let k = 0; k < SEG; k++) {
    const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG); idx.push(a, a + SEG, b, b, a + SEG, b + SEG);
  }
  return indexed(pos, idx, uv);
}

export function cliffGeometry(isl, seg = SEG, K = 62) {
  const pos = [], idx = [], uv = [], R = rng(isl.seed * 100), tipA = R() * 6.28, tip = isl.r * 0.22;
  const s = isl.seed;
  for (let i = 0; i <= K; i++) {
    const t = i / K;
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a), rim = outline(isl, ux, uz);
      const drop = isl.depth * (0.72 + 0.42 * noise2(ux * 1.6 + s, uz * 1.6 - s));
      const rimY = terrainHeight(isl, ux * rim, uz * rim);
      let y = rimY - drop * Math.pow(t, 1.05) - (t > 0 ? 0.25 : 0);
      // Layered profile: hard beds stand proud, soft beds are undercut.
      const bed = y * 0.17 + noise3(ux * 2 + s, y * 0.03, uz * 2) * 1.3, fr = bed - Math.floor(bed);
      const ledge = smoothstep(0, 0.12, fr) * (1 - smoothstep(0.55, 1, fr));
      let f = Math.pow(1 - Math.pow(t, 1.35), 0.78) * (1 - 0.10 * smoothstep(0.02, 0.3, t));
      f *= 1 + (ledge - 0.5) * 0.17 * smoothstep(0, 0.06, t);
      const amp = smoothstep(0, 0.12, t) * (1 - t * 0.5);
      let r = rim * f + amp * (6.5 * fbm3(ux * rim * 0.085 + s, y * 0.05, uz * rim * 0.085, 3) + 2.2 * fbm3(ux * rim * 0.32, y * 0.22, uz * rim * 0.32 + s, 3));
      // Vertical chimneys
      r -= amp * 3.2 * Math.pow(1 - Math.abs(noise2(a * 5.1 + s, y * 0.015)), 7);
      r = Math.max(r, 0);
      if (i === K) { r = 0; y = -isl.depth * 1.06; }
      let x = ux * r + Math.sin(tipA) * tip * t * t, z = uz * r + Math.cos(tipA) * tip * t * t;
      for (const c of isl.cuts) { const over = x * c.x + z * c.z - c.d; if (over > 0) { x -= over * c.x; z -= over * c.z; } }
      pos.push(isl.x + x, isl.y + y, isl.z + z); uv.push((a * isl.r) / 9, y / 9);
    }
  }
  for (let i = 0; i < K; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + ((k + 1) % seg); idx.push(a, a + seg, b, b, a + seg, b + seg);
  }
  return indexed(pos, idx, uv);
}

/** Invisible wall around the rim, open where bridges land. */
export function rimBarrier(isl, builder) {
  const n = 120, pts = [];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2, ux = Math.sin(a), uz = Math.cos(a), r = outline(isl, ux, uz) - 1.5;
    pts.push([ux * r, uz * r]);
  }
  const s = new Soup(), sub = 6;
  for (let k = 0; k < n; k++) for (let j = 0; j < sub; j++) {
    const P = (t) => [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t];
    const a = P(j / sub), b = P((j + 1) / sub), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    const open = isl.cuts.some((c, i) => { const along = mx * c.x + mz * c.z, off = Math.abs(mx * c.z - mz * c.x); return along > 0 && off < isl.paths[i].w - 0.12; });
    if (open) continue;
    s.quad([a[0], -4, a[1]], [b[0], -4, b[1]], [b[0], 9, b[1]], [a[0], 9, a[1]], [mx, 0, mz]);
  }
  builder.collide(s, new THREE.Matrix4().makeTranslation(isl.x, isl.y, isl.z));
}

export function rockGeometry(seed, detail = 4) {
  const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, v = new THREE.Vector3();
  const planes = Array.from({ length: 7 }, (_, i) => new THREE.Vector3(noise2(i * 3.1, seed), noise2(seed, i * 5.7), noise2(i * 7.9, seed + 4)).normalize());
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); let r = 1 + 0.28 * fbm3(v.x * 1.4 + seed, v.y * 1.4, v.z * 1.4, 4);
    v.multiplyScalar(r);
    for (const p of planes) { const o = v.dot(p) - 0.74; if (o > 0) v.addScaledVector(p, -o * 0.92); } // cleaved faces
    P.setXYZ(i, v.x, v.y, v.z);
  }
  // Weld for smooth normals
  const key = new Map(), idx = [], pos = [];
  for (let i = 0; i < P.count; i++) {
    const k = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`;
    if (!key.has(k)) { key.set(k, pos.length / 3); pos.push(P.getX(i), P.getY(i), P.getZ(i)); } idx.push(key.get(k));
  }
  return indexed(pos, idx, new Array((pos.length / 3) * 2).fill(0));
}

/** Slowly turning stones around the islands. */
export function createDebris(material, group) {
  const R = rng(5150), sets = [], tmp = new THREE.Object3D();
  for (let v = 0; v < 3; v++) {
    const items = [], n = 62, mesh = new THREE.InstancedMesh(rockGeometry(3 + v * 8.7), material, n);
    for (let i = 0; i < n; i++) {
      const isl = ISLANDS[i % ISLANDS.length], a = R() * 6.283, big = R() < 0.14;
      const d = isl.r * (1.12 + R() * 0.75), s = big ? 2.4 + R() * 2.6 : 0.25 + Math.pow(R(), 2.4) * 1.7;
      const clear = isl.cuts.some((c) => Math.sin(a) * c.x + Math.cos(a) * c.z > 0.93);
      items.push({ x: isl.x + Math.sin(a) * d, y: isl.y - 6 - R() * 34 - (clear ? 14 : 0), z: isl.z + Math.cos(a) * d, s, sy: s * (0.6 + R() * 0.7), r: R() * 6, w: (R() - 0.5) * 0.12, p: R() * 6 });
    }
    mesh.name = `Debris_${v}`; mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh); sets.push({ mesh, items });
  }
  const update = (t) => {
    for (const { mesh, items } of sets) {
      items.forEach((o, i) => { tmp.position.set(o.x, o.y + Math.sin(t * 0.25 + o.p) * 0.8, o.z); tmp.rotation.set(o.r + t * o.w, o.r * 2 + t * o.w * 0.7, o.r); tmp.scale.set(o.s, o.sy, o.s); tmp.updateMatrix(); mesh.setMatrixAt(i, tmp.matrix); });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);
  return update;
}
