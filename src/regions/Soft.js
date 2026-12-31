// Soft House: breakfast at the scale of a building. The box and the carton pour only into the bowl.
import * as THREE from 'three';
import { Region } from './Region.js';
import { MANIFEST } from '../content/manifest.js';
import { BRAILLE } from '../content/shapes/braille.js';
import { trs, tubeSoup } from '../world/kit.js';
import { cutout } from '../world/paper.js';
import { shape } from '../world/toys.js';
import { budget, crumbs } from '../world/particles.js';
import { shared, fogUniforms, FOG_GLSL, SUN } from '../world/atmosphere.js';
import { rng, lerp, clamp, smoothstep, easeInOut } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const BOWL = { x: 0, z: 1.2, r: 4.2, inner: [[0, -0.6], [1.6, -0.52], [2.6, -0.3], [3.4, 0.16], [3.9, 0.72], [4.2, 1.22]] };
export const BOX = { x: -6.7, z: -5.0, w: 4.12, h: 5.4, d: 2.68 }; // proportions of the real carton
export const MINI = { x: 4.6, y: 0.98, z: 9.4, k: 2.1 }; // the pack to hold: k times its real size, its middle at chest height
const MILK_TOP = 0.84;
const inner = (r) => { const p = BOWL.inner; for (let i = 1; i < p.length; i++) if (r <= p[i][0]) { const k = (r - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return lerp(p[i - 1][1], p[i][1], k * k * (3 - 2 * k) * 0.4 + k * 0.6); } return 1.22; };
const radiusAt = (y) => { let a = 0, b = BOWL.r; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (inner(m) < y) a = m; else b = m; } return a; };

/** Baby biscuit: soft scalloped edge, pricked surface. */
let biscuitGeo; const biscuit = () => { if (biscuitGeo) return biscuitGeo; const e = Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 + 0.028 * Math.cos(a * 18); return [Math.sign(c) * Math.abs(c) ** 0.55 * 0.5 * k, Math.sign(s) * Math.abs(s) ** 0.55 * 0.34 * k]; }), dot = (x, y) => Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * PI / 4) * 0.022, y + Math.sin(i * PI / 4) * 0.022]); const small = e.map(([x, y]) => [x * 0.94, y * 0.92]), list = [[e, '#c98d45', 0.09], [small, '#dba75c', 0.13]]; for (const z of [-0.064, 0.064]) for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) list.push([dot(i * 0.16, j * 0.16), '#8a5522', 0.008, z]); return (biscuitGeo = cutout(list)); };

/** A carton with real walls. The printed lid hinges at the back, as on the flat artwork; the others tuck in below it. faces: images from the manifest; missing ones are marked. */
export class Pack {
  constructor(size, def, content, plain) {
    const { w, h, d } = size, G = (this.group = new THREE.Group()); G.name = 'Pack'; this.card = new THREE.MeshStandardMaterial({ color: 0xc9b08b, roughness: 0.95, side: THREE.BackSide }); const real = MANIFEST.ciciBebe.pack, px = 5200;
    const mat = (k, a, b) => content.material(def[k] && typeof def[k] === 'object' ? def[k] : { path: `cici-bebe/${k}.webp`, file: def[k] ?? null, width: Math.round(a * px), height: Math.round(b * px) }, { glow: plain ? 0.45 : 0.3 });
    const D = { front: [real.width, real.height], back: [real.width, real.height], left: [real.depth, real.height], right: [real.depth, real.height], top: [real.width, real.depth], bottom: [real.width, real.depth] }, face = (k, a, b, m) => { const g = new THREE.PlaneGeometry(a, b), o = new THREE.Group(); for (const q of [mat(k, ...D[k]), this.card]) { const s = new THREE.Mesh(g, q); s.castShadow = q !== this.card; s.receiveShadow = true; o.add(s); } o.applyMatrix4(m); G.add(o); return o; };
    face('front', w, h, trs(0, h / 2, d / 2)); face('back', w, h, trs(0, h / 2, -d / 2, PI)); face('right', d, h, trs(w / 2, h / 2, 0, PI / 2)); face('left', d, h, trs(-w / 2, h / 2, 0, -PI / 2)); face('bottom', w, d, trs(0, 0, 0, 0, PI / 2));
    this.flaps = []; const flap = (a, b, m, art) => { const g = new THREE.Group(); g.applyMatrix4(m); G.add(g); const q = new THREE.PlaneGeometry(a, b); if (art) { const U = q.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, 1 - U.getX(i), 1 - U.getY(i)); } q.translate(0, b / 2, 0); q.rotateX(-PI / 2); for (const s of [art ? mat('top', ...D.top) : new THREE.MeshStandardMaterial({ color: 0x9c78cd, roughness: 0.8 }), this.card]) { const k = new THREE.Mesh(q, s); k.castShadow = s !== this.card; g.add(k); } this.flaps.push({ g, q0: g.quaternion.clone() }); };
    flap(w, d, trs(0, h + 0.001 * h, -d / 2, PI), true); flap(w * 0.98, d * 0.5, trs(0, h - 0.004 * h, d / 2, 0)); flap(d * 0.98, w * 0.24, trs(w / 2, h - 0.002 * h, 0, PI / 2)); flap(d * 0.98, w * 0.24, trs(-w / 2, h - 0.002 * h, 0, -PI / 2));
  }
  /** 0 closed, 1 folded back. */
  open(k) { this.flaps.forEach(({ g, q0 }, i) => { const e = clamp(k * 1.5 - (i ? 0.5 : 0), 0, 1); g.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), e * (i ? 2.0 : 2.3))); }); }
}

export function dressSoftBridge(b, f, at) {
  const { y, w } = f, B = biscuit(), P = B.attributes.position, half = { p: [...P.array], n: [...B.attributes.normal.array], u: [...B.attributes.uv.array] };
  for (const [d, s, k] of [[1.4, 1, 'b'], [3.4, -1, 'o'], [5.2, 1, 's'], [7.2, -1, 'b'], [9.4, 1, 'o'], [12, -1, 's'], [15, 1, 'b']]) { const z = at(d), X = s * (w / 2 + 0.6), Y = y(z); if (k === 'b') b.add('biscuit', half, trs(X, Y + 1.0, z, -s * 0.5, 0.15, 0.3 * s).scale(V(1.7, 1.7, 1.7)), null); if (k === 'o') shape(b, d < 5 ? 'star' : 'moon', 'toy_yellow', X, Y + 0.5, z, 0.52, -s * 0.5); if (k === 's') shape(b, 'cloud', 'toy_lavender', X, Y + 0.65, z, 0.62, -s * 0.5); }
}

export class Soft extends Region {
  constructor(ctx, id, parts) {
    super(ctx, id, parts); const { world, content } = ctx, M = MANIFEST.ciciBebe, R = rng(2211), mats = world.mats; this.level = -0.6; this.flow = 0; this.t0 = -1;
    // Box
    this.box = new THREE.Group(); this.group.add(this.box); this.pack = new Pack(BOX, M.pack.faces, content); this.pack.group.position.y = -BOX.h / 2; this.box.add(this.pack.group); this.pack.open(0); if (M.pack.model) content.model(M.pack.model).then((o) => { this.pack.group.visible = false; this.box.add(o); });
    this.boxFrom = { p: V(BOX.x, BOX.h / 2 + 0.08, BOX.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.35, 0)) }; this.boxTo = { p: V(-3.9, 8.1, BOWL.z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -2.18)) };
    // Milk carton, cap already down
    this.milk = this.part((b) => { const w = 1.35, h = 4.2; b.box('plaster', 0, 0, 0, w * 2, h, w * 2, { nc: true, c: 0.05 }); b.prism('plaster', [[-w, 0], [w, 0], [0.12, 1.35], [-0.12, 1.35]], w * 2, { y: h, nc: true, c: 0.03 }); b.box('blush', 0, h + 1.3, 0, 0.16, 0.5, w * 2, { nc: true, c: 0.02 }); b.box('blush', 0, 0.5, 0, w * 2 + 0.02, 1.1, w * 2 + 0.02, { nc: true, c: 0.05 }); const m = trs(w * 0.55, h + 0.62, 0, 0, 0, -0.76); b.within(m, () => b.cyl('champagne', 0, -0.05, 0, 0.44, 0.42, 0.3, 28, { nc: true })); });
    this.cap = this.part((b) => { b.cyl('blush', 0, 0, 0, 0.52, 0.5, 0.36, 28, { nc: true }); for (let i = 0; i < 20; i++) { const a = (i / 20) * PI * 2; b.box('blush', Math.sin(a) * 0.52, 0.02, Math.cos(a) * 0.52, 0.05, 0.3, 0.05, { ry: a, nc: true, c: 0 }); } });
    this.milkQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, PI, -2.2)); this.milkP = V(6.1, 9.9, BOWL.z);
    // Biscuits: resting places come from a height field that fills up as they land
    const n = 96, N = 26, S = BOWL.r / N, field = new Map(), hAt = (x, z) => field.get(`${Math.round(x / S)},${Math.round(z / S)}`) ?? inner(Math.hypot(x, z)); const mat = (this.bm = mats.biscuit);
    this.bis = Array.from({ length: n }, (_, i) => { const a = R() * 6.283, r = Math.sqrt(R()) * 2.75 * lerp(0.75, 1, i / n), x = Math.sin(a) * r, z = Math.cos(a) * r; let h = -9; for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) h = Math.max(h, hAt(x + dx * S, z + dz * S) - Math.hypot(dx, dz) * 0.05); const y = Math.min(h + 0.09, 0.95 - r * 0.05); for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (dx * dx + dz * dz < 10) field.set(`${Math.round((x + dx * S) / S)},${Math.round((z + dz * S) / S)}`, y + 0.03);
      return { x: x + BOWL.x, y, z: z + BOWL.z, t: 3.6 + i * 0.052 + R() * 0.1, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2 + (R() - 0.5) * 0.9, (R() - 0.5) * 0.9, R() * 6.3)), spin: V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(11), o: (R() - 0.5) * 1.2, ph: R() * 6.3, heard: i % 5 !== 0 }; });
    this.im = new THREE.InstancedMesh(biscuit(), mat, n); this.im.name = 'Biscuits'; this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; this.im.visible = false; this.group.add(this.im);
    // Milk surface with rings that run out from the stream
    const milkM = new THREE.MeshStandardMaterial({ name: 'milk', color: 0xfffaf0, roughness: 0.18 }), U = (this.uM = { uFlow: { value: 0 }, uHit: { value: V() } }); milkM.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U, { uTime: shared.uTime, uNoise: shared.uNoise }); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uFlow; uniform vec3 uHit; uniform sampler2D uNoise;').replace('#include <normal_fragment_maps>', `{ vec2 d = vWPos.xz - uHit.xz; float r = length(d), w = cos(r * 9.0 - uTime * 9.0) * exp(-r * 0.75) * uFlow * 0.55; vec2 n = (r > 0.01 ? d / r : vec2(0.0)) * w + (texture2D(uNoise, vWPos.xz * 0.11 + uTime * 0.01).rg - 0.5) * 0.12; normal = normalize((viewMatrix * vec4(normalize(vec3(n.x, 1.0, n.y)), 0.0)).xyz); }`); };
    this.surface = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-PI / 2), milkM); this.surface.receiveShadow = true; this.surface.visible = false; this.group.add(this.surface);
    this.streamMat = new THREE.ShaderMaterial({ uniforms: { ...shared, ...fogUniforms, uA: { value: 0 }, uB: { value: 0 } }, vertexShader: 'varying float vS; varying vec3 vN, vW; uniform float uTime; void main(){ vS = uv.x; vec3 p = position + normal * 0.03 * sin(uv.x * 34.0 - uTime * 16.0 + uv.y * 9.0); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying float vS; varying vec3 vN, vW; uniform float uA, uB; ${FOG_GLSL} void main(){ if (vS > uA || vS < uB) discard; float l = 0.62 + 0.55 * max(dot(vN, vec3(${SUN.toArray().map((v) => v.toFixed(3)).join()})), 0.0); gl_FragColor = vec4(wedgeFog(vec3(1.0, 0.97, 0.91) * l, vW), 1.0); }` });
    const drops = 70, dr = Array.from({ length: drops }, () => ({ a: R() * 6.28, v: 0.5 + R() * 1.6, u: 1.6 + R() * 2.2, p: R(), s: 0.03 + R() * 0.06 })); this.drops = dr; this.dm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), milkM, drops); this.dm.frustumCulled = false; this.dm.visible = false; this.group.add(this.dm);
    this.crumbs = crumbs(this.at(-2.6, 6.6, BOWL.z), this.at(BOWL.x, 0.7, BOWL.z), Math.round(90 * budget(ctx.quality))); ctx.scene.add(this.crumbs);
    this.placeProps(0, 0); this.group.updateMatrixWorld(); const mouth = V(1.35 * 0.55, 4.2 + 0.62, 0).applyMatrix4(trs(0, 0, 0)).applyQuaternion(this.milkQ).add(this.milkP); this.mouth = mouth; const hit = V(0.9, MILK_TOP - 0.6, BOWL.z), pts = Array.from({ length: 13 }, (_, i) => { const k = i / 12; return V(lerp(mouth.x, hit.x, k), lerp(mouth.y, hit.y, k * k * 0.8 + k * 0.2), hit.z); }); this.stream = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.24, 14), this.streamMat); this.stream.visible = false; this.group.add(this.stream); this.uM.uHit.value.copy(this.at(hit.x, 0, hit.z));

    // Package near its real size, on a pedestal
    const k = MINI.k, p = M.pack; this.mini = new Pack({ w: p.width * k, h: p.height * k, d: p.depth * k }, p.faces, content, true); this.mini.open(0); { const W = p.width * k, H = p.height * k, D = p.depth * k, on = { front: [W, trs(0, H / 2, D / 2)], back: [W, trs(0, H / 2, -D / 2, PI)], right: [D, trs(W / 2, H / 2, 0, PI / 2)], left: [D, trs(-W / 2, H / 2, 0, -PI / 2)] }, dots = Object.entries(on).flatMap(([f, [w, m]]) => BRAILLE[f].map(([x, y]) => m.clone().multiply(trs(x * w, y * H, 0)))), g = new THREE.SphereGeometry(0.0009 * k, 7, 4), im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x3f256b, roughness: 0.35 }), dots.length); dots.forEach((q, i) => im.setMatrixAt(i, q)); im.name = 'Braille'; im.userData.noFit = true; this.mini.group.add(im); } // every dot of the artwork is raised
    this.stand = new THREE.Group(); this.stand.position.set(MINI.x, MINI.y, MINI.z); this.stand.rotation.y = -0.35; this.stand.add(this.mini.group); this.group.add(this.stand); ctx.interaction.add({ id: 'package', pos: this.at(MINI.x, MINI.y + p.height * k * 0.5, MINI.z), radius: 4.2, cone: 0.88, key: 'primary', label: 'Examine packaging', hint: p.faces.front ? '' : 'Placeholder artwork', enabled: () => !ctx.activities.current, action: () => this.examine() });
  }
  examine() {
    const { inspector, camera, hud, activities } = this.ctx; let on = false; const o = { source: this.mini.group, region: this.id, fit: 0.95, actions: [{ key: 'toggle', label: 'Find the Braille' }] };
    o.input = (a, obj, st) => { if (a !== 'toggle') return; on = !on; st.tz = on ? 2.6 : 1; st.vy = st.vp = 0; st.yaw = on ? 0.35 : 0; st.pitch = on ? 0.18 : 0; o.actions = [{ key: 'toggle', label: on ? 'Whole package' : 'Find the Braille' }]; activities.refresh(); hud.notice(on ? 'Raised dots, placed from the original artwork.' : null, 6000); }; inspector.open(camera, o);
  }
  label() { return this.state === 'idle' ? 'Wake up breakfast' : null; }
  useStone() {
    if (this.state !== 'idle') return; const { tl, audio, col } = this.ctx; this.state = 'running'; col.enable('soft_box', false); this.t0 = 0; this.im.visible = true; audio.fx('box'); audio.fx('box', { delay: 1.0 }); audio.fx('pour', { dur: 6.5, delay: 9.6 }); audio.fx('pop', { delay: 9 }); this.shadowsFor(17);
    tl.call(18.4, () => { this.state = 'done'; this.finish('stone'); }, 'soft');
  }
  /** box: 0 at rest, 1 pouring. cap: 0 on, 1 off. */
  placeProps(box, cap, t = 0) {
    const e = easeInOut(box), a = this.boxFrom, b = this.boxTo; this.box.position.lerpVectors(a.p, b.p, e); this.box.position.y += Math.sin(e * PI) * 1.4 + Math.sin(t * 0.9) * 0.08 * e; this.box.quaternion.slerpQuaternions(a.q, b.q, smoothstep(0.35, 1, box));
    this.milk.position.copy(this.milkP); this.milk.position.y += Math.sin(t * 0.7) * 0.07 * (1 - this.flow); this.milk.quaternion.copy(this.milkQ); const c = V(1.35 * 0.55, 4.2 + 0.62, 0), out = V(Math.sin(0.76), Math.cos(0.76), 0); c.addScaledVector(out, 0.08 + easeInOut(cap) * 0.9).add(V(0, 0, easeInOut(cap) * 2.1)).applyQuaternion(this.milkQ).add(this.milk.position); this.cap.position.copy(c); this.cap.quaternion.copy(this.milkQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(cap * 1.2, cap * 5, -0.76, 'ZYX')));
  }
  update(t, dt, near) {
    if (!near) return; if (this.t0 < 0) { this.placeProps(0, 0, t); return; } { const k = smoothstep(3.7, 4.2, this.t0) * (1 - smoothstep(8.4, 9.6, this.t0)); this.crumbs.visible = k > 0; this.crumbs.userData.uK.value = k; } this.t0 += dt; const T = this.t0, fall = T > 18 ? 1 : smoothstep(9.6, 16.6, T); this.pack.open(smoothstep(0.7, 1.9, T)); this.flow = smoothstep(9.6, 10.3, T) * (1 - smoothstep(16.0, 16.8, T));
    this.placeProps(smoothstep(1.6, 3.7, T) * 0.999, smoothstep(8.4, 9.5, T), t); this.level = lerp(-0.58, MILK_TOP, fall); const o = new THREE.Object3D(), src = V(0, BOX.h / 2, 0).applyQuaternion(this.box.quaternion).add(this.box.position), q = new THREE.Quaternion(), sp = new THREE.Euler();
    this.bis.forEach((b, i) => {
      const u = T - b.t; if (u < 0) { o.scale.setScalar(0.0001); o.position.copy(src); o.updateMatrix(); this.im.setMatrixAt(i, o.matrix); return; } o.scale.setScalar(1);
      const h = src.y - b.y, tf = Math.sqrt((2 * h) / 9.81), k = Math.min(u / tf, 1), after = u - tf, rest = Math.max(b.y, Math.min(b.y + 0.55, this.level + 0.02 + Math.sin(t * 1.1 + b.ph) * 0.018 * fall)); o.position.set(lerp(src.x + b.o * 0.4, b.x, k), k < 1 ? src.y - 4.905 * u * u : rest + Math.max(0, 1.5 * after - 4.905 * after * after) * (after < 0.31 ? 1 : 0), lerp(src.z + b.o, b.z, k)); sp.set(b.spin.x * Math.min(u, tf), b.spin.y * Math.min(u, tf), b.spin.z * Math.min(u, tf)); q.setFromEuler(sp); o.quaternion.copy(b.q).multiply(q).slerp(b.q, smoothstep(-0.12, 0.3, after)); if (k >= 1 && !b.heard) { b.heard = true; this.ctx.audio.fx('biscuit'); } o.updateMatrix(); this.im.setMatrixAt(i, o.matrix);
    }); this.im.instanceMatrix.needsUpdate = true;
    this.surface.visible = T > 10.2; this.surface.position.set(BOWL.x, this.level, BOWL.z); const r = radiusAt(this.level); this.surface.scale.set(r, 1, r); this.uM.uFlow.value = this.flow; this.stream.visible = T > 9.5 && T < 17.4; this.streamMat.uniforms.uA.value = smoothstep(9.6, 10.5, T) * 1.01; this.streamMat.uniforms.uB.value = smoothstep(16.0, 17.2, T) * 1.01;
    this.dm.visible = this.flow > 0.02; if (this.dm.visible) { this.drops.forEach((d, i) => { const life = (2 * d.u) / 9.81, u = ((t * 1.0 + d.p * life) % life); o.position.set(0.9 + Math.sin(d.a) * d.v * u, this.level + d.u * u - 4.905 * u * u, BOWL.z + Math.cos(d.a) * d.v * u); o.quaternion.identity(); o.scale.setScalar(d.s * this.flow); o.updateMatrix(); this.dm.setMatrixAt(i, o.matrix); }); this.dm.instanceMatrix.needsUpdate = true; }
  }
}
