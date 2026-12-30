// Ambient beds, one-shots, and effects synthesised in the browser (no samples, so nothing to license).
const BASE = new URL('../../assets/audio/', import.meta.url).href;
const FILES = ['amb_wind_loop', 'core_idle_loop', 'core_activate', 'monolith_activate', 'resonance_rings', 'stone_note_1_D3', 'stone_note_2_A3', 'stone_note_3_D4', 'stone_note_5_Fs4', 'stone_note_6_A4', 'stone_note_8_D5'];
const NOTES = ['stone_note_1_D3', 'stone_note_2_A3', 'stone_note_3_D4', 'stone_note_5_Fs4', 'stone_note_6_A4', 'stone_note_8_D5'];

export class Audio {
  constructor() { this.buf = {}; this.muted = false; }
  async start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()); this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    await Promise.all(FILES.map(async (f) => { try { this.buf[f] = await c.decodeAudioData(await (await fetch(`${BASE}${f}.mp3`)).arrayBuffer()); } catch (e) { console.warn('Audio skipped', f, e.message); } }));
    this.wind = this.play('amb_wind_loop', 0.45, true); this.core = this.play('core_idle_loop', 0, true); this.bed(this.place ?? null);
  }
  play(name, vol = 1, loop = false, rate = 1) {
    if (!this.ctx || !this.buf[name]) return null; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf[name]; s.loop = loop; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g).connect(this.master); s.start(); return { s, g };
  }
  awaken(i) { this.play(NOTES[i], 0.9); this.play('monolith_activate', 0.55); setTimeout(() => this.play('resonance_rings', 0.4), 4600); }
  note(i, vol = 0.6) { this.play(NOTES[i], vol); }
  step(run, vol = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = 0.7 + Math.random() * 0.4;
    f.type = 'bandpass'; f.frequency.value = 260 + Math.random() * 240; f.Q.value = 0.8; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((run ? 0.17 : 0.10) * vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.13); s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 0.2, 0.16);
  }
  update(distToCore, awake, height) { if (this.core) this.core.g.gain.value = Math.max(0, 1 - distToCore / 60) * (0.18 + awake * 0.6); if (this.wind) this.wind.g.gain.value = this.place === 'forest' ? 0.1 : 0.32 + Math.min(0.3, Math.max(0, height) * 0.012); }
  /** Filtered noise with an envelope: o = { type, f0, f1, q, vol, dur, a, delay } */
  hiss(o) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + (o.delay ?? 0), d = o.dur, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = o.rate ?? 1; f.type = o.type ?? 'bandpass'; f.Q.value = o.q ?? 0.8;
    f.frequency.setValueAtTime(o.f0, t); f.frequency.exponentialRampToValueAtTime(o.f1 ?? o.f0, t + d); const a = o.a ?? 0.01; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + a); if (o.hold) g.gain.setValueAtTime(o.vol, t + a + o.hold); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + d + 0.05);
  }
  tone(o) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + (o.delay ?? 0), s = c.createOscillator(), g = c.createGain(); s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(o.f0, t); s.frequency.exponentialRampToValueAtTime(o.f1 ?? o.f0, t + (o.glide ?? o.dur));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + (o.a ?? 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur); s.connect(g).connect(this.master); s.start(t); s.stop(t + o.dur + 0.05);
  }
  fx(name, o = {}) {
    const H = (x) => this.hiss({ ...x, delay: (o.delay ?? 0) + (x.delay ?? 0) }), T = (x) => this.tone({ ...x, delay: (o.delay ?? 0) + (x.delay ?? 0) }), v = o.vol ?? 1, d = o.dur ?? 1;
    switch (name) {
      case 'floodlight': T({ f0: 74, f1: 42, dur: 0.5, vol: 0.4 * v }); H({ f0: 1800, f1: 300, dur: 0.12, vol: 0.22 * v }); T({ f0: 100, dur: 1.6, vol: 0.035 * v, type: 'sawtooth', a: 0.05 }); break;
      case 'machine': H({ type: 'lowpass', f0: 90, f1: 150, dur: d, vol: 0.4 * v, a: 0.5, hold: d * 0.7 }); T({ f0: 46, f1: 58, dur: d, vol: 0.07 * v, a: 0.4 }); break;
      case 'whistle': T({ f0: 2350, f1: 2420, dur: 0.22, vol: 0.035 * v, type: 'triangle' }); T({ f0: 2290, f1: 2350, dur: 0.22, vol: 0.03 * v }); break;
      case 'tick': T({ f0: 1250, f1: 700, dur: 0.05, vol: 0.12 * v, type: 'triangle' }); break;
      case 'kick': T({ f0: 165, f1: 48, dur: 0.2, vol: 0.75 * v, glide: 0.1 }); H({ f0: 1100, f1: 240, dur: 0.09, vol: 0.5 * v }); H({ f0: 700, f1: 1500, dur: 0.9, vol: 0.03 * v, a: 0.2 }); break;
      case 'post': for (const [f, k] of [[418, 0.3], [1012, 0.16], [1730, 0.09]]) T({ f0: f, dur: 1.5, vol: k * v }); break;
      case 'crowd': H({ f0: 650, f1: 900, q: 0.5, dur: 4.8, vol: 0.23 * v, a: 0.7, hold: 1.4 }); H({ f0: 1500, f1: 1250, q: 0.7, dur: 4, vol: 0.09 * v, a: 1, hold: 1 }); for (let i = 0; i < 26; i++) H({ f0: 1600 + Math.random() * 1200, dur: 0.05, vol: 0.05 * v, delay: 0.5 + Math.random() * 3 }); break;
      case 'crowdLow': H({ f0: 520, f1: 300, q: 0.6, dur: 1.9, vol: 0.12 * v, a: 0.25 }); break;
      case 'rail': H({ f0: 2300, f1: 900, q: 2, dur: 0.07, vol: 0.06 * v }); T({ f0: 190, f1: 130, dur: 0.09, vol: 0.06 * v, type: 'triangle' }); break;
      case 'paper': H({ type: 'highpass', f0: 1500, f1: 4200, dur: 0.34, vol: 0.07 * v, a: 0.08 }); break;
      case 'page': H({ f0: 900, f1: 3600, q: 0.6, dur: 0.42, vol: 0.13 * v, a: 0.14 }); H({ f0: 420, f1: 200, dur: 0.1, vol: 0.12 * v, delay: 0.36 }); break;
      case 'pop': T({ f0: 260 + Math.random() * 260, f1: 620 + Math.random() * 300, dur: 0.12, vol: 0.09 * v }); break;
      case 'crack': H({ type: 'lowpass', f0: 1400, f1: 180, dur: 0.3, vol: 0.3 * v }); T({ f0: 88, f1: 44, dur: 0.35, vol: 0.2 * v }); break;
      case 'pen': H({ f0: 3100, f1: 2500, q: 3, dur: 0.28, vol: 0.012 * v, a: 0.06 }); break;
      case 'key': H({ f0: 2600, f1: 1300, q: 1.5, dur: 0.035, vol: 0.2 * v }); T({ f0: 210, f1: 150, dur: 0.05, vol: 0.12 * v, type: 'triangle' }); break;
      case 'box': H({ f0: 380, f1: 850, q: 0.7, dur: 0.6, vol: 0.2 * v, a: 0.12 }); T({ f0: 95, f1: 62, dur: 0.3, vol: 0.18 * v, delay: 0.3 }); break;
      case 'biscuit': H({ f0: 700 + Math.random() * 900, f1: 420, q: 1.6, dur: 0.07, vol: 0.12 * v }); break;
      case 'pour': H({ f0: 420, f1: 1050, q: 0.9, dur: d, vol: 0.11 * v, a: 0.4, hold: d * 0.75 }); for (let i = 0; i < d * 5; i++) T({ f0: 300 + Math.random() * 300, f1: 600 + Math.random() * 400, dur: 0.09, vol: 0.022 * v, delay: Math.random() * d }); break;
      case 'veil': T({ f0: 146.8, f1: 293.6, dur: 2.8, vol: 0.12 * v, a: 1 }); T({ f0: 220, f1: 440, dur: 2.8, vol: 0.08 * v, a: 1.2 }); H({ f0: 500, f1: 2600, dur: 2.6, vol: 0.05 * v, a: 1.2 }); break;
      case 'surge': T({ f0: 55, f1: 110, dur: 4.5, vol: 0.3 * v, a: 1.2 }); H({ f0: 240, f1: 1800, q: 0.7, dur: 4.2, vol: 0.12 * v, a: 1.6 }); break;
      case 'arrival': for (const [f, k] of [[146.8, 0.16], [220, 0.12], [293.7, 0.10], [370, 0.07], [587.3, 0.04]]) T({ f0: f, dur: 6, vol: k * v, a: 0.12 }); H({ f0: 2600, f1: 700, q: 0.5, dur: 3.2, vol: 0.06 * v, a: 0.08 }); break;
      case 'bird': { const f = 2300 + Math.random() * 1900, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) T({ f0: f * (1 + Math.random() * 0.12), f1: f * (0.8 + Math.random() * 0.5), dur: 0.08 + Math.random() * 0.09, vol: (0.010 + Math.random() * 0.014) * v, delay: i * (0.11 + Math.random() * 0.07), a: 0.015 }); break; }
    }
  }
  /** Quiet continuous character for one place; the previous one fades out. */
  bed(id) {
    this.place = id; if (!this.ctx || !this.noise || this.bedId === id) return; const c = this.ctx, now = c.currentTime; this.bedId = id; for (const g of this.beds ?? []) { g.gain.setTargetAtTime(0, now, 0.9); setTimeout(() => g.disconnect(), 6000); } this.beds = [];
    const B = { hub: [['bandpass', 1500, 0.5, 0.010]], arena: [['bandpass', 520, 0.5, 0.028]], block: [['lowpass', 120, 1, 0.16], ['bandpass', 2400, 4, 0.003]], cubes: [['bandpass', 1900, 0.4, 0.006]], tilt: [['lowpass', 230, 0.8, 0.05]], foundry: [['bandpass', 700, 1, 0.008]], soft: [['bandpass', 1300, 0.5, 0.012]], forest: [['bandpass', 900, 0.4, 0.05], ['bandpass', 2600, 0.7, 0.022]] }[id] ?? [];
    for (const [type, f0, q, vol] of B) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.8; f.type = type; f.frequency.value = f0; f.Q.value = q; g.gain.value = 0; g.gain.setTargetAtTime(vol, now, 1.2); l.frequency.value = 0.11 + Math.random() * 0.1; lg.gain.value = f0 * 0.25; l.connect(lg).connect(f.frequency); s.connect(f).connect(g).connect(this.master); s.start(); l.start(); this.beds.push(g); }
  }
  /** Occasional living sounds. */
  life(dt) { if (!this.ctx || !['hub', 'soft', 'cubes', 'forest'].includes(this.place)) return; this.next = (this.next ?? 3) - dt; if (this.next < 0) { this.next = (this.place === 'forest' ? 1.2 : 5) + Math.random() * (this.place === 'forest' ? 2.6 : 9); this.fx('bird', { vol: this.place === 'forest' ? 1.5 : 0.7 }); } }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.8; }
  suspend(p) { if (this.ctx) p ? this.ctx.suspend() : this.ctx.resume(); }
}
