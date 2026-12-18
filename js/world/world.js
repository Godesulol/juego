// The Jewel City: a procedural reconstruction of the 1915 Panama-Pacific International Exposition.
// Units are roughly meters. +x = east, -z = north (the bay), +z = south (the city).
import * as THREE from 'three';
import { Builder, InstanceSet, boxGeo, mat } from './builder.js';
import * as TX from './textures.js';
import { createSky, sampleTime } from './sky.js';
import { createWaterMaterial } from './water.js';
import { createPeople, N as WALK_N, E as WALK_E } from './people.js';
import { createEffects } from './effects.js';
import { makeNoise, rng, clamp, smooth } from '../util.js';

const PI = Math.PI;

export function createWorld(renderer, scene, quality) {
  const group = new THREE.Group();
  scene.add(group);
  const R = rng(1915);
  const noise = makeNoise(4);

  // ---------- materials ----------
  const tex = {
    facade: TX.facadeTexture(0), stone: TX.stoneTexture(), roof: TX.roofTexture(), dome: TX.domeTexture(),
    ground: TX.groundTexture(), grass: TX.grassTexture(), flowers: TX.flowerTexture(), city: TX.cityTexture(), hill: TX.hillTexture(),
  };
  const warm = new THREE.Color('#ffcf8a');
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {
    facade: std({ map: tex.facade, roughness: 0.9, emissive: warm, emissiveMap: tex.facade, emissiveIntensity: 0 }),
    stone: std({ map: tex.stone, roughness: 0.85, emissive: warm, emissiveMap: tex.stone, emissiveIntensity: 0 }),
    tower: std({ map: tex.stone, roughness: 0.8, emissive: warm, emissiveMap: tex.stone, emissiveIntensity: 0 }),
    pofa: std({ map: tex.stone, color: '#f2dcc0', roughness: 0.85, emissive: new THREE.Color('#ffb070'), emissiveMap: tex.stone, emissiveIntensity: 0 }),
    pofaDome: std({ color: '#c8844a', roughness: 0.6, metalness: 0.15, emissive: new THREE.Color('#ff9a50'), emissiveIntensity: 0 }),
    roof: std({ map: tex.roof, roughness: 0.8 }),
    dome: std({ map: tex.dome, roughness: 0.5, metalness: 0.35 }),
    gold: std({ color: '#d4aa50', roughness: 0.35, metalness: 0.85, emissive: new THREE.Color('#5a3a10'), emissiveIntensity: 0 }),
    niche: std({ color: '#3c6a72', roughness: 0.7, emissive: new THREE.Color('#ffb060'), emissiveIntensity: 0 }),
    dark: std({ color: '#2c3438', roughness: 0.9 }),
    glass: std({ color: '#cfeae6', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.55, emissive: new THREE.Color('#000000') }),
    ground: std({ map: tex.ground, roughness: 1 }),
    grass: std({ map: tex.grass, roughness: 1 }),
    flowers: std({ map: tex.flowers, roughness: 1 }),
    hill: std({ map: tex.hill, roughness: 1 }),
    city: std({ map: tex.city, roughness: 1 }),
    wood: std({ color: '#6b4a32', roughness: 0.9 }),
    zoneA: std({ map: tex.stone, color: '#e9c27a', roughness: 0.8, emissive: new THREE.Color('#ffcc77'), emissiveMap: tex.stone, emissiveIntensity: 0 }),
    zoneB: std({ map: tex.stone, color: '#d9806a', roughness: 0.8, emissive: new THREE.Color('#ff9966'), emissiveMap: tex.stone, emissiveIntensity: 0 }),
    zoneC: std({ map: tex.stone, color: '#8fb3c9', roughness: 0.8, emissive: new THREE.Color('#99ccff'), emissiveMap: tex.stone, emissiveIntensity: 0 }),
    zoneD: std({ map: tex.stone, color: '#f2ead8', roughness: 0.8, emissive: new THREE.Color('#ffe6b0'), emissiveMap: tex.stone, emissiveIntensity: 0 }),
    red: std({ color: '#a8323a', roughness: 0.7 }),
    navy: std({ color: '#283a5e', roughness: 0.7 }),
    seawall: std({ map: tex.stone, color: '#b9ab90', roughness: 1 }),
  };
  M.ground.map.repeat.set(1, 1);
  // Night floodlighting: walls glow brightest near the ground and fade upward, like Ryan's hidden floodlights.
  const flood = (m, H = 45) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vWY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;
          #else
            vWY = (modelMatrix * vec4(transformed, 1.0)).y;
          #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance *= mix(1.35, 0.4, clamp(vWY / ${H.toFixed(1)}, 0.0, 1.0));`);
    };
  };
  for (const k of ['facade', 'stone', 'pofa', 'zoneA', 'zoneB', 'zoneC', 'zoneD']) flood(M[k]);
  flood(M.tower, 150);
  M.dome.emissive = new THREE.Color('#7fd0c0'); M.dome.emissiveIntensity = 0;
  const glowMats = ['facade', 'stone', 'zoneA', 'zoneB', 'zoneC', 'zoneD', 'niche'];

  const B = new Builder();
  const columns = new InstanceSet();   // stone columns: unit cylinder, base at 0
  const pofaColumns = new InstanceSet();
  const towerCols = new InstanceSet();
  const urns = new InstanceSet();       // gold spheres / finials
  const colliders = [];                 // [minX, minZ, maxX, maxZ]
  const flagSpots = [];                 // {x,y,z}
  const landmarks = {};
  const jewelSurfaces = [];             // for Tower of Jewels sparkle
  const fountainSpots = [];             // {x,y,z,r,h}

  const addCollider = (x, z, w, d, pad = 1) => colliders.push([x - w / 2 - pad, z - d / 2 - pad, x + w / 2 + pad, z + d / 2 + pad]);

  // ---------- helpers ----------
  function archGeo(w, h, d, aw, ah, tile = 16) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(-aw / 2, 0); s.lineTo(-aw / 2, ah - aw / 2);
    s.absarc(0, ah - aw / 2, aw / 2, PI, 0, true);
    s.lineTo(aw / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 });
    g.translate(0, 0, -d / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
    return g;
  }
  // archway block: arch passes along local z
  function arch(key, x, y, z, w, h, d, aw, ah, ry = 0) { B.add(key, archGeo(w, h, d, aw, ah), mat(x, y, z, ry)); }

  const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1); cylGeo.translate(0, 0.5, 0);
  function column(set, x, y, z, r, h) { set.add(mat(x, y, z, 0, r, h, r)); }
  function dome(key, x, y, z, r, flat = 1, drumH = 0, drumKey = 'stone', lantern = true) {
    if (drumH > 0) B.add(drumKey, new THREE.CylinderGeometry(r * 1.02, r * 1.05, drumH, 24, 1, true), mat(x, y + drumH / 2, z));
    if (drumH > 0) B.add(drumKey, new THREE.CylinderGeometry(r * 1.12, r * 1.12, 1.2, 24), mat(x, y + drumH + 0.6, z));
    B.add(key, new THREE.SphereGeometry(r, 24, 12, 0, PI * 2, 0, PI / 2), mat(x, y + drumH + 1.2, z, 0, 1, flat, 1));
    if (lantern) {
      const top = y + drumH + 1.2 + r * flat;
      B.add('stone', new THREE.CylinderGeometry(r * 0.14, r * 0.16, r * 0.3, 10), mat(x, top + r * 0.12, z));
      urns.add(mat(x, top + r * 0.32, z, 0, r * 0.09, r * 0.09, r * 0.09));
    }
  }
  function hipRoof(key, x, y, z, w, d, h, ry = 0) {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(PI / 4); g.translate(0, 0.5, 0);
    B.add(key, g, mat(x, y, z, ry, w, h, d));
  }

  // Exhibit palace: travertine walls, arched portals, hip roof, optional domes.
  function palace({ x, z, w, d, h = 20, domes = [], portals = 'nsew', corner = true, key = 'facade' }) {
    B.add(key, boxGeo(w, h, d, 16, true), mat(x, h / 2, z));
    B.box('stone', x, h, z, w + 1.6, 1.4, d + 1.6, 0, 16);
    hipRoof('roof', x, h + 1.4, z, w * 0.96, d * 0.96, Math.min(12, Math.min(w, d) * 0.16));
    addCollider(x, z, w, d);
    const sides = { n: [0, -d / 2, 0, w], s: [0, d / 2, PI, w], e: [w / 2, 0, -PI / 2, d], w: [-w / 2, 0, PI / 2, d] };
    for (const c of portals) {
      const [ox, oz, ry, len] = sides[c];
      const pw = Math.min(34, len * 0.28), ph = h + 10;
      const out = 3.5;
      const nx = Math.sin(ry) * -1, nz = Math.cos(ry) * -1; // outward normal
      const px = x + ox + (c === 'e' ? out : c === 'w' ? -out : 0), pz = z + oz + (c === 'n' ? -out : c === 's' ? out : 0);
      arch('stone', px, 0, pz, pw, ph, 8, pw * 0.56, ph * 0.74, ry);
      // recessed blue-green niche with a doorway
      B.box('niche', px - nx * 1.5, 0, pz - nz * 1.5, (c === 'e' || c === 'w') ? 1 : pw * 0.6, ph * 0.78, (c === 'e' || c === 'w') ? pw * 0.6 : 1);
      // attic + finials
      B.box('stone', px, ph, pz, (c === 'e' || c === 'w') ? 9 : pw + 2, 3, (c === 'e' || c === 'w') ? pw + 2 : 9);
      const ax = (c === 'e' || c === 'w') ? 0 : pw / 2, az = (c === 'e' || c === 'w') ? pw / 2 : 0;
      urns.add(mat(px - ax, ph + 4.2, pz - az, 0, 1.2, 1.2, 1.2));
      urns.add(mat(px + ax, ph + 4.2, pz + az, 0, 1.2, 1.2, 1.2));
      flagSpots.push({ x: px, y: ph + 3, z: pz });
      // paired columns flanking the arch
      for (const sgn of [-1, 1]) {
        const cx = px + sgn * ((c === 'e' || c === 'w') ? 0 : pw * 0.36) + nx * 4.6;
        const cz = pz + sgn * ((c === 'e' || c === 'w') ? pw * 0.36 : 0) + nz * 4.6;
        column(columns, cx, 0, cz, 0.9, ph * 0.8);
      }
    }
    if (corner) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = x + sx * (w / 2 - 4), cz = z + sz * (d / 2 - 4);
        B.box('stone', cx, 0, cz, 10, h + 6, 10);
        hipRoof('roof', cx, h + 6, cz, 10.5, 10.5, 5);
        flagSpots.push({ x: cx, y: h + 11, z: cz });
      }
    }
    for (const dm of domes) dome('dome', x + (dm.dx || 0), h + 1.4, z + (dm.dz || 0), dm.r, dm.flat || 0.9, dm.drum ?? dm.r * 0.6);
  }

  // ---------- ground, shore and water ----------
  const waterUniforms = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, fogColor: { value: new THREE.Color() }, deep: { value: new THREE.Color('#1d4c5a') },
    time: { value: 0 }, fogDensity: { value: 0.0003 }, glow: { value: 0 },
  };
  const waterMat = createWaterMaterial(waterUniforms);
  const bay = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), waterMat);
  bay.rotation.x = -PI / 2; bay.position.y = -1.2; group.add(bay);

  const land = new THREE.Mesh(boxGeo(2400, 4, 640, 24), M.grass);
  land.position.set(0, -2, 60); land.receiveShadow = true; group.add(land);
  // sea wall and esplanade
  B.box('seawall', 0, -2.5, -262, 2400, 2.6, 4, 0, 8);
  B.box('grass', 0, 0, -238, 2300, 0.06, 40, 0, 30);
  // gravel aprons around the palaces and the Zone
  B.box('stoneFlat', 0, 0, -38, 900, 0.04, 360, 0, 10);
  B.box('stoneFlat', 505, 0, -45, 200, 0.04, 330, 0, 10);
  B.box('stoneFlat', 800, 0, -20, 420, 0.04, 100, 0, 10);
  B.add('stoneFlat', new THREE.CylinderGeometry(80, 80, 0.04, 48), mat(-655, 0.02, -40));
  // gravel walks along the visitors' routes outside the main block
  const inApron = ([x, z]) => x > -450 && x < 450 && z > -218 && z < 142;
  for (const e of WALK_E) {
    const [a, b] = e.split('-').map(k => WALK_N[k]);
    if (inApron(a) && inApron(b)) continue;
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
    B.add('stoneFlat', boxGeo(9, 0.07, len + 9, 10), mat((a[0] + b[0]) / 2, 0.035, (a[1] + b[1]) / 2, Math.atan2(dx, dz)));
  }
  // Yacht harbor jetty for the Scintillator, with a gangway from the esplanade so walkers can reach it
  B.box('seawall', -250, -2, -300, 360, 2.2, 12, 0, 8);
  B.box('wood', -250, -0.2, -279, 8, 0.4, 38, 0, 8);
  for (const z of [-266, -279, -292]) for (const sx of [-1, 1]) column(columns, -250 + sx * 3.6, -2, z, 0.25, 3.2);

  // ---------- Court of the Universe & central axis ----------
  const rowN = { z0: -180, z1: -55 }, rowS = { z0: -25, z1: 90 };
  const colsX = [[-380, -250], [-190, -60], [60, 190], [250, 380]];
  const domeSets = [[{ r: 13 }], [{ r: 11, dx: -20 }, { r: 11, dx: 20 }], [{ r: 16 }], [{ r: 11 }]];
  colsX.forEach(([x0, x1], i) => {
    const cx = (x0 + x1) / 2, w = x1 - x0;
    palace({ x: cx, z: (rowN.z0 + rowN.z1) / 2, w, d: rowN.z1 - rowN.z0, h: 21, domes: domeSets[i], portals: 'nsew' });
    palace({ x: cx, z: (rowS.z0 + rowS.z1) / 2, w, d: rowS.z1 - rowS.z0, h: 21, domes: domeSets[(i + 2) % 4], portals: 'nsew' });
  });

  // sunken garden
  const ell = (rx, rz, seg = 48) => { const s = new THREE.Shape(); s.absellipse(0, 0, rx, rz, 0, PI * 2); return new THREE.ShapeGeometry(s, seg); };
  const flat = (g) => { g.rotateX(-PI / 2); return g; };
  B.add('stone', flat(ell(44, 66)), mat(0, 0.06, -45));
  B.add('grass', flat(ell(38, 60)), mat(0, 0.1, -45));
  B.add('flowers', flat(ell(30, 50)), mat(0, 0.14, -45));
  B.add('grass', flat(ell(24, 42)), mat(0, 0.18, -45));
  // twin fountains of the Rising and Setting Sun
  for (const [fz, gold] of [[-95, true], [5, false]]) {
    B.add('stone', new THREE.CylinderGeometry(9, 9.5, 1.2, 28), mat(0, 0.6, fz));
    B.add('niche', new THREE.CylinderGeometry(8.2, 8.2, 0.3, 28), mat(0, 1.1, fz));
    column(columns, 0, 1, fz, 1.6, 13);
    B.box('stone', 0, 14, fz, 4, 1.2, 4);
    if (gold) urns.add(mat(0, 17.5, fz, 0, 2.6, 2.6, 2.6));
    else { B.add('gold', new THREE.CylinderGeometry(0.6, 0.9, 4, 8), mat(0, 17, fz)); urns.add(mat(0, 19.5, fz, 0, 0.8, 0.8, 0.8)); }
    fountainSpots.push({ x: 0, y: 1.2, z: fz, r: 7, h: 9, kind: 'basin' });
  }
  // colonnades lining the court
  for (let zz = -172; zz <= 82; zz += 6.5) {
    if (zz > -58 && zz < -22) continue;
    for (const sx of [-55, 55]) column(columns, sx, 0, zz, 0.85, 15);
  }
  for (const [z0, z1] of [[-172, -58], [-22, 82]]) for (const sx of [-55, 55]) {
    B.box('stone', sx, 15, (z0 + z1) / 2, 3.2, 2.4, z1 - z0 + 3);
    B.box('roof', sx + Math.sign(sx) * 1.5, 17.4, (z0 + z1) / 2, 3, 0.6, z1 - z0 + 3);
  }
  // Arches of the Rising Sun (east) and Setting Sun (west) with "Nations" groups on top
  for (const sx of [-1, 1]) {
    const ax = sx * 60;
    arch('stone', ax, 0, -40, 40, 46, 16, 18, 34, PI / 2);
    B.box('stone', ax, 46, -40, 17, 4, 42);
    // sculpture group: a stylized cavalcade of figures (mounted riders, an elephant howdah for the East)
    for (let k = -2; k <= 2; k++) {
      B.box('stone', ax, 50, -40 + k * 6.5, 3.5, 4 + (k === 0 ? 4 : 0), 4.5);
      B.add('stone', new THREE.SphereGeometry(1.3, 8, 6), mat(ax, 55.5 + (k === 0 ? 4 : 0), -40 + k * 6.5));
    }
    if (sx > 0) B.box('niche', ax, 58, -40, 5, 4, 6); // howdah canopy
    flagSpots.push({ x: ax, y: 62, z: -60 }, { x: ax, y: 62, z: -20 });
  }
  landmarks.universe = { center: new THREE.Vector3(0, 10, -45), size: new THREE.Vector3(130, 50, 150),
    view: { pos: new THREE.Vector3(70, 75, 90), target: new THREE.Vector3(0, 10, -50) } };

  // Column of Progress at the bay end of the axis
  B.add('stone', new THREE.CylinderGeometry(10, 12, 3, 8), mat(0, 1.5, -212));
  B.box('stone', 0, 3, -212, 12, 9, 12);
  B.add('stone', new THREE.CylinderGeometry(3.4, 4.2, 52, 20), mat(0, 38, -212));
  // spiral of figures carved around the shaft
  for (let k = 0; k < 28; k++) {
    const a = k * 0.6, y = 14 + k * 1.6;
    B.add('stone', new THREE.SphereGeometry(0.9, 6, 4), mat(Math.cos(a) * 4.2, y, -212 + Math.sin(a) * 4.2, 0, 1, 1.6, 1));
  }
  B.box('stone', 0, 64, -212, 10, 2.5, 10);
  // The Adventurous Bowman group
  B.box('stone', 0, 66.5, -212, 6, 2, 3);
  B.add('stone', new THREE.CylinderGeometry(0.9, 1.1, 5, 8), mat(0, 70.5, -212));
  B.add('stone', new THREE.SphereGeometry(1, 8, 6), mat(0, 74, -212));
  B.add('gold', new THREE.TorusGeometry(3, 0.25, 6, 16, PI), mat(0.5, 71.5, -212, PI / 2, 1, 1, 1, 0, PI / 2 + 0.2));
  addCollider(0, -212, 14, 14);
  landmarks.column = { center: new THREE.Vector3(0, 35, -212), size: new THREE.Vector3(20, 80, 20),
    view: { pos: new THREE.Vector3(55, 50, -300), target: new THREE.Vector3(0, 40, -212) } };

  // ---------- Tower of Jewels ----------
  const TZ = 75;
  const tower = { x: 0, z: TZ };
  arch('tower', 0, 0, TZ, 58, 42, 40, 18, 32);
  B.box('tower', 0, 42, TZ, 60, 3, 42);
  addCollider(-19.5, TZ, 19, 40, 0.5); addCollider(19.5, TZ, 19, 40, 0.5);
  // giant paired columns, frieze and sculpture on the base
  for (const fz of [-1, 1]) {
    for (const sx of [-1, 1]) for (const k of [0, 1]) column(towerCols, sx * (13 + k * 3.2), 0, TZ + fz * 21.2, 1.25, 33);
    B.box('niche', 0, 34, TZ + fz * 20.3, 52, 4.5, 0.6);
    for (const sx of [-1, 1]) { // equestrian groups flanking the arch
      B.box('tower', sx * 22, 33, TZ + fz * 21.5, 7, 3, 4);
      B.box('tower', sx * 22, 36, TZ + fz * 21.5, 2, 2.6, 5);
      B.add('tower', new THREE.CylinderGeometry(0.6, 0.8, 3.2, 6), mat(sx * 22, 39.4, TZ + fz * 21.5));
    }
    // keystone cartouche
    B.box('gold', 0, 28.5, TZ + fz * 20.4, 5, 3, 0.4);
  }
  // flanking arcaded wings linking to the south palaces
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++) arch('stone', sx * (35 + k * 12.5), 0, TZ + 8, 12.5, 16, 8, 7, 12);
    B.box('roof', sx * 41, 16, TZ + 8, 26, 1, 9);
  }
  const tiers = [
    { y: 45, half: 17, h: 24, colH: 19, colN: 5, ring: 21, ent: 2.6, kind: 'sq' },
    { y: 69, half: 12, h: 20, colH: 15, colN: 4, ring: 15.5, ent: 2.2, kind: 'sq' },
    { y: 89, half: 8.5, h: 15, colH: 12, colN: 12, ring: 11, ent: 1.8, kind: 'round' },
    { y: 104, half: 6, h: 11, colH: 9, colN: 10, ring: 7.8, ent: 1.4, kind: 'round' },
  ];
  for (const t of tiers) {
    if (t.kind === 'sq') {
      B.box('tower', 0, t.y, TZ, t.half * 2, t.h, t.half * 2);
      jewelSurfaces.push({ type: 'box', y0: t.y + 1, y1: t.y + t.h - 1, half: t.half + 0.3 });
      // colonnade on each side
      for (let s = 0; s < 4; s++) {
        for (let k = 0; k < t.colN; k++) {
          const u = (k / (t.colN - 1) - 0.5) * 2 * (t.ring - 1.5);
          const [cx, cz] = [[u, -t.ring], [u, t.ring], [-t.ring, u], [t.ring, u]][s];
          column(towerCols, cx, t.y, TZ + cz, 0.75, t.colH);
        }
      }
      B.box('tower', 0, t.y + t.colH, TZ, t.ring * 2 + 2.4, t.ent, t.ring * 2 + 2.4);
      jewelSurfaces.push({ type: 'band', y0: t.y + t.colH, y1: t.y + t.colH + t.ent, half: t.ring + 1.3 });
      // corner statues and urns
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = sx * (t.ring + 0.2), cz = TZ + sz * (t.ring + 0.2);
        B.add('tower', new THREE.CylinderGeometry(0.7, 1, 3.4, 8), mat(cx, t.y + t.colH + t.ent + 1.7, cz));
        B.add('tower', new THREE.SphereGeometry(0.75, 8, 6), mat(cx, t.y + t.colH + t.ent + 4, cz));
      }
    } else {
      B.add('tower', new THREE.CylinderGeometry(t.half, t.half * 1.05, t.h, 24), mat(0, t.y + t.h / 2, TZ));
      jewelSurfaces.push({ type: 'cyl', y0: t.y + 1, y1: t.y + t.h - 1, r: t.half * 1.05 + 0.25 });
      for (let k = 0; k < t.colN; k++) {
        const a = (k / t.colN) * PI * 2;
        column(towerCols, Math.cos(a) * t.ring, t.y, TZ + Math.sin(a) * t.ring, 0.6, t.colH);
      }
      B.add('tower', new THREE.CylinderGeometry(t.ring + 1.2, t.ring + 1.2, t.ent, 24), mat(0, t.y + t.colH + t.ent / 2, TZ));
      jewelSurfaces.push({ type: 'ring', y0: t.y + t.colH, y1: t.y + t.colH + t.ent, r: t.ring + 1.45 });
    }
  }
  // crown: small dome, lantern and the armillary globe
  B.add('gold', new THREE.SphereGeometry(6, 20, 10, 0, PI * 2, 0, PI / 2), mat(0, 114.5, TZ, 0, 1, 1.1, 1));
  B.add('tower', new THREE.CylinderGeometry(1.8, 2.4, 5, 10), mat(0, 122.5, TZ));
  for (let k = 0; k < 4; k++) B.add('tower', new THREE.CylinderGeometry(0.5, 0.7, 4, 6), mat(Math.cos(k * PI / 2) * 2.6, 126, TZ + Math.sin(k * PI / 2) * 2.6));
  const globeY = 131;
  B.add('gold', new THREE.SphereGeometry(3.2, 20, 14), mat(0, globeY, TZ));
  for (let k = 0; k < 3; k++) B.add('gold', new THREE.TorusGeometry(4.4, 0.22, 6, 36), mat(0, globeY, TZ, k * PI / 3, 1, 1, 1, PI / 2 + 0.3));
  landmarks.tower = { center: new THREE.Vector3(0, 65, TZ), size: new THREE.Vector3(62, 135, 46),
    view: { pos: new THREE.Vector3(85, 60, 230), target: new THREE.Vector3(0, 70, TZ) } };

  // ---------- South Gardens ----------
  B.box('grass', 0, 0, 205, 600, 0.06, 150, 0, 30);
  for (const [fx, fz, fw, fd] of [[-110, 165, 120, 14], [110, 165, 120, 14], [-110, 255, 120, 14], [110, 255, 120, 14], [-60, 210, 20, 60], [60, 210, 20, 60]])
    B.box('flowers', fx, 0.08, fz, fw, 0.1, fd, 0, 12);
  // gravel walks
  for (const [gx, gz, gw, gd] of [[0, 125, 900, 18], [0, 160, 260, 6], [0, 265, 260, 6], [-110, 212, 6, 110], [110, 212, 6, 110], [0, 230, 6, 60]])
    B.box('stoneFlat', gx, 0.09, gz, gw, 0.05, gd, 0, 6);

  // Fountain of Energy (A. Stirling Calder)
  const FE = { x: 0, z: 200 };
  B.add('stone', new THREE.CylinderGeometry(17, 17.5, 1.4, 40), mat(FE.x, 0.7, FE.z));
  B.add('niche', new THREE.CylinderGeometry(16.2, 16.2, 0.3, 40), mat(FE.x, 1.3, FE.z));
  B.add('stone', new THREE.CylinderGeometry(4.5, 6, 6, 16), mat(FE.x, 3, FE.z));
  B.add('stone', new THREE.SphereGeometry(4.2, 20, 14), mat(FE.x, 9.5, FE.z));
  // horse and rider on the globe
  B.box('stone', FE.x, 13, FE.z, 1.8, 2.2, 5.5);
  B.add('stone', new THREE.CylinderGeometry(0.45, 0.45, 3.2, 6), mat(FE.x, 13.2, FE.z - 2.4, 0, 1, 1, 1, 0.5));
  B.box('stone', FE.x, 14.6, FE.z - 3.2, 1.1, 1.8, 2.2);
  B.add('stone', new THREE.CylinderGeometry(0.5, 0.6, 2.6, 6), mat(FE.x, 16.2, FE.z + 0.4));
  B.add('stone', new THREE.SphereGeometry(0.55, 8, 6), mat(FE.x, 18, FE.z + 0.4));
  for (const s of [-1, 1]) B.box('stone', FE.x + s * 1.8, 16.8, FE.z + 0.4, 2.4, 0.4, 0.6, 0); // outstretched arms
  // figures riding the basin rim
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI * 2;
    B.add('stone', new THREE.SphereGeometry(1, 8, 6), mat(FE.x + Math.cos(a) * 12, 2.2, FE.z + Math.sin(a) * 12, 0, 1.4, 1, 1));
  }
  fountainSpots.push({ x: FE.x, y: 1.4, z: FE.z, r: 15, h: 14, kind: 'energy' });
  addCollider(FE.x, FE.z, 34, 34);
  landmarks.energy = { center: new THREE.Vector3(FE.x, 8, FE.z), size: new THREE.Vector3(36, 20, 36),
    view: { pos: new THREE.Vector3(FE.x + 40, 22, FE.z + 45), target: new THREE.Vector3(FE.x, 8, FE.z) } };

  // Palace of Horticulture (Bakewell & Brown): glass dome
  const HO = { x: -230, z: 215 };
  palace({ x: HO.x, z: HO.z, w: 130, d: 64, h: 16, domes: [], portals: 'nse', corner: false });
  // the big glass dome on a drum
  B.add('stone', new THREE.CylinderGeometry(25, 26, 10, 32), mat(HO.x, 16, HO.z));
  B.add('stone', new THREE.TorusGeometry(25.6, 1, 6, 40), mat(HO.x, 26, HO.z, 0, 1, 1, 1, PI / 2));
  const glassDome = new THREE.Mesh(new THREE.SphereGeometry(24.5, 40, 20, 0, PI * 2, 0, PI / 2), M.glass);
  glassDome.position.set(HO.x, 26, HO.z); glassDome.scale.set(1, 1.15, 1); group.add(glassDome);
  // dome ribs
  for (let k = 0; k < 16; k++) B.add('gold', new THREE.TorusGeometry(24.7, 0.22, 4, 24, PI), mat(HO.x, 26, HO.z, (k / 16) * PI, 1, 1.15, 1));
  B.add('stone', new THREE.CylinderGeometry(3, 3.5, 5, 12), mat(HO.x, 54.5, HO.z));
  urns.add(mat(HO.x, 59, HO.z, 0, 1.8, 1.8, 1.8));
  // two smaller glass domes on the wings
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12, 0, PI * 2, 0, PI / 2), M.glass);
    m.position.set(HO.x + s * 44, 17, HO.z); group.add(m);
    B.add('stone', new THREE.CylinderGeometry(10.4, 10.4, 1.2, 24), mat(HO.x + s * 44, 16.6, HO.z));
  }
  // minarets
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    B.add('stone', new THREE.CylinderGeometry(1.6, 2, 32, 10), mat(HO.x + s * 30, 16, HO.z + t * 30));
    dome('dome', HO.x + s * 30, 32, HO.z + t * 30, 2.4, 1.3, 0);
  }
  landmarks.horticulture = { center: new THREE.Vector3(HO.x, 25, HO.z), size: new THREE.Vector3(134, 60, 70),
    view: { pos: new THREE.Vector3(HO.x + 80, 55, HO.z + 115), target: new THREE.Vector3(HO.x, 22, HO.z) } };

  // Festival Hall (Robert Farquhar)
  const FH = { x: 225, z: 215 };
  palace({ x: FH.x, z: FH.z, w: 96, d: 70, h: 18, domes: [{ r: 22, flat: 1.15, drum: 10 }], portals: 'nsw', corner: false });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const cx = FH.x + sx * 40, cz = FH.z + sz * 27;
    B.add('stone', new THREE.CylinderGeometry(6, 6, 24, 16), mat(cx, 12, cz));
    dome('dome', cx, 24, cz, 6, 1.3, 0);
  }
  landmarks.festival = { center: new THREE.Vector3(FH.x, 25, FH.z), size: new THREE.Vector3(100, 60, 76),
    view: { pos: new THREE.Vector3(FH.x - 70, 50, FH.z + 110), target: new THREE.Vector3(FH.x, 22, FH.z) } };

  // ---------- Palace of Machinery ----------
  const PM = { x: 505, z: -45, w: 140, d: 270, h: 24 };
  palace({ x: PM.x, z: PM.z, w: PM.w, d: PM.d, h: PM.h, portals: 'nsew', corner: true });
  // barrel-vaulted roof bays over the hip roof
  for (const dx of [-45, 0, 45]) {
    const g = new THREE.CylinderGeometry(20, 20, PM.d - 20, 24, 1, false, 0, PI); g.rotateZ(PI / 2); g.rotateY(PI / 2);
    B.add('roof', g, mat(PM.x + dx, PM.h + 4, PM.z, 0, 1, 0.55, 1));
  }
  landmarks.machinery = { center: new THREE.Vector3(PM.x, 20, PM.z), size: new THREE.Vector3(PM.w + 6, 50, PM.d + 6),
    view: { pos: new THREE.Vector3(PM.x - 160, 85, PM.z + 210), target: new THREE.Vector3(PM.x, 15, PM.z) } };

  // ---------- Palace of Fine Arts (Bernard Maybeck) ----------
  const PF = { x: -655, z: -40 };
  // rotunda: eight arched faces, drum, ochre dome
  const RR = 17;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * PI * 2 + PI / 8;
    const fx = PF.x + Math.cos(a) * RR * 0.924, fz = PF.z + Math.sin(a) * RR * 0.924;
    arch('pofa', fx, 0, fz, 14.4, 32, 3, 9, 24, -a + PI / 2);
    const ca = (k / 8) * PI * 2;
    column(pofaColumns, PF.x + Math.cos(ca) * (RR + 1.6), 0, PF.z + Math.sin(ca) * (RR + 1.6), 1.1, 26);
    column(pofaColumns, PF.x + Math.cos(ca + 0.1) * (RR + 1.6), 0, PF.z + Math.sin(ca + 0.1) * (RR + 1.6), 1.1, 26);
    B.box('pofa', PF.x + Math.cos(ca) * (RR + 1.8), 26, PF.z + Math.sin(ca) * (RR + 1.8), 4, 6, 4, -ca);
  }
  B.add('pofa', new THREE.CylinderGeometry(RR + 1, RR + 1, 7, 8), mat(PF.x, 35.5, PF.z, PI / 8));
  B.add('pofaDome', new THREE.SphereGeometry(RR, 16, 10, 0, PI * 2, 0, PI / 2), mat(PF.x, 39, PF.z, PI / 8, 1, 0.82, 1));
  for (let k = 0; k < 8; k++) B.add('pofa', new THREE.TorusGeometry(RR + 0.15, 0.35, 4, 12, PI / 2), mat(PF.x, 39, PF.z, (k / 8) * PI * 2 + PI / 8, 1, 0.82, 1));
  B.add('pofa', new THREE.CylinderGeometry(1.6, 2, 3, 8), mat(PF.x, 54, PF.z));
  addCollider(PF.x, PF.z, 38, 38, 0);
  // peristyle: curved double colonnade wrapping the west side of the lagoon
  const arcR = 58, a0 = PI * 0.55, a1 = PI * 1.45;
  const nSt = 34;
  for (let k = 0; k <= nSt; k++) {
    const a = a0 + (a1 - a0) * (k / nSt);
    for (const rr of [arcR - 3, arcR + 3]) column(pofaColumns, PF.x + Math.cos(a) * rr, 0, PF.z + Math.sin(a) * rr, 1.0, 17);
    if (k < nSt) {
      const am = a + (a1 - a0) / nSt / 2;
      const segLen = (2 * PI * arcR * (a1 - a0)) / (2 * PI) / nSt + 0.4;
      B.box('pofa', PF.x + Math.cos(am) * arcR, 17, PF.z + Math.sin(am) * arcR, 9, 2.8, segLen, -am);
    }
    // planter boxes with the "weeping women" on top
    if (k % 3 === 0) {
      const bx = PF.x + Math.cos(a) * arcR, bz = PF.z + Math.sin(a) * arcR;
      B.box('pofa', bx, 19.8, bz, 6, 4.5, 6, -a);
      B.box('grass', bx, 24.3, bz, 5.2, 0.8, 5.2, -a, 4);
      for (const [ox, oz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
        const c = Math.cos(-a), s = Math.sin(-a);
        const fx = bx + ox * c - oz * s, fz = bz + ox * s + oz * c;
        B.add('pofa', new THREE.CylinderGeometry(0.35, 0.6, 2.8, 6), mat(fx, 25.2, fz, 0, 1, 1, 1, 0.25));
      }
    }
  }
  // gallery building behind the colonnade (the art palace itself)
  const galR = 92, nG = 16;
  for (let k = 0; k < nG; k++) {
    const a = PI * 0.58 + (PI * 0.84) * ((k + 0.5) / nG);
    const len = (galR * PI * 0.84) / nG + 2;
    const gx = PF.x + Math.cos(a) * galR, gz = PF.z + Math.sin(a) * galR;
    B.add('pofa', boxGeo(len, 15, 26, 16, true), mat(gx, 7.5, gz, -a + PI / 2));
    hipRoof('roof', gx, 15, gz, len, 26, 4, -a + PI / 2);
    addCollider(gx, gz, 22, 22, 0);
  }
  // lagoon
  const LG = { x: -560, z: -40, rx: 48, rz: 95 };
  B.add('stone', flat(ell(LG.rx + 3, LG.rz + 3)), mat(LG.x, 0.05, LG.z));
  const lagoon = new THREE.Mesh(flat(ell(LG.rx, LG.rz)), waterMat);
  lagoon.position.set(LG.x, 0.12, LG.z); group.add(lagoon);
  landmarks.finearts = { center: new THREE.Vector3(PF.x, 25, PF.z), size: new THREE.Vector3(150, 60, 190),
    view: { pos: new THREE.Vector3(-470, 45, 70), target: new THREE.Vector3(PF.x, 22, PF.z) } };

  // ---------- The Zone (amusements) ----------
  const zoneKeys = ['zoneA', 'zoneB', 'zoneC', 'zoneD'];
  for (const side of [-1, 1]) {
    let x = 615;
    while (x < 990) {
      const w = 14 + R() * 20, h = 8 + R() * 14;
      const zc = -20 + side * (24 + R() * 4), d = 22;
      const key = R.pick(zoneKeys);
      B.box(key, x + w / 2, 0, zc, w - 1.5, h, d);
      // fanciful roofs: domes, gables or towers
      const pick = R();
      if (pick < 0.3) dome(R() < 0.5 ? 'dome' : 'gold', x + w / 2, h, zc, Math.min(w, d) * 0.32, 1.1, 1.5, key, true);
      else if (pick < 0.6) hipRoof('roof', x + w / 2, h, zc, w - 1, d, 5);
      else { B.box(key, x + w / 2, h, zc + side * 4, 5, 9, 5); hipRoof('roof', x + w / 2, h + 9, zc + side * 4, 6, 6, 4); }
      // entrance arch facing the street
      arch('stone', x + w / 2, 0, zc - side * 11.5, Math.min(w - 2, 12), h * 0.75, 2, 5, h * 0.5);
      flagSpots.push({ x: x + w / 2, y: h + 6, z: zc });
      addCollider(x + w / 2, zc, w - 1.5, d);
      x += w;
    }
  }
  // Toyland Grown Up: giant toy soldiers at the gate
  for (const s of [-1, 1]) {
    const sx = 640, sz = -20 + s * 9;
    B.box('navy', sx, 0, sz, 2.2, 9, 2.6);
    B.box('red', sx, 9, sz, 3, 7, 3.4);
    B.add('stone', new THREE.SphereGeometry(1.4, 10, 8), mat(sx, 17.5, sz));
    B.add('navy', new THREE.CylinderGeometry(1.2, 1.3, 4, 10), mat(sx, 20.5, sz));
    B.add('stone', new THREE.CylinderGeometry(0.15, 0.15, 12, 4), mat(sx, 13, sz + s * 2.2));
  }
  // Aeroscope (Joseph Strauss): rotating arm with a cabin
  const AE = { x: 820, z: 38 };
  B.box('dark', AE.x, 0, AE.z, 16, 6, 16);
  B.add('wood', new THREE.CylinderGeometry(1.6, 3, 34, 8), mat(AE.x, 23, AE.z));
  addCollider(AE.x, AE.z, 16, 16);
  const aeroArm = new THREE.Group(); aeroArm.position.set(AE.x, 40, AE.z);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(80, 2.2, 2.2), M.wood); arm.position.x = 20; arm.castShadow = true; aeroArm.add(arm);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(7, 5, 7), M.red); cab.position.set(58, -3.5, 0); cab.castShadow = true; aeroArm.add(cab);
  const cw = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8), M.dark); cw.position.set(-18, -2, 0); aeroArm.add(cw);
  group.add(aeroArm);
  landmarks.zone = { center: new THREE.Vector3(800, 15, -20), size: new THREE.Vector3(390, 40, 80),
    view: { pos: new THREE.Vector3(690, 70, 130), target: new THREE.Vector3(810, 15, -20) } };

  landmarks.scintillator = { center: new THREE.Vector3(-250, 6, -300), size: new THREE.Vector3(370, 14, 30),
    view: { pos: new THREE.Vector3(-120, 70, -120), target: new THREE.Vector3(-250, 20, -300) } };
  // the Scintillator's searchlight battery on the jetty
  for (let i = 0; i < 48; i++) { const x = -430 + i * 7.5; B.box('dark', x, 0.2, -300, 2.2, 1.6, 2.2); B.add('gold', new THREE.CylinderGeometry(0.8, 0.9, 1.4, 8), mat(x, 2.4, -300, 0, 1, 1, 1, -0.4)); }
  landmarks.pavilions = { center: new THREE.Vector3(-880, 12, 50), size: new THREE.Vector3(300, 30, 420),
    view: { pos: new THREE.Vector3(-700, 90, 300), target: new THREE.Vector3(-890, 10, 40) } };
  // Oregon's temple of giant logs
  { const ox = -1060, oz = 230; B.box('wood', ox, 0, oz, 40, 2, 22);
    for (let k = 0; k < 10; k++) for (const sz of [-1, 1]) column(columns, ox - 18 + k * 4, 2, oz + sz * 9.5, 1.3, 14);
    B.box('wood', ox, 16, oz, 42, 2.5, 24); hipRoof('wood', ox, 18.5, oz, 42, 24, 5); addCollider(ox, oz, 40, 22); }
  // ---------- State & foreign pavilions (west) ----------
  for (let i = 0; i < 14; i++) {
    const gx = -1000 + (i % 4) * 70 + R.range(-6, 6), gz = -150 + Math.floor(i / 4) * 95 + R.range(-6, 6);
    if (gx > -770 && gz < 60) continue;
    const w = 26 + R() * 20, d = 22 + R() * 16, h = 9 + R() * 8;
    const key = R.pick(['facade', 'zoneD', 'zoneA', 'stone']);
    B.add(key, boxGeo(w, h, d, 16, key === 'facade'), mat(gx, h / 2, gz));
    const t = R();
    if (t < 0.35) dome('dome', gx, h, gz, Math.min(w, d) * 0.3, 1, 3);
    else if (t < 0.7) hipRoof('roof', gx, h, gz, w, d, 6);
    else { // pagoda-style roof tiers
      for (let k = 0; k < 3; k++) hipRoof('roof', gx, h + k * 4.5, gz, (w + 4) * (1 - k * 0.25), (d + 4) * (1 - k * 0.25), 3.5);
    }
    flagSpots.push({ x: gx + w / 2, y: h + 4, z: gz + d / 2 });
    addCollider(gx, gz, w, d);
  }

  // ---------- trees, palms, lamps ----------
  const palms = [], cypress = [], blobs = [];
  for (let x = -420; x <= 420; x += 16) {
    if (Math.abs(x) < 70) continue;
    palms.push([x, 116], [x, 134]);
  }
  for (let z = -170; z <= 90; z += 18) { palms.push([-412, z], [412, z]); }
  for (let k = 0; k < 40; k++) { const a = (k / 40) * PI * 2; cypress.push([LG.x + Math.cos(a) * (LG.rx + 10), LG.z + Math.sin(a) * (LG.rz + 10)]); }
  // keep the main axis clear so the Tower arch and the Fountain of Energy stay in view
  for (let x = -280; x <= 280; x += 20) { if (Math.abs(x) < 30) continue; cypress.push([x, 145], [x, 280]); }
  for (let z = 150; z <= 280; z += 16) { cypress.push([-300, z], [300, z]); }
  for (const [x, z] of [[-140, 170], [-140, 255], [140, 170], [140, 255]]) blobs.push([x, z, 7]);
  // Presidio forest and Fort Mason trees
  for (let i = 0; i < (quality.mobile ? 500 : 1200); i++) {
    const x = R.range(-2400, -1120), z = R.range(-200, 900);
    blobs.push([x, z, 6 + R() * 6, true]);
  }
  for (let i = 0; i < 160; i++) blobs.push([R.range(1130, 1600), R.range(-150, 300), 5 + R() * 4, true]);

  // ---------- terrain: city hills, Presidio, Marin headlands, islands ----------
  function terrainHeight(x, z) {
    const n = noise(x * 0.0012, z * 0.0012, 4);
    let h = 0;
    // San Francisco hills rising south of the fair (Pacific Heights, Russian Hill)
    const south = smooth(clamp((z - 360) / 800, 0, 1));
    h += south * (70 + 60 * n + 50 * Math.sin(x * 0.0016 + 1.3));
    // Presidio to the west, Fort Mason bluff to the east
    h += smooth(clamp((-x - 1150) / 500, 0, 1)) * (40 + 30 * n) * smooth(clamp((z + 260) / 200, 0, 1));
    h += smooth(clamp((x - 1180) / 300, 0, 1)) * (22 + 10 * n) * smooth(clamp((z + 260) / 150, 0, 1));
    return h;
  }
  {
    const seg = quality.mobile ? 120 : 200;
    const g = new THREE.PlaneGeometry(7000, 3400, seg, seg / 2);
    g.rotateX(-PI / 2); g.translate(0, 0, 1400);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const inFair = x > -1150 && x < 1150 && z < 360;
      p.setY(i, inFair ? -3 : terrainHeight(x, z) - (z < -240 ? 8 : 0.5));
    }
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 20);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, M.city); m.receiveShadow = true; group.add(m);
  }
  {
    // Marin headlands and Mount Tamalpais across the Golden Gate
    const g = new THREE.PlaneGeometry(12000, 5000, 160, 70);
    g.rotateX(-PI / 2); g.translate(-2000, 0, -6200);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const n = noise(x * 0.0008 + 10, z * 0.0008, 5);
      const shore = smooth(clamp((-z - 3900) / 900, 0, 1));
      const tam = Math.exp(-(((x + 3500) / 1800) ** 2 + ((z + 7000) / 1500) ** 2)) * 550;
      const gate = 1 - Math.exp(-(((x + 3400) / 500) ** 2)) * smooth(clamp((-z - 3700) / 600, 0, 1)) * 0.2;
      p.setY(i, (shore * (180 + 220 * n) + tam) * gate - 20);
    }
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 12);
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, M.hill));
    // Alcatraz and Angel Island
    for (const [ix, iz, r, h] of [[1700, -2700, 140, 40], [2600, -4300, 700, 230]]) {
      const ig = new THREE.SphereGeometry(r, 24, 12, 0, PI * 2, 0, PI / 2); ig.scale(1, h / r, 0.7);
      const im = new THREE.Mesh(ig, M.hill); im.position.set(ix, -6, iz); group.add(im);
    }
  }

  // houses on the hills (instanced)
  {
    const N = quality.mobile ? 4000 : 9000;
    const houseGeo = new THREE.BoxGeometry(1, 1, 1); houseGeo.translate(0, 0.5, 0);
    const roofGeo = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4); roofGeo.rotateY(PI / 4); roofGeo.translate(0, 0.5, 0);
    const hm = new THREE.InstancedMesh(houseGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, emissive: new THREE.Color('#ffc070'), emissiveIntensity: 0 }), N);
    const rm = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ color: '#6e4a3c', roughness: 0.9 }), N);
    const cols = ['#e9e1cf', '#d9c8a8', '#c9d3d2', '#e3cfc0', '#bfc8b4', '#efe7d6', '#d7b89c'].map(c => new THREE.Color(c));
    let n = 0;
    // a street grid of narrow Victorian houses climbing the hills
    for (let bz = 380; bz < 2900 && n < N; bz += 66) {
      for (let bx = -2600; bx < 2600 && n < N; bx += 92) {
        if (bx < -1150 && bz < 1150) continue; // Presidio woods
        const dense = bz < 1500 ? 0.92 : 0.55;
        for (let k = 0; k < 18 && n < N; k++) {
          if (R() > dense) continue;
          const row = k < 9 ? 0 : 1, col = k % 9;
          const x = bx + col * 9 + 4, z = bz + row * 22 + 8;
          const y = terrainHeight(x, z);
          const w = 7.6, h = 8 + R() * 7, d = 14 + R() * 4;
          hm.setMatrixAt(n, mat(x, y - 1, z, 0, w, h, d));
          rm.setMatrixAt(n, mat(x, y - 1 + h, z, 0, w * 1.04, 2.5 + R() * 2.5, d * 1.02));
          hm.setColorAt(n, R.pick(cols));
          n++;
        }
      }
    }
    hm.count = rm.count = n;
    hm.receiveShadow = true;
    group.add(hm, rm);
    var houseMat = hm.material;
  }

  // trees
  {
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.45, 1, 6); trunkGeo.translate(0, 0.5, 0);
    const pal = new InstanceSet(), palTop = new InstanceSet(), cyp = new InstanceSet(), blob = new InstanceSet();
    for (const [x, z] of palms) { const h = 11 + R() * 4; pal.add(mat(x, 0, z, 0, 1, h, 1)); palTop.add(mat(x, h, z, R() * 6, 1, 1, 1)); }
    for (const [x, z] of cypress) { cyp.add(mat(x, 0, z, 0, 2.2, 9 + R() * 5, 2.2)); }
    for (const [x, z, r, hill] of blobs) { const y = hill ? terrainHeight(x, z) : 0; blob.add(mat(x, y + r * 0.9, z, R() * 6, r, r * (0.8 + R() * 0.5), r)); }
    // palm crown: drooping fronds
    const fronds = [];
    for (let k = 0; k < 9; k++) {
      const f = new THREE.ConeGeometry(0.7, 6.5, 3, 1); f.translate(0, 3.25, 0); f.rotateZ(PI / 2 + 0.35); f.scale(1, 1, 0.25);
      f.rotateY((k / 9) * PI * 2); fronds.push(f.toNonIndexed());
    }
    const crown = mergeList(fronds);
    const leaf = new THREE.MeshStandardMaterial({ color: '#4e6e34', roughness: 0.9, side: THREE.DoubleSide });
    pal.build(trunkGeo, M.wood, group);
    palTop.build(crown, leaf, group);
    const cypGeo = new THREE.ConeGeometry(1, 1, 8); cypGeo.translate(0, 0.5, 0);
    cyp.build(cypGeo, new THREE.MeshStandardMaterial({ color: '#34502e', roughness: 1 }), group);
    blob.build(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#4a6236', roughness: 1, flatShading: true }), group, { castShadow: !quality.mobile });
  }

  // lamps along the avenues
  const lampPos = [];
  for (let x = -400; x <= 400; x += 24) { if (Math.abs(x) > 40) lampPos.push([x, 110], [x, 140]); }
  for (let z = -200; z <= 100; z += 24) { lampPos.push([-216, z], [-224 + 0, z + 12], [216, z], [224, z + 12], [-420, z], [420, z]); }
  for (let x = -400; x <= 400; x += 30) lampPos.push([x, -200]);
  for (let x = 610; x <= 980; x += 20) lampPos.push([x, -28], [x, -12]);
  for (let k = 0; k < 24; k++) { const a = (k / 24) * PI * 2; lampPos.push([LG.x + Math.cos(a) * (LG.rx + 5), LG.z + Math.sin(a) * (LG.rz + 5)]); }
  {
    const pole = new InstanceSet(), globe = new InstanceSet();
    for (const [x, z] of lampPos) { pole.add(mat(x, 0, z, 0, 0.18, 6, 0.18)); globe.add(mat(x, 6.4, z, 0, 0.55, 0.7, 0.55)); }
    pole.build(cylGeo, new THREE.MeshStandardMaterial({ color: '#3d4a3f', roughness: 0.6, metalness: 0.5 }), group, { castShadow: false });
    var lampMat = new THREE.MeshStandardMaterial({ color: '#f5ecd8', emissive: new THREE.Color('#ffd58a'), emissiveIntensity: 0, roughness: 0.4 });
    globe.build(new THREE.SphereGeometry(1, 10, 8), lampMat, group, { castShadow: false });
  }

  // ---------- build merged geometry ----------
  M.stoneFlat = std({ map: tex.ground, color: '#efe4cc', roughness: 1 });
  const meshes = B.build(M, group);
  for (const k of ['grass', 'flowers', 'stoneFlat']) if (meshes[k]) meshes[k].castShadow = false;
  columns.build(cylGeo, M.stone, group);
  pofaColumns.build(cylGeo, M.pofa, group);
  towerCols.build(cylGeo, M.tower, group);
  urns.build(new THREE.SphereGeometry(1, 12, 8), M.gold, group, { castShadow: false });

  // ---------- flags (vertex-animated) ----------
  const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
  const flagUniforms = { time: { value: 0 } };
  flagMat.onBeforeCompile = (sh) => {
    sh.uniforms.time = flagUniforms.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3].x*0.13 + instanceMatrix[3].z*0.07;
        float k = position.x / 4.0;
        transformed.z += sin(time*5.0 + position.x*1.6 + ph) * 0.5 * k;
        transformed.y += sin(time*3.0 + position.x*1.1 + ph) * 0.15 * k;`);
  };
  const flagGeo = new THREE.PlaneGeometry(4, 2.2, 8, 1); flagGeo.translate(2, 0, 0);
  const flags = new THREE.InstancedMesh(flagGeo, flagMat, flagSpots.length);
  const poles = new InstanceSet();
  const flagCols = ['#b85c38', '#4f9a8c', '#c9a24a', '#2f4f7a', '#a8324a', '#efe3c4'].map(c => new THREE.Color(c));
  flagSpots.forEach((f, i) => {
    poles.add(mat(f.x, f.y - 1, f.z, 0, 0.12, 7, 0.12));
    flags.setMatrixAt(i, mat(f.x + 0.1, f.y + 4.8, f.z, -0.6 + R() * 0.3));
    flags.setColorAt(i, flagCols[i % flagCols.length]);
  });
  poles.build(cylGeo, M.gold, group, { castShadow: false });
  group.add(flags);

  // camera views for places that facts mention but that are not puzzle landmarks
  const spots = {
    transportation: { view: { pos: new THREE.Vector3(300, 70, -270), target: new THREE.Vector3(220, 12, -117) } },
    fourseasons: { view: { pos: new THREE.Vector3(-150, 70, -300), target: new THREE.Vector3(-220, 8, -117) } },
    abundance: { view: { pos: new THREE.Vector3(150, 70, -300), target: new THREE.Vector3(220, 8, -117) } },
  };

  // ---------- pick volumes for landmark selection ----------
  const pickGroup = new THREE.Group(); scene.add(pickGroup);
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  for (const [id, L] of Object.entries(landmarks)) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(L.size.x, L.size.y, L.size.z), pickMat);
    m.position.copy(L.center); m.userData.landmark = id; pickGroup.add(m);
  }

  // ---------- lights ----------
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  const sm = quality.mobile ? 1024 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  const sc = sun.shadow.camera; sc.near = 10; sc.far = 1600;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x886644, 1);
  scene.add(hemi);

  const sky = createSky();
  scene.add(sky.mesh, sky.stars);
  scene.fog = new THREE.FogExp2(0xc8d6dc, 0.0003);

  // ---------- people & effects ----------
  const people = createPeople(group, quality, colliders);
  const fx = createEffects(scene, { quality, jewelSurfaces, tower, fountainSpots, landmarks, lagoon: LG, pofa: PF });

  // environment map regenerated when time of day changes
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(sky.mesh.geometry, sky.mesh.material);
  envScene.add(envSky);
  let envRT = null, lastEnvT = -1;
  function updateEnv(t) {
    if (Math.abs(t - lastEnvT) < 0.04) return;
    lastEnvT = t;
    const rt = pmrem.fromScene(envScene, 0, 1, 20000);
    if (envRT) envRT.dispose();
    envRT = rt; scene.environment = rt.texture;
  }

  // ---------- state ----------
  const unlocked = { word: false, number: false, timeline: false, whatif: false, landmark: false };
  let timeT = 0, timeTarget = 0, timeSpeed = 0.35;
  let env = sampleTime(0);

  function applyTime(t) {
    env = sampleTime(t);
    sky.uniforms.zenith.value.copy(env.zenith); sky.uniforms.horizon.value.copy(env.horizon);
    sky.uniforms.sunColor.value.copy(env.sun); sky.uniforms.sunDir.value.copy(env.sunDir); sky.uniforms.moon.value = env.isMoon ? 1 : 0;
    sky.starMat.uniforms.opacity.value = env.stars;
    sun.color.copy(env.sun); sun.intensity = env.sunI;
    hemi.color.copy(env.hemiSky); hemi.groundColor.copy(env.hemiGround); hemi.intensity = env.hemiI;
    scene.fog.color.copy(env.fog); scene.fog.density = env.fogD;
    Object.assign(waterUniforms, {});
    waterUniforms.zenith.value.copy(env.zenith); waterUniforms.horizon.value.copy(env.horizon);
    waterUniforms.sunColor.value.copy(env.sun); waterUniforms.sunDir.value.copy(env.sunDir);
    waterUniforms.fogColor.value.copy(env.fog); waterUniforms.fogDensity.value = env.fogD; waterUniforms.glow.value = env.glow;
    waterUniforms.deep.value.set(t > 0.7 ? '#0c1d2c' : '#1d4c5a').lerp(new THREE.Color('#0a1622'), clamp((t - 0.6) * 2.5, 0, 1));
    renderer.toneMappingExposure = env.exposure;
    const g = env.glow;
    for (const k of glowMats) M[k].emissiveIntensity = g * (k === 'niche' ? 0.25 : 0.32);
    for (const k of ['zoneA', 'zoneB', 'zoneC', 'zoneD']) M[k].emissiveIntensity = g * (unlocked.whatif ? 0.7 : 0.06);
    M.red.emissive = M.red.emissive || new THREE.Color(); M.red.emissive.set('#ff5040'); M.red.emissiveIntensity = unlocked.whatif ? g * 0.9 : 0;
    M.tower.emissiveIntensity = g * (unlocked.word ? 0.6 : 0.12);
    M.pofa.emissiveIntensity = g * (unlocked.timeline ? 0.55 : 0.05);
    M.pofaDome.emissiveIntensity = g * (unlocked.timeline ? 0.35 : 0.0);
    M.gold.emissiveIntensity = g * 0.8;
    M.dome.emissiveIntensity = g * 0.12;
    lampMat.emissiveIntensity = env.lamps * 3.0;
    houseMat.emissiveIntensity = g * 0.18;
    updateEnv(t);
  }
  applyTime(0);

  const _v = new THREE.Vector3();
  function update(dt, time, camera) {
    if (Math.abs(timeT - timeTarget) > 0.0005) {
      timeT += clamp(timeTarget - timeT, -timeSpeed * dt, timeSpeed * dt);
      applyTime(timeT);
    }
    sky.mesh.position.copy(camera.position);
    sky.stars.position.copy(camera.position);
    sky.starMat.uniforms.time.value = time;
    waterUniforms.time.value = time;
    flagUniforms.time.value = time;
    aeroArm.rotation.y = time * 0.12;
    aeroArm.rotation.z = Math.sin(time * 0.1) * 0.25 + 0.15;
    // horticulture dome: shifting colored light at night once unlocked
    const g = env.glow;
    if (unlocked.number && g > 0.05) {
      const c = new THREE.Color().setHSL((time * 0.05) % 1, 0.7, 0.5);
      M.glass.emissive.copy(c).multiplyScalar(g * 0.9);
    } else M.glass.emissive.setRGB(g * 0.08, g * 0.07, g * 0.05);
    // shadow camera follows the view
    const camH = clamp(camera.position.y, 20, 600);
    const ext = clamp(camH * 2.2, 220, 900);
    _v.set(camera.position.x, 0, camera.position.z);
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    _v.addScaledVector(fwd, ext * 0.45);
    const texel = (ext * 2) / sun.shadow.mapSize.x;
    _v.x = Math.round(_v.x / texel) * texel; _v.z = Math.round(_v.z / texel) * texel;
    sun.target.position.copy(_v);
    sun.position.copy(_v).addScaledVector(env.sunDir.y > 0.02 ? env.sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize(), 700);
    if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
    sun.castShadow = env.sunI > 0.5 && env.sunDir.y > 0.03;
    people.update(dt, time, camera);
    fx.update(dt, time, camera, env, unlocked);
  }

  function setTime(t, instant = false) { timeTarget = clamp(t, 0, 1); if (instant) { timeT = timeTarget; applyTime(timeT); } }
  function setUnlocked(stage, v = true) { unlocked[stage] = v; applyTime(timeT); fx.onUnlock(stage, v); }

  return {
    group, landmarks, spots, colliders, pickGroup, update, setTime, setUnlocked, unlocked, fx, people,
    get time() { return timeT; }, get timeTarget() { return timeTarget; },
    get env() { return env; }, terrainHeight,
  };
}

function mergeList(list) {
  let count = 0; list.forEach(g => count += g.attributes.position.count);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
  let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}
