// The hidden forest. Loaded the first time the beam can be entered, with its own collision world, light and haze.
// While the visitor is here the main world is not drawn at all.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Builder, Soup, trs, prismSoup } from '../world/kit.js';
import { rng, noise2, lerp, clamp, smoothstep } from '../world/noise.js';
import { outline, terrainHeight, pathDistance } from '../world/layout.js';
import { bakeMask, terrainGeometry, cliffGeometry, rimBarrier, rockGeometry } from '../world/island.js';
import { terrainMaterial, foliageMaterial, waterMaterial, fallMaterial, cliffMaterial } from '../world/materials.js';
import { shared, fogUniforms, FOG_GLSL, SUN } from '../world/atmosphere.js';
import { tropicalShapes } from '../world/tropics.js';
import { budget, fallingLeaves, pollen } from '../world/particles.js';
import { CollisionWorld } from '../core/Collision.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rest = () => new Promise((r) => setTimeout(r, 0));
const WATER = -0.42, HOME = [0, 31.5], GATE = [0, 37.5];
const LOOP = [[0, 37], [0, 27], [-6, 18], [-16, 11], [-25, -3], [-21, -19], [-7, -31], [11, -28], [24, -15], [22.5, 4], [12, 17], [0, 27]], SPUR = [[-6, 18], [-1.5, 6.5]];
const REST = { capybara: [[-7.5, 4.5], [8.5, 5.5], [9.5, -11], [-13, -3]], tortoise: [[-12, 24], [14, -22], [10, 25]] }, LAWNS = Object.values(REST).flat(); // small open places where animals stay
const lawn = (x, z) => LAWNS.reduce((m, [u, v]) => Math.min(m, Math.hypot(x - u, z - v)), 1e9);
const POND = [[0, -6, 7.6], [-5.5, -8.5, 5], [5, -3, 5.2]], STREAM = [[6, -3], [14, 1], [21, 5.5], [30, 7], [40, 12], [50, 13], [66, 17]];

const segDist = (P, x, z) => { let b = 1e9; for (let i = 0; i + 1 < P.length; i++) { const [x0, z0] = P[i], dx = P[i + 1][0] - x0, dz = P[i + 1][1] - z0, t = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1); b = Math.min(b, Math.hypot(x - x0 - dx * t, z - z0 - dz * t)); } return b; };
/** Signed distance to the shore, negative in the water. */
const shore = (x, z) => { let b = segDist(STREAM, x, z) - 1.9 - 0.5 * noise2(x * 0.3, z * 0.3); for (const [px, pz, r] of POND) b = Math.min(b, Math.hypot(x - px, z - pz) - r); return b + 0.5 * noise2(x * 0.45 + 9, z * 0.45); };

export async function createForest(ctx) { const f = new Forest(ctx); await f.build(); return f; }

class Forest {
  constructor(ctx) {
    this.ctx = ctx; this.id = 'forest'; this.active = false; this.reach = 1e4; this.group = new THREE.Group(); this.group.name = 'Secret_forest'; this.group.visible = false; ctx.scene.add(this.group);
    const isl = (this.isl = { id: 'forest', name: '', x: 0, y: 24, z: -1500, r: 57, depth: 62, seed: 71.3, yaw: 0, cuts: [], paths: [], plazas: [], pads: [] });
    for (const P of [LOOP, SPUR]) for (let i = 0; i + 1 < P.length; i++) isl.paths.push({ x0: P[i][0], z0: P[i][1], x1: P[i + 1][0], z1: P[i + 1][1], w: 1.15 + 0.3 * noise2(i * 3.1, 4) });
    isl.relief = (x, z) => { const s = shore(x, z), free = smoothstep(0.5, 6, Math.min(pathDistance(isl, x, z), s - 0.4)) * smoothstep(1.02, 0.8, Math.hypot(x, z) / isl.r); return free * (1.5 * (0.45 + noise2(x * 0.055 + 3, z * 0.055)) + 0.5 * noise2(x * 0.17, z * 0.17 + 5) + 2.6 * Math.exp(-(x * x + (z + 21) ** 2) / 34)) - lerp(1.15, 0.8, smoothstep(9, 16, Math.hypot(x, z + 6))) * smoothstep(0.7, -1.3, s); };
  }
  h(x, z) { return terrainHeight(this.isl, x, z); }
  w(x, y, z) { return V(this.isl.x + x, this.isl.y + y, this.isl.z + z); }
  mesh(geo, mat, name, o = {}) { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false && !o.fx; if (o.fx) { m.frustumCulled = false; m.renderOrder = o.order ?? 24; } this.group.add(m); return m; }
  many(geo, mat, list, name, cast = true) { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.name = name; m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m); return m; }

  async build() {
    const { renderer, world } = this.ctx, { isl } = this, tex = world.tex, R = rng(4711), load = (u) => new THREE.TextureLoader().loadAsync(new URL(`../../assets/textures/${u}`, import.meta.url).href);
    const [leaves, animals] = await Promise.all([load('foliage_tropical.webp'), new GLTFLoader().loadAsync(new URL('../../assets/models/animals.glb', import.meta.url).href)]); leaves.colorSpace = THREE.SRGBColorSpace; leaves.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const green = foliageMaterial({ foliage: leaves }), mats = world.mats, wood = mats.bark, moss = cliffMaterial(tex, 0.3), b = new Builder('forest', 5), solid = new Builder('forest_solid', 6); b.push(trs(isl.x, isl.y, isl.z)); solid.push(trs(isl.x, isl.y, isl.z));

    // What grows where, from the tallest layer down
    const shapes = tropicalShapes(), bins = {}, trunks = [], spots = [], put = (kind, x, z, s, ry = R() * 6.28, dy = 0, tilt = 0) => { const v = Math.floor(R() * shapes[kind].length); (bins[`${kind}${v}`] ??= { shape: shapes[kind][v], kind, list: [] }).list.push(trs(isl.x + x, isl.y + this.h(x, z) + dy, isl.z + z, ry, tilt).scale(V(s, s, s))); };
    const grow = (kind, n, o) => { let k = 0; for (let i = 0; k < n && i < n * 40; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * isl.r * 0.97, x = Math.sin(a) * d, z = Math.cos(a) * d; if (d > outline(isl, Math.sin(a), Math.cos(a)) - o.rim) continue; const pd = pathDistance(isl, x, z), s = shore(x, z); if (pd < o.path || (o.near && pd > o.near && s > o.near) || s < (o.shore ?? 0.5) || Math.hypot(x - HOME[0], z - HOME[1]) < (o.home ?? 5) || lawn(x, z) < (o.lawn ?? 2.7) || (o.gap && trunks.some((q) => Math.hypot(q[0] - x, q[1] - z) < o.gap + q[2]))) continue; const e = o.size[0] + R() * (o.size[1] - o.size[0]); put(kind, x, z, e, R() * 6.28, o.dy ?? 0, (R() - 0.5) * (o.tilt ?? 0)); if (o.trunk) { trunks.push([x, z, o.trunk, kind, e]); solid.add(null, post(o.trunk), trs(x, this.h(x, z) - 0.5, z)); } else if (o.spot) spots.push([x, z]); k++; } };
    grow('giant', 36, { path: 2.4, rim: 4, gap: 4.6, shore: 2, home: 9, size: [0.85, 1.2], trunk: 0.85, tilt: 0.06 }); grow('palm', 74, { path: 1.3, rim: 2.5, gap: 2.4, shore: 0.6, home: 6, size: [0.8, 1.2], trunk: 0.24, tilt: 0.1 }); grow('mid', 112, { path: 1.5, rim: 2, gap: 2.2, shore: 0.9, home: 7, size: [0.85, 1.35], trunk: 0.16, tilt: 0.12 }); await rest();
    grow('banana', 84, { path: 0.9, rim: 1.5, gap: 1.2, size: [0.8, 1.35], home: 5 }); grow('monstera', 150, { path: 0.35, near: 7, rim: 1.5, gap: 0.5, size: [0.8, 1.6], home: 4 }); grow('broad', 300, { path: 0.6, rim: 0.8, gap: 0.4, size: [0.7, 1.7], home: 4 }); grow('philo', 230, { path: 0.15, rim: 1, size: [0.55, 1.15], home: 3.4 }); grow('calathea', 260, { path: 0.12, near: 6, rim: 1, size: [0.6, 1.25], home: 3.2 });
    grow('hibiscus', 42, { path: 0.5, near: 3.4, rim: 2, size: [0.7, 1.25], home: 4, spot: true }); grow('heliconia', 84, { path: 0.3, near: 4, rim: 2, shore: 0.1, size: [0.7, 1.2], home: 3.6, spot: true });
    // Vines: ropes from the crowns, ivy on the big trunks
    const ivy = []; for (const [x, z, , kind, e] of trunks) if (kind === 'giant') { for (let i = 0; i < 3; i++) { const a = R() * 6.28, d = 2 + R() * 2.4, u = x + Math.sin(a) * d, v = z + Math.cos(a) * d; if (pathDistance(isl, u, v) > 0.9) put('liana', u, v, 1, R() * 6.28, 14.2 * e); } for (let i = 0; i < 15; i++) { const a = R() * 6.28, s = 0.42 + R() * 0.4, y = 1.8 + R() * R() * 9; ivy.push(trs(isl.x + x + Math.sin(a) * 0.52 * e, isl.y + this.h(x, z) + y, isl.z + z + Math.cos(a) * 0.52 * e, a).scale(V(s, s, s))); } } await rest();

    // Mossy boulders, a cascade that feeds the pond, stepping stones at the ford
    const rocks = [2.2, 9.1, 17.4].map((s) => rockGeometry(s, 3)), rl = [[], [], []], low = [2.2, 9.1, 17.4].map((s) => Soup.from(rockGeometry(s, 1))), rock = (x, z, s, dy = 0, sy = 0.75, ry = R() * 6.28) => { const i = Math.floor(R() * 3), y = this.h(x, z) + dy; rl[i].push(trs(isl.x + x, isl.y + y, isl.z + z, ry).scale(V(s, s * sy, s))); if (s > 0.34) solid.add(null, low[i], trs(x, y, z, ry).scale(V(s, s * sy, s))); };
    for (let i = 0; i < 130; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 52, x = Math.sin(a) * d, z = Math.cos(a) * d, s = 0.16 + R() * R() * 1.5; if (pathDistance(isl, x, z) < s + 0.4 || (shore(x, z) > 1.4 && R() < 0.55) || Math.hypot(x - HOME[0], z - HOME[1]) < 5 || trunks.some((q) => Math.hypot(q[0] - x, q[1] - z) < s + q[2])) continue; rock(x, z, s, -s * 0.12); }
    for (const [x, z, s, y] of [[-2.7, -15.6, 1.7, 0.4], [2.6, -15.8, 1.6, 0.4], [-1.5, -17.2, 1.5, 1.2], [1.4, -17.4, 1.5, 1.1], [0, -18.6, 1.7, 0.9], [-4.4, -15.2, 1.1, 0.2], [4.4, -14.9, 1.2, 0.2], [0.1, -16.3, 1.05, 0.5]]) rock(x, z, s, y);
    for (const [x, z] of [[21.9, 7.6], [22.0, 6.4], [22.2, 5.2], [22.4, 4.0], [22.3, 2.9]]) { const y = WATER + 0.03; b.within(trs(x + (R() - 0.5) * 0.3, y, z, R() * 6), () => b.add('moss', flat(R), null)); }
    for (const [i, g] of rocks.entries()) this.many(g, moss, rl[i], `Forest_rocks_${i}`); await rest();

    const mask = bakeMask(isl, b), md = mask.userData.data, N = mask.userData.N, S = mask.userData.S, H = mask.userData.half; // shade and leaf litter below the trees
    for (const [x, z, , kind] of trunks) { const r = kind === 'giant' ? 5 : 2.4, n = Math.ceil(r * S), ci = (x + H) * S, cj = (z + H) * S; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const u = Math.floor(ci + i), v = Math.floor(cj + j); if (u < 0 || v < 0 || u >= N || v >= N) continue; const k = (v * N + u) * 4 + 2, g = smoothstep(1, 0.1, Math.hypot(i, j) / n) * 80; md[k] = Math.min(105, md[k] + g); } }
    mask.needsUpdate = true; await rest();
    const tg = terrainGeometry(isl); this.mesh(tg, terrainMaterial({ ...tex, paving_basecolor: tex.soil_basecolor, paving_normal: tex.soil_normal }, isl, mask, 0xe4e8c4, isl.y + WATER), 'Forest_ground', { cast: true }); solid.pop(); solid.collide(Soup.from(tg)); await rest();
    this.mesh(cliffGeometry(isl), cliffMaterial(tex), 'Forest_cliff'); rimBarrier(isl, solid); await rest();
    b.build({ moss }, this.group);
    for (const [k, { shape, kind, list }] of Object.entries(bins)) { if (shape.wood.p.length) this.many(shape.wood.toGeometry(), wood, list, `Forest_${k}_wood`); if (shape.leaf.p.length) this.many(shape.leaf.toGeometry(), green, list, `Forest_${k}_leaf`, !['calathea', 'philo'].includes(kind)); } await rest();
    const ferns = [], tufts = [], fl = [], q = this.ctx.quality.grass, lush = mats.grass.clone(); lush.name = 'grass_forest'; lush.onBeforeCompile = mats.grass.onBeforeCompile; lush.customProgramCacheKey = mats.grass.customProgramCacheKey; lush.color.setRGB(1.9, 2.0, 1.4); const old = (cell, w, h, n) => { const s = new Soup(), [cx, cy] = cell, e = 0.006, uv = [[cx / 4 + e, cy / 2 + e], [(cx + 1) / 4 - e, cy / 2 + e], [(cx + 1) / 4 - e, (cy + 1) / 2 - e], [cx / 4 + e, (cy + 1) / 2 - e]]; for (let i = 0; i < n; i++) { const a = (i * Math.PI) / n, x = Math.cos(a) * w / 2, z = Math.sin(a) * w / 2; s.quad([-x, 0, -z], [x, 0, z], [x, h, z], [-x, h, -z], [0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0], uv); } return s.toGeometry(); };
    for (let i = 0; i < 11000 * lerp(0.45, 1, q); i++) { const a = R() * 6.283, d = Math.sqrt(R()) * isl.r, x = Math.sin(a) * d, z = Math.cos(a) * d; if (d > outline(isl, Math.sin(a), Math.cos(a)) - 0.4 || shore(x, z) < 0.15) continue; const pd = pathDistance(isl, x, z); if (pd < R() * 0.5) continue; const kind = R(), s = 0.6 + R() * 0.7, m = trs(isl.x + x, isl.y + this.h(x, z) - 0.03, isl.z + z, R() * 6.28); if (kind < 0.13 && pd > 0.35 && lawn(x, z) > 2.4) ferns.push(m.scale(V(s, s, s))); else (R() < 0.09 ? fl : tufts).push(m.scale(V(0.8, 0.26 + 0.42 * R() * Math.min(1, 0.35 + pd * 0.5) * smoothstep(0.8, 3.2, lawn(x, z) + 0.9), 0.8))); }
    this.many(old([2, 0], 1.35, 0.95, 4), mats.leaves, ferns, 'Forest_ferns', false); this.many(old([0, 0], 1.15, 1, 3), lush, tufts, 'Forest_grass', false); this.many(old([1, 0], 1.15, 1, 3), mats.grass, fl, 'Forest_flowers', false); this.many(old([3, 1], 1.7, 1.9, 1), mats.leaves, ivy, 'Forest_ivy', false); await rest();

    this.water(tex, R); this.col = new CollisionWorld([solid.col]); await rest(); this.life(animals, R, spots); this.light(R); this.gate(R);
    this.group.add(fallingLeaves(trunks.filter((q) => q[3] === 'giant').map(([x, z, , , e]) => ({ p: this.w(x, this.h(x, z), z), r: 4.5, h: 10 * e })), Math.round(110 * budget(this.ctx.quality)), { size: 0.11, reach: 34 }));
  }

  water(tex, R) {
    const s = new Soup(), { isl } = this, up = [0, 1, 0], P = (x, z) => [isl.x + x, isl.y + WATER, isl.z + z], n = 28; for (const [x, z, r] of POND) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, q = r + 1.2; s.tri(P(x, z), P(x + Math.sin(a) * q, z + Math.cos(a) * q), P(x + Math.sin(b) * q, z + Math.cos(b) * q), up, up, up); }
    const end = STREAM.slice(), pts = []; for (let i = 0; i + 1 < end.length; i++) for (let k = 0; k < 6; k++) { const t = k / 6, x = lerp(end[i][0], end[i + 1][0], t), z = lerp(end[i][1], end[i + 1][1], t), d = Math.hypot(x, z); if (d < outline(isl, x / d, z / d) + 0.2) pts.push([x, z]); }
    const side = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l * 3, (b[0] - a[0]) / l * 3]; }); for (let i = 0; i + 1 < pts.length; i++) { const [x, z] = pts[i], [u, v] = pts[i + 1], [a, c] = side[i], [e, f] = side[i + 1]; s.quad(P(x - a, z - c), P(x + a, z + c), P(u + e, v + f), P(u - e, v - f), up); }
    const mat = waterMaterial(tex, 0.62); mat.color.setRGB(0.014, 0.045, 0.034); this.mesh(s.toGeometry(), mat, 'Forest_water');
    const fall = fallMaterial(), sheet = (x, y, z, dx, dz, w, h, out, name) => { const g = new THREE.PlaneGeometry(1, 1, 8, 16), A = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < A.count; i++) { const u = U.getX(i), v = 1 - U.getY(i), o = out * Math.sqrt(v) + 0.15 * Math.cos((u - 0.5) * 3), k = (u - 0.5) * w * (1 + v * 0.25); A.setXYZ(i, isl.x + x + dx * o + dz * k, isl.y + y - h * v * v * 0.5 - h * v * 0.5, isl.z + z + dz * o - dx * k); U.setXY(i, u, v * 0.62); } this.mesh(g, fall, name, { fx: true, order: 22 }); };
    sheet(0, 2.15, -15.9, 0, 1, 1.7, 2.7, 1.25, 'Forest_cascade'); const [ex, ez] = pts[pts.length - 1], l = Math.hypot(ex, ez); sheet(ex, WATER, ez, ex / l, ez / l, 4.2, 34, 3, 'Forest_outfall');
    // Water lilies
    const pad = new THREE.CircleGeometry(0.5, 20, 0.22, 5.85); pad.rotateX(-Math.PI / 2); const list = []; for (let i = 0; i < 46; i++) { const [x, z, r] = POND[i % 3], a = R() * 6.28, d = r * (0.45 + R() * 0.5), u = x + Math.sin(a) * d, v = z + Math.cos(a) * d, k = 0.35 + R() * 0.6; if (shore(u, v) > -0.9 || Math.hypot(u, v + 14) < 3) continue; list.push(trs(isl.x + u, isl.y + WATER + 0.015 + i * 0.0004, isl.z + v, R() * 6.28).scale(V(k, 1, k))); }
    this.many(pad, new THREE.MeshStandardMaterial({ name: 'lily', color: 0x4f7a34, roughness: 0.5 }), list, 'Forest_lilies', false);
    const petal = new Soup(); for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 8; i++) { const a = i * 0.785 + ring * 0.39, o = ring ? 0.13 : 0.2, y = ring ? 0.17 : 0.1, c = [Math.sin(a), Math.cos(a)], d = [Math.cos(a) * 0.045, -Math.sin(a) * 0.045]; petal.quad([0, 0.02, 0], [c[0] * o * 0.6 + d[0], y * 0.5, c[1] * o * 0.6 + d[1]], [c[0] * o, y, c[1] * o], [c[0] * o * 0.6 - d[0], y * 0.5, c[1] * o * 0.6 - d[1]], [-c[0] * 0.5, 1, -c[1] * 0.5]); }
    this.many(petal.toGeometry(), new THREE.MeshStandardMaterial({ name: 'lotus', color: 0xf3b9cf, roughness: 0.7, side: THREE.DoubleSide }), list.filter((_, i) => i % 4 === 0).map((m) => m.clone().scale(V(1.8, 1.6, 1.8))), 'Forest_lotus', false);
  }

  /** Animals wander between resting places, graze, look about and take no notice of the visitor beyond stepping aside. */
  life(gltf, R, spots) {
    const geo = {}; gltf.scene.traverse((m) => { if (m.isMesh) geo[m.name] = m.geometry; }); const hide = new THREE.MeshStandardMaterial({ name: 'hide', vertexColors: true, roughness: 0.85 }), { isl } = this;
    const kinds = { capybara: { n: 5, s: 0.0128, leg: 'capybara_leg', hip: 25.3, at: [[17, 6.4], [-15, 7]], speed: 0.42, homes: REST.capybara, swing: 0.42 }, tortoise: { n: 3, s: 0.0105, leg: 'tortoise_leg', hip: 13, at: [[17, 13], [-17, 13]], speed: 0.09, homes: REST.tortoise, swing: 0.3 } };
    this.herds = Object.entries(kinds).map(([name, k]) => { const body = new THREE.InstancedMesh(geo[name], hide, k.n), legs = new THREE.InstancedMesh(geo[k.leg], hide, k.n * 4); for (const m of [body, legs]) { m.name = `Forest_${name}`; m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); }
      return { k, body, legs, list: Array.from({ length: k.n }, (_, i) => { const h = k.homes[i % k.homes.length], x = h[0] + (R() - 0.5) * 2.4, z = h[1] + (R() - 0.5) * 2.4; return { x, z, a: R() * 6.28, home: h, s: k.s * (i > 2 && name === 'capybara' ? 0.62 : 0.94 + R() * 0.12), wait: R() * 8, to: null, step: 0, go: 0, ph: R() * 6, graze: 0 }; }) }; });
    const blob = new THREE.PlaneGeometry(1, 1); blob.rotateX(-Math.PI / 2); this.blobs = new THREE.InstancedMesh(blob, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, 0.55 * smoothstep(0.5, 0.08, length(vUv - 0.5))); }' }), 8); this.blobs.name = 'Forest_contact'; this.blobs.frustumCulled = false; this.blobs.renderOrder = 3; this.group.add(this.blobs);

    // Butterflies: two hinged wings, drifting around flowers
    const wing = [[0, 0], [0.05, 0.075], [0.115, 0.085], [0.12, 0.02], [0.085, -0.015], [0.09, -0.07], [0.04, -0.085], [0, -0.03]], p = [], c = []; for (const s of [-1, 1]) for (let i = 1; i + 1 < wing.length; i++) for (const q of [wing[0], wing[i], wing[i + 1]]) { p.push(q[0] * s, 0, -q[1]); c.push(Math.hypot(q[0], q[1]) > 0.1 ? 0.12 : 1); }
    const n = 54, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(c, 1)); g.instanceCount = n; const A = [], B = [], C = [], tones = [[0.95, 0.42, 0.06], [0.10, 0.42, 0.95], [0.95, 0.85, 0.35], [0.85, 0.22, 0.30], [0.90, 0.92, 0.88]]; for (let i = 0; i < n; i++) { const [x, z] = spots.length ? spots[Math.floor(R() * spots.length)] : [0, 20]; A.push(isl.x + x, isl.y + this.h(x, z) + 1.1 + R() * 0.9, isl.z + z); B.push(R(), R(), R(), 0.8 + R() * 0.7); C.push(...tones[i % 5]); }
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(A), 3)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(C), 3));
    const flyer = (path, flap, frag) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, ...fogUniforms }, vertexShader: `attribute vec3 aC, aT; attribute vec4 aS; attribute float aEdge; uniform float uTime; varying vec3 vT, vW; varying float vL; vec3 at(float t){ ${path} } void main(){ float t = uTime; vec3 c = at(t), f = normalize(at(t + 0.08) - c), r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f); vec3 p = position; ${flap} vW = c + r * p.x + u * p.y - f * p.z; vT = aT; vL = aEdge; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`, fragmentShader: `varying vec3 vT, vW; varying float vL; ${FOG_GLSL} void main(){ ${frag} }` });
    this.mesh(g, flyer('float k = 0.35 + aS.x * 0.3, o = aS.y * 40.0; return aC + vec3(sin(t * k + o) * 1.5 + sin(t * k * 2.7 + o) * 0.35, sin(t * k * 1.9 + o * 2.0) * 0.35 + sin(t * 3.1 + o) * 0.07, cos(t * k * 0.83 + o) * 1.5 + cos(t * k * 2.3) * 0.3);', 'float w = sin(uTime * (11.0 + aS.z * 5.0) + aS.y * 50.0) * 0.95 * smoothstep(-0.7, 0.2, sin(uTime * 0.9 + aS.y * 20.0)) + 0.25; p *= aS.w; p.y += abs(p.x) * sin(w); p.x *= cos(w);', 'gl_FragColor = vec4(wedgeFog(vT * mix(0.08, 0.85, vL), vW), 1.0);'), 'Forest_butterflies', { fx: true, order: 0 });

    // Macaws circling over the pond
    const q = [], e = [], tri = (a, b, d, k) => { q.push(...a, ...b, ...d); e.push(k, k, k); }; for (const s of [-1, 1]) { tri([0, 0.03, -0.28], [s * 0.075, 0, -0.05], [0, -0.06, 0.1], 0); tri([0, 0.05, -0.1], [s * 0.075, 0, -0.05], [0, 0.03, 0.22], 0); tri([0, 0.03, -0.28], [0, 0.05, -0.1], [s * 0.075, 0, -0.05], 0); tri([0, -0.06, 0.1], [s * 0.075, 0, -0.05], [0, 0.03, 0.22], 0); tri([0, 0.02, 0.18], [s * 0.06, 0.02, 0.5], [0, 0.0, 0.78], 1); tri([s * 0.03, 0.02, -0.14], [s * 0.34, 0.02, -0.17], [s * 0.05, 0.02, 0.14], 0); tri([s * 0.34, 0.02, -0.17], [s * 0.30, 0.02, 0.16], [s * 0.05, 0.02, 0.14], 1); tri([s * 0.34, 0.02, -0.17], [s * 0.66, 0.02, 0.06], [s * 0.30, 0.02, 0.16], 2); }
    const m = 7, bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); bg.setAttribute('aEdge', new THREE.Float32BufferAttribute(e, 1)); bg.instanceCount = m; const a1 = [], a2 = [], a3 = []; for (let i = 0; i < m; i++) { a1.push(isl.x + 1, isl.y + 7.5 + (i % 3) * 1.1, isl.z - 5); a2.push(R(), (i >> 1) * 0.31 + R() * 0.03, i % 2, 0.85 + R() * 0.25); a3.push(...(i % 3 === 2 ? [0.05, 0.28, 0.75] : [0.78, 0.045, 0.03])); }
    bg.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(a1), 3)); bg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(a2), 4)); bg.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(a3), 3));
    this.mesh(bg, flyer('float o = aS.y * 6.283 + t * 0.34, r = 7.5 + aS.x * 3.5 + aS.z * 0.9; return aC + vec3(sin(o) * r, sin(o * 2.0 + aS.x * 5.0) * 0.7 + aS.z * 0.4, cos(o) * r * 0.8);', 'float w = sin(uTime * (7.5 + aS.x) + aS.y * 40.0) * smoothstep(-0.5, 0.3, sin(uTime * 0.7 + aS.x * 9.0)) * 0.75 + 0.12; p *= aS.w; if (abs(p.x) > 0.08) { float k = abs(p.x); p.y += k * sin(w); p.x *= cos(w); }', 'vec3 c = vL < 0.5 ? vT : vL < 1.5 ? mix(vT, vec3(0.9, 0.62, 0.05), 0.75) : vec3(0.04, 0.16, 0.62); gl_FragColor = vec4(wedgeFog(c * 0.9, vW), 1.0);'), 'Forest_macaws', { fx: true, order: 0 });
  }

  /** Shafts of sun: cards that turn around the light's own axis. */
  light(R) {
    const n = 26, g = new THREE.InstancedBufferGeometry(), base = new THREE.PlaneGeometry(1, 1); g.index = base.index; g.setAttribute('position', base.attributes.position); g.instanceCount = n; const c = [], s = [], { isl } = this;
    for (let i = 0; i < n; i++) { const t = i / n, P = LOOP, k = t * (P.length - 1), a = P[Math.floor(k)], b = P[Math.min(P.length - 1, Math.floor(k) + 1)], f = k % 1, x = lerp(a[0], b[0], f) + (R() - 0.5) * 9, z = lerp(a[1], b[1], f) + (R() - 0.5) * 9; c.push(isl.x + x, isl.y + this.h(x, z) - 0.6, isl.z + z); s.push(0.7 + R() * 1.7, 13 + R() * 7, R(), 0.5 + R() * 0.5); }
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(c), 3)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(s), 4));
    this.group.add(pollen(Array.from({ length: n }, (_, i) => c.slice(i * 3, i * 3 + 3)), Math.round(420 * budget(this.ctx.quality))));
    this.mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared, uSun: { value: SUN } }, vertexShader: 'attribute vec3 aC; attribute vec4 aS; uniform vec3 uSun; varying vec2 vP; varying float vA, vS, vG; void main(){ float h = position.y + 0.5; vec3 c = aC + uSun * h * aS.y, r = normalize(cross(uSun, cameraPosition - c)); vP = vec2(position.x * 2.0, h); vS = aS.z; vec3 w = c + r * position.x * aS.x * 2.0; vG = w.y - aC.y - 0.6; vA = aS.w * smoothstep(1.5, 6.0, distance(w, cameraPosition)) * smoothstep(48.0, 26.0, distance(w, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }', fragmentShader: 'varying vec2 vP; varying float vA, vS, vG; uniform sampler2D uNoise; uniform float uTime; void main(){ float e = pow(max(1.0 - vP.x * vP.x, 0.0), 2.0), n = texture2D(uNoise, vec2(vP.x * 0.12 + vS * 7.0, uTime * 0.006 + vS)).r; gl_FragColor = vec4(vec3(1.0, 0.82, 0.48) * e * smoothstep(0.25, 0.7, n) * smoothstep(0.5, 3.2, vG) * smoothstep(1.0, 0.45, vP.y) * vA * 0.34, 1.0); }' }), 'Forest_sunbeams', { fx: true, order: 26 });
  }

  /** The way back: a quiet column of the same light, just behind where one arrives. */
  gate(R) {
    const y = this.h(...GATE), pos = this.w(GATE[0], y + 1.5, GATE[1]), g = new THREE.CylinderGeometry(0.8, 0.95, 9, 36, 1, true), add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: shared }; g.translate(0, 4.5, 0);
    const c = this.mesh(g, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, vertexShader: 'varying vec3 vN, vP; varying float vH; void main(){ vH = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vP = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vN, vP; varying float vH; uniform float uTime; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vP))), 2.0); gl_FragColor = vec4(vec3(2.6, 1.25, 0.5) * f * 0.42 * pow(1.0 - vH, 1.6) * (0.85 + 0.15 * sin(vH * 22.0 - uTime * 1.6)), 1.0); }' }), 'Forest_gate', { fx: true, order: 30 }); c.position.copy(pos).setY(this.isl.y + y - 0.1);
    const n = 70, p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) p[i] = R(); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(p, 3)); const s = new THREE.Points(pg, new THREE.ShaderMaterial({ ...add, vertexShader: 'uniform float uTime; varying float vA; void main(){ float h = fract(position.y + uTime * (0.03 + position.z * 0.03)), a = position.x * 6.283 + uTime * 0.4 + h * 4.0, r = 0.5 + position.z * 1.0; vec4 v = modelViewMatrix * vec4(sin(a) * r, h * 6.0, cos(a) * r, 1.0); vA = smoothstep(0.0, 0.1, h) * smoothstep(1.0, 0.4, h); gl_Position = projectionMatrix * v; gl_PointSize = clamp(46.0 / max(-v.z, 0.3), 1.5, 9.0); }', fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(vec3(3.2, 1.6, 0.7) * smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA * 0.7, 1.0); }' })); s.position.copy(c.position); s.frustumCulled = false; s.renderOrder = 31; s.name = 'Forest_gate_sparks'; this.group.add(s);
    this.ctx.interaction.add({ id: 'forest-gate', pos, radius: 3.6, key: 'use', cone: 0.5, sight: false, label: 'Return to the Forum', enabled: () => this.active && !this.leaving, action: () => this.goBack() });
  }

  /** Swaps the whole stage. Everything touched here is put back by restore(). */
  arrive() {
    const { world, player, interaction, scene, progress, audio, hud, renderer, camera } = this.ctx, { sun, fx } = world, { isl } = this, first = !progress.forest;
    this.saved = { col: player.col, icol: interaction.col, spawn: player.spawn, yaw: player.spawnYaw, fog: scene.fog.density, env: scene.environmentIntensity, sun: sun.intensity, pos: sun.position.clone(), target: sun.target.position.clone(), cam: ['left', 'right', 'top', 'bottom'].map((k) => sun.shadow.camera[k]), bias: sun.shadow.normalBias, hidden: [world.statics, world.dynamics, ...fx.children.filter((c) => !['Sky', 'CloudSea', 'Motes'].includes(c.name))].map((o) => [o, o.visible]) };
    for (const [o] of this.saved.hidden) o.visible = false; this.group.visible = true; world.state.away = true; this.active = true; this.leaving = false; progress.forest = true; audio.place = null;
    fogUniforms.fogDensity.value = scene.fog.density = 0.047; scene.environmentIntensity = 1.5; sun.intensity = 8.2; const c = V(isl.x, isl.y, isl.z); sun.target.position.copy(c); sun.position.copy(SUN).multiplyScalar(420).add(c); Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 42, bottom: -42 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = 0.035; sun.target.updateMatrixWorld(); sun.shadow.needsUpdate = true;
    player.col = interaction.col = this.col; player.spawn = this.w(HOME[0], this.h(...HOME) + 0.12, HOME[1]); player.spawnYaw = 0; player.safe = [player.spawn.clone()]; player.teleport(player.spawn, 0);
    this.clock = 0; this.said = !first; renderer.compile(scene, camera); hud.notice('');
  }
  goBack() { const { hud, audio } = this.ctx; this.leaving = true; audio.fx('veil'); hud.veil(() => this.restore(), true); }
  restore() {
    const { world, player, interaction, scene } = this.ctx, { sun } = world, s = this.saved; this.group.visible = false; world.state.away = false; this.active = false; for (const [o, v] of s.hidden) o.visible = v;
    fogUniforms.fogDensity.value = scene.fog.density = s.fog; scene.environmentIntensity = s.env; sun.intensity = s.sun; sun.position.copy(s.pos); sun.target.position.copy(s.target); sun.target.updateMatrixWorld(); ['left', 'right', 'top', 'bottom'].forEach((k, i) => { sun.shadow.camera[k] = s.cam[i]; }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = s.bias; sun.shadow.needsUpdate = true;
    player.col = s.col; interaction.col = s.icol; player.spawn = s.spawn; player.spawnYaw = s.yaw; const g = s.col.ground(0, 4, 19, 12), p = V(0, (g?.y ?? 0) + 0.1, 19); player.safe = [p.clone()]; player.teleport(p, 0);
  }

  claims() { return this.active; }
  action() { return false; }
  enter() {}
  leave() {}
  update(t, dt, near, p) {
    if (!this.active) return; this.clock += dt; const { hud } = this.ctx;
    if (!this.said && this.clock > 2.6) { this.said = true; hud.big('Thank you for exploring WEDGE.\nThe journey is complete. The world is yours.', 'You are free to explore.', 8500, true); }
    const o = new THREE.Object3D(), M = new THREE.Matrix4(), { isl } = this, px = p.x - isl.x, pz = p.z - isl.z; let bi = 0;
    for (const { k, body, legs, list } of this.herds) {
      list.forEach((c, i) => {
        const away = Math.hypot(px - c.x, pz - c.z), crowded = away < 1.5; if (!c.to) { c.wait -= dt; if (c.wait < 0 || crowded) { for (let q = 0; q < 14 && !c.to; q++) { const a = crowded ? Math.atan2(c.x - px, c.z - pz) + (Math.random() - 0.5) * 1.6 : Math.random() * 6.28, d = 1.6 + Math.random() * 3.6, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d; if (Math.hypot(x - c.home[0], z - c.home[1]) < 6.5 && this.free(c.x, c.z, x, z)) c.to = [x, z]; } c.wait = 5 + Math.random() * 11; } }
        if (c.to) { const dx = c.to[0] - c.x, dz = c.to[1] - c.z, l = Math.hypot(dx, dz), want = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(want - c.a), Math.cos(want - c.a)); c.a += clamp(turn, -dt * 1.1, dt * 1.1); const v = Math.abs(turn) < 0.8 ? 1 : 0.15; c.go = lerp(c.go, v, 1 - Math.exp(-dt * 3)); const m = k.speed * c.go * dt; c.x += Math.sin(c.a) * m; c.z += Math.cos(c.a) * m; c.step += (m / (k.hip * c.s)) * 1.9; if (l < 0.35) c.to = null; } else c.go = lerp(c.go, 0, 1 - Math.exp(-dt * 3));
        c.graze = lerp(c.graze, !c.to && Math.sin(t * 0.23 + c.ph) > 0.1 ? 1 : 0, 1 - Math.exp(-dt * 0.9)); const f = [Math.sin(c.a), Math.cos(c.a)], r = 0.35, y = this.h(c.x, c.z), pitch = Math.atan2(this.h(c.x + f[0] * r, c.z + f[1] * r) - this.h(c.x - f[0] * r, c.z - f[1] * r), 2 * r);
        o.position.set(isl.x + c.x, isl.y + y + Math.abs(Math.sin(c.step)) * 0.012 * c.go + Math.sin(t * 1.5 + c.ph) * 0.0025, isl.z + c.z); o.rotation.set(0, c.a - Math.PI / 2, pitch - c.graze * 0.12, 'YXZ'); o.scale.setScalar(c.s); o.updateMatrix(); body.setMatrixAt(i, o.matrix);
        for (let j = 0; j < 4; j++) { const [ax, az] = k.at[j >> 1], sw = Math.sin(c.step + ((j === 0 || j === 3) ? 0 : Math.PI)) * k.swing * c.go; M.makeRotationZ(sw + c.graze * 0.12).setPosition(ax, k.hip + ax * c.graze * 0.11, (j % 2 ? 1 : -1) * az); legs.setMatrixAt(i * 4 + j, M.premultiply(o.matrix)); }
        o.position.y = isl.y + y + 0.03; o.rotation.z = pitch; o.scale.set(c.s * 118, 1, c.s * 60); o.updateMatrix(); this.blobs.setMatrixAt(bi++, o.matrix);
      }); body.instanceMatrix.needsUpdate = legs.instanceMatrix.needsUpdate = true;
    } this.blobs.instanceMatrix.needsUpdate = true;
  }
  /** Clear straight walk between two points, on dry ground. */
  free(x0, z0, x1, z1) { const a = this.w(x0, this.h(x0, z0) + 0.45, z0), b = this.w(x1, this.h(x1, z1) + 0.45, z1), d = b.sub(a), l = d.length(); for (let t = 0.2; t <= 1; t += 0.2) if (shore(lerp(x0, x1, t), lerp(z0, z1, t)) < 0.5) return false; return this.col.ray(a, d.divideScalar(l), l + 0.8) === null; }
}

const post = (r) => { const pts = Array.from({ length: 6 }, (_, i) => [Math.sin(i * 1.0472) * r, Math.cos(i * 1.0472) * r]), s = new Soup(); for (let i = 0; i < 6; i++) { const [x, z] = pts[i], [u, w] = pts[(i + 1) % 6]; s.quad([x, 0, z], [u, 0, w], [u, 4, w], [x, 4, z], [x + u, 0, z + w]); } return s; };
const flat = (R) => { const n = 9, r = 0.42 + R() * 0.12, p = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283, q = r * (0.86 + R() * 0.28); return [Math.sin(a) * q, Math.cos(a) * q]; }), s = new Soup(); for (let i = 0; i < n; i++) { const [x, z] = p[i], [u, w] = p[(i + 1) % n], o = [x + u, 0.4, z + w], up = [0, 1, 0]; s.tri([0, 0.13, 0], [x * 0.85, 0.11, z * 0.85], [u * 0.85, 0.11, w * 0.85], up, up, up); s.quad([x * 0.85, 0.11, z * 0.85], [u * 0.85, 0.11, w * 0.85], [u, 0, w], [x, 0, z], o); s.quad([x, 0, z], [u, 0, w], [u, -0.7, w], [x, -0.7, z], o); } return s; };
