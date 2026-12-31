// The Tilt: an artistic comment on neglected paths, not a simulation of blindness. Light falls away with every step
// from the middle of a bridge and returns when the neglected path is revealed. Standard visibility is one key away.
import * as THREE from 'three';
import { Region } from './Region.js';
import { MANIFEST } from '../content/manifest.js';
import { MAP, centre, tactile } from '../world/tiltground.js';
import { BRIDGES } from '../world/layout.js';
import { FOG_COLOR, fogUniforms, shared } from '../world/atmosphere.js';
import { tactileGoal } from '../world/materials.js';
import { LIGHTS } from '../world/parts.js';
import { trs, boxSoup, prismSoup, tubeSoup, Soup } from '../world/kit.js';
import { rng, lerp, smoothstep, clamp, easeInOut } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;

/** z = 0 at Cube Yard, z = L at The Tilt: the yellow path begins half way. */
export function dressTiltBridge(b, { L, y }) { tactile(b, 0, L / 2, 0, L, (s) => y(L / 2 + s) + 0.06); }

/**
 * The brochure: one square sheet of sixteen pages. Three cuts turn it into a single strip that runs from the lower left to the
 * upper left corner, and every fold goes the other way. fold: 0 open sheet, 0.2 standing accordion, 1 closed booklet.
 */
export class Leaflet {
  constructor(item, content, H, plain = false) {
    this.H = H; this.group = new THREE.Group(); this.group.name = 'Brochure'; const g = (this.geo = new THREE.BufferGeometry()), uv = [], idx = [], s = H / 4;
    this.cells = Array.from({ length: 16 }, (_, i) => { const r = Math.floor(i / 4), c = r % 2 ? 3 - (i % 4) : i % 4; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) uv.push((c + a) / 4, (r + b) / 4); idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); return V((c - 1.5) * s, (r - 1.5) * s, 0); });
    this.pos = new THREE.BufferAttribute(new Float32Array(192), 3); g.setAttribute('position', this.pos); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const print = plain ? new THREE.MeshBasicMaterial({ map: content.texture(item).map }) : content.material(item), paper = plain ? new THREE.MeshBasicMaterial({ color: 0xe4e0d6, side: THREE.BackSide }) : new THREE.MeshStandardMaterial({ color: 0xe9e6de, roughness: 0.9, side: THREE.BackSide });
    print.userData.hi = content.hi(item); for (const m of [print, paper]) { const q = new THREE.Mesh(g, m); q.castShadow = !plain; q.frustumCulled = false; this.group.add(q); } this.fold(0);
  }
  fold(k) {
    const s = this.H / 4, e = this.H * 0.004, across = PI * smoothstep(0, 0.6, k), up = PI * smoothstep(0.45, 1, k), half = (a) => 0.5 * a * (1 - smoothstep(1.3, PI, a)), M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(half(up), half(across), 0)), T = new THREE.Matrix4(), Q = new THREE.Matrix4(), mid = V(), all = [];
    this.cells.forEach((c, i) => {
      if (i) { const d = c.clone().sub(this.cells[i - 1]).normalize(), sg = i % 2 ? 1 : -1, p = this.cells[i - 1].clone().addScaledVector(d, s / 2).setZ((sg * e) / 2), a = (d.x ? across : up) * sg; M.multiply(T.makeTranslation(p.x, p.y, p.z)).multiply(Q.makeRotationAxis(V(d.y, -d.x, 0), a)).multiply(T.makeTranslation(-p.x, -p.y, -p.z)); }
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) all.push(V(c.x + (x * s) / 2, c.y + (y * s) / 2, 0).applyMatrix4(M)); mid.add(c.clone().applyMatrix4(M));
    });
    mid.divideScalar(16); all.forEach((v, i) => this.pos.setXYZ(i, v.x - mid.x, v.y - mid.y, v.z - mid.z)); this.pos.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.boundingBox = null;
  }
}

export class Tilt extends Region {
  constructor(ctx, id, parts) {
    super(ctx, id, parts); const { world, content } = ctx, M = MANIFEST.ihmal, R = rng(73); this.dim = 0; this.standard = false; this.told = false; this.inZone = false; this.reach = 120;
    this.base = { sun: world.sun.intensity, env: world.scene.environmentIntensity, fog: FOG_COLOR.clone(), density: fogUniforms.fogDensity.value };
    this.ways = BRIDGES.filter((b) => b.a === id || b.b === id).map((b) => { const mx = (b.p0.x + b.p1.x) / 2 - this.isl.x, mz = (b.p0.z + b.p1.z) / 2 - this.isl.z, d = Math.hypot(mx, mz); return { x: mx / d, z: mz / d, d }; });
    // Fragile slabs: six pieces each
    this.weak = []; MAP.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== 'x') return; const [x, z] = centre(c, r), g = new THREE.Group(); g.position.set(x, 0, z); this.group.add(g);
      const cuts = [[[-1.28, -1.28], [-0.2, -1.28], [-0.5, -0.2], [-1.28, 0.1]], [[-0.2, -1.28], [1.28, -1.28], [1.28, -0.4], [0.3, -0.1], [-0.5, -0.2]], [[-1.28, 0.1], [-0.5, -0.2], [0.1, 0.5], [-0.3, 1.28], [-1.28, 1.28]], [[-0.5, -0.2], [0.3, -0.1], [0.1, 0.5]], [[0.3, -0.1], [1.28, -0.4], [1.28, 1.28], [0.4, 1.28], [0.1, 0.5]], [[0.1, 0.5], [0.4, 1.28], [-0.3, 1.28]]];
      const bits = cuts.map((p) => { const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length, m = new THREE.Mesh(prismSoup(p.map(([a, q]) => [(a - cx) * 0.985, (q - cy) * 0.985]), 0.3, 0.015).toGeometry(), world.mats.concrete); m.geometry.rotateX(-PI / 2); m.position.set(cx, -0.13 - R() * 0.05, -cy); m.rotation.set((R() - 0.5) * 0.05, 0, (R() - 0.5) * 0.05); m.receiveShadow = m.castShadow = true; g.add(m); return { m, home: m.position.clone(), rot: m.rotation.clone(), v: 0, w: V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(2.4), d: R() * 0.45 }; });
      this.weak.push({ bits, pos: this.at(x, 0, z), t: -1 }); }));
    // Monument: five giant tactile slabs of nine pieces, drawn as one instanced mesh
    const S = 2.05, tile = boxSoup(S * 0.985, 0.62, S * 0.985, 0.05), join = (s, m) => { const q = V(), n = new THREE.Matrix3().getNormalMatrix(m); for (let i = 0; i < s.p.length; i += 3) { q.set(s.p[i], s.p[i + 1], s.p[i + 2]).applyMatrix4(m); tile.p.push(q.x, q.y, q.z); q.set(s.n[i], s.n[i + 1], s.n[i + 2]).applyMatrix3(n); tile.n.push(q.x, q.y, q.z); } tile.u.push(...s.u); };
    for (let i = -1.5; i <= 1.5; i++) join(boxSoup(0.26, 0.12, S * 0.86, 0.04), trs(i * 0.48, 0.36, 0)); this.tiles = new THREE.InstancedMesh(tile.toGeometry(), world.mats.tactile, 45); this.tiles.name = 'Ihmal_monument'; this.tiles.castShadow = this.tiles.receiveShadow = true; this.tiles.frustumCulled = false; this.tiles.visible = false; this.group.add(this.tiles);
    this.slabs = Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * PI * 2 + 0.4; return { from: V(Math.sin(a) * 9, -14, 9.5 + Math.cos(a) * 7), hit: V(Math.sin(a) * 2.7, 11 + (i % 2) * 1.4, 9.5 + Math.cos(a) * 2.7), q0: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, a, 0)), q1: new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2 + 0.25, a, 0.12, 'YXZ')) }; });
    // It ends as one tactile plate, nine by five pieces, standing broken above the building and curving around the visitor
    this.bits = Array.from({ length: 45 }, (_, i) => { const s = Math.floor(i / 9), k = i % 9, c = k - 4, e = Math.abs(c) / 4, j = 0.06 + e * 0.5 + (R() < 0.18 ? 0.5 : 0); return { s, o: V((k % 3 - 1) * S, 0, (Math.floor(k / 3) - 1) * S), end: V(c * (2.45 + e * 0.75) + (R() - 0.5) * e, 10.2 + s * 2.4 + (R() - 0.5) * (0.3 + e * 1.6), -4.5 + c * c * 0.34 + (R() - 0.5) * (0.4 + e * 2)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2 + (R() - 0.5) * j, 0, c * 0.13 + (R() - 0.5) * j * 0.6)), sp: R() * 6 }; });
    // Poster and brochure
    this.poster = new THREE.Group(); this.poster.add(content.panel(M.poster, 5.6, { mat: 'metal' })); this.poster.position.set(-5.6, -8, -2.4); this.poster.visible = false; this.group.add(this.poster);
    this.fold = new Leaflet(M.brochure, content, 5.4); this.fold.fold(0.2); this.fold.group.position.set(6.6, -8, -2.4); this.fold.group.visible = false; this.group.add(this.fold.group);
    const it = (o, id2, label, action) => ctx.interaction.add({ id: id2, pos: V(), radius: 17, cone: 0.965, key: 'primary', sight: false, label, enabled: () => this.up >= 1 && !ctx.activities.current, action }); this.up = 0;
    this.pi = it(this.poster, 'ihmal-poster', 'View poster', () => ctx.inspector.open(ctx.camera, { source: this.poster.children[0], region: id, flat: true, fit: 1.6, hires: (q) => content.sharpen(q) })); this.bi = it(this.fold.group, 'ihmal-brochure', 'Open brochure', () => this.openBrochure());
    this.beacon(R); this.applyDim(0);
  }
  /** The activation stone in the dark: light in its cracks, a low halo on the slabs around it and one small lamp. Nothing of it shows in daylight. */
  beacon(R) {
    const a = this.parts.anchor, { world } = this.ctx, s = new Soup(), put = (q, m = null) => { const g = q.toGeometry(); if (m) g.applyMatrix4(m); return g; }, crack = (pts, r = 0.011) => { const q = tubeSoup(pts.map((p) => V(...p)), pts.map((_, i) => r * (1 - Math.abs(i / (pts.length - 1) - 0.4))), 5); s.p.push(...q.p); s.n.push(...q.n); s.u.push(...q.u); };
    const side = (y) => 0.42 - ((y + 0.6) / 1.52) * 0.12; // the plinth narrows upwards
    for (const z of [0.301, -0.301]) { const q = Math.sign(z); crack([[0.02 * q, 0.03, z], [-0.05 * q, 0.2, z], [0.03 * q, 0.34, z], [-0.04 * q, 0.5, z], [0.05 * q, 0.66, z], [0.01 * q, 0.86, z]], 0.017); crack([[-0.05 * q, 0.2, z], [-0.16 * q, 0.27, z], [-0.21 * q, 0.42, z], [-0.31 * q, 0.47, z]]); crack([[-0.04 * q, 0.5, z], [0.12 * q, 0.56, z], [0.18 * q, 0.7, z], [0.28 * q, 0.74, z]]); crack([[0.02 * q, 0.03, z], [0.17 * q, 0.12, z], [0.24 * q, 0.26, z]]); }
    for (const q of [1, -1]) crack([0.04, 0.2, 0.36, 0.52, 0.7, 0.84].map((y, i) => [q * (side(y) + 0.002), y, (i % 2 ? 0.07 : -0.06) + 0.03 * i * q]), 0.015);
    this.bm = new THREE.MeshBasicMaterial({ name: 'beacon', color: 0x000000 }); const body = new THREE.Mesh(put(s), this.bm); body.name = 'Beacon_cracks'; body.position.copy(a); this.group.add(body);
    const t = new Soup(), hair = (pts) => { const q = tubeSoup(pts.map((p) => V(...p)), pts.map((_, i) => 0.0085 * (1 - Math.abs(i / (pts.length - 1) - 0.4))), 5); t.p.push(...q.p); t.n.push(...q.n); t.u.push(...q.u); }; for (const z of [0.121, -0.121]) { const q = Math.sign(z); hair([[0, -0.34, z], [0.03 * q, -0.2, z], [-0.04 * q, -0.06, z], [0.05 * q, 0.08, z], [-0.02 * q, 0.22, z], [0.06 * q, 0.3, z]]); hair([[0.05 * q, 0.08, z], [0.13 * q, 0.14, z], [0.15 * q, 0.26, z]]); }
    const shard = world.anchors.find((q) => q.region.id === this.id).shard, vein = new THREE.Mesh(t.toGeometry(), this.bm); vein.name = 'Beacon_veins'; shard.add(vein);
    const halo = (geo, frag, order) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uA: { value: 0 } }, vertexShader: order ? 'varying vec2 vUv; void main(){ vUv = uv; vec4 c = viewMatrix * vec4(modelMatrix[3].xyz, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }' : 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: frag })); m.renderOrder = 8 + order; m.visible = false; this.group.add(m); return m; };
    this.pool = halo(new THREE.PlaneGeometry(7, 7).rotateX(-PI / 2), 'varying vec2 vUv; uniform float uA, uTime; uniform sampler2D uNoise; void main(){ float r = length(vUv - 0.5) * 2.0, n = texture2D(uNoise, vUv * 0.7 + uTime * 0.006).r; gl_FragColor = vec4(vec3(1.0, 0.62, 0.16) * pow(max(1.0 - r, 0.0), 2.2) * (0.6 + 0.8 * n) * uA * 0.30, 1.0); }', 0); this.pool.position.set(a.x, 0.115, a.z); this.pool.name = 'Beacon_pool';
    this.aura = halo(new THREE.PlaneGeometry(4.4, 4.4), 'varying vec2 vUv; uniform float uA; void main(){ float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.66, 0.24) * pow(max(1.0 - r, 0.0), 2.6) * uA * 0.20, 1.0); }', 1); this.aura.position.set(a.x, 1.35, a.z); this.aura.name = 'Beacon_aura';
    this.lamp = { pos: this.at(a.x, 1.25, a.z + 0.75), color: new THREE.Color(1.0, 0.70, 0.30), power: 0, dist: 11 }; LIGHTS.push(this.lamp); this.stoneAt = this.at(a.x, 1, a.z); tactileGoal.value.set(this.stoneAt.x, this.stoneAt.y, this.stoneAt.z, 0);
  }
  lightBeacon(t, p) {
    const d = Math.hypot(p.x - this.stoneAt.x, p.z - this.stoneAt.z), k = this.state === 'done' ? 0 : this.dim * this.dim, g = k * lerp(0.55, 1, smoothstep(26, 5, d)) * (0.92 + 0.08 * Math.sin(t * 1.3)); if (g === this.g) return; this.g = g;
    this.bm.color.setRGB(0.03 + 3.4 * g, 0.026 + 1.75 * g, 0.022 + 0.42 * g); this.lamp.power = g > 0.02 ? 15 * g : 0; this.pool.visible = this.aura.visible = g > 0.01; this.pool.material.uniforms.uA.value = this.aura.material.uniforms.uA.value = g; tactileGoal.value.w = k;
  }
  label() { return this.state === 'idle' ? 'Reveal the neglected path' : null; }
  openBrochure() {
    const { inspector, activities, audio, content, camera } = this.ctx, a = new Leaflet(MANIFEST.ihmal.brochure, content, 1, true), stops = [[0, 'Open the sheet'], [0.2, 'Stand it up'], [1, 'Fold it up']]; let k = 0.2, at = 0; a.fold(k);
    const o = { source: this.fold.group, region: this.id, face: true, fit: 1.35, size: V(1, 1, 0.1), make: () => a.group, dispose: () => { a.geo.dispose(); a.group.traverse((m) => { if (m.isMesh) m.material.dispose(); }); }, actions: [] }, label = () => { o.actions = [{ key: 'toggle', label: stops[(at + 1) % 3][1] }]; activities.refresh(); };
    o.input = (x) => { if (x === 'toggle' || x === 'primary') { at = (at + 1) % 3; audio.fx('paper', { vol: 2 }); label(); } }; o.update = (dt) => { const w = stops[at][0]; if (Math.abs(w - k) < 0.0004) return; k += clamp(w - k, -dt * 0.42, dt * 0.42); a.fold(k); a.group.children.forEach((m) => m.scale.setScalar(1 + 1.1 * smoothstep(0.4, 1, k))); }; if (inspector.open(camera, o) !== false) label();
  }
  useStone() {
    if (this.state !== 'idle') return; const { tl, audio, hud } = this.ctx; this.state = 'running'; hud.regional(null); this.tiles.visible = this.poster.visible = this.fold.group.visible = true; this.m = 0; audio.fx('machine', { dur: 4.4 });
    tl.add(0, 5, (k) => { this.relief = k; }, { id: 'tilt' }); tl.add(0.4, 9, (_, k) => { this.m = k; }, { id: 'tilt', ease: (x) => x }); tl.call(0.4 + 9 * 0.44, () => { audio.fx('crack', { vol: 1.5 }); audio.fx('crack', { delay: 0.12 }); audio.fx('crack', { delay: 0.3, vol: 0.7 }); }, 'tilt'); this.shadowsFor(10);
    tl.add(4.2, 4.2, (k) => { this.up = k; }, { id: 'tilt' }); tl.call(9.5, () => { this.up = 1; this.state = 'done'; this.finish('stone'); }, 'tilt');
  }
  action(a) { if (a !== 'toggle' || this.state !== 'idle' || !this.inZone) return false; this.standard = !this.standard; this.controls(); return true; }
  controls() { if (this.state === 'idle') this.ctx.hud.regional(this.inZone ? [{ key: 'toggle', label: this.standard ? 'Use reduced light' : 'Use standard visibility' }] : null); }
  /** 0 in full daylight, 1 deep in the installation. Depends only on where the visitor stands. */
  depth(p) { const dx = p.x - this.isl.x, dz = p.z - this.isl.z, D = Math.hypot(dx, dz); let best = this.ways[0], dot = -2; for (const w of this.ways) { const q = (dx * w.x + dz * w.z) / (D || 1); if (q > dot) { dot = q; best = w; } } return 1 - smoothstep(30, best.d, D); }
  applyDim(k) {
    const { world } = this.ctx, B = this.base, e = k * k * (3 - 2 * k); this.dim = k; world.sun.intensity = B.sun * lerp(1, 0.035, e); world.scene.environmentIntensity = B.env * lerp(1, 0.11, e); FOG_COLOR.copy(B.fog).multiplyScalar(lerp(1, 0.055, e)); fogUniforms.fogDensity.value = B.density * lerp(1, 3.2, e); world.scene.fog.density = fogUniforms.fogDensity.value; world.mats.tactile.emissiveIntensity = lerp(0.05, 0.62, e); world.mats.tactile_base.emissiveIntensity = lerp(0.02, 0.2, e);
  }
  update(t, dt, near, p) {
    const d = this.state === 'done' ? 0 : near ? this.depth(p) : 0, zone = d > 0.02 && near; if (zone !== this.inZone) { this.inZone = zone; this.controls(); if (zone && !this.told && this.state === 'idle') { this.told = true; this.ctx.hud.notice('Follow the tactile path to experience the installation.', 8000); } }
    const want = this.standard ? 0 : d * (1 - (this.relief ?? 0)); if (this.dim !== want) { const k = this.dim + (want - this.dim) * (1 - Math.exp(-dt * 3)); this.applyDim(Math.abs(k - want) < 0.002 ? want : k); } this.lightBeacon(t, p); if (!near) return;
    // The pit is walled off. Should anyone ever get in, they go back to their last safe step.
    if (p.y < this.isl.y - 3) { const q = this.local(p); if (Math.abs(q.x) < 13 && q.z > 0 && q.z < 20.8) this.ctx.player.respawn(); }
    for (const w of this.weak) {
      if (w.t < 0) { if (Math.hypot(p.x - w.pos.x, p.z - w.pos.z) < 4.3 && Math.abs(p.y - w.pos.y) < 3 && this.state === 'idle') { w.t = 0; this.ctx.audio.fx('crack', { vol: 0.6 }); } else continue; }
      if (w.t > 4) continue; w.t += dt; for (const b of w.bits) { if (w.t < 0.25 + b.d) { b.m.position.y = b.home.y - Math.abs(Math.sin(w.t * 40 + b.d * 20)) * 0.012; continue; } b.v += 9.8 * dt; b.m.position.y = Math.max(-9.3, b.m.position.y - b.v * dt); if (b.m.position.y > -9.3) { b.m.rotation.x += b.w.x * dt; b.m.rotation.z += b.w.z * dt; } }
    }
    if (!this.tiles.visible) return; const m = this.m, rise = easeInOut(clamp(m / 0.44, 0, 1)), burst = clamp((m - 0.44) / 0.56, 0, 1), be = 1 - Math.pow(1 - burst, 3), o = new THREE.Object3D(), q = new THREE.Quaternion(), c = V();
    this.bits.forEach((b, i) => { const s = this.slabs[b.s]; q.slerpQuaternions(s.q0, s.q1, rise); c.lerpVectors(s.from, s.hit, rise); o.position.copy(b.o).applyQuaternion(q).add(c); o.quaternion.copy(q); if (be > 0) { o.position.lerp(b.end, be); o.position.y += Math.sin(t * 0.45 + b.sp) * 0.22 * be; o.quaternion.slerp(b.q, be); } o.updateMatrix(); this.tiles.setMatrixAt(i, o.matrix); }); this.tiles.instanceMatrix.needsUpdate = true;
    const y = easeInOut(this.up); this.poster.position.y = lerp(-8, 6.0, y) + Math.sin(t * 0.5) * 0.08; this.poster.rotation.y = Math.sin(t * 0.16) * 0.55 + 0.2; this.fold.group.position.y = lerp(-8, 5.6, y) + Math.sin(t * 0.5 + 2) * 0.08; this.fold.group.rotation.y = Math.sin(t * 0.14 + 1) * 0.5 - 0.2; this.poster.getWorldPosition(this.pi.pos); this.fold.group.getWorldPosition(this.bi.pos);
  }
}
