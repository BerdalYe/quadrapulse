// Progression: stars + coins + achievements unlock cosmetics. All names and rules are our own.
import { save, persist } from '../save/save';
import { LEVELS } from '../levels';

export type UnlockKind = 'shape' | 'color' | 'trail' | 'death';
export interface Req { stars?: number; coins?: number; ach?: string }
export interface Unlock { kind: UnlockKind; id: string | number; name: string; req: Req }

export const COLORS = ['#7dff3a', '#3af2ff', '#ff5ad1', '#ffe23c', '#ff8a2a', '#ff3c3c', '#a35aff', '#3c7dff',
  '#ffffff', '#20e0a0', '#ffb4e6', '#9cff9c', '#ffd27a', '#5a5a7a', '#202030', '#00b0ff', '#c0ff00', '#ff0080', '#8a2be2', '#00ffa2'];
export const TRAILS: { id: string; name: string }[] = [
  { id: 'ribbon', name: 'Ribbon' }, { id: 'spark', name: 'Sparks' }, { id: 'rainbow', name: 'Spectrum' }, { id: 'fire', name: 'Ember' }, { id: 'pixel', name: 'Pixels' }
];
export const DEATHS: { id: string; name: string }[] = [
  { id: 'shatter', name: 'Shatter' }, { id: 'nova', name: 'Nova' }, { id: 'pixel', name: 'Pixel burst' }, { id: 'vortex', name: 'Vortex' }
];

export interface Achievement { id: string; name: string; desc: string; test: (s: Snapshot) => boolean; reward?: string }
export interface Snapshot {
  stars: number; coins: number; completed: number; completedIds: Set<string>; attempts: number; jumps: number;
  practiceClears: number; editorSaves: number; closeCalls: number; firstTry: number; byDiff: Record<string, number>;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-clear', name: 'Lift-off', desc: 'Complete any level', test: s => s.completed >= 1, reward: 'color:8' },
  { id: 'easy', name: 'Warm-up Act', desc: 'Complete an Easy level', test: s => (s.byDiff.Easy || 0) >= 1, reward: 'shape:3' },
  { id: 'normal', name: 'In the Groove', desc: 'Complete a Normal level', test: s => (s.byDiff.Normal || 0) >= 1, reward: 'shape:4' },
  { id: 'hard', name: 'Heat Check', desc: 'Complete a Hard level', test: s => (s.byDiff.Hard || 0) >= 1, reward: 'trail:spark' },
  { id: 'harder', name: 'Overclocked', desc: 'Complete a Harder level', test: s => (s.byDiff.Harder || 0) >= 1, reward: 'death:nova' },
  { id: 'insane', name: 'Redline', desc: 'Complete an Insane level', test: s => (s.byDiff.Insane || 0) >= 1, reward: 'shape:11' },
  { id: 'all', name: 'Full Spectrum', desc: 'Complete all 10 main levels', test: s => LEVELS.every(l => s.completedIds.has(l.id)), reward: 'trail:rainbow' },
  { id: 'coin1', name: 'Shiny', desc: 'Collect your first coin', test: s => s.coins >= 1, reward: 'color:16' },
  { id: 'coin10', name: 'Treasure Hunter', desc: 'Collect 10 coins', test: s => s.coins >= 10, reward: 'trail:fire' },
  { id: 'coin30', name: 'Every Last One', desc: 'Collect all 30 coins', test: s => s.coins >= 30, reward: 'death:vortex' },
  { id: 'att100', name: 'Persistent', desc: 'Make 100 attempts', test: s => s.attempts >= 100, reward: 'color:13' },
  { id: 'att1000', name: 'Unbreakable', desc: 'Make 1000 attempts', test: s => s.attempts >= 1000, reward: 'shape:10' },
  { id: 'jump500', name: 'Bouncy', desc: 'Jump 500 times', test: s => s.jumps >= 500, reward: 'color:17' },
  { id: 'jump5000', name: 'Spring Loaded', desc: 'Jump 5000 times', test: s => s.jumps >= 5000, reward: 'trail:pixel' },
  { id: 'practice', name: 'Rehearsal', desc: 'Complete a level in practice mode', test: s => s.practiceClears >= 1, reward: 'color:9' },
  { id: 'editor', name: 'Architect', desc: 'Save a level in the editor', test: s => s.editorSaves >= 1, reward: 'shape:7' },
  { id: 'close', name: 'So Close', desc: 'Crash at 95% or more', test: s => s.closeCalls >= 1, reward: 'color:18' },
  { id: 'first-try', name: 'Sight-read', desc: 'Complete a level on your first attempt', test: s => s.firstTry >= 1, reward: 'death:pixel' },
  { id: 'stars20', name: 'Starstruck', desc: 'Earn 20 stars', test: s => s.stars >= 20, reward: 'color:19' },
  { id: 'stars50', name: 'Constellation', desc: 'Earn every star', test: s => s.stars >= LEVELS.reduce((a, l) => a + (l.stars || 0), 0), reward: 'shape:9' }
];

/** everything that can be unlocked, with what it needs (rewards from achievements are added below) */
export const UNLOCKS: Unlock[] = (() => {
  const u: Unlock[] = [];
  const shapeStars = [0, 0, 0, -1, -1, 6, 12, -1, 18, -1, -1, -1];
  const shapeNames = ['Core', 'Grin', 'Diamond', 'Ring', 'Plus', 'Stripes', 'Peak', 'Grid', 'Visor', 'Cross', 'Star', 'Checker'];
  shapeStars.forEach((st, i) => u.push({ kind: 'shape', id: i, name: shapeNames[i], req: st >= 0 ? { stars: st } : {} }));
  COLORS.forEach((c, i) => u.push({ kind: 'color', id: i, name: c, req: i < 8 ? {} : i === 10 ? { stars: 4 } : i === 11 ? { stars: 9 } : i === 12 ? { coins: 3 } : i === 14 ? { coins: 6 } : i === 15 ? { stars: 14 } : {} }));
  TRAILS.forEach((t, i) => u.push({ kind: 'trail', id: t.id, name: t.name, req: i === 0 ? {} : {} }));
  DEATHS.forEach((d, i) => u.push({ kind: 'death', id: d.id, name: d.name, req: i === 0 ? {} : {} }));
  for (const a of ACHIEVEMENTS) if (a.reward) {
    const [k, v] = a.reward.split(':');
    const item = u.find(x => x.kind === k && String(x.id) === v);
    if (item) item.req = { ach: a.id };
  }
  return u;
})();

export function snapshot(): Snapshot {
  let stars = 0, coins = 0, completed = 0;
  const completedIds = new Set<string>(), byDiff: Record<string, number> = {};
  for (const L of LEVELS) {
    const p = save.levels[L.id];
    if (!p) continue;
    if (p.completed) { stars += L.stars || 0; completed++; completedIds.add(L.id); byDiff[L.difficulty] = (byDiff[L.difficulty] || 0) + 1; }
    coins += popcount(p.coins || 0);
  }
  const st = save.stats;
  return { stars, coins, completed, completedIds, attempts: st.attempts, jumps: st.jumps, practiceClears: st.practiceClears || 0,
    editorSaves: st.editorSaves || 0, closeCalls: st.closeCalls || 0, firstTry: st.firstTry || 0, byDiff };
}
export const maxStars = () => LEVELS.reduce((a, l) => a + (l.stars || 0), 0);
export const maxCoins = () => LEVELS.length * 3;
export function popcount(n: number) { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; }

export function isUnlocked(item: Unlock, s = snapshot()): boolean {
  const r = item.req;
  if (r.stars != null && s.stars < r.stars) return false;
  if (r.coins != null && s.coins < r.coins) return false;
  if (r.ach && !save.achievements[r.ach]) return false;
  return true;
}
export function reqText(r: Req): string {
  if (r.ach) { const a = ACHIEVEMENTS.find(x => x.id === r.ach); return a ? `Achievement: ${a.name} (${a.desc})` : 'Achievement'; }
  if (r.stars) return `${r.stars} ★`;
  if (r.coins) return `${r.coins} coins`;
  return 'Unlocked';
}

/** Check achievements; returns the ones newly earned (and records them). */
export function checkAchievements(): Achievement[] {
  const s = snapshot();
  const fresh: Achievement[] = [];
  for (const a of ACHIEVEMENTS) if (!save.achievements[a.id] && a.test(s)) { save.achievements[a.id] = Date.now(); fresh.push(a); }
  if (fresh.length) persist();
  return fresh;
}
