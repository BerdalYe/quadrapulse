// Physics constants (see docs/RESEARCH.md). 1 block = 30 units, y is UP.
export const U = 30;
export const TPS = 240;              // physics steps per second
export const DT = 1 / TPS;
export const DTS = 0.225;            // GD velocity -> units per step (0.25 * 0.9)
/** Horizontal speed in units/second for speed portals 0.5x, 1x, 2x, 3x, 4x */
export const SPEEDS = [251.16, 311.58, 387.42, 468.0, 576.0];
export const SPEED_NAMES = ['0.5x', '1x', '2x', '3x', '4x'];
/** Cube jump velocity per speed tier */
export const YSTART = [10.620032, 11.180032, 11.420032, 11.230032, 11.230032];
/** Cube gravity per speed tier */
export const CUBEG = [0.940199, 0.958199, 0.957199, 0.961199, 0.961199];
export const GFLY = 0.958199;
export const MAXY = 1500;
export const TERMINAL = 15;

export type Mode = 'cube' | 'ship' | 'ball' | 'ufo' | 'wave' | 'robot' | 'spider' | 'swing';
export const MODES: Mode[] = ['cube', 'ship', 'ball', 'ufo', 'wave', 'robot', 'spider', 'swing'];
export const FLY: Record<string, boolean> = { ship: true, ufo: true, wave: true, swing: true };
export const CEILSLIDE: Record<string, boolean> = { ship: true, ufo: true, wave: true, swing: true };
export const BOUNDS: Record<string, number> = { ship: 300, ufo: 300, wave: 300, swing: 300, ball: 240, spider: 240 };
