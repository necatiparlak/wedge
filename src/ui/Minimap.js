// The radar in the corner. The visitor stays in the middle, the world turns and slides underneath.
// The ground is painted once from the outlines, path masks and colliders of the real world; a frame only copies a piece of it.
import { ISLANDS, BRIDGES, byId, outline } from '../world/layout.js';

const $ = (s) => document.querySelector(s), TAU = Math.PI * 2, HOT = '#ff6a33', IVORY = '243,240,234', HALF = 204; // metres from the middle of the world to the edge of the painting
const NEAR = 46, WIDE = 104, RIM = 8; // metres shown from the middle to the frame, close and wide; pixels kept free for the arrow outside the frame
const NAMES = { block: 'JUNIOR CRIME', hub: 'THE FORUM', light: 'THE FORUM' };
const turn = (a) => a - TAU * Math.round(a / TAU);

export class Minimap {
  constructor({ progress, player, guide, world, low }) {
    Object.assign(this, { progress, player, guide, world }); this.el = $('#map'); this.c = $('#map canvas'); this.cap = $('#map span'); this.g = this.c.getContext('2d');
    this.wide = false; this.reach = NEAR; this.yaw = player.yaw; this.x = player.p.x; this.z = player.p.z; this.k = low ? 2 : 3; this.paint();
    this.el.addEventListener('click', () => this.toggle());
  }
  /** A look at the neighbourhood, or a little further. */
  toggle() { this.wide = !this.wide; this.el.setAttribute('aria-pressed', this.wide); }

  /** The whole world from above, in a few quiet colours. */
  paint() {
    const { k } = this, c = (this.base = document.createElement('canvas')), g = c.getContext('2d'), P = (x) => (x + HALF) * k; c.width = c.height = HALF * 2 * k; g.lineJoin = 'round';
    const shape = (i, grow = 0) => { g.beginPath(); for (let n = 0; n < 120; n++) { const a = (n / 120) * TAU, u = Math.sin(a), v = Math.cos(a), r = outline(i, u, v) + grow; g.lineTo(P(i.x + u * r), P(i.z + v * r)); } g.closePath(); };
    const tile = document.createElement('canvas'), t = tile.getContext('2d');
    for (const i of ISLANDS) {
      shape(i); g.fillStyle = '#7d9463'; g.fill(); g.save(); g.clip();
      shape(i, -1); g.strokeStyle = 'rgba(58,74,48,.35)'; g.lineWidth = 7 * k; g.stroke(); // the rim falls away
      const { N, half, data } = this.world.masks[i.id].userData, img = t.createImageData((tile.width = tile.height = N), N), d = img.data;
      for (let q = 0; q < N * N * 4; q += 4) { const path = data[q] / 255, built = data[q + 1] / 255, a = Math.max(path, built * 0.75); d[q] = 221; d[q + 1] = 210; d[q + 2] = 186; d[q + 3] = a * 255; }
      t.putImageData(img, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(tile, P(i.x - half), P(i.z - half), half * 2 * k, half * 2 * k); g.restore();
    }
    const O = P(0); for (const [r, s] of [[15, '#cfc3a9'], [9, '#c2b59a']]) { g.beginPath(); g.arc(O, O, r * k, 0, TAU); g.fillStyle = s; g.fill(); g.lineWidth = 0.6 * k; g.strokeStyle = 'rgba(92,82,66,.6)'; g.stroke(); } // the Forum steps down to its middle
    this.stones(g, k);
    for (const b of BRIDGES) for (const [w, s] of [[b.width + 1.3, 'rgba(62,60,58,.55)'], [b.width, '#e2d8c2']]) { g.strokeStyle = s; g.lineWidth = w * k; g.beginPath(); g.moveTo(P(b.p0.x), P(b.p0.z)); g.lineTo(P(b.p1.x), P(b.p1.z)); g.stroke(); }
    for (const i of ISLANDS) { shape(i); g.strokeStyle = 'rgba(250,247,238,.8)'; g.lineWidth = 0.7 * k; g.stroke(); }
  }
  /** Walls and roofs: the upper faces of everything solid as a height field, shaded by height and drawn in at the edges. */
  stones(g, k) {
    const { t: T, y1, nrm, count } = this.player.col, W = HALF * 2 * k, H = new Float32Array(W * W);
    for (let n = 0; n < count; n++) {
      if (Math.abs(nrm[n * 3 + 1]) < 0.3) continue; const o = n * 9, wx = T[o], wz = T[o + 2]; let isl = null; for (const i of ISLANDS) if ((wx - i.x) ** 2 + (wz - i.z) ** 2 < i.r * i.r) { isl = i; break; } if (!isl) continue; const h = y1[n] - isl.y; if (h < 1.4) continue;
      const ax = (wx + HALF) * k, ay = (wz + HALF) * k, bx = (T[o + 3] + HALF) * k, by = (T[o + 5] + HALF) * k, cx = (T[o + 6] + HALF) * k, cy = (T[o + 8] + HALF) * k, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-3) continue;
      const X0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), X1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), Y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), Y1 = Math.min(W - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area; if (u >= -0.001 && v >= -0.001 && u + v <= 1.001 && h > H[y * W + x]) H[y * W + x] = h; }
    }
    const c = document.createElement('canvas'), q = c.getContext('2d'), img = q.createImageData((c.width = c.height = W), W), d = img.data;
    for (let y = 1; y < W - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, h = H[i]; if (!h) continue; const edge = Math.min(H[i - 1], H[i + 1], H[i - W], H[i + W]) < h - 0.8, s = Math.min(1, (h - 1.4) / 12), e = edge ? 0.62 : 1; d[i * 4] = (178 - 58 * s) * e; d[i * 4 + 1] = (173 - 55 * s) * e; d[i * 4 + 2] = (166 - 38 * s) * e; d[i * 4 + 3] = 255;
    }
    q.putImageData(img, 0, 0); g.drawImage(c, 0, 0);
  }
  update(t, dt, busy) {
    const hide = this.world.state.away || busy; if (hide !== this.hidden) { this.hidden = hide; this.el.classList.toggle('off', hide); } if (hide) return;
    const { g, player: { p, yaw }, guide } = this, s = this.c.clientWidth, d = Math.min(2, devicePixelRatio || 1), px = Math.round(s * d); if (!s) return; if (this.c.width !== px) this.c.width = this.c.height = px;
    // Follow softly, but never trail behind a respawn
    const ease = (r) => 1 - Math.exp(-dt * r), e = Math.hypot(p.x - this.x, p.z - this.z) > 9 ? 1 : ease(20); this.x += (p.x - this.x) * e; this.z += (p.z - this.z) * e; this.yaw += turn(yaw - this.yaw) * ease(9); this.reach += ((this.wide ? WIDE : NEAR) - this.reach) * ease(7);
    const m = s / 2, R = m - RIM, q = R / this.reach, cos = Math.cos(this.yaw), sin = Math.sin(this.yaw), goal = guide.goal(); // forward is up
    const at = (x, z) => { const a = x - this.x, b = z - this.z; return [(a * cos - b * sin) * q, (a * sin + b * cos) * q]; };
    g.setTransform(d, 0, 0, d, m * d, m * d); g.clearRect(-m, -m, s, s); g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
    g.fillStyle = 'rgba(176,192,208,.42)'; g.fillRect(-m, -m, s, s); // open air
    g.save(); g.transform(q * cos, q * sin, -q * sin, q * cos, 0, 0); g.imageSmoothingQuality = 'high'; const w = this.reach * 1.03, K = this.k, B = this.base.width, x0 = Math.max(0, (this.x - w + HALF) * K), y0 = Math.max(0, (this.z - w + HALF) * K), x1 = Math.min(B, (this.x + w + HALF) * K), y1 = Math.min(B, (this.z + w + HALF) * K);
    if (x1 > x0 && y1 > y0) g.drawImage(this.base, x0, y0, x1 - x0, y1 - y0, x0 / K - HALF - this.x, y0 / K - HALF - this.z, (x1 - x0) / K, (y1 - y0) / K); g.restore();
    this.route(goal, at, R);
    for (const id in guide.stones) { if (id === goal) continue; const o = guide.stones[id], [x, y] = at(o.x, o.z); if (Math.hypot(x, y) > R) continue; if (this.progress.done.has(id)) this.tick(x, y); else { g.beginPath(); g.arc(x, y, 1.9, 0, TAU); g.fillStyle = `rgba(${IVORY},.95)`; g.fill(); g.lineWidth = 0.8; g.strokeStyle = 'rgba(40,40,46,.6)'; g.stroke(); } }
    const target = guide.target(goal), [tx, ty] = target ? at(target.x, target.z) : [0, 0], inside = target && Math.hypot(tx, ty) < R - 7; if (inside) this.stone(tx, ty, t); g.restore();
    // Frame: one fine line with a faint shade on either side
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.lineWidth = 3; g.strokeStyle = 'rgba(24,26,32,.22)'; g.stroke(); g.lineWidth = 1.25; g.strokeStyle = `rgba(${IVORY},.92)`; g.stroke();
    if (target && !inside) { g.save(); g.rotate(Math.atan2(ty, tx)); g.translate(R + 1, 0); g.beginPath(); g.moveTo(6, 0); g.lineTo(-3.4, -5); g.lineTo(-1.2, 0); g.lineTo(-3.4, 5); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 2.2; g.strokeStyle = 'rgba(24,26,32,.55)'; g.stroke(); g.fillStyle = HOT; g.fill(); g.restore(); }
    g.save(); g.rotate(-turn(yaw - this.yaw)); g.beginPath(); g.moveTo(0, -7.4); g.lineTo(4.9, 5.4); g.lineTo(0, 2.7); g.lineTo(-4.9, 5.4); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 2.4; g.strokeStyle = 'rgba(24,26,32,.75)'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
    const text = goal ? `NEXT · ${NAMES[goal] ?? byId[goal].name}` : ''; if (text !== this.text) { this.text = text; this.cap.textContent = text; }
  }
  /** The way the orange marks in the ground take, from the visitor to the stone. */
  route(goal, at, R) {
    const { g, guide } = this, L = guide.line; if (!L || L.key !== goal) return; const { points: P, S } = L; g.beginPath(); g.moveTo(0, 0);
    for (let i = 0; i < P.length; i++) { if (S[i] < guide.at + 1) continue; const [x, y] = at(P[i].x, P[i].z); g.lineTo(x, y); }
    g.lineJoin = g.lineCap = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(40,24,18,.32)'; g.stroke(); g.lineWidth = 2.2; g.strokeStyle = HOT; g.stroke();
  }
  /** The next stone: a small wedge in a ring that breathes. */
  stone(x, y, t) {
    const { g } = this, p = 0.5 + 0.5 * Math.sin(t * 2.2); g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, 6.4, 0, TAU); g.fillStyle = 'rgba(28,26,30,.62)'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = HOT; g.stroke();
    g.globalAlpha = 0.55 * (1 - p); g.beginPath(); g.arc(0, 0, 6.8 + p * 4, 0, TAU); g.stroke(); g.globalAlpha = 1; g.beginPath(); g.moveTo(-2.7, -3); g.lineTo(2.8, -3.3); g.lineTo(0.3, 3.8); g.closePath(); g.fillStyle = HOT; g.fill(); g.restore();
  }
  tick(x, y) { const { g } = this; g.beginPath(); g.arc(x, y, 4.6, 0, TAU); g.fillStyle = `rgba(${IVORY},.95)`; g.fill(); g.beginPath(); g.moveTo(x - 2.1, y + 0.1); g.lineTo(x - 0.5, y + 1.8); g.lineTo(x + 2.3, y - 1.6); g.lineWidth = 1.3; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#3b3d45'; g.stroke(); }
}
