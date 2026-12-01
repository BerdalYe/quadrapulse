import type { LevelData } from './types';
import order from './data/order.json';

// every level JSON in data/ (solutions excluded), ordered by data/order.json (the difficulty curve)
const files = import.meta.glob('./data/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const byId = new Map<string, LevelData>();
for (const [path, data] of Object.entries(files)) {
  if (path.includes('solution') || path.endsWith('order.json')) continue;
  const L = data as LevelData;
  byId.set(L.id, L);
}
export const LEVELS: LevelData[] = (order as string[]).map(id => byId.get(id)!).filter(Boolean);

const sols = import.meta.glob('./data/*.solution.json', { eager: true, import: 'default' }) as Record<string, { K: number; rle: number[]; coinsRle: number[] | null }>;
export function solutionFor(id: string) { return sols[`./data/${id}.solution.json`]; }
