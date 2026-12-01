// Level-design DSL. Places obstacles on musical beats using the exact physics of the engine,
// then the result is exported to JSON (scripts/build-levels.ts). Beats -> x positions account for speed portals.
import { SPEEDS, YSTART, CUBEG, GFLY, DTS, TPS } from '../engine/constants';
import type { LObj, LevelData, RGB, SongSpec, Channel } from './types';

const snap30 = (x: number) => Math.round(x / 30) * 30;

/** Simulate a vertical arc with the engine's integration (first step has no gravity). */
export function arc(v0: number, g: number, opts: { holdSteps?: number; max?: number } = {}) {
  let vy = v0, y = 0; const ys: number[] = [];
  const max = opts.max ?? 2000;
  for (let i = 0; i < max; i++) {
    if (i > 0 && !(opts.holdSteps && i < opts.holdSteps)) vy -= g * DTS;
    if (vy < -15) vy = -15;
    y += vy * DTS; ys.push(y);
    if (i > 2 && y <= 0) break;
  }
  return ys; // ys[i] = height above start after step i+1; last entry <= 0 (landed)
}

export class Builder {
  objs: LObj[] = [];
  segs: { b: number; x: number; s: number }[];
  H = 0; hx = 0;               // terrain height (cells) and where it started
  mode = 'cube'; mini = false; dual = false;
  constructor(public bpm: number, startSpeed = 1) { this.segs = [{ b: 0, x: 0, s: startSpeed }]; }

  seg(b: number) { let g = this.segs[0]; for (const s of this.segs) if (s.b <= b) g = s; return g; }
  X(b: number) { const g = this.seg(b); return g.x + (b - g.b) * SPEEDS[g.s] * 60 / this.bpm; }
  S(b: number) { return this.seg(b).s; }
  dxStep(b: number) { return SPEEDS[this.S(b)] / TPS; }
  stepsPerBeat() { return TPS * 60 / this.bpm; }

  add(t: string, x: number, y: number, o?: Partial<LObj>): LObj {
    const ob: LObj = { t, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...(o || {}) };
    this.objs.push(ob); return ob;
  }
  walls = new Set<number>();
  /** block column around a portal so the only way past is through a 3-block opening centred on y */
  wall(x: number, y: number) {
    const cx = Math.floor(x / 30) * 30 + 15;
    if (this.walls.has(cx)) return;
    this.walls.add(cx);
    for (let r = 0; r < 11; r++) {
      const b0 = r * 30, b1 = b0 + 30;
      if (b1 <= y - 45 || b0 >= y + 45) this.add('b', cx, r * 30 + 15);
    }
  }
  /** snap a portal centre so its 90-unit opening lines up with the block grid */
  static py(y: number) { return Math.max(45, 15 + Math.round((y - 15) / 30) * 30); }
  /** mode/other portal so that it activates exactly on beat b (walled in, unavoidable) */
  portal(b: number, t: string, y = 45) {
    y = Builder.py(y);
    const x = this.X(b) + 32;
    this.wall(x, y);
    return this.add(t, x, y);
  }
  speed(b: number, s: number, y = 45) {
    y = Builder.py(y);
    const x = this.X(b);
    this.segs.push({ b, x, s });
    this.segs.sort((a, c) => a.b - c.b);
    this.wall(x + 33, y);
    this.add('spd' + s, x + 33, y);
  }
  color(b: number, ch: Channel, c: RGB, dur = 0.6) { this.add('tr_color', this.X(b), 330, { ch, c, dur }); }
  pulse(b: number, ch: Channel, c: RGB, dur = 0.25) { this.add('tr_pulse', this.X(b), 360, { ch, c, dur, hold: 0.05 }); }

  // ---------------- terrain (cube / robot) ----------------
  setH(x: number, h: number) {
    x = snap30(x);
    if (this.H > 0) for (let cx = this.hx; cx < x; cx += 30) for (let r = 0; r < this.H; r++) this.add('b', cx + 15, r * 30 + 15);
    this.H = h; this.hx = x;
  }
  get gy() { return this.H * 30; }

  /** cube jump distance (units) and per-step heights at beat b */
  cubeArc(b: number) {
    const s = this.S(b), sm = this.mini ? 0.8 : 1;
    return arc(YSTART[s] * sm, CUBEG[s]);
  }
  jumpDist(b: number) { return this.cubeArc(b).length * this.dxStep(b); }

  /** n spikes cleared by a jump on beat b */
  spikes(b: number, n = 1, small = false) {
    const c = this.X(b) + this.jumpDist(b) / 2;
    const hh = this.mini ? 9 : 15;
    void hh;
    for (let i = 0; i < n; i++) {
      const x = c + (i - (n - 1) / 2) * 30;
      this.add(small ? 'ks' : 'k', x, this.gy + 15);
      if (this.dual) this.add(small ? 'ks' : 'k', x, 270 - 15, { r: 2 });
    }
  }
  saw(b: number) {
    const c = this.X(b) + this.jumpDist(b) / 2;
    this.add('saw2', c, this.gy - 2);
  }
  up(b: number, n = 1) { this.setH(this.X(b) + this.jumpDist(b) * 0.5, this.H + n); }
  down(b: number) { this.setH(this.X(b), Math.max(0, this.H - 1)); }
  downAll(b: number) { this.setH(this.X(b), 0); }

  /** jump on beat b, hit an orb half a beat later over a spike pit */
  orb(b: number, t = 'oy', at = 0.5) {
    const s = this.S(b), sm = this.mini ? 0.8 : 1, ys = YSTART[s] * sm, g = CUBEG[s];
    const a1 = arc(ys, g);
    const n = Math.min(Math.round(at * this.stepsPerBeat()), a1.length - 10);
    const yOrb = a1[n - 1];
    const fac = t === 'op' ? 0.72 : t === 'or' ? 1.38 : 1.0;
    // continue from the orb with the new velocity
    const a2 = arc(ys * fac, g);
    const startH = yOrb;
    let m = 0; while (m < a2.length && startH + a2[m] > 0) m++;
    const dx = this.dxStep(b), x0 = this.X(b);
    const orbX = x0 + n * dx, landX = orbX + m * dx;
    this.add(t, orbX, this.gy + 15 + yOrb);
    for (let x = x0 + 50; x <= landX - 50; x += 30) this.add('k', x, this.gy + 15);
  }
  /** pad touched on beat b, spike pit under the arc */
  pad(b: number, t = 'py') {
    const s = this.S(b), fac = t === 'pp' ? 0.65 : t === 'pr' ? 1.25 : 1;
    const a = arc(16 * fac * (this.mini ? 0.8 : 1), CUBEG[s]);
    const dx = this.dxStep(b), px = this.X(b) + 15;
    const landX = px + a.length * dx;
    this.add(t, px, this.gy + 15);
    for (let x = px + 50; x <= landX - 55; x += 30) this.add('k', x, this.gy + 15);
  }
  /** yellow pad launches into a saw; a black orb on the way slams you under it */
  blackOrb(b: number) {
    const s = this.S(b);
    const a = arc(16, CUBEG[s]);
    const dx = this.dxStep(b), px = this.X(b) + 15;
    this.add('py', px, this.gy + 15);
    const n1 = 40, n2 = 110;
    this.add('ok', px + n1 * dx, this.gy + 15 + a[n1]);
    const sy = Math.max(this.gy + 15 + a[n2], this.gy + 90);
    this.add('saw1', px + n2 * dx, sy);
    this.add('saw1', px + n2 * dx + 60, sy + 20);
  }
  /** jump, then hold on a dash orb at the apex across a long spike pit */
  dash(b: number, len = 210) {
    const a = this.cubeArc(b), dx = this.dxStep(b), x0 = this.X(b);
    let n = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[n]) n = i;
    const orbX = x0 + n * dx, orbY = this.gy + 15 + a[n];
    this.add('odg', orbX, orbY, { a: 0 });
    for (let x = x0 + 50; x <= orbX + len; x += 30) this.add('k', x, this.gy + 15);
    this.add('saw2', orbX + len + 230, orbY);
  }
  /** floating slab platform reached by a jump on beat b, small spikes underneath */
  slabPlatform(b: number, cells = 4) {
    const L = snap30(this.X(b) + this.jumpDist(b) * 0.55);
    for (let i = 0; i < cells; i++) {
      this.add('sl', L + i * 30 + 15, this.gy + 45);
      if (i > 0 && i < cells) this.add('ks', L + i * 30 + 15, this.gy + 15);
    }
  }

  // ---------------- robot ----------------
  robotArc(b: number, holdSteps: number) {
    const s = this.S(b);
    return arc(YSTART[s] * 0.5, CUBEG[s] * 0.9, { holdSteps: Math.min(holdSteps, 67) });
  }
  robotSpikes(b: number, n: number, hold: number) {
    const d = this.robotArc(b, hold).length * this.dxStep(b);
    const c = this.X(b) + d / 2;
    for (let i = 0; i < n; i++) this.add('k', c + (i - (n - 1) / 2) * 30, this.gy + 15);
  }
  robotUp(b: number, n = 2) { this.setH(this.X(b) + this.robotArc(b, 67).length * this.dxStep(b) * 0.45, this.H + n); }

  // ---------------- corridors: ship / ufo / swing ----------------
  /** a pillar pair: floor spike tip on row lo, ceiling spike tip on row hi (rows from floor, 10 rows) */
  gate(b: number, lo: number, hi: number, rows = 10) {
    const x = snap30(this.X(b)) + 15;
    for (let r = 0; r < lo; r++) this.add('b', x, r * 30 + 15);
    if (lo >= 0) this.add('k', x, lo * 30 + 15);
    for (let r = hi + 1; r < rows; r++) this.add('b', x, r * 30 + 15);
    if (hi < rows) this.add('k', x, hi * 30 + 15, { r: 2 });
  }

  /**
   * winding tunnel for ship / UFO / swing: `centers` = gap centre row per beat (rows of 30 from the floor),
   * the gap is `height` rows tall; the centre moves at most one row every two columns so it can be flown.
   * `teeth`: spikes on flat floor/ceiling stretches every n columns (0 = none).
   */
  tunnel(b0: number, every: number, centers: number[], height = 4, teeth = 0, rows = 10) {
    const xs = snap30(this.X(b0)), xe = snap30(this.X(b0 + every * centers.length));
    let cur = centers[0], col = 0, lastMove = -9;
    for (let cx = xs; cx < xe; cx += 30, col++) {
      const bi = Math.min(centers.length - 1, Math.floor((cx - xs) / (xe - xs) * centers.length));
      const want = centers[bi];
      if (want !== cur && col - lastMove >= 2) { cur += Math.sign(want - cur); lastMove = col; }
      const lo = Math.round(cur - height / 2), hi = lo + height;   // free rows: lo .. hi-1
      for (let r = 0; r < lo; r++) this.add('b', cx + 15, r * 30 + 15);
      for (let r = hi; r < rows; r++) this.add('b', cx + 15, r * 30 + 15);
      const flat = col - lastMove >= 3;
      if (teeth && flat && col % teeth === 0) {
        if (col % (teeth * 2) === 0) { if (lo >= 0) this.add('ks', cx + 15, lo * 30 + 15); }
        else if (hi < rows) this.add('ks', cx + 15, (hi - 1) * 30 + 15, { r: 2 });
      }
    }
    return cur;
  }
  /** floating saw at beat b, height y (units) */
  sawAt(b: number, y: number, t = 'saw2') { this.add(t, this.X(b), y); }

  // ---------------- structures: platform hops, overhangs, orbiting saws ----------------
  /**
   * n block platforms (one cell high) separated by spike pits. Jump on beat b onto the first, then on every
   * `step` beats to the next; after the last one you drop back to the floor.
   */
  islands(b: number, n: number, step: number) {
    if (this.H !== 0) throw new Error('islands need flat ground');
    const J = this.jumpDist(b);
    const starts: number[] = [], ends: number[] = [];
    for (let i = 0; i < n; i++) {
      starts.push(snap30(this.X(b + i * step) + J * 0.5));
      ends.push(snap30(this.X(b + (i + 1) * step)) + (i === n - 1 ? 30 : 0));
    }
    for (let i = 0; i < n; i++) {
      for (let x = starts[i]; x < ends[i]; x += 30) this.add('b', x + 15, 15);
      // pit between this platform's take-off and the next platform
      const pitA = i === 0 ? snap30(this.X(b) + 45) : ends[i - 1] + 15;
      const pitB = starts[i];
      for (let x = pitA; x < pitB - 10; x += 30) this.add('k', x + 15, 15);
    }
  }
  /** ceiling of blocks (rows 4-5) above the floor with small hanging spikes - looks dangerous, leaves a full jump of room */
  overhang(b0: number, b1: number) {
    const x0 = snap30(this.X(b0)), x1 = snap30(this.X(b1));
    for (let x = x0; x < x1; x += 30) {
      this.add('b', x + 15, 4 * 30 + 15); this.add('b', x + 15, 5 * 30 + 15);
      if (((x / 30) | 0) % 2 === 0) this.add('ks', x + 15, 3 * 30 + 15, { r: 2 });
    }
    this.add('d_chain', x0 + 15, 6 * 30 + 25); this.add('d_chain', x1 - 15, 6 * 30 + 25);
  }
  /** a saw orbiting a pivot high above the floor (rotate trigger; purely a visual threat, out of jump reach) */
  orbitSaw(b: number, beats = 16) {
    const g = this.grp++;
    const px = this.X(b + beats / 2), py = 210;
    this.add('saw3', px + 48, py, { g: [g] });
    this.add('d_ring', px, py);
    this.add('tr_rotate', this.X(b) - 300, 420, { tg: g, deg: 360 * Math.max(1, Math.round(beats / 4)), dur: beats * 60 / this.bpm + 2, rx: px, ry: py });
  }
  /** camera shake + a short zoom pulse on a drop */
  dropFx(b: number, zoom = 1.07) {
    this.add('tr_shake', this.X(b), 440, { str: 3.5, dur: 0.35 });
    if (zoom !== 1) {
      this.add('tr_zoom', this.X(b), 460, { zoom, dur: 0.15, ease: 'out' });
      this.add('tr_zoom', this.X(b + 1), 460, { zoom: 1, dur: 0.6, ease: 'inout' });
    }
  }
  /** blocks of a platform that appear on the beat (toggle trigger fired by a delayed spawn) */
  reveal(b: number, x0: number, cells: number, row: number) {
    const g = this.grp++, gs = this.grp++;
    for (let i = 0; i < cells; i++) this.add('bgb', x0 + i * 30 + 15, row * 30 + 15, { g: [g] });
    this.add('tr_toggle', x0 - 1200, 480, { tg: g, on: false });
    this.add('tr_toggle', x0 + 99999, 480, { tg: g, on: true, sp: true, g: [gs] });
    this.add('tr_spawn', this.X(b), 480, { tg: gs, delay: 0 });
  }
  /** teleport portal at beat b (inside a corridor) sending the player to height ty */
  teleport(b: number, y: number, ty: number) {
    y = Builder.py(y); ty = Builder.py(ty);
    const x = this.X(b) + 32;
    this.wall(x - 60, y);                      // funnel two columns early so the exit column stays clear
    this.add('tp_in', x, y, { ty });
    this.add('tp_out', x + 40, ty);
  }

  // ---------------- coins (3 per level, each proven collectible by the bot) ----------------
  /** forced jump over a spike; an optional yellow orb at the apex leads up to a coin, landing zone kept clear */
  coinOrb(b: number) {
    const a1 = this.cubeArc(b), dx = this.dxStep(b), x0 = this.X(b);
    let n = 0; for (let i = 1; i < a1.length; i++) if (a1[i] > a1[n]) n = i;
    const orbX = x0 + n * dx, orbY = this.gy + 15 + a1[n];
    this.add('k', x0 + this.jumpDist(b) / 2, this.gy + 15);
    this.add('oy', orbX, orbY);
    const sm = this.mini ? 0.8 : 1, s = this.S(b);
    const a2 = arc(YSTART[s] * sm, CUBEG[s]);
    let m = 0; for (let i = 1; i < a2.length; i++) if (a2[i] > a2[m]) m = i;
    this.add('coin', orbX + m * dx, orbY + a2[m]);
  }
  /** coin tucked inside a corridor gate, right above its floor spike */
  coinGate(b: number, lo: number) { this.add('coin', snap30(this.X(b)) + 15, (lo + 1) * 30 + 15); }
  /** coin on the surface just after a flip beat: you must flip late to grab it */
  coinLate(b: number, onFloor: boolean, ceil = 240) { this.add('coin', this.X(b) + 22, onFloor ? 15 : ceil - 15); }
  coin(x: number, y: number) { this.add('coin', x, y); }

  // ---------------- animated decoration ----------------
  private grp = 100;
  /** hanging background structures that drop in from above on beat b (move trigger, ease out) */
  dropIn(b: number, beats = 8, y = 225) {
    const g = this.grp++;
    const x0 = snap30(this.X(b)), x1 = this.X(b + beats);
    for (let x = x0 + 60; x < x1; x += 120 + Math.floor(this.rnd(x, 9) * 3) * 30) {
      const w = 1 + Math.floor(this.rnd(x, 10) * 3);
      for (let k = 0; k < w; k++) this.add('bgb', x + k * 30 + 15, y + 180, { g: [g] });
      this.add('d_chain', x + 15, y + 180 - 35, { g: [g] });
      this.add('d_dia', x + w * 15, y + 180 - 60, { g: [g] });
    }
    this.add('tr_move', this.X(b) - 60, 400, { tg: g, dx: 0, dy: -180, dur: 0.6, ease: 'out' });
  }
  /** floating shapes that fade in on beat b (alpha trigger) */
  fadeIn(b: number, beats = 8) {
    const g = this.grp++;
    for (let i = 0; i < beats; i++) this.add(['d_ring', 'd_star', 'deco'][i % 3], this.X(b + i + 0.5), 180 + (i % 3) * 30, { g: [g] });
    this.add('tr_alpha', this.X(b) - 400, 420, { tg: g, op: 0, dur: 0.01 });
    this.add('tr_alpha', this.X(b), 420, { tg: g, op: 1, dur: 0.8 });
  }

  // ---------------- wave ----------------
  /** zig-zag tunnel. dirs: string of U/D per segment of segBeats */
  wave(b0: number, b1: number, dirs: string, opts: { segBeats?: number; clr?: number; y0?: number; lo?: number; hi?: number } = {}) {
    const segB = opts.segBeats ?? 0.5, clr = opts.clr ?? 36, slope = this.mini ? 2 : 1;
    const lo = opts.lo ?? 60, hi = opts.hi ?? 240;
    const pts: [number, number][] = [];
    let y = opts.y0 ?? 150, i = 0;
    pts.push([this.X(b0), y]);
    for (let b = b0; b < b1 - 1e-6; b += segB, i++) {
      const xa = this.X(b), xb = this.X(Math.min(b1, b + segB));
      let d = dirs[i % dirs.length] === 'U' ? 1 : -1;
      const ny = y + d * slope * (xb - xa);
      if (ny > hi || ny < lo) d = -d;
      y = y + d * slope * (xb - xa);
      pts.push([xb, y]);
    }
    const pathAt = (x: number) => {
      for (let k = 1; k < pts.length; k++) if (x <= pts[k][0]) {
        const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
        return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
      }
      return pts[pts.length - 1][1];
    };
    const xs = snap30(this.X(b0)), xe = snap30(this.X(b1));
    for (let cx = xs; cx < xe; cx += 30) {
      let mn = Infinity, mx = -Infinity;
      const samples = [cx - 6, cx + 36];
      for (const p of pts) if (p[0] > cx - 6 && p[0] < cx + 36) samples.push(p[0]);
      for (const sx of samples) { const v = pathAt(sx); mn = Math.min(mn, v); mx = Math.max(mx, v); }
      const ft = Math.floor((mn - clr) / 30), ct = Math.ceil((mx + clr) / 30);
      for (let r = 0; r < ft; r++) this.add('b', cx + 15, r * 30 + 15);
      for (let r = ct; r < 10; r++) this.add('b', cx + 15, r * 30 + 15);
    }
    return pts;
  }

  // ---------------- ball / spider ----------------
  /** flips at the given beats; spikes on the surface the player just left. Bounds 0..240. */
  flipper(kind: 'ball' | 'spider', flips: number[], endB: number, opts: { early?: number; late?: number; padAt?: number[]; clear?: number } = {}) {
    const ceil = 240;
    const hs = this.mini ? (kind === 'spider' ? 8.1 : 9) : (kind === 'spider' ? 13.5 : 15);
    let transit = 0, clearAfter = opts.clear ?? 30;
    if (kind === 'ball') {
      const s = this.S(flips[0]), sm = this.mini ? 0.8 : 1;
      const dist = ceil - 2 * hs;
      let vy = YSTART[s] * sm * 0.3, y = 0, n = 0, nClear = -1;
      while (y < dist) { if (n > 0) vy += GFLY * 0.6 * DTS; y += vy * DTS; n++; if (nClear < 0 && y > 26) nClear = n; }
      transit = n; clearAfter = nClear;
    }
    const early = opts.early ?? 60, late = opts.late ?? 0;
    let onFloor = true;
    const spikeRow = (x0: number, x1: number, floor: boolean) => {
      for (let x = x0 + 3; x <= x1 - 3; x += 30) this.add('k', x, floor ? 15 : ceil - 15, floor ? {} : { r: 2 });
    };
    for (let i = 0; i < flips.length; i++) {
      const b = flips[i], dx = this.dxStep(b);
      const x0 = this.X(b), x1 = i + 1 < flips.length ? this.X(flips[i + 1]) : this.X(endB);
      const isLast = i + 1 >= flips.length;
      const start = x0 + clearAfter * dx + 18 + late;
      const end = isLast ? x1 : x1 + transit * dx - 18 - early;
      if (opts.padAt && opts.padAt.includes(b)) this.add('pb', x0 - 10, onFloor ? 15 : ceil - 15, onFloor ? {} : { r: 2 });
      spikeRow(start, end, onFloor);
      onFloor = !onFloor;
    }
  }

  // ---------------- decoration (never collides; see docs/DESIGN-RESEARCH.md) ----------------
  private rnd(n: number, k: number) { let h = (Math.imul(n | 0, 374761393) + Math.imul(k | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  /** intro: floating background structures with chains and light beams, plus sparkles */
  decoIntro(b0: number, b1: number) {
    const x0 = this.X(b0), x1 = this.X(b1);
    let i = 0;
    for (let x = snap30(x0 + 90); x < x1 - 60; x += 150 + Math.floor(this.rnd(x, 1) * 3) * 30, i++) {
      const w = 2 + Math.floor(this.rnd(x, 2) * 3), yb = 195 + Math.floor(this.rnd(x, 3) * 3) * 30;
      for (let k = 0; k < w; k++) { this.add('bgb', x + k * 30 + 15, yb + 15); this.add('bgb', x + k * 30 + 15, yb + 45); }
      this.add('d_chain', x + 15, yb - 20);
      if (w > 2) this.add('d_chain', x + (w - 1) * 30 + 15, yb - 20);
      this.add('d_light', x + w * 15, yb - 15);
      this.add('d_star', x + w * 15 + 60, 150 + this.rnd(x, 4) * 40);
    }
  }
  /** floating shapes above the jump zone of cube/robot sections, one every `every` beats */
  decoAir(b0: number, b1: number, kinds = ['d_ring', 'd_dia', 'deco', 'd_star'], every = 1) {
    for (let b = b0; b < b1; b += every) {
      const x = this.X(b + 0.5);
      const k = kinds[Math.floor(this.rnd(Math.round(x), 5) * kinds.length)];
      this.add(k, x, 175 + Math.floor(this.rnd(Math.round(x), 6) * 4) * 25);
    }
  }
  /** sparkles drifting through a flying corridor (half-way between beats, small and translucent) */
  decoCorridor(b0: number, b1: number, every = 2) {
    for (let b = b0; b < b1; b += every) {
      const x = this.X(b + every / 2);
      this.add('d_star', x, 60 + Math.floor(this.rnd(Math.round(x), 7) * 7) * 30);
    }
  }
  /** surface details on exposed block tops + chevrons leading into mode portals */
  autoDecorate() {
    const cells = new Set<string>();
    for (const o of this.objs) cells.add(Math.round(o.x) + ',' + Math.round(o.y));
    const add: LObj[] = [];
    for (const o of this.objs) {
      if (o.t === 'b' && !cells.has(Math.round(o.x) + ',' + Math.round(o.y + 30)) && this.rnd(Math.round(o.x), Math.round(o.y)) < 0.5)
        add.push({ t: 'd_tuft', x: o.x, y: o.y + 30 });
      if (o.t.startsWith('m_')) {
        add.push({ t: 'd_arrow', x: Math.round(o.x - 95), y: o.y }, { t: 'd_arrow', x: Math.round(o.x - 65), y: o.y });
      }
    }
    this.objs.push(...add);
    this.autoProps();
  }
  /** ground props (torches, lamps, plants…) in clear stretches, and some on top of platforms */
  autoProps() {
    const solidAt = new Set<string>();
    const busy: number[] = [];   // x of gameplay objects near the ground
    let maxX = 0;
    for (const o of this.objs) {
      if (o.t === 'b' || o.t === 'sl') solidAt.add(Math.round(o.x) + ',' + Math.round(o.y));
      const isDeco = o.t.startsWith('d_') || o.t === 'deco' || o.t === 'bgb' || o.t.startsWith('tr_');
      if (!isDeco && o.y < 110) busy.push(o.x);
      maxX = Math.max(maxX, o.x);
    }
    busy.sort((a, b) => a - b);
    const near = (x: number, r: number) => { let lo = 0, hi = busy.length; while (lo < hi) { const m = (lo + hi) >> 1; if (busy[m] < x - r) lo = m + 1; else hi = m; } return lo < busy.length && busy[lo] <= x + r; };
    const props: LObj[] = [];
    for (let x = 240; x < maxX; ) {
      const cx = Math.floor(x / 30) * 30 + 15;
      if (!near(cx, 75) && !solidAt.has(cx + ',15')) props.push({ t: 'd_prop', x: cx, y: 15 });
      x += 150 + Math.floor(this.rnd(x, 21) * 6) * 30;
    }
    for (const o of this.objs) {
      if (o.t !== 'b' || o.y < 20) continue;
      const k = Math.round(o.x) + ',' + Math.round(o.y + 30);
      if (solidAt.has(k) || solidAt.has(Math.round(o.x) + ',' + Math.round(o.y + 60))) continue;
      if (this.rnd(Math.round(o.x), Math.round(o.y) + 99) > 0.1 || near(o.x, 60)) continue;
      props.push({ t: 'd_prop', x: o.x, y: o.y + 30 });
    }
    this.objs.push(...props);
  }

  build(meta: { id: string; name: string; difficulty: string; stars: number; song: SongSpec; colors: LevelData['colors']; endBeat: number; theme?: string }): LevelData {
    this.setH(this.X(meta.endBeat), 0);
    this.autoDecorate();
    const coins = this.objs.filter(o => o.t === 'coin').length;
    if (coins !== 3) throw new Error(`${meta.id}: expected 3 coins, found ${coins}`);
    const endX = Math.round(this.X(meta.endBeat));
    this.objs.sort((a, b) => a.x - b.x || a.y - b.y);
    return { id: meta.id, name: meta.name, difficulty: meta.difficulty, stars: meta.stars, song: meta.song,
      startMode: 'cube', startSpeed: this.segs[0].s, colors: meta.colors, theme: meta.theme, endX, objs: this.objs };
  }
}

/** run an event list: one event every `step` beats starting at b0 */
export function events(L: Builder, b0: number, step: number, list: string[]) {
  void step;
  list.forEach((e, i) => {
    const b = b0 + i * step;
    if (!e || e === '.') return;
    for (const part of e.split('+')) {
      const [op, arg] = part.split(':');
      switch (op) {
        case 's': L.spikes(b, 1); break;
        case 's2': L.spikes(b, 2); break;
        case 's3': L.spikes(b, 3); break;
        case 'k': L.spikes(b, 1, true); break;
        case 'k2': L.spikes(b, 2, true); break;
        case 'w': L.saw(b); break;
        case 'u': L.up(b); break;
        case 'd': L.down(b); break;
        case 'D0': L.downAll(b); break;
        case 'o': L.orb(b, arg || 'oy'); break;
        case 'p': L.pad(b, arg || 'py'); break;
        case 'X': L.blackOrb(b); break;
        case 'dash': L.dash(b); break;
        case 'slab': L.slabPlatform(b); break;
        case 'rs': L.robotSpikes(b, 1, 6); break;
        case 'rs2': L.robotSpikes(b, 2, 20); break;
        case 'rl': L.robotSpikes(b, +(arg || 4), 67); break;
        case 'ru': L.robotUp(b, +(arg || 2)); break;
        case 'co': L.coinOrb(b); break;
        case 'isl': L.islands(b, +(arg || 3), step); break;
        case 'ov': L.overhang(b, b + +(arg || 2) * step); break;
        default: throw new Error('unknown event ' + op);
      }
    }
  });
}
