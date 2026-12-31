// Turns manifest entries into textures and panels. Missing work appears as an honest, marked placeholder.
import * as THREE from 'three';
import { boxSoup } from '../world/kit.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ROOT = new URL('../../assets/exhibits/', import.meta.url).href;

function placeholder(label, w, h) {
  const k = 640 / Math.max(w, h), c = document.createElement('canvas'); c.width = Math.max(64, Math.round(w * k)); c.height = Math.max(64, Math.round(h * k)); const g = c.getContext('2d'), W = c.width, H = c.height, s = Math.min(W, H);
  g.fillStyle = '#d9d5cb'; g.fillRect(0, 0, W, H); g.strokeStyle = '#8b877d'; g.lineWidth = Math.max(1, s / 320); g.strokeRect(s * 0.05, s * 0.05, W - s * 0.1, H - s * 0.1); g.beginPath(); g.moveTo(s * 0.05, s * 0.05); g.lineTo(W - s * 0.05, H - s * 0.05); g.moveTo(W - s * 0.05, s * 0.05); g.lineTo(s * 0.05, H - s * 0.05); g.stroke();
  g.fillStyle = '#d9d5cb'; g.fillRect(W * 0.5 - s * 0.36, H * 0.5 - s * 0.14, s * 0.72, s * 0.28); g.fillStyle = '#4a4740'; g.textAlign = 'center'; g.font = `700 ${s * 0.082}px Helvetica, Arial, sans-serif`; g.fillText('PLACEHOLDER', W / 2, H / 2 - s * 0.012);
  g.font = `400 ${s * 0.04}px Helvetica, Arial, sans-serif`; g.fillText(label, W / 2, H / 2 + s * 0.055, s * 0.7); g.fillText(`${w} × ${h}`, W / 2, H / 2 + s * 0.105); return c;
}

export class Content {
  constructor(renderer, mats, quality = {}) { this.mats = mats; this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); this.renderer = renderer; this.cache = new Map(); this.pages = new Map(); this.queue = Promise.resolve(); this.cap = quality.art ?? 0; this.hiCap = quality.hi ?? 0;
    this.far = quality.far ?? 0; this.active = 0; this.open = false; this.clock = 0; this.rank = () => 0; // rank(file): metres to the island a work belongs to
    this.loader = new THREE.ImageBitmapLoader(); this.loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); // decoded away from the main thread
  }
  /** Files reach the GPU one at a time, so arriving work never stalls a frame, and the decoded picture is let go at once. */
  upload(map, image) { return (this.queue = this.queue.then(() => { map.dispose(); map.image = image; map.flipY = false; map.needsUpdate = true; this.renderer.initTexture(map); image.close?.(); return new Promise((r) => setTimeout(r, 24)); })); }
  /** Loads a picture, no larger than `cap` pixels. A dropped connection gets a second chance. */
  async fetch(file, cap, e) {
    let image; try { image = await this.loader.loadAsync(ROOT + file); } catch { await new Promise((r) => setTimeout(r, 1500)); image = await this.loader.loadAsync(`${ROOT}${file}?again`); } const { width: w, height: h } = image, k = cap ? Math.sqrt(cap / (w * h)) : 1; if (e) { e.size ??= [w, h]; e.whole = k > 0.94; } if (k > 0.94) return image;
    try { const small = await createImageBitmap(image, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); image.close?.(); return small; } catch { return image; }
  }
  /**
   * Works live in two sizes. Everywhere: a small one, enough for a distant island. Full size on the islands close by and on the one that
   * comes next, loaded before anybody arrives; it is given back once they are far away again.
   */
  start() { this.open = true; this.stream(9); }
  stream(dt) {
    if (!this.open || (this.clock += dt) < 0.5) return; this.clock = 0;
    for (const e of this.cache.values()) if (e.file) { const d = (e.d = this.rank(e.file)); if (d < 45) e.want = 2; else if (d > 95) e.want = 1; } this.pump();
  }
  pump() {
    while (this.open && this.active < 3) {
      let b = null, best = Infinity; for (const e of this.cache.values()) { if (!e.file || e.busy || e.tier === e.want || e.dead || (e.whole && e.tier)) continue; const k = e.d + (e.tier ? 500 : 0) + (e.want < e.tier ? 1000 : 0); if (k < best) { best = k; b = e; } } if (!b) return;
      const e = b, tier = e.want; e.busy = true; this.active++;
      this.fetch(e.file, tier === 2 ? this.cap * e.wide : this.far, e).then((image) => this.upload(e.map, image)).then(() => { e.tier = tier; }, () => { e.dead = true; if (e.tier) return; console.warn(`Could not load ${e.file}`); const { item, map } = e; map.dispose(); map.flipY = true; map.image = placeholder(`missing: ${e.file}`, item.width, item.height); map.needsUpdate = true; }).finally(() => { e.busy = false; this.active--; e.arrived(); this.pump(); });
    }
  }
  get idle() { return !this.active; }
  /** Pages of an open book: full size, and only the ones around the open spread stay. */
  page(item) { let e = this.pages.get(item.file ?? item.path); if (e) return e; if (!item.file) return this.texture(item); const map = this.blank(); e = { map }; this.pages.set(item.file, e); this.fetch(item.file, this.hiCap && 1.1e6).then((image) => (this.pages.get(item.file) === e ? this.upload(map, image).then(() => { if (this.pages.get(item.file) !== e) map.dispose(); }) : image.close?.())).catch(() => console.warn(`Could not load ${item.file}`)); return e; }
  trim(keep) { const k = new Set(keep.map((i) => i.file)); for (const [f, e] of this.pages) if (!k.has(f)) { e.map.dispose(); this.pages.delete(f); } }
  blank() { const map = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 1, height: 1 })); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = this.aniso; return map; }
  /** Gives a copy under examination its full-size artwork. Call the returned function to free it again. */
  sharpen(obj) {
    let open = true; const made = [], by = new Map(); obj.traverse((m) => { const hi = m.material?.userData?.hi; if (hi) by.set(m.material, [...(by.get(m.material) ?? []), m]); });
    for (const [old, meshes] of by) this.fetch(old.userData.hi, this.hiCap).then((image) => {
      if (!open) { image.close?.(); return; } const map = new THREE.Texture(image); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = this.aniso; map.needsUpdate = true; this.renderer.initTexture(map); image.close?.();
      const mat = old.clone(); mat.onBeforeCompile = old.onBeforeCompile; mat.customProgramCacheKey = old.customProgramCacheKey; mat.map = map; if (old.emissiveMap) mat.emissiveMap = map; for (const m of meshes) m.material = mat; made.push(() => { map.dispose(); mat.dispose(); });
    }).catch(() => console.warn(`Could not load ${old.userData.hi}`));
    return () => { open = false; for (const f of made) f(); };
  }
  /** Returns { map, aspect, ready }. The placeholder is replaced in place once the file has loaded. */
  texture(item) {
    const key = item.file ?? item.path; let e = this.cache.get(key); if (e) return e;
    const map = new THREE.CanvasTexture(item.file ? Object.assign(document.createElement('canvas'), { width: 1, height: 1 }) : placeholder(item.path, item.width, item.height)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = this.aniso;
    e = { map, aspect: item.width / item.height, placeholder: !item.file, ready: Promise.resolve(), file: item.file, item, wide: item.wide ?? 1, tier: 0, want: 1, d: 0 }; this.cache.set(key, e);
    if (item.file) { e.ready = new Promise((done) => { e.arrived = done; }); e.d = this.rank(item.file); if (this.open) this.pump(); }
    return e;
  }
  /** Artwork stays readable in shade: part of it is self-lit, the rest takes the light of the place. */
  material(item, o = {}) { const { map } = this.texture(item); const m = new THREE.MeshStandardMaterial({ name: `art_${item.path}`, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: o.glow ?? 0.32, color: 0xb4b4b4, roughness: 0.62, side: o.side ?? THREE.FrontSide }); m.userData.hi = this.hi(item); return m; }
  /** The file to show while a work is examined: its large version, or its own file where the world shows a reduced one. */
  hi(item) { return item.hi ?? (this.cap ? item.file : null); }
  /** A framed panel of the given height, centred on its origin, facing +Z. Both sides carry the work unless back is false. */
  panel(item, height, o = {}) {
    const { aspect } = this.texture(item), w = height * aspect, t = o.t ?? Math.max(0.02, height * 0.014), f = o.frame ?? height * 0.012, g = new THREE.Group(); g.name = `Panel_${item.path}`;
    const back = new THREE.Mesh(boxSoup(w + 2 * f, height + 2 * f, t, f * 0.3).toGeometry(), this.mats[o.mat ?? 'metal']); back.castShadow = o.shadow !== false; back.receiveShadow = true; g.add(back);
    const geo = new THREE.PlaneGeometry(w, height), m = this.material(item, o); for (const s of o.back === false ? [1] : [1, -1]) { const p = new THREE.Mesh(geo, m); p.position.z = s * (t / 2 + 0.004 + height * 0.0006); if (s < 0) p.rotation.y = Math.PI; g.add(p); }
    g.userData.item = item; return g;
  }
  /** Loads a .glb from assets/exhibits (or any path relative to it) and returns its scene. */
  model(file) { return (this.gltf ??= new GLTFLoader()).loadAsync(ROOT + file).then((g) => g.scene).catch((e) => { console.warn(`Could not load ${file}`, e.message); return new THREE.Group(); }); }
  caption(item, fallback) { return item.title || `${fallback}, placeholder`; }
}
