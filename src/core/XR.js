// WebXR. The visitor's body is the same Player as on the desktop; the headset only adds a head and two hands to it.
// Left stick moves, right stick turns in steps, right stick forward aims a jump to a safe spot, trigger acts, grip leaves.
// Nothing here ever moves the head on its own.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), SNAP = Math.PI / 6;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Custom shaders write linear light, which the desktop post chain grades. In a headset three has to do it per material. */
export function gradeInShader(scene) {
  const seen = new Set(); scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.isShaderMaterial && !seen.has(m)) { seen.add(m); if (/tonemapping_fragment/.test(m.fragmentShader)) continue; const i = m.fragmentShader.lastIndexOf('}'); m.fragmentShader = `${m.fragmentShader.slice(0, i)}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`; m.needsUpdate = true; } });
}

export class XRInput {
  constructor({ renderer, scene, camera, rig, player, hud, activities, onPresent }) {
    Object.assign(this, { renderer, scene, camera, rig, player, hud, activities }); this.head = V(); this.ref = null; this.yaw = 0; this.told = null; this.was = {}; this.x = this.z = 0; this.run = this.jump = false; this.aim = null; this.hands = {}; this.mirror = V(); this.dark = 0;
    const xr = renderer.xr; xr.enabled = true; xr.setReferenceSpaceType('local-floor'); xr.setFramebufferScaleFactor(0.9);
    // A slim wedge in each hand; the right one carries the pointing line
    const wand = new THREE.MeshBasicMaterial({ color: 0x1b1d24, fog: false }), tip = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.36, 0.12), fog: false }), body = new THREE.CylinderGeometry(0.02, 0.006, 0.15, 3); body.rotateX(-Math.PI / 2);
    for (const i of [0, 1]) { const c = xr.getController(i), m = new THREE.Mesh(body, wand), line = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0022, 1.6, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.88), tip); m.frustumCulled = line.frustumCulled = false; line.visible = false; c.add(m, line); c.visible = false; c.userData.line = line; rig.add(c); c.addEventListener('connected', (e) => { this.hands[e.data.handedness] = c; }); c.addEventListener('disconnected', () => { for (const k of Object.keys(this.hands)) if (this.hands[k] === c) delete this.hands[k]; }); }
    this.arc = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 6, 4), tip, 30); this.arc.frustumCulled = false; this.arc.visible = false; const ring = new THREE.RingGeometry(0.28, 0.36, 36); ring.rotateX(-Math.PI / 2); this.spot = new THREE.Mesh(ring, tip); this.spot.visible = false; scene.add(this.arc, this.spot);
    this.panel = new Panel(scene); this.shade = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshBasicMaterial({ color: 0x0d0f14, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, fog: false, toneMapped: false })); this.shade.renderOrder = 999; this.shade.visible = false; camera.add(this.shade);
    xr.addEventListener('sessionstart', () => { this.on = true; this.hub.mode = 'xr'; hud.setMode('xr'); this.ref = null; this.yaw = player.yaw; this.told = null; gradeInShader(scene); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.outputColorSpace = THREE.SRGBColorSpace; onPresent(true); });
    xr.addEventListener('sessionend', () => { this.on = false; this.panel.hide(); this.arc.visible = this.spot.visible = this.shade.visible = false; for (const c of Object.values(this.hands)) c.visible = false; this.hub.mode = 'desktop'; hud.setMode('desktop'); renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); player.pitch = 0; onPresent(false); });
  }
  static async supported() { try { return !!(await navigator.xr?.isSessionSupported('immersive-vr')); } catch { return false; } }
  async enter() { const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); await this.renderer.xr.setSession(s); return s; }
  intent() { const o = { x: this.x, z: this.z, run: this.run, jump: this.jump }; this.jump = false; return this.on ? o : { x: 0, z: 0, run: false, jump: false }; }
  clear() { this.x = this.z = 0; this.jump = this.run = false; }

  /** sources: XRInputSource-like list. Turns buttons and sticks into the actions every device shares. */
  poll(sources, dt) {
    const edge = (k, v) => { const e = v && !this.was[k]; this.was[k] = v; return e; }, act = (a) => { this.hub.mode = 'xr'; this.hub.onAction(a); };
    for (const s of sources) {
      const g = s.gamepad; if (!g) continue; const h = s.handedness, ax = g.axes.length >= 4 ? g.axes[2] : g.axes[0] ?? 0, ay = g.axes.length >= 4 ? g.axes[3] : g.axes[1] ?? 0, b = (i) => !!g.buttons[i]?.pressed, dead = (v) => (Math.abs(v) < 0.16 ? 0 : v);
      if (edge(`${h}t`, b(0))) act(this.focused?.() ? 'use' : 'primary'); if (edge(`${h}g`, b(1))) act(this.activities.current ? 'cancel' : 'use');
      if (h === 'left') { this.x = dead(ax); this.z = -dead(ay); this.run = b(3); if (this.activities.current?.zoom && Math.abs(ay) > 0.6) { if (edge('zoom', true)) this.hub.onZoom(-Math.sign(ay)); } else this.was.zoom = false; if (edge('y', b(5))) act('toggle'); if (edge('x', b(4))) act('reset'); }
      else {
        if (edge('a', b(4))) this.jump = true; if (edge('b', b(5))) act('secondary'); const busy = this.activities.current, side = Math.abs(ax) > 0.65;
        if (busy) { if (edge('turn', side)) act(ax > 0 ? 'next' : 'prev'); if (busy.look && Math.hypot(ax, ay) > 0.16) busy.look(dead(ax) * dt * 1.7, dead(ay) * dt * 1.7); this.aim = null; }
        else { if (edge('turn', side)) this.yaw -= Math.sign(ax) * SNAP; if (ay < -0.7 && !side) this.aim = this.sweep(h); else if (this.aim) { if (Math.abs(ay) < 0.4) { const to = this.aim.to; this.aim = null; if (to) { this.hud.blink(); this.player.teleport(to); } } else this.aim = this.sweep(h); } }
      }
    }
  }
  /** Follows a thrown curve until it meets ground one can stand on. Walls, rails and rims refuse it. */
  sweep(hand) {
    const c = this.hands[hand] ?? this.camera, p = c.getWorldPosition(V()), d = V(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())), v = d.multiplyScalar(8.5), pts = [p.clone()], col = this.player.col; let to = null;
    for (let i = 0; i < 29; i++) { const q = p.clone().addScaledVector(v, 0.06), s = q.clone().sub(p), l = s.length(), hit = col.ray(p, s.divideScalar(l), l); v.y -= 9.8 * 0.06; if (hit !== null) { p.addScaledVector(s, hit); pts.push(p.clone()); const g = col.ground(p.x, p.y + 0.25, p.z, 0.6); if (g && g.ny > 0.8) { const t = V(p.x, g.y + 0.03, p.z), f = t.clone(); col.resolve(f, 0.34, 1.78); if (Math.hypot(f.x - t.x, f.z - t.z) < 0.35 && Math.abs(f.y - t.y) < 0.3) to = f; } break; } p.copy(q); pts.push(p.clone()); }
    return { pts, to };
  }

  /** Before the player moves: the head's own steps become the body's, and movement follows the gaze. */
  before(dt, sources = this.renderer.xr.getSession()?.inputSources ?? []) {
    const { player, camera } = this; if (this.told !== null && player.yaw !== this.told) this.yaw = player.yaw - this.headYaw(); // something turned or moved the player: follow it
    this.poll(sources, dt); const h = this.head.copy(camera.position); if (!this.ref) this.ref = h.clone(); const dx = h.x - this.ref.x, dz = h.z - this.ref.z; this.ref.copy(h);
    if (Math.hypot(dx, dz) < 0.5) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); player.p.x += dx * c + dz * s; player.p.z += -dx * s + dz * c; player.col.resolve(player.p, 0.34, 1.78); } this.told = player.yaw = wrap(this.yaw + this.headYaw());
  }
  headYaw() { const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ'); return e.y; }
  /** After the player moved: put the play space so that the head stands over the body. */
  after(dt, time) {
    const { rig, player, ref } = this, s = Math.sin(this.yaw), c = Math.cos(this.yaw), y = player.eyeY - 1.66; rig.rotation.y = this.yaw; rig.position.set(player.p.x - (ref.x * c + ref.z * s), y, player.p.z - (-ref.x * s + ref.z * c)); rig.updateMatrixWorld(true);
    const a = this.aim, m = new THREE.Matrix4(); this.arc.visible = !!a; this.spot.visible = !!a?.to; if (a) { for (let i = 0; i < 30; i++) { const p = a.pts[Math.min(i, a.pts.length - 1)]; m.makeScale(1, 1, 1).setPosition(p); this.arc.setMatrixAt(i, m); } this.arc.instanceMatrix.needsUpdate = true; if (a.to) this.spot.position.copy(a.to).add(V(0, 0.03, 0)); }
    for (const [k, h] of Object.entries(this.hands)) h.userData.line.visible = k !== 'left';
    const f = this.hud.el.fade.classList, on = f.contains('on'), slow = f.contains('slow'); this.dark += Math.sign((on ? 1 : 0) - this.dark) * Math.min(Math.abs((on ? 1 : 0) - this.dark), dt / (slow ? 0.9 : 0.12)); this.shade.visible = this.dark > 0.01; this.shade.material.opacity = this.dark; if (on) this.shade.material.color.set(f.contains('light') ? 0xe9dcc4 : 0x0d0f14);
    this.panel.update(this.hud.state, this.camera, dt);
  }
  /** What the visitor points with: the hand if there is one, otherwise the gaze. */
  pointer() { const c = this.hands.right ?? this.hands.left; if (!c) return this.camera; return { getWorldPosition: (v) => c.getWorldPosition(v), getWorldDirection: (v) => v.set(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())) }; }
}

/** Prompts, notices and controls on one quiet board that trails behind the gaze. */
export class Panel {
  constructor(scene) {
    const c = (this.c = document.createElement('canvas')); c.width = 1024; c.height = 512; this.x = c.getContext('2d'); this.t = new THREE.CanvasTexture(c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4;
    this.m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.625), new THREE.MeshBasicMaterial({ map: this.t, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); this.m.renderOrder = 998; this.m.visible = false; this.m.name = 'XR_panel'; scene.add(this.m); this.key = '';
  }
  hide() { this.m.visible = false; this.at = null; }
  update(s, camera, dt) {
    const rows = []; if (s.big) s.big.split('\n').forEach((t, i) => t && rows.push([t, i ? 34 : 50, 700])); if (s.gauge) rows.push([`${s.gauge.text ?? 'Power'}`, 30, 400], ['gauge', s.gauge]); if (s.prompt?.label) rows.push([s.prompt.label, 44, 700, s.prompt.key]); if (s.prompt?.hint) rows.push([s.prompt.hint, 30, 400]); if (s.notice) rows.push([s.notice, 34, 400]); if (s.actions) for (const a of s.actions.slice(0, 4)) rows.push([a.label, 28, 400, a.key]);
    const key = JSON.stringify(rows.map((r) => (r[0] === 'gauge' ? [Math.round(r[1].value * 60)] : r))); if (key !== this.key) { this.key = key; this.paint(rows); } this.m.visible = rows.length > 0; if (!rows.length) { this.at = null; return; }
    const p = camera.getWorldPosition(V()), d = camera.getWorldDirection(V()); d.y = 0; if (d.lengthSq() < 1e-4) return; d.normalize(); const want = p.clone().addScaledVector(d, 1.55).add(V(0, -0.42, 0)); if (!this.at || this.at.distanceTo(want) > 2.5) this.at = want; else if (this.at.distanceTo(want) > 0.3 || this.far) { this.at.lerp(want, 1 - Math.exp(-dt * 3.5)); this.far = this.at.distanceTo(want) > 0.05; } this.m.position.copy(this.at); this.m.lookAt(p.x, p.y - 0.1, p.z);
  }
  paint(rows) {
    const { x, c } = this; x.clearRect(0, 0, 1024, 512); const face = '"Helvetica Neue", Helvetica, Arial, sans-serif'; x.textBaseline = 'middle'; const fit = rows.map((r) => (r[0] === 'gauge' ? [r] : wrapText(x, r, face))).flat(), h = fit.reduce((q, r) => q + (r[0] === 'gauge' ? 56 : r[1] * 1.5), 0), pad = 26; let y = Math.max(0, (512 - h) / 2); x.fillStyle = 'rgba(12,14,20,0.72)'; x.fillRect(0, Math.max(0, y - pad), 1024, Math.min(512, h + pad * 2));
    for (const r of fit) {
      if (r[0] === 'gauge') { const g = r[1]; y += 18; x.fillStyle = '#6b6f7a'; x.fillRect(212, y, 600, 18); x.fillStyle = '#3f9e4a'; x.fillRect(212 + g.from * 600, y, (g.to - g.from) * 600, 18); x.fillStyle = '#f3f0ea'; x.fillRect(209 + g.value * 600, y - 9, 7, 36); y += 38; continue; }
      const [t, size, w, k] = r, lh = size * 1.5; x.font = `${w} ${size}px ${face}`; const tw = x.measureText(t).width; x.font = `700 ${size * 0.72}px ${face}`; const kw = k ? x.measureText(k).width + 26 : 0, x0 = (1024 - tw - (k ? kw + 18 : 0)) / 2; if (k) { x.fillStyle = '#f3f0ea'; x.fillRect(x0, y + lh / 2 - size * 0.6, kw, size * 1.2); x.fillStyle = '#14161c'; x.fillText(k, x0 + 13, y + lh / 2 + 1); } x.fillStyle = '#f3f0ea'; x.font = `${w} ${size}px ${face}`; x.fillText(t, x0 + (k ? kw + 18 : 0), y + lh / 2); y += lh;
    } this.t.needsUpdate = true;
  }
}
function wrapText(x, [t, size, w, k], face) { x.font = `${w} ${size}px ${face}`; const out = []; let line = ''; for (const q of t.split(' ')) { const n = line ? `${line} ${q}` : q; if (x.measureText(n).width > (k ? 760 : 940) && line) { out.push([line, size, w, out.length ? undefined : k]); line = q; } else line = n; } out.push([line, size, w, out.length ? undefined : k]); return out; }
