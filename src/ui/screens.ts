// Menus: main menu, level select, icons, settings, song dialog, pause, level complete, HUD.
import { h, clearUI, ui, toast, download, pickFile, fmtTime } from './dom';
import { app } from '../app';
import { LEVELS } from '../levels';
import type { LevelData } from '../levels/types';
import { Play, type RunStats } from '../game/play';
import { Sim } from '../engine/sim';
import { save, persist, progress, exportSave, importSave, putSong, getSong, delSong, defaultSave } from '../save/save';
import { audio } from '../audio/audio';
import { input } from '../input/input';
import { drawCube, drawPlayer, ICON_SHAPES } from '../render/icons';
import { songLength } from '../audio/audio';
import { unrle } from '../engine/solver';
import { solutionFor } from '../levels';

const MENU_SONG = { bpm: 128, root: 53, seed: 5, prog: [0, 5, 3, 4], lead: 'triangle' as const, sections: [{ bars: 4, e: 0 }, { bars: 8, e: 1 }, { bars: 8, e: 4 }] };
const COLORS = ['#7dff3a', '#3af2ff', '#ff5ad1', '#ffe23c', '#ff8a2a', '#ff3c3c', '#a35aff', '#3c7dff', '#ffffff', '#20e0a0', '#ffb4e6', '#9cff9c', '#ffd27a', '#5a5a7a', '#202030', '#00b0ff'];

function allLevels(): LevelData[] { return [...LEVELS, ...Object.values(save.custom)]; }
export function applySpin() { Sim.spin = save.settings.spin === 'gd' ? 1 : 0.5; }
function setTheme() { document.documentElement.style.setProperty('--c1', save.icon.c1); document.documentElement.style.setProperty('--c2', save.icon.c2); }

// ---------------------------------------------------------------- attract mode behind the menus
export function startDemo() {
  if (app.demo) return;
  app.demo = new Play(LEVELS[0], { practice: false, testMode: true, demo: { inputs: unrle(solutionFor(LEVELS[0].id).rle), K: solutionFor(LEVELS[0].id).K } });
}
export function menuMusic() {
  if (!app.menuMusic || app.menuPlaying) return;
  app.menuPlaying = true;
  audio.play(MENU_SONG, 0);
}

export function showMenu() {
  app.play = null; app.editor = null; input.enabled = false;
  startDemo(); setTheme();
  clearUI();
  const start = () => { if (!app.menuMusic) { app.menuMusic = true; menuMusic(); } };
  ui().append(h('div', { class: 'screen menu', onpointerdown: start },
    h('h1', { class: 'title' }, 'QUADRA', h('span', {}, 'PULSE')),
    h('div', { class: 'subtitle' }, 'Jump, fly and flip to the beat'),
    h('div', { class: 'row' },
      h('button', { class: 'btn green big', id: 'play-btn', onclick: () => { audio.click(); start(); showLevels(); } }, '▶ Play')),
    h('div', { class: 'row' },
      h('button', { class: 'btn pink', onclick: () => { audio.click(); start(); showIcons(); } }, '🎨 Icons'),
      h('button', { class: 'btn orange', onclick: () => { audio.click(); start(); app.openEditor(null); } }, '🛠 Editor'),
      h('button', { class: 'btn gray', onclick: () => { audio.click(); start(); showSettings(showMenu); } }, '⚙ Settings')),
    h('div', { class: 'small-note' }, `Space / ↑ / W / click / tap / gamepad A to jump · Esc to pause · Z/X checkpoints in practice. Total attempts ${save.stats.attempts} · jumps ${save.stats.jumps}`)
  ));
}

// ---------------------------------------------------------------- level select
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
  const songSet = save.songs[L.id];
  const dur = fmtTime(songLength(L.song));
  const card = h('div', { class: 'card' },
    h('div', { class: 'name' }, L.name, h('span', { class: 'diff ' + (isCustom ? 'Custom' : L.difficulty) }, isCustom ? 'Custom' : L.difficulty)),
    h('div', { class: 'meta' }, `${'★'.repeat(L.stars || 1)} · ${L.song.bpm} BPM · ${dur} · attempts ${pr.attempts} · jumps ${pr.jumps}${pr.completed ? ' · ✔ completed' : ''}${songSet ? ' · ♪ ' + songSet.name : ''}`),
    h('div', { class: 'label' }, 'Normal mode'),
    h('div', { class: 'bar' }, h('i', { style: { width: pr.best + '%' } }), h('b', {}, pr.best + '%')),
    h('div', { class: 'label' }, 'Practice mode'),
    h('div', { class: 'bar practice' }, h('i', { style: { width: pr.practice + '%' } }), h('b', {}, pr.practice + '%')),
    h('div', { class: 'row' },
      h('button', { class: 'btn green big', id: 'start-level', onclick: () => startLevel(L, false) }, '▶ Play'),
      h('button', { class: 'btn', onclick: () => startLevel(L, true) }, '◆ Practice'),
      h('button', { class: 'btn pink', onclick: () => showSongDialog(L) }, '♪ Song')),
    isCustom ? h('div', { class: 'row', style: { marginTop: '10px' } },
      h('button', { class: 'btn orange small', onclick: () => app.openEditor(L) }, 'Edit'),
      h('button', { class: 'btn red small', onclick: () => { if (confirm(`Delete "${L.name}"?`)) { delete save.custom[L.id]; persist(); levelPage = 0; showLevels(); } } }, 'Delete')) : null
  );
  ui().append(h('div', { class: 'screen dim' },
    h('h2', {}, 'Select a level'),
    h('div', { class: 'row', style: { flexWrap: 'nowrap', width: '100%', justifyContent: 'center' } },
      h('button', { class: 'btn round', 'aria-label': 'Previous level', onclick: () => { audio.click(); levelPage = (levelPage - 1 + levels.length) % levels.length; showLevels(); } }, '◀'),
      card,
      h('button', { class: 'btn round', 'aria-label': 'Next level', onclick: () => { audio.click(); levelPage = (levelPage + 1) % levels.length; showLevels(); } }, '▶')),
    h('div', { class: 'label' }, `${levelPage + 1} / ${levels.length}`),
    h('button', { class: 'btn gray', onclick: () => { audio.click(); showMenu(); } }, '← Back')
  ));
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
  const hud = h('div', {},
    h('button', { class: 'btn round hud-pause', 'aria-label': 'Pause', onclick: (e: Event) => { e.stopPropagation(); showPause(); } }, '❚❚'),
    p.practice ? h('div', { class: 'hud-practice' },
      h('button', { class: 'btn green round', title: 'Place checkpoint (Z)', 'aria-label': 'Place checkpoint', ontouchstart: (e: Event) => e.stopPropagation(), onmousedown: (e: Event) => e.stopPropagation(), onclick: () => p.placeCheckpoint() }, '◆'),
      h('button', { class: 'btn red round', title: 'Remove checkpoint (X)', 'aria-label': 'Remove checkpoint', ontouchstart: (e: Event) => e.stopPropagation(), onmousedown: (e: Event) => e.stopPropagation(), onclick: () => p.removeCheckpoint() }, '✕')) : null
  );
  ui().append(hud);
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
    h('div', { class: 'panel col', style: { maxWidth: '420px' } },
      h('h2', { style: { textAlign: 'center' } }, p.level.name),
      h('div', { class: 'label' }, 'Normal'), h('div', { class: 'bar' }, h('i', { style: { width: pr.best + '%' } }), h('b', {}, pr.best + '%')),
      h('div', { class: 'label' }, 'Practice'), h('div', { class: 'bar practice' }, h('i', { style: { width: pr.practice + '%' } }), h('b', {}, pr.practice + '%')),
      h('button', { class: 'btn green big', id: 'resume', onclick: () => { input.enabled = true; showHud(); p.resume(); } }, '▶ Resume'),
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => { input.enabled = true; showHud(); p.restart(); } }, '↻ Restart'),
        h('button', { class: 'btn pink', onclick: () => { input.enabled = true; p.setPractice(!p.practice); showHud(); } }, p.practice ? 'Exit practice' : '◆ Practice')),
      vol('Music', 'music'), vol('SFX', 'sfx'),
      h('button', { class: 'btn gray', onclick: () => { audio.stop(); app.play = null; app.exitPlay?.(); } }, '⟵ Exit level'))));
}

export function showComplete(s: RunStats) {
  input.enabled = false;
  const p = app.play!;
  clearUI();
  ui().append(h('div', { class: 'screen dim' },
    h('div', { class: 'panel col', style: { maxWidth: '440px' } },
      h('h2', { style: { textAlign: 'center', color: s.practice ? '#5dff5d' : '#ffe23c' } }, s.practice ? 'Practice complete!' : 'Level complete!'),
      h('div', { style: { textAlign: 'center', fontSize: '20px', marginBottom: '6px' } }, p.level.name),
      h('div', { class: 'stat' }, 'Attempts', h('b', {}, String(s.attempts))),
      h('div', { class: 'stat' }, 'Jumps', h('b', {}, String(s.jumps))),
      h('div', { class: 'stat' }, 'Time', h('b', {}, fmtTime(s.time))),
      h('div', { class: 'row', style: { marginTop: '10px' } },
        h('button', { class: 'btn green', id: 'replay', onclick: () => { const L = p.level; const o = p.opts; startLevel(L, o.practice, { start: o.start, testMode: o.testMode }, app.exitPlay || undefined); } }, '↻ Replay'),
        h('button', { class: 'btn gray', onclick: () => { app.play = null; app.exitPlay?.(); } }, o2(p) ? 'Back to editor' : 'Levels')))));
}
const o2 = (p: Play) => !!p.opts.testMode;

// ---------------------------------------------------------------- icons
export function showIcons() {
  clearUI();
  const prev = h('canvas', { class: 'preview' }) as HTMLCanvasElement;
  const draw = () => {
    const r = prev.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    prev.width = Math.max(1, r.width * dpr); prev.height = Math.max(1, r.height * dpr);
    const c = prev.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
    const modes = ['cube', 'ship', 'ball', 'ufo', 'wave', 'robot', 'spider', 'swing'];
    const step = r.width / modes.length, sc = Math.min(step / 42, r.height / 50);
    modes.forEach((m, i) => {
      c.save(); c.translate(step * (i + 0.5), r.height / 2); c.scale(sc, sc);
      if (save.icon.glow) { c.shadowColor = save.icon.c2; c.shadowBlur = 10; }
      drawPlayer(c, m, save.icon, 0, performance.now() / 1000, 1, true); c.restore();
    });
  };
  const shapes = h('div', { class: 'shapes' });
  for (let i = 0; i < ICON_SHAPES; i++) {
    const cv = h('canvas', { width: 108, height: 108, class: save.icon.shape === i ? 'sel' : '', 'aria-label': 'Icon ' + (i + 1) }) as HTMLCanvasElement;
    const c = cv.getContext('2d')!; c.translate(54, 54); c.scale(2.6, 2.6); drawCube(c, i, save.icon.c1, save.icon.c2);
    cv.onclick = () => { save.icon.shape = i; persist(); audio.click(); showIcons(); };
    shapes.append(cv);
  }
  const sw = (key: 'c1' | 'c2') => h('div', { class: 'swatches' }, ...COLORS.map(col => h('div', {
    class: 'swatch' + (save.icon[key] === col ? ' sel' : ''), style: { background: col }, role: 'button', 'aria-label': col,
    onclick: () => { save.icon[key] = col; persist(); setTheme(); audio.click(); showIcons(); } })));
  ui().append(h('div', { class: 'screen dim' },
    h('h2', {}, 'Icon customizer'),
    h('div', { class: 'panel col' },
      prev,
      h('div', { class: 'label' }, 'Cube design'), shapes,
      h('div', { class: 'label' }, 'Primary colour'), sw('c1'),
      h('div', { class: 'label' }, 'Secondary colour'), sw('c2'),
      h('label', { class: 'opt' }, 'Glow', h('input', { type: 'checkbox', checked: save.icon.glow, onchange: (e: Event) => { save.icon.glow = (e.target as HTMLInputElement).checked; persist(); draw(); } }))),
    h('button', { class: 'btn gray', onclick: () => { audio.click(); showMenu(); } }, '← Back')));
  requestAnimationFrame(draw);
  const iv = setInterval(() => { if (!prev.isConnected) clearInterval(iv); else draw(); }, 50);
}

// ---------------------------------------------------------------- settings
export function showSettings(back: () => void) {
  clearUI();
  const s = save.settings;
  const tog = (label: string, key: 'fps' | 'hitboxes' | 'particles' | 'lowDetail') => h('label', { class: 'opt' }, label,
    h('input', { type: 'checkbox', checked: s[key], onchange: (e: Event) => { s[key] = (e.target as HTMLInputElement).checked; persist(); } }));
  const vol = (label: string, key: 'music' | 'sfx') => h('label', { class: 'opt' }, label,
    h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: String(s[key]), 'aria-label': label,
      oninput: (e: Event) => { s[key] = +(e.target as HTMLInputElement).value; audio.setVolumes(s.music, s.sfx); persist(); } }));
  ui().append(h('div', { class: 'screen dim' },
    h('h2', {}, 'Settings'),
    h('div', { class: 'panel col', style: { maxWidth: '460px' } },
      vol('Music volume', 'music'), vol('SFX volume', 'sfx'),
      tog('Show FPS', 'fps'), tog('Show hitboxes', 'hitboxes'), tog('Particles', 'particles'), tog('Low detail (faster on old phones)', 'lowDetail'),
      h('label', { class: 'opt' }, 'Cube spin per jump', h('select', { 'aria-label': 'Cube spin', onchange: (e: Event) => { s.spin = (e.target as HTMLSelectElement).value as '90' | 'gd'; applySpin(); persist(); } },
        h('option', { value: '90', selected: s.spin === '90' }, '90° (one quarter turn)'),
        h('option', { value: 'gd', selected: s.spin === 'gd' }, '≈180° (like GD 2.2)'))),
      h('div', { class: 'row', style: { marginTop: '8px' } },
        h('button', { class: 'btn small', onclick: () => { download('quadrapulse-save.json', exportSave()); toast('Save exported'); } }, '⬇ Export save'),
        h('button', { class: 'btn small', onclick: async () => {
          const f = await pickFile('.json,application/json'); if (!f) return;
          try { importSave(await f.text()); applySpin(); audio.setVolumes(save.settings.music, save.settings.sfx); setTheme(); toast('Save imported'); showSettings(back); }
          catch (e) { toast('Import failed: ' + (e as Error).message); }
        } }, '⬆ Import save'),
        h('button', { class: 'btn red small', onclick: () => {
          if (!confirm('Reset all progress, icons and settings? Editor levels are kept.')) return;
          const keep = save.custom; importSave(JSON.stringify({ ...defaultSave(), custom: keep })); setTheme(); toast('Progress reset'); showSettings(back);
        } }, 'Reset progress')),
      h('div', { class: 'small-note' }, 'Your save lives in this browser (localStorage). Export it to back it up or move it to another device.')),
    h('button', { class: 'btn gray', onclick: () => { audio.click(); back(); } }, '← Back')));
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
          } catch (e) { toast('Could not read that audio file'); }
        } }, 'Save'),
        cur ? h('button', { class: 'btn red', onclick: async () => { await delSong(L.id); delete save.songs[L.id]; persist(); toast('Back to the built-in song'); showLevels(); } }, 'Use built-in song') : null,
        h('button', { class: 'btn gray', onclick: () => showLevels() }, 'Cancel')),
      h('div', { class: 'small-note' }, 'The file stays on this device (IndexedDB). Obstacles stay where they are, so pick a BPM/offset that matches the level, or use it in your own editor levels.'))));
}
