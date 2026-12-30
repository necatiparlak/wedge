// Bridges. One continuous ramp collider and tall invisible side walls each, whatever they look like.
import { BRIDGES } from './layout.js';
import { trs, prismSoup, arcSoup, tubeSoup } from './kit.js';
import { portal, blade } from './parts.js';
import { rng } from './noise.js';
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function buildBridge(b, br, seed) {
  const { p0, p1, width: W, type } = br, dx = p1.x - p0.x, dz = p1.z - p0.z, dy = p1.y - p0.y;
  const L = Math.hypot(dx, dz), run = L - 2, phi = Math.atan2(dy, run), S = run / Math.cos(phi), hw = W / 2, R = rng(seed);
  const stepped = Math.abs(phi) > 0.095 && type !== 'shards', sink = stepped ? 0.22 : 0;
  const energy = br.region ? `energy_${br.region}` : null;
  const yAt = (z) => (dy * Math.min(Math.max(z - 1, 0), run)) / run;
  const body = { grand: 'concrete', slab: 'board', frames: 'concrete', shards: 'stone', arches: 'plaster' }[type];

  b.within(trs(p0.x, p0.y, p0.z, Math.atan2(dx, dz)), () => {
    // Landings
    for (const [z, y] of [[-1.0, 0], [L + 1.0, dy]]) b.box(type === 'arches' ? 'marble' : 'paving', 0, y - 0.9, z, W, 0.95, 4.2, { c: 0.04 });
    // Collision: ramp and side walls
    b.collide(prismSoup([[-3, -0.6], [-3, 0.05], [1, 0.05], [L - 1, dy + 0.05], [L + 3, dy + 0.05], [L + 3, dy - 0.6]], W, 0), b.m.clone().multiply(trs(0, 0, 0, -Math.PI / 2)));
    for (const s of [-1, 1]) b.barrier(s * (hw - 0.34), -1.8, s * (hw - 0.34), L + 1.8, -2, 7, dy - 2, dy + 7);

    b.within(trs(0, 0, 1, 0, -phi), () => {
      if (type !== 'shards') {
        // Keel: a long wedge, deeper at mid-span
        const n = Math.round(S / 7), len = S / n;
        for (let i = 0; i < n; i++) {
          const k = Math.sin(((i + 0.5) / n) * Math.PI), kd = 1.1 + k * (type === 'grand' ? 3.0 : 1.7);
          b.prism(body, [[-hw, -sink], [hw, -sink], [hw, -0.55], [0.3, -kd], [-0.3, -kd], [-hw, -0.55]], len - 0.05, { z: (i + 0.5) * len, c: 0.04, nc: true });
        }
        if (!stepped) b.box(type === 'arches' ? 'marble' : 'paving', 0, -0.05, S / 2, W - 0.9, 0.09, S, { c: 0, nc: true });
      } else {
        const n = Math.round(S / 3.1), len = S / n;
        for (let i = 0; i < n; i++) {
          const w = hw * (0.94 + R() * 0.2), o = (R() - 0.5) * 0.35, kd = 0.8 + R() * 1.9;
          b.prism(i % 5 === 2 ? 'gloss' : 'stone', [[o - w, 0], [o + w, 0], [o + w, -0.32], [o + 0.15, -kd], [o - 0.15, -kd], [o - w, -0.32]], len - 0.2, { z: (i + 0.5) * len, c: 0.05, nc: true });
        }
      }
      // Edges
      if (type === 'grand' || type === 'slab') {
        const n = Math.round(S / 6.2), len = S / n;
        for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
          const h = type === 'grand' ? 0.85 : 0.95 + 0.25 * ((i + (s > 0 ? 1 : 0)) % 2);
          b.prism(type === 'grand' ? 'board' : 'concrete', [[-len / 2 + 0.06, -0.5], [len / 2 - 0.06, -0.5], [len / 2 - 0.06, h], [-len / 2 + 0.06, h * 0.86]], 0.34, { x: s * (hw - 0.17), z: (i + 0.5) * len, ry: -Math.PI / 2, nc: true });
        }
      } else if (type === 'arches') {
        for (const s of [-1, 1]) {
          b.box('plaster', s * (hw - 0.2), -0.4, S / 2, 0.4, 0.95, S, { c: 0.12, nc: true });
          b.box('champagne', s * (hw - 0.2), 0.78, S / 2, 0.07, 0.07, S, { c: 0.02, nc: true });
          for (let z = 0.4; z < S; z += 2.4) b.box('champagne', s * (hw - 0.2), 0.5, z, 0.05, 0.3, 0.05, { c: 0, nc: true });
        }
      } else {
        for (const s of [-1, 1]) {
          b.box('metal', s * (hw - 0.14), 0.98, S / 2, 0.09, 0.06, S, { c: 0.012, nc: true });
          b.box('metal', s * (hw - 0.14), 0.52, S / 2, 0.025, 0.025, S, { c: 0, nc: true });
          b.box('metal', s * (hw - 0.14), 0.26, S / 2, 0.025, 0.025, S, { c: 0, nc: true });
          for (let z = 0.3; z < S; z += 1.55) b.box('metal', s * (hw - 0.14), -0.1, z, 0.05, 1.1, 0.09, { c: 0, nc: true });
        }
      }
      if (energy) for (const s of [-1, 1]) b.box(energy, s * (hw - 0.40), 0.03, S / 2, 0.05, 0.09, S, { c: 0, nc: true });
    });
    if (stepped) {
      const w = W - 0.7;
      if (dy > 0) b.stairs(type === 'arches' ? 'marble' : 'paving', 0, 0, 1, w, dy, run, { solid: false, base: -0.3 });
      else b.stairs(type === 'arches' ? 'marble' : 'paving', 0, dy, L - 1, w, -dy, run, { solid: false, base: -0.3, ry: Math.PI });
    }
    // Upright elements
    if (type === 'frames') { const n = Math.floor(L / 8.5); for (let i = 0; i < n; i++) { const z = ((i + 0.5) / n) * L; portal(b, i % 2 ? 'board' : 'concrete', z, hw + 0.02, 4.6 + (i % 3) * 0.55, { y: yAt(z), crown: 1.0 + (i % 2) * 0.7, y0: -1.7, nc: true }); } }
    if (type === 'arches') { const n = Math.floor(L / 6.5); for (let i = 0; i < n; i++) { const z = ((i + 0.5) / n) * L, r = hw + 0.05; b.add(i % 3 === 1 ? 'blush' : 'plaster', arcSoup([[r, -0.22], [r + 0.42, -0.22], [r + 0.42, 0.22], [r, 0.22]], -Math.PI * 0.62, Math.PI * 0.62, 36), trs(0, yAt(z) + 1.75, z, 0, -Math.PI / 2), null); } }
    if (type === 'shards') for (let i = 0; i < 9; i++) { const z = 5 + ((L - 10) * i) / 8, s = i % 2 ? 1 : -1, h = 3 + R() * 6; blade(b, 'stone', s * (hw + 0.55 + R() * 0.4), yAt(z) - 1.5, z, 1.7, h, 0.3, 0.45, { nc: true, shift: (R() - 0.5) * 1.4 }); }
    if (type === 'slab') for (let i = 1; i < 4; i++) { const z = (L * i) / 4; for (const s of [-1, 1]) b.prism('board', [[0, -2.2], [0.5, -0.6], [0.95, 3.2], [0.45, 3.6], [0, 1.2]], 1.5, { x: s * hw, y: yAt(z), z, ry: s > 0 ? 0 : Math.PI, nc: true }); }
    if (type === 'grand') {
      // Processional blades that grow towards the monolith
      const n = 8;
      for (let i = 0; i < n; i++) { const z = 7 + ((L - 14) * i) / (n - 1), H = 4.5 + 9.5 * Math.pow(i / (n - 1), 1.5);
        for (const s of [-1, 1]) { b.prism(i % 3 === 1 ? 'board' : 'concrete', [[0, -2.6], [1.1, -1.2], [2.5, H], [1.9, H + 0.9], [0, 0.6]], 1.05, { x: s * hw, y: yAt(z), z, ry: s > 0 ? 0 : Math.PI, c: 0.06, nc: true }); } }
      for (const s of [-1, 1]) b.add('champagne', tubeSoup([V(s * (hw - 0.17), 1.02, 1), V(s * (hw - 0.17), dy + 1.02, L - 1)], [0.03, 0.03], 6), null, null);
    }
  });
}

/** Frame of a bridge for things placed on it later. z runs from br.a to br.b in metres along the ground. */
export function bridgeFrame(br) {
  const { p0, p1 } = br, dx = p1.x - p0.x, dz = p1.z - p0.z, dy = p1.y - p0.y, L = Math.hypot(dx, dz), run = L - 2;
  return { L, w: br.width, m: trs(p0.x, p0.y, p0.z, Math.atan2(dx, dz)), y: (z) => (dy * Math.min(Math.max(z - 1, 0), run)) / run };
}
export function buildBridges(b) { BRIDGES.forEach((br, i) => buildBridge(b, br, 300 + i * 7)); }
