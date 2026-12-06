// The screenshot scenes behind ?shot=cover|how|play|win. Each scene plays the
// real rules forward — the same submitGuess a player uses — so every frame is
// an honest moment of the game, and the same scene always gives the same frame.

import { WORD_BY_NAME } from './atlas-data.js';
import { createGame, submitGuess } from './game-state.js';

/** Play a fixed list of guesses against a fixed hidden word, clock pinned. */
function stagedRound(targetWord, guesses, elapsedMs) {
  const game = createGame(WORD_BY_NAME.get(targetWord), 'free', { elapsedMs });
  for (const word of guesses) submitGuess(game, word);
  return game;
}

/**
 * The four scenes tell one round's story — the hidden word is whale:
 * - how: one ring on the map and the next guess being typed, controls live.
 * - play: two anchor guesses in, six words still inside both bands.
 * - cover: four bands cross by the water and corner the word to two names;
 *   wide anchors earn the triangulation bonus, the trail climbs live to ×3.
 * - play: two bands and a compass bearing corner the word — hints at work.
 * - win: the word found in 1:36, star on the map, score itemised.
 */
export function stageShot(name) {
  switch (name) {
    case 'cover':
      return stagedRound('whale', ['computer', 'cake', 'dog', 'fish'], 74_000);
    case 'play':
      return stagedRound('whale', ['dog', 'cake'], 38_000);
    case 'win':
      return stagedRound('whale', ['computer', 'cake', 'dog', 'fish', 'whale'], 96_000);
    case 'how':
    default:
      return stagedRound('whale', ['dog'], 12_000);
  }
}
