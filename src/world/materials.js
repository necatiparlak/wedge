// PBR material library. UVs are in metres; `tile` is the real-world size of one texture repeat.
import * as THREE from 'three';
import { shared, FOG_GLSL, fogUniforms } from './atmosphere.js';

const BASE = new URL('../../assets/textures/', import.meta.url).href;
export const MAX_ROOMS = 12;
/** Enclosed volumes: ambient light is attenuated inside. Filled by world builders through addRoom(). */
const roomA = Array.from({ length: MAX_ROOMS }, () => new THREE.Vector4(0, -9999, 0, 0));
const roomB = Array.from({ length: MAX_ROOMS }, () => new THREE.Vector4(0, 0, 0, 0));
let roomCount = 0;
export function addRoom(center, half, yaw, dark = 0.2) {
  if (roomCount >= MAX_ROOMS) throw new Error('Too many rooms');
  roomA[roomCount].set(center.x, center.y, center.z, yaw); roomB[roomCount].set(half[0], half[1], half[2], dark); roomCount++;
}
const roomUniforms = { uRoomA: { value: roomA }, uRoomB: { value: roomB } };

const ROOM_GLSL = `uniform vec4 uRoomA[${MAX_ROOMS}]; uniform vec4 uRoomB[${MAX_ROOMS}];
float roomLight(vec3 p){ float o = 1.0; for (int i = 0; i < ${MAX_ROOMS}; i++) { vec3 q = p - uRoomA[i].xyz; float c = cos(uRoomA[i].w), s = sin(uRoomA[i].w);
  q = vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z); vec3 d = abs(q) - uRoomB[i].xyz; float e = max(d.x, max(d.y, d.z));
  if (e < 0.0) o = min(o, mix(uRoomB[i].w, 1.0, smoothstep(-3.5, 0.0, max(d.z, -9.0)) * 0.55)); } return o; }`;

const AO_INJECT = `#include <aomap_fragment>
  { float rl = roomLight(vWPos); reflectedLight.indirectDiffuse *= rl; reflectedLight.indirectSpecular *= rl; }`;

function weather(mat, amount = 0.5, streak = 0.5) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, ...roomUniforms });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise;\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 wN = normalize(vNormal * mat3(viewMatrix));
        float nA = texture2D(uNoise, vWPos.xz * 0.013 + vWPos.y * 0.009).r, nB = texture2D(uNoise, (vWPos.xz + vWPos.yx) * 0.07).g;
        float side = abs(wN.x) > abs(wN.z) ? vWPos.z : vWPos.x;
        float st = texture2D(uNoise, vec2(side * 0.21, vWPos.y * 0.011)).b * 0.65 + texture2D(uNoise, vec2(side * 0.33, vWPos.y * 0.03)).g * 0.35;
        float wet = smoothstep(0.46, 0.74, st) * (1.0 - abs(wN.y)) * ${streak.toFixed(2)};
        diffuseColor.rgb *= mix(1.0, 0.58 + 0.84 * (nA * 0.6 + nB * 0.4), ${amount.toFixed(2)});
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.59, 0.57), wet);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (0.82 + 0.4 * nB) - wet * 0.12, 0.04, 1.0);`)
      .replace('#include <aomap_fragment>', AO_INJECT);
  };
  mat.customProgramCacheKey = () => `weather${amount}_${streak}`;
  return mat;
}

export async function loadTextures(renderer, onProgress) {
  const loader = new THREE.TextureLoader(), tex = {}, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const names = ['concrete', 'concrete_board', 'dark_stone', 'marble', 'paving', 'cliff', 'grass', 'soil', 'dark_metal', 'champagne', 'plaster', 'bark'];
  const jobs = names.flatMap((n) => ['basecolor', 'normal', 'orm'].map((k) => [`${n}_${k}`, k === 'basecolor']));
  jobs.push(['foliage', true], ['water_normal', false]);
  let done = 0;
  await Promise.all(jobs.map(async ([file, srgb]) => {
    const t = await loader.loadAsync(`${BASE}${file}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex[file] = t; onProgress?.(++done / jobs.length);
  }));
  return tex;
}

export function createMaterials(tex) {
  const std = (name, set, tile, o = {}, w = [0.5, 0.5]) => {
    const t = (k) => { const c = tex[`${set}_${k}`].clone(); c.repeat.set(1 / tile, 1 / tile); return c; };
    const orm = t('orm');
    const m = new THREE.MeshStandardMaterial({
      map: t('basecolor'), normalMap: t('normal'), roughnessMap: orm, metalnessMap: orm, aoMap: orm,
      roughness: 1, metalness: 1, color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide, envMapIntensity: o.env ?? 1,
    });
    m.normalScale.setScalar(o.bump ?? 1); m.roughness = o.rough ?? 1; m.metalness = o.metal ?? 1; m.name = name;
    return w ? weather(m, w[0], w[1]) : m;
  };
  const M = {
    concrete: std('concrete', 'concrete', 5, { color: 0xe9e4dc }, [0.55, 0.7]),
    concrete_warm: std('concrete_warm', 'concrete', 5, { color: 0xf3dfc6 }, [0.45, 0.6]),
    board: std('board', 'concrete_board', 3.2, { color: 0xd9d4cc, bump: 1.3 }, [0.5, 0.75]),
    stone: std('stone', 'dark_stone', 7, { color: 0x9a9ca6, rough: 0.7, bump: 0.2 }, [0.35, 0.3]),
    gloss: std('gloss', 'dark_stone', 5, { color: 0x5a5c66, rough: 0.2, bump: 0.05 }, [0.2, 0.1]),
    marble: std('marble', 'marble', 4, { color: 0xf2ece4, rough: 0.7 }, [0.35, 0.35]),
    paving: std('paving', 'paving', 2.7, { color: 0xddd6ca }, [0.5, 0]),
    plaster: std('plaster', 'plaster', 6, { color: 0xfff6ec, bump: 0.35 }, [0.2, 0.14]),
    blush: std('blush', 'plaster', 6, { color: 0xeaa68c, bump: 0.35 }, [0.25, 0.16]),
    metal: std('metal', 'dark_metal', 2, { rough: 0.9 }, [0.3, 0.2]),
    champagne: std('champagne', 'champagne', 2, {}, [0.25, 0.15]),
    mirror: std('mirror', 'dark_metal', 3, { color: 0xffffff, rough: 0.12, bump: 0.08 }, [0.1, 0.0]),
    bark: std('bark', 'bark', 1.2, { color: 0xc9bcae }, [0.3, 0]),
    turf: std('turf', 'grass', 5, { color: 0x8fb07a }, [0.35, 0]),
    wood: std('wood', 'concrete_board', 2.4, { color: 0xa8713f, bump: 0.9, rough: 0.95 }, [0.55, 0.35]),
    carpet: std('carpet', 'plaster', 1.1, { color: 0x9c1016, bump: 1.6 }, [0.25, 0]),
    orange: std('orange', 'plaster', 6, { color: 0xe2571a, bump: 0.4 }, [0.25, 0.2]),
    red: std('red', 'plaster', 6, { color: 0xc23a22, bump: 0.6 }, [0.4, 0.4]),
    yellow: std('yellow', 'plaster', 6, { color: 0xe8b020, bump: 0.6 }, [0.4, 0.4]),
    cheese: std('cheese', 'plaster', 5, { color: 0xf5b52e, bump: 0.55 }, [0.35, 0.12]),
    cheese_rim: std('cheese_rim', 'plaster', 5, { color: 0xd98c1c, bump: 0.5 }, [0.35, 0.1]),
    tactile: std('tactile', 'plaster', 3, { color: 0xf0b414, bump: 0.5 }, [0.35, 0.1]),
    tactile_base: std('tactile_base', 'plaster', 3, { color: 0xe2a70f, bump: 0.5 }, [0.35, 0.1]),
    blue: std('blue', 'plaster', 6, { color: 0x2f5f9a, bump: 0.6 }, [0.4, 0.4]),
  };
  M.tactile.emissive = new THREE.Color().setRGB(0.95, 0.52, 0.02); M.tactile.emissiveIntensity = 0.05; M.tactile_base.emissive = M.tactile.emissive.clone(); M.tactile_base.emissiveIntensity = 0.02;
  M.biscuit = new THREE.MeshStandardMaterial({ name: 'biscuit', vertexColors: true, roughness: 0.92 });
  M.mirror.color.setScalar(4.2); // lifts the dark metal set to a pale polished steel
  // Blank face of an exhibit frame, waiting for real portfolio material.
  M.blank = std('blank', 'plaster', 6, { color: 0xf4f1ea, bump: 0.3 }, [0.15, 0.1]);
  M.white = new THREE.MeshStandardMaterial({ name: 'white', color: 0xe9ebe4, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  weather(M.white, 0.6, 0);
  M.glow = new THREE.MeshBasicMaterial({ name: 'glow', color: new THREE.Color().setRGB(3.2, 2.7, 2.1) }); M.glow.userData.noShadow = true;
  return M;
}

/** Signal light. Fills from a region towards the hub as `uFill` goes 0 to 1. */
export function energyMaterial(originDist = 150) {
  const m = new THREE.ShaderMaterial({
    name: 'energy', uniforms: { ...shared, ...fogUniforms, uFill: { value: 0 }, uR: { value: originDist }, uBoost: { value: 1 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime, uFill, uR, uBoost; ${FOG_GLSL}
      void main(){ float d = length(vW.xz); float front = uR * (1.0 - uFill); float on = uFill >= 0.999 ? 1.0 : (uFill <= 0.0 ? 0.0 : smoothstep(front - 0.5, front + 1.5, d));
        float head = uFill > 0.0 && uFill < 0.999 ? exp(-abs(d - front) * 0.25) : 0.0;
        float run = 0.72 + 0.28 * sin(d * 0.35 + uTime * 2.4);
        vec3 col = mix(vec3(0.055,0.042,0.036), vec3(3.6,0.50,0.07) * run * uBoost, on) + vec3(9.0,3.6,1.4) * head;
        gl_FragColor = vec4(wedgeFog(col, vW), 1.0); }`,
  });
  m.userData.noShadow = true;
  return m;
}

/** Terrain: grass, worn soil and stone paths, blended from a baked mask (R path, G built-over, B contact shade). */
export function terrainMaterial(tex, island, mask, tint = 0xffffff) {
  const t = (n, tile) => { const c = tex[n].clone(); c.repeat.set(1 / tile, 1 / tile); return c; };
  const m = new THREE.MeshStandardMaterial({ name: `terrain_${island.id}`, map: t('grass_basecolor', 4), normalMap: t('grass_normal', 4), roughness: 0.95, metalness: 0, color: tint });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uNoise: shared.uNoise, ...roomUniforms, uMask: { value: mask }, uIsl: { value: new THREE.Vector3(island.x, island.z, mask.userData.half) },
      uSoil: { value: tex.soil_basecolor }, uPave: { value: tex.paving_basecolor }, uPaveN: { value: tex.paving_normal },
    });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise, uMask, uSoil, uPave, uPaveN; uniform vec3 uIsl;\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', `
        vec2 wp = vWPos.xz; vec3 mk = texture2D(uMask, (wp - uIsl.xy) / (2.0 * uIsl.z) + 0.5).rgb;
        float n1 = texture2D(uNoise, wp * 0.021).r, n2 = texture2D(uNoise, wp * 0.13).g, n3 = texture2D(uNoise, wp * 0.7).b;
        vec3 grass = texture2D(map, wp * 0.25).rgb, soil = texture2D(uSoil, wp * 0.31).rgb, pave = texture2D(uPave, wp * 0.36).rgb;
        grass = mix(grass, texture2D(map, wp * 0.071 + 0.3).rgb, 0.4) * mix(vec3(0.62,0.70,0.50), vec3(1.12,1.02,0.72), n1);
        vec3 wN = normalize(vNormal * mat3(viewMatrix));
        float bare = clamp(smoothstep(0.62, 0.80, n1 * 0.55 + n2 * 0.45) + smoothstep(0.93, 0.80, wN.y) + smoothstep(0.15, 0.6, mk.r) * 0.9 + smoothstep(0.25, 0.8, mk.b) * 0.5, 0.0, 1.0);
        float path = smoothstep(0.42, 0.58, mk.r + (n3 - 0.5) * 0.30 + (dot(pave, vec3(0.33)) - 0.32) * 0.5);
        vec3 ground = mix(grass, soil * vec3(0.95,0.88,0.78), bare * (0.55 + 0.45 * n3));
        ground = mix(ground, pave * vec3(0.98,0.95,0.90) * (0.75 + 0.5 * n2), path);
        diffuseColor.rgb *= ground * (1.0 - 0.55 * smoothstep(0.1, 0.95, mk.b));`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = mix(texture2D(normalMap, wp * 0.25).xyz, texture2D(uPaveN, wp * 0.36).xyz, path) * 2.0 - 1.0; mapN.xy *= 1.1;
        { vec3 wn2 = normalize(vec3(mapN.x, 0.0, -mapN.y) + wN * mapN.z); normal = normalize((viewMatrix * vec4(wn2, 0.0)).xyz); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.96, 0.66 + 0.25 * n2, path);`)
      .replace('#include <aomap_fragment>', AO_INJECT);
  };
  m.customProgramCacheKey = () => 'terrain';
  return m;
}

/** Cliffs: triplanar strata with moss on ledges. */
export function cliffMaterial(tex, scale = 0.11) {
  const m = new THREE.MeshStandardMaterial({ name: 'cliff', map: tex.cliff_basecolor, normalMap: tex.cliff_normal, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, uGrass: { value: tex.grass_basecolor }, ...roomUniforms });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise, uGrass;\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', `
        vec3 wN = normalize(vNormal * mat3(viewMatrix)); vec3 bl = pow(abs(wN), vec3(5.0)); bl /= bl.x + bl.y + bl.z;
        vec3 q = vWPos * ${scale.toFixed(3)}; q.y += (texture2D(uNoise, vWPos.xz * 0.012).r - 0.5) * 0.08;
        vec3 ca = texture2D(map, q.zy).rgb * bl.x + texture2D(map, q.xy).rgb * bl.z + texture2D(map, q.xz).rgb * bl.y;
        vec3 cb = texture2D(map, q.zy * 0.27 + 0.4).rgb * bl.x + texture2D(map, q.xy * 0.27 + 0.4).rgb * bl.z + texture2D(map, q.xz * 0.27).rgb * bl.y;
        float n1 = texture2D(uNoise, vWPos.xz * 0.02 + vWPos.y * 0.03).r, n2 = texture2D(uNoise, (vWPos.xz + vWPos.yy) * 0.11).g;
        vec3 rock = ca * (0.55 + cb * 0.75); rock = mix(vec3(dot(rock, vec3(0.3,0.6,0.1))), rock, 0.6) * vec3(0.80,0.78,0.78);
        rock *= 0.55 + 0.75 * n1;
        float moss = smoothstep(0.35, 0.75, wN.y + (n2 - 0.5) * 0.7);
        rock = mix(rock, texture2D(uGrass, vWPos.xz * 0.3).rgb * vec3(0.62,0.66,0.45), moss * 0.85);
        diffuseColor.rgb *= rock;`)
      .replace('#include <normal_fragment_maps>', `{
        vec3 a = texture2D(normalMap, q.zy).xyz * 2.0 - 1.0, b = texture2D(normalMap, q.xz).xyz * 2.0 - 1.0, c = texture2D(normalMap, q.xy).xyz * 2.0 - 1.0;
        vec3 w = vec3(0.0, a.y, a.x) * bl.x + vec3(b.x, 0.0, b.y) * bl.y + vec3(c.x, c.y, 0.0) * bl.z;
        normal = normalize((viewMatrix * vec4(normalize(wN + w * 1.3), 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', AO_INJECT);
  };
  m.customProgramCacheKey = () => `cliff${scale}`;
  return m;
}

/** Sculpture without UVs: triplanar texture, with occlusion baked into the vertex colours. */
export function sculptMaterial(tex, set, color, scale = 0.2) {
  const m = new THREE.MeshStandardMaterial({ name: 'sculpt', map: tex[`${set}_basecolor`], normalMap: tex[`${set}_normal`], color, roughness: 0.86, metalness: 0, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, ...roomUniforms }); sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise;\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', `vec3 wN = normalize(vNormal * mat3(viewMatrix)), bl = pow(abs(wN), vec3(4.0)); bl /= bl.x + bl.y + bl.z; vec3 q = vWPos * ${scale.toFixed(4)};
        vec3 tx = texture2D(map, q.zy).rgb * bl.x + texture2D(map, q.xy).rgb * bl.z + texture2D(map, q.xz).rgb * bl.y; float nA = texture2D(uNoise, (vWPos.xz + vWPos.yy) * ${(scale * 0.16).toFixed(4)}).r; diffuseColor.rgb *= tx * (0.72 + 0.5 * nA);`)
      .replace('#include <color_fragment>', 'float vAO = vColor.r; diffuseColor.rgb *= mix(0.55, 1.0, vAO);')
      .replace('#include <normal_fragment_maps>', `{ vec3 a = texture2D(normalMap, q.zy).xyz * 2.0 - 1.0, b = texture2D(normalMap, q.xz).xyz * 2.0 - 1.0, c = texture2D(normalMap, q.xy).xyz * 2.0 - 1.0;
        normal = normalize((viewMatrix * vec4(normalize(wN + (vec3(0.0, a.y, a.x) * bl.x + vec3(b.x, 0.0, b.y) * bl.y + vec3(c.x, c.y, 0.0) * bl.z) * 0.55), 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', AO_INJECT + '\n reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO;');
  };
  m.customProgramCacheKey = () => `sculpt${scale}`; return m;
}

/** Leaf cards with wind and light passing through. */
export function foliageMaterial(tex, { grass = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ name: grass ? 'grass_cards' : 'leaves', map: tex.foliage, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75, metalness: 0, envMapIntensity: 0.8 });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: shared.uTime, uNoise: shared.uNoise });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform sampler2D uNoise; varying float vShade;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float gust = textureLod(uNoise, ip.xz * 0.006 + uTime * vec2(0.022, 0.013), 0.0).r;
        ${grass ? `float bend = position.y * position.y; vShade = 0.45 + 0.75 * position.y;
          float fade = 1.0 - smoothstep(55.0, 105.0, distance(ip, cameraPosition)); transformed *= fade;
          transformed.xz += vec2(0.55, 0.3) * bend * (gust - 0.35) + 0.05 * bend * sin(uTime * 3.0 + ip.x * 2.0 + ip.z);`
        : `float hgt = smoothstep(0.5, 6.0, position.y); vShade = 1.0;
          transformed.xz += vec2(0.42, 0.24) * hgt * (gust - 0.4) + 0.035 * sin(uTime * 2.1 + position.yz * 2.3 + ip.x) * hgt;`}`)
      .replace('#include <beginnormal_vertex>', grass ? 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);' : '#include <beginnormal_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vShade; uniform sampler2D uNoise;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float tn = texture2D(uNoise, vWPos.xz * 0.021).r; diffuseColor.rgb *= diffuseColor.rgb * 0.55 + 0.42;
        diffuseColor.rgb *= vShade * mix(vec3(0.72,0.86,0.58), vec3(1.16,1.02,0.66), tn);`)
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', '')
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          { vec3 Ld = directionalLights[0].direction; float tr = pow(max(dot(-normalize(vViewPosition), Ld), 0.0), 3.0);
            #ifdef USE_FOG
              tr *= fogColor.r / 0.60; // follows the daylight level
            #endif
           
            outgoingLight += diffuseColor.rgb * vec3(1.0,0.86,0.45) * tr * 0.55; }
        #endif
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `foliage${grass}`;
  return m;
}

export function waterMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ name: 'water', color: new THREE.Color().setRGB(0.012, 0.035, 0.04), roughness: 0.05, metalness: 0, normalMap: tex.water_normal, envMapIntensity: 1.5 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: shared.uTime });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <normal_fragment_maps>', `{ vec3 a = texture2D(normalMap, vWPos.xz * 0.23 + uTime * vec2(0.018, 0.011)).xyz + texture2D(normalMap, vWPos.xz * 0.37 - uTime * vec2(0.013, 0.02)).xyz - 1.0;
        normal = normalize((viewMatrix * vec4(normalize(vec3(a.x * 0.10, 1.0, a.y * 0.10)), 0.0)).xyz); }`);
  };
  m.userData.noShadow = true;
  return m;
}

/** Falling water that dissolves into mist. */
export function fallMaterial() {
  const m = new THREE.ShaderMaterial({
    name: 'waterfall', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, ...fogUniforms },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime; ${FOG_GLSL}
      void main(){ float v = vUv.y; float n = texture2D(uNoise, vec2(vUv.x * 0.9, v * 0.35 - uTime * 0.16)).g * 0.6 + texture2D(uNoise, vec2(vUv.x * 2.7, v * 0.8 - uTime * 0.29)).b * 0.5;
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x); float a = smoothstep(0.30 + v * 0.25, 0.85, n) * edge * (1.0 - smoothstep(0.55, 1.0, v)) * 0.95;
        gl_FragColor = vec4(wedgeFog(mix(vec3(0.62,0.72,0.82), vec3(1.25,1.18,1.1), n), vW), a); }`,
  });
  m.userData.noShadow = true;
  return m;
}
