// Seven more main levels on a rising difficulty curve. All original: names, layouts, songs and themes.
// Every level: 60-90 s, mode switches on drops, 3 coins on risky routes, proven by the bot (tests/bot.test.ts).
import { Builder, events } from '../builder';
import type { LevelData } from '../types';
import { C, colors, gates } from './index';

/** coin just outside the wave's path at the k-th turn (you have to hug the wall to get it) */
function waveCoin(L: Builder, pts: [number, number][], from: number) {
  for (let k = from; k < pts.length - 1; k++) {
    const [x, y] = pts[k], yp = pts[k - 1][1], yn = pts[k + 1][1];
    if (y > yp && y > yn) { L.coin(x, y + 22); return; }
    if (y < yp && y < yn) { L.coin(x, y - 22); return; }
  }
  throw new Error('no wave turn for a coin');
}
const range = (a: number, b: number, step = 1) => { const r: number[] = []; for (let x = a; x < b; x += step) r.push(x); return r; };

// ===================================================== 2. SKY LANTERNS (Easy)
export function skyLanterns(): LevelData {
  const L = new Builder(128, 1);
  L.decoIntro(0, 8); L.decoAir(8, 48, ['d_star', 'd_ring', 'd_dia'], 2); L.decoCorridor(50, 78); L.dropIn(80, 14); L.decoCorridor(98, 126); L.fadeIn(130, 10);
  events(L, 8, 2, ['s', '.', 'k2', '.', 's', 'co', '.', 'isl:3', '.', '.', '.', 'ov:2+s2', '.', 'o', '.', 'p']);
  colors(L, 40, 'dusk', false);
  events(L, 40, 2, ['s', '.', 's', '.']);
  // ship drop: winding tunnel then gates
  colors(L, 48, 'pink');
  L.portal(48, 'm_ship', 45);
  L.tunnel(50, 1, [3, 3, 4, 4, 5, 5, 5, 4, 4, 3, 3, 3], 5);
  let cy = gates(L, 64, 2, [2, 2, 6, 6, 2, 2, 3, 3], 5);
  L.teleport(67, 150, 255); L.teleport(71, 255, 165);
  L.coinGate(74, 2);
  // breakdown cube
  colors(L, 80, 'sunset', false);
  L.portal(80, 'm_cube', cy);
  events(L, 82, 2, ['.', 's', '.', 'isl:2', '.', '.', 's']);
  // UFO drop
  colors(L, 96, 'violet');
  L.portal(96, 'm_ufo', 45);
  cy = gates(L, 98, 2, [1, 2, 2, 3, 3, 2, 2, 1, 2, 3, 3, 2, 2, 3, 3], 5);
  L.coinGate(112, 1);
  colors(L, 128, 'amber', false);
  L.portal(128, 'm_cube', cy);
  events(L, 130, 2, ['s', '.', 's', '.', '.']);
  return L.build({
    id: 'sky-lanterns', name: 'Sky Lanterns', difficulty: 'Easy', stars: 3, endBeat: 146, theme: 'sunset',
    colors: { bg: C.sunset[0], gr: C.sunset[1] },
    song: { bpm: 128, root: 55, seed: 51, prog: [0, 4, 5, 3], lead: 'square',
      sections: [{ bars: 2, e: 0 }, { bars: 8, e: 1 }, { bars: 2, e: 2 }, { bars: 8, e: 3 }, { bars: 4, e: 4 }, { bars: 8, e: 3 }, { bars: 5, e: 5 }] }
  });
}

// ===================================================== 4. TIDAL DRIFT (Normal)
export function tidalDrift(): LevelData {
  const L = new Builder(132, 1);
  L.decoIntro(0, 8); L.decoAir(8, 40, ['d_ring', 'd_dia', 'deco'], 2); L.dropIn(88, 14); L.decoCorridor(106, 126); L.fadeIn(130, 10);
  events(L, 8, 2, ['s', '.', 's2', '.', 'o', '.', 's', 'co', 'isl:2', '.', '.', '.']);
  colors(L, 32, 'ice', false);
  events(L, 32, 2, ['ov:2+k', '.', 's', '.']);
  // ball drop
  colors(L, 40, 'ocean');
  L.portal(40, 'm_ball', 45);
  L.flipper('ball', range(42, 62, 2), 64, { early: 60 });
  L.coinLate(50, true);
  // wave drop
  colors(L, 64, 'abyss');
  L.portal(64, 'm_wave', 45);
  const pts = L.wave(65, 86, 'UDUUDDUDUDDUUDUD', { segBeats: 0.5, clr: 40, y0: 120 });
  waveCoin(L, pts, 14);
  // breather
  colors(L, 88, 'teal', false);
  L.portal(88, 'm_cube', 45);
  events(L, 90, 2, ['.', 'p:pp', '.', 's', '.', 'o:op', '.']);
  // ship drop: toothy tunnel then gates
  colors(L, 104, 'ocean');
  L.portal(104, 'm_ship', 45);
  L.tunnel(106, 1, [3, 3, 4, 5, 5, 4, 3, 3, 4, 5, 5, 4], 4, 4);
  const cy = gates(L, 120, 1, [3, 2, 2, 3, 3, 4, 4, 3], 4);
  colors(L, 128, 'abyss', false);
  L.portal(128, 'm_cube', cy);
  events(L, 130, 2, ['s', '.', 's', '.']);
  return L.build({
    id: 'tidal-drift', name: 'Tidal Drift', difficulty: 'Normal', stars: 5, endBeat: 146, theme: 'deep',
    colors: { bg: C.ocean[0], gr: C.ocean[1] },
    song: { bpm: 132, root: 53, seed: 61, prog: [0, 5, 2, 6], lead: 'triangle',
      sections: [{ bars: 2, e: 0 }, { bars: 6, e: 1 }, { bars: 2, e: 2 }, { bars: 6, e: 3 }, { bars: 6, e: 3 }, { bars: 4, e: 4 }, { bars: 6, e: 3 }, { bars: 5, e: 5 }] }
  });
}

// ===================================================== 5. AFTERGLOW RUN (Hard)
export function afterglowRun(): LevelData {
  const L = new Builder(140, 1);
  L.decoIntro(0, 8); L.decoAir(8, 48, ['d_dia', 'd_star'], 2); L.dropIn(80, 22); L.decoCorridor(106, 134); L.fadeIn(138, 10);
  colors(L, 8, 'dusk', false);
  L.portal(8, 'm_robot', 45);
  events(L, 10, 2, ['rs', '.', 'rl:3', '.', 'ru:2', '.', 'rs', 'D0', '.', 'rl:4', '.', 'rs2', '.', 'rl:3', '.']);
  colors(L, 40, 'amber', false);
  L.portal(40, 'm_cube', 45);
  events(L, 40, 2, ['.', 'isl:2', '.', '.']);
  // swing drop
  colors(L, 48, 'crimson');
  L.portal(48, 'm_swing', 45);
  let cy = gates(L, 50, 1, [2, 4, 3, 5, 4, 2, 2, 4, 3, 5, 5, 3, 4, 2, 2, 4, 3, 5, 4, 2, 3, 2, 4, 3, 5, 4, 2, 3, 3, 2], 4);
  L.coinGate(56, 2);
  // mini cube breakdown
  colors(L, 80, 'sunset', false);
  L.portal(80, 'm_cube', cy); L.portal(80, 'z_mini', cy);
  L.mini = true;
  events(L, 82, 2, ['s', '.', 's', '.', 'co', '.', 's2', '.', 's', '.', 's']);
  L.mini = false;
  // UFO drop
  colors(L, 104, 'pink');
  L.portal(104, 'z_norm', 45); L.portal(104, 'm_ufo', 45);
  L.tunnel(106, 1, [3, 3, 4, 5, 5, 4, 3, 3, 4, 5, 5, 4], 4, 4);
  cy = gates(L, 120, 1, [2, 3, 4, 2, 2, 4, 4, 2, 3, 2, 4, 3, 3, 2, 2, 3], 4);
  L.coinGate(124, 2);
  colors(L, 136, 'dusk', false);
  L.portal(136, 'm_cube', cy);
  events(L, 138, 2, ['s', '.', 's', '.', '.']);
  return L.build({
    id: 'afterglow-run', name: 'Afterglow Run', difficulty: 'Hard', stars: 6, endBeat: 154, theme: 'sunset',
    colors: { bg: C.dusk[0], gr: C.dusk[1] },
    song: { bpm: 140, root: 57, seed: 71, prog: [5, 3, 0, 4], lead: 'sawtooth',
      sections: [{ bars: 2, e: 0 }, { bars: 8, e: 1 }, { bars: 2, e: 2 }, { bars: 8, e: 3 }, { bars: 6, e: 4 }, { bars: 8, e: 3 }, { bars: 5, e: 5 }] }
  });
}

// ===================================================== 7. GRIDLOCK (Harder)
export function gridlock(): LevelData {
  const L = new Builder(150, 1);
  L.decoIntro(0, 8); L.decoAir(8, 40, ['deco', 'd_ring'], 2); L.dropIn(104, 14); L.decoCorridor(122, 142); L.fadeIn(146, 12);
  events(L, 8, 2, ['s', '.', 'ov:2+s', '.']);
  colors(L, 16, 'pink', false);
  L.speed(16, 2, 45);
  events(L, 18, 2, ['s2', '.', 's3', 'co', '.', 'o:or', '.', '.', 'X', '.', 'ov:1+s2']);
  // dual cube drop
  colors(L, 40, 'crimson');
  L.portal(40, 'm_cube', 45); L.portal(40, 'du_on', 45);
  L.dual = true;
  events(L, 42, 2, ['s', '.', 's2', '.', 's', '.', 's2']);
  L.dual = false;
  // wave drop (2x)
  colors(L, 56, 'violet');
  L.portal(56, 'du_off', 45); L.portal(56, 'm_wave', 45);
  const pts = L.wave(57, 78, 'UUDDUDUDDUUDUDDU', { segBeats: 0.25, clr: 26, y0: 120 });
  waveCoin(L, pts, 18);
  // spider drop
  colors(L, 80, 'ink');
  L.portal(80, 'm_spider', 45);
  L.flipper('spider', range(82, 102, 0.5), 104, { early: 28, clear: 14 });
  L.coinLate(86, true);
  // robot breather (1x)
  colors(L, 104, 'lime', false);
  L.portal(104, 'm_robot', 45); L.speed(104, 1, 45);
  events(L, 106, 2, ['rs', '.', 'rl:3', '.', 'rs', '.', '.']);
  // ship 3x
  colors(L, 120, 'crimson');
  L.portal(120, 'm_ship', 45); L.speed(120, 3, 45);
  L.tunnel(122, 1, [3, 4, 5, 6, 5, 3, 3, 4, 6, 6, 4, 4], 3, 3);
  const cy = gates(L, 136, 1, [3, 1, 3, 5, 4, 2, 2, 3], 3);
  colors(L, 144, 'ink', false);
  L.portal(144, 'm_cube', cy); L.speed(144, 1, cy);
  events(L, 146, 2, ['s', '.', 's', '.', '.']);
  return L.build({
    id: 'gridlock', name: 'Gridlock', difficulty: 'Harder', stars: 8, endBeat: 162, theme: 'neon',
    colors: { bg: C.ink[0], gr: C.ink[1] },
    song: { bpm: 150, root: 50, seed: 83, prog: [0, 6, 5, 4], lead: 'sawtooth',
      sections: [{ bars: 4, e: 0 }, { bars: 6, e: 1 }, { bars: 4, e: 3 }, { bars: 6, e: 3 }, { bars: 6, e: 3 }, { bars: 4, e: 4 }, { bars: 6, e: 3 }, { bars: 5, e: 5 }] }
  });
}

// ===================================================== 8. PRISM ENGINE (Harder)
export function prismEngine(): LevelData {
  const L = new Builder(160, 1);
  L.decoIntro(0, 8); L.decoAir(8, 48, ['d_ring', 'd_star', 'deco'], 2); L.decoCorridor(50, 78, 1); L.dropIn(96, 14); L.decoCorridor(130, 150); L.fadeIn(154, 12);
  colors(L, 8, 'amber', false);
  L.speed(8, 2, 45);
  events(L, 10, 2, ['s2', '.', 's3', '.', 'isl:2', '.', '.', 'co', '.', 'p:pr', '.', '.', 's3', '.', 'o', '.']);
  L.orbitSaw(40, 8);
  events(L, 40, 2, ['.', 's', '.', 's']);
  // ship drop (2x)
  colors(L, 48, 'magenta');
  L.portal(48, 'm_ship', 45);
  L.tunnel(50, 1, [3, 4, 6, 5, 3, 3, 5, 6, 6, 4, 3, 5, 4, 3], 3, 3);
  const cy = gates(L, 64, 1, [3, 1, 2, 4, 5, 3, 2, 1, 3, 4, 5, 3, 2, 3, 2, 2], 3);
  L.coinGate(70, 3);
  // ball (2x)
  colors(L, 80, 'violet');
  L.portal(80, 'm_ball', cy);
  L.flipper('ball', range(82, 94, 2), 96, { early: 38 });
  L.coinLate(86, true);
  // robot breather (1x)
  colors(L, 96, 'green', false);
  L.portal(96, 'm_robot', 45); L.speed(96, 1, 45);
  events(L, 98, 2, ['rs', '.', 'rl:4', '.', 'rs2', '.', '.']);
  // mini wave
  colors(L, 112, 'cyan');
  L.portal(112, 'm_wave', 45); L.portal(112, 'z_mini', 45);
  L.mini = true;
  L.wave(113, 126, 'UDUDDUUDUDUDDUUD', { segBeats: 0.25, clr: 27, y0: 120 });
  L.mini = false;
  // swing 3x
  colors(L, 128, 'magenta');
  L.portal(128, 'z_norm', 45); L.portal(128, 'm_swing', 45); L.speed(128, 3, 45);
  const cy2 = gates(L, 130, 1, [2, 4, 5, 3, 2, 4, 2, 3, 5, 5, 3, 2, 4, 2, 3, 5, 4, 2, 3, 4, 2, 2], 3);
  colors(L, 152, 'amber', false);
  L.portal(152, 'm_cube', cy2); L.speed(152, 1, cy2);
  events(L, 154, 2, ['s', '.', 's', '.', '.']);
  return L.build({
    id: 'prism-engine', name: 'Prism Engine', difficulty: 'Harder', stars: 8, endBeat: 170, theme: 'pulse',
    colors: { bg: [70, 20, 120], gr: [40, 10, 80] },
    song: { bpm: 160, root: 48, seed: 97, prog: [0, 3, 4, 6], lead: 'sawtooth',
      sections: [{ bars: 2, e: 0 }, { bars: 8, e: 1 }, { bars: 2, e: 2 }, { bars: 8, e: 3 }, { bars: 4, e: 3 }, { bars: 4, e: 4 }, { bars: 4, e: 3 }, { bars: 6, e: 3 }, { bars: 5, e: 5 }] }
  });
}

// ===================================================== 9. MIDNIGHT OVERDRIVE (Insane)
export function midnightOverdrive(): LevelData {
  const L = new Builder(165, 1);
  L.decoIntro(0, 8); L.decoAir(8, 40, ['d_dia', 'd_star'], 2); L.dropIn(88, 14); L.decoCorridor(106, 126, 1); L.fadeIn(162, 12);
  colors(L, 8, 'abyss', false);
  L.speed(8, 3, 45);
  events(L, 10, 2, ['s2', '.', 's3', 'co', '.', 'w', '.', 'ov:1+s3', '.', 'o:or', '.']);
  events(L, 32, 2, ['isl:2', '.', '.', '.']);
  // wave 2x
  colors(L, 40, 'ice');
  L.portal(40, 'm_wave', 45); L.speed(40, 2, 45);
  const pts = L.wave(41, 62, 'UDUUDUDDUDUUDDUD', { segBeats: 0.25, clr: 25, y0: 120 });
  waveCoin(L, pts, 16);
  // spider 2x
  colors(L, 64, 'abyss');
  L.portal(64, 'm_spider', 45);
  L.flipper('spider', range(66, 86, 0.5), 88, { early: 26, clear: 12 });
  L.coinLate(70, true);
  // robot breather 1x
  colors(L, 88, 'teal', false);
  L.portal(88, 'm_robot', 45); L.speed(88, 1, 45);
  events(L, 90, 2, ['rs', '.', 'rl:4', '.', 'rs', '.', '.']);
  // ship 3x
  colors(L, 104, 'crimson');
  L.portal(104, 'm_ship', 45); L.speed(104, 3, 45);
  L.tunnel(106, 1, [3, 5, 6, 6, 4, 3, 3, 5, 6, 4, 3, 4], 3, 2);
  gates(L, 119, 1, [4, 2, 4, 1, 3, 5, 3, 1, 2], 3);
  // dual cube 3x
  colors(L, 128, 'ice');
  L.portal(128, 'm_cube', 135); L.portal(128, 'du_on', 135);
  L.dual = true;
  events(L, 130, 2, ['.', 's', '.', 's2', '.', 's', '.']);
  L.dual = false;
  // ball 3x
  colors(L, 144, 'abyss');
  L.portal(144, 'du_off', 45); L.portal(144, 'm_ball', 45);
  L.flipper('ball', range(146, 158, 2), 160, { early: 34 });
  colors(L, 160, 'ink', false);
  L.portal(160, 'm_cube', 45); L.speed(160, 1, 45);
  events(L, 162, 2, ['s', '.', '.']);
  return L.build({
    id: 'midnight-overdrive', name: 'Midnight Overdrive', difficulty: 'Insane', stars: 9, endBeat: 178, theme: 'deep',
    colors: { bg: C.abyss[0], gr: C.abyss[1] },
    song: { bpm: 165, root: 49, seed: 113, prog: [0, 5, 3, 4], lead: 'sawtooth',
      sections: [{ bars: 2, e: 0 }, { bars: 6, e: 1 }, { bars: 2, e: 2 }, { bars: 6, e: 3 }, { bars: 6, e: 3 }, { bars: 4, e: 4 }, { bars: 6, e: 3 }, { bars: 4, e: 3 }, { bars: 4, e: 3 }, { bars: 5, e: 5 }] }
  });
}

// ===================================================== 10. FINAL FREQUENCY (Insane)
export function finalFrequency(): LevelData {
  const L = new Builder(174, 1);
  L.decoIntro(0, 8); L.decoAir(8, 32, ['deco', 'd_ring'], 2); L.decoCorridor(34, 70, 1); L.dropIn(72, 14); L.decoCorridor(146, 166, 1); L.fadeIn(170, 12);
  colors(L, 8, 'pink', false);
  L.speed(8, 2, 45);
  events(L, 10, 2, ['s2', '.', 's3', 'co', '.', 'X', '.']);
  events(L, 24, 2, ['isl:3', '.', '.', '.']);
  // ship 3x
  colors(L, 32, 'crimson');
  L.portal(32, 'm_ship', 45); L.speed(32, 3, 45);
  L.tunnel(34, 1, [3, 5, 6, 6, 4, 3, 3, 5, 6, 5, 3, 4], 3, 2);
  let cy = gates(L, 47, 1, [5, 3, 4, 2, 3, 1, 3, 5, 3], 3);
  L.coinGate(50, 3);
  // UFO
  colors(L, 56, 'violet');
  L.portal(56, 'm_ufo', cy);
  cy = gates(L, 58, 1, [3, 1, 3, 4, 2, 4, 5, 3, 1, 2, 4, 3, 2, 2], 4);
  // robot breather 1x
  colors(L, 72, 'lime', false);
  L.portal(72, 'm_robot', cy); L.speed(72, 1, cy);
  events(L, 74, 2, ['rs', '.', 'rl:3', '.', 'rs', '.', '.']);
  // wave 3x
  colors(L, 88, 'ice');
  L.portal(88, 'm_wave', 45); L.speed(88, 3, 45);
  const pts = L.wave(89, 110, 'UDUDDUUDUDUUDDUD', { segBeats: 0.25, clr: 24, y0: 120 });
  waveCoin(L, pts, 18);
  // spider 2x
  colors(L, 112, 'ink');
  L.portal(112, 'm_spider', 45); L.speed(112, 2, 45);
  L.flipper('spider', range(114, 126, 0.5), 128, { early: 26, clear: 12 });
  // mirrored mini cube build
  colors(L, 128, 'amber', false);
  L.portal(128, 'm_cube', 45); L.portal(128, 'z_mini', 45); L.portal(128, 'mi_on', 45);
  L.mini = true;
  events(L, 130, 2, ['s', '.', 's', '.', 's', '.', 's']);
  L.mini = false;
  // swing 3x
  colors(L, 144, 'crimson');
  L.portal(144, 'mi_off', 45); L.portal(144, 'z_norm', 45); L.portal(144, 'm_swing', 45); L.speed(144, 3, 45);
  cy = gates(L, 146, 1, [2, 4, 5, 3, 1, 3, 5, 3, 2, 4, 5, 3, 1, 2, 4, 5, 3, 2, 4, 3, 2, 2], 3);
  colors(L, 168, 'pink', false);
  L.portal(168, 'm_cube', cy); L.speed(168, 1, cy);
  events(L, 170, 2, ['s', '.', '.']);
  return L.build({
    id: 'final-frequency', name: 'Final Frequency', difficulty: 'Insane', stars: 10, endBeat: 186, theme: 'neon',
    colors: { bg: [40, 10, 60], gr: [24, 6, 36] },
    song: { bpm: 174, root: 52, seed: 131, prog: [0, 5, 6, 4], lead: 'sawtooth',
      sections: [{ bars: 2, e: 0 }, { bars: 4, e: 1 }, { bars: 2, e: 2 }, { bars: 6, e: 3 }, { bars: 4, e: 3 }, { bars: 4, e: 4 }, { bars: 6, e: 3 }, { bars: 4, e: 3 }, { bars: 4, e: 2 }, { bars: 6, e: 3 }, { bars: 5, e: 5 }] }
  });
}
