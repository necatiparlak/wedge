// Turns slots built into the architecture into panels, and loads real work when it is supplied.
import * as THREE from 'three';
import { EXHIBITS } from '../content/exhibits.js';

export async function mountExhibits(world) {
  const loader = new THREE.TextureLoader(), group = new THREE.Group(); group.name = 'Exhibits'; world.statics.add(group); const jobs = [];
  for (const slot of world.slots) {
    const entry = EXHIBITS[slot.id]; if (!entry) { console.warn(`Slot ${slot.id} has no entry in exhibits.js`); continue; }
    if (slot.type !== 'frame') continue;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(slot.w, slot.h), world.mats.blank); mesh.name = `Slot_${slot.id}`; mesh.applyMatrix4(slot.matrix); mesh.receiveShadow = true; group.add(mesh); slot.mesh = mesh;
    if (entry.src) jobs.push(loader.loadAsync(entry.src).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const ai = t.image.width / t.image.height, as = slot.w / slot.h, m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: entry.glow ?? 0.34, color: 0xb4b4b4, roughness: 0.7 });
      if (entry.fit === 'cover') { if (ai > as) { t.repeat.x = as / ai; t.offset.x = (1 - t.repeat.x) / 2; } else { t.repeat.y = ai / as; t.offset.y = (1 - t.repeat.y) / 2; } mesh.material = m; slot.art = mesh; }
      else { const w = ai > as ? slot.w : slot.h * ai, art = new THREE.Mesh(new THREE.PlaneGeometry(w, w / ai), m); art.position.z = 0.004; art.name = `Art_${slot.id}`; mesh.add(art); slot.art = art; }
    }).catch(() => console.warn(`Could not load ${entry.src}`)));
  }
  await Promise.all(jobs);
}

/** Every filled frame can be brought closer, so long texts can also be read on a phone. */
export function offerExhibits({ world, interaction, inspector, activities, camera }) {
  for (const slot of world.slots) {
    const { art } = slot, entry = EXHIBITS[slot.id]; if (!art || !entry.label) continue; const { width: w, height: h } = art.geometry.parameters; art.updateWorldMatrix(true, false);
    interaction.add({ id: `exhibit-${slot.id}`, pos: new THREE.Vector3().setFromMatrixPosition(art.matrixWorld), radius: entry.radius ?? 5.5, cone: 0.93, key: 'primary', label: entry.label, enabled: () => !activities.current,
      action: () => inspector.open(camera, { source: art, flat: true, fit: 1.5, size: new THREE.Vector3(w, h, 0.1), make: () => new THREE.Mesh(art.geometry, new THREE.MeshBasicMaterial({ map: art.material.map })), dispose: (o) => o.material.dispose() }) });
  }
}
