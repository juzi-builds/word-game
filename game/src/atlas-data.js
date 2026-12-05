// The atlas itself: eight regions of meaning and every charted word placed on it.
// Each word sits at (x, y) on a 100 by 100 map of meaning, so the distance between
// two words is how far apart their meanings feel: dog and cat are neighbours,
// dog and computer are oceans apart. The whole game is played on these distances.

/** The eight regions of the atlas, drawn as soft glowing territories on the map. */
export const ZONES = [
  { id: 'wild', name: 'Wild Things', cx: 17, cy: 20, r: 17, color: '#3fae6a', blurb: 'animals, great and small' },
  { id: 'nature', name: 'Nature & Weather', cx: 13, cy: 55, r: 16, color: '#2fb3a3', blurb: 'land, water and sky' },
  { id: 'food', name: 'Food & Drink', cx: 26, cy: 83, r: 15, color: '#f2a541', blurb: 'things you can taste' },
  { id: 'home', name: 'Home & Things', cx: 50, cy: 86, r: 15, color: '#d9a05b', blurb: 'the stuff of daily life' },
  { id: 'body', name: 'Body & Feelings', cx: 47, cy: 50, r: 15, color: '#e56b8c', blurb: 'bodies, hearts and moods' },
  { id: 'places', name: 'Places & Travel', cx: 78, cy: 81, r: 15, color: '#7b8fe0', blurb: 'going somewhere' },
  { id: 'machines', name: 'Machines & Tools', cx: 84, cy: 46, r: 15, color: '#5aa9e6', blurb: 'built, wired and powered' },
  { id: 'sky', name: 'Sky, Time & Ideas', cx: 79, cy: 15, r: 15, color: '#b388eb', blurb: 'stars, stories and notions' },
];

/**
 * Every charted word: [word, x, y, zoneId, tier].
 * Tier 1 words are everyday words (the daily game draws from these);
 * tier 2 words are a little rarer and appear in free play.
 */
export const WORDS = [
  // Wild Things — animals, clustered by kinship: pets together, hunters together, swimmers together.
  ['dog', 16, 19, 'wild', 1], ['cat', 20, 23, 'wild', 1], ['puppy', 14, 22, 'wild', 1],
  ['kitten', 22, 25, 'wild', 1], ['wolf', 11, 15, 'wild', 1], ['fox', 14, 26, 'wild', 1],
  ['bear', 9, 22, 'wild', 1], ['deer', 12, 11, 'wild', 1], ['rabbit', 19, 14, 'wild', 1],
  ['mouse', 24, 19, 'wild', 1], ['horse', 23, 12, 'wild', 1], ['cow', 27, 24, 'wild', 1],
  ['pig', 29, 28, 'wild', 1], ['sheep', 28, 17, 'wild', 1], ['goat', 25, 15, 'wild', 2],
  ['chicken', 30, 34, 'wild', 1], ['duck', 18, 31, 'wild', 1], ['frog', 12, 33, 'wild', 1],
  ['snake', 8, 29, 'wild', 1], ['spider', 7, 18, 'wild', 1], ['bee', 31, 30, 'wild', 1],
  ['butterfly', 33, 10, 'wild', 1], ['bird', 25, 8, 'wild', 1], ['eagle', 20, 6, 'wild', 2],
  ['owl', 29, 7, 'wild', 1], ['fish', 15, 37, 'wild', 1], ['shark', 13, 44, 'wild', 1],
  ['whale', 20, 43, 'wild', 1], ['octopus', 17, 44, 'wild', 2], ['turtle', 24, 35, 'wild', 1],
  ['monkey', 31, 20, 'wild', 1], ['elephant', 6, 12, 'wild', 1], ['lion', 8, 8, 'wild', 1],
  ['tiger', 11, 6, 'wild', 1], ['penguin', 13, 43, 'wild', 2], ['animal', 24, 22, 'wild', 1],
  // Nature & Weather — water low, weather high, green things between.
  ['tree', 16, 52, 'nature', 1], ['forest', 12, 48, 'nature', 1], ['leaf', 20, 49, 'nature', 1],
  ['flower', 24, 55, 'nature', 1], ['grass', 18, 58, 'nature', 1], ['river', 14, 63, 'nature', 1],
  ['lake', 18, 66, 'nature', 1], ['ocean', 10, 70, 'nature', 1], ['beach', 20, 72, 'nature', 1],
  ['mountain', 8, 52, 'nature', 1], ['hill', 12, 57, 'nature', 1], ['stone', 22, 61, 'nature', 1],
  ['rain', 4, 34, 'nature', 1], ['snow', 6, 40, 'nature', 1], ['storm', 5, 48, 'nature', 1],
  ['thunder', 7, 45, 'nature', 1], ['lightning', 4, 42, 'nature', 2], ['cloud', 12, 38, 'nature', 1],
  ['sun', 73, 17, 'sky', 1], ['moon', 69, 22, 'sky', 1], ['wind', 8, 58, 'nature', 1],
  ['fire', 31, 60, 'nature', 1], ['ice', 5, 36, 'nature', 1], ['island', 24, 68, 'nature', 1],
  ['valley', 16, 60, 'nature', 2], ['desert', 28, 66, 'nature', 1], ['garden', 26, 58, 'nature', 1],
  ['seed', 22, 52, 'nature', 1], ['root', 14, 55, 'nature', 2], ['wave', 12, 68, 'nature', 1], ['water', 13, 67, 'nature', 1], ['sea', 7, 63, 'nature', 1],
  // Food & Drink — sweet things high, savoury low, drinks to the left.
  ['bread', 22, 82, 'food', 1], ['cake', 27, 79, 'food', 1], ['cheese', 30, 83, 'food', 1],
  ['apple', 20, 78, 'food', 1], ['banana', 24, 75, 'food', 1], ['orange', 28, 76, 'food', 1],
  ['grape', 32, 79, 'food', 1], ['strawberry', 31, 73, 'food', 1], ['pizza', 34, 85, 'food', 1],
  ['pasta', 36, 88, 'food', 1], ['rice', 26, 88, 'food', 1], ['soup', 23, 86, 'food', 1],
  ['egg', 28, 72, 'food', 1], ['milk', 22, 76, 'food', 1], ['coffee', 16, 80, 'food', 1],
  ['tea', 15, 77, 'food', 1], ['chocolate', 33, 82, 'food', 1], ['honey', 30, 70, 'food', 1],
  ['butter', 27, 85, 'food', 1], ['salt', 20, 88, 'food', 1], ['sugar', 32, 86, 'food', 1],
  ['lemon', 35, 76, 'food', 1], ['carrot', 24, 72, 'food', 1], ['potato', 21, 90, 'food', 1],
  ['sandwich', 36, 82, 'food', 1], ['cookie', 29, 80, 'food', 1], ['pie', 25, 80, 'food', 1],
  ['peach', 26, 74, 'food', 2], ['melon', 33, 74, 'food', 2], ['candy', 34, 79, 'food', 1],
  // Home & Things — furniture low, small held things high.
  ['chair', 46, 84, 'home', 1], ['table', 50, 87, 'home', 1], ['bed', 44, 89, 'home', 1],
  ['lamp', 52, 82, 'home', 1], ['door', 48, 80, 'home', 1], ['window', 54, 84, 'home', 1],
  ['key', 56, 88, 'home', 1], ['book', 58, 80, 'home', 1], ['clock', 77, 33, 'machines', 1],
  ['kitchen', 42, 82, 'home', 1], ['sofa', 47, 92, 'home', 1], ['mirror', 57, 92, 'home', 1],
  ['towel', 43, 86, 'home', 1], ['soap', 45, 79, 'home', 1], ['cup', 51, 90, 'home', 1],
  ['plate', 53, 93, 'home', 1], ['knife', 59, 86, 'home', 1], ['bag', 61, 90, 'home', 1],
  ['hat', 62, 76, 'home', 1], ['shoe', 58, 95, 'home', 1], ['house', 40, 88, 'home', 1],
  ['roof', 42, 76, 'home', 1], ['candle', 49, 77, 'home', 1], ['pillow', 41, 92, 'home', 1],
  ['blanket', 44, 95, 'home', 1], ['toy', 64, 86, 'home', 1], ['phone', 88, 58, 'machines', 1],
  ['stairs', 52, 96, 'home', 2], ['gate', 38, 84, 'home', 2], ['umbrella', 56, 74, 'home', 1],
  // Body & Feelings — the body below, feelings above, the heart in the middle.
  ['heart', 46, 50, 'body', 1], ['hand', 42, 54, 'body', 1], ['eye', 44, 46, 'body', 1],
  ['head', 45, 42, 'body', 1], ['hair', 43, 39, 'body', 1], ['foot', 40, 60, 'body', 1],
  ['arm', 39, 52, 'body', 1], ['leg', 41, 63, 'body', 1], ['smile', 50, 47, 'body', 1],
  ['laugh', 52, 44, 'body', 1], ['cry', 49, 56, 'body', 1], ['love', 55, 50, 'body', 1],
  ['joy', 53, 41, 'body', 1], ['anger', 57, 55, 'body', 1], ['fear', 51, 60, 'body', 1],
  ['dream', 56, 38, 'body', 1], ['sleep', 47, 60, 'body', 1], ['hungry', 44, 67, 'body', 1],
  ['thirsty', 42, 70, 'body', 2], ['sick', 54, 63, 'body', 1], ['strong', 38, 47, 'body', 1],
  ['brave', 58, 46, 'body', 1], ['shy', 52, 52, 'body', 1], ['proud', 60, 42, 'body', 2],
  ['calm', 50, 34, 'body', 1], ['hope', 59, 35, 'body', 1], ['memory', 62, 50, 'body', 2],
  ['mind', 57, 32, 'body', 1], ['voice', 46, 36, 'body', 1], ['breath', 48, 40, 'body', 2], ['friend', 48, 44, 'body', 1], ['person', 41, 44, 'body', 2], ['happy', 54, 47, 'body', 1], ['ear', 42, 41, 'body', 2], ['game', 63, 54, 'body', 2],
  // Places & Travel — water crossings left, the city right, journeys low.
  ['city', 80, 84, 'places', 1], ['village', 74, 88, 'places', 1], ['farm', 70, 84, 'places', 1],
  ['school', 76, 78, 'places', 1], ['hospital', 82, 76, 'places', 1], ['market', 84, 86, 'places', 1],
  ['bridge', 72, 76, 'places', 1], ['road', 77, 92, 'places', 1], ['train', 86, 90, 'places', 1],
  ['boat', 68, 74, 'places', 1], ['ship', 66, 70, 'places', 1], ['plane', 90, 66, 'places', 1],
  ['car', 90, 84, 'places', 1], ['bicycle', 87, 79, 'places', 1], ['castle', 75, 64, 'places', 1],
  ['tower', 79, 68, 'places', 1], ['lighthouse', 65, 66, 'places', 2], ['park', 75, 82, 'places', 1],
  ['museum', 83, 80, 'places', 2], ['library', 71, 80, 'places', 1], ['hotel', 85, 82, 'places', 1],
  ['journey', 90, 92, 'places', 2], ['map', 69, 88, 'places', 1], ['ticket', 88, 94, 'places', 1],
  ['passport', 92, 88, 'places', 2], ['suitcase', 91, 96, 'places', 1], ['station', 84, 92, 'places', 1],
  ['harbor', 67, 78, 'places', 2], ['airport', 90, 76, 'places', 1], ['tent', 70, 92, 'places', 1],
  // Machines & Tools — screens high, heavy iron low, space at the top right.
  ['computer', 86, 44, 'machines', 1], ['robot', 90, 40, 'machines', 1], ['engine', 82, 52, 'machines', 1],
  ['wheel', 78, 50, 'machines', 1], ['hammer', 74, 44, 'machines', 1], ['screw', 77, 55, 'machines', 2],
  ['battery', 88, 52, 'machines', 1], ['camera', 92, 47, 'machines', 1], ['television', 89, 36, 'machines', 1],
  ['radio', 84, 34, 'machines', 1], ['watch', 80, 38, 'machines', 1], ['rocket', 94, 30, 'machines', 1],
  ['satellite', 96, 24, 'machines', 2], ['laser', 93, 56, 'machines', 2], ['magnet', 81, 58, 'machines', 2],
  ['gear', 79, 46, 'machines', 2], ['wire', 85, 60, 'machines', 1], ['screen', 91, 42, 'machines', 1],
  ['keyboard', 84, 48, 'machines', 1], ['printer', 95, 50, 'machines', 1], ['tractor', 76, 60, 'machines', 1],
  ['submarine', 72, 56, 'machines', 2], ['telescope', 94, 21, 'machines', 2], ['microscope', 91, 50, 'machines', 2],
  ['elevator', 88, 64, 'machines', 2], ['drone', 96, 38, 'machines', 1], ['pump', 74, 52, 'machines', 2], ['compass', 73, 82, 'places', 2], ['anchor', 70, 62, 'machines', 2],
  // Sky, Time & Ideas — stars high, stories low, treasure at the edge.
  ['star', 76, 12, 'sky', 1], ['planet', 82, 10, 'sky', 1], ['comet', 88, 14, 'sky', 2],
  ['galaxy', 92, 8, 'sky', 2], ['eclipse', 84, 18, 'sky', 2], ['time', 72, 20, 'sky', 1],
  ['morning', 68, 14, 'sky', 1], ['night', 74, 24, 'sky', 1], ['idea', 80, 22, 'sky', 1],
  ['story', 76, 28, 'sky', 1], ['music', 70, 28, 'sky', 1], ['song', 67, 24, 'sky', 1],
  ['poem', 73, 32, 'sky', 2], ['number', 86, 24, 'sky', 1], ['word', 79, 30, 'sky', 1],
  ['language', 83, 28, 'sky', 2], ['truth', 90, 20, 'sky', 2], ['magic', 91, 22, 'sky', 1],
  ['ghost', 93, 18, 'sky', 1], ['treasure', 95, 12, 'sky', 1], ['king', 70, 10, 'sky', 1],
  ['queen', 74, 6, 'sky', 1], ['crown', 78, 4, 'sky', 1], ['diamond', 90, 4, 'sky', 1],
  ['gold', 94, 6, 'sky', 1], ['silver', 96, 10, 'sky', 1], ['rainbow', 69, 18, 'sky', 1],
  ['shadow', 71, 32, 'sky', 2], ['secret', 78, 9, 'sky', 1], ['wish', 77, 16, 'sky', 1], ['sky', 80, 6, 'sky', 1], ['earth', 66, 12, 'sky', 1], ['light', 70, 17, 'sky', 1], ['letter', 77, 26, 'sky', 2],
];

/** Fast lookup of a charted word by its (lowercase) name. */
export const WORD_BY_NAME = new Map(WORDS.map(([word, x, y, zone, tier]) => [word, { word, x, y, zone, tier }]));

/** Look up a zone record by id. */
export function zoneById(id) {
  return ZONES.find((zone) => zone.id === id);
}

/** The meaning-distance between two charted words: plain distance on the map. */
export function distanceBetween(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Words a game may hide: tier 1 only for the daily game, everything for free play. */
export function targetPool(daily) {
  return WORDS.filter(([, , , , tier]) => !daily || tier === 1).map(([word]) => WORD_BY_NAME.get(word));
}

/** A tiny deterministic hash, so the daily word is the same for everyone on a date. */
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** The daily word for an ISO date string like 2026-12-06. */
export function dailyTarget(dateText) {
  const pool = targetPool(true);
  return pool[hashString(`lexis-atlas:${dateText}`) % pool.length];
}
