// Visual themes: each level gets its own background art (3 parallax layers), ground style, block style
// and decoration look. All procedural and original. Shapes vary per theme, not just colour.
import type { RGB } from '../levels/types';

export type ThemeId = 'pulse' | 'meadow' | 'circuit' | 'spire';
export const THEME_IDS: ThemeId[] = ['pulse', 'meadow', 'circuit', 'spire'];
export const THEME_NAMES: Record<ThemeId, string> = { pulse: 'Pulse (classic)', meadow: 'Neon meadow', circuit: 'Circuit board', spire: 'Storm spires' };

export interface BgView { W: number; H: number; scale: number; camX: number; camY: number; mirror: boolean }

const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const mix = (a: RGB, b: RGB, u: number): RGB => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0];
export const lighten = (c: RGB, k: number) => mix(c, WHITE, k);
export const darken = (c: RGB, k: number) => mix(c, BLACK, k);

/** deterministic hash -> [0,1) */
export function hash(n: number, s = 0): number {
  let h = (Math.imul(n | 0, 374761393) + Math.imul(s | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** world-x of the left screen edge for a layer with parallax k (in px) */
function layerOffset(v: BgView, k: number) { return v.camX * k * v.scale * (v.mirror ? -1 : 1); }

// ------------------------------------------------------------------ backgrounds (screen space)
export function drawThemeBackground(theme: ThemeId, c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number, low = false) {
  if (low) { sky(c, v, lighten(bg, 0.14), bg); return; }
  switch (theme) {
    case 'meadow': return meadowBg(c, v, bg, beat, time);
    case 'circuit': return circuitBg(c, v, bg, beat, time);
    case 'spire': return spireBg(c, v, bg, beat, time);
    default: return pulseBg(c, v, bg, beat, time);
  }
}

function sky(c: CanvasRenderingContext2D, v: BgView, top: RGB, bottom: RGB) {
  const g = c.createLinearGradient(0, 0, 0, v.H);
  g.addColorStop(0, css(top)); g.addColorStop(1, css(bottom));
  c.fillStyle = g; c.fillRect(0, 0, v.W, v.H);
}

function pulseBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number) {
  sky(c, v, lighten(bg, 0.14), bg);
  const layers = [{ k: 0.06, s: 160, a: 0.07 }, { k: 0.18, s: 96, a: 0.07 }, { k: 0.32, s: 54, a: 0.06 }];
  layers.forEach((L, li) => {
    const size = L.s * v.scale, span = size * 2;
    const off = layerOffset(v, L.k), offY = v.camY * L.k * 0.4 * v.scale;
    const i0 = Math.floor(off / span) - 1;
    for (let i = i0; i < i0 + v.W / span + 3; i++) {
      for (let j = -1; j < v.H / span + 2; j++) {
        const hsh = hash(i, j * 31 + li * 977);
        const x = i * span - off + hsh * size, y = j * span + ((offY % span) + span) % span - span + hash(i, j + 7) * size;
        const s = size * (0.5 + 0.5 * hash(i, j + 3)) * (1 + beat * 0.04 * (li + 1));
        c.save(); c.translate(x, y); c.rotate((hsh - 0.5) * 0.6 + time * 0.05 * (li - 1));
        c.fillStyle = css(lighten(bg, 0.3), L.a * 0.5); c.fillRect(-s / 2, -s / 2, s, s);
        c.strokeStyle = css(lighten(bg, 0.55), L.a + beat * 0.04); c.lineWidth = 2; c.strokeRect(-s / 2, -s / 2, s, s);
        c.restore();
      }
    }
  });
}

function meadowBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number) {
  sky(c, v, lighten(bg, 0.28), mix(bg, [255, 180, 120], 0.12));
  // far bokeh lights
  const span = 230;
  const off = layerOffset(v, 0.04);
  for (let i = Math.floor(off / span) - 1; i < Math.floor(off / span) + v.W / span + 2; i++) {
    const r = (26 + hash(i, 1) * 70) * v.scale / 2.2;
    const x = i * span - off + hash(i, 2) * span, y = v.H * (0.12 + hash(i, 3) * 0.4) + Math.sin(time * 0.6 + i) * 6;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(lighten(bg, 0.7), 0.16 + beat * 0.05)); g.addColorStop(1, css(lighten(bg, 0.7), 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  // rolling hills: 3 layers, nearer = darker and lower
  const hills = [{ k: 0.08, base: 0.52, amp: 0.10, col: mix(bg, BLACK, 0.12), f: 0.0021 }, { k: 0.16, base: 0.62, amp: 0.08, col: mix(bg, BLACK, 0.26), f: 0.0034 }, { k: 0.28, base: 0.72, amp: 0.06, col: mix(bg, BLACK, 0.38), f: 0.0051 }];
  hills.forEach((Hl, hi) => {
    const o = layerOffset(v, Hl.k) / v.scale;
    const yOff = v.camY * Hl.k * 0.5 * v.scale;
    c.beginPath(); c.moveTo(0, v.H);
    for (let sx = 0; sx <= v.W + 16; sx += 16) {
      const wx = sx / v.scale + o;
      const y = v.H * Hl.base + yOff - v.H * Hl.amp * (Math.sin(wx * Hl.f + hi * 2) * 0.6 + Math.sin(wx * Hl.f * 2.7 + hi) * 0.4);
      c.lineTo(sx, y);
    }
    c.lineTo(v.W, v.H); c.closePath();
    c.fillStyle = css(Hl.col); c.fill();
    c.strokeStyle = css(lighten(bg, 0.5), 0.18 + beat * 0.12); c.lineWidth = 2; c.stroke();
  });
  // drifting petals (near layer)
  const ps = 70, po = layerOffset(v, 0.4);
  for (let i = Math.floor(po / ps) - 1; i < Math.floor(po / ps) + v.W / ps + 2; i++) {
    if (hash(i, 9) > 0.45) continue;
    const x = i * ps - po + hash(i, 4) * ps, y = ((hash(i, 5) * v.H + time * 18 * (0.5 + hash(i, 6))) % (v.H * 0.7));
    c.save(); c.translate(x, y); c.rotate(time + i);
    c.fillStyle = css(lighten(bg, 0.8), 0.25); c.fillRect(-3, -1.5, 6, 3); c.restore();
  }
}

function circuitBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, _time: number) {
  sky(c, v, darken(bg, 0.25), lighten(bg, 0.06));
  // far grid
  const gs = 48 * v.scale / 2.2, go = layerOffset(v, 0.05) % gs;
  c.strokeStyle = css(lighten(bg, 0.4), 0.06); c.lineWidth = 1;
  c.beginPath();
  for (let x = -go; x < v.W; x += gs) { c.moveTo(x, 0); c.lineTo(x, v.H); }
  for (let y = ((v.camY * 0.02 * v.scale) % gs); y < v.H; y += gs) { c.moveTo(0, y); c.lineTo(v.W, y); }
  c.stroke();
  // traces (mid layers)
  for (const [k, span, a, li] of [[0.12, 260, 0.16, 0], [0.26, 340, 0.22, 1]] as const) {
    const off = layerOffset(v, k);
    const yOff = v.camY * k * 0.5 * v.scale;
    for (let i = Math.floor(off / span) - 1; i < Math.floor(off / span) + v.W / span + 2; i++) {
      for (let t = 0; t < 3; t++) {
        const s = i * 7 + t * 131 + li * 1000;
        let x = i * span - off + hash(s, 1) * span * 0.5, y = v.H * (0.1 + hash(s, 2) * 0.62) + yOff;
        c.beginPath(); c.moveTo(x, y);
        for (let seg = 0; seg < 3; seg++) {
          const len = (40 + hash(s, 10 + seg) * 90) * (li + 1) * 0.8;
          x += len; c.lineTo(x, y);
          const d = (hash(s, 20 + seg) < 0.5 ? -1 : 1) * (14 + hash(s, 30 + seg) * 26);
          x += Math.abs(d); y += d; c.lineTo(x, y);
        }
        c.strokeStyle = css(lighten(bg, 0.55), a); c.lineWidth = li ? 3 : 2; c.stroke();
        const lit = hash(s, 40) < 0.35;
        c.fillStyle = css(lit ? lighten(bg, 0.9) : lighten(bg, 0.5), lit ? a + 0.5 * beat : a + 0.05);
        c.beginPath(); c.arc(x, y, li ? 5 : 3.5, 0, Math.PI * 2); c.fill();
        c.strokeStyle = css(lighten(bg, 0.6), a + 0.1); c.lineWidth = 1.5; c.stroke();
      }
    }
  }
  // near: hexagon outlines
  const hs = 120, ho = layerOffset(v, 0.4);
  for (let i = Math.floor(ho / hs) - 1; i < Math.floor(ho / hs) + v.W / hs + 2; i++) {
    if (hash(i, 51) > 0.5) continue;
    const x = i * hs - ho, y = v.H * (0.15 + hash(i, 52) * 0.55), r = 18 + hash(i, 53) * 26;
    c.beginPath(); for (let k = 0; k < 6; k++) { const an = k * Math.PI / 3; c.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); } c.closePath();
    c.strokeStyle = css(lighten(bg, 0.6), 0.07 + beat * 0.05); c.lineWidth = 2; c.stroke();
  }
}

function spireBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number) {
  sky(c, v, darken(bg, 0.55), lighten(bg, 0.04));
  // stars
  const ss = 40, so = layerOffset(v, 0.015);
  for (let i = Math.floor(so / ss) - 1; i < Math.floor(so / ss) + v.W / ss + 2; i++) {
    if (hash(i, 61) > 0.6) continue;
    const x = i * ss - so + hash(i, 62) * ss, y = hash(i, 63) * v.H * 0.55;
    const tw = 0.3 + 0.7 * Math.abs(Math.sin(time * (1 + hash(i, 64) * 2) + i));
    c.fillStyle = `rgba(255,255,255,${0.15 + 0.35 * tw})`; c.fillRect(x, y, 2, 2);
  }
  // spires: 2 layers of jagged towers, each layer batched into one path (one fill + one stroke)
  for (const [k, span, base, hmin, hmax, dk, li] of [[0.09, 70, 0.78, 0.18, 0.5, 0.35, 0], [0.22, 120, 0.86, 0.22, 0.62, 0.55, 1]] as const) {
    const off = layerOffset(v, k);
    const yOff = v.camY * k * 0.5 * v.scale;
    const path = new Path2D(), wins = new Path2D();
    for (let i = Math.floor(off / span) - 1; i < Math.floor(off / span) + v.W / span + 2; i++) {
      const s = i * 13 + li * 7777;
      const x = i * span - off, w = span * (0.55 + hash(s, 1) * 0.4);
      const top = v.H * (base - (hmin + hash(s, 2) * (hmax - hmin))) + yOff, bot = v.H + 4;
      path.moveTo(x, bot); path.lineTo(x + w * 0.12, top + w * 0.9); path.lineTo(x + w * 0.3, top + w * 0.5);
      path.lineTo(x + w * 0.5, top); path.lineTo(x + w * 0.7, top + w * 0.55); path.lineTo(x + w * 0.88, top + w * 0.95); path.lineTo(x + w, bot); path.closePath();
      if (li) for (let wi = 0; wi < 3; wi++) if (hash(s, 10 + wi) <= 0.5) wins.rect(x + w * 0.45, top + w * (0.8 + wi * 0.5), w * 0.1, w * 0.18);
    }
    c.fillStyle = css(darken(bg, dk)); c.fill(path);
    c.strokeStyle = css(lighten(bg, 0.45), (li ? 0.22 : 0.12) + beat * 0.2); c.lineWidth = li ? 2.5 : 1.5; c.stroke(path);
    if (li) { c.fillStyle = css(lighten(bg, 0.8), 0.25 + 0.4 * beat); c.fill(wins); }
  }
  // diagonal light streaks (near)
  const ls = 300, lo = layerOffset(v, 0.5);
  c.strokeStyle = css(lighten(bg, 0.7), 0.05 + beat * 0.03); c.lineWidth = 5;
  c.beginPath();
  for (let i = Math.floor(lo / ls) - 1; i < Math.floor(lo / ls) + v.W / ls + 2; i++) {
    if (hash(i, 71) > 0.5) continue;
    const x = i * ls - lo; c.moveTo(x, 0); c.lineTo(x - v.H * 0.5, v.H);
  }
  c.stroke();
}

// ------------------------------------------------------------------ ground decoration (world space, y up)
/** extra detail drawn on the floor bar, just below its top edge yEdge, between world x0..x1 */
export function drawThemeGround(theme: ThemeId, c: CanvasRenderingContext2D, x0: number, x1: number, yEdge: number, gr: RGB, line: RGB, beat: number) {
  const start = Math.floor(x0 / 30) * 30;
  c.save();
  switch (theme) {
    case 'meadow': {
      // scalloped top band + tufts above the edge
      c.fillStyle = css(lighten(gr, 0.12));
      c.beginPath();
      for (let x = start; x < x1; x += 30) { c.moveTo(x, yEdge); c.arc(x + 15, yEdge, 15, Math.PI, 0, true); }
      c.fill();
      c.strokeStyle = css(lighten(line, 0), 0.35 + beat * 0.3); c.lineWidth = 1.5;
      c.beginPath();
      for (let x = start; x < x1; x += 30) {
        const i = x / 30 | 0;
        if (hash(i, 81) > 0.55) continue;
        const bx = x + hash(i, 82) * 24;
        for (let b = 0; b < 3; b++) { c.moveTo(bx + b * 3, yEdge); c.lineTo(bx + b * 3 + (b - 1) * 2.5, yEdge + 4 + hash(i, 83 + b) * 5); }
      }
      c.stroke();
      break;
    }
    case 'circuit': {
      c.strokeStyle = css(lighten(gr, 0.25), 0.7); c.lineWidth = 1.5;
      c.beginPath();
      for (let x = Math.floor(x0 / 60) * 60; x < x1; x += 60) { c.rect(x + 4, yEdge - 26, 52, 18); }
      c.stroke();
      for (let x = Math.floor(x0 / 60) * 60; x < x1; x += 60) {
        const i = x / 60 | 0;
        const lit = hash(i, 91) < 0.4;
        c.fillStyle = lit ? css(line, 0.35 + 0.6 * beat) : css(lighten(gr, 0.3), 0.6);
        c.fillRect(x + 10, yEdge - 20, 6, 6); c.fillRect(x + 22, yEdge - 20, 6, 6);
      }
      break;
    }
    case 'spire': {
      c.strokeStyle = css(darken(gr, 0.35), 0.8); c.lineWidth = 6;
      c.beginPath();
      for (let x = Math.floor(x0 / 40) * 40; x < x1 + 60; x += 40) { c.moveTo(x, yEdge - 4); c.lineTo(x - 40, yEdge - 44); }
      c.stroke();
      c.fillStyle = css(lighten(gr, 0.2));
      c.fillRect(x0, yEdge - 5, x1 - x0, 3);
      break;
    }
    default: {
      c.strokeStyle = css(lighten(gr, 0.18), 0.6); c.lineWidth = 1.5;
      c.beginPath();
      for (let x = Math.floor(x0 / 90) * 90; x < x1; x += 90) { c.moveTo(x, yEdge); c.lineTo(x, yEdge - 90); }
      c.moveTo(x0, yEdge - 90); c.lineTo(x1, yEdge - 90);
      c.stroke();
    }
  }
  c.restore();
}

// ------------------------------------------------------------------ block detail (world space, batched paths)
/** add theme detail for one full block (left,bottom,30x30) to the detail path */
export function blockDetail(theme: ThemeId, p: Path2D, l: number, b: number, w: number, h: number, seed: number) {
  if (w < 20 || h < 20) { p.rect(l + 3, b + 3, w - 6, h - 6); return; }
  switch (theme) {
    case 'meadow': {
      p.rect(l + 6, b + 6, w - 12, h - 12);
      p.moveTo(l + 11, b + 11); p.arc(l + 10, b + 11, 1, 0, Math.PI * 2);
      p.moveTo(l + w - 9, b + h - 10); p.arc(l + w - 10, b + h - 10, 1, 0, Math.PI * 2);
      break;
    }
    case 'circuit': {
      const k = Math.floor(hash(seed, 5) * 4);
      p.rect(l + 4, b + 4, w - 8, h - 8);
      if (k === 0) { p.moveTo(l + 4, b + h / 2); p.lineTo(l + w / 2, b + h / 2); p.lineTo(l + w / 2, b + h - 4); }
      else if (k === 1) { p.rect(l + 10, b + 10, w - 20, h - 20); }
      else if (k === 2) { p.moveTo(l + 4, b + 10); p.lineTo(l + w - 10, b + 10); p.lineTo(l + w - 10, b + h - 4); }
      else { p.moveTo(l + w / 2 + 3, b + h / 2); p.arc(l + w / 2, b + h / 2, 3, 0, Math.PI * 2); }
      break;
    }
    case 'spire': {
      p.moveTo(l + 4, b + 4); p.lineTo(l + w - 4, b + h - 4);
      p.moveTo(l + 4, b + h / 2); p.lineTo(l + w / 2, b + h - 4);
      p.moveTo(l + w / 2, b + 4); p.lineTo(l + w - 4, b + h / 2);
      break;
    }
    default:
      p.rect(l + 5, b + 5, w - 10, h - 10);
  }
}

/** accent colour for decoration per theme */
export function themeAccent(theme: ThemeId, line: RGB, bg: RGB): RGB {
  switch (theme) {
    case 'meadow': return mix(line, [255, 240, 160], 0.4);
    case 'circuit': return mix(line, [120, 255, 230], 0.5);
    case 'spire': return mix(line, [190, 160, 255], 0.5);
    default: return lighten(bg, 0.6);
  }
}
