// Deterministic daily puzzle generation. Everyone gets the same puzzle on the same calendar day.
import { WORDS, NUMBERS, EVENTS, LANDMARKS, LANDMARK_ORDER, WHATIFS, LEGACY } from './content.js';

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

// ---------- launch schedule (puzzles #1 to #LEGACY.last) ----------
// Kept exactly as it shipped, over the launch-size pools, so saved games and shared results stay valid.
function legacyPick(n) {
  const words = WORDS.slice(0, LEGACY.words), numbers = NUMBERS.slice(0, LEGACY.numbers), whatifs = WHATIFS.slice(0, LEGACY.whatifs);
  const events = EVENTS.slice(0, LEGACY.events);
  return {
    word: cyclePick(words, n, 101), number: cyclePick(numbers, n, 202), landmarkId: cyclePick(LANDMARK_ORDER, n, 303),
    wi: cyclePick(whatifs, n, 505), clueSet: 0, eventPool: events, eventSalt: 404,
  };
}

// ---------- season schedule (from #LEGACY.last + 1) ----------
// Each pool is dealt from a shuffled deck, so nothing repeats until the whole pool has been used.
// Within a day no two stages may point at the same place: a card that clashes is held back for a
// later day instead of being skipped. The first deal puts content not yet seen at launch first.
const FIRST = LEGACY.last + 1;
const schedule = [];
const decks = {};
function deck(name, pool, salt, fresh, more = false) {
  if (!decks[name]) decks[name] = { pool, salt, cycle: 0, cards: [], history: [] };
  const d = decks[name];
  if (!d.cards.length || more) {
    const r = mulberry32(d.cycle * 7919 + salt);
    if (d.cycle === 0 && fresh) {
      const isFresh = (i) => i >= fresh;
      d.cards = [...shuffled([...pool.keys()].filter(isFresh), r), ...shuffled([...pool.keys()].filter(i => !isFresh(i)), r)];
    } else {
      // keep the last third of the previous deal at the back, so a card can't come straight back
      const recent = new Set(d.history.slice(-Math.ceil(pool.length / 3)));
      const order = shuffled([...pool.keys()], r);
      const next = [...order.filter(i => !recent.has(i)), ...order.filter(i => recent.has(i))];
      d.cards = more ? [...d.cards, ...next.filter(i => !d.cards.includes(i))] : next;
    }
    d.cycle++;
  }
  return d;
}
function deal(name, pool, salt, fresh, used, place) {
  const d = deck(name, pool, salt, fresh);
  const ok = (i) => { const p = place(pool[i]); return !p || !used.has(p); };
  let k = d.cards.findIndex(ok);
  if (k < 0) { deck(name, pool, salt, fresh, true); k = d.cards.findIndex(ok); } // end of a deal: look into the next one
  if (k < 0) k = 0;
  const [i] = d.cards.splice(k, 1);
  d.history.push(i);
  const p = place(pool[i]); if (p) used.add(p);
  return pool[i];
}
function seasonPick(n) {
  while (FIRST + schedule.length <= n) {
    const day = FIRST + schedule.length;
    const used = new Set();
    // the landmark answer first, then the stages whose facts would give it away
    const landmarkId = deal('landmark', LANDMARK_ORDER, 313, 0, used, id => id);
    const wi = deal('whatif', WHATIFS, 515, LEGACY.whatifs, used, w => w.focus);
    const number = deal('number', NUMBERS, 212, LEGACY.numbers, used, x => x.focus);
    const word = deal('word', WORDS, 111, LEGACY.words, used, x => x.focus);
    // the two clue sets alternate each time a landmark comes round
    const clueSet = decks.landmark.cycle % 2;
    schedule.push({ word, number, landmarkId, wi, clueSet, eventPool: EVENTS, eventSalt: 414 + day });
  }
  return schedule[n - FIRST];
}

export function puzzleFor(n) {
  const pick = n <= LEGACY.last ? legacyPick(n) : seasonPick(n);
  const { word, number, landmarkId, wi } = pick;
  const optOrder = shuffled([0, 1, 2, 3], mulberry32(n * 2654435761 + 606));
  const whatif = { ...wi, options: optOrder.map(i => wi.options[i]), answer: optOrder.indexOf(wi.answer) };
  const rng = mulberry32(n * 1013904223 + pick.eventSalt);
  // Four distinct events, shuffled so the starting order is never already solved.
  let events;
  for (let tries = 0; tries < 20; tries++) {
    events = shuffled(pick.eventPool, rng).slice(0, 4);
    const sorted = events.slice().sort((a, b) => a.d.localeCompare(b.d));
    if (events.some((e, i) => e !== sorted[i])) break;
  }
  const L = LANDMARKS[landmarkId];
  return {
    n,
    date: dateForNumber(n),
    word,
    number,
    timeline: events,
    whatif,
    landmark: { id: landmarkId, ...L, clues: pick.clueSet ? L.clues2 : L.clues },
  };
}
