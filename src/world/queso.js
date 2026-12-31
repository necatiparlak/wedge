// The QUESO alphabet as canvas drawings and as solids. Outlines come from the typeface itself (tools/prepare_content.py).
import { QUESO } from '../content/shapes/queso.js';
import { Soup, prismSoup } from './kit.js';

const paths = new Map();
const path = (ch) => { let p = paths.get(ch); if (p) return p; p = new Path2D(); for (const { p: o, h } of QUESO[ch].s) for (const c of [o, ...h]) { c.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); } paths.set(ch, p); return p; };
export const has = (ch) => ch in QUESO, width = (ch) => QUESO[ch].w;

/** Fills one letter, centred on (cx, cy). cap: cap height in pixels. */
export function drawGlyph(g, ch, cx, cy, cap) { g.save(); g.translate(cx - (width(ch) * cap) / 2, cy + cap / 2); g.scale(cap, -cap); g.fill(path(ch), 'evenodd'); g.restore(); }

/** Solid letter: baseline at y = 0, centred in x, cap height s. */
export function glyphSoup(ch, s, depth, c = 0) {
  const out = new Soup(), m = ([x, y]) => [(x - width(ch) / 2) * s, y * s];
  for (const { p, h } of QUESO[ch].s) { const q = prismSoup(p.map(m), depth, c, h.map((k) => k.map(m))); out.p.push(...q.p); out.n.push(...q.n); out.u.push(...q.u); } return out;
}
