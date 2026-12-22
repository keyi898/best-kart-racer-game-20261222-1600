// audio.js — tiny WebAudio synth: engine hum, countdown beeps, item jingles,
// drift sparks, boost whoosh and a finish fanfare. No audio files.

export class SoundBank {
  constructor() { this.ctx = null; this.engine = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }
  tone(freq, dur, type = 'sine', vol = 0.25, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.2, freq = 900, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t);
  }
  startEngine() {
    if (!this.ctx || this.engine) return;
    const o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain(); g.gain.value = 0.0;
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.value = 70; o2.frequency.value = 35;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
    o.start(); o2.start();
    this.engine = { o, o2, g, f };
  }
  setEngine(speedRatio, boosting) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const base = 62 + speedRatio * 210 + (boosting ? 46 : 0);
    this.engine.o.frequency.setTargetAtTime(base, t, 0.06);
    this.engine.o2.frequency.setTargetAtTime(base / 2, t, 0.06);
    this.engine.f.frequency.setTargetAtTime(480 + speedRatio * 1500, t, 0.08);
    this.engine.g.gain.setTargetAtTime(this.muted ? 0 : 0.035 + speedRatio * 0.05, t, 0.09);
  }
  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.16); }
  pickup() { [660, 880, 1320].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.22, null, i * 0.07)); }
  boost() { this.noise(0.55, 0.30, 1400); this.tone(240, 0.5, 'sawtooth', 0.10, 720); }
  driftSpark(level) { this.noise(0.08, 0.05 + level * 0.05, 2600 + level * 900); }
  hit() { this.noise(0.3, 0.32, 420); this.tone(180, 0.35, 'square', 0.18, 60); }
  shieldUp() { this.tone(520, 0.3, 'sine', 0.2, 980); }
  throwItem() { this.tone(900, 0.22, 'triangle', 0.16, 380); }
  lap() { [784, 988, 1175].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.2, null, i * 0.09)); }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.24, null, i * 0.16));
    this.noise(0.8, 0.10, 3200, 0.2);
  }
}
