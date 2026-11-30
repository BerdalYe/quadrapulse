// Same inputs give the same result at 60 Hz, 144 Hz and with irregular frame times.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compile, Sim } from '../src/engine/sim';
import { advance } from '../src/engine/loop';
import { unrle } from '../src/engine/solver';
import { LEVELS } from '../src/levels';

function runAt(fps: number | 'jitter', levelIdx = 1) {
  const L = LEVELS[levelIdx];
  const sol = JSON.parse(readFileSync(`src/levels/data/${L.id}.solution.json`, 'utf8'));
  const inputs = unrle(sol.rle);
  const sim = new Sim(compile(L));
  let acc = 0, frames = 0, seed = 7;
  while (!sim.dead && !sim.done && frames < 200000) {
    let dt: number;
    if (fps === 'jitter') { seed = (seed * 16807) % 2147483647; dt = 1 / 30 + (seed / 2147483647) * (1 / 30); }
    else dt = 1 / fps;
    acc = advance(sim, acc, dt, () => !!inputs[Math.floor(sim.t / sol.K)]);
    frames++;
  }
  return sim;
}

describe('fixed timestep', () => {
  it('60 Hz, 144 Hz and jittery frame times all play identically', () => {
    const a = runAt(60), b = runAt(144), c = runAt('jitter');
    for (const s of [a, b, c]) { expect(s.done).toBe(true); expect(s.dead).toBe(false); }
    expect(b.t).toBe(a.t); expect(c.t).toBe(a.t);
    expect(b.players[0]).toEqual(a.players[0]);
    expect(c.jumps).toBe(a.jumps);
  });
});
