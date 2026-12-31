// First-person controller. Knows nothing about keyboards: it is fed an intent, so a WebXR rig can drive it later.
import * as THREE from 'three';
import { clamp, lerp } from '../world/noise.js';

const R = 0.34, HEIGHT = 1.78, EYE = 1.66, WALK = 4.6, RUN = 8.6, GRAVITY = 19, JUMP = 6.7, STEP = 0.56;

export class Player {
  constructor(col, spawn, yaw) {
    this.col = col; this.spawn = spawn.clone(); this.spawnYaw = yaw; this.p = spawn.clone(); this.v = new THREE.Vector3();
    this.yaw = yaw; this.pitch = 0; this.grounded = false; this.coyote = 0; this.jumpBuffer = 0; this.eyeY = spawn.y + EYE; this.bob = 0; this.stride = 0;
    this.safe = [spawn.clone()]; this.safeT = 0; this.stuck = 0; this.air = 0; this.floorLimit = -60; this.n = new THREE.Vector3(0, 1, 0);
    this.onStep = null; this.onLand = null; this.onRespawn = null;
  }
  look(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.55, 1.55); }
  teleport(p, yaw = null) { this.p.copy(p); this.v.set(0, 0, 0); this.eyeY = p.y + EYE; if (yaw !== null) { this.yaw = yaw; this.pitch = 0; } this.stuck = 0; this.air = 0; }
  respawn(toStart = false) {
    if (toStart) { this.safe = [this.spawn.clone()]; this.teleport(this.spawn, this.spawnYaw); } else this.teleport(this.safe[0]);
    this.onRespawn?.(toStart);
  }

  /** intent: { x: strafe, z: forward, run, jump } with x and z in [-1, 1] */
  update(dt, intent) {
    dt = Math.min(dt, 0.1); if (intent.jump) this.jumpBuffer = 0.14;
    const speed = intent.run ? RUN : WALK, s = Math.sin(this.yaw), c = Math.cos(this.yaw), len = Math.max(1, Math.hypot(intent.x, intent.z));
    const wx = ((-s * intent.z + c * intent.x) / len) * speed, wz = ((-c * intent.z - s * intent.x) / len) * speed;
    const steps = Math.max(1, Math.ceil(dt * 120)), h = dt / steps, was = this.grounded, from = this.p.clone();
    for (let i = 0; i < steps; i++) this.step(h, wx, wz);
    if (!was && this.grounded && this.air > 0.35) this.onLand?.(this.air);
    this.air = this.grounded ? 0 : this.air + dt;

    // Safe ground memory and recovery
    this.safeT += dt;
    if (this.grounded && this.n.y > 0.85 && this.safeT > 0.7) { this.safeT = 0; this.safe.push(this.p.clone()); if (this.safe.length > 4) this.safe.shift(); }
    const wants = Math.abs(intent.x) + Math.abs(intent.z) > 0.1, trapped = !this.grounded && wants && Math.abs(this.p.y - from.y) < 0.002 && from.distanceTo(this.p) < 0.002;
    this.stuck = trapped ? this.stuck + dt : 0;
    if (this.p.y < this.floorLimit || !Number.isFinite(this.p.x + this.p.y + this.p.z) || this.stuck > 1.2 || this.air > 9) this.respawn();

    // Camera: smooth over steps, small stride motion
    const target = this.p.y + EYE; this.eyeY = Math.abs(target - this.eyeY) > 1.2 ? target : this.grounded ? lerp(this.eyeY, target, 1 - Math.exp(-dt * 16)) : lerp(this.eyeY, target, 1 - Math.exp(-dt * 40));
    const hs = Math.hypot(this.p.x - from.x, this.p.z - from.z) / Math.max(dt, 1e-4); this.speed = hs;
    if (this.grounded && hs > 0.6) { this.stride += hs * dt; const len2 = intent.run ? 2.7 : 1.75; if (this.stride > len2) { this.stride -= len2; this.onStep?.(intent.run); } this.phase = (this.stride / len2) * Math.PI * 2; }
    this.bob = lerp(this.bob, this.grounded && hs > 0.6 ? 1 : 0, 1 - Math.exp(-dt * 8));
  }

  step(h, wx, wz) {
    const { p, v, col } = this, k = 1 - Math.exp(-h * (this.grounded ? 13 : 2.6)); v.x += (wx - v.x) * k; v.z += (wz - v.z) * k;
    this.coyote = this.grounded ? 0.1 : this.coyote - h; this.jumpBuffer -= h; let jumped = false;
    if (this.jumpBuffer > 0 && this.coyote > 0) { v.y = JUMP; this.jumpBuffer = 0; this.coyote = 0; this.grounded = false; jumped = true; }
    const was = this.grounded, ox = p.x, oy = p.y, oz = p.z;
    if (was) v.y = 0; else v.y = Math.max(v.y - GRAVITY * h, -45);
    p.x += v.x * h; p.z += v.z * h;
    p.y += was ? (-(this.n.x * v.x + this.n.z * v.z) / Math.max(this.n.y, 0.6)) * h - 0.004 : v.y * h;
    let c = col.resolve(p, R, HEIGHT); let grounded = c.grounded, nx = c.nx, ny = c.ny, nz = c.nz; if (c.ceiling && v.y > 0) v.y = 0;
    // Step up onto low edges
    const want = Math.hypot(v.x, v.z) * h, got = Math.hypot(p.x - ox, p.z - oz);
    if ((was || grounded) && !jumped && want > 1e-4 && got < want * 0.7) {
      const q = this.q ??= new THREE.Vector3(), ux = v.x / (want / h), uz = v.z / (want / h), g = col.ground(ox + ux * (R + 0.08), oy + STEP, oz + uz * (R + 0.08), STEP);
      if (g && g.ny > 0.7 && g.y > oy + 0.02) {
        q.set(ox + ux * Math.max(want, 0.03), g.y + 0.01, oz + uz * Math.max(want, 0.03)); col.resolve(q, R, HEIGHT);
        if ((q.x - ox) * ux + (q.z - oz) * uz > want * 0.8 && q.y >= oy && q.y < oy + STEP + 0.1) { p.copy(q); grounded = true; nx = 0; ny = 1; nz = 0; this.stepT = 0.14; }
      }
    }
    // Just stepped up: hold the height until the body is over the edge
    this.stepT = (this.stepT ?? 0) - h; if (jumped) this.stepT = 0;
    if (!grounded && this.stepT > 0) { grounded = true; nx = 0; ny = 1; nz = 0; }
    // Stay glued to descending ramps and stairs
    if (was && !grounded && !jumped) { const g = col.ground(p.x, p.y + 0.3, p.z, 0.3 + 0.45); if (g && g.ny > 0.62) { p.y = g.y + (R / g.ny - R); grounded = true; nx = this.n.x; ny = this.n.y; nz = this.n.z; } }
    if (grounded && v.y <= 0) { this.n.set(nx, ny, nz); v.y = 0; this.grounded = true; } else if (v.y > 0 || !grounded) this.grounded = false;
    // Lose speed into walls
    if (h > 0) { const ax = (p.x - ox) / h, az = (p.z - oz) / h; if (Math.hypot(ax, az) < Math.hypot(v.x, v.z) * 0.95) { v.x = lerp(v.x, ax, 0.5); v.z = lerp(v.z, az, 0.5); } }
  }

  applyTo(cam, motion = 1) {
    const b = this.bob * motion, ph = this.phase ?? 0; cam.position.set(this.p.x + Math.cos(this.yaw) * Math.sin(ph * 0.5) * 0.022 * b, this.eyeY - Math.abs(Math.sin(ph * 0.5)) * 0.035 * b, this.p.z - Math.sin(this.yaw) * Math.sin(ph * 0.5) * 0.022 * b);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
