// Renders a 1080×1350 share card: a snapshot of the 3D fair plus the day's result, drawn on a 2D canvas.
import * as G from './puzzle/game.js';

const COL = { ivory: '#f6eedd', ink: '#2b2420', ink2: '#6a5a4c', terra: '#b85c38', terra2: '#8e4226', teal: '#2a6158', gold: '#c9a24a',
  g: '#5c9a5a', y: '#d6a93c', b: '#8b8179', night: '#1b2340' };

function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function gem(g, cx, cy, s, lit) {
  g.save(); g.translate(cx, cy);
  g.beginPath(); g.moveTo(-s, -s * 0.35); g.lineTo(-s * 0.55, -s * 0.8); g.lineTo(s * 0.55, -s * 0.8); g.lineTo(s, -s * 0.35); g.lineTo(0, s); g.closePath();
  if (lit) { const gr = g.createLinearGradient(0, -s, 0, s); gr.addColorStop(0, '#e6f7ff'); gr.addColorStop(0.5, '#7cc8f0'); gr.addColorStop(1, '#2f7fb8'); g.fillStyle = gr; g.shadowColor = 'rgba(120,200,255,.9)'; g.shadowBlur = s * 0.8; }
  else g.fillStyle = 'rgba(43,36,32,.15)';
  g.fill(); g.shadowBlur = 0;
  g.strokeStyle = lit ? 'rgba(255,255,255,.8)' : 'rgba(43,36,32,.25)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-s, -s * 0.35); g.lineTo(s, -s * 0.35); g.moveTo(-s * 0.3, -s * 0.35); g.lineTo(0, s); g.lineTo(s * 0.3, -s * 0.35); g.stroke();
  g.restore();
}
function arrow(g, x, y, s, dir, color) {
  g.fillStyle = color; g.beginPath();
  if (dir === 'up') { g.moveTo(x, y - s); g.lineTo(x + s, y + s * 0.6); g.lineTo(x - s, y + s * 0.6); }
  else { g.moveTo(x, y + s); g.lineTo(x + s, y - s * 0.6); g.lineTo(x - s, y - s * 0.6); }
  g.closePath(); g.fill();
}
function target(g, x, y, s) { for (const [r, c] of [[s, COL.terra], [s * 0.66, '#fff'], [s * 0.33, COL.terra]]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); } }
function cross(g, x, y, s) { g.strokeStyle = '#a8324a'; g.lineWidth = s * 0.35; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - s * 0.7, y - s * 0.7); g.lineTo(x + s * 0.7, y + s * 0.7); g.moveTo(x + s * 0.7, y - s * 0.7); g.lineTo(x - s * 0.7, y + s * 0.7); g.stroke(); }

export function drawShareCard(sceneCanvas, puzzle, game, streak) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const serif = '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';
  const sans = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  g.fillStyle = COL.ivory; g.fillRect(0, 0, W, H);

  // 3D snapshot, cropped to cover
  const SH = 640;
  g.save(); rr(g, 40, 40, W - 80, SH, 36); g.clip();
  const sw = sceneCanvas.width, sh = sceneCanvas.height, k = Math.max((W - 80) / sw, SH / sh);
  g.drawImage(sceneCanvas, 40 + (W - 80 - sw * k) / 2, 40 + (SH - sh * k) / 2, sw * k, sh * k);
  const fade = g.createLinearGradient(0, 40, 0, 40 + SH); fade.addColorStop(0, 'rgba(10,12,30,.55)'); fade.addColorStop(0.35, 'rgba(10,12,30,0)'); fade.addColorStop(0.8, 'rgba(10,12,30,0)'); fade.addColorStop(1, 'rgba(10,12,30,.5)');
  g.fillStyle = fade; g.fillRect(40, 40, W - 80, SH);
  g.restore();
  g.strokeStyle = COL.gold; g.lineWidth = 3; rr(g, 40, 40, W - 80, SH, 36); g.stroke();
  g.textAlign = 'center'; g.fillStyle = '#fbf1dc';
  g.font = `600 30px ${sans}`; g.fillText('SAN FRANCISCO · 1915', W / 2, 105);
  g.font = `400 92px ${serif}`; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 16; g.fillText('Jewel City', W / 2, 195); g.shadowBlur = 0;
  g.font = `600 30px ${sans}`; g.fillText(`Puzzle #${puzzle.n} · ${puzzle.date}`, W / 2, 640);

  // gems and score
  const jewels = G.jewelsLit(game);
  G.STAGES.forEach((s, i) => gem(g, W / 2 + (i - 2) * 96, 745, 34, game[s].solved));
  const score = String(G.totalScore(game)), suffix = ` / ${G.MAX_SCORE}`;
  g.textAlign = 'left';
  g.font = `700 120px ${serif}`; const w1 = g.measureText(score).width;
  g.font = `400 46px ${serif}`; const w2 = g.measureText(suffix).width;
  const sx = W / 2 - (w1 + w2) / 2;
  g.fillStyle = COL.terra2; g.font = `700 120px ${serif}`; g.fillText(score, sx, 900);
  g.fillStyle = COL.ink2; g.font = `400 46px ${serif}`; g.fillText(suffix, sx + w1, 900);
  g.textAlign = 'center';
  g.fillStyle = COL.ink; g.font = `italic 38px ${serif}`;
  g.fillText(['The fair stays dark…', 'One light flickers on', 'A few lights glow', 'Half the fair is glowing', 'Nearly all of the fair is lit', 'The Jewel City shines!'][jewels], W / 2, 965);

  // stage rows
  const rowY = [1040, 1095, 1150, 1205, 1260];
  const labels = ['Word', 'Number', 'Timeline', 'What If', 'Landmark'];
  g.textAlign = 'left'; g.font = `600 30px ${sans}`;
  const x0 = 180, x1 = 400;
  G.STAGES.forEach((s, i) => {
    const y = rowY[i];
    g.fillStyle = COL.ink2; g.fillText(labels[i] + (game[s].hint ? ' · hint' : ''), x0, y + 10);
    let x = x1;
    const sq = (color) => { g.fillStyle = color; rr(g, x, y - 18, 36, 36, 7); g.fill(); x += 44; };
    if (s === 'word') {
      const last = game.word.guesses.map(w => G.evalWord(w, puzzle.word.word));
      for (const r of last.slice(-1)) r.forEach(v => sq(COL[v]));
      g.fillStyle = COL.ink; g.fillText(game.word.solved ? `${game.word.guesses.length}/6` : 'X/6', x + 14, y + 10);
    } else if (s === 'number') {
      for (const gs of game.number.guesses) { if (gs.dir === 'hit') target(g, x + 18, y, 18); else arrow(g, x + 18, y, 16, gs.dir, COL.teal); x += 44; }
      if (!game.number.solved) cross(g, x + 18, y, 18);
    } else if (s === 'timeline') {
      for (const a of game.timeline.attempts) { a.marks.forEach(m => { g.fillStyle = m ? COL.g : COL.y; rr(g, x, y - 14, 20, 28, 5); g.fill(); x += 25; }); x += 16; }
    } else {
      const st = game[s], ans = s === 'whatif' ? puzzle.whatif.answer : puzzle.landmark.id;
      for (const gs of st.guesses) { if (gs === ans) target(g, x + 18, y, 18); else cross(g, x + 18, y, 18); x += 48; }
    }
  });

  g.textAlign = 'center'; g.fillStyle = COL.terra; g.font = `600 28px ${sans}`;
  g.fillText(streak > 1 ? `${streak}-day streak · Relight the 1915 World’s Fair` : 'Relight the 1915 World’s Fair, one puzzle a day', W / 2, 1320);
  return c;
}
