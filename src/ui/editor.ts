// Level editor: grid placement of every object and trigger, properties, test play from any point, JSON save/load.
import { h, clearUI, ui, toast, download, pickFile } from './dom';
import { app } from '../app';
import { compile } from '../engine/sim';
import { DEF } from '../engine/objects';
import { SPEEDS, MODES, SPEED_NAMES, type Mode } from '../engine/constants';
import type { LevelData, LObj, RGB } from '../levels/types';
import { World, visualState, PORTAL_COL, ORB_COL, type View } from '../render/renderer';
import { THEME_IDS, THEME_NAMES } from '../render/themes';
import { makeView } from '../game/play';
import { LEVELS } from '../levels';
import { save, persist } from '../save/save';
import { checkAchievements } from '../game/progress';
import { showMenu, startLevel } from './screens';
import { audio } from '../audio/audio';

const TRIG_LBL: Record<string, string> = { tr_color: 'COL', tr_move: 'MOV', tr_pulse: 'PUL', tr_alpha: 'ALP', tr_toggle: 'TOG', tr_spawn: 'SPN', tr_stop: 'STP', tr_rotate: 'ROT', tr_shake: 'SHK', tr_zoom: 'ZOM' };
const CATS = ['Blocks', 'Hazards', 'Orbs', 'Pads', 'Portals', 'Triggers', 'Deco'];
const hex = (c: RGB) => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const rgb = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];

export function newLevel(): LevelData {
  return {
    id: 'custom-' + Date.now().toString(36), name: 'My Level', difficulty: 'Custom', stars: 1,
    song: JSON.parse(JSON.stringify(LEVELS[0].song)), startMode: 'cube', startSpeed: 1,
    colors: { bg: [30, 40, 140], gr: [20, 25, 100], line: [255, 255, 255], obj: [255, 255, 255] }, theme: 'pulse', endX: 900, objs: []
  };
}

type Tool = 'build' | 'edit' | 'delete' | 'pan';

export class Editor {
  level: LevelData;
  camX = -60; camY = -60; zoom = 1;
  tool: Tool = 'build'; cat = 'Blocks'; sel = 'b'; rot = 0;
  selected: LObj | null = null;
  world!: World;
  undoStack: string[] = [];
  testMode: Mode = 'cube'; testSpeed = 1;
  private dirty = true;
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean; id: number } | null = null;
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { d: number; zoom: number } | null = null;
  private lastCell = '';
  private keyHandler: (e: KeyboardEvent) => void;
  private canvas = document.getElementById('game') as HTMLCanvasElement;
  private handlers: [string, any, any][] = [];

  constructor(level: LevelData | null) {
    this.level = level ? JSON.parse(JSON.stringify(level)) : newLevel();
    this.testMode = (this.level.startMode || 'cube') as Mode; this.testSpeed = this.level.startSpeed ?? 1;
    this.keyHandler = e => this.onKey(e);
    this.rebuild();
  }

  rebuild() { this.level.endX = this.endX(); this.world = new World(this.level, compile(this.level)); this.dirty = false; }
  endX() { let m = 600; for (const o of this.level.objs) m = Math.max(m, o.x); return Math.ceil((m + 300) / 30) * 30; }
  snapshot() { this.undoStack.push(JSON.stringify(this.level.objs)); if (this.undoStack.length > 100) this.undoStack.shift(); }
  undo() { const s = this.undoStack.pop(); if (s) { this.level.objs = JSON.parse(s); this.selected = null; this.dirty = true; this.showProps(); } }

  view(): View {
    const W = window.innerWidth, H = window.innerHeight;
    const v = makeView(W, H, Math.min(2, devicePixelRatio || 1));
    v.scale *= this.zoom; v.viewW = W / v.scale; v.viewH = H / v.scale; v.camX = this.camX; v.camY = this.camY;
    return v;
  }
  toWorld(sx: number, sy: number): [number, number] { const v = this.view(); return [this.camX + sx / v.scale, this.camY + (v.H - sy) / v.scale]; }

  // ------------------------------------------------------------ lifecycle
  show() {
    app.editor = this; app.play = null; app.demo = null;
    audio.stop(); app.menuPlaying = false;
    this.attach();
    this.buildUI();
  }
  attach() {
    this.detach();
    const on = (t: any, ev: string, f: any, o?: any) => { t.addEventListener(ev, f, o); this.handlers.push([ev, f, t]); };
    on(window, 'keydown', this.keyHandler);
    on(this.canvas, 'pointerdown', (e: PointerEvent) => this.down(e));
    on(window, 'pointermove', (e: PointerEvent) => this.move(e));
    on(window, 'pointerup', (e: PointerEvent) => this.up(e));
    on(window, 'pointercancel', (e: PointerEvent) => this.up(e));
    on(this.canvas, 'wheel', (e: WheelEvent) => this.wheel(e), { passive: false });
    on(this.canvas, 'contextmenu', (e: Event) => e.preventDefault());
  }
  detach() { for (const [ev, f, t] of this.handlers) t.removeEventListener(ev, f); this.handlers = []; }
  exit() { this.detach(); app.editor = null; showMenu(); }

  // ------------------------------------------------------------ input
  private onKey(e: KeyboardEvent) {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'SELECT') return;
    const step = e.shiftKey ? 300 : 60;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.camX += step;
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.camX -= step;
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') this.camY += step / 2;
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.camY -= step / 2;
    else if (e.code === 'KeyR') this.rotate();
    else if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) this.undo();
    else if (e.code === 'Delete' || e.code === 'Backspace') { if (this.selected) this.removeObj(this.selected); }
    else if (e.code === 'Digit1') this.setTool('build');
    else if (e.code === 'Digit2') this.setTool('edit');
    else if (e.code === 'Digit3') this.setTool('delete');
    else if (e.code === 'Digit4') this.setTool('pan');
    else return;
    e.preventDefault();
  }
  private wheel(e: WheelEvent) {
    e.preventDefault();
    if (e.ctrlKey) { this.setZoom(this.zoom * (e.deltaY > 0 ? 0.9 : 1.1), e.clientX, e.clientY); return; }
    this.camX += (e.deltaX || e.deltaY) / this.view().scale;
  }
  setZoom(z: number, sx = window.innerWidth / 2, sy = window.innerHeight / 2) {
    const [wx, wy] = this.toWorld(sx, sy);
    this.zoom = Math.max(0.35, Math.min(2.5, z));
    const v = this.view();
    this.camX = wx - sx / v.scale; this.camY = wy - (v.H - sy) / v.scale;
  }
  private down(e: PointerEvent) {
    this.canvas.setPointerCapture?.(e.pointerId);
    if (e.pointerType === 'touch') {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom };
        this.drag = null; return;
      }
    }
    const pan = this.tool === 'pan' || e.button === 1 || e.button === 2;
    this.drag = { x: e.clientX, y: e.clientY, cx: this.camX, cy: this.camY, moved: false, id: e.pointerId };
    if (!pan) { this.snapshot(); this.act(e.clientX, e.clientY, true); }
    (this.drag as any).pan = pan;
  }
  private move(e: PointerEvent) {
    if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.setZoom(this.pinch.zoom * d / this.pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
    }
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6) d.moved = true;
    if ((d as any).pan) { const s = this.view().scale; this.camX = d.cx - (e.clientX - d.x) / s; this.camY = d.cy + (e.clientY - d.y) / s; }
    else if (this.tool === 'build' || this.tool === 'delete') this.act(e.clientX, e.clientY, false);
  }
  private up(e: PointerEvent) {
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = null;
    if (this.drag && this.drag.id === e.pointerId) this.drag = null;
    this.lastCell = '';
  }

  cellOf(wx: number, wy: number): [number, number] { return [Math.floor(wx / 30) * 30 + 15, Math.floor(wy / 30) * 30 + 15]; }
  hit(wx: number, wy: number): LObj | null {
    let best: LObj | null = null, bd = 1e9;
    for (const o of this.level.objs) {
      const r = DEF[o.t]?.k === 'saw' ? (DEF[o.t].R ?? 30) : DEF[o.t]?.k === 'portal' ? 40 : 16;
      const d = Math.abs(o.x - wx) + Math.abs(o.y - wy);
      if (Math.abs(o.x - wx) <= (DEF[o.t]?.k === 'portal' ? 18 : r) && Math.abs(o.y - wy) <= r && d < bd) { bd = d; best = o; }
    }
    return best;
  }
  private act(sx: number, sy: number, first: boolean) {
    const [wx, wy] = this.toWorld(sx, sy);
    const [cx, cy] = this.cellOf(wx, wy);
    const key = cx + ',' + cy;
    if (!first && key === this.lastCell) return;
    this.lastCell = key;
    if (this.tool === 'build') {
      if (this.level.objs.some(o => o.x === cx && o.y === cy && o.t === this.sel)) return;
      const o: LObj = { t: this.sel, x: cx, y: cy };
      if (this.rot) o.r = this.rot;
      const k = DEF[this.sel].k;
      if (this.sel === 'tr_color') Object.assign(o, { ch: 'bg', c: [200, 40, 120], dur: 0.5 });
      if (this.sel === 'tr_pulse') Object.assign(o, { ch: 'bg', c: [255, 255, 255], dur: 0.3, hold: 0.05 });
      if (this.sel === 'tr_move') Object.assign(o, { tg: 1, dx: 0, dy: 60, dur: 0.5, ease: 'inout' });
      if (this.sel === 'tr_alpha') Object.assign(o, { tg: 1, op: 0, dur: 0.5 });
      if (this.sel === 'tr_toggle') Object.assign(o, { tg: 1, on: false });
      if (this.sel === 'tr_spawn') Object.assign(o, { tg: 2, delay: 0.5 });
      if (this.sel === 'tr_stop') Object.assign(o, { tg: 1 });
      if (this.sel === 'tr_rotate') Object.assign(o, { tg: 1, deg: 90, dur: 0.5, ease: 'inout', rx: cx, ry: cy });
      if (this.sel === 'tr_shake') Object.assign(o, { str: 4, dur: 0.4 });
      if (this.sel === 'tr_zoom') Object.assign(o, { zoom: 1.2, dur: 0.5, ease: 'inout' });
      if (this.sel === 'tp_in') Object.assign(o, { ty: cy + 120 });
      if (this.sel === 'odg' || this.sel === 'odp') o.a = 0;
      void k;
      this.level.objs.push(o);
      this.selected = o; this.dirty = true;
      if (first) this.showProps();
    } else if (this.tool === 'delete') {
      const o = this.hit(wx, wy); if (o) this.removeObj(o);
    } else if (this.tool === 'edit' && first) {
      this.selected = this.hit(wx, wy); this.showProps();
    }
  }
  removeObj(o: LObj) {
    const i = this.level.objs.indexOf(o);
    if (i >= 0) { this.level.objs.splice(i, 1); this.dirty = true; }
    if (this.selected === o) { this.selected = null; this.showProps(); }
  }
  rotate() {
    if (this.selected && this.tool === 'edit') { this.snapshot(); this.selected.r = ((this.selected.r ?? 0) + 1) & 3; this.dirty = true; this.showProps(); }
    else { this.rot = (this.rot + 1) & 3; this.buildPalette(); }
  }
  setTool(t: Tool) { this.tool = t; this.buildUI(); }

  // ------------------------------------------------------------ UI
  private palEl: HTMLElement | null = null;
  private propsEl: HTMLElement | null = null;
  buildUI() {
    clearUI();
    const toolBtn = (t: Tool, label: string) => h('button', { class: 'btn small' + (this.tool === t ? ' green' : ' gray'), onclick: () => this.setTool(t) }, label);
    const top = h('div', { class: 'ed-top' },
      h('div', { class: 'ed-group' },
        h('button', { class: 'btn small gray', title: 'Exit editor', onclick: () => { if (confirm('Leave the editor? Unsaved changes are lost.')) this.exit(); } }, '←')),
      h('div', { class: 'ed-group' }, toolBtn('build', '✚ Build'), toolBtn('edit', '✎ Edit'), toolBtn('delete', '✖'), toolBtn('pan', '✋')),
      h('div', { class: 'ed-group' },
        h('button', { class: 'btn small', onclick: () => this.rotate(), title: 'Rotate (R)' }, '⟳ ' + this.rot * 90 + '°'),
        h('button', { class: 'btn small', onclick: () => this.undo(), title: 'Undo (Ctrl+Z)' }, '↶'),
        h('button', { class: 'btn small', onclick: () => this.setZoom(this.zoom * 1.2), title: 'Zoom in' }, '+'),
        h('button', { class: 'btn small', onclick: () => this.setZoom(this.zoom / 1.2), title: 'Zoom out' }, '−')),
      h('div', { class: 'ed-group' },
        h('button', { class: 'btn small green', id: 'ed-test', onclick: () => this.test(false), title: 'Play from the start' }, '▶ Test'),
        h('button', { class: 'btn small green', onclick: () => this.test(true), title: 'Start at the left side of the view' }, '▶ Here')),
      h('div', { class: 'ed-group' },
        h('button', { class: 'btn small orange', onclick: () => this.saveLocal(), title: 'Save to this browser' }, '💾 Save'),
        h('button', { class: 'btn small', onclick: () => this.exportJSON(), title: 'Download level JSON' }, '⬇'),
        h('button', { class: 'btn small', onclick: () => this.importJSON(), title: 'Load level JSON' }, '⬆'),
        h('button', { class: 'btn small pink', onclick: () => this.showSettings(), title: 'Level settings' }, '⚙ Level')));
    const tabs = h('div', { class: 'ed-tabs' }, ...CATS.map(c => h('button', { class: 'btn' + (c === this.cat ? ' on' : ' gray'), onclick: () => { this.cat = c; const first = Object.keys(DEF).find(k => DEF[k].cat === c && k !== 'deco'); if (first) this.sel = first; this.tool = 'build'; this.buildUI(); } }, c)));
    this.palEl = h('div', { class: 'ed-pal' });
    const info = h('div', { class: 'ed-info' }, `${DEF[this.sel]?.name ?? ''} · ${this.level.objs.length} objects · drag to paint, right-drag/✋ to pan, wheel scroll, Ctrl+wheel zoom, R rotate, 1-4 tools`);
    ui().append(top, h('div', { class: 'ed-bottom' }, tabs, this.palEl, info));
    this.buildPalette();
    this.propsEl = h('div', { class: 'ed-props', style: { display: 'none' } });
    ui().append(this.propsEl);
    this.showProps();
  }
  buildPalette() {
    if (!this.palEl) return;
    this.palEl.innerHTML = '';
    for (const k of Object.keys(DEF)) {
      if (DEF[k].cat !== this.cat || k === 'deco') continue;
      const cv = h('canvas', { width: 104, height: 104, title: DEF[k].name, class: k === this.sel ? 'sel' : '', 'aria-label': DEF[k].name }) as HTMLCanvasElement;
      drawThumb(cv, k, this.rot);
      cv.onclick = () => { this.sel = k; this.tool = 'build'; this.buildUI(); };
      this.palEl.append(cv);
    }
  }
  showProps() {
    const el = this.propsEl; if (!el) return;
    const o = this.selected;
    if (!o || !this.level.objs.includes(o)) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.innerHTML = '';
    const set = (k: keyof LObj, v: any) => { this.snapshot(); (o as any)[k] = v; this.dirty = true; };
    const num = (label: string, k: keyof LObj, step = 1) => h('label', {}, label, h('input', { type: 'number', step, value: String((o as any)[k] ?? 0), onchange: (e: Event) => set(k, +(e.target as HTMLInputElement).value) }));
    el.append(h('b', {}, DEF[o.t]?.name ?? o.t));
    el.append(num('x', 'x', 30), num('y', 'y', 30), num('rotation (¼ turns)', 'r'));
    el.append(h('label', {}, 'groups', h('input', { type: 'text', value: (o.g || []).join(','), placeholder: 'e.g. 1,2', onchange: (e: Event) => { const v = (e.target as HTMLInputElement).value.split(',').map(s => parseInt(s)).filter(n => !isNaN(n)); set('g', v.length ? v : undefined); } })));
    if (o.t === 'odg' || o.t === 'odp') el.append(num('dash angle °', 'a', 15));
    if (o.t === 'tp_in') el.append(num('destination y', 'ty', 30));
    if (o.t.startsWith('tr_')) {
      if (o.t === 'tr_color' || o.t === 'tr_pulse') {
        el.append(h('label', {}, 'channel', h('select', { onchange: (e: Event) => set('ch', (e.target as HTMLSelectElement).value) },
          ...['bg', 'gr', 'line', 'obj'].map(c => h('option', { value: c, selected: o.ch === c }, ({ bg: 'background', gr: 'ground', line: 'block lines', obj: 'spikes' } as any)[c])))));
        el.append(h('label', {}, 'colour', h('input', { type: 'color', value: hex(o.c || [255, 255, 255]), onchange: (e: Event) => set('c', rgb((e.target as HTMLInputElement).value)) })));
      }
      if (o.t === 'tr_pulse') el.append(num('hold (s)', 'hold', 0.05));
      if (['tr_move', 'tr_alpha', 'tr_toggle', 'tr_spawn', 'tr_stop', 'tr_rotate'].includes(o.t)) el.append(num('target group', 'tg'));
      if (o.t === 'tr_toggle') el.append(h('label', {}, 'turn group on', h('input', { type: 'checkbox', checked: o.on !== false, onchange: (e: Event) => set('on', (e.target as HTMLInputElement).checked) })));
      if (o.t === 'tr_spawn') el.append(num('delay (s)', 'delay', 0.1), h('div', { class: 'ed-info' }, 'Fires every spawn-triggered trigger in the target group.'));
      if (o.t === 'tr_stop') el.append(h('div', { class: 'ed-info' }, 'Freezes running move / rotate triggers of the target group.'));
      if (o.t === 'tr_rotate') el.append(num('degrees (clockwise)', 'deg', 15), num('pivot x', 'rx', 30), num('pivot y', 'ry', 30));
      if (o.t === 'tr_shake') el.append(num('strength (units)', 'str', 1));
      if (o.t === 'tr_zoom') el.append(num('zoom factor', 'zoom', 0.05));
      if (o.t === 'tr_rotate' || o.t === 'tr_zoom') el.append(h('label', {}, 'easing', h('select', { onchange: (e: Event) => set('ease', (e.target as HTMLSelectElement).value) }, ...['linear', 'inout', 'out'].map(c => h('option', { value: c, selected: o.ease === c }, c)))));
      if (o.t === 'tr_move') {
        el.append(num('move x (units)', 'dx', 30), num('move y (units)', 'dy', 30));
        el.append(h('label', {}, 'easing', h('select', { onchange: (e: Event) => set('ease', (e.target as HTMLSelectElement).value) }, ...['linear', 'inout', 'out'].map(c => h('option', { value: c, selected: o.ease === c }, c)))));
      }
      if (o.t === 'tr_alpha') el.append(num('opacity 0-1', 'op', 0.1));
      if (!['tr_toggle', 'tr_spawn', 'tr_stop'].includes(o.t)) el.append(num('duration (s)', 'dur', 0.1));
      el.append(h('label', {}, 'spawn-triggered', h('input', { type: 'checkbox', checked: !!o.sp, onchange: (e: Event) => set('sp', (e.target as HTMLInputElement).checked || undefined) })));
      el.append(h('div', { class: 'ed-info' }, o.sp ? 'Fires only when a spawn trigger targets one of its groups.' : 'Fires when the player passes its x position.'));
    }
    el.append(h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn small red', onclick: () => { this.snapshot(); this.removeObj(o); } }, 'Delete'), h('button', { class: 'btn small gray', onclick: () => { this.selected = null; this.showProps(); } }, 'Close')));
  }
  showSettings() {
    clearUI();
    const L = this.level;
    const songs = LEVELS.map(l => l.song);
    const col = (label: string, k: 'bg' | 'gr' | 'line' | 'obj') => h('label', { class: 'opt' }, label, h('input', { type: 'color', value: hex(L.colors[k] || [255, 255, 255]), onchange: (e: Event) => { L.colors[k] = rgb((e.target as HTMLInputElement).value); this.dirty = true; } }));
    ui().append(h('div', { class: 'screen dim' }, h('div', { class: 'panel col', style: { maxWidth: '460px' } },
      h('h2', {}, 'Level settings'),
      h('label', { class: 'opt' }, 'Name', h('input', { type: 'text', value: L.name, style: { width: '200px' }, onchange: (e: Event) => { L.name = (e.target as HTMLInputElement).value || 'My Level'; } })),
      h('label', { class: 'opt' }, 'Song', h('select', { style: { width: '200px' }, onchange: (e: Event) => { L.song = JSON.parse(JSON.stringify(songs[+(e.target as HTMLSelectElement).value])); } },
        ...songs.map((s, i) => h('option', { value: i, selected: s.seed === L.song.seed }, `${LEVELS[i].name} theme (${s.bpm} BPM)`)))),
      h('label', { class: 'opt' }, 'Theme', h('select', { style: { width: '200px' }, onchange: (e: Event) => { L.theme = (e.target as HTMLSelectElement).value; this.dirty = true; } },
        ...THEME_IDS.map(t => h('option', { value: t, selected: (L.theme || 'pulse') === t }, THEME_NAMES[t])))),
      h('label', { class: 'opt' }, 'Start mode', h('select', { onchange: (e: Event) => { L.startMode = (e.target as HTMLSelectElement).value as Mode; this.testMode = L.startMode; } }, ...MODES.map(m => h('option', { value: m, selected: (L.startMode || 'cube') === m }, m)))),
      h('label', { class: 'opt' }, 'Start speed', h('select', { onchange: (e: Event) => { L.startSpeed = +(e.target as HTMLSelectElement).value; this.testSpeed = L.startSpeed; this.dirty = true; } }, ...SPEED_NAMES.map((n, i) => h('option', { value: i, selected: (L.startSpeed ?? 1) === i }, n)))),
      h('label', { class: 'opt' }, '"Test here" mode', h('select', { onchange: (e: Event) => { this.testMode = (e.target as HTMLSelectElement).value as Mode; } }, ...MODES.map(m => h('option', { value: m, selected: this.testMode === m }, m)))),
      h('label', { class: 'opt' }, '"Test here" speed', h('select', { onchange: (e: Event) => { this.testSpeed = +(e.target as HTMLSelectElement).value; } }, ...SPEED_NAMES.map((n, i) => h('option', { value: i, selected: this.testSpeed === i }, n)))),
      col('Background', 'bg'), col('Ground', 'gr'), col('Block lines', 'line'), col('Spikes', 'obj'),
      h('div', { class: 'small-note' }, 'To use your own .mp3/.ogg, save the level, then use ♪ Song on its card in level select.'),
      h('button', { class: 'btn green', onclick: () => this.buildUI() }, 'Done'))));
  }

  // ------------------------------------------------------------ actions
  test(here: boolean) {
    this.rebuild();
    const lv: LevelData = JSON.parse(JSON.stringify(this.level));
    let start: any;
    if (here) {
      const x = Math.max(0, Math.floor((this.camX + 60) / 30) * 30);
      const fly = ['ship', 'ufo', 'wave', 'swing'].includes(this.testMode);
      start = { x, mode: this.testMode, speed: this.testSpeed, y: fly ? 150 : undefined };
    }
    this.detach();
    startLevel(lv, false, { testMode: true, start }, () => { audio.stop(); this.show(); });
  }
  saveLocal() {
    this.rebuild();
    save.custom[this.level.id] = JSON.parse(JSON.stringify(this.level));
    save.stats.editorSaves = (save.stats.editorSaves || 0) + 1;
    persist(); toast('Saved to this browser · find it in Play → level select');
    const got = checkAchievements(); if (got.length) app.achieved(got);
  }
  exportJSON() { this.rebuild(); download((this.level.name || 'level').replace(/[^\w-]+/g, '_') + '.json', JSON.stringify(this.level, null, 1)); }
  async importJSON() {
    const f = await pickFile('.json,application/json'); if (!f) return;
    try {
      const d = JSON.parse(await f.text()) as LevelData;
      if (!Array.isArray(d.objs)) throw new Error('missing objs');
      this.snapshot();
      this.level = { ...newLevel(), ...d, colors: { ...newLevel().colors, ...(d.colors || {}) } };
      if (!this.level.id || LEVELS.some(l => l.id === this.level.id)) this.level.id = 'custom-' + Date.now().toString(36);
      this.dirty = true; this.selected = null; this.buildUI(); toast('Level loaded');
    } catch (e) { toast('Not a valid level file: ' + (e as Error).message); }
  }

  // ------------------------------------------------------------ frame
  frame(_dt: number) { if (this.dirty) this.rebuild(); }
  render(c: CanvasRenderingContext2D, W: number, H: number, dpr: number) {
    const v = this.view(); v.W = W; v.H = H; v.dpr = dpr;
    const vs = visualState(this.level, this.world.C, null);
    this.world.drawBackground(c, v, vs, 0, performance.now() / 1000);
    this.world.worldTf(c, v);
    // grid
    const x0 = Math.floor(v.camX / 30) * 30, y0 = Math.floor(v.camY / 30) * 30;
    c.lineWidth = 1 / v.scale; c.strokeStyle = 'rgba(255,255,255,0.08)';
    c.beginPath();
    for (let x = x0; x < v.camX + v.viewW + 30; x += 30) { c.moveTo(x, v.camY); c.lineTo(x, v.camY + v.viewH); }
    for (let y = y0; y < v.camY + v.viewH + 30; y += 30) { c.moveTo(v.camX, y); c.lineTo(v.camX + v.viewW, y); }
    c.stroke();
    // beat lines (account for speed portals)
    const bpm = save.songs[this.level.id]?.bpm || this.level.song.bpm;
    const portals = this.level.objs.filter(o => o.t.startsWith('spd')).sort((a, b) => a.x - b.x);
    let x = 0, spd = this.level.startSpeed ?? 1, beat = 0, pi = 0;
    c.lineWidth = 2 / v.scale;
    while (x < v.camX + v.viewW && beat < 4000) {
      const nx = x + SPEEDS[spd] * 60 / bpm;
      while (pi < portals.length && portals[pi].x < nx) { spd = +portals[pi].t[3]; pi++; }
      if (x > v.camX - 10) { c.strokeStyle = beat % 4 === 0 ? 'rgba(255,230,60,0.35)' : 'rgba(255,230,60,0.12)'; c.beginPath(); c.moveTo(x, v.camY); c.lineTo(x, v.camY + v.viewH); c.stroke(); }
      x = nx; beat++;
    }
    this.world.drawObjects(c, v, null, vs, 0, performance.now() / 1000, true);
    this.world.drawGround(c, v, vs, 0, null, 0, performance.now() / 1000);
    this.world.drawEnd(c, v, this.level.endX);
    // triggers
    for (const o of this.level.objs) if (o.t.startsWith('tr_') && o.x > v.camX - 40 && o.x < v.camX + v.viewW + 40) {
      c.save(); c.translate(o.x, o.y);
      c.fillStyle = o.c ? hex(o.c) : o.t === 'tr_move' ? '#ff9a3c' : '#a35aff';
      c.strokeStyle = '#fff'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fill(); c.stroke();
      c.scale(1, -1); c.fillStyle = '#000'; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText((TRIG_LBL as any)[o.t], 0, 0);
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,0.2)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(o.x, v.camY); c.lineTo(o.x, v.camY + v.viewH); c.stroke(); c.setLineDash([]);
    }
    // group labels
    c.save();
    for (const o of this.level.objs) if (o.g && o.x > v.camX && o.x < v.camX + v.viewW) {
      c.save(); c.translate(o.x, o.y); c.scale(1, -1); c.fillStyle = '#ffe23c'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText('G' + o.g.join(','), 0, 4); c.restore();
    }
    c.restore();
    if (this.selected) { const o = this.selected; c.strokeStyle = '#7dff3a'; c.lineWidth = 3 / v.scale * 1.5; c.strokeRect(o.x - 18, o.y - 18, 36, 36); }
    // start line
    c.strokeStyle = '#7dff3a'; c.lineWidth = 3 / v.scale; c.beginPath(); c.moveTo(0, -30); c.lineTo(0, 400); c.stroke();
  }
}

/** palette thumbnail */
export function drawThumb(cv: HTMLCanvasElement, t: string, rot: number) {
  const c = cv.getContext('2d')!;
  const lv: LevelData = { ...newLevel(), objs: [{ t, x: 0, y: 0, r: rot, a: 0 }] };
  const C = compile(lv);
  const w = new World(lv, C);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
  const d = DEF[t];
  const s = d.k === 'portal' ? 1.0 : d.k === 'saw' ? 1.15 * 30 / (d.R ?? 30) * 1.0 : t === 'd_light' ? 0.6 : 2.2;
  c.setTransform(s, 0, 0, -s, cv.width / 2, cv.height / 2);
  if (d.k === 'trigger') {
    c.setTransform(1, 0, 0, 1, cv.width / 2, cv.height / 2);
    c.fillStyle = t === 'tr_color' ? '#c82878' : t === 'tr_move' ? '#ff9a3c' : t === 'tr_pulse' ? '#ffffff' : '#a35aff';
    c.beginPath(); c.arc(0, 0, 34, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#000'; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#000'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText((TRIG_LBL as any)[t], 0, 0);
    return;
  }
  const vs = visualState(lv, C, null);
  const v: View = { W: cv.width, H: cv.height, dpr: 1, scale: s, viewW: 200, viewH: 200, camX: -100, camY: -100, mirror: false };
  c.lineWidth = 2;
  w.drawObjects(c, v, null, vs, 0.3, 0, true);
  void PORTAL_COL; void ORB_COL;
}
