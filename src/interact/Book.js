// A book that can be read: spreads or single pages, with a sheet that bends as it turns.
import * as THREE from 'three';
import { easeInOut } from '../world/noise.js';

const NX = 18, PAPER = 0xf0eadc;

/** Bends a page grid around the spine. th: 0 lies right, PI lies left. */
function bend(geo, w, y0, th, lift) {
  const P = geo.attributes.position, U = geo.userData.u, B = Math.sin(th) * 1.15, X = [0], Z = [0]; let x = 0, z = 0;
  for (let i = 1; i <= 40; i++) { const u = (i - 0.5) / 40, f = th - B * (u - 0.35); x += Math.cos(f) / 40; z += Math.sin(f) / 40; X.push(x); Z.push(z); }
  const at = (A, u) => { const f = Math.min(39.999, Math.max(0, u * 40)), i = Math.floor(f); return A[i] + (A[i + 1] - A[i]) * (f - i); };
  for (let i = 0; i < P.count; i++) { const u = U[i * 2]; P.setXYZ(i, at(X, u) * w, y0 + U[i * 2 + 1], at(Z, u) * w * 0.42 + lift); } P.needsUpdate = true; geo.computeVertexNormals(); const N = geo.attributes.normal, C = geo.attributes.color; for (let i = 0; i < N.count; i++) { const s = 0.42 + 0.58 * Math.abs(N.getZ(i)); C.setXYZ(i, s, s, s); } C.needsUpdate = true;
}
const white = (g) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
function grid(w, h, W) { const g = white(new THREE.PlaneGeometry(w, h, NX, 1)), P = g.attributes.position; g.userData.u = new Float32Array(P.count * 2); for (let i = 0; i < P.count; i++) { g.userData.u[i * 2] = (P.getX(i) + W / 2) / W; g.userData.u[i * 2 + 1] = P.getY(i); } return g; }

export class Book {
  /** def: { cover, pages, spread }. The object is centred on the spine and faces +Z. */
  constructor(def, content, H = 2) {
    this.seq = [def.cover, ...def.pages]; this.content = content; this.H = H; const r = def.pages[0] ?? def.cover; this.W = (H * r.width) / r.height; this.spread = def.spread !== false; this.i = 0; this.turn = null; this.group = new THREE.Group(); this.group.name = 'Book'; this.x = 0;
    this.body = new THREE.Group(); this.group.add(this.body); this.paper = new THREE.MeshBasicMaterial({ color: PAPER, side: THREE.DoubleSide }); this.board = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.8 });
    const slab = (s, mat, w, h, d, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set((s * w) / 2, 0, z); this.body.add(m); return m; };
    this.sides = [-1, 1].map((s) => ({ s, cover: slab(s, this.board, this.W * 1.025, H * 1.035, H * 0.012, -H * 0.028), block: slab(s, this.paper, this.W, H, H * 0.022, -H * 0.012), art: new THREE.Mesh(white(new THREE.PlaneGeometry(1, 1)), this.paper) })); for (const q of this.sides) { q.art.position.z = H * 0.0016; this.body.add(q.art); }
    this.leaf = [0, 1].map((k) => { const m = new THREE.Mesh(grid(this.W, H, this.W), this.paper); m.userData.noFit = true; m.visible = false; this.body.add(m); return m; }); this.show();
  }
  dims(item) { const a = item.width / item.height, s = Math.min(this.W / a, this.H); return [s * a, s]; }
  mat(item) { return new THREE.MeshBasicMaterial({ map: this.content.page(item).map, vertexColors: true, color: new THREE.Color().setScalar(1.25) }); } // even light, so every page reads the same
  /** Items on the left and right for the current position. */
  pair(i = this.i) { return this.spread ? [this.seq[i * 2 - 1] ?? null, this.seq[i * 2] ?? null] : [null, this.seq[i] ?? null]; }
  get last() { return this.spread ? Math.floor(this.seq.length / 2) : this.seq.length - 1; }
  put(q, item) { q.cover.visible = q.block.visible = q.art.visible = !!item; if (!item) return; const [w, h] = this.dims(item); q.art.scale.set(w, h, 1); q.art.position.x = (q.s * this.W) / 2; q.art.material = this.mat(item); }
  show() { const near = [0, 1, -1].flatMap((d) => this.pair(this.i + d)).filter(Boolean); this.content.trim(near); for (const it of near) this.content.page(it); const [l, r] = this.pair(); this.put(this.sides[0], l); this.put(this.sides[1], r); this.want = l && r ? 0 : r ? -this.W / 2 : this.W / 2; }
  label() { const n = this.seq.length - 1, one = (k) => (k <= 0 ? 'Cover' : `${k}`); if (!this.spread) return this.i === 0 ? 'Cover' : `Page ${this.i} / ${n}`; if (this.i === 0) return 'Cover'; const a = this.i * 2 - 1, b = a + 1; return b <= n ? `Pages ${one(a)}–${b} / ${n}` : `Page ${a} / ${n}`; }
  setSpread(v) { if (this.turn || v === this.spread) return; const page = this.spread ? Math.max(0, this.i * 2 - (this.i ? 1 : 0)) : this.i; this.spread = v; this.i = v ? Math.ceil(page / 2) : page; this.show(); }
  go(d) {
    if (this.turn || this.i + d < 0 || this.i + d > this.last) return false; const from = this.pair(), to = this.pair(this.i + d), fwd = d > 0;
    // Under the moving sheet the next pages are already lying there.
    this.put(this.sides[0], fwd ? from[0] : to[0]); this.put(this.sides[1], fwd ? to[1] : from[1]); const front = fwd ? from[1] : to[1], back = this.spread ? (fwd ? to[0] : from[0]) : null;
    [front, back].forEach((it, k) => { const m = this.leaf[k]; m.geometry.dispose(); const [w, h] = it ? this.dims(it) : [this.W, this.H]; m.geometry = grid(w, h, this.W); if (k) { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); } m.material = it ? this.mat(it) : this.paper.clone(); m.material.side = k ? THREE.BackSide : THREE.FrontSide; m.visible = true; });
    this.turn = { t: 0, fwd }; this.i += d; const [l, r] = to; this.want = l && r ? 0 : r ? -this.W / 2 : this.W / 2; return true;
  }
  update(dt) {
    this.x += (this.want - this.x) * (1 - Math.exp(-dt * 6)); this.body.position.x = this.x; if (!this.turn) return; const T = this.turn; T.t = Math.min(1, T.t + dt / 0.75); const e = easeInOut(T.t), th = (T.fwd ? e : 1 - e) * Math.PI;
    this.leaf.forEach((m, k) => { bend(m.geometry, this.W, 0, th, this.H * (k ? 0.0022 : 0.0034)); if (!this.spread) m.material.opacity = 1; }); if (T.t >= 1) { this.turn = null; for (const m of this.leaf) m.visible = false; this.show(); }
  }
  dispose() { this.group.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); this.content.trim([]); }
}

/** Opens a book in front of the visitor. */
export function read(ctx, def, source, region, onClose) {
  const book = new Book(def, ctx.content); const { activities, hud, audio } = ctx, o = { source, region, flat: true, fit: 1.55, single: () => !book.spread, make: () => book.group, size: new THREE.Vector3(book.W * 2, book.H, 0.1), dispose: () => book.dispose(), onClose };
  const refresh = () => { o.actions = [{ key: 'prev', label: 'Back' }, { key: 'next', label: 'Next' }, { key: 'toggle', label: book.spread ? 'Single page' : 'Two pages' }]; activities.refresh(); hud.notice(book.label(), 60000); };
  o.input = (a) => { if (a === 'toggle') { book.setSpread(!book.spread); refresh(); } else if (a === 'next' || a === 'primary' || a === 'prev') { if (book.go(a === 'prev' ? -1 : 1)) { audio.fx('page'); refresh(); } } };
  o.update = (dt) => book.update(dt); const close = o.onClose; o.onClose = (...x) => { hud.notice(null); close?.(...x); }; if (ctx.inspector.open(ctx.camera, o) === false) { book.dispose(); return null; } refresh(); return book;
}
