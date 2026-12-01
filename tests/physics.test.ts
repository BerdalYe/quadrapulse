import { describe, it, expect } from 'vitest';
import { compile, Sim, type StartOpts } from '../src/engine/sim';
import { SPEEDS, TPS, type Mode } from '../src/engine/constants';
import type { LObj, LevelData } from '../src/levels/types';

function lvl(objs: LObj[] = [], extra: Partial<LevelData> = {}): LevelData {
  return { id: 't', name: 't', difficulty: 'test', song: { bpm: 120, root: 57, seed: 1, prog: [0], sections: [] },
    colors: { bg: [0, 0, 0], gr: [0, 0, 0] }, endX: 100000, objs, ...extra };
}
function sim(objs: LObj[] = [], start?: StartOpts, extra: Partial<LevelData> = {}) { return new Sim(compile(lvl(objs, extra)), start); }
/** run n steps with input function; returns trace of player 0 */
function run(s: Sim, n: number, inp: (i: number) => boolean | number = () => 0) {
  const tr: { x: number; y: number; vy: number; g: boolean }[] = [];
  for (let i = 0; i < n && !s.dead; i++) { s.step(inp(i)); const p = s.players[0]; tr.push({ x: p.x, y: p.y, vy: p.vy, g: p.ground }); }
  return tr;
}
const maxY = (tr: { y: number }[]) => Math.max(...tr.map(t => t.y));
const minY = (tr: { y: number }[]) => Math.min(...tr.map(t => t.y));
const tap = (n = 1) => (i: number) => i < n;

describe('speeds', () => {
  it.each([0, 1, 2, 3, 4])('speed tier %i moves the right blocks/second', s => {
    const sm = sim([], { speed: s });
    run(sm, TPS);
    expect(sm.players[0].x).toBeCloseTo(SPEEDS[s], 3);
  });
  it('matches the reference blocks per second', () => {
    expect(SPEEDS.map(v => +(v / 30).toFixed(1))).toEqual([8.4, 10.4, 12.9, 15.6, 19.2]);
  });
  it('speed portals change speed', () => {
    for (let s = 0; s < 5; s++) {
      const sm = sim([{ t: 'spd' + s, x: 60, y: 15 }], { speed: s === 1 ? 2 : 1 });
      run(sm, 120);
      expect(sm.speed).toBe(s);
    }
  });
});

describe('cube', () => {
  it('jumps ~2.17 blocks high with ~0.43 s air time', () => {
    const s = sim();
    const tr = run(s, 200, tap());
    const h = maxY(tr) - 15;
    expect(h / 30).toBeGreaterThan(2.1); expect(h / 30).toBeLessThan(2.25);
    const land = tr.findIndex((t, i) => i > 5 && t.g);
    expect(land / TPS).toBeGreaterThan(0.41); expect(land / TPS).toBeLessThan(0.45);
    // horizontal distance ~4.5 blocks at 1x
    expect(tr[land].x / 30).toBeGreaterThan(4.2); expect(tr[land].x / 30).toBeLessThan(4.7);
  });
  it('keeps jumping on every landing while held', () => {
    const s = sim();
    run(s, 240 * 2, () => 1);
    expect(s.jumps).toBeGreaterThanOrEqual(4);
  });
  it('does not buffer a press released in the air', () => {
    const s = sim();
    run(s, 300, i => i < 1 || (i > 60 && i < 70));
    expect(s.jumps).toBe(1);
  });
  it('rotates while airborne and lands flat (multiple of 90)', () => {
    const s = sim();
    const rots: number[] = [];
    for (let i = 0; i < 200; i++) { s.step(i < 1); rots.push(s.players[0].rot); }
    expect(Math.max(...rots)).toBeGreaterThan(90);
    expect(s.players[0].rot % 90).toBe(0);
  });
  it('mini cube jumps ~1.39 blocks', () => {
    const s = sim([], { mini: true });
    const h = (maxY(run(s, 200, tap())) - 9) / 30;
    expect(h).toBeGreaterThan(1.3); expect(h).toBeLessThan(1.45);
  });
});

describe('blocks and hazards', () => {
  it('landing on a block top is safe', () => {
    const blocks: LObj[] = [];
    for (let i = 0; i < 6; i++) blocks.push({ t: 'b', x: 105 + i * 30, y: 15 });
    const s = sim(blocks);
    run(s, 160, tap());
    expect(s.dead).toBe(false);
    expect(s.players[0].y).toBeCloseTo(45, 3);
  });
  it('running into the side of a block kills', () => {
    const s = sim([{ t: 'b', x: 105, y: 15 }]);
    run(s, 100);
    expect(s.dead).toBe(true);
  });
  it('hitting the underside of a block kills the cube', () => {
    const s = sim([{ t: 'b', x: 75, y: 75 }, { t: 'b', x: 105, y: 75 }, { t: 'b', x: 135, y: 75 }]);
    run(s, 100, tap());
    expect(s.dead).toBe(true);
  });
  it('the ship can slide along a ceiling block', () => {
    const blocks: LObj[] = [];
    for (let i = 0; i < 20; i++) blocks.push({ t: 'b', x: 15 + i * 30, y: 135 });
    const s = sim(blocks, { mode: 'ship', y: 60 });
    run(s, 300, () => 1);
    expect(s.dead).toBe(false);
    expect(s.players[0].y).toBeCloseTo(105, 3);
  });
  it('spike hitbox (6x12) is smaller than the drawn triangle', () => {
    // a spike whose drawn tile overlaps the cube by 8 units horizontally but whose hitbox does not
    const s1 = sim([{ t: 'k', x: 15 + 15 + 15 + 4, y: 15 }], { x: 0 });
    run(s1, 1);
    expect(s1.dead).toBe(false);
    const s2 = sim([{ t: 'k', x: 60, y: 15 }]);
    run(s2, 60);
    expect(s2.dead).toBe(true);
  });
  it('small spike only hurts near its base', () => {
    const s = sim([{ t: 'ks', x: 100, y: 15 }]);
    run(s, 200, tap());
    expect(s.dead).toBe(false);
  });
  it('saws use a circular hitbox', () => {
    const s = sim([{ t: 'saw1', x: 200, y: 15 }]);
    run(s, 200);
    expect(s.dead).toBe(true);
    const s2 = sim([{ t: 'saw3', x: 200, y: 100 }]);
    run(s2, 200);
    expect(s2.dead).toBe(false);
  });
});

describe('game modes', () => {
  it('ship rises while held, falls when released, speed capped', () => {
    const s = sim([], { mode: 'ship', y: 150 });
    s.players[0].floor = 0; s.players[0].ceil = 300;
    const up = run(s, 60, () => 1);
    expect(up[59].y).toBeGreaterThan(150);
    expect(Math.max(...up.map(t => t.vy))).toBeLessThanOrEqual(8);
    const dn = run(s, 120, () => 0);
    expect(dn[119].vy).toBeGreaterThanOrEqual(-6.4);
    expect(dn[119].vy).toBeLessThan(0);
  });
  it('ball flips gravity on press and rolls to the ceiling', () => {
    const s = sim([{ t: 'm_ball', x: 20, y: 45 }]);
    run(s, 10);
    expect(s.players[0].mode).toBe('ball');
    run(s, 200, tap());
    expect(s.players[0].flip).toBe(-1);
    expect(s.players[0].y).toBeCloseTo(240 - 15, 3);
  });
  it('ufo jumps once per press (holding does not repeat)', () => {
    const s = sim([{ t: 'm_ufo', x: 20, y: 45 }]);
    run(s, 10);
    run(s, 480, () => 1);
    expect(s.jumps).toBe(1);
    run(s, 1);
    const tr = run(s, 240, tap());
    expect(maxY(tr) - tr[0].y).toBeGreaterThan(30);
  });
  it('wave moves at 45 degrees, mini wave at 2:1', () => {
    const s = sim([], { mode: 'wave', y: 100 });
    s.players[0].floor = 0; s.players[0].ceil = 300;
    const a = s.players[0].y; run(s, 24, () => 1);
    const dx = SPEEDS[1] / TPS * 24;
    expect(s.players[0].y - a).toBeCloseTo(dx, 3);
    const m = sim([], { mode: 'wave', y: 100, mini: true });
    m.players[0].floor = 0; m.players[0].ceil = 300;
    run(m, 24, () => 0);
    expect(100 - m.players[0].y).toBeCloseTo(dx * 2, 3);
  });
  it('robot jumps higher the longer you hold', () => {
    const t1 = maxY(run(sim([], { mode: 'robot' }), 240, tap(4)));
    const t2 = maxY(run(sim([], { mode: 'robot' }), 240, () => 1));
    expect(t2 - 15).toBeGreaterThan(90);
    expect(t1).toBeLessThan(t2 - 40);
  });
  it('spider teleports instantly to the ceiling', () => {
    const s = sim([{ t: 'm_spider', x: 20, y: 45 }]);
    run(s, 30);
    run(s, 1, () => 1);
    expect(s.players[0].y).toBeCloseTo(240 - 13.5, 3);
    expect(s.players[0].flip).toBe(-1);
  });
  it('spider teleport stops at a block above', () => {
    const s = sim([{ t: 'm_spider', x: 20, y: 45 }, { t: 'b', x: 15, y: 105 }, { t: 'b', x: 45, y: 105 }, { t: 'b', x: 75, y: 105 }]);
    run(s, 30);
    run(s, 1, () => 1);
    expect(s.players[0].y).toBeCloseTo(90 - 13.5, 3);
  });
  it('swing flips gravity on each press', () => {
    const s = sim([{ t: 'm_swing', x: 20, y: 45 }]);
    run(s, 10);
    run(s, 2, tap());
    expect(s.players[0].flip).toBe(-1);
    run(s, 60);
    run(s, 2, tap());
    expect(s.players[0].flip).toBe(1);
  });
  it('every mode portal switches mode', () => {
    for (const m of ['cube', 'ship', 'ball', 'ufo', 'wave', 'robot', 'spider', 'swing'] as Mode[]) {
      const s = sim([{ t: 'm_' + m, x: 60, y: 45 }], { mode: m === 'cube' ? 'ship' : 'cube' });
      run(s, 60);
      expect(s.players[0].mode).toBe(m);
    }
  });
});

describe('orbs', () => {
  // cube jumps at step 0; the orb sits at the apex
  const apexOrb = (t: string, a?: number): LObj => ({ t, x: 67 + 15, y: 80, a });
  const withOrb = (t: string, a?: number) => {
    const s = sim([apexOrb(t, a)], undefined, { endX: 100000 });
    // press, release, press again at apex and hold
    const tr = run(s, 300, i => i < 1 || (i >= 50 && i < 200));
    return { s, tr };
  };
  it('yellow orb gives a full jump', () => {
    const { tr } = withOrb('oy');
    expect(maxY(tr)).toBeGreaterThan(80 + 55);
  });
  it('pink orb is weaker, red orb stronger', () => {
    const y = maxY(withOrb('oy').tr), p = maxY(withOrb('op').tr), r = maxY(withOrb('or').tr);
    expect(p).toBeLessThan(y); expect(r).toBeGreaterThan(y);
  });
  it('blue orb flips gravity', () => {
    const { s } = withOrb('ob');
    expect(s.players[0].flip).toBe(-1);
  });
  it('green orb flips gravity and jumps', () => {
    const { s, tr } = withOrb('og');
    expect(s.players[0].flip).toBe(-1);
    expect(minY(tr.slice(55, 120))).toBeLessThan(70);
  });
  it('black orb slams down', () => {
    const { tr } = withOrb('ok');
    const i = tr.findIndex((t, k) => k > 50 && t.vy < -14);
    expect(i).toBeGreaterThan(0);
  });
  it('dash orb moves in a straight line while held', () => {
    const { tr } = withOrb('odg', 0);
    const ys = tr.slice(70, 190).map(t => t.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.001);
  });
  it('gravity dash orb flips gravity then dashes', () => {
    const { s } = withOrb('odp', 0);
    expect(s.players[0].flip).toBe(-1);
  });
  it('orbs need a click (holding through the jump does not trigger)', () => {
    const s = sim([apexOrb('oy')]);
    const tr = run(s, 120, () => 1);
    expect(maxY(tr)).toBeLessThan(85);
  });
});

describe('pads', () => {
  const pad = (t: string) => { const s = sim([{ t, x: 60, y: 15 }]); return { s, tr: run(s, 300) }; };
  it('yellow pad launches ~4.4 blocks', () => {
    const h = (maxY(pad('py').tr) - 15) / 30;
    expect(h).toBeGreaterThan(4); expect(h).toBeLessThan(4.8);
  });
  it('pink < yellow < red', () => {
    const p = maxY(pad('pp').tr), y = maxY(pad('py').tr), r = maxY(pad('pr').tr);
    expect(p).toBeLessThan(y); expect(r).toBeGreaterThan(y);
  });
  it('blue pad flips gravity', () => {
    const s = sim([{ t: 'pb', x: 60, y: 15 }], { mode: 'ball' });
    s.players[0].ceil = 240;
    run(s, 200);
    expect(s.players[0].flip).toBe(-1);
    expect(s.players[0].y).toBeCloseTo(225, 3);
  });
});

describe('portals', () => {
  it('gravity portals', () => {
    const s = sim([{ t: 'm_ship', x: 30, y: 45 }, { t: 'g_f', x: 120, y: 30 }]);
    run(s, 120);
    expect(s.players[0].flip).toBe(-1);
    const s2 = sim([{ t: 'm_ship', x: 30, y: 45 }, { t: 'g_f', x: 120, y: 30 }, { t: 'g_n', x: 400, y: 285 }]);
    run(s2, 400);
    void 0;
    expect(s2.players[0].flip).toBe(1);
  });
  it('size portals', () => {
    const s = sim([{ t: 'z_mini', x: 60, y: 30 }]);
    run(s, 60);
    expect(s.players[0].mini).toBe(true);
    const s2 = sim([{ t: 'z_norm', x: 60, y: 30 }], { mini: true });
    run(s2, 60);
    expect(s2.players[0].mini).toBe(false);
  });
  it('mirror portals', () => {
    const s = sim([{ t: 'mi_on', x: 60, y: 30 }, { t: 'mi_off', x: 200, y: 30 }]);
    run(s, 60); expect(s.mirror).toBe(1);
    run(s, 120); expect(s.mirror).toBe(0);
  });
  it('dual portal adds a mirrored second player sharing input', () => {
    const s = sim([{ t: 'du_on', x: 60, y: 45 }, { t: 'du_off', x: 600, y: 45 }]);
    run(s, 60);
    expect(s.players.length).toBe(2);
    expect(s.players[1].flip).toBe(-1);
    run(s, 80);
    expect(s.players[1].y).toBeCloseTo(270 - 15, 3);
    run(s, 2, () => 1);
    expect(s.players[0].vy).toBeGreaterThan(0);
    expect(s.players[1].vy).toBeLessThan(0);
    run(s, 300);
    expect(s.players.length).toBe(1);
  });
});

describe('triggers', () => {
  it('move trigger moves a group and its collision', () => {
    // a block in group 1 sits in the cube's path, a move trigger lifts it away first
    const s = sim([{ t: 'b', x: 300, y: 15, g: [1] }, { t: 'tr_move', x: 30, y: 200, tg: 1, dx: 0, dy: 120, dur: 0.3 }]);
    run(s, 300);
    expect(s.dead).toBe(false);
    const s2 = sim([{ t: 'b', x: 300, y: 15, g: [1] }]);
    run(s2, 300);
    expect(s2.dead).toBe(true);
  });
  it('triggers activate when the player passes them', () => {
    const s = sim([{ t: 'tr_color', x: 100, y: 200, ch: 'bg', c: [255, 0, 0], dur: 1 }, { t: 'tr_alpha', x: 50, y: 200, tg: 2, op: 0, dur: 0.5 }, { t: 'tr_pulse', x: 150, y: 200, ch: 'gr', c: [255, 255, 255], dur: 0.2 }]);
    run(s, 150);
    expect(s.trigAct[0]).toBeGreaterThan(0); // alpha at x=50 (sorted first)
    expect(s.trigAct[1]).toBeGreaterThan(s.trigAct[0]);
    expect(s.trigAct[2]).toBeGreaterThan(s.trigAct[1]);
  });
  it('start position pre-applies earlier triggers', () => {
    const s = sim([{ t: 'tr_move', x: 30, y: 200, tg: 1, dy: 60, dur: 1 }, { t: 'b', x: 900, y: 15, g: [1] }], { x: 600, mode: 'ship', y: 100 });
    expect(s.groupOff[1].y).toBe(60);
  });
});

describe('determinism', () => {
  it('clone continues identically', () => {
    const s = sim([{ t: 'k', x: 400, y: 15 }, { t: 'm_ship', x: 800, y: 45 }]);
    run(s, 100);
    const c = s.clone();
    const a = run(s, 400, i => (i % 50) < 20), b = run(c, 400, i => (i % 50) < 20);
    expect(a).toEqual(b);
  });
});

describe('cube spin setting', () => {
  it('90-degree mode turns the cube a quarter turn per normal jump and lands flat', () => {
    Sim.spin = 0.5;
    try {
      const s = sim();
      run(s, 200, tap());
      expect(Math.abs(s.players[0].rot)).toBe(90);
    } finally { Sim.spin = 1; }
  });
  it('GD mode turns ~180 degrees per normal jump', () => {
    const s = sim();
    run(s, 200, tap());
    expect(Math.abs(s.players[0].rot)).toBe(180);
  });
});

describe('coins', () => {
  it('a coin on the path is collected and recorded by index', () => {
    const s = sim([{ t: 'coin', x: 200, y: 15 }, { t: 'coin', x: 400, y: 200 }]);
    s.ev = [];
    run(s, 240);
    expect(s.coins).toBe(1);               // first coin only; the second is out of reach
    expect(s.ev.some(e => e.type === 'coin')).toBe(true);
  });
  it('coins survive a checkpoint clone but not a restart', () => {
    const s = sim([{ t: 'coin', x: 100, y: 15 }]);
    run(s, 120);
    expect(s.clone().coins).toBe(1);
    expect(new Sim(s.C).coins).toBe(0);
  });
  it('the bot proves a raised coin is collectible (needs a jump at the right time)', async () => {
    const { solve, replay } = await import('../src/engine/solver');
    const C = compile(lvl([{ t: 'coin', x: 600, y: 75 }], { endX: 1200 }));
    const plain = solve(C, 8);
    expect(plain.ok).toBe(true);
    expect(replay(C, plain).coins).toBe(0);  // releasing all the way misses it
    const sol = solve(C, 8, 3_000_000, 1);
    expect(sol.ok).toBe(true);
    expect(replay(C, sol).coins).toBe(1);
  });
});

describe('GD-style triggers and portals', () => {
  const wall = (x: number, g: number): LObj[] => [0, 1, 2, 3].map(r => ({ t: 'b', x, y: 15 + r * 30, g: [g] }));
  it('toggle trigger hides a group and removes its collision', () => {
    const s = sim([...wall(300, 3), { t: 'tr_toggle', x: 60, y: 200, tg: 3, on: false }]);
    run(s, 300); expect(s.dead).toBe(false);
    const s2 = sim([...wall(300, 3), { t: 'tr_toggle', x: 60, y: 200, tg: 3, on: false }, { t: 'tr_toggle', x: 120, y: 200, tg: 3, on: true }]);
    run(s2, 300); expect(s2.dead).toBe(true);
  });
  it('spawn trigger fires spawn-only triggers after a delay', () => {
    const objs: LObj[] = [...wall(400, 4),
      { t: 'tr_toggle', x: 5000, y: 200, tg: 4, on: false, sp: true, g: [9] },
      { t: 'tr_spawn', x: 60, y: 200, tg: 9, delay: 0.5 }];
    const s = sim(objs);
    run(s, 60);
    expect(s.trigAct[1]).toBe(-1);                 // toggle (x=5000) not fired by x
    run(s, 300);
    expect(s.trigAct[1]).toBeGreaterThan(0);
    expect(s.dead).toBe(false);
  });
  it('stop trigger freezes a move', () => {
    const s = sim([{ t: 'b', x: 900, y: 300, g: [5] }, { t: 'tr_move', x: 30, y: 200, tg: 5, dy: 120, dur: 1 }, { t: 'tr_stop', x: 30 + 311.58 * 0.25, y: 200, tg: 5 }]);
    run(s, 480);
    const o = s.C.objs[0];
    expect(o.oy).toBeGreaterThan(5); expect(o.oy).toBeLessThan(60);
  });
  it('rotate trigger orbits a group around its pivot (collision follows)', () => {
    // a saw at 90 deg from the pivot swings down into the path
    const s = sim([{ t: 'saw2', x: 400, y: 100, g: [6] }, { t: 'tr_rotate', x: 30, y: 200, tg: 6, deg: 90, dur: 0.2, rx: 400, ry: 15 + 85 - 70 }]);
    run(s, 400);
    expect(s.dead).toBe(true);
  });
  it('green gravity portal toggles gravity each time', () => {
    const s = sim([{ t: 'm_ship', x: 30, y: 45 }, { t: 'g_t', x: 150, y: 30 }]);
    run(s, 160); expect(s.players[0].flip).toBe(-1);
  });
  it('teleport portal moves the player to its target height', () => {
    const s = sim([{ t: 'm_ship', x: 30, y: 45 }, { t: 'tp_in', x: 200, y: 30, ty: 240 }]);
    s.ev = [];
    run(s, 150);
    expect(s.players[0].y).toBeGreaterThan(200);
    expect(s.ev.some(e => e.type === 'teleport')).toBe(true);
  });
});
