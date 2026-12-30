// Small deterministic noise and maths helpers. The world is identical on every load.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
const q = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Value noise in [-1, 1]. */
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const u = q(x - xi), v = q(y - yi), w = q(z - zi);
  const l = lerp;
  return 2 * l(
    l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
    l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
    w) - 1;
}
export const noise2 = (x, y) => noise3(x, y, 0.5);

export function fbm3(x, y, z, oct = 4) {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise3(x, y, z); n += a; a *= 0.5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 5.3; }
  return s / n;
}

/** Tileable RGBA fbm bytes, used by every shader for macro variation and clouds. */
export function noiseBytes(size) {
  const out = new Uint8Array(size * size * 4);
  const wrapNoise = (x, y, p, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = q(x - xi), v = q(y - yi);
    const m = (n) => ((n % p) + p) % p;
    return lerp(lerp(hash(m(xi), m(yi), s), hash(m(xi + 1), m(yi), s), u), lerp(hash(m(xi), m(yi + 1), s), hash(m(xi + 1), m(yi + 1), s), u), v);
  };
  const base = [4, 8, 16, 5];
  for (let c = 0; c < 4; c++) {
    let lo = 9, hi = -9; const buf = new Float32Array(size * size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      let a = 0.5, s = 0, p = base[c];
      for (let o = 0; o < 5; o++) { s += a * wrapNoise((i / size) * p, (j / size) * p, p, c * 31 + o); a *= 0.52; p *= 2; }
      buf[j * size + i] = s; lo = Math.min(lo, s); hi = Math.max(hi, s);
    }
    for (let i = 0; i < buf.length; i++) out[i * 4 + c] = ((buf[i] - lo) / (hi - lo)) * 255;
  }
  return out;
}
