// One activity at a time: a mini-game, an inspection, a book. It owns look and input until it ends,
// and it always ends cleanly: by finishing, by cancelling, or because the visitor left the region.
export class Activities {
  constructor(hud) { this.hud = hud; this.current = null; }
  /** a: { id, region?, locksMove?, actions?: [], start?, update?, look?, zoom?, input?, finish? } */
  begin(a) { if (this.current) return false; this.current = a; a.state = 'active'; a.start?.(); this.refresh(); return true; }
  refresh() { this.hud.actions(this.current ? (typeof this.current.actions === 'function' ? this.current.actions() : this.current.actions) : null); }
  end(result = 'success') { const a = this.current; if (!a) return; this.current = null; a.state = result; this.hud.actions(null); this.hud.gauge(null); a.finish?.(result); }
  /** Returns true when the action was consumed. */
  action(name) { const a = this.current; if (!a) return false; if (name === 'cancel') this.end('cancelled'); else a.input?.(name); return true; }
  look(dx, dy) { if (!this.current?.look) return false; this.current.look(dx, dy); return true; }
  zoom(d) { if (!this.current?.zoom) return false; this.current.zoom(d); return true; }
  get locksMove() { return !!this.current?.locksMove; }
  update(dt, inside) { const a = this.current; if (!a) return; if (a.region && !inside(a.region)) { this.end('cancelled'); return; } a.update?.(dt); }
}
