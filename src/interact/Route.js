// Walking routes through the world. Islands are joined by the real bridges; inside an island the way is searched on a fine grid
// that asks the same collision world the visitor walks on, so a route never crosses a wall, a rock or a gap.
import * as THREE from 'three';
import { ISLANDS, BRIDGES, byId, pathDistance } from '../world/layout.js';

const G = 0.8, R = 0.48, H = 1.7, key = (i, k) => (i + 4096) * 8192 + k + 4096;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

class Heap {
  constructor() { this.a = []; } get size() { return this.a.length; }
  push(f, v) { const a = this.a; let i = a.length; a.push([f, v]); while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], end = a.pop(); if (a.length) { a[0] = end; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return top[1]; }
}

export class Routes {
  constructor(col, frames) { this.col = col; this.frames = frames; this.cells = Object.fromEntries(ISLANDS.map((i) => [i.id, new Map()])); this.legs = new Map(); this.v = new THREE.Vector3(); }
  /** Something was built or taken away on this island. */
  forget(id) { this.cells[id]?.clear(); for (const k of [...this.legs.keys()]) if (k.startsWith(`${id}:`)) this.legs.delete(k); }

  /** { x, y, z, c } for a grid cell one can stand on, null for all others. c: how pleasant the ground is, 1 is best. */
  cell(isl, i, k) {
    const M = this.cells[isl.id], q = key(i, k); let e = M.get(q); if (e !== undefined) return e; e = null;
    const x = i * G, z = k * G, dx = x - isl.x, dz = z - isl.z, d = Math.hypot(dx, dz), hub = isl.id === 'hub', pit = hub && d < 21.5;
    if (d < isl.r * 1.2) {
      const g = this.col.ground(x, isl.y + 1.7, z, pit ? 8.5 : 3.1);
      if (g && g.ny > 0.72) {
        const v = this.v.set(x, g.y + 0.03, z); this.col.resolve(v, R, H); const off = Math.hypot(v.x - x, v.z - z), up = v.y - g.y;
        if (off < (pit ? 0.4 : 0.1) && up < 0.6) {
          let c = 1; if (!pit) { v.set(x, g.y + 0.03, z); this.col.resolve(v, 1.05, H); if (Math.hypot(v.x - x, v.z - z) > 0.12) c += 1.1; }
          const paved = hub ? d < 34 : (isl.plazas ?? []).some((p) => Math.hypot(dx - p.x, dz - p.z) < p.r); if (!paved && pathDistance(isl, dx, dz) > 0.6) c += 0.4; if (pit) c += 0.8;
          e = { i, k, x, y: g.y, z, c };
        }
      }
    }
    M.set(q, e); return e;
  }
  step(isl, a, b) { return Math.abs(a.y - b.y) < (isl.id === 'hub' ? 0.95 : 0.55); }
  near(isl, x, z) { const i0 = Math.round(x / G), k0 = Math.round(z / G); for (let r = 0; r < 9; r++) { let best = null, d = 1e9; for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) { if (Math.max(Math.abs(i), Math.abs(k)) !== r) continue; const c = this.cell(isl, i0 + i, k0 + k); if (c) { const q = Math.hypot(c.x - x, c.z - z); if (q < d) { d = q; best = c; } } } if (best) return best; } return null; }

  /** Search inside one island. goal: { x, z, r }, reached within r. Yields now and then so the work can be spread over frames. */
  *inside(isl, from, goal) {
    const s = this.near(isl, from.x, from.z); if (!s) return null; const open = new Heap(), best = new Map(), h = (c) => Math.max(0, Math.hypot(c.x - goal.x, c.z - goal.z) - goal.r); best.set(s, [0, null]); open.push(h(s), s); const shut = new Set(); let n = 0, end = null;
    while (open.size) {
      const c = open.pop(); if (shut.has(c)) continue; shut.add(c); if (h(c) <= 0) { end = c; break; } const g0 = best.get(c)[0]; if (++n % 24 === 0) yield;
      for (const [di, dk] of DIRS) {
        const e = this.cell(isl, c.i + di, c.k + dk); if (!e || shut.has(e) || !this.step(isl, c, e)) continue; if (di && dk) { const a = this.cell(isl, c.i + di, c.k), b = this.cell(isl, c.i, c.k + dk); if (!a || !b) continue; }
        const g = g0 + G * (di && dk ? 1.4142 : 1) * (c.c + e.c) / 2, was = best.get(e); if (was && was[0] <= g) continue; best.set(e, [g, c]); open.push(g + h(e), e);
      }
    }
    if (!end) return null; const P = []; for (let c = end; c; c = best.get(c)[1]) P.push(c); P.reverse(); yield; return this.ease(isl, P, best);
  }
  price(isl, a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.45)); let s = 0, was = null; for (let i = 0; i <= n; i++) { const t = i / n, c = this.cell(isl, Math.round((a.x + (b.x - a.x) * t) / G), Math.round((a.z + (b.z - a.z) * t) / G)); if (!c || (was && !this.step(isl, was, c))) return Infinity; was = c; s += c.c; } return (s / (n + 1)) * d; }
  /** Takes the grid out of the line: straight where the ground allows it, with rounded turns. */
  ease(isl, P, best) {
    const K = [P[0]]; for (let i = 0; i < P.length - 1;) { let j = Math.min(P.length - 1, i + 45); while (j > i + 1 && this.price(isl, P[i], P[j]) > best.get(P[j])[0] - best.get(P[i])[0] + 0.25) j--; K.push(P[j]); i = j; }
    let L = []; K.forEach((p, i) => { if (!i) { L.push({ x: p.x, z: p.z }); return; } const a = K[i - 1], n = Math.max(1, Math.round(Math.hypot(p.x - a.x, p.z - a.z) / 0.9)); for (let q = 1; q <= n; q++) L.push({ x: a.x + ((p.x - a.x) * q) / n, z: a.z + ((p.z - a.z) * q) / n }); });
    for (let it = 0; it < 14; it++) for (let i = 1; i < L.length - 1; i++) { const x = (L[i - 1].x + 2 * L[i].x + L[i + 1].x) / 4, z = (L[i - 1].z + 2 * L[i].z + L[i + 1].z) / 4, c = this.cell(isl, Math.round(x / G), Math.round(z / G)); if (c && c.c < 2) { L[i].x = x; L[i].z = z; } }
    return L.map((p) => { const c = this.cell(isl, Math.round(p.x / G), Math.round(p.z / G)); return { x: p.x, y: c?.y ?? isl.y, z: p.z }; });
  }

  /** Where a bridge meets an island, a step inside the rim. */
  gate(id, br) { const isl = byId[id], p = br.a === id ? br.p0 : br.p1, d = Math.hypot(p.x - isl.x, p.z - isl.z), k = (d - 1.6) / d; return { x: isl.x + (p.x - isl.x) * k, y: isl.y, z: isl.z + (p.z - isl.z) * k }; }
  /** The middle of a bridge from metre s0 to s1, counted from its island a. */
  span(br, s0, s1) { const f = this.frames[`${br.a}-${br.b}`], L = Math.hypot(br.p1.x - br.p0.x, br.p1.z - br.p0.z), n = Math.max(1, Math.round(Math.abs(s1 - s0) / 1.2)), out = []; for (let i = 0; i <= n; i++) { const s = Math.min(L, Math.max(0, s0 + ((s1 - s0) * i) / n)), t = s / L, x = br.p0.x + (br.p1.x - br.p0.x) * t, z = br.p0.z + (br.p1.z - br.p0.z) * t, y = f?.y ? this.v.set(0, f.y(s), s).applyMatrix4(f.m).y : br.p0.y + (br.p1.y - br.p0.y) * t, g = this.col.ground(x, y + 1, z, 2.4); out.push({ x, y: g?.y ?? y, z, gap: !g }); } return out; }

  /** Island or bridge under a position. */
  locate(p) {
    for (const i of ISLANDS) { let r = i.r; const d = Math.hypot(p.x - i.x, p.z - i.z); if (d < r * 0.92 && Math.abs(p.y - i.y) < 30) return { isl: i }; }
    let best = null, bd = 9; for (const br of BRIDGES) { const dx = br.p1.x - br.p0.x, dz = br.p1.z - br.p0.z, L = Math.hypot(dx, dz), s = ((p.x - br.p0.x) * dx + (p.z - br.p0.z) * dz) / L, o = Math.abs((p.x - br.p0.x) * dz - (p.z - br.p0.z) * dx) / L; if (s > -2 && s < L + 2 && o < bd) { bd = o; best = { br, s: Math.min(L, Math.max(0, s)), L }; } }
    if (best) return best; return { isl: ISLANDS.reduce((a, i) => (Math.hypot(p.x - i.x, p.z - i.z) - i.r < Math.hypot(p.x - a.x, p.z - a.z) - a.r ? i : a)) };
  }
  /** Shortest chain of bridges between two islands. Returns [{ id, br }], br being the bridge taken from id. */
  chain(from, to, at) {
    let best = null; const go = (id, p, cost, path, seen) => { if (best && cost >= best.cost) return; if (id === to) { best = { cost, path: [...path, { id }] }; return; } for (const br of BRIDGES) { if (br.a !== id && br.b !== id) continue; const n = br.a === id ? br.b : br.a; if (seen.includes(n)) continue; const a = this.gate(id, br), b = this.gate(n, br); go(n, b, cost + Math.hypot(a.x - p.x, a.z - p.z) + Math.hypot(b.x - a.x, b.z - a.z), [...path, { id, br }], [...seen, n]); } }; go(from, at, 0, [], [from]); return best;
  }
  /** The whole way from a position to { id, x, z, r }. Yields while it works, returns points or null. */
  *find(p, goal) {
    const at = this.locate(p), out = []; let from = { x: p.x, y: p.y, z: p.z }, id;
    if (at.br) {
      const { br, s, L } = at, a = this.chain(br.a, goal.id, this.gate(br.a, br)), b = this.chain(br.b, goal.id, this.gate(br.b, br)), back = (a?.cost ?? 1e9) + s < (b?.cost ?? 1e9) + L - s; id = back ? br.a : br.b; out.push(...this.span(br, s, back ? 0 : L)); from = this.gate(id, br);
    } else id = at.isl.id;
    const way = this.chain(id, goal.id, from); if (!way) return null;
    for (const leg of way.path) {
      const isl = byId[leg.id], to = leg.br ? { ...this.gate(leg.id, leg.br), r: 0.9 } : goal, k = `${leg.id}:${from.x.toFixed(1)},${from.z.toFixed(1)}>${to.x.toFixed(1)},${to.z.toFixed(1)}`; let part = this.legs.get(k);
      if (!part) { part = yield* this.inside(isl, from, to); if (!part) return null; if (out.length) this.legs.set(k, part); } out.push(...part);
      if (leg.br) { const { br } = leg, L = Math.hypot(br.p1.x - br.p0.x, br.p1.z - br.p0.z), fwd = br.a === leg.id; out.push(...this.span(br, fwd ? 0 : L, fwd ? L : 0)); from = this.gate(fwd ? br.b : br.a, br); }
    }
    return out;
  }
}
