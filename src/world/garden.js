// Planting of the Forum. Seven raised beds stand between the bridges, never in front of one, so every sightline to the
// rings stays open. Four of them hold water. Plants are only listed here; vegetation.js draws them.
import * as THREE from 'three';
import { trs, Soup } from './kit.js';
import { rockGeometry } from './island.js';
import { rng, lerp } from './noise.js';

const D = Math.PI / 180, V = (x, y, z) => new THREE.Vector3(x, y, z);
const BEDS = [[26, 1], [-26, 1], [77.5, 0], [-77.5, 0], [127.5, 1], [-127.5, 1], [180, 0]], R0 = 22.7, R1 = 29.1, HALF = 9;

export function garden(b, isl) {
  const R = rng(2025), out = (isl.garden = { plants: [], grass: [], ivy: [] }), rocks = [3.1, 8.4, 15.2].map((s) => Soup.from(rockGeometry(s, 2)));
  const put = (kind, r, a, y, s, v = Math.floor(R() * 2)) => out.plants.push({ v: `${kind}${v}`, m: trs(Math.sin(a) * r, y, Math.cos(a) * r, R() * 6.28).scale(V(s, s, s)) });
  const rock = (r, a, y, s) => b.within(trs(Math.sin(a) * r, y, Math.cos(a) * r, R() * 6, (R() - 0.5) * 0.5).scale(V(s, s * 0.7, s)), () => { const q = rocks[Math.floor(R() * 3)]; b.add('cliff', q, null, null); });
  for (const [deg, pond] of BEDS) {
    const a = deg * D, h = HALF * D, a0 = a - h, a1 = a + h, wr = pond ? 26.2 : R0 + 0.35;
    // Curb, wide enough to sit on
    b.arc('marble', 0, 0, 0, [[R0, -0.4], [R0 + 0.4, -0.4], [R0 + 0.4, 0.46], [R0, 0.46]], a0, a1, 14); b.arc('marble', 0, 0, 0, [[R1 - 0.4, -0.4], [R1, -0.4], [R1, 0.46], [R1 - 0.4, 0.46]], a0, a1, 14);
    for (const [e, s] of [[a0, 1], [a1, -1]]) b.within(trs(0, 0, 0, e), () => b.box('marble', s * 0.2, -0.4, (R0 + R1) / 2, 0.4, 0.86, R1 - R0, { c: 0.02 }));
    b.arc('turf', 0, 0, 0, [[wr, -0.3], [R1 - 0.35, -0.3], [R1 - 0.35, 0.36], [wr + 0.5, 0.34], [wr, 0.02]], a0 + 0.012, a1 - 0.012, 14, { nc: true });
    b.barrier(Math.sin(a0) * R0, Math.cos(a0) * R0, Math.sin(a1) * R0, Math.cos(a1) * R0, 0, 0.5); // keeps the bed closed on its long side
    b.arc('wood', 0, 0, 0, [[21.45, 0], [R0 - 0.02, 0], [R0 - 0.02, 0.085], [21.45, 0.085]], a0, a1, 14, { nc: true }); // timber edge between marble and water
    if (pond) { b.arc('water', 0, 0, 0, [[R0 + 0.35, 0.1], [wr + 0.45, 0.1], [wr + 0.45, 0.24], [R0 + 0.35, 0.24]], a0 + 0.014, a1 - 0.014, 14, { nc: true }); for (let i = 0; i < 9; i++) rock(wr + (R() - 0.35) * 0.9, lerp(a0 + 0.03, a1 - 0.03, i / 8), 0.14, 0.28 + R() * 0.5); for (let i = 0; i < 3; i++) rock(R0 + 1 + R() * 2, lerp(a0 + 0.04, a1 - 0.04, R()), 0.1, 0.2 + R() * 0.25); }
    else for (let i = 0; i < 6; i++) rock(lerp(wr + 0.8, R1 - 1, R()), lerp(a0 + 0.04, a1 - 0.04, R()), 0.3, 0.3 + R() * 0.7);
    // One tree each, then three layers under it
    const tr = pond ? 27.8 : 26.6, ta = a + (R() - 0.5) * 0.12; put(deg % 2 ? 'broad' : 'pine', tr, ta, 0.3, 0.82 + R() * 0.2); b.collide(postSoup(), trs(Math.sin(ta) * tr, 0, Math.cos(ta) * tr));
    const pos = (m = 0.5) => [lerp(wr + m, R1 - m, R()), lerp(a0 + 0.03, a1 - 0.03, R())]; for (let i = 0; i < 7; i++) put('shrub', ...pos(0.8), 0.26, 0.55 + R() * 0.5); for (let i = 0; i < 13; i++) put('fern', ...pos(), 0.28, 0.6 + R() * 0.6);
    for (let i = 0; i < 150; i++) { const [r, t] = pos(0.35), s = 0.34 + R() * 0.4; out.grass.push({ flower: R() < 0.16, m: trs(Math.sin(t) * r, 0.31, Math.cos(t) * r, R() * 6.28).scale(V(0.8, s, 0.8)) }); }
  }
  // Ivy on the blades behind the beds and under the ring beam. A card hangs from its origin and faces +Z.
  // The blades stand edge-on to the plaza, so it climbs their broad sides and follows the lean of the front edge.
  for (const [deg] of BEDS) { const n = deg === 180 ? 3 : 2; for (let k = 0; k < n; k++) for (const sd of [-1, 1]) { const dense = R() < 0.55 ? 9 : 3; for (let i = 0; i < dense; i++) { const y = 1.6 + R() * R() * 9, s = 0.55 + R() * 0.55, z = lerp(35.2 + y * 0.42 + s * 1.2, 40.4 - s, R()), x = (k - (n - 1) / 2) * 5.4 + sd * 0.4; out.ivy.push(trs(0, 0, 0, deg * D).multiply(trs(x, y, z, sd * Math.PI / 2)).scale(V(s, s * 1.15, s))); } } }
  for (const [d0, d1, y] of [[66, 139, 9.35], [168, 206, 13.15], [-139, -88, 11.15]]) for (let d = d0 + 2; d < d1; d += 2.6 + R() * 3) { const s = 0.7 + R() * 0.9; out.ivy.push(trs(Math.sin(d * D) * 36.1, y + 0.35, Math.cos(d * D) * 36.1, d * D + Math.PI).scale(V(s, s * (0.9 + R()), s))); }
}
let post; const postSoup = () => { if (post) return post; post = new Soup(); const p = (i) => [Math.sin(i * Math.PI / 3) * 0.3, Math.cos(i * Math.PI / 3) * 0.3]; for (let i = 0; i < 6; i++) { const [x, z] = p(i), [u, w] = p(i + 1); post.quad([x, 0, z], [u, 0, w], [u, 3, w], [x, 3, z], [x + u, 0, z + w]); } return post; };
