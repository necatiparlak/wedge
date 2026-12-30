// Paper world: turns the materials of one island into cut paper, print and card as a front passes over them.
import * as THREE from 'three';
import { shared } from './atmosphere.js';
import { prismSoup } from './kit.js';

export const ink = { uInk: { value: -4 }, uInkC: { value: new THREE.Vector2() } };
const C = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
// Two papers per material and a printed surface: 0 dots, 1 corrugated card, 2 hatching, 3 plain
const PAPERS = {
  concrete: ['#efe5cf', '#e2d2b0', 0], concrete_warm: ['#f0d9a8', '#e9c37c', 0], board: ['#c89c63', '#b78850', 1], marble: ['#f6f1e4', '#dbe3e8', 2], stone: ['#23262e', '#2b3a63', 2], gloss: ['#1c1e24', '#2b3a63', 3],
  paving: ['#ecdfc4', '#dcc39a', 0], metal: ['#26282d', '#26282d', 3], champagne: ['#efb92b', '#efb92b', 3], red: ['#d8331f', '#c42a1a', 0], yellow: ['#f3bd1c', '#eaae10', 0], blue: ['#1f56a8', '#1a4a94', 0], plaster: ['#f6efe0', '#ecdcc0', 0], monolith: ['#23262e', '#2b3a63', 2], terrain: ['#a9b27a', '#d3c48b', 2], sculpt: ['#e2552b', '#d4451f', 0], bark: ['#23262e', '#23262e', 3],
};

/** Adds the paper stage to a material. `always` skips the front, for things that are born as paper. */
export function illustrate(mat, key, o = {}) {
  const [a, b, print] = PAPERS[key] ?? PAPERS.concrete, before = mat.onBeforeCompile, was = mat.customProgramCacheKey?.() ?? '';
  mat.onBeforeCompile = (sh, r) => {
    before?.call(mat, sh, r); Object.assign(sh.uniforms, ink, { uNoise: shared.uNoise });
    const decl = /uniform sampler2D [^;]*uNoise/.test(sh.fragmentShader) ? '' : 'uniform sampler2D uNoise;';
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${decl}\nuniform float uInk; uniform vec2 uInkC;`).replace('#include <opaque_fragment>', `{
        vec3 iN = abs(normalize(vNormal * mat3(viewMatrix))); vec2 iu = iN.y > 0.6 ? vWPos.xz : iN.x > iN.z ? vWPos.zy : vWPos.xy; float iw = texture2D(uNoise, iu * 0.09).r;
        float front = ${o.always ? '9.0' : 'uInk - distance(vWPos.xz, uInkC) + (texture2D(uNoise, vWPos.xz * 0.03 + vWPos.y * 0.02).r - 0.5) * 9.0'}, inkK = smoothstep(0.0, 0.25, front), fw = clamp(1.0 - fwidth(iu.x + iu.y) * 5.0, 0.0, 1.0);
        if (inkK > 0.0) {
          vec2 cell = iu / 3.7 + (iw - 0.5) * 0.35, id = floor(cell), f = abs(fract(cell) - 0.5); float h = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5);
          vec3 paper = ${o.vertex ? 'vColor.rgb' : `mix(${C(a)}, ${C(b)}, step(0.62, h))`}; float seam = smoothstep(0.488, 0.497, max(f.x, f.y));
          float lum = dot(outgoingLight, vec3(0.34, 0.5, 0.16)) / (dot(diffuseColor.rgb, vec3(0.34, 0.5, 0.16)) + 0.02), lit = smoothstep(0.75, 0.95, lum);
          float grain = (texture2D(uNoise, iu * 1.9).b - 0.5) * 0.16 + (iw - 0.5) * 0.10;
          ${print === 0 ? 'vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * iu * 7.0; float d = length(fract(g) - 0.5); float pr = 1.0 - smoothstep(0.30, 0.36, d);' : print === 1 ? 'float pr = smoothstep(0.35, 0.65, abs(fract(iu.x * 9.0) - 0.5) * 2.0) * 0.55;' : print === 2 ? 'float pr = smoothstep(0.62, 0.72, abs(fract((iu.x + iu.y) * 4.2 + iw) - 0.5) * 2.0);' : 'float pr = 0.0;'}
          vec3 dark = paper * vec3(0.50, 0.50, 0.66); vec3 col = mix(mix(paper, dark, 0.55 + 0.45 * pr * fw), paper * (1.0 - ${print === 1 ? '0.16' : '0.05'} * pr * fw), lit);
          col = mix(col, vec3(0.95, 0.92, 0.85), seam * ${o.vertex ? '0.0' : '0.8'}) * (1.0 + grain); outgoingLight = mix(outgoingLight, col * 0.98, inkK);
          outgoingLight = mix(vec3(1.5, 1.42, 1.25), outgoingLight, smoothstep(0.0, 1.1, front)); // the torn white edge of the front
        } }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `${was}|paper${key}${o.always ? 1 : 0}${o.vertex ? 1 : 0}`; return mat;
}

/** A material set for one island. Anything not listed falls through to the shared set. */
export function paperSet(mats) {
  const out = Object.create(mats); for (const k of Object.keys(PAPERS)) if (mats[k]) { const s = mats[k], c = (out[k] = s.clone()); c.onBeforeCompile = s.onBeforeCompile; c.customProgramCacheKey = s.customProgramCacheKey; illustrate(c, k); } return out;
}
/** Foliage that folds away as the front reaches it. */
export function folding(mat) {
  const c = mat.clone(), was = mat.customProgramCacheKey(); c.onBeforeCompile = (sh, r) => { mat.onBeforeCompile.call(c, sh, r); Object.assign(sh.uniforms, ink); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uInk; uniform vec2 uInkC;').replace('#include <project_vertex>', '#ifdef USE_INSTANCING\n transformed *= 1.0 - smoothstep(-2.0, 2.5, uInk - distance(instanceMatrix[3].xz, uInkC));\n#endif\n#include <project_vertex>'); };
  c.customProgramCacheKey = () => `${was}|fold`; return c;
}

/* ---------- cut-outs ---------- */
export const INKS = { red: '#d8331f', yellow: '#f3bd1c', blue: '#1f56a8', cream: '#f3e8d2', ink: '#23262e', green: '#6f9440', kraft: '#c89c63' };
const circle = (x, y, r, n = 28) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r]);
const rect = (x, y, w, h) => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
const tri = (x, y, w, h) => [[x - w / 2, y], [x + w / 2, y], [x, y + h]];

/** Merges [points, colour, depth, z, crossed?] into one geometry with vertex colours. */
export function cutout(list) {
  const p = [], n = [], c = [], u = []; for (const [pts, colour, depth = 0.05, z = 0, cross = false] of list) for (const turn of cross ? [0, 1] : [0]) {
    const s = prismSoup(pts, depth, 0), k = new THREE.Color(INKS[colour] ?? colour); for (let i = 0; i < s.p.length; i += 3) { const [x, y, q] = [s.p[i], s.p[i + 1], s.p[i + 2] + z], [a, b, d] = [s.n[i], s.n[i + 1], s.n[i + 2]]; if (turn) { p.push(q, y, -x); n.push(d, b, -a); } else { p.push(x, y, q); n.push(a, b, d); } c.push(k.r, k.g, k.b); u.push(x, y); }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, m] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['uv', u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); return g;
}
/** Four trees and two shrubs made of the three basic shapes. */
export const paperPlants = () => ({
  tree: [
    cutout([[rect(0, -0.4, 0.34, 3.4), 'ink', 0.06, 0, true], [circle(0, 4.3, 1.75), 'red', 0.06, 0, true], [circle(0.75, 3.5, 0.8), 'cream', 0.05, 0.12]]),
    cutout([[rect(0, -0.4, 0.3, 2.2), 'kraft', 0.06, 0, true], [tri(0, 1.5, 3.6, 2.3), 'blue', 0.06, 0, true], [tri(0, 2.9, 2.8, 2.1), 'blue', 0.06, 0, true], [tri(0, 4.2, 2.0, 1.9), 'yellow', 0.06, 0, true]]),
    cutout([[rect(0, -0.4, 0.3, 3.0), 'ink', 0.06, 0, true], [rect(0, 2.4, 2.8, 2.8), 'yellow', 0.06, 0, true], [rect(0.75, 4.7, 1.5, 1.5), 'red', 0.06, 0.1], [circle(-0.6, 3.3, 0.55), 'ink', 0.05, 0.12]]),
    cutout([[rect(0, -0.4, 0.28, 3.6), 'kraft', 0.06, 0, true], [circle(-0.9, 3.4, 1.15), 'green', 0.06, 0.08], [circle(0.95, 4.0, 1.3), 'green', 0.06, -0.08], [circle(0, 5.1, 1.15), 'yellow', 0.06, 0, true]]),
  ],
  shrub: [cutout([[circle(0, 0.42, 0.62), 'green', 0.04, 0, true], [circle(0.42, 0.3, 0.36), 'blue', 0.04, 0.08]]), cutout([[tri(-0.3, -0.1, 0.8, 1.25), 'red', 0.04, 0.05], [tri(0.32, -0.1, 0.9, 0.95), 'yellow', 0.04, -0.05, true]])],
  blade: [cutout([[[[-0.36, -0.1], [0.36, -0.1], [0.32, 0.36], [0.2, 0.1], [0.06, 0.55], [-0.06, 0.1], [-0.2, 0.44], [-0.26, 0.06], [-0.4, 0.26]], 'green', 0.02]]), cutout([[rect(0, -0.1, 0.03, 0.5), 'ink', 0.02], [circle(0, 0.47, 0.13, 14), 'red', 0.02, 0.02], [circle(0, 0.47, 0.05, 10), 'yellow', 0.02, 0.05]])],
});
export function paperMaterial() { return illustrate(new THREE.MeshStandardMaterial({ name: 'paper', vertexColors: true, roughness: 0.95 }), 'red', { always: true, vertex: true }); }
