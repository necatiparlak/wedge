// Cube Yard: the island turns into a paper world and a hand brings the book.
import * as THREE from 'three';
import { Region } from './Region.js';
import { MANIFEST } from '../content/manifest.js';
import { read } from '../interact/Book.js';
import { ink, illustrate, paperPlants, paperMaterial, cutout } from '../world/paper.js';
import { sculptMaterial } from '../world/materials.js';
import { terrainHeight } from '../world/layout.js';
import { trs, prismSoup } from '../world/kit.js';
import { rng, lerp, smoothstep, clamp } from '../world/noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, HAND = { x: 0, z: -10.6 }, LEAN = 0.56; // the open palm faces the visitor and leans back
const disc = (r, n = 20) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * PI * 2) * r, Math.sin((i / n) * PI * 2) * r]);

/** z = 0 at Cube Yard. Only the first metres on the island side are dressed. */
export function dressCubesBridge(b, { y, w }) {
  const list = [[1.5, 1, 'red', 'tri'], [3.2, -1, 'yellow', 'disc'], [5.0, 1, 'blue', 'box'], [7.0, -1, 'red', 'tree'], [9.0, 1, 'yellow', 'tree'], [11.4, -1, 'blue', 'disc'], [14.0, 1, 'red', 'box'], [17.0, -1, 'yellow', 'tri']];
  for (const [z, s, m, k] of list) b.within(trs(s * (w / 2 + 0.22), y(z) + 0.55, z, -s * 0.35), () => {
    const n = { nc: true, c: 0 }; b.box('white', 0, -1.2, 0, 0.05, 1.7, 0.05, n);
    if (k === 'tri') b.prism(m, [[-0.75, 0.4], [0.75, 0.4], [0, 1.7]], 0.05, n); if (k === 'disc') b.prism(m, disc(0.7).map(([x, q]) => [x, q + 1.1]), 0.05, n); if (k === 'box') b.prism(m, [[-0.6, 0.4], [0.6, 0.4], [0.6, 1.6], [-0.6, 1.6]], 0.05, { ...n, rz: 0.12 });
    if (k === 'tree') { b.prism(m, disc(0.62).map(([x, q]) => [x, q + 1.5]), 0.05, n); b.prism('white', disc(0.26).map(([x, q]) => [x + 0.25, q + 1.3]), 0.05, { ...n, z: 0.06 }); }
  });
  const slope = Math.atan2(y(16) - y(1), 15), cols = ['red', 'yellow', 'blue', 'white']; b.within(trs(0, y(1), 1, 0, -slope), () => { for (let i = 0; i < 11; i++) b.within(trs(((i * 7) % 5 - 2) * 0.62, 0.055, 0.6 + i * 1.32, i * 1.1), () => b.decal(cols[i % 4], 0, 0, 0, 0.42 - i * 0.02, 0.42 - i * 0.02)); });
}

export class Cubes extends Region {
  constructor(ctx, id, parts) {
    super(ctx, id, parts); const { world, content } = ctx, M = MANIFEST.takTukKare; this.k = 0; this.hand = 0; ink.uInkC.value.set(this.at(0, 0, 7.2).x, this.at(0, 0, 7.2).z); ink.uInk.value = -4;
    ctx.col.enable('cubes_hand', false);
    // Paper plants stand where the real ones stood
    const mat = paperMaterial(), P = paperPlants(), R = rng(515), sets = {}, isl = this.isl, add = (k, m, always) => (sets[k] ??= []).push({ m, always, s: 0.86 + R() * 0.35 });
    for (const { kind, m } of world.flora.spots.cubes ?? []) { const p = V().setFromMatrixPosition(m), o = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), R() * 6.3), V(1, 1, 1)); if (kind === 'fern' || kind === 'shrub') add(`shrub${Math.floor(R() * 2)}`, o); else add(`tree${Math.floor(R() * 4)}`, o); }
    const mask = world.masks.cubes.userData; for (let i = 0; i < 420; i++) { const a = R() * 6.28, d = 9 + Math.sqrt(R()) * 25, x = Math.sin(a) * d, z = Math.cos(a) * d, [q, g] = mask.sample(x, z); if (q > 0.3 || g > 0.2) continue; add(`blade${R() < 0.3 ? 1 : 0}`, new THREE.Matrix4().compose(V(isl.x + x, isl.y + terrainHeight(isl, x, z), isl.z + z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), R() * 6.3), V(1, 1, 1))); }
    // A few small ones are there from the start, a hint of what is hidden
    for (const [x, z, t, s] of [[-5.2, 20, 0, 0.34], [5.6, 18.5, 1, 0.3], [-6.8, 14.6, 2, 0.32], [7.6, 13.6, 3, 0.3], [-9.6, 6.4, 1, 0.36], [9.4, 4.0, 0, 0.3]]) { const p = this.at(x, 0, z); p.y = isl.y + terrainHeight(isl, p.x - isl.x, p.z - isl.z); (sets[`tree${t}`] ??= []).push({ m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), x), V(1, 1, 1)), always: true, s }); }
    this.plants = Object.entries(sets).map(([k, list]) => { const g = P[k.slice(0, -1)][+k.at(-1)], im = new THREE.InstancedMesh(g, mat, list.length); im.name = `Paper_${k}`; im.castShadow = !k.startsWith('blade'); im.receiveShadow = true; im.frustumCulled = false; world.dynamics.add(im); return { im, list }; });
    // The three forms
    const S = 3.1, forms = { square: [[-S / 2, -S / 2], [S / 2, -S / 2], [S / 2, S / 2], [-S / 2, S / 2]], circle: disc(S * 0.56, 72), triangle: [[-S * 0.64, -S * 0.46], [S * 0.64, -S * 0.46], [0, S * 0.64]] }, tint = { square: 'yellow', circle: 'blue', triangle: 'red' };
    this.forms = Object.entries(forms).map(([k, pts], i) => { const m = new THREE.Mesh(prismSoup(pts, 0.85, 0.07).toGeometry(), world.regions.cubes.mats[tint[k]]); m.castShadow = true; const g = new THREE.Group(); g.name = `Form_${k}`; g.add(m); this.group.add(g); if (M.characters[k]) content.model(M.characters[k]).then((o) => { m.visible = false; g.add(o); }); return { g, i, base: [V(-11.5, 8.6, -3), V(11.5, 9.4, -4), V(0, 15.2, -15)][i] }; });
    // Hand and book
    this.palm = new THREE.Group(); this.palm.position.set(HAND.x, -9, HAND.z); this.palm.visible = false; this.group.add(this.palm);
    content.model('../models/open_hand.glb', true).then((o) => { const hm = illustrate(sculptMaterial(world.tex, 'plaster', 0xf2e2cc, 0.35), 'sculpt'); o.traverse((m) => { if (m.isMesh) { m.material = hm; m.castShadow = m.receiveShadow = true; } }); const s = Math.sin(LEAN), c = Math.cos(LEAN), d = V(0, c, -s), n = V(0, s, c), y = n.clone().negate(); o.matrixAutoUpdate = false; o.matrix.makeBasis(d, y, d.clone().cross(y)).scale(V(0.42, 0.42, 0.42)); this.palm.add(o); this.handObj = o; });
    const cover = content.panel(M.book.cover, 2.9, { mat: 'blue', t: 0.34, frame: 0.05, back: false, glow: 0.4 }), pages = new THREE.Mesh(prismSoup([[-1.44, -1.44], [1.47, -1.44], [1.47, 1.44], [-1.44, 1.44]], 0.26, 0.01).toGeometry(), world.mats.white); pages.position.x = 0.035; this.book = new THREE.Group(); this.book.name = 'StoryBook'; this.book.add(cover, pages); this.palm.add(this.book); this.book.rotation.set(-LEAN, 0, 0);
    this.bookItem = ctx.interaction.add({ id: 'story-book', pos: V(), radius: 17, cone: 0.955, key: 'primary', sight: false, label: 'Open the story', hint: M.book.cover.file ? '' : 'Placeholder pages', enabled: () => this.hand >= 1 && !ctx.activities.current, action: () => { this.reader = read(ctx, M.book, this.book, this.id, () => { this.reader = null; }); } });
    this.place(0);
  }
  label() { return this.state === 'idle' ? 'Bring the story to life' : null; }
  useStone() {
    if (this.state !== 'idle') return; const { tl, audio, col } = this.ctx; this.state = 'running'; col.enable('cubes_hand', true); audio.fx('paper', { vol: 3 }); for (let i = 0; i < 14; i++) audio.fx(i % 3 ? 'paper' : 'pop', { delay: 0.3 + i * 0.4, vol: 1.6 });
    tl.add(0.2, 6.2, (_, k) => { ink.uInk.value = lerp(-4, 62, k); this.k = k; }, { id: 'cubes', ease: (x) => x }); this.shadowsFor(10.5);
    tl.call(4.4, () => { this.palm.visible = true; audio.fx('machine', { dur: 4.5 }); }, 'cubes'); tl.add(4.4, 4.6, (k) => { this.hand = k; }, { id: 'cubes' }); tl.call(9.3, () => { this.hand = 1; this.state = 'done'; this.finish('stone'); }, 'cubes');
  }
  place(k) {
    const o = new THREE.Object3D(), c = ink.uInkC.value, f = ink.uInk.value; for (const { im, list } of this.plants) { list.forEach((q, i) => { q.m.decompose(o.position, o.quaternion, o.scale); const d = Math.hypot(o.position.x - c.x, o.position.z - c.y), e = q.always ? 1 : clamp((f - d) / 5, 0, 1), pop = e <= 0 ? 0 : 1 - Math.pow(1 - e, 3) * Math.cos(e * 7); o.scale.setScalar(Math.max(0.0001, pop * q.s * (q.always ? 1 + 0.7 * k : 1))); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.instanceMatrix.needsUpdate = true; }
  }
  update(t, dt, near) {
    if (!near) return; if (this.k > 0 && !this.settled) { this.place(this.k); if (this.k >= 1) this.settled = true; }
    for (const { g, i, base } of this.forms) { const beat = this.k * Math.max(0, Math.sin(t * 2.1 - i * 2.1)) ** 6; g.position.set(base.x, base.y - (1 - this.k) * 2.4 + Math.sin(t * 0.6 + i * 2) * 0.35 + beat * 0.7, base.z); g.rotation.set(Math.sin(t * 0.3 + i) * 0.06, Math.sin(t * 0.21 + i * 1.7) * (0.6 - 0.35 * this.k) + (i === 0 ? 0.5 : i === 1 ? -0.5 : 0), Math.sin(t * 0.4 + i * 2) * 0.07); g.scale.set(1 + beat * 0.06, (0.62 + 0.38 * this.k) / (0.62 + 0.38 * this.k) - beat * 0.07, 1); g.scale.multiplyScalar(0.62 + 0.38 * this.k); }
    if (this.palm.visible) { this.palm.position.y = lerp(-13, 0, this.hand) + Math.sin(t * 0.5) * 0.06 * this.hand; if (!this.reader) { const a = 4.6, h = 1.8 + Math.sin(t * 0.9) * 0.09; this.book.position.set(0, a * Math.cos(LEAN) + h * Math.sin(LEAN), -a * Math.sin(LEAN) + h * Math.cos(LEAN)); } this.book.getWorldPosition(this.bookItem.pos); }
  }
}
export { HAND };
