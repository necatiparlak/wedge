// Wayfinding that belongs to the world: orange light set in the ground.
// It always points along the suggested route and never holds anyone back.
import * as THREE from 'three';
import { BRIDGES } from '../world/layout.js';
import { shared, fogUniforms, FOG_GLSL } from '../world/atmosphere.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M = 11, TRAIL = 84;

export class Guide {
  constructor({ world, progress, hud, player }) {
    this.col = player.col;
    this.byId = world.layout.byId; this.progress = progress; this.hud = hud; this.here = 'threshold'; this.leg = null; this.told = false;
    const s = new THREE.Shape([[-0.55, -0.32], [0, 0.18], [0.55, -0.32], [0.55, -0.12], [0, 0.38], [-0.55, -0.12]].map((q) => new THREE.Vector2(...q))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2);
    this.marks = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, ...fogUniforms, uA: { value: 0 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: 'varying float vI; varying vec3 vW; void main(){ vI = float(gl_InstanceID); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vI; varying vec3 vW; uniform float uTime, uA; ${FOG_GLSL} void main(){ float p = fract(uTime * 0.22 - vI / ${M}.0), k = 0.16 + 0.84 * smoothstep(0.25, 0.0, p); gl_FragColor = vec4(wedgeFog(vec3(3.4, 0.66, 0.12) * (0.35 + k), vW), uA * (0.45 + 0.55 * k)); }` }), TRAIL);
    this.marks.name = 'Guide_marks'; this.marks.frustumCulled = false; this.marks.renderOrder = 4; world.dynamics.add(this.marks); this.obj = new THREE.Object3D(); this.up = V(0, 1, 0);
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
  }
  goal() { return this.progress.next ?? (this.progress.finale ? null : 'hub'); }
  relocate() {
    if (this.goal() === 'arena' && (this.here === 'threshold' || this.here === 'hub')) { if (this.key !== 'trail') { this.key = 'trail'; this.leg = true; this.trail(); this.marks.material.uniforms.uA.value = 0; } return; }
    this.marks.count = M; const to = this.goal(), dark = this.here === 'tilt' && !this.progress.done.has('tilt'), leg = to && to !== this.here && !dark ? /* in the dark the yellow path leads */ this.hop(this.here, to) : null, key = leg ? `${this.here}>${to}` : ''; if (key === this.key) return; this.key = key; this.leg = leg; if (!leg) return;
    const isl = this.byId[this.here], g = (x, z) => this.col.ground(x, isl.y + 1.6, z, 6)?.y, d = V(leg.q.x - leg.p.x, 0, leg.q.z - leg.p.z).normalize();
    for (let i = 0; i < M; i++) { const t = 1.2 + (M - 1 - i) * 2.1, x = leg.p.x - d.x * t, z = leg.p.z - d.z * t; const y = g(x, z), on = y !== undefined && Math.abs(y - isl.y) < 1.2; this.obj.position.set(x, (y ?? isl.y) + 0.045, z); this.obj.rotation.set(0, Math.atan2(-d.x, -d.z), 0); this.obj.scale.setScalar(on ? 1 : 0); /* never over a gap */ this.obj.updateMatrix(); this.marks.setMatrixAt(i, this.obj.matrix); }
    this.marks.instanceMatrix.needsUpdate = true; this.marks.material.uniforms.uA.value = 0;
  }
  /** island: id the visitor stands on, or null on a bridge. */
  update(t, dt, player, island) {
    if (island && island !== this.here) { this.here = island; this.key = null; }
    if (island && island !== 'hub' && island !== 'threshold' && !this.told && this.progress.count === 0) { this.told = true; if (island !== this.progress.next) this.hud.notice('Stallions is waiting. But curiosity is welcome.', 6500); }
    this.relocate(); const on = !!this.leg, u = this.marks.material.uniforms.uA; this.marks.visible = on; if (!on) return;
    if (this.key === 'trail' && !this.said && player.z < 172 && player.z > 130) { this.said = true; this.hud.notice('First stop: Stallions. Follow the orange trail.', 8000); }
    u.value = Math.min(1, u.value + dt * 0.8);
  }
}
