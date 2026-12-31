// The Block: a runway that runs itself. Garments leave the racks on an overhead track, walk the runway, turn and go home.
import * as THREE from 'three';
import { Region } from './Region.js';
import { MANIFEST } from '../content/manifest.js';
import { makeGarment, stockGarments } from './garments.js';
import { tubeSoup, trs } from '../world/kit.js';
import { shared, fogUniforms, FOG_GLSL } from '../world/atmosphere.js';
import { rng } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const RAIL_Y = 3.32, LANE = 1.45, TURN_Z = 7.6;
const BAY = 5.6, GAP = 3.4, COUNT = 16; // side openings of the vault; seconds between two garments; garments on the track

/** Closed track: left bay, runway, U-turn, runway back, right bay, behind the racks to the start. */
export function track() {
  const p = [[-BAY, -25.6], [-BAY, -21.5], [-BAY, -18.6], [-BAY + 0.5, -16.2], [-3.2, -13.8], [-LANE, -11.4], [-LANE, -7], [-LANE, -2], [-LANE, 3], [-LANE, TURN_Z]];
  for (let i = 1; i < 6; i++) { const a = PI - (i / 6) * PI; p.push([Math.cos(a) * LANE, TURN_Z + Math.sin(a) * LANE]); }
  const back = p.slice(0, 10).reverse().map(([x, z]) => [-x, z]); p.push(...back, [BAY - 0.7, -27.4], [2.4, -28.1], [-2.4, -28.1], [-BAY + 0.7, -27.4]);
  const c = new THREE.CatmullRomCurve3(p.map(([x, z]) => V(x, 0, z)), true, 'centripetal'); c.arcLengthDivisions = 900; return c;
}

export function dressBlockBridge(b, { L, y, w }) {
  const slope = Math.atan2(y(14) - y(1), 13); b.within(trs(0, y(1), 1, 0, -slope), () => { b.box('carpet', 0, 0.03, 6.6, 2.3, 0.035, 14.6, { c: 0.01, nc: true }); for (const s of [-1, 1]) b.box('champagne', s * 1.17, 0.03, 6.6, 0.035, 0.05, 14.6, { c: 0, nc: true }); });
  b.box('carpet', 0, y(0) + 0.045, -1.2, 2.3, 0.035, 4.4, { c: 0.01, nc: true });
  for (const [z, s] of [[3.5, 1], [6.5, -1], [10, 1], [13, -1]]) b.within(trs(s * (w / 2 + 0.12), y(z), z), () => { // rack on the outer edge
    for (const e of [-0.9, 0.9]) { b.box('metal', 0, -0.5, e, 0.05, 2.5, 0.05, { c: 0.005, nc: true }); b.box('metal', 0, 0.0, e, 0.5, 0.05, 0.05, { c: 0.005, nc: true }); } b.box('metal', 0, 1.97, 0, 0.045, 0.045, 1.95, { c: 0.01, nc: true });
    b.box('glow', s * 0.03, 2.04, 0, 0.03, 0.02, 1.8, { c: 0, nc: true });
  });
}

export class Block extends Region {
  constructor(ctx, id, parts) {
    super(ctx, id, parts); const { world, content } = ctx, M = MANIFEST.juniorCrime; this.running = false; this.paused = false; this.clock = 0; this.glow = 0; this.speedK = 0; this.mirror = 0;
    this.curve = track(); this.len = this.curve.getLength(); this.table = Array.from({ length: 1201 }, (_, i) => { const u = i / 1200; return [this.curve.getPointAt(u), this.curve.getTangentAt(u)]; });
    // Runway part of the loop, measured on the curve
    const near = (x, z) => { let best = 0, d = 1e9; this.table.forEach(([p], i) => { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; best = i; } }); return (best / 1200) * this.len; }; this.s0 = near(-BAY, -21.5); this.s1 = near(BAY, -21.5); this.gap = GAP;
    this.part((b) => { const pts = this.table.filter((_, i) => i % 6 === 0).map(([p]) => p.clone().setY(RAIL_Y)); for (const o of [0.055, -0.055]) b.add('metal', tubeSoup(pts.map((p, i) => { const t = this.table[i * 6][1]; return p.clone().add(V(t.z * o, 0, -t.x * o)); }), Array(pts.length).fill(0.022), 6), null, null); b.add('champagne', tubeSoup(pts.map((p) => p.clone().setY(RAIL_Y + 0.07)), Array(pts.length).fill(0.016), 5), null, null); });
    // Travelling garments
    this.items = Array.from({ length: COUNT }, (_, i) => M.garments[i % M.garments.length]).map((g, i) => {
      const o = new THREE.Group(), cloth = makeGarment(g, { mats: world.mats, content }); this.part((b) => { b.box('metal', 0, 0.0, 0, 0.13, 0.05, 0.17, { c: 0.01, nc: true }); for (const s of [-1, 1]) b.add('champagne', tubeSoup([V(s * 0.075, 0.03, 0), V(s * 0.095, 0.03, 0)], [0.035, 0.035], 12), null, null); b.box('metal', 0, -0.32, 0, 0.018, 0.33, 0.018, { c: 0, nc: true }); }, o);
      cloth.position.y = -0.31; o.add(cloth); this.group.add(o); const rec = { o, cloth, i, g, s: 0, sway: 0 };
      rec.item = ctx.interaction.add({ id: `garment-${i}`, pos: V(), radius: 5.2, cone: 0.93, key: 'primary', label: 'Inspect garment', hint: g.name, enabled: () => this.running && !ctx.activities.current, action: () => this.inspect(rec) }); return rec;
    });
    // Stock on the two standing rails inside the bays, seen from the side
    const R = rng(88), O = new THREE.Object3D(), rail = [], racks = []; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const g = M.garments[(i * 5 + (s > 0 ? 3 : 0)) % M.garments.length], ry = (R() - 0.5) * 0.16; O.position.set(s * 7.35, 2.335, -26.1 + i * 0.62 + R() * 0.12); O.rotation.set(0, ry, 0); O.scale.setScalar(1.16); O.updateMatrix(); rail.push([g, O.matrix.clone()]); }
    this.stock = stockGarments(rail, { mats: world.mats, content }); this.group.add(this.stock);
    for (const [k, f] of ['arena-block', 'block'].entries()) { if (k === 0) continue; const br = ctx.bridges[f]; for (const [z, s] of [[3.5, 1], [6.5, -1], [10, 1], [13, -1]]) for (let i = 0; i < 4; i++) racks.push([M.garments[(i * 5 + z * 2) % M.garments.length | 0], br.m.clone().multiply(trs(s * (br.w / 2 + 0.12), br.y(z) + 2.0, z - 0.6 + i * 0.38))]); }
    ctx.world.dynamics.add(stockGarments(racks, { mats: world.mats, content }));
    // Light that climbs the black stone from its foot
    const W = parts.walls, g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); this.washMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, ...fogUniforms, uK: { value: 0 } }, vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec2 vU; varying vec3 vW; uniform float uK; uniform sampler2D uNoise; void main(){ float e = smoothstep(0.0, 0.12, vU.x) * smoothstep(1.0, 0.88, vU.x), n = texture2D(uNoise, vW.zy * 0.13).g; float l = exp(-vU.y * 4.2) * (0.6 + 0.8 * n) * e * (0.65 + 0.35 * sin(vU.x * 25.0)); gl_FragColor = vec4(vec3(1.0, 0.62, 0.36) * l * uK * 1.5, 1.0); }' });
    const im = new THREE.InstancedMesh(g, this.washMat, W.length); W.forEach(([x, z, w, h, d, ry], i) => { const s = x > 0 ? -1 : 1; im.setMatrixAt(i, trs(x, 0.06, z, ry).multiply(trs(s * (w / 2 + 0.03), 0, 0, s * PI / 2)).scale(V(d * 0.96, Math.min(h, 5.5), 1))); }); im.name = 'Block_wash'; im.frustumCulled = false; im.renderOrder = 8; this.group.add(im);
    // The label's own mark over the vault, and its posters on the backs of the turning mirrors
    const L = M.logo, lm = content.material(L, { glow: 0.9 }); lm.transparent = true; lm.depthWrite = false; const mark = new THREE.Mesh(new THREE.PlaneGeometry(9.4, (9.4 * L.height) / L.width), lm); mark.name = 'JuniorCrime_logo'; mark.position.set(0, 7.5, -17.46); this.group.add(mark);
    parts.mirrors.forEach(({ m }, i) => { const it = M.posters[i % M.posters.length], w = 1.4, h = (w * it.height) / it.width, p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), content.material(it)); p.rotation.y = PI; p.position.set(0, 0.35, -0.052); m.add(p); });
    this.place(0);
  }
  label() { return this.running ? null : 'Start the runway'; }
  get canUseStone() { return !this.running; }
  useStone() {
    if (this.running) return; const { tl, audio } = this.ctx; this.running = true; this.state = 'running'; audio.fx('floodlight'); audio.fx('machine', { dur: 4 });
    tl.add(0, 3.2, (k) => { this.glow = k; }, { id: 'block' }); tl.add(0.8, 2.5, (k) => { this.speedK = k; }, { id: 'block' }); tl.call(4, () => { this.state = 'done'; this.finish('stone'); }, 'block'); if (this.here) this.controls();
  }
  controls() { this.ctx.hud.regional(this.here && this.running ? [{ key: 'secondary', label: this.paused ? 'Resume runway' : 'Pause runway' }] : null); }
  action(a) { if (a !== 'secondary' || !this.running) return false; this.paused = !this.paused; this.ctx.audio.fx('rail', { vol: 2 }); this.controls(); return true; }
  enter() { this.here = true; this.controls(); }
  leave() { this.here = false; this.ctx.hud.regional(null); }
  inspect(rec) {
    this.held = true; this.ctx.inspector.open(this.ctx.camera, { source: rec.cloth, region: this.id, fit: 1.2, yaw: 0, hires: (q) => this.ctx.content.sharpen(q), onClose: () => { this.held = false; } }); this.ctx.hud.notice(rec.g.name, 3000);
  }
  /** Position on the loop after `t` seconds of a garment's own cycle: brisk on the runway, slow while waiting. */
  where(t) { const N = this.items.length, T = N * this.gap, v = MANIFEST.juniorCrime.speed, run = (this.s1 - this.s0) / v, q = ((t % T) + T) % T; return q < run ? this.s0 + q * v : this.s1 + ((q - run) / Math.max(T - run, 1)) * (this.len - this.s1 + this.s0); }
  place(dt) {
    for (const r of this.items) {
      const s = this.where(this.clock - r.i * this.gap) % this.len, f = (s / this.len) * 1200, i = Math.floor(f), k = f - i, [p, t] = this.table[i], [p2, t2] = this.table[Math.min(1200, i + 1)];
      r.o.position.set(p.x + (p2.x - p.x) * k, RAIL_Y - 0.075, p.z + (p2.z - p.z) * k); const yaw = Math.atan2(t.x + (t2.x - t.x) * k, t.z + (t2.z - t.z) * k); let d = yaw - (r.yaw ?? yaw); d = Math.atan2(Math.sin(d), Math.cos(d)); r.yaw = yaw; r.o.rotation.y = yaw;
      if (dt > 0) { r.vel = (r.vel ?? 0) + (-r.sway * 26 - (r.vel ?? 0) * 2.2 + (d / dt) * 1.6) * dt; r.sway += r.vel * dt; } r.cloth.rotation.z = Math.max(-0.3, Math.min(0.3, r.sway * 0.35)); r.cloth.rotation.y = Math.sin(this.clock * 0.9 + r.i * 2) * 0.05; r.cloth.rotation.x = Math.sin(this.clock * 2.1 + r.i) * 0.018 * this.speedK;
      r.item.pos.copy(this.at(r.o.position.x, RAIL_Y - 1.0, r.o.position.z));
    }
  }
  update(t, dt, near) {
    if (!near) return; const target = this.paused || this.held ? 0 : 1; this.flow = (this.flow ?? 1) + (target - (this.flow ?? 1)) * (1 - Math.exp(-dt * 6)); if (target === 0 && this.flow < 0.01) this.flow = 0;
    if (this.running) { const step = dt * this.speedK * this.flow; this.clock += step; this.mirror += step; this.place(step); this.beat = (this.beat ?? 0) + step; if (this.beat > 1.15) { this.beat = 0; const p = this.ctx.player.p, q = this.local(p); if (Math.abs(q.x) < 14) this.ctx.audio.fx('rail', { vol: 0.5 }); } }
    this.washMat.uniforms.uK.value = this.glow; const L = this.parts.led; L.color.setRGB(0.05 + 3.4 * this.glow, 0.04 + 1.9 * this.glow, 0.03 + 0.95 * this.glow); this.parts.spots.forEach((s) => { s.power = s.max * this.glow; });
  }
}
