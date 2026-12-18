// Deterministic daily puzzle generation. Everyone gets the same puzzle on the same calendar day.
import { WORDS, NUMBERS, EVENTS, LANDMARKS, LANDMARK_ORDER, WHATIFS } from './content.js';

export const EPOCH = { y: 2026, m: 11, d: 1 }; // Puzzle #1 = Nov 1, 2026

function utcDay(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }

export function todayNumber(now = new Date()) {
  // Use the player's local calendar date, like Wordle.
  return utcDay(now.getFullYear(), now.getMonth() + 1, now.getDate()) - utcDay(EPOCH.y, EPOCH.m, EPOCH.d) + 1;
}

export function dateForNumber(n) {
  const ms = (utcDay(EPOCH.y, EPOCH.m, EPOCH.d) + n - 1) * 86400000;
  const dt = new Date(ms);
  return dt.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Pick from a pool without repeats until the whole pool is used (a new shuffle each cycle).
function cyclePick(pool, n, salt) {
  const len = pool.length;
  const idx = n - 1;
  const cycle = Math.floor(idx / len);
  const order = shuffled([...pool.keys()], mulberry32(cycle * 7919 + salt));
  return pool[order[((idx % len) + len) % len]];
}

export function puzzleFor(n) {
  const word = cyclePick(WORDS, n, 101);
  const number = cyclePick(NUMBERS, n, 202);
  const landmarkId = cyclePick(LANDMARK_ORDER, n, 303);
  const wi = cyclePick(WHATIFS, n, 505);
  const optOrder = shuffled([0, 1, 2, 3], mulberry32(n * 2654435761 + 606));
  const whatif = { ...wi, options: optOrder.map(i => wi.options[i]), answer: optOrder.indexOf(wi.answer) };
  const rng = mulberry32(n * 1013904223 + 404);
  // Four distinct events, never two from the same day; shuffled so the starting order is never solved.
  let events;
  for (let tries = 0; tries < 20; tries++) {
    events = shuffled(EVENTS, rng).slice(0, 4);
    const sorted = events.slice().sort((a, b) => a.d.localeCompare(b.d));
    if (events.some((e, i) => e !== sorted[i])) break;
  }
  return {
    n,
    date: dateForNumber(n),
    word,
    number,
    timeline: events,
    whatif,
    landmark: { id: landmarkId, ...LANDMARKS[landmarkId] },
  };
}
