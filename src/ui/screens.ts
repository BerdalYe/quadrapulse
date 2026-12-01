// Menus: main menu, level select, icon kit, achievements, stats, settings, song dialog, pause, results, HUD, toasts.
import { h, clearUI, ui, toast, download, pickFile, fmtTime } from './dom';
import { icon } from './svg';
import { app } from '../app';
import { LEVELS, solutionFor } from '../levels';
import type { LevelData } from '../levels/types';
import { Play, type RunStats } from '../game/play';
import { Sim } from '../engine/sim';
import { save, persist, progress, exportSave, importSave, putSong, getSong, delSong, defaultSave } from '../save/save';
import { audio, songLength } from '../audio/audio';
import { input } from '../input/input';
import { drawCube, drawPlayer, ICON_SHAPES } from '../render/icons';
import { unrle } from '../engine/solver';
import { drawThemeBackground, THEME_IDS, type ThemeId } from '../render/themes';
import { COLORS, TRAILS, DEATHS, UNLOCKS, ACHIEVEMENTS, snapshot, isUnlocked, reqText, maxStars, maxCoins, popcount, type UnlockKind } from '../game/progress';

const MENU_SONG = { bpm: 128, root: 53, seed: 5, prog: [0, 5, 3, 4], lead: 'triangle' as const, sections: [{ bars: 4, e: 0 }, { bars: 8, e: 1 }, { bars: 4, e: 2 }, { bars: 8, e: 3 }, { bars: 8, e: 4 }] };

function allLevels(): LevelData[] { return [...LEVELS, ...Object.values(save.custom)]; }
export function applySpin() { Sim.spin = save.settings.spin === 'gd' ? 1 : 0.5; }
function setTheme() { document.documentElement.style.setProperty('--c1', save.icon.c1); document.documentElement.style.setProperty('--c2', save.icon.c2); }
const back = (f: () => void) => h('button', { class: 'btn round back-btn', 'aria-label': 'Back', title: 'Back (Esc)', onclick: () => { audio.click(); f(); } }, icon('back'));
const tile = (ico: string, label: string, color: string, f: () => void, id?: string) =>
  h('button', { class: 'tile ' + color, 'aria-label': label, id, onclick: f }, icon(ico), h('span', {}, label));
const roundBtn = (ico: string, label: string, f: () => void) => h('button', { class: 'btn round big-round', 'aria-label': label, title: label, onclick: f }, icon(ico));

// ---------------------------------------------------------------- toasts for achievements
app.achieved = list => {
  list.forEach((a, i) => setTimeout(() => {
    audio.fanfare();
    const el = h('div', { class: 'ach-toast' }, h('div', { class: 'ach-icon' }, '🏆'),
      h('div', {}, h('b', {}, 'Achievement: ' + a.name), h('div', { class: 'label' }, a.desc + (a.reward ? ' · unlocked a new cosmetic!' : ''))));
    document.body.append(el);
    setTimeout(() => el.classList.add('out'), 3200);
    setTimeout(() => el.remove(), 3800);
  }, i * 900));
};

// ---------------------------------------------------------------- attract mode + menu music
export function startDemo() {
  if (app.demo) return;
  const sol = solutionFor(LEVELS[0].id);
  app.demo = new Play(LEVELS[0], { practice: false, testMode: true, demo: { inputs: unrle(sol.rle), K: sol.K } });
}
export function menuMusic() {
  if (!app.menuMusic || app.menuPlaying) return;
  app.menuPlaying = true;
  audio.play(MENU_SONG, 0);
}
const startMusic = () => { if (!app.menuMusic) { app.menuMusic = true; menuMusic(); } };

function totalsPill() {
  const s = snapshot();
  return h('div', { class: 'totals' },
    h('span', { title: 'Stars' }, `★ ${s.stars}/${maxStars()}`),
    h('span', { class: 'coin-t', title: 'Coins' }, `● ${s.coins}/${maxCoins()}`),
    h('span', { title: 'Achievements' }, `🏆 ${Object.keys(save.achievements).length}/${ACHIEVEMENTS.length}`));
}

export function showMenu() {
  app.play = null; app.editor = null; input.enabled = false;
  startDemo(); setTheme();
  clearUI();
  const nav = (f: () => void) => () => { audio.click(); startMusic(); f(); };
  ui().append(h('div', { class: 'screen menu', onpointerdown: startMusic },
    h('div', { class: 'corner-r' }, totalsPill()),
    h('h1', { class: 'title logo' }, 'QUADRAPULSE'),
    h('div', { class: 'subtitle' }, 'Jump, fly and flip to the beat'),
    h('div', { class: 'main-row' },
      tile('kit', 'Icon kit', 'pink', nav(showIcons)),
      h('button', { class: 'play-big', id: 'play-btn', 'aria-label': 'Play', onclick: nav(showLevels) }, icon('play')),
      tile('tools', 'Editor', 'orange', nav(() => app.openEditor(null)))),
    h('div', { class: 'row round-row' },
      roundBtn('trophy', 'Achievements', nav(showAchievements)),
      roundBtn('stats', 'Stats', nav(showStats)),
      roundBtn('gear', 'Settings', nav(() => showSettings(showMenu)))),
    h('div', { class: 'small-note' }, 'Space / ↑ / W / click / tap / gamepad A to jump · Esc to pause · Z/X checkpoints in practice')
  ));
}

// ---------------------------------------------------------------- difficulty faces (original, simple emoji-style)
const DIFF_COL: Record<string, string> = { Easy: '#3cd8ff', Normal: '#5dff5d', Hard: '#ffb43c', Harder: '#ff5a3c', Insane: '#ff3cc8', Custom: '#a35aff' };
export function drawFace(c: CanvasRenderingContext2D, diff: string, r: number) {
  const col = DIFF_COL[diff] || '#aaa';
  c.save();
  c.shadowColor = col; c.shadowBlur = 12;
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fillStyle = col; c.fill();
  c.shadowBlur = 0; c.lineWidth = r * 0.12; c.strokeStyle = '#000'; c.stroke();
  c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineCap = 'round'; c.lineWidth = r * 0.12;
  const eye = (x: number, y: number, s: number) => { c.beginPath(); c.arc(x * r, y * r, s * r, 0, Math.PI * 2); c.fill(); };
  switch (diff) {
    case 'Easy': eye(-0.35, -0.2, 0.12); eye(0.35, -0.2, 0.12); c.beginPath(); c.arc(0, 0.05, r * 0.45, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); break;
    case 'Normal': eye(-0.35, -0.2, 0.13); eye(0.35, -0.2, 0.13); c.beginPath(); c.moveTo(-0.4 * r, 0.3 * r); c.quadraticCurveTo(0, 0.55 * r, 0.4 * r, 0.3 * r); c.stroke(); break;
    case 'Hard': eye(-0.35, -0.15, 0.13); eye(0.35, -0.15, 0.13); c.beginPath(); c.moveTo(-0.55 * r, -0.5 * r); c.lineTo(-0.15 * r, -0.4 * r); c.moveTo(0.55 * r, -0.5 * r); c.lineTo(0.15 * r, -0.4 * r); c.moveTo(-0.35 * r, 0.4 * r); c.lineTo(0.35 * r, 0.4 * r); c.stroke(); break;
    case 'Harder': eye(-0.35, -0.1, 0.14); eye(0.35, -0.1, 0.14); c.beginPath(); c.moveTo(-0.6 * r, -0.55 * r); c.lineTo(-0.15 * r, -0.3 * r); c.moveTo(0.6 * r, -0.55 * r); c.lineTo(0.15 * r, -0.3 * r); c.moveTo(-0.35 * r, 0.5 * r); c.quadraticCurveTo(0, 0.25 * r, 0.35 * r, 0.5 * r); c.stroke(); break;
    case 'Insane': {
      c.fillStyle = '#fff'; eye(-0.35, -0.12, 0.16); eye(0.35, -0.12, 0.16); c.fillStyle = '#000'; eye(-0.35, -0.12, 0.07); eye(0.35, -0.12, 0.07);
      c.beginPath(); c.moveTo(-0.65 * r, -0.6 * r); c.lineTo(-0.12 * r, -0.32 * r); c.moveTo(0.65 * r, -0.6 * r); c.lineTo(0.12 * r, -0.32 * r); c.stroke();
      c.beginPath(); c.moveTo(-0.45 * r, 0.42 * r); for (let i = 0; i < 6; i++) c.lineTo((-0.45 + (i + 1) * 0.15) * r, (i % 2 ? 0.42 : 0.28) * r); c.stroke();
      break;
    }
    default: eye(-0.3, -0.15, 0.12); eye(0.3, -0.15, 0.12); c.beginPath(); c.arc(0, 0.2 * r, r * 0.2, 0, Math.PI * 2); c.stroke();
  }
  c.restore();
}
function faceCanvas(diff: string, px = 64) {
  const cv = h('canvas', { width: px * 2, height: px * 2, class: 'face', style: { width: px + 'px', height: px + 'px' } }) as HTMLCanvasElement;
  const c = cv.getContext('2d')!; c.translate(px, px); drawFace(c, diff, px * 0.8);
  return cv;
}
function coinSlots(mask: number, n = 3, big = false) {
  return h('div', { class: 'coins' + (big ? ' big' : '') }, ...Array.from({ length: n }, (_, i) => h('span', { class: 'cslot' + ((mask >> i) & 1 ? ' got' : '') })));
}

// ---------------------------------------------------------------- level select (themed cards)
let levelPage = 0;
export function showLevels() {
  app.play = null; input.enabled = false; startDemo();
  menuMusic();
  clearUI();
  const levels = allLevels();
  levelPage = Math.max(0, Math.min(levelPage, levels.length - 1));
  const L = levels[levelPage];
  const pr = progress(L.id);
  const isCustom = !!save.custom[L.id];
  const diff = isCustom ? 'Custom' : L.difficulty;
  const songSet = save.songs[L.id];
  const bgc = h('canvas', { class: 'card-bg' }) as HTMLCanvasElement;
  const card = h('div', { class: 'card level-card', style: { borderColor: DIFF_COL[diff] } },
    bgc,
    h('div', { class: 'card-top' },
      faceCanvas(diff, 64),
      h('div', { class: 'card-title' },
        h('div', { class: 'name' }, L.name),
        h('div', { class: 'meta' }, h('span', { class: 'diff ' + diff }, diff), ` ★ ${L.stars || 1} · ${L.song.bpm} BPM · ${fmtTime(songLength(L.song))}${songSet ? ' · ♪ ' + songSet.name : ''}`)),
      isCustom ? null : coinSlots(pr.coins || 0, 3, true)),
    h('div', { class: 'label' }, 'Normal mode'),
    h('div', { class: 'bar' }, h('i', { style: { width: pr.best + '%' } }), h('b', {}, pr.best + '%')),
    h('div', { class: 'label' }, 'Practice mode'),
    h('div', { class: 'bar practice' }, h('i', { style: { width: pr.practice + '%' } }), h('b', {}, pr.practice + '%')),
    h('div', { class: 'meta small' }, `Attempts ${pr.attempts} · jumps ${pr.jumps}${pr.completed ? ` · ✔ completed${pr.time ? ' in ' + fmtTime(pr.time) : ''}` : ''}`),
    h('div', { class: 'row' },
      h('button', { class: 'btn green big', id: 'start-level', onclick: () => startLevel(L, false) }, '▶ Play'),
      h('button', { class: 'btn', onclick: () => startLevel(L, true) }, '◆ Practice'),
      h('button', { class: 'btn pink', onclick: () => showSongDialog(L) }, '♪ Song')),
    isCustom ? h('div', { class: 'row', style: { marginTop: '8px' } },
      h('button', { class: 'btn orange small', onclick: () => app.openEditor(L) }, 'Edit'),
      h('button', { class: 'btn red small', onclick: () => { if (confirm(`Delete "${L.name}"?`)) { delete save.custom[L.id]; persist(); levelPage = 0; showLevels(); } } }, 'Delete')) : null
  );
  const go = (d: number) => { audio.click(); levelPage = (levelPage + d + levels.length) % levels.length; showLevels(); };
  const dots = h('div', { class: 'dots' }, ...levels.map((l, i) => h('span', { class: 'dot' + (i === levelPage ? ' on' : '') + (progress(l.id).completed ? ' done' : ''), style: { background: i === levelPage ? DIFF_COL[save.custom[l.id] ? 'Custom' : l.difficulty] : '' }, onclick: () => { levelPage = i; showLevels(); } })));
  const scr = h('div', { class: 'screen dim levels' },
    h('div', { class: 'corner-r' }, totalsPill()),
    h('h2', { class: 'gold' }, 'Select a level'),
    h('div', { class: 'row', style: { flexWrap: 'nowrap', width: '100%', justifyContent: 'center' } },
      h('button', { class: 'btn round big-round', 'aria-label': 'Previous level', onclick: () => go(-1) }, icon('prev')),
      card,
      h('button', { class: 'btn round big-round', 'aria-label': 'Next level', onclick: () => go(1) }, icon('next'))),
    dots,
    back(showMenu));
  // keyboard and swipe navigation
  scr.tabIndex = -1;
  scr.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'Enter') startLevel(L, false); });
  let sx = 0; card.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  card.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1); });
  ui().append(scr);
  scr.focus();
  // themed background on the card
  requestAnimationFrame(() => {
    const r = bgc.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    bgc.width = Math.max(1, r.width * dpr); bgc.height = Math.max(1, r.height * dpr);
    const c = bgc.getContext('2d')!; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const theme = ((THEME_IDS as string[]).includes(L.theme || '') ? L.theme : 'pulse') as ThemeId;
    drawThemeBackground(theme, c, { W: r.width, H: r.height, scale: r.height / 320, camX: levelPage * 900, camY: 0, mirror: false }, L.colors.bg, 0.3, 1);
  });
}

// ---------------------------------------------------------------- start a level
export async function startLevel(L: LevelData, practice: boolean, extra: Partial<import('../game/play').PlayOpts> = {}, onExit?: () => void) {
  audio.ensure(); audio.stop(); app.menuPlaying = false;
  let custom: { buffer: AudioBuffer; offset: number; bpm: number } | null = null;
  const set = save.songs[L.id];
  if (set) {
    try {
      const data = await getSong(L.id);
      if (data) custom = { buffer: await audio.decode(data), offset: set.offset, bpm: set.bpm };
    } catch { toast('Could not load the custom song, using the built-in one'); }
  }
  app.demo = null;
  const play = new Play(L, { practice, custom, ...extra });
  app.play = play;
  app.exitPlay = onExit || (() => { audio.stop(); app.menuPlaying = false; showLevels(); });
  play.onComplete = s => showComplete(s);
  input.enabled = true;
  showHud();
}

export function showHud() {
  clearUI();
  const p = app.play!;
  const stop = (e: Event) => e.stopPropagation();
  ui().append(h('div', {},
    h('button', { class: 'btn round hud-pause', 'aria-label': 'Pause', onclick: (e: Event) => { e.stopPropagation(); showPause(); } }, '❚❚'),
    p.practice && !save.settings.hidePracticeBtns ? h('div', { class: 'hud-practice' },
      h('button', { class: 'btn green round', title: 'Place checkpoint (Z)', 'aria-label': 'Place checkpoint', ontouchstart: stop, onmousedown: stop, onclick: () => p.placeCheckpoint() }, '◆'),
      h('button', { class: 'btn red round', title: 'Remove checkpoint (X)', 'aria-label': 'Remove checkpoint', ontouchstart: stop, onmousedown: stop, onclick: () => p.removeCheckpoint() }, '✕')) : null));
}

export function showPause() {
  const p = app.play;
  if (!p || p.state !== 'play') return;
  p.pause(); input.enabled = false;
  clearUI();
  const vol = (label: string, key: 'music' | 'sfx') => h('label', { class: 'opt' }, label,
    h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: String(save.settings[key]), oninput: (e: Event) => {
      save.settings[key] = +(e.target as HTMLInputElement).value; audio.setVolumes(save.settings.music, save.settings.sfx); persist(); } }));
  const pr = progress(p.level.id);
  ui().append(h('div', { class: 'screen dim' },
    h('div', { class: 'panel col pop pause-panel', style: { maxWidth: '440px' } },
      h('h2', { class: 'gold', style: { textAlign: 'center' } }, p.level.name),
      h('div', { class: 'label' }, 'Normal'), h('div', { class: 'bar' }, h('i', { style: { width: pr.best + '%' } }), h('b', {}, pr.best + '%')),
      h('div', { class: 'label' }, 'Practice'), h('div', { class: 'bar practice' }, h('i', { style: { width: pr.practice + '%' } }), h('b', {}, pr.practice + '%')),
      h('button', { class: 'btn green pill', id: 'resume', onclick: () => { input.enabled = true; showHud(); p.resume(); } }, icon('play'), ' Resume'),
      h('button', { class: 'btn green pill', onclick: () => { input.enabled = true; showHud(); p.restart(); } }, icon('restart'), ' Restart'),
      h('button', { class: 'btn green pill', onclick: () => { input.enabled = true; p.setPractice(!p.practice); showHud(); } }, icon('practice'), p.practice ? ' Normal mode' : ' Practice mode'),
      h('button', { class: 'btn green pill', onclick: () => { audio.stop(); app.play = null; app.exitPlay?.(); } }, icon('home'), ' Exit level'),
      vol('Music', 'music'), vol('SFX', 'sfx'))));
}

// ---------------------------------------------------------------- results (count-up stats, coins, new best, stars)
export function showComplete(s: RunStats) {
  input.enabled = false;
  const p = app.play!;
  clearUI();
  const test = !!p.opts.testMode;
  const countUp = (el: HTMLElement, to: number, fmt = (n: number) => String(Math.round(n)), delay = 0) => {
    const t0 = performance.now() + delay;
    const tick = () => { const u = Math.min(1, Math.max(0, (performance.now() - t0) / 700)); el.textContent = fmt(to * (1 - Math.pow(1 - u, 3))); if (u < 1 && el.isConnected) requestAnimationFrame(tick); };
    tick();
  };
  const a = h('b', {}, '0'), j = h('b', {}, '0'), t = h('b', {}, '0:00');
  const newBest = !s.practice && !test && s.prevBest < 100;
  const coinRow = h('div', { class: 'coins big result-coins' }, ...[0, 1, 2].map(i => {
    const got = (s.coins >> i) & 1, fresh = (s.newCoins >> i) & 1, own = (s.owned >> i) & 1;
    return h('span', { class: 'cslot' + (got || own ? ' got' : '') + (fresh ? ' fresh' : ''), style: { animationDelay: (0.4 + i * 0.25) + 's' } });
  }));
  ui().append(h('div', { class: 'screen dim' },
    h('div', { class: 'panel col results', style: { maxWidth: '460px' } },
      h('h2', { class: 'res-title gold' + (s.practice ? ' green-t' : '') }, s.practice ? 'Practice complete!' : 'Level complete!'),
      h('div', { class: 'row', style: { gap: '10px' } }, faceCanvas(test ? 'Custom' : p.level.difficulty, 44), h('div', { style: { fontSize: '22px', fontWeight: '800' } }, p.level.name)),
      newBest ? h('div', { class: 'badge new-best' }, 'NEW BEST · 100%') : null,
      s.starsEarned ? h('div', { class: 'badge stars-earned' }, `+${s.starsEarned} ★`) : null,
      !s.practice && !test ? coinRow : null,
      h('div', { class: 'stat' }, 'Attempts', a),
      h('div', { class: 'stat' }, 'Jumps', j),
      h('div', { class: 'stat' }, 'Time', t),
      h('div', { class: 'row', style: { marginTop: '10px' } },
        h('button', { class: 'btn green', id: 'replay', onclick: () => { const L = p.level; const o = p.opts; startLevel(L, o.practice, { start: o.start, testMode: o.testMode }, app.exitPlay || undefined); } }, '↻ Replay'),
        h('button', { class: 'btn gray', onclick: () => { app.play = null; app.exitPlay?.(); } }, test ? 'Back to editor' : 'Levels')))));
  countUp(a, s.attempts, undefined, 200); countUp(j, s.jumps, undefined, 300); countUp(t, s.time, fmtTime, 400);
  if (s.newCoins) setTimeout(() => audio.coin(), 500);
}

// ---------------------------------------------------------------- icon kit (cosmetics with unlock requirements)
let kitTab: UnlockKind = 'shape';
export function showIcons() {
  clearUI();
  const snap = snapshot();
  const prev = h('canvas', { class: 'preview' }) as HTMLCanvasElement;
  const draw = () => {
    const r = prev.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    prev.width = Math.max(1, r.width * dpr); prev.height = Math.max(1, r.height * dpr);
    const c = prev.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
    const modes = ['cube', 'ship', 'ball', 'ufo', 'wave', 'robot', 'spider', 'swing'];
    const step = r.width / modes.length, sc = Math.min(step / 42, r.height / 50);
    const tt = performance.now() / 1000;
    modes.forEach((m, i) => {
      c.save(); c.translate(step * (i + 0.5), r.height / 2 + Math.sin(tt * 3 + i) * 3); c.scale(sc, sc);
      if (save.icon.glow) { c.shadowColor = save.icon.c2; c.shadowBlur = 10; }
      drawPlayer(c, m, save.icon, m === 'cube' ? (tt * 90) % 360 : 0, tt, 1, true); c.restore();
    });
  };
  const lockOf = (kind: UnlockKind, id: string | number) => UNLOCKS.find(u => u.kind === kind && u.id === id)!;
  const tile = (kind: UnlockKind, id: string | number, content: Node, selected: boolean, onPick: () => void) => {
    const u = lockOf(kind, id), open = isUnlocked(u, snap);
    const el = h('div', { class: 'kit-tile' + (selected ? ' sel' : '') + (open ? '' : ' locked'), title: open ? u.name : 'Locked: ' + reqText(u.req), role: 'button', 'aria-label': (open ? '' : 'Locked ') + u.name },
      content, open ? null : h('div', { class: 'lock' }, '🔒'), open ? null : h('div', { class: 'req' }, reqText(u.req).replace('Achievement: ', '🏆 ').replace(/ \(.*\)$/, '')));
    el.onclick = () => { if (!open) { toast('Locked · ' + reqText(u.req)); return; } onPick(); persist(); setTheme(); audio.click(); showIcons(); };
    return el;
  };
  let grid: HTMLElement;
  if (kitTab === 'shape') {
    grid = h('div', { class: 'kit-grid' });
    for (let i = 0; i < ICON_SHAPES; i++) {
      const cv = h('canvas', { width: 108, height: 108 }) as HTMLCanvasElement;
      const c = cv.getContext('2d')!; c.translate(54, 54); c.scale(2.6, 2.6); drawCube(c, i, save.icon.c1, save.icon.c2);
      grid.append(tile('shape', i, cv, save.icon.shape === i, () => { save.icon.shape = i; }));
    }
  } else if (kitTab === 'color') {
    grid = h('div', { class: 'col' });
    for (const key of ['c1', 'c2'] as const) {
      const g = h('div', { class: 'kit-grid colors' });
      COLORS.forEach((col, i) => g.append(tile('color', i, h('div', { class: 'swatch', style: { background: col } }), save.icon[key] === col, () => { save.icon[key] = col; })));
      grid.append(h('div', { class: 'label' }, key === 'c1' ? 'Primary colour' : 'Secondary colour'), g);
    }
  } else if (kitTab === 'trail') {
    grid = h('div', { class: 'kit-grid wide' }, ...TRAILS.map(t => tile('trail', t.id, h('div', { class: 'kit-name' }, t.name), save.icon.trail === t.id, () => { save.icon.trail = t.id; })));
  } else {
    grid = h('div', { class: 'kit-grid wide' }, ...DEATHS.map(d => tile('death', d.id, h('div', { class: 'kit-name' }, d.name), save.icon.death === d.id, () => { save.icon.death = d.id; })));
  }
  const tabBtn = (k: UnlockKind, label: string) => h('button', { class: 'btn small' + (kitTab === k ? ' green' : ' gray'), onclick: () => { kitTab = k; showIcons(); } }, label);
  ui().append(h('div', { class: 'screen dim' },
    h('div', { class: 'corner-r' }, totalsPill()),
    h('h2', { class: 'gold' }, 'Icon kit'),
    h('div', { class: 'panel col' },
      prev,
      h('div', { class: 'row' }, tabBtn('shape', 'Cubes'), tabBtn('color', 'Colours'), tabBtn('trail', 'Trails'), tabBtn('death', 'Death effects')),
      grid,
      h('label', { class: 'opt' }, 'Glow', h('input', { type: 'checkbox', checked: save.icon.glow, onchange: (e: Event) => { save.icon.glow = (e.target as HTMLInputElement).checked; persist(); } })),
      h('div', { class: 'small-note' }, 'Earn ★ by completing levels, collect coins and achievements to unlock more.')),
    back(showMenu)));
  requestAnimationFrame(draw);
  const iv = setInterval(() => { if (!prev.isConnected) clearInterval(iv); else draw(); }, 50);
}

// ---------------------------------------------------------------- achievements + stats
export function showAchievements() {
  clearUI();
  const list = h('div', { class: 'ach-list' }, ...ACHIEVEMENTS.map(a => {
    const got = !!save.achievements[a.id];
    const rw = a.reward ? a.reward.split(':') : null;
    const rtxt = rw ? `Unlocks ${rw[0] === 'shape' ? 'a cube design' : rw[0] === 'color' ? 'a colour' : rw[0] === 'trail' ? 'the "' + (TRAILS.find(t => t.id === rw[1])?.name ?? '') + '" trail' : 'the "' + (DEATHS.find(t => t.id === rw[1])?.name ?? '') + '" death effect'}` : '';
    return h('div', { class: 'ach' + (got ? ' got' : '') }, h('div', { class: 'ach-icon' }, got ? '🏆' : '🔒'),
      h('div', {}, h('b', {}, a.name), h('div', { class: 'label' }, a.desc), h('div', { class: 'label reward' }, rtxt)));
  }));
  ui().append(h('div', { class: 'screen dim' },
    h('h2', { class: 'gold' }, `Achievements ${Object.keys(save.achievements).length}/${ACHIEVEMENTS.length}`),
    h('div', { class: 'panel' }, list), back(showMenu)));
}

export function showStats() {
  clearUI();
  const s = snapshot(), st = save.stats;
  const row = (k: string, v: string) => h('div', { class: 'stat' }, k, h('b', {}, v));
  const per = h('div', { class: 'col', style: { gap: '4px' } }, ...LEVELS.map(L => {
    const p = progress(L.id);
    return h('div', { class: 'stat small' }, h('span', {}, L.name), h('span', {}, `${p.best}% · `, coinSlots(p.coins || 0), ` · ${p.attempts} att.`));
  }));
  ui().append(h('div', { class: 'screen dim' },
    h('h2', { class: 'gold' }, 'Stats'),
    h('div', { class: 'panel col', style: { maxWidth: '520px' } },
      row('Stars', `${s.stars} / ${maxStars()}`), row('Coins', `${s.coins} / ${maxCoins()}`),
      row('Levels completed', `${s.completed} / ${LEVELS.length}`), row('Achievements', `${Object.keys(save.achievements).length} / ${ACHIEVEMENTS.length}`),
      row('Attempts', String(st.attempts)), row('Jumps', String(st.jumps)), row('Crashes', String(st.deaths || 0)),
      row('Practice clears', String(st.practiceClears || 0)), row('Play time', fmtTime(st.playTime || 0)), row('Editor saves', String(st.editorSaves || 0)),
      h('div', { class: 'label', style: { marginTop: '8px' } }, 'Per level'), per),
    back(showMenu)));
  void popcount;
}

// ---------------------------------------------------------------- settings
export function showSettings(backTo: () => void) {
  clearUI();
  const s = save.settings;
  type BoolKey = 'fps' | 'hitboxes' | 'particles' | 'lowDetail' | 'decimals' | 'hideAttempts' | 'hidePracticeBtns' | 'noShake' | 'deathFx' | 'autoCheckpoints';
  const tog = (label: string, key: BoolKey) => h('label', { class: 'opt' }, label,
    h('input', { type: 'checkbox', checked: s[key], onchange: (e: Event) => { s[key] = (e.target as HTMLInputElement).checked; persist(); } }));
  const vol = (label: string, key: 'music' | 'sfx') => h('label', { class: 'opt' }, label,
    h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: String(s[key]), 'aria-label': label,
      oninput: (e: Event) => { s[key] = +(e.target as HTMLInputElement).value; audio.setVolumes(s.music, s.sfx); persist(); } }));
  ui().append(h('div', { class: 'screen dim' },
    h('h2', { class: 'gold' }, 'Settings'),
    h('div', { class: 'panel col', style: { maxWidth: '460px' } },
      vol('Music volume', 'music'), vol('SFX volume', 'sfx'),
      h('div', { class: 'label' }, 'Display'),
      tog('Show FPS', 'fps'), tog('Show hitboxes', 'hitboxes'), tog('Particles', 'particles'), tog('Low detail (faster on old phones)', 'lowDetail'),
      tog('Percentage decimals', 'decimals'), tog('Hide attempt text', 'hideAttempts'), tog('Disable screen shake', 'noShake'), tog('Death effect', 'deathFx'),
      h('div', { class: 'label' }, 'Practice'),
      tog('Auto-checkpoints', 'autoCheckpoints'), tog('Hide practice buttons', 'hidePracticeBtns'),
      h('div', { class: 'label' }, 'Audio & feel'),
      h('label', { class: 'opt' }, 'Music offset (ms)', h('input', { type: 'number', step: 5, min: -500, max: 500, value: String(s.musicOffsetMs || 0), 'aria-label': 'Music offset',
        onchange: (e: Event) => { s.musicOffsetMs = Math.max(-500, Math.min(500, +(e.target as HTMLInputElement).value || 0)); persist(); } })),
      h('label', { class: 'opt' }, 'Cube spin per jump', h('select', { 'aria-label': 'Cube spin', onchange: (e: Event) => { s.spin = (e.target as HTMLSelectElement).value as '90' | 'gd'; applySpin(); persist(); } },
        h('option', { value: '90', selected: s.spin === '90' }, '90° (one quarter turn)'),
        h('option', { value: 'gd', selected: s.spin === 'gd' }, '≈180° (like GD 2.2)'))),
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('button', { class: 'btn small', onclick: () => { download('quadrapulse-save.json', exportSave()); toast('Save exported'); } }, '⬇ Export save'),
        h('button', { class: 'btn small', onclick: async () => {
          const f = await pickFile('.json,application/json'); if (!f) return;
          try { importSave(await f.text()); applySpin(); audio.setVolumes(save.settings.music, save.settings.sfx); setTheme(); toast('Save imported'); showSettings(backTo); }
          catch (e) { toast('Import failed: ' + (e as Error).message); }
        } }, '⬆ Import save'),
        h('button', { class: 'btn red small', onclick: () => {
          if (!confirm('Reset all progress, icons and settings? Editor levels are kept.')) return;
          const keep = save.custom; importSave(JSON.stringify({ ...defaultSave(), custom: keep })); setTheme(); toast('Progress reset'); showSettings(backTo);
        } }, 'Reset progress')),
      h('div', { class: 'small-note' }, 'Controls: Space / ↑ / W / click / tap / gamepad A to jump · Esc or P to pause · R restart · Z/X (or RB/LB) place/remove checkpoints in practice.'),
      h('div', { class: 'small-note' }, 'Your save lives in this browser (localStorage). Export it to back it up or move it to another device.')),
    back(backTo)));
}

// ---------------------------------------------------------------- custom song per level
export function showSongDialog(L: LevelData) {
  clearUI();
  const cur = save.songs[L.id];
  let file: File | null = null;
  const name = h('div', { class: 'label' }, cur ? `Current: ${cur.name}` : 'Using the built-in generated song');
  const bpm = h('input', { type: 'number', min: 40, max: 300, step: 0.1, value: String(cur?.bpm ?? L.song.bpm), 'aria-label': 'BPM' }) as HTMLInputElement;
  const off = h('input', { type: 'number', min: -30, max: 300, step: 0.01, value: String(cur?.offset ?? 0), 'aria-label': 'Offset (s)' }) as HTMLInputElement;
  ui().append(h('div', { class: 'screen dim' },
    h('h2', {}, 'Song for ' + L.name),
    h('div', { class: 'panel col', style: { maxWidth: '460px' } },
      name,
      h('button', { class: 'btn', onclick: async () => { file = await pickFile('audio/mpeg,audio/ogg,audio/*,.mp3,.ogg'); if (file) name.textContent = 'Selected: ' + file.name; } }, '📂 Choose .mp3 / .ogg'),
      h('label', { class: 'opt' }, 'BPM (for the beat pulse)', bpm),
      h('label', { class: 'opt' }, 'Offset in seconds (song time at level start)', off),
      h('div', { class: 'row' },
        h('button', { class: 'btn green', onclick: async () => {
          try {
            if (file) {
              const data = await file.arrayBuffer();
              await audio.decode(data); // validate before saving
              await putSong(L.id, data);
              save.songs[L.id] = { name: file.name, bpm: +bpm.value || L.song.bpm, offset: +off.value || 0 };
            } else if (cur) { cur.bpm = +bpm.value || cur.bpm; cur.offset = +off.value || 0; }
            else { toast('Choose a song file first'); return; }
            persist(); toast('Song saved'); showLevels();
          } catch { toast('Could not read that audio file'); }
        } }, 'Save'),
        cur ? h('button', { class: 'btn red', onclick: async () => { await delSong(L.id); delete save.songs[L.id]; persist(); toast('Back to the built-in song'); showLevels(); } }, 'Use built-in song') : null,
        h('button', { class: 'btn gray', onclick: () => showLevels() }, 'Cancel')),
      h('div', { class: 'small-note' }, 'The file stays on this device (IndexedDB). Obstacles stay where they are, so pick a BPM/offset that matches the level, or use it in your own editor levels.'))));
}
