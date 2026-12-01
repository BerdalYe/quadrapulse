// World renderer (Canvas2D). World units, y up. Rendering never touches physics state.
import type { Compiled, CObj, Sim, Player } from '../engine/sim';
import { ease } from '../engine/sim';
import { TPS } from '../engine/constants';
import type { LevelData, RGB } from '../levels/types';
import { drawPlayer, type IconStyle } from './icons';
import { drawThemeBackground, drawThemeGround, blockDetail, themeAccent, hash, mix, type ThemeId, THEME_IDS } from './themes';

export interface View { W: number; H: number; dpr: number; scale: number; viewW: number; viewH: number; camX: number; camY: number; mirror: boolean }

export const PORTAL_COL: Record<string, string> = {
  m_cube: '#5dff5d', m_ship: '#ff5ad1', m_ball: '#ff5a3c', m_ufo: '#ffa53c', m_wave: '#3cd8ff', m_robot: '#f2f2f2',
  m_spider: '#a35aff', m_swing: '#ffe03c', g_n: '#3ca0ff', g_f: '#ffd93c', z_mini: '#ff6ad8', z_norm: '#6aff8a',
  mi_on: '#ff9a3c', mi_off: '#3cb4ff', du_on: '#ff8c2a', du_off: '#2ab4ff',
  spd0: '#ffb43c', spd1: '#3cc8ff', spd2: '#3cff6a', spd3: '#ff5ad1', spd4: '#ff3c3c'
};
export const ORB_COL: Record<string, string> = {
  oy: '#ffe23c', op: '#ff6ad8', or: '#ff3c3c', ob: '#3cb4ff', og: '#4dff5d', ok: '#202020', odg: '#4dff9a', odp: '#ff4dd2',
  py: '#ffe23c', pp: '#ff6ad8', pr: '#ff3c3c', pb: '#3cb4ff'
};

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const lerpC = (a: RGB, b: RGB, u: number): RGB => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const light = (c: RGB, k: number): RGB => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];

export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: 0 | 1 | 2; g: number }
export interface Ring { x: number; y: number; r0: number; r1: number; life: number; max: number; color: string; w: number }

export interface VisualState { bg: RGB; gr: RGB; line: RGB; obj: RGB; alpha: Record<number, number> }

/** Colours / alphas from trigger activation (deterministic from sim time). */
export function visualState(level: LevelData, C: Compiled, sim: Sim | null): VisualState {
  const st: VisualState = { bg: level.colors.bg, gr: level.colors.gr, line: level.colors.line || [255, 255, 255], obj: level.colors.obj || [255, 255, 255], alpha: {} };
  if (!sim) return st;
  const t = sim.t;
  const pulses: { ch: string; c: RGB; f: number }[] = [];
  for (const tr of C.trigs) {
    const act = sim.trigAct[tr.i];
    if (act === -1) continue;
    const s = tr.src;
    const el = (t - act) / TPS;
    if (tr.t === 'tr_color' && s.ch && s.c) {
      const u = Math.min(1, el / Math.max(0.0001, s.dur ?? 0));
      (st as any)[s.ch] = lerpC((st as any)[s.ch], s.c, u);
    } else if (tr.t === 'tr_pulse' && s.ch && s.c) {
      const fi = 0.05, hold = s.hold ?? 0.05, fo = s.dur ?? 0.3;
      let f = 0;
      if (el < fi) f = el / fi; else if (el < fi + hold) f = 1; else if (el < fi + hold + fo) f = 1 - (el - fi - hold) / fo;
      if (f > 0) pulses.push({ ch: s.ch, c: s.c, f: f * 0.6 });
    } else if (tr.t === 'tr_alpha' && s.tg != null) {
      const prev = st.alpha[s.tg] ?? 1;
      st.alpha[s.tg] = lerp(prev, s.op ?? 1, Math.min(1, el / Math.max(0.0001, s.dur ?? 0)));
    }
  }
  for (const p of pulses) (st as any)[p.ch] = lerpC((st as any)[p.ch], p.c, p.f);
  return st;
}

export class World {
  sorted: CObj[];
  edges = new Map<CObj, number>(); // bitmask of exposed edges: 1 top 2 right 4 bottom 8 left
  particles: Particle[] = [];
  rings: Ring[] = [];
  trails: { x: number; y: number }[][] = [[], []];
  visFloor = 0; visCeil: number | null = null;
  theme: ThemeId;
  constructor(public level: LevelData, public C: Compiled) {
    this.theme = (THEME_IDS as string[]).includes(level.theme || '') ? level.theme as ThemeId : 'pulse';
    this.sorted = C.objs.slice().sort((a, b) => a.x - b.x);
    const grid = new Set<string>();
    for (const o of C.objs) if (o.t === 'b') grid.add(Math.round(o.x) + ',' + Math.round(o.y) + ',' + (o.g ? o.g.join('.') : ''));
    for (const o of C.objs) {
      if (o.k !== 'solid') continue;
      if (o.t !== 'b') { this.edges.set(o, 15); continue; }
      const gk = o.g ? o.g.join('.') : '';
      const has = (dx: number, dy: number) => grid.has(Math.round(o.x + dx) + ',' + Math.round(o.y + dy) + ',' + gk);
      let m = 0;
      if (!has(0, 30)) m |= 1; if (!has(30, 0)) m |= 2; if (!has(0, -30)) m |= 4; if (!has(-30, 0)) m |= 8;
      this.edges.set(o, m);
    }
  }

  burst(x: number, y: number, color: string, n = 34, speed = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.5 + Math.random() * 0.5, size: 3 + Math.random() * 5, color, kind: (i % 3) as 0 | 1 | 2, g: -300 });
    }
    this.rings.push({ x, y, r0: 5, r1: 90, life: 0, max: 0.45, color: '#fff', w: 4 });
  }
  ring(x: number, y: number, color: string, r1 = 40) { this.rings.push({ x, y, r0: 10, r1, life: 0, max: 0.35, color, w: 3 }); }

  update(dt: number) {
    for (const p of this.particles) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 1 - dt * 1.5; }
    this.particles = this.particles.filter(p => p.life < p.max);
    for (const r of this.rings) r.life += dt;
    this.rings = this.rings.filter(r => r.life < r.max);
  }

  /** set world transform (y up) */
  worldTf(c: CanvasRenderingContext2D, v: View) {
    const k = v.dpr * v.scale;
    if (v.mirror) c.setTransform(-k, 0, 0, -k, (v.W + v.camX * v.scale) * v.dpr, (v.H + v.camY * v.scale) * v.dpr);
    else c.setTransform(k, 0, 0, -k, -v.camX * k, (v.H + v.camY * v.scale) * v.dpr);
  }
  toScreen(v: View, x: number, y: number): [number, number] {
    let sx = (x - v.camX) * v.scale; if (v.mirror) sx = v.W - sx;
    return [sx, v.H - (y - v.camY) * v.scale];
  }

  drawBackground(c: CanvasRenderingContext2D, v: View, vs: VisualState, beat: number, time = 0) {
    c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    drawThemeBackground(this.theme, c, v, vs.bg, beat, time, this.lowDetail);
  }
  lowDetail = false;

  /** a few sparks rising from the ground line on every beat */
  beatSparks(v: View, vs: VisualState, floor: number) {
    const acc = themeAccent(this.theme, vs.line, vs.bg);
    const col = css(acc);
    for (let i = 0; i < 7; i++) {
      const x = v.camX + Math.random() * v.viewW;
      this.particles.push({ x, y: floor + 2, vx: (Math.random() - 0.5) * 20, vy: 60 + Math.random() * 90, life: 0, max: 0.5 + Math.random() * 0.4, size: 2 + Math.random() * 3, color: col, kind: 1, g: -60 });
    }
  }

  drawGround(c: CanvasRenderingContext2D, v: View, vs: VisualState, floor: number, ceil: number | null, beat = 0) {
    const x0 = v.camX - 50, x1 = v.camX + v.viewW + 50;
    const gr = vs.gr, line = vs.line;
    const drawBar = (yEdge: number, dir: number) => {
      const far = dir < 0 ? v.camY - 50 : v.camY + v.viewH + 50;
      c.fillStyle = css(gr); c.fillRect(x0, Math.min(yEdge, far), x1 - x0, Math.abs(far - yEdge));
      // themed tiles / surface detail
      if (dir < 0) drawThemeGround(this.theme, c, x0, x1, yEdge, gr, line, beat);
      else {
        c.strokeStyle = css(light(gr, 0.18), 0.6); c.lineWidth = 1.5; c.beginPath();
        for (let x = Math.floor(x0 / 90) * 90; x < x1; x += 90) { c.moveTo(x, yEdge); c.lineTo(x, yEdge + 90); }
        c.moveTo(x0, yEdge + 90); c.lineTo(x1, yEdge + 90); c.stroke();
      }
      // glowing edge line
      const grd = c.createLinearGradient(v.camX, 0, v.camX + v.viewW, 0);
      grd.addColorStop(0, css(line, 0)); grd.addColorStop(0.5, css(line, 1)); grd.addColorStop(1, css(line, 0));
      c.strokeStyle = grd; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x0, yEdge); c.lineTo(x1, yEdge); c.stroke();
      c.strokeStyle = css(line, 0.12 + beat * 0.2); c.lineWidth = 7 + beat * 4;
      c.beginPath(); c.moveTo(x0, yEdge); c.lineTo(x1, yEdge); c.stroke();
    };
    drawBar(floor, -1);
    if (ceil != null) drawBar(ceil, 1);
  }

  /** Draw all objects in view. */
  drawObjects(c: CanvasRenderingContext2D, v: View, sim: Sim | null, vs: VisualState, beat: number, time: number, editor = false) {
    const xa = v.camX - 90, xb = v.camX + v.viewW + 90;
    const arr = this.sorted;
    let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].x < xa) lo = m + 1; else hi = m; }
    const goff = sim ? sim.groupOff : {};
    const line = vs.line, obj = vs.obj;
    const blockFill = new Path2D(), blockEdge = new Path2D(), spikes = new Path2D(), blockDet = new Path2D(), spikeIn = new Path2D();
    const singles: (() => void)[] = [], decos: (() => void)[] = [];
    const accent = themeAccent(this.theme, vs.line, vs.bg);
    const glowA = 0.25 + beat * 0.35;
    for (let i = lo; i < arr.length; i++) {
      const o = arr[i];
      if (o.x > xb) break;
      let ox = 0, oy = 0, alpha = 1;
      if (o.g) for (const g of o.g) { const go = goff[g]; if (go) { ox += go.x; oy += go.y; } const a = vs.alpha[g]; if (a != null) alpha = Math.min(alpha, a); }
      if (alpha <= 0.01 && !editor) continue;
      const x = o.x + ox, y = o.y + oy;
      const solo = alpha < 1;
      const P = solo ? new Path2D() : null;
      switch (o.k) {
        case 'solid': {
          const top = o.tp + oy, bot = o.b + oy, l = o.l + ox, r = o.rr + ox;
          const em = this.edges.get(o) ?? 15;
          const fp = P || blockFill; fp.rect(l, bot, r - l, top - bot);
          if (!P) blockDetail(this.theme, blockDet, l, bot, r - l, top - bot, (o.x * 7 + o.y * 13) | 0);
          const ep = P ? new Path2D() : blockEdge;
          if (em & 1) { ep.moveTo(l, top); ep.lineTo(r, top); }
          if (em & 2) { ep.moveTo(r, top); ep.lineTo(r, bot); }
          if (em & 4) { ep.moveTo(r, bot); ep.lineTo(l, bot); }
          if (em & 8) { ep.moveTo(l, bot); ep.lineTo(l, top); }
          if (P) singles.push(() => { c.globalAlpha = alpha; c.fillStyle = 'rgba(0,0,0,0.55)'; c.fill(P); c.strokeStyle = css(line); c.lineWidth = 2; c.stroke(ep); c.globalAlpha = 1; });
          break;
        }
        case 'haz': {
          const sp = P || spikes;
          const small = o.t === 'ks';
          const hgt = small ? 15 : 30, wd = small ? 18 : 28;
          const r = o.r & 3;
          const pts: [number, number][] = [[-wd / 2, -15], [wd / 2, -15], [0, -15 + hgt]];
          const rot = (p: [number, number]): [number, number] => {
            switch (r) { case 1: return [p[1], -p[0]]; case 2: return [-p[0], -p[1]]; case 3: return [-p[1], p[0]]; default: return p; }
          };
          const q = pts.map(rot);
          sp.moveTo(x + q[0][0], y + q[0][1]); sp.lineTo(x + q[1][0], y + q[1][1]); sp.lineTo(x + q[2][0], y + q[2][1]); sp.closePath();
          if (!P) {
            const cx = (q[0][0] + q[1][0] + q[2][0]) / 3, cy = (q[0][1] + q[1][1] + q[2][1]) / 3, k = 0.5;
            spikeIn.moveTo(x + cx + (q[0][0] - cx) * k, y + cy + (q[0][1] - cy) * k);
            spikeIn.lineTo(x + cx + (q[1][0] - cx) * k, y + cy + (q[1][1] - cy) * k);
            spikeIn.lineTo(x + cx + (q[2][0] - cx) * k, y + cy + (q[2][1] - cy) * k); spikeIn.closePath();
          }
          if (P) singles.push(() => { c.globalAlpha = alpha; c.fillStyle = 'rgba(0,0,0,0.85)'; c.fill(P); c.strokeStyle = css(obj); c.lineWidth = 2; c.stroke(P); c.globalAlpha = 1; });
          break;
        }
        case 'deco':
          decos.push(() => { c.globalAlpha = alpha; this.drawDeco(c, o, x, y, beat, time, accent, vs); c.globalAlpha = 1; });
          break;
        default:
          singles.push(() => { c.globalAlpha = alpha; this.drawSpecial(c, o, x, y, beat, time, sim, editor); c.globalAlpha = 1; });
      }
    }
    // decoration layer (behind gameplay objects)
    for (const f of decos) f();
    // batched blocks: dark body, theme tint gradient, inner detail, glowing outline
    c.fillStyle = 'rgba(0,0,0,0.62)'; c.fill(blockFill);
    const tg = c.createLinearGradient(0, v.camY + v.viewH, 0, v.camY);
    tg.addColorStop(0, css(mix(accent, vs.bg, 0.3), 0.20 + beat * 0.06)); tg.addColorStop(1, css(mix(accent, vs.bg, 0.6), 0.05));
    c.fillStyle = tg; c.fill(blockFill);
    c.strokeStyle = css(accent, 0.22 + beat * 0.12); c.lineWidth = 1.5; c.stroke(blockDet);
    c.lineCap = 'square';
    c.strokeStyle = css(line, glowA * 0.35); c.lineWidth = 7; c.stroke(blockEdge);
    c.strokeStyle = css(line, 0.95); c.lineWidth = 2; c.stroke(blockEdge);
    // batched spikes
    c.lineJoin = 'miter';
    c.fillStyle = 'rgba(0,0,0,0.88)'; c.fill(spikes);
    c.strokeStyle = css(obj, glowA * 0.35); c.lineWidth = 6; c.stroke(spikes);
    c.strokeStyle = css(obj, 0.95); c.lineWidth = 2; c.stroke(spikes);
    c.strokeStyle = css(obj, 0.25 + beat * 0.2); c.lineWidth = 1.2; c.stroke(spikeIn);
    for (const f of singles) f();
  }

  drawSpecial(c: CanvasRenderingContext2D, o: CObj, x: number, y: number, beat: number, time: number, sim: Sim | null, editor: boolean) {
    const used = sim ? sim.used[o.i] : 0;
    switch (o.k) {
      case 'saw': {
        const R = o.R, n = o.t === 'saw1' ? 14 : o.t === 'saw2' ? 11 : 8;
        c.save(); c.translate(x, y); c.rotate(-time * 6);
        c.beginPath();
        for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n, rr = i % 2 ? R : R * 0.78; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        c.closePath(); c.fillStyle = 'rgba(0,0,0,0.85)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
        c.beginPath(); c.arc(0, 0, R * 0.45, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.arc(0, 0, R * 0.15, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
        c.restore(); break;
      }
      case 'orb': {
        const col = ORB_COL[o.t];
        const s = 1 + beat * 0.15 - (used ? 0.3 : 0);
        c.save(); c.translate(x, y);
        c.globalAlpha *= used ? 0.4 : 1;
        c.beginPath(); c.arc(0, 0, 18 * s, 0, Math.PI * 2); c.fillStyle = col + '33'; c.fill();
        c.save(); c.rotate(time * 2);
        c.setLineDash([6, 5]); c.beginPath(); c.arc(0, 0, 16 * s, 0, Math.PI * 2); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); c.setLineDash([]);
        c.restore();
        c.beginPath(); c.arc(0, 0, 10.5 * s, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.strokeStyle = o.t === 'ok' ? '#ff4040' : '#fff'; c.lineWidth = 2.2; c.stroke();
        if (o.t === 'odg' || o.t === 'odp') {
          c.rotate(o.a * Math.PI / 180);
          c.beginPath(); c.moveTo(4, 0); c.lineTo(-4, 5); c.lineTo(-4, -5); c.closePath(); c.fillStyle = '#fff'; c.fill();
        }
        c.restore(); break;
      }
      case 'pad': {
        const col = ORB_COL[o.t];
        c.save(); c.translate(x, y); c.rotate(-(o.r & 3) * Math.PI / 2);
        c.globalAlpha *= used ? 0.55 : 1;
        c.beginPath(); c.moveTo(-13, -15); c.quadraticCurveTo(0, -15 + 14 + beat * 3, 13, -15); c.closePath();
        c.fillStyle = col; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke();
        const g = c.createLinearGradient(0, -15, 0, 15); g.addColorStop(0, col + 'aa'); g.addColorStop(1, col + '00');
        c.fillStyle = g; c.fillRect(-11, -14, 22, 26 + beat * 6);
        c.restore(); break;
      }
      case 'portal': {
        const col = PORTAL_COL[o.t] || '#fff';
        c.save(); c.translate(x, y);
        if (o.t.startsWith('spd')) {
          const n = +o.t[3];
          c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 1.5;
          const cnt = n === 0 ? 1 : n;
          for (let i = 0; i < cnt; i++) {
            const dx = (i - (cnt - 1) / 2) * 9;
            c.beginPath();
            if (n === 0) { c.moveTo(dx + 6, 14); c.lineTo(dx - 6, 0); c.lineTo(dx + 6, -14); c.lineTo(dx + 1, 0); }
            else { c.moveTo(dx - 6, 14); c.lineTo(dx + 6, 0); c.lineTo(dx - 6, -14); c.lineTo(dx - 1, 0); }
            c.closePath(); c.fill(); c.stroke();
          }
          c.beginPath(); c.ellipse(0, 0, 22, 26, 0, 0, Math.PI * 2); c.strokeStyle = col + '88'; c.lineWidth = 3; c.stroke();
        } else {
          const tall = o.t.startsWith('g_') ? 38 : 44;
          const g = c.createRadialGradient(0, 0, 2, 0, 0, tall);
          g.addColorStop(0, col + '00'); g.addColorStop(0.7, col + '33'); g.addColorStop(1, col + '00');
          c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 18, tall, 0, 0, Math.PI * 2); c.fill();
          c.lineWidth = 6; c.strokeStyle = '#000'; c.beginPath(); c.ellipse(0, 0, 12, tall - 4, 0, 0, Math.PI * 2); c.stroke();
          c.lineWidth = 3.5; c.strokeStyle = col; c.stroke();
          c.lineWidth = 1.2; c.strokeStyle = '#fff'; c.beginPath(); c.ellipse(0, 0, 8, tall - 10, 0, 0, Math.PI * 2); c.stroke();
          // small symbol so portals are distinguishable
          c.scale(1, -1); c.fillStyle = '#fff'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          const lbl: Record<string, string> = { g_n: '▼', g_f: '▲', z_mini: '•', z_norm: '●', mi_on: '⇄', mi_off: '⇆', du_on: '2', du_off: '1' };
          if (lbl[o.t]) c.fillText(lbl[o.t], 0, 0);
          if (o.t.startsWith('m_') && editor) c.fillText(o.t.slice(2, 4).toUpperCase(), 0, 0);
        }
        c.restore(); break;
      }
    }
  }

  /** decoration objects: never collide, drawn behind gameplay, never spike-shaped */
  drawDeco(c: CanvasRenderingContext2D, o: CObj, x: number, y: number, beat: number, time: number, acc: RGB, vs: VisualState) {
    const seed = (o.x * 3 + o.y) | 0, ph = hash(seed, 1) * 6.28;
    const a = 0.45 + beat * 0.35;
    c.save(); c.translate(x, y);
    c.lineJoin = 'round';
    switch (o.t) {
      case 'bgb': {
        c.fillStyle = css(mix(vs.bg, [0, 0, 0], 0.35), 0.75); c.fillRect(-15, -15, 30, 30);
        c.strokeStyle = css(mix(acc, vs.bg, 0.5), 0.35); c.lineWidth = 1.5; c.strokeRect(-12, -12, 24, 24);
        break;
      }
      case 'deco': {
        c.rotate(time * 0.8 + ph); const s = 9 * (1 + beat * 0.18);
        c.strokeStyle = css(acc, a); c.lineWidth = 2; c.strokeRect(-s, -s, s * 2, s * 2);
        c.fillStyle = css(acc, 0.12); c.fillRect(-s, -s, s * 2, s * 2); break;
      }
      case 'd_ring': {
        const r = 12 * (1 + beat * 0.2);
        c.strokeStyle = css(acc, a); c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = css(acc, a * 0.4); c.lineWidth = 6; c.stroke(); break;
      }
      case 'd_dia': {
        c.rotate(Math.sin(time + ph) * 0.3); const s = 11 * (1 + beat * 0.15);
        c.beginPath(); c.moveTo(0, s); c.lineTo(s * 0.7, 0); c.lineTo(0, -s); c.lineTo(-s * 0.7, 0); c.closePath();
        c.fillStyle = css(acc, 0.18); c.fill(); c.strokeStyle = css(acc, a); c.lineWidth = 2; c.stroke(); break;
      }
      case 'd_star': {
        c.rotate(time * 0.5 + ph); const s = 7 + beat * 5;
        c.fillStyle = css(acc, a);
        c.beginPath(); c.moveTo(0, s); c.lineTo(1.6, 1.6); c.lineTo(s, 0); c.lineTo(1.6, -1.6); c.lineTo(0, -s); c.lineTo(-1.6, -1.6); c.lineTo(-s, 0); c.lineTo(-1.6, 1.6); c.closePath(); c.fill();
        break;
      }
      case 'd_arrow': {
        c.rotate(-(o.r & 3) * Math.PI / 2);
        c.strokeStyle = css(acc, 0.25); c.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const k = (((time * 2 + i / 3) % 1) + 1) % 1;
          c.globalAlpha *= 1; c.strokeStyle = css(acc, 0.15 + 0.5 * (1 - Math.abs(k - 0.5) * 2) * (0.6 + beat * 0.4));
          c.beginPath(); c.moveTo(-8 + i * 7, 9); c.lineTo(-1 + i * 7, 0); c.lineTo(-8 + i * 7, -9); c.stroke();
        }
        break;
      }
      case 'd_chain': {
        c.strokeStyle = css(mix(acc, vs.bg, 0.3), 0.55); c.lineWidth = 2;
        for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(Math.sin(time * 1.5 + ph) * i * 0.8, 15 - i * 9, 3, 5, 0, 0, Math.PI * 2); c.stroke(); }
        c.fillStyle = css(acc, a); c.beginPath(); c.arc(Math.sin(time * 1.5 + ph) * 3, -20, 4 + beat * 2, 0, Math.PI * 2); c.fill();
        break;
      }
      case 'd_light': {
        const g = c.createLinearGradient(0, -15, 0, 160);
        g.addColorStop(0, css(acc, 0.22 + beat * 0.15)); g.addColorStop(1, css(acc, 0));
        c.fillStyle = g; c.beginPath(); c.moveTo(-6, -15); c.lineTo(6, -15); c.lineTo(26, 160); c.lineTo(-26, 160); c.closePath(); c.fill();
        break;
      }
      case 'd_tuft': {
        // small theme-specific surface detail sitting on a block top (never pointy like a spike)
        c.translate(0, -15);
        if (this.theme === 'meadow') {
          c.strokeStyle = css(acc, 0.55); c.lineWidth = 1.5; c.beginPath();
          for (let i = -2; i <= 2; i++) { c.moveTo(i * 4, 0); c.quadraticCurveTo(i * 4 + 2, 4, i * 5, 6 + Math.abs(i % 2) * 2); }
          c.stroke();
          c.fillStyle = css([255, 230, 120], 0.7); c.beginPath(); c.arc(4, 8, 1.8 + beat, 0, Math.PI * 2); c.fill();
        } else if (this.theme === 'circuit') {
          c.fillStyle = css(acc, 0.25 + beat * 0.5); c.fillRect(-6, 1, 4, 3); c.fillRect(2, 1, 4, 3);
        } else if (this.theme === 'spire') {
          c.fillStyle = css(acc, 0.35 + beat * 0.3);
          c.beginPath(); c.moveTo(-5, 0); c.lineTo(-3, 6); c.lineTo(-1, 0); c.closePath(); c.fill();
          c.beginPath(); c.moveTo(2, 0); c.lineTo(5, 4); c.lineTo(8, 0); c.closePath(); c.fill();
        } else {
          c.fillStyle = css(acc, 0.35 + beat * 0.3); c.fillRect(-8, 1, 16, 2);
        }
        break;
      }
    }
    c.restore();
  }

  drawPlayers(c: CanvasRenderingContext2D, sim: Sim, alpha: number, icon: IconStyle, time: number, glow: boolean) {
    sim.players.forEach((p: Player, i) => {
      const x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha);
      let rot = p.rot;
      if (Math.abs(p.rot - p.prot) < 60) rot = lerp(p.prot, p.rot, alpha);
      // trails
      const tr = this.trails[i];
      const tm = p.mode;
      if (tm === 'wave') {
        tr.push({ x, y });
        if (tr.length > 90) tr.shift();
      } else if (tr.length) tr.length = 0;
      if (tr.length > 1) {
        c.lineJoin = 'round'; c.lineCap = 'round';
        c.beginPath(); tr.forEach((q, k) => (k ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
        c.strokeStyle = icon.c2 + '55'; c.lineWidth = p.mini ? 7 : 11; c.stroke();
        c.strokeStyle = icon.c2; c.lineWidth = p.mini ? 3 : 5; c.stroke();
        c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke();
      }
      if ((tm === 'ship' || tm === 'ufo' || tm === 'swing') && Math.random() < 0.9) {
        this.particles.push({ x: x - 14, y: y - p.flip * 4, vx: -60 - Math.random() * 60, vy: (Math.random() - 0.5) * 40, life: 0, max: 0.35, size: 3 + Math.random() * 3, color: Math.random() < 0.5 ? icon.c1 : icon.c2, kind: 0, g: 0 });
      }
      c.save(); c.translate(x, y);
      const sc = p.mini ? 0.6 : 1;
      c.scale(sc, -sc);
      if (glow) { c.shadowColor = icon.c2; c.shadowBlur = 10; }
      drawPlayer(c, tm, icon, rot, time, p.flip, p.ground);
      c.restore();
    });
  }

  drawEffects(c: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      const a = 1 - p.life / p.max;
      c.globalAlpha = a; c.fillStyle = p.color;
      const s = p.size * (0.5 + a * 0.5);
      if (p.kind === 1) { c.beginPath(); c.arc(p.x, p.y, s / 2, 0, Math.PI * 2); c.fill(); }
      else c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    for (const r of this.rings) {
      const u = r.life / r.max;
      c.globalAlpha = 1 - u; c.strokeStyle = r.color; c.lineWidth = r.w * (1 - u) + 0.5;
      c.beginPath(); c.arc(r.x, r.y, lerp(r.r0, r.r1, ease('out', u)), 0, Math.PI * 2); c.stroke();
    }
    c.globalAlpha = 1;
  }

  drawEnd(c: CanvasRenderingContext2D, v: View, endX: number) {
    if (endX < v.camX - 50 || endX > v.camX + v.viewW + 200) return;
    const g = c.createLinearGradient(endX - 120, 0, endX, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.45)');
    c.fillStyle = g; c.fillRect(endX - 120, v.camY - 20, 120, v.viewH + 40);
    c.fillStyle = '#fff'; c.fillRect(endX - 2, v.camY - 20, 4, v.viewH + 40);
  }

  drawHitboxes(c: CanvasRenderingContext2D, v: View, sim: Sim) {
    const xa = v.camX - 60, xb = v.camX + v.viewW + 60;
    c.lineWidth = 1.5;
    for (const o of this.C.objs) {
      if (o.rr < xa || o.l > xb) continue;
      if (o.k === 'saw') { c.strokeStyle = '#ff3030'; c.beginPath(); c.arc((o.l + o.rr) / 2, (o.b + o.tp) / 2, o.hr, 0, Math.PI * 2); c.stroke(); continue; }
      c.strokeStyle = o.k === 'haz' ? '#ff3030' : o.k === 'solid' ? '#3080ff' : o.k === 'deco' ? 'transparent' : '#30ff60';
      c.strokeRect(o.l, o.b, o.rr - o.l, o.tp - o.b);
    }
    for (const p of sim.players) {
      const h = p.mode === 'wave' ? 5 : p.mode === 'spider' ? 13.5 : 15, hs = p.mini ? h * 0.6 : h, ih = hs * 0.3;
      c.strokeStyle = '#ff3030'; c.strokeRect(p.x - hs, p.y - hs, hs * 2, hs * 2);
      c.strokeStyle = '#3080ff'; c.strokeRect(p.x - ih, p.y - ih, ih * 2, ih * 2);
    }
  }
}
