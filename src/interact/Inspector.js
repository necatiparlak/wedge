// Object inspection. Brings a copy of a thing in front of the visitor; the original hides until it is put back.
import * as THREE from 'three';
import { clamp, easeInOut } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _a = V(), _y = V();

export class Inspector {
  constructor({ scene, activities, col, audio, focus }) { Object.assign(this, { scene, activities, col, audio, focus }); this.closing = []; }
  /**
   * o: { source: Object3D, region, flat?: bool, face?: bool (square to the eye), yaw?: number, fit?: metres, actions?: [], input?, update?, onClose?, hires?: (copy) => release, make?: () => Object3D, dispose? }
   * Flat objects pan when enlarged, solid ones turn.
   */
  open(camera, o) {
    if (this.activities.current || this.closing.some((c) => c.src === o.source)) return false;
    const src = o.source; src.updateWorldMatrix(true, true);
    const obj = o.make ? o.make() : src.clone(), box = new THREE.Box3(), inv = src.matrixWorld.clone().invert();
    const measure = o.make ? obj : src; if (o.make) { obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.scale.setScalar(1); obj.updateMatrixWorld(true); inv.identity(); }
    measure.traverse((m) => { if (m.isMesh && m.visible && !m.userData.noFit) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv)); } });
    const size = o.size?.clone() ?? box.getSize(V()), mid = o.size ? V() : box.getCenter(V()), eye = camera.getWorldPosition(V()), dir = camera.getWorldDirection(V());
    dir.y = clamp(dir.y, o.flat || o.face ? -0.9 : -0.6, o.flat || o.face ? 0.95 : 0.7); dir.normalize();
    const free = this.col.ray(eye, dir, 2.2) ?? 2.2, dist = clamp(free * 0.72, 0.55, 1.35) * (this.xr?.() ? 1 : 0.5), fit = ((o.fit ?? 1.25) * dist * Math.min(1, camera.aspect * (o.flat ? 0.85 : 1))) / 1.35;
    const from = { p: V(), q: new THREE.Quaternion(), s: V() }; src.matrixWorld.decompose(from.p, from.q, from.s);
    const tall = (o.flat || o.face) && camera.aspect < 0.9 && !this.xr?.(), viewH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // on an upright phone, prints use the width of the screen
    const base = tall ? Math.min((0.92 * viewH * camera.aspect) / size.x, (0.62 * viewH) / size.y) : fit / Math.max(size.x * 0.62, size.y, size.z * 0.62), face = new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-dir.x, -dir.z) + (o.yaw ?? 0)); if (o.flat || o.face) face.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.asin(clamp(dir.y, -1, 1)))); // pages and prints face the eye even when it looks up
    obj.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; } }); obj.matrixAutoUpdate = true; obj.visible = true; this.scene.add(obj);
    const exact = (o.flat || o.face) && !this.xr?.(), plain = []; // prints are shown unlit and ungraded, exactly as designed
    if (exact) obj.traverse((m) => { const w = m.material; if (m.isMesh && w?.isMeshStandardMaterial && w.map && /^art_/.test(w.name)) { const q = new THREE.MeshBasicMaterial({ name: w.name, map: w.map, side: w.side, fog: false }); q.userData.hi = w.userData.hi; m.material = q; plain.push(q); } });
    const release = (o.hires ?? this.hires)?.(obj), st = { yaw: 0, pitch: 0, z: 1, tz: 1, vy: 0, vp: 0, px: 0, py: 0, k: 0 }, at = eye.clone().addScaledVector(dir, dist);
    const right = V(-dir.z, 0, dir.x).normalize(), up = V().crossVectors(right, dir).normalize();
    src.visible = false; this.focus(1, exact ? 1 : 0); this.audio?.play('stone_note_6_A4', 0.12, false, 1.6);
    const place = (k) => {
      const e = easeInOut(k); src.matrixWorld.decompose(from.p, from.q, from.s);
      _q.setFromAxisAngle(right, st.pitch).multiply(_r.setFromAxisAngle(UP, st.yaw)).multiply(face);
      obj.quaternion.slerpQuaternions(from.q, _q, e); obj.scale.copy(from.s).lerp(_y.setScalar(base * st.z * (tall && o.single?.() ? Math.min(1.95, (0.66 * viewH) / (size.y * base)) : 1)), e);
      _a.copy(mid).multiply(obj.scale).applyQuaternion(obj.quaternion); _y.copy(at).addScaledVector(right, st.px).addScaledVector(up, st.py).sub(_a); obj.position.lerpVectors(from.p, _y, e);
    };
    place(0);
    return this.activities.begin({
      id: 'inspect', region: o.region, locksMove: true, obj, st,
      actions: () => [...(o.actions ?? []), { key: 'look', label: o.flat ? 'Pan' : 'Rotate' }, { key: 'zoom', label: 'Zoom' }, { key: 'cancel', label: 'Exit inspection' }],
      look: (dx, dy) => { if (o.flat) { const m = Math.max(0, st.z - 0.9) * fit * 0.6; st.px = clamp(st.px - dx * 0.5, -m, m); st.py = clamp(st.py + dy * 0.5, -m, m); st.yaw = clamp(st.yaw - dx * 0.12, -0.35, 0.35); } else { st.vy += dx * 7; st.vp += dy * 5; } },
      zoom: (d) => { st.tz = clamp(st.tz * (d > 0 ? 1.18 : 1 / 1.18), 0.7, 3.2); },
      input: (a) => o.input?.(a, obj, st),
      update: (dt) => {
        st.k = Math.min(1, st.k + dt / 0.55); st.z += (st.tz - st.z) * (1 - Math.exp(-dt * 9)); if (!o.flat) st.yaw += st.vy * dt; st.pitch = clamp(st.pitch + st.vp * dt, -1.5, 1.5); const f = Math.exp(-dt * 7); st.vy *= f; st.vp *= f;
        if (o.flat) st.yaw *= Math.exp(-dt * 1.5); o.update?.(dt, obj, st); place(st.k);
      },
      finish: (result) => { this.focus(0); st.yaw = Math.atan2(Math.sin(st.yaw), Math.cos(st.yaw)); o.onClose?.(result, obj); this.closing.push({ obj, src, place, k: st.k, st, dispose: (q) => { release?.(); o.dispose?.(q); for (const p of plain) p.dispose(); } }); },
    });
  }
  /** Returns objects to where they came from. The source may have moved in the meantime, so follow it. */
  update(dt) {
    if (!this.closing.length) return;
    this.closing = this.closing.filter((c) => { c.k = Math.max(0, c.k - dt / 0.4); const f = Math.exp(-dt * 8); c.st.yaw *= f; c.st.pitch *= f; c.st.px *= f; c.st.py *= f; c.src.updateWorldMatrix(true, false); c.place(c.k); if (c.k > 0) return true; this.scene.remove(c.obj); c.src.visible = true; c.dispose?.(c.obj); return false; });
  }
}
