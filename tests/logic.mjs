// Unit checks for puzzle generation and scoring. Run: node tests/logic.mjs
import { puzzleFor, todayNumber, dateForNumber } from '../js/puzzle/daily.js';
import * as G from '../js/puzzle/game.js';
import { WORDS, NUMBERS, EVENTS } from '../js/puzzle/content.js';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✘', m); } };
ok(todayNumber(new Date(2026, 10, 1)) === 1 && dateForNumber(1) === 'Nov 1, 2026', 'epoch');
ok(JSON.stringify(puzzleFor(50)) === JSON.stringify(puzzleFor(50)), 'deterministic');
for (const w of WORDS) ok(w.word.length === 5 && G.isValidWord(w.word), `word ${w.word}`);
for (const n of NUMBERS) ok(n.answer >= n.min && n.answer <= n.max, `number ${n.q}`);
ok(new Set(EVENTS.map(e => e.d)).size === EVENTS.length, 'distinct event dates');
const seen = new Set();
for (let n = 1; n <= WORDS.length; n++) seen.add(puzzleFor(n).word.word);
ok(seen.size === WORDS.length, 'no repeated word within a cycle');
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
