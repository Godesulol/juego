// Collects many small geometries per material and merges them into a few draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export function mat(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}

// Box whose UVs are in world units / tile (so textures don't stretch).
// For vertical faces u runs along the wall and v spans the full height (0..1) if `fullHeight`.
export function boxGeo(w, h, d, tile = 16, fullHeight = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // face order: +x, -x, +y, -y, +z, -z ; 4 verts each
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      let u = uv.getX(k), v = uv.getY(k);
      if (f < 2) { u *= d / tile; v = fullHeight ? v : (v * h) / tile; }
      else if (f < 4) { u *= w / tile; v *= d / tile; }
      else { u *= w / tile; v = fullHeight ? v : (v * h) / tile; }
      uv.setXY(k, u, v);
    }
  }
  return g;
}

export class Builder {
  constructor() { this.parts = new Map(); }
  add(key, geo, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    // normalize attributes so everything merges
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return this;
  }
  box(key, x, y, z, w, h, d, ry = 0, tile = 16, fullHeight = false) {
    return this.add(key, boxGeo(w, h, d, tile, fullHeight), mat(x, y + h / 2, z, ry));
  }
  build(materials, group, { castShadow = true, receiveShadow = true } = {}) {
    const meshes = {};
    for (const [key, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      list.forEach(g => g.dispose());
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, materials[key]);
      mesh.castShadow = castShadow && !materials[key].transparent;
      mesh.receiveShadow = receiveShadow;
      mesh.matrixAutoUpdate = false;
      mesh.name = key;
      group.add(mesh);
      meshes[key] = mesh;
    }
    this.parts.clear();
    return meshes;
  }
}

// Instanced columns etc. Collect transforms, then create one InstancedMesh.
export class InstanceSet {
  constructor() { this.m = []; }
  add(matrix) { this.m.push(matrix); }
  build(geo, material, group, { castShadow = true } = {}) {
    const im = new THREE.InstancedMesh(geo, material, Math.max(1, this.m.length));
    this.m.forEach((mm, i) => im.setMatrixAt(i, mm));
    im.count = this.m.length;
    im.castShadow = castShadow; im.receiveShadow = true;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
    return im;
  }
}
