// Stand-in clothes with real volume, hanging from real hangers. Replaced by models or prints through the manifest.
import * as THREE from 'three';
import { Soup, tubeSoup, boxSoup } from '../world/kit.js';
import { noise3, clamp, lerp, smoothstep } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;

/** Smooth-shaded grid from f(u, v) -> Vector3 with u closed. */
function skin(f, nu, nv, closed = true) {
  const pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (closed) { const N = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, n = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); } } return g;
}
function join(list) {
  const p = [], n = [], u = []; for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); }
  for (let i = 0; i < p.length; i += 3) u.push(p[i] + p[i + 2] * 0.5, p[i + 1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g;
}

const SPEC = { tee: { w: 0.285, h: 0.72, sl: 0.23, sr: 0.105, d: 0.085 }, longsleeve: { w: 0.28, h: 0.73, sl: 0.60, sr: 0.085, d: 0.085 }, hoodie: { w: 0.315, h: 0.70, sl: 0.62, sr: 0.105, d: 0.125, rib: true } };

/** Origin is the hanger hook; the cloth hangs below it, front towards +Z. */
function top(kind) {
  const S = SPEC[kind], y0 = -0.17, neck = 0.088, drop = (x) => y0 - Math.max(0, Math.abs(x) - neck * 0.8) * 0.34, seed = kind.length * 3.1;
  const fold = (x, y, z) => noise3(x * 7 + seed, y * 2.2, z * 6 + seed) * 0.016 + Math.sin(x * 34 + y * 5 + seed) * 0.0065 * smoothstep(0, -0.5, y - y0);
  const body = (u, v) => {
    const t = u * TAU, c = Math.cos(t), s = Math.sin(t), rib = S.rib ? smoothstep(0.07, 0.03, v) : 0, w = S.w * (1 - 0.05 * Math.sin(v * Math.PI)) * (1 - rib * 0.07), x = w * Math.sign(c) * Math.pow(Math.abs(c), 0.72), open = smoothstep(neck, neck * 0.7, Math.abs(x)), topY = drop(x) - (s > 0 ? open * 0.075 : open * 0.008);
    const y = lerp(y0 - S.h + Math.sin(t * 3 + seed) * 0.006, topY, v), dd = S.d * lerp(1, 0.12, smoothstep(0.72, 1, v)) * (1 - rib * 0.25) + open * 0.05 * smoothstep(0.8, 1, v); const z = dd * Math.sign(s) * Math.pow(Math.abs(s), 0.8);
    return V(x, y, z + fold(x, y, z) * (0.35 + Math.abs(s)) * (1 - smoothstep(0.9, 1, v)));
  };
  const parts = [skin(body, 64, 34)];
  for (const sd of [-1, 1]) { // sleeve: a tube that leaves the shoulder and falls
    const long = S.sl > 0.4, dir = long ? V(sd * 0.30, -1, 0.05).normalize() : V(sd * 0.82, -1, 0).normalize(), q = S.sr * 0.92, a = V(sd * (S.w - 0.022 + dir.y * q), drop(S.w - 0.022) - 0.012 - Math.abs(dir.x) * q, 0); // the sleeve head meets the shoulder line
    parts.push(skin((u, v) => { const t = u * TAU, r = S.sr * lerp(1.0, long ? 0.62 : 0.94, v) * (S.rib && v > 0.93 ? 0.80 : 1), c = a.clone().addScaledVector(dir, v * S.sl - 0.02).add(V(sd * 0.03 * Math.sin(v * 2.6), 0, 0.025 * Math.sin(v * 3))), n = V(-dir.y * sd, dir.x * sd, 0); const p = c.addScaledVector(n, Math.cos(t) * r * 0.92).add(V(0, 0, Math.sin(t) * r * 0.62)), k = noise3(p.x * 9, p.y * 13 + seed, p.z * 9) * 0.012 + (long ? Math.sin(p.y * 46 + t * 2) * 0.0055 * smoothstep(0.15, 0.5, v) : 0); return p.addScaledVector(n, Math.cos(t) * k).add(V(0, 0, Math.sin(t) * k)); }, 30, long ? 40 : 14));
  }
  // Neck band
  parts.push(Object.assign(Soup.from(new THREE.TorusGeometry(neck * 0.98, 0.0075, 8, 40)).toGeometry())); const nb = parts.at(-1); nb.scale(1, 0.62, 1); nb.rotateX(Math.PI / 2 - 0.42); nb.translate(0, y0 - 0.028, 0.012);
  if (kind === 'hoodie') {
    parts.push(skin((u, v) => { const a = (u - 0.5) * Math.PI * 1.25, e = v * Math.PI * 0.5, r = 0.165, x = Math.sin(a) * r * Math.cos(e * 0.72), y = y0 - 0.055 + Math.sin(e) * 0.045 - Math.cos(a) * 0.07 * (1 - v), z = -0.035 - Math.cos(a) * 0.125 * (1 - 0.55 * v); return V(x, y - 0.11 * Math.max(0, Math.cos(a)) * (1 - v), z + noise3(x * 12, y * 12, 3) * 0.02); }, 30, 14, false));
    parts.push(skin((u, v) => { const x = lerp(-0.165, 0.165, u), t = Math.abs(u - 0.5) * 2; const y = y0 - S.h + 0.055 + v * 0.21, w = v > 0.35 ? 1 - (v - 0.35) * 0.42 : 1; return V(x * w, y, 0.0 + S.d * Math.pow(1 - Math.min(1, (x * w / S.w) ** 2), 0.42) + 0.019 * (1 - Math.pow(t, 6)) * (1 - Math.pow(Math.abs(v - 0.5) * 2, 8))); }, 18, 12, false));
    for (const s of [-1, 1]) parts.push(tubeSoup([V(s * 0.045, y0 - 0.085, 0.105), V(s * 0.05, y0 - 0.17, 0.135), V(s * 0.044, y0 - 0.27, 0.137)], [0.0045, 0.0045, 0.006], 6).toGeometry());
  }
  return { geo: join(parts), print: (s, x0, x1, ya, yb) => skin((u, v) => { const x = lerp(x0, x1, u) * s, q = clamp(Math.abs(x) / S.w, 0, 0.98), y = y0 - lerp(yb, ya, v), z = s * (S.d * Math.pow(1 - q * q, 0.4) + 0.014); return V(x, y, z); }, 14, 14, false) };
}
function trousers() {
  const y0 = -0.13, W = 0.215, H = 1.02, rise = 0.29, parts = []; const wr = (x, y) => noise3(x * 8, y * 5, 7.7) * 0.016 + Math.sin(y * 38 + x * 9) * 0.004;
  parts.push(skin((u, v) => { const t = u * TAU, c = Math.cos(t), s = Math.sin(t), k = 1 + 0.16 * v, y = y0 - v * rise, z = lerp(0.045, 0.085, v) * s; return V(W * k * Math.sign(c) * Math.pow(Math.abs(c), 0.7), y, z + wr(c, y) * s * smoothstep(0.1, 0.4, v)); }, 52, 14));
  for (const sd of [-1, 1]) parts.push(skin((u, v) => { const t = u * TAU, y = y0 - rise * 0.86 - v * (H - rise * 0.86), r = lerp(0.128, 0.098, Math.pow(v, 0.7)), cx = sd * lerp(0.124, 0.132, v); const c = Math.cos(t), s = Math.sin(t); return V(cx + c * r + wr(c + sd, y) * c, y, s * r * 0.66 + wr(c, y + 3) * s); }, 34, 34));
  const wb = boxSoup(0.44, 0.045, 0.094, 0.018).toGeometry(); wb.translate(0, y0 - 0.02, 0); parts.push(wb); return { geo: join(parts), print: null };
}
const cache = {};
const shape = (type) => (cache[type] ??= type === 'trousers' ? trousers() : top(type));

function hangerGeometry(type) {
  const hook = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * 1.15 - (i / 10) * Math.PI * 1.3; return V(Math.cos(a) * 0.028, Math.sin(a) * 0.028 - 0.028, 0); }), s = tubeSoup([...hook, V(0.0, -0.075, 0), V(0, -0.115, 0)], Array(13).fill(0.0035), 6), add = (q) => { s.p.push(...q.p); s.n.push(...q.n); s.u.push(...q.u); };
  if (type === 'trousers') { add(tubeSoup([V(-0.2, -0.115, 0), V(0.2, -0.115, 0)], [0.006, 0.006], 8)); for (const x of [-0.15, 0.15]) { const b = boxSoup(0.035, 0.06, 0.055, 0.005); for (let i = 0; i < b.p.length; i += 3) { b.p[i] += x; b.p[i + 1] -= 0.135; } add(b); } }
  else for (const d of [-1, 1]) add(tubeSoup([V(0, -0.112, 0), V(d * 0.08, -0.145, 0), V(d * 0.22, -0.205, 0), V(d * 0.245, -0.235, 0)], [0.011, 0.013, 0.012, 0.009], 8));
  return s.toGeometry();
}
const hangers = {};

/** Rolls off strong light so pale cloth and printed colours keep their detail in direct sun. */
function soften(m) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float hi = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), knee = 0.32; if (hi > knee) outgoingLight *= (knee + 0.42 * (1.0 - exp((knee - hi) / 0.9))) / hi; }
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'cloth-soft'; return m;
}

export function makeGarment(spec, { mats, content, scale = 1.22 }) {
  const g = new THREE.Group(), sh = shape(spec.type); g.name = `Garment_${spec.name}`;
  const cloth = new THREE.MeshStandardMaterial({ name: 'cloth', color: spec.color, roughness: 0.96, side: THREE.DoubleSide, normalMap: mats.plaster.normalMap.clone() }); cloth.normalMap.repeat.set(2.2, 2.2); cloth.normalScale.setScalar(0.8); cloth.envMapIntensity = 0.9; soften(cloth);
  const m = new THREE.Mesh(sh.geo, cloth); m.castShadow = m.receiveShadow = true; g.add(m); const h = new THREE.Mesh((hangers[spec.type] ??= hangerGeometry(spec.type)), mats.champagne); h.userData.noFit = true; g.add(h);
  if (sh.print) for (const [side, s] of [['front', 1], ['back', -1]]) if (spec[side]) { const item = typeof spec[side] === 'string' ? { file: spec[side], path: spec[side], width: 1000, height: 1200 } : spec[side], { aspect, map } = content.texture(item), w = 0.17, ph = (w * 2) / aspect, p = new THREE.Mesh(sh.print(s, -w, w, 0.12, 0.12 + ph), soften(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 }))); const uv = []; for (let j = 0; j <= 14; j++) for (let i = 0; i <= 14; i++) uv.push(i / 14, j / 14); p.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.add(p); }
  if (spec.model) content.model?.(spec.model).then((o) => { m.visible = false; g.add(o); });
  g.scale.setScalar(scale); return g;
}
