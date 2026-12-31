// Small things in the air. Everything moves on the GPU from fixed buffers: nothing is spawned, so nothing can pile up.
// Every group has a tight budget, fades with distance and is skipped when it is out of view or idle.
import * as THREE from 'three';
import { shared, fogUniforms, FOG_GLSL, SUN } from './atmosphere.js';
import { rng, lerp } from './noise.js';

const f3 = (v) => `vec3(${v.toArray().map((x) => x.toFixed(3)).join()})`;
/** Share of the full particle count for a quality level. */
export const budget = (quality) => lerp(0.25, 1, quality.grass);

/** A round, soft point cloud. attrs: { name: [array, itemSize] }; vert sets w (world position), size (metres) and vA; frag gives a colour. */
function dust(name, attrs, vert, color, { add = false, max = 9, soft = 0.1, uniforms = {}, order = 25, near = 0.8, floor = 1 } = {}) {
  const g = new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const decl = Object.entries(attrs).filter(([k]) => k !== 'position').map(([k, [, n]]) => `attribute ${n === 1 ? 'float' : `vec${n}`} ${k};`).join(' ');
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    name, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { ...shared, ...fogUniforms, ...uniforms },
    vertexShader: `${decl} uniform float uTime; varying float vA; varying vec3 vW; ${Object.entries(uniforms).map(([k, u]) => `uniform ${u.glsl};`).join(' ')}
      void main(){ vec3 w; float size = 0.02; vA = 1.0; ${vert} vec4 mv = viewMatrix * vec4(w, 1.0); float dz = max(-mv.z, 0.05); vA *= smoothstep(${near.toFixed(1)}, ${(near * 3).toFixed(1)}, dz); vW = w;
        gl_Position = projectionMatrix * mv; float px = 900.0 * size / dz; vA *= min(px / ${floor.toFixed(1)}, 1.0); gl_PointSize = vA > 0.002 ? clamp(px, ${floor.toFixed(1)}, ${max.toFixed(1)}) : 0.0; }`,
    fragmentShader: `varying float vA; varying vec3 vW; ${FOG_GLSL} void main(){ float a = smoothstep(0.5, ${soft.toFixed(2)}, length(gl_PointCoord - 0.5)) * vA; if (a < 0.003) discard; vec3 c = ${color}; gl_FragColor = ${add ? 'vec4(c * a, 1.0)' : 'vec4(wedgeFog(c * (fogColor.r / 0.60), vW), a)'}; }`,
  }));
  m.name = name; m.renderOrder = order; m.frustumCulled = false; return m;
}
const bound = (m, c, r) => { m.geometry.boundingSphere = new THREE.Sphere(c, r); m.frustumCulled = true; return m; };

/** A leaf now and then, turning down from the crowns. trees: [{ p: base, r: crown radius, h: crown height }] */
export function fallingLeaves(trees, n, { tones = [[0.30, 0.34, 0.08], [0.46, 0.36, 0.08], [0.42, 0.20, 0.06]], size = 0.09, reach = 55 } = {}) {
  const R = rng(3107), O = [], S = [], C = []; if (!trees.length) return new THREE.Group();
  for (let i = 0; i < n; i++) { const t = trees[Math.floor(R() * trees.length)], a = R() * 6.283, d = t.r * (0.35 + 0.65 * R()); O.push(t.p.x + Math.sin(a) * d, t.p.y, t.p.z + Math.cos(a) * d); S.push(t.h * (0.75 + 0.4 * R()), R(), R(), 0.7 + R() * 0.7); C.push(...tones[Math.floor(R() * tones.length)]); }
  const g = new THREE.InstancedBufferGeometry(); g.instanceCount = n;
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.42, 0.10, 0, 0, 0, 1, 0, 0, 1, -0.42, 0.10, 0, 0, 0, -1], 3)); // folded along its middle rib
  for (const [k, a, s] of [['aO', O, 3], ['aS', S, 4], ['aC', C, 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), s));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: 'falling_leaves', side: THREE.DoubleSide, uniforms: { ...shared, ...fogUniforms },
    vertexShader: `attribute vec3 aO, aC; attribute vec4 aS; uniform float uTime; varying vec3 vC, vW; varying float vL;
      void main(){ float T = 16.0 + aS.z * 22.0, k = fract(uTime / T + aS.y), life = k * T, air = aS.x / 0.75, s = min(life, air), o = aS.y * 40.0, down = life / air;
        float flying = step(down, 1.0), grow = smoothstep(0.0, 0.8, life) * (1.0 - smoothstep(air + 3.0, air + 5.0, life));
        vec3 c = aO + vec3(sin(s * 1.1 + o) * 0.55 + s * 0.16, max(aS.x - s * 0.75 + 0.10 * abs(sin(s * 1.1 + o)), 0.04), cos(s * 0.8 + o) * 0.45 + s * 0.09);
        float a = s * 1.7 + o, b = sin(s * 1.1 + o) * 0.9 * flying + 0.12; vec3 p = position * ${size.toFixed(3)} * aS.w * grow * smoothstep(${reach.toFixed(1)}, ${(reach * 0.6).toFixed(1)}, distance(c, cameraPosition));
        p.yz = mat2(cos(b), sin(b), -sin(b), cos(b)) * p.yz; p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz; vW = c + p; vC = aC; vL = 0.62 + 0.38 * cos(b * 1.4); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: `varying vec3 vC, vW; varying float vL; ${FOG_GLSL} void main(){ gl_FragColor = vec4(wedgeFog(vC * vL * (fogColor.r / 0.60), vW), 1.0); }`,
  })); m.name = 'Falling_leaves'; m.frustumCulled = false; return m;
}

/** Drops torn from a waterfall and the mist it turns into. f: { o: lip, x, z: direction outwards, w: width, h: height } matches createFalls(). */
export function spray(f, k = 1) {
  const R = rng(77 + Math.round(f.h * 9)), g = new THREE.Group(), n = Math.round(90 * k), m = Math.max(4, Math.round(16 * k)), P = [], Q = [], S = [], T = [];
  for (let i = 0; i < n; i++) { P.push(f.o.x, f.o.y, f.o.z); S.push(R() * 1.16 - 0.08, R(), R(), R()); } for (let i = 0; i < m; i++) { Q.push(f.o.x, f.o.y, f.o.z); T.push(R(), i / m, R(), R()); }
  const uniforms = { uF: { value: new THREE.Vector4(f.x, f.z, f.w, f.h), glsl: 'vec4 uF' } }, path = `float out1 = 1.6 * pow(min(v * 6.0, 1.0), 0.6) + v * 3.4; vec3 D = vec3(uF.x, 0.0, uF.y), X = vec3(D.z, 0.0, -D.x); w = position + D * out1 + X * (aS.x - 0.5) * uF.z * (1.0 + v * 0.7) - vec3(0.0, uF.w * (v * v * 0.35 + v * 0.65), 0.0);`;
  const drops = dust('Fall_drops', { position: [P, 3], aS: [S, 4] }, `float v = fract(aS.y + uTime * (0.13 + 0.05 * aS.z)); ${path} w += D * (aS.w - 0.3) * (0.7 + v * 2.6); size = 0.035 + 0.05 * aS.z; vA = smoothstep(0.0, 0.06, v) * smoothstep(0.85, 0.35, v) * 0.75 * smoothstep(95.0, 45.0, distance(w, cameraPosition));`, 'vec3(1.05, 1.05, 1.03)', { max: 7, order: 23, uniforms });
  const mist = dust('Fall_mist', { position: [Q, 3], aS: [T, 4] }, `float v = 0.30 + 0.70 * fract(aS.y + uTime * (0.045 + 0.015 * aS.z)); ${path} w += D * (aS.w - 0.4) * 5.0 * v + X * sin(uTime * 0.2 + aS.z * 20.0) * v; size = 2.0 + 5.5 * v; vA = smoothstep(0.30, 0.5, v) * smoothstep(1.0, 0.7, v) * 0.13;`, 'vec3(0.96, 0.97, 1.0)', { max: 340, soft: 0, order: 24, near: 3, uniforms });
  const c = f.o.clone(); c.y -= f.h * 0.5; for (const q of [drops, mist]) g.add(bound(q, c, f.h * 0.62 + f.w)); g.name = 'Waterfall_spray'; return g;
}

/** A little grit that keeps trickling from the undersides of the islands. from: [Vector3] */
export function grit(from, n) {
  const R = rng(515), P = [], S = []; for (let i = 0; i < n; i++) { const p = from[Math.floor(R() * from.length)]; P.push(p.x + (R() - 0.5), p.y, p.z + (R() - 0.5)); S.push(R(), R(), R()); }
  return dust('Rim_grit', { position: [P, 3], aS: [S, 3] }, 'float T = 9.0 + 14.0 * aS.y, l = fract(uTime / T + aS.x) * T; w = position - vec3(0.0, 1.6 * l + 0.9 * l * l, 0.0) + vec3(sin(l * 2.0 + aS.z * 9.0) * 0.15, 0.0, 0.0); size = 0.05 + 0.07 * aS.z; vA = smoothstep(0.0, 0.3, l) * smoothstep(4.2, 2.6, l) * 0.9 * smoothstep(110.0, 60.0, distance(w, cameraPosition));', 'vec3(0.20, 0.17, 0.14)', { max: 5, soft: 0.3 });
}

/** One burst per ring when it wakes: sparks from the cracks and dust shaken off the stone. Driven by the waking itself, so it ends by itself. */
export class RingBurst {
  constructor(spec, parent, k = 1) {
    const R = rng(909), mk = (n) => { const P = [], S = []; spec.forEach(([r, , w, h], i) => { for (let j = 0; j < n; j++) { P.push(R() * 6.283, r + (R() < 0.6 ? 0.5 : -0.5) * w, (R() - 0.5) * h); S.push(i, R(), R(), R()); } }); return { position: [P, 3], aS: [S, 4] }; };
    this.uK = { value: new Float32Array(6), glsl: 'float uK[6]' }; this.uM = { value: Array.from({ length: 6 }, () => new THREE.Matrix4()), glsl: 'mat4 uM[6]' }; const uniforms = { uK: this.uK, uM: this.uM };
    const base = (len, delay) => `int i = int(aS.x + 0.5); float p = (uK[i] - aS.y * ${delay}) / ${len}; vec3 out1 = vec3(sin(position.x), 0.0, cos(position.x)); vec3 l = out1 * position.y + vec3(0.0, position.z, 0.0); mat4 M = uM[i]; w = (M * vec4(l, 1.0)).xyz; vec3 O = normalize(mat3(M) * out1) * sign(position.y - 0.0);`;
    this.group = new THREE.Group(); this.group.name = 'Ring_burst'; this.group.visible = false; parent.add(this.group);
    this.group.add(
      dust('Ring_sparks', mk(Math.round(60 * k)), `${base('0.42', '0.40')} w += O * (1.0 - exp(-p * 3.0)) * (0.8 + 2.4 * aS.z) + vec3(sin(p * 9.0 + aS.w * 20.0) * 0.25, p * (0.6 + 2.6 * aS.w), cos(p * 7.0 + aS.z * 20.0) * 0.25); size = 0.055 + 0.06 * aS.w; vA = step(0.0, p) * step(p, 1.0) * smoothstep(0.0, 0.08, p) * pow(max(1.0 - p, 0.0), 1.6);`, 'vec3(4.2, 1.8, 0.7)', { add: true, uniforms, max: 11, order: 31, floor: 1.6 }),
      dust('Ring_dust', mk(Math.round(26 * k)), `${base('0.60', '0.22')} w += O * (1.0 - exp(-p * 2.0)) * 1.3 * aS.z - vec3(0.0, 5.5 * p * p + 1.2 * p, 0.0); size = 0.5 + 2.6 * p; vA = step(0.0, p) * step(p, 1.0) * smoothstep(0.0, 0.12, p) * pow(max(1.0 - p, 0.0), 1.5) * 0.26;`, 'vec3(0.62, 0.58, 0.53)', { uniforms, max: 200, soft: 0, order: 27 }),
    );
  }
  update(ks, rings) { const on = ks.some((k) => k > 0 && k < 1); this.group.visible = on; if (!on) return; for (const s of rings) { this.uK.value[s.i] = ks[s.i]; this.uM.value[s.i].copy(s.g.matrix); } }
}

/** Biscuit crumbs that come down with the biscuits. uT: seconds since the box began to pour, outside 0..1 nothing shows. */
export function crumbs(from, to, n) {
  const R = rng(64), P = [], S = [], uK = { value: 0, glsl: 'float uK' }; for (let i = 0; i < n; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 2.6; P.push(to.x + Math.sin(a) * d, to.y, to.z + Math.cos(a) * d); S.push(R(), R(), R(), from.y - to.y); }
  const m = dust('Biscuit_crumbs', { position: [P, 3], aS: [S, 4] }, `float l = fract(aS.x + uTime * 0.72) * 1.39, tf = sqrt(2.0 * aS.w / 9.81), k = min(l / tf, 1.0); vec3 A = ${f3(from)} + vec3(aS.y - 0.5, 0.0, aS.z - 0.5) * 1.6; w = vec3(mix(A.xz, position.xz, k), 0.0).xzy; w.y = A.y - 4.905 * l * l * step(l, tf) - aS.w * step(tf, l); size = 0.018 + 0.05 * aS.y * aS.z; vA = uK * smoothstep(1.0, 0.9, l / tf);`, 'vec3(0.56, 0.36, 0.15)', { uniforms: { uK }, max: 8, soft: 0.36 });
  m.visible = false; m.userData.uK = uK; return m;
}

/** Pollen adrift in the shafts of sun. spots: [x, y, z] of each shaft where it meets the ground. */
export function pollen(spots, n) {
  const R = rng(271), P = [], S = []; for (let i = 0; i < n; i++) { const c = spots[i % spots.length], h = 0.6 + R() * 6; P.push(c[0] + SUN.x * h + (R() - 0.5) * 2.2, c[1] + SUN.y * h + 0.5, c[2] + SUN.z * h + (R() - 0.5) * 2.2); S.push(R(), R(), R()); }
  return dust('Forest_pollen', { position: [P, 3], aS: [S, 3] }, `w = position + vec3(sin(uTime * 0.17 + aS.x * 30.0) * 0.8, sin(uTime * 0.23 + aS.y * 30.0) * 0.5, cos(uTime * 0.13 + aS.z * 30.0) * 0.8); size = 0.012 + 0.016 * aS.y; float s = max(dot(normalize(w - cameraPosition), ${f3(SUN)}), 0.0); vA = (0.30 + 0.9 * s * s) * (0.5 + 0.5 * sin(uTime * (0.5 + aS.z) + aS.x * 40.0)) * smoothstep(26.0, 12.0, distance(w, cameraPosition));`, 'vec3(1.7, 1.35, 0.7)', { add: true, max: 6, order: 27, floor: 1.4 });
}
