// Procedural music and sound with the Web Audio API. A gentle 1915-style waltz, crowd murmur,
// gulls by day, crickets at night, and puzzle sound effects. No audio files.
export function createAudio() {
  let ctx = null, master, music, sfx, amb, verb, started = false, muted = false;
  let nextBar = 0, bar = 0, timer = null;
  const night = { v: 0 };

  function impulse(sec = 2.6) {
    const len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    return b;
  }
  function noiseBuf(sec = 2) {
    const len = ctx.sampleRate * sec, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    return b;
  }

  function start() {
    if (started) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); started = true;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
    verb = ctx.createConvolver(); verb.buffer = impulse(); const vg = ctx.createGain(); vg.gain.value = 0.35; verb.connect(vg); vg.connect(master);
    music = ctx.createGain(); music.gain.value = 0.0; music.connect(master); music.connect(verb);
    music.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 4);
    sfx = ctx.createGain(); sfx.gain.value = 0.55; sfx.connect(master); sfx.connect(verb);
    amb = ctx.createGain(); amb.gain.value = 0.0; amb.connect(master);
    amb.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 5);
    // crowd murmur
    const src = ctx.createBufferSource(); src.buffer = noiseBuf(4); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7;
    const cg = ctx.createGain(); cg.gain.value = 0.18;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = ctx.createGain(); lg.gain.value = 0.07; lfo.connect(lg); lg.connect(cg.gain); lfo.start();
    src.connect(bp); bp.connect(cg); cg.connect(amb); src.start();
    // distant surf
    const s2 = ctx.createBufferSource(); s2.buffer = noiseBuf(5); s2.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const sg = ctx.createGain(); sg.gain.value = 0.12; s2.connect(lp); lp.connect(sg); sg.connect(amb); s2.start();
    nextBar = ctx.currentTime + 0.3;
    timer = setInterval(schedule, 120);
    setInterval(ambientEvents, 1000);
  }

  // ---- music: waltz in F major, 3/4 at ~84 bpm ----
  const BEAT = 60 / 84;
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const PROG = [
    [41, [53, 57, 60]], [38, [53, 57, 62]], [46, [53, 58, 62]], [36, [52, 55, 60]],
    [41, [53, 57, 60]], [45, [52, 57, 60]], [43, [55, 58, 62]], [36, [52, 55, 58]],
  ];
  const SCALE = [65, 67, 69, 72, 74, 77, 79, 81];
  function tone(freq, t, dur, { type = 'triangle', gain = 0.2, out = music, attack = 0.02, cutoff = 2400, detune = 0 } = {}) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
    o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  let melodyNote = 4;
  function schedule() {
    if (!ctx) return;
    while (nextBar < ctx.currentTime + 0.6) {
      const [bass, chord] = PROG[bar % PROG.length];
      const t = nextBar;
      const dark = night.v; // softer, lower at night
      tone(midi(bass), t, BEAT * 2.4, { type: 'sine', gain: 0.22 });
      for (const b of [1, 2]) for (const n of chord) tone(midi(n), t + b * BEAT, BEAT * 0.9, { gain: 0.045, cutoff: 1600 - dark * 600 });
      // music-box melody: a stepwise walk over the chord
      if (bar % 16 < 14) {
        for (let b = 0; b < 3; b++) {
          if (Math.random() < (b === 0 ? 0.85 : 0.45)) {
            melodyNote = Math.max(0, Math.min(SCALE.length - 1, melodyNote + [-1, 1, -2, 2, 0][Math.floor(Math.random() * 5)]));
            const n = SCALE[melodyNote] + (dark > 0.6 ? -12 : 0);
            tone(midi(n), t + b * BEAT, BEAT * 1.6, { type: 'sine', gain: 0.07, attack: 0.005 });
            tone(midi(n + 12), t + b * BEAT, BEAT * 0.6, { type: 'sine', gain: 0.012, attack: 0.002 });
          }
        }
      }
      nextBar += BEAT * 3; bar++;
    }
  }

  function ambientEvents() {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    if (night.v < 0.5 && Math.random() < 0.12) { // gull
      for (let k = 0; k < 2 + Math.floor(Math.random() * 3); k++) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; const g = ctx.createGain(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 3;
        const s = t + k * 0.28; o.frequency.setValueAtTime(1500, s); o.frequency.exponentialRampToValueAtTime(900, s + 0.22);
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.03, s + 0.03); g.gain.exponentialRampToValueAtTime(0.0005, s + 0.25);
        o.connect(f); f.connect(g); g.connect(amb); o.start(s); o.stop(s + 0.3);
      }
    }
    if (night.v > 0.6 && Math.random() < 0.6) { // crickets
      for (let k = 0; k < 4; k++) tone(4200 + Math.random() * 300, t + k * 0.06, 0.04, { type: 'sine', gain: 0.012, out: amb, attack: 0.005, cutoff: 8000 });
    }
  }

  // ---- sound effects ----
  function key() { if (!ctx) return; tone(1800 + Math.random() * 200, ctx.currentTime, 0.05, { type: 'square', gain: 0.025, out: sfx, attack: 0.001, cutoff: 3000 }); }
  function select() { if (!ctx) return; tone(midi(84), ctx.currentTime, 0.25, { type: 'sine', gain: 0.08, out: sfx, attack: 0.003 }); }
  function good() { if (!ctx) return; const t = ctx.currentTime; [76, 81].forEach((n, i) => tone(midi(n), t + i * 0.08, 0.5, { type: 'sine', gain: 0.1, out: sfx, attack: 0.003 })); }
  function bad() { if (!ctx) return; const t = ctx.currentTime; tone(midi(45), t, 0.35, { type: 'triangle', gain: 0.18, out: sfx, cutoff: 600 }); tone(midi(44), t + 0.09, 0.35, { type: 'triangle', gain: 0.12, out: sfx, cutoff: 500 }); }
  function solve() {
    if (!ctx) return; const t = ctx.currentTime;
    [65, 69, 72, 77, 81, 84].forEach((n, i) => { tone(midi(n), t + i * 0.09, 1.6, { type: 'sine', gain: 0.09, out: sfx, attack: 0.003 }); tone(midi(n) * 2.01, t + i * 0.09, 0.8, { type: 'sine', gain: 0.02, out: sfx, attack: 0.002 }); });
  }
  function fail() { if (!ctx) return; const t = ctx.currentTime; [60, 58, 55].forEach((n, i) => tone(midi(n), t + i * 0.18, 0.6, { type: 'triangle', gain: 0.1, out: sfx, cutoff: 900 })); }
  function boom(delay = 0) {
    if (!ctx || muted) return; const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(1.5);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(80, t + 1.2);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    s.connect(f); f.connect(g); g.connect(sfx); s.start(t); s.stop(t + 1.5);
  }
  function fanfare() {
    if (!ctx) return; const t = ctx.currentTime;
    const seq = [[65, 0, 0.3], [69, 0.25, 0.3], [72, 0.5, 0.3], [77, 0.75, 1.4], [72, 1.4, 0.25], [77, 1.6, 1.8]];
    for (const [n, d, len] of seq) { tone(midi(n), t + d, len, { type: 'sawtooth', gain: 0.05, out: sfx, cutoff: 1800 }); tone(midi(n - 12), t + d, len, { type: 'triangle', gain: 0.05, out: sfx }); }
    for (let k = 0; k < 6; k++) boom(1.2 + k * 0.55 + Math.random() * 0.3);
  }

  function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.1); }
  function setNight(v) { night.v = v; }
  return { start, key, select, good, bad, solve, fail, boom, fanfare, setMuted, setNight, get muted() { return muted; }, get started() { return started; } };
}
