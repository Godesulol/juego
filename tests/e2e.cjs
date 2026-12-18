// End-to-end test: plays a full daily puzzle through the real UI on desktop and mobile,
// checks scoring, persistence, stats, archive and the share/clipboard flow, and saves screenshots.
// Usage: node tests/e2e.cjs [baseUrl]   (without a URL it serves the repo itself on a free port)
const { chromium, devices } = require('playwright');
const path = require('path');
const fs = require('fs');

let BASE = process.argv[2];
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

let failures = 0;
const check = (cond, msg) => { console.log(`${cond ? '  ✔' : '  ✘'} ${msg}`); if (!cond) failures++; };

async function waitIdle(page, ms = 600) { await page.waitForTimeout(ms); }

async function playFull(page, label, { shots, mobile }) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE + '?test');
  await page.waitForFunction(() => !document.querySelector('#enter').disabled, null, { timeout: 120000 });
  if (shots) await page.screenshot({ path: `${OUT}/${label}-0-title.png` });
  await page.click('#enter');
  // the cinematic intro
  await page.waitForTimeout(mobile ? 6500 : 7000);
  if (shots) await page.screenshot({ path: `${OUT}/${label}-1-intro.png` });
  await page.click('#skip');
  await page.waitForSelector('#modal:not(.hidden)');
  check(await page.isVisible('text=How to play'), `${label}: one-screen how-to-play appears on first visit`);
  if (shots) await page.screenshot({ path: `${OUT}/${label}-2-howto.png` });
  await page.click('text=Start today’s puzzle');
  await waitIdle(page);

  const P = await page.evaluate(() => ({ word: __jc.puzzle.word.word, num: __jc.puzzle.number, n: __jc.puzzle.n, lm: __jc.puzzle.landmark.id,
    order: __jc.G.correctOrder(__jc.puzzle) }));
  console.log(`  puzzle #${P.n}: word=${P.word} number=${P.num.answer} landmark=${P.lm}`);

  // ---- Stage 1: Word ----
  const typeWord = async (w) => {
    const before = await page.evaluate(() => __jc.game.word.guesses.length);
    if (mobile) { for (const ch of w) await page.click(`.kb button:text-is("${ch}")`); await page.click('.kb button:text-is("ENTER")'); }
    else { await page.keyboard.type(w.toLowerCase()); await page.keyboard.press('Enter'); }
    await page.waitForFunction((b) => __jc.game.word.guesses.length > b || document.querySelector('#toast').textContent === 'Not in the word list', before, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1100);
  };
  await typeWord('ZZZZZ');
  check(await page.locator('#toast').textContent() === 'Not in the word list', `${label}: invalid words are rejected`);
  for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace').catch(() => {});
  if (mobile) for (let i = 0; i < 5; i++) await page.click('.kb button[aria-label=Delete]');
  const wrong = P.word === 'GRAND' ? 'PLAIN' : 'GRAND';
  await typeWord(wrong);
  await typeWord(P.word === 'STONE' ? 'CRANE' : 'STONE');
  console.log('  guesses:', JSON.stringify(await page.evaluate(() => __jc.game.word.guesses)));
  check(await page.isVisible('.clue:not(.locked)'), `${label}: 1915 clue unlocks after two guesses`);
  if (shots) await page.screenshot({ path: `${OUT}/${label}-3-word.png` });
  await typeWord(P.word);
  await page.waitForTimeout(800);
  let g = await page.evaluate(() => __jc.game.word);
  check(g.solved && g.guesses.length === 3, `${label}: word solved in 3 guesses`);
  check(await page.evaluate(() => __jc.world.unlocked.word), `${label}: Tower of Jewels lit after the word stage`);
  await page.click('text=Next stage →');
  await waitIdle(page);

  // ---- Stage 2: Number (one guess low, then the exact answer) ----
  const num = page.locator('.bigval input');
  await num.fill(String(P.num.min));
  await page.click('.numbox button:text-is("Guess")');
  await waitIdle(page, 400);
  check((await page.evaluate(() => __jc.game.number.guesses[0].dir)) === 'up', `${label}: number feedback says go higher`);
  await num.fill(String(P.num.answer));
  if (shots) await page.screenshot({ path: `${OUT}/${label}-4-number.png` });
  await page.click('.numbox button:text-is("Guess")');
  await waitIdle(page);
  check(await page.evaluate(() => __jc.game.number.solved), `${label}: number solved on 2nd guess`);
  await page.click('text=Next stage →');
  await waitIdle(page);

  // ---- Stage 3: Timeline (use the hint, then sort by tapping cards to swap) ----
  await page.click('text=Lock one in');
  await waitIdle(page, 300);
  for (let slot = 0; slot < 4; slot++) {
    const order = await page.evaluate(() => __jc.game.timeline.order);
    const want = P.order[slot];
    const from = order.indexOf(want);
    if (from !== slot) {
      await page.locator('.card').nth(from).click();
      await page.locator('.card').nth(slot).click();
    }
  }
  if (shots) await page.screenshot({ path: `${OUT}/${label}-5-timeline.png` });
  await page.click('text=Check order');
  await waitIdle(page);
  g = await page.evaluate(() => __jc.game.timeline);
  check(g.solved && g.attempts.length === 1 && g.hint, `${label}: timeline solved first try with a hint`);
  await page.click('text=Next stage →');
  await waitIdle(page, 1200);

  // ---- Stage 4: What If? (one wrong pick, then what really happened) ----
  const WI = await page.evaluate(() => ({ answer: __jc.puzzle.whatif.answer, options: __jc.puzzle.whatif.options }));
  const wrongOpt = WI.options[(WI.answer + 1) % 4];
  await page.click(`.options button:text-is("${wrongOpt}")`);
  await waitIdle(page, 400);
  await page.click(`.options button:text-is("${WI.options[WI.answer]}")`);
  await waitIdle(page);
  check(await page.isVisible('text=The timeline that never was'), `${label}: alternate-history vignette shown after What If?`);
  g = await page.evaluate(() => __jc.game.whatif);
  check(g.solved && g.guesses.length === 2, `${label}: What If? solved on 2nd try`);
  if (shots) await page.screenshot({ path: `${OUT}/${label}-5b-whatif.png` });
  await page.click('text=Next stage →');
  await waitIdle(page, 1200);

  // ---- Stage 5: Landmark (one wrong guess from the list, then pick the right one in the 3D world) ----
  const wrongId = P.lm === 'zone' ? 'tower' : 'zone';
  const wrongName = wrongId === 'zone' ? 'The Zone' : 'Tower of Jewels';
  await page.click(`.options button:text-is("${wrongName}")`);
  await page.waitForTimeout(3200);
  check((await page.evaluate(() => __jc.game.landmark.guesses.length)) === 1, `${label}: wrong landmark guess recorded, next clue revealed`);
  if (shots) await page.screenshot({ path: `${OUT}/${label}-6-landmark.png` });
  // fly to the answer, then click it in 3D
  await page.evaluate((id) => { __jc.setPanel(false); const L = __jc.world.landmarks[id]; __jc.controls.flyTo(L.view.pos, L.view.target, 0.6); }, P.lm);
  await page.waitForTimeout(2500);
  const pt = await page.evaluate((id) => {
    const L = __jc.world.landmarks[id]; const v = L.center.clone(); v.project(__jc.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }, P.lm);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForSelector('#modal:not(.hidden)');
  check(await page.isVisible('text=Is this the place from today’s clues?'), `${label}: tapping a landmark in 3D offers it as a guess`);
  await page.click('#modal button.primary');
  await page.waitForTimeout(1500);
  g = await page.evaluate(() => __jc.game.landmark);
  check(g.solved && g.guesses.length === 2, `${label}: landmark solved via the 3D world`);

  // ---- Finale & results ----
  await page.waitForTimeout(5200);
  if (shots) await page.screenshot({ path: `${OUT}/${label}-7-finale.png` });
  await page.waitForSelector('#share-text', { timeout: 15000 });
  const expected = 80 + 85 + (100 - 20) + 50 + 65;
  const score = await page.evaluate(() => __jc.G.totalScore(__jc.game));
  check(score === expected, `${label}: total score ${score} = ${expected}`);
  await page.waitForTimeout(800);
  if (shots) await page.screenshot({ path: `${OUT}/${label}-8-result.png` });
  await page.click('#btn-share');
  await page.waitForTimeout(500);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => window.__jc.lastShare));
  console.log('  ---- shared text ----\n' + clip.split('\n').map(l => '  | ' + l).join('\n'));
  check(clip.startsWith(`Jewel City #${P.n} 💎💎💎💎💎 ${expected}/500`), `${label}: share text header`);
  check(/🟩🟩🟩🟩🟩/.test(clip) && clip.includes('🔢 ⬆️🎯') && clip.includes('🕰️ 🟩🟩🟩🟩 💡') && clip.includes('🔮 ❌🎯') && clip.includes('🏛️ ❌🎯'), `${label}: share grid encodes every stage`);
  check((await page.locator('#toast').textContent()).includes('Copied'), `${label}: copy confirmation shown`);

  // ---- share image card ----
  const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await page.click('#btn-image');
  const d = await dl;
  if (d) await d.saveAs(`${OUT}/${label}-share-card.png`);
  const card = await page.evaluate(() => __jc.lastCard);
  check(d && card && card.w === 1080 && card.h === 1350 && card.size > 100000, `${label}: share image card downloaded (${card && Math.round(card.size / 1024)} KB)`);

  // ---- persistence, stats, archive ----
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('jewelcity.v1')));
  check(saved.results[P.n] && saved.results[P.n].score === expected && saved.results[P.n].onDay, `${label}: result saved locally`);
  const stats = await page.evaluate(() => __jc.store.stats(__jc.TODAY));
  check(stats.played === 1 && stats.current === 1 && stats.dist[5] === 1, `${label}: stats show 1 played, streak 1`);
  await page.click('#modal .close');
  await page.reload();
  await page.waitForFunction(() => !document.querySelector('#enter').disabled, null, { timeout: 120000 });
  check(await page.evaluate(() => __jc.G.isFinished(__jc.game)), `${label}: progress restored after reload`);
  await page.goto(BASE + '?test&nointro');
  await page.waitForFunction(() => !document.querySelector('#enter').disabled, null, { timeout: 120000 });
  await page.click('#enter');
  await page.waitForSelector('#share-text', { timeout: 10000 });
  await page.click('#modal .close');
  await page.click('#btn-archive');
  await page.waitForSelector('.archive');
  if (shots) await page.screenshot({ path: `${OUT}/${label}-9-archive.png` });
  await page.click(`.archive button:has-text("#${P.n - 1}")`);
  await waitIdle(page);
  check(await page.evaluate((n) => __jc.puzzle.n === n - 1 && __jc.game.stage === 0, P.n), `${label}: archive puzzle #${P.n - 1} loads fresh`);
  check(!errors.length, `${label}: no page errors${errors.length ? ' → ' + errors.join(' | ') : ''}`);
}

async function scenery(browser, label, ctxOpts) {
  // 3D scene screenshots at three times of day (puzzle UI collapsed).
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('jewelcity.v1', JSON.stringify({ settings: { seenHelp: true, muted: true } })));
  await page.goto(BASE + '?test&nointro');
  await page.waitForFunction(() => !document.querySelector('#enter').disabled, null, { timeout: 120000 });
  await page.click('#enter');
  await page.evaluate(() => __jc.setPanel(false));
  const mobile = !!ctxOpts.isMobile;
  const shots = [
    ['day', 0, [150, 80, 330], [0, 60, 60]],
    ['golden', 0.45, [-420, 55, 80], [-655, 25, -40]],
    ['night', 1, [260, 110, -480], [-20, 60, 40]],
    ['walk', 0.3, [26, 1.7, 165], [0, 40, 75]],
  ];
  for (const [name, t, pos, look] of shots) {
    await page.evaluate(({ t, pos, look, name }) => {
      const j = __jc; j.world.setTime(t, true);
      for (const s of ['word', 'number', 'timeline', 'landmark']) j.world.setUnlocked(s, name === 'night');
      const P = j.camera.position.constructor;
      if (name === 'walk') { j.camera.position.set(...pos); j.controls.setMode('walk'); }
      else { j.controls.setMode('fly'); }
      j.camera.position.set(...pos); j.controls.setFromLook(new P(...look));
    }, { t, pos, look, name });
    await page.waitForTimeout(name === 'night' ? 3500 : 1500);
    await page.screenshot({ path: `${OUT}/${label}-scene-${name}.png` });
  }
  await ctx.close();
}

// a tiny static file server, so `npm test` needs nothing else running
function serveRepo() {
  const http = require('http');
  const root = path.join(__dirname, '..');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, url.endsWith('/') ? url + 'index.html' : url);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

(async () => {
  let server = null;
  if (!BASE) { server = await serveRepo(); BASE = `http://127.0.0.1:${server.address().port}/`; }
  const browser = await chromium.launch({ args: ARGS });
  const only = process.env.ONLY;
  if (!only || only === 'desktop') {
    console.log('Desktop (1440×900)');
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    await playFull(await ctx.newPage(), 'desktop', { shots: true });
    await ctx.close();
    await scenery(browser, 'desktop', { viewport: { width: 1440, height: 900 } });
  }
  if (!only || only === 'mobile') {
    console.log('Mobile (iPhone 13)');
    const ctx = await browser.newContext({ ...devices['iPhone 13'], permissions: ['clipboard-read', 'clipboard-write'] });
    await playFull(await ctx.newPage(), 'mobile', { shots: true, mobile: true });
    await ctx.close();
    await scenery(browser, 'mobile', { ...devices['iPhone 13'] });
  }
  await browser.close();
  if (server) server.close();
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
})();
