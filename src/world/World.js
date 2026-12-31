// Assembles the whole world and exposes its moving parts.
import * as THREE from 'three';
import { ISLANDS, REGIONS, BRIDGES, byId, outline, terrainHeight } from './layout.js';
import { Builder, trs, prismSoup, boxSoup, Soup } from './kit.js';
import { createMaterials, finish, energyMaterial, terrainMaterial, cliffMaterial, foliageMaterial, waterMaterial, fallMaterial } from './materials.js';
import { createSky, createEnvironment, createCloudSea, createCloudBanks, createSun, shared, FOG_COLOR, FOG_GLSL, fogUniforms } from './atmosphere.js';
import { bakeMask, terrainGeometry, cliffGeometry, rimBarrier, createDebris } from './island.js';
import { plant } from './vegetation.js';
import { paperSet, illustrate, folding } from './paper.js';
import { buildBridges, bridgeFrame } from './bridges.js';
import { dressBridges } from './dressing.js';
import { wayfinding } from './wayfinding.js';
import { REGION_BUILDERS } from './regions.js';
import { Signs, SLOTS, LIGHTS } from './parts.js';
import { Rings, Beam, createSkyHand } from './monument.js';
import { budget, fallingLeaves, spray, grit } from './particles.js';
import { rng, easeInOut, clamp } from './noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const nextFrame = () => new Promise((r) => setTimeout(r, 0));

function createFar(group, cliffMat, stoneMat) {
  const R = rng(1234), b = new Builder('far', 3);
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 6.283 + R() * 0.3, d = 300 + R() * 420, r = 22 + R() * 46;
    const isl = { id: 'far', seed: 500 + i * 9.1, r, depth: r * (1.3 + R() * 0.8), cuts: [], paths: [], x: Math.sin(a) * d, z: Math.cos(a) * d, y: -34 + R() * 90 };
    const th = R() * 6.28; isl.cuts.push({ x: Math.sin(th), z: Math.cos(th), d: r * 0.6 });
    const g = cliffGeometry(isl, 72, 30); const m = new THREE.Mesh(g, cliffMat); m.name = `Far_${i}`; m.receiveShadow = false; group.add(m);
    // Cap
    const s = new Soup(); for (let k = 0; k < 72; k++) { const p = (q) => { const t = (q / 72) * 6.2832, u = Math.sin(t), v = Math.cos(t), o = outline(isl, u, v); return [isl.x + u * o, isl.y + terrainHeight(isl, u * o, v * o), isl.z + v * o]; }; s.tri(p(k), p(k + 1), [isl.x, isl.y + 1.5, isl.z], [0, 1, 0], [0, 1, 0], [0, 1, 0]); }
    const cap = new THREE.Mesh(s.toGeometry(), cliffMat); group.add(cap);
    if (i % 2 === 0) { const h = r * (1.0 + R() * 1.6); b.within(trs(isl.x, isl.y - 2, isl.z, R() * 6, 0, (R() - 0.5) * 0.12), () => { b.prism(i % 4 ? 'concrete' : 'stone', [[-r * 0.28, 0], [r * 0.28, 0], [r * 0.34, h], [r * 0.05, h * 1.12], [-r * 0.1, h * 0.7]], r * 0.22, { nc: true, c: 0.3 }); if (i % 3 === 0) b.box('concrete', r * 0.45, 0, r * 0.2, r * 0.2, h * 0.5, r * 0.2, { nc: true, c: 0.2 }); }); }
  }
  b.build(stoneMat, group, { shadow: false });
}

function createMotes(group, quality) {
  const n = Math.round(1100 * budget(quality)), p = new Float32Array(n * 3), R = rng(3); for (let i = 0; i < n * 3; i++) p[i] = R() * 60;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uH: { value: 900 } },
    vertexShader: `uniform float uTime, uH; varying float vA; void main(){ vec3 w = position + vec3(uTime * 0.5, sin(uTime * 0.3 + position.x) * 0.8 + uTime * 0.08, uTime * 0.22 + sin(uTime * 0.4 + position.y));
      w = mod(w - cameraPosition, 60.0) - 30.0 + cameraPosition; vec4 v = viewMatrix * vec4(w, 1.0); float d = -v.z; vA = smoothstep(29.0, 12.0, length(w - cameraPosition)) * smoothstep(0.6, 2.5, d) * (0.30 + 1.1 * pow(max(dot(normalize(w - cameraPosition), vec3(-0.809, 0.437, -0.393)), 0.0), 3.0)); gl_Position = projectionMatrix * v; gl_PointSize = clamp(uH * 0.016 / max(d, 0.1), 1.0, 7.0); }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.5,1.2,0.85), smoothstep(0.5, 0.1, d) * vA * 0.4); }',
  })); m.frustumCulled = false; m.name = 'Motes'; m.renderOrder = 25; group.add(m);
}

function createBirds(group) {
  const n = 34, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.45, 0, 0, 0.4, 1.15, 0, -0.15, 0, 0, -0.45, -1.15, 0, -0.15, 0, 0, 0.4], 3));
  const R = rng(12), s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, ...fogUniforms },
    vertexShader: `attribute vec4 aS; uniform float uTime; varying vec3 vW; void main(){ float f = floor(aS.x * 3.0), t = uTime * (0.055 + f * 0.012) + f * 2.1 + aS.y * 0.32; float r = 52.0 + f * 46.0 + aS.z * 14.0;
      vec3 c = vec3(sin(t) * r, 34.0 + f * 15.0 + aS.w * 10.0 + sin(uTime * 0.3 + aS.x * 9.0) * 2.0, cos(t) * r); vec3 d = vec3(cos(t), 0.0, -sin(t)), x = vec3(d.z, 0.0, -d.x);
      vec3 p = position; float w = sin(uTime * (6.0 + aS.w * 3.0) + aS.y * 30.0) * smoothstep(-0.4, 0.5, sin(uTime * 0.5 + aS.z * 9.0)); p.y += abs(p.x) * w * 0.7; vW = c + x * p.x + vec3(0,1,0) * p.y + d * p.z; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: `varying vec3 vW; ${FOG_GLSL} void main(){ gl_FragColor = vec4(wedgeFog(vec3(0.03,0.035,0.045), vW), 1.0); }`,
  })); m.frustumCulled = false; m.name = 'Birds'; group.add(m);
}

function createFalls(group, quality) {
  const mat = fallMaterial();
  for (const [id, a, w, h] of [['hub', 2.72, 5.5, 62], ['hub', -1.35 - 0.45, 3.2, 54], ['soft', 2.2, 4.4, 46], ['cubes', 0.6, 4, 58], ['foundry', -2.5, 3.6, 50]]) {
    const isl = byId[id], ux = Math.sin(a), uz = Math.cos(a), r = outline(isl, ux, uz) - 0.4, y = terrainHeight(isl, ux * r, uz * r);
    const g = new THREE.PlaneGeometry(1, 1, 10, 30), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { const u = U.getX(i), v = 1 - U.getY(i), out = 1.6 * Math.pow(Math.min(v * 6, 1), 0.6) + v * 3.4, bend = Math.cos((u - 0.5) * 3) * 0.6, ww = w * (1 + v * 0.7); P.setXYZ(i, isl.x + ux * (r + out + bend) + uz * (u - 0.5) * ww, isl.y + y + 0.05 - h * v * v * 0.35 - h * v * 0.65 , isl.z + uz * (r + out + bend) - ux * (u - 0.5) * ww); U.setXY(i, u, v); }
    const m = new THREE.Mesh(g, mat); m.name = `Waterfall_${id}`; m.renderOrder = 22; group.add(m);
    group.add(spray({ o: V(isl.x + ux * r, isl.y + y + 0.05, isl.z + uz * r), x: ux, z: uz, w, h }, budget(quality)));
  }
}

/** Leaves under the trees of the green islands, grit from the undersides. */
function createAir(group, flora, quality) {
  const k = budget(quality), trees = ['hub', 'arena', 'foundry', 'soft', 'threshold'].flatMap((id) => (flora.spots[id] ?? []).filter((s) => s.kind === 'pine' || s.kind === 'broad')).map(({ kind, m }) => { const s = m.elements[5]; return { p: new THREE.Vector3().setFromMatrixPosition(m), r: 2.8 * s, h: (kind === 'pine' ? 7.5 : 4.2) * s }; });
  group.add(fallingLeaves(trees, Math.round(130 * k))); const R = rng(41), from = []; for (const isl of ISLANDS) for (let i = 0; i < 5; i++) { const a = R() * 6.283, ux = Math.sin(a), uz = Math.cos(a), d = outline(isl, ux, uz) * 0.93; from.push(V(isl.x + ux * d, isl.y - 7 - R() * 4, isl.z + uz * d)); }
  group.add(grit(from, Math.round(150 * k)));
}

export async function createWorld(renderer, tex, quality, onStep = () => {}) {
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), fogUniforms.fogDensity.value); scene.fog.color = FOG_COLOR;
  const statics = new THREE.Group(); statics.name = 'WEDGE_static'; const dynamics = new THREE.Group(); dynamics.name = 'WEDGE_dynamic'; const fx = new THREE.Group(); fx.name = 'WEDGE_fx'; scene.add(statics, dynamics, fx);

  finish.detail = quality.ao; const mats = createMaterials(tex), signs = new Signs();
  mats.water = waterMaterial(tex); mats.leaves = foliageMaterial(tex); mats.grass = foliageMaterial(tex, { grass: true }); mats.cliff = cliffMaterial(tex);
  mats.monolith = mats.stone.clone(); mats.monolith.onBeforeCompile = mats.stone.onBeforeCompile; mats.monolith.customProgramCacheKey = mats.stone.customProgramCacheKey; mats.monolith.name = 'monolith'; mats.monolith.color.setHex(0x6c6e78); mats.monolith.roughness = 0.72; mats.monolith.normalScale.setScalar(0.4);
  mats.energy_core = energyMaterial(1); mats.energy_core.uniforms.uFill.value = 1; mats.energy_core.uniforms.uBoost.value = 0.16;
  const energy = {}; for (const r of REGIONS) energy[r.id] = mats[`energy_${r.id}`] = energyMaterial(r.dist + r.r);

  onStep('Raising architecture'); await nextFrame();
  const builders = {}, regions = {}, anchors = [];
  for (const isl of ISLANDS) {
    const b = (builders[isl.id] = new Builder(isl.id, isl.seed * 10 | 0)), dyn = new THREE.Group(); dyn.name = `dyn_${isl.id}`; dyn.world = [];
    dyn.position.set(isl.x, isl.y, isl.z); dyn.rotation.y = isl.yaw; dynamics.add(dyn);
    b.push(trs(isl.x, isl.y, isl.z, isl.yaw));
    const plaza = (x, z, r) => { const p = b.at(x, 0, z); (isl.plazas ??= []).push({ x: p.x - isl.x, z: p.z - isl.z, r }); b.pad(x, z, r); };
    b.pad = (x, z, r) => { const p = b.at(x, 0, z); (isl.pads ??= []).push({ x: p.x - isl.x, z: p.z - isl.z, r }); };
    const water = (bb, x, y, z, r) => bb.arc('water', x, y, z, [[0, -0.1], [r, -0.1], [r, 0], [0, 0]], 0, Math.PI * 2, 48, { nc: true });
    const own = isl.id === 'cubes' ? paperSet(mats) : mats, res = REGION_BUILDERS[isl.id]({ b, isl, signs, dyn, mats: own, plaza, water }) ?? {}; res.mats = own;
    for (const m of dyn.world) { m.matrixAutoUpdate = false; m.updateMatrix(); m.matrix.decompose(m.position, m.quaternion, m.scale); m.matrixAutoUpdate = true; dynamics.add(m); }
    if (res.anchor) {
      // Resonator: a black plinth with a hovering shard of the monolith
      const a = res.anchor; b.prism('stone', [[-0.42, -0.6], [0.42, -0.6], [0.3, 0.98], [-0.3, 0.86]], 0.6, { x: a.x, y: a.y, z: a.z, c: 0.03 });
      b.box(`energy_${isl.id}`, a.x, a.y + 0.02, a.z + 0.33, 0.04, 0.7, 0.05, { c: 0, nc: true });
      const shard = new THREE.Group(), body = new THREE.Mesh(prismSoup([[-0.02, -0.42], [0.02, -0.42], [0.25, 0.4], [-0.25, 0.28]], 0.24, 0.012).toGeometry(), mats.monolith); body.castShadow = true;
      const rim = new THREE.Mesh(boxSoup(0.42, 0.025, 0.2).toGeometry(), energy[isl.id]); rim.position.y = 0.42; rim.rotation.z = 0.235; shard.add(body, rim);
      const p = b.at(a.x, a.y + 1.95, a.z); shard.scale.setScalar(1.7); shard.position.copy(p); dynamics.add(shard);
      anchors.push({ region: isl, shard, base: p, pos: p });
    }
    regions[isl.id] = res;
  }
  const bridges = (builders.bridges = new Builder('bridges', 77)); buildBridges(bridges);
  const frames = {}; for (const br of BRIDGES) { const f = bridgeFrame(br); if (br.region) frames[br.region] = f; frames[`${br.a}-${br.b}`] = f; } dressBridges(bridges, frames, { mats, signs, dynamics }); wayfinding((builders.wayfinding = new Builder('wayfinding', 88)), signs);
  mats.sign = signs.material();

  onStep('Shaping land'); await nextFrame();
  const masks = {}, barriers = (builders.barriers = new Builder('barriers'));
  for (const isl of ISLANDS) {
    masks[isl.id] = bakeMask(isl, builders[isl.id]);
    const tint = { tilt: 0xc4b49c, block: 0x9da396 }[isl.id] ?? 0xffffff, tg = terrainGeometry(isl), ground = terrainMaterial(tex, isl, masks[isl.id], tint), tm = new THREE.Mesh(tg, isl.id === 'cubes' ? illustrate(ground, 'terrain') : ground);
    tm.name = `Terrain_${isl.id}`; tm.receiveShadow = tm.castShadow = true; statics.add(tm);
    const s = Soup.from(tg); barriers.collide(s, new THREE.Matrix4()); rimBarrier(isl, barriers);
    const cm = new THREE.Mesh(cliffGeometry(isl), mats.cliff); cm.name = `Cliff_${isl.id}`; cm.receiveShadow = cm.castShadow = true; statics.add(cm);
    await nextFrame();
  }
  onStep('Planting'); await nextFrame();
  const flora = plant(ISLANDS, masks, mats, statics, barriers, quality.grass, { cubes: { bark: folding(mats.bark), leaves: folding(mats.leaves), grass: folding(mats.grass) } });
  for (const [id, b] of Object.entries(builders)) if (b.parts.size) b.build(regions[id]?.mats ?? mats, statics);

  onStep('Lighting the sky'); await nextFrame();
  scene.environment = createEnvironment(renderer); scene.environmentIntensity = 0.95;
  const sun = createSun(quality.shadow); scene.add(sun, sun.target);
  fx.add(createSky(), createCloudSea(), createCloudBanks(ISLANDS));
  createFar(fx, cliffMaterial(tex, 0.028), mats); createMotes(fx, quality); createBirds(fx); createFalls(fx, quality); createAir(fx, flora, quality);
  const debris = createDebris(cliffMaterial(tex, 0.16), fx);
  const monolith = new Rings(mats, dynamics, fx, quality), beam = new Beam(fx, quality), statue = await createSkyHand(tex, fx, quality);

  // Light pool
  const pool = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.7); scene.add(l); return { l, src: null, k: 0 }; });
  const updateLights = (cam, dt) => {
    const near = LIGHTS.filter((s) => s.power > 0).map((s) => [s.pos.distanceTo(cam), s]).sort((a, b) => a[0] - b[0]).slice(0, 3).filter((x) => x[0] < 70).map((x) => x[1]);
    for (const p of pool) if (p.src && !near.includes(p.src)) { p.k -= dt * 2; if (p.k <= 0) { p.src = null; p.k = 0; } }
    for (const s of near) if (!pool.some((p) => p.src === s)) { const p = pool.find((q) => !q.src); if (p) { p.src = s; p.k = 0; p.l.position.copy(s.pos); p.l.color.copy(s.color); p.l.distance = s.dist; } }
    for (const p of pool) { if (p.src && near.includes(p.src)) p.k = Math.min(1, p.k + dt * 2); p.l.intensity = p.src ? p.src.power * p.k : 0; }
  };

  const state = { awake: Object.fromEntries(REGIONS.map((r) => [r.id, 0])), finale: 0, finaleOn: false, active: new Set(), shadowFor: 0 };
  let shadowClock = 0, moved = false;
  function update(t, dt, camPos) {
    shared.uTime.value = t; if (state.away) return; // the visitor is in the forest
    let moving = false, sum = 0;
    for (const r of REGIONS) {
      if (state.active.has(r.id) && state.awake[r.id] < 1) { state.awake[r.id] = Math.min(1, state.awake[r.id] + dt / 9); moving = true; }
      const k = state.awake[r.id]; sum += k; energy[r.id].uniforms.uFill.value = clamp(k / 0.55, 0, 1); regions[r.id].update?.(t, clamp(k / 0.6, 0, 1));
    }
    if (state.finaleOn && state.finale < 1) { state.finale = Math.min(1, state.finale + dt / 18); moving = true; }
    shared.uAwake.value = sum / 6; shared.uFinale.value = easeInOut(state.finale);
    mats.energy_core.uniforms.uBoost.value = 0.16 + (sum / 6) * 0.7 + state.finale * 0.8;
    monolith.update(t, REGIONS.map((r) => clamp((state.awake[r.id] - 0.5) / 0.5, 0, 1)), state.finale);
    beam.update(t, state.finale);
    for (const a of anchors) { const k = state.awake[a.region.id]; a.shard.rotation.y = t * 0.5 * (1 - k) + k * Math.PI * 4; a.shard.position.y = a.base.y + Math.sin(t * 1.1 + a.region.seed) * 0.05 + Math.sin(k * Math.PI) * 0.5; }
    debris(t); flora.update(camPos); updateLights(camPos, dt);
    // One beat for every moving thing, and a last redraw once all is still
    if (state.shadowFor > 0) { state.shadowFor -= dt; moving = true; }
    shadowClock += dt; if (moving ? shadowClock > 0.16 : moved) { sun.shadow.needsUpdate = true; shadowClock = 0; } moved = moving;
  }
  return { scene, tex, statics, dynamics, fx, mats, builders, anchors, slots: SLOTS, state, update, sun, masks, monolith, beam, statue, energy, signs, frames, regions, flora, pool, layout: { ISLANDS, REGIONS, byId } };
}
