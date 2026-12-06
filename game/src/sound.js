// Tiny WebAudio sounds, made on the spot — no audio files to load. A guess
// blips higher the closer it lands, so a player can hear the warmth rise.

let context = null;

function audio() {
  if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, start, length, type = 'sine', gainValue = 0.12) {
  const ctx = audio();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(gainValue, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + length);
}

/** A soft blip whose pitch climbs with the guess's closeness (0–100). */
export function guessBlip(closeness) {
  try {
    tone(220 + closeness * 5.2, 0, 0.18);
  } catch { /* sound is decoration; never break the game for it */ }
}

/** A short rising chime when the word is found. */
export function winChime() {
  try {
    [523, 659, 784, 1047].forEach((freq, i) => tone(freq, i * 0.09, 0.3, 'triangle', 0.14));
  } catch { /* as above */ }
}

/** A short tick for the last seconds of a blitz. */
export function tickBlip() {
  try {
    tone(880, 0, 0.06, 'square', 0.05);
  } catch { /* as above */ }
}

/** A low, kind thud for a word that is not charted. */
export function refuseThud() {
  try {
    tone(140, 0, 0.15, 'square', 0.06);
  } catch { /* as above */ }
}
