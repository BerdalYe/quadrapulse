import './style.css';
import { app } from './app';
import { input } from './input/input';
import { audio } from './audio/audio';
import { save } from './save/save';
import { showMenu, showPause, showHud, applySpin } from './ui/screens';
import { Editor } from './ui/editor';
import type { LevelData } from './levels/types';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
window.addEventListener('resize', resize);
resize();

audio.setVolumes(save.settings.music, save.settings.sfx);
applySpin();
input.attach(canvas);
input.onAction = a => {
  const p = app.play;
  if (!p) return;
  if (a === 'pause') {
    if (p.state === 'play') showPause();
    else if (p.state === 'paused') { input.enabled = true; showHud(); p.resume(); }
  } else if (a === 'checkpoint') p.placeCheckpoint();
  else if (a === 'uncheckpoint') p.removeCheckpoint();
  else if (a === 'restart' && p.state === 'play') p.restart();
};
// pause automatically when the tab is hidden
document.addEventListener('visibilitychange', () => { if (document.hidden && app.play?.state === 'play') showPause(); });

app.openEditor = (l: LevelData | null) => { const e = new Editor(l); e.show(); };

let last = performance.now();
function loop(now: number) {
  const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
  last = now;
  input.pollGamepad();
  try {
    if (app.play) {
      app.play.frame(dt);
      app.play.render(ctx, W, H, dpr, dt, save.settings.hitboxes, save.settings.fps);
    } else if (app.editor) {
      app.editor.frame(dt);
      app.editor.render(ctx, W, H, dpr);
    } else if (app.demo) {
      app.demo.frame(dt);
      app.demo.render(ctx, W, H, dpr, dt, false, false);
    }
  } catch (e) { console.error(e); }
  requestAnimationFrame(loop);
}
showMenu();
requestAnimationFrame(loop);

// Test hook (used by the Playwright smoke test and for screenshots): bot-play a level, optionally fast-forwarded.
(window as any).__qp = {
  app,
  audio,
  async botPlay(levelIndex: number, seconds = 0) {
    const { LEVELS } = await import('./levels');
    const { Play } = await import('./game/play');
    const sols = import.meta.glob('./levels/data/*.solution.json', { eager: true }) as Record<string, any>;
    const L = LEVELS[levelIndex];
    const sol = sols[`./levels/data/${L.id}.solution.json`];
    const { unrle } = await import('./engine/solver');
    const p = new Play(L, { practice: false, testMode: true, demo: { inputs: unrle(sol.rle), K: sol.K } });
    for (let i = 0; i < seconds * 240 && !p.sim.dead && !p.sim.done; i++) p.sim.step(!!unrle(sol.rle)[Math.floor(p.sim.t / sol.K)]);
    p.snapCamera();
    app.demo = p; app.play = null; app.editor = null;
    document.getElementById('ui')!.innerHTML = '';
    return { t: p.sim.t, dead: p.sim.dead, done: p.sim.done, x: p.sim.players[0].x };
  },
  state() { const p = app.play || app.demo; return p ? { state: p.state, t: p.sim.t, dead: p.sim.dead, done: p.sim.done, x: p.sim.players[0].x, attempt: p.attempt, mode: p.sim.players[0].mode, jumps: p.sim.jumps } : null; }
};

if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
}
