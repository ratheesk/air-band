// Synthesized drum kit — no sample files, so it works fully offline.
//
// Loudness chain (voices -> bus):
//   bus -> highpass 80Hz -> presence EQ (+2.8kHz) -> drive -> tanh soft-clip -> volume -> out
//   bus -> short synthesized room reverb -> (joins before the clipper)
// Digital audio can't exceed full scale, so perceived loudness comes from
// (a) spending headroom only on frequencies small speakers can reproduce,
// (b) energy in the 1-5kHz band ears are most sensitive to, and
// (c) longer sustain (ears judge loudness over ~300ms, not the peak).
export const AUDIO_VERSION = 'v8';
const DRIVE = 4.5;

export class DrumKit {
  constructor(ctx) {
    this.ctx = ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const c = this.ctx;

    this.bus = c.createGain();                  // all voices mix here
    const hp = this.filter('highpass', 80, 0.7);
    const presence = this.filter('peaking', 2800, 0.8);
    presence.gain.value = 8;
    const air = this.filter('highshelf', 8000);
    air.gain.value = 3;
    const drive = c.createGain();
    drive.gain.value = DRIVE;
    const shaper = c.createWaveShaper();
    shaper.curve = softClipCurve(2.6);
    shaper.oversample = 'none';                 // oversampling filters overshoot past 0 dBFS on cymbals
    this.out = c.createGain();                  // user volume, post-clipper
    this.bus.connect(hp).connect(presence).connect(air).connect(drive).connect(shaper).connect(this.out).connect(c.destination);

    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Room reverb from a generated impulse response (no files needed).
    const verb = c.createConvolver();
    verb.buffer = roomImpulse(c, 0.7);
    const wet = c.createGain();
    wet.gain.value = 0.35;
    this.bus.connect(verb).connect(wet).connect(hp);
  }

  resume() { return this.ctx.resume(); }
  setVolume(v) { this.out.gain.value = v; }
  get state() { return this.ctx.state; }

  play(id, vel = 1) {
    if (this.ctx.state === 'suspended' && !(this.ctx instanceof OfflineAudioContext)) this.ctx.resume();
    const t = this.ctx.currentTime + 0.002;
    const v = 0.6 + 0.4 * Math.max(0, Math.min(1, vel)); // soft strikes still come through clearly
    switch (id) {
      case 'kick': return this.kick(t, v);
      case 'snare': return this.snare(t, v);
      case 'hihat': return this.hihat(t, v);
      case 'crash': return this.crash(t, v);
      case 'ride': return this.ride(t, v);
      case 'tom1': return this.tom(t, v, 220);
      case 'tom2': return this.tom(t, v, 165);
      case 'floor': return this.tom(t, v, 120);
    }
  }

  env(t, peak, decay, attack = 0.002) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    g.connect(this.bus);
    return g;
  }

  osc(type, t, dur, dest, f0, f1, glide) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
    o.connect(dest);
    o.start(t); o.stop(t + dur);
  }

  noise(t, dur, dest) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur);
  }

  filter(type, freq, q = 0.7) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    return f;
  }

  kick(t, v) {
    this.osc('sine', t, 0.6, this.env(t, v * 0.5, 0.55), 160, 60, 0.1);          // body
    this.osc('triangle', t, 0.12, this.env(t, v * 0.4, 0.1), 360, 120, 0.06);     // knock
    const bp = this.filter('bandpass', 2200, 0.8);
    bp.connect(this.env(t, v * 1.1, 0.05));
    this.noise(t, 0.08, bp);                                                      // beater click
  }

  snare(t, v) {
    const bp = this.filter('bandpass', 3200, 0.5);
    bp.connect(this.env(t, v * 0.8, 0.32));
    this.noise(t, 0.35, bp);                                                      // wires
    this.osc('triangle', t, 0.2, this.env(t, v * 0.5, 0.16), 280, 190, 0.07);    // shell
    this.osc('sine', t, 0.1, this.env(t, v * 0.3, 0.08), 520, 340, 0.04);
  }

  tom(t, v, f) {
    this.osc('sine', t, 0.7, this.env(t, v * 0.45, 0.6), f * 1.5, f, 0.05);
    this.osc('triangle', t, 0.35, this.env(t, v * 0.55, 0.3), f * 3, f * 2, 0.08); // overtone
    const bp = this.filter('bandpass', 1800, 0.7);
    bp.connect(this.env(t, v * 0.8, 0.07));
    this.noise(t, 0.08, bp);                                                       // stick attack
  }

  // 808-style metallic tone: six detuned square waves through filters
  metal(t, peak, decay, hpFreq, fund) {
    const bp = this.filter('bandpass', 9000, 0.5);
    const hp = this.filter('highpass', hpFreq);
    bp.connect(hp).connect(this.env(t, peak, decay));
    for (const r of [2, 3, 4.16, 5.43, 6.79, 8.21]) this.osc('square', t, decay + 0.05, bp, fund * r);
  }

  hihat(t, v) {
    this.metal(t, v * 0.9, 0.14, 5000, 40);
    const bp = this.filter('bandpass', 7000, 0.6);
    bp.connect(this.env(t, v * 0.7, 0.1));
    this.noise(t, 0.12, bp);
  }

  ride(t, v) {
    this.metal(t, v * 0.45, 1.1, 3500, 60);
    this.osc('sine', t, 0.7, this.env(t, v * 0.15, 0.6), 2600);                  // bell ping
  }

  crash(t, v) {
    this.metal(t, v * 0.22, 1.7, 3500, 48);
    const hp = this.filter('highpass', 3500);
    hp.connect(this.env(t, v * 0.25, 1.6, 0.004));
    this.noise(t, 1.7, hp);
  }
}

export function softClipCurve(k) {
  const n = 2048, curve = new Float32Array(n), norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = 0.95 * Math.tanh(k * x) / norm;
  }
  return curve;
}

function roomImpulse(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}
