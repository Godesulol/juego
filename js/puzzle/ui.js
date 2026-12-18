// Puzzle panel, modals and result screen.
import * as G from './game.js';
import { LANDMARKS, LANDMARK_ORDER } from './content.js';

const $ = (s, el = document) => el.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
};

export function toast(msg, ms = 1800) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- modal ----------
export function openModal(content, { onClose } = {}) {
  const m = $('#modal'), body = $('.modal-body', m);
  body.innerHTML = ''; body.append(content);
  m.classList.remove('hidden');
  const close = () => { m.classList.add('hidden'); m.onclick = null; onClose && onClose(); };
  $('.close', m).onclick = close;
  m.onclick = (e) => { if (e.target === m) close(); };
  m._close = close;
  return close;
}
export const closeModal = () => $('#modal')._close?.();
export const modalOpen = () => !$('#modal').classList.contains('hidden');

export function howToPlay(onStart) {
  const el = h('div', {},
    h('h2', {}, 'How to play'),
    h('p', {}, 'It’s 1915, and San Francisco’s great world’s fair is going dark. Solve today’s five puzzles to relight the Jewel City. Each one teaches you something true about the fair.'),
    h('div', { class: 'howto' },
      h('div', {}, h('b', {}, '🔤 The Word'), 'Guess the 5-letter word in 6 tries. 🟩 right spot, 🟨 wrong spot. A clue from 1915 appears after your 2nd guess.'),
      h('div', {}, h('b', {}, '🔢 The Number'), 'Slide to guess a historical number in 5 tries. Arrows say higher or lower. The heat label says how close you are.'),
      h('div', {}, h('b', {}, '🕰️ The Timeline'), 'Put four events in order, oldest first. You get 4 tries, and green cards are in the right place.'),
      h('div', {}, h('b', {}, '🔮 What If?'), 'History almost went another way. Pick what really happened (2 tries), then imagine the alternate timeline.'),
      h('div', {}, h('b', {}, '🏛️ The Landmark'), 'Read the clues and pick the place, from the list or by tapping it in the 3D fair. You get 3 tries.'),
    ),
    h('p', {}, '💡 Each stage has one hint, which costs 20 points. The best possible score is 500. A new puzzle comes out every day at midnight, and it’s the same for everyone.'),
    h('p', { class: 'muted' }, 'Explore anytime: drag to look, use WASD or the arrow keys to move (Space and Q to go up and down), or use the joystick on a phone. Tap a landmark to learn about it.'),
    h('div', { class: 'row end' }, h('span', {}), h('button', { class: 'btn primary', onclick: () => closeModal() }, onStart ? 'Start today’s puzzle' : 'Got it')),
  );
  openModal(el, { onClose: onStart });
}

export function statsView(store, today, highlight) {
  const s = store.stats(today);
  const max = Math.max(1, ...s.dist);
  return h('div', {},
    h('h3', {}, 'Statistics'),
    h('div', { class: 'statrow' },
      ...[[s.played, 'Played'], [s.avg, 'Avg score'], [s.current, 'Streak'], [s.max, 'Best streak']].map(([v, k]) => h('div', {}, h('div', { class: 'v' }, String(v)), h('div', { class: 'k' }, k)))),
    h('div', { class: 'muted' }, 'Lights relit per puzzle'),
    h('div', { class: 'dist' }, ...[5, 4, 3, 2, 1, 0].map(j => h('div', { class: 'bar' },
      h('span', {}, '💎'.repeat(j) || '—'),
      h('span', { class: 'fill' + (highlight === j ? ' today' : ''), style: `width:${8 + (s.dist[j] / max) * 72}%` }, String(s.dist[j]))))),
  );
}

// ---------- the puzzle panel ----------
export function createPuzzleUI({ puzzle, game, save, audio, hooks }) {
  const panel = $('#panel'), stageEl = $('#stage'), gemsEl = $('#gems');
  let view = Math.min(game.stage, 4), lastView = -1;
  let typed = '';
  let busy = false, pendingEnter = false;

  const current = () => G.STAGES[Math.min(game.stage, 4)];

  function renderGems() {
    gemsEl.innerHTML = '';
    G.STAGES.forEach((s, i) => {
      const st = game[s];
      const b = h('button', {
        class: [st.done ? (st.solved ? 'solved' : 'failed') : '', i === view ? 'active' : ''].join(' '),
        disabled: i > game.stage, title: G.STAGE_INFO[s].title,
        onclick: () => { view = i; render(); },
      }, h('span', { class: 'g' }, '💎'), G.STAGE_INFO[s].title.replace('The ', ''));
      gemsEl.append(b);
    });
    $('#peek-text').textContent = G.isFinished(game)
      ? `Puzzle #${puzzle.n} complete · ${G.totalScore(game)}/${G.MAX_SCORE} · tap for results`
      : `Puzzle #${puzzle.n} · ${G.STAGE_INFO[current()].icon} ${G.STAGE_INFO[current()].title} (${game.stage + 1}/5)`;
  }

  function header(stage) {
    const info = G.STAGE_INFO[stage];
    return [h('h2', {}, `${info.icon} ${info.title}`), h('div', { class: 'reward' }, `💎 ${info.reward}`)];
  }
  function hintButton(stage, label) {
    const st = game[stage];
    if (st.done || st.hint) return null;
    return h('button', { class: 'btn small', onclick: () => {
      const msg = G.useHint(game, puzzle, stage);
      if (msg) { toast('💡 ' + msg, 2600); save(); render(); }
    } }, `💡 ${label} (−${G.HINT_COST})`);
  }
  function doneBlock(stage, factText, focus) {
    const st = game[stage];
    const pts = G.stageScore(game, stage);
    const next = game.stage < 5 && G.STAGES.indexOf(stage) === game.stage - 1;
    return h('div', {},
      h('div', { class: 'fact' }, h('b', {}, st.solved ? `Solved! +${pts} points` : 'Not this time'), h('br'), factText),
      h('div', { class: 'row end' },
        focus ? h('button', { class: 'btn small', onclick: () => hooks.focus(focus) }, '📍 Show me') : null,
        G.isFinished(game)
          ? h('button', { class: 'btn primary', onclick: () => hooks.showResult() }, 'See results ✨')
          : next ? h('button', { class: 'btn primary', onclick: () => { view = game.stage; render(); hooks.stageStart(G.STAGES[game.stage]); } }, 'Next stage →') : null,
      ));
  }

  function finishStage(stage) {
    // called once a stage becomes done
    game.stage = Math.max(game.stage, G.STAGES.indexOf(stage) + 1);
    save();
    hooks.stageDone(stage, game[stage].solved);
    if (G.isFinished(game)) hooks.finished();
  }

  // ----- Word -----
  function renderWord() {
    const st = game.word, ans = puzzle.word.word;
    const grid = h('div', { class: 'grid' });
    for (let r = 0; r < 6; r++) {
      const row = h('div', { class: 'r' });
      const guess = st.guesses[r];
      const res = guess ? G.evalWord(guess, ans) : null;
      for (let c = 0; c < 5; c++) {
        let ch = '', cls = 'tile';
        if (guess) { ch = guess[c]; cls += ' ' + res[c]; }
        else if (r === st.guesses.length && !st.done) {
          ch = typed[c] || ''; if (ch) cls += ' filled';
          else if (st.reveal === c) { ch = ans[c]; cls += ' hinted'; }
        }
        row.append(h('div', { class: cls }, ch));
      }
      grid.append(row);
    }
    const clue = st.guesses.length >= 2 || st.done || st.hint
      ? h('div', { class: 'clue' }, '📜 ', puzzle.word.clue)
      : h('div', { class: 'clue locked' }, `📜 A clue from 1915 appears after ${2 - st.guesses.length} more guess${st.guesses.length === 1 ? '' : 'es'}…`);
    const kids = [...header('word'), h('div', { class: 'prompt optional' }, 'Today’s word is about the fair.'), clue, grid];
    if (!st.done) {
      const ls = G.letterStates(game, puzzle);
      const kb = h('div', { class: 'kb' });
      for (const [i, row] of ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].entries()) {
        const kr = h('div', { class: 'kr' });
        if (i === 2) kr.append(h('button', { class: 'wide', onclick: () => wordKey('Enter') }, 'ENTER'));
        for (const ch of row) kr.append(h('button', { class: ls[ch] || '', onclick: () => wordKey(ch) }, ch));
        if (i === 2) kr.append(h('button', { class: 'wide', onclick: () => wordKey('Backspace'), 'aria-label': 'Delete' }, '⌫'));
        kb.append(kr);
      }
      // status and hint ride on top of the keyboard, so the phone's sticky keyboard never covers them
      kb.prepend(h('div', { class: 'row end wordstatus' }, h('span', { class: 'muted' }, `${6 - st.guesses.length} guesses left`), hintButton('word', 'Reveal a letter')));
      kids.push(kb);
    } else {
      kids.push(h('div', { class: 'prompt' }, 'The word was ', h('b', {}, ans), '.'), doneBlock('word', puzzle.word.fact, puzzle.word.focus));
    }
    stageEl.replaceChildren(...kids);
    keepActiveRowVisible(grid);
  }
  // On phones the sheet is shorter than the whole board: scroll so the row being typed sits just above the keyboard.
  function keepActiveRowVisible(grid) {
    if (innerWidth >= 760 || game.word.done) return;
    requestAnimationFrame(() => {
      const scroller = panel.querySelector('.panel-inner'), kb = stageEl.querySelector('.kb');
      const row = grid.children[Math.min(game.word.guesses.length, 5)];
      if (!scroller || !kb || !row) return;
      const over = row.getBoundingClientRect().bottom - kb.getBoundingClientRect().top + 6;
      if (over > 0) scroller.scrollTop += over;
    });
  }
  function wordKey(k) {
    const st = game.word; if (st.done) return;
    if (busy) { // keep typing during the flip animation; submit once it ends
      if (k === 'Enter') pendingEnter = true;
      else if (k === 'Backspace') typed = typed.slice(0, -1);
      else if (/^[A-Z]$/i.test(k) && typed.length < 5) typed += k.toUpperCase();
      return;
    }
    if (k === 'Enter') {
      if (typed.length < 5) { shakeRow(); toast('Five letters, please'); return; }
      const r = G.wordGuess(game, puzzle, typed);
      if (r.error) { shakeRow(); toast(r.error); audio.bad(); return; }
      typed = ''; save();
      busy = true; render();
      const row = stageEl.querySelectorAll('.grid .r')[st.guesses.length - 1];
      row?.querySelectorAll('.tile').forEach((t, i) => { t.style.animationDelay = `${i * 0.12}s`; t.classList.add('flip'); });
      setTimeout(() => {
        busy = false;
        if (r.win) { audio.solve(); toast(['Magnificent!', 'Splendid!', 'Bravo!', 'Very good!', 'Nicely done', 'Phew!'][st.guesses.length - 1]); }
        else if (r.done) { audio.fail(); toast(`The word was ${puzzle.word.word}`); }
        else { audio.good(); if (st.guesses.length === 2) toast('📜 A clue from 1915 has appeared'); }
        if (r.done) finishStage('word');
        render();
        if (pendingEnter && !st.done) { pendingEnter = false; wordKey('Enter'); } else pendingEnter = false;
      }, 750);
      return;
    }
    if (k === 'Backspace') { typed = typed.slice(0, -1); }
    else if (/^[A-Z]$/i.test(k) && typed.length < 5) { typed += k.toUpperCase(); audio.key(); }
    renderWord();
  }
  function shakeRow() {
    const row = stageEl.querySelectorAll('.grid .r')[game.word.guesses.length];
    if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
  }

  // ----- Number -----
  let numVal = null;
  function renderNumber() {
    const st = game.number, num = puzzle.number;
    const step = G.sliderStep(num);
    if (numVal == null || numVal < st.lo || numVal > st.hi) numVal = Math.round(((st.lo + st.hi) / 2) / step) * step;
    const kids = [...header('number'), h('div', { class: 'prompt' }, num.q)];
    if (!st.done) {
      const input = h('input', { type: 'text', inputmode: 'numeric', value: G.fmt(numVal), 'aria-label': 'Your guess' });
      const range = h('input', { type: 'range', min: num.min, max: num.max, step, value: numVal, 'aria-label': 'Guess slider' });
      const setVal = (v, fromInput) => {
        numVal = Math.max(num.min, Math.min(num.max, Math.round(v)));
        range.value = numVal; if (!fromInput) input.value = G.fmt(numVal);
      };
      range.oninput = () => setVal(+range.value);
      input.oninput = () => { const v = +input.value.replace(/[^0-9.-]/g, ''); if (Number.isFinite(v)) setVal(v, true); };
      input.onblur = () => (input.value = G.fmt(numVal));
      input.onkeydown = (e) => { if (e.key === 'Enter') submit(); };
      const big = step * (num.max - num.min > 1000 ? 20 : 10);
      const submit = () => {
        const r = G.numberGuess(game, puzzle, numVal);
        if (r.error) return toast(r.error);
        save();
        if (r.hit) { audio.solve(); toast('🎯 Spot on!'); }
        else if (r.done) { audio.fail(); toast(`It was ${G.fmt(num.answer)}`); }
        else { audio.bad(); toast(`${r.dir === 'up' ? '⬆️ Higher' : '⬇️ Lower'} · ${r.heat.label}`); }
        if (r.done) finishStage('number');
        render();
      };
      kids.push(h('div', { class: 'numbox' },
        h('div', { class: 'bigval' }, input, num.unit ? h('div', { class: 'unit' }, num.unit) : null),
        range,
        h('div', { class: 'range-labels' }, h('span', {}, G.fmt(num.min)), h('span', { class: 'muted' }, `Known range: ${G.fmt(st.lo)} to ${G.fmt(st.hi)}`), h('span', {}, G.fmt(num.max))),
        h('div', { class: 'steppers' }, ...[[-big, `−${G.fmt(big)}`], [-step, `−${G.fmt(step)}`], [step, `+${G.fmt(step)}`], [big, `+${G.fmt(big)}`]].map(([d, l]) => h('button', { onclick: () => setVal(numVal + d) }, l))),
        h('div', { class: 'row', style: 'justify-content:center;margin-top:6px' }, h('button', { class: 'btn primary', onclick: submit }, 'Guess'))));
      kids.push(h('div', { class: 'row end' }, h('span', { class: 'muted' }, `${5 - st.guesses.length} guesses left · within ±${G.fmt(num.tol)} counts`), hintButton('number', 'Narrow it down')));
    } else {
      kids.push(h('div', { class: 'prompt' }, 'Answer: ', h('b', {}, `${G.fmt(num.answer)} ${num.unit}`)));
    }
    if (st.guesses.length) {
      kids.push(h('ul', { class: 'guesslist' }, ...st.guesses.map(g => {
        const ht = G.heat(puzzle, g.v);
        return h('li', {}, h('span', {}, `${G.fmt(g.v)} ${num.unit}`),
          h('span', {}, g.dir === 'hit' ? h('span', { class: 'heat hit' }, '🎯 Correct') : h('span', {}, h('span', { class: `heat ${ht.cls}` }, ht.label), ' ', g.dir === 'up' ? '⬆️' : '⬇️')));
      })));
    }
    if (st.done) kids.push(doneBlock('number', num.fact, num.focus));
    stageEl.replaceChildren(...kids);
  }

  // ----- Timeline -----
  let selected = null;
  function renderTimeline() {
    const st = game.timeline;
    const last = st.attempts[st.attempts.length - 1];
    const cards = h('div', { class: 'cards' });
    st.order.forEach((ev, i) => {
      const e = puzzle.timeline[ev];
      let cls = 'card';
      if (st.done) cls += ' ok';
      else if (st.locked.includes(i)) cls += ' lock';
      else if (last && last.order[i] === ev) cls += last.marks[i] ? ' ok' : ' no';
      if (selected === i) cls += ' sel';
      const card = h('div', { class: cls, onclick: () => {
        if (st.done || st.locked.includes(i)) return;
        if (selected === null) { selected = i; audio.select(); }
        else { if (selected !== i) { G.timelineMove(game, selected, i); audio.key(); save(); } selected = null; }
        renderTimeline();
      } },
      h('span', { class: 'num' }, String(i + 1)),
      h('span', { class: 'txt' }, e.text, st.done ? h('span', { class: 'when' }, e.when) : null),
      st.done || st.locked.includes(i) ? h('span', {}, st.locked.includes(i) && !st.done ? '🔒' : '') : h('span', { class: 'mv' },
        h('button', { 'aria-label': 'Move up', onclick: (ev2) => { ev2.stopPropagation(); if (G.timelineMove(game, i, i - 1)) { audio.key(); selected = null; save(); renderTimeline(); } } }, '▲'),
        h('button', { 'aria-label': 'Move down', onclick: (ev2) => { ev2.stopPropagation(); if (G.timelineMove(game, i, i + 1)) { audio.key(); selected = null; save(); renderTimeline(); } } }, '▼')));
      cards.append(card);
    });
    const kids = [...header('timeline'), h('div', { class: 'prompt' }, 'Put these events in order, oldest first.'),
      h('div', { class: 'timeline-axis' }, h('span', {}, '⬆ Earliest'), h('span', {}, st.done ? '' : 'Tap two cards to swap them')), cards, h('div', { class: 'timeline-axis' }, h('span', {}, '⬇ Latest'), h('span', {}))];
    if (st.attempts.length) kids.push(h('div', { class: 'attempts' }, ...st.attempts.map(a => h('span', {}, a.marks.map(m => (m ? '🟩' : '🟨')).join('')))));
    if (!st.done) {
      kids.push(h('div', { class: 'row end' },
        h('span', { class: 'muted' }, `${4 - st.attempts.length} tries left`), hintButton('timeline', 'Lock one in'),
        h('button', { class: 'btn primary', onclick: () => {
          const r = G.timelineSubmit(game, puzzle); selected = null; save();
          if (r.win) { audio.solve(); toast('Perfect chronology!'); }
          else if (r.done) { audio.fail(); toast('Here’s the right order'); }
          else { audio.bad(); toast(`${r.marks.filter(Boolean).length} of 4 in the right place`); }
          if (r.done) finishStage('timeline');
          render();
        } }, 'Check order')));
    } else {
      const facts = correctFacts();
      kids.push(doneBlock('timeline', facts, 'finearts'));
    }
    stageEl.replaceChildren(...kids);
  }
  function correctFacts() {
    const right = G.correctOrder(puzzle);
    const first = puzzle.timeline[right[0]], last = puzzle.timeline[right[3]];
    const span = +last.d.slice(0, 4) - +first.d.slice(0, 4);
    return `From “${first.text}” (${first.when}) to “${last.text}” (${last.when})${span > 0 ? `: ${span} years apart` : ', all in the same year'}.`;
  }

  // ----- Landmark -----
  function renderLandmark() {
    const st = game.landmark, lm = puzzle.landmark;
    const shown = G.cluesShown(game);
    const kids = [...header('landmark'), h('div', { class: 'prompt' }, 'Which place at the fair is this?')];
    lm.clues.forEach((c, i) => kids.push(i < shown ? h('div', { class: 'clue' }, `${i + 1}. ${c}`) : h('div', { class: 'clue locked' }, `${i + 1}. A wrong guess reveals the next clue…`)));
    const opts = h('div', { class: 'options' });
    for (const id of LANDMARK_ORDER) {
      let cls = '';
      if (st.guesses.includes(id)) cls = id === lm.id ? 'right' : 'wrong';
      else if (st.done && id === lm.id) cls = 'right';
      else if (st.eliminated.includes(id)) cls = 'out';
      opts.append(h('button', { class: cls, disabled: st.done || !!cls, onclick: () => pickLandmark(id) }, LANDMARKS[id].name));
    }
    kids.push(opts);
    if (!st.done) kids.push(h('div', { class: 'row end' }, h('span', { class: 'muted' }, `${3 - st.guesses.length} tries left · or tap it in the 3D fair`), hintButton('landmark', 'Rule out 4')));
    else kids.push(doneBlock('landmark', lm.fact, lm.id));
    stageEl.replaceChildren(...kids);
  }
  function pickLandmark(id) {
    const st = game.landmark;
    if (st.done || current() !== 'landmark') return false;
    const r = G.landmarkGuess(game, puzzle, id);
    if (r.error) { toast(r.error); return true; }
    save();
    if (r.win) { audio.solve(); toast(`🎯 Yes, the ${LANDMARKS[id].name}!`); }
    else if (r.done) { audio.fail(); toast(`It was the ${puzzle.landmark.name}`); }
    else { audio.bad(); toast(`Not the ${LANDMARKS[id].name}. Here’s another clue.`); }
    hooks.landmarkGuessed(id, r.win);
    if (r.done) finishStage('landmark');
    view = 4; render();
    return true;
  }

  // ----- What If? -----
  function renderWhatif() {
    const st = game.whatif, wi = puzzle.whatif;
    const kids = [...header('whatif'), h('div', { class: 'prompt' }, wi.q)];
    const opts = h('div', { class: 'options one' });
    wi.options.forEach((o, i) => {
      let cls = '';
      if (st.guesses.includes(i)) cls = i === wi.answer ? 'right' : 'wrong';
      else if (st.done && i === wi.answer) cls = 'right';
      else if (st.eliminated.includes(i)) cls = 'out';
      opts.append(h('button', { class: cls, disabled: st.done || !!cls, onclick: () => {
        const r = G.whatifGuess(game, puzzle, i);
        if (r.error) return toast(r.error);
        save();
        if (r.win) { audio.solve(); toast('🎯 That’s what really happened'); }
        else if (r.done) { audio.fail(); toast('History took another path'); }
        else { audio.bad(); toast('Not quite. One more try.'); }
        if (r.done) finishStage('whatif');
        render();
      } }, o));
    });
    kids.push(opts);
    if (!st.done) kids.push(h('div', { class: 'row end' }, h('span', { class: 'muted' }, `${2 - st.guesses.length} ${st.guesses.length ? 'try' : 'tries'} left`), hintButton('whatif', 'Rule out 2')));
    else {
      kids.push(h('div', { class: 'fact' }, h('b', {}, '📜 What really happened'), h('br'), wi.real));
      kids.push(h('div', { class: 'alt' }, h('b', {}, '🔮 The timeline that never was'), h('br'), wi.alt, h('div', { class: 'altnote' }, 'An imagined alternate history, not a historical fact.')));
      kids.push(doneBlock('whatif', st.solved ? 'You know your history. The Zone’s lights flicker on.' : 'The Zone stays dark tonight, but now you know the story.', wi.focus));
    }
    stageEl.replaceChildren(...kids);
  }

  function render() {
    renderGems();
    const s = G.STAGES[view];
    ({ word: renderWord, number: renderNumber, timeline: renderTimeline, whatif: renderWhatif, landmark: renderLandmark })[s]();
    if (view !== lastView) panel.querySelector('.panel-inner').scrollTop = 0; // keep the scroll while typing in a stage
    lastView = view;
  }

  function captureKey(e) {
    if (panel.classList.contains('collapsed') || panel.classList.contains('hidden') || modalOpen()) return false;
    if (G.STAGES[view] !== 'word' || game.word.done) return false;
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    if (e.key === 'Enter' || e.key === 'Backspace' || /^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); wordKey(e.key.length === 1 ? e.key.toUpperCase() : e.key); return true; }
    return false;
  }

  return {
    render, captureKey, pickLandmark,
    get viewStage() { return G.STAGES[view]; },
    get currentStage() { return current(); },
    goTo(i) { view = Math.min(i, game.stage, 4); render(); },
  };
}

// ---------- result screen ----------
export function resultView({ puzzle, game, store, today, onShare, onImage, onExplore, onArchive }) {
  const score = G.totalScore(game), jewels = G.jewelsLit(game);
  const headline = ['The fair stays dark…', 'A single light flickers on', 'A few lights glow', 'More than half the fair is glowing', 'Nearly the whole fair is lit!', 'The Jewel City shines!'][jewels];
  const facts = [puzzle.word.fact, puzzle.number.fact, puzzle.whatif.real, puzzle.landmark.fact];
  const stats = store.stats(today);
  const share = G.shareText(game, puzzle, puzzle.n === today ? stats.current : 0, location.origin + location.pathname);
  const el = h('div', {},
    h('div', { class: 'result-head' },
      h('div', { class: 'muted' }, `Jewel City #${puzzle.n} · ${puzzle.date}`),
      h('h2', {}, headline),
      h('div', { class: 'result-gems' }, G.STAGES.map(s => (game[s].solved ? '💎' : '▫️')).join('')),
      h('div', { class: 'score' }, String(score), h('small', {}, ` / ${G.MAX_SCORE}`))),
    h('div', { class: 'stagesum' }, ...G.STAGES.map(s => h('div', {}, h('span', {}, `${G.STAGE_INFO[s].icon} ${G.STAGE_INFO[s].title}${game[s].hint ? ' 💡' : ''}`), h('b', {}, game[s].solved ? `+${G.stageScore(game, s)}` : '0')))),
    h('div', { class: 'share-preview', id: 'share-text' }, share),
    h('div', { class: 'row', style: 'justify-content:center;margin-top:12px' },
      h('button', { class: 'btn primary', id: 'btn-share', onclick: () => onShare(share) }, '📋 Share result'),
      h('button', { class: 'btn', id: 'btn-image', onclick: onImage }, '🖼️ Image'),
      h('button', { class: 'btn teal', onclick: onExplore }, '🌙 See the fair at night')),
    h('img', { id: 'card-preview', class: 'card-preview hidden', alt: 'Your share card' }),
    h('h3', {}, 'What you learned today'),
    h('ul', { class: 'learned' }, ...facts.map(f => h('li', {}, f))),
    statsView(store, today, jewels),
    h('div', { class: 'countdown' }, 'Next puzzle in', h('b', { id: 'countdown' }, '--:--:--')),
    h('div', { class: 'row', style: 'justify-content:center' }, h('button', { class: 'btn link', onclick: onArchive }, 'Play past puzzles from the archive')),
  );
  return el;
}

export function archiveView({ today, store, dateFor, onPick }) {
  const grid = h('div', { class: 'archive' });
  for (let n = today; n >= 1; n--) {
    const r = store.getResult(n), g = store.getGame(n);
    const cls = [r ? 'done' : g ? 'part' : '', n === today ? 'today' : ''].join(' ');
    grid.append(h('button', { class: cls, onclick: () => onPick(n) }, h('b', {}, `#${n}`), dateFor(n).replace(/, \d{4}$/, ''), h('br'), r ? `${'💎'.repeat(r.jewels) || '▫️'} ${r.score}` : g ? 'In progress' : 'Unplayed'));
  }
  return h('div', {}, h('h2', {}, 'Archive'), h('p', { class: 'muted' }, 'Every past puzzle is here. Archive games are saved but don’t count toward your streak.'), grid);
}

export { h, $ };
