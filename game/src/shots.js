// The screenshot scenes behind ?shot=cover|how|play|win. Each scene plays the
// real rules forward — the same submitGuess a player uses — so every frame is
// an honest moment of the game, and the same scene always gives the same frame.

import { WORD_BY_NAME } from './atlas-data.js';
import { createGame, submitGuess } from './game-state.js';

/** Play a fixed list of guesses against a fixed hidden word. */
function stagedRound(targetWord, guesses) {
  const game = createGame(WORD_BY_NAME.get(targetWord), 'free');
  for (const word of guesses) submitGuess(game, word);
  return game;
}

/**
 * The four scenes tell one round's story — the hidden word is whale:
 * - how: a fresh round, nothing guessed yet, the how-to panel doing the talking.
 * - play: two anchor guesses in, seven words still inside both bands.
 * - cover: four bands cross by the water and corner the word to two names.
 * - win: the word found, star on the map, score on show.
 */
export function stageShot(name) {
  switch (name) {
    case 'cover':
      return stagedRound('whale', ['dog', 'computer', 'cake', 'ocean']);
    case 'play':
      return stagedRound('whale', ['dog', 'cake']);
    case 'win':
      return stagedRound('whale', ['dog', 'computer', 'cake', 'ocean', 'whale']);
    case 'how':
    default:
      return stagedRound('whale', []);
  }
}
