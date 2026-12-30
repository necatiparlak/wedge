// Architectural geometry kit. A Builder collects primitives, merges them per material,
// and records matching (often simplified) collision triangles.
import * as THREE from 'three';
import { rng } from './noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V(), _s = V(1, 1, 1);

export function trs(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s);
}

/** Growable triangle soup with metre-scaled UVs. */
export class Soup {
  constructor() { this.p = []; this.n = []; this.u = []; }
  tri(a, b, c, na, nb, nc, ua, ub, uc) {
    // Winding always follows the supplied normal, so primitives never have to care.
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    const nx = aby * acz - abz * acy, ny = abz * acx - abx * acz, nz = abx * acy - aby * acx;
    if (nx * nx + ny * ny + nz * nz < 1e-14) return;
    if (nx * (na[0] + nb[0] + nc[0]) + ny * (na[1] + nb[1] + nc[1]) + nz * (na[2] + nb[2] + nc[2]) < 0) {
      [b, c] = [c, b]; [nb, nc] = [nc, nb]; [ub, uc] = [uc, ub];
    }
    this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc);
    if (!ua) {
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      const f = ay >= ax && ay >= az ? (v) => [v[0], v[2]] : ax > az ? (v) => [v[2], v[1]] : (v) => [v[0], v[1]];
      ua = f(a); ub = f(b); uc = f(c);
    }
    this.u.push(...ua, ...ub, ...uc);
  }
  quad(a, b, c, d, na, nb = na, nc = na, nd = na, uv) {
    this.tri(a, b, c, na, nb, nc, uv?.[0], uv?.[1], uv?.[2]);
    this.tri(a, c, d, na, nc, nd, uv?.[0], uv?.[2], uv?.[3]);
  }
  static from(geo) {
    const g = geo.index ? geo.toNonIndexed() : geo, s = new Soup(), P = g.attributes.position, N = g.attributes.normal;
    const at = (A, i) => [A.getX(i), A.getY(i), A.getZ(i)];
    for (let i = 0; i < P.count; i += 3) s.tri(at(P, i), at(P, i + 1), at(P, i + 2), at(N, i), at(N, i + 1), at(N, i + 2));
    return s;
  }
  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    return g;
  }
}

/* ---------- primitives ---------- */

export function boxSoup(w, h, d, c = 0) {
  const s = new Soup(), X = w / 2, Y = h / 2, Z = d / 2;
  c = Math.min(c, X * 0.45, Y * 0.45, Z * 0.45);
  const H = [X, Y, Z];
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, n = [0, 0, 0]; n[ax] = sg;
    const P = (su, sv) => { const p = [0, 0, 0]; p[ax] = sg * H[ax]; p[u] = su * (H[u] - c); p[v] = sv * (H[v] - c); return p; };
    s.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), n);
  }
  if (c > 0) {
    // Bevels keep the face normals at their edges, which shades like a soft arris.
    for (let ax = 0; ax < 3; ax++) for (const su of [-1, 1]) for (const sv of [-1, 1]) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3, nu = [0, 0, 0], nv = [0, 0, 0]; nu[u] = su; nv[v] = sv;
      const A = (t) => { const p = [0, 0, 0]; p[ax] = t * (H[ax] - c); p[u] = su * H[u]; p[v] = sv * (H[v] - c); return p; };
      const B = (t) => { const p = [0, 0, 0]; p[ax] = t * (H[ax] - c); p[u] = su * (H[u] - c); p[v] = sv * H[v]; return p; };
      s.quad(A(-1), A(1), B(1), B(-1), nu, nu, nv, nv);
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1])
      s.tri([a * X, b * (Y - c), e * (Z - c)], [a * (X - c), b * Y, e * (Z - c)], [a * (X - c), b * (Y - c), e * Z], [a, 0, 0], [0, b, 0], [0, 0, e]);
  }
  return s;
}

export function prismSoup(pts, depth, c = 0, holes = []) {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * c, steps: 1, curveSegments: 1,
    bevelEnabled: c > 0, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: 1,
  });
  g.translate(0, 0, -depth / 2 + c);
  return Soup.from(g);
}

/** Revolves a closed (r, y) profile between two angles. Faceted along the profile, smooth around it. */
export function arcSoup(profile, a0, a1, seg, smoothProfile = false) {
  const s = new Soup(), full = Math.abs(a1 - a0) > Math.PI * 2 - 1e-4;
  let area = 0;
  for (let i = 0; i < profile.length; i++) { const a = profile[i], b = profile[(i + 1) % profile.length]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = Math.sign(area) || 1, n = profile.length, en = [];
  for (let i = 0; i < n; i++) {
    const a = profile[i], b = profile[(i + 1) % n], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
    en.push([(sg * dy) / l, (-sg * dr) / l]);
  }
  const vn = (i, e) => {
    if (!smoothProfile) return en[e];
    const a = en[(i + n - 1) % n], b = en[i % n];
    if (a[0] * b[0] + a[1] * b[1] < 0.7) return en[e];
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  let len = 0;
  for (let e = 0; e < n; e++) {
    const A = profile[e], B = profile[(e + 1) % n], l = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (l < 1e-6) continue;
    const NA = vn(e, e), NB = vn(e + 1, e), rm = Math.max((A[0] + B[0]) / 2, 0.5);
    for (let k = 0; k < seg; k++) {
      const t0 = a0 + ((a1 - a0) * k) / seg, t1 = a0 + ((a1 - a0) * (k + 1)) / seg;
      const P = (q, t) => [q[0] * Math.sin(t), q[1], q[0] * Math.cos(t)], N = (m, t) => [m[0] * Math.sin(t), m[1], m[0] * Math.cos(t)];
      const flat = Math.abs(NA[1]) > 0.9 && Math.abs(NB[1]) > 0.9;
      const uv = flat ? undefined : [[t0 * rm, len], [t1 * rm, len], [t1 * rm, len + l], [t0 * rm, len + l]];
      s.quad(P(A, t0), P(A, t1), P(B, t1), P(B, t0), N(NA, t0), N(NA, t1), N(NB, t1), N(NB, t0), uv);
    }
    len += l;
  }
  if (!full) {
    const tris = THREE.ShapeUtils.triangulateShape(profile.map((p) => new THREE.Vector2(p[0], p[1])), []);
    for (const [t, d] of [[a0, -1], [a1, 1]]) {
      const N = [d * Math.cos(t), 0, -d * Math.sin(t)], P = (q) => [q[0] * Math.sin(t), q[1], q[0] * Math.cos(t)];
      for (const f of tris) s.tri(P(profile[f[0]]), P(profile[f[1]]), P(profile[f[2]]), N, N, N, profile[f[0]], profile[f[1]], profile[f[2]]);
    }
  }
  return s;
}

export function sphereSoup(r, w = 24, h = 16) { return Soup.from(new THREE.SphereGeometry(r, w, h)); }

/** Tube through points with per-point radius. */
export function tubeSoup(points, radii, sides = 7) {
  const s = new Soup(), rings = [];
  let ref = V(0.3, 0, 1).normalize(), len = 0; const L = [0];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const t = b.clone().sub(a).normalize(), x = ref.clone().cross(t).normalize(), y = t.clone().cross(x);
    if (i) { len += points[i].distanceTo(points[i - 1]); L.push(len); }
    rings.push(Array.from({ length: sides + 1 }, (_, k) => {
      const an = (k / sides) * Math.PI * 2, n = x.clone().multiplyScalar(Math.cos(an)).addScaledVector(y, Math.sin(an));
      return { p: points[i].clone().addScaledVector(n, radii[i]).toArray(), n: n.toArray(), u: [(k / sides) * 1.2, L[i]] };
    }));
  }
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
    const a = rings[i][k], b = rings[i][k + 1], c = rings[i + 1][k + 1], d = rings[i + 1][k];
    s.quad(a.p, b.p, c.p, d.p, a.n, b.n, c.n, d.n, [a.u, b.u, c.u, d.u]);
  }
  return s;
}

/* ---------- builder ---------- */

export class Builder {
  constructor(name, seed = 1) {
    this.name = name; this.parts = new Map(); this.col = []; this.stack = [new THREE.Matrix4()]; this.rand = rng(seed); this.groups = new Map(); this.group = null;
  }
  /** Colliders added inside fn go to a named set that CollisionWorld.enable() can switch. */
  grouped(name, fn) { const was = this.group; if (!this.groups.has(name)) { const a = []; a.group = name; this.groups.set(name, a); } this.group = this.groups.get(name); fn(); this.group = was; return this; }
  get m() { return this.stack[this.stack.length - 1]; }
  push(m) { this.stack.push(this.m.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  within(m, fn) { this.push(m); fn(); this.pop(); return this; }
  /** World position of a local point. */
  at(x, y, z) { return V(x, y, z).applyMatrix4(this.m); }
  heading() { const e = this.m.elements; return Math.atan2(e[8], e[10]); }

  add(mat, soup, m = null, collider = soup) {
    const M = m ? _m.multiplyMatrices(this.m, m) : _m.copy(this.m);
    if (mat && !this.ghost) { // a ghost builder only leaves colliders
      let part = this.parts.get(mat);
      if (!part) this.parts.set(mat, (part = new Soup()));
      const e = M.elements, { p, n, u } = soup, k = mat === 'sign' ? 0 : 2.5, ou = Math.floor(this.rand() * 4) * k, ov = Math.floor(this.rand() * 4) * k;
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i], y = p[i + 1], z = p[i + 2], a = n[i], b = n[i + 1], c = n[i + 2];
        part.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        const nx = e[0] * a + e[4] * b + e[8] * c, ny = e[1] * a + e[5] * b + e[9] * c, nz = e[2] * a + e[6] * b + e[10] * c;
        const l = Math.hypot(nx, ny, nz) || 1; part.n.push(nx / l, ny / l, nz / l);
      }
      for (let i = 0; i < u.length; i += 2) part.u.push(u[i] + ou, u[i + 1] + ov);
    }
    if (collider) this.collide(collider, M);
    return this;
  }
  collide(soup, M = this.m) {
    const e = M.elements, p = soup.p, col = this.group ?? this.col;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      col.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
  }

  /** Box placed by the centre of its base. */
  box(mat, x, y, z, w, h, d, o = {}) {
    const m = trs(x, y, z, o.ry, o.rx, o.rz).multiply(trs(0, h / 2, 0));
    return this.add(mat, boxSoup(w, h, d, o.c ?? 0.035), m, o.nc ? null : boxSoup(w, h, d));
  }
  /** Polygon in local XY extruded along Z, centred on z. */
  prism(mat, pts, depth, o = {}) {
    const s = prismSoup(pts, depth, o.c ?? 0.04, o.holes);
    return this.add(mat, s, trs(o.x, o.y, o.z, o.ry, o.rx, o.rz), o.nc ? null : o.c === 0 ? s : prismSoup(pts, depth, 0, o.holes));
  }
  arc(mat, x, y, z, profile, a0 = 0, a1 = Math.PI * 2, seg = 48, o = {}) {
    const s = arcSoup(profile, a0, a1, seg, o.smooth);
    return this.add(mat, s, trs(x, y, z, o.ry, o.rx, o.rz), o.nc ? null : s);
  }
  cyl(mat, x, y, z, rb, rt, h, seg = 32, o = {}) {
    const c = Math.min(o.c ?? 0.04, rb * 0.3 + 0.001, h * 0.3);
    return this.arc(mat, x, y, z, [[0, 0], [rb, 0], [rt, h - c], [Math.max(rt - c, 0), h], [0, h]], 0, Math.PI * 2, seg, o);
  }
  sphere(mat, x, y, z, r, o = {}) { return this.add(mat, sphereSoup(r, o.w, o.h), trs(x, y, z), o.nc ? null : sphereSoup(r, 12, 8)); }
  /** Flat decal rectangle, lying down. */
  decal(mat, x, y, z, w, d, ry = 0) {
    const s = new Soup(), a = w / 2, b = d / 2;
    s.quad([-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [0, 1, 0]);
    return this.add(mat, s, trs(x, y, z, ry), null);
  }
  /** Stairs climbing along local +Z from (x, y, z). Visible steps over a smooth ramp collider. */
  stairs(mat, x, y, z, width, rise, run, o = {}) {
    const n = Math.max(2, Math.round(rise / (o.riser ?? 0.17))), base = o.base ?? -0.4;
    const pts = [[0, base]];
    for (let i = 0; i < n; i++) { pts.push([(run * i) / n, (rise * (i + 1)) / n], [(run * (i + 1)) / n, (rise * (i + 1)) / n]); }
    if (o.solid === false) pts.push([run, rise - 0.45], [0.5, base]); else pts.push([run, base]);
    pts[0] = [0, base];
    const M = trs(x, y, z, o.ry).multiply(trs(0, 0, 0, -Math.PI / 2));
    const st = run / n;
    this.add(mat, prismSoup(pts, width, 0), M, prismSoup([[-st, base], [-st * 0.4, 0], [run - st * 0.4, rise], [run, rise], [run, rise - 0.45], [run, Math.min(base, rise - 0.5)]], width, 0));
    if (o.cheeks) {
      const t = o.cheeks, H = o.cheekH ?? 0.95, cp = [[-0.5, base], [-0.5, H], [0, H], [run, rise + H], [run + 0.4, rise + H], [run + 0.4, base]];
      for (const sd of [-1, 1]) this.add(o.cheekMat ?? mat, prismSoup(cp, t, 0.03), M.clone().multiply(trs(0, 0, (sd * (width + t)) / 2)), prismSoup(cp, t, 0));
    }
    return this;
  }
  /** Invisible wall between two local points. */
  barrier(x0, z0, x1, z1, y0, y1, y0b = y0, y1b = y1) {
    const s = new Soup(), dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1;
    s.quad([x0, y0, z0], [x1, y0b, z1], [x1, y1b, z1], [x0, y1, z0], [dz / l, 0, -dx / l]);
    this.collide(s);
    return this;
  }

  /** One mesh per material. */
  build(materials, parent, opts = {}) {
    const out = {};
    for (const [key, soup] of this.parts) {
      const mat = materials[key];
      if (!mat) throw new Error(`Unknown material "${key}" in ${this.name}`);
      const mesh = new THREE.Mesh(soup.toGeometry(), mat);
      mesh.name = `${this.name}_${key}`;
      mesh.castShadow = opts.shadow !== false && !mat.userData.noShadow; mesh.receiveShadow = !mat.userData.noShadow;
      mesh.matrixAutoUpdate = !!opts.dynamic;
      parent.add(mesh); out[key] = mesh;
    }
    return out;
  }
}
