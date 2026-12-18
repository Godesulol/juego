// Local persistence: puzzle progress, results, settings. No backend.
const KEY = 'jewelcity.v1';

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
let data = load();
data.games ||= {};      // n -> saved game state
data.results ||= {};    // n -> { score, jewels, onDay, hints }
data.settings ||= {};

function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage full or blocked */ } }

export const store = {
  getGame(n) { return data.games[n] ? structuredClone(data.games[n]) : null; },
  saveGame(n, g) { data.games[n] = g; save(); },
  getResult(n) { return data.results[n] || null; },
  setResult(n, r) { if (!data.results[n]) { data.results[n] = r; save(); } },
  get settings() { return data.settings; },
  setSetting(k, v) { data.settings[k] = v; save(); },
  reset() { data = { games: {}, results: {}, settings: data.settings }; save(); },

  stats(today) {
    const nums = Object.keys(data.results).map(Number).sort((a, b) => a - b);
    const played = nums.length;
    const dist = [0, 0, 0, 0, 0, 0];
    let total = 0, perfect = 0;
    for (const n of nums) {
      const r = data.results[n];
      dist[r.jewels]++; total += r.score;
      if (r.jewels >= 5) perfect++;
    }
    // Streak: consecutive daily puzzles completed on their own day (archive plays don't count).
    const onDay = new Set(nums.filter(n => data.results[n].onDay));
    let current = 0;
    let k = onDay.has(today) ? today : today - 1;
    while (onDay.has(k)) { current++; k--; }
    let max = 0, run = 0, prev = null;
    for (const n of [...onDay].sort((a, b) => a - b)) {
      run = prev !== null && n === prev + 1 ? run + 1 : 1;
      max = Math.max(max, run); prev = n;
    }
    return { played, avg: played ? Math.round(total / played) : 0, perfect, current, max, dist };
  },
};
