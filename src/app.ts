// Shared app state (kept free of imports to avoid cycles).
import type { Play } from './game/play';
import type { LevelData } from './levels/types';

export interface EditorLike { frame(dt: number): void; render(c: CanvasRenderingContext2D, W: number, H: number, dpr: number): void; show(): void }

export const app = {
  play: null as Play | null,
  demo: null as Play | null,
  editor: null as EditorLike | null,
  menuMusic: false,
  menuPlaying: false,
  exitPlay: null as (() => void) | null,
  openEditor: (_l: LevelData | null) => { /* set in main */ },
  /** called with newly earned achievements (UI shows toasts) */
  achieved: (_list: { id: string; name: string; desc: string; reward?: string }[]) => { /* set in screens */ }
};
