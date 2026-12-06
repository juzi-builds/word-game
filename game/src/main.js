// Boot and wiring: input, suggestions, modes, hints, the daily streak, and
// keeping the map and panels in step with the round. The rules live in
// game-state.js; this file only connects them to the page.

import { WORDS, WORD_BY_NAME, dailyTarget, targetPool, zoneById } from './atlas-data.js';
import { applyHint, bestGuess, createGame, dailyQuest, feedbackLine, formatElapsed, giveUp, questDone, scoreBreakdownFor, scoreForWin, submitGuess } from './game-state.js';
import { renderAtlas } from './map-view.js';
import { blitzShareText, renderArchive, renderBlitzEnd, renderBrowse, renderCandidates, renderEndScreen, renderGuessPips, renderHeader, renderHistory, renderStats, renderSuggestions, shareText, showMessage } from './ui.js';
import { guessBlip, refuseThud, tickBlip, winChime } from './sound.js';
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
  blitzBtn: document.getElementById('mode-blitz'),
  blitzStatus: document.getElementById('blitz-status'),
  questLine: document.getElementById('quest-line'),
  browseToggle: document.getElementById('browse-toggle'),
  browse: document.getElementById('browse'),
  hardToggle: document.getElementById('hard-toggle'),
  statsBtn: document.getElementById('stats-btn'),
  archiveBtn: document.getElementById('archive-btn'),
  statsPanel: document.getElementById('stats-panel'),
  archivePanel: document.getElementById('archive-panel'),
};

const STREAK_KEY = 'lexis-atlas-streak';
const LEADERBOARD_KEY = 'lexis-atlas-best-rounds';
const DAILY_KEY = 'lexis-atlas-daily';
const FOUND_KEY = 'lexis-atlas-found';
const BLITZ_KEY = 'lexis-atlas-blitz-best';
const STATS_KEY = 'lexis-atlas-stats';
const HARD_KEY = 'lexis-atlas-hard';
const BLITZ_MS = 180_000;
// Staging aid in the ?shot= family: ?blitz-ms= shortens the sprint so
// automated tests can exercise the time-out path.
const blitzMsOverride = (() => {
  const value = Number(new URLSearchParams(location.search).get('blitz-ms'));
  return value > 0 ? value : null;
})();
let blitz = null; // { endsAt, score, found, used, over, partial, partialWord, newBest }
let blitzTickSecond = -1;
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
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry) => entry && typeof entry.word === 'string'
      && Number.isFinite(entry.score) && Number.isFinite(entry.guesses));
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
  if (!shotName) {
    try { localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(trimmed)); } catch { /* private mode */ }
  }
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
    // Screenshot stagings play with a fixture collection: never write it over the real one.
    if (!shotName) {
      try { localStorage.setItem(FOUND_KEY, JSON.stringify([...found])); } catch { /* private mode */ }
    }
  }
  return { isNew, count: found.size };
}

function todayText() {
  return new Date().toISOString().slice(0, 10);
}

/** Hard mode preference: candidate dots and chips stay hidden for +100. */
let hardMode = (() => {
  try { return localStorage.getItem(HARD_KEY) === '1'; } catch { return false; }
})();

/** Lifetime surveyor stats, kept between visits. */
function loadStats() {
  const clean = (value) => (Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);
  try {
    const parsed = JSON.parse(localStorage.getItem(STATS_KEY)) || {};
    return {
      played: clean(parsed.played),
      won: Math.min(clean(parsed.won), clean(parsed.played)),
      guessesTotal: clean(parsed.guessesTotal),
      bestScore: clean(parsed.bestScore),
      questsDone: clean(parsed.questsDone),
    };
  } catch {
    return { played: 0, won: 0, guessesTotal: 0, bestScore: 0, questsDone: 0 };
  }
}

/** Fold a finished daily/free round into the lifetime stats, once. */
function recordRoundEnd() {
  if (game.statsRecorded || game.mode === 'blitz' || game.archive || shotName) return;
  game.statsRecorded = true;
  const stats = loadStats();
  stats.played += 1;
  if (game.status === 'won') {
    stats.won += 1;
    stats.guessesTotal += game.guesses.length;
    stats.bestScore = Math.max(stats.bestScore, game.score);
    if (game.mode === 'daily' && game.questDone) stats.questsDone += 1;
  }
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch { /* private mode */ }
}

/** The last seven daily words before today, newest first. */
function archiveEntries() {
  const entries = [];
  for (let back = 1; back <= 7; back += 1) {
    const date = new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
    const target = dailyTarget(date);
    entries.push({ date, word: target.word, zone: zoneById(target.zone).name });
  }
  return entries;
}

function closeInfoPanels() {
  els.statsPanel.hidden = true;
  els.archivePanel.hidden = true;
}

/** The daily streak, kept between visits: { lastWonDate, count }. */
function loadStreak() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STREAK_KEY));
    if (!parsed || typeof parsed !== 'object') return { lastWonDate: null, count: 0 };
    return {
      lastWonDate: typeof parsed.lastWonDate === 'string' ? parsed.lastWonDate : null,
      count: Number.isFinite(parsed.count) && parsed.count > 0 ? Math.floor(parsed.count) : 0,
    };
  } catch {
    return { lastWonDate: null, count: 0 };
  }
}

function recordDailyWin(dateText) {
  const streak = loadStreak();
  const today = dateText || todayText();
  if (streak.lastWonDate === today) return streak.count;
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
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
  if (game.mode !== 'daily' || shotName) return;
  // Bank the clock as it stands, so refreshing can never restart it at zero
  // and farm the speed bonus; time away from the page simply does not count.
  const elapsedMs = game.elapsedMs ?? (game.startedAt != null ? Date.now() - game.startedAt : 0);
  const record = {
    date: game.dateText || todayText(),
    guesses: game.guesses.map((g) => g.word),
    hintsUsed: game.hintsUsed,
    status: game.status,
    elapsedMs,
    hard: game.hard,
  };
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(record)); } catch { /* private mode */ }
}

function loadDaily() {
  try {
    const record = JSON.parse(localStorage.getItem(DAILY_KEY));
    if (!record || record.date !== todayText()) return null;
    // A damaged record must never brick the daily: keep only well-formed parts.
    const guesses = Array.isArray(record.guesses)
      ? record.guesses.filter((w) => typeof w === 'string' && WORD_BY_NAME.has(w))
      : [];
    const rawHints = record.hintsUsed && typeof record.hintsUsed === 'object' ? record.hintsUsed : {};
    const rawCompass = rawHints.compass;
    const compass = rawCompass && WORD_BY_NAME.has(rawCompass.anchor)
      && [-1, 0, 1].includes(rawCompass.dxSign) && [-1, 0, 1].includes(rawCompass.dySign)
      ? { anchor: rawCompass.anchor, dxSign: rawCompass.dxSign, dySign: rawCompass.dySign }
      : null;
    const elapsed = Number(record.elapsedMs);
    return {
      date: record.date,
      guesses,
      hintsUsed: { zone: Boolean(rawHints.zone), letter: Boolean(rawHints.letter), compass },
      status: ['playing', 'won', 'lost', 'given-up'].includes(record.status) ? record.status : 'playing',
      elapsedMs: Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0,
      hard: Boolean(record.hard),
    };
  } catch {
    return null;
  }
}

/** Rebuild today's daily round from its saved record, or start it fresh. */
function restoreDaily() {
  const dateText = todayText();
  const target = dailyTarget(dateText);
  const record = loadDaily();
  // Resume the banked clock where it left off, never back at zero.
  const resumedStart = Date.now() - (record?.elapsedMs ?? 0);
  // A record from before hard mode existed keeps its original terms.
  const restored = createGame(target, 'daily', { now: resumedStart, hard: record ? Boolean(record.hard) : hardMode });
  // Pin the round to its date: a round straddling UTC midnight still saves,
  // streaks and quests against the day it started.
  restored.dateText = dateText;
  if (record) {
    try {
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
        const quest = dailyQuest(dateText);
        restored.questText = quest.text;
        restored.questDone = questDone(restored, quest);
      }
    } catch {
      // A record that cannot be replayed starts the day fresh instead of bricking it.
      const fresh = createGame(target, 'daily', { now: Date.now(), hard: hardMode });
      fresh.dateText = dateText;
      return fresh;
    }
  }
  return restored;
}

window.addEventListener('beforeunload', () => { if (game) saveDaily(); });

/** The best blitz on this device, or null. */
function loadBlitzBest() {
  try {
    const best = JSON.parse(localStorage.getItem(BLITZ_KEY) || 'null');
    return best && Number.isFinite(best.score) && best.score >= 0
      ? { score: Math.floor(best.score), words: Number.isFinite(best.words) ? Math.floor(best.words) : 0 }
      : null;
  } catch {
    return null;
  }
}

/** Deal the next blitz word: a fresh tier-1 target, never a repeat. */
function dealBlitzWord() {
  const pool = targetPool(true).filter((entry) => !blitz.used.has(entry.word));
  const target = pool[Math.floor(Math.random() * pool.length)];
  blitz.used.add(target.word);
  blitz.dealt = (blitz.dealt || 0) + 1;
  return createGame(target, 'blitz', { now: Date.now(), hard: hardMode });
}

/** Time's up: bank partial credit for the word in progress and close the sprint. */
function endBlitz() {
  blitz.over = true;
  const best = bestGuess(game);
  blitz.partial = best ? Math.round(best.closeness / 2) : 0;
  blitz.partialWord = game.target.word;
  blitz.score += blitz.partial;
  closeInfoPanels(); // the sprint's end screen outranks any open panel
  const stored = loadBlitzBest();
  blitz.newBest = !stored || blitz.score > stored.score;
  if (blitz.newBest && !shotName) {
    try {
      localStorage.setItem(BLITZ_KEY, JSON.stringify({ score: blitz.score, words: blitz.found.length }));
    } catch { /* private mode: the sprint still counts for this visit */ }
  }
  showMessage(els.message, `Time! The sprint ends at ${blitz.score} points.`, 'info');
  refresh();
}

/** Redraw everything the round touches. */
function refresh() {
  renderAtlas(els.svg, game);
  renderHistory(els.history, game);
  renderGuessPips(els.pips, game);
  renderCandidates(els.candidates, game);
  renderHeader(els, game, currentStreak(), loadFound().size);
  if (blitz && game.mode === 'blitz') {
    // In a sprint the craft chips would promise points blitz does not pay:
    // show the sprint's own numbers instead.
    els.bonus.textContent = `⚡ ${blitz.score} pts`;
    els.trail.textContent = `${blitz.found.length} charted`;
    els.trail.classList.remove('trail-live');
  }
  if (browseOpen) renderBrowse(els.browse, game, loadFound());
  const inBlitz = Boolean(blitz) && game.mode === 'blitz';
  els.blitzStatus.hidden = !inBlitz;
  els.questLine.hidden = game.mode !== 'daily';
  if (game.mode === 'daily') {
    const quest = dailyQuest(game.dateText || todayText());
    els.questLine.dataset.quest = quest.id;
    els.questLine.innerHTML = game.status === 'won'
      ? (questDone(game, quest) ? `<strong>★ Quest complete</strong> — ${quest.text}!` : `Quest missed — today asked: ${quest.text}.`)
      : game.status === 'playing'
        ? `<strong>★ Today's quest:</strong> ${quest.text}.`
        : `Today's quest was: ${quest.text}.`;
  }
  if (inBlitz) {
    els.blitzStatus.textContent = blitz.over
      ? `⚡ Blitz over · Score ${blitz.score}`
      : `⚡ Blitz · Word ${blitz.dealt || 1} · Score ${blitz.score} · ${blitz.found.length} found`;
  }
  els.hintCompass.disabled = inBlitz || game.status !== 'playing' || Boolean(game.hintsUsed.compass) || game.guesses.length === 0;
  els.hintZone.disabled = inBlitz || game.status !== 'playing' || game.hintsUsed.zone;
  els.hintLetter.disabled = inBlitz || game.status !== 'playing' || game.hintsUsed.letter;
  els.giveUp.textContent = inBlitz && !blitz.over ? 'Skip word' : 'Give up';
  els.giveUp.disabled = game.status !== 'playing' || (inBlitz && blitz.over);
  els.input.disabled = game.status !== 'playing' || (inBlitz && blitz.over);
  if (inBlitz && blitz.over) {
    clearSuggestions();
    renderBlitzEnd(els.endPanel, blitz, loadBlitzBest(), loadFound().size);
    wireEndButtons();
  } else if (game.status !== 'playing') {
    clearSuggestions();
    renderEndScreen(els.endPanel, game, loadLeaderboard(), leaderboardHighlight);
    wireEndButtons();
  } else {
    els.endPanel.hidden = true;
  }
  updateTimer();
}

/** The round clock beside the guess pips (a countdown in blitz). */
function updateTimer() {
  if (!els.timer || !game) return;
  if (blitz && game.mode === 'blitz' && !blitz.over) {
    const remaining = blitz.endsAt - Date.now();
    if (remaining <= 0) {
      endBlitz();
      return;
    }
    els.timer.textContent = `⏱ ${formatElapsed(remaining)}`;
    els.timer.classList.toggle('low', remaining < 30_000);
    const second = Math.ceil(remaining / 1000);
    if (second <= 5 && second !== blitzTickSecond) {
      blitzTickSecond = second;
      tickBlip();
    }
    return;
  }
  if (blitz && game.mode === 'blitz' && blitz.over) {
    els.timer.classList.remove('low');
    els.timer.textContent = '⏱ 0:00';
    return;
  }
  els.timer.classList.remove('low');
  const elapsed = game.elapsedMs ?? (game.startedAt != null ? Date.now() - game.startedAt : 0);
  els.timer.textContent = `⏱ ${formatElapsed(elapsed)}`;
}

setInterval(updateTimer, 500);

let endFocusGame = null;
function wireEndButtons() {
  const again = document.getElementById('play-again');
  const copy = document.getElementById('copy-result');
  // Land keyboard focus on Play again when a round ends (once per round).
  // Deferred a frame: focusing synchronously would let the very Enter that
  // submitted the winning guess activate the button and restart the round.
  if (again && endFocusGame !== game) {
    endFocusGame = game;
    requestAnimationFrame(() => again.focus());
  }
  // A finished daily stays finished: Play again deals a free round instead.
  if (again) again.addEventListener('click', () => startRound(blitz && blitz.over ? 'blitz' : game.mode === 'daily' ? 'free' : game.mode));
  if (copy) copy.addEventListener('click', async () => {
    const text = blitz && blitz.over ? blitzShareText(blitz, loadFound().size) : shareText(game);
    try {
      await navigator.clipboard.writeText(text);
      showMessage(els.message, 'Result copied — paste it anywhere to brag.', 'good');
    } catch {
      showMessage(els.message, text, 'info');
    }
  });
}

/** Mark the active mode button, visually and for assistive tech. */
function setModeButtons(mode) {
  for (const [button, name] of [[els.dailyBtn, 'daily'], [els.freeBtn, 'free'], [els.blitzBtn, 'blitz']]) {
    const active = name === mode;
    button.classList.toggle('mode-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
}

/** Start a round in the given mode ('daily' restores today's attempt). */
function startRound(mode) {
  if (mode === 'blitz') {
    blitz = {
      endsAt: Date.now() + (blitzMsOverride ?? BLITZ_MS),
      score: 0,
      found: [],
      used: new Set(),
      over: false,
      partial: 0,
      partialWord: null,
      newBest: false,
    };
    blitzTickSecond = -1;
    game = dealBlitzWord();
  } else if (mode === 'daily') {
    blitz = null;
    game = restoreDaily();
  } else {
    blitz = null;
    const pool = targetPool(false);
    game = createGame(pool[Math.floor(Math.random() * pool.length)], 'free', { now: Date.now(), hard: hardMode });
  }
  closeInfoPanels();
  leaderboardHighlight = -1;
  giveUpArmed = false;
  setModeButtons(mode);
  els.input.value = '';
  clearSuggestions();
  if (mode === 'blitz') {
    showMessage(els.message, 'Blitz! Three minutes — chart as many words as you can. Faster finds score more; hints rest.', 'info');
  } else if (game.status !== 'playing') {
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
  if (blitz && blitz.over) return; // the sprint is closed: chips and dots rest too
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
  if (blitz && game.mode === 'blitz' && !blitz.over) {
    if (guess.correct) {
      const points = 100 + 5 * (12 - game.guesses.length);
      blitz.score += points;
      blitz.found.push({ word: game.target.word, guesses: game.guesses.length, points });
      recordFound(game.target.word);
      winChime();
      const foundWord = game.target.word;
      game = dealBlitzWord();
      showMessage(els.message, `Found “${foundWord}”! +${points} — a new word is hiding…`, 'good');
    } else if (game.status === 'lost') {
      const lostWord = game.target.word;
      game = dealBlitzWord();
      showMessage(els.message, `Out of rings — that was “${lostWord}”. A new word is hiding…`, 'info');
    } else {
      guessBlip(guess.closeness);
      showMessage(els.message, feedbackLine(game, guess), guess.closeness >= 65 ? 'good' : 'info');
    }
    refresh();
    els.input.focus();
    return;
  }
  saveDaily();
  if (guess.correct) {
    winChime();
    if (game.mode === 'daily') {
      game.streakCount = recordDailyWin(game.dateText);
      const quest = dailyQuest(game.dateText || todayText());
      game.questText = quest.text;
      game.questDone = questDone(game, quest);
    }
    const charted = recordFound(game.target.word);
    game.newAtlasEntry = charted.isNew;
    game.atlasCount = charted.count;
    leaderboardHighlight = game.archive ? -1 : recordWin(game);
    recordRoundEnd();
    closeInfoPanels();
    showMessage(els.message, feedbackLine(game, guess), 'good');
  } else {
    guessBlip(guess.closeness);
    if (game.status === 'lost') { recordRoundEnd(); closeInfoPanels(); }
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
    // First arrow press arms an end of the list; later presses move.
    activeSuggestion = !suggestionArmed
      ? (event.key === 'ArrowDown' ? 0 : currentMatches.length - 1)
      : (activeSuggestion + (event.key === 'ArrowDown' ? 1 : -1) + currentMatches.length) % currentMatches.length;
    suggestionArmed = true;
    renderSuggestions(els.suggestions, currentMatches, activeSuggestion, true);
  } else if (event.key === 'Enter') {
    event.preventDefault(); // the guess is ours; never let Enter fall through to a focused button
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

// A click-guess re-renders the chips/dots under the cursor; swallow the
// second half of an accidental double-click so it cannot guess twice.
let lastClickGuessAt = 0;
function clickGuess(word, viaKeyboard = false) {
  const now = Date.now();
  if (now - lastClickGuessAt < 250) return;
  lastClickGuessAt = now;
  playGuess(word);
  // The guessed chip/dot is re-rendered away, dropping keyboard focus to
  // the body; hand it back to the guess box so typing can continue.
  if (viaKeyboard && game.status === 'playing') els.input.focus();
}

els.suggestions.addEventListener('click', (event) => {
  const item = event.target.closest('[data-word]');
  if (item) clickGuess(item.dataset.word, event.detail === 0);
});

els.candidates.addEventListener('click', (event) => {
  const chip = event.target.closest('[data-word]');
  if (chip) clickGuess(chip.dataset.word, event.detail === 0);
});

// Candidate dots on the map are guesses waiting to happen.
els.svg.addEventListener('click', (event) => {
  const dot = event.target.closest('[data-word]');
  if (dot) clickGuess(dot.dataset.word, event.detail === 0);
});
els.svg.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const dot = event.target.closest?.('[data-word]');
  if (dot) {
    event.preventDefault();
    clickGuess(dot.dataset.word, true);
  }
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
  if (blitz && game.mode === 'blitz' && !blitz.over) {
    // In a sprint, giving up just skips to the next word.
    const skipped = game.target.word;
    game = dealBlitzWord();
    showMessage(els.message, `Skipped — that was “${skipped}”. A new word is hiding…`, 'info');
    refresh();
    els.input.focus();
    return;
  }
  if (!giveUpArmed) {
    giveUpArmed = true;
    els.giveUp.textContent = 'Sure? Click again';
    setTimeout(() => {
      giveUpArmed = false;
      els.giveUp.textContent = blitz && game.mode === 'blitz' && !blitz.over ? 'Skip word' : 'Give up';
    }, 3000);
    return;
  }
  giveUpArmed = false;
  els.giveUp.textContent = 'Give up';
  giveUp(game, Date.now());
  recordRoundEnd();
  closeInfoPanels();
  saveDaily();
  showMessage(els.message, `The word was ${game.target.word}. The atlas keeps its secrets another day.`, 'info');
  refresh();
});

els.newGame.addEventListener('click', () => {
  if (game.mode === 'daily' && game.status === 'playing' && game.guesses.length > 0) {
    // A round pinned to yesterday (started before UTC midnight) says so.
    const pinned = game.dateText && game.dateText !== todayText();
    showMessage(els.message, pinned
      ? `That round belongs to ${game.dateText} and keeps its rings — Daily Atlas deals today's word.`
      : 'One atlas a day — today\'s round keeps its rings. Free Play deals a fresh word any time.', 'info');
    return;
  }
  startRound(game.mode === 'daily' && game.status !== 'playing' ? 'free' : game.mode);
});
els.dailyBtn.addEventListener('click', () => startRound('daily'));
els.freeBtn.addEventListener('click', () => startRound('free'));
els.blitzBtn.addEventListener('click', () => startRound('blitz'));

// Hard mode: applies at once before the first ring, else from the next round
// (a round already surveyed with dots visible cannot claim the bonus).
els.hardToggle.checked = hardMode;
els.hardToggle.addEventListener('change', () => {
  const wanted = els.hardToggle.checked;
  if (game && game.status === 'playing' && game.guesses.length > 0 && wanted !== game.hard) {
    els.hardToggle.checked = game.hard;
    showMessage(els.message, 'Hard mode applies from the next round — this one keeps its dots.', 'info');
    return;
  }
  hardMode = wanted;
  try { localStorage.setItem(HARD_KEY, wanted ? '1' : '0'); } catch { /* private mode */ }
  if (game && game.status === 'playing') {
    game.hard = wanted;
    saveDaily();
    refresh();
  }
  showMessage(els.message, wanted
    ? 'Hard mode on: candidate dots and chips stay hidden. Win by rings alone for +100.'
    : 'Hard mode off: candidate dots are back.', 'info');
});

els.statsBtn.addEventListener('click', () => {
  const opening = els.statsPanel.hidden;
  closeInfoPanels();
  if (!opening) return;
  renderStats(els.statsPanel, {
    stats: loadStats(),
    found: loadFound(),
    streak: currentStreak(),
    blitzBest: loadBlitzBest(),
  });
  els.statsPanel.hidden = false;
  els.statsPanel.querySelector('#stats-close')?.addEventListener('click', closeInfoPanels);
});

els.archiveBtn.addEventListener('click', () => {
  const opening = els.archivePanel.hidden;
  closeInfoPanels();
  if (!opening) return;
  renderArchive(els.archivePanel, archiveEntries(), loadFound());
  els.archivePanel.hidden = false;
  els.archivePanel.querySelector('#archive-close')?.addEventListener('click', closeInfoPanels);
  els.archivePanel.querySelectorAll('.archive-play').forEach((button) => {
    button.addEventListener('click', () => startArchive(button.dataset.date));
  });
});

/** Replay a past daily word as a fresh free round. */
function startArchive(dateText) {
  blitz = null;
  game = createGame(dailyTarget(dateText), 'free', { now: Date.now(), hard: hardMode });
  game.archive = true; // a replay with the answer on show: charts the atlas, never the records
  closeInfoPanels();
  leaderboardHighlight = -1;
  giveUpArmed = false;
  setModeButtons('free');
  els.input.value = '';
  clearSuggestions();
  showMessage(els.message, `Archive daily ${dateText} — that day's word hides again. Twelve guesses.`, 'info');
  refresh();
  els.input.focus();
}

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
  setModeButtons(shotName === 'how' ? 'daily' : shotName === 'play' ? 'blitz' : 'free');
  if (shotName === 'how') {
    // Mid-typing frame: next guess ready, feedback readable, ring on the map.
    els.input.value = 'cake';
    currentMatches = findMatches('cake');
    renderSuggestions(els.suggestions, currentMatches, 0);
    els.suggestions.hidden = true;
    const first = game.guesses[0];
    showMessage(els.message, feedbackLine(game, first), 'info');
  } else if (shotName === 'play') {
    // A blitz mid-sprint: two words charted, the third nearly cornered.
    blitz = {
      endsAt: Date.now() + 84_000,
      score: 285,
      found: [
        { word: 'rocket', guesses: 4, points: 140 },
        { word: 'banana', guesses: 3, points: 145 },
      ],
      used: new Set(['rocket', 'banana', game.target.word]),
      dealt: 3,
      over: false,
      partial: 0,
      partialWord: null,
      newBest: false,
    };
    const last = game.guesses[game.guesses.length - 1];
    showMessage(els.message, feedbackLine(game, last), 'good');
  } else if (game.guesses.length > 0) {
    const last = game.guesses[game.guesses.length - 1];
    showMessage(els.message, feedbackLine(game, last), last.correct ? 'good' : 'info');
  }
  refresh();
} else {
  startRound('daily');
}
