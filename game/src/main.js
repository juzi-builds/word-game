// Boot and wiring: input, suggestions, modes, hints, the daily streak, and
// keeping the map and panels in step with the round. The rules live in
// game-state.js; this file only connects them to the page.

import { WORDS, WORD_BY_NAME, dailyTarget, targetPool } from './atlas-data.js';
import { applyHint, createGame, feedbackLine, formatElapsed, giveUp, submitGuess } from './game-state.js';
import { renderAtlas } from './map-view.js';
import { renderCandidates, renderEndScreen, renderGuessPips, renderHeader, renderHistory, renderSuggestions, shareText, showMessage } from './ui.js';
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
  timer: document.getElementById('round-timer'),
  hintZone: document.getElementById('hint-zone'),
  hintLetter: document.getElementById('hint-letter'),
  giveUp: document.getElementById('give-up'),
  newGame: document.getElementById('new-game'),
  dailyBtn: document.getElementById('mode-daily'),
  freeBtn: document.getElementById('mode-free'),
};

const STREAK_KEY = 'lexis-atlas-streak';
const LEADERBOARD_KEY = 'lexis-atlas-best-rounds';
let game = null;
let activeSuggestion = 0;
let currentMatches = [];
let leaderboardHighlight = -1;

/** Your five best rounds on this device: { word, score, guesses, elapsedMs, mode }. */
function loadLeaderboard() {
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
  const streak = loadStreak();
  const today = todayText();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  return streak.lastWonDate === today || streak.lastWonDate === yesterday ? streak.count : 0;
}

/** Redraw everything the round touches. */
function refresh() {
  renderAtlas(els.svg, game);
  renderHistory(els.history, game);
  renderGuessPips(els.pips, game);
  renderCandidates(els.candidates, game);
  renderHeader(els, game, currentStreak());
  els.hintZone.disabled = game.status !== 'playing' || game.hintsUsed.zone;
  els.hintLetter.disabled = game.status !== 'playing' || game.hintsUsed.letter;
  els.giveUp.disabled = game.status !== 'playing';
  els.input.disabled = game.status !== 'playing';
  if (game.status !== 'playing') {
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
  if (again) again.addEventListener('click', () => startRound(game.mode));
  if (copy) copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareText(game));
      showMessage(els.message, 'Result copied — paste it anywhere to brag.', 'good');
    } catch {
      showMessage(els.message, shareText(game), 'info');
    }
  });
}

/** Start a fresh round in the given mode ('daily' or 'free'). */
function startRound(mode) {
  const target = mode === 'daily'
    ? dailyTarget(todayText())
    : targetPool(false)[Math.floor(Math.random() * targetPool(false).length)];
  game = createGame(target, mode, { now: Date.now() });
  leaderboardHighlight = -1;
  els.dailyBtn.classList.toggle('mode-active', mode === 'daily');
  els.freeBtn.classList.toggle('mode-active', mode === 'free');
  els.input.value = '';
  renderSuggestions(els.suggestions, [], 0);
  showMessage(els.message, mode === 'daily'
    ? `Today's word is hiding somewhere on the atlas. Twelve guesses — make your rings count.`
    : 'A new word is hiding. Twelve guesses — spread your first rings wide.', 'info');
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
  renderSuggestions(els.suggestions, [], 0);
  if (guess.correct) {
    winChime();
    if (game.mode === 'daily') recordDailyWin();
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
  renderSuggestions(els.suggestions, currentMatches, activeSuggestion);
});

els.input.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (currentMatches.length === 0) return;
    activeSuggestion = (activeSuggestion + (event.key === 'ArrowDown' ? 1 : -1) + currentMatches.length) % currentMatches.length;
    renderSuggestions(els.suggestions, currentMatches, activeSuggestion);
  } else if (event.key === 'Enter') {
    const chosen = currentMatches[activeSuggestion]?.word || els.input.value;
    playGuess(chosen);
  } else if (event.key === 'Escape') {
    els.input.value = '';
    renderSuggestions(els.suggestions, [], 0);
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

els.hintZone.addEventListener('click', () => {
  const text = applyHint(game, 'zone');
  if (text) { showMessage(els.message, `${text} (−150 points)`, 'info'); refresh(); }
});

els.hintLetter.addEventListener('click', () => {
  const text = applyHint(game, 'letter');
  if (text) { showMessage(els.message, `${text} (−200 points)`, 'info'); refresh(); }
});

els.giveUp.addEventListener('click', () => {
  giveUp(game);
  showMessage(els.message, `The word was ${game.target.word}. The atlas keeps its secrets another day.`, 'info');
  refresh();
});

els.newGame.addEventListener('click', () => startRound(game.mode));
els.dailyBtn.addEventListener('click', () => startRound('daily'));
els.freeBtn.addEventListener('click', () => startRound('free'));

// Boot: a screenshot scene when ?shot= asks for one, else today's daily word.
const shotName = new URLSearchParams(location.search).get('shot');
if (shotName) {
  game = stageShot(shotName);
  if (shotName === 'win') {
    // A lived-in best-rounds list for the end screen, this round on top.
    const fixture = [
      { word: game.target.word, score: game.score, guesses: game.guesses.length, elapsedMs: game.elapsedMs, mode: 'Free Play' },
      { word: 'rainbow', score: 845, guesses: 6, elapsedMs: 132000, mode: 'Daily' },
      { word: 'volcano', score: 790, guesses: 7, elapsedMs: 204000, mode: 'Free Play' },
      { word: 'penguin', score: 655, guesses: 9, elapsedMs: 261000, mode: 'Daily' },
    ];
    try { localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(fixture)); } catch { /* ignore */ }
    leaderboardHighlight = 0;
  }
  els.dailyBtn.classList.remove('mode-active');
  els.freeBtn.classList.add('mode-active');
  if (shotName === 'how') {
    els.input.value = 'dog';
    currentMatches = findMatches('dog');
    renderSuggestions(els.suggestions, currentMatches, 0);
    showMessage(els.message, 'Type a charted word and press Enter. Its ring-band shows how far the hidden word is in meaning.', 'info');
  } else if (game.guesses.length > 0) {
    const last = game.guesses[game.guesses.length - 1];
    showMessage(els.message, feedbackLine(game, last), last.correct ? 'good' : 'info');
  }
  refresh();
  if (shotName === 'how') renderSuggestions(els.suggestions, currentMatches, 0);
} else {
  startRound('daily');
}
