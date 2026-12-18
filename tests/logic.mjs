// Unit checks for puzzle generation and scoring. Run: node tests/logic.mjs
import { puzzleFor, todayNumber, dateForNumber } from '../js/puzzle/daily.js';
import * as G from '../js/puzzle/game.js';
import { WORDS, NUMBERS, EVENTS, WHATIFS, LANDMARKS, LANDMARK_ORDER, SPOTS, LEGACY } from '../js/puzzle/content.js';
const LAUNCH_HASH = -610568678; // fingerprint of the launch puzzles #1–#48 as they shipped
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✘', m); } };
ok(todayNumber(new Date(2026, 10, 1)) === 1 && dateForNumber(1) === 'Nov 1, 2026', 'epoch');
ok(JSON.stringify(puzzleFor(50)) === JSON.stringify(puzzleFor(50)), 'deterministic');
for (const w of WORDS) ok(w.word.length === 5 && G.isValidWord(w.word), `word ${w.word}`);
for (const n of NUMBERS) ok(n.answer >= n.min && n.answer <= n.max, `number ${n.q}`);
ok(new Set(EVENTS.map(e => e.d)).size === EVENTS.length, 'distinct event dates');
// launch schedule: the first cycle of the launch pool has no repeats, and the launch days never change
const seen = new Set();
for (let n = 1; n <= LEGACY.words; n++) seen.add(puzzleFor(n).word.word);
ok(seen.size === LEGACY.words, 'no repeated word within a launch cycle');
const launch = Array.from({ length: LEGACY.last }, (_, i) => { const q = puzzleFor(i + 1); return [q.word.word, q.number.answer, q.landmark.id, q.whatif.q.length].join(); }).join('|');
let h = 0; for (const c of launch) h = (h * 31 + c.charCodeAt(0)) | 0;
ok(h === LAUNCH_HASH, `launch puzzles #1–#${LEGACY.last} unchanged (hash ${h})`);
// season schedule: no clashing places within a day, and nothing comes back too soon
const places = new Set([...LANDMARK_ORDER, ...Object.keys(SPOTS)]);
for (const x of [...WORDS, ...NUMBERS, ...WHATIFS]) ok(x.focus === null || places.has(x.focus), `focus ${x.focus}`);
for (const id of LANDMARK_ORDER) ok(LANDMARKS[id].clues.length === 3 && LANDMARKS[id].clues2.length === 3, `clue sets ${id}`);
const lastSeen = {};
for (let n = LEGACY.last + 1; n <= LEGACY.last + 1000; n++) {
  const q = puzzleFor(n);
  const f = [q.word.focus, q.number.focus, q.whatif.focus, q.landmark.id].filter(Boolean);
  ok(new Set(f).size === f.length, `day ${n}: two stages about the same place (${f})`);
  for (const [k, key, gap] of [['w', q.word.word, 20], ['n', q.number.q, 14], ['wi', q.whatif.q, 10]]) {
    ok(!(lastSeen[k + key] && n - lastSeen[k + key] < gap), `day ${n}: ${key} repeats too soon`);
    lastSeen[k + key] = n;
  }
}
for (let n = 1; n <= 400; n++) { const p = puzzleFor(n); ok(p.timeline.length === 4 && new Set(p.timeline).size === 4, `timeline ${n}`); }
ok(G.evalWord('LLAMA', 'HELLO').join('') === 'yybbb', 'duplicate-letter scoring');
const p = puzzleFor(7), g = G.newGame(p);
G.wordGuess(g, p, p.word.word); G.numberGuess(g, p, p.number.answer);
g.timeline.order = G.correctOrder(p); G.timelineSubmit(g, p); G.whatifGuess(g, p, p.whatif.answer); G.landmarkGuess(g, p, p.landmark.id);
ok(G.totalScore(g) === 500 && G.isFinished(g), 'perfect game = 500');
for (let n = 1; n <= 60; n++) { const q = puzzleFor(n).whatif; ok(q.options.length === 4 && q.answer >= 0, 'whatif ' + n); }
const old = { n: 1, stage: 4, word: {done:true}, number:{done:true}, timeline:{done:true}, landmark:{guesses:[],done:false,eliminated:[]} };
ok(G.migrateGame(old, puzzleFor(1)).stage === 3 && old.whatif, 'migrates 4-stage saves');
console.log(fail ? `${fail} failed` : 'logic: all checks passed'); process.exit(fail ? 1 : 0);
