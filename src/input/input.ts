// Jump input from keyboard (Space / Up / W), mouse, touch and gamepad. Short taps are never lost:
// a press between two physics steps is queued so it counts for at least one step.
export type Action = 'pause' | 'checkpoint' | 'uncheckpoint' | 'restart';

const JUMP_KEYS = new Set(['Space', 'ArrowUp', 'KeyW']);

export class Input {
  private keys = new Set<string>();
  private mouse = false;
  private touchIds = new Set<number>();
  private pad = false;
  private padPrev: boolean[] = [];
  private queued = false;
  enabled = false;
  onAction: ((a: Action) => void) | null = null;
  onJumpPress: (() => void) | null = null;

  attach(target: HTMLElement) {
    window.addEventListener('keydown', e => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (JUMP_KEYS.has(e.code)) {
        if (this.enabled) e.preventDefault();
        if (!e.repeat) { this.keys.add(e.code); this.press(); }
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') this.onAction?.('pause');
      else if (e.code === 'KeyZ') this.onAction?.('checkpoint');
      else if (e.code === 'KeyX') this.onAction?.('uncheckpoint');
      else if (e.code === 'KeyR') this.onAction?.('restart');
    });
    window.addEventListener('keyup', e => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse = false; this.touchIds.clear(); });
    target.addEventListener('mousedown', e => { if (e.button === 0) { this.mouse = true; this.press(); } });
    window.addEventListener('mouseup', e => { if (e.button === 0) this.mouse = false; });
    const tStart = (e: TouchEvent) => {
      if (this.enabled) e.preventDefault();
      for (const t of Array.from(e.changedTouches)) this.touchIds.add(t.identifier);
      this.press();
    };
    const tEnd = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) this.touchIds.delete(t.identifier); };
    target.addEventListener('touchstart', tStart, { passive: false });
    window.addEventListener('touchend', tEnd);
    window.addEventListener('touchcancel', tEnd);
  }

  private press() { this.queued = true; this.onJumpPress?.(); }

  /** Poll gamepads once per frame. A/B/X/Y, D-pad up and triggers jump; Start pauses; LB/RB checkpoints. */
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let jump = false;
    const now: boolean[] = [];
    for (const gp of pads) {
      if (!gp) continue;
      const b = (i: number) => !!gp.buttons[i]?.pressed;
      if (b(0) || b(1) || b(2) || b(3) || b(12) || b(6) || b(7)) jump = true;
      now[9] = now[9] || b(9); now[4] = now[4] || b(4); now[5] = now[5] || b(5); now[8] = now[8] || b(8);
    }
    if (jump && !this.pad) this.press();
    this.pad = jump;
    const edge = (i: number) => now[i] && !this.padPrev[i];
    if (edge(9)) this.onAction?.('pause');
    if (edge(5)) this.onAction?.('checkpoint');
    if (edge(4)) this.onAction?.('uncheckpoint');
    if (edge(8)) this.onAction?.('restart');
    this.padPrev = now;
  }

  held(): boolean { return this.keys.size > 0 || this.mouse || this.touchIds.size > 0 || this.pad; }
  /** input for one physics step */
  consume(): boolean { const v = this.held() || this.queued; this.queued = false; return v; }
  clearQueue() { this.queued = false; }
  reset() { this.queued = false; }
}

export const input = new Input();
