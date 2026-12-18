// Stylized animated water for the bay and the Palace of Fine Arts lagoon.
import * as THREE from 'three';

export function createWaterMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: false,
    vertexShader: `
      varying vec3 vWorld;
      void main(){ vec4 w = modelMatrix * vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec3 zenith, horizon, sunColor, sunDir, fogColor, deep;
      uniform float time, fogDensity, glow;
      varying vec3 vWorld;
      float wave(vec2 p, vec2 d, float f, float s){ return sin(dot(p,d)*f + time*s); }
      void main(){
        vec2 p = vWorld.xz;
        float dist0 = length(cameraPosition - vWorld);
        float fade = 1.0 / (1.0 + dist0 * 0.0025);
        vec3 n = vec3(0.0,1.0,0.0);
        n.x += 0.05*wave(p, vec2(0.80,0.60), 0.071, 1.1) + 0.035*wave(p, vec2(-0.31,0.95), 0.193, 1.7) + 0.02*wave(p, vec2(0.95,-0.21), 0.517, 2.3) + 0.012*wave(p, vec2(0.37,0.93), 1.13, 3.1);
        n.z += 0.05*wave(p, vec2(-0.62,0.78), 0.089, 1.3) + 0.035*wave(p, vec2(0.89,0.45), 0.241, 1.9) + 0.02*wave(p, vec2(-0.12,-0.99), 0.457, 2.6) + 0.012*wave(p, vec2(-0.71,0.7), 1.27, 3.4);
        n.xz *= fade * (0.7 + 0.3*sin(p.x*0.0031 + p.y*0.0023 + time*0.05));
        n = normalize(n);
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 r = reflect(-v, n);
        vec3 sky = mix(horizon, zenith, pow(clamp(r.y,0.,1.), 0.5));
        vec3 col = mix(deep, sky, 0.25 + 0.6*fres);
        vec3 h = normalize(normalize(sunDir) + v);
        float spec = pow(max(dot(n,h),0.0), 180.0) * 2.5 + pow(max(dot(n,h),0.0), 24.0)*0.12;
        col += sunColor * spec * smoothstep(-0.1, 0.1, sunDir.y);
        // warm reflected city glow at night
        col += vec3(1.0,0.75,0.4) * glow * 0.06 * (0.6 + 0.4*sin(p.x*0.05+time*0.7)*sin(p.y*0.07));
        float dist = length(cameraPosition - vWorld);
        float f = 1.0 - exp(-pow(fogDensity*dist, 2.0));
        col = mix(col, fogColor, clamp(f,0.,1.));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
