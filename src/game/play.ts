// A play session: fixed 240 Hz physics decoupled from rendering, camera, death/respawn, practice, completion.
import { compile, Sim, type Compiled, type StartOpts } from '../engine/sim';
import { TPS, DT, SPEEDS } from '../engine/constants';
import type { LevelData } from '../levels/types';
import { World, visualState, cameraFx, type View, ORB_COL, PORTAL_COL } from '../render/renderer';
import { hex6 } from '../render/fx';
import { input } from '../input/input';
import { advance } from '../engine/loop';
import { audio } from '../audio/audio';
import { save, persist, progress } from '../save/save';
import { checkAchievements } from './progress';
import { app } from '../app';

export interface PlayOpts {
  practice: boolean;
  start?: StartOpts;
  testMode?: boolean;                 // from editor: no progress saved
  custom?: { buffer: AudioBuffer; offset: number; bpm: number } | null;
  demo?: { inputs: number[]; K: number };   // attract mode: replays recorded bot inputs, silent
}
export interface RunStats {
  attempts: number; jumps: number; time: number; practice: boolean; levelId: string;
  coins: number; newCoins: number; owned: number; starsEarned: number; prevBest: number; firstClear: boolean;
}

const VIEW_H = 320;
/** original calm loop for practice mode (pads, keys, soft arpeggio) */
const PRACTICE_SONG = { bpm: 104, root: 57, seed: 404, prog: [0, 5, 3, 4], lead: 'triangle' as const, sections: [{ bars: 8, e: 0 }, { bars: 8, e: 4 }] };

export function makeView(W: number, H: number, dpr: number, camX = 0, camY = 0, mirror = false): View {
  let scale = H / VIEW_H;
  if (W / scale < 440) scale = W / 440;
  return { W, H, dpr, scale, viewW: W / scale, viewH: H / scale, camX, camY, mirror };
}

export class Play {
  C: Compiled; world: World; sim!: Sim;
  checkpoints: Sim[] = [];
  attempt = 0; jumps = 0; time = 0;
  state: 'play' | 'dead' | 'done' | 'paused' = 'play';
  deathT = 0; doneT = 0; acc = 0;
  camX = 0; camY = -90; camInit = false;
  fps = 0; private fpsAcc = 0; private fpsN = 0;
  bestThisSession = 0;
  lastBeat = -1;
  punch = 0;
  shake = 0; flash = 0; flashCol = '255,255,255';
  private pulse = 0;
  newBestT = 0; newBestPct = 0;
  private result: RunStats | null = null;
  private fireworkT = 0;
  private vig: CanvasGradient | null = null; private vigW = 0; private vigH = 0;
  attemptX = 0; attemptY = 140;
  onComplete: ((s: RunStats) => void) | null = null;
  private lastJumps = 0;
  private completeShown = false;
  bpm: number;

  constructor(public level: LevelData, public opts: PlayOpts) {
    this.C = compile(level);
    this.world = new World(level, this.C);
    this.bpm = opts.custom?.bpm || level.song.bpm;
    this.world.ownedCoins = opts.testMode || opts.demo ? 0 : (progress(level.id).coins || 0);
    this.respawn(true);
  }

  get practice() { return this.opts.practice; }

  songOffset(s: Sim) {
    const st = this.opts.start;
    const base = st?.x ? st.x / SPEEDS[st.speed ?? this.C.startSpeed] : 0;
    return base + s.t / TPS;
  }

  respawn(first = false) {
    const cp = this.practice ? this.checkpoints[this.checkpoints.length - 1] : undefined;
    this.sim = cp ? cp.clone() : new Sim(this.C, this.opts.start);
    this.sim.ev = [];
    this.lastJumps = this.sim.jumps;
    this.state = 'play';
    this.acc = 0;
    this.attempt++;
    for (const r of this.world.ribbons) r.clear();
    if (!this.opts.testMode && !this.opts.demo) {
      const pr = progress(this.level.id);
      pr.attempts++; save.stats.attempts++;
      persist();
    }
    const p = this.sim.players[0];
    this.attemptX = p.x + (this.attempt === 1 && !this.opts.start?.x ? 900 : 170); this.attemptY = Math.max(140, p.y + 110);
    if (first || !this.camInit) { this.snapCamera(); }
    input.clearQueue();
    if (!this.opts.demo) this.startMusic();
  }

  private practiceSongOn = false;
  /** Level song from the current position, or (practice mode, built-in song) a calm practice loop that keeps playing across deaths. */
  private startMusic() {
    if (this.practice && !this.opts.custom && !this.opts.testMode) {
      if (!this.practiceSongOn) { audio.play(PRACTICE_SONG, 0); this.practiceSongOn = true; }
      return;
    }
    this.practiceSongOn = false;
    audio.play(this.level.song, this.songOffset(this.sim) + (save.settings.musicOffsetMs || 0) / 1000, this.opts.custom ? { buffer: this.opts.custom.buffer, offset: this.opts.custom.offset } : null);
  }

  private demoInput(): boolean {
    const d = this.opts.demo!;
    return !!d.inputs[Math.floor(this.sim.t / d.K)];
  }

  snapCamera() {
    const p = this.sim.players[0];
    this.camY = this.targetCamY(makeView(window.innerWidth, window.innerHeight, 1), p.y);
    this.camInit = true;
  }

  placeCheckpoint() {
    if (!this.practice || this.state !== 'play') return;
    this.checkpoints.push(this.sim.clone());
    audio.checkpoint();
    const p = this.sim.players[0];
    this.world.ring(p.x, p.y, '#5dff5d', 30);
  }
  removeCheckpoint() {
    if (!this.practice || !this.checkpoints.length) return;
    this.checkpoints.pop();
    audio.blip(440, 0.1, 'triangle', 0.15);
  }
  setPractice(on: boolean) {
    this.opts.practice = on;
    if (!on) this.checkpoints = [];
    this.attempt--; // the switch itself is not an attempt
    if (!this.opts.testMode) { const pr = progress(this.level.id); pr.attempts--; save.stats.attempts--; }
    this.respawn();
  }
  restart() { this.respawn(); }

  pause() {
    if (this.state !== 'play') return;
    this.state = 'paused'; audio.stop(); this.practiceSongOn = false;
  }
  resume() {
    if (this.state !== 'paused') return;
    this.state = 'play'; this.acc = 0; input.clearQueue();
    this.practiceSongOn = false;
    this.startMusic();
  }

  private recordProgress(pct: number) {
    if (this.opts.testMode || this.opts.demo) return;
    const pr = progress(this.level.id);
    if (this.practice) pr.practice = Math.max(pr.practice, pct);
    else pr.best = Math.max(pr.best, pct);
    persist();
  }

  private die() {
    this.state = 'dead'; this.deathT = 0;
    if (save.settings.deathFx !== false || this.opts.demo) for (const q of this.sim.players) this.world.explode(q, save.icon, SPEEDS[this.sim.speed], this.opts.demo ? 'shatter' : save.icon.death);
    if (!save.settings.noShake) this.shake = 1;
    this.flash = 0.18;
    if (this.opts.demo) return;
    if (!this.practiceSongOn) audio.stop();
    audio.death();
    const pct = Math.floor(this.sim.progress() * 100);
    this.bestThisSession = Math.max(this.bestThisSession, pct);
    if (!this.opts.testMode) {
      const pr = progress(this.level.id);
      const prev = this.practice ? pr.practice : pr.best;
      if (pct > prev && pct >= 2 && !this.practice) { this.newBestT = 1.6; this.newBestPct = pct; audio.fanfare(); }
      save.stats.deaths = (save.stats.deaths || 0) + 1;
      if (!this.practice && pct >= 95) save.stats.closeCalls = (save.stats.closeCalls || 0) + 1;
    }
    this.recordProgress(pct);
    if (!this.opts.testMode) { const got = checkAchievements(); if (got.length) app.achieved(got); }
  }

  private complete() {
    this.state = 'done'; this.doneT = 0;
    if (this.opts.demo) { this.respawn(); return; }
    audio.stop(); this.practiceSongOn = false; audio.complete();
    const p = this.sim.players[0];
    this.world.fx.flash(this.C.endX, p.y, '#ffffff', 260, 0.6, 30);
    for (let k = 0; k < 3; k++) this.world.fx.ring(this.C.endX, p.y, k ? '#ffe23c' : '#ffffff', 160 + k * 90, 0.6 + k * 0.2, 7 - k * 2);
    this.flash = 0.6; this.fireworkT = 0;
    const pr = progress(this.level.id);
    const prevBest = this.practice ? pr.practice : pr.best;
    const owned = pr.coins || 0;
    this.recordProgress(100);
    let starsEarned = 0, firstClear = false, newCoins = 0;
    if (!this.opts.testMode && !this.practice) {
      pr.time = pr.time ? Math.min(pr.time, this.sim.t / TPS) : this.sim.t / TPS;
      if (!pr.completed) { save.stats.completed++; starsEarned = this.level.stars || 0; firstClear = true; if (this.attempt === 1) save.stats.firstTry = (save.stats.firstTry || 0) + 1; }
      pr.completed = true;
      newCoins = this.sim.coins & ~owned;
      pr.coins = owned | this.sim.coins;
      persist();
    } else if (!this.opts.testMode && this.practice) { save.stats.practiceClears = (save.stats.practiceClears || 0) + 1; persist(); }
    this.result = { attempts: this.attempt, jumps: this.jumps, time: this.time, practice: this.practice, levelId: this.level.id,
      coins: this.practice ? 0 : this.sim.coins, newCoins, owned, starsEarned, prevBest, firstClear };
    if (!this.opts.testMode) { const got = checkAchievements(); if (got.length) setTimeout(() => app.achieved(got), 1900); }
  }

  /** advance by real time dt (seconds) */
  frame(dt: number) {
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc >= 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    this.world.update(dt);
    if (this.newBestT > 0) this.newBestT -= dt;
    if (this.state === 'play') {
      this.time += dt;
      if (!this.opts.demo && !this.opts.testMode) save.stats.playTime = (save.stats.playTime || 0) + dt;
      this.acc = advance(this.sim, this.acc, dt, () => (this.opts.demo ? this.demoInput() : input.consume()));
      this.handleEvents();
      if (this.practice && save.settings.autoCheckpoints && !this.sim.dead && !this.sim.done) {
        const p0 = this.sim.players[0];
        const lastT = this.checkpoints.length ? this.checkpoints[this.checkpoints.length - 1].t : -1e9;
        if (this.sim.t - lastT > 240 * 2.5 && (p0.ground || p0.ceil != null)) { this.checkpoints.push(this.sim.clone()); if (this.checkpoints.length > 60) this.checkpoints.shift(); }
      }
      const nj = this.sim.jumps - this.lastJumps;
      if (nj > 0) { this.jumps += nj; if (!this.opts.testMode && !this.opts.demo) { progress(this.level.id).jumps += nj; save.stats.jumps += nj; } }
      this.lastJumps = this.sim.jumps;
      if (this.sim.dead) this.die();
      else if (this.sim.done) this.complete();
    } else if (this.state === 'dead') {
      this.deathT += dt;
      if (this.deathT >= 0.4) this.respawn();
    } else if (this.state === 'done') {
      this.doneT += dt;
      // fireworks over the first ~1.6 s
      this.fireworkT -= dt;
      if (this.fireworkT <= 0 && this.doneT < 1.6 && !this.opts.demo) {
        this.fireworkT = 0.16;
        const cols = ['#ffe23c', '#5dff5d', '#3cd8ff', '#ff5ad1', '#ff8a2a', save.icon.c1];
        const v = makeView(window.innerWidth, window.innerHeight, 1, this.camX, this.camY);
        this.world.burst(v.camX + v.viewW * (0.15 + Math.random() * 0.7), v.camY + v.viewH * (0.35 + Math.random() * 0.5), cols[Math.floor(Math.random() * cols.length)], 28, 300);
      }
      if (this.doneT > 1.7 && !this.completeShown) {
        this.completeShown = true;
        this.onComplete?.(this.result!);
      }
    }
  }

  private handleEvents() {
    const ev = this.sim.ev!;
    const fx = this.world.fx;
    for (const e of ev) {
      switch (e.type) {
        case 'orb': {
          const col = hex6(ORB_COL[e.extra as string] || '#fff');
          fx.flash(e.x, e.y, col === '#202020' ? '#ff3030' : col, 70, 0.28, 18);
          fx.ring(e.x, e.y, '#ffffff', 52, 0.32, 5);
          fx.ring(e.x, e.y, col, 38, 0.4, 3);
          fx.sparks(e.x, e.y, col, 14, 260, { life: 0.4, size: 7 });
          this.world.streakUntil[e.pi] = this.world.clock + 0.45;
          break;
        }
        case 'pad': {
          const col = hex6(ORB_COL[e.extra as string] || '#fff');
          const f = this.sim.players[e.pi]?.flip ?? 1;
          fx.ring(e.x, e.y - 13 * f, col, 34, 0.3, 4, 6, 0.35);
          fx.sparks(e.x, e.y - 12 * f, col, 16, 320, { dir: f > 0 ? Math.PI / 2 : -Math.PI / 2, spread: 1.2, life: 0.45, size: 7 });
          this.world.streakUntil[e.pi] = this.world.clock + 0.45;
          break;
        }
        case 'portal': {
          const col = hex6(PORTAL_COL[e.extra as string] || '#fff');
          fx.flash(e.x + 10, e.y, col, 70, 0.3, 20, 0.8);
          fx.ring(e.x + 10, e.y, col, 75, 0.4, 4, 10, 1.6);
          fx.sparks(e.x + 10, e.y, col, 16, 260, { life: 0.4, size: 7 });
          if ((e.extra as string).startsWith('m_')) { if (!save.settings.noShake) this.punch = 1; this.flash = Math.max(this.flash, 0.12); }
          if ((e.extra as string).startsWith('g_')) this.world.streakUntil[e.pi] = this.world.clock + 0.4;
          break;
        }
        case 'jump':
          if (save.settings.particles) fx.squares(e.x - 6, e.y - 14 * (this.sim.players[e.pi]?.flip ?? 1), '#ffffff', 4, 90, { dir: Math.PI, spread: 1.4, life: 0.25, size: 4, g: 0 });
          break;
        case 'land':
          if (save.settings.particles) {
            const f = this.sim.players[e.pi]?.flip ?? 1;
            fx.squares(e.x, e.y - 14 * f, '#ffffff', 6, 110, { dir: f > 0 ? Math.PI / 2 : -Math.PI / 2, spread: 2.6, life: 0.3, size: 4, g: -300 * f });
          }
          break;
        case 'flip': this.world.streakUntil[e.pi] = this.world.clock + 0.3; break;
        case 'teleport': fx.flash(e.x, e.y, '#ff9a3c', 60, 0.3, 15); fx.ring(e.x, e.y, '#ff9a3c', 45, 0.35, 4); this.world.streakUntil[e.pi] = this.world.clock + 0.3; break;
        case 'coin':
          fx.flash(e.x, e.y, '#ffd23c', 80, 0.35, 20);
          fx.ring(e.x, e.y, '#fff3b0', 60, 0.45, 5);
          fx.sparks(e.x, e.y, '#ffd23c', 22, 300, { life: 0.6, size: 8 });
          if (!this.opts.demo) audio.coin();
          break;
        case 'spider': {
          const fy = e.extra as number;
          for (let k = 0; k <= 6; k++) fx.add({ k: 1, x: e.x - k * 2, y: fy + (e.y - fy) * k / 6, max: 0.22, s0: 12, s1: 2, col: hex6(save.icon.c2) });
          fx.ring(e.x, e.y, hex6(save.icon.c2), 26, 0.25, 4);
          break;
        }
      }
    }
    ev.length = 0;
  }

  targetCamY(v: View, py: number) {
    const p = this.sim.players[0];
    if (this.sim.dual || p.ceil != null) {
      const fl = this.sim.dual ? Math.min(...this.sim.players.map(q => q.floor)) : p.floor;
      const ce = this.sim.dual ? Math.max(...this.sim.players.map(q => q.ceil ?? q.floor + 270)) : p.ceil!;
      return (fl + ce) / 2 - v.viewH / 2;
    }
    let cy = this.camY;
    const top = cy + v.viewH - 110, bot = cy + 70;
    if (py > top) cy += py - top;
    if (py < bot) cy -= bot - py;
    return Math.max(-90, cy);
  }

  render(c: CanvasRenderingContext2D, W: number, H: number, dpr: number, rdt: number, showHitboxes: boolean, showFps: boolean) {
    const alpha = this.state === 'play' ? this.acc / DT : 1;
    const sim = this.sim;
    const p = sim.players[0];
    const px = p.px + (p.x - p.px) * alpha;
    const py = p.py + (p.y - p.py) * alpha;
    const v0 = makeView(W, H, dpr);
    // camera: fixed horizontal offset; vertical only when needed, smoothed
    const tgt = this.targetCamY(v0, py);
    const k = 1 - Math.exp(-rdt * (p.ceil != null || sim.dual ? 5 : 7));
    this.camY += (tgt - this.camY) * k;
    this.camX = px - v0.viewW * 0.3;
    const v = makeView(W, H, dpr, this.camX, this.camY, !!sim.mirror);
    // short camera punch on drops (max 3% zoom, centred on the player)
    this.punch *= Math.exp(-rdt * 10);
    if (this.punch > 0.01) {
      const z = 1 + 0.03 * this.punch, cxw = px, cyw = this.camY + v.viewH / 2;
      v.scale *= z; v.viewW /= z; v.viewH /= z;
      v.camX = cxw - (cxw - v.camX) / z; v.camY = cyw - v.viewH / 2;
    }
    // trigger camera fx: zoom around the player, shake
    const cfx = cameraFx(this.C, sim);
    if (cfx.zoom !== 1) {
      const z = cfx.zoom, cxw = px, cyw = v.camY + v.viewH / 2;
      v.scale *= z; v.viewW /= z; v.viewH /= z;
      v.camX = cxw - (cxw - v.camX) / z; v.camY = cyw - v.viewH / 2;
    }
    if (cfx.shake > 0 && !save.settings.noShake) { v.camX += (Math.random() - 0.5) * cfx.shake * 2; v.camY += (Math.random() - 0.5) * cfx.shake * 2; }
    // camera shake (death only), decays in ~0.3 s
    this.shake *= Math.exp(-rdt * 9);
    if (this.shake > 0.02) { v.camX += (Math.random() - 0.5) * 7 * this.shake; v.camY += (Math.random() - 0.5) * 7 * this.shake; }
    const songT = this.songOffset(sim) + (this.state === 'play' ? alpha * DT : 0);
    const beatPos = songT * this.bpm / 60;
    const beatT = Math.exp(-((beatPos % 1 + 1) % 1) * 5);
    // visual pulse follows the actual music loudness (falls back to the beat clock when silent)
    const amp = this.opts.demo || this.state !== 'play' ? 0 : audio.level(rdt);
    this.pulse = Math.max(amp * amp, beatT * 0.55);
    const beat = this.pulse;
    this.world.fx.enabled = save.settings.particles;
    this.world.holdHint = sim.hold;
    this.world.trailStyle = save.icon.trail || 'ribbon';
    const vs = visualState(this.level, this.C, sim);
    const W_ = this.world;
    W_.lowDetail = save.settings.lowDetail;
    W_.drawBackground(c, v, vs, beat, songT);
    W_.worldTf(c, v);
    // ground / ceiling slide in and out
    const floorT = sim.dual ? Math.min(...sim.players.map(q => q.floor)) : p.floor;
    const ceilT = sim.dual ? Math.max(...sim.players.map(q => q.ceil ?? 270)) : p.ceil;
    const kk = 1 - Math.exp(-rdt * 8);
    W_.visFloor += (floorT - W_.visFloor) * kk;
    if (ceilT == null) { if (W_.visCeil != null) { W_.visCeil += (v.camY + v.viewH + 80 - W_.visCeil) * kk; if (W_.visCeil > v.camY + v.viewH + 60) W_.visCeil = null; } }
    else W_.visCeil = W_.visCeil == null ? v.camY + v.viewH + 60 : W_.visCeil + (ceilT - W_.visCeil) * kk;
    W_.drawObjects(c, v, sim, vs, beat, songT, false);
    W_.drawEnd(c, v, this.C.endX);
    W_.drawGround(c, v, vs, W_.visFloor, W_.visCeil, beat, songT);
    // sparks on every beat while playing
    const bi = Math.floor(beatPos);
    if (bi !== this.lastBeat) { if (this.state === 'play' && save.settings.particles && !save.settings.lowDetail && bi > this.lastBeat) W_.beatSparks(v, vs, W_.visFloor); this.lastBeat = bi; }
    // checkpoints
    if (this.practice) for (const cp of this.checkpoints) {
      const q = cp.players[0];
      c.save(); c.translate(q.x, q.y); c.rotate(Math.PI / 4);
      c.fillStyle = '#5dff5d'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.fillRect(-7, -7, 14, 14); c.strokeRect(-7, -7, 14, 14); c.restore();
    }
    if (this.state === 'play' || this.state === 'paused') W_.drawPlayers(c, sim, alpha, save.icon, songT, save.icon.glow);
    else if (this.state === 'done' && this.doneT < 0.35) {
      // the icon flies into the end gate and is absorbed
      const k = 1 - this.doneT / 0.35;
      const q = sim.players[0], ox = q.x;
      q.x = q.px = ox + (this.C.endX - ox) * (1 - k);
      c.save(); c.translate(q.x, q.y); c.scale(k, k); c.translate(-q.x, -q.y);
      W_.drawPlayers(c, sim, 1, save.icon, songT, save.icon.glow);
      c.restore(); q.x = q.px = ox;
    }
    W_.drawPortalFronts(c);
    W_.drawEffects(c);
    if (showHitboxes) W_.drawHitboxes(c, v, sim);
    // ---- screen-space HUD
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!save.settings.lowDetail) {
      if (!this.vig || this.vigW !== W || this.vigH !== H) {
        const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.42)');
        this.vig = g; this.vigW = W; this.vigH = H;
      }
      c.fillStyle = this.vig; c.fillRect(0, 0, W, H);
    }
    this.flash *= Math.exp(-rdt * 7);
    if (this.flash > 0.01) { c.fillStyle = `rgba(${this.flashCol},${this.flash})`; c.fillRect(0, 0, W, H); }
    const [ax, ay] = W_.toScreen(v, this.attemptX, this.attemptY);
    if (this.attempt === 1 && !this.opts.demo && !this.opts.start?.x) {
      const [nx, ny] = W_.toScreen(v, 420, 230);
      if (nx > -600 && nx < W + 600) {
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `900 ${Math.round(40 * v.scale / 1.6)}px "Trebuchet MS", system-ui, sans-serif`;
        c.lineWidth = 7; c.strokeStyle = 'rgba(0,0,0,0.85)'; c.fillStyle = '#fff';
        c.strokeText(this.level.name, nx, ny); c.fillText(this.level.name, nx, ny);
        c.font = `bold ${Math.round(16 * v.scale / 1.6)}px "Trebuchet MS", system-ui, sans-serif`; c.lineWidth = 4;
        const sub = `${this.level.difficulty} · ${this.level.song.bpm} BPM`;
        c.strokeText(sub, nx, ny + 32 * v.scale / 1.6); c.fillStyle = '#ffe23c'; c.fillText(sub, nx, ny + 32 * v.scale / 1.6);
      }
    }
    if (ax > -400 && ax < W + 400 && !this.opts.demo && this.state !== 'done' && !save.settings.hideAttempts) {
      c.font = `bold ${Math.round(28 * v.scale / 1.6)}px "Trebuchet MS", system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 5; c.strokeStyle = '#000'; c.fillStyle = '#fff';
      const txt = (this.practice ? 'Practice · ' : '') + 'Attempt ' + this.attempt;
      c.strokeText(txt, ax, ay); c.fillText(txt, ax, ay);
    }
    if (this.opts.demo) return;
    // progress bar
    const pct = sim.progress();
    const bw = Math.min(W * 0.5, 420), bx = (W - bw) / 2, by = 12;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(bx - 2, by - 2, bw + 4, 14);
    c.fillStyle = this.practice ? '#5dff5d' : '#7dff3a'; c.fillRect(bx, by, bw * pct, 10);
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(bx - 2, by - 2, bw + 4, 14);
    c.font = 'bold 14px "Trebuchet MS", system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.lineWidth = 3; c.strokeStyle = '#000'; c.fillStyle = '#fff';
    const pt = (save.settings.decimals ? (Math.floor(pct * 10000) / 100).toFixed(2) : String(Math.floor(pct * 100))) + '%';
    c.strokeText(pt, bx + bw + 10, by + 5); c.fillText(pt, bx + bw + 10, by + 5);
    // coins collected this run (top-left of the bar)
    if (this.C.coinIds.length) {
      for (let i = 0; i < this.C.coinIds.length; i++) {
        const got = (sim.coins >> i) & 1, own = (this.world.ownedCoins >> i) & 1;
        const cx = bx - 22 - (this.C.coinIds.length - 1 - i) * 18, cyy = by + 5;
        c.beginPath(); c.arc(cx, cyy, 7, 0, Math.PI * 2);
        c.fillStyle = got ? '#ffd23c' : own ? 'rgba(160,180,220,0.6)' : 'rgba(0,0,0,0.4)'; c.fill();
        c.lineWidth = 1.5; c.strokeStyle = got ? '#fff3b0' : 'rgba(255,255,255,0.5)'; c.stroke();
      }
    }
    if (this.newBestT > 0) {
      const u = Math.min(1, (1.6 - this.newBestT) / 0.25), a = Math.min(1, this.newBestT / 0.3);
      c.save(); c.globalAlpha = a; c.translate(W / 2, H * 0.3); c.scale(0.7 + 0.3 * u, 0.7 + 0.3 * u);
      c.font = `900 ${Math.min(46, W / 14)}px "Trebuchet MS", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 8; c.strokeStyle = '#000'; c.shadowColor = '#7dff3a'; c.shadowBlur = 18;
      const t = `NEW BEST!  ${this.newBestPct}%`;
      c.strokeText(t, 0, 0); c.fillStyle = '#9dff5a'; c.fillText(t, 0, 0); c.restore();
    }
    if (showFps) { c.textAlign = 'left'; c.strokeText(this.fps + ' FPS', 10, 18); c.fillText(this.fps + ' FPS', 10, 18); }
    if (this.state === 'done' && !this.completeShown) {
      // elastic pop-in, then a gentle breathing glow
      const tt = Math.max(0, this.doneT - 0.15);
      const u = Math.min(1, tt / 0.55);
      const el = u >= 1 ? 1 : 1 - Math.pow(2, -10 * u) * Math.cos(u * 10.5);
      const sc = el * (1 + 0.03 * Math.sin(this.doneT * 6));
      if (tt > 0) {
        c.save(); c.translate(W / 2, H * 0.4); c.scale(sc, sc); c.rotate((1 - Math.min(1, u * 1.5)) * -0.12);
        c.font = `900 ${Math.min(72, W / 10)}px "Trebuchet MS", system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        const t = this.practice ? 'PRACTICE COMPLETE!' : 'LEVEL COMPLETE!';
        const col = this.practice ? '#5dff5d' : '#ffe23c';
        c.shadowColor = col; c.shadowBlur = 24;
        c.lineWidth = 10; c.strokeStyle = '#000'; c.strokeText(t, 0, 0);
        const g = c.createLinearGradient(0, -30, 0, 30); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, col); g.addColorStop(1, this.practice ? '#1c9a2c' : '#ff9a1c');
        c.fillStyle = g; c.fillText(t, 0, 0);
        c.restore();
      }
    }
  }
}
