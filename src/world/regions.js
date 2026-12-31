// The hub, the threshold and the six regions. Local +Z always points at the hub.
// Each builder may return { update(time, k) } where k is the region's awakening, 0 to 1.
import * as THREE from 'three';
import { trs, prismSoup, boxSoup, sphereSoup, tubeSoup } from './kit.js';
import { hall, frame, pedestal, portal, blade, dome, light, dynamicBox } from './parts.js';
import { rng, lerp, smoothstep, clamp, easeInOut } from './noise.js';
import { REGIONS } from './layout.js';
import { buildTiltGround, centre } from './tiltground.js';
import { cheese, PLACE, T, A, B } from './cheese.js';
import { BOWL, BOX, MINI } from '../regions/Soft.js';
import { ball, cube, rocker, shape, shapeSoup, stacker } from './toys.js';
import { LECTERN } from '../regions/Entrance.js';
import { glyphSoup, width } from './queso.js';
import { garden } from './garden.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, D = PI / 180;
const stagger = (k, i, n, w = 0.4) => easeInOut(clamp((k - (i / Math.max(1, n)) * (1 - w)) / w, 0, 1));

/* ------------------------------------------------------------------ HUB */
export function hub({ b, signs, isl }) {
  const tiers = 11, r0 = 15, r1 = 6.7, depth = 5.5;
  // Plaza
  b.arc('paving', 0, 0, 0, [[21.4, -1.4], [33.4, -1.4], [33.4, 0.06], [21.4, 0.06]], 0, PI * 2, 128);
  b.arc('marble', 0, 0, 0, [[15, -1.4], [21, -1.4], [21, 0.06], [15, 0.06]], 0, PI * 2, 128);
  b.arc('stone', 0, 0, 0, [[21, -1.4], [21.4, -1.4], [21.4, 0.05], [21, 0.05]], 0, PI * 2, 128);
  b.arc('concrete', 0, 0, 0, [[33.4, -1.6], [34.3, -1.6], [34.3, 0.0], [34.1, 0.1], [33.4, 0.1]], 0, PI * 2, 128);
  // Sunken forum
  const prof = [[15, 0.06], [15.6, -0.2], [15.6, -7.5], [r1, -7.5], [r1, -depth]];
  for (let i = 0; i < tiers; i++) { const r = r1 + ((r0 - r1) * (i + 1)) / tiers, y = -depth + (depth * (i + 1)) / tiers + (i === tiers - 1 ? 0.06 : 0); prof.push([r1 + ((r0 - r1) * i) / tiers + 0.001, y], [r, y]); }
  b.arc('concrete', 0, 0, 0, prof, 0, PI * 2, 112);
  for (let i = 0; i < 4; i++) b.within(trs(0, 0, 0, i * 90 * D), () => b.stairs('marble', 0, -depth, r1 - 0.8, 2.4, depth + 0.07, r0 - r1 + 0.1, { base: -0.5 }));
  b.cyl('gloss', 0, -7.4, 0, r1 + 0.05, r1 + 0.05, 1.9, 96);
  b.arc('energy_core', 0, -5.5, 0, [[5.6, 0], [5.72, 0], [5.72, 0.02], [5.6, 0.02]], 0, PI * 2, 96, { nc: true });
  b.arc('champagne', 0, -5.5, 0, [[3.1, 0], [3.16, 0], [3.16, 0.012], [3.1, 0.012]], 0, PI * 2, 96, { nc: true });
  b.box('energy_core', 0, -5.5, 0, 0.16, 0.02, 8.4, { c: 0, nc: true }); // the cut where the wedge points

  // Six lines run from the regions into the forum
  for (const r of REGIONS) b.within(trs(0, 0, 0, r.a * D), () => {
    b.box(`energy_${r.id}`, 0, 0.055, 32, 0.14, 0.02, 34, { c: 0, nc: true });
    b.decal('stone', 0, 0.066, 24.3, 0.5, 18.2);
    // Wayfinding stele beside each bridge
    b.prism('stone', [[-0.55, -1], [0.55, -1], [0.55, 3.3], [-0.55, 2.7]], 0.42, { x: 3.7, z: 33.2, c: 0.04 });
    const face = (dz, ry, sx) => { signs.text(b, r.name, 3.7 + sx * 0.44, 2.05, 33.2 + dz, Math.min(0.12, 0.88 / (r.name.length * 0.9)), { ry }); signs.text(b, r.line, 3.7 + sx * 0.44, 1.88, 33.2 + dz, Math.min(0.07, 0.88 / (r.line.length * 0.78)), { ry, weight: 400, px: 72 }); };
    face(-0.215, PI, 1);
    b.box(`energy_${r.id}`, 3.7, 0.9, 33.2 - 0.22, 0.05, 0.75, 0.02, { c: 0, nc: true });
  });

  // Blades between the bridges, and a broken ring beam
  const R = rng(4);
  for (const [i, a] of [26, 77.5, 127.5, 180, -127.5, -77.5, -26].entries()) b.within(trs(0, 0, 0, a * D), () => {
    const H = [15, 21, 27, 34, 25, 30, 17][i], n = a === 180 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * 5.4, h = H * (1 - 0.22 * ((k + i) % 2)) + R() * 2;
      blade(b, (k + i) % 3 === 0 ? 'board' : 'concrete', x, 0, 34.6, 6.2, h, 0.9, 1.5, { shift: 5.2 + h * 0.10 });
    }
  });
  const beam = (a0, a1, y, mat, r = 36.2) => b.arc(mat, 0, y, 0, [[r, 0.25], [r + 1.5, 0], [r + 1.5, 1.3], [r, 1.05]], a0 * D, a1 * D, 40);
  beam(66, 139, 9.4, 'concrete'); beam(168, 206, 13.2, 'board'); beam(-139, -88, 11.2, 'concrete');
  // Low benches
  for (const a of [12, 40, 90, 116, 166, 194, -40, -90, -116, -12]) b.arc(a % 4 ? 'marble' : 'concrete', 0, 0, 0, [[29.6, 0], [30.4, 0], [30.4, 0.48], [29.6, 0.48]], (a - 4) * D, (a + 4) * D, 8);
  garden(b, isl);
  signs.text(b, 'WEDGE', 0, 0.075, 27.2, 1.5, { flat: true, center: true, weight: 800, px: 220 });
  return {};
}

/* ------------------------------------------------------------ THRESHOLD */
export function threshold({ b, signs, isl }) {
  isl.plazas = [];
  // Two masses whose gap is the negative of the wedge
  const mass = (z, d, g, mat, h) => { for (const s of [-1, 1]) b.prism(mat, [[g, -2], [10.5, -2], [11.5, h * 0.7], [8.4 + g * 0.4, h], [g + 4.4, h * 0.92]], d, { z, ry: s > 0 ? 0 : PI, c: 0.07 }); };
  mass(-12.4, 7.0, 2.5, 'board', 12); mass(-5.1, 7.0, 2.4, 'concrete', 15); mass(2.2, 7.0, 2.3, 'board', 18); mass(9.3, 6.6, 2.2, 'concrete', 22);
  // Dark first room
  b.box('stone', 0, -2, -16.4, 12, 9, 1.2); b.box('concrete', 0, 5.6, -10.6, 9.6, 1.3, 11.2);
  b.box('paving', 0, -0.9, -1.5, 5.4, 0.95, 29, { c: 0 });
  for (const s of [-1, 1]) {
    b.box('glow', s * 2.52, 0.16, -11.5, 0.04, 0.05, 8.4, { c: 0, nc: true });
    b.box('energy_core', s * 2.28, 0.08, 2.2, 0.04, 0.05, 20, { c: 0, nc: true });
  }
  // The name, cut from metal and set into the raking wall
  b.within(trs(2.4 + (1.55 + 2) * (4.4 / 15.8) - 0.05, 1.55, -5.1, -PI / 2, -Math.atan(4.4 / 15.8)), () => { const cap = 1.15, gap = 0.2, word = [...'WEDGE'], L = word.reduce((s, c) => s + GLYPH[c].w * cap, 0) + gap * 4; let x = -L / 2; for (const c of word) { const g = GLYPH[c]; b.prism('champagne', g.p.map((q) => [q[0] * cap, q[1] * cap]), 0.14, { x, c: 0.012, nc: true, holes: (g.h ?? []).map((h) => h.map((q) => [q[0] * cap, q[1] * cap])) }); x += g.w * cap + gap; } });
  // Lectern of the handbook
  b.within(trs(LECTERN.x, 0, LECTERN.z, PI + 0.32), () => { b.prism('stone', [[-0.17, -0.4], [0.17, -0.4], [0.12, LECTERN.y], [-0.12, LECTERN.y]], 0.26, { c: 0.015 }); b.within(trs(0, LECTERN.y + 0.17, 0, 0, LECTERN.lean), () => { b.box('stone', 0, -0.03, 0, 0.8, 0.05, 0.6, { c: 0.01 }); b.box('champagne', 0, 0.02, 0.27, 0.74, 0.03, 0.03, { c: 0.005, nc: true }); }); b.box('stone', 0, LECTERN.y - 0.06, 0, 0.2, 0.24, 0.2, { nc: true }); });
  b.within(trs(0, 0, 0), () => light(b, 0, 3.6, -10, [1, 0.85, 0.66], 30, 12));
  for (const [x, z, r] of [[-16, 6, 0.5], [17, 2, -0.7], [15, 13, 0.4], [-14, 15, -0.3]]) b.prism('board', [[-1.6, -1.5], [1.8, -1.5], [0.3, 3.4]], 1.1, { x, z, ry: r, rz: r * 0.2 });
  return {};
}

/* ---------------------------------------------------------------- ARENA */
export function arena({ b, signs, isl, dyn, mats, plaza }) {
  plaza(0, -3, 23.5);
  const cz = -4;
  b.within(trs(0, 0, cz), () => {
    // Pitch
    b.box('marble', 0, -0.9, 0, 37, 0.96, 21, { c: 0.02 }); b.box('turf', 0, -0.5, 0, 35.6, 0.585, 19.6, { c: 0 });
    const y = 0.092;
    for (let i = 0; i <= 10; i++) b.decal('white', -15 + i * 3, y, 0, 0.11, 18.4);
    for (const s of [-1, 1]) { b.decal('white', 0, y, s * 9.2, 34.6, 0.16); b.decal('white', s * 17.2, y, 0, 0.16, 18.5); }
    for (let i = 0; i < 50; i++) if (i % 5) for (const z of [-2.4, 2.4, -8.6, 8.6]) b.decal('white', -15 + i * 0.6, y, z, 0.05, 0.4);
    ['10', '20', '30', '40', '50', '40', '30', '20', '10'].forEach((n, i) => { for (const s of [-1, 1]) b.within(trs(-12 + i * 3, 0.1, s * 6.2, s > 0 ? 0 : PI), () => signs.text(b, n, 0, 0, 0, 0.95, { flat: true, center: true, weight: 800, px: 120 })); });
    // Goals
    for (const s of [-1, 1]) {
      const x = s * 17.9;
      b.add('yellow', tubeSoup([V(x + s * 1.3, 0, 0), V(x + s * 1.3, 2.4, 0), V(x + s * 0.9, 3.05, 0), V(x, 3.1, 0)], [0.13, 0.13, 0.12, 0.11], 10));
      b.box('yellow', x, 3.05, 0, 0.14, 0.14, 5.7, { c: 0.02, nc: true }); for (const z of [-2.8, 2.8]) b.box('yellow', x, 3.05, z, 0.11, 7.2, 0.11, { c: 0.02, nc: true });
    }
    // Stand
    const n = 10, prof = [[22, -1.6], [22, 0.5]];
    for (let i = 0; i < n; i++) { const r = 22 + i * 1.02, yy = 0.5 + i * 0.5; if (i) prof.push([r, yy]); prof.push([r + 1.02, yy]); }
    prof.push([32.2, 8.2], [33, 8.2], [33, -1.6]);
    const a0 = PI - 1.28, a1 = PI + 1.28;
    b.arc('concrete', 0, 0, 0, prof, a0, a1, 96);
    for (const a of [-0.85, -0.3, 0.3, 0.85]) b.within(trs(0, 0, 0, PI + a), () => b.stairs('marble', 0, 0, 20.9, 1.5, 5.0, 10.2, { base: -0.3 }));
    for (let i = 0; i < 11; i++) { const a = lerp(a0 + 0.04, a1 - 0.04, i / 10); b.within(trs(0, 0, 0, a), () => b.prism(i % 2 ? 'board' : 'concrete', [[0, -2], [2.6, -2], [0.9, 13.6], [-8.2, 11.4], [-8.0, 10.9], [-0.2, 11.4]], 0.7, { z: 32.7, ry: -PI / 2, c: 0.05 })); }
    b.arc('concrete', 0, 0, 0, [[24.4, 11.0], [33.6, 12.7], [33.6, 13.2], [24.4, 11.5]], a0, a1, 96);
    b.arc('energy_arena', 0, 0, 0, [[24.35, 11.1], [24.4, 11.1], [24.4, 11.3], [24.35, 11.3]], a0, a1, 96, { nc: true });
    for (let i = 1; i < n; i += 2) b.arc('arena_led', 0, 0, 0, [[21.99 + i * 1.02, 0.36 + i * 0.5], [22.0 + i * 1.02, 0.36 + i * 0.5], [22.0 + i * 1.02, 0.44 + i * 0.5], [21.99 + i * 1.02, 0.44 + i * 0.5]], a0 + 0.02, a1 - 0.02, 96, { nc: true });
    for (let i = 0; i < 11; i++) { const a = lerp(a0 + 0.04, a1 - 0.04, i / 10); b.within(trs(0, 0, 0, a), () => b.box('arena_led', 0.42, 7.4, 31.4, 0.05, 3.4, 0.05, { c: 0, nc: true })); }
    [...'YILDIZ STALLIONS'].forEach((ch, i) => { if (ch !== ' ') b.within(trs(0, 0, 0, PI + (7.5 - i) * 0.062), () => signs.text(b, ch, 0, 6.0, 32.12, 1.7, { ry: PI, center: true, weight: 800, px: 160 })); });
  });
  // Floodlight pylons
  const lamps = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0x1a1a1a })), led = (mats.arena_led = new THREE.MeshBasicMaterial({ name: 'arena_led', color: 0x111111 })); led.userData.noShadow = true;
  for (const [x, z, ry, sys] of [[-26, 13, 2.3, 0], [31, -2, -1.75, 1], [-31, -4, 1.75, 0], [15, 26, -2.75, 1]]) b.within(trs(x, 0, z, ry), () => {
    b.prism('concrete', [[-1.1, -2], [1.1, -2], [0.35, 21], [-0.35, 21]], 0.9, { c: 0.05 });
    b.box('metal', 0, 19.2, 0.75, 5.4, 3.6, 0.5, { rx: 0.35, nc: true });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.48, 20), lamps[sys]); m.applyMatrix4(b.m.clone().multiply(trs(0, 19.2, 0.75, 0, 0.35)).multiply(trs(-1.95 + i * 1.3, 0.65 + j * 1.15, 0.27))); m.userData.world = true; dyn.world.push(m);
    }
  });
  // Locker hall
  b.within(trs(24.5, 0, 14, -PI * 0.72), () => {
    hall(b, 13, 9, 4.8, { mat: 'board', door: { w: 3.2, h: 3.2, x: 0 }, slot: 0.7, roof: 'concrete', floor: 'gloss' });
    for (let i = 0; i < 9; i++) { b.box('metal', -5 + i * 1.25, 0.05, -3.55, 1.1, 2.5, 0.6, { c: 0.02 }); b.box('champagne', -5 + i * 1.25 - 0.4, 1.25, -3.23, 0.03, 0.4, 0.03, { c: 0, nc: true }); }
    frame(b, 'arena-01', 5.82, 1.2, 0, -PI / 2, 3.2, 2); frame(b, 'arena-02', -5.82, 1.2, 0, PI / 2, 3.2, 2);
    pedestal(b, 'arena-03', -2.4, 0.05, -0.4, 0.6, 0.55); pedestal(b, 'arena-04', 2.4, 0.05, -0.4, 0.6, 0.55);
  });
  return { anchor: V(0, 0.1, cz + 10.6 + 4), lamps, led, flood: light(b, 0, 13.5, cz, [1, 0.95, 0.84], 0, 46) };
}

/* ---------------------------------------------------------------- BLOCK */
export function block({ b, signs, dyn, mats, plaza }) {
  mats.block_led = new THREE.MeshBasicMaterial({ name: 'block_led', color: 0x111111 }); mats.block_led.userData.noShadow = true;
  plaza(0, 0, 8); plaza(0, -12, 7);
  const R = rng(61);
  // Runway
  b.box('stone', 0, -1, -4, 5.2, 1.1, 41, { c: 0.02 }); b.box('gloss', 0, -0.6, -4, 4.4, 0.86, 40.4, { c: 0.03 });
  for (const s of [-1, 1]) b.box('energy_block', s * 2.32, 0.10, -4, 0.06, 0.05, 40.2, { c: 0, nc: true });
  // Canyon walls
  const S = [ // x, z, w, h, d, ry, mat
    [-6.2, 8, 2.2, 9, 5, 0, 'stone'], [6.4, 9.5, 1.6, 12, 6, 0, 'stone'], [-6.8, 1.6, 3.2, 16, 5.5, 0.03, 'stone'], [6.9, 2.2, 3.0, 8, 5, -0.04, 'board'],
    [-6.3, -5.2, 1.8, 11, 5.4, 0, 'gloss'], [6.6, -4.8, 2.4, 19, 6.2, 0.02, 'stone'], [-10.6, -12.2, 2.6, 21, 6, -0.03, 'stone'], [10.2, -12, 2.0, 13, 5.2, 0, 'gloss'],
    [-12.5, 4.6, 3, 12, 7, 0.06, 'stone'], [13, -1.5, 3.4, 14, 8, -0.05, 'stone'], [-13.5, -6.5, 3.6, 24, 6.5, 0.02, 'stone'], [13.4, -11.5, 4, 26, 6, 0.03, 'stone'],
    [-12, 14, 2.4, 6, 4, 0.3, 'board'], [12.4, 9.5, 2.2, 7, 4.6, -0.2, 'stone'], [-19, 0, 2.6, 9, 5, 0.2, 'stone'], [19.5, -8, 2.8, 11, 5, -0.25, 'stone']];
  // These three stood between the arena bridge and the runway: now open steel gates on a low stone foot, so the way in shows what waits inside
  const open = new Set([S[3], S[9], S[13]]);
  const gate = (x, z, w, h, d, ry) => b.within(trs(x, 0, z, ry), () => {
    b.box('stone', 0, -2, 0, w, 2.45, d, { c: 0.05 }); const top = Math.min(h, 7), n = Math.round(d / 1.15), e = d / 2 - 0.11;
    for (const s of [-1, 1]) b.box('metal', 0, 0.4, s * e, 0.22, top - 0.4, 0.22, { c: 0.02 }); b.box('metal', 0, top - 0.22, 0, 0.22, 0.22, d, { c: 0.02, nc: true });
    for (let i = 1; i < n; i++) b.box('metal', 0, 0.4, -e + (2 * e * i) / n, 0.05, top - 0.6, 0.05, { c: 0 }); for (const y of [1.5, 3.6]) b.box('metal', 0, y, 0, 0.06, 0.05, d - 0.3, { c: 0, nc: true });
  });
  for (const s of S) {
    const [x, z, , h, d, ry, m] = s, solid = !open.has(s), w = s[2] * (solid ? 1 : 0.5); if (!solid) gate(x, z, w, h, d, ry); else b.box(m, x, -2, z, w, h + 2, d, { ry, c: 0.05 }); b.within(trs(x, 0, z, ry), () => { const s = x > 0 ? -1 : 1; b.box('block_led', s * (w / 2 + 0.1), 0.04, 0, 0.05, 0.05, d * 0.94, { c: 0, nc: true }); b.box('metal', s * (w / 2 + 0.1), 0.0, 0, 0.16, 0.04, d * 0.96, { c: 0, nc: true }); });
    b.within(trs(x, 0, z, ry), () => { const s = x > 0 ? -1 : 1; if (h > 10) { const put = (...a) => solid && b.box(...a); put('metal', s * (w / 2 + 0.03), 3.6, 0, 0.08, 0.14, d + 0.1, { c: 0, nc: true }); for (let i = 0; i < 3; i++) if (R() < 0.75) put('glow', s * (w / 2 + 0.01), 5.5 + R() * (h - 8), (R() - 0.5) * d * 0.7, 0.03, 1.4 + R() * 1.6, 0.05, { c: 0, nc: true }); } });
  }
  frame(b, 'block-07', -5.02, 1.1, 8, PI / 2, 3.2, 2.0); frame(b, 'block-08', 5.52, 1.1, 9.5, -PI / 2, 3.2, 2.0);
  // Rails overhead
  for (const z of [6, -1.4, -9]) { b.box('metal', 0, 6.6, z, 14, 0.18, 0.3, { nc: true }); b.box('metal', 0, 7.5, z, 14, 0.12, 0.2, { nc: true }); for (let i = -6; i <= 6; i++) b.box('metal', i * 1.1, 6.7, z, 0.05, 0.85, 0.05, { c: 0, nc: true, rz: i % 2 ? 0.5 : -0.5 }); b.box('glow', 0, 6.52, z, 3.6, 0.05, 0.09, { c: 0, nc: true }); light(b, 0, 5.6, z, [0.9, 0.93, 1], 55, 14); }
  // Vault
  b.within(trs(0, 0, -23.5), () => {
    hall(b, 17, 12, 8.4, { mat: 'stone', roof: 'stone', floor: 'gloss', door: { w: 3.4, h: 6.6, x: 0 }, slot: 0.5, dark: 0.3, power: 90, lightColor: [0.92, 0.94, 1], holes: [-1, 1].map((s) => [[s * 5.6 - 2.0, 0.12], [s * 5.6 + 2.0, 0.12], [s * 5.6 + 2.0, 4.7], [s * 5.6 - 2.0, 4.7]]) });
    b.box('stone', 0, -1, 5.0, 4.4, 1.27, 3.2, { c: 0.02 });
    for (const s of [-1, 1]) {
      const x = s * 7.35; b.add('champagne', tubeSoup([V(x, 0, 3.4), V(x, 2.3, 3.4), V(x, 2.36, 3.3), V(x, 2.36, -3.3), V(x, 2.3, -3.4), V(x, 0, -3.4)], Array(6).fill(0.032), 8), null, null);
      b.box('block_led', x, 2.52, 0, 0.05, 0.04, 6.6, { c: 0, nc: true }); b.box('metal', x, 2.56, 0, 0.16, 0.05, 6.8, { c: 0, nc: true });
      frame(b, `block-0${s > 0 ? 1 : 2}`, s * 7.82, 3.1, 0, -s * PI / 2, 4.6, 3.0);
      pedestal(b, `block-0${s > 0 ? 3 : 4}`, s * 2.6, 0.05, -1.8, 0.75, 0.3, { mat: 'gloss', square: true });
    }
    frame(b, 'block-05', -2.25, 2.5, -5.32, 0, 3.35, 4.8); frame(b, 'block-06', 2.25, 2.5, -5.32, 0, 3.72, 4.8);
  });
  // The overhead track hangs from the bridge beams; carpet leads in from the hub bridge
  for (const z of [6, -1.4, -9]) for (const x of [-1.45, 1.45]) b.box('metal', x, 3.4, z, 0.05, 3.25, 0.05, { c: 0, nc: true });
  for (const [x, z] of [[-5.6, -21.5], [5.6, -21.5], [-2.4, -28.1], [2.4, -28.1]]) b.box('metal', x, 3.4, z, 0.05, 5.0, 0.05, { c: 0, nc: true });
  b.box('carpet', 0, 0.02, 26, 2.3, 0.06, 18.5, { c: 0.01, nc: true });
  const spots = [[0, 5.2, 6.5, 150], [0, 5.2, -4, 110], [-5.2, 3.9, -22.6, 620], [5.2, 3.9, -22.6, 620]].map(([x, y, z, max]) => Object.assign(light(b, x, y, z, [1, 0.88, 0.74], 0, 15), { max }));
  // Turning mirrors
  const mir = [[-3.7, 5], [3.7, -1.5], [-3.7, -8], [3.7, -10.2]].map(([x, z], i) => { const m = dynamicBox(mats.mirror, 1.5, 4.6, 0.09, 0.02); m.position.set(x, 2.65, z); dyn.add(m); b.cyl('metal', x, 0, z, 0.3, 0.3, 0.32, 20); return { m, i }; });
  return { anchor: V(0, 0.27, 13.2), walls: S.filter((s) => !open.has(s)), mirrors: mir, led: mats.block_led, spots, update(t, k) { for (const { m, i } of mir) m.rotation.y = (i % 2 ? -1 : 1) * (0.25 + k * PI * 1.0) + k * Math.sin(t * 0.25 + i) * 0.7; } };
}

/* ---------------------------------------------------------------- CUBES */
export function cubes({ b, signs, dyn, mats, plaza }) {
  plaza(0, 0, 10);
  const R = rng(16);
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.abs(i) + Math.abs(j) < 6) b.box((i + j) % 2 ? 'marble' : 'stone', i * 2.4, -0.8, j * 2.4, 2.36, 0.86 + (R() < 0.12 ? 0.32 : 0), 2.36, { c: 0.03 });
  // Square spiral stair to a lookout
  b.within(trs(-17.5, 0, -7.5, 0.18), () => {
    const c = 2.4, path = []; for (let i = 0; i < 4; i++) path.push([-2 + i, 2]); for (let i = 0; i < 4; i++) path.push([2, 2 - i]); for (let i = 0; i < 4; i++) path.push([2 - i, -2]); for (let i = 0; i < 4; i++) path.push([-2, -2 + i]);
    path.forEach(([x, z], i) => { const h = 0.5 * (i + 1); b.box(i % 5 === 3 ? 'concrete_warm' : i % 3 ? 'concrete' : 'board', x * c, -1.6, z * c, c - 0.04, h + 1.6, c - 0.04, { c: 0.06 }); });
    b.box('concrete', 0, -1.6, 0, 3 * c - 0.05, 9.9, 3 * c - 0.05, { c: 0.08 }); // 8.3 m top
    b.box('board', -c, -1.6, c * 0 + 0, 0.1, 1, 0.1, { nc: true });
    b.box('yellow', -c * 1, 8.3, -c, c - 0.1, c - 0.1, c - 0.1, { c: 0.08 }); b.box('concrete', c, 8.3, -c, c - 0.1, 1.2, c - 0.1, { c: 0.06 });
  });
  // Pavilion: a cube pierced by square windows
  const W = 12.6, H = 12, sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
  b.within(trs(16.5, 0, -10.5, -0.5), () => {
    hall(b, W, W, H, {
      mat: 'concrete', door: { w: 3, h: 3, x: -2.4 }, slot: 0, dark: 0.4, power: 80,
      holes: [sq(1.2, 1.0, 1.6), sq(3.4, 3.6, 1.2), sq(-4.6, 5.4, 2.2), sq(0.2, 6.2, 3.2), sq(4.2, 9.4, 1.0), sq(-1.4, 10.0, 0.8)],
      sideHoles: [sq(-3.8, 1.2, 1.2), sq(0.4, 3.2, 2.4), sq(-4.2, 6.6, 2.8), sq(2.6, 8.4, 1.4)], backHoles: [sq(-3, 5, 3.4), sq(2.4, 8, 1.6)],
    });
    frame(b, 'cubes-01', -3, 1.1, -5.6, 0, 3, 3); frame(b, 'cubes-02', 2.6, 1.1, -5.6, 0, 3, 3);
    b.box('red', 3.6, 0.05, 1.6, 1.8, 1.8, 1.8, { c: 0.06, ry: 0.3 }); b.box('yellow', 3.4, 1.85, 1.7, 1.1, 1.1, 1.1, { c: 0.05, ry: -0.2 }); b.box('blue', -4, 0.05, -2.4, 1.3, 1.3, 1.3, { c: 0.05, ry: 0.5 });
  });
  // The open book
  b.within(trs(0, 0, -20), () => {
    b.box('concrete', 0, -1.6, 0.6, 20, 2.0, 7, { c: 0.06 }); b.stairs('concrete', 0, 0, 5.6, 8, 0.4, 1.4, { ry: PI, base: -0.5 });
    for (const s of [-1, 1]) b.within(trs(s * 0.2, 0.4, -1.4, -s * 0.42), () => {
      b.box('board', s * 4.6, 0, -0.35, 9.2, 11.6, 0.5, { c: 0.06 });
      for (let i = 0; i < 7; i++) b.box('marble', s * (4.45 - i * 0.05), 0.35, i * 0.075, 8.8 - i * 0.1, 10.9 - i * 0.03, 0.05, { c: 0, nc: i < 6 });
      frame(b, s > 0 ? 'cubes-04' : 'cubes-03', s * 4.35, 1.9, 0.5, 0, 6.6, 6.6, { mat: 'champagne', t: 0.05, nc: true });
    });
  });
  b.grouped('cubes_hand', () => b.cyl(null, 0, -0.5, -10.6, 1.9, 1.9, 6, 14)); // wrist of the hand that rises later
  // Loose blocks
  for (const [x, z, s, m, ry] of [[-8, 17, 1.6, 'red', 0.4], [-9.7, 17.6, 1.0, 'concrete', 0.9], [11, 12, 2.4, 'concrete', 0.2], [12.4, 9.8, 1.2, 'blue', 0.7], [10.6, 12.4, 1.2, 'yellow', 0.1], [-24, 6, 3, 'concrete', 0.3], [23, 4, 2, 'board', 0.8]])
    b.box(m, x, (s === 1.2 && m === 'yellow') ? 2.35 : -0.3, z, s, s, s, { ry, c: 0.05 });
  // Scattered cubes that solve themselves
  const list = [], cols = ['concrete', 'marble', 'red', 'yellow', 'blue', 'stone'];
  for (let i = 0; i < 27; i++) { const m = dynamicBox(mats[cols[(i * 7) % 6]], 1.16, 1.16, 1.16, 0.05); dyn.add(m); list.push({ m, a: R() * 6.28, r: 3.5 + R() * 6, y: 4.5 + R() * 6, s: R() * 6, g: V((i % 3) - 1, Math.floor(i / 9), (Math.floor(i / 3) % 3) - 1).multiplyScalar(1.2) }); }
  return { anchor: V(0, 0.08, 7.2), update(t, k) { list.forEach((c, i) => { const e = stagger(k, i, 27, 0.3), a = c.a + t * 0.07;
    c.m.position.set(lerp(Math.sin(a) * c.r, c.g.x, e), lerp(c.y + Math.sin(t * 0.6 + c.s) * 0.4, c.g.y + 10.8 + Math.sin(t * 0.5) * 0.15, e), lerp(Math.cos(a) * c.r, c.g.z, e));
    c.m.rotation.set((c.s + t * 0.13) * (1 - e), (c.a + t * 0.1) * (1 - e), 0); }); } };
}

/* ----------------------------------------------------------------- TILT */
export function tilt({ b, signs, dyn, mats, plaza }) {
  plaza(0, 4, 8);
  const R = rng(99);
  // The sunken building
  b.within(trs(1, -0.55, -13, 0.1, 0.035, 0.115), () => {
    hall(b, 20, 13, 6.4, { mat: 'board', roof: 'concrete', floor: 'paving', door: { w: 2.6, h: 3.6, x: -3.4 }, slot: 1.0, dark: 0.18, base: -4, power: 20, lightColor: [1, 0.9, 0.7], holes: [[[2.5, 1.4], [8, 1.4], [8, 2.6], [2.5, 2.6]]] });
    b.box('board', 4.5, 7.4, -1.5, 9, 5.4, 8.5, { c: 0.06 }); b.box('concrete', -7, 7.4, -2, 4.5, 2.2, 7);
    // Obstructed corridor
    b.box('concrete', -1.2, 0, 1.2, 0.4, 3.0, 6.4); b.box('concrete', 2.4, 0, -1.6, 0.4, 3.0, 7.2); b.box('concrete', 5.6, 0, 1.4, 0.4, 2.2, 6.2);
    frame(b, 'tilt-01', -9.32, 2.7, 0, PI / 2, 4.4, 2.5); frame(b, 'tilt-02', 0.6, 1.7, -5.82, 0, 2.5, 2.5); frame(b, 'tilt-04', -3.6, 2.1, -5.82, 0, 2.0, 2.5); frame(b, 'tilt-05', 4.0, 1.1, -5.82, 0, 2.0, 2.5); frame(b, 'tilt-03', 9.32, 1.1, 0, -PI / 2, 4.4, 2.5);
    for (let i = 0; i < 16; i++) b.box('yellow', -3.4 + (i > 9 ? (i - 9) * 0.85 : 0), 0.05, 5.4 - Math.min(i, 9) * 0.98 , i > 9 ? 0.8 : 0.5, 0.035, i > 9 ? 0.5 : 0.9, { c: 0, nc: true });
  });
  b.pad(0, 10.4, 18); buildTiltGround(b);
  // Fallen and leaning slabs
  for (const [x, z, w, h, d, ry, rx, rz, m] of [[-25, -1, 5, 9, 1.0, 0.5, 0.34, 0.1, 'concrete'], [-19, -6, 6, 12, 1.2, 0.9, -0.22, 0.16, 'board'], [25, 1, 4, 7, 0.9, -0.6, 0.5, -0.1, 'concrete'], [21, -8, 5, 14, 1.3, -1.0, 0.2, -0.13, 'board'], [-9, 27, 3, 0.8, 5, 0.5, 0.1, 0.12, 'concrete'], [-24, 8, 3, 6, 0.9, 0.2, 0.5, 0.1, 'concrete']])
    b.box(m, x, -0.8, z, w, h, d, { ry, rx, rz, c: 0.06 });
  // A ramp that leads nowhere
  b.within(trs(8, 0, 26, 1.72), () => { b.prism('concrete', [[0, -1.2], [0, 0], [10, 3.4], [12.6, 3.4], [12.6, 2.9], [10.4, 2.8], [2, -1.2]], 2.6, { ry: -PI / 2 }); b.box('concrete', 0, 2.2, 12.9, 2.6, 4.6, 0.5); for (const s of [-1, 1]) b.box('metal', s * 1.22, 3.4, 11.3, 0.05, 0.95, 2.4, { c: 0, nc: true }); });
  // Bollards placed exactly in the way
  for (const [x, z] of [[-1.6, 25.2], [0.1, 24.6], [-0.9, 26.6]]) { b.cyl('metal', x, -0.3, z, 0.13, 0.13, 1.25, 14); b.cyl('champagne', x, 0.8, z, 0.135, 0.135, 0.06, 14, { nc: true, c: 0.005 }); }
  // Pieces of a broken stair that rise with the installation
  const n = 15, st = Array.from({ length: n }, (_, i) => {
    const m = dynamicBox(mats[i % 4 === 1 ? 'board' : 'concrete'], 3.0, 0.42, 0.95, 0.04); dyn.add(m);
    return { m, p: V((R() - 0.5) * 30, 5.5 + R() * 5, 8 + (R() - 0.5) * 20), r: [R() * 2 - 1, R() * 6, R() * 2 - 1], s: R() * 6, g: V(Math.sin(i * 2.1) * (9 + R() * 4), 13 + R() * 7, 9 + Math.cos(i * 2.1) * 9) };
  });
  return { anchor: V(...centre(5, 5)).setY(0.08).setZ(centre(5, 5)[1]), update(t, k) { st.forEach((c, i) => { const e = stagger(k, i, n, 0.35); c.m.position.lerpVectors(c.p, c.g, e); c.m.position.y += Math.sin(t * 0.5 + c.s) * 0.22 * (1 - e * 0.85); c.m.rotation.set(c.r[0] * (1 - e), c.r[1] * (1 - e), c.r[2] * (1 - e)); }); } };
}

/* -------------------------------------------------------------- QUESO */
const GLYPH = { // capitals of the entrance. 0..1 height units, brutal chamfered capitals
  W: { w: 1.32, p: [[0, 1], [0.24, 1], [0.37, 0.36], [0.55, 0.86], [0.77, 0.86], [0.95, 0.36], [1.08, 1], [1.32, 1], [1.08, 0], [0.84, 0], [0.66, 0.52], [0.48, 0], [0.24, 0]] },
  E: { w: 0.72, p: [[0, 0], [0.72, 0], [0.72, 0.22], [0.25, 0.22], [0.25, 0.395], [0.64, 0.395], [0.64, 0.605], [0.25, 0.605], [0.25, 0.78], [0.72, 0.78], [0.72, 1], [0, 1]] },
  D: { w: 0.84, p: [[0, 0], [0.56, 0], [0.84, 0.28], [0.84, 0.72], [0.56, 1], [0, 1]], h: [[[0.25, 0.22], [0.25, 0.78], [0.46, 0.78], [0.59, 0.65], [0.59, 0.35], [0.46, 0.22]]] },
  G: { w: 0.86, p: [[0.28, 0], [0.86, 0], [0.86, 0.56], [0.46, 0.56], [0.46, 0.36], [0.62, 0.36], [0.62, 0.22], [0.38, 0.22], [0.25, 0.35], [0.25, 0.65], [0.38, 0.78], [0.84, 0.78], [0.84, 1], [0.28, 1], [0, 0.72], [0, 0.28]] },
};
export function foundry({ b, signs, dyn, mats, plaza }) {
  plaza(0, 14, 7); plaza(0, -4, 9);
  const eye = { x: 0, y: 1.7, z: 14.5 }, d0 = 20, cap = 5.2, gap = 0.62, R = rng(27);
  // Anamorphic word: every letter stands at its own distance and grows with it, so it reads from one spot only.
  const word = [['W', 19.5], ['E', 31], ['D', 24.5], ['G', 37], ['E', 28]];
  const total = word.reduce((s, [c]) => s + width(c) * cap, 0) + gap * (word.length - 1);
  let x = -total / 2; const letters = [];
  word.forEach(([c, dist], i) => {
    const w = width(c), k = dist / d0, s = cap * k, cx = (x + (w * cap) / 2) * k, z = eye.z - dist; x += w * cap + gap;
    b.box(i % 2 ? 'stone' : 'concrete', cx, -1.6, z, w * s * 0.92, 1.6 + eye.y - 0.05, 2.0 * k, { c: 0.05 });
    b.cyl('champagne', cx, eye.y - 0.05, z, 0.5 * k, 0.5 * k, 0.05, 40, { nc: true, c: 0.01 });
    const geo = glyphSoup(c, s, 1.15 * k, 0.03).toGeometry(); // letters of the island's own typeface
    const m = new THREE.Mesh(geo, mats.cheese); m.castShadow = m.receiveShadow = true; m.position.set(cx, eye.y, z); dyn.add(m);
    letters.push({ m, s, d: 1.15 * k, r: [1.15, -0.95, 1.9, -1.35, 0.85][i], i });
  });
  // The viewing mark
  b.arc('champagne', eye.x, 0.05, eye.z, [[0.9, 0], [0.96, 0], [0.96, 0.02], [0.9, 0.02]], 0, PI * 2, 48, { nc: true });
  b.cyl('stone', eye.x, -0.8, eye.z, 1.6, 1.6, 0.85, 48, { c: 0.02 });
  // Type case: a field of metal sorts, low enough to look over
  b.pad(-13, 21, 7);
  for (const [ox, oz, nx, nz] of [[-19, 14.4, 11, 8], [-14, 22, 9, 9]]) {
    b.box('stone', ox + nx * 0.35 - 0.35, -1, oz + nz * 0.35 - 0.35, nx * 0.7 + 0.5, 1.12, nz * 0.7 + 0.5, { c: 0.03 });
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const h = 0.14 + Math.pow(R(), 3) * 1.3; b.box(R() < 0.12 ? 'champagne' : 'metal', ox + i * 0.7, 0.1, oz + j * 0.7, 0.62, h, 0.62, { c: 0.025, nc: h < 0.4 }); }
  }
  // Press hall
  b.within(trs(27, 0, -5.5, -PI * 0.38), () => {
    hall(b, 14, 10, 5.6, { mat: 'concrete', roof: 'board', floor: 'gloss', door: { w: 3.6, h: 3.8, x: 0 }, slot: 1.1 });
    frame(b, 'type-01', -3.6, 1.1, -4.32, 0, 2.1, 3); frame(b, 'type-02', 0, 1.1, -4.32, 0, 2.1, 3); frame(b, 'type-03', 3.6, 1.1, -4.32, 0, 2.1, 3);
    b.box('stone', 0, 0.05, 0.4, 5.2, 0.85, 1.5, { c: 0.03 }); b.cyl('metal', -1, 0.9, 0.4, 0.05, 0.05, 0.05, 8, { nc: true });
    b.add('metal', tubeSoup([V(-1.9, 1.25, -0.3), V(-1.9, 1.25, 1.1)], [0.32, 0.32], 28), null, null);
  });
  // Foundation of the building that is still to come, and its colliders, switched on when it rises
  b.pad(PLACE.x, PLACE.z, 12.5);
  b.within(trs(PLACE.x, 0, PLACE.z, PLACE.ry), () => {
    b.prism('concrete', [[T[0], T[1] + 1], [A[0] + 1, A[1] - 0.8], [B[0] - 1, B[1] - 0.8]], 1.2, { y: -0.55, rx: PI / 2, c: 0.03 });
    for (const [p, q] of [[T, A], [A, B], [B, T]]) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let i = 0; i < 14; i++) { const k = (i + 0.5) / 14; b.decal('white', p[0] + (q[0] - p[0]) * k, 0.062, p[1] + (q[1] - p[1]) * k, 0.05, (L / 14) * 0.6, Math.atan2(q[0] - p[0], q[1] - p[1])); } }
    b.grouped('cheese', () => { b.ghost = true; cheese(b); b.barrier(-8, -7.5, -5.98, -3.1, -1, 7); b.barrier(-8, -7.5, -3.6, -7.5, -1, 7); b.ghost = false; });
  });
  // Leaning slab with a cut counterform, on the west side
  b.prism('board', [[-5, -1.5], [5, -1.5], [5, 11], [-5, 11]], 1.1, { x: -26, z: -4, ry: 1.15, rx: -0.12, c: 0.06, holes: [[[-2.2, 1.6], [0.6, 1.6], [2.2, 3.2], [2.2, 7.4], [0.6, 9], [-2.2, 9]]] });
  return { anchor: V(3.0, 0.06, 12.8), letters, glyphs: word.map((q) => q[0]), update(t, k) { for (const l of letters) { const e = stagger(k, l.i, 5, 0.5); l.m.rotation.y = (l.r + Math.sin(t * 0.12 + l.i) * 0.2) * (1 - e); } } };
}

/* ----------------------------------------------------------------- SOFT */
export function soft({ b, signs, dyn, mats, plaza, water }) {
  plaza(0, 0, 9.5);
  // The bowl sits low, so the visitor can look into it; an invisible wall keeps everyone out of the milk
  b.arc('plaster', BOWL.x, 0, BOWL.z, [...BOWL.inner, [4.32, 1.3], [4.44, 1.22], [4.3, 0.6], [3.9, -0.1], [3.0, -0.7], [0, -0.8]], 0, PI * 2, 96, { smooth: true });
  b.arc('marble', BOWL.x, 0, BOWL.z, [[4.0, -0.5], [5.3, -0.5], [5.3, 0.06], [5.2, 0.12], [4.0, 0.12]], 0, PI * 2, 96); b.arc('champagne', BOWL.x, 1.26, BOWL.z, [[4.28, 0], [4.36, 0], [4.36, 0.045], [4.28, 0.045]], 0, PI * 2, 96, { nc: true });
  for (let i = 0; i < 28; i++) { const q = (k) => [BOWL.x + Math.sin((k / 28) * PI * 2) * 4.5, BOWL.z + Math.cos((k / 28) * PI * 2) * 4.5], u = q(i), v = q(i + 1); b.barrier(u[0], u[1], v[0], v[1], -1, 6); }
  b.box('marble', BOX.x, -0.5, BOX.z, BOX.w + 0.7, 0.56, BOX.d + 0.7, { ry: 0.35, c: 0.04 }); b.grouped('soft_box', () => b.box(null, BOX.x, 0, BOX.z, BOX.w, BOX.h, BOX.d, { ry: 0.35 }));
  b.cyl('marble', MINI.x, -0.4, MINI.z, 1.15, 1.12, 0.46, 56, { c: 0.02 }); b.cyl('toy_cream', MINI.x, 0.04, MINI.z, 0.56, 0.46, MINI.y - 0.06, 48, { c: 0.03 }); b.cyl('champagne', MINI.x, MINI.y - 0.024, MINI.z, 0.48, 0.48, 0.022, 48, { nc: true, c: 0.004 });
  dome(b, 'plaster', 0, -15, 9, 0, { w: 1.7, h: 2.2, trim: 'blush' });
  dome(b, 'blush', -15.5, -5.5, 6, 0.85, { trim: 'plaster' });
  dome(b, 'plaster', 15.5, -6.5, 6.6, -0.85, { trim: 'champagne' });
  b.within(trs(0, 0, -15), () => {
    for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * 0.62; pedestal(b, `soft-0${i + 1}`, Math.sin(a) * 5.4, 0.06, Math.cos(a) * 5.4, 0.62, 0.95, { mat: i % 2 ? 'blush' : 'plaster' }); }
    ['soft-info-b', 'soft-campaign-3', 'soft-campaign-2', 'soft-campaign-1', 'soft-info-a'].forEach((id, i) => { const a = PI + (i - 2) * 0.62, w = id.includes('info') ? 2.1 : 1.53; b.within(trs(Math.sin(a) * 7.3, 0, Math.cos(a) * 7.3, a + PI), () => { b.box('plaster', 0, 0, -0.14, w + 0.5, 3.75, 0.16, { c: 0.03 }); frame(b, id, 0, 0.5, 0, 0, w, 3, { mat: 'champagne', t: 0.03, nc: true }); }); });
    b.cyl('champagne', 0, 0.06, 0, 1.5, 1.5, 0.03, 64, { nc: true, c: 0.01 });
  });
  b.within(trs(-15.5, 0, -5.5, 0.85), () => pedestal(b, 'soft-06', 0, 0.06, -1.6, 0.9, 0.8, { mat: 'plaster' }));
  b.within(trs(15.5, 0, -6.5, -0.85), () => pedestal(b, 'soft-07', 0, 0.06, -1.6, 0.9, 0.8, { mat: 'blush' }));
  // Curved seats, hoops and pools
  for (const [r, a0, a1, h, m] of [[7.6, -1.35, -0.55, 0.5, 'plaster'], [7.6, 0.55, 1.35, 0.5, 'blush'], [10.4, 2.15, 2.65, 0.75, 'plaster'], [10.4, -2.65, -2.15, 0.75, 'plaster']])
    b.arc(m, 0, 0, 0, [[r, -0.6], [r + 0.95, -0.6], [r + 0.95, h - 0.14], [r + 0.8, h], [r + 0.15, h], [r, h - 0.14]], a0, a1, 40, { smooth: true });
  for (const [x, z, r] of [[-11, 11.5, 4.2], [13.6, 13.4, 3.4]]) {
    b.arc('marble', x, 0, z, [[r, -0.6], [r + 0.55, -0.6], [r + 0.55, 0.2], [r + 0.42, 0.32], [r + 0.1, 0.32], [r, 0.2]], 0, PI * 2, 72, { smooth: true });
    b.cyl('stone', x, -0.7, z, r, r, 0.62, 48); water(b, x, 0.14, z, r + 0.02);
  }
  // Toys: five small still lifes, each with room around it. The packaging stays the loudest thing here
  cube(b, 'toy_lavender', -7.4, 0, 16.2, 1.15, 0.5); cube(b, 'toy_yellow', -6.1, 0, 17.3, 0.9, -0.25); cube(b, 'toy_green', -7.0, 1.15, 16.4, 0.8, 0.95); shape(b, 'star', 'toy_yellow', -6.95, 1.95, 16.4, 0.52, 0.35); ball(b, 'toy_cream', -5.4, 15.6, 0.42, 'toy_lavender');
  stacker(b, 7.4, 19.6, 2.7, ['toy_lavender', 'toy_cream', 'toy_green', 'toy_yellow', 'toy_lavender'], 0.3); ball(b, 'toy_green', 9.0, 20.6, 0.55, 'toy_cream'); cube(b, 'toy_cream', 6.3, 0, 21.2, 0.72, 0.6, 'toy_lavender');
  rocker(b, -18.2, 5.2, 1.7, 0.55); shape(b, 'cloud', 'toy_lavender', -20.2, 0, 3.0, 1.25, 0.7); ball(b, 'toy_yellow', -16.6, 3.4, 0.36, 'toy_cream');
  cube(b, 'toy_green', 26.6, 0, 17.6, 1.0, 0.3); cube(b, 'toy_cream', 27.9, 0, 18.3, 0.8, -0.5, 'toy_yellow'); shape(b, 'moon', 'toy_yellow', 26.6, 1.0, 17.6, 0.62, -0.7); ball(b, 'toy_lavender', 25.6, 18.9, 0.4, 'toy_cream');
  stacker(b, -11.4, -16.6, 1.7, ['toy_green', 'toy_yellow', 'toy_cream', 'toy_lavender'], 1.2); ball(b, 'toy_lavender', -10.2, -17.4, 0.6, 'toy_yellow'); cube(b, 'toy_yellow', 10.4, 0, -17.2, 0.95, 0.4); ball(b, 'toy_cream', 11.6, -16.6, 0.45, 'toy_green');
  // A mobile over the bowl: star, moon and cloud, cut from wood
  const R = rng(8), sp = Array.from({ length: 8 }, (_, i) => { const kind = ['star', 'cloud', 'moon'][i % 3], r = kind === 'cloud' ? 0.62 + R() * 0.3 : 0.42 + R() * 0.22, m = new THREE.Mesh(shapeSoup(kind, r).toGeometry(), mats[{ star: 'toy_yellow', cloud: i % 2 ? 'toy_cream' : 'toy_lavender', moon: 'toy_cream' }[kind]]); m.castShadow = m.receiveShadow = true; dyn.add(m); return { m, r, a: 0.72 + ((i * 0.618) % 1) * (PI * 2 - 1.44), d: 8.6 + R() * 4.2, h: 4.2 + R() * 5.6, s: R() * 6 }; });
  return { anchor: V(0, 0.08, 8.4), update(t, k) { sp.forEach((c, i) => { const e = stagger(k, i, 8, 0.4), a = c.a + Math.sin(t * 0.07 + c.s) * 0.12 * e; c.m.position.set(Math.sin(a) * c.d, lerp(c.r * 0.9, c.h + Math.sin(t * 0.7 + c.s) * 0.3, e), Math.cos(a) * c.d - 0.5); c.m.rotation.y = a + Math.sin(t * 0.3 + c.s) * 0.5; }); } };
}

export const REGION_BUILDERS = { hub, threshold, arena, block, cubes, tilt, foundry, soft };
