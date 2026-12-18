# 💎 Jewel City

**A daily history puzzle set inside a walkable 3D recreation of San Francisco’s 1915 Panama-Pacific International Exposition, the “Jewel City”.**

It’s 1915. San Francisco has rebuilt itself nine years after the earthquake and opened a dream city of ivory palaces on the bay to celebrate the new Panama Canal. Tonight the fair is dark. Each day you solve five short puzzles about the real fair, and each one you solve lights up part of the 3D exposition. Finish all five and the sun sets, the Tower of Jewels blazes, 48 searchlights sweep the sky, and fireworks go off over the bay.

| Day | Golden hour | Night (all five solved) |
|---|---|---|
| ![day](docs/screenshots/desktop-scene-day.png) | ![golden](docs/screenshots/desktop-scene-golden.png) | ![night](docs/screenshots/desktop-scene-night.png) |

| Puzzle (desktop) | Result & share | Phone |
|---|---|---|
| ![word](docs/screenshots/desktop-3-word.png) | ![result](docs/screenshots/desktop-8-result.png) | ![mobile](docs/screenshots/mobile-3-word.png) |

## How to play

One puzzle a day, the same for everyone, seeded by the calendar date (a new one comes out at local midnight). It takes a few minutes. The five stages, in order:

| Stage | Mechanic | Solving it… |
|---|---|---|
| 🔤 **The Word** | Guess a 5-letter word about the fair in 6 tries (🟩 right spot, 🟨 wrong spot). A clue from 1915 appears after your 2nd guess. | lights the **Tower of Jewels** (its ~32,000 rendered Novagems start to sparkle) |
| 🔢 **The Number** | Guess a historical number on a slider in 5 tries. You get higher/lower arrows plus a *Cold → Scorching* heat label, and the known range narrows as you go. | switches on the **fountains** and the colored lights in the Horticulture dome |
| 🕰️ **The Timeline** | Put four events in order, oldest first, in 4 tries. Cards in the right place turn green. | floodlights the **Palace of Fine Arts** and its lagoon |
| 🔮 **What If?** | A real near-miss of history (“Which city almost hosted the fair?”, “Which country tried to dig the canal first?”). Pick what really happened in 2 tries, then read **what really happened** and **the timeline that never was**, a short imagined alternate history, clearly labeled as fiction. | lights up **the Zone** |
| 🏛️ **The Landmark** | Read the clues (hard to easy) and identify the place, from the list or by **tapping the building in the 3D fair**. You get 3 tries, and each wrong guess reveals another clue. | fires up the **Scintillator** searchlights and the fireworks finale |

* **Score:** up to 100 points per stage (500 total), fewer for each extra attempt. Each stage has one 💡 hint (reveal a letter, narrow the range, lock a card, rule out two answers or four places), which costs 20 points.
* **Learn something:** each stage ends with a short fact card and a **📍 Show me** button that flies the camera to the place. The results screen lists what you learned today.
* **Share:** a Wordle-style emoji result, copied to the clipboard (or sent with the native share sheet on phones):

  ```
  Jewel City #48 💎💎💎💎💎 360/500
  🔤 3/6
  ⬛⬛🟩⬛⬛
  🟨⬛⬛⬛🟨
  🟩🟩🟩🟩🟩
  🔢 ⬆️🎯
  🕰️ 🟩🟩🟩🟩 💡
  🔮 ❌🎯
  🏛️ ❌🎯
  ```
* **Share an image:** the 🖼️ button makes a 1080×1350 card with a snapshot of the night-lit Tower of Jewels and your result, ready for X, Instagram or a group chat. It downloads on desktop and opens the share sheet on phones.

  <img src="docs/screenshots/desktop-share-card.png" width="320" alt="Share card">
* **Stats & streaks:** games played, average score, current and best streak, and a “lights relit” distribution, all stored in `localStorage`.
* **Archive:** every past puzzle since #1 (Nov 1, 2026) can be played. Archive games are saved but don’t count toward your streak.
* **Saved progress:** close the tab mid-puzzle and pick up where you left off.

## Exploring the fair

After a cinematic intro flyover, the whole exposition is free to explore:

* **Fly** (default) or **Walk** at eye level among period visitors, with collision against buildings and the lagoon.
* **Desktop:** drag to look, WASD or the arrow keys to move, Space/E and Q to go up and down, Shift to go faster, mouse wheel to dolly, and click a landmark to learn about it.
* **Phone:** an on-screen joystick, drag to look, ▲/▼ buttons to change height, and pinch to dolly. The puzzle sits in a bottom sheet you can collapse.
* **🗺️ Landmarks** menu for guided camera flights, and **☀️ / 🌇 / 🌙** to switch between day, golden hour and night. By default, time of day moves forward as you solve stages.

### What’s in the world

All built procedurally from code. Approximate layout, compressed to fit:

* **Tower of Jewels** (Carrère & Hastings): a stepped, colonnaded gateway with a walk-through arch, crowned by a globe. The Novagems are a custom point shader that shimmers as you move and glows at night.
* **Court of the Universe** with its sunken garden, the Fountains of the Rising and Setting Sun, lining colonnades, and the **Arches of the Rising Sun and Setting Sun**.
* **Column of Progress** with the *Adventurous Bowman* by the bay.
* Eight **exhibit palaces** with blind arcades, blue-green portal niches, terracotta roofs and verdigris domes.
* **South Gardens** with Calder’s **Fountain of Energy**, the glass-domed **Palace of Horticulture** and **Festival Hall**.
* Maybeck’s **Palace of Fine Arts**: octagonal rotunda, curving peristyle with “weeping women” planter boxes, and the lagoon.
* **Palace of Machinery**, the **Zone** amusement strip (Toyland soldiers, Joseph Strauss’s rotating **Aeroscope**), and state and foreign pavilions.
* The Yacht Harbor **Scintillator** (48 colored searchlights), animated flags, street lamps, palms and cypresses, and ~600 visitors in 1915 dress walking a path network.
* The setting: a San Francisco street grid climbing the hills, the Presidio woods, the Marin headlands, Alcatraz and Angel Island. There is no Golden Gate Bridge, because it wasn’t built until 1937.

The color scheme follows **Jules Guérin**, the fair’s chief of color: ivory travertine walls, terracotta roofs, blue-green domes and niches, and gold accents. At night the walls glow from below, like W. D’Arcy Ryan’s hidden floodlights.

## How it was made

* **Static site, no backend, no build step.** Plain ES modules plus an import map. [Three.js](https://threejs.org) r170 (MIT) is vendored in `vendor/three/`. Host it anywhere (GitHub Pages, Netlify, `python3 -m http.server`).
* **No external art, audio or fonts.** Every texture (travertine facades with arcades, roof tiles, patina, grass, flowerbeds) is painted on `<canvas>` at load time. All geometry is generated from code, and static pieces are merged per material into a few draw calls (columns, trees, houses, lamps and people are instanced).
* **Lighting:** a custom gradient sky dome with sun and moon, and a PMREM environment map regenerated as time changes. One shadow-casting sun whose shadow frustum follows the camera, a stylized water shader for the bay and lagoon, exponential fog, ACES tone mapping and Unreal bloom at night.
* **Sound:** synthesized live with the Web Audio API: a gentle music-box waltz in F major, crowd murmur and surf, gulls by day and crickets at night, plus puzzle chimes and firework booms.
* **Performance:** lower geometry, particle and shadow budgets on phones. Quality adapts only after the intro, once shaders have compiled: two slow samples in a row lower the pixel ratio, and bloom switches off only if it stays very slow (it comes back when the frame rate recovers).
* **Daily seed:** `puzzle number = days since 2026-11-01` (local date). Each content pool (67 words, 43 numbers, 43 events, 31 what-ifs, 11 landmarks with two clue sets each) is dealt from a seeded shuffled deck, so nothing repeats until the pool is used up, and a card can’t come straight back at the start of the next deal. No two stages on the same day point at the same place, so the word can’t give away the landmark. Puzzles #1–#48 keep the launch schedule exactly, so saved games and shared results stay valid.
* **Labels:** a landmark’s name is drawn only when nothing solid stands between it and the camera, nearest first, without overlapping each other or the header and puzzle panel.
* **History:** all clues and facts are in `js/puzzle/content.js`. The What If? vignettes are the only invented text, and the game labels them as imagined. They describe the real 1915 exposition (dates, architects, sculptors, attractions) and were written to be easy to check. The 3D layout is a stylized interpretation, not a survey-accurate model.

### Project layout

```
index.html            UI shell and import map
css/style.css         Exposition-program styling, desktop and mobile layouts
js/main.js            Renderer, intro, HUD, puzzle ↔ world wiring
js/sharecard.js       The shareable PNG result card
js/controls.js        Fly/walk camera, touch joystick, camera flights
js/audio.js           Procedural music and sound
js/world/*.js         World layout, landmarks, sky, water, people, effects, textures
js/puzzle/content.js  Historical content (words, numbers, events, what-ifs, landmarks)
js/puzzle/daily.js    Date → puzzle number → seeded puzzle
js/puzzle/game.js     Rules, scoring, hints, share text
js/puzzle/ui.js       Puzzle panel, modals, results, archive
js/puzzle/store.js    localStorage persistence and stats
tests/                Logic checks and the end-to-end Playwright test
```

## Publishing

Live at **https://godesulol.github.io/juego/**. `.github/workflows/pages.yml` runs the logic tests and then deploys the game to GitHub Pages on every push to `main`. `og.png` is the link-preview image. The site is fully static, so any host works.

## Running and testing

```bash
python3 -m http.server 8123        # then open http://localhost:8123
npm test                           # generation, schedule, content and scoring checks (no install needed)
npm install && npx playwright install chromium
npm run test:e2e                   # full playthrough on desktop + iPhone 13 (serves the repo itself)
```

`tests/e2e.cjs` plays a whole daily puzzle through the real UI, once on a 1440×900 desktop and once on an emulated iPhone 13. It checks:

* invalid words are rejected
* the 1915 clue appears after two guesses
* a What If? answer with its alternate-history vignette
* the downloadable share image
* higher/lower feedback
* a timeline hint
* a wrong landmark guess, then the correct one by tapping the building in 3D
* score arithmetic
* the exact share text from the clipboard
* the saved result, stats and streak
* reload persistence
* loading an archive puzzle
* no page errors

It writes the screenshots in `docs/screenshots/` (title, intro, how-to-play, each stage, finale, results, archive, and the 3D scene at day, golden hour, night and walking level, for both desktop and phone).

URL flags: `?nointro` skips the flyover, `?low` forces low quality, and `?test` keeps the canvas readable for screenshots.

## Credits

Game design, code and procedural art made for the Astra Games Christmas challenge. Three.js © three.js authors (MIT). The word-validity list comes from the MIT-licensed `an-array-of-english-words`. Historical facts are about the 1915 Panama-Pacific International Exposition. No copyrighted images, models, music or fonts are used.
