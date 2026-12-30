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
  /** Something large moves for this long. World.update redraws the shadow map on one shared beat. */
  shadowsFor(sec) { const s = this.ctx.world.state; s.shadowFor = Math.max(s.shadowFor, sec); }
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
