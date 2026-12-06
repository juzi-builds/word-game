// The screenshot scenes behind ?shot=cover|how|play|win. Each scene plays the
// real rules forward — the same submitGuess a player uses — so every frame is
// an honest moment of the game, and the same scene always gives the same frame.

import { WORD_BY_NAME } from './atlas-data.js';
import { applyHint, createGame, submitGuess } from './game-state.js';

/** Play a fixed list of guesses against a fixed hidden word, clock pinned. */
function stagedRound(targetWord, guesses, elapsedMs, mode = 'free') {
  const game = createGame(WORD_BY_NAME.get(targetWord), mode, { elapsedMs });
  for (const word of guesses) submitGuess(game, word);
  return game;
}

/**
 * The four scenes tell one round's story — the hidden word is whale:
 * - how: the daily round — one ring on the map, the next guess being typed,
 *   today's quest pinned above the guess box.
 * - play: a blitz mid-sprint — two words charted, the third cornered to a
 *   few names with the clock running.
 * - cover: four bands cross by the water and corner the word to two names;
 *   wide anchors earn the triangulation bonus, the trail climbs live to ×3.
 * - win: the word found in 1:36 after a compass bearing, star on the map,
 *   score itemised down to the hint.
 */
export function stageShot(name) {
  switch (name) {
    case 'cover':
      return stagedRound('whale', ['computer', 'cake', 'dog', 'fish'], 74_000);
    case 'play':
      return stagedRound('whale', ['computer', 'cake', 'fish'], 52_000, 'blitz');
    case 'win': {
      const game = stagedRound('whale', ['computer', 'cake', 'dog'], 96_000);
      applyHint(game, 'compass');
      submitGuess(game, 'fish');
      submitGuess(game, 'whale');
      return game;
    }
    case 'how':
    default:
      return stagedRound('whale', ['dog'], 12_000, 'daily');
  }
}
