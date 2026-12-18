// Period visitors strolling the avenues: men in dark suits and boaters, women in long dresses and wide hats.
import * as THREE from 'three';
import { rng } from '../util.js';

// Walk network: nodes in open avenues and gardens, edges along clear lines.
export const N = {
  // esplanade along the bay
  e0: [-430, -205], e1: [-220, -205], e2: [0, -195], e3: [220, -205], e4: [410, -205], e5: [600, -205],
  // cross avenue between the palace rows
  c0: [-430, -40], c1: [-220, -40], c2: [-30, -40], c2b: [30, -40], c3: [220, -40], c4: [410, -40], c5: [600, -40],
  // court of the universe
  u0: [-30, -130], u1: [30, -130], u2: [-30, 40], u3: [30, 40],
  // avenue of palms
  p0: [-430, 125], p1: [-220, 125], p2: [0, 125], p3: [220, 125], p4: [410, 125], p5: [600, 125], pW: [-300, 125], pE: [300, 125],
  // tower arch
  t0: [0, 50], t1: [0, 105],
  // south gardens
  g0: [-110, 160], g1: [0, 160], g2: [110, 160], g3: [-110, 212], g4: [110, 212], g5: [-110, 265], g6: [0, 265], g7: [110, 265],
  gW: [-315, 160], gE: [300, 160], gW2: [-315, 275], gE2: [300, 275],
  // fine arts lagoon loop
  l0: [-480, -150], l1: [-560, -150], l2: [-622, -120], l3: [-480, 70], l4: [-560, 70], l5: [-622, 40], l6: [-485, -40],
  // the zone street
  z0: [650, -20], z1: [740, -20], z2: [830, -20], z3: [920, -20], z4: [980, -20],
};
export const E = [
  'e0-e1', 'e1-e2', 'e2-e3', 'e3-e4', 'e4-e5',
  'c0-c1', 'c1-c2', 'c2-c2b', 'c2b-c3', 'c3-c4', 'c4-c5',
  'e0-c0', 'c0-p0', 'e1-c1', 'c1-p1', 'e3-c3', 'c3-p3', 'e4-c4', 'c4-p4', 'e5-c5', 'c5-p5',
  'e2-u0', 'e2-u1', 'u0-c2', 'u1-c2b', 'c2-u2', 'c2b-u3', 'u2-t0', 'u3-t0', 'u0-u1', 'u2-u3',
  't0-t1', 't1-p2',
  'p0-pW', 'pW-p1', 'p1-p2', 'p2-p3', 'p3-pE', 'pE-p4', 'p4-p5',
  'p2-g1', 'g1-g0', 'g1-g2', 'g0-g3', 'g2-g4', 'g3-g5', 'g4-g7', 'g5-g6', 'g6-g7', 'pW-gW', 'pE-gE', 'gW-g0', 'gE-g2', 'gW-gW2', 'gE-gE2', 'gW2-g5', 'gE2-g7',
  'c0-l6', 'l6-l0', 'l6-l3', 'l0-l1', 'l1-l2', 'l3-l4', 'l4-l5', 'l2-l5', 'e0-l0', 'p0-l3',
  'c5-z0', 'z0-z1', 'z1-z2', 'z2-z3', 'z3-z4',
];

export function createPeople(group, quality, colliders) {
  const R = rng(1863);
  const ids = Object.keys(N);
  const adj = Object.fromEntries(ids.map(k => [k, []]));
  for (const e of E) { const [a, b] = e.split('-'); adj[a].push(b); adj[b].push(a); }

  const count = quality.mobile ? 260 : 620;
  // geometry: two silhouettes
  const manBody = new THREE.CylinderGeometry(0.22, 0.26, 1.45, 8); manBody.translate(0, 0.72, 0);
  const womanBody = new THREE.CylinderGeometry(0.17, 0.48, 1.5, 10); womanBody.translate(0, 0.75, 0);
  const head = new THREE.SphereGeometry(0.13, 8, 6); head.translate(0, 1.6, 0);
  const boater = new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10); boater.translate(0, 1.74, 0);
  const brim = new THREE.CylinderGeometry(0.42, 0.42, 0.04, 12); brim.translate(0, 1.72, 0);
  const wideHat = new THREE.CylinderGeometry(0.18, 0.5, 0.18, 12); wideHat.translate(0, 1.76, 0);

  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e0b59a', roughness: 0.7 });
  const hatMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  const men = Math.floor(count * 0.55), women = count - men;
  const mk = (g, m, n) => { const im = new THREE.InstancedMesh(g, m, n); im.castShadow = !quality.mobile; im.frustumCulled = false; group.add(im); return im; };
  const meshes = {
    manBody: mk(manBody, bodyMat, men), manHead: mk(head, skinMat, men), manHat: mk(boater, hatMat, men), manBrim: mk(brim, hatMat, men),
    womanBody: mk(womanBody, bodyMat, women), womanHead: mk(head, skinMat, women), womanHat: mk(wideHat, hatMat, women),
  };
  const suit = ['#2b2b30', '#3a3530', '#4a4f5a', '#26303f', '#5a4a3a', '#d9d2c0'].map(c => new THREE.Color(c));
  const dress = ['#efe8dc', '#c9d6df', '#e9d4c8', '#8aa6a3', '#b9798a', '#d8c58a', '#6e7fa6', '#f2f0ea'].map(c => new THREE.Color(c));
  const straw = ['#e3cf98', '#d8c07f', '#2a2a2a', '#3a3a3a'].map(c => new THREE.Color(c));
  const hats = ['#f0e6d0', '#c95f5f', '#7f9a8c', '#e7c2c9', '#efe0b0', '#40404a'].map(c => new THREE.Color(c));

  const P = [];
  for (let i = 0; i < count; i++) {
    const woman = i >= men;
    const idx = woman ? i - men : i;
    let a = R.pick(ids); const b = R.pick(adj[a]);
    const p = { woman, idx, a, b, t: R(), speed: 1.0 + R() * 0.6, off: (R() - 0.5) * 9, phase: R() * 10, pause: 0 };
    P.push(p);
    if (woman) { meshes.womanBody.setColorAt(idx, R.pick(dress)); meshes.womanHat.setColorAt(idx, R.pick(hats)); }
    else { meshes.manBody.setColorAt(idx, R.pick(suit)); const h = R.pick(straw); meshes.manHat.setColorAt(idx, h); meshes.manBrim.setColorAt(idx, h); }
  }
  for (const m of Object.values(meshes)) if (m.instanceColor) m.instanceColor.needsUpdate = true;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  function update(dt) {
    dt = Math.min(dt, 0.1);
    for (const p of P) {
      const A = N[p.a], Bn = N[p.b];
      const dx = Bn[0] - A[0], dz = Bn[1] - A[1];
      const len = Math.hypot(dx, dz) || 1;
      if (p.pause > 0) p.pause -= dt;
      else p.t += (p.speed * dt) / len;
      if (p.t >= 1) {
        const prev = p.a; p.a = p.b;
        const opts = adj[p.a].filter(n => n !== prev);
        p.b = opts.length ? R.pick(opts) : prev;
        p.t = 0;
        if (R() < 0.25) p.pause = 2 + R() * 6;
      }
      const nx = -dz / len, nz = dx / len;
      const x = A[0] + dx * p.t + nx * p.off, z = A[1] + dz * p.t + nz * p.off;
      const walking = p.pause <= 0;
      const bob = walking ? Math.abs(Math.sin((p.t * len) * 2.4 + p.phase)) * 0.05 : 0;
      pos.set(x, bob, z);
      q.setFromAxisAngle(up, Math.atan2(dx, dz) + (walking ? Math.sin(p.t * len * 1.2 + p.phase) * 0.06 : 0));
      m4.compose(pos, q, sc);
      if (p.woman) { meshes.womanBody.setMatrixAt(p.idx, m4); meshes.womanHead.setMatrixAt(p.idx, m4); meshes.womanHat.setMatrixAt(p.idx, m4); }
      else { meshes.manBody.setMatrixAt(p.idx, m4); meshes.manHead.setMatrixAt(p.idx, m4); meshes.manHat.setMatrixAt(p.idx, m4); meshes.manBrim.setMatrixAt(p.idx, m4); }
    }
    for (const m of Object.values(meshes)) m.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return { update, count };
}
