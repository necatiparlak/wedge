// Tropical plants of the hidden forest: shapes only, in metres, standing on y = 0. Forest.js decides where they grow.
import * as THREE from 'three';
import { rng, lerp } from './noise.js';
import { Soup, tubeSoup } from './kit.js';
import { card, cluster } from './vegetation.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
// Cells of foliage_tropical.webp
const T = { frond: [0, 1], banana: [1, 1], monstera: [2, 1], clump: [3, 1], hibiscus: [0, 0], heliconia: [1, 0], calathea: [2, 0], philo: [3, 0] };

const join = (a, b) => { for (const k of ['p', 'n', 'u']) for (let i = 0; i < b[k].length; i++) a[k].push(b[k][i]); };

/** A long leaf: leaves `from` along `dir`, bends down under its own weight, folded along the midrib. Texture runs base to tip. */
function longLeaf(s, from, dir, len, width, drop, fold, cell, seg = 6, w0 = 0.02, w1 = 0.98) {
  const side = dir.clone().cross(UP).normalize(), [cx, cy] = T[cell], e = 0.004, u = (t) => (cx + e + t * (1 - 2 * e)) / 4, v = (t) => (cy + e + t * (1 - 2 * e)) / 2, rows = [], d = dir.clone().normalize(), p = from.clone();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, nrm = side.clone().cross(d).normalize(), f = fold * (1 - 0.35 * t), l = side.clone().multiplyScalar(-width / 2 * Math.cos(f)).addScaledVector(nrm, -width / 2 * Math.sin(f)), r = side.clone().multiplyScalar(width / 2 * Math.cos(f)).addScaledVector(nrm, -width / 2 * Math.sin(f)), up = nrm.clone().lerp(UP, 0.35);
    rows.push({ c: p.toArray(), l: p.clone().add(l).toArray(), r: p.clone().add(r).toArray(), n: up.normalize().toArray(), nl: up.clone().addScaledVector(side, -0.55).normalize().toArray(), nr: up.clone().addScaledVector(side, 0.55).normalize().toArray(), u: u(lerp(w0, w1, t)) });
    d.addScaledVector(UP, -drop / seg * (0.35 + 1.3 * t)).normalize(); p.addScaledVector(d, len / seg);
  }
  for (let i = 0; i < seg; i++) { const a = rows[i], b = rows[i + 1]; s.quad(a.l, a.c, b.c, b.l, a.nl, a.n, b.n, b.nl, [[a.u, v(0)], [a.u, v(0.5)], [b.u, v(0.5)], [b.u, v(0)]]); s.quad(a.c, a.r, b.r, b.c, a.n, a.nr, b.nr, b.n, [[a.u, v(0.5)], [a.u, v(1)], [b.u, v(1)], [b.u, v(0.5)]]); }
}

function palm(R, H, lean) {
  const wood = new Soup(), leaf = new Soup(), a = R() * 6.28, pts = [], rad = [], n = 11;
  for (let i = 0; i <= n; i++) { const t = i / n, b = lean * (1 - Math.pow(1 - t, 2.1)); pts.push(V(Math.sin(a) * b, -0.4 + t * (H + 0.4), Math.cos(a) * b)); rad.push(lerp(0.21, 0.115, t) + 0.14 * Math.pow(1 - t, 9) + (i % 2 ? 0.012 : 0)); }
  join(wood, tubeSoup(pts, rad, 8)); const top = pts[n].clone().add(V(0, 0.1, 0)), k = 19;
  for (let i = 0; i < k; i++) { const q = i * 2.4 + R() * 0.3, lvl = i / (k - 1), rise = lerp(-0.25, 1.35, lvl); longLeaf(leaf, top, V(Math.cos(q), rise, Math.sin(q)).normalize(), lerp(3.4, 3.0, lvl) * (0.9 + R() * 0.25), 1.5, lerp(0.75, 1.5, lvl), 0.55, 'frond', 6); }
  for (let i = 0; i < 4; i++) { const q = R() * 6.28; join(wood, tubeSoup([V(0, 0, 0), V(0, 0.12, 0), V(0, 0.24, 0)].map((p) => p.add(top).add(V(Math.cos(q) * 0.24, -0.42, Math.sin(q) * 0.24))), [0.02, 0.13, 0.02], 6)); }
  return { wood, leaf };
}

/** Forest giant: buttress roots, a bare trunk and a wide crown that closes the sky. */
function giant(R, H) {
  const wood = new Soup(), leaf = new Soup(), pts = [], rad = [], n = 10; let x = 0, z = 0;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(V(x, -0.6 + t * (H + 0.6), z)); rad.push(lerp(0.62, 0.3, t) + 0.35 * Math.pow(1 - t, 8)); x += (R() - 0.5) * 0.5; z += (R() - 0.5) * 0.5; }
  join(wood, tubeSoup(pts, rad, 11));
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + R() * 0.5, h = 1.6 + R() * 1.5, o = 1.5 + R() * 1.1; join(wood, tubeSoup([V(Math.cos(a) * 0.35, h, Math.sin(a) * 0.35), V(Math.cos(a) * 0.72, h * 0.45, Math.sin(a) * 0.72), V(Math.cos(a) * o * 0.75, 0.12, Math.sin(a) * o * 0.75), V(Math.cos(a) * o * 1.25, -0.3, Math.sin(a) * o * 1.25)], [0.24, 0.27, 0.17, 0.07], 6)); }
  for (let i = 0; i < 8; i++) {
    const a = i * 0.9 + R() * 0.7, from = pts[7 + (i % 4)], out = 3 + R() * 1.8, d = V(Math.cos(a), 0.45 + R() * 0.5, Math.sin(a)), mid = from.clone().addScaledVector(d, out * 0.5).add(V(0, 0.4, 0)), end = from.clone().addScaledVector(d, out);
    join(wood, tubeSoup([from, mid, end], [0.17, 0.1, 0.04], 6)); cluster(leaf, R, end.clone().add(V(0, 0.4, 0)), V(2.9, 1.3, 2.9), 44, 1.8, T.clump);
  }
  cluster(leaf, R, pts[n].clone().add(V(0, 1.5, 0)), V(3.2, 1.5, 3.2), 46, 1.9, T.clump); return { wood, leaf };
}

function understory(R) {
  const wood = new Soup(), leaf = new Soup(), H = 3.4 + R() * 1.4, l = V((R() - 0.5) * 1.1, H, (R() - 0.5) * 1.1); join(wood, tubeSoup([V(0, -0.4, 0), l.clone().multiplyScalar(0.5).add(V((R() - 0.5) * 0.5, 0, 0)), l], [0.15, 0.11, 0.07], 7));
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + R(), from = l.clone().multiplyScalar(0.6 + (i % 3) * 0.17), e = from.clone().add(V(Math.cos(a) * 1.5, 0.75 + R() * 0.7, Math.sin(a) * 1.5)); join(wood, tubeSoup([from, e], [0.055, 0.025], 5)); cluster(leaf, R, e, V(1.15, 0.6, 1.15), 17, 1.15, T.clump); }
  cluster(leaf, R, l.clone().add(V(0, 0.8, 0)), V(1.3, 0.8, 1.3), 22, 1.2, T.clump); return { wood, leaf };
}

function banana(R) {
  const wood = new Soup(), leaf = new Soup(), H = 1.3 + R() * 0.7; for (let j = 0; j < 2; j++) { const o = V(j * (0.5 + R() * 0.4), 0, j * (R() - 0.5)), h = H * (j ? 0.65 : 1), top = o.clone().add(V((R() - 0.5) * 0.2, h, (R() - 0.5) * 0.2)); join(wood, tubeSoup([o.clone().add(V(0, -0.2, 0)), top], [0.13, 0.06], 7)); const n = j ? 5 : 8;
    for (let i = 0; i < n; i++) { const a = i * 2.4 + R() * 0.5, up = lerp(0.7, 2.3, i / n); longLeaf(leaf, top.clone().add(V(0, -0.1, 0)), V(Math.cos(a), up, Math.sin(a)).normalize(), (1.9 + R() * 0.6) * (j ? 0.75 : 1), 1.25 * (j ? 0.75 : 1), 1.35, 0.35, 'banana', 6); } }
  return { wood, leaf };
}

/** Large single leaves on stalks, each tipped towards the light. */
function monstera(R, n = 11) {
  const wood = new Soup(), leaf = new Soup(); for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R() * 0.4, k = 0.35 + 0.65 * (i / n), o = V(Math.cos(a), 0, Math.sin(a)), h = lerp(1.15, 0.35, i / n) + R() * 0.2, c = o.clone().multiplyScalar(k * 0.85).add(V(0, h, 0)), n0 = o.clone().multiplyScalar(0.75).add(V(0, 1, 0)).normalize(), down = o.clone().addScaledVector(n0, -o.dot(n0)).normalize(), sz = 0.62 + R() * 0.3;
    join(wood, tubeSoup([V(0, -0.05, 0), o.clone().multiplyScalar(k * 0.4).add(V(0, h * 0.75, 0)), c], [0.022, 0.017, 0.012], 4)); card(leaf, c.clone().addScaledVector(down, sz * 0.3), down.clone().cross(n0), down, sz, sz, T.monstera, () => n0.clone());
  } return { wood, leaf };
}

const crossed = (cell, w, h, n = 3, lean = 0.32) => { const leaf = new Soup(); for (let i = 0; i < n; i++) { const a = (i * Math.PI) / n, r = V(Math.cos(a), 0, Math.sin(a)), f = V(-r.z, 0, r.x); for (const s of [-1, 1]) { const up = UP.clone().addScaledVector(f, s * lean).normalize(); card(leaf, up.clone().multiplyScalar(h / 2 - 0.05), r, up, w, h, cell, () => UP.clone().addScaledVector(f, s * 0.5).normalize()); } } return { wood: new Soup(), leaf }; };
const bush = (R, cell, rad, n, size) => { const leaf = new Soup(); cluster(leaf, R, V(0, rad.y * 0.8, 0), rad, n, size, cell); return { wood: new Soup(), leaf }; };

/** Vine rope between two heights with leaves on it, hanging from y = 0. */
function liana(R) { const wood = new Soup(), leaf = new Soup(), pts = [], L = 7 + R() * 3; for (let i = 0; i <= 9; i++) pts.push(V(Math.sin(i * 0.8) * 0.16, -L * i / 9, Math.cos(i * 1.1) * 0.16)); join(wood, tubeSoup(pts, pts.map(() => 0.028), 5)); for (let i = 1; i < 9; i++) if (R() < 0.7) card(leaf, pts[i], V(Math.cos(i * 2), 0, Math.sin(i * 2)), UP, 0.34, 0.42, T.clump, () => V(Math.sin(i), 0.6, Math.cos(i)).normalize()); return { wood, leaf }; }

/** kind -> list of variants { wood, leaf }. */
export function tropicalShapes() {
  const R = rng(3107);
  return {
    giant: [giant(R, 15.5), giant(R, 18.5)], palm: [palm(R, 8.6, 1.6), palm(R, 11, 2.8), palm(R, 6.2, 0.8)], mid: [understory(R), understory(R)], banana: [banana(R), banana(R)], monstera: [monstera(R), monstera(R, 8)],
    hibiscus: [bush(R, T.hibiscus, V(0.8, 0.7, 0.8), 17, 1.0)], heliconia: [crossed(T.heliconia, 1.35, 1.6, 2, 0.16)], calathea: [crossed(T.calathea, 1.05, 0.72, 3, 0.55)], philo: [crossed(T.philo, 1.3, 0.95, 3, 0.4)], broad: [bush(R, T.clump, V(0.85, 0.6, 0.85), 18, 0.95)], liana: [liana(R), liana(R)],
  };
}
