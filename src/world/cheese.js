// The cheese: a wedge-shaped gallery with round holes. Built twice from one description, once to be seen and
// once as colliders, so what the visitor sees is exactly what they walk on.
import { trs, tubeSoup, prismSoup } from './kit.js';
import { rng } from './noise.js';
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
// Right of the landing, between the paths to the Forum and to Ihmal. The entrance wall faces arriving visitors; the way to Cici Bebe on the left stays open.
export const PLACE = { x: 15.4, z: 19.0, ry: -2.35 }, T = [0, 10], A = [8, -7.5], B = [-8, -7.5], H = 7.2, TH = 0.6;
export const DOOR = { s: 1.2, y: 1.45, r: 1.95 };
/** Organic circle. */
const blob = (x, y, r, seed) => Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * PI * 2, q = r * (1 + 0.045 * Math.sin(a * 2 + seed) + 0.03 * Math.sin(a * 3 + seed * 2)); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
const HOLES = {
  right: [[DOOR.s, DOOR.y, DOOR.r], [-5.6, 5.5, 0.75], [-3.0, 4.6, 0.5], [-1.6, 5.75, 0.85], [2.9, 5.6, 1.05], [5.6, 4.7, 0.6], [7.0, 5.9, 0.55], [-7.4, 4.3, 0.42]],
  left: [[-6.4, 5.5, 0.9], [-4.0, 4.6, 0.5], [-1.8, 5.6, 1.1], [1.0, 4.9, 0.6], [2.9, 5.9, 0.7], [5.2, 5.0, 0.9], [7.3, 5.9, 0.4]],
  back: [[-4.9, 5.5, 0.85], [-2.4, 4.8, 0.5], [0.4, 5.6, 1.15], [3.0, 4.9, 0.6]],
  roof: [[0, 5.2, 0.8], [-1.6, 0.4, 1.25], [2.2, -2.4, 1.0], [2.8, -5.2, 0.7], [-3.2, -4.4, 1.45], [0.4, -5.6, 0.6]],
};
/** Frame of a wall: +X runs from p to q, +Z points outside. */
export function wall(p, q) { const dx = q[0] - p[0], dz = q[1] - p[1]; return { L: Math.hypot(dx, dz), m: trs((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, Math.atan2(-dz, dx)) }; }
export const WALLS = { right: wall(T, A), left: wall(B, T), back: wall(A, B) };

export function cheese(b) {
  const R = rng(12); // the corner at B is left open: it still has to be drawn
  for (const [k, { L, m }] of Object.entries(WALLS)) b.within(m, () => {
    const x0 = -L / 2 + (k === 'left' ? 4.4 : 0.1), x1 = L / 2 - (k === 'back' ? 4.4 : 0.1), rag = (x, s) => [[x, H], [x + s * 0.9, H * 0.82], [x + s * 0.15, H * 0.6], [x + s * 1.1, H * 0.38], [x + s * 0.3, H * 0.18], [x + s * 0.8, -1.6]];
    const pts = [...(k === 'left' ? rag(x0, 1).reverse() : [[x0, -1.6], [x0, H]]), ...(k === 'back' ? rag(x1, -1) : [[x1, H], [x1, -1.6]])];
    const holes = HOLES[k].filter(([x]) => x > x0 + 1.6 && x < x1 - 1.6 || k === 'right'); b.prism('cheese', pts, TH, { holes: holes.map(([x, y, r], i) => blob(x, y, r, i * 1.7 + L)), c: 0.05 });
    holes.forEach(([x, y, r], i) => { const ring = blob(x, y, r * 0.985, i * 1.7 + L).map(([a, c]) => V(a, c, 0)); ring.push(ring[0], ring[1]); for (const z of [-TH / 2 + 0.05, TH / 2 - 0.05]) b.add('cheese_rim', tubeSoup(ring.map((p) => p.clone().setZ(z)), Array(ring.length).fill(0.11), 7), null, null); });
    b.box('cheese_rim', k === 'left' ? 2.8 : k === 'back' ? -2.8 : 0, H - 0.5, TH / 2, L - 0.4 - (k === 'right' ? 0 : 5.6), 0.12, 0.05, { nc: true, c: 0 });
  });
  // Roof, laid flat
  const roof = [[T[0], T[1] + 0.5], [A[0] + 0.45, A[1] - 0.3], [B[0] + 5.0, B[1] - 0.3], [B[0] + 4.4, B[1] + 2.2], [B[0] + 3.6, B[1] + 4.6], [B[0] + 2.9, B[1] + 6.2]];
  b.add('cheese', prismSoup(roof, 0.55, 0.05, HOLES.roof.map(([x, z, r], i) => blob(x, z, r, i * 2.3))), trs(0, H + 0.25, 0, 0, PI / 2));
  // Solid pock marks on the walls
  for (const k of ['right', 'left']) b.within(WALLS[k].m, () => { for (let i = 0; i < 16; i++) { const x = (R() - 0.5) * 15, y = 0.6 + R() * 6, r = 0.1 + R() * 0.2; if (k === 'left' && x < -4) continue; if (HOLES[k].some(([hx, hy, hr]) => Math.hypot(x - hx, y - hy) < hr + r + 0.25)) continue; b.add('cheese_rim', tubeSoup([V(x, y, TH / 2 - 0.02), V(x, y, TH / 2 + 0.006)], [r, r * 0.96], 16), null, null); b.add('cheese_rim', prismSoup(Array.from({ length: 16 }, (_, j) => [x + Math.cos(j * PI / 8) * r * 0.97, y + Math.sin(j * PI / 8) * r * 0.97]), 0.012), trs(0, 0, TH / 2 + 0.004), null); } });
}
/** Lines of the part that is not built yet. */
export function unfinished() {
  const p = [], line = (a, b) => p.push(...a, ...b), P = (w, x, y, z) => V(x, y, z).applyMatrix4(WALLS[w].m).toArray(), Ll = WALLS.left.L / 2, Lb = WALLS.back.L / 2;
  for (const z of [-TH / 2, TH / 2]) { for (const y of [0.05, 1.8, 3.6, 5.4, H]) { line(P('left', -Ll, y, z), P('left', -Ll + 5.2, y, z)); line(P('back', Lb, y, z), P('back', Lb - 5.2, y, z)); } for (let i = 0; i < 5; i++) { line(P('left', -Ll + i * 1.15, 0.05, z), P('left', -Ll + i * 1.15, H, z)); line(P('back', Lb - i * 1.15, 0.05, z), P('back', Lb - i * 1.15, H, z)); } }
  for (const [w, x, y, r] of [['left', -Ll + 2.4, 3.6, 1.3], ['back', Lb - 2.3, 2.6, 1.0], ['left', -Ll + 1.3, 5.8, 0.6]]) for (let i = 0; i < 30; i++) { const q = (k) => P(w, x + Math.cos((k / 30) * PI * 2) * r, y + Math.sin((k / 30) * PI * 2) * r, TH / 2); line(q(i), q(i + 1)); }
  line([B[0], H, B[1]], [B[0] + 5, H, B[1]]); line([B[0], H, B[1]], [B[0] + 2.9, H, B[1] + 6.2]); line([B[0] + 5, H, B[1]], [B[0] + 2.9, H, B[1] + 6.2]); line([B[0], 0.05, B[1]], [B[0] + 2.6, H, B[1] + 2.4]); return p;
}
