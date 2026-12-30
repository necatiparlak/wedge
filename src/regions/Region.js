// Base for a region's behaviour. States: idle -> running -> done, and done can be revisited freely.
import * as THREE from 'three';
import { Builder, trs } from '../world/kit.js';

export class Region {
  /** ctx: shared services (see main.js). parts: whatever the region's static builder returned. */
  constructor(ctx, id, parts) {
    this.ctx = ctx; this.id = id; this.parts = parts; this.isl = ctx.world.layout.byId[id]; this.state = 'idle'; this.near = false;
    this.group = new THREE.Group(); this.group.name = `Region_${id}`; this.group.position.set(this.isl.x, this.isl.y, this.isl.z); this.group.rotation.y = this.isl.yaw; this.group.updateMatrixWorld(); ctx.world.dynamics.add(this.group);
  }
  /** World position of a point in the region's frame (+Z faces the hub). */
  at(x, y, z) { return this.group.localToWorld(new THREE.Vector3(x, y, z)); }
  local(v) { return this.group.worldToLocal(v.clone()); }
  /** Builds static-looking parts into a moving group. */
  part(fn, parent = this.group, o = {}) { const g = new THREE.Group(), b = new Builder(o.name ?? `${this.id}_part`, 7); fn(b, trs); b.build(this.ctx.world.mats, g, { dynamic: true, shadow: o.shadow }); parent.add(g); return g; }
  shadows() { this.ctx.world.sun.shadow.needsUpdate = true; }
  /** Redraws the static shadow map a few times a second for as long as something large moves. */
  shadowsFor(sec) { const n = Math.ceil(sec / 0.15); for (let i = 1; i <= n; i++) this.ctx.tl.call(i * 0.15, () => this.shadows(), `shadow-${this.id}`); }
  label() { return null; }
  hint() { return ''; }
  get canUseStone() { return this.state === 'idle'; }
  useStone() {}
  finish(via) { this.ctx.progress.finish(this.id, via); }
  /** Right button, V and similar, offered while the visitor is here. Return true when used. */
  action() { return false; }
  enter() {}
  leave() {}
  update() {}
}
