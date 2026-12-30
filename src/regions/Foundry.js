// Foundry: a cheese that is an alphabet gallery, a pen that never stops drawing, and keys that set a line of type.
// Every letter comes from Glyphs, so the visitor's temporary face is replaced everywhere at once by a font or by SVG files.
import * as THREE from 'three';
import { Region } from './Region.js';
import { MANIFEST } from '../content/manifest.js';
import { cheese, unfinished, PLACE, WALLS, DOOR, TH, H as HIGH } from '../world/cheese.js';
import { trs, prismSoup, boxSoup, tubeSoup, Soup } from '../world/kit.js';
import { shared, fogUniforms, FOG_GLSL } from '../world/atmosphere.js';
import { rng, lerp, clamp } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, ROOT = new URL('../../assets/exhibits/', import.meta.url).href;

/** Letterforms from the manifest: SVG first, then the font, then a neutral system face that is labelled as temporary. */
class Glyphs {
  constructor(def) {
    this.def = def; this.svg = {}; this.family = 'Helvetica, Arial, sans-serif'; this.temporary = !def.font && !Object.keys(def.glyphs).length; const jobs = [];
    if (def.font) jobs.push(new FontFace(def.fontName, `url("${ROOT + def.font}")`).load().then((f) => { document.fonts.add(f); this.family = `"${def.fontName}", ${this.family}`; }).catch(() => console.warn(`Could not load font ${def.font}`)));
    for (const [ch, file] of Object.entries(def.glyphs)) jobs.push(new Promise((r) => { const i = new Image(); i.onload = () => { this.svg[ch] = i; r(); }; i.onerror = () => { console.warn(`Could not load ${file}`); r(); }; i.src = ROOT + file; })); this.ready = Promise.all(jobs);
  }
  weight() { return this.def.font ? 400 : 800; }
  draw(g, ch, x, y, size) { const s = this.svg[ch]; if (s) { const k = (size * 0.78) / Math.max(s.width, s.height); g.drawImage(s, x - (s.width * k) / 2, y - (s.height * k) / 2, s.width * k, s.height * k); return; } g.font = `${this.weight()} ${size}px ${this.family}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x, y + size * 0.045); }
}
const canvasTex = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, t, g: c.getContext('2d') }; };

const key = (b, s, h = 0.55) => b.prism('white', [[-s / 2, 0], [s / 2, 0], [s * 0.38, s * h], [-s * 0.38, s * h]], s * 0.92, { c: s * 0.05, nc: true });
const slice = (r) => [[-r, -r * 0.4], [r, -r * 0.4], [-r * 0.75, r * 0.62]];
const ring = (x, y, r) => Array.from({ length: 16 }, (_, i) => [x + Math.cos(i * PI / 8) * r, y + Math.sin(i * PI / 8) * r]);

/** at(z) maps metres from the Foundry end to the bridge's own axis. */
export function dressFoundryBridge(b, f, { signs }, at) {
  const { y, w } = f; for (const [d, s, k, a] of [[1.6, 1, 'key', 'A'], [3.6, -1, 'cheese'], [5.4, 1, 'letter', 'W'], [7.6, -1, 'key', 'G'], [9.6, 1, 'cheese'], [11.8, -1, 'letter', 'E'], [14.4, 1, 'key', 'D'], [17.6, -1, 'cheese']]) { const z = at(d), Y = y(z); b.within(trs(s * (w / 2 + 0.75), Y + (k === 'key' ? 0.6 : 1.1), z, -s * 0.5 + d, 0.18 * s, 0.2), () => {
    if (k === 'key') { key(b, 0.95); signs.text(b, a, 0, 0.535, 0.02, 0.34, { flat: true, center: true, weight: 800 }); } else if (k === 'cheese') b.prism('cheese', slice(0.95), 0.42, { nc: true, c: 0.03, holes: [ring(-0.45, -0.05, 0.17), ring(0.1, -0.14, 0.12), ring(-0.62, 0.27, 0.07)] });
    else { b.box('champagne', 0, -0.5, 0, 0.12, 1.15, 0.1, { nc: true, c: 0 }); b.add('champagne', tubeSoup(Array.from({ length: 12 }, (_, i) => { const t = -PI / 2 + (i / 11) * PI * 1.3; return V(0.1 + Math.cos(t) * 0.36, 0.05 + Math.sin(t) * 0.36, 0); }), Array(12).fill(0.05), 6), null, null); }
  }); }
}

export class Foundry extends Region {
  constructor(ctx, id, parts) {
    super(ctx, id, parts); const { world, content, signs } = ctx, M = MANIFEST.typography, mats = world.mats; this.glyphs = new Glyphs(M); this.rise = 0; this.text = ''; ctx.col.enable('cheese', false);
    this.house = new THREE.Group(); this.house.name = 'Cheese'; this.house.position.set(PLACE.x, -11, PLACE.z); this.house.rotation.y = PLACE.ry; this.house.visible = false; this.group.add(this.house); this.floor = this.group.matrixWorld.clone().multiply(trs(PLACE.x, 0, PLACE.z, PLACE.ry));
    const letters = [...M.letters], R = rng(31);
    this.part((b) => {
      cheese(b); // keys and letters pushed into the crust
      const stuck = [['right', -5.0, 2.6, 'K'], ['right', -7.6, 1.6, 'S'], ['right', 4.6, 2.6, 'R'], ['right', 6.6, 1.3, 'T'], ['left', -3.0, 2.4, 'A'], ['left', 0.4, 2.9, 'N'], ['left', 3.4, 1.7, 'O'], ['left', 6.5, 3.0, 'E'], ['back', -5.6, 2.8, 'M'], ['back', -1.2, 2.2, 'H']];
      stuck.forEach(([w, x, y, ch], i) => b.within(WALLS[w].m.clone().multiply(trs(x, y, TH / 2 - 0.12, (R() - 0.5) * 0.5, PI / 2 + (R() - 0.5) * 0.5, 0)), () => { key(b, 1.05 + (i % 3) * 0.2); const s = 1.05 + (i % 3) * 0.2; signs.text(b, ch, 0, s * 0.565, 0.02, s * 0.36, { flat: true, center: true, weight: 800 }); }));
      // Shelf and keyboard
      b.box('stone', 0, 0.05, -3.4, 4.7, 0.78, 1.5, { nc: true }); if (this.glyphs.temporary) b.within(WALLS.left.m, () => signs.text(b, 'Temporary letterforms', 0, 3.42, -TH / 2 - 0.02, 0.11, { ry: PI, center: true, weight: 400 }));
    }, this.house);
    // Unfinished corner
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(unfinished(), 3)); const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x15171c, transparent: true, opacity: 0.85 })); this.house.add(lines);

    // Letter wall: one atlas, one mesh
    const A = (this.atlas = canvasTex(1792, 1280)), cellOf = (ch) => { const i = ch === ' ' ? 26 : ch === '<' ? 27 : letters.indexOf(ch); return [(i % 7) / 7, 1 - (Math.floor(i / 7) + 1) / 5, 1 / 7, 1 / 5]; };
    this.glyphs.ready.then(() => { const g = A.g; g.clearRect(0, 0, 1792, 1280); g.fillStyle = '#17181c'; letters.forEach((ch, i) => this.glyphs.draw(g, ch, ((i % 7) + 0.5) * 256, (Math.floor(i / 7) + 0.5) * 256, 190)); g.font = '700 44px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('SPACE', 5.5 * 256, 3.5 * 256 + 12); g.fillText('DELETE', 6.5 * 256, 3.5 * 256 + 12); A.t.needsUpdate = true; this.show('W'); this.typeset(); });
    const decal = new THREE.MeshStandardMaterial({ name: 'glyphs', map: A.t, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }), ds = new Soup(), quad = (m, s, ch) => { const [u, v, w, h] = cellOf(ch), P = (x, y) => V(x * s, y * s, 0).applyMatrix4(m).toArray(), n = V(0, 0, 1).transformDirection(m).toArray(); ds.quad(P(-0.5, -0.5), P(0.5, -0.5), P(0.5, 0.5), P(-0.5, 0.5), n, n, n, n, [[u, v], [u + w, v], [u + w, v + h], [u, v + h]]); };
    this.inside = false; const enabled = () => this.inside && this.rise >= 1 && !ctx.activities.current, items = ctx.interaction, spot = (o) => items.add({ key: 'primary', sight: false, enabled, ...o });
    this.part((b) => letters.forEach((ch, i) => { const left = i < 13, w = left ? WALLS.left : WALLS.back, x = left ? 8.6 - i * 1.06 : 2.75 - (i - 13) * 0.8, s = left ? 0.94 : 0.74, m = w.m.clone().multiply(trs(x, 1.95 + (i % 2 ? 0.62 : -0.42) * (s / 0.94), -TH / 2 - 0.07, PI)); b.within(m, () => b.box('marble', 0, -s / 2, 0, s, s, 0.07, { nc: true, c: 0.012 })); quad(m.clone().multiply(trs(0, 0, 0.04)), s, ch); const p = V(0, 0, 0.05).applyMatrix4(m).applyMatrix4(this.floor); spot({ id: `letter-${ch}`, pos: p, radius: 6, cone: 0.985, label: `Letter ${ch}`, action: () => { this.show(ch); ctx.audio.fx('key'); } }); }), this.house);
    // Keyboard: click to set type
    this.keys = {}; const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM< ']; this.keyGroup = new THREE.Group(); this.keyGroup.position.set(0, 0.86, -3.3); this.keyGroup.rotation.x = 0.16; this.house.add(this.keyGroup);
    this.part((b) => rows.forEach((row, r) => [...row].forEach((ch, i) => { const x = (i - (row.length - 1) / 2) * 0.42, z = -0.42 + r * 0.42; b.within(trs(x, 0, z), () => key(b, 0.38, 0.42)); quad(trs(0, 0.86, -3.3, 0, 0.16).multiply(trs(x, 0.168, z, 0, -PI / 2)), 0.26, ch); const p = V(x, 0.17, z).applyMatrix4(trs(0, 0.86, -3.3, 0, 0.16)).applyMatrix4(this.floor); spot({ id: `key-${ch === '<' ? 'delete' : ch === ' ' ? 'space' : ch}`, pos: p, radius: 3.4, cone: 0.99, label: ch === '<' ? 'Delete' : ch === ' ' ? 'Space' : `Type ${ch}`, action: () => this.type(ch) }); })), this.keyGroup);
    const dm = new THREE.Mesh(ds.toGeometry(), decal); dm.name = 'Glyph_faces'; dm.renderOrder = 3; this.house.add(dm);
    // Large glyph and the composed line
    this.big = canvasTex(512, 512); const N = 18, solid = new THREE.MeshStandardMaterial({ name: 'glyph_solid', map: this.big.t, alphaTest: 0.5, roughness: 0.5, color: 0xffffff, side: THREE.DoubleSide }); this.bigMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(3, 3), solid, N); for (let i = 0; i < N; i++) this.bigMesh.setMatrixAt(i, trs(0, 0, (i / (N - 1) - 0.5) * 0.42)); this.bigMesh.position.set(0, 3.5, 1.7); this.bigMesh.castShadow = false; this.bigMesh.frustumCulled = false; this.house.add(this.bigMesh); this.grow = 1;
    this.line = canvasTex(2048, 256); const lm = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.8), new THREE.MeshBasicMaterial({ map: this.line.t, transparent: true, depthWrite: false, side: THREE.DoubleSide })); lm.position.set(1.6, 3.42, -7.05); lm.renderOrder = 4; this.house.add(lm);
    // Sketches and applied work on the entrance wall
    const art = (it, h, x, y) => { const p = content.panel(it, h, { back: false }), g = new THREE.Group(); g.applyMatrix4(WALLS.right.m.clone().multiply(trs(x, y, -TH / 2 - 0.05, PI))); g.add(p); this.house.add(g); const q = V(0, 0, 0).applyMatrix4(g.matrix).applyMatrix4(this.floor); spot({ id: `type-${it.path}`, pos: q, radius: 7, cone: 0.97, label: it.path.includes('sketch') ? 'View sketch' : 'View application', action: () => ctx.inspector.open(ctx.camera, { source: p, region: id, flat: true, fit: 1.4 }) }); };
    M.applied.forEach((it, i) => art(it, 1.85, 4.2 + i * 1.62, 2.0)); M.sketches.forEach((it, i) => art(it, 0.86, -3.4 - (i % 2) * 1.4, 1.35 + Math.floor(i / 2) * 1.05)); this.house.updateMatrixWorld(); for (const m of this.house.children) m.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) o.castShadow = true; }); dm.castShadow = lm.castShadow = false;

    // Keys that float over the island
    this.float = Array.from({ length: 4 }, (_, k) => { const g = this.part((b) => { for (let i = 0; i < 4; i++) { const s = 0.7 + R() * 0.9, ch = 'WEDGESTONEAIRKMT'[k * 4 + i]; b.within(trs((R() - 0.5) * 9, R() * 4, (R() - 0.5) * 9, R() * 6, (R() - 0.5) * 1.2, (R() - 0.5) * 1.2), () => { key(b, s); signs.text(b, ch, 0, s * 0.565, 0, s * 0.36, { flat: true, center: true, weight: 800 }); }); } }); g.position.set(...[[-22, 5.5, 8], [22, 6.5, 9], [21, 8, -20], [-7, 9.5, -29]][k]); return g; });
    this.makePen(); this.swapWord();
  }
  /** The big word takes the shapes of supplied SVG letters. */
  swapWord() { const { glyphs } = this.parts; if (!Object.keys(MANIFEST.typography.glyphs).some((c) => glyphs.includes(c))) return; import('three/addons/loaders/SVGLoader.js').then(({ SVGLoader }) => this.parts.letters.forEach((l, i) => { const file = MANIFEST.typography.glyphs[glyphs[i]]; if (!file) return; new SVGLoader().loadAsync(ROOT + file).then((d) => { const g = new THREE.ExtrudeGeometry(d.paths.flatMap((p) => SVGLoader.createShapes(p)), { depth: 1, bevelEnabled: false }); g.computeBoundingBox(); const b = g.boundingBox, k = l.s / (b.max.y - b.min.y); g.translate(-(b.min.x + b.max.x) / 2, -b.max.y, -0.5); g.scale(k, -k, l.d); const n = Soup.from(g).toGeometry(); n.computeVertexNormals(); l.m.geometry = n; this.shadows(); }).catch(() => console.warn(`Could not load ${file}`)); })); }
  show(ch) { const { g, t } = this.big; g.clearRect(0, 0, 512, 512); g.fillStyle = '#1d3f8f'; this.glyphs.draw(g, ch, 256, 256, 400); t.needsUpdate = true; this.grow = 0.25; this.ch = ch; }
  type(ch) { this.text = ch === '<' ? this.text.slice(0, -1) : (this.text + ch).slice(-14); this.ctx.audio.fx('key'); this.typeset(); if (/[A-Z]/.test(ch)) this.show(ch); }
  typeset() { const { g, t } = this.line, s = this.text || ' '; g.clearRect(0, 0, 2048, 256); g.fillStyle = '#17181c'; const step = Math.min(150, 1960 / Math.max(1, s.length)), x0 = 1024 - ((s.length - 1) * step) / 2; [...s].forEach((c, i) => { if (c !== ' ') this.glyphs.draw(g, c, x0 + i * step, 122, Math.min(190, step * 1.25)); }); g.fillRect(x0 + s.length * step - step * 0.45, 222, step * 0.7, 8); t.needsUpdate = true; }

  makePen() {
    const pts = [[-25, 7, -4], [-20, 10.5, -9], [-15, 8.6, -4], [-9, 11.5, -7], [-4, 9, -11], [-6, 12.5, -20], [-13, 10.2, -14], [-19, 11.8, -18], [-15, 9.4, -28], [-24, 8.4, -29], [-28, 6.2, -24], [-24.5, 4.6, -21], [-29, 8, -14]].map((p) => V(...p)), c = (this.route = new THREE.CatmullRomCurve3(pts, true, 'centripetal')); const g = new THREE.TubeGeometry(c, 520, 0.045, 5, true);
    this.lineMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared, ...fogUniforms, uHead: { value: 0 }, uK: { value: 0 } }, vertexShader: 'varying float vS; varying vec3 vW; void main(){ vS = uv.x; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying float vS; varying vec3 vW; uniform float uHead, uK; ${FOG_GLSL} void main(){ float a = fract(uHead - vS); float k = smoothstep(0.62, 0.12, a) * uK; if (k < 0.01) discard; gl_FragColor = vec4(wedgeFog(vec3(0.03, 0.035, 0.05), vW), k * 0.9); }` });
    const m = new THREE.Mesh(g, this.lineMat); m.name = 'Ghost_line'; m.renderOrder = 12; this.group.add(m);
    // Tip at the origin, body rises along +Y
    const ghost = new THREE.MeshPhysicalMaterial({ name: 'ghost', color: 0xdfe8f2, transparent: true, opacity: 0.5, roughness: 0.12, metalness: 0, clearcoat: 1 }); this.pen = new THREE.Group(); this.pen.name = 'Ghost_pen'; const add = (pr, mat) => { const q = new THREE.Mesh(new THREE.LatheGeometry(pr.map((p) => new THREE.Vector2(...p)), 28), mat); this.pen.add(q); }; add([[0.001, 0], [0.05, 0.1], [0.12, 0.42], [0.17, 0.75], [0.17, 0.8]], this.ctx.world.mats.champagne); add([[0.17, 0.8], [0.25, 1.05], [0.27, 1.6], [0.27, 3.5], [0.24, 3.62]], ghost); add([[0.275, 2.75], [0.3, 2.76], [0.3, 2.86], [0.275, 2.87]], this.ctx.world.mats.champagne); add([[0.05, 0.8], [0.09, 0.9], [0.09, 3.3], [0.001, 3.35]], this.ctx.world.mats.metal); this.pen.scale.setScalar(1.25); this.group.add(this.pen);
  }
  label() { return this.state === 'idle' ? 'Shape the alphabet' : null; }
  useStone() {
    if (this.state !== 'idle') return; const { tl, audio, col } = this.ctx; this.state = 'running'; col.enable('cheese', true); this.house.visible = true; audio.fx('machine', { dur: 6 }); for (let i = 0; i < 9; i++) audio.fx('key', { delay: 0.5 + i * 0.55, vol: 0.8 }); this.shadowsFor(6.6);
    tl.add(0.2, 6, (k) => { this.rise = k * 0.999; this.house.position.y = lerp(-11, 0, k); this.house.rotation.z = Math.sin(k * PI) * 0.012; }, { id: 'foundry' }); tl.call(6.6, () => { this.rise = 1; this.state = 'done'; this.finish('stone'); }, 'foundry');
  }
  update(t, dt, near, p) {
    if (!near) return; const q = V(p.x, p.y, p.z).applyMatrix4((this.inv ??= this.floor.clone().invert())); this.inside = Math.abs(q.y) < 6 && q.z > -7.6 && q.z < 9.6 && Math.abs(q.x) < (10 - q.z) * 0.457;
    this.float.forEach((g, i) => { g.position.y += Math.sin(t * 0.5 + i * 1.7) * dt * 0.35; g.rotation.y = Math.sin(t * 0.12 + i) * 0.4; });
    const head = (t * 0.021) % 1; this.lineMat.uniforms.uHead.value = head; this.lineMat.uniforms.uK.value = lerp(0.45, 1, this.rise); const a = this.route.getPointAt(head), d = this.route.getTangentAt(head); this.pen.position.copy(a); this.pen.quaternion.setFromUnitVectors(V(0, 1, 0), V(-d.x * 0.55, 1, -d.z * 0.55).normalize());
    if (this.house.visible) { this.grow += (1 - this.grow) * (1 - Math.exp(-dt * 4)); this.bigMesh.scale.setScalar(this.grow); this.bigMesh.rotation.y = Math.sin(t * 0.35) * 0.7; }
  }
}
export { DOOR, HIGH };
