// Reusable architectural parts shared by the regions.
import * as THREE from 'three';
import { Soup, trs, boxSoup, arcSoup } from './kit.js';
import { addRoom } from './materials.js';
import { drawGlyph, width } from './queso.js';

/** Light positions; a small pool of real point lights follows the visitor between them. */
export const LIGHTS = [];
export function light(b, x, y, z, color, power, dist = 16) { const l = { pos: b.at(x, y, z), color: new THREE.Color(...color), power, dist }; LIGHTS.push(l); return l; }

/** Exhibit frames, keyed by slot id. Content is assigned in src/content/exhibits.js. */
export const SLOTS = [];
export function frame(b, id, x, y, z, ry, w, h, o = {}) {
  const t = o.t ?? 0.12;
  b.within(trs(x, y, z, ry, o.rx ?? 0), () => {
    b.box(o.mat ?? 'metal', 0, -t, 0, w + 2 * t, h + 2 * t, 0.16, { c: 0.015, nc: o.nc });
    SLOTS.push({ id, type: 'frame', w, h, matrix: b.m.clone().multiply(trs(0, h / 2, 0.085)) });
  });
}
export function pedestal(b, id, x, y, z, r, h, o = {}) {
  if (o.square) b.box(o.mat ?? 'marble', x, y, z, r * 2, h, r * 2, { ry: o.ry }); else b.cyl(o.mat ?? 'marble', x, y, z, r, r, h, 40);
  b.arc('champagne', x, y + h, z, [[r * 0.72, 0], [r * 0.78, 0], [r * 0.78, 0.015], [r * 0.72, 0.015]], 0, Math.PI * 2, 40, { nc: true });
  SLOTS.push({ id, type: 'pedestal', r, matrix: b.m.clone().multiply(trs(x, y + h + 0.02, z)) });
}

/** Enclosed exhibition hall. Origin at floor centre, door towards +Z. */
export function hall(b, W, D, H, o = {}) {
  const m = o.mat ?? 'concrete', t = o.t ?? 0.6, door = o.door ?? { w: 3, h: 3.4, x: 0 }, base = o.base ?? -1.6; b.pad?.(0, 0, Math.hypot(W, D) / 2 + 0.5);
  const holes = [[[door.x - door.w / 2, 0], [door.x + door.w / 2, 0], [door.x + door.w / 2, door.h], [door.x - door.w / 2, door.h]], ...(o.holes ?? [])];
  // The door reaches the floor, so the front wall is drawn as an outline with a notch.
  const d = holes.shift();
  const pts = [[-W / 2, base], [-W / 2, H], [W / 2, H], [W / 2, base], [d[1][0], base], [d[1][0], d[2][1]], [d[0][0], d[3][1]], [d[0][0], base]];
  b.prism(m, pts, t, { z: D / 2 - t / 2, holes });
  b.prism(m, [[-W / 2, base], [W / 2, base], [W / 2, H], [-W / 2, H]], t, { z: -D / 2 + t / 2, holes: o.backHoles });
  const side = [[-(D / 2 - t), base], [D / 2 - t, base], [D / 2 - t, H], [-(D / 2 - t), H]];
  b.prism(m, side, t, { x: W / 2 - t / 2, ry: Math.PI / 2, holes: o.sideHoles });
  b.prism(m, side, t, { x: -W / 2 + t / 2, ry: Math.PI / 2, holes: o.sideHoles });
  b.box(o.floor ?? 'gloss', 0, base, 0, W - 2 * t + 0.02, -base + 0.05, D - 0.1, { c: 0 });
  b.box(o.floor ?? 'gloss', d[0][0] + door.w / 2, base, D / 2 + 0.3, door.w + 0.8, -base + 0.05, 1.2, { c: 0.02 });
  const slot = o.slot ?? 0.9, rm = o.roof ?? m, over = o.over ?? 0.5, rw = (W - slot) / 2 + over;
  if (slot > 0) {
    for (const s of [-1, 1]) b.box(rm, s * (slot / 2 + rw / 2), H, 0, rw, 0.7, D + over * 2);
    for (const s of [-1, 1]) b.box('board', s * (slot / 2 + 0.1), H + 0.65, 0, 0.22, 1.1, D + over * 2);
  } else b.box(rm, 0, H, 0, W + over * 2, 0.7, D + over * 2);
  addRoom(b.at(0, H / 2, 0), [W / 2, H / 2 + 0.2, D / 2], b.heading(), o.dark ?? 0.22);
  if (o.strip !== false) for (const s of [-1, 1]) {
    b.box('glow', s * (W / 2 - t - 0.16), H - 0.14, 0, 0.06, 0.05, D - 2 * t - 0.6, { c: 0, nc: true });
    b.box('metal', s * (W / 2 - t - 0.1), H - 0.1, 0, 0.22, 0.1, D - 2 * t - 0.4, { c: 0, nc: true });
  }
  light(b, 0, H * 0.72, 0, o.lightColor ?? [1, 0.86, 0.68], o.power ?? 60, Math.max(W, D) * 1.5);
}

/** Portal frame with a wedge silhouette: thick feet, thin crown, or the reverse. */
export function portal(b, mat, z, inner, h, o = {}) {
  const f = o.foot ?? 0.55, c = o.crown ?? 1.3, d = o.depth ?? 0.7, L = o.lean ?? 0.5, y0 = o.y0 ?? -1.2;
  b.prism(mat, [[-inner - f, y0], [-inner, y0], [-inner - L * 0.0, h], [inner, h], [inner, y0], [inner + f, y0], [inner + f + L, h + c], [-inner - f - L, h + c * 0.55]], d, { y: o.y ?? 0, z, c: 0.05, nc: o.nc });
}

/** Tall raking blade. Profile in the (z, y) plane, thickness along x. */
export function blade(b, mat, x, y, z, foot, H, tip, thick, o = {}) {
  const sh = o.shift ?? 0;
  b.prism(mat, [[0, -2], [foot, -2], [sh + tip, H], [sh, H - tip * 0.9]], thick, { x, y, z, ry: (o.ry ?? 0) - Math.PI / 2, rz: 0, rx: 0, c: 0.06, nc: o.nc });
}

export function domeSoup(r, th, door, lon = 120, lat = 38, oculus = 0.13) {
  const s = new Soup(), P = (R, i, j) => {
    const a = (i / lon) * Math.PI * 2, e = -0.12 + ((Math.PI / 2 - oculus + 0.12) * j) / lat, c = Math.cos(e);
    return { p: [R * c * Math.sin(a), R * Math.sin(e), R * c * Math.cos(a)], n: [c * Math.sin(a), Math.sin(e), c * Math.cos(a)], u: [a * r * 0.6, e * r] };
  };
  // The opening follows the arch exactly: cells on its edge are split and their inner corners pulled onto the curve
  const cut = (q) => q.p[2] > 0 && Math.abs(q.p[0]) < door.w && (q.p[1] < door.h || Math.hypot(q.p[0], q.p[1] - door.h) < door.w);
  const snap = (q, R) => {
    if (!cut(q)) return q; let [x, y] = q.p; if (y < door.h) x = door.w * (x < 0 ? -1 : 1); else { const k = door.w / (Math.hypot(x, y - door.h) || 1); x *= k; y = door.h + (y - door.h) * k; }
    return { ...q, p: [x, y, Math.sqrt(R * R - x * x - y * y)] };
  };
  for (const [R, sg] of [[r, 1], [r - th, -1]]) {
    const cell = (i, j, d) => [P(R, i, j), P(R, i + d, j), P(R, i + d, j + d), P(R, i, j + d)], put = (q) => { const n = q.map((k) => k.n.map((v) => v * sg)); s.quad(q[0].p, q[1].p, q[2].p, q[3].p, n[0], n[1], n[2], n[3], q.map((k) => k.u)); };
    for (let i = 0; i < lon; i++) for (let j = 0; j < lat; j++) {
      const q = cell(i, j, 1), n = q.filter(cut).length; if (n === 4) continue; if (!n) { put(q); continue; }
      for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const f = cell(i + a / 5, j + b / 5, 1 / 5); if (!f.every(cut)) put(f.map((k) => snap(k, R))); }
    }
  }
  return s;
}
export function dome(b, mat, x, z, r, ry, o = {}) {
  const w = o.w ?? 1.35, h = o.h ?? 2.0;
  b.pad?.(x, z, r + 1.5);
  b.within(trs(x, 0, z, ry), () => {
    b.add(mat, domeSoup(r, 0.35, { w: w + 0.02, h }));
    const zf = Math.sqrt(r * r - w * w), ring = arcSoup([[w, -0.95], [w + 0.62, -0.95], [w + 0.62, 0.95], [w, 0.95]], -Math.PI / 2, Math.PI / 2, 28);
    b.add(o.trim ?? mat, ring, trs(0, h, zf - 0.1, 0, -Math.PI / 2));
    for (const s of [-1, 1]) b.box(o.trim ?? mat, s * (w + 0.31), -1, zf - 0.1, 0.62, h + 1.02, 1.9, { c: 0.03 });
    b.cyl(o.floor ?? 'marble', 0, -1.2, 0, r + 0.5, r + 0.5, 1.26, 64);
    b.arc('glow', 0, 0.1, 0, [[r - 0.52, 0], [r - 0.46, 0], [r - 0.46, 0.04], [r - 0.52, 0.04]], 0.35, Math.PI * 2 - 0.35, 72, { nc: true });
    addRoom(b.at(0, r / 2, 0), [r * 0.93, r / 2 + 0.6, r * 0.96], b.heading(), 0.34);
    light(b, 0, r * 0.5, 0, [1, 0.82, 0.68], r * 5, r * 2.4);
  });
}

/** Text atlas for wayfinding and marks. */
export class Signs {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = 2048; this.c.height = 4096; this.g = this.c.getContext('2d'); this.x = 8; this.y = 8; this.rowH = 0; this.cache = new Map();
    this.g.fillStyle = '#fff'; this.g.textBaseline = 'alphabetic';
  }
  /** Adds a text quad facing +Z (or up when flat), anchored bottom-left or centred. Height is cap height in metres. */
  text(b, str, x, y, z, cap, o = {}) {
    const key = `${o.queso ? 'queso' : o.weight ?? 700}|${str}`; let e = this.cache.get(key);
    if (!e) {
      if (this.c.height < 4096) this.fit(4096); const px = o.px ?? 96; this.g.font = `${o.weight ?? 700} ${px}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
      const w = Math.ceil(o.queso ? width(str) * px * 0.716 : this.g.measureText(str).width) + 8, h = Math.ceil(px * 1.12);
      if (this.x + w > 2040) { this.x = 8; this.y += this.rowH + 6; this.rowH = 0; }
      if (this.y + h > 4096) throw new Error('Sign atlas full');
      const X = this.x; if (o.queso) drawGlyph(this.g, str, X + w / 2, this.y + px * (0.86 - 0.358), px * 0.716); else this.g.fillText(str, X + 4, this.y + px * 0.86);
      e = { u0: X / 2048, u1: (X + w) / 2048, v1: 1 - this.y / 4096, v0: 1 - (this.y + h) / 4096, w: w / (px * 0.716), h: h / (px * 0.716), base: (h - px * 0.86) / (px * 0.716) };
      this.x += w + 8; this.rowH = Math.max(this.rowH, h); this.cache.set(key, e); if (this.tex) this.tex.needsUpdate = true;
    }
    const w = e.w * cap, h = e.h * cap, x0 = o.center ? -w / 2 : 0, y0 = -e.base * cap, s = new Soup();
    s.quad([x0, y0, 0], [x0 + w, y0, 0], [x0 + w, y0 + h, 0], [x0, y0 + h, 0], [0, 0, 1], undefined, undefined, undefined, [[e.u0, e.v0], [e.u1, e.v0], [e.u1, e.v1], [e.u0, e.v1]]);
    b.add('sign', s, trs(x, y, z, o.ry ?? 0, o.flat ? -Math.PI / 2 : 0), null);
  }
  /** Cuts the unused part of the atlas away. Coordinates keep counting on the full height. */
  trim() { this.fit(Math.min(4096, Math.ceil((this.y + this.rowH + 8) / 128) * 128)); }
  fit(h) { const { fillStyle, textBaseline } = this.g, c = document.createElement('canvas'), k = 4096 / h; c.width = 2048; c.height = h; const g = c.getContext('2d'); g.drawImage(this.c, 0, 0); g.fillStyle = fillStyle; g.textBaseline = textBaseline; this.c.width = this.c.height = 1; this.c = c; this.g = g; const t = this.tex; if (t) { t.dispose(); t.image = c; t.repeat.y = k; t.offset.y = 1 - k; t.needsUpdate = true; } }
  material() {
    const t = (this.tex = new THREE.CanvasTexture(this.c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ name: 'sign', map: t, transparent: true, depthWrite: false, roughness: 0.7, color: 0xf2efe8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.userData.noShadow = true; return m;
  }
}

export function dynamicBox(mat, w, h, d, c = 0.05) { const m = new THREE.Mesh(boxSoup(w, h, d, c).toGeometry(), mat); m.castShadow = true; m.receiveShadow = true; return m; }
