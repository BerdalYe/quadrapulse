// Local save (localStorage) + custom songs (IndexedDB) + export/import.
import type { LevelData } from '../levels/types';

export interface LevelProgress { best: number; practice: number; attempts: number; jumps: number; completed: boolean; time: number; coins: number }
export interface SongSetting { name: string; bpm: number; offset: number }
export interface SaveData {
  version: 1;
  levels: Record<string, LevelProgress>;
  icon: { shape: number; c1: string; c2: string; glow: boolean; trail: string; death: string };
  settings: { music: number; sfx: number; fps: boolean; hitboxes: boolean; particles: boolean; spin: '90' | 'gd'; lowDetail: boolean;
    decimals: boolean; hideAttempts: boolean; hidePracticeBtns: boolean; noShake: boolean; deathFx: boolean; autoCheckpoints: boolean; musicOffsetMs: number };
  songs: Record<string, SongSetting>;      // custom song settings per level id (audio data lives in IndexedDB)
  custom: Record<string, LevelData>;       // editor levels
  stats: { attempts: number; jumps: number; completed: number; practiceClears: number; editorSaves: number; closeCalls: number; firstTry: number; deaths: number; playTime: number };
  achievements: Record<string, number>;
}

const KEY = 'quadrapulse-save-v1';

export function defaultSave(): SaveData {
  return {
    version: 1, levels: {}, icon: { shape: 0, c1: '#7dff3a', c2: '#3af2ff', glow: true, trail: 'ribbon', death: 'shatter' },
    settings: { music: 0.8, sfx: 0.8, fps: false, hitboxes: false, particles: true, spin: '90', lowDetail: false,
      decimals: false, hideAttempts: false, hidePracticeBtns: false, noShake: false, deathFx: true, autoCheckpoints: false, musicOffsetMs: 0 },
    songs: {}, custom: {}, achievements: {}, stats: { attempts: 0, jumps: 0, completed: 0, practiceClears: 0, editorSaves: 0, closeCalls: 0, firstTry: 0, deaths: 0, playTime: 0 }
  };
}

function merge(base: SaveData, d: Partial<SaveData>): SaveData {
  return {
    ...base, ...d,
    icon: { ...base.icon, ...(d.icon || {}) },
    settings: { ...base.settings, ...(d.settings || {}) },
    stats: { ...base.stats, ...(d.stats || {}) },
    levels: Object.fromEntries(Object.entries(d.levels || {}).map(([k, v]) => [k, Object.assign({ coins: 0 }, v as LevelProgress)])),
    songs: { ...(d.songs || {}) }, custom: { ...(d.custom || {}) }, achievements: { ...(d.achievements || {}) }, version: 1
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return merge(defaultSave(), JSON.parse(raw));
  } catch { /* storage unavailable */ }
  return defaultSave();
}

export const save: SaveData = loadSave();

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked */ }
}

export function progress(id: string): LevelProgress {
  return save.levels[id] || (save.levels[id] = { best: 0, practice: 0, attempts: 0, jumps: 0, completed: false, time: 0, coins: 0 });
}

export function exportSave(): string { return JSON.stringify(save, null, 1); }
export function importSave(text: string) {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object' || !('levels' in d)) throw new Error('Not a QuadraPulse save file');
  const m = merge(defaultSave(), d);
  for (const k of Object.keys(save)) delete (save as any)[k];
  Object.assign(save, m);
  persist();
}

// ------------------------------------------------ IndexedDB for custom song files
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('quadrapulse-songs', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('songs');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function putSong(id: string, data: ArrayBuffer) {
  const d = await db();
  await new Promise<void>((res, rej) => { const tx = d.transaction('songs', 'readwrite'); tx.objectStore('songs').put(data, id); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
export async function getSong(id: string): Promise<ArrayBuffer | null> {
  try {
    const d = await db();
    return await new Promise((res, rej) => { const r = d.transaction('songs').objectStore('songs').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); });
  } catch { return null; }
}
export async function delSong(id: string) {
  const d = await db();
  await new Promise<void>((res) => { const tx = d.transaction('songs', 'readwrite'); tx.objectStore('songs').delete(id); tx.oncomplete = () => res(); tx.onerror = () => res(); });
}
