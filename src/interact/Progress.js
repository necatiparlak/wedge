// Central progress state: six independent flags and a finale that can fire once. Visuals only listen.
export class Progress {
  constructor(regions) { this.regions = regions; this.done = new Set(); this.via = {}; this.finale = false; this.forest = false; this.on = {}; }
  listen(name, fn) { (this.on[name] ??= []).push(fn); }
  emit(name, ...a) { for (const f of this.on[name] ?? []) f(...a); }
  get count() { return this.done.size; }
  get complete() { return this.done.size === this.regions.length; }
  /** Idempotent: finishing a region twice, or by a second route, counts once. */
  finish(id, via = 'stone') {
    if (this.done.has(id) || !this.regions.some((r) => r.id === id)) return false;
    this.done.add(id); this.via[id] = via; this.emit('region', id, via); if (this.complete) this.emit('complete'); return true;
  }
  startFinale() { if (this.finale || !this.complete) return false; this.finale = true; this.emit('finale'); return true; }
  /** Next region on the suggested route; null when all are finished. */
  get next() { return this.regions.find((r) => !this.done.has(r.id))?.id ?? null; }
}
