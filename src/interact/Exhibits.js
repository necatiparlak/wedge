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
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const ai = t.image.width / t.image.height, as = slot.w / slot.h, m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
      if (entry.fit === 'cover') { if (ai > as) { t.repeat.x = as / ai; t.offset.x = (1 - t.repeat.x) / 2; } else { t.repeat.y = ai / as; t.offset.y = (1 - t.repeat.y) / 2; } mesh.material = m; }
      else { const w = ai > as ? slot.w : slot.h * ai, art = new THREE.Mesh(new THREE.PlaneGeometry(w, w / ai), m); art.position.z = 0.004; art.name = `Art_${slot.id}`; mesh.add(art); }
    }).catch(() => console.warn(`Could not load ${entry.src}`)));
  }
  await Promise.all(jobs);
}
