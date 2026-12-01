import { describe, it, expect, beforeEach } from 'vitest';
import { save, progress, defaultSave } from '../src/save/save';
import { snapshot, checkAchievements, isUnlocked, UNLOCKS, ACHIEVEMENTS, maxStars, maxCoins, popcount } from '../src/game/progress';
import { LEVELS } from '../src/levels';

beforeEach(() => { const d = defaultSave(); for (const k of Object.keys(save)) delete (save as any)[k]; Object.assign(save, d); });

describe('progression', () => {
  it('totals: 10 levels, 30 coins, stars sum', () => {
    expect(maxCoins()).toBe(30);
    expect(maxStars()).toBe(LEVELS.reduce((a, l) => a + (l.stars || 0), 0));
    expect(popcount(0b101)).toBe(2);
  });
  it('stars come from completed levels, coins from owned bitmasks', () => {
    const p = progress(LEVELS[0].id); p.completed = true; p.coins = 0b011;
    const s = snapshot();
    expect(s.stars).toBe(LEVELS[0].stars);
    expect(s.coins).toBe(2);
  });
  it('achievements fire once and unlock their reward', () => {
    const lift = UNLOCKS.find(u => u.req.ach === 'first-clear')!;
    expect(isUnlocked(lift)).toBe(false);
    progress(LEVELS[0].id).completed = true;
    const got = checkAchievements().map(a => a.id);
    expect(got).toContain('first-clear');
    expect(got).toContain('easy');
    expect(isUnlocked(lift)).toBe(true);
    expect(checkAchievements()).toEqual([]);
  });
  it('star-gated items unlock at their threshold', () => {
    const item = UNLOCKS.find(u => u.kind === 'shape' && u.req.stars === 6)!;
    expect(isUnlocked(item)).toBe(false);
    for (const L of LEVELS.slice(0, 2)) progress(L.id).completed = true; // 2 + 3 stars
    expect(isUnlocked(item)).toBe(false);
    progress(LEVELS[2].id).completed = true;                           // + 4 stars
    expect(isUnlocked(item)).toBe(true);
  });
  it('every achievement reward points at a real cosmetic, and starter items are free', () => {
    for (const a of ACHIEVEMENTS) if (a.reward) expect(UNLOCKS.some(u => u.req.ach === a.id)).toBe(true);
    const free = UNLOCKS.filter(u => !u.req.ach && !u.req.stars && !u.req.coins);
    expect(free.filter(u => u.kind === 'shape').length).toBeGreaterThanOrEqual(3);
    expect(free.filter(u => u.kind === 'color').length).toBeGreaterThanOrEqual(8);
  });
});
