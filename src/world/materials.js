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

/** Close-up detail costs a few texture reads per pixel; Low goes without. Set once, before the first material. */
export const finish = { detail: true };
/** Tangent space normal map with a second, finer reading of the same map that only shows close by. */
const DETAIL_NORMAL = (k) => `#ifdef USE_NORMALMAP_TANGENTSPACE
          vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;${finish.detail ? ` { vec2 u = vNormalMapUv * 5.3, gx = dFdx(u), gy = dFdy(u); if (closeUp > 0.01) mapN.xy += (textureGrad(normalMap, u, gx, gy).xy * 2.0 - 1.0) * ${k} * closeUp; }` : ''}
          mapN.xy *= normalScale; normal = normalize(tbn * mapN);
        #endif`;

/** The settings travel as uniforms: all weathered materials share a handful of programs instead of compiling one each.
 * amount: tonal variation, streak: water marks on walls, macro: large patches that hide the repeat, micro: pores and grain seen from close by. */
function weather(mat, amount = 0.5, streak = 0.5, macro = 0.4, micro = 0.6, local = false) {
  const on = finish.detail, own = (s) => (local ? s.replaceAll('vWPos', 'vLPos').replace('normalize(vNormal * mat3(viewMatrix))', 'normalize(vLN)') : s); mat.userData.weather = [amount, streak, macro, micro]; // local: the pattern belongs to the stone and moves with it
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, uWx: { value: new THREE.Vector4(amount, streak, macro, micro) }, ...roomUniforms });
    if (local) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLPos, vLN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLPos = position; vLN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise; uniform vec4 uWx;${local ? ' varying vec3 vLPos, vLN;' : ''}\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', own(`#include <map_fragment>
        vec3 wN = normalize(vNormal * mat3(viewMatrix)); float closeUp = smoothstep(17.0, 4.0, length(vViewPosition)), grit = 1.0;
        #ifdef USE_MAP
          { vec3 avg = textureLod(map, vMapUv, 12.0).rgb + 0.02; diffuseColor.rgb *= mix(vec3(1.0), clamp((texture2D(map, vMapUv * 0.31 + 0.27).rgb + 0.02) / avg, 0.6, 1.45), uWx.z);
            ${on ? `vec2 du = vMapUv * 5.3 + 0.13, gx = dFdx(du), gy = dFdy(du); if (closeUp > 0.01) { grit = clamp(dot((textureGrad(map, du, gx, gy).rgb + 0.02) / avg, vec3(0.3333)), 0.45, 1.5); diffuseColor.rgb *= mix(1.0, grit, closeUp * uWx.w); }` : ''} }
        #endif
        float nA = texture2D(uNoise, vWPos.xz * 0.013 + vWPos.y * 0.009).r, nB = texture2D(uNoise, (vWPos.xz + vWPos.yx) * 0.07).g;
        float side = abs(wN.x) > abs(wN.z) ? vWPos.z : vWPos.x;
        float st = texture2D(uNoise, vec2(side * 0.21, vWPos.y * 0.011)).b * 0.65 + texture2D(uNoise, vec2(side * 0.33, vWPos.y * 0.03)).g * 0.35;
        float upright = 1.0 - abs(wN.y), wet = smoothstep(0.46, 0.74, st) * upright * uWx.y;
        diffuseColor.rgb *= mix(1.0, 0.58 + 0.84 * (nA * 0.6 + nB * 0.4), uWx.x);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.59, 0.57), wet);
        float damp = smoothstep(0.46, 0.68, nA + (nB - 0.5) * 0.35) * upright * uWx.y * 0.55 * (0.35 + 0.65 * max(dot(wN.xz, vec2(0.90, 0.43)), 0.0)); // shaded sides stay damp longer
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.81, 0.70), damp);
        float dust = smoothstep(0.8, 0.96, wN.y) * smoothstep(0.42, 0.7, nB) * uWx.x * 0.6; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.76, 0.68), dust);`) + (local ? `
        { float rad = length(vLPos.xz), ang = atan(vLPos.x, vLPos.z); vec2 sk = vec2(ang * max(rad, 1.0), upright > 0.5 ? vLPos.y : rad);
          diffuseColor.rgb *= 0.72 + 0.56 * texture2D(uNoise, vec2(ang * 0.21, rad * 0.004 + 0.31)).r; // every stone was cut from a slightly different bed
          float va = abs(texture2D(uNoise, sk * vec2(0.036, 0.055)).g - 0.5), vb = abs(texture2D(uNoise, sk.yx * vec2(0.09, 0.07) + 0.4).r - 0.5), keep = smoothstep(0.40, 0.60, texture2D(uNoise, sk * 0.021 + 0.7).b);
          float line = max(1.0 - smoothstep(0.0, 0.011, va), (1.0 - smoothstep(0.0, 0.007, vb)) * 0.7) * keep, lip = (1.0 - smoothstep(0.011, 0.040, va)) * keep; diffuseColor.rgb *= 1.0 + 0.30 * lip; diffuseColor.rgb *= 1.0 - 0.72 * line;
          float chip = smoothstep(0.66, 0.74, texture2D(uNoise, sk * 0.16).g); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.26, 1.22, 1.16), chip * 0.6); }` : ''))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (0.80 + 0.42 * nB) * mix(1.0, 1.35 - 0.35 * grit, closeUp * 0.7) - wet * 0.16 - damp * 0.08 + dust * 0.15, 0.04, 1.0);`)
      .replace('#include <normal_fragment_maps>', DETAIL_NORMAL('0.9 * uWx.w'))
      .replace('#include <aomap_fragment>', AO_INJECT);
  };
  mat.customProgramCacheKey = () => `weather${local}`;
  return mat;
}
/** The same stone for something that moves. */
export const loose = (mat) => { const m = mat.clone(), [a, b, c, d] = mat.userData.weather; return weather(m, a, b, c, d, true); };

/** The same picture with its own repeat. Shares the copy on the GPU; the picture itself has already been let go. */
export function share(t) { const v = t.source.version, c = t.clone(); t.source.version = v; return c; }

/** Four at a time: decoded, sent to the GPU and released, so loading never holds all pictures in memory at once. */
export async function loadTextures(renderer, lite, onProgress) {
  const loader = new THREE.ImageBitmapLoader(), tex = {}, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const names = ['concrete', 'concrete_board', 'dark_stone', 'marble', 'paving', 'cliff', 'grass', 'soil', 'dark_metal', 'champagne', 'plaster', 'bark'];
  const jobs = names.flatMap((n) => ['basecolor', 'normal', 'orm'].map((k) => [`${n}_${k}`, k === 'basecolor']));
  jobs.push(['foliage', true], ['water_normal', false]);
  loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const total = jobs.length; let done = 0;
  const get = async (url) => { try { return await loader.loadAsync(url); } catch { await new Promise((r) => setTimeout(r, 1200)); return loader.loadAsync(`${url}?again`); } };
  const work = async () => { for (let job; (job = jobs.shift());) {
    const [file, srgb] = job, image = await get(`${BASE}${lite ? 'lite/' : ''}${file}.webp`), t = new THREE.Texture(image); t.flipY = false; t.name = file;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true; renderer.initTexture(t); image.close?.(); tex[file] = t; onProgress?.(++done / total);
  } };
  await Promise.all([work(), work(), work(), work()]);
  return tex;
}

/** xyz: where the yellow plates lead. w: how strongly, 0 in daylight. */
export const tactileGoal = { value: new THREE.Vector4(0, -999, 0, 0) };

export function createMaterials(tex) {
  const std = (name, set, tile, o = {}, w = [0.5, 0.5]) => {
    const t = (k) => { const c = share(tex[`${set}_${k}`]); c.repeat.set(1 / tile, 1 / tile); return c; };
    const orm = t('orm');
    const m = new THREE.MeshStandardMaterial({
      map: t('basecolor'), normalMap: t('normal'), roughnessMap: orm, metalnessMap: orm, aoMap: orm,
      roughness: 1, metalness: 1, color: o.color ?? 0xffffff, side: o.side ?? THREE.FrontSide, envMapIntensity: o.env ?? 1,
    });
    m.normalScale.setScalar(o.bump ?? 1); m.roughness = o.rough ?? 1; m.metalness = o.metal ?? 1; m.name = name;
    return w ? weather(m, ...w) : m;
  };
  const M = {
    concrete: std('concrete', 'concrete', 5, { color: 0xe9e4dc, bump: 1.25 }, [0.55, 0.7, 0.5, 0.75]),
    concrete_warm: std('concrete_warm', 'concrete', 5, { color: 0xf3dfc6, bump: 1.25 }, [0.45, 0.6, 0.5, 0.7]),
    board: std('board', 'concrete_board', 3.2, { color: 0xd9d4cc, bump: 1.5 }, [0.5, 0.75, 0.35, 0.6]),
    stone: std('stone', 'dark_stone', 7, { color: 0x9a9ca6, rough: 0.8, bump: 0.45 }, [0.4, 0.3, 0.55, 0.7]),
    gloss: std('gloss', 'dark_stone', 5, { color: 0x5a5c66, rough: 0.24, bump: 0.05 }, [0.2, 0.1, 0.3, 0.2]),
    marble: std('marble', 'marble', 4, { color: 0xf2ece4, rough: 0.75 }, [0.35, 0.35, 0.35, 0.3]),
    paving: std('paving', 'paving', 2.7, { color: 0xddd6ca }, [0.5, 0, 0.35, 0.55]),
    plaster: std('plaster', 'plaster', 6, { color: 0xfff6ec, bump: 0.5 }, [0.22, 0.14, 0.25, 0.45]),
    blush: std('blush', 'plaster', 6, { color: 0xeaa68c, bump: 0.5 }, [0.25, 0.16, 0.25, 0.45]),
    metal: std('metal', 'dark_metal', 2, { rough: 0.95 }, [0.35, 0.2, 0.5, 0.6]),
    champagne: std('champagne', 'champagne', 2, { rough: 1 }, [0.28, 0.15, 0.3, 0.35]),
    mirror: std('mirror', 'dark_metal', 3, { color: 0xffffff, rough: 0.12, bump: 0.08 }, [0.1, 0.0, 0.1, 0.1]),
    bark: std('bark', 'bark', 1.2, { color: 0xc9bcae, bump: 1.6 }, [0.45, 0, 0.5, 0.7]),
    turf: std('turf', 'grass', 5, { color: 0x8fb07a }, [0.35, 0]),
    wood: std('wood', 'concrete_board', 2.4, { color: 0xa8784c, bump: 1.1, rough: 1 }, [0.5, 0.35, 0.3, 0.6]),
    carpet: std('carpet', 'plaster', 1.1, { color: 0x9c1016, bump: 1.6 }, [0.25, 0, 0.2, 0.7]),
    orange: std('orange', 'plaster', 6, { color: 0xe2571a, bump: 0.4 }, [0.25, 0.2]),
    red: std('red', 'plaster', 6, { color: 0xc23a22, bump: 0.6 }, [0.4, 0.4]),
    yellow: std('yellow', 'plaster', 6, { color: 0xe8b020, bump: 0.6 }, [0.4, 0.4]),
    cheese: std('cheese', 'plaster', 5, { color: 0xf5b52e, bump: 0.7 }, [0.3, 0.12, 0.25, 0.45]),
    cheese_rim: std('cheese_rim', 'plaster', 5, { color: 0xd98c1c, bump: 0.5 }, [0.35, 0.1]),
    tactile: std('tactile', 'plaster', 3, { color: 0xf0b414, bump: 0.5 }, [0.35, 0.1]),
    tactile_base: std('tactile_base', 'plaster', 3, { color: 0xe2a70f, bump: 0.5 }, [0.35, 0.1]),
    toy_lavender: std('toy_lavender', 'plaster', 3, { color: 0xc6b4e4, bump: 0.22, rough: 0.68 }, [0.16, 0, 0.08, 0.14]),
    toy_cream: std('toy_cream', 'plaster', 3, { color: 0xf6ead4, bump: 0.22, rough: 0.68 }, [0.16, 0, 0.08, 0.14]),
    toy_yellow: std('toy_yellow', 'plaster', 3, { color: 0xf1cf7f, bump: 0.22, rough: 0.68 }, [0.16, 0, 0.08, 0.14]),
    toy_green: std('toy_green', 'plaster', 3, { color: 0xa9c48f, bump: 0.22, rough: 0.68 }, [0.16, 0, 0.08, 0.14]),
    toy_wood: std('toy_wood', 'concrete_board', 1.1, { color: 0xffffff, bump: 0.35, rough: 0.8 }, [0.2, 0, 0.15, 0.3]),
    blue: std('blue', 'plaster', 6, { color: 0x2f5f9a, bump: 0.6 }, [0.4, 0.4]),
  };
  M.tactile.emissive = new THREE.Color().setRGB(0.95, 0.52, 0.02); M.tactile.emissiveIntensity = 0.05; M.tactile_base.emissive = M.tactile.emissive.clone(); M.tactile_base.emissiveIntensity = 0.02;
  for (const m of [M.tactile, M.tactile_base]) { // in the dark the plates brighten towards the stone of Ihmal, and a slow pulse runs to it
    const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { was.call(m, sh, r); Object.assign(sh.uniforms, { uTime: shared.uTime, uGoal: tactileGoal }); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uGoal;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float g = distance(vWPos, uGoal.xyz); totalEmissiveRadiance *= 1.0 + uGoal.w * (0.9 * exp(-g * g / 30.0) + 0.75 * pow(0.5 + 0.5 * sin(g * 0.62 + uTime * 1.5), 7.0) * smoothstep(75.0, 8.0, g)); }`); }; m.customProgramCacheKey = () => key + 'goal';
  }
  M.biscuit = new THREE.MeshStandardMaterial({ name: 'biscuit', vertexColors: true, roughness: 0.92 });
  M.toy_wood.color.setRGB(2.1, 1.5, 0.92); // pale beech
  M.mirror.color.setScalar(4.2); // lifts the dark metal set to a pale polished steel
  // Blank face of an exhibit frame, waiting for real portfolio material.
  M.blank = std('blank', 'plaster', 6, { color: 0xf4f1ea, bump: 0.3 }, [0.15, 0.1]);
  M.white = new THREE.MeshStandardMaterial({ name: 'white', color: 0xe9ebe4, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  weather(M.white, 0.6, 0, 0, 0);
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
export function terrainMaterial(tex, island, mask, tint = 0xffffff, shore = -9999) { // shore: height of open water; ground near and below it is wet
  const t = (n, tile) => { const c = share(tex[n]); c.repeat.set(1 / tile, 1 / tile); return c; };
  const m = new THREE.MeshStandardMaterial({ name: `terrain_${island.id}`, map: t('grass_basecolor', 4), normalMap: t('grass_normal', 4), roughness: 0.95, metalness: 0, color: tint });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uNoise: shared.uNoise, ...roomUniforms, uMask: { value: mask }, uIsl: { value: new THREE.Vector3(island.x, island.z, mask.userData.half) },
      uSoil: { value: tex.soil_basecolor }, uPave: { value: tex.paving_basecolor }, uPaveN: { value: tex.paving_normal }, uShore: { value: shore },
    });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise, uMask, uSoil, uPave, uPaveN; uniform vec3 uIsl; uniform float uShore;\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', `
        vec2 wp = vWPos.xz; vec3 mk = texture2D(uMask, (wp - uIsl.xy) / (2.0 * uIsl.z) + 0.5).rgb;
        float n1 = texture2D(uNoise, wp * 0.021).r, n2 = texture2D(uNoise, wp * 0.13).g, n3 = texture2D(uNoise, wp * 0.7).b;
        vec3 grass = texture2D(map, wp * 0.25).rgb, soil = texture2D(uSoil, wp * 0.31).rgb, pave = texture2D(uPave, wp * 0.36).rgb;
        grass = mix(grass, texture2D(map, wp * 0.071 + 0.3).rgb, 0.4) * mix(vec3(0.60,0.70,0.48), vec3(1.14,1.00,0.70), n1);
        float dry = smoothstep(0.52, 0.74, n2 * 0.6 + n1 * 0.4); grass = mix(grass, vec3(dot(grass, vec3(0.4))) * vec3(1.32,1.06,0.62), dry * 0.55); // sun-bleached patches
        vec3 wN = normalize(vNormal * mat3(viewMatrix));
        float bare = clamp(smoothstep(0.62, 0.80, n1 * 0.55 + n2 * 0.45) + smoothstep(0.93, 0.80, wN.y) + smoothstep(0.15, 0.6, mk.r) * 0.9 + smoothstep(0.25, 0.8, mk.b) * 0.5, 0.0, 1.0);
        float path = smoothstep(0.42, 0.58, mk.r + (n3 - 0.5) * 0.30 + (dot(pave, vec3(0.33)) - 0.32) * 0.5);
        vec3 ground = mix(grass, soil * vec3(0.95,0.88,0.78), bare * (0.55 + 0.45 * n3));
        ground = mix(ground, pave * vec3(0.98,0.95,0.90) * (0.75 + 0.5 * n2), path);
        float closeUp = smoothstep(14.0, 3.0, length(vViewPosition)); ground *= mix(1.0, 0.72 + 0.56 * texture2D(uNoise, wp * 2.3).g, closeUp * 0.8);
        ground *= mix(vec3(1.0), vec3(0.70,0.72,0.66), smoothstep(0.30, 0.52, mk.r) * smoothstep(0.80, 0.55, mk.r) * 0.6); // earth trodden dark along the edge of the paving
        float under = uShore - vWPos.y + (n3 - 0.5) * 0.10, soak = smoothstep(-0.30, 0.02, under); ground *= mix(1.0, 0.50, soak); ground = mix(ground, ground * vec3(0.28,0.42,0.34), smoothstep(0.05, 0.75, under));
        diffuseColor.rgb *= ground * (1.0 - 0.6 * smoothstep(0.05, 0.9, mk.b));`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = mix(texture2D(normalMap, wp * 0.25).xyz, texture2D(uPaveN, wp * 0.36).xyz, path) * 2.0 - 1.0; mapN.xy *= 1.35;
        { vec3 wn2 = normalize(vec3(mapN.x, 0.0, -mapN.y) + wN * mapN.z); normal = normalize((viewMatrix * vec4(wn2, 0.0)).xyz); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(0.96, 0.62 + 0.30 * n2, path), 0.30, soak * 0.8);`)
      .replace('#include <aomap_fragment>', AO_INJECT);
  };
  m.customProgramCacheKey = () => 'terrain';
  return m;
}

/** Cliffs: triplanar strata with moss on ledges. */
export function cliffMaterial(tex, scale = 0.11) {
  const m = new THREE.MeshStandardMaterial({ name: 'cliff', map: tex.cliff_basecolor, normalMap: tex.cliff_normal, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, uGrass: { value: tex.grass_basecolor }, uScale: { value: scale }, ...roomUniforms });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise, uGrass; uniform float uScale;\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', `
        vec3 wN = normalize(vNormal * mat3(viewMatrix)); vec3 bl = pow(abs(wN), vec3(5.0)); bl /= bl.x + bl.y + bl.z;
        vec3 q = vWPos * uScale; q.y += (texture2D(uNoise, vWPos.xz * 0.012).r - 0.5) * 0.08;
        vec3 ca = texture2D(map, q.zy).rgb * bl.x + texture2D(map, q.xy).rgb * bl.z + texture2D(map, q.xz).rgb * bl.y;
        vec3 cb = texture2D(map, q.zy * 0.27 + 0.4).rgb * bl.x + texture2D(map, q.xy * 0.27 + 0.4).rgb * bl.z + texture2D(map, q.xz * 0.27).rgb * bl.y;
        float n1 = texture2D(uNoise, vWPos.xz * 0.02 + vWPos.y * 0.03).r, n2 = texture2D(uNoise, (vWPos.xz + vWPos.yy) * 0.11).g, steep = 1.0 - abs(wN.y), run = abs(wN.x) > abs(wN.z) ? vWPos.z : vWPos.x;
        vec3 rock = ca * (0.55 + cb * 0.75); rock = mix(vec3(dot(rock, vec3(0.3,0.6,0.1))), rock, 0.75) * vec3(0.86,0.84,0.84);
        // Beds of different stone, one above the other, gently folded
        float h = vWPos.y + texture2D(uNoise, vWPos.xz * 0.006).r * 11.0 + (texture2D(uNoise, vWPos.xz * 0.045).g - 0.5) * 2.4;
        float bed = texture2D(uNoise, vec2(h * 0.021, 0.37)).r * 0.55 + texture2D(uNoise, vec2(h * 0.083, 0.71)).g * 0.45, seam = smoothstep(0.60, 0.72, texture2D(uNoise, vec2(h * 0.24, 0.13)).b);
        rock *= mix(vec3(0.70,0.73,0.80), vec3(1.20,1.09,0.95), smoothstep(0.34, 0.66, bed)); rock *= mix(1.0, 0.70, seam * steep);
        rock = mix(rock, rock * vec3(1.26,0.95,0.72), smoothstep(0.60, 0.80, texture2D(uNoise, vec2(run * 0.013, h * 0.031)).g) * 0.42); // iron
        rock *= 0.68 + 0.68 * n1;
        // Cracks, and dark seepage running down from the ledges
        float cr = mix(texture2D(uNoise, q.zy * vec2(0.42, 0.20)).g, texture2D(uNoise, q.xy * vec2(0.42, 0.20)).g, bl.z / (bl.x + bl.z + 0.001)), crack = (1.0 - smoothstep(0.0, 0.020, abs(cr - 0.5))) * smoothstep(0.40, 0.58, n2) * steep; rock *= 1.0 - 0.62 * crack;
        float seep = smoothstep(0.56, 0.76, texture2D(uNoise, vec2(run * 0.047, vWPos.y * 0.006)).b * 0.7 + n1 * 0.3) * steep; rock *= mix(vec3(1.0), vec3(0.50,0.53,0.52), seep * 0.8);
        ${finish.detail ? `float closeUp = smoothstep(42.0, 9.0, length(vViewPosition)); vec3 k3 = q * 4.3, kx = dFdx(k3), ky = dFdy(k3);
        if (closeUp > 0.01) { vec3 fine = textureGrad(map, k3.zy, kx.zy, ky.zy).rgb * bl.x + textureGrad(map, k3.xy, kx.xy, ky.xy).rgb * bl.z + textureGrad(map, k3.xz, kx.xz, ky.xz).rgb * bl.y; rock *= mix(1.0, clamp(dot(fine, vec3(0.3333)) / (dot(textureLod(map, q.xz, 12.0).rgb, vec3(0.3333)) + 0.02), 0.45, 1.6), closeUp * 0.7); }` : ''}
        float moss = smoothstep(0.42, 0.78, wN.y + (n2 - 0.5) * 0.75 + (0.30 - dot(ca, vec3(0.3333))) * 0.7); vec3 green = texture2D(uGrass, vWPos.xz * 0.3).rgb * mix(vec3(0.46,0.56,0.34), vec3(0.78,0.74,0.44), n1);
        rock = mix(rock, green, moss * 0.88); rock = mix(rock, rock * vec3(0.72,0.80,0.60), smoothstep(0.15, 0.5, wN.y + (n1 - 0.5)) * (1.0 - moss) * 0.6); // lichen where moss gives way to stone
        diffuseColor.rgb *= rock;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(0.88 + 0.12 * n2, 0.52, seep * (1.0 - moss) * 0.8), 0.3, 1.0);')
      .replace('#include <normal_fragment_maps>', `{
        vec3 a = texture2D(normalMap, q.zy).xyz * 2.0 - 1.0, b = texture2D(normalMap, q.xz).xyz * 2.0 - 1.0, c = texture2D(normalMap, q.xy).xyz * 2.0 - 1.0;
        ${finish.detail ? 'if (closeUp > 0.01) { a.xy += (textureGrad(normalMap, k3.zy, kx.zy, ky.zy).xy * 2.0 - 1.0) * closeUp * 0.8; b.xy += (textureGrad(normalMap, k3.xz, kx.xz, ky.xz).xy * 2.0 - 1.0) * closeUp * 0.8; c.xy += (textureGrad(normalMap, k3.xy, kx.xy, ky.xy).xy * 2.0 - 1.0) * closeUp * 0.8; }' : ''}
        vec3 w = vec3(0.0, a.y, a.x) * bl.x + vec3(b.x, 0.0, b.y) * bl.y + vec3(c.x, c.y, 0.0) * bl.z;
        normal = normalize((viewMatrix * vec4(normalize(wN + w * mix(1.7, 0.8, moss)), 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', AO_INJECT);
  };
  m.customProgramCacheKey = () => 'cliff';
  return m;
}

/** Sculpture without UVs: triplanar texture, with occlusion baked into the vertex colours. */
export function sculptMaterial(tex, set, color, scale = 0.2) {
  const m = new THREE.MeshStandardMaterial({ name: 'sculpt', map: tex[`${set}_basecolor`], normalMap: tex[`${set}_normal`], color, roughness: 0.86, metalness: 0, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, uScale: { value: scale }, ...roomUniforms }); sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise; uniform float uScale;\n${ROOM_GLSL}`)
      .replace('#include <map_fragment>', `vec3 wN = normalize(vNormal * mat3(viewMatrix)), bl = pow(abs(wN), vec3(4.0)); bl /= bl.x + bl.y + bl.z; vec3 q = vWPos * uScale;
        vec3 tx = texture2D(map, q.zy).rgb * bl.x + texture2D(map, q.xy).rgb * bl.z + texture2D(map, q.xz).rgb * bl.y; float nA = texture2D(uNoise, (vWPos.xz + vWPos.yy) * uScale * 0.16).r; diffuseColor.rgb *= tx * (0.72 + 0.5 * nA);`)
      .replace('#include <color_fragment>', 'float vAO = vColor.r; diffuseColor.rgb *= mix(0.55, 1.0, vAO);')
      .replace('#include <normal_fragment_maps>', `{ vec3 a = texture2D(normalMap, q.zy).xyz * 2.0 - 1.0, b = texture2D(normalMap, q.xz).xyz * 2.0 - 1.0, c = texture2D(normalMap, q.xy).xyz * 2.0 - 1.0;
        normal = normalize((viewMatrix * vec4(normalize(wN + (vec3(0.0, a.y, a.x) * bl.x + vec3(b.x, 0.0, b.y) * bl.y + vec3(c.x, c.y, 0.0) * bl.z) * 0.55), 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', AO_INJECT + '\n reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO;');
  };
  m.customProgramCacheKey = () => 'sculpt'; return m;
}

/** Weathered stone for the hand above the Forum. Vertex colours: r shade, g relief (0.5 flat), b distance along the arm, a the sun's own shadow. */
export function skyHandMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ name: 'sky_hand', map: tex.concrete_basecolor, normalMap: tex.concrete_normal, color: 0xf4ebdf, roughness: 0.92, metalness: 0, vertexColors: true, envMapIntensity: 0.9, transparent: true }); // opaque but for the forearm, which thins out into the clouds
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: shared.uNoise, uTime: shared.uTime, uFinale: shared.uFinale }); sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\nuniform sampler2D uNoise; uniform float uTime, uFinale;
        vec3 tri(sampler2D s, vec3 q, vec3 b){ return texture2D(s, q.zy).rgb * b.x + texture2D(s, q.xy).rgb * b.z + texture2D(s, q.xz).rgb * b.y; }`)
      .replace('#include <map_fragment>', `vec3 wN = normalize(vNormal * mat3(viewMatrix)), bl = pow(abs(wN), vec3(4.0)); bl /= bl.x + bl.y + bl.z;
        float veil = smoothstep(0.0, 0.26, vColor.b + (texture2D(uNoise, vWPos.xy * 0.006 + uTime * 0.0012).r - 0.5) * 0.24); if (veil > 0.985) discard;
        vec3 stone = tri(map, vWPos * 0.036, bl) * 0.55 + tri(map, vWPos * 0.13, bl) * 0.45; stone = pow(stone / 0.55, vec3(1.7)) * 0.55; vec3 streak = texture2D(uNoise, vec2(vWPos.x * 0.05, vWPos.y * 0.008 + vWPos.z * 0.006)).rgb, big = tri(uNoise, vWPos * 0.011, bl), mid = tri(uNoise, vWPos * 0.034 + big * 0.12, bl);
        float crack = (1.0 - smoothstep(0.0, 0.016, abs(mid.r - 0.5))) * smoothstep(0.50, 0.62, big.g), pit = smoothstep(0.70, 0.80, tri(uNoise, vWPos * 0.21, bl).b);
        diffuseColor.rgb *= stone * (0.80 + 0.42 * big.r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * vec3(1.05, 1.0, 0.94), 0.35);
        diffuseColor.rgb *= mix(vec3(0.40, 0.36, 0.32), vec3(1.0), smoothstep(0.08, 0.52, vColor.g)) * mix(1.0, 1.16, smoothstep(0.55, 0.95, vColor.g)); diffuseColor.rgb *= 1.0 - crack * 0.66 - pit * 0.28; diffuseColor.rgb *= mix(1.0, 0.80, smoothstep(0.52, 0.72, streak.g));`)
      .replace('#include <color_fragment>', 'float vAO = vColor.r; diffuseColor.rgb *= mix(0.62, 1.0, vAO);')
      .replace('#include <normal_fragment_maps>', `{ vec3 q = vWPos * 0.06, a = texture2D(normalMap, q.zy).xyz * 2.0 - 1.0, b = texture2D(normalMap, q.xz).xyz * 2.0 - 1.0, c = texture2D(normalMap, q.xy).xyz * 2.0 - 1.0;
        normal = normalize((viewMatrix * vec4(normalize(wN + (vec3(0.0, a.y, a.x) * bl.x + vec3(b.x, 0.0, b.y) * bl.y + vec3(c.x, c.y, 0.0) * bl.z) * 0.72), 0.0)).xyz); }`)
      .replace('#include <aomap_fragment>', `reflectedLight.directDiffuse *= vColor.a; reflectedLight.directSpecular *= vColor.a; reflectedLight.indirectDiffuse *= vAO * 0.62; reflectedLight.indirectSpecular *= vAO;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.02, 0.93, 0.80) * (fogColor.r / 0.60) * vAO * pow(max(dot(normal, normalize((viewMatrix * vec4(-0.86, 0.10, 0.36, 0.0)).xyz)), 0.0), 1.2) * 0.95; // light raking in from the bright side of the clouds
        { float hit = smoothstep(0.88, 1.0, uFinale), d = distance(vWPos, vec3(0.0, 124.0, 0.0)); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(3.2, 1.35, 0.5) * hit * exp(-d / 17.0) * (0.35 + 0.65 * max(0.0, dot(wN, normalize(vec3(0.0, 92.0, 8.0) - vWPos)))); }`)
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, vec3(0.86, 0.85, 0.87), veil * 0.7); diffuseColor.a = 1.0 - veil * veil;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'sky_hand'; return m;
}

/** Leaf cards with wind and light passing through. */
export function foliageMaterial(tex, { grass = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ name: grass ? 'grass_cards' : 'leaves', map: tex.foliage, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75, metalness: 0, envMapIntensity: 0.8 });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: shared.uTime, uNoise: shared.uNoise });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform sampler2D uNoise; varying float vShade; varying vec2 vKin;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.0);
        #endif
        float gust = textureLod(uNoise, ip.xz * 0.006 + uTime * vec2(0.022, 0.013), 0.0).r, puff = textureLod(uNoise, ip.xz * 0.031 + uTime * vec2(0.06, 0.035), 0.0).g;
        vKin = fract(sin(vec2(dot(ip.xz, vec2(12.9898, 78.233)), dot(ip.xz, vec2(39.346, 11.135)))) * 43758.5453); // own character of every plant
        ${grass ? `transformed.y *= 0.62 + 0.85 * vKin.x * vKin.x + 0.25 * vKin.y; transformed.xz *= 0.72 + 0.55 * vKin.y; float bend = position.y * position.y; vShade = 0.30 + 0.92 * position.y;
          float fade = 1.0 - smoothstep(55.0, 105.0, distance(ip, cameraPosition)); transformed *= fade;
          transformed.xz += vec2(0.55, 0.3) * bend * ((gust - 0.35) + (puff - 0.5) * 0.7) + 0.05 * bend * sin(uTime * 3.0 + ip.x * 2.0 + ip.z) + (vKin - 0.5) * bend * 0.35;`
        : `float hgt = smoothstep(0.5, 6.0, position.y); vShade = 1.0;
          transformed.xz += vec2(0.42, 0.24) * hgt * ((gust - 0.4) + (puff - 0.5) * 0.35) + 0.035 * sin(uTime * 2.1 + position.yz * 2.3 + ip.x) * hgt;`}`)
      .replace('#include <beginnormal_vertex>', grass ? 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);' : '#include <beginnormal_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vShade; varying vec2 vKin; uniform sampler2D uNoise;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float tn = texture2D(uNoise, vWPos.xz * 0.021).r; diffuseColor.rgb *= diffuseColor.rgb * 0.55 + 0.42;
        diffuseColor.rgb *= vShade * mix(vec3(0.70,0.86,0.58), vec3(1.16,1.02,0.66), tn);
        ${grass ? `diffuseColor.rgb *= mix(vec3(0.74,0.90,0.70), vec3(1.10,1.05,0.92), vKin.x); diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.4)) * vec3(1.55,1.20,0.62), smoothstep(0.80, 0.97, vKin.y * 0.75 + tn * 0.35) * 0.75); // some of it has dried`
        : `float leaf = texture2D(uNoise, (vWPos.xz + vWPos.yx) * 0.33).g; diffuseColor.rgb *= mix(vec3(0.80,0.92,0.78), vec3(1.14,1.06,0.86), vKin.x) * (0.74 + 0.52 * leaf); diffuseColor.rgb *= mix(0.46, 1.10, smoothstep(-0.45, 0.85, normalize(vNormal * mat3(viewMatrix)).y)); // the heart of a crown is darker`}`)
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', '')
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          { vec3 Ld = directionalLights[0].direction; float tr = pow(max(dot(-normalize(vViewPosition), Ld), 0.0), 3.0);
            #ifdef USE_FOG
              tr *= fogColor.r / 0.60; // follows the daylight level
            #endif
           
            outgoingLight += diffuseColor.rgb * vec3(1.0,0.86,0.45) * tr * (0.36 + 0.20 * vKin.y); }
        #endif
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `foliage${grass}`;
  return m;
}

/** Still water: slow layers of ripples, clear at your feet, a mirror towards the horizon. clear: how much of the bed shows from straight above. */
export function waterMaterial(tex, clear = 0.3) {
  const m = new THREE.MeshStandardMaterial({ name: 'water', color: new THREE.Color().setRGB(0.014, 0.050, 0.052), roughness: 0.045, metalness: 0, normalMap: tex.water_normal, envMapIntensity: 1.45, transparent: clear > 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: shared.uTime, uNoise: shared.uNoise });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform sampler2D uNoise;')
      .replace('#include <map_fragment>', `float far = length(vViewPosition), graze = pow(1.0 - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0.0, 1.0), 3.0); diffuseColor.rgb *= 0.7 + 0.7 * texture2D(uNoise, vWPos.xz * 0.05).r; diffuseColor.a = mix(1.0 - ${clear.toFixed(2)}, 1.0, graze);`)
      .replace('#include <normal_fragment_maps>', `{ vec2 p = vWPos.xz; float calm = texture2D(uNoise, p * 0.021 + uTime * 0.004).g; vec2 n = texture2D(normalMap, p * 0.21 + uTime * vec2(0.018, 0.011)).xy + texture2D(normalMap, p * 0.37 - uTime * vec2(0.013, 0.02)).xy - 1.0; n += (texture2D(normalMap, p * 1.13 + uTime * vec2(-0.031, 0.024)).xy - 0.5) * smoothstep(16.0, 3.0, far) * 0.9;
        normal = normalize((viewMatrix * vec4(normalize(vec3(n.x, 1.0, n.y) * vec3(vec2(mix(0.05, 0.15, calm) * mix(1.0, 0.45, smoothstep(12.0, 60.0, far))), 1.0).xzy), 0.0)).xyz); }`);
  };
  m.customProgramCacheKey = () => `water${clear}`; m.userData.noShadow = true;
  return m;
}

/** Falling water: a dense tongue at the lip that tears into strands and dissolves into mist. */
export function fallMaterial() {
  const m = new THREE.ShaderMaterial({
    name: 'waterfall', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...shared, ...fogUniforms },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform sampler2D uNoise; uniform float uTime; ${FOG_GLSL}
      void main(){ float v = vUv.y, x = vUv.x + (texture2D(uNoise, vec2(vUv.x * 0.6, v * 0.5 - uTime * 0.11)).r - 0.5) * 0.10 * v;
        float body = texture2D(uNoise, vec2(x * 0.8, v * 0.30 - uTime * 0.15)).g, strand = texture2D(uNoise, vec2(x * 2.6, v * 0.42 - uTime * 0.26)).b, spray = texture2D(uNoise, vec2(x * 5.5, v * 2.1 - uTime * 0.55)).r;
        float n = body * 0.45 + strand * 0.40 + spray * 0.25, edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float solid = smoothstep(0.22, 0.02, v) * 0.55, a = clamp(smoothstep(0.34 + v * 0.22, 0.74, n) + solid, 0.0, 1.0) * edge * (1.0 - smoothstep(0.50, 1.0, v)) * 0.95;
        vec3 c = mix(vec3(0.40,0.55,0.66), vec3(1.22,1.17,1.10), smoothstep(0.36, 0.70, n)); c = mix(c * vec3(0.55,0.72,0.78), c, smoothstep(0.0, 0.10, v)); // glassy where it leaves the edge
        gl_FragColor = vec4(wedgeFog(c * (fogColor.r / 0.60), vW), a); }`,
  });
  m.userData.noShadow = true;
  return m;
}
