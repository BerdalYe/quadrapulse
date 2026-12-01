// Web Audio: procedural music (original, generated from a SongSpec at a fixed BPM), custom songs, SFX.
import type { SongSpec } from '../levels/types';

const SCALE = [0, 2, 3, 5, 7, 8, 10]; // natural minor
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Deterministic song plan: per bar energy + chord, and a lead motif. */
export function planSong(spec: SongSpec) {
  const bars: { e: number; deg: number; secStart: boolean; secEnd: boolean }[] = [];
  for (const sec of spec.sections) {
    for (let i = 0; i < sec.bars; i++) bars.push({ e: sec.e, deg: 0, secStart: i === 0, secEnd: i === sec.bars - 1 });
  }
  if (!bars.length) bars.push({ e: 1, deg: 0, secStart: true, secEnd: true });
  bars.forEach((b, i) => (b.deg = spec.prog[i % spec.prog.length]));
  const r = rng(spec.seed);
  // 2-bar motif in eighth notes: scale-degree offsets relative to the chord root, -1 = rest
  const motif: number[] = [];
  for (let i = 0; i < 16; i++) {
    const strong = i % 2 === 0;
    if (!strong && r() < 0.35) { motif.push(-1); continue; }
    const choices = strong ? [0, 2, 4, 7] : [0, 1, 2, 3, 4, 5, 7];
    motif.push(choices[Math.floor(r() * choices.length)]);
  }
  const variant = motif.map(v => (v < 0 ? v : v + (r() < 0.3 ? 1 : 0)));
  return { bars, motif, variant };
}

export function songLength(spec: SongSpec) {
  return spec.sections.reduce((a, s) => a + s.bars, 0) * 4 * 60 / spec.bpm;
}

const degToSemi = (deg: number) => Math.floor(deg / 7) * 12 + SCALE[((deg % 7) + 7) % 7];

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; music!: GainNode; sfx!: GainNode; comp!: DynamicsCompressorNode;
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
    this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master = ctx.createGain(); this.master.gain.value = 0.9;
    this.music = ctx.createGain(); this.sfx = ctx.createGain();
    this.music.connect(this.comp); this.sfx.connect(this.comp);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = 0;
    this.music.connect(this.analyser); this.buf = new Uint8Array(this.analyser.fftSize); this.comp.connect(this.master); this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.setVolumes(this.musicVol, this.sfxVol);
    return ctx;
  }
  setVolumes(music: number, sfx: number) {
    this.musicVol = music; this.sfxVol = sfx;
    if (this.ctx) { this.music.gain.value = music * 0.55; this.sfx.gain.value = sfx * 0.7; }
  }

  // ---------------------------------------------------------------- music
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
    this.nextStep = Math.max(0, Math.ceil(offset / six - 1e-6));
    this.timer = window.setInterval(() => this.pump(), 25);
    this.pump();
  }
  stop() {
    if (this.timer != null) { clearInterval(this.timer); this.timer = null; }
    if (this.custom) { try { this.custom.stop(); } catch { /* already stopped */ } this.custom = null; }
    const now = this.ctx ? this.ctx.currentTime : 0;
    for (const n of this.live) { try { n.stop(now + 0.01); } catch { /* ok */ } }
    this.live = [];
    this.spec = null;
  }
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
  /** Seconds since song start (audio clock). */
  time() { return this.ctx ? this.ctx.currentTime - this.t0 : 0; }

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

  private scheduleStep(step: number, t: number, six: number) {
    const plan = this.plan!, spec = this.spec!;
    const barIdx = Math.floor(step / 16) % plan.bars.length;
    const s = step % 16;
    const bar = plan.bars[barIdx];
    const e = bar.e;
    const root = spec.root + degToSemi(bar.deg);
    const chord = [0, 2, 4].map(o => spec.root + degToSemi(bar.deg + o));
    const drums = e === 1 || e === 2 || e === 3 || e === 5;
    if (drums && s % 4 === 0) this.kick(t, e === 3 ? 1 : 0.85);
    if (e === 3 && s === 14 && barIdx % 2 === 1) this.kick(t, 0.6);
    if ((e === 2 || e === 3) && (s === 4 || s === 12)) this.snare(t, 0.8);
    if (e === 2 && bar.secEnd && s >= 8 && s % 2 === 0) this.snare(t, 0.3 + s / 40);
    if (e === 2 && bar.secEnd && s >= 12) this.snare(t, 0.5);
    if (e >= 1 && e !== 4) { if (s % 4 === 2) this.hat(t, 0.5); else if (e === 3 && s % 2 === 1) this.hat(t, 0.22); }
    if (e === 4 && s % 2 === 0) this.hat(t, 0.15);
    if (e === 3 && bar.secStart && s === 0) this.crash(t);
    // bass
    if (drums || e === 4) {
      if (e === 3) { if (s % 4 === 2) this.bass(mtof(root - 12), t, six * 1.6, 0.9); if (s % 4 === 0) this.bass(mtof(root - 24), t, six * 0.9, 0.6); }
      else if (e === 4) { if (s === 0) this.bass(mtof(root - 24), t, six * 14, 0.5); }
      else if (s % 2 === 0) this.bass(mtof(root - 12 + (s % 8 === 6 ? 12 : 0)), t, six * 1.4, 0.7);
    }
    // pad
    if ((e === 0 || e === 1 || e === 4 || e === 5) && s === 0) for (const n of chord) this.pad(mtof(n), t, six * 16, e === 0 ? 0.5 : 0.35);
    // arp
    if (e === 2 || e === 4) {
      const n = chord[s % 3] + (s % 6 >= 3 ? 12 : 0);
      this.pluck(mtof(n + 12), t, six * 0.9, 0.35);
    }
    // lead
    if (e === 3 && s % 2 === 0) {
      const mot = (barIdx % 4 >= 2) ? plan.variant : plan.motif;
      const v = mot[((barIdx % 2) * 8) + s / 2];
      if (v >= 0) this.lead(mtof(spec.root + 12 + degToSemi(bar.deg + v)), t, six * 1.8, 0.5, spec.lead || 'square');
    }
  }

  // ---------------------------------------------------------------- instruments
  private env(g: GainNode, t: number, a: number, peak: number, dur: number, rel = 0.05) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + Math.max(a, dur - rel));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  }
  private kick(t: number, v: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.3); this.track(o, t + 0.3);
  }
  private noiseHit(t: number, v: number, dur: number, type: BiquadFilterType, f: number, out: AudioNode) {
    const ctx = this.ctx!, n = ctx.createBufferSource(); n.buffer = this.noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(fl).connect(g).connect(out); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02); this.track(n, t + dur);
  }
  private snare(t: number, v: number) {
    this.noiseHit(t, v * 0.7, 0.16, 'bandpass', 1800, this.music);
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    g.gain.setValueAtTime(v * 0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.12); this.track(o, t + 0.12);
  }
  private hat(t: number, v: number) { this.noiseHit(t, v * 0.35, 0.05, 'highpass', 7000, this.music); }
  private crash(t: number) { this.noiseHit(t, 0.35, 1.2, 'highpass', 4000, this.music); }
  private osc(type: OscillatorType, f: number, t: number, dur: number, v: number, filt?: number, detune = 0) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f; o.detune.value = detune;
    let node: AudioNode = o;
    if (filt) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filt; fl.Q.value = 4; o.connect(fl); node = fl; }
    node.connect(g).connect(this.music);
    this.env(g, t, 0.005, v, dur);
    o.start(t); o.stop(t + dur + 0.1); this.track(o, t + dur + 0.1);
  }
  private bass(f: number, t: number, dur: number, v: number) { this.osc('sawtooth', f, t, dur, v * 0.45, 600); }
  private pad(f: number, t: number, dur: number, v: number) {
    this.osc('sawtooth', f, t, dur, v * 0.08, 1400, -8); this.osc('sawtooth', f, t, dur, v * 0.08, 1400, 8);
  }
  private pluck(f: number, t: number, dur: number, v: number) { this.osc('triangle', f, t, dur, v * 0.3); }
  private lead(f: number, t: number, dur: number, v: number, type: OscillatorType) {
    this.osc(type, f, t, dur, v * 0.16, 3200, -6); this.osc(type, f, t, dur, v * 0.12, 3200, 7);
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

  async decode(data: ArrayBuffer): Promise<AudioBuffer> {
    const ctx = this.ensure(); if (!ctx) throw new Error('Web Audio not supported');
    return await ctx.decodeAudioData(data.slice(0));
  }
}

export const audio = new AudioEngine();
