// Jewel City: bootstraps the 3D fair, the daily puzzle and the UI.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createWorld } from './world/world.js';
import { createControls } from './controls.js';
import { createAudio } from './audio.js';
import { todayNumber, puzzleFor, dateForNumber } from './puzzle/daily.js';
import { store } from './puzzle/store.js';
import * as G from './puzzle/game.js';
import { LANDMARKS, LANDMARK_ORDER, SPOTS } from './puzzle/content.js';
import { createPuzzleUI, howToPlay, openModal, closeModal, toast, resultView, archiveView, statsView, modalOpen, h, $ } from './puzzle/ui.js';
import { isTouch, clamp } from './util.js';
import { drawShareCard } from './sharecard.js';

const params = new URLSearchParams(location.search);
const touch = isTouch();
const quality = { mobile: touch || innerWidth < 760 || params.has('low') };
const TODAY = todayNumber();

// ---------- renderer ----------
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !quality.mobile, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('test') });
let pixelRatio = Math.min(devicePixelRatio, quality.mobile ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(touch && innerWidth < innerHeight ? 62 : 55, innerWidth / innerHeight, 0.5, 20000);
camera.position.set(0, 240, -1300);
camera.lookAt(0, 40, 0);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.3, 0.55, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- title / loading ----------
$('#title-date').textContent = `Puzzle #${TODAY} · ${dateForNumber(TODAY)}`;
const setLoad = (p) => ($('#load-bar').style.width = `${p}%`);
setLoad(15);
await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));

const world = createWorld(renderer, scene, quality);
setLoad(70);
const controls = createControls(camera, canvas, world);
controls.state.enabled = false;
const audio = createAudio();
if (store.settings.muted) { audio.setMuted(true); $('#btn-sound').textContent = '🔇'; }

// warm up shaders by rendering once
composer.render();
setLoad(100);
const enterBtn = $('#enter');
enterBtn.disabled = false;
enterBtn.textContent = 'Enter the Fair';

// ---------- puzzle state ----------
let puzzle, game, ui, archiveMode = false;
let manualTime = null; // null = follows puzzle progress
const STAGE_TIME = [0.0, 0.18, 0.34, 0.5, 0.72, 1.0];

function loadPuzzle(n) {
  puzzle = puzzleFor(n);
  game = store.getGame(n); game = game ? G.migrateGame(game, puzzle) : G.newGame(puzzle);
  archiveMode = n !== TODAY;
  $('#puzzle-meta').textContent = `${archiveMode ? 'Archive ' : ''}#${n} · ${puzzle.date}`;
  for (const s of G.STAGES) world.setUnlocked(s, !!game[s].solved);
  ui = createPuzzleUI({ puzzle, game, save, audio, hooks });
  ui.render();
  manualTime = null;
  world.setTime(STAGE_TIME[Math.min(game.stage, 5)], false);
  window.__jc && Object.assign(window.__jc, { puzzle, game, ui });
}
function save() { store.saveGame(puzzle.n, game); }

const hooks = {
  focus(id) { focusLandmark(id, true); },
  stageStart() { autoTime(); },
  stageDone(stage, solved) {
    if (solved) {
      world.setUnlocked(stage, true);
      setTimeout(() => toast(`💎 ${G.STAGE_INFO[stage].reward.replace(/^\w+/, m => ({ Lights: 'Lit', Switches: 'Switched on', Floodlights: 'Floodlit', Fires: 'Fired up', Lights: 'Lit' })[m] || m)}`, 2400), 900);
      if (!G.isFinished(game)) audio.boom(0.3);
    }
    const focus = stage === 'word' ? puzzle.word.focus : stage === 'number' ? puzzle.number.focus : stage === 'timeline' ? 'finearts' : stage === 'whatif' ? 'zone' : puzzle.landmark.id;
    if (stage !== 'landmark' && focus) setTimeout(() => focusLandmark(focus, true), 400);
    if (!G.isFinished(game)) setTimeout(autoTime, 1200);
  },
  landmarkGuessed(id) { focusLandmark(id, true); },
  finished() { finale(); },
  showResult() { showResult(); },
};

function autoTime() { if (manualTime === null) world.setTime(STAGE_TIME[Math.min(game.stage, 5)]); updateTimeIcon(); }

function finale() {
  const jewels = G.jewelsLit(game);
  store.setResult(puzzle.n, { score: G.totalScore(game), jewels, onDay: !archiveMode, hints: G.STAGES.filter(s => game[s].hint).length });
  manualTime = null;
  world.setTime(1.0);
  updateTimeIcon();
  setPanel(false);
  setTimeout(() => {
    audio.fanfare();
    world.fx.celebrate(jewels === 5 ? 16 : 6);
    controls.flyTo(new THREE.Vector3(260, 120, -520), new THREE.Vector3(-40, 70, 40), 4.5);
  }, 1000);
  setTimeout(() => { if (!modalOpen()) showResult(); }, 8500);
}

function showResult() {
  if (!G.isFinished(game)) return;
  const el = resultView({
    puzzle, game, store, today: TODAY,
    onShare: shareResult,
    onImage: shareImage,
    onExplore: () => { closeModal(); setPanel(false); manualTime = 1; world.setTime(1); updateTimeIcon(); controls.flyTo(new THREE.Vector3(-380, 60, -330), new THREE.Vector3(-20, 70, 60), 4); },
    onArchive: () => showArchive(),
  });
  openModal(el);
  tickCountdown();
}
function tickCountdown() {
  const el = $('#countdown'); if (!el) return;
  const now = new Date(), next = new Date(now); next.setHours(24, 0, 0, 0);
  const s = Math.max(0, Math.floor((next - now) / 1000));
  el.textContent = [s / 3600, (s % 3600) / 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':');
  setTimeout(tickCountdown, 1000);
}

async function shareResult(text) {
  window.__jc.lastShare = text;
  if (touch && navigator.share) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const ta = h('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.append(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove();
  }
  toast(ok ? '📋 Copied! Paste it anywhere.' : 'Select the text above to copy it');
  if (ok) { const b = $('#btn-share'); if (b) { b.textContent = '✓ Copied'; setTimeout(() => (b.textContent = '📋 Share result'), 2000); } }
}

async function shareImage() {
  // hero shot of the Tower of Jewels for the card, then put the camera back
  const saved = { p: camera.position.clone(), q: camera.quaternion.clone(), view: camera.view && camera.view.enabled };
  camera.clearViewOffset();
  camera.position.set(150, 80, 330); camera.lookAt(0, 68, 60);
  world.update(0, clock.elapsedTime, camera);
  composer.render(); // draw a fresh frame, then copy it before the browser clears the buffer
  const card = drawShareCard(renderer.domElement, puzzle, game, archiveMode ? 0 : store.stats(TODAY).current);
  camera.position.copy(saved.p); camera.quaternion.copy(saved.q);
  const blob = await new Promise(r => card.toBlob(r, 'image/png'));
  const name = `jewel-city-${puzzle.n}.png`;
  window.__jc.lastCard = { size: blob.size, w: card.width, h: card.height };
  const file = new File([blob], name, { type: 'image/png' });
  if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: G.shareText(game, puzzle, 0, location.origin + location.pathname) }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
  const prev = $('#card-preview'); if (prev) { prev.src = card.toDataURL('image/jpeg', 0.8); prev.classList.remove('hidden'); }
  toast('🖼️ Image saved. Post it anywhere!');
}

function showArchive() {
  openModal(archiveView({ today: TODAY, store, dateFor: dateForNumber, onPick: (n) => { closeModal(); loadPuzzle(n); setPanel(true); if (G.isFinished(game)) setTimeout(showResult, 300); toast(n === TODAY ? 'Today’s puzzle' : `Archive puzzle #${n}`); } }));
}

// ---------- camera helpers ----------
// reveal: the visit comes from a finished stage, so its real fact can be shown
function focusLandmark(id, reveal = false) {
  const L = world.landmarks[id] || world.spots[id]; if (!L) return;
  const narrow = innerWidth < 760;
  const pos = L.view.pos.clone();
  if (narrow) pos.sub(L.view.target).multiplyScalar(1.25).add(L.view.target);
  controls.flyTo(pos, L.view.target, 2.6);
  showInfo(id, reveal);
}
let infoTimer;
const landmarkRoundOpen = () => !!game && game.stage === 4 && !game.landmark.done;
function showInfo(id, reveal = false) {
  const L = LANDMARKS[id] || SPOTS[id]; const el = $('#info');
  // on phones the puzzle sheet already shows the fact; keep the scene visible
  if (innerWidth < 760 && !$('#panel').classList.contains('collapsed') && hudReady) return;
  // don't reveal the answer while the landmark stage is in progress
  // while the landmark round is open, a click shows the same text for every place, so it can't give the answer away
  const guarding = !reveal && landmarkRoundOpen() && LANDMARKS[id];
  $('h3', el).textContent = L.name;
  $('p', el).textContent = guarding ? 'Is this the place from today’s clues? Tap it in the fair or choose it in the puzzle panel to lock in your answer.' : L.fact;
  el.classList.remove('hidden');
  clearTimeout(infoTimer); infoTimer = setTimeout(() => el.classList.add('hidden'), 9000);
}
$('#info .close').onclick = () => $('#info').classList.add('hidden');

// ---------- picking ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
controls.state.onPick = (x, y) => {
  if (!hudReady) return;
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(world.pickGroup.children, false);
  if (!hits.length) return;
  const id = hits[0].object.userData.landmark;
  if (landmarkRoundOpen()) {
    openModal(h('div', {}, h('h2', {}, LANDMARKS[id].name), h('p', {}, 'Is this the place from today’s clues?'),
      h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => closeModal() }, 'Not sure'),
        h('button', { class: 'btn primary', onclick: () => { closeModal(); setPanel(true); ui.pickLandmark(id); } }, `Guess ${LANDMARKS[id].short}`))));
    audio.select();
  } else { showInfo(id); audio.select(); }
};

// ---------- labels ----------
const labelsEl = $('#labels');
const labels = {};
for (const id of LANDMARK_ORDER) {
  const el = h('div', { class: 'label' }, LANDMARKS[id].name); labelsEl.append(el); labels[id] = el;
}
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _dir = new THREE.Vector3(), _hit = new THREE.Vector3(), _ray = new THREE.Ray();
// Solid boxes that can hide a label: every landmark volume plus the exhibit palaces and pavilions.
const occluders = [];
// open courts, the low jetty and the scattered pavilions are not solid: their buildings come from the colliders
for (const [id, L] of Object.entries(world.landmarks)) if (!['universe', 'scintillator', 'pavilions'].includes(id)) occluders.push({ id, box: new THREE.Box3().setFromCenterAndSize(L.center, L.size) });
for (const c of world.colliders) {
  // a collider inside a landmark's own volume (the Tower's piers, say) belongs to that landmark
  const mid = new THREE.Vector3((c[0] + c[2]) / 2, 5, (c[1] + c[3]) / 2);
  const owner = Object.entries(world.landmarks).find(([, L]) => new THREE.Box3().setFromCenterAndSize(L.center, L.size).containsPoint(mid));
  occluders.push({ id: owner ? owner[0] : null, box: new THREE.Box3(new THREE.Vector3(c[0], 0, c[1]), new THREE.Vector3(c[2], 24, c[3])) });
}
function occluded(id, anchor, dist) {
  _dir.copy(anchor).sub(camera.position).normalize();
  _ray.set(camera.position, _dir);
  for (const o of occluders) {
    if (o.id === id) continue;
    if (o.box.containsPoint(anchor) || o.box.containsPoint(camera.position)) continue;
    if (_ray.intersectBox(o.box, _hit) && _hit.distanceTo(camera.position) < dist - 2) return true;
  }
  return false;
}
let labelTick = 0;
const labelState = {};
function updateLabels() {
  // occlusion is the costly part: refresh it a few times a second, positions every frame
  const recheck = (labelTick++ % 6) === 0;
  const headerBottom = hudReady ? $('#hud').getBoundingClientRect().bottom + 6 : 0;
  const panelEl = $('#panel');
  const narrow = innerWidth < 760;
  const sheetTop = narrow && hudReady && !panelEl.classList.contains('collapsed') ? panelEl.getBoundingClientRect().top : innerHeight;
  const sideLeft = !narrow && hudReady && !panelEl.classList.contains('collapsed') ? panelEl.getBoundingClientRect().left : innerWidth;
  const shown = [];
  for (const id of LANDMARK_ORDER) {
    const L = world.landmarks[id], el = labels[id];
    // label above the roofline; up close, when that is off the top of the screen, drop it to mid-height
    const base = L.center.y - L.size.y / 2;
    for (const f of [1.05, 0.65, 0.4, 0.2]) {
      _p.copy(L.center); _p.y = base + L.size.y * f + (f > 1 ? 6 : 0);
      _q.copy(_p).project(camera);
      if ((-_q.y * 0.5 + 0.5) * innerHeight >= headerBottom + 30) break;
    }
    const dist = _p.distanceTo(camera.position);
    if (recheck || !(id in labelState) || labelState[id + '@'] !== _p.y) { labelState[id] = !occluded(id, _p, dist); labelState[id + '@'] = _p.y; }
    _p.project(camera);
    const x = (_p.x * 0.5 + 0.5) * innerWidth, y = (-_p.y * 0.5 + 0.5) * innerHeight;
    const vis = hudReady && labelState[id] && _p.z < 1 && Math.abs(_p.x) < 1.1 && Math.abs(_p.y) < 1.1 && dist < 1400 && dist > 25
      && y - 26 > headerBottom && y < sheetTop - 4 && x < sideLeft - 20;
    if (!vis) { el.style.display = 'none'; continue; }
    shown.push({ id, el, x, y, dist });
  }
  // nearest first; drop any label that would overlap a nearer one
  shown.sort((a, b) => a.dist - b.dist);
  const placed = [];
  for (const s of shown) {
    const w = s.el.offsetWidth || 120;
    const clash = placed.some(p => Math.abs(p.x - s.x) < (p.w + w) / 2 + 4 && Math.abs(p.y - s.y) < 26);
    if (clash) { s.el.style.display = 'none'; continue; }
    s.el.style.display = '';
    s.el.style.left = `${s.x}px`;
    s.el.style.top = `${s.y}px`;
    s.el.style.opacity = clamp(1.4 - s.dist / 1000, 0.25, 1);
    placed.push({ x: s.x, y: s.y, w });
  }
}

// ---------- HUD wiring ----------
let hudReady = false;
function setPanel(open) {
  $('#panel').classList.toggle('collapsed', !open);
  document.body.classList.toggle('panel-open', open);
}
$('#panel-toggle').onclick = () => {
  const open = $('#panel').classList.contains('collapsed');
  if (open && G.isFinished(game) && innerWidth < 760) { showResult(); return; }
  setPanel(open);
};
$('#btn-help').onclick = () => howToPlay();
$('#btn-stats').onclick = () => openModal(h('div', {}, h('h2', {}, 'Your fair record'), statsView(store, TODAY), G.isFinished(game) ? h('div', { class: 'row', style: 'justify-content:center;margin-top:12px' }, h('button', { class: 'btn primary', onclick: () => { closeModal(); showResult(); } }, 'Today’s result')) : null));
$('#btn-archive').onclick = showArchive;
$('#btn-sound').onclick = () => { const m = !audio.muted; audio.setMuted(m); store.setSetting('muted', m); $('#btn-sound').textContent = m ? '🔇' : '🔊'; };
const TIMES = [[0, '☀️', 'Day'], [0.45, '🌇', 'Golden hour'], [1, '🌙', 'Night']];
function updateTimeIcon() {
  const t = manualTime ?? world.timeTarget;
  const i = t > 0.8 ? 2 : t > 0.3 ? 1 : 0;
  $('#btn-time').textContent = TIMES[i][1];
}
$('#btn-time').onclick = () => {
  const t = manualTime ?? world.timeTarget;
  const i = t > 0.8 ? 2 : t > 0.3 ? 1 : 0;
  const next = TIMES[(i + 1) % 3];
  manualTime = next[0]; world.setTime(manualTime); updateTimeIcon(); toast(`${next[1]} ${next[2]}`);
};
$('#mode-fly').onclick = () => { controls.setMode('fly'); $('#mode-fly').classList.add('on'); $('#mode-walk').classList.remove('on'); toast('🕊️ Fly mode'); };
$('#mode-walk').onclick = () => {
  if (camera.position.y > 30) {
    // drop down onto the nearest avenue in front of the Tower of Jewels
    controls.flyTo(new THREE.Vector3(30, 1.7, 168), new THREE.Vector3(0, 30, 70), 3, () => { controls.setMode('walk'); });
  } else controls.setMode('walk');
  $('#mode-walk').classList.add('on'); $('#mode-fly').classList.remove('on'); toast('🚶 Walk mode: stroll the avenues');
};
const tourMenu = $('#tour-menu');
for (const id of LANDMARK_ORDER) tourMenu.append(h('button', { onclick: () => { tourMenu.classList.add('hidden'); if (controls.state.mode === 'walk') $('#mode-fly').click(); focusLandmark(id); } }, LANDMARKS[id].name));
$('#btn-tour').onclick = () => tourMenu.classList.toggle('hidden');
$('#hint-controls').textContent = touch ? '' : 'Drag to look · WASD to move · Space/Q up and down · Shift for speed · Click a landmark';
controls.state.captureKeys = (e) => (ui ? ui.captureKey(e) : false) || modalOpen();
addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalOpen()) closeModal(); });

// touch joystick
if (touch) {
  const joy = $('#joystick'), knob = $('.knob', joy);
  let jid = null;
  const setJoy = (e) => {
    const r = joy.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    controls.state.joy.x = dx; controls.state.joy.y = dy;
    knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
  };
  joy.addEventListener('pointerdown', (e) => { jid = e.pointerId; joy.setPointerCapture(e.pointerId); setJoy(e); e.stopPropagation(); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === jid) setJoy(e); });
  const rel = () => { jid = null; controls.state.joy.x = controls.state.joy.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', rel); joy.addEventListener('pointercancel', rel);
  for (const b of document.querySelectorAll('#updown button')) {
    b.addEventListener('pointerdown', (e) => { controls.state.vert = +b.dataset.v; b.setPointerCapture(e.pointerId); });
    const up = () => (controls.state.vert = 0);
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
}

// ---------- intro ----------
function captions(seq) {
  const el = $('#caption');
  el.classList.remove('hidden'); el.style.opacity = 0;
  const timers = seq.map(([t, small, big]) => setTimeout(() => {
    el.style.opacity = 0;
    setTimeout(() => { $('.cap-small', el).textContent = small; $('.cap-big', el).textContent = big; el.style.opacity = 1; }, 450);
  }, t * 1000));
  return () => { timers.forEach(clearTimeout); el.style.opacity = 0; setTimeout(() => el.classList.add('hidden'), 600); };
}

function startIntro() {
  $('#title').classList.add('fade');
  setTimeout(() => $('#title').classList.add('hidden'), 1300);
  world.setTime(0.12, true);
  const pts = [[-900, 260, -1500], [-520, 170, -700], [-120, 110, -380], [120, 90, -150], [160, 80, 120], [70, 50, 300]].map(p => new THREE.Vector3(...p));
  const looks = [[0, 40, 0], [-300, 30, -40], [0, 50, -120], [0, 60, 0], [0, 80, 75], [0, 70, 75]].map(p => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(looks);
  const stop = captions([
    [0.2, 'San Francisco · 1915', 'Nine years after the great earthquake, the city builds a dream'],
    [5.6, 'The Panama-Pacific International Exposition', 'A world’s fair for the opening of the Panama Canal'],
    [11.2, `Puzzle #${puzzle.n} · ${puzzle.date}`, 'Solve five puzzles to light up the Jewel City'],
  ]);
  $('#skip').classList.remove('hidden');
  const end = () => { stop(); $('#skip').classList.add('hidden'); afterIntro(); };
  $('#skip').onclick = () => controls.cancelTween();
  controls.flyPath(curve, lookCurve, 16.5, end);
}

function afterIntro() {
  hudReady = true;
  controls.state.enabled = true;
  for (const id of ['#hud', '#panel', '#explore']) $(id).classList.remove('hidden');
  if (touch) { $('#joystick').classList.remove('hidden'); $('#updown').classList.remove('hidden'); }
  setPanel(true);
  autoTime();
  if (!store.settings.seenHelp) { store.setSetting('seenHelp', true); howToPlay(() => {}); }
  else if (G.isFinished(game)) setTimeout(showResult, 400);
}

enterBtn.onclick = () => {
  audio.start();
  enterBtn.disabled = true;
  if (params.has('nointro')) { $('#title').classList.add('hidden'); camera.position.set(140, 85, 330); camera.lookAt(0, 60, 60); controls.setFromLook(new THREE.Vector3(0, 60, 60)); afterIntro(); }
  else startIntro();
};

loadPuzzle(TODAY);

// ---------- loop ----------
const clock = new THREE.Clock();
let frames = 0, fpsT = 0, adaptDone = false, slowRuns = 0, fastRuns = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  controls.update(dt);
  world.update(dt, t, camera);
  audio.setNight(world.env.glow);
  bloom.strength = world.env.bloom;
  updateLabels();
  updateViewOffset(dt);
  composer.render();
  // adaptive quality. Shaders compile and textures upload during the first seconds and the intro,
  // so only measure once the player is in, and only act on two slow samples in a row.
  // Bloom comes back if the frame rate recovers, so one hitch can't dim the night for good.
  if (hudReady && !params.has('test')) {
    frames++; fpsT += dt;
    if (fpsT > 3) {
      const fps = frames / fpsT;
      frames = 0; fpsT = 0;
      slowRuns = fps < 30 ? slowRuns + 1 : 0;
      fastRuns = fps > 50 ? fastRuns + 1 : 0;
      if (slowRuns >= 2 && !adaptDone && pixelRatio > 1) {
        pixelRatio = Math.max(1, pixelRatio * 0.75); renderer.setPixelRatio(pixelRatio); composer.setPixelRatio(pixelRatio); onResize();
        adaptDone = true; slowRuns = 0;
      } else if (slowRuns >= 2 && fps < 20) { bloom.enabled = false; slowRuns = 0; }
      if (fastRuns >= 2 && !bloom.enabled) { bloom.enabled = true; fastRuns = 0; }
    }
  }
  requestAnimationFrame(frame);
}
// keep the scene centred in the area not covered by the puzzle panel
const viewOff = { x: 0, y: 0 };
function updateViewOffset(dt) {
  const open = hudReady && !$('#panel').classList.contains('collapsed') && !$('#panel').classList.contains('hidden');
  const narrow = innerWidth < 760;
  const tx = open && !narrow ? 203 : 0, ty = open && narrow ? innerHeight * 0.24 : 0;
  const k = 1 - Math.exp(-dt * 5);
  viewOff.x += (tx - viewOff.x) * k; viewOff.y += (ty - viewOff.y) * k;
  if (Math.abs(viewOff.x) < 0.5 && Math.abs(viewOff.y) < 0.5) { if (camera.view && camera.view.enabled) camera.clearViewOffset(); }
  else camera.setViewOffset(innerWidth, innerHeight, viewOff.x, viewOff.y, innerWidth, innerHeight);
}
function onResize() {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', onResize);
requestAnimationFrame(frame);

// test & debugging handle
window.__jc = { world, controls, store, puzzle, game, ui, camera, G, setPanel, loadPuzzle, showResult, TODAY, renderer };
