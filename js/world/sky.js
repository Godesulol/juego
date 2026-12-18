// Sky dome, stars, sun/moon and time-of-day presets (day → golden hour → dusk → night).
import * as THREE from 'three';
import { lerp, rng } from '../util.js';

const C = (h) => new THREE.Color(h);
// t: 0 day, 0.45 golden hour, 0.72 dusk, 1 night
export const KEYS = [
  { t: 0.0, elev: 52, az: 160, zenith: C('#3f7cc8'), horizon: C('#d3e1e6'), sun: C('#fff3dc'), sunI: 3.0,
    hemiSky: C('#c4d8ec'), hemiGround: C('#a48d63'), hemiI: 1.05, fog: C('#c8d6dc'), fogD: 0.00032, exposure: 0.85, glow: 0.0, lamps: 0, bloom: 0.12, stars: 0 },
  { t: 0.45, elev: 7, az: 255, zenith: C('#5072a6'), horizon: C('#f4b57a'), sun: C('#ffb36a'), sunI: 2.6,
    hemiSky: C('#f2cba2'), hemiGround: C('#6e5040'), hemiI: 0.75, fog: C('#e7b48e'), fogD: 0.00036, exposure: 0.95, glow: 0.05, lamps: 0.15, bloom: 0.3, stars: 0 },
  { t: 0.72, elev: -2, az: 268, zenith: C('#25305c'), horizon: C('#d2775b'), sun: C('#ff8d5c'), sunI: 0.7,
    hemiSky: C('#6f6c9c'), hemiGround: C('#3c2a30'), hemiI: 0.55, fog: C('#6d5871'), fogD: 0.00042, exposure: 1.0, glow: 0.55, lamps: 1, bloom: 0.75, stars: 0.3 },
  { t: 1.0, elev: 35, az: 120, zenith: C('#060a1b'), horizon: C('#1d2648'), sun: C('#9fb4e4'), sunI: 0.38,
    hemiSky: C('#34416e'), hemiGround: C('#14141f'), hemiI: 0.42, fog: C('#161c33'), fogD: 0.00045, exposure: 1.1, glow: 1.0, lamps: 1, bloom: 1.0, stars: 1 },
];

export function sampleTime(t) {
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) if (t >= KEYS[i].t && t <= KEYS[i + 1].t) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
  const o = {};
  for (const key of Object.keys(a)) {
    if (a[key] instanceof THREE.Color) o[key] = a[key].clone().lerp(b[key], k);
    else o[key] = lerp(a[key], b[key], k);
  }
  // night "sun" is the moon: jump rather than sweep across the sky
  if (t > 0.86) { o.elev = KEYS[3].elev; o.az = KEYS[3].az; }
  const el = THREE.MathUtils.degToRad(o.elev), az = THREE.MathUtils.degToRad(o.az);
  o.sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
  o.isMoon = t > 0.86;
  return o;
}

export function createSky() {
  const uniforms = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
    sunColor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
    moon: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 zenith, horizon, sunColor, sunDir; uniform float moon; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(horizon, zenith, pow(clamp(h,0.,1.), 0.42));
        col = mix(col, horizon*0.55, smoothstep(0.0,-0.25,h));
        float s = max(dot(d, normalize(sunDir)), 0.);
        float glow = pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.6;
        col += sunColor * glow * (1.0 - moon*0.7) * smoothstep(-0.3, 0.05, sunDir.y + 0.15);
        float disc = smoothstep(0.9993, 0.9997, s);
        col = mix(col, sunColor * (moon > 0.5 ? 1.4 : 3.0), disc);
        // faint warm haze near horizon
        col += horizon * 0.12 * (1.0 - smoothstep(0.0, 0.18, abs(h)));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  // stars
  const r = rng(77);
  const N = 2200, pos = new Float32Array(N * 3), size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2;
    const y = Math.abs(u) * 0.95 + 0.05;
    const rr = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * rr * 8000, y * 8000, Math.sin(th) * rr * 8000], i * 3);
    size[i] = 0.6 + r() * r() * 2.4;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0 }, time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute float size; uniform float time; varying float vTw; void main(){ vTw = 0.6 + 0.4*sin(time*2.0 + position.x*0.01 + position.z*0.013); vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_Position.z = gl_Position.w*0.9999; gl_PointSize = size * 1.6; }`,
    fragmentShader: `uniform float opacity; varying float vTw; void main(){ vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5,0.0,length(c)); gl_FragColor = vec4(vec3(1.0,0.97,0.9)*a*vTw*opacity, a*opacity); }`,
  });
  const stars = new THREE.Points(sg, starMat);
  stars.frustumCulled = false;

  return { mesh, stars, uniforms, starMat };
}
