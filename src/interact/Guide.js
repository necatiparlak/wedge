// Wayfinding that belongs to the world: orange light set in the ground, from where the visitor stands to the stone that comes
// next. It follows Progress, so any order works; it never holds anyone back.
import * as THREE from 'three';
import { shared, fogUniforms, FOG_GLSL } from '../world/atmosphere.js';
import { Routes } from './Route.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), MAX = 420, GAP = 2.1, UP = V(0, 1, 0);

function marks(world) {
  const s = new THREE.Shape([[-0.55, -0.32], [0, 0.18], [0.55, -0.32], [0.55, -0.12], [0, 0.38], [-0.55, -0.12]].map((q) => new THREE.Vector2(...q))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, ...fogUniforms, uA: { value: 0 }, uAt: { value: 0 }, uDark: { value: new THREE.Vector4(0, 0, 1, 0) } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: 'varying float vI; varying vec3 vW; void main(){ vI = float(gl_InstanceID); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    // uAt: how far the visitor has come; what lies behind goes out. uDark: the place where the yellow path leads instead.
    fragmentShader: `varying float vI; varying vec3 vW; uniform float uTime, uA, uAt; uniform vec4 uDark; ${FOG_GLSL} void main(){ float p = fract(uTime * 0.22 - vI / 11.0), k = 0.16 + 0.84 * smoothstep(0.25, 0.0, p), a = uA * smoothstep(uAt - 1.5, uAt + 0.5, vI) * (1.0 - uDark.w * smoothstep(uDark.z + 16.0, uDark.z - 1.0, distance(vW.xz, uDark.xy))); if (a < 0.004) discard; gl_FragColor = vec4(wedgeFog(vec3(3.4, 0.66, 0.12) * (0.35 + k), vW), a * (0.45 + 0.55 * k)); }` }), MAX);
  m.name = 'Guide_marks'; m.frustumCulled = false; m.renderOrder = 4; m.count = 0; world.dynamics.add(m); return m;
}

export class Guide {
  constructor({ world, progress, hud, player, regions }) {
    Object.assign(this, { world, progress, hud, player, regions }); this.byId = world.layout.byId; this.routes = new Routes(player.col, world.frames); this.sets = [marks(world), marks(world)]; this.now = 0; this.line = null; this.at = 0; this.off = 0; this.told = false; this.key = null; this.left = 0;
    this.stones = Object.fromEntries(world.anchors.map((a) => [a.region.id, a.base.clone().setY(a.base.y - 1.95)])); this.makeAim(); progress.listen('region', (id) => { this.routes.forget(id); this.soon = 0.6; });
  }
  /** A ring in the ground around the next stone and a thin light above it that can be seen from the other islands. */
  makeAim() {
    const mat = (frag, o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, uA: { value: 0 } }, vertexShader: 'varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }', fragmentShader: `varying vec2 vUv; varying float vD; uniform float uTime, uA; ${frag}`, ...o });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), mat('void main(){ float r = length(vUv - 0.5) * 5.0, w = 0.035 + 0.05 * smoothstep(12.0, 60.0, vD), b = 1.25 + 0.05 * sin(uTime * 1.6); float l = smoothstep(w, 0.0, abs(r - b)) + 0.16 * smoothstep(0.75, 0.0, abs(r - b)); gl_FragColor = vec4(vec3(2.6, 0.62, 0.12) * l * uA, 1.0); }', { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); ring.name = 'Guide_ring'; ring.renderOrder = 5;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.5, 34, 20, 1, true).translate(0, 17, 0), mat('void main(){ float e = pow(max(1.0 - vUv.y, 0.0), 1.7), n = 0.85 + 0.15 * sin(uTime * 0.9 + vUv.y * 9.0); gl_FragColor = vec4(vec3(1.5, 0.42, 0.10) * e * n * uA * smoothstep(26.0, 75.0, vD) * 0.42, 1.0); }', { side: THREE.DoubleSide })); shaft.name = 'Guide_light'; shaft.renderOrder = 24;
    this.aim = new THREE.Group(); this.aim.name = 'Guide_aim'; this.aim.add(ring, shaft); this.world.dynamics.add(this.aim); this.aimK = 0; this.aimAt = null;
  }
  /** What comes next: a region, the Forum once all six are done, the light in its middle after the finale, then nothing. */
  goal() { const { progress: p } = this; return p.next ?? (!p.finale ? 'hub' : p.forest || this.world.state.finale < 1 ? null : 'light'); }
  target(id = this.goal()) { if (!id) return null; if (id === 'hub') return { id: 'hub', x: 0, y: 0, z: 0, r: 28 }; if (id === 'light') return { id: 'hub', x: 0, y: -5.4, z: 0, r: 2.6 }; const s = this.stones[id]; return { id, x: s.x, y: s.y, z: s.z, r: 1.75 }; }

  /** Starts or continues the search. Without a budget (behind the loading screen) it runs to the end. */
  think(ms = Infinity) { if (!this.job) return; const end = performance.now() + ms; let r; do r = this.job.it.next(); while (!r.done && performance.now() < end); if (!r.done) return; const { key } = this.job; this.job = null; this.lay(r.value, key); }
  ask() { const t = this.target(), p = this.player.p; this.key = this.goal(); this.off = 0; if (!t) { this.lay(null, null); this.job = null; return; } this.job = { key: this.key, it: this.routes.find(p, t) }; }
  lay(points, key) {
    this.now ^= 1; const m = this.sets[this.now]; this.line = null; m.count = 0; m.material.uniforms.uA.value = 0; if (!points || points.length < 2) { if (key) this.failed = key; return; } this.failed = null;
    const S = [0]; for (let i = 1; i < points.length; i++) S.push(S[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)); const total = S.at(-1), n = Math.min(MAX, Math.floor(total / GAP) + 1), M = new THREE.Matrix4(), f = V(), o = V(), at = (s) => { let i = this.i0 ?? 1; while (i < S.length - 1 && S[i] < s) i++; this.i0 = i; const a = points[i - 1], b = points[i], t = S[i] > S[i - 1] ? (s - S[i - 1]) / (S[i] - S[i - 1]) : 0; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, gap: a.gap || b.gap }; }; this.i0 = 1;
    const col = this.player.col, floor = (p) => col.ground(p.x, p.y + 0.75, p.z, 1.9)?.y ?? null, P = [];
    for (let i = 0; i < n; i++) { const p = at(Math.min(total, i * GAP + 0.4)); P.push({ ...p, h: p.gap ? null : floor(p) }); }
    for (let i = 0; i < n; i++) { const p = P[i], q = P[i + 1] ?? p, a = P[i - 1] ?? p; f.set(q.x - a.x, 0, q.z - a.z); if (f.lengthSq() < 1e-6) f.set(0, 0, -1); if (p.h !== null) { const l = f.length(), fw = f.clone().multiplyScalar(0.4 / l), h1 = floor({ x: p.x + fw.x, y: p.h, z: p.z + fw.z }), h0 = floor({ x: p.x - fw.x, y: p.h, z: p.z - fw.z }); if (h1 !== null && h0 !== null && Math.abs(h1 - h0) < 0.5) f.y = ((h1 - h0) / 0.8) * l; p.h = Math.max(p.h, ((h1 ?? p.h) + (h0 ?? p.h)) / 2); } M.lookAt(o, f.normalize(), UP).setPosition(p.x, (p.h ?? 0) + 0.05, p.z); if (p.h === null) M.scale(V(0, 0, 0)); m.setMatrixAt(i, M); }
    m.count = n; m.instanceMatrix.needsUpdate = true; m.material.uniforms.uAt.value = 0; this.line = { points, S, total, key }; this.at = 0;
  }
  /** Moves along the line with the visitor and says how far away they are from it. */
  follow(p) {
    const { points: P, S } = this.line; let d = 1e9, s = this.at; const scan = (lo, hi) => { for (let i = 1; i < P.length; i++) { if (S[i] < lo || S[i - 1] > hi) continue; const a = P[i - 1], b = P[i], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l)), q = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); if (q < d - 1e-3) { d = q; s = S[i - 1] + (S[i] - S[i - 1]) * t; } } };
    scan(this.at - 12, this.at + 30); if (d > 5) { d = 1e9; scan(0, 1e9); } this.at = s; this.left = this.line.total - s; return d;
  }
  /** island: id the visitor stands on, or null on a bridge. */
  update(t, dt, player, island) {
    const { progress, hud } = this, away = this.world.state.away;
    if (island && island !== 'hub' && island !== 'threshold' && !this.told && progress.count === 0) { this.told = true; if (island !== progress.next && island !== 'forest') hud.notice('Stallions is waiting. But curiosity is welcome.', 6500); }
    if (!this.said && progress.count === 0 && player.z < 172 && player.z > 130 && this.line) { this.said = true; hud.notice('First stop: Stallions. Follow the orange trail.', 8000); }
    const goal = this.goal(); if (this.soon > 0) this.soon -= dt; else if (!away && !this.job && goal !== this.key) this.ask(); if (this.job && !away) this.think(3);
    let show = 0; if (this.line && this.line.key === goal && !away) { const d = this.follow(player); show = 1; this.off = d > 6.5 ? this.off + dt : 0; if (this.off > 1 && !this.job && this.player.grounded) this.ask(); } else if (!this.line && this.failed === goal && goal && !this.job && !away) { this.off += dt; if (this.off > 4 && this.player.grounded) this.ask(); }
    const isl = this.byId.tilt, dark = progress.done.has('tilt') ? 0 : 1;
    this.sets.forEach((m, i) => { const u = m.material.uniforms, on = i === this.now ? show : 0; u.uA.value += (on - u.uA.value) * (1 - Math.exp(-dt * (on ? 2.2 : 3.2))); m.visible = u.uA.value > 0.01 && m.count > 0; if (i === this.now) u.uAt.value = this.at / GAP; u.uDark.value.set(isl.x, isl.z, isl.r, dark); });
    // The stone itself: old light out, new light in
    const s = goal && goal !== 'hub' && !away ? this.target(goal) : null, same = s && this.aimAt === goal, want = same ? 1 : 0; this.aimK += (want - this.aimK) * (1 - Math.exp(-dt * 2.4)); if (!same && this.aimK < 0.03) { this.aimAt = s ? goal : null; if (s) this.aim.position.set(s.x, s.y + 0.07, s.z); }
    const k = this.aimK * (this.aimAt === 'tilt' ? 1 - (this.regions?.at('tilt')?.dim ?? 0) : 1); this.aim.visible = k > 0.01; const [ring, shaft] = this.aim.children; ring.material.uniforms.uA.value = k; ring.visible = this.aimAt !== 'light'; shaft.material.uniforms.uA.value = this.aimAt === 'light' ? 0 : k;
  }
}
