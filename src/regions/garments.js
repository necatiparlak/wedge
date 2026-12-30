// Real garments with volume: front and back photographs on a shell shaped by the garment's own silhouette, on a real hanger.
// Shapes and textures come from tools/prepare_portfolio.py.
import * as THREE from 'three';
import { tubeSoup, boxSoup } from '../world/kit.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Origin is the hanger hook; the cloth hangs below it, front towards +Z. */
function shell({ h, top, sides }) {
  const pos = [], uv = [], idx = [];
  sides.forEach(({ w, u0, u1, nx, ny, z, on }, side) => {
    const Z = bytes(z), C = bytes(on), s = side ? -1 : 1, seen = new Map(), at = (i, j) => { const k = j * (nx + 1) + i; if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(s * (i / nx - 0.5) * w, top - (j / ny) * h, s * (Z[k] / 255) * 0.13); uv.push(u0 + (u1 - u0) * (i / nx), 1 - j / ny); } return seen.get(k); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (C[j * nx + i]) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); idx.push(a, c, b, b, c, d); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function hangerGeometry({ top, arm }) {
  const hook = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * 1.15 - (i / 10) * Math.PI * 1.3; return V(Math.cos(a) * 0.028, Math.sin(a) * 0.028 - 0.028, 0); }), y = arm ?? top + 0.012, s = tubeSoup([...hook, V(0, -0.075, 0), V(0, y, 0)], Array(13).fill(0.0035), 6), add = (q) => { s.p.push(...q.p); s.n.push(...q.n); s.u.push(...q.u); };
  if (arm === null) { add(tubeSoup([V(-0.19, y, 0), V(0.19, y, 0)], [0.006, 0.006], 8)); for (const x of [-0.13, 0.13]) { const b = boxSoup(0.03, 0.055, 0.05, 0.005); for (let i = 0; i < b.p.length; i += 3) { b.p[i] += x; b.p[i + 1] += y - 0.02; } add(b); } }
  else for (const d of [-1, 1]) add(tubeSoup([V(0, y, 0), V(d * 0.07, y - 0.03, 0), V(d * 0.17, y - 0.085, 0)], [0.010, 0.012, 0.009], 8));
  return s.toGeometry();
}

/** Rolls off strong light so pale cloth and printed colours keep their detail in direct sun. */
function soften(m) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float hi = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), knee = 0.32; if (hi > knee) outgoingLight *= (knee + 0.42 * (1.0 - exp((knee - hi) / 0.9))) / hi; }
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'cloth-soft'; return m;
}

const cache = new Map();
/** Geometry and material of a garment, shared by every copy of it in the world. */
export function garmentParts(spec, content) {
  let e = cache.get(spec.id); if (e) return e; const S = spec.shape, { map } = content.texture({ file: spec.file, path: spec.file, width: S.width, height: S.height });
  const cloth = soften(new THREE.MeshStandardMaterial({ name: `garment_${spec.id}`, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.24, color: 0xc4c4c4, alphaTest: 0.5, roughness: 0.94, side: THREE.DoubleSide })); cloth.userData.hi = spec.hi;
  e = { geo: shell(S), cloth, hanger: hangerGeometry(S) }; cache.set(spec.id, e); return e;
}
/** Travels, so it casts no shadow: shadows are drawn once and would stay behind. */
export function makeGarment(spec, { mats, content, scale = 1.22 }) {
  const g = new THREE.Group(), p = garmentParts(spec, content), m = new THREE.Mesh(p.geo, p.cloth), h = new THREE.Mesh(p.hanger, mats.champagne); g.name = `Garment_${spec.id}`; m.receiveShadow = true; h.userData.noFit = true; g.add(m, h);
  if (spec.model) content.model?.(spec.model).then((o) => { m.visible = false; g.add(o); });
  g.scale.setScalar(scale); return g;
}
/** Garments that never move, one draw call per product. list: [spec, matrix]. */
export function stockGarments(list, { mats, content }) {
  const out = new THREE.Group(), by = new Map(); for (const [spec, m] of list) by.set(spec, [...(by.get(spec) ?? []), m]);
  for (const [spec, ms] of by) { const p = garmentParts(spec, content); for (const [geo, mat] of [[p.geo, p.cloth], [p.hanger, mats.champagne]]) { const im = new THREE.InstancedMesh(geo, mat, ms.length); ms.forEach((m, i) => im.setMatrixAt(i, m)); im.name = `Stock_${spec.id}`; im.receiveShadow = true; out.add(im); } }
  return out;
}
