// Main levels, designed on the beat. Run `npm run levels` to export them to src/levels/data/*.json.
import { Builder, events } from '../builder';
import type { LevelData, RGB } from '../types';

export const C = {
  blue: [[20, 60, 160], [10, 40, 120]], cyan: [[0, 120, 150], [0, 80, 110]], violet: [[90, 30, 160], [60, 15, 120]],
  magenta: [[160, 20, 120], [110, 10, 90]], orange: [[190, 80, 10], [130, 50, 5]], green: [[20, 130, 60], [10, 90, 40]],
  red: [[170, 20, 30], [110, 10, 20]], teal: [[10, 140, 120], [5, 95, 85]], gold: [[170, 130, 10], [120, 90, 5]],
  night: [[25, 20, 70], [15, 10, 50]],
  sunset: [[150, 50, 90], [90, 30, 60]], dusk: [[110, 40, 120], [70, 20, 80]], ocean: [[10, 80, 140], [5, 45, 95]],
  abyss: [[10, 25, 70], [5, 12, 45]], lime: [[80, 140, 20], [45, 95, 10]], pink: [[200, 60, 140], [130, 30, 90]],
  ice: [[50, 130, 190], [25, 85, 140]], crimson: [[120, 10, 45], [70, 5, 25]], ink: [[22, 18, 40], [12, 10, 24]],
  amber: [[200, 110, 20], [140, 70, 10]]
} as Record<string, [RGB, RGB]>;

export function colors(L: Builder, b: number, name: string, pulse = true) {
  const [bg, gr] = C[name];
  L.color(b, 'bg', bg); L.color(b, 'gr', gr);
  if (pulse) { L.pulse(b, 'bg', [255, 255, 255], 0.35); L.dropFx(b); }
}

export function gates(L: Builder, b0: number, every: number, los: number[], gap: number) {
  los.forEach((lo, i) => L.gate(b0 + i * every, lo, lo + gap));
  const last = los[los.length - 1];
  return 15 + (last + last + gap) * 15; // centre of the last gap (y units)
}

// ===================================================== EASY
export function easy(): LevelData {
  const L = new Builder(120, 1);
  // intro 0-7 ; cube 8-39
  L.decoIntro(0, 8); L.decoAir(8, 40, ['d_ring', 'd_star', 'd_dia'], 2);
  L.decoCorridor(42, 70); L.decoAir(72, 96, ['d_ring', 'd_star'], 2); L.decoAir(128, 144, ['d_dia', 'deco'], 2);
  events(L, 8, 2, ['s', '.', 's', '.', 's2', 'co', '.', 'isl:2', '.', '.', 's', 'ov:3', 's', '.', 'slab', '.']);
  // ship 40-71 (drop)
  colors(L, 40, 'violet');
  L.portal(40, 'm_ship', 45);
  const cy = gates(L, 42, 2, [1, 2, 3, 3, 2, 1, 1, 2, 3, 4, 3, 2, 2, 3], 5);
  L.coinGate(54, 1);
  // cube with orbs & pads 72-95
  colors(L, 72, 'cyan', false);
  L.portal(72, 'm_cube', cy);
  events(L, 74, 2, ['o', '.', 'p', '.', 's', 'o', '.', 'p', '.', 's2', '.']);
  // ball 96-127 (drop 2)
  colors(L, 96, 'magenta');
  L.portal(96, 'm_ball', 45);
  L.flipper('ball', [98, 100, 102, 104, 106, 108, 110, 112, 114, 116, 118, 120, 122, 124], 128, { early: 70 });
  L.coinLate(110, true);
  // slow outro 128-143
  colors(L, 128, 'blue', false);
  L.portal(128, 'm_cube', 45); L.speed(128, 0);
  events(L, 130, 2, ['s', '.', 'k2', '.', 's', '.']);
  // decoration: a row of floating blocks slides down into view (move trigger), another fades out (alpha trigger)
  for (let i = 0; i < 8; i++) { L.add('b', Math.round(L.X(131) / 30) * 30 + 15 + i * 60, 255, { g: [1] }); L.add('deco', Math.round(L.X(134) / 30) * 30 + 15 + i * 60, 200, { g: [2] }); }
  L.add('tr_move', L.X(129), 360, { tg: 1, dx: 0, dy: -75, dur: 1.2, ease: 'out' });
  L.add('tr_alpha', L.X(136), 360, { tg: 2, op: 0, dur: 1.5 });
  L.add('tr_alpha', L.X(136), 380, { tg: 1, op: 0.3, dur: 1.5 });
  return L.build({
    id: 'neon-meadow', name: 'Neon Meadow', difficulty: 'Easy', stars: 2, endBeat: 146, theme: 'meadow',
    colors: { bg: C.blue[0], gr: C.blue[1] },
    song: { bpm: 120, root: 57, seed: 11, prog: [0, 5, 3, 4], lead: 'square',
      sections: [{ bars: 2, e: 0 }, { bars: 8, e: 1 }, { bars: 8, e: 3 }, { bars: 6, e: 2 }, { bars: 8, e: 3 }, { bars: 5, e: 5 }] }
  });
}

// ===================================================== NORMAL
export function normal(): LevelData {
  const L = new Builder(140, 1);
  L.decoIntro(0, 8); L.decoAir(8, 32, ['d_ring', 'deco', 'd_star'], 2);
  L.decoCorridor(34, 54); L.decoAir(56, 72, ['d_dia', 'd_star'], 2); L.decoAir(96, 120, ['deco', 'd_ring'], 2); L.decoCorridor(138, 166); L.decoAir(168, 176);
  events(L, 8, 2, ['s', '.', 's2', '.', 'isl:2', '.', '.', 'co', 'p', '.', 'ov:2+s2', '.']);
  // UFO 32-55
  colors(L, 32, 'teal');
  L.portal(32, 'm_ufo', 45);
  let cy = gates(L, 34, 2, [1, 2, 2, 3, 3, 2, 1, 2, 3, 3, 2], 5);
  L.coinGate(46, 1);
  // fast cube 56-71
  colors(L, 56, 'orange', false);
  L.portal(56, 'm_cube', cy); L.speed(56, 2, cy);
  events(L, 58, 1, ['o:op', '.', 'p:pp', '.', 'p:pr', '.', '.', 'dash']);
  // wave 72-95
  colors(L, 72, 'violet');
  L.portal(72, 'm_wave', 45); L.speed(72, 1, 45);
  L.wave(73, 94, 'UDUDUUDDUDDUUDUDUUDDUDUD', { segBeats: 0.5, clr: 40, y0: 120 });
  // robot 96-119
  colors(L, 96, 'green', false);
  L.portal(96, 'm_robot', 45);
  events(L, 98, 2, ['rs', '.', 'rl:3', '.', 'ru:2', '.', 'rs', 'D0', '.', 'rl:4', '.']);
  // mini ball 120-135
  colors(L, 120, 'magenta');
  L.portal(120, 'm_ball', 45); L.portal(120, 'z_mini', 45);
  L.mini = true;
  L.flipper('ball', [122, 124, 126, 128, 130, 132], 136, { early: 60, padAt: [128] });
  L.coinLate(126, true);
  L.mini = false;
  // ship with gravity flip 136-167
  colors(L, 136, 'red');
  L.portal(136, 'm_ship', 45); L.portal(136, 'z_norm', 45);
  const los = [1, 2, 3, 3, 2, 2, 3, 4, 4, 3, 2, 2, 3, 3, 2];
  cy = gates(L, 138, 2, los, 4);
  const gc = (i: number) => 15 + (los[i] * 2 + 4) * 15;
  { const y = Builder.py((gc(6) + gc(7)) / 2), x = L.X(151) + 20; L.wall(x, y); L.add('g_f', x, y); }
  { const y = Builder.py((gc(10) + gc(11)) / 2), x = L.X(159) + 20; L.wall(x, y); L.add('g_n', x, y); }
  // outro 168-175
  colors(L, 168, 'night', false);
  L.portal(168, 'm_cube', cy);
  events(L, 170, 2, ['.', 's', '.']);
  return L.build({
    id: 'circuit-breaker', name: 'Circuit Breaker', difficulty: 'Normal', stars: 4, endBeat: 178, theme: 'circuit',
    colors: { bg: C.night[0], gr: C.night[1] },
    song: { bpm: 140, root: 50, seed: 23, prog: [0, 3, 5, 4], lead: 'sawtooth',
      sections: [{ bars: 2, e: 0 }, { bars: 6, e: 1 }, { bars: 6, e: 3 }, { bars: 4, e: 2 }, { bars: 6, e: 3 }, { bars: 6, e: 1 }, { bars: 4, e: 4 }, { bars: 8, e: 3 }, { bars: 3, e: 5 }] }
  });
}

// ===================================================== HARD
export function hard(): LevelData {
  const L = new Builder(150, 1);
  L.decoIntro(0, 8); L.decoAir(8, 32, ['d_dia', 'd_star', 'd_ring'], 2);
  L.decoCorridor(34, 54, 1); L.decoAir(128, 144, ['d_star', 'd_dia'], 2); L.decoAir(144, 160, ['deco', 'd_ring'], 2); L.decoCorridor(162, 170); L.decoAir(184, 192);
  // fast cube 8-31
  colors(L, 8, 'orange', false);
  L.speed(8, 2, 45);
  events(L, 10, 2, ['s2', '.', 's3', '.', 'isl:2', '.', '.', 'o:or', '.', 'co', 'X', '.']);
  L.orbitSaw(10, 16);
  // ship 32-55
  colors(L, 32, 'red');
  L.portal(32, 'm_ship', 45);
  let cy = gates(L, 34, 1, [1, 1, 2, 3, 3, 4, 4, 3, 2, 2, 1, 2, 3, 4, 4, 3, 3, 2, 2, 1, 1], 4);
  L.coinGate(44, 1);
  // spider 56-79
  colors(L, 56, 'violet');
  L.portal(56, 'm_spider', cy);
  const sf: number[] = []; for (let b = 58; b < 78; b++) sf.push(b);
  L.flipper('spider', sf, 80, { early: 34, clear: 20 });
  L.coinLate(62, true);
  // mini wave 80-95
  colors(L, 80, 'cyan');
  L.portal(80, 'm_wave', 45); L.portal(80, 'z_mini', 45); L.speed(80, 1, 45);
  L.mini = true;
  L.wave(81, 94, 'UDDUUDUDDUUDDUDU', { segBeats: 0.25, clr: 34, y0: 120 });
  L.mini = false;
  // dual cube 96-111
  colors(L, 96, 'gold');
  L.portal(96, 'z_norm', 45); L.portal(96, 'm_cube', 45); L.portal(96, 'du_on', 45); L.speed(96, 2, 45);
  L.dual = true;
  events(L, 98, 2, ['s', '.', 's2', '.', 's', '.', 's2']);
  L.dual = false;
  // swing 112-127
  colors(L, 112, 'teal');
  L.portal(112, 'du_off', 45); L.portal(112, 'm_swing', 45);
  cy = gates(L, 114, 1, [2, 3, 3, 4, 4, 3, 2, 2, 3, 4, 4, 3, 3], 4);
  // mirrored cube 3x 128-143
  colors(L, 128, 'magenta');
  L.portal(128, 'm_cube', cy); L.portal(128, 'mi_on', cy); L.speed(128, 3, cy);
  events(L, 130, 2, ['.', '.', 's', '.', 's2', '.', 'w']);
  // robot 144-159
  colors(L, 144, 'green', false);
  L.portal(144, 'mi_off', 45); L.portal(144, 'm_robot', 45); L.speed(144, 2, 45);
  events(L, 146, 2, ['rs', '.', 'rl:4', '.', 'ru:2', '.', 'D0']);
  // ship 4x 160-171
  colors(L, 160, 'red');
  L.portal(160, 'm_ship', 45); L.speed(160, 4, 45);
  cy = gates(L, 162, 2, [1, 2, 3, 2, 1], 4);
  // ball 3x 172-183 with optional green / gravity-dash orbs
  colors(L, 172, 'night');
  L.portal(172, 'm_ball', cy); L.speed(172, 3, cy);
  L.flipper('ball', [174, 176, 178, 180], 184, { early: 50 });
  L.add('og', L.X(177), 120); L.add('odp', L.X(181), 120, { a: 0 });
  // outro 184-191
  colors(L, 184, 'blue', false);
  L.portal(184, 'm_cube', 45); L.speed(184, 1, 45);
  events(L, 186, 2, ['s', '.']);
  return L.build({
    id: 'voltage-spire', name: 'Voltage Spire', difficulty: 'Hard', stars: 7, endBeat: 194, theme: 'spire',
    colors: { bg: C.night[0], gr: C.night[1] },
    song: { bpm: 150, root: 52, seed: 37, prog: [0, 5, 6, 4], lead: 'sawtooth',
      sections: [{ bars: 2, e: 0 }, { bars: 6, e: 2 }, { bars: 6, e: 3 }, { bars: 6, e: 3 }, { bars: 4, e: 4 }, { bars: 4, e: 2 }, { bars: 4, e: 3 }, { bars: 4, e: 3 }, { bars: 4, e: 1 }, { bars: 3, e: 3 }, { bars: 3, e: 3 }, { bars: 3, e: 5 }] }
  });
}

import { skyLanterns, tidalDrift, afterglowRun, gridlock, prismEngine, midnightOverdrive, finalFrequency } from './more';
/** in level-select order (difficulty curve) */
export const designs = [easy, skyLanterns, normal, tidalDrift, afterglowRun, hard, gridlock, prismEngine, midnightOverdrive, finalFrequency];
