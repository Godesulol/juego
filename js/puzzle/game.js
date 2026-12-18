// Pure game logic for the four daily stages: Word, Number, Timeline, Landmark.
import { WORDS5 } from './words5.js';
import { WORDS, LANDMARKS, LANDMARK_ORDER } from './content.js';
import { mulberry32 } from './daily.js';

export const STAGES = ['word', 'number', 'timeline', 'whatif', 'landmark'];
export const STAGE_INFO = {
  word: { title: 'The Word', icon: '🔤', reward: 'Lights the Tower of Jewels', max: 6 },
  number: { title: 'The Number', icon: '🔢', reward: 'Switches on the fountains', max: 5 },
  timeline: { title: 'The Timeline', icon: '🕰️', reward: 'Floodlights the Palace of Fine Arts', max: 4 },
  whatif: { title: 'What If?', icon: '🔮', reward: 'Lights up the Zone', max: 2 },
  landmark: { title: 'The Landmark', icon: '🏛️', reward: 'Fires up the Scintillator', max: 3 },
};
const POINTS = { word: [100, 90, 80, 65, 50, 35], number: [100, 85, 70, 55, 40], timeline: [100, 75, 50, 25], whatif: [100, 50], landmark: [100, 65, 35] };
export const HINT_COST = 20;
export const MAX_SCORE = 500;

const VALID = new Set();
for (let i = 0; i < WORDS5.length; i += 5) VALID.add(WORDS5.slice(i, i + 5).toUpperCase());
for (const w of WORDS) VALID.add(w.word);
export const isValidWord = (w) => VALID.has(w.toUpperCase());

export function sliderStep(num) {
  const r = num.max - num.min;
  return r <= 2000 ? 1 : r <= 20000 ? 50 : 500;
}

export function newGame(p) {
  return {
    n: p.n, stage: 0, v: 2,
    word: { guesses: [], done: false, solved: false, hint: false, reveal: null },
    number: { guesses: [], lo: p.number.min, hi: p.number.max, done: false, solved: false, hint: false },
    timeline: { order: [0, 1, 2, 3], attempts: [], locked: [], done: false, solved: false, hint: false },
    whatif: { guesses: [], done: false, solved: false, hint: false, eliminated: [] },
    landmark: { guesses: [], done: false, solved: false, hint: false, eliminated: [] },
  };
}
// Bring games saved by older versions up to date.
export function migrateGame(g, p) {
  const fresh = newGame(p);
  for (const k of STAGES) if (!g[k]) g[k] = fresh[k];
  // older 4-stage games: the landmark stage was index 3
  if (g.v !== 2) { if (!g.whatif.done) g.stage = Math.min(g.stage, 3); g.v = 2; }
  return g;
}

// ---- What If? ----
export function whatifGuess(g, p, i) {
  const s = g.whatif; if (s.done) return { error: 'Stage complete' };
  if (s.guesses.includes(i) || s.eliminated.includes(i)) return { error: 'Already ruled out' };
  s.guesses.push(i);
  const win = i === p.whatif.answer;
  if (win || s.guesses.length >= STAGE_INFO.whatif.max) { s.done = true; s.solved = win; }
  return { win, done: s.done };
}

// ---- Word ----
export function evalWord(guess, answer) {
  const res = Array(5).fill('b'), counts = {};
  for (let i = 0; i < 5; i++) { if (guess[i] === answer[i]) res[i] = 'g'; else counts[answer[i]] = (counts[answer[i]] || 0) + 1; }
  for (let i = 0; i < 5; i++) if (res[i] !== 'g' && counts[guess[i]]) { res[i] = 'y'; counts[guess[i]]--; }
  return res;
}
export function wordGuess(g, p, raw) {
  const s = g.word; if (s.done) return { error: 'Stage complete' };
  const guess = raw.toUpperCase();
  if (guess.length !== 5) return { error: 'Five letters, please' };
  if (!isValidWord(guess)) return { error: 'Not in the word list' };
  const res = evalWord(guess, p.word.word);
  s.guesses.push(guess);
  const win = res.every(r => r === 'g');
  if (win || s.guesses.length >= STAGE_INFO.word.max) { s.done = true; s.solved = win; }
  return { res, win, done: s.done };
}
const RANK = { b: 1, y: 2, g: 3 };
export function letterStates(g, p) {
  const st = {};
  for (const guess of g.word.guesses) {
    const r = evalWord(guess, p.word.word);
    [...guess].forEach((ch, i) => {
      const v = r[i], cur = st[ch];
      if (!cur || RANK[v] > RANK[cur]) st[ch] = v;
    });
  }
  return st;
}

// ---- Number ----
export function heat(p, v) {
  const pct = Math.abs(v - p.number.answer) / (p.number.max - p.number.min);
  if (pct <= 0.03) return { label: 'Scorching', cls: 'h5' };
  if (pct <= 0.08) return { label: 'Hot', cls: 'h4' };
  if (pct <= 0.18) return { label: 'Warm', cls: 'h3' };
  if (pct <= 0.35) return { label: 'Cool', cls: 'h2' };
  return { label: 'Cold', cls: 'h1' };
}
export function numberGuess(g, p, v) {
  const s = g.number; if (s.done) return { error: 'Stage complete' };
  const num = p.number;
  v = Math.round(Number(v));
  if (!Number.isFinite(v)) return { error: 'Enter a number' };
  const hit = Math.abs(v - num.answer) <= num.tol;
  const dir = hit ? 'hit' : v < num.answer ? 'up' : 'down';
  s.guesses.push({ v, dir });
  if (dir === 'up') s.lo = Math.max(s.lo, v); else if (dir === 'down') s.hi = Math.min(s.hi, v);
  if (hit || s.guesses.length >= STAGE_INFO.number.max) { s.done = true; s.solved = hit; }
  return { v, dir, hit, heat: heat(p, v), done: s.done };
}

// ---- Timeline ----
export function correctOrder(p) {
  return [0, 1, 2, 3].sort((a, b) => p.timeline[a].d.localeCompare(p.timeline[b].d));
}
export function timelineSubmit(g, p) {
  const s = g.timeline; if (s.done) return { error: 'Stage complete' };
  const right = correctOrder(p);
  const marks = s.order.map((ev, i) => ev === right[i]);
  s.attempts.push({ order: s.order.slice(), marks });
  const win = marks.every(Boolean);
  if (win || s.attempts.length >= STAGE_INFO.timeline.max) { s.done = true; s.solved = win; if (!win) s.order = right.slice(); }
  return { marks, win, done: s.done };
}
export function timelineMove(g, from, to) {
  const s = g.timeline;
  if (s.done || to < 0 || to > 3 || s.locked.includes(from) || s.locked.includes(to)) return false;
  [s.order[from], s.order[to]] = [s.order[to], s.order[from]];
  return true;
}

// ---- Landmark ----
export function landmarkGuess(g, p, id) {
  const s = g.landmark; if (s.done) return { error: 'Stage complete' };
  if (s.guesses.includes(id) || s.eliminated.includes(id)) return { error: 'Already ruled out' };
  s.guesses.push(id);
  const win = id === p.landmark.id;
  if (win || s.guesses.length >= STAGE_INFO.landmark.max) { s.done = true; s.solved = win; }
  return { win, done: s.done };
}
export const cluesShown = (g) => Math.min(3, g.landmark.guesses.length + 1 + (g.landmark.done ? 3 : 0));

// ---- Hints ----
export function useHint(g, p, stage) {
  const s = g[stage]; if (s.done || s.hint) return null;
  const rnd = mulberry32(p.n * 31 + stage.length);
  s.hint = true;
  if (stage === 'word') {
    // reveal a letter position not yet found
    const found = new Set();
    for (const guess of s.guesses) evalWord(guess, p.word.word).forEach((r, i) => r === 'g' && found.add(i));
    const cands = [0, 1, 2, 3, 4].filter(i => !found.has(i));
    s.reveal = cands.length ? cands[Math.floor(rnd() * cands.length)] : 0;
    return `Letter ${s.reveal + 1} is “${p.word.word[s.reveal]}”.`;
  }
  if (stage === 'number') {
    const num = p.number, w = (num.max - num.min) * 0.2;
    let lo = Math.max(num.min, num.answer - w * (0.2 + rnd() * 0.6));
    lo = Math.round(lo); const hi = Math.min(num.max, Math.round(lo + w));
    s.lo = Math.max(s.lo, lo); s.hi = Math.min(s.hi, hi);
    return `It’s between ${fmt(s.lo)} and ${fmt(s.hi)}.`;
  }
  if (stage === 'timeline') {
    const right = correctOrder(p);
    const slot = [0, 1, 2, 3].find(i => s.order[i] !== right[i] && !s.locked.includes(i)) ?? 0;
    const from = s.order.indexOf(right[slot]);
    [s.order[from], s.order[slot]] = [s.order[slot], s.order[from]];
    s.locked.push(slot);
    return `Locked in: “${p.timeline[right[slot]].text}” is #${slot + 1}.`;
  }
  if (stage === 'whatif') {
    const wrong = [0, 1, 2, 3].filter(i => i !== p.whatif.answer && !s.guesses.includes(i));
    while (s.eliminated.length < 2 && wrong.length) s.eliminated.push(wrong.splice(Math.floor(rnd() * wrong.length), 1)[0]);
    return `Ruled out: ${s.eliminated.map(i => p.whatif.options[i]).join(' and ')}.`;
  }
  if (stage === 'landmark') {
    const wrong = LANDMARK_ORDER.filter(id => id !== p.landmark.id && !s.guesses.includes(id));
    const out = [];
    while (out.length < 4 && wrong.length) out.push(wrong.splice(Math.floor(rnd() * wrong.length), 1)[0]);
    s.eliminated = out;
    return `Ruled out: ${out.map(id => LANDMARKS[id].name).join(', ')}.`;
  }
}

// ---- Scoring & sharing ----
export function stageScore(g, stage) {
  const s = g[stage]; if (!s.done || !s.solved) return 0;
  const used = stage === 'word' ? s.guesses.length : stage === 'number' ? s.guesses.length : stage === 'timeline' ? s.attempts.length : s.guesses.length;
  const pts = POINTS[stage][used - 1] ?? 0;
  return Math.max(10, pts - (s.hint ? HINT_COST : 0));
}
export const totalScore = (g) => STAGES.reduce((t, s) => t + stageScore(g, s), 0);
export const jewelsLit = (g) => STAGES.filter(s => g[s].solved).length;
export const isFinished = (g) => STAGES.every(s => g[s].done);

export function fmt(v) { return Number(v).toLocaleString('en-US'); }

export function shareText(g, p, streak, url) {
  const lines = [];
  const gems = STAGES.map(s => (g[s].solved ? '💎' : '▫️')).join('');
  lines.push(`Jewel City #${p.n} ${gems} ${totalScore(g)}/${MAX_SCORE}`);
  const w = g.word;
  lines.push(`🔤 ${w.solved ? w.guesses.length : 'X'}/6${w.hint ? ' 💡' : ''}`);
  const E = { g: '🟩', y: '🟨', b: '⬛' };
  for (const guess of w.guesses) lines.push(evalWord(guess, p.word.word).map(r => E[r]).join(''));
  const n = g.number;
  lines.push(`🔢 ${n.guesses.map(x => (x.dir === 'hit' ? '🎯' : x.dir === 'up' ? '⬆️' : '⬇️')).join('')}${n.solved ? '' : '❌'}${n.hint ? ' 💡' : ''}`);
  const t = g.timeline;
  lines.push(`🕰️ ${t.attempts.map(a => a.marks.map(m => (m ? '🟩' : '🟨')).join('')).join(' ')}${t.hint ? ' 💡' : ''}`);
  const wi = g.whatif;
  lines.push(`🔮 ${wi.guesses.map(i => (i === p.whatif.answer ? '🎯' : '❌')).join('')}${wi.hint ? ' 💡' : ''}`);
  const l = g.landmark;
  lines.push(`🏛️ ${l.guesses.map(id => (id === p.landmark.id ? '🎯' : '❌')).join('')}${l.hint ? ' 💡' : ''}`);
  if (streak > 1) lines.push(`🔥 ${streak}-day streak`);
  if (url) lines.push(url);
  return lines.join('\n');
}
