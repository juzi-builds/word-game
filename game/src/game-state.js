// The rules of Lexis Atlas, with no drawing in sight: a hidden word, twelve
// guesses, and a ring-band of meaning-distance around every guess. The atlas
// measures distance in ring-marks of eight units, so each guess says "the word
// is about this far" and draws the band it must lie in. Bands cross in lens
// patches; a thoughtful player triangulates the word the way a surveyor fixes
// a point on a map, then names it from the words that patch contains.

import { WORD_BY_NAME, WORDS, distanceBetween, zoneById } from './atlas-data.js';

export const MAX_GUESSES = 12;
export const HINT_ZONE_COST = 150;
export const HINT_LETTER_COST = 200;
export const TRIANGULATION_BONUS = 100;
/** One ring-mark: distances are reported in bands this wide, in map units. */
export const RING_BAND = 10;
/** The farthest two charted words can be: the map's diagonal, near enough. */
export const MAX_DISTANCE = 141.4;

/** Which ring-band a true distance falls in: band 0 is 0–8 units, and so on. */
export function bandIndexOf(distance) {
  return Math.floor(distance / RING_BAND);
}

/** The radius a guess's ring-band is drawn at: the middle of its band. */
export function ringRadiusOf(distance) {
  return bandIndexOf(distance) * RING_BAND + RING_BAND / 2;
}

/** Start a round hiding `target` (a word record). Mode is 'daily' or 'free'. */
export function createGame(target, mode) {
  return {
    target,
    mode,
    guesses: [], // { word, x, y, zone, distance, closeness, correct }
    hintsUsed: { zone: false, letter: false },
    status: 'playing', // 'playing' | 'won' | 'lost' | 'given-up'
    score: 0,
    bonusAwarded: false,
  };
}

/** Closeness of a guess as a percentage: 100 is the word itself, 0 is the far shore. */
export function closenessOf(distance) {
  return Math.max(0, Math.round(100 * (1 - ringRadiusOf(distance) / MAX_DISTANCE)));
}

/** A warmth word for a closeness score, for readable feedback at a glance. */
export function warmthWord(closeness) {
  if (closeness >= 97) return 'scorching';
  if (closeness >= 90) return 'very hot';
  if (closeness >= 80) return 'hot';
  if (closeness >= 65) return 'warm';
  if (closeness >= 45) return 'cool';
  if (closeness >= 25) return 'cold';
  return 'freezing';
}

/**
 * Play one guess. Returns { ok, reason, guess } — ok is false with a player-facing
 * reason when the word is not charted, already guessed, or the round is over.
 */
export function submitGuess(game, rawWord) {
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
  };
  game.guesses.push(guess);

  if (guess.correct) {
    game.status = 'won';
    game.score = scoreForWin(game);
  } else if (game.guesses.length >= MAX_GUESSES) {
    game.status = 'lost';
    game.score = 0;
  }
  return { ok: true, guess };
}

/**
 * Every charted word still consistent with all ring-bands drawn so far: a word
 * stays possible while it sits inside every band. This is the triangulation
 * narrowing, shown to the player as the atlas cornering the word.
 */
export function remainingCandidates(game) {
  if (game.guesses.length === 0) return WORDS.map(([word]) => WORD_BY_NAME.get(word));
  return WORDS
    .map(([word]) => WORD_BY_NAME.get(word))
    .filter((candidate) => game.guesses.every(
      (g) => bandIndexOf(distanceBetween(candidate, g)) === g.band,
    ));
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

/** Score for a win: 1000, minus 70 per extra guess, minus hints, plus the bonus. */
export function scoreForWin(game) {
  const hintCost = (game.hintsUsed.zone ? HINT_ZONE_COST : 0) + (game.hintsUsed.letter ? HINT_LETTER_COST : 0);
  const raw = 1000 - 70 * (game.guesses.length - 1) - hintCost + triangulationBonus(game);
  return Math.max(100, raw);
}

/** Buy a hint ('zone' or 'letter'); returns the revealed text, or null if spent. */
export function applyHint(game, kind) {
  if (game.status !== 'playing' || game.hintsUsed[kind]) return null;
  game.hintsUsed[kind] = true;
  if (kind === 'zone') {
    const zone = zoneById(game.target.zone);
    return `The hidden word lives in ${zone.name} — ${zone.blurb}.`;
  }
  return `The hidden word starts with “${game.target.word[0].toUpperCase()}”.`;
}

/** Give up: the round ends and the word is revealed. */
export function giveUp(game) {
  if (game.status === 'playing') game.status = 'given-up';
}

/** A surveyor's title for a finished round, by guesses used. */
export function ratingTitle(game) {
  if (game.status !== 'won') return 'Still charting';
  const n = game.guesses.length;
  if (n <= 3) return 'Master Cartographer';
  if (n <= 5) return 'Surveyor';
  if (n <= 8) return 'Explorer';
  return 'Wanderer';
}

/** One line of feedback after a guess, written for a player mid-round. */
export function feedbackLine(game, guess) {
  if (guess.correct) return `Found it — ${guess.word} was hiding there all along.`;
  const best = bestGuess(game);
  const remaining = remainingCandidates(game).length;
  const zone = zoneById(guess.zone);
  const parts = [`${guess.word} is ${warmthWord(guess.closeness)} (${guess.closeness}%).`];
  if (game.guesses.length === 1) parts.push('Your first ring is on the map.');
  else if (best && best.word === guess.word) parts.push('Your closest yet.');
  else if (best) parts.push(`Your best is still ${best.word} at ${best.closeness}%.`);
  parts.push(`Its ring-band leaves ${remaining} ${remaining === 1 ? 'word' : 'words'} possible.`);
  if (game.guesses.length === 1) parts.push(`The hidden word lies inside this band, about ${guess.ringRadius} units from ${zone.name}.`);
  return parts.join(' ');
}
