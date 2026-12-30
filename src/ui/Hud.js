// Minimal HUD. Text appears only when it is useful and leaves again. The same state feeds the VR panel.
import * as THREE from 'three';

const $ = (s) => document.querySelector(s), _v = new THREE.Vector3();
const KEYS = {
  desktop: { use: 'E', primary: 'Click', secondary: 'Right click', cancel: 'Esc', toggle: 'V', look: 'Mouse', zoom: 'Scroll', next: 'D', prev: 'A' },
  touch: { use: '', primary: 'Tap', secondary: '', cancel: '', toggle: '', look: 'Drag', zoom: 'Pinch', next: '', prev: '' },
  xr: { use: 'Trigger', primary: 'Trigger', secondary: 'B', cancel: 'Grip', toggle: 'Y', look: 'Right stick', zoom: 'Left stick', next: 'Right stick', prev: 'Right stick' },
};

export class Hud {
  constructor(regions) {
    this.el = { hud: $('#hud'), prompt: $('#prompt'), key: $('#prompt kbd'), label: $('#prompt span'), hint: $('#prompt small'), mark: $('#mark'), place: $('#place'), pn: $('#place b'), pl: $('#place i'), notice: $('#notice'), ticks: $('#ticks'), fade: $('#fade'), actions: $('#actions'), gauge: $('#gauge'), needle: $('#gauge b'), zone: $('#gauge u'), gl: $('#gauge span'), big: $('#big'), bt: $('#big b'), bs: $('#big span') };
    this.el.ticks.innerHTML = regions.map((r) => `<li data-id="${r.id}" title="${r.name}"></li>`).join(''); this.last = ''; this.mode = 'desktop'; this.state = { prompt: null, actions: null, notice: '', big: '' }; this.extra = null; this.onAction = null;
    this.el.actions.addEventListener('click', (e) => { const k = e.target.closest('[data-act]')?.dataset.act; if (k) this.onAction?.(k); });
  }
  key(k) { return KEYS[this.mode][k] ?? k; }
  setMode(m) { if (m === this.mode) return; this.mode = m; document.body.dataset.input = m; this.last = ''; this.actions(this.list); }
  show(v) { this.el.hud.classList.toggle('on', v); }
  target(item, camera, w, h) {
    const e = this.el; if (!item) { if (this.last) { e.prompt.classList.remove('on'); e.mark.classList.remove('on'); this.last = ''; this.state.prompt = null; } return; }
    const get = (x) => (typeof x === 'function' ? x() : x) ?? '', label = get(item.label), hint = get(item.hint), id = item.id + label + hint;
    if (id !== this.last) { this.last = id; const k = this.key(item.key); e.key.textContent = k; e.key.hidden = !label || !k; e.label.textContent = label; e.hint.textContent = hint; e.prompt.classList.add('on'); e.mark.classList.toggle('on', !!label); this.state.prompt = { key: k, label, hint }; }
    _v.copy(item.pos).project(camera); e.mark.style.transform = `translate(${((_v.x + 1) / 2) * w}px, ${((1 - _v.y) / 2) * h}px)`;
  }
  /** Row of available controls while something is going on. `list` is [{ key, label }] or null. */
  actions(list) { this.list = list; this.draw(); }
  /** A region-wide control that sits beside any other actions, such as standard visibility. */
  regional(list) { this.extra = list; this.draw(); }
  draw() {
    const all = [...(this.list ?? []), ...(this.extra ?? [])]; this.state.actions = all.length ? all.map((a) => ({ key: this.key(a.key), label: a.label })) : null;
    const passive = new Set(['look', 'zoom', 'primary']);
    this.el.actions.innerHTML = all.map((a) => { const k = this.key(a.key), live = !passive.has(a.key); return `<${live ? 'button type="button" tabindex="-1"' : 'span'} data-${live ? 'act' : 'key'}="${a.key}">${k ? `<kbd>${k}</kbd>` : ''}${a.label}</${live ? 'button' : 'span'}>`; }).join('');
    this.el.actions.classList.toggle('on', all.length > 0);
  }
  /** Power gauge: { value: 0..1, from, to, text } or null. */
  gauge(g) { const e = this.el; e.gauge.classList.toggle('on', !!g); this.state.gauge = g; if (!g) return; e.needle.style.left = `${g.value * 100}%`; e.zone.style.left = `${g.from * 100}%`; e.zone.style.width = `${(g.to - g.from) * 100}%`; if (e.gl.textContent !== g.text) e.gl.textContent = g.text; }
  /** Large result line. */
  big(title, sub = '', ms = 4000, calm = false) { const e = this.el; clearTimeout(this.bt); if (title) e.big.classList.toggle('calm', calm); this.state.big = title ? `${title}\n${sub}` : ''; if (!title) { e.big.classList.remove('on'); return; } e.bt.textContent = title; e.bs.textContent = sub; e.big.classList.add('on'); this.bt = setTimeout(() => { e.big.classList.remove('on'); this.state.big = ''; }, ms); }
  place(name, line) { const e = this.el; clearTimeout(this.pt); e.pn.textContent = name; e.pl.textContent = line ?? ''; e.place.classList.add('on'); this.pt = setTimeout(() => e.place.classList.remove('on'), 4200); }
  notice(t, ms = 5000) { const e = this.el.notice; clearTimeout(this.nt); this.state.notice = t ?? ''; if (!t) { e.classList.remove('on'); return; } e.textContent = t; e.classList.add('on'); this.nt = setTimeout(() => { e.classList.remove('on'); this.state.notice = ''; }, ms); }
  progress(done) { this.el.ticks.querySelectorAll('li').forEach((l) => l.classList.toggle('on', done.has(l.dataset.id))); }
  blink() { const f = this.el.fade; f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 160); }
  /** Slow fade for travel. Calls `mid` while the view is covered and waits for it. */
  veil(mid, light = false) { const f = this.el.fade; f.classList.toggle('light', light); f.classList.add('slow', 'on'); setTimeout(async () => { await mid(); setTimeout(() => { f.classList.remove('on'); setTimeout(() => f.classList.remove('slow', 'light'), 1300); }, 250); }, 1100); }
}
