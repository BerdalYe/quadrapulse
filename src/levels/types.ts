import type { Mode } from '../engine/constants';

export type RGB = [number, number, number];
export type Channel = 'bg' | 'gr' | 'line' | 'obj';

/** One object in a level. x, y are the centre in units (30 per block). */
export interface LObj {
  t: string;
  x: number;
  y: number;
  r?: number;          // rotation in quarter turns (clockwise)
  a?: number;          // dash-orb angle in degrees
  g?: number[];        // group ids (for move/alpha triggers)
  // trigger properties
  ch?: Channel;        // colour/pulse channel
  c?: RGB;             // colour
  dur?: number;        // seconds
  tg?: number;         // target group
  dx?: number; dy?: number; // move offset in units
  ease?: 'linear' | 'inout' | 'out';
  op?: number;         // alpha target 0..1
  hold?: number;       // pulse hold seconds
  sp?: boolean;        // spawn-triggered: fires only when a spawn trigger targets one of its groups
  delay?: number;      // spawn delay (s)
  deg?: number;        // rotate trigger degrees
  rx?: number; ry?: number; // rotate pivot (units)
  on?: boolean;        // toggle trigger: show/enable (true) or hide/disable (false)
  str?: number;        // shake strength (units)
  zoom?: number;       // camera zoom factor
  ty?: number;         // teleport portal: destination y
}

export interface SongSection { bars: number; e: number } // e: 0 intro, 1 groove, 2 build, 3 drop, 4 break, 5 outro
export interface SongSpec {
  bpm: number;
  root: number;        // MIDI note of the key root
  seed: number;
  prog: number[];      // scale degrees, one chord per bar (cycled)
  sections: SongSection[];
  lead?: 'square' | 'sawtooth' | 'triangle';
}

export interface LevelData {
  id: string;
  name: string;
  difficulty: string;
  stars?: number;
  song: SongSpec;
  startMode?: Mode;
  startSpeed?: number;
  colors: { bg: RGB; gr: RGB; line?: RGB; obj?: RGB };
  theme?: string;      // visual theme id (see src/render/themes.ts)
  endX: number;
  objs: LObj[];
}
