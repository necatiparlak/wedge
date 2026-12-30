// Input abstraction. Every device turns into the same two things:
//   intent  { x, z, run, jump }, polled once per frame, and
//   actions 'use' | 'primary' | 'secondary' | 'cancel' | 'toggle' | 'next' | 'prev' | 'reset'
// so the game logic never asks which device is in use.
const NONE = { x: 0, z: 0, run: false, jump: false }, clamp1 = (v) => Math.max(-1, Math.min(1, v));

export class InputHub {
  constructor({ onLook, onZoom, onAction }) { this.onLook = onLook; this.onZoom = onZoom; this.onAction = onAction; this.sources = []; this.enabled = false; this.sens = 0.0021; this.mode = 'desktop'; }
  add(source) { source.hub = this; this.sources.push(source); return source; }
  clear() { for (const s of this.sources) s.clear?.(); }
  intent() {
    const o = { ...NONE };
    for (const s of this.sources) { const i = s.intent(); o.x += i.x; o.z += i.z; o.run ||= i.run; o.jump ||= i.jump; }
    if (!this.enabled) return NONE;
    o.x = clamp1(o.x); o.z = clamp1(o.z); return o;
  }
}

/** Keyboard and mouse. Uses pointer lock and falls back to drag-to-look where the browser refuses it. */
export class DesktopInput {
  constructor(dom, { onLockChange }) {
    this.dom = dom; this.keys = new Set(); this.jump = false; this.locked = false; this.dragMode = false; this.everLocked = false;
    const on = () => this.hub?.enabled, act = (a) => { this.hub.mode = 'desktop'; this.hub.onAction(a); };
    const KEY = { KeyE: 'use', KeyR: 'reset', KeyV: 'toggle', Escape: 'cancel', KeyD: 'next', ArrowRight: 'next', KeyA: 'prev', ArrowLeft: 'prev' };
    addEventListener('keydown', (e) => {
      if (!on() || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(Space|Arrow)/.test(e.code)) e.preventDefault();
      if (e.repeat) return; this.keys.add(e.code); if (e.code === 'Space') this.jump = true;
      if (KEY[e.code] && !(e.code === 'Escape' && this.locked)) act(KEY[e.code]); // a locked pointer reports Esc through pointerlockchange
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
    let drag = null;
    dom.addEventListener('mousedown', (e) => {
      if (!on() || this.hub.mode === 'touch') return; if (e.button === 2) { act('secondary'); return; } if (e.button !== 0) return;
      if (this.locked) { act('primary'); return; } drag = { m: 0 }; if (!this.dragMode) this.lock();
    });
    addEventListener('mouseup', (e) => { if (e.button !== 0) return; if (drag && on() && drag.m < 5) act('primary'); drag = null; });
    addEventListener('mousemove', (e) => {
      if (!on() || this.hub.mode === 'touch') return; let dx = e.movementX, dy = e.movementY;
      if (this.locked) { if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; } // some browsers report a jump right after locking
      else { if (!drag) return; drag.m += Math.abs(dx) + Math.abs(dy); dx = -dx; dy = -dy; }
      this.hub.onLook(dx * this.hub.sens, dy * this.hub.sens);
    });
    dom.addEventListener('wheel', (e) => { if (!on()) return; e.preventDefault(); this.hub.onZoom(-Math.sign(e.deltaY)); }, { passive: false });
    // The right button belongs to the game only while playing, and only on the world itself.
    dom.addEventListener('contextmenu', (e) => { if (on()) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === dom; if (this.locked) { this.everLocked = true; drag = null; } onLockChange(this.locked); });
  }
  async lock() {
    try { await this.dom.requestPointerLock({ unadjustedMovement: true }); } catch { try { await this.dom.requestPointerLock(); } catch { if (!this.everLocked) this.dragMode = true; } }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.keys.clear(); this.jump = false; }
  intent() {
    const k = (...c) => (c.some((x) => this.keys.has(x)) ? 1 : 0), j = this.jump; this.jump = false;
    return { x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), z: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), run: !!k('ShiftLeft', 'ShiftRight'), jump: j };
  }
}
