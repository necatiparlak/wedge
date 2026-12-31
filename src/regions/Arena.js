// Arena: the stone lights the stadium and raises the work; the ball starts a field goal that is really kicked.
import * as THREE from 'three';
import { Region } from './Region.js';
import { MANIFEST } from '../content/manifest.js';
import { Soup, trs, prismSoup, boxSoup } from '../world/kit.js';
import { rng, clamp, lerp, easeInOut, smoothstep } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, YARD = 0.9144;
/** Pitch data in the region frame. The goal stands at x = 17.9 and the bar is 3.05 m high. */
export const KICK = { ball: V(-3, 0.1, -4), goalX: 17.9, z: -4, bar: 3.19, half: 2.8, elev: 42 * PI / 180, v0: 10, v1: 12, g: 9.81, perfect: [0.6, 0.82], swing: 16 * PI / 180 };

/** Pure flight model, shared by the game and the tests. Returns how and where the ball meets the goal plane. */
export class Flight {
  constructor(aim, power) {
    const v = KICK.v0 + KICK.v1 * power; this.p = KICK.ball.clone().add(V(0, 0.2, 0)); this.v = V(Math.cos(aim) * Math.cos(KICK.elev) * v, Math.sin(KICK.elev) * v, Math.sin(aim) * Math.cos(KICK.elev) * v);
    this.curl = Math.max(0, power - 0.88) * 60; this.result = null; this.t = 0; this.hit = false; // overkicked balls carry sidespin and drift
  }
  step(h) {
    const { p, v } = this, ox = p.x, oy = p.y, oz = p.z; v.y -= KICK.g * h; if (!this.result) v.z += this.curl * h; p.addScaledVector(v, h); this.t += h;
    if (ox < KICK.goalX && p.x >= KICK.goalX) {
      const k = (KICK.goalX - ox) / (p.x - ox), y = lerp(oy, p.y, k), z = lerp(oz, p.z, k) - KICK.z; this.cross = { y, z };
      if ((Math.abs(y - KICK.bar + 0.07) < 0.2 && Math.abs(z) < KICK.half + 0.1) || (Math.abs(Math.abs(z) - KICK.half) < 0.17 && y > KICK.bar && y < 10.3)) { this.hit = true; v.x *= -0.35; v.z *= 0.6; p.x = KICK.goalX - 0.05; this.result = 'miss'; }
      else this.result = Math.abs(z) < KICK.half - 0.1 && y > KICK.bar + 0.1 ? 'good' : 'miss';
    }
    if (p.y < 0.2 && v.y < 0) { p.y = 0.2; v.y *= -0.45; v.x *= 0.62; v.z *= 0.62; this.result ??= 'miss'; this.ground = true; }
    return this;
  }
}

function ballGeometry() {
  const L = 0.19, R = 0.115, pts = []; for (let i = 0; i <= 20; i++) { const x = -1 + i / 10; pts.push(new THREE.Vector2(Math.max(0.0001, R * Math.pow(1 - x * x, 0.72)), x * L)); }
  return new THREE.LatheGeometry(pts, 28);
}

/** Things on the bridge. Called with a frame that runs from the Arena (z = 0) to the hub (z = L). */
export function dressArenaBridge(b, { L, y, w }) {
  for (let yd = 5; yd * YARD < L - 1; yd += 5) for (const s of [-1, 1]) { const z = yd * YARD, big = yd % 10 === 0; b.box('white', s * (w / 2 - 0.36), y(z), z, 0.06, big ? 0.62 : 0.3, 0.3, { c: 0, nc: true }); }
  for (const s of [-1, 1]) b.box('orange', s * (w / 2 - 0.5), y(0) + 0.05, 0.4, 0.2, 0.46, 0.2, { c: 0.02, nc: true });
  b.box('turf', 0, y(0) + 0.05, -1.1, w - 0.8, 0.02, 3.4, { c: 0, nc: true }); for (let i = 0; i < 4; i++) b.decal('white', 0, y(0) + 0.076, -2.4 + i * 0.86, w - 1.2, 0.09);
}

export class Arena extends Region {
  constructor(ctx, id, parts) {
    super(ctx, id, parts); const { world, content, signs } = ctx, M = MANIFEST.stallions; this.lit = [0, 0]; this.party = 0; this.primaryOn = false; this.carouselOn = false; this.halt = 0; this.haltT = 0; this.angle = 0;

    // Hanging yard signs, two chains each, moving in the wind
    const br = ctx.bridges.arena; this.swing = [];
    const link = new THREE.TorusGeometry(0.045, 0.012, 5, 10), chain = (b, x, y0, y1) => { for (let y = y0, i = 0; y > y1; y -= 0.07, i++) { const s = Soup.from(link); b.add('metal', s, trs(x, y, 0, i % 2 ? PI / 2 : 0), null); } };
    const hang = (z, x, text, bw, cap, top) => {
      const Y = br.y(z), post = this.part((b) => { for (const s of [-1, 1]) b.box('metal', s * (br.w / 2 + 0.06), -1.3, 0, 0.14, top + 1.4, 0.14, { c: 0.01 }); b.box('metal', 0, top, 0, br.w + 0.4, 0.16, 0.18, { c: 0.01 }); }, ctx.world.dynamics); post.applyMatrix4(br.m.clone().multiply(trs(0, Y, z)));
      const pivot = new THREE.Group(); pivot.applyMatrix4(br.m.clone().multiply(trs(x, Y + top, z))); ctx.world.dynamics.add(pivot);
      this.part((b) => { const drop = 0.62, H = cap * 2.1; for (const s of [-1, 1]) chain(b, s * bw * 0.38, 0, -drop); for (let i = 0; i < 3; i++) b.box('wood', 0, -drop - H + (i * H) / 3, 0, bw - (i === 1 ? 0 : 0.05), H / 3 - 0.012, 0.055, { c: 0.008, nc: true }); for (const s of [1, -1]) signs.text(b, text, 0, -drop - H / 2 - cap / 2, s * 0.031, cap, { ry: s > 0 ? 0 : PI, center: true, weight: 800, px: 72 }); }, pivot); this.swing.push({ g: pivot, base: pivot.quaternion.clone(), s: z });
    };
    for (const [i, yd] of [50, 40, 30, 20, 10].entries()) if (yd * YARD < br.L - 0.5) hang(yd * YARD, i % 2 ? 0.95 : -0.95, `${yd} YDS`, 1.7, 0.27, 3.9);
    hang(0.4, 0, 'TOUCHDOWN', 3.7, 0.42, 4.6);

    // Three main works on masts behind the stand
    this.primary = M.primary.items.map((it, i) => {
      const a = PI + (i - 1) * M.primary.spread, g = new THREE.Group(), H = M.primary.height, p = content.panel(it, H, { mat: 'metal' }); g.add(p); this.part((b) => { for (const s of [-1, 1]) b.box('metal', s * H * 0.24, -H / 2 - 24, -0.35, 0.34, 24 + H * 0.9, 0.3, { nc: true }); b.box('orange', 0, -H / 2 - 0.5, 0.05, H * 0.8, 0.12, 0.12, { nc: true }); }, g);
      g.position.set(Math.sin(a) * M.primary.radius, -14, Math.cos(a) * M.primary.radius); g.rotation.set(-0.0, a + PI, 0); g.rotation.order = 'YXZ'; g.rotation.x = 0.1; g.visible = false; this.group.add(g);
      ctx.interaction.add({ id: `stallions-main-${i}`, pos: V(), radius: 70, cone: 0.985, key: 'primary', sight: false, label: 'View artwork', enabled: () => this.primaryOn && !ctx.activities.current, action: () => this.inspect(p, it) });
      return { g, p, item: ctx.interaction.items.at(-1) };
    });
    // Orbiting posts
    this.posts = M.carousel.items.map((it, i) => {
      const p = content.panel(it, M.carousel.height); p.visible = false; this.group.add(p); const rec = { p, k: 0, i, item: null };
      rec.item = ctx.interaction.add({ id: `stallions-post-${i}`, pos: V(), radius: 44, cone: 0.984, key: 'primary', sight: false, label: 'View post', enabled: () => rec.k >= 1 && !ctx.activities.current, action: () => this.inspect(p, it) }); return rec;
    });

    // Ball, tee, aim arrow and the mark on the goal
    const leather = world.mats.wood.clone(); leather.onBeforeCompile = world.mats.wood.onBeforeCompile; leather.customProgramCacheKey = world.mats.wood.customProgramCacheKey; leather.color.setHex(0x8a4a26); leather.roughness = 0.7;
    this.ball = new THREE.Group(); const body = new THREE.Mesh(ballGeometry(), leather); body.castShadow = true; this.ball.add(body);
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0865, 0.006, 6, 28), world.mats.white); r.rotation.x = PI / 2; r.position.y = s * 0.105; r.scale.set(1, 1, 2.4); this.ball.add(r); }
    const lace = new THREE.Mesh(boxSoup(0.012, 0.11, 0.012, 0.002).toGeometry(), world.mats.white); lace.position.z = 0.114; this.ball.add(lace); for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(boxSoup(0.045, 0.008, 0.012, 0.002).toGeometry(), world.mats.white); m.position.set(0, -0.045 + i * 0.018, 0.115); this.ball.add(m); }
    this.ball.scale.setScalar(1.35); this.group.add(this.ball); this.part((b) => { b.cyl('orange', 0, 0, 0, 0.11, 0.05, 0.05, 20, { nc: true, c: 0.01 }); b.arc('white', 0, 0, 0, [[0.5, 0], [0.56, 0], [0.56, 0.008], [0.5, 0.008]], 0, PI * 2, 40, { nc: true }); }).position.copy(KICK.ball);
    this.arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }); const ag = prismSoup([[0.5, -0.1], [3.4, -0.1], [3.4, -0.34], [4.3, 0], [3.4, 0.34], [3.4, 0.1], [0.5, 0.1]], 0.02).toGeometry(); ag.rotateX(-PI / 2);
    this.arrow = new THREE.Mesh(ag, this.arrowMat); this.arrow.position.copy(KICK.ball).add(V(0, 0.03, 0)); this.arrow.visible = false; this.arrow.renderOrder = 6; this.group.add(this.arrow);
    this.mark = new THREE.Mesh(boxSoup(0.08, 6.8, 0.1).toGeometry(), this.arrowMat); this.mark.visible = false; this.mark.renderOrder = 6; this.group.add(this.mark);
    this.resetBall();
    ctx.interaction.add({ id: 'field-goal', pos: this.at(KICK.ball.x, 0.6, KICK.ball.z), radius: 4.2, key: 'use', label: 'Start field goal challenge', hint: () => (this.score ? `${this.score} points` : ''), enabled: () => !this.kick && !ctx.activities.current, action: () => this.startKick() });
    this.score = 0; this.confetti = this.makeConfetti(); this.applyLight();
  }
  label() { return this.primaryOn ? null : 'Awaken the stadium'; }
  get canUseStone() { return !this.primaryOn; }
  resetBall() { this.ball.position.copy(KICK.ball).add(V(0, 0.28, 0)); this.ball.rotation.set(0, PI / 2, -0.12); this.ball.visible = true; }

  /* ---------- the stone ---------- */
  useStone() {
    if (this.primaryOn) return; const { tl, audio } = this.ctx; this.primaryOn = true; this.state = 'running'; audio.fx('floodlight'); audio.play('monolith_activate', 0.6);
    tl.add(0.15, 0.7, (k) => { this.lit[0] = k; }, { id: 'arena' }); tl.call(1.15, () => audio.fx('floodlight'), 'arena'); tl.add(1.2, 0.7, (k) => { this.lit[1] = k; }, { id: 'arena' });
    this.primary.forEach(({ g }, i) => { g.visible = true; tl.add(1.8 + i * 0.7, 4.6, (k) => { g.position.y = lerp(-14, MANIFEST.stallions.primary.y, k); }, { id: 'arena' }); }); audio.fx('machine', { dur: 6, delay: 1.8 }); this.shadowsFor(9);
    tl.call(8.9, () => { this.state = 'done'; this.finish('stone'); this.startCarousel(); }, 'arena'); // about a second after the last work has settled
  }
  startCarousel() { if (this.carouselOn) return; this.carouselOn = true; this.posts.forEach((q) => { q.p.visible = true; this.ctx.tl.add(q.i * 0.55, 3.4, (k) => { q.k = k; }, { id: 'arena' }); }); }
  inspect(p, it) { this.haltT = 1; this.ctx.inspector.open(this.ctx.camera, { source: p, region: this.id, flat: true, fit: 1.45, hires: (q) => this.ctx.content.sharpen(q), onClose: () => { this.haltT = 0; } }); if (it.title) this.ctx.hud.notice(it.title); }

  /* ---------- the field goal ---------- */
  startKick() {
    const { player, activities, hud, audio } = this.ctx, stand = this.at(KICK.ball.x - 2.5, 0.12, KICK.ball.z + 0.55), goal = this.at(KICK.goalX, 5, KICK.z), yaw = Math.atan2(-(goal.x - stand.x), -(goal.z - stand.z));
    const from = { p: player.p.clone(), yaw: player.yaw, pitch: player.pitch }, turn = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw)); let t = 0; const S = (this.kick = { phase: 'walk', aim: 0, power: 0, flight: null, spin: 0, wait: 0 }); this.resetBall(); audio.fx('whistle');
    activities.begin({
      id: 'field-goal', region: this.id, locksMove: true,
      actions: () => [...(S.phase === 'aim' ? [{ key: 'primary', label: 'Set direction' }] : S.phase === 'power' ? [{ key: 'primary', label: 'Set kick power' }] : []), { key: 'cancel', label: 'Leave' }],
      input: (a) => {
        if (a !== 'primary' && a !== 'use') return;
        if (S.phase === 'aim' && t > 0.35) { S.phase = 'power'; t = 0; audio.fx('tick'); this.arrowMat.opacity = 0.55; activities.refresh(); }
        else if (S.phase === 'power' && t > 0.25) { S.phase = 'flight'; hud.gauge(null); this.arrow.visible = this.mark.visible = false; S.flight = new Flight(S.aim, S.power); audio.fx('kick'); activities.refresh(); }
      },
      update: (dt) => {
        t += dt;
        if (S.phase === 'walk') { if (this.ctx.input.mode === 'xr' && t < 0.8) { t = 0.8; hud.blink(); } /* no forced glide in a headset */ const k = easeInOut(clamp(t / 0.8, 0, 1)); player.p.lerpVectors(from.p, stand, k); player.v.set(0, 0, 0); player.eyeY = lerp(player.eyeY, player.p.y + 1.66, 0.3); player.yaw = from.yaw + turn * k; player.pitch = lerp(from.pitch, 0.10, k); if (t >= 0.8) { S.phase = 'aim'; t = 0; this.arrow.visible = this.mark.visible = true; this.arrowMat.opacity = 0.95; activities.refresh(); } }
        else if (S.phase === 'aim') { S.aim = KICK.swing * Math.sin(t * 1.55 - 1.2); this.drawAim(S.aim); }
        else if (S.phase === 'power') { const u = (t * 0.62) % 2; S.power = u < 1 ? u : 2 - u; const [a, b] = KICK.perfect; hud.gauge({ value: S.power, from: a, to: b, text: S.power < a ? 'Too soft' : S.power <= b ? 'Perfect' : S.power < 0.9 ? 'Strong' : 'Overkicked' }); }
        else if (S.phase === 'flight' && this.fly(dt)) { S.wait += dt; if (S.wait > 1.5) activities.end(S.flight.result === 'good' ? 'success' : 'failed'); }
      },
      // Leaving early never stops a ball that is already in the air; update() carries it on.
      finish: (r) => { this.arrow.visible = this.mark.visible = false; if (S.phase !== 'flight') { this.kick = null; this.resetBall(); } else if (r !== 'cancelled') this.kick = null, this.ctx.tl.call(r === 'success' ? 2.5 : 0.6, () => { if (!this.kick) this.resetBall(); }, 'arena'); else S.free = true; },
    });
  }
  drawAim(a) {
    this.arrow.rotation.y = -a; const z = Math.tan(a) * (KICK.goalX - KICK.ball.x); this.mark.position.set(KICK.goalX, KICK.bar + 3.6, KICK.z + clamp(z, -5.4, 5.4)); const inside = Math.abs(z) < KICK.half - 0.35, mid = Math.abs(z) < 0.9;
    this.arrowMat.color.setRGB(...(mid ? [0.35, 3.0, 0.7] : inside ? [2.4, 2.2, 0.5] : [3.0, 0.5, 0.2])); this.mark.scale.x = this.mark.scale.z = mid ? 2.4 : inside ? 1.5 : 1;
  }
  /** Advances the ball. Returns true once the result is known. */
  fly(dt) {
    const S = this.kick, f = S.flight, n = Math.max(1, Math.ceil(dt * 240)), before = f.result; for (let i = 0; i < n; i++) f.step(dt / n);
    this.ball.position.copy(f.p); S.spin += dt * (f.ground ? 7 : 19); this.ball.rotation.set(0, PI / 2, 0); this.ball.rotateX(S.spin);
    if (!before && f.result) { if (f.hit) this.ctx.audio.fx('post'); if (f.result === 'good') this.scored(); else { this.ctx.hud.big('MISSED', 'TRY AGAIN', 2600); this.ctx.audio.fx('crowdLow'); } } return !!f.result;
  }
  scored() {
    const { hud, audio, tl } = this.ctx; this.score += 3; hud.big('FIELD GOAL!', '+3 POINTS', 5200); audio.fx('crowd'); this.confetti.start(); tl.cancel('arena-party'); tl.add(0, 9, (_, k) => { this.party = Math.sin(k * PI) ** 0.5; }, { id: 'arena-party', done: () => { this.party = 0; } });
    if (!this.lit[0]) tl.add(0, 1.2, (k) => { this.lit[0] = Math.max(this.lit[0], k * 0.75); this.lit[1] = Math.max(this.lit[1], k * 0.75); }, { id: 'arena' });
    if (this.state !== 'running') this.state = 'done'; this.finish('field-goal'); this.startCarousel();
  }

  makeConfetti() {
    const n = 700, R = rng(33), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(0.17, 0.09); g.index = q.index; g.setAttribute('position', q.attributes.position); const s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uT: { value: 99 } },
      vertexShader: `attribute vec4 aS; uniform float uT; varying vec3 vC; varying float vL; mat2 r(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
        void main(){ float d = aS.w * 0.7, t = max(uT - d, 0.0), sd = aS.x < 0.5 ? -1.0 : 1.0; vec3 v = vec3((aS.y - 0.5) * 7.0 - 3.0, 13.0 + aS.z * 8.0, -sd * (3.0 + fract(aS.x * 7.0) * 6.0)); float e = (1.0 - exp(-t * 1.5)) / 1.5;
          vec3 c = vec3(0.0, 1.0, sd * 8.5) + v * e; c.y -= 1.25 * t + 1.6 * (t - e) ; c.x += sin(t * 2.0 + aS.z * 30.0) * 0.5; vec3 p = position; p.xy = r(t * (3.0 + aS.y * 5.0) + aS.x * 9.0) * p.xy; p.yz = r(t * (4.0 + aS.z * 6.0)) * p.yz; vL = 0.6 + 0.4 * abs(sin(t * 6.0 + aS.x * 20.0));
          float k = aS.w * 4.0; vC = k < 1.0 ? vec3(1.6,0.42,0.1) : k < 2.0 ? vec3(1.3) : k < 3.0 ? vec3(1.4,1.0,0.2) : vec3(0.15,0.5,0.22); p *= step(0.001, t) * smoothstep(9.4, 8.2, uT) * step(0.05, c.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(c + p, 1.0); }`,
      fragmentShader: 'varying vec3 vC; varying float vL; void main(){ gl_FragColor = vec4(vC * vL, 1.0); }' })); m.frustumCulled = false; m.visible = false; m.position.set(11, 0, KICK.z); m.name = 'Confetti'; this.group.add(m);
    return { m, start() { m.visible = true; m.material.uniforms.uT.value = 0; }, update(dt) { if (!m.visible) return; const u = m.material.uniforms.uT; u.value += dt; if (u.value > 9.5) m.visible = false; } };
  }

  applyLight(t = 0) {
    const P = this.parts, w = this.party; this.lit.forEach((k, i) => { const f = k * (1 + w * 0.45 * Math.sin(t * 5 + i * PI)); P.lamps[i].color.setRGB(0.05 + 9 * f, 0.05 + 8.4 * f, 0.05 + 7.2 * f); });
    const k = (this.lit[0] + this.lit[1]) / 2; P.led.color.setRGB(0.05 + 2.8 * k, 0.05 + 1.9 * k + w * 0.6, 0.05 + 0.9 * k); P.flood.power = 620 * k * (1 + w * 0.3 * Math.sin(t * 5)); this.ctx.world.mats.turf.color.setRGB(0.27 * (1 + 0.55 * k), 0.43 * (1 + 0.6 * k), 0.19 * (1 + 0.3 * k));
  }
  update(t, dt, near) {
    this.confetti.update(dt); if (this.kick?.free && this.fly(dt)) { this.kick.wait += dt; if (this.kick.wait > 1.5) { this.kick = null; this.resetBall(); } }
    if (!near && !this.carouselOn) return; this.applyLight(t);
    for (const s of this.swing) { s.g.quaternion.copy(s.base); s.g.rotateX(Math.sin(t * 1.1 + s.s) * 0.05 + Math.sin(t * 0.47 + s.s * 2) * 0.04); }
    const C = MANIFEST.stallions.carousel; this.halt += (this.haltT - this.halt) * (1 - Math.exp(-dt * 2.5)); this.angle += dt * C.speed * (1 - this.halt);
    if (this.carouselOn) for (const q of this.posts) { if (!q.p.visible && q.k < 1) continue; const a = PI + this.angle + (q.i / this.posts.length) * PI * 2, e = q.k, r = lerp(42, C.radius, e), a2 = PI + (a - PI) * smoothstep(0.35, 1, e); q.p.position.set(Math.sin(a2) * r, lerp(-8, C.y + Math.sin(t * 0.5 + q.i) * 0.18, smoothstep(0, 0.6, e)), Math.cos(a2) * r); q.p.rotation.y = a2 + PI; q.item.pos.copy(this.at(q.p.position.x, q.p.position.y, q.p.position.z)); }
    for (const q of this.primary) q.item.pos.copy(this.at(q.g.position.x, q.g.position.y, q.g.position.z));
  }
}
