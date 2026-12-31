// The centre of the world: six rings that widen upwards into a wedge, the shard between them, the beam, and the hand
// in the clouds whose fingertip the beam reaches. FINGERTIP is the one coordinate all of them share.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Builder, trs, tubeSoup } from './kit.js';
import { REGIONS } from './layout.js';
import { energyMaterial, skyHandMaterial, loose } from './materials.js';
import { RingBurst, budget } from './particles.js';
import { rockGeometry } from './island.js';
import { cloudMesh, shared } from './atmosphere.js';
import { rng, lerp, clamp, smoothstep, easeInOut } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, UP = V(0, 1, 0);
export const FLOOR = -5.46, FINGERTIP = V(0, 124, 0); // the rings reach 72 at most; from the edge of the plaza there is sky between them and the finger
/** Built by tools/sculpt/sky_hand.py. Origin: tip of the index finger, y up, back of the hand towards the visitor (+Z). unit = metres per model unit. */
export const SKY_HAND = { file: 'sky_hand.glb', unit: 440 };
// mid radius, height of the ring, width and height of its section, stones
const SPEC = [[5.4, 9, 1.9, 1.7, 7], [7.8, 16, 2.2, 2.0, 8], [10.4, 24, 2.6, 2.3, 9], [13.2, 33, 2.9, 2.6, 10], [16.2, 43, 3.2, 2.9, 11], [19.4, 54, 3.6, 3.3, 13]];

export class Rings {
  constructor(mats, parent, fx, quality) {
    this.group = new THREE.Group(); this.group.name = 'Monument'; parent.add(this.group); mats = { ...mats, concrete: loose(mats.concrete), board: loose(mats.board), monolith: loose(mats.monolith) }; this.burst = new RingBurst(SPEC, fx, budget(quality)); const R = rng(616); this.list = SPEC.map((s, i) => this.ring(mats, s, i, R));
    // Fragments that come loose when a ring wakes
    const rocks = 15; this.bits = []; for (let i = 0; i < 6; i++) for (let j = 0; j < rocks; j++) { const [r, , w, h] = SPEC[i]; this.bits.push({ i, a: R() * PI * 2, r: r + (R() < 0.6 ? 1 : -1) * w * 0.45, y: (R() - 0.5) * h * 0.8, s: 0.12 + R() * R() * (0.3 + i * 0.06), o: (0.6 + R() * 1.7), u: (R() - 0.6) * 2.4, d: R() * 0.25, w: (R() - 0.5) * 1.2 }); }
    this.im = new THREE.InstancedMesh(rockGeometry(7.7, 1), mats.monolith, this.bits.length); this.im.name = 'Ring_fragments'; this.im.frustumCulled = false; this.im.castShadow = true; this.group.add(this.im);
    // The shard: the tip of the wedge, hovering over the floor of the forum
    this.em = energyMaterial(1); this.em.uniforms.uFill.value = 1; this.em.uniforms.uBoost.value = 0.1; this.core = new THREE.Group(); this.core.name = 'Shard'; const b = new Builder('shard', 3), at = (k) => [lerp(-0.04, -1.7, k), lerp(0.04, 2.1, k), lerp(-3.3, 5.4, k)];
    for (const [a, c, dx] of [[0, 0.3, 0], [0.325, 0.62, 0.1], [0.645, 1, -0.08]]) { const p = at(a), q = at(c); b.prism('monolith', [[p[0] + dx, p[2]], [p[1] + dx, p[2]], [q[1] + dx, q[2] + (c === 1 ? 0.9 : 0)], [q[0] + dx, q[2]]], 1.9, { c: 0.05, nc: true }); } for (const k of [0.312, 0.632]) { const p = at(k); b.box('ring_glow', (p[0] + p[1]) / 2, p[2] - 0.16, 0, (p[1] - p[0]) * 0.84, 0.32, 1.6, { c: 0, nc: true }); } for (const z of [0.955, -0.955]) b.box('ring_glow', 0.12, -1.4, z, 0.06, 5.6, 0.02, { c: 0, nc: true, rz: -0.03 });
    b.build({ ...mats, ring_glow: this.em }, this.core, { dynamic: true }); this.group.add(this.core);
  }
  ring(mats, [r, y, w, h, n], i, R) {
    const g = new THREE.Group(), em = energyMaterial(1), b = new Builder(`ring_${REGIONS[i].id}`, 60 + i), ro = r + w / 2, ri = r - w / 2, seg = Math.ceil(76 / n), kinds = i % 2 ? ['concrete', 'monolith', 'board'] : ['monolith', 'concrete', 'monolith']; em.uniforms.uFill.value = 1; em.uniforms.uBoost.value = 0; g.name = `Ring_${REGIONS[i].id}`;
    // Heavy stones of unequal height on one iron ring; the light sits behind them and shows in joints and cracks
    b.arc('ring_glow', 0, 0, 0, [[r - w * 0.34, -h * 0.34], [r + w * 0.34, -h * 0.34], [r + w * 0.34, h * 0.34], [r - w * 0.34, h * 0.34]], 0, PI * 2, 96, { nc: true });
    let a = 0; const cut = Array.from({ length: n }, () => 0.75 + R() * 0.5), sum = cut.reduce((p, q) => p + q, 0);
    for (let k = 0; k < n; k++) {
      const span = (cut[k] / sum) * PI * 2, gap = (0.09 + R() * 0.13) / r, a0 = a + gap, a1 = a + span - gap, H = h * (0.84 + R() * 0.34) / 2, L = h * (0.86 + R() * 0.24) / 2, o = ro + (R() - 0.4) * 0.35, q = ri - R() * 0.25, step = lerp(-0.1, 0.35, R()) * h, inset = 0.25 + R() * 0.35;
      b.arc(kinds[k % 3], 0, 0, 0, [[q, -L + 0.3], [q + 0.3, -L], [o - 0.55, -L], [o, -L + 0.45], [o, step], [o - inset, step + 0.16], [o - inset, H - 0.2], [o - inset - 0.2, H], [q + 0.25, H], [q, H - 0.25]], a0, a1, seg, { nc: true });
      // Clamp over the joint
      const j = a, P = (rad) => [Math.sin(j) * rad, Math.cos(j) * rad]; if (k % 2 === 0) { const [x, z] = P(ro + 0.14); b.within(trs(x, -h * 0.05, z, j), () => { b.box('metal', 0, -h * 0.3, 0, 1.5 + i * 0.1, h * 0.52, 0.34, { nc: true, c: 0.04 }); for (const s of [-1, 1]) for (const v of [-0.18, 0.1]) b.box('champagne', s * 0.52, h * v, 0.17, 0.17, 0.17, 0.07, { nc: true, c: 0.02 }); }); } else { const [x, z] = P(r); b.within(trs(x, h * 0.46, z, j), () => b.box('metal', 0, 0, 0, 0.55, 0.2, w * 0.8, { nc: true, c: 0.03 })); }
      // Cracks on the outer face, the underside and the inner face
      const crack = (from, to, f) => { const m = 7, pts = Array.from({ length: m }, (_, c) => f(lerp(from, to, c / (m - 1)) + (R() - 0.5) * 0.08, c / (m - 1) + (R() - 0.5) * 0.12)); b.add('ring_glow', tubeSoup(pts, pts.map((_, c) => (0.03 + i * 0.006) * (1 - Math.abs(c / (m - 1) - 0.4) * 1.1)), 5), null, null); }, face = (rad) => (t, v) => V(Math.sin(t) * rad, lerp(-L + 0.5, Math.min(step, H - 0.3) - 0.08, clamp(v, 0, 1)), Math.cos(t) * rad), under = (t, v) => { const rad = lerp(q + 0.4, o - 0.7, clamp(v, 0, 1)); return V(Math.sin(t) * rad, -L, Math.cos(t) * rad); }, mid = lerp(a0, a1, 0.3 + R() * 0.4), sp = 0.9 / r; crack(mid - sp, mid + sp, face(o)); crack(mid + sp * 0.2, mid + sp * 1.6, under); crack(mid - sp * 1.8, mid - sp * 0.4, under); if (span * r > 5) crack(a0 + 0.1, a0 + 0.1 + sp * 0.9, face(o));
      a += span;
    }
    b.arc('champagne', 0, 0, 0, [[ri - 0.32, -0.16], [ri + 0.2, -0.16], [ri + 0.2, 0.16], [ri - 0.32, 0.16]], 0, PI * 2, 96, { nc: true });
    b.build({ ...mats, ring_glow: em }, g, { dynamic: true }); this.group.add(g); const lean = REGIONS[i].a * PI / 180;
    // Unrest: a wide tilt that slowly travels. Rest: a small lean towards the ring's own island.
    return { g, em, y, i, tilt: 0.34 + R() * 0.2, dir: R() * PI * 2, sp: 0.07 + R() * 0.05, off: V((R() - 0.5) * 2.6, (R() - 0.5) * 2.6, (R() - 0.5) * 2.6), lean, spin: R() * 6 };
  }
  /** ks: per ring 0..1 while it wakes; f: finale 0..1 */
  update(t, ks, f) {
    const pulse = f > 0 ? smoothstep(0, 0.04, f) * Math.exp(-Math.pow((f - 0.09) * 18, 2)) : 0, align = easeInOut(smoothstep(0.12, 0.5, f)), lift = easeInOut(smoothstep(0.3, 0.56, f)), q = new THREE.Quaternion(), o = new THREE.Object3D(), axis = V();
    for (const s of this.list) {
      const k = ks[s.i], e = easeInOut(smoothstep(0.22, 1, k)), shake = (smoothstep(0, 0.06, k) * (1 - smoothstep(0.2, 0.42, k)) + pulse * 0.7) * 0.055, d = s.dir + t * s.sp, wob = s.tilt * (1 + 0.18 * Math.sin(t * 0.31 + s.i));
      const tx = lerp(Math.sin(d) * wob, Math.sin(s.lean) * 0.12, e) * (1 - align), tz = lerp(Math.cos(d) * wob, Math.cos(s.lean) * 0.12, e) * (1 - align), a = Math.hypot(tx, tz); axis.set(tz, 0, -tx); // leans towards (tx, tz)
      s.g.position.set(s.off.x * (1 - e) + Math.sin(t * 61 + s.i) * shake, s.y + s.off.y * (1 - e) + Math.sin(t * 0.42 + s.i * 1.9) * lerp(0.5, 0.14, e) + Math.sin(t * 53) * shake + lift * (1.2 + s.i * 0.9), s.off.z * (1 - e) + Math.cos(t * 57 + s.i) * shake);
      s.g.quaternion.setFromAxisAngle(UP, s.spin * (1 - align) + t * 0.018 * (s.i % 2 ? 1 : -1) * (1 - align) + align * t * 0.012); if (a > 1e-5) s.g.quaternion.premultiply(q.setFromAxisAngle(axis.normalize(), a));
      const on = smoothstep(0.02, 0.3, k), flash = smoothstep(0, 0.08, k) * Math.exp(-Math.pow((k - 0.2) * 9, 2)); s.em.uniforms.uBoost.value = on * (0.85 + 0.1 * Math.sin(t * 1.1 + s.i)) + flash * 1.2 + pulse * 1.4 + align * 0.55; s.g.updateMatrix();
    }
    this.burst.update(ks, this.list);
    this.bits.forEach((c, n) => { const s = this.list[c.i], k = ks[c.i], u = smoothstep(0.08 + c.d, 0.5 + c.d, k), a = c.a + t * 0.03 * u * (1 + c.w); if (u <= 0) o.scale.setScalar(0); else { o.position.set(Math.sin(a) * (c.r + c.o * u * Math.sign(c.r - SPEC[c.i][0])), c.y + c.u * u - Math.sin(u * PI) * 1.1 + Math.sin(t * 0.6 + c.a * 5) * 0.12, Math.cos(a) * (c.r + c.o * u * Math.sign(c.r - SPEC[c.i][0]))).applyMatrix4(s.g.matrix); o.rotation.set(c.a * 3 + t * 0.2 * c.w, c.a + t * 0.13, c.a * 2); o.scale.setScalar(c.s); } o.updateMatrix(); this.im.setMatrixAt(n, o.matrix); }); this.im.instanceMatrix.needsUpdate = true;
    const sum = ks.reduce((p, c) => p + c, 0) / 6; this.core.position.y = Math.sin(t * 0.5) * 0.14 + lift * 7.2; this.core.rotation.y = Math.sin(t * 0.07) * 0.35 * (1 - align) + align * t * 0.02; this.em.uniforms.uBoost.value = 0.05 + sum * 0.75 + pulse + align * 0.7;
  }
}

/** Light between the floor of the forum and the fingertip, a flare where it lands, and one wave through the plaza. */
export class Beam {
  constructor(parent, quality) {
    this.group = new THREE.Group(); this.group.name = 'Beam'; this.group.visible = false; parent.add(this.group); const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, geo = (r) => { const g = new THREE.CylinderGeometry(r * 0.8, r, 1, 40, 1, true); g.translate(0, 0.5, 0); return g; };
    this.cols = [[1.7, 0.42, 2.2], [0.5, 1.0, 1.6]].map(([r, k, p]) => { const m = new THREE.Mesh(geo(r), new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { ...shared, uA: { value: 0 } }, vertexShader: 'varying vec3 vN, vP; varying float vH; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vH = w.y; vec4 p = viewMatrix * w; vN = normalMatrix * normal; vP = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: `varying vec3 vN, vP; varying float vH; uniform float uA, uTime; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vP))), ${p.toFixed(1)}); float s = 0.82 + 0.18 * sin(vH * 0.9 - uTime * 3.2) * sin(vH * 0.23 - uTime * 1.1); gl_FragColor = vec4(vec3(3.4, 1.35, 0.5) * f * s * uA * ${k.toFixed(2)} * smoothstep(0.2, 3.0, length(vP)), 1.0); }` })); m.frustumCulled = false; m.renderOrder = 30; this.group.add(m); return m; });
    const n = Math.round(520 * budget(quality)), p = new Float32Array(n * 3), R = rng(5); for (let i = 0; i < n; i++) p.set([R(), R(), R()], i * 3); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.sparks = new THREE.Points(pg, new THREE.ShaderMaterial({ ...add, uniforms: { ...shared, uA: { value: 0 } }, vertexShader: 'uniform float uTime; varying float vA; void main(){ float h = fract(position.y + uTime * (0.012 + position.z * 0.02)); float a = position.x * 6.283 + uTime * (0.3 + position.z) + h * 9.0, r = (0.5 + position.z * 2.6) * (1.0 - 0.88 * h * h * h); vec4 v = viewMatrix * vec4(sin(a) * r, -5.4 + h * 129.0, cos(a) * r, 1.0); vA = smoothstep(0.0, 0.05, h) * smoothstep(1.0, 0.94, h) * (1.0 - 0.45 * h) * smoothstep(0.8, 3.0, -v.z); gl_Position = projectionMatrix * v; gl_PointSize = clamp(90.0 / max(-v.z, 0.2), 1.5, 12.0); }', fragmentShader: 'varying float vA; uniform float uA; void main(){ gl_FragColor = vec4(vec3(4.0, 1.9, 0.8) * smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA * uA * 0.8, 1.0); }' })); this.sparks.frustumCulled = false; this.sparks.renderOrder = 31; this.group.add(this.sparks);
    this.flare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...add, uniforms: { ...shared, uA: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 c = viewMatrix * vec4(modelMatrix[3].xyz, 1.0); c.xy += position.xy * 44.0; c.z += 5.0; gl_Position = projectionMatrix * c; }', fragmentShader: 'varying vec2 vUv; uniform float uA, uTime; void main(){ vec2 d = vUv - 0.5; float r = length(d) * 2.0, a = atan(d.y, d.x); float g = pow(max(1.0 - r, 0.0), 3.0) * 1.5 + pow(max(1.0 - r, 0.0), 1.6) * 0.25 * (0.7 + 0.3 * sin(a * 7.0 + uTime * 0.4)); gl_FragColor = vec4(vec3(2.6, 1.15, 0.45) * g * uA, 1.0); }' })); this.flare.position.copy(FINGERTIP); this.flare.frustumCulled = false; this.flare.renderOrder = 32; this.group.add(this.flare);
    const wg = new THREE.CylinderGeometry(1, 1, 1, 120, 1, true); wg.translate(0, 0.5, 0); this.wave = new THREE.Mesh(wg, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vY; uniform float uA; void main(){ gl_FragColor = vec4(vec3(2.6, 0.9, 0.3) * pow(max(1.0 - vY, 0.0), 2.5) * uA, 1.0); }' })); this.wave.renderOrder = 29; this.wave.frustumCulled = false; this.group.add(this.wave);
  }
  update(t, f) {
    this.group.visible = f > 0.54; if (!this.group.visible) return; const down = easeInOut(smoothstep(0.55, 0.63, f)), up = easeInOut(smoothstep(0.57, 0.76, f)), y0 = lerp(6, FLOOR, down), y1 = lerp(6, FINGERTIP.y, up), settle = lerp(1.25, 0.8, smoothstep(0.78, 1, f)), wide = lerp(0.35, 1, smoothstep(0.56, 0.72, f));
    for (const c of this.cols) { c.position.y = y0; c.scale.set(wide, y1 - y0, wide); c.material.uniforms.uA.value = smoothstep(0.54, 0.62, f) * settle; } this.sparks.material.uniforms.uA.value = smoothstep(0.62, 0.8, f); const hit = smoothstep(0.745, 0.79, f); this.flare.material.uniforms.uA.value = hit * (0.75 + 0.08 * Math.sin(t * 1.3)) * lerp(1.35, 1, smoothstep(0.8, 1, f));
    const w = clamp((f - 0.62) / 0.24, 0, 1), r = lerp(5, 150, 1 - Math.pow(1 - w, 1.8)); this.wave.visible = w > 0 && w < 1; this.wave.scale.set(r, 2.6 + w * 4, r); this.wave.position.y = lerp(FLOOR, 0, smoothstep(5, 15, r)); this.wave.material.uniforms.uA.value = 0.7 * (1 - w) * smoothstep(0, 0.08, w);
  }
}

/** The hand in the clouds. Resolves when the model is in place. */
export async function createSkyHand(tex, parent, quality = {}) {
  const g = new THREE.LOD(); g.name = 'Sky_hand'; g.position.copy(FINGERTIP); g.scale.setScalar(SKY_HAND.unit); g.updateMatrixWorld(); parent.add(g);
  const gltf = await new GLTFLoader().loadAsync(new URL(`../../assets/models/${SKY_HAND.file}`, import.meta.url).href).catch((e) => { console.warn(`Could not load ${SKY_HAND.file}`, e); return null; });
  if (gltf) { const mat = skyHandMaterial(tex), pick = (n) => { const m = gltf.scene.getObjectByName(n); m.material = mat; m.castShadow = m.receiveShadow = false; m.renderOrder = 19; m.position.set(0, 0, 0); return m; }, low = pick('hand_low'); if (quality.ao) { g.addLevel(pick('hand_high'), 0); g.addLevel(low, 300); } else g.addLevel(low, 0); }
  // Clouds in metres from the fingertip: behind the arm, around the wrist and in front of it, so the arm is lost in depth and never simply ends.
  // x, y, z, size, density
  const sets = [[[], []], [[], []]], R = rng(88), add = (x, y, z, s, d, f = 0.6) => { const [off, dat] = sets[y > 75 ? 0 : 1]; off.push(FINGERTIP.x + x, FINGERTIP.y + y, FINGERTIP.z + z); dat.push(s, R(), f + R() * 0.2, d); };
  for (const c of [
    // The wrist: thin veils in front (below), the thick of it just past the wrist, more behind
    [24, 46, 92, 30, 0.6, 0.7], [6, 48, 92, 34, 0.7, 0.7], [44, 48, 90, 34, 0.7, 0.7], [-16, 56, 74, 42, 0.8, 0.7], [66, 56, 72, 42, 0.8, 0.7], [18, 52, 104, 42, 0.95, 0.7], [38, 52, 106, 42, 0.95, 0.7], [22, 58, 112, 46, 1, 0.75], [4, 62, 104, 50, 1, 0.75], [42, 62, 104, 50, 1, 0.75], [22, 66, 118, 60, 1, 0.8], [22, 76, 140, 76, 1, 0.8], [-8, 70, 70, 46, 0.9], [50, 70, 68, 46, 0.9], [20, 82, 66, 60, 1], [20, 92, 100, 84, 1],
    [-30, 78, 96, 70, 0.95], [72, 78, 96, 70, 0.95], [-60, 92, 70, 84, 0.9], [100, 92, 70, 84, 0.9], [-26, 96, 150, 96, 1], [66, 96, 150, 96, 1], // the bank it comes from
    [-22, 104, 34, 90, 1], [54, 104, 30, 90, 1], [-84, 112, 20, 100, 0.85], [118, 112, 16, 100, 0.85], [14, 118, -10, 104, 0.95], [-50, 124, -36, 110, 0.85], [84, 124, -40, 110, 0.85], [16, 134, -78, 120, 0.8], // behind the hand
  ]) add(...c);
  for (let i = 0; i < (quality.ao ? 16 : 6); i++) { const a = R() * PI * 2, d = 130 + R() * 110; add(Math.sin(a) * d + 16, 112 + R() * 34, Math.cos(a) * d * 0.8 + 40, 74 + R() * 48, 0.45 + R() * 0.25, 0.5); }
  for (const k of [0, 1]) { const m = cloudMesh(sets[k][0], sets[k][1], k ? 'Hand_clouds_front' : 'Hand_clouds_back', true, k ? 48 : 0); m.renderOrder = k ? 20 : 18; parent.add(m); } return g; // drawn back, hand, front, so the arm fades into cloud and not into blue
}
