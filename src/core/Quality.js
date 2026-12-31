// How much the world may ask of a machine: detail levels, the first guess, and a resolution that follows the frame rate.
//   pixels  upper limit of the drawn area, so a 4K screen does not cost four times as much
//   lite    ground materials from assets/textures/lite (half size)
//   tiny    parts smaller than this many pixels are not drawn
//   far     size of the works on distant islands, in pixels;  art  the same close by (0: as it is); examined work always loads its own full file up to `hi`
export const LEVELS = {
  high: { msaa: 4, ao: true, shadow: 8192, grass: 1, dpr: 1.5, pixels: 3.7e6, lite: false, far: 0.45e6, tiny: 2, art: 0, hi: 0 },
  medium: { msaa: 2, ao: true, shadow: 4096, grass: 0.55, dpr: 1.25, pixels: 2.1e6, lite: true, far: 0.3e6, tiny: 3.5, art: 1.4e6, hi: 9e6 },
  low: { msaa: 0, ao: false, shadow: 2048, grass: 0.2, dpr: 1.25, pixels: 1.1e6, lite: true, far: 0.18e6, tiny: 6, art: 0.6e6, hi: 4e6 },
};
const ORDER = ['low', 'medium', 'high'];
export const below = (name) => ORDER[Math.max(0, ORDER.indexOf(name) - 1)];

export const store = {
  get: (k, d) => { try { return localStorage.getItem(`wedge.${k}`) ?? d; } catch { return d; } },
  set: (k, v) => { try { v === null ? localStorage.removeItem(`wedge.${k}`) : localStorage.setItem(`wedge.${k}`, v); } catch { /* private mode */ } },
};

/** A first guess from the graphics processor and the memory of the machine. The frame rate corrects it later. */
export function guess(renderer, phone) {
  if (phone) return 'low'; const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), name = `${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`, mem = navigator.deviceMemory ?? 8;
  if (/swiftshader|llvmpipe|basic render|software/i.test(name) || mem < 4) return 'low';
  const strong = /\b(RTX|GTX 1[06]|GTX 9[78]|Quadro|RX ?[5-9]\d{3}|RX ?Vega|Arc\(?T?M?\)? ?A\d|Apple M\d|Radeon Pro)/i.test(name);
  return strong && mem >= 8 ? 'high' : 'medium';
}

/**
 * Resolution follows the frame rate in a few fixed steps. It goes down after two slow spells, and up again only after a long
 * calm one; a step up that turns out too heavy is not tried again for a while. That way the picture never swings back and forth.
 */
export class Pace {
  constructor({ onScale, onFloor }) { this.steps = [1, 0.88, 0.77, 0.68, 0.6]; this.i = 0; this.onScale = onScale; this.onFloor = onFloor; this.ms = 0; this.reset(); this.patience = 8; this.fixed = false; }
  get scale() { return this.steps[this.i]; }
  reset() { this.acc = this.n = this.slow = this.calm = 0; this.skip = 30; }
  frame(raw) {
    if (this.fixed || raw > 0.4) return; if (this.skip > 0) { this.skip--; return; } this.acc += raw; if (++this.n < 60) return;
    const ms = (this.ms = (this.acc / this.n) * 1000); this.acc = this.n = 0;
    if (ms > 21.5) {
      this.calm = 0; if (++this.slow < 2) return; this.slow = 0; if (this.raised) { this.patience = Math.min(120, this.patience * 2); this.raised = false; } this.first ??= ms;
      if (this.i < this.steps.length - 1) { this.i++; this.skip = 20; this.onScale(); return; }
      // The smallest picture is still slow. If shrinking changed nothing, something else holds the rate (a power saver, a busy machine): sharpness comes back.
      if (ms > this.first * 0.93 && ms < 36) { this.i = 0; this.fixed = true; this.onScale(); return; } if (ms > 27 && !this.asked) { this.asked = true; this.first = undefined; this.onFloor(); this.skip = 60; }
    } else if (ms < 17.6) { this.slow = 0; this.first = undefined; if (++this.calm > this.patience && this.i > 0) { this.calm = 0; this.i--; this.raised = true; this.skip = 20; this.onScale(); } } else { this.slow = 0; this.calm = 0; }
  }
}
