// Static triangle collider in a 2D hash grid, with a vertical capsule solver.
const CELL = 2, MAX_STAMP = 2 ** 31 - 2;

export class CollisionWorld {
  constructor(soups) {
    this.groups = {}; const n = soups.reduce((s, a) => s + a.length, 0), T = (this.t = new Float32Array(n)); let o = 0;
    for (const s of soups) { for (let i = 0; i < s.length; i++) T[o + i] = s[i]; if (s.group) (this.groups[s.group] ??= []).push([o / 9, (o + s.length) / 9]); o += s.length; }
    this.count = n / 9; this.y0 = new Float32Array(this.count); this.y1 = new Float32Array(this.count); this.nrm = new Float32Array(this.count * 3);
    this.off = new Uint8Array(this.count); this.stamp = new Int32Array(this.count); this.tick = 0; this.cells = new Map();
    for (let i = 0; i < this.count; i++) this.insert(i);
    for (const [k, v] of this.cells) this.cells.set(k, Int32Array.from(v));
    this.hit = { grounded: false, nx: 0, ny: 1, nz: 0, ceiling: false, depth: 0 };
  }
  /** Switches a named set of triangles on or off. A soup carries its name in soup.group. */
  enable(group, on) { for (const [a, b] of this.groups[group] ?? []) this.off.fill(on ? 0 : 1, a, b); }
  insert(i) {
    const T = this.t, k = i * 9, ax = T[k], ay = T[k + 1], az = T[k + 2], bx = T[k + 3], by = T[k + 4], bz = T[k + 5], cx = T[k + 6], cy = T[k + 7], cz = T[k + 8];
    this.y0[i] = Math.min(ay, by, cy); this.y1[i] = Math.max(ay, by, cy);
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1; this.nrm.set([nx / l, ny / l, nz / l], i * 3);
    const x0 = Math.floor(Math.min(ax, bx, cx) / CELL), x1 = Math.floor(Math.max(ax, bx, cx) / CELL), z0 = Math.floor(Math.min(az, bz, cz) / CELL), z1 = Math.floor(Math.max(az, bz, cz) / CELL);
    // Cull cells the triangle's edges never reach
    const E = [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]], area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), sg = Math.sign(area), big = (x1 - x0) * (z1 - z0) > 4;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      if (big) {
        let out = false; const mx = (x + 0.5) * CELL, mz = (z + 0.5) * CELL, r = CELL * 0.71 + 0.05;
        for (const [px, pz, qx, qz] of E) { const ex = qx - px, ez = qz - pz, el = Math.hypot(ex, ez); if (el < 1e-6) continue; const d = (ex * (mz - pz) - ez * (mx - px)) / el; if (Math.abs(area) < 1e-6 ? Math.abs(d) > r : d * sg < -r) { out = true; break; } }
        if (out) continue;
      }
      const key = (x + 4096) * 8192 + z + 4096, c = this.cells.get(key); c ? c.push(i) : this.cells.set(key, [i]);
    }
  }
  cell(x, z) { return this.cells.get((x + 4096) * 8192 + z + 4096); }

  /** Pushes a capsule (feet at p, radius r, height h) out of the world. Mutates p; returns contact info. */
  resolve(p, r, h) {
    const H = this.hit; H.grounded = false; H.ceiling = false; H.depth = 0; H.ny = 0;
    for (let it = 0; it < 5; it++) {
      let moved = false; if (++this.tick > MAX_STAMP) { this.tick = 1; this.stamp.fill(0); }
      const x0 = Math.floor((p.x - r) / CELL), x1 = Math.floor((p.x + r) / CELL), z0 = Math.floor((p.z - r) / CELL), z1 = Math.floor((p.z + r) / CELL);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const c = this.cell(x, z); if (!c) continue;
        for (let q = 0; q < c.length; q++) {
          const i = c[q]; if (this.off[i] || this.stamp[i] === this.tick) continue; this.stamp[i] = this.tick;
          if (this.y0[i] > p.y + h || this.y1[i] < p.y) continue;
          const d = this.closest(i, p.x, p.y + r, p.y + h - r, p.z); if (d >= r) continue;
          let dx = this.sx - this.tx, dy = this.sy - this.ty, dz = this.sz - this.tz;
          if (d < 1e-5) { const k = i * 3, m = this.nrm; const T = this.t, s = Math.sign((p.x - T[i * 9]) * m[k] + (p.y + h * 0.5 - T[i * 9 + 1]) * m[k + 1] + (p.z - T[i * 9 + 2]) * m[k + 2]) || 1; dx = m[k] * s; dy = m[k + 1] * s; dz = m[k + 2] * s; } else { dx /= d; dy /= d; dz /= d; }
          const pen = r - d; if (pen < 1e-5) continue;
          if (dy > 0.66) { H.grounded = true; if (dy > H.ny) { H.nx = dx; H.ny = dy; H.nz = dz; } p.y += pen / dy; } // stand on slopes instead of sliding
          else { if (dy < -0.66) H.ceiling = true; p.x += dx * pen; p.y += dy < 0 ? dy * pen : 0; p.z += dz * pen; if (dy > 0) { const l = Math.hypot(dx, dz) || 1; p.x += (dx / l) * pen * dy * 0.3; p.z += (dz / l) * pen * dy * 0.3; } }
          H.depth = Math.max(H.depth, pen); if (pen > 1e-3) moved = true;
        }
      }
      if (!moved) break;
    }
    return H;
  }

  /** Highest surface under (x, z) between y and y - dist, or null. */
  ground(x, y, z, dist) {
    const c = this.cell(Math.floor(x / CELL), Math.floor(z / CELL)); if (!c) return null; let best = -Infinity, bi = -1; const T = this.t;
    for (let q = 0; q < c.length; q++) {
      const i = c[q], ny = Math.abs(this.nrm[i * 3 + 1]); if (this.off[i] || ny < 0.05 || this.y0[i] > y || this.y1[i] < y - dist) continue;
      const k = i * 9, ax = T[k], az = T[k + 2], bx = T[k + 3] - ax, bz = T[k + 5] - az, cx = T[k + 6] - ax, cz = T[k + 8] - az, d = bx * cz - bz * cx, px = x - ax, pz = z - az;
      const u = (px * cz - pz * cx) / d, v = (bx * pz - bz * px) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const h = T[k + 1] + u * (T[k + 4] - T[k + 1]) + v * (T[k + 7] - T[k + 1]); if (h <= y && h >= y - dist && h > best) { best = h; bi = i; }
    }
    return bi < 0 ? null : { y: best, ny: Math.abs(this.nrm[bi * 3 + 1]) };
  }

  /** Distance to the first surface along a unit direction, or null. */
  ray(o, d, max) {
    const T = this.t, n = Math.max(1, Math.ceil(max / CELL)); let best = max, hit = false; if (++this.tick > MAX_STAMP) { this.tick = 1; this.stamp.fill(0); }
    for (let k = 0; k <= n; k++) {
      const t0 = (k / n) * max; if (t0 > best + CELL) break; const X = Math.floor((o.x + d.x * t0) / CELL), Z = Math.floor((o.z + d.z * t0) / CELL);
      for (let x = X - 1; x <= X + 1; x++) for (let z = Z - 1; z <= Z + 1; z++) {
        const c = this.cell(x, z); if (!c) continue;
        for (let q = 0; q < c.length; q++) {
          const i = c[q]; if (this.off[i] || this.stamp[i] === this.tick) continue; this.stamp[i] = this.tick;
          const j = i * 9, m = i * 3, nx = this.nrm[m], ny = this.nrm[m + 1], nz = this.nrm[m + 2], den = nx * d.x + ny * d.y + nz * d.z; if (Math.abs(den) < 1e-7) continue;
          const t = ((T[j] - o.x) * nx + (T[j + 1] - o.y) * ny + (T[j + 2] - o.z) * nz) / den; if (t < 0 || t >= best) continue;
          if (inside(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t, T[j], T[j + 1], T[j + 2], T[j + 3], T[j + 4], T[j + 5], T[j + 6], T[j + 7], T[j + 8], nx, ny, nz)) { best = t; hit = true; }
        }
      }
    }
    return hit ? best : null;
  }
  closest(i, x, y0, y1, z) {
    const T = this.t, k = i * 9, ax = T[k], ay = T[k + 1], az = T[k + 2], bx = T[k + 3], by = T[k + 4], bz = T[k + 5], cx = T[k + 6], cy = T[k + 7], cz = T[k + 8]; let best = Infinity;
    const set = (d, sy, tx, ty, tz) => { if (d < best) { best = d; this.sx = x; this.sy = sy; this.sz = z; this.tx = tx; this.ty = ty; this.tz = tz; } };
    // Axis piercing the face
    const m = i * 3, nx = this.nrm[m], ny = this.nrm[m + 1], nz = this.nrm[m + 2];
    if (Math.abs(ny) > 1e-5) { const y = ay - (nx * (x - ax) + nz * (z - az)) / ny; if (y >= y0 && y <= y1) { const dd = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / dd, v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / dd; if (u >= 0 && v >= 0 && u + v <= 1) { set(0, y, x, y, z); return 0; } } }
    // Both ends against the face, then the axis against each edge
    for (const sy of [y0, y1]) { const s = (x - ax) * nx + (sy - ay) * ny + (z - az) * nz, qx = x - s * nx, qy = sy - s * ny, qz = z - s * nz;
      if (inside(qx, qy, qz, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz)) set(Math.abs(s), sy, qx, qy, qz); }
    edge(ax, ay, az, bx, by, bz); edge(bx, by, bz, cx, cy, cz); edge(cx, cy, cz, ax, ay, az);
    return best;
    function edge(px, py, pz, qx, qy, qz) {
      const ex = qx - px, ey = qy - py, ez = qz - pz, h2 = ex * ex + ez * ez, l2 = h2 + ey * ey; if (l2 < 1e-12) return;
      let t = h2 > 1e-9 ? ((x - px) * ex + (z - pz) * ez) / h2 : 0.5; t = t < 0 ? 0 : t > 1 ? 1 : t; let y = py + ey * t, sy = y < y0 ? y0 : y > y1 ? y1 : y;
      if (sy !== y || h2 <= 1e-9) { t = ((x - px) * ex + (sy - py) * ey + (z - pz) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; y = py + ey * t; sy = y < y0 ? y0 : y > y1 ? y1 : y; }
      const tx = px + ex * t, tz = pz + ez * t; set(Math.hypot(x - tx, sy - y, z - tz), sy, tx, y, tz);
    }
  }
}

function inside(px, py, pz, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz) {
  const s = (ux, uy, uz, vx, vy, vz) => { const ex = vx - ux, ey = vy - uy, ez = vz - uz, qx = px - ux, qy = py - uy, qz = pz - uz; return (ey * qz - ez * qy) * nx + (ez * qx - ex * qz) * ny + (ex * qy - ey * qx) * nz; };
  return s(ax, ay, az, bx, by, bz) >= -1e-9 && s(bx, by, bz, cx, cy, cz) >= -1e-9 && s(cx, cy, cz, ax, ay, az) >= -1e-9;
}
