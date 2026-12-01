// World renderer (Canvas2D). World units, y up. Rendering never touches physics state.
import type { Compiled, CObj, Sim, Player } from '../engine/sim';
import { ease } from '../engine/sim';
import { TPS } from '../engine/constants';
import type { LevelData, RGB } from '../levels/types';
import { drawPlayer, type IconStyle } from './icons';
import { FX, Ribbon, glowSprite, hex6 } from './fx';
import { drawThemeBackground, drawThemeGround, themeAccent, hash, mix, darken, lighten, STYLES, blockTexture, drawLiquid, drawProp, type ThemeId, THEME_IDS } from './themes';

export interface View { W: number; H: number; dpr: number; scale: number; viewW: number; viewH: number; camX: number; camY: number; mirror: boolean }

export const PORTAL_COL: Record<string, string> = {
  m_cube: '#5dff5d', m_ship: '#ff5ad1', m_ball: '#ff5a3c', m_ufo: '#ffa53c', m_wave: '#3cd8ff', m_robot: '#f2f2f2',
  m_spider: '#a35aff', m_swing: '#ffe03c', g_n: '#3ca0ff', g_f: '#ffd93c', z_mini: '#ff6ad8', z_norm: '#6aff8a',
  mi_on: '#ff9a3c', mi_off: '#3cb4ff', du_on: '#ff8c2a', du_off: '#2ab4ff',
  spd0: '#ffb43c', spd1: '#3cc8ff', spd2: '#3cff6a', spd3: '#ff5ad1', spd4: '#ff3c3c',
  g_t: '#5dff9a', tp_in: '#3c8cff', tp_out: '#ff9a3c'
};
export const ORB_COL: Record<string, string> = {
  oy: '#ffe23c', op: '#ff6ad8', or: '#ff3c3c', ob: '#3cb4ff', og: '#4dff5d', ok: '#202020', odg: '#4dff9a', odp: '#ff4dd2',
  py: '#ffe23c', pp: '#ff6ad8', pr: '#ff3c3c', pb: '#3cb4ff'
};

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
function hslHex(h: number): string {
  const f = (n: number) => { const k = (n + h / 30) % 12; const v = 0.55 - 0.45 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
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

/** camera effects from shake / zoom triggers (deterministic from sim time) */
export function cameraFx(C: Compiled, sim: Sim | null): { shake: number; zoom: number } {
  let shake = 0, zoom = 1;
  if (!sim) return { shake, zoom };
  for (const tr of C.trigs) {
    const act = sim.trigAct[tr.i];
    if (act === -1) continue;
    const el = (sim.t - act) / TPS, s = tr.src;
    if (tr.t === 'tr_shake') { const d = s.dur ?? 0.4; if (el < d) shake = Math.max(shake, (s.str ?? 4) * (1 - el / d)); }
    else if (tr.t === 'tr_zoom') { const u = ease(s.ease || 'inout', Math.min(1, el / Math.max(0.001, s.dur ?? 0.5))); zoom = zoom + ((s.zoom ?? 1) - zoom) * u; }
  }
  return { shake, zoom };
}

export class World {
  sorted: CObj[];
  edges = new Map<CObj, number>(); // bitmask of exposed edges: 1 top 2 right 4 bottom 8 left
  fx = new FX();
  ribbons: Ribbon[] = [new Ribbon(0.55), new Ribbon(0.55)];
  streakUntil = [0, 0];
  frameDt = 1 / 60;
  clock = 0;
  portalFronts: { x: number; y: number; col: string; tall: number }[] = [];
  private iconCache = new Map<string, HTMLCanvasElement>();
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

  /** firework-style burst */
  burst(x: number, y: number, color: string, n = 34, speed = 260) {
    const col = hex6(color);
    this.fx.sparks(x, y, col, n, speed, { life: 0.9, size: 9, g: -120, drag: 1.6 });
    this.fx.squares(x, y, col, Math.round(n / 3), speed * 0.8, { life: 0.9, size: 6 });
    this.fx.flash(x, y, col, 70, 0.3);
    this.fx.ring(x, y, '#ffffff', 90, 0.45, 4);
  }
  ring(x: number, y: number, color: string, r1 = 40) { this.fx.ring(x, y, hex6(color), r1, 0.35, 3); }

  /** pre-rendered image of the player icon (for the death shatter) */
  iconImage(icon: IconStyle, mode: string, rot: number, flip: number): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const key = icon.shape + icon.c1 + icon.c2 + mode + Math.round(rot) + flip;
    let cv = this.iconCache.get(key);
    if (!cv) {
      cv = document.createElement('canvas'); cv.width = cv.height = 72;
      const c = cv.getContext('2d')!; c.translate(36, 36); c.scale(2, 2);
      drawPlayer(c, mode, icon, rot, 0, flip, true);
      if (this.iconCache.size > 40) this.iconCache.clear();
      this.iconCache.set(key, cv);
    }
    return cv;
  }

  /** GD-style death: icon shatters, white flash, double shockwave, glowing sparks */
  explode(p: Player, icon: IconStyle, vx: number, style = 'shatter') {
    const img = this.iconImage(icon, p.mode, p.rot, p.flip);
    const size = p.mini ? 18 : 30;
    const c1 = hex6(icon.c1), c2 = hex6(icon.c2);
    if (style === 'nova') {
      this.fx.flash(p.x, p.y, '#ffffff', 200, 0.4, 20);
      for (let k = 0; k < 3; k++) this.fx.ring(p.x, p.y, k === 1 ? c1 : '#ffffff', 90 + k * 60, 0.4 + k * 0.12, 6 - k);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; this.fx.add({ k: 1, x: p.x, y: p.y, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, max: 0.35, s0: 10, s1: 2, col: i % 2 ? c1 : c2, drag: 4 }); }
      return;
    }
    if (style === 'pixel') {
      for (let i = 0; i < 48; i++) { const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 360; this.fx.add({ k: 0, x: p.x + (Math.random() - 0.5) * size, y: p.y + (Math.random() - 0.5) * size, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 150, max: 0.6 + Math.random() * 0.4, s0: 6, s1: 3, col: i % 3 ? c1 : c2, add: false, g: -700, drag: 1 }); }
      this.fx.flash(p.x, p.y, '#ffffff', 80, 0.2, 10);
      return;
    }
    if (style === 'vortex') {
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 4, r = 10 + i; this.fx.add({ k: 1, x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, vx: -Math.sin(a) * 320 + Math.cos(a) * 120, vy: Math.cos(a) * 320 + Math.sin(a) * 120, max: 0.7, s0: 9, s1: 0, col: i % 2 ? c1 : c2, drag: 2.5 }); }
      this.fx.ring(p.x, p.y, '#ffffff', 4, 0.35, 6, 80);
      this.fx.flash(p.x, p.y, c2, 110, 0.35, 10);
      if (img) this.fx.shatter(img, p.x, p.y, size * 1.25, 2, vx);
      return;
    }
    if (img) this.fx.shatter(img, p.x, p.y, size * 1.25, 3, vx);
    this.fx.flash(p.x, p.y, '#ffffff', 120, 0.28, 20);
    this.fx.flash(p.x, p.y, hex6(icon.c1), 90, 0.45, 10, 0.8);
    this.fx.ring(p.x, p.y, '#ffffff', 115, 0.42, 6);
    this.fx.ring(p.x, p.y, hex6(icon.c2), 70, 0.5, 4);
    this.fx.sparks(p.x, p.y, hex6(icon.c1), 26, 420, { life: 0.6, size: 9, drag: 3.5 });
    this.fx.sparks(p.x, p.y, hex6(icon.c2), 18, 300, { life: 0.7, size: 7, drag: 3 });
    this.fx.squares(p.x, p.y, hex6(icon.c1), 10, 260, { life: 0.7, size: 6 });
  }

  update(dt: number) { this.fx.update(dt); this.frameDt = dt; this.clock += dt; }
  /** emit with a per-second rate, frame-rate independent */
  private chance(rate: number) { return Math.random() < rate * this.frameDt; }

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
    const col = '#' + acc.map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
    for (let i = 0; i < 9; i++) {
      const x = v.camX + Math.random() * v.viewW;
      this.fx.add({ k: 1, x, y: floor + 6 + Math.random() * 10, vx: (Math.random() - 0.5) * 20, vy: 40 + Math.random() * 90, max: 0.6 + Math.random() * 0.5, s0: 2 + Math.random() * 2.5, s1: 4, a0: 0.7, col, drag: 0.5, g: -30 });
    }
  }

  drawGround(c: CanvasRenderingContext2D, v: View, vs: VisualState, floor: number, ceil: number | null, beat = 0, time = 0) {
    const x0 = v.camX - 50, x1 = v.camX + v.viewW + 50;
    const gr = vs.gr, line = vs.line;
    const liquid = STYLES[this.theme].ground;
    const drawBar = (yEdge: number, dir: number) => {
      const far = dir < 0 ? v.camY - 50 : v.camY + v.viewH + 50;
      if (dir < 0 && liquid !== 'solid' && !this.lowDetail) { drawLiquid(liquid, c, x0, x1, yEdge, far, gr, beat, time); return; }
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
    const line = vs.line, obj = vs.obj;
    const blockFill = new Path2D(), blockEdge = new Path2D(), spikes = new Path2D(), blockDet = new Path2D(), spikeIn = new Path2D();
    const bevelTop = new Path2D(), bevelBot = new Path2D();
    const style = STYLES[this.theme];
    const singles: (() => void)[] = [], decos: (() => void)[] = [];
    const accent = themeAccent(this.theme, vs.line, vs.bg);
    this.portalFronts.length = 0;
    const glowA = 0.25 + beat * 0.35;
    for (let i = lo; i < arr.length; i++) {
      const o = arr[i];
      if (o.x > xb) break;
      let ox = 0, oy = 0, alpha = 1;
      if (o.dyn && sim) { if (o.off && !editor) continue; ox = o.ox; oy = o.oy; }
      if (o.g) for (const g of o.g) { const a = vs.alpha[g]; if (a != null) alpha = Math.min(alpha, a); }
      if (alpha <= 0.01 && !editor) continue;
      const x = o.x + ox, y = o.y + oy;
      const solo = alpha < 1;
      const P = solo ? new Path2D() : null;
      switch (o.k) {
        case 'solid': {
          const top = o.tp + oy, bot = o.b + oy, l = o.l + ox, r = o.rr + ox;
          const em = this.edges.get(o) ?? 15;
          const fp = P || blockFill; fp.rect(l, bot, r - l, top - bot);
          if (!P) {
            blockTexture(STYLES[this.theme].texture, blockDet, l, bot, r - l, top - bot, (o.x * 7 + o.y * 13) | 0);
            if (em & 1) bevelTop.rect(l, top - 5, r - l, 5);
            if (em & 4) bevelBot.rect(l, bot, r - l, 5);
          }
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
    // batched blocks: solid textured body, bevel, thick coloured glowing outline with a bright core
    const classic = this.theme === 'pulse';
    const lineIsWhite = line[0] > 240 && line[1] > 240 && line[2] > 240;
    const edgeCol: RGB = classic ? line : (!lineIsWhite ? line : (style.edge || lighten(accent, 0.1)));
    const body: RGB = classic ? [0, 0, 0] : darken(mix(vs.gr, edgeCol, 0.12), 0.62);
    c.fillStyle = css(body, classic ? 0.82 : 0.96); c.fill(blockFill);
    const tg = c.createLinearGradient(0, v.camY + v.viewH, 0, v.camY);
    tg.addColorStop(0, css(mix(accent, vs.bg, 0.3), classic ? 0.16 + beat * 0.05 : 0.10)); tg.addColorStop(1, css(mix(accent, vs.bg, 0.6), 0.03));
    c.fillStyle = tg; c.fill(blockFill);
    c.strokeStyle = classic ? css(line, 0.35 + beat * 0.15) : css(darken(body, 0.55), 0.9); c.lineWidth = classic ? 1.5 : 2; c.stroke(blockDet);
    if (!classic) { c.strokeStyle = css(lighten(body, 0.12), 0.35); c.lineWidth = 1; c.stroke(blockDet); }
    c.fillStyle = css(mix(body, edgeCol, 0.45), classic ? 0.0 : 0.7); c.fill(bevelTop);
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.fill(bevelBot);
    c.lineCap = 'square'; c.lineJoin = 'miter';
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = css(edgeCol, glowA * 0.28); c.lineWidth = 11; c.stroke(blockEdge);
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = css(edgeCol, 1); c.lineWidth = classic ? 2.4 : 3.6; c.stroke(blockEdge);
    if (!classic) { c.strokeStyle = css(lighten(edgeCol, 0.7), 0.85); c.lineWidth = 1.1; c.stroke(blockEdge); }
    // batched spikes: classic black/white, or tinted with a lit core
    c.lineJoin = 'miter';
    if (style.spike === 'classic') {
      c.fillStyle = 'rgba(0,0,0,0.88)'; c.fill(spikes);
      c.strokeStyle = css(obj, glowA * 0.35); c.lineWidth = 6; c.stroke(spikes);
      c.strokeStyle = css(obj, 0.95); c.lineWidth = 2; c.stroke(spikes);
      c.strokeStyle = css(obj, 0.25 + beat * 0.2); c.lineWidth = 1.2; c.stroke(spikeIn);
    } else {
      const sc = style.spikeCol || accent;
      c.fillStyle = css(darken(sc, 0.72)); c.fill(spikes);
      c.fillStyle = css(sc, 0.75 + beat * 0.25); c.fill(spikeIn);
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = css(sc, glowA * 0.45); c.lineWidth = 7; c.stroke(spikes);
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = css(lighten(sc, 0.55), 1); c.lineWidth = 2.2; c.stroke(spikes);
    }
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
        const s = 1 + beat * 0.22 - (used ? 0.3 : 0);
        if (!editor) {
          const gcol = o.t === 'ok' ? '#ff3030' : col;
          const gs = glowSprite(gcol);
          if (gs) { c.globalCompositeOperation = 'lighter'; const r = (26 + beat * 12) * (used ? 0.6 : 1); const a0 = c.globalAlpha; c.globalAlpha = a0 * (used ? 0.25 : 0.55 + beat * 0.3); c.drawImage(gs, x - r, y - r, r * 2, r * 2); c.globalAlpha = a0; c.globalCompositeOperation = 'source-over'; }
          if (!used && this.chance(9)) {
            const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 10;
            this.fx.add({ k: 1, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r * 2.6, vy: -Math.sin(a) * r * 2.6, max: 0.38, s0: 2, s1: 6, col: gcol });
          }
        }
        c.save(); c.translate(x, y);
        c.globalAlpha *= used ? 0.4 : 1;
        c.beginPath(); c.arc(0, 0, 20 * s, 0, Math.PI * 2); c.fillStyle = col + '2a'; c.fill();
        c.save(); c.rotate(time * 2.2);
        c.lineCap = 'round';
        for (let q = 0; q < 4; q++) {
          c.beginPath(); c.arc(0, 0, 19 * s, q * Math.PI / 2 + 0.25, q * Math.PI / 2 + Math.PI / 2 - 0.25);
          c.strokeStyle = '#000'; c.lineWidth = 5.5; c.stroke(); c.strokeStyle = col; c.lineWidth = 3.2; c.stroke();
        }
        c.restore();
        c.beginPath(); c.arc(0, 0, 13 * s, 0, Math.PI * 2); c.fillStyle = col; c.fill();
        c.lineWidth = 2.6; c.strokeStyle = '#000'; c.stroke();
        c.beginPath(); c.arc(0, 0, 9.5 * s, 0, Math.PI * 2); c.lineWidth = 2; c.strokeStyle = o.t === 'ok' ? '#ff4040' : 'rgba(255,255,255,0.9)'; c.stroke();
        c.beginPath(); c.arc(-3.5 * s, 3.5 * s, 3 * s, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.75)'; c.fill();
        if (o.t === 'odg' || o.t === 'odp') {
          c.rotate(o.a * Math.PI / 180);
          c.beginPath(); c.moveTo(4, 0); c.lineTo(-4, 5); c.lineTo(-4, -5); c.closePath(); c.fillStyle = '#fff'; c.fill();
        }
        c.restore(); break;
      }
      case 'pad': {
        const col = ORB_COL[o.t];
        if (!editor && !used) {
          const up = (o.r & 3) === 2 ? -1 : 1, by = y - 15 * up;
          const gs = glowSprite(col);
          if (gs) { c.globalCompositeOperation = 'lighter'; const a0 = c.globalAlpha; c.globalAlpha = a0 * (0.45 + beat * 0.3); c.drawImage(gs, x - 22, by - 14, 44, 28); c.globalAlpha = a0; c.globalCompositeOperation = 'source-over'; }
          if (this.chance(14)) this.fx.add({ k: 1, x: x + (Math.random() - 0.5) * 22, y: by + 2 * up, vy: (40 + Math.random() * 70) * up, max: 0.45, s0: 5, s1: 0, col, drag: 1 });
        }
        c.save(); c.translate(x, y); c.rotate(-(o.r & 3) * Math.PI / 2);
        c.globalAlpha *= used ? 0.55 : 1;
        c.beginPath(); c.moveTo(-13, -15); c.quadraticCurveTo(0, -15 + 14 + beat * 3, 13, -15); c.closePath();
        c.fillStyle = col; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke();
        const g = c.createLinearGradient(0, -15, 0, 15); g.addColorStop(0, col + 'aa'); g.addColorStop(1, col + '00');
        c.fillStyle = g; c.fillRect(-11, -14, 22, 26 + beat * 6);
        c.restore(); break;
      }
      case 'coin': {
        if (used && !editor) break;
        const ci = this.C.coinIds.indexOf(o.i);
        const ghost = !editor && ci >= 0 && (this.ownedCoins >> ci) & 1;
        const gold = ghost ? '#9fb4d8' : '#ffd23c';
        const gs = glowSprite(ghost ? '#8090c0' : '#ffc23c');
        if (gs) { c.globalCompositeOperation = 'lighter'; const a0 = c.globalAlpha; c.globalAlpha = a0 * (ghost ? 0.25 : 0.55 + beat * 0.3); c.drawImage(gs, x - 30, y - 30, 60, 60); c.globalAlpha = a0; c.globalCompositeOperation = 'source-over'; }
        if (!editor && !ghost && this.chance(5)) this.fx.add({ k: 1, x: x + (Math.random() - 0.5) * 26, y: y + (Math.random() - 0.5) * 26, vy: 20, max: 0.5, s0: 5, s1: 0, col: '#fff2a0' });
        c.save(); c.translate(x, y + Math.sin(time * 3) * 2);
        c.scale(Math.max(0.18, Math.abs(Math.cos(time * 2.6))), 1);
        if (ghost) c.globalAlpha *= 0.55;
        c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fillStyle = gold; c.fill();
        c.lineWidth = 2.5; c.strokeStyle = '#000'; c.stroke();
        c.beginPath(); c.arc(0, 0, 10.5, 0, Math.PI * 2); c.lineWidth = 1.5; c.strokeStyle = ghost ? '#dfe8ff' : '#fff3b0'; c.stroke();
        c.fillStyle = ghost ? '#6c7ea8' : '#e09a10'; c.fillRect(-5.5, -5.5, 11, 11);
        c.strokeStyle = '#000'; c.lineWidth = 1.2; c.strokeRect(-5.5, -5.5, 11, 11);
        c.fillStyle = ghost ? '#dfe8ff' : '#fff3b0'; c.fillRect(-2.5, -2.5, 5, 5);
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
          if (!editor) {
            const gs = glowSprite(col);
            if (gs) { c.globalCompositeOperation = 'lighter'; const a0 = c.globalAlpha; c.globalAlpha = a0 * (0.35 + beat * 0.25); c.drawImage(gs, -30, -tall - 10, 60, tall * 2 + 20); c.globalAlpha = a0; c.globalCompositeOperation = 'source-over'; }
            if (this.chance(16)) {
              const yy = (Math.random() - 0.5) * tall * 1.8;
              this.fx.add({ k: 1, x: x + 30 + Math.random() * 25, y: y + yy, vx: -110 - Math.random() * 60, vy: -yy * 1.2, max: 0.35, s0: 5, s1: 1, col });
            }
            this.portalFronts.push({ x, y, col, tall });
          }
          const g = c.createRadialGradient(0, 0, 2, 0, 0, tall);
          g.addColorStop(0, col + '00'); g.addColorStop(0.7, col + '33'); g.addColorStop(1, col + '00');
          c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 18, tall, 0, 0, Math.PI * 2); c.fill();
          c.lineWidth = 6; c.strokeStyle = '#000'; c.beginPath(); c.ellipse(0, 0, 12, tall - 4, 0, 0, Math.PI * 2); c.stroke();
          c.lineWidth = 3.5; c.strokeStyle = col; c.stroke();
          c.lineWidth = 1.2; c.strokeStyle = '#fff'; c.beginPath(); c.ellipse(0, 0, 8, tall - 10, 0, 0, Math.PI * 2); c.stroke();
          // small symbol so portals are distinguishable
          c.scale(1, -1); c.fillStyle = '#fff'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          const lbl: Record<string, string> = { g_n: '▼', g_f: '▲', g_t: '⇅', z_mini: '•', z_norm: '●', mi_on: '⇄', mi_off: '⇆', du_on: '2', du_off: '1', tp_in: '◎' };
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
      case 'tp_out': {
        c.restore();
        c.save(); c.translate(x, y);
        c.lineWidth = 6; c.strokeStyle = '#000'; c.beginPath(); c.ellipse(0, 0, 12, 40, 0, 0, Math.PI * 2); c.stroke();
        c.lineWidth = 3.5; c.strokeStyle = PORTAL_COL.tp_out; c.stroke();
        c.restore();
        return;
      }
      case 'd_prop': {
        c.restore();
        const kinds = STYLES[this.theme].props;
        const kind = kinds[Math.floor(hash(seed, 3) * kinds.length)];
        const glow = (gx: number, gy: number, r: number, col: string, a: number) => {
          const gs = glowSprite(col); if (!gs) return;
          const a0 = c.globalAlpha; c.globalCompositeOperation = 'lighter'; c.globalAlpha = a0 * a;
          c.drawImage(gs, gx - r, gy - r, r * 2, r * 2); c.globalAlpha = a0; c.globalCompositeOperation = 'source-over';
        };
        drawProp(kind, c, x, y, acc, vs.bg, beat, time, seed, glow);
        return;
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
      const tm = p.mode, c1 = hex6(icon.c1), c2 = hex6(icon.c2), sc = p.mini ? 0.6 : 1;
      // ribbon: always for the wave, a short streak for other modes after orbs/pads/portals
      const rb = this.ribbons[i];
      const now = this.clock;
      if (tm === 'wave') { rb.life = 0.6; rb.push(x, y, now); }
      else if (now < this.streakUntil[i]) { rb.life = 0.3; rb.push(x, y, now); }
      rb.prune(now);
      const ts = this.trailStyle;
      const tcol = ts === 'rainbow' ? hslHex((now * 240) % 360) : ts === 'fire' ? '#ff8a2a' : c2;
      if (tm === 'wave') rb.draw(c, now, tcol, (p.mini ? 6 : 10), true);
      else if (ts === 'ribbon' || ts === 'rainbow' || ts === 'fire') rb.draw(c, now, tcol, 20 * sc, true);
      if (tm !== 'wave' && now < this.streakUntil[i] && this.chance(ts === 'ribbon' || ts === 'rainbow' ? 0 : 90)) {
        if (ts === 'spark') this.fx.add({ k: 1, x: x - 6, y: y + (Math.random() - 0.5) * 16, vx: -40, vy: (Math.random() - 0.5) * 60, max: 0.4, s0: 7, s1: 0, col: c2 });
        else if (ts === 'pixel') this.fx.add({ k: 0, x: x - 6, y: y + (Math.random() - 0.5) * 16, vx: -30, vy: 0, max: 0.4, s0: 6, s1: 2, col: Math.random() < 0.5 ? c1 : c2, add: false });
        else if (ts === 'fire') this.fx.add({ k: 1, x: x - 8, y: y + (Math.random() - 0.5) * 12, vx: -60, vy: 40 + Math.random() * 40, max: 0.35, s0: 9, s1: 1, col: Math.random() < 0.5 ? '#ff8a2a' : '#ffe23c' });
      }
      // exhaust fire for flying vehicles
      if (tm === 'ship' || tm === 'ufo' || tm === 'swing') {
        const ang = -rot * Math.PI / 180 * (p.flip < 0 ? -1 : 1);
        const bx = x - Math.cos(ang) * 15 * sc, by = y + (tm === 'ufo' ? -6 * p.flip : -Math.sin(-ang) * 15 * sc + 2 * p.flip);
        const strong = tm === 'ship' && this.holdHint;
        const rate = strong ? 70 : 38;
        const n = Math.max(0, Math.round(rate * this.frameDt + Math.random() - 0.5));
        for (let k = 0; k < n; k++) {
          const sp = (strong ? 160 : 90) + Math.random() * 60;
          this.fx.add({ k: 1, x: bx, y: by, vx: -Math.cos(ang) * sp + (Math.random() - 0.5) * 30, vy: Math.sin(-ang) * -sp * 0.3 + (Math.random() - 0.5) * 30, max: 0.22 + Math.random() * 0.15, s0: (strong ? 11 : 8) * sc, s1: 1, col: Math.random() < 0.55 ? c1 : c2, drag: 2 });
        }
      }
      // ground dust while rolling/sliding along a surface
      if (p.ground && (tm === 'cube' || tm === 'ball' || tm === 'robot' || tm === 'spider') && this.chance(30)) {
        const fy = y - p.flip * 15 * sc;
        this.fx.add({ k: 0, x: x - 8 * sc, y: fy, vx: -60 - Math.random() * 80, vy: p.flip * (20 + Math.random() * 50), max: 0.3, s0: 3.5 * sc, s1: 0.5, col: c2, add: false, drag: 2, g: -p.flip * 200 });
      }
      // soft additive glow behind the icon
      if (glow) {
        const gs = glowSprite(c2);
        if (gs) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35; const r = 34 * sc; c.drawImage(gs, x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
      }
      c.save(); c.translate(x, y);
      c.scale(sc, -sc);
      if (glow) { c.shadowColor = icon.c2; c.shadowBlur = 8; }
      drawPlayer(c, tm, icon, rot, time, p.flip, p.ground);
      c.restore();
    });
  }

  holdHint = false;
  trailStyle = 'ribbon';
  /** coins already owned from earlier runs (drawn as ghosts) */
  ownedCoins = 0;

  drawEffects(c: CanvasRenderingContext2D) { this.fx.draw(c); }

  /** front halves of portals, drawn over the player so you visibly fly *through* them */
  drawPortalFronts(c: CanvasRenderingContext2D) {
    for (const p of this.portalFronts) {
      c.save(); c.translate(p.x, p.y);
      c.lineWidth = 6; c.strokeStyle = '#000';
      c.beginPath(); c.ellipse(0, 0, 12, p.tall - 4, 0, -Math.PI / 2, Math.PI / 2); c.stroke();
      c.lineWidth = 3.5; c.strokeStyle = p.col; c.stroke();
      c.globalCompositeOperation = 'lighter'; c.lineWidth = 7; c.globalAlpha = 0.25; c.stroke();
      c.restore();
    }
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
