// The Tilt: an artistic comment on neglected paths, not a simulation of blindness. Light falls away with every step
// from the middle of a bridge and returns when the neglected path is revealed. Standard visibility is one key away.
import * as THREE from 'three';
import { Region } from './Region.js';
import { MANIFEST } from '../content/manifest.js';
import { MAP, centre, tactile } from '../world/tiltground.js';
import { BRIDGES } from '../world/layout.js';
import { FOG_COLOR, fogUniforms } from '../world/atmosphere.js';
import { trs, boxSoup, prismSoup, Soup } from '../world/kit.js';
import { rng, lerp, smoothstep, clamp, easeInOut } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;

/** z = 0 at Cube Yard, z = L at The Tilt: the yellow path begins half way. */
export function dressTiltBridge(b, { L, y }) { tactile(b, 0, L / 2, 0, L, (s) => y(L / 2 + s) + 0.06); }

/** Folding brochure. fold: 0 flat, 1 closed. */
export class Accordion {
  constructor(def, content, H, plain = false) {
    const it = def.panels[0]; this.H = H; this.w = (H * it.width) / it.height; this.group = new THREE.Group(); this.group.name = 'Brochure'; const geo = new THREE.PlaneGeometry(this.w, H), mat = (i) => (plain ? new THREE.MeshBasicMaterial({ map: content.texture(i).map, color: new THREE.Color().setScalar(1.2) }) : content.material(i));
    this.p = def.panels.map((f, i) => { const g = new THREE.Group(), a = new THREE.Mesh(geo, mat(f)), z = new THREE.Mesh(geo, mat(def.back[i] ?? f)); a.position.z = 0.004 * H; z.position.z = -0.004 * H; z.rotation.y = PI; g.add(a, z); this.group.add(g); for (const m of [a, z]) m.castShadow = !plain; return g; });
  }
  fold(k) { const a = lerp(0.10, 1.5, k), n = this.p.length, s = this.w * Math.cos(a), d = this.w * Math.sin(a); this.p.forEach((g, i) => { const q = i % 2 ? -1 : 1; g.position.set((i - (n - 1) / 2) * s, 0, 0); g.rotation.y = q * a; g.position.z = 0; }); this.depth = d; }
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
    this.fold = new Accordion(M.brochure, content, 4.2); this.fold.fold(0.62); this.fold.group.position.set(6.6, -8, -2.4); this.fold.group.visible = false; this.group.add(this.fold.group);
    const it = (o, id2, label, action) => ctx.interaction.add({ id: id2, pos: V(), radius: 17, cone: 0.965, key: 'primary', sight: false, label, enabled: () => this.up >= 1 && !ctx.activities.current, action }); this.up = 0;
    this.pi = it(this.poster, 'ihmal-poster', 'View poster', () => ctx.inspector.open(ctx.camera, { source: this.poster.children[0], region: id, flat: true, fit: 1.6 })); this.bi = it(this.fold.group, 'ihmal-brochure', 'Open brochure', () => this.openBrochure());
    this.applyDim(0);
  }
  label() { return this.state === 'idle' ? 'Reveal the neglected path' : null; }
  openBrochure() {
    const { inspector, activities, audio, content, camera } = this.ctx, a = new Accordion(MANIFEST.ihmal.brochure, content, 1, true); let k = 0.94, want = 0.94; a.fold(k); a.group.traverse((m) => { if (m.isMesh) m.frustumCulled = false; });
    const o = { source: this.fold.group, region: this.id, face: true, fit: 1.05, size: V(a.w * 6, 1, 0.1), make: () => a.group, dispose: () => a.group.traverse((m) => { if (m.isMesh) m.material.dispose(); }), actions: [] }; const label = () => { o.actions = [{ key: 'toggle', label: want < 0.5 ? 'Close brochure' : 'Open brochure' }]; activities.refresh(); };
    o.input = (x) => { if (x === 'toggle' || x === 'primary') { want = want < 0.5 ? 0.94 : 0.04; audio.fx('page'); label(); } }; o.update = (dt) => { k += (want - k) * (1 - Math.exp(-dt * 4)); a.fold(k); }; if (inspector.open(camera, o) !== false) { want = 0.04; label(); }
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
    const want = this.standard ? 0 : d * (1 - (this.relief ?? 0)); if (this.dim !== want) { const k = this.dim + (want - this.dim) * (1 - Math.exp(-dt * 3)); this.applyDim(Math.abs(k - want) < 0.002 ? want : k); } if (!near) return;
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
