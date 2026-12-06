// Drawing the atlas: an SVG map of meaning with glowing regions, the rings each
// guess drops, and the star that marks the hidden word once it is found. The
// map is the game's main feedback — a player reads the round off it at a glance.

import { ZONES, zoneById } from './atlas-data.js';
import { remainingCandidates } from './game-state.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Ring colour for a closeness score: ice blue when freezing, ember red when hot. */
export function ringColorForCloseness(closeness) {
  const stops = [
    [0, [76, 201, 240]], // freezing: ice blue
    [45, [72, 202, 228]],
    [65, [144, 224, 178]],
    [80, [255, 209, 102]], // warm: gold
    [90, [244, 132, 95]],
    [100, [239, 71, 111]], // scorching: ember red
  ];
  for (let i = 1; i < stops.length; i += 1) {
    if (closeness <= stops[i][0]) {
      const [at, rgb] = stops[i];
      const [prevAt, prevRgb] = stops[i - 1];
      const t = (closeness - prevAt) / (at - prevAt);
      const mix = rgb.map((v, k) => Math.round(prevRgb[k] + (v - prevRgb[k]) * t));
      return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
    }
  }
  return 'rgb(239, 71, 111)';
}

function el(name, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text !== null) node.textContent = text;
  return node;
}

/** The faint latitude/longitude grid under everything, every ten map units. */
function drawGrid(svg) {
  const grid = el('g', { class: 'map-grid' });
  for (let v = 10; v < 100; v += 10) {
    grid.appendChild(el('line', { x1: v, y1: 0, x2: v, y2: 100 }));
    grid.appendChild(el('line', { x1: 0, y1: v, x2: 100, y2: v }));
  }
  svg.appendChild(grid);
}

/** One glowing territory per region of meaning. */
function drawZones(svg) {
  const defs = el('defs');
  for (const zone of ZONES) {
    const grad = el('radialGradient', { id: `zone-${zone.id}` });
    grad.appendChild(el('stop', { offset: '0%', 'stop-color': zone.color, 'stop-opacity': '0.42' }));
    grad.appendChild(el('stop', { offset: '70%', 'stop-color': zone.color, 'stop-opacity': '0.16' }));
    grad.appendChild(el('stop', { offset: '100%', 'stop-color': zone.color, 'stop-opacity': '0' }));
    defs.appendChild(grad);
  }
  svg.appendChild(defs);
  for (const zone of ZONES) {
    svg.appendChild(el('circle', { cx: zone.cx, cy: zone.cy, r: zone.r, fill: `url(#zone-${zone.id})`, class: 'zone-blob' }));
  }
}

/** Region names in bold capitals, drawn last so rings never strike through them. */
function drawZoneLabels(svg) {
  for (const zone of ZONES) {
    const layout = LABEL_LAYOUT[zone.id];
    layout.lines.forEach((line, index) => {
      const label = el('text', {
        x: layout.x,
        y: layout.y + index * 3.6,
        class: 'zone-label',
        'text-anchor': layout.anchor,
      }, line);
      svg.appendChild(label);
    });
  }
}

/** Where each region's name sits: hand-placed so no label clips or collides. */
const LABEL_LAYOUT = {
  wild: { lines: ['WILD THINGS'], x: 17, y: 6.5, anchor: 'middle' },
  nature: { lines: ['NATURE &', 'WEATHER'], x: 1.6, y: 43.5, anchor: 'start' },
  food: { lines: ['FOOD & DRINK'], x: 25.5, y: 70.5, anchor: 'middle' },
  home: { lines: ['HOME & THINGS'], x: 53, y: 76.5, anchor: 'middle' },
  body: { lines: ['BODY &', 'FEELINGS'], x: 47, y: 38.5, anchor: 'middle' },
  places: { lines: ['PLACES & TRAVEL'], x: 81, y: 67.5, anchor: 'middle' },
  machines: { lines: ['MACHINES &', 'TOOLS'], x: 98.4, y: 34.5, anchor: 'end' },
  sky: { lines: ['SKY, TIME', '& IDEAS'], x: 77, y: 5, anchor: 'middle' },
};

/** A small compass rose in the corner, because every atlas deserves one. */
function drawCompass(svg) {
  const g = el('g', { class: 'compass', transform: 'translate(4.8 94.8)' });
  g.appendChild(el('circle', { r: 3.4 }));
  g.appendChild(el('path', { d: 'M0 -3 L0.8 0 L0 3 L-0.8 0 Z', class: 'compass-n' }));
  g.appendChild(el('path', { d: 'M-3 0 L0 0.8 L3 0 L0 -0.8 Z', class: 'compass-e' }));
  g.appendChild(el('text', { y: -4.2, 'text-anchor': 'middle', class: 'compass-label' }, 'N'));
  svg.appendChild(g);
}

/**
 * The ring-band one guess drops: a glowing annulus one ring-mark wide, with a
 * bright centre line. The hidden word lies somewhere inside the band.
 */
function drawGuessRing(svg, guess, isLatest) {
  const color = ringColorForCloseness(guess.closeness);
  const band = el('circle', {
    cx: guess.x,
    cy: guess.y,
    r: guess.ringRadius,
    class: isLatest ? 'guess-band ring-new' : 'guess-band',
    stroke: color,
  });
  svg.appendChild(band);
  const ring = el('circle', {
    cx: guess.x,
    cy: guess.y,
    r: guess.ringRadius,
    class: isLatest && !guess.correct ? 'guess-ring latest' : 'guess-ring',
    stroke: color,
  });
  svg.appendChild(ring);
  svg.appendChild(el('circle', { cx: guess.x, cy: guess.y, r: 1.05, class: 'guess-dot', fill: color }));
  if (guess.correct) return; // the gold star and its label mark this spot instead
  // Edge words anchor inward so no label ever runs off the map.
  const anchor = guess.x < 9 ? 'start' : guess.x > 91 ? 'end' : 'middle';
  const labelX = anchor === 'start' ? Math.max(1.2, guess.x - 1.6) : anchor === 'end' ? Math.min(98.8, guess.x + 1.6) : guess.x;
  const label = el('text', {
    x: labelX,
    y: guess.y > 60 ? guess.y + 3.7 : Math.max(3.4, guess.y - 1.9), // low words label below, clear of region names
    class: 'guess-label',
    'text-anchor': anchor,
    fill: color,
  }, guess.word);
  svg.appendChild(label);
}

/**
 * Dots for the words the rings have not ruled out, once few enough to show.
 * Each dot is playable: hover names the word, click guesses it — the player
 * still does the triangulating, the map just stops hiding the survivors.
 */
function drawCandidateDots(svg, game) {
  if (game.status !== 'playing' || game.guesses.length === 0 || game.hard) return;
  const candidates = remainingCandidates(game);
  if (candidates.length > 14) return;
  const drawn = [];
  candidates.forEach((candidate, index) => {
    // Words can sit a unit apart; nudge overlapping dots apart on screen so
    // each stays clickable (display only — the guess still names the word).
    let { x, y } = candidate;
    if (drawn.some((p) => Math.hypot(p.x - x, p.y - y) < 2.2)) {
      const angle = index * 2.4;
      x += Math.cos(angle) * 1.7;
      y += Math.sin(angle) * 1.7;
    }
    drawn.push({ x, y });
    const dot = el('circle', {
      cx: x,
      cy: y,
      r: 0.9,
      class: 'candidate-dot',
      'data-word': candidate.word,
      tabindex: '0',
      role: 'button',
      'aria-label': `Guess ${candidate.word}`,
    });
    dot.appendChild(el('title', {}, candidate.word));
    svg.appendChild(dot);
  });
}

/** The gold star that marks the hidden word once the round reveals it. */
function drawTargetStar(svg, game) {
  if (game.status === 'playing') return;
  const { x, y, word } = game.target;
  const star = el('path', {
    d: 'M0 -3.2 L0.95 -1.05 L3.1 -1.05 L1.4 0.4 L2 2.6 L0 1.35 L-2 2.6 L-1.4 0.4 L-3.1 -1.05 L-0.95 -1.05 Z',
    class: 'target-star',
    transform: `translate(${x} ${y})`,
  });
  svg.appendChild(star);
  // Southern stars label above, so the end panel never hides the name;
  // mid-map stars label beside the star, clear of the panel's top edge;
  // edge stars anchor inward so the name stays on the map.
  let anchor = x < 10 ? 'start' : x > 90 ? 'end' : 'middle';
  let labelX = anchor === 'start' ? Math.max(1.2, x - 2) : anchor === 'end' ? Math.min(98.8, x + 2) : x;
  let labelY = Math.min(97.5, y > 45 ? y - 4.6 : y + 5.6);
  if (y >= 35 && y <= 50) {
    anchor = x < 60 ? 'start' : 'end';
    labelX = anchor === 'start' ? x + 3.6 : x - 3.6;
    labelY = y + 1.2;
  }
  svg.appendChild(el('text', {
    x: labelX,
    y: labelY,
    class: 'target-label',
    'text-anchor': anchor,
  }, word.toUpperCase()));
  if (game.status === 'won') {
    // A little starburst: sparks fly out from the star when the word is found.
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2;
      const spark = el('circle', {
        cx: x,
        cy: y,
        r: 0.55,
        class: 'burst-dot',
        style: `--dx:${(Math.cos(angle) * 7).toFixed(2)}px;--dy:${(Math.sin(angle) * 7).toFixed(2)}px`,
      });
      svg.appendChild(spark);
    }
  }
}

/**
 * Render the whole atlas for the current round into `svg`: grid, regions,
 * every guess ring (oldest first, so the newest glows on top), the surviving
 * candidate dots, and the star when the word is revealed.
 */
export function renderAtlas(svg, game) {
  svg.replaceChildren();
  drawGrid(svg);
  drawZones(svg);
  game.guesses.forEach((guess, index) => {
    drawGuessRing(svg, guess, index === game.guesses.length - 1);
  });
  drawCandidateDots(svg, game);
  drawZoneLabels(svg);
  drawTargetStar(svg, game);
  drawCompass(svg);
  const zone = zoneById(game.target.zone);
  svg.setAttribute('aria-label', `Atlas of meaning. ${game.guesses.length} ${game.guesses.length === 1 ? 'guess' : 'guesses'} made. The hidden word is somewhere ${game.status === 'playing' ? 'on the rings' : `in ${zone.name}`}.`);
}
