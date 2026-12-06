// Procedural Web Audio API Sound Engine (zero external files required)

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.55;
    this.noiseBuffer = null;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 1.5;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  playFilteredNoise(duration, freq, q, gainAmt, type = 'bandpass', pitchSlide = null) {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, now);
    if (pitchSlide) filter.frequency.exponentialRampToValueAtTime(pitchSlide, now + duration);
    filter.Q.value = q;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainAmt * this.volume, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now, Math.random() * 0.5, duration);
  }

  playTone(freq, endFreq, duration, type = 'triangle', gainAmt = 0.25) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainAmt * this.volume, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playFootstep(material = 'grass') {
    const r = 0.85 + Math.random() * 0.3;
    if (material === 'stone') {
      this.playFilteredNoise(0.08, 420 * r, 2.2, 0.22);
      this.playTone(130 * r, 80, 0.06, 'triangle', 0.14);
    } else if (material === 'wood') {
      this.playTone(185 * r, 110, 0.08, 'triangle', 0.22);
      this.playFilteredNoise(0.06, 620 * r, 3.0, 0.12);
    } else if (material === 'sand' || material === 'snow') {
      this.playFilteredNoise(0.11, 1450 * r, 1.2, 0.18, 'highpass');
    } else {
      this.playFilteredNoise(0.09, 780 * r, 1.5, 0.18);
    }
  }

  playBlockBreak(material = 'stone') {
    const r = 0.9 + Math.random() * 0.25;
    if (material === 'glass') {
      this.playFilteredNoise(0.22, 3200 * r, 1.5, 0.35, 'highpass');
      this.playTone(1800 * r, 900, 0.14, 'sine', 0.2);
      this.playTone(2600 * r, 1200, 0.12, 'triangle', 0.16);
    } else if (material === 'wood') {
      this.playTone(220 * r, 95, 0.14, 'square', 0.2);
      this.playFilteredNoise(0.15, 550 * r, 1.8, 0.28);
    } else if (material === 'stone') {
      this.playFilteredNoise(0.18, 380 * r, 1.6, 0.38, 'bandpass', 140);
      this.playTone(145 * r, 55, 0.14, 'triangle', 0.25);
    } else {
      this.playFilteredNoise(0.16, 680 * r, 1.2, 0.30, 'bandpass', 260);
    }
  }

  playBlockPlace(material = 'stone') {
    const r = 0.92 + Math.random() * 0.18;
    const base = material === 'wood' ? 240 : material === 'glass' ? 520 : 180;
    this.playTone(base * r, base * 0.62, 0.09, 'triangle', 0.26);
    this.playFilteredNoise(0.07, 900 * r, 2.0, 0.15);
  }

  playPickup() {
    this.playTone(540, 1080, 0.11, 'sine', 0.22);
  }

  playSplash() {
    this.playFilteredNoise(0.36, 1100, 0.9, 0.36, 'bandpass', 320);
  }

  playSwing() {
    this.playFilteredNoise(0.08, 900, 1.4, 0.12, 'bandpass', 400);
  }

  playMobHit() {
    this.playTone(260, 115, 0.14, 'sawtooth', 0.22);
    this.playFilteredNoise(0.1, 600, 1.5, 0.2);
  }

  playHurt() {
    this.playTone(190, 75, 0.22, 'sawtooth', 0.32);
    this.playFilteredNoise(0.16, 420, 1.2, 0.25);
  }

  playFuse() {
    this.playFilteredNoise(0.6, 2600, 1.2, 0.24, 'highpass', 1400);
  }

  playExplosion() {
    this.playFilteredNoise(0.85, 220, 0.7, 0.75, 'lowpass', 45);
    this.playTone(95, 24, 0.65, 'sawtooth', 0.52);
  }

  playEat() {
    this.playFilteredNoise(0.11, 1300, 1.8, 0.24);
    setTimeout(() => this.playFilteredNoise(0.11, 1050, 1.8, 0.24), 120);
  }

  playClick() {
    this.playTone(640, 480, 0.045, 'sine', 0.12);
  }
}
