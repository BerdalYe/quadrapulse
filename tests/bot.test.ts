// Proves every main level can be beaten: replays the recorded inputs AND re-solves from scratch.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compile } from '../src/engine/sim';
import { solve, replay, unrle } from '../src/engine/solver';
import { TPS } from '../src/engine/constants';
import { LEVELS } from '../src/levels';
import { designs } from '../src/levels/designs';

it('ships 10 main levels', () => { expect(LEVELS.length).toBe(10); });

describe.each(LEVELS.map(l => [l.id, l] as const))('level %s', (id, L) => {
  const C = compile(L);
  it('recorded bot inputs beat the level and pass through every portal', () => {
    const sol = JSON.parse(readFileSync(`src/levels/data/${id}.solution.json`, 'utf8'));
    const end = replay(C, { K: sol.K, inputs: unrle(sol.rle) });
    expect(end.dead).toBe(false);
    expect(end.done).toBe(true);
    const missed = C.objs.filter(o => o.k === 'portal' && !end.used[o.i]);
    expect(missed.map(o => o.t)).toEqual([]);
    const secs = end.t / TPS;
    expect(secs).toBeGreaterThanOrEqual(60);
    expect(secs).toBeLessThanOrEqual(90);
  });
  it('has 3 coins and a recorded winning run that collects all of them', () => {
    expect(C.coinIds.length).toBe(3);
    const sol = JSON.parse(readFileSync(`src/levels/data/${id}.solution.json`, 'utf8'));
    expect(sol.coinsRle).toBeTruthy();
    const end = replay(C, { K: sol.K, inputs: unrle(sol.coinsRle) });
    expect(end.done).toBe(true);
    expect(end.coins).toBe(7);
  });
  it('bot can solve it from scratch with human-scale timing (inputs change at most 30x/s)', () => {
    const sol = solve(C, 8);
    expect(sol.ok).toBe(true);
  });
  it('JSON matches the design source', () => {
    const fresh = designs.map(d => d()).find(d => d.id === id);
    expect(JSON.parse(JSON.stringify(fresh))).toEqual(L);
  });
});
