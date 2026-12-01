// Deterministic 240 Hz physics simulation. No DOM, no wall clock: identical in browser, tests and bot.
import { TPS, DTS, SPEEDS, YSTART, CUBEG, GFLY, MAXY, TERMINAL, FLY, CEILSLIDE, BOUNDS, type Mode } from './constants';
import { DEF, ORBF, PADF, rotOff, type Kind } from './objects';
import type { LevelData, LObj } from '../levels/types';

export interface CObj {
  t: string; x: number; y: number; r: number; a: number; k: Kind; i: number; q: number;
  ox: number; oy: number; off: boolean;                  // current group translation (incl. rotation) and hidden flag
  l: number; rr: number; b: number; tp: number;          // current hitbox
  bl: number; br: number; bb: number; bt: number;         // base hitbox (before group offset)
  hr: number; R: number; g: number[] | null; dyn: boolean; src: LObj;
}
export interface CTrig { i: number; x: number; t: string; src: LObj; durSteps: number }

export interface Compiled {
  objs: CObj[]; cols: CObj[][]; dyn: CObj[]; CW: number; ncol: number; endX: number;
  trigs: CTrig[]; moveTrigs: CTrig[]; groupTrigs: CTrig[];
  spawnable: Map<number, number[]>;                       // group id -> spawn-only trigger indices
  coinIds: number[];                                     // object index of coin 0,1,2... (ordered by x)
  startMode: Mode; startSpeed: number; qid: number; level: LevelData;
}

export function compile(level: LevelData): Compiled {
  const objs: CObj[] = [];
  const trigs: CTrig[] = [];
  const moveTargets = new Set<number>();
  for (const src of level.objs) if ((src.t === 'tr_move' || src.t === 'tr_rotate' || src.t === 'tr_toggle') && src.tg != null) moveTargets.add(src.tg);
  let maxX = 0;
  for (const src of level.objs) {
    const d = DEF[src.t];
    if (!d) continue;
    if (d.k === 'trigger') {
      trigs.push({ i: trigs.length, x: src.x, t: src.t, src, durSteps: Math.max(1, Math.round((src.dur ?? 0) * TPS)) });
      continue;
    }
    const o: CObj = {
      t: src.t, x: src.x, y: src.y, r: (src.r ?? 0) | 0, a: src.a ?? 0, k: d.k, i: objs.length, q: 0, ox: 0, oy: 0, off: false,
      l: 0, rr: 0, b: 0, tp: 0, bl: 0, br: 0, bb: 0, bt: 0, hr: d.hr ?? 0, R: d.R ?? 0,
      g: src.g && src.g.length ? src.g : null, dyn: false, src
    };
    if (d.k === 'saw') { o.bl = o.x - o.hr; o.br = o.x + o.hr; o.bb = o.y - o.hr; o.bt = o.y + o.hr; }
    else if (d.k === 'deco') { o.bl = o.x - 15; o.br = o.x + 15; o.bb = o.y - 15; o.bt = o.y + 15; }
    else {
      const off = rotOff(d.dx ?? 0, d.dy ?? 0, o.r);
      const sw = (o.r & 1) ? d.h! : d.w!, sh = (o.r & 1) ? d.w! : d.h!;
      const cx = o.x + off[0], cy = o.y + off[1];
      o.bl = cx - sw / 2; o.br = cx + sw / 2; o.bb = cy - sh / 2; o.bt = cy + sh / 2;
    }
    o.l = o.bl; o.rr = o.br; o.b = o.bb; o.tp = o.bt;
    if (o.g && o.g.some(g => moveTargets.has(g))) o.dyn = true;
    objs.push(o);
    if (o.x > maxX) maxX = o.x;
  }
  trigs.sort((a, b) => a.x - b.x);
  const coinIds = objs.filter(o => o.k === 'coin').sort((a, b) => a.x - b.x).map(o => o.i);
  trigs.forEach((t, i) => (t.i = i));
  const spawnable = new Map<number, number[]>();
  for (const t of trigs) if (t.src.sp && t.src.g) for (const g of t.src.g) { if (!spawnable.has(g)) spawnable.set(g, []); spawnable.get(g)!.push(t.i); }
  const endX = level.endX || maxX + 300;
  const CW = 60, ncol = Math.ceil((endX + 900) / CW) + 2;
  const cols: CObj[][] = [];
  for (let i = 0; i < ncol; i++) cols.push([]);
  const dyn: CObj[] = [];
  for (const o of objs) {
    if (o.k === 'deco') continue;
    if (o.dyn) { dyn.push(o); continue; }
    const a = Math.max(0, Math.floor(o.l / CW)), b = Math.min(ncol - 1, Math.floor(o.rr / CW));
    for (let c = a; c <= b; c++) cols[c].push(o);
  }
  return {
    objs, cols, dyn, CW, ncol, endX, trigs, moveTrigs: trigs.filter(t => t.t === 'tr_move'),
    groupTrigs: trigs.filter(t => t.t === 'tr_move' || t.t === 'tr_rotate' || t.t === 'tr_toggle'), spawnable, coinIds,
    startMode: level.startMode ?? 'cube', startSpeed: level.startSpeed ?? 1, qid: 1, level
  };
}

export interface Player {
  x: number; y: number; vy: number; px: number; py: number; mode: Mode; flip: number; mini: boolean;
  ground: boolean; rot: number; prot: number; charge: number; boost: boolean; dash: boolean; dashY: number;
  floor: number; ceil: number | null;
}
export function newPlayer(mode: Mode): Player {
  return { x: 0, y: 15, vy: 0, px: 0, py: 15, mode, flip: 1, mini: false, ground: true, rot: 0, prot: 0,
    charge: 0, boost: false, dash: false, dashY: 0, floor: 0, ceil: null };
}
const copyPlayer = (p: Player): Player => ({ ...p });

export function half(p: Player): number {
  const h = p.mode === 'wave' ? 5 : p.mode === 'spider' ? 13.5 : 15;
  return p.mini ? h * 0.6 : h;
}

export function ease(kind: string | undefined, u: number): number {
  if (u <= 0) return 0; if (u >= 1) return 1;
  if (kind === 'inout') return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  if (kind === 'out') return 1 - (1 - u) * (1 - u);
  return u;
}

export interface SimEvent { type: string; x: number; y: number; extra?: unknown; pi: number }

export interface StartOpts { x?: number; y?: number; mode?: Mode; speed?: number; flip?: number; mini?: boolean }

export class Sim {
  /** visual cube spin rate: 1 = GD (~180 deg per jump), 0.5 = 90 deg per jump. Never affects physics. */
  static spin = 1;
  C: Compiled; t = 0; speed: number; mirror = 0; hold = false; token = false; used: Uint8Array;
  dead = false; done = false; jumps = 0; dual = false; dualCy = 135; players: Player[];
  coins = 0;                                              // bitmask of coins picked up this run
  trigAct: Int32Array; nextTrig = 0; ev: SimEvent[] | null = null;
  stopT: Int32Array;                                      // step at which a move/rotate trigger was stopped (-1 = running)
  pending: { i: number; at: number }[] = [];             // spawned triggers waiting for their delay
  groupOff: Record<number, { x: number; y: number }> = {};

  constructor(C: Compiled, start?: StartOpts) {
    this.C = C;
    this.speed = start?.speed ?? C.startSpeed;
    this.used = new Uint8Array(C.objs.length);
    this.trigAct = new Int32Array(C.trigs.length).fill(-1);
    this.stopT = new Int32Array(C.trigs.length).fill(-1);
    const p = newPlayer(start?.mode ?? C.startMode);
    this.players = [p];
    if (start) {
      p.x = p.px = start.x ?? 0;
      p.flip = start.flip ?? 1; p.mini = !!start.mini;
    }
    this.setBounds(p, start?.y ?? 15);
    if (start?.y != null) { p.y = p.py = start.y; p.ground = false; }
    else if (p.flip === -1) { p.y = p.py = (p.ceil ?? 300) - half(p); }
    else { p.y = p.py = p.floor + half(p); }
    // triggers behind a start position are treated as already finished
    if (start?.x) {
      while (this.nextTrig < C.trigs.length && C.trigs[this.nextTrig].x <= p.x) { const tr = C.trigs[this.nextTrig]; if (!tr.src.sp) this.activate(tr.i, -1e8); this.nextTrig++; }
      this.updateGroups();
    }
  }

  clone(): Sim {
    const s: Sim = Object.create(Sim.prototype);
    s.C = this.C; s.t = this.t; s.speed = this.speed; s.mirror = this.mirror; s.hold = this.hold; s.token = this.token;
    s.used = this.used.slice(); s.dead = this.dead; s.done = this.done; s.jumps = this.jumps; s.dual = this.dual; s.dualCy = this.dualCy; s.coins = this.coins;
    s.players = this.players.map(copyPlayer); s.ev = null;
    s.trigAct = this.trigAct.slice(); s.nextTrig = this.nextTrig; s.groupOff = {};
    s.stopT = this.stopT.slice(); s.pending = this.pending.map(p => ({ ...p }));
    for (const k in this.groupOff) s.groupOff[k] = { ...this.groupOff[k] };
    return s;
  }

  emit(type: string, p: Player, extra?: unknown) {
    if (this.ev) this.ev.push({ type, x: p.x, y: p.y, extra, pi: this.players.indexOf(p) });
  }
  progress(): number { return Math.max(0, Math.min(1, this.players[0].x / this.C.endX)); }

  setBounds(p: Player, cy: number) {
    let B = BOUNDS[p.mode];
    if (this.dual) B = FLY[p.mode] ? 300 : 270;
    if (!B) { p.floor = 0; p.ceil = null; return; }
    p.floor = Math.max(0, 30 * Math.floor((cy - B / 2) / 30));
    p.ceil = p.floor + B;
  }

  /** fire trigger i at step `at` (handles spawn / stop side effects) */
  activate(i: number, at: number) {
    const C = this.C, tr = C.trigs[i];
    this.trigAct[i] = at;
    const s = tr.src;
    if (tr.t === 'tr_spawn' && s.tg != null) {
      const list = C.spawnable.get(s.tg) || [];
      const d = Math.max(0, Math.round((s.delay ?? 0) * TPS));
      for (const j of list) { if (d === 0) this.activate(j, at); else this.pending.push({ i: j, at: at + d }); }
    } else if (tr.t === 'tr_stop' && s.tg != null) {
      for (const g of C.groupTrigs) if ((g.t === 'tr_move' || g.t === 'tr_rotate') && g.src.tg === s.tg && this.trigAct[g.i] !== -1 && this.stopT[g.i] === -1) this.stopT[g.i] = at;
    }
  }

  /** current offset / rotation / visibility of every triggered group (deterministic function of t + activation steps) */
  updateGroups() {
    const C = this.C;
    const off: Record<number, { x: number; y: number }> = {};
    const rot: Record<number, { a: number; rx: number; ry: number }[]> = {};
    const hidden: Record<number, { at: number; on: boolean }> = {};
    for (const tr of C.groupTrigs) {
      const act = this.trigAct[tr.i];
      if (act === -1) continue;
      const g = tr.src.tg!;
      if (g == null) continue;
      if (tr.t === 'tr_toggle') {
        const h = hidden[g];
        if (!h || act >= h.at) hidden[g] = { at: act, on: tr.src.on !== false };
        continue;
      }
      const tEnd = this.stopT[tr.i] !== -1 ? this.stopT[tr.i] : this.t;
      const u = ease(tr.src.ease, (tEnd - act) / tr.durSteps);
      if (tr.t === 'tr_move') {
        const o = off[g] || (off[g] = { x: 0, y: 0 });
        o.x += (tr.src.dx ?? 0) * u; o.y += (tr.src.dy ?? 0) * u;
      } else {
        (rot[g] || (rot[g] = [])).push({ a: (tr.src.deg ?? 0) * u * Math.PI / 180, rx: tr.src.rx ?? 0, ry: tr.src.ry ?? 0 });
      }
    }
    this.groupOff = off;
    for (const o of C.dyn) {
      let ox = 0, oy = 0, hideIt = false;
      for (const g of o.g!) {
        const v = off[g]; if (v) { ox += v.x; oy += v.y; }
        const rs = rot[g];
        if (rs) for (const r of rs) {
          const px = o.x + ox - r.rx, py = o.y + oy - r.ry, c = Math.cos(r.a), sn = Math.sin(r.a);
          const nx = r.rx + px * c + py * sn, ny = r.ry - px * sn + py * c;  // clockwise
          ox = nx - o.x; oy = ny - o.y;
        }
        const h = hidden[g]; if (h && !h.on) hideIt = true;
      }
      o.ox = ox; o.oy = oy; o.off = hideIt;
      o.l = o.bl + ox; o.rr = o.br + ox; o.b = o.bb + oy; o.tp = o.bt + oy;
    }
  }

  query(l: number, r: number, b: number, t: number, fn: (o: CObj) => boolean | void) {
    const C = this.C, CW = C.CW;
    const qid = ++C.qid;
    const a = Math.max(0, Math.floor(l / CW)), z = Math.min(C.ncol - 1, Math.floor(r / CW));
    for (let c = a; c <= z; c++) {
      const col = C.cols[c];
      for (let i = 0; i < col.length; i++) {
        const o = col[i];
        if (o.q === qid) continue; o.q = qid;
        if (o.rr <= l || o.l >= r || o.tp <= b || o.b >= t) continue;
        if (fn(o) === false) return;
      }
    }
    const dyn = C.dyn;
    for (let i = 0; i < dyn.length; i++) {
      const o = dyn[i];
      if (o.off) continue;
      if (o.rr <= l || o.l >= r || o.tp <= b || o.b >= t) continue;
      if (fn(o) === false) return;
    }
  }

  step(inp: boolean | number) {
    if (this.dead || this.done) return;
    this.t++;
    const press = !!inp && !this.hold;
    this.hold = !!inp;
    if (press) this.token = true;
    // triggers fire when the (first) player passes their x
    const C = this.C, px0 = this.players[0].x;
    while (this.nextTrig < C.trigs.length && C.trigs[this.nextTrig].x <= px0) { const tr = C.trigs[this.nextTrig]; if (!tr.src.sp) this.activate(tr.i, this.t); this.nextTrig++; }
    if (this.pending.length) {
      const due = this.pending.filter(q => q.at <= this.t);
      if (due.length) { this.pending = this.pending.filter(q => q.at > this.t); for (const q of due) this.activate(q.i, this.t); }
    }
    if (C.groupTrigs.length) this.updateGroups();
    const dx = SPEEDS[this.speed] / TPS;
    const tok = this.token;
    let consumed = false;
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.px = p.x; p.py = p.y; p.prot = p.rot;
      if (this.stepPlayer(p, dx, press, tok)) consumed = true;
      if (this.dead) return;
      if (ps !== this.players) break; // dual toggled this step
    }
    if (consumed) this.token = false;
    if (this.players[0].x >= C.endX) this.done = true;
  }

  kill(p: Player) { if (!this.dead) { this.dead = true; this.emit('die', p); } }

  stepPlayer(p: Player, dx: number, press: boolean, tok: boolean): boolean {
    const s = this.speed, f = p.flip, sm = p.mini ? 0.8 : 1, ys = YSTART[s] * sm, sf = p.mini ? 0.85 : 1;
    let consumed = false;
    const hold = this.hold;
    p.x += dx;
    if (p.dash && !hold) { p.dash = false; p.vy = 0; }
    if (p.dash) {
      p.vy = 0; p.y += dx * p.dashY;
    } else {
      switch (p.mode) {
        case 'cube':
          if (p.ground && hold) { p.vy = ys * f; p.ground = false; consumed = true; this.jumps++; this.emit('jump', p); }
          else p.vy -= CUBEG[s] * DTS * f;
          if (p.vy * f < -TERMINAL) p.vy = -TERMINAL * f;
          p.y += p.vy * DTS; break;
        case 'robot':
          if (!hold) p.boost = false;
          if (p.ground && hold) { p.vy = ys * 0.5 * f; p.boost = true; p.charge = 0; p.ground = false; consumed = true; this.jumps++; this.emit('jump', p); }
          else if (p.boost && hold && p.charge < 1.5) { p.charge += DTS * 0.1; }
          else { p.boost = false; p.vy -= CUBEG[s] * 0.9 * DTS * f; }
          if (p.vy * f < -TERMINAL) p.vy = -TERMINAL * f;
          p.y += p.vy * DTS; break;
        case 'ball':
          if (p.ground && hold) { p.vy = ys * f * 0.3; p.flip = -f; p.ground = false; consumed = true; this.jumps++; this.emit('flip', p); }
          else p.vy -= GFLY * 0.6 * DTS * f;
          if (p.vy * p.flip < -TERMINAL) p.vy = -TERMINAL * p.flip;
          p.y += p.vy * DTS; break;
        case 'spider':
          if (p.ground && press && tok) { this.spiderTeleport(p); consumed = true; this.jumps++; }
          else { p.vy -= GFLY * 0.6 * DTS * f; if (p.vy * f < -TERMINAL) p.vy = -TERMINAL * f; p.y += p.vy * DTS; }
          break;
        case 'ship': {
          let mod: number, boost = 0.4;
          if (hold) { mod = -1; if (p.vy * f < 0) boost = 0.5; }
          else mod = p.vy * f > 0 ? 1.2 : 0.8;
          p.vy -= GFLY * DTS * f * mod * boost / sf;
          const up = 8 / sf, dn = 6.4 / sf;
          if (p.vy * f > up) p.vy = up * f;
          if (p.vy * f < -dn) p.vy = -dn * f;
          p.y += p.vy * DTS; break;
        }
        case 'ufo': {
          if (press && tok) {
            const j = p.mini ? 6.8 : 7.0;
            if (p.vy * f < j) p.vy = j * f;
            consumed = true; this.jumps++; this.emit('jump', p);
          } else {
            const mod = p.vy * f > 0 ? 1.2 : 0.8;
            p.vy -= GFLY * DTS * f * mod * 0.5 / sf;
          }
          const up = 8 / sf, dn = 6.4 / sf;
          if (p.vy * f > up) p.vy = up * f;
          if (p.vy * f < -dn) p.vy = -dn * f;
          p.y += p.vy * DTS; break;
        }
        case 'wave': {
          const dy = dx * (hold ? 1 : -1) * f * (p.mini ? 2 : 1);
          p.vy = dy / DTS; p.y += dy; break;
        }
        case 'swing': {
          if (press && tok) { p.flip = -f; p.vy *= 0.8; consumed = true; this.jumps++; this.emit('flip', p); }
          p.vy -= (p.mini ? 0.6 : 0.4) * GFLY * DTS * p.flip;
          if (p.vy > 8) p.vy = 8;
          if (p.vy < -8) p.vy = -8;
          p.y += p.vy * DTS; break;
        }
      }
    }
    // ---------- bounds & solids
    const h = half(p);
    const wasGround = p.ground;
    p.ground = false;
    const fl = p.flip;
    if (p.y - h < p.floor) { p.y = p.floor + h; if (p.vy < 0) p.vy = 0; if (fl === 1) p.ground = true; }
    if (p.ceil != null && p.y + h > p.ceil) { p.y = p.ceil - h; if (p.vy > 0) p.vy = 0; if (fl === -1) p.ground = true; }
    if (p.y > MAXY || p.y < -60) { this.kill(p); return consumed; }
    const snapT = FLY[p.mode] ? 6 : 10;
    const prevBot = p.py - h, prevTop = p.py + h;
    const canCeil = CEILSLIDE[p.mode] || p.dash;
    this.query(p.x - h, p.x + h, p.y - h, p.y + h, o => {
      if (o.k !== 'solid') return;
      if (p.y - h >= o.tp || p.y + h <= o.b) return;
      if (fl === 1 && p.vy <= 0 && prevBot >= o.tp - snapT) { p.y = o.tp + h; p.vy = 0; p.ground = true; }
      else if (fl === -1 && p.vy >= 0 && prevTop <= o.b + snapT) { p.y = o.b - h; p.vy = 0; p.ground = true; }
      else if (canCeil) {
        if (fl === 1 && p.vy >= 0 && prevTop <= o.b + snapT) { p.y = o.b - h; p.vy = 0; }
        else if (fl === -1 && p.vy <= 0 && prevBot >= o.tp - snapT) { p.y = o.tp + h; p.vy = 0; }
      }
    });
    // inner hitbox (30%) vs solids = death (hitting a block side or underside)
    const ih = h * 0.3;
    let dead = false;
    this.query(p.x - ih, p.x + ih, p.y - ih, p.y + ih, o => { if (o.k === 'solid') { dead = true; return false; } });
    if (dead) { this.kill(p); return consumed; }
    if (p.ground && !wasGround) this.emit('land', p);
    // ---------- hazards / orbs / pads / portals (outer box)
    const L = p.x - h, R = p.x + h, B = p.y - h, T = p.y + h;
    const used = this.used;
    const self = this;
    let hitOrb: CObj | null = null, hitPad: CObj | null = null, portals: CObj[] | null = null;
    this.query(L, R, B, T, o => {
      switch (o.k) {
        case 'haz': dead = true; return false;
        case 'saw': {
          const ox = (o.l + o.rr) / 2, oy = (o.b + o.tp) / 2;
          const cx = Math.max(L, Math.min(ox, R)), cy = Math.max(B, Math.min(oy, T));
          const ddx = ox - cx, ddy = oy - cy;
          if (ddx * ddx + ddy * ddy < o.hr * o.hr) { dead = true; return false; }
          break;
        }
        case 'orb': if (!used[o.i] && !hitOrb) hitOrb = o; break;
        case 'pad': if (!used[o.i] && !hitPad) hitPad = o; break;
        case 'portal': if (!used[o.i]) (portals || (portals = [])).push(o); break;
        case 'coin':
          if (!used[o.i]) { used[o.i] = 1; const ci = self.C.coinIds.indexOf(o.i); if (ci >= 0) self.coins |= 1 << ci; self.emit('coin', p, ci); }
          break;
      }
    });
    if (dead) { this.kill(p); return consumed; }
    if (hitPad) { used[(hitPad as CObj).i] = 1; this.applyPad(p, hitPad); }
    if (hitOrb && hold && tok && !consumed) {
      if (this.applyOrb(p, hitOrb)) { used[(hitOrb as CObj).i] = 1; consumed = true; }
    }
    if (portals) {
      (portals as CObj[]).sort((a, b) => a.x - b.x);
      for (const o of portals as CObj[]) { used[o.i] = 1; this.applyPortal(p, o); }
    }
    // ---------- icon rotation (visual, but deterministic)
    const md = p.mode;
    if (md === 'cube') {
      if (p.ground) { const tgt = Math.round(p.rot / 90) * 90; p.rot += (tgt - p.rot) * 0.5; if (Math.abs(tgt - p.rot) < 0.5) p.rot = tgt; }
      else p.rot += p.flip * Sim.spin * (180 / (p.mini ? 20 / 60 : 26 / 60)) / TPS;
    } else if (md === 'ball') p.rot += p.flip * 600 * (SPEEDS[s] / SPEEDS[1]) / TPS;
    else if (md === 'wave') p.rot = -Math.atan2(p.y - p.py, dx) * 57.2958;
    else if (md === 'ship' || md === 'ufo' || md === 'swing') {
      const tgt = -Math.atan2(p.y - p.py, dx) * 57.2958 * (md === 'ufo' ? 0.3 : 1);
      p.rot += (tgt - p.rot) * (md === 'ufo' ? 0.07 : 0.15);
    } else p.rot = 0;
    return consumed;
  }

  spiderTeleport(p: Player) {
    const oldF = p.flip, h = half(p);
    p.flip = -oldF;
    const fromY = p.y;
    let target: number;
    if (oldF === 1) {
      target = p.ceil != null ? p.ceil : MAXY;
      this.query(p.x - h + 0.5, p.x + h - 0.5, p.y, MAXY, o => { if (o.k === 'solid' && o.b >= p.y + h - 1 && o.b < target) target = o.b; });
      p.y = target - h;
    } else {
      target = p.floor;
      this.query(p.x - h + 0.5, p.x + h - 0.5, -100, p.y, o => { if (o.k === 'solid' && o.tp <= p.y - h + 1 && o.tp > target) target = o.tp; });
      p.y = target + h;
    }
    p.vy = 0; p.ground = true;
    this.emit('spider', p, fromY);
  }

  applyPad(p: Player, o: CObj) {
    const m = p.mode;
    if (m === 'wave') return;
    const sm = p.mini ? 0.8 : 1;
    const ms = m === 'ball' || m === 'spider' || m === 'swing' ? 0.6 : 1;
    if (o.t === 'pb') {
      const old = p.flip; p.flip = -old; p.vy = 0.4 * 16 * old * sm * ms;
    } else {
      const tb = PADF[o.t]; const fac = tb[m] ?? tb.d;
      p.vy = 16 * fac * sm * ms * p.flip; p.boost = false;
    }
    p.ground = false; p.dash = false;
    this.emit('pad', p, o.t);
  }

  applyOrb(p: Player, o: CObj): boolean {
    const m = p.mode, sm = p.mini ? 0.8 : 1, ys = YSTART[this.speed] * sm;
    const ms = m === 'ball' || m === 'spider' ? 0.7 : m === 'swing' ? 0.6 : 1;
    const t = o.t;
    if (t === 'odg' || t === 'odp') {
      if (t === 'odp') p.flip = -p.flip;
      const a = Math.max(-70, Math.min(70, o.a || 0)) * Math.PI / 180;
      p.dash = true; p.dashY = Math.sin(a) / Math.abs(Math.cos(a)); p.vy = 0; p.ground = false; p.boost = false;
      this.emit('orb', p, t); return true;
    }
    if (m === 'wave' && !(t === 'ob' || t === 'og')) return false;
    if (t === 'ob') {
      const old = p.flip; p.flip = -old; p.vy = m === 'wave' ? 0 : 0.4 * ys * old * ms;
    } else if (t === 'og') {
      p.flip = -p.flip;
      if (m !== 'wave') { const tb = ORBF.og; p.vy = ys * (tb[m] ?? tb.d) * ms * p.flip; }
    } else if (t === 'ok') {
      const v = FLY[m] ? (m === 'ufo' ? 14 * 0.8 : 14) : 15;
      p.vy = -v * p.flip;
    } else {
      const tb = ORBF[t]; p.vy = ys * (tb[m] ?? tb.d) * ms * p.flip;
    }
    p.ground = false; p.boost = false;
    this.emit('orb', p, t);
    return true;
  }

  applyPortal(p: Player, o: CObj) {
    const t = o.t;
    const oy = (o.b + o.tp) / 2;
    if (t.startsWith('m_')) {
      const nm = t.slice(2) as Mode;
      for (const q of this.players) {
        if (q.mode !== nm) {
          if (FLY[q.mode] || FLY[nm]) q.vy *= 0.5;
          q.mode = nm; q.boost = false; q.dash = false;
          if (nm === 'cube' || nm === 'robot') q.rot = Math.round(q.rot / 90) * 90;
          else if (nm !== 'ball') q.rot = 0;
        }
        this.setBounds(q, this.dual ? this.dualCy : oy);
      }
      this.emit('portal', p, t);
      return;
    }
    switch (t) {
      case 'g_n': if (p.flip !== 1) { p.flip = 1; p.vy *= 0.5; } break;
      case 'g_t': p.flip = -p.flip; p.vy *= 0.5; break;
      case 'tp_in': {
        const dy = (o.src.ty ?? p.y) - p.y;
        for (const q of this.players) { q.y += dy; q.py += dy; }
        const ty = p.y;
        this.emit('teleport', p, ty);
        break;
      }
      case 'g_f': if (p.flip !== -1) { p.flip = -1; p.vy *= 0.5; } break;
      case 'z_mini': for (const q of this.players) q.mini = true; break;
      case 'z_norm': for (const q of this.players) q.mini = false; break;
      case 'mi_on': this.mirror = 1; break;
      case 'mi_off': this.mirror = 0; break;
      case 'du_on':
        if (!this.dual) {
          this.dual = true; this.dualCy = oy;
          const q = copyPlayer(this.players[0]); q.flip = -this.players[0].flip; q.vy = 0;
          this.players = [this.players[0], q];
          for (const r of this.players) this.setBounds(r, oy);
        }
        break;
      case 'du_off':
        if (this.dual) { this.dual = false; this.players = [this.players[0]]; this.setBounds(this.players[0], oy); }
        break;
      default:
        if (t.startsWith('spd')) this.speed = +t.charAt(3);
    }
    this.emit('portal', p, t);
  }
}
