// Synthesised sound: no audio files. Crowd bed from filtered noise, whistle/kick/horn from oscillators.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.crowdGain = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 3.2; }
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 700; filt.Q.value = 0.4;
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = 0.05;
    src.connect(filt).connect(this.crowdGain).connect(this.ctx.destination);
    src.start();
  }
  setCrowd(level) {
    if (!this.ctx || !this.crowdGain) return;
    this.crowdGain.gain.setTargetAtTime(this.muted ? 0 : level, this.ctx.currentTime, 0.4);
  }
  tone(freq, dur, type = 'sine', vol = 0.15, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  thump(power = 1) { this.tone(120, 0.12, 'sine', 0.22 * power, 45); }
  whistle(n = 1) { for (let i = 0; i < n; i++) this.tone(2350, 0.16, 'square', 0.045, 2250, i * 0.22); }
  post() { this.tone(880, 0.5, 'triangle', 0.16, 860); this.tone(1320, 0.35, 'sine', 0.08); }
  goal() {
    this.setCrowd(0.34);
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.16, null, i * 0.11));
    this.tone(196, 0.9, 'sawtooth', 0.07, 196, 0.1);
    setTimeout(() => this.setCrowd(0.07), 2600);
  }
  ui() { this.tone(660, 0.07, 'triangle', 0.08); }
  tackle() { this.tone(90, 0.16, 'sine', 0.2, 50); }
}
