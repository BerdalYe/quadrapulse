// Object table: hitboxes in units, offsets (dx, dy) for rotation 0 relative to the cell centre.
export type Kind = 'solid' | 'haz' | 'saw' | 'orb' | 'pad' | 'portal' | 'trigger' | 'deco' | 'coin';

export interface ObjDef {
  k: Kind; w?: number; h?: number; dx?: number; dy?: number; R?: number; hr?: number;
  name: string; cat: string;
}

const P = (name: string, w = 34, h = 86): ObjDef => ({ k: 'portal', w, h, name, cat: 'Portals' });
const O = (name: string): ObjDef => ({ k: 'orb', w: 36, h: 36, name, cat: 'Orbs' });
const T = (name: string): ObjDef => ({ k: 'trigger', name, cat: 'Triggers' });

export const DEF: Record<string, ObjDef> = {
  b: { k: 'solid', w: 30, h: 30, name: 'Block', cat: 'Blocks' },
  sl: { k: 'solid', w: 30, h: 15, dy: 7.5, name: 'Slab', cat: 'Blocks' },
  k: { k: 'haz', w: 6, h: 12, name: 'Spike', cat: 'Hazards' },
  ks: { k: 'haz', w: 6, h: 5.6, dy: -7.5, name: 'Small spike', cat: 'Hazards' },
  saw1: { k: 'saw', R: 42, hr: 32.3, name: 'Saw (large)', cat: 'Hazards' },
  saw2: { k: 'saw', R: 27, hr: 21.6, name: 'Saw (medium)', cat: 'Hazards' },
  saw3: { k: 'saw', R: 16, hr: 12, name: 'Saw (small)', cat: 'Hazards' },
  oy: O('Yellow orb'), op: O('Pink orb'), or: O('Red orb'), ob: O('Blue orb'), og: O('Green orb'), ok: O('Black orb'),
  odg: O('Dash orb'), odp: O('Gravity dash orb'),
  py: { k: 'pad', w: 25, h: 4, dy: -13, name: 'Yellow pad', cat: 'Pads' },
  pp: { k: 'pad', w: 25, h: 5, dy: -12.5, name: 'Pink pad', cat: 'Pads' },
  pr: { k: 'pad', w: 29, h: 7, dy: -11.5, name: 'Red pad', cat: 'Pads' },
  pb: { k: 'pad', w: 25, h: 6, dy: -12, name: 'Blue pad', cat: 'Pads' },
  m_cube: P('Cube portal'), m_ship: P('Ship portal'), m_ball: P('Ball portal'), m_ufo: P('UFO portal'),
  m_wave: P('Wave portal'), m_robot: P('Robot portal'), m_spider: P('Spider portal'), m_swing: P('Swing portal'),
  g_n: P('Gravity: normal', 25, 75), g_f: P('Gravity: flipped', 25, 75),
  z_mini: P('Size: mini', 31, 90), z_norm: P('Size: normal', 31, 90),
  mi_on: P('Mirror on'), mi_off: P('Mirror off'),
  du_on: P('Dual on'), du_off: P('Dual off'),
  spd0: P('Speed 0.5x', 36, 100), spd1: P('Speed 1x', 36, 100), spd2: P('Speed 2x', 36, 100),
  spd3: P('Speed 3x', 36, 100), spd4: P('Speed 4x', 36, 100),
  tr_color: T('Color trigger'), tr_move: T('Move trigger'), tr_pulse: T('Pulse trigger'), tr_alpha: T('Alpha trigger'),
  tr_toggle: T('Toggle trigger'), tr_spawn: T('Spawn trigger'), tr_stop: T('Stop trigger'), tr_rotate: T('Rotate trigger'),
  tr_shake: T('Shake trigger'), tr_zoom: T('Zoom trigger'),
  g_t: P('Gravity: toggle', 25, 75), tp_in: P('Teleport portal', 25, 90),
  coin: { k: 'coin', w: 30, h: 30, name: 'Coin', cat: 'Orbs' },
  deco: { k: 'deco', name: 'Spinning square', cat: 'Deco' },
  d_ring: { k: 'deco', name: 'Ring', cat: 'Deco' },
  d_dia: { k: 'deco', name: 'Diamond', cat: 'Deco' },
  d_star: { k: 'deco', name: 'Sparkle', cat: 'Deco' },
  d_arrow: { k: 'deco', name: 'Chevrons', cat: 'Deco' },
  d_chain: { k: 'deco', name: 'Hanging chain', cat: 'Deco' },
  d_light: { k: 'deco', name: 'Light beam', cat: 'Deco' },
  d_tuft: { k: 'deco', name: 'Surface detail', cat: 'Deco' },
  d_prop: { k: 'deco', name: 'Prop (torch, lamp, plant…)', cat: 'Deco' },
  bgb: { k: 'deco', name: 'Background block', cat: 'Deco' },
  tp_out: { k: 'deco', name: 'Teleport exit (visual)', cat: 'Portals' }
};

/** Orb strength factors (times the cube jump velocity) per mode; d = default */
export const ORBF: Record<string, Record<string, number>> = {
  oy: { d: 1.0, robot: 0.9, ship: 0.7, ufo: 0.7 },
  op: { d: 0.72, ship: 0.37, ufo: 0.42, ball: 0.77, spider: 0.77 },
  or: { d: 1.38, ship: 1.0, ufo: 1.02, ball: 1.34, robot: 1.28, spider: 1.34 },
  og: { d: 1.0, robot: 0.9, ship: 0.7, ufo: 0.7 }
};
/** Pad strength factors (times 16) per mode */
export const PADF: Record<string, Record<string, number>> = {
  py: { d: 1.0, ship: 0.5, ufo: 0.5 },
  pp: { d: 0.65, ship: 0.35, ufo: 0.4, ball: 0.7, spider: 0.7 },
  pr: { d: 1.25, ship: 0.63, ufo: 0.6 }
};

export function rotOff(dx: number, dy: number, r: number): [number, number] {
  switch (r & 3) {
    case 1: return [dy, -dx];
    case 2: return [-dx, -dy];
    case 3: return [-dy, dx];
    default: return [dx, dy];
  }
}
