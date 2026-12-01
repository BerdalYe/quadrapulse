// Effects: additive glow particles, shockwave rings, flashes, icon shards and streak ribbons.
// World-space (y up). Everything is cosmetic and never touches physics.

export interface FxP {
  k: 0 | 1 | 2 | 3 | 4;        // 0 square, 1 glow dot, 2 shard (icon piece), 3 ring, 4 flash (big glow)
  x: number; y: number; vx: number; vy: number;
  life: number; max: number;
  s0: number; s1: number;      // size start / end
  rot: number; vr: number;
  col: string;
  add: boolean;                // additive blend
  drag: number; g: number;
  a0: number;                  // start alpha
  // shards
  img?: HTMLCanvasElement; sx?: number; sy?: number; sw?: number;
  // rings
  w?: number; sq?: number;     // line width, vertical squash
}

const glowCache = new Map<string, HTMLCanvasElement>();
/** soft radial glow sprite (white core -> colour -> transparent), cached per colour */
export function glowSprite(col: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  let c = glowCache.get(col);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, col);
  gr.addColorStop(0.5, col + '55');
  gr.addColorStop(1, col + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowCache.set(col, c);
  return c;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Normalise any CSS hex colour to #rrggbb so sprite alpha suffixes work. */
export function hex6(col: string): string {
  if (/^#[0-9a-f]{6}$/i.test(col)) return col;
  if (/^#[0-9a-f]{3}$/i.test(col)) return '#' + col[1] + col[1] + col[2] + col[2] + col[3] + col[3];
  return '#ffffff';
}

export class FX {
  ps: FxP[] = [];
  cap = 1400;
  enabled = true;

  add(p: Partial<FxP> & { x: number; y: number }) {
    if (!this.enabled && p.k !== 2 && p.k !== 3 && p.k !== 4) return;
    if (this.ps.length >= this.cap) this.ps.shift();
    this.ps.push({ k: 1, vx: 0, vy: 0, life: 0, max: 0.5, s0: 4, s1: 0, rot: 0, vr: 0, col: '#ffffff', add: true, drag: 0, g: 0, a0: 1, ...p } as FxP);
  }

  update(dt: number) {
    const ps = this.ps;
    let w = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; }
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      ps[w++] = p;
    }
    ps.length = w;
  }

  draw(c: CanvasRenderingContext2D) {
    for (const p of this.ps) {
      const u = p.life / p.max;
      const a = p.a0 * (p.k === 4 ? (1 - u) * (1 - u) : 1 - u);
      if (a <= 0.01) continue;
      const s = p.s0 + (p.s1 - p.s0) * (p.k === 3 ? 1 - (1 - u) * (1 - u) : u);
      c.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
      c.globalAlpha = a;
      switch (p.k) {
        case 0:
          c.fillStyle = p.col;
          if (p.vr) { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-s / 2, -s / 2, s, s); c.restore(); }
          else c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
          break;
        case 1: case 4: {
          const img = glowSprite(p.col);
          if (img) c.drawImage(img, p.x - s, p.y - s, s * 2, s * 2);
          else { c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, s / 2, 0, Math.PI * 2); c.fill(); }
          break;
        }
        case 2:
          if (p.img) {
            c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, -1);
            const sw = p.sw!, k = s / sw;
            c.drawImage(p.img, p.sx!, p.sy!, sw, sw, -sw * k / 2, -sw * k / 2, sw * k, sw * k);
            c.restore();
          }
          break;
        case 3:
          c.strokeStyle = p.col; c.lineWidth = (p.w ?? 3) * (1 - u) + 0.6;
          c.beginPath(); c.ellipse(p.x, p.y, s, s * (p.sq ?? 1), 0, 0, Math.PI * 2); c.stroke();
          break;
      }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------ emitters
  ring(x: number, y: number, col: string, r1: number, dur = 0.35, w = 4, r0 = 6, sq = 1) {
    this.add({ k: 3, x, y, s0: r0, s1: r1, max: dur, col, w, add: true, sq });
  }
  flash(x: number, y: number, col: string, r1: number, dur = 0.25, r0 = 10, a0 = 1) {
    this.add({ k: 4, x, y, s0: r0, s1: r1, max: dur, col, add: true, a0 });
  }
  sparks(x: number, y: number, col: string, n: number, speed: number, opts: { dir?: number; spread?: number; life?: number; size?: number; g?: number; drag?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (opts.dir ?? 0) + (opts.spread == null ? Math.random() * Math.PI * 2 : (Math.random() - 0.5) * opts.spread);
      const v = speed * rnd(0.35, 1);
      this.add({ k: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: (opts.life ?? 0.5) * rnd(0.6, 1.2), s0: (opts.size ?? 7) * rnd(0.6, 1.3), s1: 0, col, add: true, drag: opts.drag ?? 3, g: opts.g ?? 0 });
    }
  }
  squares(x: number, y: number, col: string, n: number, speed: number, opts: { dir?: number; spread?: number; life?: number; size?: number; g?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (opts.dir ?? 0) + (opts.spread == null ? Math.random() * Math.PI * 2 : (Math.random() - 0.5) * opts.spread);
      const v = speed * rnd(0.3, 1);
      this.add({ k: 0, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: (opts.life ?? 0.5) * rnd(0.6, 1.2), s0: (opts.size ?? 5) * rnd(0.6, 1.4), s1: 0.5, col, add: false, drag: 2, g: opts.g ?? -250, rot: Math.random() * 6, vr: rnd(-8, 8) });
    }
  }
  /** shatter a pre-rendered icon (img, square) into n x n spinning shards */
  shatter(img: HTMLCanvasElement, x: number, y: number, size: number, n = 3, vx0 = 0) {
    const cell = img.width / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const ox = (i + 0.5) / n - 0.5, oy = 0.5 - (j + 0.5) / n;
      const a = Math.atan2(oy, ox) + rnd(-0.4, 0.4), v = rnd(140, 330);
      this.add({ k: 2, img, sx: i * cell, sy: j * cell, sw: cell, x: x + ox * size, y: y + oy * size,
        vx: Math.cos(a) * v + vx0 * 0.25, vy: Math.sin(a) * v + 120, max: rnd(0.55, 0.85), s0: size / n, s1: size / n * 0.6,
        rot: 0, vr: rnd(-12, 12), col: '#fff', add: false, g: -900, drag: 1.2 });
    }
  }
}

/** Ribbon trail: tapered, additive, fades with age. Points are world-space with timestamps. */
export class Ribbon {
  pts: { x: number; y: number; t: number }[] = [];
  constructor(public life = 0.35) {}
  push(x: number, y: number, t: number) {
    const last = this.pts[this.pts.length - 1];
    if (last && Math.abs(last.x - x) + Math.abs(last.y - y) < 1.5) { last.t = t; return; }
    this.pts.push({ x, y, t });
  }
  prune(t: number) { while (this.pts.length && t - this.pts[0].t > this.life) this.pts.shift(); }
  clear() { this.pts.length = 0; }
  /** one tapered polygon (head wide, tail thin) filled with a tail->head gradient: smooth, no beading */
  draw(c: CanvasRenderingContext2D, t: number, col: string, width: number, core = true) {
    const P = this.pts;
    const n = P.length;
    if (n < 2) return;
    const L: number[] = [], R: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const k = Math.max(0, 1 - (t - P[i].t) / this.life);
      const w = width * 0.5 * (0.15 + 0.85 * k);
      L.push(P[i].x - dy * w, P[i].y + dx * w); R.push(P[i].x + dy * w, P[i].y - dx * w);
    }
    const tail = P[0], head = P[n - 1];
    const poly = (scale: number) => {
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const mx = P[i].x, my = P[i].y;
        const x = mx + (L[i * 2] - mx) * scale, y = my + (L[i * 2 + 1] - my) * scale;
        i ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      for (let i = n - 1; i >= 0; i--) { const mx = P[i].x, my = P[i].y; c.lineTo(mx + (R[i * 2] - mx) * scale, my + (R[i * 2 + 1] - my) * scale); }
      c.closePath();
    };
    const grad = (c0: string) => {
      const g = c.createLinearGradient(tail.x, tail.y, head.x, head.y);
      g.addColorStop(0, c0 + '00'); g.addColorStop(0.6, c0 + 'aa'); g.addColorStop(1, c0 + 'ff');
      return g;
    };
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = 0.35; poly(1.8); c.fillStyle = grad(col); c.fill();   // soft halo
    c.globalAlpha = 0.85; poly(1); c.fillStyle = grad(col); c.fill();      // body
    if (core) { c.globalAlpha = 0.9; poly(0.3); c.fillStyle = grad('#ffffff'); c.fill(); }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}
