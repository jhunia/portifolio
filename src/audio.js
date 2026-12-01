// All sound is generated here with the Web Audio API — no audio files.
// Drone + air + bells + soft pads + a beat, as described in the guide.

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // pentatonic steps for bells
const midiHz = (semi, base = 55) => base * Math.pow(2, semi / 12);

export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.swell = 0;
    this.pulse = 0;
    this.level = 0; // 0..1, drives the equaliser bars
    this._beatT = 0;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const t = (this.ctx = new AC());
    this.master = t.createGain();
    this.master.gain.value = 0;
    this.master.connect(t.destination);
    this.analyser = t.createAnalyser();
    this.analyser.fftSize = 64;
    this.master.connect(this.analyser);
    this.bins = new Uint8Array(this.analyser.frequencyBinCount);

    // simple reverb: a decaying noise impulse
    this.verb = t.createConvolver();
    this.verb.buffer = this._impulse(3.2);
    const verbGain = t.createGain();
    verbGain.gain.value = 0.5;
    this.verb.connect(verbGain).connect(this.master);

    // drone: 4 detuned oscillators through a swept low-pass
    this.droneFilter = t.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 260;
    this.droneFilter.Q.value = 6;
    this.droneGain = t.createGain();
    this.droneGain.gain.value = 0.16;
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.master);
    this.droneGain.connect(this.verb);
    [[0, -6], [7, 5], [12, -3], [19, 8]].forEach(([semi, cents], i) => {
      const o = t.createOscillator();
      o.type = i % 2 ? 'sawtooth' : 'triangle';
      o.frequency.value = midiHz(semi);
      o.detune.value = cents;
      const g = t.createGain();
      g.gain.value = i === 3 ? 0.18 : 0.32;
      o.connect(g).connect(this.droneFilter);
      o.start();
    });
    const lfo = t.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = t.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain).connect(this.droneFilter.frequency);
    lfo.start();

    // air: looped band-passed noise
    const air = t.createBufferSource();
    air.buffer = this._noise(3);
    air.loop = true;
    const bp = t.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 0.6;
    const airGain = t.createGain();
    airGain.gain.value = 0.025;
    air.connect(bp).connect(airGain).connect(this.master);
    air.start();

    this._pads();
  }

  enable() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    this.ctx.resume();
    this.enabled = true;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(0.8, this.ctx.currentTime + 1.5);
  }

  disable() {
    if (!this.ctx) return;
    this.enabled = false;
    this.master.gain.cancelScheduledValues(this.ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.6);
  }

  setSwell(v) { this.swell = v; }

  bell(step = 0, vol = 0.09) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const f = midiHz(SCALE[(step * 2 + 3) % SCALE.length] + 36);
    [[1, 1], [2.76, 0.35], [5.4, 0.12], [8.93, 0.05]].forEach(([ratio, g]) => {
      const o = this.ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * ratio;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(vol * g, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(1e-4, now + 3.5 / ratio + 0.5);
      o.connect(gain);
      gain.connect(this.master);
      gain.connect(this.verb);
      o.start(now);
      o.stop(now + 4.2);
    });
  }

  /** The "whoosh" when the gate opens, then 5 bells. */
  impact() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise(2.5);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(6000, t);
    f.frequency.exponentialRampToValueAtTime(180, t + 2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 2.3);
    src.connect(f).connect(g);
    g.connect(this.master);
    g.connect(this.verb);
    src.start(t);
    [0, 1, 2, 3, 4].forEach((i) => setTimeout(() => this.bell(i, 0.07), 120 + i * 110));
    this.setSwell(0);
  }

  update(dt) {
    this._beatT += dt;
    const period = 1.25 - this.swell * 0.55;
    if (this._beatT > period) { this._beatT = 0; this._beat(); }
    const n = this._beatT;
    this.pulse = Math.exp(-n * 9) + 0.6 * Math.exp(-Math.max(0, n - 0.22) * 11) * (n > 0.22);
    if (this.enabled && this.analyser) {
      this.analyser.getByteFrequencyData(this.bins);
      let sum = 0;
      for (let i = 0; i < 8; i++) sum += this.bins[i];
      this.level = sum / (8 * 255);
    } else {
      this.level += (0 - this.level) * Math.min(1, dt * 4);
    }
  }

  _beat() {
    if (!this.enabled || !this.ctx || this.swell <= 0.01) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.3);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25 * this.swell, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + 0.4);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.45);
  }

  _pads() {
    const play = () => {
      if (this.enabled && this.ctx) {
        const n = this.ctx.currentTime;
        [0, 7].forEach((semi, i) => {
          const o = this.ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = midiHz(semi + 24);
          o.detune.value = (i - 0.5) * 4;
          const g = this.ctx.createGain();
          g.gain.value = 0;
          g.gain.linearRampToValueAtTime(0.022, n + 3);
          g.gain.linearRampToValueAtTime(0, n + 9.5);
          o.connect(g);
          g.connect(this.verb);
          g.connect(this.master);
          o.start(n);
          o.stop(n + 10);
        });
      }
      this._padTimer = setTimeout(play, 8000);
    };
    play();
  }

  _noise(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _impulse(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }
}
