// The start of the walk: the WEDGE mark floats over the way to the first bridge, and a handbook lies open on a lectern.
import * as THREE from 'three';
import { LOGO } from '../content/shapes/logo.js';
import { MANIFEST } from '../content/manifest.js';
import { prismSoup } from '../world/kit.js';
import { read } from '../interact/Book.js';

export const LECTERN = { x: -1.72, z: -9.4, y: 1.06, lean: 0.62 };
const MARK = { y: 9.0, z: 15.5, h: 2.6 };

export class Entrance {
  constructor(ctx) {
    this.id = 'entrance'; this.isl = ctx.world.layout.byId.threshold; this.reach = 90; const { world, content } = ctx, book = MANIFEST.handbook;
    const g = (this.group = new THREE.Group()); g.name = 'Entrance'; g.position.set(this.isl.x, this.isl.y, this.isl.z); g.rotation.y = this.isl.yaw; world.dynamics.add(g);
    // The mark: each shard of the original is its own solid. In plane nothing moves, so the drawing stays exact.
    this.mark = new THREE.Group(); this.mark.name = 'WEDGE_mark'; this.mark.position.set(0, MARK.y, MARK.z); g.add(this.mark);
    this.shards = LOGO.shards.map((p, i) => { const m = new THREE.Mesh(prismSoup(p.map(([x, y]) => [-x * MARK.h, y * MARK.h]), 0.42, 0.018).toGeometry(), world.mats.monolith); m.castShadow = m.receiveShadow = true; m.position.z = [0.03, -0.05, 0.06, 0, -0.04, 0.05][i % 6]; this.mark.add(m); return { m, z: m.position.z, i }; });
    // Lying open at its first spread
    this.book = new THREE.Group(); this.book.name = 'Handbook'; this.book.position.set(LECTERN.x, LECTERN.y + 0.24, LECTERN.z); this.book.rotation.set(-LECTERN.lean, Math.PI + 0.32, 0, 'YXZ'); this.book.rotation.x = -(Math.PI / 2 - LECTERN.lean); g.add(this.book);
    const w = 0.31, h = 0.42; for (const s of [-1, 1]) {
      const half = new THREE.Group(); half.rotation.y = -s * 0.1; this.book.add(half);
      const cover = new THREE.Mesh(new THREE.BoxGeometry(w + 0.014, h + 0.022, 0.008), world.mats.stone), block = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), world.mats.plaster), page = new THREE.Mesh(new THREE.PlaneGeometry(w, h), content.material(book.pages[s < 0 ? 0 : 1]));
      cover.position.set(s * w / 2, 0, 0); block.position.set(s * w / 2, 0, 0.013); page.position.set(s * w / 2, 0, 0.0245); half.add(cover, block, page);
    }
    g.updateMatrixWorld(true); const pos = this.book.getWorldPosition(new THREE.Vector3());
    ctx.interaction.add({ id: 'handbook', pos, radius: 3.2, cone: 0.8, key: 'use', sight: false, label: 'Open the handbook', enabled: () => !ctx.activities.current, action: () => read(ctx, { ...book, spread: ctx.camera.aspect > 1.05 }, this.book, 'threshold') });
  }
  update(t, dt, near) {
    if (!near) return; this.mark.position.y = MARK.y + Math.sin(t * 0.55) * 0.13; this.mark.rotation.set(Math.sin(t * 0.31) * 0.02, Math.sin(t * 0.23) * 0.16, 0); for (const s of this.shards) s.m.position.z = s.z + Math.sin(t * 0.4 + s.i * 1.7) * 0.025;
  }
}
