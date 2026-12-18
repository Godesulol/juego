// Walk / fly camera controls for mouse, keyboard and touch, plus cinematic camera moves.
import * as THREE from 'three';
import { clamp, easeInOut } from './util.js';

export function createControls(camera, dom, world) {
  const state = {
    mode: 'fly', yaw: 0, pitch: -0.2, enabled: true,
    keys: new Set(), joy: { x: 0, y: 0 }, vert: 0, vel: new THREE.Vector3(),
    tween: null, onPick: null, captureKeys: () => false, idle: 0,
  };
  camera.rotation.order = 'YXZ';

  function setFromLook(target) {
    const d = target.clone().sub(camera.position).normalize();
    state.yaw = Math.atan2(-d.x, -d.z);
    state.pitch = Math.asin(clamp(d.y, -1, 1));
  }

  // ----- pointer look -----
  let drag = null; const touches = new Map(); let pinch = null;
  dom.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: 0 };
    dom.setPointerCapture?.(e.pointerId);
    if (touches.size === 2) {
      const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  dom.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && pinch) {
      const [a, b] = [...touches.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      dolly((d - pinch) * (state.mode === 'fly' ? 1.2 : 0.15)); pinch = d; if (drag) drag.moved += 99; return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (state.tween || !state.enabled) return;
    const s = e.pointerType === 'touch' ? 0.0055 : 0.0035;
    state.yaw += dx * s; state.pitch = clamp(state.pitch + dy * s, -1.45, 1.2);
    state.idle = 0;
  });
  const end = (e) => {
    touches.delete(e.pointerId); if (touches.size < 2) pinch = null;
    if (drag && drag.id === e.pointerId) {
      if (drag.moved < 8 && performance.now() - drag.t < 450 && state.onPick) state.onPick(e.clientX, e.clientY);
      drag = null;
    }
  };
  dom.addEventListener('pointerup', end);
  dom.addEventListener('pointercancel', end);
  dom.addEventListener('wheel', (e) => { e.preventDefault(); dolly(-e.deltaY * (state.mode === 'fly' ? 0.6 : 0.05)); }, { passive: false });

  function dolly(amount) {
    if (state.tween || !state.enabled) return;
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    if (state.mode === 'walk') { f.y = 0; f.normalize(); }
    move(f.multiplyScalar(amount));
    state.idle = 0;
  }

  // ----- keyboard -----
  addEventListener('keydown', (e) => {
    if (state.captureKeys(e)) return;
    if (e.target.closest && e.target.closest('input, textarea, button, select')) { if (e.target.tagName !== 'BUTTON') return; }
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'q', 'e', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift', 'r', 'f'].includes(k)) {
      state.keys.add(k); if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => state.keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => state.keys.clear());

  // ----- movement with collision -----
  let prevWalk = null;
  function collide(p) {
    if (state.mode !== 'walk') return;
    for (const c of world.colliders) {
      if (p.x > c[0] && p.x < c[2] && p.z > c[1] && p.z < c[3]) {
        const dl = p.x - c[0], dr = c[2] - p.x, dt = p.z - c[1], db = c[3] - p.z;
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) p.x = c[0]; else if (m === dr) p.x = c[2]; else if (m === dt) p.z = c[1]; else p.z = c[3];
      }
    }
    // walkable ground: the fairgrounds and esplanade, plus the gangway and jetty out to the Scintillator
    const onGangway = p.x > -254 && p.x < -246 && p.z < -250 && p.z > -300;
    const onJetty = p.x > -428 && p.x < -72 && p.z < -295 && p.z > -305;
    if (!onGangway && !onJetty) {
      if (p.z < -254 && prevWalk && (prevWalk.onGangway || prevWalk.onJetty)) {
        // stepped off the pier: stay on it
        if (prevWalk.onJetty) { p.x = clamp(p.x, -427, -73); p.z = clamp(p.z, -304, -296); }
        else { p.x = clamp(p.x, -253, -247); p.z = clamp(p.z, -299, -250); }
      } else { p.x = clamp(p.x, -1100, 1100); p.z = clamp(p.z, -254, 340); }
    }
    prevWalk = { onGangway: p.x > -254 && p.x < -246 && p.z < -250 && p.z > -300, onJetty: p.x > -428 && p.x < -72 && p.z < -295 && p.z > -305 };
    // the Fine Arts lagoon
    const lx = (p.x + 560) / 50, lz = (p.z + 40) / 97, r = Math.hypot(lx, lz);
    if (r < 1) { p.x = -560 + (lx / r) * 50; p.z = -40 + (lz / r) * 97; }
  }
  function move(delta) {
    const p = camera.position.clone().add(delta);
    collide(p);
    if (state.mode === 'walk') p.y = 1.7;
    else {
      p.y = clamp(p.y, groundAt(p) + 3, 1400);
      const r = Math.hypot(p.x, p.z); if (r > 5000) p.multiplyScalar(5000 / r);
    }
    camera.position.copy(p);
  }
  function groundAt(p) { return Math.max(0, world.terrainHeight(p.x, p.z)); }

  function setMode(m) {
    state.mode = m;
    if (m === 'walk') {
      const p = camera.position.clone(); p.y = 1.7; collide(p); camera.position.copy(p);
      state.pitch = clamp(state.pitch, -0.6, 0.6);
    }
  }

  function flyTo(pos, target, duration = 2.5, done) {
    const from = { p: camera.position.clone(), q: camera.quaternion.clone() };
    const look = new THREE.Object3D(); look.position.copy(pos); look.lookAt(target);
    // arc upward for long trips
    const dist = from.p.distanceTo(pos);
    const lift = Math.min(160, dist * 0.25);
    state.tween = { from, to: { p: pos.clone(), q: look.quaternion.clone(), target: target.clone() }, t: 0, d: Math.max(0.6, duration), lift, done };
  }
  function flyPath(curve, lookCurve, duration, done) {
    state.tween = { curve, lookCurve, t: 0, d: duration, done };
  }
  function cancelTween() { if (state.tween) { const d = state.tween.done; finishTween(); d && d(true); } }
  function finishTween() {
    const tw = state.tween; state.tween = null;
    if (tw && tw.to) { camera.position.copy(tw.to.p); setFromLook(tw.to.target); }
    else if (tw && tw.curve) { camera.position.copy(tw.curve.getPointAt(1)); setFromLook(tw.lookCurve.getPointAt(1)); }
    else { const f = new THREE.Vector3(); camera.getWorldDirection(f); setFromLook(camera.position.clone().add(f)); }
    if (state.mode === 'walk') setMode('fly');
  }

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function update(dt) {
    dt = Math.min(dt, 0.05);
    const tw = state.tween;
    if (tw) {
      tw.t += dt / tw.d;
      const k = clamp(tw.t, 0, 1);
      if (tw.curve) {
        camera.position.copy(tw.curve.getPointAt(k));
        camera.lookAt(tw.lookCurve.getPointAt(Math.min(1, k)));
      } else {
        const e = easeInOut(k);
        camera.position.lerpVectors(tw.from.p, tw.to.p, e);
        camera.position.y += Math.sin(Math.PI * e) * tw.lift;
        camera.quaternion.slerpQuaternions(tw.from.q, tw.to.q, easeInOut(clamp(k * 1.25, 0, 1)));
      }
      if (tw.t >= 1) { const d = tw.done; finishTween(); d && d(false); }
      return;
    }
    if (!state.enabled) return;
    camera.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
    const k = state.keys;
    let mx = state.joy.x, mz = -state.joy.y, my = state.vert;
    if (k.has('w') || k.has('arrowup')) mz += 1;
    if (k.has('s') || k.has('arrowdown')) mz -= 1;
    if (k.has('a')) mx -= 1;
    if (k.has('d')) mx += 1;
    if (k.has('arrowleft')) state.yaw += dt * 1.6;
    if (k.has('arrowright')) state.yaw -= dt * 1.6;
    if (k.has('e') || k.has(' ') || k.has('r')) my += 1;
    if (k.has('q') || k.has('f')) my -= 1;
    const fast = k.has('shift');
    const speed = state.mode === 'walk' ? (fast ? 14 : 6) : (fast ? 220 : 80) * clamp(camera.position.y / 60, 0.5, 3);
    camera.getWorldDirection(fwd);
    if (state.mode === 'walk') { fwd.y = 0; fwd.normalize(); }
    right.crossVectors(fwd, up).normalize();
    const target = new THREE.Vector3().addScaledVector(fwd, mz).addScaledVector(right, mx);
    if (state.mode === 'fly') target.y += my;
    if (target.lengthSq() > 1) target.normalize();
    target.multiplyScalar(speed);
    state.vel.lerp(target, 1 - Math.exp(-dt * 8));
    if (state.vel.lengthSq() > 0.0001) { move(state.vel.clone().multiplyScalar(dt)); state.idle = 0; }
    else state.idle += dt;
    // gentle walking bob
    if (state.mode === 'walk') camera.position.y = 1.7 + Math.sin(performance.now() * 0.009) * 0.03 * Math.min(1, state.vel.length() / 6);
  }

  return { state, update, setMode, flyTo, flyPath, cancelTween, setFromLook, get busy() { return !!state.tween; } };
}
