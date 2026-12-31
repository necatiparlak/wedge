// Wooden toys for the breakfast island: a few quiet still lifes in the colours of the packaging. Shapes only; regions.js places them.
import * as THREE from 'three';
import { trs, prismSoup, sphereSoup, tubeSoup } from './kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
const oval = (b, mat, x, y, z, w, h, d, m = null) => { const q = trs(x, y, z).scale(V(w, h, d)); b.add(mat, sphereSoup(1, 28, 18), m ? m.clone().multiply(q) : q, null); };

/** Outlines in metres, centred, for a height of about 2 * r. */
export const star = (r) => Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * PI * 2 + PI / 2, q = r * (0.72 + 0.28 * Math.cos(5 * (a - PI / 2)) + 0.045 * Math.cos(10 * (a - PI / 2))); return [Math.cos(a) * q, Math.sin(a) * q]; });
export const moon = (r) => { const p = [], n = 30, w = 2.15, c = 0.52 * r, q = 0.80 * r; for (let i = 0; i <= n; i++) { const a = PI - w + (i / n) * 2 * w; p.push([Math.cos(a) * r, Math.sin(a) * r]); } const e = [Math.cos(PI + w) * r - c, Math.sin(PI + w) * r], v = Math.atan2(e[1], e[0]); const s = Math.hypot(e[0], e[1]); const from = v < 0 ? v + PI * 2 : v; for (let i = 1; i < n; i++) { const a = from + ((2 * PI - 2 * from) * i) / n, k = q + (s - q) * Math.pow(Math.abs(i / n - 0.5) * 2, 6); p.push([c + Math.cos(a) * k, Math.sin(a) * k]); } return p; };
export const cloud = (r) => { const C = [[0, 0.18, 0.62], [-0.62, -0.08, 0.42], [0.6, -0.04, 0.46], [-0.28, 0.08, 0.5], [0.3, 0.06, 0.52]]; return Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * PI * 2, x = Math.cos(a), y = Math.sin(a); let k = 0; for (const [cx, cy, q] of C) { const d = cx * x + cy * y, h = q * q - (cx * cx + cy * cy - d * d); if (h > 0) k = Math.max(k, d + Math.sqrt(h)); } return [x * k * r, Math.max(y * k, -0.36) * r]; }); };
const SHAPE = { star, moon, cloud };
/** One flat wooden shape as a geometry, for things that float. */
export const shapeSoup = (kind, r) => prismSoup(SHAPE[kind](r), r * 0.42, r * 0.09);

export function cube(b, mat, x, y, z, s, ry = 0, inset = 'toy_cream') {
  b.within(trs(x, y, z, ry), () => { b.box(mat, 0, 0, 0, s, s, s, { c: s * 0.075 }); for (let i = 0; i < 4; i++) b.within(trs(0, s / 2, 0, i * PI / 2), () => b.add(inset, prismSoup([[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]].map(([u, v]) => [u * s, v * s]), s * 0.02, s * 0.008), trs(0, 0, s / 2 + s * 0.006), null)); });
}
export function shape(b, kind, mat, x, y, z, r, ry = 0) { const low = { star: 0.80, moon: 0.98, cloud: 0.36 }[kind]; b.add(mat, shapeSoup(kind, r), trs(x, y + r * low, z, ry), null); }
export function ball(b, mat, x, z, r, band = null, y = 0) { b.sphere(mat, x, y + r * 0.97, z, r, { w: 40, h: 26 }); if (band) b.within(trs(x, y + r * 0.97, z, 0.4, 0.35), () => b.arc(band, 0, 0, 0, [[r * 0.9, -r * 0.13], [r * 1.004, -r * 0.13], [r * 1.012, 0], [r * 1.004, r * 0.13], [r * 0.9, r * 0.13]], 0, PI * 2, 48, { nc: true, smooth: true })); }
/** Rings on a post. */
export function stacker(b, x, z, h, mats, ry = 0) {
  b.within(trs(x, 0, z, ry, 0, 0.0), () => {
    b.cyl('toy_wood', 0, -0.05, 0, h * 0.33, h * 0.33, h * 0.1, 48, { c: h * 0.025 }); b.cyl('toy_wood', 0, 0, 0, h * 0.05, h * 0.045, h * 0.93, 20, { nc: true });
    let y = h * 0.05; mats.forEach((m, i) => { const t = h * (0.088 - i * 0.006), r = h * (0.225 - i * 0.026); y += t; b.arc(m, 0, y, 0, Array.from({ length: 16 }, (_, k) => [r + Math.cos(k * PI / 8) * t * 1.18, Math.sin(k * PI / 8) * t]), 0, PI * 2, 48, { smooth: true, rx: (i % 2 ? 1 : -1) * 0.02 }); y += t * 0.98; });
    oval(b, 'toy_yellow', 0, h * 0.95, 0, h * 0.075, h * 0.075, h * 0.075);
  });
}
/** A lamb on rockers. Its nose points along +X. */
export function rocker(b, x, z, s, ry = 0) {
  b.within(trs(x, 0.02, z, ry, 0, 0.05).scale(V(s, s, s)), () => {
    for (const k of [-1, 1]) { const run = Array.from({ length: 17 }, (_, i) => { const a = lerp(-0.78, 0.78, i / 16); return V(Math.sin(a) * 1.02, 1.07 - Math.cos(a) * 1.02, k * 0.27); }); b.add('toy_wood', tubeSoup(run, run.map(() => 0.042), 10), null, null); for (const q of [-0.32, 0.32]) b.add('toy_wood', tubeSoup([V(q * 1.25, 0.1, k * 0.27), V(q, 0.62, k * 0.17)], [0.045, 0.055], 10), null, null); }
    for (const q of [-0.42, 0.42]) b.add('toy_wood', tubeSoup([V(q, 0.145, -0.3), V(q, 0.145, 0.3)], [0.032, 0.032], 10), null, null);
    oval(b, 'toy_cream', 0, 0.82, 0, 0.5, 0.33, 0.3); for (const [u, v, w, r] of [[-0.34, 0.92, 0, 0.24], [-0.05, 1.02, 0.08, 0.24], [0.25, 0.98, -0.05, 0.23], [-0.2, 0.78, 0.2, 0.2], [0.18, 0.78, 0.2, 0.2], [-0.2, 0.78, -0.2, 0.2], [0.18, 0.78, -0.2, 0.2]]) oval(b, 'toy_cream', u, v, w, r, r, r);
    oval(b, 'toy_lavender', 0.62, 1.1, 0, 0.2, 0.16, 0.145, trs(0, 0, 0, 0, 0, 0)); oval(b, 'toy_cream', 0.52, 1.24, 0, 0.15, 0.11, 0.15); for (const k of [-1, 1]) { oval(b, 'toy_lavender', 0.5, 1.13, k * 0.2, 0.05, 0.05, 0.12); oval(b, 'stone', 0.72, 1.15, k * 0.105, 0.02, 0.026, 0.02); }
    b.add('toy_wood', tubeSoup([V(0.4, 1.12, -0.32), V(0.4, 1.12, 0.32)], [0.028, 0.028], 10), null, null); b.box(null, 0, 0, 0, 1.5, 1.2, 0.6, {});
  });
}
const lerp = (a, b, k) => a + (b - a) * k;
