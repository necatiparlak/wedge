// Wayfinding that belongs to the world: stones that gather into an arrow and leave again, and light set in the ground.
// It always points along the suggested route and never holds anyone back.
import * as THREE from 'three';
import { BRIDGES, terrainHeight } from '../world/layout.js';
import { rockGeometry } from '../world/island.js';
import { shared, fogUniforms, FOG_GLSL } from '../world/atmosphere.js';
import { rng, smoothstep, clamp, easeInOut } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), N = 34, M = 11, TRAIL = 84;

export class Guide {
  constructor({ world, progress, hud, audio, player }) {
    this.col = player.col;
    this.byId = world.layout.byId; this.progress = progress; this.hud = hud; this.audio = audio; this.here = 'threshold'; this.leg = null; this.k = 0; this.clock = 0; this.told = false; this.shown = true;
    const R = rng(4242); this.stones = [];
    for (let i = 0; i < N; i++) { // shaft, then the two arms of the head
      const p = i < 16 ? [((i % 2) - 0.5) * 0.34, -1.7 + (i >> 1) * 0.34] : [(i % 2 ? 1 : -1) * (0.12 + ((i - 16) >> 1) * 0.165), 1.85 - ((i - 16) >> 1) * 0.175];
      this.stones.push({ p, a: R() * 6.28, r: 2 + R() * 3.6, h: R() * 2.6 - 0.9, s: 0.13 + R() * 0.12, w: R() * 2 - 1, d: R() * 0.35 });
    }
    this.mesh = new THREE.InstancedMesh(rockGeometry(21.3, 2), world.mats.stone, N); this.mesh.name = 'Guide_stones'; this.mesh.frustumCulled = false; this.mesh.castShadow = false; world.dynamics.add(this.mesh);
    const s = new THREE.Shape([[-0.55, -0.32], [0, 0.18], [0.55, -0.32], [0.55, -0.12], [0, 0.38], [-0.55, -0.12]].map((q) => new THREE.Vector2(...q))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
    this.marks = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, ...fogUniforms, uA: { value: 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'varying float vI; varying vec3 vW; void main(){ vI = float(gl_InstanceID); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vI; varying vec3 vW; uniform float uTime, uA; ${FOG_GLSL} void main(){ float p = fract(uTime * 0.22 - vI / ${M}.0), k = 0.16 + 0.84 * smoothstep(0.25, 0.0, p); gl_FragColor = vec4(wedgeFog(vec3(3.4, 0.66, 0.12) * (0.35 + k), vW), uA * (0.45 + 0.55 * k)); }` }), TRAIL);
    this.marks.name = 'Guide_marks'; this.marks.frustumCulled = false; this.marks.renderOrder = 4; world.dynamics.add(this.marks); this.obj = new THREE.Object3D(); this.up = V(0, 1, 0); this.pos = V(); this.dir = V(0, 0, 1);
  }
  /** The bridge to take from an island towards a goal. */
  hop(from, to) {
    const find = (a, b) => BRIDGES.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a)), direct = find(from, to);
    const br = direct ?? find(from, 'hub'); if (!br) return null; const out = br.a === from; return { br, p: out ? br.p0 : br.p1, q: out ? br.p1 : br.p0 };
  }
  /** The first walk, drawn out in full: from the start, over the bridge, right at the Forum and up to the Arena bridge. */
  trail() {
    const go = this.hop('threshold', 'hub'), out = this.hop('hub', 'arena'), a1 = Math.atan2(out.p.x, out.p.z), arc = (a, r) => V(Math.sin(a) * r, 0, Math.cos(a) * r), d = V(out.q.x - out.p.x, 0, out.q.z - out.p.z).normalize();
    const c = new THREE.CatmullRomCurve3([V(go.p.x, 0, go.p.z + 34), V(go.p.x, 0, go.p.z), V(go.q.x, 0, go.q.z), V(0, 0, 37), arc(a1 * 0.2, 32.6), arc(a1 * 0.5, 32), arc(a1 * 0.8, 32.6), arc(a1, 37), V(out.p.x, 0, out.p.z), V(out.p.x + d.x * 14, 0, out.p.z + d.z * 14)], false, 'centripetal');
    const pts = c.getSpacedPoints(TRAIL), h = (p) => { const top = p.z > go.p.z ? 9.5 : p.z > go.q.z ? 9 : 1.6; return this.col.ground(p.x, top, p.z, 13)?.y ?? null; }, m = new THREE.Matrix4(), f = V(), o = V(); let n = 0;
    for (let i = 0; i < TRAIL; i++) { const p = pts[i], q = pts[i + 1], y = h(p), y2 = h(q); if (y === null) continue; f.copy(q).sub(p).setY(y2 === null || Math.abs(y2 - y) > 0.8 ? 0 : y2 - y).normalize(); m.lookAt(o, f, this.up).setPosition(p.x, y + 0.045, p.z); this.marks.setMatrixAt(n++, m); }
    this.marks.count = n; this.marks.instanceMatrix.needsUpdate = true;
    const at = (p, d2, y) => ({ pos: V(p.x, y, p.z), dir: d2.clone().normalize() }), turn = c.getPoint(4 / 9), away = arc(a1 * 0.2 + Math.PI / 2, 1);
    this.stops = { start: at(V(go.p.x + 1.7, 0, go.p.z + 10), V(0, 0, -1), this.byId.threshold.y + 3.7), turn: at(V(turn.x + 1.2, 0, turn.z), away, 3.4), gate: at(V(out.p.x - d.x * 9, 0, out.p.z - d.z * 9), d, 3.7) };
  }
  goal() { return this.progress.next ?? (this.progress.finale ? null : 'hub'); }
  relocate() {
    if (this.goal() === 'arena' && (this.here === 'threshold' || this.here === 'hub')) { if (this.key !== 'trail') { this.key = 'trail'; this.leg = true; this.clock = 0; this.stop = null; this.trail(); this.marks.material.uniforms.uA.value = 0; } return; }
    this.marks.count = M; const to = this.goal(), leg = to && to !== this.here ? this.hop(this.here, to) : null, key = leg ? `${this.here}>${to}` : ''; if (key === this.key) return; this.key = key; this.leg = leg; this.clock = 0; if (!leg) return;
    const isl = this.byId[this.here], d = V(leg.q.x - leg.p.x, 0, leg.q.z - leg.p.z).normalize(); this.dir.copy(d); this.side = V(d.z, 0, -d.x);
    const back = this.here === 'hub' ? 15 : 10; this.pos.set(leg.p.x - d.x * back, 0, leg.p.z - d.z * back); this.pos.y = isl.y + 3.7; this.pos.addScaledVector(this.side, 1.7); this.move = 0;
    for (let i = 0; i < M; i++) { const t = 1.2 + (M - 1 - i) * 2.1, x = leg.p.x - d.x * t, z = leg.p.z - d.z * t; this.obj.position.set(x, isl.y + Math.max(0.05, terrainHeight(isl, x - isl.x, z - isl.z)) + 0.045, z); this.obj.rotation.set(0, Math.atan2(-d.x, -d.z), 0); this.obj.scale.setScalar(1); this.obj.updateMatrix(); this.marks.setMatrixAt(i, this.obj.matrix); }
    this.marks.instanceMatrix.needsUpdate = true; this.marks.material.uniforms.uA.value = 0;
  }
  /** island: id the visitor stands on, or null on a bridge. */
  update(t, dt, player, island) {
    if (island && island !== this.here) { this.here = island; this.key = null; }
    if (island && island !== 'hub' && island !== 'threshold' && !this.told && this.progress.count === 0) { this.told = true; if (island !== this.progress.next) this.hud.notice('The Arena is waiting. But curiosity is welcome.', 6500); }
    this.relocate(); const on = !!this.leg, u = this.marks.material.uniforms.uA; this.marks.visible = this.mesh.visible = on; if (!on) return;
    if (this.key === 'trail') { // the stone arrow waits at the next decision
      const S = this.stops, far = Math.hypot(player.x - S.gate.pos.x, player.z - S.gate.pos.z), s = player.z > 100 ? 'start' : far < 20 ? 'gate' : 'turn'; if (s !== this.stop && this.k < 0.05) { this.stop = s; this.pos.copy(S[s].pos); this.dir.copy(S[s].dir); this.side = V(this.dir.z, 0, -this.dir.x); this.clock = 0; }
      if (!this.said && player.z < 172 && player.z > 130) { this.said = true; this.hud.notice('First stop: the Arena, Yıldız Stallions. Follow the orange trail.', 8000); }
    }
    u.value = Math.min(1, u.value + dt * 0.8); const dist = Math.hypot(player.x - this.pos.x, player.z - this.pos.z), close = dist < 34 && Math.abs(player.y - this.pos.y) < 9; this.clock += dt;
    const phase = this.clock % 15, want = close && phase > 1.2 && phase < 10.5 ? 1 : 0; if (want && this.k < 0.02 && !this.rang) { this.rang = true; this.audio.play('stone_note_1_D3', 0.10, false, 1.3); } if (!want) this.rang = false;
    this.k = clamp(this.k + (want ? dt / 2.4 : -dt / 3.2), 0, 1); const up = V(0, 1, 0), f = this.dir.clone().addScaledVector(up, 0.72).normalize(), o = this.obj;
    this.stones.forEach((s, i) => {
      const e = easeInOut(smoothstep(s.d, s.d + 0.65, this.k)), a = s.a + t * 0.09 * (1 + s.w * 0.4), bob = Math.sin(t * 0.8 + s.a * 3) * (0.05 + 0.18 * (1 - e));
      const lx = Math.sin(a) * s.r, lz = Math.cos(a) * s.r, ex = this.pos.x + this.side.x * s.p[0] + f.x * s.p[1], ey = this.pos.y + f.y * s.p[1], ez = this.pos.z + this.side.z * s.p[0] + f.z * s.p[1];
      o.position.set(this.pos.x + lx + (ex - this.pos.x - lx) * e, this.pos.y + s.h + (ey - this.pos.y - s.h) * e + bob, this.pos.z + lz + (ez - this.pos.z - lz) * e); o.rotation.set(s.a + t * 0.2 * s.w, s.a * 2 + t * 0.16, s.a * 3); o.scale.setScalar(s.s * (1 + e * 0.25)); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
