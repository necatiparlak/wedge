// Things that show the way because they stand there: timber signposts, small arrows beside the gates, low path lights.
// All of it is static. The parts that follow the visitor's progress are in interact/Guide.js.
import { BRIDGES, REGIONS, byId, terrainHeight } from './layout.js';
import { trs } from './kit.js';

const ends = (br, id) => (br.a === id ? [br.p0, br.p1] : [br.p1, br.p0]);
const find = (a, b) => BRIDGES.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
const ground = (isl, x, z) => isl.y + terrainHeight(isl, x - isl.x, z - isl.z);

/** One weathered plank cut to a point, readable from both sides, pointing along (dx, dz). */
function board(b, signs, text, y, dx, dz, k = 1) {
  const n = text.length * 0.142 * k + 0.5; b.within(trs(0, y, 0, Math.atan2(-dz, dx), 0, (text.length % 3 - 1) * 0.02), () => {
    b.prism('wood', [[-0.34, -0.15 * k], [n, -0.16 * k], [n + 0.24 * k, 0.01], [n, 0.17 * k], [-0.3, 0.15 * k]], 0.055, { z: 0.09, c: 0.012, nc: true });
    for (const [z, ry, x] of [[0.125, 0, n / 2], [-0.0 + 0.055, Math.PI, n / 2]]) signs.text(b, text, x, -0.06 * k, z, 0.135 * k, { center: true, ry });
    for (const x of [-0.05, 0.05]) b.box('metal', x, -0.02, 0.122, 0.03, 0.03, 0.012, { c: 0, nc: true });
  });
}
function post(b, x, y, z, h, fn) { b.within(trs(x, y, z), () => { b.prism('wood', [[-0.075, -0.5], [0.075, -0.5], [0.06, h], [0, h + 0.09], [-0.06, h]], 0.13, { c: 0.015 }); for (const a of [0.4, 2.3, 4.4]) b.within(trs(Math.sin(a) * 0.19, -0.05, Math.cos(a) * 0.19, a), () => b.prism('cliff', [[-0.13, 0], [0.12, 0], [0.08, 0.15], [-0.07, 0.19]], 0.2, { c: 0.03, nc: true })); fn(); }); }

export function wayfinding(b, signs) {
  const hub = byId.hub;
  { // Where the first bridge begins: one plank across the view, naming the first stop
    const [p, q] = ends(find('threshold', 'hub'), 'threshold'), l = Math.hypot(q.x - p.x, q.z - p.z), d = [(q.x - p.x) / l, (q.z - p.z) / l], w = find('threshold', 'hub').width / 2 + 0.6, x = p.x - d[0] * 2.4 - d[1] * w, z = p.z - d[1] * 2.4 + d[0] * w, y = ground(byId.threshold, x, z);
    post(b, x, y, z, 2.5, () => b.within(trs(0, 0, 0, Math.atan2(-d[0], -d[1])), () => {
      b.box('wood', 0, 1.62, 0.1, 1.72, 0.74, 0.055, { c: 0.012, nc: true }); b.prism('orange', [[-0.72, 1.85], [-0.55, 2.1], [-0.38, 1.85], [-0.38, 2.0], [-0.55, 2.25], [-0.72, 2.0]], 0.02, { z: 0.137, c: 0.003, nc: true });
      signs.text(b, 'STALLIONS', 0.22, 1.98, 0.131, 0.13, { center: true }); signs.text(b, 'Yıldız Stallions', 0.22, 1.76, 0.131, 0.085, { center: true });
    }));
  }
  { // At the end of the first bridge: only the first stop, pointing right. The other islands share a smaller post further in, off the main line
    const [p, q] = ends(find('threshold', 'hub'), 'hub'), l = Math.hypot(p.x - q.x, p.z - q.z), d = [(p.x - q.x) / l, (p.z - q.z) / l], w = find('threshold', 'hub').width / 2 + 1.25, x = p.x + d[0] * 7.3 - d[1] * w, z = p.z + d[1] * 7.3 + d[0] * w;
    post(b, x, ground(hub, x, z), z, 2.75, () => { board(b, signs, 'STALLIONS', 2.35, 1, 0, 1.7); board(b, signs, 'Yıldız Stallions', 1.83, 1, 0, 0.95); b.box('orange', 0, 1.38, 0, 0.19, 0.1, 0.19, { c: 0.01, nc: true }); });
    const x2 = -13.4, z2 = 32.6; post(b, x2, ground(hub, x2, z2), z2, 2.75, () => REGIONS.slice(1).map((r) => byId[r.id]).forEach((r, i) => { const l2 = Math.hypot(r.x - x2, r.z - z2); board(b, signs, r.name, 2.5 - i * 0.36, (r.x - x2) / l2, (r.z - z2) / l2, 0.85); }));
  }
  REGIONS.forEach((r, i) => { // Each island: onwards along the route, and home
    const br = find(r.id, 'hub'), [p, q] = ends(br, r.id), l = Math.hypot(p.x - q.x, p.z - q.z), d = [(p.x - q.x) / l, (p.z - q.z) / l], w = br.width / 2 + 0.95, x = p.x + d[0] * 4.6 - d[1] * w, z = p.z + d[1] * 4.6 + d[0] * w, next = REGIONS[i + 1], nb = next && find(r.id, next.id);
    post(b, x, ground(r.isl ?? byId[r.id], x, z), z, nb ? 2.45 : 2.05, () => { if (nb) { const [n] = ends(nb, r.id), m = Math.hypot(n.x - x, n.z - z); board(b, signs, next.name, 2.2, (n.x - x) / m, (n.z - z) / m, 1.05); } board(b, signs, 'THE FORUM', 1.78, -d[0], -d[1], 0.95); });
  });
  for (const br of BRIDGES) if (br.a === 'hub' || br.b === 'hub') { // Forum gates: an arrow on either side, then low lights along the path
    const [p, q] = ends(br, 'hub'), l = Math.hypot(q.x - p.x, q.z - p.z), d = [(q.x - p.x) / l, (q.z - p.z) / l], ry = Math.atan2(-d[0], -d[1]), gate = br.a !== 'threshold' && br.b !== 'threshold';
    for (const s of [-1, 1]) for (const t of [1.6, 5.4, 9.2]) {
      const w = br.width / 2 + 0.42, x = p.x - d[0] * t + d[1] * w * s, z = p.z - d[1] * t - d[0] * w * s, y = ground(hub, x, z), tall = gate && t < 2, h = tall ? 1.25 : 0.62; if (Math.hypot(x, z) < 30.5) continue;
      b.within(trs(x, y, z, ry), () => { b.prism('stone', [[-0.13, -0.4], [0.13, -0.4], [0.1, h], [-0.1, h - 0.07]], 0.16, { c: 0.015 }); for (const f of [-1, 1]) b.box('glow', 0, h - 0.16, 0.079 * f, 0.13, 0.022, 0.012, { c: 0, nc: true }); if (tall) b.prism('champagne', [[-0.075, 0.66], [0, 0.78], [0.075, 0.66], [0.075, 0.76], [0, 0.9], [-0.075, 0.76]], 0.02, { z: 0.088, c: 0.004, nc: true }); });
    }
  }
}
