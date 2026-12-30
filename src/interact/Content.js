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
  constructor(renderer, mats) { this.mats = mats; this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); this.renderer = renderer; this.cache = new Map(); this.queue = Promise.resolve();
    this.loader = new THREE.ImageBitmapLoader(); this.loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); // decoded away from the main thread
  }
  /** Files reach the GPU one at a time, so arriving work never stalls a frame. */
  upload(map, image) { map.dispose(); map.image = image; map.flipY = false; map.needsUpdate = true; return (this.queue = this.queue.then(() => { this.renderer.initTexture(map); return new Promise((r) => setTimeout(r, 24)); })); }
  /** Gives a copy under examination its full-size artwork. Call the returned function to free it again. */
  sharpen(obj) {
    let open = true; const made = [], by = new Map(); obj.traverse((m) => { const hi = m.material?.userData?.hi; if (hi) by.set(m.material, [...(by.get(m.material) ?? []), m]); });
    for (const [old, meshes] of by) this.loader.loadAsync(ROOT + old.userData.hi).then((image) => {
      if (!open) { image.close?.(); return; } const map = new THREE.Texture(image); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = this.aniso; map.needsUpdate = true; this.renderer.initTexture(map);
      const mat = old.clone(); mat.onBeforeCompile = old.onBeforeCompile; mat.customProgramCacheKey = old.customProgramCacheKey; mat.map = map; if (old.emissiveMap) mat.emissiveMap = map; for (const m of meshes) m.material = mat; made.push(() => { map.dispose(); mat.dispose(); image.close?.(); });
    }).catch(() => console.warn(`Could not load ${old.userData.hi}`));
    return () => { open = false; for (const f of made) f(); };
  }
  /** Returns { map, aspect, ready }. The placeholder is replaced in place once the file has loaded. */
  texture(item) {
    const key = item.file ?? item.path; let e = this.cache.get(key); if (e) return e;
    const map = new THREE.CanvasTexture(item.file ? Object.assign(document.createElement('canvas'), { width: 1, height: 1 }) : placeholder(item.path, item.width, item.height)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = this.aniso;
    e = { map, aspect: item.width / item.height, placeholder: !item.file, ready: Promise.resolve() }; this.cache.set(key, e);
    if (item.file) e.ready = this.loader.loadAsync(ROOT + item.file).then((image) => this.upload(map, image)).catch(() => { console.warn(`Could not load ${item.file}`); map.dispose(); map.flipY = true; map.image = placeholder(`missing: ${item.file}`, item.width, item.height); map.needsUpdate = true; });
    return e;
  }
  /** Artwork stays readable in shade: part of it is self-lit, the rest takes the light of the place. */
  material(item, o = {}) { const { map } = this.texture(item); const m = new THREE.MeshStandardMaterial({ name: `art_${item.path}`, map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: o.glow ?? 0.32, color: 0xb4b4b4, roughness: 0.62, side: o.side ?? THREE.FrontSide }); m.userData.hi = item.hi; return m; }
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
