// Phones and tablets. Left thumb moves, the right side looks, a short tap acts, two fingers zoom.
// The stick settles where the thumb lands, so nobody has to aim for it.
const $ = (s) => document.querySelector(s), R = 52;
export const isTouch = () => matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

export class TouchInput {
  /** freeLook(): true while something is open and the whole screen should look instead of move. */
  constructor(dom, { onTap, onPause, freeLook }) {
    this.move = null; this.looks = new Map(); this.x = this.z = 0; this.jump = false; this.pinch = 0; this.ui = $('#touch'); this.stick = $('#stick'); this.knob = $('#stick i'); dom.style.touchAction = 'none';
    const on = () => this.hub?.enabled, touch = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';
    dom.addEventListener('pointerdown', (e) => {
      if (!touch(e) || !on()) return; e.preventDefault(); this.use(); if (e.isPrimary) { this.release(); this.looks.clear(); } /* the first finger down: nothing else can still be touching */ try { dom.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      if (!this.move && !freeLook() && e.clientX < innerWidth * 0.42) { this.move = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), m: 0 }; this.place(e.clientX, e.clientY); } else this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), m: 0 }); this.pinch = 0;
    });
    dom.addEventListener('pointermove', (e) => {
      if (!touch(e)) return; if (this.move?.id === e.pointerId) { const dx = e.clientX - this.move.x, dy = e.clientY - this.move.y, l = Math.hypot(dx, dy), k = Math.min(1, l / R); this.move.m = Math.max(this.move.m, l); const dead = k < 0.14 ? 0 : k; this.x = l ? (dx / l) * dead : 0; this.z = l ? (-dy / l) * dead : 0; this.fast = l > R * 1.25; this.knob.style.transform = `translate(${l ? (dx / l) * k * R : 0}px, ${l ? (dy / l) * k * R : 0}px)`; return; }
      const f = this.looks.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.m += Math.abs(dx) + Math.abs(dy); if (!on()) return;
      if (this.looks.size === 2) { const [a, b] = [...this.looks.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (!this.pinch) this.pinch = d; if (d > this.pinch * 1.14) { this.hub.onZoom(1); this.pinch = d; } else if (d < this.pinch / 1.14) { this.hub.onZoom(-1); this.pinch = d; } return; }
      const s = this.hub.sens * 2.1; this.hub.onLook(dx * s, dy * s);
    });
    const up = (e) => {
      const tap = (f) => e.type === 'pointerup' && on() && f.m < 9 && performance.now() - f.t < 320; if (this.move?.id === e.pointerId) { const f = this.move; this.release(); if (tap(f)) onTap(e.clientX / innerWidth, e.clientY / innerHeight); return; }
      const f = this.looks.get(e.pointerId); if (!f) return; this.looks.delete(e.pointerId); this.pinch = 0; if (tap(f)) onTap(e.clientX / innerWidth, e.clientY / innerHeight);
    }; for (const k of ['pointerup', 'pointercancel']) addEventListener(k, up); dom.addEventListener('lostpointercapture', up); addEventListener('blur', () => this.clear());
    for (const k of ['gesturestart', 'dblclick']) document.addEventListener(k, (e) => e.preventDefault(), { passive: false }); this.freeLook = freeLook; // Safari would zoom the page
    $('#t-jump').addEventListener('pointerdown', (e) => { e.preventDefault(); if (on()) this.jump = true; }); $('#t-pause').addEventListener('click', () => { if (on()) onPause(); });
    $('#prompt').addEventListener('click', () => { if (on() && this.hub.mode === 'touch') this.hub.onAction('use'); });
  }
  use() { this.hub.mode = 'touch'; }
  place(x, y) { this.stick.style.cssText = x === null ? '' : `left:${x - 58}px;top:${y - 58}px;bottom:auto`; }
  release() { this.move = null; this.x = this.z = 0; this.fast = false; this.knob.style.transform = ''; this.place(null); }
  clear() { this.release(); this.looks.clear(); this.jump = false; }
  intent() { if (this.move && this.freeLook()) this.release(); const j = this.jump; this.jump = false; return { x: this.x, z: this.z, run: !!this.fast, jump: j }; }
}
