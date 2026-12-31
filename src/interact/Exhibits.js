// Turns slots built into the architecture into panels, and loads real work when it is supplied.
import * as THREE from 'three';
import { EXHIBITS } from '../content/exhibits.js';

/** Frames are there from the start; the works arrive with everything else, nearest first. ready(slot) follows each one. */
export function mountExhibits(world, content, ready) {
  const group = new THREE.Group(); group.name = 'Exhibits'; world.statics.add(group);
  for (const slot of world.slots) {
    const entry = EXHIBITS[slot.id]; if (!entry) { console.warn(`Slot ${slot.id} has no entry in exhibits.js`); continue; }
    if (slot.type !== 'frame') continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(slot.w, slot.h), world.mats.blank); mesh.name = `Slot_${slot.id}`; mesh.applyMatrix4(slot.matrix); mesh.receiveShadow = true; group.add(mesh); slot.mesh = mesh;
    if (entry.src) { const item = { file: entry.src.replace('assets/exhibits/', ''), width: 1000, height: 1000, wide: 1.6 }, e = content.texture(item); e.ready.then(() => {
      if (!e.size) return; const t = e.map, ai = e.size[0] / e.size[1], as = slot.w / slot.h, m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: entry.glow ?? 0.34, color: 0xb4b4b4, roughness: 0.7 }); m.userData.hi = content.hi(item);
      if (entry.fit === 'cover') { if (ai > as) { t.repeat.x = as / ai; t.offset.x = (1 - t.repeat.x) / 2; } else { t.repeat.y = ai / as; t.offset.y = (1 - t.repeat.y) / 2; } mesh.material = m; slot.art = mesh; }
      else { const w = ai > as ? slot.w : slot.h * ai, art = new THREE.Mesh(new THREE.PlaneGeometry(w, w / ai), m); art.position.z = 0.004; art.name = `Art_${slot.id}`; mesh.add(art); slot.art = art; }
      ready(slot);
    }); }
  }
}

/** Every filled frame can be brought closer, so long texts can also be read on a phone. */
export function offerExhibit({ interaction, inspector, activities, camera }, slot) {
    const { art } = slot, entry = EXHIBITS[slot.id]; if (!art || !entry.label) return; const { width: w, height: h } = art.geometry.parameters; art.updateWorldMatrix(true, false);
    interaction.add({ id: `exhibit-${slot.id}`, pos: new THREE.Vector3().setFromMatrixPosition(art.matrixWorld), radius: entry.radius ?? 5.5, cone: 0.93, key: 'primary', label: entry.label, enabled: () => !activities.current,
      action: () => inspector.open(camera, { source: art, flat: true, fit: 1.5, size: new THREE.Vector3(w, h, 0.1), make: () => { const m = new THREE.MeshBasicMaterial({ map: art.material.map }); m.userData.hi = art.material.userData.hi; return new THREE.Mesh(art.geometry, m); }, dispose: (o) => o.material.dispose() }) });
}
