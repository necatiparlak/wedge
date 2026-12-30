// The awakening of the Forum and the way beyond it. Runs once. The picture lives in world/monument.js and follows
// world.state.finale (0..1); every sound here is tied to the same number, so the two cannot drift apart.
import * as THREE from 'three';

const CUES = [ // finale value, sound
  [0.005, (a) => { a.play('monolith_activate', 0.7); a.fx('crack', { vol: 0.8 }); }],
  [0.12, (a) => { a.fx('machine', { dur: 7.5, vol: 0.75 }); a.play('resonance_rings', 0.5); }],
  ...[0, 1, 2, 3, 4, 5].map((i) => [0.14 + i * 0.058, (a) => a.note(i, 0.55)]),
  [0.545, (a) => { a.play('core_activate', 0.9); a.fx('surge'); }],
  [0.755, (a) => { a.fx('arrival'); a.play('resonance_rings', 0.55, false, 1.2); }],
];

export class Finale {
  constructor(ctx) {
    this.ctx = ctx; this.id = 'finale'; this.cue = 0; this.wait = 0; this.armed = true; this.hinted = false; this.forest = null; this.busy = false;
    ctx.progress.listen('complete', () => ctx.audio.fx('veil', { vol: 0.9 }));
    ctx.progress.listen('finale', () => { ctx.world.state.finaleOn = true; ctx.hud.notice(''); });
  }
  /** The forest is fetched and planted only when it can be reached. */
  load() { return (this.forest ??= import('./Forest.js').then((m) => m.createForest(this.ctx)).then((f) => { this.ctx.regions.add(f); this.ready = f; return f; })); }
  update(t, dt, p) {
    const { world, progress, audio, hud, activities } = this.ctx, s = world.state, d = Math.hypot(p.x, p.z), here = p.y > -9 && p.y < 9;
    if (progress.complete && !progress.finale) { const ready = d < 36 && here && !activities.current && Object.values(s.awake).every((k) => k >= 1); this.wait = ready ? this.wait + dt : 0; if (this.wait > 1.4) progress.startFinale(); return; }
    if (!s.finaleOn) return; while (this.cue < CUES.length && s.finale >= CUES[this.cue][0]) CUES[this.cue++][1](audio);
    if (s.finale < 1 || this.busy || this.ready?.active) return;
    if (d < 34) this.load(); if (d > 4.2) this.armed = true;
    if (d < 11 && here) { if (!this.hinted) { this.hinted = true; hud.notice('Something is waiting beyond the light.', 6000); } } else if (d > 20) this.hinted = false;
    if (d < 1.55 && p.y < 0 && this.armed) this.cross();
  }
  cross() { const { hud, audio } = this.ctx; this.busy = true; this.armed = false; audio.fx('veil'); hud.veil(async () => { try { (await this.load()).arrive(); } catch (e) { console.error(e); hud.notice('The light is quiet for now. Step out and try again.', 5000); this.forest = null; } this.busy = false; }, true); }
}
