// Procedural canvas textures in Jules Guérin's palette. No image assets.
import * as THREE from 'three';
import { rng } from '../util.js';

export const PALETTE = {
  ivory: '#ecdfc4', ivoryDark: '#d6c3a0', travertine: '#e4d3b0',
  terracotta: '#b85c38', terracottaDark: '#8e4226',
  verdigris: '#4f9a8c', verdigrisDark: '#2f6b62',
  gold: '#c9a24a', blue: '#3e6f8e', niche: '#2f5d6b', rose: '#c77b6a',
};

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

function finish(c, repeat = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  return t;
}

function speckle(g, w, h, n, colors, r, sizeMax = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)];
    g.globalAlpha = 0.05 + r() * 0.12;
    const s = 0.5 + r() * sizeMax;
    g.fillRect(r() * w, r() * h, s * (1 + r() * 3), s);
  }
  g.globalAlpha = 1;
}

// A full wall elevation: plinth, blind arcade with niches, frieze and cornice.
// u repeats every 16 m along the wall, v spans the wall height 0..1.
export function facadeTexture(variant = 0) {
  const W = 512, H = 512;
  const [c, g] = canvas(W, H);
  const r = rng(11 + variant);
  g.fillStyle = PALETTE.travertine; g.fillRect(0, 0, W, H);
  // travertine streaks
  for (let i = 0; i < 260; i++) {
    g.fillStyle = r() < 0.5 ? '#cdb892' : '#f4ead6';
    g.globalAlpha = 0.08 + r() * 0.12;
    g.fillRect(r() * W, r() * H, 10 + r() * 80, 1 + r() * 2);
  }
  g.globalAlpha = 1;
  // coursing joints
  g.strokeStyle = 'rgba(120,95,60,0.18)'; g.lineWidth = 1;
  for (let y = 0; y < H; y += 24) {
    g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke();
    const off = (y / 24) % 2 ? 0 : 32;
    for (let x = off; x < W; x += 64) { g.beginPath(); g.moveTo(x + 0.5, y); g.lineTo(x + 0.5, y + 24); g.stroke(); }
  }
  // plinth
  g.fillStyle = '#c9b38c'; g.fillRect(0, H - 46, W, 46);
  g.fillStyle = 'rgba(90,70,40,0.25)'; g.fillRect(0, H - 48, W, 3);
  // cornice and frieze
  g.fillStyle = '#d9c7a2'; g.fillRect(0, 0, W, 54);
  g.fillStyle = 'rgba(80,60,30,0.35)'; g.fillRect(0, 54, W, 4);
  g.fillStyle = 'rgba(255,248,230,0.6)'; g.fillRect(0, 0, W, 6);
  for (let x = 4; x < W; x += 12) { g.fillStyle = 'rgba(110,85,50,0.35)'; g.fillRect(x, 14, 6, 10); }
  // frieze garland band in Guérin colors
  g.fillStyle = PALETTE.terracotta; g.globalAlpha = 0.55; g.fillRect(0, 32, W, 8); g.globalAlpha = 1;
  for (let x = 16; x < W; x += 32) { g.fillStyle = PALETTE.verdigris; g.beginPath(); g.arc(x, 36, 4, 0, Math.PI * 2); g.fill(); }
  // blind arcade: two bays per tile
  const bays = 2, bw = W / bays;
  for (let b = 0; b < bays; b++) {
    const cx = bw * b + bw / 2;
    const aw = bw * 0.46, top = 120, bottom = H - 60;
    // pilasters
    g.fillStyle = 'rgba(255,250,235,0.55)'; g.fillRect(bw * b + 6, 70, 20, H - 130); g.fillRect(bw * (b + 1) - 26, 70, 20, H - 130);
    g.fillStyle = 'rgba(100,80,50,0.2)'; g.fillRect(bw * b + 24, 70, 3, H - 130); g.fillRect(bw * (b + 1) - 8, 70, 3, H - 130);
    // arch niche
    const grd = g.createLinearGradient(0, top, 0, bottom);
    grd.addColorStop(0, '#3d6a74'); grd.addColorStop(1, '#5a7f78');
    g.fillStyle = grd;
    g.beginPath(); g.moveTo(cx - aw / 2, bottom); g.lineTo(cx - aw / 2, top + aw / 2);
    g.arc(cx, top + aw / 2, aw / 2, Math.PI, 0); g.lineTo(cx + aw / 2, bottom); g.closePath(); g.fill();
    // archivolt
    g.strokeStyle = 'rgba(255,248,228,0.85)'; g.lineWidth = 7;
    g.beginPath(); g.arc(cx, top + aw / 2, aw / 2 + 4, Math.PI, 0); g.stroke();
    g.strokeStyle = 'rgba(110,80,40,0.35)'; g.lineWidth = 2;
    g.beginPath(); g.arc(cx, top + aw / 2, aw / 2 + 9, Math.PI, 0); g.stroke();
    // keystone
    g.fillStyle = '#efe3c8'; g.fillRect(cx - 8, top - 10, 16, 22);
    // window mullions / grille
    g.strokeStyle = 'rgba(230,215,180,0.35)'; g.lineWidth = 2;
    for (let k = 1; k < 4; k++) { const x = cx - aw / 2 + (aw * k) / 4; g.beginPath(); g.moveTo(x, top + aw / 2); g.lineTo(x, bottom); g.stroke(); }
    for (let y = top + aw / 2 + 30; y < bottom; y += 34) { g.beginPath(); g.moveTo(cx - aw / 2, y); g.lineTo(cx + aw / 2, y); g.stroke(); }
    // little terracotta medallion between bays
    g.fillStyle = PALETTE.terracotta; g.globalAlpha = 0.7;
    g.beginPath(); g.arc(bw * b, 95, 10, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  }
  speckle(g, W, H, 2500, ['#8a7350', '#fff7e6', '#b39a70'], r, 1.5);
  return finish(c);
}

// Plain travertine (for columns, tower tiers, sculpture bases).
export function stoneTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(5);
  g.fillStyle = PALETTE.travertine; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = r() < 0.5 ? '#cbb68f' : '#f6eddb'; g.globalAlpha = 0.1 + r() * 0.15;
    g.fillRect(r() * 256, r() * 256, 10 + r() * 60, 1 + r() * 2);
  }
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(120,95,60,0.15)';
  for (let y = 0; y < 256; y += 32) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(256, y + 0.5); g.stroke(); }
  speckle(g, 256, 256, 1200, ['#8a7350', '#fff7e6'], r, 1.2);
  return finish(c);
}

export function roofTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(3);
  g.fillStyle = PALETTE.terracotta; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = (y / 16) % 2 ? 0 : 8; x < 256; x += 16) {
      const s = 0.85 + r() * 0.3;
      g.fillStyle = `rgb(${Math.floor(184 * s)},${Math.floor(92 * s)},${Math.floor(56 * s)})`;
      g.beginPath(); g.ellipse(x + 8, y + 9, 7, 8, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(60,20,10,0.35)'; g.fillRect(x, y + 14, 16, 2);
    }
  }
  return finish(c);
}

export function domeTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(9);
  g.fillStyle = PALETTE.verdigris; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = r() < 0.5 ? '#2f6b62' : '#7fc0b0'; g.globalAlpha = 0.08 + r() * 0.2;
    g.beginPath(); g.arc(r() * 256, r() * 256, 1 + r() * 6, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 0.5; g.strokeStyle = '#d8c58a'; g.lineWidth = 3;
  for (let x = 0; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  g.globalAlpha = 1;
  return finish(c);
}

export function groundTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(21);
  g.fillStyle = '#d8c9a6'; g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 9000, ['#b8a582', '#efe3c6', '#a39070', '#c7b48f'], r, 2);
  return finish(c);
}

export function grassTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(22);
  g.fillStyle = '#6f8f4a'; g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 12000, ['#5c7b3c', '#86a25a', '#4f6b33', '#93ad62'], r, 2.5);
  return finish(c);
}

export function flowerTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(23);
  g.fillStyle = '#5f7f3e'; g.fillRect(0, 0, 256, 256);
  const cols = ['#e0563c', '#f2c14e', '#e9e3d0', '#c75b8a', '#f08a3c', '#8a63c9'];
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = cols[Math.floor(r() * cols.length)];
    g.beginPath(); g.arc(r() * 256, r() * 256, 1 + r() * 2.2, 0, Math.PI * 2); g.fill();
  }
  return finish(c);
}

export function cityTexture() {
  // distant hillside of San Francisco houses
  const [c, g] = canvas(512, 512);
  const r = rng(31);
  g.fillStyle = '#9a9a78'; g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 6000, ['#7d8a62', '#a9a787', '#8b7f6b', '#b8ab92'], r, 3);
  return finish(c);
}

export function hillTexture() {
  const [c, g] = canvas(512, 512);
  const r = rng(32);
  g.fillStyle = '#8a8a58'; g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, 7000, ['#6f7448', '#a19a66', '#5a6a40', '#b3a473'], r, 4);
  return finish(c);
}

// Soft round sprite for particles, jewels and lamp halos.
export function glowSprite() {
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function flagTexture(i) {
  const [c, g] = canvas(64, 32);
  const sets = [
    [PALETTE.terracotta, '#f1e4c4'], [PALETTE.verdigris, PALETTE.gold], ['#2f4f7a', '#f1e4c4'],
    [PALETTE.gold, PALETTE.terracotta], ['#a8324a', '#f1e4c4'], [PALETTE.verdigris, '#f1e4c4'],
  ];
  const [a, b] = sets[i % sets.length];
  g.fillStyle = a; g.fillRect(0, 0, 64, 32);
  g.fillStyle = b;
  if (i % 3 === 0) g.fillRect(0, 12, 64, 8);
  else if (i % 3 === 1) { g.beginPath(); g.arc(22, 16, 8, 0, Math.PI * 2); g.fill(); }
  else { g.fillRect(20, 0, 8, 32); g.fillRect(0, 12, 64, 8); }
  return c;
}
