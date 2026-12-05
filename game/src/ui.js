// Everything around the map: the guess history with its warmth bars, the
// cornered-words chips, the end-of-round panel, and the small readouts that
// tell a player exactly how the round is going.

import { zoneById } from './atlas-data.js';
import { MAX_GUESSES, bestGuess, ratingTitle, remainingCandidates, triangulationBonus, warmthWord } from './game-state.js';
import { ringColorForCloseness } from './map-view.js';

/** The guess history, closest first, each with a warmth bar and its zone. */
export function renderHistory(listEl, game) {
  listEl.replaceChildren();
  const sorted = [...game.guesses].sort((a, b) => b.closeness - a.closeness);
  for (const guess of sorted) {
    const item = document.createElement('li');
    item.className = 'history-row';
    const color = ringColorForCloseness(guess.closeness);
    item.innerHTML = `
      <span class="history-word">${guess.word}</span>
      <span class="history-zone">${zoneById(guess.zone).name}</span>
      <span class="history-bar"><span style="width:${guess.closeness}%;background:${color}"></span></span>
      <span class="history-score" style="color:${color}">${guess.closeness}% ${warmthWord(guess.closeness)}</span>`;
    listEl.appendChild(item);
  }
  if (sorted.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'history-empty';
    empty.textContent = 'No guesses yet. Drop your first ring — try a word from a far corner, like “dog” or “rocket”.';
    listEl.appendChild(empty);
  }
}

/** Twelve pips for the twelve guesses, spent ones dimmed. */
export function renderGuessPips(pipsEl, game) {
  pipsEl.replaceChildren();
  for (let i = 0; i < MAX_GUESSES; i += 1) {
    const pip = document.createElement('span');
    pip.className = i < game.guesses.length ? 'pip spent' : 'pip';
    pipsEl.appendChild(pip);
  }
}

/** The "words still possible" readout, with chips once the rings corner the word. */
export function renderCandidates(el, game) {
  el.replaceChildren();
  if (game.status !== 'playing') return;
  const candidates = remainingCandidates(game);
  const line = document.createElement('p');
  line.className = 'candidates-line';
  if (game.guesses.length === 0) {
    line.textContent = `${candidates.length} words are charted on this atlas. One of them is hiding.`;
    el.appendChild(line);
    return;
  }
  if (candidates.length <= 4) {
    line.innerHTML = candidates.length === 1
      ? `Still possible: <strong>1</strong> — <span class="cornered-inline">pinpointed, say it:</span>`
      : `Still possible: <strong>${candidates.length}</strong> — <span class="cornered-inline">cornered:</span>`;
  } else {
    line.innerHTML = `Words still inside every ring-band: <strong>${candidates.length}</strong>`;
  }
  el.appendChild(line);
  if (candidates.length <= 4) {
    const chips = document.createElement('div');
    chips.className = 'candidate-chips';
    for (const candidate of candidates) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'candidate-chip';
      chip.textContent = candidate.word;
      chip.dataset.word = candidate.word;
      chips.appendChild(chip);
    }
    el.appendChild(chips);
  }
}

/** The one-line message under the input: feedback, hints and gentle refusals. */
export function showMessage(el, text, kind = 'info') {
  el.textContent = text;
  el.className = `message message-${kind}`;
}

/** The score, streak and mode readouts in the header. */
export function renderHeader(els, game, streak) {
  els.modeLabel.textContent = game.mode === 'daily' ? 'Daily Atlas' : 'Free Play';
  els.streak.textContent = streak > 0 ? `🔥 ${streak}-day streak` : 'No streak yet';
  const best = bestGuess(game);
  els.best.textContent = best ? `Best: ${best.word} ${best.closeness}%` : 'Best: —';
  const bonus = triangulationBonus(game);
  els.bonus.textContent = bonus > 0 ? `Triangulation bonus +${bonus}` : 'Spread your first 3 guesses for +100';
  els.bonus.classList.toggle('bonus-on', bonus > 0);
}

/** The end-of-round panel: the word, the score, the title, and what to do next. */
export function renderEndScreen(panelEl, game) {
  const won = game.status === 'won';
  const zone = zoneById(game.target.zone);
  const progression = game.guesses.map((g) => `${g.word} ${g.closeness}%`).join(' → ');
  panelEl.innerHTML = `
    <h2>${won ? '🎉 Word found!' : 'The word slips away…'}</h2>
    <p class="end-word">The hidden word was <strong>${game.target.word}</strong>, in ${zone.name}.</p>
    <p class="end-stats">${won
      ? `Found in ${game.guesses.length} ${game.guesses.length === 1 ? 'guess' : 'guesses'} · Score <strong>${game.score}</strong> · ${ratingTitle(game)}`
      : `Best guess: ${bestGuess(game) ? `${bestGuess(game).word} at ${bestGuess(game).closeness}%` : 'none'}`}</p>
    <p class="end-path">${progression}</p>
    <div class="end-actions">
      <button type="button" id="play-again" class="primary-btn">Play again</button>
      <button type="button" id="copy-result" class="ghost-btn">Copy result</button>
    </div>`;
  panelEl.hidden = false;
}

/** The shareable result text, copied by the end screen's button. */
export function shareText(game) {
  const rings = game.guesses.map((g) => (g.correct ? '⭐' : g.closeness >= 80 ? '🔴' : g.closeness >= 50 ? '🟠' : '🔵')).join('');
  return `Lexis Atlas ${game.mode === 'daily' ? '(daily)' : ''} — ${game.status === 'won' ? `found “${game.target.word}” in ${game.guesses.length}` : `missed “${game.target.word}”`}\n${rings}\nScore ${game.score} · ${ratingTitle(game)}`;
}

/** Suggestion rows under the input: charted words matching what was typed. */
export function renderSuggestions(listEl, matches, activeIndex) {
  listEl.replaceChildren();
  matches.forEach((match, index) => {
    const item = document.createElement('li');
    item.className = index === activeIndex ? 'suggestion active' : 'suggestion';
    item.dataset.word = match.word;
    item.innerHTML = `<span>${match.word}</span><span class="suggestion-zone">${zoneById(match.zone).name}</span>`;
    listEl.appendChild(item);
  });
  listEl.hidden = matches.length === 0;
}
