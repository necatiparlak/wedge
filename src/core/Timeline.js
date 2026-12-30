// Sequenced animation in game time. It stops with the pause menu and never overlaps itself.
import { easeInOut } from '../world/noise.js';

export class Timeline {
  constructor() { this.list = []; }
  /** Calls fn(k) with k from 0 to 1 over `dur` seconds after `delay`. `id` groups entries for has() and cancel(). */
  add(delay, dur, fn, { id = '', ease = easeInOut, done } = {}) { this.list.push({ t: -delay, dur: Math.max(dur, 1e-4), fn, id, ease, done }); return this; }
  call(delay, fn, id = '') { return this.add(delay, 0, () => {}, { id, done: fn }); }
  has(id) { return this.list.some((e) => e.id === id); }
  cancel(id) { this.list = this.list.filter((e) => e.id !== id); }
  update(dt) {
    if (!this.list.length) return; const now = this.list; this.list = []; const keep = [];
    for (const e of now) { e.t += dt; if (e.t < 0) { keep.push(e); continue; } const k = Math.min(1, e.t / e.dur); e.fn(e.ease ? e.ease(k) : k, k); if (k < 1) keep.push(e); else e.done?.(); }
    this.list = keep.concat(this.list);
  }
}
