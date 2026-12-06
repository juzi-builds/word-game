// Boot and wiring: input, suggestions, modes, hints, the daily streak, and
// keeping the map and panels in step with the round. The rules live in
// game-state.js; this file only connects them to the page.

import { WORDS, WORD_BY_NAME, dailyTarget, targetPool } from './atlas-data.js';
import { applyHint, createGame, feedbackLine, formatElapsed, giveUp, scoreBreakdownFor, scoreForWin, submitGuess } from './game-state.js';
import { renderAtlas } from './map-view.js';
import { renderBrowse, renderCandidates, renderEndScreen, renderGuessPips, renderHeader, renderHistory, renderSuggestions, shareText, showMessage } from './ui.js';
import { guessBlip, refuseThud, winChime } from './sound.js';
import { stageShot } from './shots.js';

const els = {
  svg: document.getElementById('atlas'),
  input: document.getElementById('guess-input'),
  suggestions: document.getElementById('suggestions'),
  message: document.getElementById('message'),
  history: document.getElementById('history'),
  pips: document.getElementById('guess-pips'),
  candidates: document.getElementById('candidates'),
  endPanel: document.getElementById('end-panel'),
  streak: document.getElementById('streak-chip'),
  best: document.getElementById('best-chip'),
  bonus: document.getElementById('bonus-chip'),
  trail: document.getElementById('trail-chip'),
  atlas: document.getElementById('atlas-chip'),
  timer: document.getElementById('round-timer'),
  hintCompass: document.getElementById('hint-compass'),
  hintZone: document.getElementById('hint-zone'),
  hintLetter: document.getElementById('hint-letter'),
  giveUp: document.getElementById('give-up'),
  newGame: document.getElementById('new-game'),
  dailyBtn: document.getElementById('mode-daily'),
  freeBtn: document.getElementById('mode-free'),
  browseToggle: document.getElementById('browse-toggle'),
  browse: document.getElementById('browse'),
};

const STREAK_KEY = 'lexis-atlas-streak';
const LEADERBOARD_KEY = 'lexis-atlas-best-rounds';
const DAILY_KEY = 'lexis-atlas-daily';
const FOUND_KEY = 'lexis-atlas-found';
let game = null;
let activeSuggestion = 0;
let currentMatches = [];
let suggestionArmed = false; // true only after ↑↓ navigation: Enter then takes the highlighted word
let leaderboardHighlight = -1;
let giveUpArmed = false;
let browseOpen = false;

/** Forget any half-typed suggestion state, so Enter can never play a stale word. */
function clearSuggestions() {
  currentMatches = [];
  activeSuggestion = 0;
  suggestionArmed = false;
  renderSuggestions(els.suggestions, [], 0);
}

// Screenshot scenes (?shot=) stage a lived-in profile in memory only, so
// opening one can never overwrite a real player's saved data.
let leaderboardOverride = null;
let foundOverride = null;
let streakOverride = null;

/** Your five best rounds on this device: { word, score, guesses, elapsedMs, mode }. */
function loadLeaderboard() {
  if (leaderboardOverride) return leaderboardOverride;
  try {
    const parsed = JSON.parse(localStorage.getItem(LEADERBOARD_KEY));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** File a finished win into the best-rounds list; returns its rank index or -1. */
function recordWin(game) {
  const board = loadLeaderboard();
  const entry = {
    word: game.target.word,
    score: game.score,
    guesses: game.guesses.length,
    elapsedMs: game.elapsedMs,
    mode: game.mode === 'daily' ? 'Daily' : 'Free Play',
  };
  board.push(entry);
  board.sort((a, b) => b.score - a.score);
  const trimmed = board.slice(0, 5);
  try { localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(trimmed)); } catch { /* private mode */ }
  return trimmed.indexOf(entry);
}

/** Words this player has ever found: their personal atlas collection. */
function loadFound() {
  if (foundOverride) return new Set(foundOverride);
  try {
    const parsed = JSON.parse(localStorage.getItem(FOUND_KEY));
    return new Set(Array.isArray(parsed) ? parsed.filter((w) => WORD_BY_NAME.has(w)) : []);
  } catch {
    return new Set();
  }
}

/** Chart a found word in the collection; reports whether it is new and the total. */
function recordFound(word) {
  const found = loadFound();
  const isNew = !found.has(word);
  if (isNew) {
    found.add(word);
    try { localStorage.setItem(FOUND_KEY, JSON.stringify([...found])); } catch { /* private mode */ }
  }
  return { isNew, count: found.size };
}

function todayText() {
  return new Date().toISOString().slice(0, 10);
}

/** The daily streak, kept between visits: { lastWonDate, count }. */
function loadStreak() {
  try {
    return JSON.parse(localStorage.getItem(STREAK_KEY)) || { lastWonDate: null, count: 0 };
  } catch {
    return { lastWonDate: null, count: 0 };
  }
}

function recordDailyWin() {
  const streak = loadStreak();
  const today = todayText();
  if (streak.lastWonDate === today) return streak.count;
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  streak.count = streak.lastWonDate === yesterday ? streak.count + 1 : 1;
  streak.lastWonDate = today;
  try { localStorage.setItem(STREAK_KEY, JSON.stringify(streak)); } catch { /* private mode */ }
  return streak.count;
}

function currentStreak() {
  if (streakOverride != null) return streakOverride;
  const streak = loadStreak();
  const today = todayText();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  return streak.lastWonDate === today || streak.lastWonDate === yesterday ? streak.count : 0;
}

/**
 * The daily round is one attempt, kept between visits: guesses, hints and
 * the outcome persist, so reloading or pressing New game can never quietly
 * erase a bad start or replay a revealed word.
 */
function saveDaily() {
  if (game.mode !== 'daily') return;
  // Bank the clock as it stands, so refreshing can never restart it at zero
  // and farm the speed bonus; time away from the page simply does not count.
  const elapsedMs = game.elapsedMs ?? (game.startedAt != null ? Date.now() - game.startedAt : 0);
  const record = {
    date: todayText(),
    guesses: game.guesses.map((g) => g.word),
    hintsUsed: game.hintsUsed,
    status: game.status,
    elapsedMs,
  };
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(record)); } catch { /* private mode */ }
}

function loadDaily() {
  try {
    const record = JSON.parse(localStorage.getItem(DAILY_KEY));
    return record && record.date === todayText() ? record : null;
  } catch {
    return null;
  }
}

/** Rebuild today's daily round from its saved record, or start it fresh. */
function restoreDaily() {
  const target = dailyTarget(todayText());
  const record = loadDaily();
  // Resume the banked clock where it left off, never back at zero.
  const resumedStart = Date.now() - (record?.elapsedMs ?? 0);
  const restored = createGame(target, 'daily', { now: resumedStart });
  if (record) {
    restored.hintsUsed = { ...record.hintsUsed };
    for (const word of record.guesses) submitGuess(restored, word);
    if (record.status === 'given-up' && restored.status === 'playing') giveUp(restored);
    if (restored.status !== 'playing') restored.elapsedMs = record.elapsedMs;
    if (restored.status === 'won') {
      // The replay scored the win before the banked clock was applied;
      // recompute so the restored end screen keeps its speed bonus.
      restored.scoreBreakdown = scoreBreakdownFor(restored);
      restored.score = scoreForWin(restored);
      restored.atlasCount = loadFound().size;
      restored.streakCount = currentStreak();
    }
  }
  return restored;
}

window.addEventListener('beforeunload', () => { if (game) saveDaily(); });

/** Redraw everything the round touches. */
function refresh() {
  renderAtlas(els.svg, game);
  renderHistory(els.history, game);
  renderGuessPips(els.pips, game);
  renderCandidates(els.candidates, game);
  renderHeader(els, game, currentStreak(), loadFound().size);
  if (browseOpen) renderBrowse(els.browse, game, loadFound());
  els.hintCompass.disabled = game.status !== 'playing' || Boolean(game.hintsUsed.compass) || game.guesses.length === 0;
  els.hintZone.disabled = game.status !== 'playing' || game.hintsUsed.zone;
  els.hintLetter.disabled = game.status !== 'playing' || game.hintsUsed.letter;
  els.giveUp.disabled = game.status !== 'playing';
  els.input.disabled = game.status !== 'playing';
  if (game.status !== 'playing') {
    clearSuggestions();
    renderEndScreen(els.endPanel, game, loadLeaderboard(), leaderboardHighlight);
    wireEndButtons();
  } else {
    els.endPanel.hidden = true;
  }
  updateTimer();
}

/** The round clock beside the guess pips. */
function updateTimer() {
  if (!els.timer || !game) return;
  const elapsed = game.elapsedMs ?? (game.startedAt != null ? Date.now() - game.startedAt : 0);
  els.timer.textContent = `⏱ ${formatElapsed(elapsed)}`;
}

setInterval(updateTimer, 500);

function wireEndButtons() {
  const again = document.getElementById('play-again');
  const copy = document.getElementById('copy-result');
  // A finished daily stays finished: Play again deals a free round instead.
  if (again) again.addEventListener('click', () => startRound(game.mode === 'daily' ? 'free' : game.mode));
  if (copy) copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareText(game));
      showMessage(els.message, 'Result copied — paste it anywhere to brag.', 'good');
    } catch {
      showMessage(els.message, shareText(game), 'info');
    }
  });
}

/** Start a round in the given mode ('daily' restores today's attempt). */
function startRound(mode) {
  if (mode === 'daily') {
    game = restoreDaily();
  } else {
    const pool = targetPool(false);
    game = createGame(pool[Math.floor(Math.random() * pool.length)], 'free', { now: Date.now() });
  }
  leaderboardHighlight = -1;
  giveUpArmed = false;
  els.dailyBtn.classList.toggle('mode-active', mode === 'daily');
  els.freeBtn.classList.toggle('mode-active', mode === 'free');
  els.input.value = '';
  clearSuggestions();
  if (game.status !== 'playing') {
    showMessage(els.message, `Today's atlas is settled — the word was ${game.target.word}. A new one hides at midnight UTC; Free Play is open.`, 'info');
  } else if (game.guesses.length > 0) {
    showMessage(els.message, `Welcome back — today's word is still hiding, ${12 - game.guesses.length} guesses left.`, 'info');
  } else {
    showMessage(els.message, mode === 'daily'
      ? `Today's word is hiding somewhere on the atlas. Twelve guesses — make your rings count.`
      : 'A new word is hiding. Twelve guesses — spread your first rings wide.', 'info');
  }
  refresh();
  els.input.focus();
}

/** Play the word in the input (or a clicked candidate chip). */
function playGuess(word) {
  const result = submitGuess(game, word, Date.now());
  if (!result.ok) {
    showMessage(els.message, result.reason, 'bad');
    refuseThud();
    els.input.classList.remove('shake');
    void els.input.offsetWidth; // restart the shake animation
    els.input.classList.add('shake');
    return;
  }
  const { guess } = result;
  els.input.value = '';
  clearSuggestions();
  giveUpArmed = false;
  saveDaily();
  if (guess.correct) {
    winChime();
    if (game.mode === 'daily') game.streakCount = recordDailyWin();
    const charted = recordFound(game.target.word);
    game.newAtlasEntry = charted.isNew;
    game.atlasCount = charted.count;
    leaderboardHighlight = recordWin(game);
    showMessage(els.message, feedbackLine(game, guess), 'good');
  } else {
    guessBlip(guess.closeness);
    showMessage(els.message, game.status === 'lost'
      ? `Out of guesses. The word was ${game.target.word}.`
      : feedbackLine(game, guess), guess.closeness >= 65 ? 'good' : 'info');
  }
  refresh();
}

/** Charted words matching the typed text, closest matches first. */
function findMatches(text) {
  const needle = text.trim().toLowerCase();
  if (!needle) return [];
  const guessed = new Set(game.guesses.map((g) => g.word));
  return WORDS
    .map(([word]) => WORD_BY_NAME.get(word))
    .filter((record) => record.word.includes(needle) && !guessed.has(record.word))
    .sort((a, b) => (a.word.startsWith(needle) ? 0 : 1) - (b.word.startsWith(needle) ? 0 : 1) || a.word.localeCompare(b.word))
    .slice(0, 7);
}

els.input.addEventListener('input', () => {
  currentMatches = findMatches(els.input.value);
  activeSuggestion = 0;
  suggestionArmed = false; // typing disarms: Enter now means "the word I typed"
  renderSuggestions(els.suggestions, currentMatches, activeSuggestion);
});

els.input.addEventListener('keydown', (event) => {
  if (event.isComposing) return; // IME candidate confirmation is not a guess
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (currentMatches.length === 0) return;
    activeSuggestion = (activeSuggestion + (event.key === 'ArrowDown' ? 1 : -1) + currentMatches.length) % currentMatches.length;
    suggestionArmed = true;
    renderSuggestions(els.suggestions, currentMatches, activeSuggestion);
  } else if (event.key === 'Enter') {
    const typed = els.input.value.trim().toLowerCase();
    if (WORD_BY_NAME.has(typed)) {
      playGuess(typed);
    } else if (suggestionArmed && currentMatches[activeSuggestion]) {
      playGuess(currentMatches[activeSuggestion].word);
    } else if (typed) {
      // Never burn a guess on a half-typed word: point at the suggestions.
      showMessage(els.message, `“${typed}” is not charted — pick a suggestion with ↑↓ then Enter, or click one.`, 'bad');
      refuseThud();
      els.input.classList.remove('shake');
      void els.input.offsetWidth;
      els.input.classList.add('shake');
    }
  } else if (event.key === 'Escape') {
    els.input.value = '';
    clearSuggestions();
  }
});

els.suggestions.addEventListener('click', (event) => {
  const item = event.target.closest('[data-word]');
  if (item) playGuess(item.dataset.word);
});

els.candidates.addEventListener('click', (event) => {
  const chip = event.target.closest('[data-word]');
  if (chip) playGuess(chip.dataset.word);
});

// Candidate dots on the map are guesses waiting to happen.
els.svg.addEventListener('click', (event) => {
  const dot = event.target.closest('[data-word]');
  if (dot) playGuess(dot.dataset.word);
});

els.browseToggle.addEventListener('click', () => {
  browseOpen = !browseOpen;
  els.browse.hidden = !browseOpen;
  els.history.hidden = browseOpen;
  els.browseToggle.textContent = browseOpen ? 'Show rings' : 'Browse words';
  if (browseOpen) renderBrowse(els.browse, game, loadFound());
});

els.browse.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-browse-word]');
  if (!btn) return;
  els.input.value = btn.dataset.browseWord;
  currentMatches = findMatches(els.input.value);
  activeSuggestion = 0;
  suggestionArmed = false;
  renderSuggestions(els.suggestions, currentMatches, activeSuggestion);
  els.input.focus();
});

els.hintCompass.addEventListener('click', () => {
  const text = applyHint(game, 'compass');
  if (text) { saveDaily(); showMessage(els.message, `${text} (−100 points)`, 'info'); refresh(); }
});

els.hintZone.addEventListener('click', () => {
  const text = applyHint(game, 'zone');
  if (text) { saveDaily(); showMessage(els.message, `${text} (−150 points)`, 'info'); refresh(); }
});

els.hintLetter.addEventListener('click', () => {
  const text = applyHint(game, 'letter');
  if (text) { saveDaily(); showMessage(els.message, `${text} (−200 points)`, 'info'); refresh(); }
});

els.giveUp.addEventListener('click', () => {
  if (!giveUpArmed) {
    giveUpArmed = true;
    els.giveUp.textContent = 'Sure? Click again';
    setTimeout(() => { giveUpArmed = false; els.giveUp.textContent = 'Give up'; }, 3000);
    return;
  }
  giveUpArmed = false;
  els.giveUp.textContent = 'Give up';
  giveUp(game, Date.now());
  saveDaily();
  showMessage(els.message, `The word was ${game.target.word}. The atlas keeps its secrets another day.`, 'info');
  refresh();
});

els.newGame.addEventListener('click', () => {
  if (game.mode === 'daily' && game.status === 'playing' && game.guesses.length > 0) {
    showMessage(els.message, 'One atlas a day — today\'s round keeps its rings. Free Play deals a fresh word any time.', 'info');
    return;
  }
  startRound(game.mode === 'daily' && game.status !== 'playing' ? 'free' : game.mode);
});
els.dailyBtn.addEventListener('click', () => startRound('daily'));
els.freeBtn.addEventListener('click', () => startRound('free'));

// Boot: a screenshot scene when ?shot= asks for one, else today's daily word.
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  game = stageShot(shotName);
  // A lived-in profile for the screenshots, held in memory only: a streak,
  // an atlas collection, and (for the win scene) a best-rounds list.
  streakOverride = 4;
  foundOverride = ['rainbow', 'rocket', 'penguin', 'dog', 'cake', 'ocean'];
  if (shotName === 'win') {
    foundOverride.push(game.target.word);
    game.newAtlasEntry = true;
    game.atlasCount = foundOverride.length;
    leaderboardOverride = [
      { word: game.target.word, score: game.score, guesses: game.guesses.length, elapsedMs: game.elapsedMs, mode: 'Free Play' },
      { word: 'rainbow', score: 845, guesses: 6, elapsedMs: 132000, mode: 'Daily' },
      { word: 'rocket', score: 790, guesses: 7, elapsedMs: 204000, mode: 'Free Play' },
      { word: 'penguin', score: 655, guesses: 9, elapsedMs: 261000, mode: 'Daily' },
    ];
    leaderboardHighlight = 0;
  }
  els.dailyBtn.classList.remove('mode-active');
  els.freeBtn.classList.add('mode-active');
  if (shotName === 'how') {
    // Mid-typing frame: next guess ready, feedback readable, ring on the map.
    els.input.value = 'cake';
    currentMatches = findMatches('cake');
    renderSuggestions(els.suggestions, currentMatches, 0);
    els.suggestions.hidden = true;
    const first = game.guesses[0];
    showMessage(els.message, feedbackLine(game, first), 'info');
  } else if (shotName === 'play') {
    // The compass hint at work: its bearing just narrowed five words to two.
    const text = applyHint(game, 'compass');
    showMessage(els.message, `${text} (−100 points)`, 'info');
  } else if (game.guesses.length > 0) {
    const last = game.guesses[game.guesses.length - 1];
    showMessage(els.message, feedbackLine(game, last), last.correct ? 'good' : 'info');
  }
  refresh();
} else {
  startRound('daily');
}
