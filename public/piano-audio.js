// Synthesized piano — additive synthesis, no samples, works offline.
// Each note: ~10 slightly inharmonic partials (like real piano strings), with
// higher partials decaying faster, detuned "unison strings" on the lowest
// partials for natural beating, a hammer-noise transient, and a lowpass that
// closes over time (bright attack, mellow tail). Softer strikes are darker.
import { softClipCurve } from './audio.js';

const PARTIALS = [1, 0.62, 0.42, 0.3, 0.2, 0.14, 0.1, 0.07, 0.05, 0.035];
const INHARMONICITY = 0.0004;

export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

export class Piano {
  constructor(ctx) {
    this.ctx = ctx;
    this.voices = new Map();
    this.sustain = false;

    this.bus = ctx.createGain();
    const hp = filt(ctx, 'highpass', 35);
    const presence = filt(ctx, 'peaking', 2500, 0.9);
    presence.gain.value = 3;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 3;
    comp.attack.value = 0.004; comp.release.value = 0.3;
    const makeup = ctx.createGain();
    makeup.gain.value = 2.6;
    const shaper = ctx.createWaveShaper();
    shaper.curve = softClipCurve(1.3);
    this.out = ctx.createGain();
    this.bus.connect(hp).connect(presence).connect(comp).connect(makeup).connect(shaper).connect(this.out).connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 0.1);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setVolume(v) { this.out.gain.value = v; }

  setSustain(on) {
    this.sustain = on;
    if (!on) for (const [m, v] of [...this.voices]) if (!v.keyDown) this.release(m);
  }

  noteOn(m, vel = 0.8) {
    const ctx = this.ctx;
    if (ctx.state === 'suspended' && !(ctx instanceof OfflineAudioContext)) ctx.resume();
    if (this.voices.has(m)) this.release(m, 0.02);
    vel = Math.max(0.2, Math.min(1, vel));
    const t = ctx.currentTime + 0.002;
    const f = mtof(m);

    const amp = ctx.createGain();
    amp.gain.value = 0.2 * vel;
    const lp = filt(ctx, 'lowpass', Math.min(16000, f * (5 + 10 * vel)), 0.5);
    lp.frequency.setTargetAtTime(f * 3 + 500, t + 0.02, 0.9);
    amp.connect(lp).connect(this.bus);

    const oscs = [];
    const baseTau = 1.8 * Math.pow(261.6 / f, 0.55);
    PARTIALS.forEach((a, i) => {
      const n = i + 1;
      const fn = n * f * Math.sqrt(1 + INHARMONICITY * n * n);
      if (fn > 12000) return;
      const level = a * Math.pow(vel, i * 0.25);
      const tau = baseTau / Math.pow(n, 0.6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.004);
      g.gain.setTargetAtTime(level * 0.45, t + 0.004, 0.06);   // initial "prompt" decay
      g.gain.setTargetAtTime(0, t + 0.15, tau);                // long aftersound
      g.connect(amp);
      const unison = n <= 3 ? [1, 1.0011] : [1];
      for (const det of unison) {
        const o = ctx.createOscillator();
        o.frequency.value = fn * det;
        o.connect(unison.length > 1 ? halve(ctx, g) : g);
        o.start(t);
        oscs.push(o);
      }
    });

    // hammer strike
    const hb = filt(ctx, 'bandpass', Math.min(f * 6, 6000), 1);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.35 * vel, t);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    const ns = ctx.createBufferSource();
    ns.buffer = this.noiseBuf;
    ns.connect(hb).connect(hg).connect(amp);
    ns.start(t); ns.stop(t + 0.04);

    const maxLife = baseTau * 6 + 0.5;
    oscs.forEach(o => o.stop(t + maxLife));
    this.voices.set(m, { amp, oscs, keyDown: true });
  }

  noteOff(m) {
    const v = this.voices.get(m);
    if (!v) return;
    v.keyDown = false;
    if (!this.sustain) this.release(m);
  }

  // damper falls on the string
  release(m, time = 0.12) {
    const v = this.voices.get(m);
    if (!v) return;
    this.voices.delete(m);
    const t = this.ctx.currentTime;
    const g = v.amp.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
    g.setTargetAtTime(0, t, time / 3);
    v.oscs.forEach(o => { try { o.stop(t + time * 3); } catch {} });
  }

  releaseAll() { for (const m of [...this.voices.keys()]) this.release(m); }
}

function filt(ctx, type, freq, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  return f;
}
function halve(ctx, dest) {
  const g = ctx.createGain();
  g.gain.value = 0.5;
  g.connect(dest);
  return g;
}
