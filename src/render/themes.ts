// Visual themes: each level gets its own background art (3 parallax layers), ground style, block style
// and decoration look. All procedural and original. Shapes vary per theme, not just colour.
import type { RGB } from '../levels/types';

export type ThemeId = 'pulse' | 'meadow' | 'circuit' | 'spire' | 'sunset' | 'deep' | 'neon';
export const THEME_IDS: ThemeId[] = ['pulse', 'meadow', 'circuit', 'spire', 'sunset', 'deep', 'neon'];
export const THEME_NAMES: Record<ThemeId, string> = { pulse: 'Pulse (classic)', meadow: 'Neon meadow', circuit: 'Circuit board', spire: 'Storm spires', sunset: 'Sunset dunes', deep: 'Deep water', neon: 'Neon grid' };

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
    case 'sunset': return sunsetBg(c, v, bg, beat, time);
    case 'deep': return deepBg(c, v, bg, beat, time);
    case 'neon': return neonBg(c, v, bg, beat, time);
    default: return pulseBg(c, v, bg, beat, time);
  }
}

function sky(c: CanvasRenderingContext2D, v: BgView, top: RGB, bottom: RGB) {
  const g = c.createLinearGradient(0, 0, 0, v.H);
  g.addColorStop(0, css(top)); g.addColorStop(1, css(bottom));
  c.fillStyle = g; c.fillRect(0, 0, v.W, v.H);
}

function pulseBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number) {
  sky(c, v, darken(bg, 0.35), mix(bg, [255, 255, 255], 0.05));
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
  sky(c, v, darken(bg, 0.3), mix(bg, [255, 180, 120], 0.18));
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
  sky(c, v, darken(bg, 0.55), darken(bg, 0.05));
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

function sunsetBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number) {
  sky(c, v, darken(bg, 0.5), mix(bg, [255, 150, 80], 0.4));
  // big striped sun
  const sx = v.W * 0.68 - layerOffset(v, 0.01) % (v.W * 2), sy = v.H * 0.52 + v.camY * 0.01 * v.scale, r = Math.min(v.W, v.H) * (0.22 + beat * 0.01);
  const g = c.createLinearGradient(0, sy - r, 0, sy + r);
  g.addColorStop(0, css(mix(bg, [255, 240, 160], 0.85))); g.addColorStop(1, css(mix(bg, [255, 90, 120], 0.7)));
  c.save(); c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.clip();
  c.fillStyle = g; c.fillRect(sx - r, sy - r, r * 2, r * 2);
  c.fillStyle = css(mix(bg, [255, 170, 90], 0.45));
  for (let i = 0; i < 6; i++) { const yy = sy + r * (0.1 + i * 0.16), hh = r * (0.02 + i * 0.018); c.fillRect(sx - r, yy, r * 2, hh); }
  c.restore();
  const gl = c.createRadialGradient(sx, sy, r * 0.8, sx, sy, r * 1.8); gl.addColorStop(0, css([255, 200, 140], 0.18 + beat * 0.08)); gl.addColorStop(1, css([255, 200, 140], 0));
  c.fillStyle = gl; c.fillRect(0, 0, v.W, v.H);
  // dunes
  [{ k: 0.07, base: 0.66, amp: 0.05, d: 0.25, f: 0.0016 }, { k: 0.15, base: 0.74, amp: 0.06, d: 0.42, f: 0.0026 }, { k: 0.3, base: 0.84, amp: 0.05, d: 0.6, f: 0.004 }].forEach((L, li) => {
    const o = layerOffset(v, L.k) / v.scale, yOff = v.camY * L.k * 0.5 * v.scale;
    c.beginPath(); c.moveTo(0, v.H);
    for (let x = 0; x <= v.W + 16; x += 16) {
      const wx = x / v.scale + o;
      const ph = wx * L.f + li * 3;
      c.lineTo(x, v.H * L.base + yOff - v.H * L.amp * (Math.abs(Math.sin(ph)) * 1.2 + Math.sin(ph * 2.3) * 0.3));
    }
    c.lineTo(v.W, v.H); c.closePath();
    c.fillStyle = css(darken(mix(bg, [120, 40, 90], 0.4), L.d)); c.fill();
    c.strokeStyle = css([255, 200, 150], 0.15 + beat * 0.1); c.lineWidth = 2; c.stroke();
  });
  // birds / embers
  const es = 90, eo = layerOffset(v, 0.35);
  for (let i = Math.floor(eo / es) - 1; i < Math.floor(eo / es) + v.W / es + 2; i++) {
    if (hash(i, 31) > 0.35) continue;
    const x = i * es - eo, y = v.H * (0.15 + hash(i, 32) * 0.4) + Math.sin(time * 2 + i) * 5;
    c.strokeStyle = css(darken(bg, 0.5), 0.45); c.lineWidth = 2;
    c.beginPath(); c.moveTo(x - 6, y); c.quadraticCurveTo(x - 3, y - 4 - Math.sin(time * 8 + i) * 2, x, y); c.quadraticCurveTo(x + 3, y - 4 - Math.sin(time * 8 + i) * 2, x + 6, y); c.stroke();
  }
}

function deepBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number) {
  sky(c, v, mix(bg, [120, 220, 255], 0.15), darken(bg, 0.6));
  // light rays from the surface
  c.save(); c.globalCompositeOperation = 'lighter';
  const rs = 220, ro = layerOffset(v, 0.05);
  for (let i = Math.floor(ro / rs) - 1; i < Math.floor(ro / rs) + v.W / rs + 2; i++) {
    const x = i * rs - ro + hash(i, 41) * rs, w = 30 + hash(i, 42) * 60, sway = Math.sin(time * 0.5 + i) * 30;
    const g = c.createLinearGradient(0, 0, 0, v.H * 0.8);
    g.addColorStop(0, css([200, 245, 255], 0.12 + beat * 0.05)); g.addColorStop(1, css([200, 245, 255], 0));
    c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w * 2 + sway, v.H * 0.8); c.lineTo(x + w * 0.4 + sway, v.H * 0.8); c.closePath(); c.fill();
  }
  c.restore();
  // swaying seaweed silhouettes (2 layers)
  for (const [k, span, d, hmax, li] of [[0.12, 60, 0.35, 0.32, 0], [0.26, 90, 0.55, 0.45, 1]] as const) {
    const o = layerOffset(v, k), yOff = v.camY * k * 0.5 * v.scale;
    c.strokeStyle = css(darken(bg, d)); c.lineWidth = li ? 9 : 6; c.lineCap = 'round';
    c.beginPath();
    for (let i = Math.floor(o / span) - 1; i < Math.floor(o / span) + v.W / span + 2; i++) {
      if (hash(i, 43 + li) > 0.6) continue;
      const x = i * span - o + hash(i, 44) * span, base = v.H + 10 + yOff * 0, h = v.H * (0.15 + hash(i, 45) * hmax);
      c.moveTo(x, base);
      for (let k2 = 1; k2 <= 6; k2++) c.lineTo(x + Math.sin(time * 1.4 + i + k2 * 0.7) * k2 * 3, base - h * k2 / 6);
    }
    c.stroke();
  }
  // bubbles
  const bs = 50, bo = layerOffset(v, 0.4);
  c.strokeStyle = css([220, 250, 255], 0.35); c.lineWidth = 1.5;
  for (let i = Math.floor(bo / bs) - 1; i < Math.floor(bo / bs) + v.W / bs + 2; i++) {
    if (hash(i, 46) > 0.4) continue;
    const sp = 30 + hash(i, 47) * 40, y = v.H - ((time * sp + hash(i, 48) * v.H) % (v.H * 1.1));
    const x = i * bs - bo + Math.sin(time * 2 + i) * 6, r = 2 + hash(i, 49) * 5 + beat * 1.5;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  }
}

function neonBg(c: CanvasRenderingContext2D, v: BgView, bg: RGB, beat: number, time: number) {
  sky(c, v, darken(bg, 0.7), mix(bg, [255, 60, 200], 0.25));
  // wireframe mountains
  const o = layerOffset(v, 0.06) / v.scale, hz = v.H * 0.62 + v.camY * 0.03 * v.scale;
  c.beginPath(); c.moveTo(0, hz);
  for (let x = 0; x <= v.W + 40; x += 40) {
    const wx = Math.floor((x / v.scale + o) / (40 / v.scale));
    c.lineTo(x - ((o * v.scale) % 40), hz - v.H * 0.25 * hash(wx, 51) * (0.4 + 0.6 * hash(wx, 52)));
  }
  c.lineTo(v.W + 40, hz); c.closePath();
  c.fillStyle = css(darken(bg, 0.6)); c.fill();
  c.strokeStyle = css(mix(bg, [255, 80, 220], 0.6), 0.5 + beat * 0.3); c.lineWidth = 2; c.stroke();
  // perspective grid floor
  c.save(); c.beginPath(); c.rect(0, hz, v.W, v.H - hz); c.clip();
  c.fillStyle = css(darken(bg, 0.75)); c.fillRect(0, hz, v.W, v.H - hz);
  c.strokeStyle = css(mix(bg, [80, 240, 255], 0.6), 0.35 + beat * 0.35); c.lineWidth = 1.5;
  c.beginPath();
  const vx = v.W / 2, scroll = (v.camX * 0.6 * v.scale) % 80;
  for (let i = -20; i <= 20; i++) { const x = vx + (i * 80 - scroll) * 4; c.moveTo(vx + (x - vx) * 0.05, hz); c.lineTo(x, v.H); }
  const ph = (time * 1.2) % 1;
  for (let j = 0; j < 9; j++) { const u = Math.pow((j + ph) / 9, 2.2), y = hz + (v.H - hz) * u; c.moveTo(0, y); c.lineTo(v.W, y); }
  c.stroke(); c.restore();
  // stars
  for (let i = 0; i < 40; i++) {
    const x = (hash(i, 53) * v.W * 1.5 - layerOffset(v, 0.01)) % v.W, y = hash(i, 54) * hz * 0.8;
    c.fillStyle = `rgba(255,255,255,${0.2 + 0.4 * Math.abs(Math.sin(time + i))})`; c.fillRect((x + v.W) % v.W, y, 2, 2);
  }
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
    case 'sunset': {
      c.fillStyle = css(lighten(gr, 0.1));
      c.beginPath();
      for (let x = Math.floor(x0 / 60) * 60; x < x1; x += 60) { c.moveTo(x, yEdge); c.quadraticCurveTo(x + 30, yEdge - 10, x + 60, yEdge); }
      c.fill();
      c.strokeStyle = css(lighten(gr, 0.25), 0.5); c.lineWidth = 2; c.beginPath();
      for (let x = Math.floor(x0 / 45) * 45; x < x1; x += 45) { c.moveTo(x, yEdge - 22); c.quadraticCurveTo(x + 12, yEdge - 18, x + 24, yEdge - 22); }
      c.stroke();
      break;
    }
    case 'deep': {
      c.fillStyle = css(lighten(gr, 0.12));
      for (let x = Math.floor(x0 / 30) * 30; x < x1; x += 30) {
        const i = x / 30 | 0;
        if (hash(i, 95) < 0.5) { c.beginPath(); c.arc(x + 15, yEdge - 6, 4 + hash(i, 96) * 5, 0, Math.PI * 2); c.fill(); }
      }
      c.strokeStyle = css(line, 0.25 + beat * 0.3); c.lineWidth = 2; c.beginPath();
      for (let x = Math.floor(x0 / 40) * 40; x < x1; x += 40) { c.moveTo(x, yEdge - 30); c.quadraticCurveTo(x + 10, yEdge - 26, x + 20, yEdge - 30); c.quadraticCurveTo(x + 30, yEdge - 34, x + 40, yEdge - 30); }
      c.stroke();
      break;
    }
    case 'neon': {
      c.strokeStyle = css(line, 0.3 + beat * 0.4); c.lineWidth = 1.5; c.beginPath();
      for (let x = Math.floor(x0 / 30) * 30; x < x1; x += 30) { c.moveTo(x, yEdge); c.lineTo(x - 30, yEdge - 60); }
      for (let y = yEdge - 15; y > yEdge - 70; y -= 15) { c.moveTo(x0, y); c.lineTo(x1, y); }
      c.stroke();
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
    case 'sunset': {
      p.moveTo(l + 4, b + h - 8); p.lineTo(l + w - 4, b + h - 8);
      p.moveTo(l + 4, b + h / 2 - 2); p.lineTo(l + w - 4, b + h / 2 - 2);
      p.moveTo(l + w / 2, b + 4); p.lineTo(l + w / 2, b + h / 2 - 2);
      break;
    }
    case 'deep': {
      p.moveTo(l + w / 2 + 7, b + h / 2); p.arc(l + w / 2, b + h / 2, 7, 0, Math.PI * 2);
      p.moveTo(l + 8, b + 7); p.arc(l + 6, b + 7, 2, 0, Math.PI * 2);
      break;
    }
    case 'neon': {
      p.rect(l + 4, b + 4, w - 8, h - 8);
      p.moveTo(l + 4, b + 4); p.lineTo(l + w - 4, b + h - 4);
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
    case 'sunset': return mix(line, [255, 190, 120], 0.5);
    case 'deep': return mix(line, [140, 240, 255], 0.5);
    case 'neon': return mix(line, [255, 90, 230], 0.5);
    default: return lighten(bg, 0.6);
  }
}

// ------------------------------------------------------------------ per-theme style (from studying real reference screenshots:
// solid textured blocks with thick coloured glowing outlines, tinted spikes, liquid grounds, props in the mid-ground)
export interface ThemeStyle { texture: 'grid' | 'brick' | 'stone' | 'tile' | 'panel'; spike: 'classic' | 'tint'; ground: 'solid' | 'lava' | 'water'; props: string[]; edge?: RGB; spikeCol?: RGB }
export const STYLES: Record<ThemeId, ThemeStyle> = {
  pulse: { texture: 'grid', spike: 'classic', ground: 'solid', props: ['lamp', 'torch'] },
  meadow: { texture: 'tile', spike: 'tint', ground: 'solid', props: ['bush', 'flower', 'lamp', 'bush'], edge: [150, 255, 70], spikeCol: [255, 235, 90] },
  circuit: { texture: 'panel', spike: 'tint', ground: 'solid', props: ['server', 'sign'], edge: [60, 240, 255], spikeCol: [255, 90, 200] },
  spire: { texture: 'brick', spike: 'tint', ground: 'solid', props: ['torch', 'banner'], edge: [190, 110, 255], spikeCol: [255, 200, 80] },
  sunset: { texture: 'stone', spike: 'tint', ground: 'lava', props: ['torch', 'lantern'], edge: [255, 170, 60], spikeCol: [255, 90, 60] },
  deep: { texture: 'stone', spike: 'tint', ground: 'water', props: ['coral', 'kelp', 'coral'], edge: [70, 230, 255], spikeCol: [120, 255, 200] },
  neon: { texture: 'grid', spike: 'tint', ground: 'solid', props: ['sign', 'lamp'], edge: [255, 70, 210], spikeCol: [80, 240, 255] }
};

/** texture lines for one block cell (world units, y up); `edges` bitmask 1 top 2 right 4 bottom 8 left = exposed */
export function blockTexture(tex: ThemeStyle['texture'], p: Path2D, l: number, b: number, w: number, h: number, seed: number) {
  if (w < 20 || h < 20) { p.moveTo(l + 3, b + h / 2); p.lineTo(l + w - 3, b + h / 2); return; }
  switch (tex) {
    case 'brick': {
      const odd = (Math.round(b / 30) & 1) === 1;
      p.moveTo(l, b + 10); p.lineTo(l + w, b + 10); p.moveTo(l, b + 20); p.lineTo(l + w, b + 20);
      const o = odd ? 15 : 0;
      for (let row = 0; row < 3; row++) { const xx = l + ((o + row * 15) % 30); p.moveTo(xx, b + row * 10); p.lineTo(xx, b + row * 10 + 10); }
      break;
    }
    case 'stone': {
      const k = Math.floor(hash(seed, 5) * 3);
      if (k === 0) { p.moveTo(l + 4, b + 18); p.lineTo(l + 12, b + 14); p.lineTo(l + 18, b + 20); p.lineTo(l + 26, b + 16); }
      else if (k === 1) { p.moveTo(l + 8, b + 4); p.lineTo(l + 12, b + 13); p.lineTo(l + 9, b + 22); p.moveTo(l + 12, b + 13); p.lineTo(l + 22, b + 11); }
      else { p.moveTo(l + 20, b + 26); p.lineTo(l + 17, b + 17); p.lineTo(l + 24, b + 9); }
      p.moveTo(l + 6 + 2, b + 6); p.arc(l + 6, b + 6, 2, 0, Math.PI * 2);
      break;
    }
    case 'tile': {
      const r = 5; const x0 = l + 5, y0 = b + 5, x1 = l + w - 5, y1 = b + h - 5;
      p.moveTo(x0 + r, y0); p.arcTo(x1, y0, x1, y1, r); p.arcTo(x1, y1, x0, y1, r); p.arcTo(x0, y1, x0, y0, r); p.arcTo(x0, y0, x1, y0, r); p.closePath();
      break;
    }
    case 'panel': {
      p.rect(l + 4, b + 4, w - 8, h - 8);
      for (const [dx, dy] of [[7, 7], [w - 7, 7], [7, h - 7], [w - 7, h - 7]]) { p.moveTo(l + dx + 1.5, b + dy); p.arc(l + dx, b + dy, 1.5, 0, Math.PI * 2); }
      if (hash(seed, 6) < 0.5) { p.moveTo(l + 4, b + h / 2); p.lineTo(l + w - 4, b + h / 2); }
      break;
    }
    default: // classic grid: inner square
      p.rect(l + 6, b + 6, w - 12, h - 12);
  }
}

/** glowing liquid floor (lava / water). Physics floor stays at yEdge; the surface just ripples around it. */
export function drawLiquid(kind: 'lava' | 'water', c: CanvasRenderingContext2D, x0: number, x1: number, yEdge: number, far: number, gr: RGB, beat: number, time: number) {
  const hot: RGB = kind === 'lava' ? [255, 150, 40] : [90, 220, 255];
  const surf = (x: number) => yEdge - 1 + Math.sin(x * 0.045 + time * (kind === 'lava' ? 2.2 : 1.4)) * 2.2 + Math.sin(x * 0.11 - time * 2.7) * 1.2;
  // body
  const g = c.createLinearGradient(0, yEdge, 0, far);
  g.addColorStop(0, css(mix(gr, hot, kind === 'lava' ? 0.55 : 0.35)));
  g.addColorStop(0.35, css(mix(gr, hot, 0.15)));
  g.addColorStop(1, css(darken(gr, 0.5)));
  c.beginPath(); c.moveTo(x0, far);
  for (let x = x0; x <= x1 + 12; x += 12) c.lineTo(x, surf(x));
  c.lineTo(x1 + 12, far); c.closePath();
  c.fillStyle = g; c.fill();
  // glow above the surface (additive)
  c.save(); c.globalCompositeOperation = 'lighter';
  const gl = c.createLinearGradient(0, yEdge, 0, yEdge + 45);
  gl.addColorStop(0, css(hot, 0.35 + beat * 0.2)); gl.addColorStop(1, css(hot, 0));
  c.fillStyle = gl; c.fillRect(x0, yEdge, x1 - x0, 45);
  c.beginPath(); for (let x = x0; x <= x1 + 12; x += 12) x === x0 ? c.moveTo(x, surf(x)) : c.lineTo(x, surf(x));
  c.strokeStyle = css(lighten(hot, 0.5), 0.9); c.lineWidth = 2.5; c.stroke();
  // bubbles / sparkles in the body
  for (let x = Math.floor(x0 / 40) * 40; x < x1; x += 40) {
    const i = x / 40 | 0;
    if (hash(i, 77) > 0.45) continue;
    const ph = (time * (0.4 + hash(i, 78) * 0.5) + hash(i, 79)) % 1;
    const y = yEdge - 30 + ph * 28, r = 1.5 + hash(i, 80) * 3;
    c.beginPath(); c.arc(x + hash(i, 81) * 30, y, r, 0, Math.PI * 2);
    c.fillStyle = css(lighten(hot, 0.4), 0.35 * (1 - Math.abs(ph - 0.5) * 2)); c.fill();
  }
  c.restore();
}

/** mid-ground props (never collide, never spike-shaped). Drawn with y up; (x, y) is the cell centre it sits in. */
export function drawProp(kind: string, c: CanvasRenderingContext2D, x: number, y: number, acc: RGB, bg: RGB, beat: number, time: number, seed: number, glow: (x: number, y: number, r: number, col: string, a: number) => void) {
  const base = y - 15, dark = css(darken(bg, 0.55)), mid = css(darken(mix(bg, acc, 0.25), 0.35));
  const accHex = '#' + acc.map(n => Math.round(Math.min(255, n)).toString(16).padStart(2, '0')).join('');
  c.save(); c.translate(x, base); c.scale(1.5, 1.5);
  switch (kind) {
    case 'torch': case 'lamp': {
      const hgt = kind === 'torch' ? 26 : 44;
      c.fillStyle = dark; c.fillRect(-2, 0, 4, hgt);
      if (kind === 'torch') {
        c.fillStyle = mid; c.beginPath(); c.moveTo(-6, hgt); c.lineTo(6, hgt); c.lineTo(3, hgt - 5); c.lineTo(-3, hgt - 5); c.closePath(); c.fill();
        const f = 1 + Math.sin(time * 17 + seed) * 0.12 + beat * 0.15;
        glow(x, base + hgt + 8, 34 * f, '#ffa23c', 0.5);
        c.fillStyle = '#ff7a1c'; c.beginPath(); c.moveTo(-5, hgt); c.quadraticCurveTo(-6, hgt + 9 * f, 0, hgt + 15 * f); c.quadraticCurveTo(6, hgt + 9 * f, 5, hgt); c.closePath(); c.fill();
        c.fillStyle = '#ffe27a'; c.beginPath(); c.moveTo(-2.5, hgt); c.quadraticCurveTo(-3, hgt + 5 * f, 0, hgt + 9 * f); c.quadraticCurveTo(3, hgt + 5 * f, 2.5, hgt); c.closePath(); c.fill();
      } else {
        c.fillStyle = mid; c.fillRect(-7, hgt - 2, 14, 4);
        glow(x, base + hgt + 5, 30 + beat * 6, accHex, 0.55);
        c.fillStyle = css(lighten(acc, 0.5)); c.beginPath(); c.arc(0, hgt + 5, 4.5, 0, Math.PI * 2); c.fill();
      }
      break;
    }
    case 'lantern': {
      c.strokeStyle = dark; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 34); c.moveTo(-8, 34); c.quadraticCurveTo(0, 40, 8, 34); c.stroke();
      const sw = Math.sin(time * 1.6 + seed) * 2;
      glow(x + sw, base + 24, 30, '#ffc23c', 0.5);
      c.fillStyle = mid; c.fillRect(-6 + sw, 16, 12, 14);
      c.fillStyle = '#ffd27a'; c.fillRect(-4 + sw, 18, 8, 10);
      break;
    }
    case 'bush': {
      c.fillStyle = mid;
      for (const [dx, dy, r] of [[-9, 6, 8], [0, 10, 10], [9, 6, 8]]) { c.beginPath(); c.arc(dx, dy, r, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = css(lighten(mix(bg, acc, 0.5), 0.15), 0.5);
      c.beginPath(); c.arc(-2, 14, 4, 0, Math.PI * 2); c.fill();
      break;
    }
    case 'flower': {
      c.strokeStyle = mid; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(3, 8, 0, 16); c.stroke();
      c.fillStyle = css(lighten(acc, 0.3), 0.85);
      for (let k = 0; k < 5; k++) { const a = k * 1.256 + time * 0.5; c.beginPath(); c.arc(Math.cos(a) * 3.5, 16 + Math.sin(a) * 3.5, 2.6 + beat, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(0, 16, 2, 0, Math.PI * 2); c.fill();
      break;
    }
    case 'server': {
      c.fillStyle = mid; c.fillRect(-10, 0, 20, 34);
      c.strokeStyle = css(lighten(mix(bg, acc, 0.3), 0.1), 0.6); c.lineWidth = 1; c.strokeRect(-10, 0, 20, 34);
      for (let r = 0; r < 4; r++) {
        const on = hash(seed + r, Math.floor(time * 4 + r)) < 0.6;
        c.fillStyle = on ? css(acc, 0.6 + beat * 0.4) : dark; c.fillRect(-7, 4 + r * 8, 3, 3);
        c.fillStyle = dark; c.fillRect(-2, 5 + r * 8, 9, 1.5);
      }
      break;
    }
    case 'sign': {
      const on = 0.6 + 0.4 * Math.abs(Math.sin(time * 3 + seed)) + beat * 0.2;
      c.fillStyle = dark; c.fillRect(-1.5, 0, 3, 30);
      glow(x, base + 38, 30, accHex, 0.3 * on);
      c.strokeStyle = css(lighten(acc, 0.3), Math.min(1, on)); c.lineWidth = 2;
      c.strokeRect(-12, 30, 24, 14); c.beginPath(); c.moveTo(-8, 37); c.lineTo(8, 37); c.stroke();
      break;
    }
    case 'banner': {
      c.fillStyle = dark; c.fillRect(-1.5, 0, 3, 46);
      const wv = Math.sin(time * 3 + seed) * 2;
      c.fillStyle = css(mix(acc, bg, 0.45), 0.85);
      c.beginPath(); c.moveTo(1.5, 44); c.lineTo(18 + wv, 42); c.lineTo(16 + wv, 30); c.lineTo(1.5, 28); c.closePath(); c.fill();
      break;
    }
    case 'coral': {
      c.strokeStyle = css(mix(acc, [255, 120, 160], 0.5), 0.7); c.lineWidth = 3.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 14); c.lineTo(-6, 22); c.moveTo(0, 14); c.lineTo(5, 24); c.moveTo(0, 8); c.lineTo(7, 13); c.stroke();
      c.fillStyle = css([255, 200, 220], 0.6); for (const [dx, dy] of [[-6, 22], [5, 24], [7, 13]]) { c.beginPath(); c.arc(dx, dy, 2.2, 0, Math.PI * 2); c.fill(); }
      break;
    }
    case 'kelp': {
      c.strokeStyle = css(darken(mix(bg, [60, 200, 120], 0.5), 0.3), 0.8); c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0);
      for (let k = 1; k <= 6; k++) c.lineTo(Math.sin(time * 1.6 + seed + k * 0.8) * k * 0.9, k * 8);
      c.stroke();
      break;
    }
  }
  c.restore();
}
