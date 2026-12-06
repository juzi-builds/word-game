// The rules of Lexis Atlas, with no drawing in sight: a hidden word, twelve
// guesses, and a ring-band of meaning-distance around every guess. The atlas
// measures distance in ring-marks of ten units, so each guess says "the word
// is about this far" and draws the band it must lie in. Bands cross in lens
// patches; a thoughtful player triangulates the word the way a surveyor fixes
// a point on a map, then names it from the words that patch contains.

import { WORD_BY_NAME, WORDS, distanceBetween, hashString, zoneById } from './atlas-data.js';

export const MAX_GUESSES = 12;
export const HINT_ZONE_COST = 150;
export const HINT_LETTER_COST = 200;
export const HINT_COMPASS_COST = 100;
export const TRIANGULATION_BONUS = 100;
export const HARD_BONUS = 100;
/** One ring-mark: distances are reported in bands this wide, in map units. */
export const RING_BAND = 10;
/** The farthest two charted words sit apart on this atlas (lion to suitcase). */
export const MAX_DISTANCE = 121;

/**
 * The daily quest: one extra challenge pinned to today's word, rotating by
 * date so every day asks for a different kind of surveying. The verdict is
 * derived from the finished round, so a restored daily judges identically.
 */
const QUESTS = [
  { id: 'swift', text: 'find it in 6 guesses or fewer', test: (g) => g.guesses.length <= 6 },
  { id: 'pure', text: 'find it with no hints', test: (g) => !g.hintsUsed.compass && !g.hintsUsed.zone && !g.hintsUsed.letter },
  { id: 'surveyor', text: 'earn the triangulation bonus', test: (g) => triangulationBonus(g) > 0 },
  { id: 'swiftclock', text: 'find it in under 2:00', test: (g) => (g.elapsedMs ?? Infinity) < 120_000 },
];

/** Today's quest, the same for everyone on a date. */
export function dailyQuest(dateText) {
  return QUESTS[hashString(`lexis-quest:${dateText}`) % QUESTS.length];
}

/** Did this finished daily round complete its quest? */
export function questDone(game, quest) {
  return game.status === 'won' && quest.test(game);
}

/** Which ring-band a true distance falls in: band 0 is 0–10 units, and so on. */
export function bandIndexOf(distance) {
  return Math.floor(distance / RING_BAND);
}

/** The radius a guess's ring-band is drawn at: the middle of its band. */
export function ringRadiusOf(distance) {
  return bandIndexOf(distance) * RING_BAND + RING_BAND / 2;
}

/** Start a round hiding `target` (a word record). Mode is 'daily' or 'free'. */
export function createGame(target, mode, options = {}) {
  return {
    target,
    mode,
    hard: Boolean(options.hard), // hard mode: candidate dots and chips stay hidden
    guesses: [], // { word, x, y, zone, distance, closeness, correct }
    hintsUsed: { zone: false, letter: false, compass: null },
    status: 'playing', // 'playing' | 'won' | 'lost' | 'given-up'
    score: 0,
    scoreBreakdown: null,
    bonusAwarded: false,
    startedAt: options.now ?? null,
    elapsedMs: options.elapsedMs ?? null,
    trail: { current: 0, banked: 0 },
  };
}

// A trail: each guess that lands closer than every guess before it extends
// the trail and banks points (step 1 = 25, step 2 = 50, …). A guess that
// does not beat your best ends the trail, but banked points stay banked.
export function trailBonusForStep(step) {
  return 25 * step;
}

// Finishing fast earns a surveyor's bonus.
export function timeBonusFor(elapsedMs) {
  if (elapsedMs == null) return 0;
  if (elapsedMs <= 90_000) return 75;
  if (elapsedMs <= 180_000) return 40;
  if (elapsedMs <= 300_000) return 15;
  return 0;
}

/** "1:24" from milliseconds, for the round clock. */
export function formatElapsed(elapsedMs) {
  if (elapsedMs == null) return '0:00';
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Closeness of a guess as a percentage of the atlas's full span: 100 is the
 * word itself, 0 the far shore. It reads the true distance, so two guesses
 * in the same band can still feel different; the band itself is what the
 * triangulation logic trusts.
 */
export function closenessOf(distance) {
  return Math.max(0, Math.min(100, Math.round(100 * (1 - distance / MAX_DISTANCE))));
}

/** A warmth word for a closeness score, for readable feedback at a glance. */
export function warmthWord(closeness) {
  if (closeness >= 97) return 'scorching';
  if (closeness >= 88) return 'very hot';
  if (closeness >= 75) return 'hot';
  if (closeness >= 55) return 'warm';
  if (closeness >= 35) return 'cool';
  if (closeness >= 18) return 'cold';
  return 'freezing';
}

/**
 * Play one guess. Returns { ok, reason, guess } — ok is false with a player-facing
 * reason when the word is not charted, already guessed, or the round is over.
 */
export function submitGuess(game, rawWord, nowMs = null) {
  if (game.status !== 'playing') return { ok: false, reason: 'This round is over — start a new one.' };
  const word = String(rawWord || '').trim().toLowerCase();
  const record = WORD_BY_NAME.get(word);
  if (!record) return { ok: false, reason: `“${word || '…'}” is not charted on this atlas. Pick from the suggestions.` };
  if (game.guesses.some((g) => g.word === word)) return { ok: false, reason: `You already guessed ${word}.` };

  const distance = distanceBetween(record, game.target);
  const guess = {
    word,
    x: record.x,
    y: record.y,
    zone: record.zone,
    distance,
    band: bandIndexOf(distance),
    ringRadius: ringRadiusOf(distance),
    closeness: word === game.target.word ? 100 : closenessOf(distance),
    correct: word === game.target.word,
    trailStep: 0,
  };

  // Trail bookkeeping: beating your previous best extends the trail.
  const previousBest = bestGuess(game);
  if (previousBest && guess.closeness > previousBest.closeness) {
    game.trail.current += 1;
    guess.trailStep = game.trail.current;
    game.trail.banked += trailBonusForStep(game.trail.current);
  } else if (previousBest) {
    game.trail.current = 0;
  }

  game.guesses.push(guess);

  if (guess.correct) {
    game.status = 'won';
    if (game.elapsedMs == null && game.startedAt != null && nowMs != null) {
      game.elapsedMs = nowMs - game.startedAt;
    }
    game.scoreBreakdown = scoreBreakdownFor(game);
    game.score = game.scoreBreakdown.total;
  } else if (game.guesses.length >= MAX_GUESSES) {
    game.status = 'lost';
    game.score = 0;
    if (game.elapsedMs == null && game.startedAt != null && nowMs != null) {
      game.elapsedMs = nowMs - game.startedAt;
    }
  }
  return { ok: true, guess };
}

/**
 * Every charted word still consistent with all ring-bands drawn so far: a word
 * stays possible while it sits inside every band. This is the triangulation
 * narrowing, shown to the player as the atlas cornering the word.
 */
export function remainingCandidates(game) {
  const guessed = new Set(game.guesses.map((g) => g.word));
  return WORDS
    .map(([word]) => WORD_BY_NAME.get(word))
    .filter((candidate) => !guessed.has(candidate.word))
    .filter((candidate) => game.guesses.every(
      (g) => bandIndexOf(distanceBetween(candidate, g)) === g.band,
    ))
    .filter((candidate) => !game.hintsUsed.zone || candidate.zone === game.target.zone)
    .filter((candidate) => !game.hintsUsed.letter || candidate.word[0] === game.target.word[0])
    .filter((candidate) => {
      const compass = game.hintsUsed.compass;
      if (!compass) return true;
      const anchor = WORD_BY_NAME.get(compass.anchor);
      const dx = candidate.x - anchor.x;
      const dy = candidate.y - anchor.y;
      const xOk = compass.dxSign === 0 || Math.sign(dx) === compass.dxSign || Math.abs(dx) <= 2;
      const yOk = compass.dySign === 0 || Math.sign(dy) === compass.dySign || Math.abs(dy) <= 2;
      return xOk && yOk;
    });
}

/** The player's closest guess so far, or null before the first guess. */
export function bestGuess(game) {
  if (game.guesses.length === 0) return null;
  return game.guesses.reduce((best, g) => (g.closeness > best.closeness ? g : best));
}

/**
 * The triangulation bonus: +100 when the first three guesses are spread wide
 * (every pair at least 35 map units apart), rewarding surveyor-style anchors.
 */
export function triangulationBonus(game) {
  if (game.guesses.length < 3) return 0;
  const [a, b, c] = game.guesses;
  const spread = Math.min(distanceBetween(a, b), distanceBetween(b, c), distanceBetween(a, c));
  return spread >= 35 ? TRIANGULATION_BONUS : 0;
}

/** Score for a win: 1000, minus 70 per extra guess, minus hints, plus bonuses. */
export function scoreForWin(game) {
  return scoreBreakdownFor(game).total;
}

/** The win score, itemised: what the end screen shows the player. */
export function scoreBreakdownFor(game) {
  const hintCost = (game.hintsUsed.zone ? HINT_ZONE_COST : 0)
    + (game.hintsUsed.letter ? HINT_LETTER_COST : 0)
    + (game.hintsUsed.compass ? HINT_COMPASS_COST : 0);
  const breakdown = {
    base: 1000,
    guessPenalty: 70 * (game.guesses.length - 1),
    hintCost,
    triangulation: triangulationBonus(game),
    trail: game.trail.banked,
    time: timeBonusFor(game.elapsedMs),
    hard: game.hard ? HARD_BONUS : 0,
  };
  const rawTotal = breakdown.base - breakdown.guessPenalty - breakdown.hintCost
    + breakdown.triangulation + breakdown.trail + breakdown.time + breakdown.hard;
  breakdown.total = Math.max(100, rawTotal);
  breakdown.floor = breakdown.total - rawTotal; // > 0 only when the 100-point floor lifts the score
  return breakdown;
}

/** Buy a hint ('zone', 'letter' or 'compass'); returns the revealed text, or null if spent. */
export function applyHint(game, kind) {
  if (game.status !== 'playing' || game.hintsUsed[kind]) return null;
  if (kind === 'compass') {
    const anchor = bestGuess(game);
    if (!anchor) return null; // a compass needs a ring to take a bearing from
    const dx = game.target.x - anchor.x;
    const dy = game.target.y - anchor.y;
    game.hintsUsed.compass = { anchor: anchor.word, dxSign: Math.sign(dx), dySign: Math.sign(dy) };
    const northSouth = dy < 0 ? 'north' : 'south';
    const eastWest = dx < 0 ? 'west' : 'east';
    const direction = Math.abs(dx) <= 2 ? `due ${northSouth}`
      : Math.abs(dy) <= 2 ? `due ${eastWest}`
        : `${northSouth}${eastWest}`;
    return `Compass: from ${anchor.word}, the hidden word lies ${direction}.`;
  }
  game.hintsUsed[kind] = true;
  if (kind === 'zone') {
    const zone = zoneById(game.target.zone);
    return `The hidden word lives in ${zone.name} — ${zone.blurb}.`;
  }
  return `The hidden word starts with “${game.target.word[0].toUpperCase()}”.`;
}

/** Give up: the round ends and the word is revealed. */
export function giveUp(game, nowMs = null) {
  if (game.status !== 'playing') return;
  game.status = 'given-up';
  if (game.elapsedMs == null && game.startedAt != null && nowMs != null) {
    game.elapsedMs = nowMs - game.startedAt;
  }
}

/** A surveyor's title for a finished round, by score earned. */
export function ratingTitle(game) {
  if (game.status !== 'won') return 'Still charting';
  if (game.score >= 900) return 'Master Cartographer';
  if (game.score >= 700) return 'Surveyor';
  if (game.score >= 450) return 'Explorer';
  return 'Wanderer';
}

/** One line of feedback after a guess, written for a player mid-round. */
export function feedbackLine(game, guess) {
  if (guess.correct) return `Found it — ${guess.word} was hiding there all along.`;
  const best = bestGuess(game);
  const remaining = remainingCandidates(game).length;
  const parts = [`${guess.word} is ${warmthWord(guess.closeness)} (${guess.closeness}%).`];
  if (game.guesses.length === 1) parts.push('Your first ring is on the map.');
  else if (guess.trailStep > 0) parts.push(game.mode === 'blitz'
    ? `Closer — trail ×${guess.trailStep}, keep closing!`
    : `Closer — trail ×${guess.trailStep}, +${trailBonusForStep(guess.trailStep)} banked.`);
  else if (best && best.word !== guess.word && best.closeness === guess.closeness) parts.push(`Tied with ${best.word} at ${best.closeness}% — just as close.`);
  else if (best) parts.push(`Your best is still ${best.word} at ${best.closeness}%.`);
  parts.push(game.guesses.length === 1
    ? `Its ring-band leaves ${remaining} ${remaining === 1 ? 'word' : 'words'} possible.`
    : `Together, your bands leave ${remaining} ${remaining === 1 ? 'word' : 'words'} possible.`);
  if (game.guesses.length === 1) parts.push(`The hidden word lies inside this band, about ${guess.ringRadius} units from ${guess.word}.`);
  return parts.join(' ');
}
