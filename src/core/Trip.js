// Remembers the visit: which rings are awake and where the visitor stood. If the graphics are lost, or the browser throws
// the page away, the journey goes on from there instead of starting again. Nothing leaves this browser.
import { store } from './Quality.js';

const KEEP = 6 * 3600e3, now = () => Date.now();
const read = (k) => { try { return JSON.parse(store.get(k, 'null')); } catch { return null; } };

/** The last visit if it is recent and worth continuing, else null. */
export function lastTrip() { const t = read('trip'); return t && now() - t.at < KEEP && Array.isArray(t.done) && Array.isArray(t.p) && t.p.every(Number.isFinite) && (t.done.length || t.moved) ? t : null; }
/** True once after a visit that ended without a goodbye: the page was thrown away while someone was walking. */
export function wasCut() { const a = +store.get('alive', 0); store.set('alive', null); return a > 0 && now() - a < 20 * 60e3; }
export const forget = () => { store.set('trip', null); store.set('alive', null); };

/** Counts lost graphics contexts of the last minutes, so a machine that cannot carry the world is not sent in circles. */
export function countLoss() { const l = (read('lost') ?? []).filter((t) => now() - t < 5 * 60e3); l.push(now()); store.set('lost', JSON.stringify(l)); return l.length; }

export class Trip {
  constructor({ progress, player, place }) { Object.assign(this, { progress, player, place }); this.t = 0; this.on = false; addEventListener('pagehide', () => this.sleep()); document.addEventListener('visibilitychange', () => (document.hidden ? this.sleep() : this.wake())); }
  save() {
    const { p, spawn, yaw } = this.player, out = this.place() === 'forest', q = out ? { x: 0, y: 0.2, z: 30 } : this.player.grounded ? p : this.player.safe.at(-1) ?? p;
    store.set('trip', JSON.stringify({ at: now(), done: [...this.progress.done], finale: this.progress.finale, forest: this.progress.forest, p: [q.x, q.y, q.z].map((v) => +v.toFixed(2)), yaw: +(out ? 0 : yaw).toFixed(3), moved: Math.hypot(p.x - spawn.x, p.z - spawn.z) > 6 }));
  }
  begin() { this.on = true; this.wake(); }
  wake() { if (this.on) store.set('alive', now()); }
  sleep() { if (this.on) this.save(); store.set('alive', null); }
  update(dt) { if ((this.t += dt) < 4) return; this.t = 0; this.save(); store.set('alive', now()); }
}
