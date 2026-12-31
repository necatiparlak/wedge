// Sun, height fog, sky dome, cloud sea and drifting cloud banks.
// The fog is written into three's shared fog chunks, so every material gets it, in WebXR too.
import * as THREE from 'three';
import { noiseBytes, rng } from './noise.js';
import { CLOUD_LEVEL } from './layout.js';

export const SUN = new THREE.Vector3(-0.74, 0.40, -0.36).normalize();
const v3 = (v) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

export const NOISE_TEX = (() => {
  const t = new THREE.DataTexture(noiseBytes(256), 256, 256);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
})();

export const shared = {
  uTime: { value: 0 },
  uNoise: { value: NOISE_TEX },
  uAwake: { value: 0 }, // 0..1 as regions awaken
  uFinale: { value: 0 },
};

const FOG_FN = /* glsl */`
vec3 wedgeFogTint(vec3 dir){
  float s = max(dot(dir, ${v3(SUN)}), 0.0);
  return fogColor * mix(vec3(0.90,0.97,1.06), vec3(1.0), s) + vec3(0.62,0.33,0.12) * (pow(s, 5.0) * 0.55 + pow(s, 40.0) * 0.5) * (fogColor.r / 0.60); // fogColor also carries the daylight level
}
vec3 wedgeFog(vec3 col, vec3 wp){
  vec3 d = wp - cameraPosition; float dist = length(d); vec3 dir = d / max(dist, 1e-4);
  const float H = 36.0;
  float k = d.y / H, a = abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-clamp(k, -20.0, 20.0))) / k;
  float od = fogDensity * dist * (exp(-max(cameraPosition.y - (${CLOUD_LEVEL.toFixed(1)}), -10.0) / H) * a + 0.055);
  return mix(col, wedgeFogTint(dir), 1.0 - exp(-od));
}`;

THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vWPos;\n#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\n vWPos = cameraPosition + transpose( mat3( viewMatrix ) ) * mvPosition.xyz;\n#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying vec3 vWPos;\n${FOG_FN}\n#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG\n gl_FragColor.rgb = wedgeFog( gl_FragColor.rgb, vWPos );\n#endif`;

export const FOG_COLOR = new THREE.Color().setRGB(0.60, 0.66, 0.74);
export const fogUniforms = { fogColor: { value: FOG_COLOR }, fogDensity: { value: 0.0046 } };
/** For custom ShaderMaterials: uniforms + wedgeFog(color, worldPos). */
export const FOG_GLSL = `uniform vec3 fogColor; uniform float fogDensity;\n${FOG_FN}`;

const SKY_GLSL = /* glsl */`
uniform sampler2D uNoise; uniform float uTime; uniform float uFinale;
${FOG_GLSL}
vec3 skyColor(vec3 d, float disc){
  vec3 L = ${v3(SUN)};
  float s = max(dot(d, L), 0.0), y = max(d.y, 0.0);
  vec3 zen = mix(vec3(0.075,0.17,0.36), vec3(0.066,0.145,0.33), uFinale);
  vec3 mid = mix(vec3(0.26,0.42,0.62), vec3(0.31,0.41,0.57), uFinale);
  vec3 col = mix(wedgeFogTint(normalize(vec3(d.x, 0.0, d.z))), mid, smoothstep(0.0, 0.22, y));
  col = mix(col, zen, smoothstep(0.12, 0.85, y));
  col += vec3(1.0,0.55,0.24) * (pow(s, 6.0) * 0.20 + pow(s, 48.0) * 0.5) * (1.0 + uFinale * 0.5);
  // Two sheets of cloud: high streaks and lower broken cumulus.
  if (d.y > 0.0) {
    vec2 p = d.xz / (d.y + 0.16);
    vec2 w = vec2(uTime * 0.0016, uTime * 0.0007);
    float hi = texture2D(uNoise, p * vec2(0.05, 0.16) + w).g * 0.6 + texture2D(uNoise, p * vec2(0.17, 0.46) - w).b * 0.4;
    float cir = smoothstep(0.50, 0.86, hi) * smoothstep(0.02, 0.25, d.y);
    col = mix(col, vec3(0.95,0.92,0.92) + vec3(0.9,0.45,0.15) * pow(s, 4.0), cir * 0.55);
    vec2 q = p * 0.085 + w * 1.6 + 0.31;
    float f = texture2D(uNoise, q).r * 0.62 + texture2D(uNoise, q * 3.1).g * 0.27 + texture2D(uNoise, q * 9.0).b * 0.11;
    vec2 ls = normalize(L.xz - d.xz * 0.6) * 0.022;
    float g = texture2D(uNoise, q + ls).r * 0.62 + texture2D(uNoise, (q + ls) * 3.1).g * 0.27 + texture2D(uNoise, q * 9.0).b * 0.11;
    float c = smoothstep(0.47, 0.70, f) * smoothstep(0.03, 0.2, d.y);
    float lit = clamp(0.55 + (f - g) * 4.5, 0.0, 1.0);
    vec3 cc = mix(vec3(0.36,0.43,0.55), vec3(1.25,1.08,0.92), lit) + vec3(1.5,0.8,0.35) * pow(s, 10.0) * (1.0 - c * 0.6);
    col = mix(col, cc, c * 0.86);
    col += vec3(1.0,0.86,0.66) * (smoothstep(0.99975, 0.99992, dot(d, L)) * 60.0 + pow(s, 900.0) * 3.0) * disc * (1.0 - c * 0.85);
  }
  return col * min(1.0, fogColor.r / 0.60);
}`;

export function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...shared, ...fogUniforms, uDisc: { value: 1 } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `${SKY_GLSL}\nvarying vec3 vD; uniform float uDisc; void main(){ gl_FragColor = vec4(skyColor(normalize(vD), uDisc), 1.0); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  mesh.name = 'Sky'; mesh.frustumCulled = false; mesh.renderOrder = -10;
  return mesh;
}

/**
 * Image based light. A high dynamic range panorama made from the visible sky, prefiltered: the bright field around the sun, broken cloud,
 * the sunlit cloud sea below and the darker ground close by. The disc itself is left out, because the sun is a light of its own.
 */
export function createEnvironment(renderer) {
  const scene = new THREE.Scene(), sky = createSky();
  sky.material.uniforms = { ...sky.material.uniforms, uDisc: { value: 0 } };
  sky.material.fragmentShader = sky.material.fragmentShader.replace(/void main\(\)\{.*$/s, `void main(){ vec3 d = normalize(vD), L = ${v3(SUN)}, c = skyColor(d, 0.0); float s = max(dot(d, L), 0.0);
    c += vec3(1.0,0.74,0.46) * (pow(s, 14.0) * 0.55 + pow(s, 90.0) * 2.4);
    if (d.y < 0.05) { vec2 h = normalize(d.xz), p = d.xz / (0.14 - min(d.y, 0.0)); float n = texture2D(uNoise, p * 0.045 + 0.2).r * 0.65 + texture2D(uNoise, p * 0.16).g * 0.35, t = 0.5 + 0.5 * dot(h, normalize(L.xz));
      vec3 sea = mix(vec3(0.30,0.38,0.52), vec3(1.16,0.98,0.80), smoothstep(0.30, 0.72, n)) * mix(0.72, 1.18, t); sea *= mix(vec3(1.0), vec3(0.50,0.49,0.44), smoothstep(-0.30, -0.95, d.y)); c = mix(c, sea, smoothstep(0.05, -0.10, d.y)); }
    gl_FragColor = vec4(c, 1.0); }`);
  scene.add(sky);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, 0, 0.1, 100).texture;
  sky.geometry.dispose(); sky.material.dispose();
  return tex;
}

const SEA_H = /* glsl */`
float seaH(vec2 p){
  vec2 w = vec2(uTime * 0.0011, uTime * 0.0006);
  float a = texture2D(uNoise, p * 0.00115 + w).r, b = texture2D(uNoise, p * 0.0041 - w * 1.4).g, c = texture2D(uNoise, p * 0.0135 + w * 2.6).b;
  a = smoothstep(0.2, 0.85, a); b = 1.0 - abs(b * 2.0 - 1.0);
  return a * 34.0 + b * 15.0 * (0.4 + a) + c * 5.5;
}`;

export function createCloudSea() {
  const rings = 120, seg = 220, pos = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const r = 6 * i + 0.0026 * Math.pow(i, 2.85);
    for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; pos.push(Math.sin(a) * r, 0, Math.cos(a) * r); }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + ((k + 1) % seg), c = a + seg, d = b + seg; idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...shared, ...fogUniforms },
    vertexShader: `uniform sampler2D uNoise; uniform float uTime; varying vec3 vW; ${SEA_H}
      void main(){ vec3 p = position; p.y = ${(CLOUD_LEVEL - 22).toFixed(1)} + seaH(p.xz); vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; uniform float uFinale; varying vec3 vW; ${FOG_GLSL} ${SEA_H}
      void main(){
        float e = 4.0 + length(vW - cameraPosition) * 0.012, h = seaH(vW.xz);
        vec3 n = normalize(vec3(h - seaH(vW.xz + vec2(e, 0.0)), e * 0.8, h - seaH(vW.xz + vec2(0.0, e))));
        vec3 L = ${v3(SUN)}, V = normalize(vW - cameraPosition);
        float dl = clamp(dot(n, L) * 0.7 + 0.32, 0.0, 1.0), hollow = smoothstep(4.0, 40.0, h);
        vec3 col = mix(vec3(0.27,0.36,0.52), vec3(1.22,1.02,0.84), dl * (0.45 + 0.55 * hollow));
        col += vec3(0.9,0.42,0.14) * pow(max(dot(V, L), 0.0), 6.0) * hollow * 0.8;
        col = mix(col, col * vec3(1.1,0.72,0.72), uFinale * 0.18) * (fogColor.r / 0.60);
        gl_FragColor = vec4(wedgeFog(col, vW), 1.0);
      }`,
  });
  const m = new THREE.Mesh(g, mat); m.name = 'CloudSea'; m.frustumCulled = false; m.renderOrder = 5;
  return m;
}

/** Soft billboards that hug the islands' undersides and drift past. */
export function createCloudBanks(islands) {
  const R = rng(77), n = 150, off = [], dat = [];
  for (let i = 0; i < n; i++) {
    const isl = islands[i % islands.length], a = R() * 6.283, near = i < 96;
    const d = near ? isl.r * (1.0 + R() * 1.1) + 12 : 300 + R() * 520;
    off.push((near ? isl.x : 0) + Math.sin(a) * d, near ? isl.y - 34 - R() * 32 : -30 + R() * 70, (near ? isl.z : 0) + Math.cos(a) * d);
    dat.push(near ? 34 + R() * 34 : 110 + R() * 130, R(), 0.55 + R() * 0.45, near ? 0.8 : 0.6);
  }
  return cloudMesh(off, dat, 'CloudBanks');
}

/** off: world positions. dat: size, seed, flatness, density. facing: turn fully towards the viewer, for clouds seen from below. */
export function cloudMesh(off, dat, name, facing = false, pull = 0) { // pull: metres the depth test is moved towards the viewer, so nothing cuts through a sheet
  const g = new THREE.InstancedBufferGeometry(); const base = new THREE.PlaneGeometry(1, 1);
  g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv);
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(off), 3));
  g.setAttribute('aDat', new THREE.InstancedBufferAttribute(new Float32Array(dat), 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, ...fogUniforms },
    vertexShader: `attribute vec3 aOff; attribute vec4 aDat; uniform float uTime; varying vec2 vUv; varying vec4 vD; varying vec3 vW; varying float vA;
      void main(){ vUv = uv; vD = aDat; vec3 c = aOff; c.x += sin(uTime * 0.02 + aDat.y * 40.0) * 9.0; c.y += sin(uTime * 0.05 + aDat.y * 20.0) * 1.5;
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vW = c + r * position.x * aDat.x * 1.9 + ${facing ? 'vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])' : 'vec3(0.0,1.0,0.0)'} * position.y * aDat.x * aDat.z;
        vA = smoothstep(14.0, 60.0, distance(c, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);${pull ? ` vec4 n = projectionMatrix * viewMatrix * vec4(vW + normalize(cameraPosition - vW) * ${pull.toFixed(1)}, 1.0); if (n.w > 1.0) gl_Position.z = n.z / n.w * gl_Position.w;` : ''} }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec2 vUv; varying vec4 vD; varying vec3 vW; varying float vA; ${FOG_GLSL}
      float den(vec2 u){ vec2 q = u * vec2(0.42, 0.26) + vD.y * vec2(7.0, 13.0) + uTime * 0.0012; vec2 c = (u - vec2(0.5, 0.42)) * vec2(2.05, 2.3);
        float m = 1.0 - dot(c, c); return m + (texture2D(uNoise, q).r - 0.5) * 1.35 + (texture2D(uNoise, q * 3.3).g - 0.5) * 0.6 + (texture2D(uNoise, q * 9.0).b - 0.5) * 0.24 - 0.12; }
      void main(){ float d = den(vUv), a = smoothstep(0.0, 0.75, d); vec2 b = abs(vUv - 0.5); a *= smoothstep(0.5, 0.36, max(b.x, b.y));
        a *= vD.w * vA; if (a < 0.004) discard;
        float l = clamp(0.62 + (d - den(vUv + vec2(-0.05, 0.07))) * 1.3 + (vUv.y - 0.5) * 0.5, 0.0, 1.0);
        vec3 dir = normalize(vW - cameraPosition); float s = pow(max(dot(dir, ${v3(SUN)}), 0.0), 8.0);
        vec3 col = mix(vec3(0.40,0.48,0.62), vec3(1.18,1.04,0.92), l) + vec3(1.3,0.7,0.3) * s * (1.0 - a * 0.6); col *= fogColor.r / 0.60;
        gl_FragColor = vec4(wedgeFog(col, vW), a); }`,
  });
  const m = new THREE.Mesh(g, mat); m.name = name; m.frustumCulled = false; m.renderOrder = 20;
  return m;
}

/** The renderer would pair the depth with a colour picture of the same size. This one keeps 3 bytes per texel instead of 8. */
export function shadowTarget(sun, size) {
  const { shadow } = sun; shadow.map?.depthTexture?.dispose(); shadow.map?.dispose(); shadow.mapSize.set(size, size); const map = (shadow.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })), d = (map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType));
  d.name = 'sun.shadowMap'; d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; shadow.camera.updateProjectionMatrix(); shadow.needsUpdate = true;
}
export function createSun(size) {
  const sun = new THREE.DirectionalLight(new THREE.Color().setRGB(1.0, 0.80, 0.58), 6.4);
  sun.position.copy(SUN).multiplyScalar(420); sun.castShadow = true;
  const c = sun.shadow.camera; c.left = -215; c.right = 215; c.top = 150; c.bottom = -150; c.near = 60; c.far = 800;
  sun.shadow.mapSize.set(size, size); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.09; sun.shadow.radius = 1.6;
  // The world is static, so the map is only redrawn when something large moves.
  sun.shadow.autoUpdate = false; shadowTarget(sun, size);
  return sun;
}
