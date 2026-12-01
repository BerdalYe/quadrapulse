// Web Audio: procedural music (original, generated from a SongSpec at a fixed BPM), custom songs, SFX.
// Arrangement per section role (see docs/DESIGN-RESEARCH.md §5):
//   0 intro   - filtered pads + arpeggio          3 drop  - supersaw hook, chord stabs, reese bass, full drums, sidechain pump
//   1 groove  - drums, bass, plucked hook         4 break - pads, soft keys, reverb
//   2 build   - snare roll, riser, filter sweep,  5 outro - thinning out, filter closing
//               silence on the last half beat
import type { SongSpec } from '../levels/types';

const SCALE = [0, 2, 3, 5, 7, 8, 10]; // natural minor
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const degToSemi = (deg: number) => Math.floor(deg / 7) * 12 + SCALE[((deg % 7) + 7) % 7];

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export interface PlanBar { e: number; deg: number; secStart: boolean; secEnd: boolean; inSec: number; secLen: number; drop: number }

/** Deterministic song plan: per bar role + chord, and the melodic material. */
export function planSong(spec: SongSpec) {
  const bars: PlanBar[] = [];
  let drops = 0;
  for (const sec of spec.sections) {
    const d = sec.e === 3 ? drops++ : drops;
    for (let i = 0; i < sec.bars; i++) bars.push({ e: sec.e, deg: 0, secStart: i === 0, secEnd: i === sec.bars - 1, inSec: i, secLen: sec.bars, drop: d });
  }
  if (!bars.length) bars.push({ e: 1, deg: 0, secStart: true, secEnd: true, inSec: 0, secLen: 1, drop: 0 });
  bars.forEach((b, i) => (b.deg = spec.prog[i % spec.prog.length]));
  const r = rng(spec.seed);
  // hook: 2 bars of 16ths (32 slots). Rhythm from templates, pitches mostly chord tones with passing notes.
  const RHY = ['x.x.x..x.x.x.x..', 'x..x..x.x.x.x...', 'x.xx.x.xx.x..x.x', 'x...x.x.x..xx.x.', 'xx.x..x.x.xx.x..'];
  const rhy = RHY[Math.floor(r() * RHY.length)] + RHY[Math.floor(r() * RHY.length)];
  const hook: number[] = [];
  let prev = 4;
  for (let i = 0; i < 32; i++) {
    if (rhy[i] !== 'x') { hook.push(-1); continue; }
    const strong = i % 4 === 0;
    let n: number;
    if (strong) n = [0, 2, 4, 7][Math.floor(r() * 4)];
    else n = Math.max(0, Math.min(9, prev + [-2, -1, 1, 2, 0][Math.floor(r() * 5)]));
    if (i >= 28) n = [0, 4, 7][Math.floor(r() * 3)]; // resolve the phrase
    hook.push(n); prev = n;
  }
  const answer = hook.map((v, i) => (v < 0 ? v : i >= 16 ? Math.max(0, v + (r() < 0.5 ? 2 : -1)) : v));
  const arpShape = [[0, 2, 4, 7], [0, 4, 2, 7], [0, 2, 4, 2], [7, 4, 2, 0]][Math.floor(r() * 4)];
  const bassPat = ['x.x.x.x.x.x.x.x.', 'x..x..x.x..x..x.', 'x.xxx.x.x.xxx.x.'][Math.floor(r() * 3)];
  return { bars, hook, answer, arpShape, bassPat };
}

export function songLength(spec: SongSpec) {
  return spec.sections.reduce((a, s) => a + s.bars, 0) * 4 * 60 / spec.bpm;
}

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; music!: GainNode; sfx!: GainNode; comp!: DynamicsCompressorNode;
  duck!: GainNode; filt!: BiquadFilterNode; verb!: ConvolverNode; verbSend!: GainNode; dly!: DelayNode; dlySend!: GainNode; dlyFb!: GainNode;
  analyser: AnalyserNode | null = null; private buf: Uint8Array | null = null;
  private lvl = 0; private peak = 0.05;
  noise!: AudioBuffer;
  musicVol = 0.8; sfxVol = 0.8;
  private timer: number | null = null;
  private spec: SongSpec | null = null;
  private plan: ReturnType<typeof planSong> | null = null;
  private nextStep = 0; private t0 = 0; private custom: AudioBufferSourceNode | null = null;
  private live: AudioScheduledSourceNode[] = [];

  ensure(): AudioContext | null {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return this.ctx; }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -12; this.comp.ratio.value = 3.5; this.comp.attack.value = 0.004; this.comp.release.value = 0.12;
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    this.music = ctx.createGain(); this.sfx = ctx.createGain();
    // music graph: [instruments] -> duck (sidechain) -> filt (build sweeps) -> music ; drums go straight to music
    this.duck = ctx.createGain();
    this.filt = ctx.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 18000; this.filt.Q.value = 0.9;
    this.duck.connect(this.filt); this.filt.connect(this.music);
    // reverb (generated impulse) and dotted-eighth delay as send effects
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(2.4, 2.8);
    this.verbSend = ctx.createGain(); this.verbSend.gain.value = 1;
    const verbRet = ctx.createGain(); verbRet.gain.value = 0.32;
    this.verbSend.connect(this.verb); this.verb.connect(verbRet); verbRet.connect(this.filt);
    this.dly = ctx.createDelay(2); this.dlySend = ctx.createGain(); this.dlyFb = ctx.createGain(); this.dlyFb.gain.value = 0.34;
    const dlyLp = ctx.createBiquadFilter(); dlyLp.type = 'lowpass'; dlyLp.frequency.value = 3500;
    const dlyRet = ctx.createGain(); dlyRet.gain.value = 0.3;
    this.dlySend.connect(this.dly); this.dly.connect(dlyLp); dlyLp.connect(this.dlyFb); this.dlyFb.connect(this.dly); dlyLp.connect(dlyRet); dlyRet.connect(this.duck);
    this.music.connect(this.comp); this.sfx.connect(this.comp);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = 0;
    this.music.connect(this.analyser); this.buf = new Uint8Array(this.analyser.fftSize);
    this.comp.connect(this.master); this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.setVolumes(this.musicVol, this.sfxVol);
    return ctx;
  }
  private impulse(secs: number, decay: number): AudioBuffer {
    const ctx = this.ctx!, n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }
  setVolumes(music: number, sfx: number) {
    this.musicVol = music; this.sfxVol = sfx;
    if (this.ctx) { this.music.gain.value = music * 0.5; this.sfx.gain.value = sfx * 0.7; }
  }

  // ---------------------------------------------------------------- music transport
  /** Start the generated song (or a custom buffer) at `offset` seconds into the song. */
  play(spec: SongSpec, offset: number, custom?: { buffer: AudioBuffer; offset: number } | null) {
    this.stop();
    const ctx = this.ensure(); if (!ctx) return;
    this.t0 = ctx.currentTime + 0.03 - offset;
    if (custom) {
      const src = ctx.createBufferSource(); src.buffer = custom.buffer; src.connect(this.music);
      const at = Math.max(0, offset + custom.offset);
      src.start(ctx.currentTime + 0.03 + Math.max(0, -(offset + custom.offset)), at);
      this.custom = src;
      return;
    }
    this.spec = spec; this.plan = planSong(spec);
    const six = 60 / spec.bpm / 4;
    this.dly.delayTime.value = six * 3; // dotted eighth
    this.nextStep = Math.max(0, Math.ceil(offset / six - 1e-6));
    // put the filter where the current bar wants it
    this.filt.frequency.cancelScheduledValues(ctx.currentTime);
    this.filt.frequency.setValueAtTime(this.barFilter(Math.floor(this.nextStep / 16), (this.nextStep % 16) / 16), ctx.currentTime);
    this.timer = window.setInterval(() => this.pump(), 25);
    this.pump();
  }
  stop() {
    if (this.timer != null) { clearInterval(this.timer); this.timer = null; }
    if (this.custom) { try { this.custom.stop(); } catch { /* already stopped */ } this.custom = null; }
    const now = this.ctx ? this.ctx.currentTime : 0;
    for (const n of this.live) { try { n.stop(now + 0.01); } catch { /* ok */ } }
    this.live = [];
    if (this.ctx) {
      this.duck.gain.cancelScheduledValues(now); this.duck.gain.setValueAtTime(1, now);
      this.filt.frequency.cancelScheduledValues(now); this.filt.frequency.setValueAtTime(18000, now);
    }
    this.spec = null;
  }
  /** Seconds since song start (audio clock). */
  time() { return this.ctx ? this.ctx.currentTime - this.t0 : 0; }

  /** Music loudness 0..1 (fast attack, slow release, normalised to recent peaks) - drives the visual pulse. */
  level(dt: number): number {
    if (!this.analyser || !this.buf || !this.ctx || this.ctx.state !== 'running') { this.lvl *= Math.exp(-dt * 6); return this.lvl; }
    this.analyser.getByteTimeDomainData(this.buf as any);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) { const v = (this.buf[i] - 128) / 128; sum += v * v; }
    const rms = Math.sqrt(sum / this.buf.length);
    this.peak = Math.max(rms, this.peak * Math.exp(-dt * 0.4), 0.02);
    const target = Math.min(1, rms / this.peak);
    this.lvl = target > this.lvl ? target : this.lvl + (target - this.lvl) * (1 - Math.exp(-dt * 9));
    return this.lvl;
  }

  private pump() {
    const ctx = this.ctx, spec = this.spec, plan = this.plan;
    if (!ctx || !spec || !plan) return;
    const six = 60 / spec.bpm / 4;
    const horizon = ctx.currentTime + 0.15;
    while (this.t0 + this.nextStep * six < horizon) {
      const t = Math.max(ctx.currentTime, this.t0 + this.nextStep * six);
      this.scheduleStep(this.nextStep, t, six);
      this.nextStep++;
    }
    this.live = this.live.filter(n => (n as any)._end > ctx.currentTime);
  }
  private track(n: AudioScheduledSourceNode, end: number) { (n as any)._end = end; this.live.push(n); }

  /** low-pass cutoff for bar index at fraction u through the bar */
  private barFilter(barIdx: number, u: number): number {
    const plan = this.plan!; const b = plan.bars[barIdx % plan.bars.length];
    const k = (b.inSec + u) / b.secLen;
    switch (b.e) {
      case 0: return 1100 + 1400 * k;
      case 2: return 500 * Math.pow(36, k);       // 500 Hz -> 18 kHz across the build
      case 4: return 2600;
      case 5: return 18000 * Math.pow(0.08, k);   // closing outro
      default: return 18000;
    }
  }

  private scheduleStep(step: number, t: number, six: number) {
    const plan = this.plan!, spec = this.spec!;
    const barIdx = Math.floor(step / 16) % plan.bars.length;
    const s = step % 16;
    const bar = plan.bars[barIdx];
    const e = bar.e;
    const beat = six * 4;
    if (s === 0) { // filter automation for this bar
      const f = this.filt.frequency;
      f.setValueAtTime(this.barFilter(barIdx, 0), t);
      f.exponentialRampToValueAtTime(Math.max(200, this.barFilter(barIdx, 1)), t + six * 16);
    }
    const root = spec.root + degToSemi(bar.deg);
    const chord = [0, 2, 4, 6].map(o => spec.root + degToSemi(bar.deg + o));
    const lastBar = bar.secEnd;
    const gap = e === 2 && lastBar && s >= 14; // silence right before the drop
    if (gap) { if (s === 14) this.duckTo(t, 0.05, six * 2); return; }
    // ---------------- drums
    const drums = e === 1 || e === 3 || e === 5 || (e === 2 && bar.inSec < bar.secLen - 1);
    const fill = (e === 1 || e === 3) && lastBar && s >= 12;
    if (drums && s % 4 === 0 && !fill) {
      this.kick(t, e === 3 ? 1 : 0.85);
      if (e === 3 || e === 1) this.pumpDuck(t, e === 3 ? 0.7 : 0.35, beat * 0.7);
    }
    if (e === 3 && s === 14 && barIdx % 2 === 1) this.kick(t, 0.55);
    if ((e === 1 || e === 3 || e === 5) && (s === 4 || s === 12) && !fill) { this.snare(t, 0.75); if (e === 3) this.clap(t, 0.5); }
    if (fill) this.tom(t, s, root);
    if (e === 1 || e === 3 || e === 5) {
      if (s % 4 === 2) this.hat(t, e === 3 ? 0.55 : 0.45, s === 14 && e === 3);
      else if (s % 2 === 1 && e === 3) this.hat(t, 0.2, false);
      else if (s % 2 === 1 && e === 1) this.hat(t, 0.13, false);
    }
    if (e === 4 && s % 4 === 2) this.hat(t, 0.12, false);
    if (e === 3 && bar.secStart && s === 0) { this.crash(t); this.impact(t); }
    if (e === 1 && bar.secStart && s === 0 && bar.inSec === 0) this.crash(t, 0.5);
    // ---------------- build: snare roll accelerating, riser
    if (e === 2) {
      const k = (bar.inSec * 16 + s) / (bar.secLen * 16);
      const every = k < 0.5 ? 4 : k < 0.75 ? 2 : 1;
      if (s % every === 0) this.snare(t, 0.25 + 0.6 * k, 0.04 + 0.08 * (1 - k));
      if (bar.inSec === 0 && s === 0) this.riser(t, bar.secLen * beat * 4 - six * 2);
      if (s % 4 === 0 && k < 0.6) this.kick(t, 0.7);
    }
    // ---------------- bass
    if (e === 3) {
      if (s % 2 === 1 || s === 0) this.reese(mtof(root - 12), t, six * (s === 0 ? 1.6 : 0.9), s === 0 ? 0.9 : 0.75);
      if (s % 4 === 0) this.sub(mtof(root - 24), t, six * 3.5);
    } else if (e === 1 || e === 5 || (e === 2 && bar.inSec < bar.secLen - 1)) {
      if (plan.bassPat[s] === 'x') this.pluckBass(mtof(root - 12 + (s % 8 === 6 ? 12 : 0)), t, six * 1.6, e === 2 ? 0.55 : 0.75);
    } else if (e === 4 && s === 0) this.sub(mtof(root - 24), t, six * 15);
    // ---------------- pads
    if ((e === 0 || e === 4 || e === 5 || e === 2) && s === 0) for (const n of chord.slice(0, e === 4 ? 4 : 3)) this.pad(mtof(n), t, six * 16, e === 0 ? 0.55 : 0.42);
    if (e === 1 && s === 0) for (const n of chord.slice(0, 3)) this.pad(mtof(n), t, six * 16, 0.22);
    // ---------------- arpeggio
    if (e === 0 || e === 2 || e === 4) {
      const n = chord[0] + degToSemi(plan.arpShape[s % 4]) - degToSemi(0) + (s % 8 >= 4 ? 12 : 0);
      this.pluck(mtof(n + 12), t, six * 0.9, e === 4 ? 0.32 : 0.28, e !== 2);
    }
    // ---------------- hook: plucked in groove, supersaw in drops, soft keys in breaks
    const hookSrc = (barIdx % 4 >= 2) ? plan.answer : plan.hook;
    const hv = hookSrc[(barIdx % 2) * 16 + s];
    if (hv >= 0) {
      const note = spec.root + 12 + degToSemi(bar.deg + hv);
      if (e === 3) {
        this.supersaw(mtof(note + (bar.drop >= 1 ? 12 : 0)), t, six * 1.7, 0.5);
        if (bar.drop >= 1) this.supersaw(mtof(note), t, six * 1.7, 0.22);
      } else if (e === 1 && bar.inSec >= 2) this.pluck(mtof(note), t, six * 1.4, 0.38, true);
      else if (e === 4 && s % 2 === 0) this.keys(mtof(note), t, six * 3, 0.35);
    }
    // ---------------- chord stabs in drops (syncopated)
    if (e === 3 && (s === 3 || s === 6 || s === 10 || s === 13)) for (const n of chord.slice(0, 3)) this.stab(mtof(n + 12), t, six * 0.9, 0.22);
  }

  // ---------------------------------------------------------------- sidechain helpers
  private pumpDuck(t: number, depth: number, rel: number) {
    const g = this.duck.gain;
    g.setValueAtTime(1 - depth, t); g.linearRampToValueAtTime(1, t + rel);
  }
  private duckTo(t: number, v: number, dur: number) {
    const g = this.duck.gain;
    g.setValueAtTime(v, t); g.setValueAtTime(v, t + dur - 0.005); g.linearRampToValueAtTime(1, t + dur);
  }

  // ---------------------------------------------------------------- instruments
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.05) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  }
  private voice(type: OscillatorType, f: number, t: number, dur: number, out: AudioNode, detune = 0) {
    const ctx = this.ctx!, o = ctx.createOscillator();
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    o.connect(out); o.start(t); o.stop(t + dur + 0.15); this.track(o, t + dur + 0.15);
    return o;
  }
  private sends(node: AudioNode, verb: number, dly: number) {
    const ctx = this.ctx!;
    if (verb > 0) { const g = ctx.createGain(); g.gain.value = verb; node.connect(g); g.connect(this.verbSend); }
    if (dly > 0) { const g = ctx.createGain(); g.gain.value = dly; node.connect(g); g.connect(this.dlySend); }
  }
  private kick(t: number, v: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.1);
    g.gain.setValueAtTime(v * 1.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.34); this.track(o, t + 0.34);
    this.noiseHit(t, v * 0.25, 0.012, 'highpass', 3000, this.music); // click
  }
  private noiseHit(t: number, v: number, dur: number, type: BiquadFilterType, f: number, out: AudioNode, q = 1) {
    const ctx = this.ctx!, n = ctx.createBufferSource(); n.buffer = this.noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(fl).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02); this.track(n, t + dur);
    return g;
  }
  private snare(t: number, v: number, len = 0.16) {
    const g = this.noiseHit(t, v * 0.65, len, 'bandpass', 1900, this.music, 0.8);
    this.sends(g, 0.35, 0);
    const ctx = this.ctx!, o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.07);
    og.gain.setValueAtTime(v * 0.45, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(og).connect(this.music); o.start(t); o.stop(t + 0.1); this.track(o, t + 0.1);
  }
  private clap(t: number, v: number) {
    for (let i = 0; i < 3; i++) { const g = this.noiseHit(t + i * 0.011, v * 0.5, 0.06 + i * 0.03, 'bandpass', 1300, this.music, 1.5); if (i === 2) this.sends(g, 0.4, 0); }
  }
  private hat(t: number, v: number, open: boolean) { this.noiseHit(t, v * 0.32, open ? 0.22 : 0.045, 'highpass', open ? 6500 : 8000, this.music); }
  private crash(t: number, v = 0.8) { const g = this.noiseHit(t, 0.4 * v, 1.6, 'highpass', 3800, this.music); this.sends(g, 0.5, 0); }
  private impact(t: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.9);
    g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 1.05); this.track(o, t + 1.05);
  }
  private tom(t: number, s: number, root: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    const f = mtof(root + 12 - (s - 12) * 3);
    o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.25); this.track(o, t + 0.25);
    if (s === 15) this.snare(t, 0.5);
  }
  private riser(t: number, dur: number) {
    const ctx = this.ctx!, n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = 2.5;
    fl.frequency.setValueAtTime(300, t); fl.frequency.exponentialRampToValueAtTime(9000, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.28, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.02);
    n.connect(fl).connect(g).connect(this.music); this.sends(g, 0.3, 0);
    n.start(t); n.stop(t + dur + 0.05); this.track(n, t + dur + 0.05);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + dur);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.05, t + dur); og.gain.linearRampToValueAtTime(0.0001, t + dur + 0.02);
    o.connect(og).connect(this.duck); o.start(t); o.stop(t + dur + 0.05); this.track(o, t + dur + 0.05);
  }
  private filtered(t: number, dur: number, peak: number, cutoff: number, q = 1, a = 0.005, sweep?: number) {
    const ctx = this.ctx!, fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff; fl.Q.value = q;
    if (sweep) { fl.frequency.setValueAtTime(sweep, t); fl.frequency.exponentialRampToValueAtTime(cutoff, t + Math.min(dur, 0.25)); }
    const g = ctx.createGain(); fl.connect(g); g.connect(this.duck);
    this.env(g, t, a, peak, dur);
    return { fl, g };
  }
  private pluckBass(f: number, t: number, dur: number, v: number) {
    const { fl, g } = this.filtered(t, dur, v * 0.42, 260, 6, 0.004, 1800);
    this.voice('sawtooth', f, t, dur, fl); this.voice('square', f / 2, t, dur, fl);
    void g;
  }
  private reese(f: number, t: number, dur: number, v: number) {
    const { fl } = this.filtered(t, dur, v * 0.26, 900, 3);
    this.voice('sawtooth', f, t, dur, fl, -14); this.voice('sawtooth', f, t, dur, fl, 14);
  }
  private sub(f: number, t: number, dur: number) {
    const ctx = this.ctx!, g = ctx.createGain(); g.connect(this.duck);
    this.env(g, t, 0.01, 0.5, dur); this.voice('sine', f, t, dur, g);
  }
  private pad(f: number, t: number, dur: number, v: number) {
    const { g } = this.filtered(t, dur, v * 0.06, 1500, 0.7, 0.35);
    for (const d of [-10, 0, 10]) this.voice('sawtooth', f, t, dur, g, d);
    this.sends(g, 0.9, 0);
  }
  private pluck(f: number, t: number, dur: number, v: number, delay: boolean) {
    const { g } = this.filtered(t, dur, v * 0.3, 2600, 2, 0.003, 6000);
    this.voice('triangle', f, t, dur, g); this.voice('square', f, t, dur * 0.5, g, 5);
    this.sends(g, 0.25, delay ? 0.5 : 0);
  }
  private keys(f: number, t: number, dur: number, v: number) {
    const ctx = this.ctx!, g = ctx.createGain(); g.connect(this.duck);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 0.3, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.5);
    this.voice('sine', f, t, dur * 1.5, g); this.voice('triangle', f * 2, t, dur * 0.6, g, 3);
    this.sends(g, 0.8, 0.25);
  }
  private supersaw(f: number, t: number, dur: number, v: number) {
    const { g } = this.filtered(t, dur, v * 0.07, 5200, 1, 0.006);
    for (const d of [-22, -11, 0, 11, 22]) this.voice('sawtooth', f, t, dur, g, d);
    this.voice('square', f * 2, t, dur, g, 0);
    this.sends(g, 0.45, 0.3);
  }
  private stab(f: number, t: number, dur: number, v: number) {
    const { g } = this.filtered(t, dur, v * 0.09, 3400, 1.5, 0.003, 7000);
    for (const d of [-12, 0, 12]) this.voice('sawtooth', f, t, dur, g, d);
    this.sends(g, 0.35, 0.2);
  }

  // ---------------------------------------------------------------- SFX
  death() {
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    this.noiseHit(t, 0.9, 0.5, 'lowpass', 1200, this.sfx);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.35);
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.45);
  }
  complete() {
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i % 2 ? 'triangle' : 'square'; o.frequency.value = mtof(n + 12);
      const s = t + i * 0.07;
      g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.18, s + 0.01); g.gain.exponentialRampToValueAtTime(0.001, s + 0.9);
      o.connect(g).connect(this.sfx); o.start(s); o.stop(s + 1);
    });
    this.noiseHit(t, 0.3, 1.5, 'highpass', 5000, this.sfx);
  }
  blip(freq = 880, dur = 0.08, type: OscillatorType = 'square', v = 0.15) {
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  click() { this.blip(660, 0.05, 'triangle', 0.2); }
  checkpoint() { this.blip(990, 0.12, 'triangle', 0.2); }
  /** sparkly two-note chime when a coin is picked up */
  coin() {
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    [88, 95].forEach((n, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = mtof(n);
      g.gain.setValueAtTime(0.0001, t + i * 0.08); g.gain.linearRampToValueAtTime(0.22, t + i * 0.08 + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.35);
      o.connect(g).connect(this.sfx); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.4);
    });
  }
  /** fanfare for achievements / unlocks / new best */
  fanfare() {
    const ctx = this.ensure(); if (!ctx) return;
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = mtof(n);
      const s = t + i * 0.06;
      g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(0.12, s + 0.01); g.gain.exponentialRampToValueAtTime(0.001, s + 0.45);
      o.connect(g).connect(this.sfx); o.start(s); o.stop(s + 0.5);
    });
  }

  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    const ctx = this.ensure(); if (!ctx) throw new Error('Web Audio not supported');
    return await ctx.decodeAudioData(data.slice(0));
  }
}

export const audio = new AudioEngine();
