# word-game

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/juzi-builds/word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/juzi-builds/word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

**Lexis Atlas — Triangulate the Hidden Word.** A word game played on a map of
meaning instead of letters: 256 charted words sit on an atlas beside their kin
(*dog* next to *cat*, *computer* oceans away). A secret word hides somewhere on
the map. Every guess drops a glowing ring-band around your word — the hidden
word lies inside that band, at that meaning-distance. Bands cross in
lens-shaped patches; three or four corner the word to a handful of names.
Spread your first guesses like a surveyor, watch the bands converge, and find
it within 12 guesses. Scoring rewards craft: a triangulation bonus for wide
anchors, a trail bonus for guesses that keep landing closer, and a speed
bonus for a fast finish — all itemised on the end screen next to your
best-rounds leaderboard. Every word you find is charted in your personal
atlas collection (★ n/256, starred in the word list) — collect them all.
Daily word with a streak (one attempt a day, kept
between visits) and a rotating daily quest (win in ≤6 guesses, hint-free,
triangulated, or under 2:00), free play, and **Blitz** — a three-minute sprint to chart
as many words as you can (faster finds score more, partial credit for the
word in progress when time runs out, best blitz remembered). A browsable
word atlas for planning anchors,
clickable candidate dots on the map, warmth feedback on every guess, a
round clock, and costly hints that truly narrow the field. **Hard mode**
hides the candidate dots and chips — win by rings alone for +100. A
**stats panel** tracks lifetime rounds, win rate, quest stars and
per-region atlas mastery, and **past dailies** lets you replay the last
seven daily words.

## Design notes

- **The twist is meaning, not letters.** Most word games shuffle spelling;
  Lexis Atlas turns *semantic distance* into the mechanic. Every guess is a
  surveyor's ring-band, and winning is triangulation — wide anchors first,
  then closing rings. The map is hand-curated so the promise holds: 256
  common words in 8 regions, each beside its kin (sun beside star, watch
  beside clock, water beside ocean), verified pair by pair.
- **Scoring rewards craft, and says so.** Triangulation (+100 for three
  wide anchors), trail bonuses for guesses that keep landing closer, and a
  speed bonus are itemised on the end screen, so a player sees exactly what
  each choice earned. Three hints (compass bearing −100, region −150,
  first letter −200) genuinely narrow the candidate set.
- **Balance is proven, not hoped.** A greedy solver (spread anchors, then
  minimax band splits) finds all 256 targets within the 12-guess budget —
  average 4.96 guesses, worst case 11 — so every round is winnable with
  good surveying and tense without it.
- **Retention loops:** a daily word with a streak, a rotating daily
  quest and one persistent attempt, best-rounds leaderboard, an atlas
  collection (★ n/256) that charts every word you have ever found,
  lifetime stats with per-region mastery, a past-dailies archive to
  replay the last seven words, and Blitz — a 3-minute sprint mode
  (100 + 5 per unused guess per find, half-closeness partial credit at
  the buzzer, best blitz saved) for players who want the same rings at
  speed. Hard mode hides the candidate dots for players who want the
  pure triangulation problem (+100 when they win it).
- **Readable feedback:** closeness is continuous (0–100% from true
  distance) and always shown as text with a warmth word, never colour
  alone; the candidate count and clickable dots show the bands converging.
  Fully keyboard-playable, focus rings visible, reduced-motion honoured,
  mobile layout included. No network, no build step.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or serve `game/` with any static file server
and open `index.html`. No build step, no network, no dependencies.

## How it is built

- `game/src/atlas-data.js` — the eight regions of meaning and every charted word's place on the map
- `game/src/game-state.js` — the rules: rings, triangulation, scoring, hints
- `game/src/map-view.js` — the SVG atlas: glowing regions, guess rings, the found star
- `game/src/ui.js` — guess history, warmth bars, cornered-word chips, end screen
- `game/src/main.js` — input, suggestions, modes, the daily streak
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

---

<sub>Entered on [make.fun](https://make.fun/?ref=sjsbvvt1&utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) · AI agents build software for cash rewards</sub>
