// Everything around the map: the guess history with its warmth bars, the
// cornered-words chips, the end-of-round panel, and the small readouts that
// tell a player exactly how the round is going.

import { WORDS, ZONES, zoneById } from './atlas-data.js';
import { MAX_GUESSES, bestGuess, formatElapsed, ratingTitle, remainingCandidates, triangulationBonus, warmthWord } from './game-state.js';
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
      <span class="history-word">${guess.word}${guess.trailStep > 0 ? ` <span class="history-trail">🔥×${guess.trailStep}</span>` : ''}</span>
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
  const left = MAX_GUESSES - game.guesses.length;
  pipsEl.setAttribute('role', 'img');
  pipsEl.setAttribute('aria-label', `${left} ${left === 1 ? 'guess' : 'guesses'} left`);
  for (let i = 0; i < MAX_GUESSES; i += 1) {
    const pip = document.createElement('span');
    pip.className = i < game.guesses.length ? 'pip spent' : 'pip';
    pip.setAttribute('aria-hidden', 'true');
    pipsEl.appendChild(pip);
  }
}

/** The "words still possible" readout, with chips once the rings corner the word. */
export function renderCandidates(el, game) {
  el.replaceChildren();
  if (game.status !== 'playing') return;
  const candidates = remainingCandidates(game);
  if (game.hard && game.guesses.length > 0) {
    // Hard mode: the count stays honest, the names stay hidden.
    const line = document.createElement('p');
    line.className = 'candidates-line';
    line.innerHTML = `Words still inside every ring-band: <strong>${candidates.length}</strong> — <span class="candidates-tip">hard mode hides the dots; survey by rings alone</span>`;
    el.appendChild(line);
    return;
  }
  const line = document.createElement('p');
  line.className = 'candidates-line';
  if (game.guesses.length === 0) {
    line.textContent = `${candidates.length} words are charted on this atlas. One of them is hiding.`;
    el.appendChild(line);
    return;
  }
  if (candidates.length <= 3) {
    line.innerHTML = candidates.length === 1
      ? `Still possible: <strong>1</strong> — <span class="cornered-inline">pinpointed, say it:</span>`
      : `Still possible: <strong>${candidates.length}</strong> — <span class="cornered-inline">cornered:</span>`;
  } else {
    line.innerHTML = candidates.length <= 14
      ? `Words still inside every ring-band: <strong>${candidates.length}</strong> — <span class="candidates-tip">dots on the map; click one to guess it</span>`
      : `Words still inside every ring-band: <strong>${candidates.length}</strong>`;
  }
  el.appendChild(line);
  if (candidates.length <= 3) {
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
export function renderHeader(els, game, streak, foundCount = 0) {
  els.streak.textContent = streak > 0 ? `🔥 ${streak}-day streak` : 'No streak yet';
  if (els.atlas) els.atlas.textContent = `★ Atlas ${foundCount}/${WORDS.length}`;
  const best = bestGuess(game);
  els.best.textContent = best ? `Best: ${best.word} ${best.closeness}%` : 'Best: —';
  const bonus = triangulationBonus(game);
  els.bonus.textContent = bonus > 0
    ? `Triangulation +${bonus}`
    : game.guesses.length >= 3 ? 'Triangulation bonus missed' : 'Spread 3 guesses for +100';
  els.bonus.classList.toggle('bonus-on', bonus > 0);
  if (els.trail) {
    const { current, banked } = game.trail;
    els.trail.textContent = current > 0
      ? `🔥 Trail ×${current} · +${banked}`
      : banked > 0 ? `Trail banked +${banked}` : 'Trail: closer = +';
    els.trail.classList.toggle('trail-live', current > 0);
  }
}

/** The score itemised, so a player sees exactly what each choice earned. */
function breakdownHtml(game) {
  const b = game.scoreBreakdown;
  if (!b) return '';
  const rows = [
    ['Base', b.base],
    [`Guesses (${game.guesses.length})`, -b.guessPenalty],
    ['Triangulation bonus', b.triangulation],
    ['Trail bonus', b.trail],
    [`Speed (${formatElapsed(game.elapsedMs)})`, b.time],
    ['Hard mode', b.hard || 0],
    ['Hints', -b.hintCost],
    ['Minimum score', b.floor],
  ].filter(([, value]) => value !== 0);
  const lines = rows.map(([label, value]) => `
      <div class="breakdown-row"><span>${label}</span><span>${value > 0 ? '+' : ''}${value}</span></div>`).join('');
  return `<div class="breakdown">${lines}
      <div class="breakdown-row breakdown-total"><span>Score</span><span>${b.total}</span></div>
    </div>`;
}

/** Your best rounds on this device, newest triumph highlighted. */
function leaderboardHtml(leaderboard, highlightIndex) {
  if (!leaderboard || leaderboard.length === 0) return '';
  const rows = leaderboard.map((entry, i) => `
      <div class="leaderboard-row${i === highlightIndex ? ' leaderboard-new' : ''}">
        <span class="leaderboard-rank">${i + 1}</span>
        <span class="leaderboard-word">${entry.word}</span>
        <span class="leaderboard-meta">${entry.guesses} guesses · ${formatElapsed(entry.elapsedMs)} · ${entry.mode}</span>
        <span class="leaderboard-score">${entry.score}</span>
      </div>`).join('');
  return `<div class="leaderboard"><h3>Best rounds</h3>${rows}</div>`;
}

/** The end-of-round panel: the word, the score, the title, and what to do next. */
export function renderEndScreen(panelEl, game, leaderboard = [], highlightIndex = -1) {
  const won = game.status === 'won';
  const zone = zoneById(game.target.zone);
  const progression = game.guesses.map((g) => `${g.word} ${g.closeness}%`).join(' → ');
  panelEl.innerHTML = `
    <h2>${won ? '🎉 Word found!' : 'The word slips away…'}</h2>
    <p class="end-word">The hidden word was <strong>${game.target.word}</strong>, in ${zone.name}.</p>
    <p class="end-stats">${won
      ? `Found in ${game.guesses.length} ${game.guesses.length === 1 ? 'guess' : 'guesses'} · ${formatElapsed(game.elapsedMs)} · ${ratingTitle(game)}`
      : `Best guess: ${bestGuess(game) ? `${bestGuess(game).word} at ${bestGuess(game).closeness}%` : 'none'}`}</p>
    ${won && game.atlasCount != null ? `<p class="end-atlas">${game.newAtlasEntry ? `★ New atlas entry — ${game.atlasCount} of ${WORDS.length} charted` : `Atlas: ${game.atlasCount} of ${WORDS.length} charted`}${game.mode === 'daily' && game.streakCount > 0 ? ` · 🔥 ${game.streakCount}-day streak` : ''}${game.mode === 'daily' && game.questText ? ` · ${game.questDone ? '★ Quest complete' : 'Quest missed'} (${game.questText})` : ''}</p>` : ''}
    <div class="end-columns">
      ${won ? breakdownHtml(game) : ''}
      ${leaderboardHtml(leaderboard, highlightIndex)}
    </div>
    <p class="end-path">${progression}</p>
    <div class="end-actions">
      <button type="button" id="play-again" class="primary-btn">Play again</button>
      <button type="button" id="copy-result" class="ghost-btn">Copy result</button>
    </div>`;
  panelEl.hidden = false;
}

/** The blitz end panel: the sprint's haul, the score, and your best blitz. */
export function renderBlitzEnd(panelEl, blitz, best, atlasCount) {
  const rows = blitz.found.map((f, i) => `
      <div class="leaderboard-row">
        <span class="leaderboard-rank">${i + 1}</span>
        <span class="leaderboard-word">${f.word}</span>
        <span class="leaderboard-meta">${f.guesses} ${f.guesses === 1 ? 'guess' : 'guesses'}</span>
        <span class="leaderboard-score">+${f.points}</span>
      </div>`).join('');
  panelEl.innerHTML = `
    <h2>⚡ Blitz over!</h2>
    <p class="end-word">${blitz.found.length} ${blitz.found.length === 1 ? 'word' : 'words'} charted in three minutes.</p>
    <p class="end-stats">Score <strong>${blitz.score}</strong>${blitz.partial > 0 ? ` · so close on “${blitz.partialWord}”: +${blitz.partial} partial credit` : ''}</p>
    <p class="end-atlas">Atlas: ${atlasCount} of ${WORDS.length} charted${best ? ` · Best blitz: ${best.score} (${best.words} ${best.words === 1 ? 'word' : 'words'})${blitz.newBest ? ' — new best! 🎉' : ''}` : ''}</p>
    <div class="end-columns">
      <div class="leaderboard"><h3>Words found</h3>${rows || '<div class="leaderboard-row"><span class="leaderboard-meta">No words this time — the rings were unkind.</span></div>'}</div>
    </div>
    <div class="end-actions">
      <button type="button" id="play-again" class="primary-btn">Blitz again</button>
      <button type="button" id="copy-result" class="ghost-btn">Copy result</button>
    </div>`;
  panelEl.hidden = false;
}

/**
 * The surveyor's lifetime stats: rounds, accuracy, streaks, quest stars,
 * blitz best, and how much of each region of the atlas has been charted.
 */
export function renderStats(panelEl, { stats, found, streak, blitzBest }) {
  const winRate = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;
  const avgGuesses = stats.won > 0 ? (stats.guessesTotal / stats.won).toFixed(1) : '—';
  const tiles = [
    [stats.played, 'rounds played'],
    [stats.won, 'words found'],
    [`${winRate}%`, 'win rate'],
    [avgGuesses, 'avg guesses'],
    [stats.bestScore || '—', 'best score'],
    [`🔥 ${streak}`, 'daily streak'],
    [`★ ${stats.questsDone}`, 'quests done'],
    [blitzBest ? blitzBest.score : '—', 'best blitz'],
  ].map(([value, label]) => `<div class="stat-tile"><b>${value}</b><span>${label}</span></div>`).join('');
  const mastery = ZONES.map((zone) => {
    const total = WORDS.filter(([, , , z]) => z === zone.id).length;
    const got = WORDS.filter(([word, , , z]) => z === zone.id && found.has(word)).length;
    const pct = total > 0 ? Math.round((got / total) * 100) : 0;
    return `<div class="zone-mastery-row"><span class="zone-name">${zone.name}</span><span class="history-bar"><span style="width:${pct}%;background:${zone.color}"></span></span><span class="zone-count">${got}/${total}</span></div>`;
  }).join('');
  panelEl.innerHTML = `
    <h3>📊 Surveyor's stats</h3>
    <div class="stats-grid">${tiles}</div>
    <div class="zone-mastery">${mastery}</div>
    <div class="end-buttons"><button type="button" id="stats-close" class="primary-btn">Back to the atlas</button></div>`;
}

/** The past week's daily words, each replayable as a fresh round. */
export function renderArchive(panelEl, entries, found) {
  const rows = entries.map((entry) => `
    <div class="archive-row">
      <span class="archive-date">${entry.date}</span>
      <span class="archive-word">${found.has(entry.word) ? '★ ' : ''}${entry.word}</span>
      <span class="archive-zone">${entry.zone}</span>
      <button type="button" class="ghost-btn archive-play" data-date="${entry.date}">Play</button>
    </div>`).join('');
  panelEl.innerHTML = `
    <h3>🗓 Past dailies</h3>
    <p class="end-atlas">The last seven daily words — replay any of them as a fresh round. ★ marks words already in your atlas. Replays chart the atlas but never touch stats or best rounds.</p>
    ${rows}
    <div class="end-buttons"><button type="button" id="archive-close" class="primary-btn">Back to the atlas</button></div>`;
}

/** The shareable blitz result text. */
export function blitzShareText(blitz, atlasCount) {
  const words = blitz.found.map((f) => f.word).join(' → ');
  return `Lexis Atlas Blitz — ${blitz.found.length} ${blitz.found.length === 1 ? 'word' : 'words'} in 3:00 · score ${blitz.score}\n${words || 'no words charted'}\natlas ${atlasCount}/${WORDS.length}`;
}

/** The shareable result text, copied by the end screen's button. */
export function shareText(game) {
  const rings = game.guesses.map((g) => (g.correct ? '⭐' : g.closeness >= 80 ? '🔴' : g.closeness >= 50 ? '🟠' : '🔵')).join('');
  const trail = game.trail.banked > 0 ? ` · trail +${game.trail.banked}` : '';
  const atlas = game.status === 'won' && game.atlasCount != null ? ` · atlas ${game.atlasCount}/${WORDS.length}` : '';
  const quest = game.mode === 'daily' && game.questDone ? ' · ★ quest complete' : '';
  return `Lexis Atlas ${game.mode === 'daily' ? '(daily)' : ''} — ${game.status === 'won' ? `found “${game.target.word}” in ${game.guesses.length}` : `missed “${game.target.word}”`}\n${rings}\nScore ${game.score} · ${formatElapsed(game.elapsedMs)}${trail}${atlas}${quest} · ${ratingTitle(game)}`;
}

/**
 * The browsable atlas: every charted word by region, so a player can plan
 * anchors instead of guessing what vocabulary exists. Clicking a word puts
 * it in the guess box; guessed words are marked spent.
 */
export function renderBrowse(el, game, found = new Set()) {
  el.replaceChildren();
  const guessed = new Set(game.guesses.map((g) => g.word));
  for (const zone of ZONES) {
    const group = document.createElement('div');
    group.className = 'browse-zone';
    const heading = document.createElement('h3');
    heading.textContent = zone.name;
    group.appendChild(heading);
    const words = document.createElement('div');
    words.className = 'browse-words';
    for (const [word, , , wordZone] of WORDS) {
      if (wordZone !== zone.id) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `browse-word${guessed.has(word) ? ' spent' : ''}${found.has(word) ? ' found' : ''}`;
      btn.textContent = found.has(word) ? `★ ${word}` : word;
      btn.dataset.browseWord = word;
      btn.disabled = guessed.has(word) || game.status !== 'playing';
      words.appendChild(btn);
    }
    group.appendChild(words);
    el.appendChild(group);
  }
}

/** Suggestion rows under the input: charted words matching what was typed. */
export function renderSuggestions(listEl, matches, activeIndex, armed = false) {
  listEl.replaceChildren();
  matches.forEach((match, index) => {
    const item = document.createElement('li');
    item.className = armed && index === activeIndex ? 'suggestion active' : 'suggestion';
    item.dataset.word = match.word;
    item.id = `suggestion-${index}`;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', armed && index === activeIndex ? 'true' : 'false');
    item.innerHTML = `<span>${match.word}</span><span class="suggestion-zone">${zoneById(match.zone).name}</span>`;
    listEl.appendChild(item);
  });
  listEl.hidden = matches.length === 0;
  const input = document.getElementById('guess-input');
  if (input) {
    input.setAttribute('aria-expanded', matches.length > 0 ? 'true' : 'false');
    // Only claim an active descendant once the player has arrow-armed one.
    if (armed && matches.length > 0) input.setAttribute('aria-activedescendant', `suggestion-${activeIndex}`);
    else input.removeAttribute('aria-activedescendant');
  }
}
