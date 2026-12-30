// Registry of things the visitor can act on. Picks one target by distance, gaze and line of sight.
import * as THREE from 'three';

const _d = new THREE.Vector3(), _f = new THREE.Vector3(), _e = new THREE.Vector3();

export class Interaction {
  constructor(col) { this.items = []; this.focus = null; this.col = col; this.frame = 0; }
  /** item: { id, pos, radius, key: 'use' | 'primary', label: string | fn, hint?: string | fn, enabled?: fn, action, cone?, sight?: false } */
  add(item) { this.items.push(item); return item; }
  remove(id) { this.items = this.items.filter((i) => i.id !== id); }
  update(camera) {
    camera.getWorldDirection(_f); camera.getWorldPosition(_e); let best = null, score = Infinity; this.frame++;
    for (const it of this.items) {
      if (it.enabled && !it.enabled()) continue; _d.subVectors(it.pos, _e); const dist = _d.length(), r = it.radius ?? 3.4; if (dist > r) continue;
      // Small targets (cone above 0.95) are chosen by gaze alone.
      const dot = _d.dot(_f) / (dist || 1); if (dot < (it.cone ?? 0.62)) continue; const s = (it.cone ?? 0) > 0.95 ? dist * 0.002 + (1 - dot) * 60 : dist * 0.4 + (1 - dot) * 6;
      if (s < score) { score = s; best = it; }
    }
    if (best && best.sight !== false) { // behind a wall means not available
      if (best !== this.last || this.frame % 12 === 0) { _d.subVectors(best.pos, _e); const l = _d.length(); best.blocked = l > 1.4 && this.col.ray(_e, _d.divideScalar(l), l - 1.0) !== null; }
      this.last = best; if (best.blocked) best = null;
    }
    this.focus = best; return best;
  }
  trigger() { const f = this.focus; if (!f?.action) return false; f.action(); return true; }
}
