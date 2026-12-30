// Single-scene-pass post stack: MSAA HDR, depth AO, sun shafts, bloom, filmic grade.
import * as THREE from 'three';
import { SUN } from '../world/atmosphere.js';

const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 5;

export class Post {
  constructor(renderer, quality) {
    this.r = renderer; this.q = quality;
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.main = rt({ depthBuffer: true, samples: quality.msaa });
    this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.aoA = rt({ type: THREE.UnsignedByteType }); this.aoB = rt({ type: THREE.UnsignedByteType });
    this.ray = rt(); this.down = Array.from({ length: LEVELS }, () => rt()); this.up = Array.from({ length: LEVELS - 1 }, () => rt());
    const mat = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;\n${fs}`, uniforms: u, depthTest: false, depthWrite: false, ...o });
    const U = (v) => ({ value: v });

    this.mAO = mat(`uniform sampler2D tD; uniform mat4 uPI; uniform vec2 uPx; uniform float uP;
      vec3 vp(vec2 u){ float d = texture2D(tD, u).x; vec4 p = uPI * vec4(vec3(u, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main(){ vec3 p = vp(vUv); float z = -p.z; if (z > 160.0) { gl_FragColor = vec4(1.0); return; }
        vec3 r = vp(vUv + vec2(uPx.x, 0.0)) - p, l = p - vp(vUv - vec2(uPx.x, 0.0)), u = vp(vUv + vec2(0.0, uPx.y)) - p, d = p - vp(vUv - vec2(0.0, uPx.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float R = 1.9 + z * 0.02, sr = min(uP * R / z, 0.22), ph = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
        float o = 0.0; const int N = 14;
        for (int i = 0; i < N; i++) { float f = (float(i) + 0.5) / float(N), a = ph + float(i) * 2.39996; vec2 off = vec2(cos(a), sin(a)) * f * sr; off.y *= uPx.y / uPx.x;
          vec3 v = vp(vUv + off) - p; float vv = dot(v, v), vn = dot(v, n) - 0.012 * z * 0.12 - 0.02;
          o += max(vn, 0.0) / (vv + 0.05) * max(1.0 - vv / (R * R), 0.0) * (0.35 + f) * 1.5; }
        float ao = clamp(1.0 - o * 2.1 / float(N) * 1.6, 0.0, 1.0);
        gl_FragColor = vec4(mix(ao, 1.0, smoothstep(70.0, 160.0, z)), min(z / 160.0, 1.0), 0.0, 1.0); }`,
      { tD: U(this.main.depthTexture), uPI: U(new THREE.Matrix4()), uPx: U(new THREE.Vector2()), uP: U(1) });
    this.mBlur = mat(`uniform sampler2D t; uniform vec2 uD; void main(){ vec2 c = texture2D(t, vUv).rg; float s = c.r, w = 1.0;
        for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture2D(t, vUv + uD * float(i)).rg; float k = exp(-abs(q.g - c.g) * 900.0 / (1.0 + c.g * 30.0)) * (1.0 - abs(float(i)) * 0.18); s += q.r * k; w += k; }
        gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`, { t: U(null), uD: U(new THREE.Vector2()) });
    this.mRay = mat(`uniform sampler2D t, tD; uniform vec2 uS; uniform float uA;
      void main(){ vec2 d = (uS - vUv) / 28.0; vec2 u = vUv; vec3 s = vec3(0.0); float w = 1.0, j = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00583)))); u += d * j;
        for (int i = 0; i < 28; i++) { float sky = step(0.99999, texture2D(tD, u).x); s += min(texture2D(t, u).rgb, vec3(3.0)) * sky * w; w *= 0.945; u += d; }
        gl_FragColor = vec4(s / 28.0 * uA, 1.0); }`, { t: U(this.main.texture), tD: U(this.main.depthTexture), uS: U(new THREE.Vector2()), uA: U(0) });
    this.mDown = mat(`uniform sampler2D t; uniform vec2 uPx; uniform float uT; void main(){ vec3 c = vec3(0.0);
        for (int x = 0; x < 2; x++) for (int y = 0; y < 2; y++) { vec3 s = min(texture2D(t, vUv + (vec2(x, y) * 2.0 - 1.0) * uPx).rgb, vec3(24.0)); if (uT > 0.0) { float l = max(s.r, max(s.g, s.b)); s *= max(l - uT, 0.0) / max(l, 1e-4); s /= 1.0 + l * 0.04; } c += s; }
        gl_FragColor = vec4(c * 0.25, 1.0); }`, { t: U(null), uPx: U(new THREE.Vector2()), uT: U(0) });
    this.mUp = mat(`uniform sampler2D t, tB; uniform vec2 uPx; void main(){ vec3 c = texture2D(t, vUv).rgb * 4.0;
        for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; vec2 o = vec2(cos(a), sin(a)); c += texture2D(t, vUv + o * uPx).rgb * 2.0 + texture2D(t, vUv + (o + vec2(-o.y, o.x)) * uPx).rgb; }
        gl_FragColor = vec4(c / 16.0 * 0.9 + texture2D(tB, vUv).rgb, 1.0); }`, { t: U(null), tB: U(null), uPx: U(new THREE.Vector2()) });
    this.mOut = mat(`uniform sampler2D t, tAO, tRay, tBl, tD; uniform float uTime, uFade, uExp, uAO, uFocus; uniform vec2 uRes, uNF;
      vec3 aces(vec3 v){ v = mat3(0.59719,0.076,0.0284,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777) * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602) * v, 0.0, 1.0); }
      void main(){ vec3 c = texture2D(t, vUv).rgb; float ao = mix(1.0, texture2D(tAO, vUv).r, uAO); c *= mix(vec3(0.10,0.12,0.17), vec3(1.0), ao);
        c += texture2D(tRay, vUv).rgb * vec3(1.0,0.86,0.70); c += texture2D(tBl, vUv).rgb * 0.055;
        if (uFocus > 0.001) { float dz = texture2D(tD, vUv).x * 2.0 - 1.0, lz = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - dz * (uNF.y - uNF.x)), f = uFocus * smoothstep(1.9, 3.2, lz); c = mix(c, vec3(dot(c, vec3(0.3,0.5,0.2))) * vec3(0.17,0.19,0.24), f * 0.86); }
        vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.62; c = aces(c * uExp);
        float l = dot(c, vec3(0.2126,0.7152,0.0722)); c = mix(vec3(l), c, 1.06); c = mix(c * vec3(0.95,1.0,1.07) + vec3(0.0,0.003,0.008), c * vec3(1.02,1.0,0.97), smoothstep(0.0, 0.6, l));
        c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
        c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.020;
        gl_FragColor = vec4(c * uFade, 1.0); }`,
      { t: U(this.main.texture), tAO: U(this.aoA.texture), tRay: U(this.ray.texture), tBl: U(this.up[0].texture), uTime: U(0), uFade: U(1), uExp: U(1.28), uAO: U(quality.ao ? 1 : 0), uRes: U(new THREE.Vector2()), tD: U(this.main.depthTexture), uFocus: U(0), uNF: U(new THREE.Vector2(0.08, 5200)) }); this.focusTo = 0;
  }

  setSize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h);
    const s = (t, k) => t.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
    s(this.aoA, 2); s(this.aoB, 2); s(this.ray, 4);
    this.down.forEach((t, i) => s(t, 2 << i)); this.up.forEach((t, i) => s(t, 2 << i));
  }

  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, camera, time) {
    const { r, w, h } = this;
    r.setRenderTarget(this.main); r.render(scene, camera);
    if (this.q.ao) {
      const u = this.mAO.uniforms; u.uPI.value.copy(camera.projectionMatrixInverse); u.uPx.value.set(1 / w, 1 / h);
      u.uP.value = camera.projectionMatrix.elements[0] * 0.5;
      this.pass(this.mAO, this.aoA);
      const b = this.mBlur.uniforms;
      b.t.value = this.aoA.texture; b.uD.value.set(2 / w, 0); this.pass(this.mBlur, this.aoB);
      b.t.value = this.aoB.texture; b.uD.value.set(0, 2 / h); this.pass(this.mBlur, this.aoA);
    }
    const sp = SUN.clone().multiplyScalar(1000).add(camera.getWorldPosition(new THREE.Vector3())).project(camera);
    const facing = SUN.dot(camera.getWorldDirection(new THREE.Vector3()));
    const ru = this.mRay.uniforms; ru.uS.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); ru.uA.value = 0.30 * THREE.MathUtils.smoothstep(facing, 0.15, 0.75);
    this.pass(this.mRay, this.ray);
    const d = this.mDown.uniforms;
    for (let i = 0; i < LEVELS; i++) {
      const src = i ? this.down[i - 1] : this.main; d.t.value = src.texture; d.uT.value = i ? 0 : 1.35; d.uPx.value.set(0.5 / src.width, 0.5 / src.height);
      this.pass(this.mDown, this.down[i]);
    }
    const p = this.mUp.uniforms;
    for (let i = LEVELS - 2; i >= 0; i--) {
      const src = i === LEVELS - 2 ? this.down[LEVELS - 1] : this.up[i + 1];
      p.t.value = src.texture; p.tB.value = this.down[i].texture; p.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.mUp, this.up[i]);
    }
    const f = this.mOut.uniforms.uFocus; f.value += (this.focusTo - f.value) * 0.12; this.mOut.uniforms.uTime.value = time; this.pass(this.mOut, null);
  }
}
