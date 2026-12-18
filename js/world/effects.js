// Visual rewards: Novagem sparkle, fountains, Palace of Fine Arts lights, the Scintillator and fireworks.
import * as THREE from 'three';
import { rng, clamp } from '../util.js';

export function createEffects(scene, { quality, jewelSurfaces, tower, fountainSpots, lagoon, pofa }) {
  const R = rng(102000);
  const group = new THREE.Group(); scene.add(group);

  // ---------- Novagems: thousands of twinkling cut-glass jewels ----------
  const NJ = quality.mobile ? 14000 : 32000;
  const jp = new Float32Array(NJ * 3), jc = new Float32Array(NJ * 3), jph = new Float32Array(NJ);
  const gemColors = [[1, 1, 1], [1, 1, 1], [1, 1, 1], [0.95, 0.25, 0.3], [0.3, 0.95, 0.5], [0.45, 0.75, 1], [0.8, 0.45, 1], [1, 0.85, 0.4]];
  const totalW = jewelSurfaces.reduce((s, j) => s + (j.y1 - j.y0) * (j.half ? j.half * 8 : j.r * 2 * Math.PI), 0);
  let n = 0;
  for (const s of jewelSurfaces) {
    const w = (s.y1 - s.y0) * (s.half ? s.half * 8 : s.r * 2 * Math.PI);
    const cnt = Math.round((w / totalW) * NJ);
    for (let i = 0; i < cnt && n < NJ; i++, n++) {
      // gems hung in neat rows, like the real festoons
      const y = s.y0 + Math.round(R() * (s.y1 - s.y0) / 0.9) * 0.9;
      let x, z;
      if (s.half) {
        const side = Math.floor(R() * 4), u = (R() * 2 - 1) * s.half;
        [x, z] = [[u, -s.half], [u, s.half], [-s.half, u], [s.half, u]][side];
      } else { const a = R() * Math.PI * 2; x = Math.cos(a) * s.r; z = Math.sin(a) * s.r; }
      jp.set([tower.x + x, y, tower.z + z], n * 3);
      jc.set(gemColors[Math.floor(R() * gemColors.length)], n * 3);
      jph[n] = R() * 100;
    }
  }
  const jg = new THREE.BufferGeometry();
  jg.setAttribute('position', new THREE.BufferAttribute(jp.subarray(0, n * 3), 3));
  jg.setAttribute('color', new THREE.BufferAttribute(jc.subarray(0, n * 3), 3));
  jg.setAttribute('phase', new THREE.BufferAttribute(jph.subarray(0, n), 1));
  const jewelMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 0.3 }, night: { value: 0 }, scale: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 color; attribute float phase; uniform float time, power, night, scale; varying vec3 vC; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        vec3 wp = position;
        // shimmer depends on time and on where you stand, like mirrors catching the light
        float s = sin(time*2.3 + phase + cameraPosition.x*0.04 + cameraPosition.z*0.03 + cameraPosition.y*0.05);
        float sp = pow(max(s,0.0), 14.0);
        vA = (0.18 + 0.25*night + sp*1.6) * power;
        vC = color;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1.2 + sp*3.5 + night*1.2) * scale * 260.0 / -mv.z, 1.0, 14.0);
      }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 c = gl_PointCoord-0.5; float d = length(c); float a = smoothstep(0.5,0.0,d); float star = max(0.0, 1.0 - abs(c.x)*9.0) + max(0.0, 1.0-abs(c.y)*9.0); gl_FragColor = vec4(vC*(a+star*0.35)*vA, 1.0); }`,
  });
  const jewels = new THREE.Points(jg, jewelMat);
  jewels.frustumCulled = false;
  group.add(jewels);

  // ---------- fountains (particle jets), shown once unlocked ----------
  const NF = quality.mobile ? 2500 : 6000;
  const fp = new Float32Array(NF * 3), fv = new Float32Array(NF * 3), fl = new Float32Array(NF), fs = new Int16Array(NF);
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const fMat = new THREE.PointsMaterial({ color: 0xdff2ff, size: 0.55, transparent: true, opacity: 0.75, depthWrite: false, sizeAttenuation: true });
  const fountains = new THREE.Points(fg, fMat);
  fountains.frustumCulled = false; fountains.visible = false;
  group.add(fountains);
  function respawn(i) {
    const f = fountainSpots[i % fountainSpots.length];
    fs[i] = i % fountainSpots.length;
    const ring = f.kind === 'energy' && R() < 0.6;
    const a = R() * Math.PI * 2;
    if (ring) { // arcing jets from the rim toward the centre
      const rr = f.r * 0.85;
      fp.set([f.x + Math.cos(a) * rr, f.y + 0.5, f.z + Math.sin(a) * rr], i * 3);
      fv.set([-Math.cos(a) * 4.5, 7 + R() * 2, -Math.sin(a) * 4.5], i * 3);
    } else {
      fp.set([f.x + (R() - 0.5) * 0.6, f.y + (f.kind === 'energy' ? 0.5 : 0.4), f.z + (R() - 0.5) * 0.6], i * 3);
      const sp = 1.2 + R() * 1.6, up = Math.sqrt(2 * 9.8 * f.h) * (0.85 + R() * 0.2);
      fv.set([Math.cos(a) * sp, up, Math.sin(a) * sp], i * 3);
    }
    fl[i] = 0;
  }
  for (let i = 0; i < NF; i++) { respawn(i); fl[i] = R() * 3; }

  // ---------- Palace of Fine Arts: glowing lamps reflected in the lagoon ----------
  const lagoonGlow = new THREE.Group(); lagoonGlow.visible = false; group.add(lagoonGlow);
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,230,180,0.5)'); grd.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  for (let k = 0; k < 18; k++) {
    const a = Math.PI * 0.6 + (Math.PI * 0.8) * (k / 17);
    const x = pofa.x + Math.cos(a) * 58, z = pofa.z + Math.sin(a) * 58;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.set(x, 20, z); s.scale.set(14, 14, 1); lagoonGlow.add(s);
  }
  const rot = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
  rot.position.set(pofa.x, 30, pofa.z); rot.scale.set(90, 90, 1); lagoonGlow.add(rot);
  // reflections on the lagoon
  for (let k = 0; k < 10; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb46a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.set(lagoon.x - lagoon.rx * 0.5 + R() * lagoon.rx, 0.6, lagoon.z + (R() - 0.5) * lagoon.rz * 1.4); s.scale.set(10, 3, 1); lagoonGlow.add(s);
  }

  // ---------- the Scintillator: 48 colored searchlights at the Yacht Harbor ----------
  const beams = new THREE.Group(); beams.visible = false; group.add(beams);
  const beamGeo = new THREE.CylinderGeometry(22, 0.8, 1400, 16, 1, true); beamGeo.translate(0, 700, 0);
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { opacity: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying float vY; varying vec3 vN, vV; varying vec3 vCol; void main(){ vY = position.y/1400.0; vCol = instanceColor; vec4 w = modelMatrix*instanceMatrix*vec4(position,1.0); vN = normalize(mat3(modelMatrix*instanceMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float opacity; varying float vY; varying vec3 vN, vV; varying vec3 vCol; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); float a = (1.0 - vY) * (1.0 - vY) * edge * opacity * 0.35; gl_FragColor = vec4(vCol * a, a); }`,
  });
  const NB = 48;
  const beamMesh = new THREE.InstancedMesh(beamGeo, beamMat, NB);
  beamMesh.frustumCulled = false;
  const beamCols = ['#ff4d4d', '#ffb84d', '#fff27a', '#6dff8a', '#5ad1ff', '#7a7aff', '#d86bff', '#ffffff'].map(c => new THREE.Color(c));
  for (let i = 0; i < NB; i++) beamMesh.setColorAt(i, beamCols[i % beamCols.length]);
  beams.add(beamMesh);
  const steamTex = glowTex;
  const steam = [];
  for (let k = 0; k < 14; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, color: 0xb8c2d8, transparent: true, opacity: 0.15, depthWrite: false }));
    s.position.set(-420 + k * 26, 30 + R() * 30, -310 - R() * 40); s.scale.set(70, 50, 1); beams.add(s); steam.push(s);
  }

  // ---------- fireworks ----------
  const NP = quality.mobile ? 2400 : 6000;
  const pp = new Float32Array(NP * 3), pv = new Float32Array(NP * 3), pc = new Float32Array(NP * 3), pl = new Float32Array(NP);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  pg.setAttribute('life', new THREE.BufferAttribute(pl, 1));
  const pMat = new THREE.ShaderMaterial({
    uniforms: {}, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute float life; varying vec3 vC; varying float vL; void main(){ vC = color; vL = life; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(5000.0/-mv.z, 1.5, 9.0) * clamp(life,0.0,1.0); }`,
    fragmentShader: `varying vec3 vC; varying float vL; void main(){ vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5,0.0,length(c)); if (vL <= 0.0) discard; gl_FragColor = vec4(vC*a*min(vL,1.0)*1.6, a); }`,
  });
  const sparks = new THREE.Points(pg, pMat); sparks.frustumCulled = false; group.add(sparks);
  let pIdx = 0, nextBurst = 0, celebrate = 0;
  const fwCols = ['#ff5a5a', '#ffd36b', '#7affb2', '#6bc8ff', '#e08bff', '#ffffff', '#ff9e4a'].map(c => new THREE.Color(c));
  function burst(x, y, z, count = 220) {
    const c1 = R.pick(fwCols), c2 = R.pick(fwCols);
    const sp = 18 + R() * 14;
    for (let i = 0; i < count; i++) {
      const k = pIdx; pIdx = (pIdx + 1) % NP;
      const u = R() * 2 - 1, th = R() * Math.PI * 2, rr = Math.sqrt(1 - u * u);
      const s = sp * (0.75 + R() * 0.25);
      pp.set([x, y, z], k * 3);
      pv.set([Math.cos(th) * rr * s, u * s, Math.sin(th) * rr * s], k * 3);
      const c = R() < 0.5 ? c1 : c2; pc.set([c.r, c.g, c.b], k * 3);
      pl[k] = 1.6 + R() * 0.8;
    }
  }

  const unlockedFx = { word: false, number: false, timeline: false, landmark: false };
  function onUnlock(stage, v) { unlockedFx[stage] = v; if (v) celebrate = Math.max(celebrate, stage === 'landmark' ? 14 : 4); }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  function update(dt, time, camera, env, unlocked) {
    dt = Math.min(dt, 0.05);
    const night = clamp(env.glow, 0, 1);
    jewelMat.uniforms.time.value = time;
    jewelMat.uniforms.night.value = night;
    jewelMat.uniforms.power.value = unlocked.word ? 1.0 : 0.28;

    // fountains
    fountains.visible = unlocked.number;
    if (fountains.visible) {
      for (let i = 0; i < NF; i++) {
        fl[i] += dt;
        fv[i * 3 + 1] -= 9.8 * dt;
        fp[i * 3] += fv[i * 3] * dt; fp[i * 3 + 1] += fv[i * 3 + 1] * dt; fp[i * 3 + 2] += fv[i * 3 + 2] * dt;
        const f = fountainSpots[fs[i]];
        if (fp[i * 3 + 1] < f.y) respawn(i);
      }
      fg.attributes.position.needsUpdate = true;
      fMat.color.setRGB(0.85 + night * 0.15, 0.93 - night * 0.1, 1 - night * 0.35);
    }

    // fine arts glow
    lagoonGlow.visible = unlocked.timeline && night > 0.1;
    if (lagoonGlow.visible) lagoonGlow.children.forEach((s, i) => { s.material.opacity = night * (i === 18 ? 0.35 : 0.75) * (0.85 + 0.15 * Math.sin(time * 3 + i)); });

    // searchlights
    beams.visible = unlocked.landmark && night > 0.25;
    if (beams.visible) {
      beamMat.uniforms.opacity.value = clamp((night - 0.25) * 1.5, 0, 1);
      for (let i = 0; i < NB; i++) {
        const fan = (i / (NB - 1) - 0.5);
        const sweep = Math.sin(time * 0.35 + i * 0.13) * 0.45;
        e.set(Math.sin(time * 0.27 + i * 0.4) * 0.25 - 0.1, 0, fan * 1.4 + sweep, 'YXZ');
        q.setFromEuler(e);
        pos.set(-430 + i * 7.5, -0.5, -300);
        m4.compose(pos, q, one);
        beamMesh.setMatrixAt(i, m4);
      }
      beamMesh.instanceMatrix.needsUpdate = true;
      steam.forEach((s, k) => { s.position.y = 40 + Math.sin(time * 0.2 + k) * 15; s.material.opacity = 0.12 * night; });
    }

    // fireworks: a finale when the puzzle is complete, and gentle bursts on lit nights
    celebrate = Math.max(0, celebrate - dt);
    const showFireworks = (unlocked.landmark && night > 0.5) || celebrate > 0;
    if (showFireworks && time > nextBurst) {
      const cx = camera.position.x * 0.3, cz = Math.min(-280, camera.position.z - 500);
      burst(cx + (R() - 0.5) * 700, 160 + R() * 160, cz - R() * 300, quality.mobile ? 160 : 260);
      nextBurst = time + (celebrate > 0 ? 0.35 + R() * 0.4 : 1.2 + R() * 1.8);
    }
    let any = false;
    for (let i = 0; i < NP; i++) {
      if (pl[i] <= 0) continue;
      any = true;
      pl[i] -= dt * 0.8;
      pv[i * 3 + 1] -= 6 * dt;
      pv[i * 3] *= 0.985; pv[i * 3 + 1] *= 0.985; pv[i * 3 + 2] *= 0.985;
      pp[i * 3] += pv[i * 3] * dt; pp[i * 3 + 1] += pv[i * 3 + 1] * dt; pp[i * 3 + 2] += pv[i * 3 + 2] * dt;
    }
    sparks.visible = any;
    if (any) { pg.attributes.position.needsUpdate = true; pg.attributes.life.needsUpdate = true; }
  }

  return { update, onUnlock, burst, celebrate: (s = 10) => { celebrate = s; } };
}
