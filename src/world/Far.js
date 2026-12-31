// Leaves out what is only a few pixels large: the small parts of islands on the other side of the world.
// They keep their place, state and shadow; they are simply not sent to the graphics card until they could be seen.
import * as THREE from 'three';

const S = new THREE.Sphere(), SHARE = 10; // the list is walked once every ten frames

export class Far {
  /** px: radius on a 1080-line screen below which a part is left out. */
  constructor(scene, sun, px) { this.scene = scene; this.sun = sun; this.k = px / 1542; this.list = []; this.i = 0; this.collect(); }
  collect() { this.show(); this.list = []; this.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.frustumCulled && !o.userData.far && o.layers.mask === 1) this.list.push(o); }); this.i = 0; this.age = 0; }
  show() { for (const o of this.list) o.layers.mask = 1; }
  update(eye) {
    if (++this.age > 900) this.collect(); // things come and go
    if (this.sun.shadow.needsUpdate || this.sun.shadow.autoUpdate) { this.show(); return; } // shadows are drawn of everything
    for (let n = Math.ceil(this.list.length / SHARE); n > 0; n--) {
      const o = this.list[(this.i = (this.i + 1) % this.list.length)], g = o.geometry; if (!g.boundingSphere) { if (!g.attributes.position?.array) continue; g.computeBoundingSphere(); }
      S.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); const seen = S.radius / Math.max(0.1, eye.distanceTo(S.center) - S.radius), was = o.layers.mask !== 0; o.layers.mask = seen > this.k * (was ? 0.85 : 1.15) ? 1 : 0;
    }
  }
}