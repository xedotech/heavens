/* ============================================================
   NEON CITY: AWAKENING — audio.js
   100% procedural WebAudio: SFX, engines, sirens, weather,
   ambience and 4 synthesized radio stations. Zero audio files.
   ============================================================ */
'use strict';

const Sound = {
  ctx: null, master: null, sfxBus: null, musBus: null, ambBus: null,
  started: false, enabled: true,
  volMaster: 0.8, volMusic: 0.7, volSfx: 0.9,
  _noiseBuf: null, _voices: new Set(),
  radio: null, _stationIdx: 0, radioOn: false,
  _engineNodes: null, _sirenNodes: null, _rainGain: null, _rainOn: false,
  _ambNodes: null, _honkTimer: 0,

  /* ---------- boot ---------- */
  init() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 22; comp.ratio.value = 8; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(c.destination);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      this.musBus = c.createGain(); this.musBus.connect(this.master);
      this.ambBus = c.createGain(); this.ambBus.connect(this.master);
      this.applyVolumes();
      // shared noise buffer (2s white noise)
      const len = c.sampleRate * 2;
      this._noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this._noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.started = true;
      this._startAmbience();
      this.radio = new RadioEngine(this);
      this._startScheduler();
    } catch (e) { console.warn('Audio init failed', e); this.enabled = false; }
  },

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); },
  applyVolumes() {
    if (!this.started) return;
    this.master.gain.value = this.volMaster;
    this.sfxBus.gain.value = this.volSfx;
    this.musBus.gain.value = this.volMusic * 0.9;
    this.ambBus.gain.value = 0.5;
  },

  /* ---------- primitive voices ---------- */
  _osc(type, freq, t0, dur, gain, dest, opts = {}) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + (opts.attack || 0.005));
    if (opts.glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opts.glide), t0 + dur);
    g.gain.setTargetAtTime(0, t0 + dur * (opts.hold || 0.6), opts.decay || 0.05);
    o.connect(g); g.connect(dest || this.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.6);
    return o;
  },
  _noise(t0, dur, gain, dest, filter = {}) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this._noiseBuf; src.loop = true;
    src.playbackRate.value = filter.rate || 1;
    let node = src;
    if (filter.type) {
      const f = c.createBiquadFilter();
      f.type = filter.type; f.frequency.value = filter.freq || 1000; f.Q.value = filter.q || 0.8;
      if (filter.sweepTo) { f.frequency.setValueAtTime(filter.freq, t0); f.frequency.exponentialRampToValueAtTime(filter.sweepTo, t0 + dur); }
      src.connect(f); node = f;
    }
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.setTargetAtTime(0, t0 + dur * (filter.hold || 0.4), filter.decay || 0.05);
    node.connect(g); g.connect(dest || this.sfxBus);
    src.start(t0); src.stop(t0 + dur + 0.5);
    return src;
  },

  /* ---------- SFX library (all synthesized) ---------- */
  shot(kind) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    if (kind === 'pistol') {
      this._noise(t, 0.14, 0.5, null, { type: 'lowpass', freq: 3200, sweepTo: 500, decay: 0.04 });
      this._osc('square', 190, t, 0.09, 0.22, null, { glide: 60 });
    } else if (kind === 'smg') {
      this._noise(t, 0.09, 0.35, null, { type: 'bandpass', freq: 2400, q: 0.6, decay: 0.03 });
      this._osc('square', 240, t, 0.06, 0.16, null, { glide: 80 });
    } else if (kind === 'shotgun') {
      this._noise(t, 0.3, 0.7, null, { type: 'lowpass', freq: 1500, sweepTo: 220, decay: 0.09 });
      this._osc('sawtooth', 120, t, 0.2, 0.3, null, { glide: 40 });
    } else { // enemy far
      this._noise(t, 0.12, 0.16, null, { type: 'lowpass', freq: 900, decay: 0.05 });
    }
  },
  ric() { if (!this.started) return; const t = this.ctx.currentTime; this._osc('sine', 2400 + Math.random() * 1600, t, 0.16, 0.05, null, { glide: 700 }); },
  hit() { if (!this.started) return; const t = this.ctx.currentTime; this._noise(t, 0.08, 0.3, null, { type: 'lowpass', freq: 800, decay: 0.03 }); this._osc('sine', 140, t, 0.09, 0.25, null, { glide: 60 }); },
  explo(big) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._noise(t, big ? 1.4 : 0.9, big ? 0.9 : 0.6, null, { type: 'lowpass', freq: 900, sweepTo: 90, decay: 0.3 });
    this._osc('sine', 110, t, big ? 1.1 : 0.7, 0.7, null, { glide: 28 });
    this._osc('sawtooth', 70, t, 0.4, 0.3, null, { glide: 30 });
  },
  crash(force) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.25, clamp(force * 0.06, 0.1, 0.55), null, { type: 'bandpass', freq: 1800, q: 0.5, decay: 0.07 });
    this._osc('sine', 90, t, 0.12, clamp(force * 0.03, 0.05, 0.3), null, { glide: 50 });
  },
  step(run) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.05, run ? 0.09 : 0.05, null, { type: 'lowpass', freq: 500, decay: 0.02, rate: 0.7 + Math.random() * 0.5 });
  },
  jump() { if (!this.started) return; this._noise(this.ctx.currentTime, 0.1, 0.06, null, { type: 'lowpass', freq: 700, decay: 0.03 }); },
  land() { if (!this.started) return; this._noise(this.ctx.currentTime, 0.12, 0.14, null, { type: 'lowpass', freq: 400, decay: 0.04 }); },
  pickup() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._osc('sine', 660, t, 0.09, 0.16); this._osc('sine', 990, t + 0.08, 0.14, 0.16);
  },
  cash() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._osc('sine', 1320, t, 0.1, 0.12); this._osc('sine', 1760, t + 0.07, 0.12, 0.12); this._osc('sine', 2200, t + 0.14, 0.16, 0.1);
  },
  ui() { if (!this.started) return; this._osc('square', 880, this.ctx.currentTime, 0.05, 0.06); },
  uiBig() { if (!this.started) return; const t = this.ctx.currentTime; this._osc('sawtooth', 220, t, 0.3, 0.1, null, { glide: 440 }); this._osc('square', 440, t + 0.05, 0.25, 0.06); },
  horn() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._osc('sawtooth', 370, t, 0.35, 0.14); this._osc('sawtooth', 466, t, 0.35, 0.14);
  },
  sirenBlast() { if (!this.started) return; this._noise(this.ctx.currentTime, 0.4, 0.2, null, { type: 'bandpass', freq: 900, q: 2, decay: 0.1 }); },
  scream() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const f = 500 + Math.random() * 400;
    this._osc('sawtooth', f, t, 0.4, 0.06, null, { glide: f * 1.6, attack: 0.04, hold: 0.3, decay: 0.08 });
  },
  splash() { if (!this.started) return; this._noise(this.ctx.currentTime, 0.5, 0.3, null, { type: 'lowpass', freq: 1200, sweepTo: 300, decay: 0.15 }); },
  glitch(strength = 1) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.25 * strength, 0.25, null, { type: 'bandpass', freq: 300 + Math.random() * 2000, q: 6, decay: 0.05, hold: 0.2 });
    this._osc('square', 55 + Math.random() * 90, t, 0.2, 0.12, null, { glide: 40 + Math.random() * 400 });
  },
  heartbeat() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this._osc('sine', 55, t, 0.16, 0.5, null, { glide: 38 });
    this._osc('sine', 55, t + 0.24, 0.14, 0.4, null, { glide: 38 });
  },
  jingle(win) {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    const seq = win ? [523, 659, 784, 1047] : [400, 340, 280, 210];
    seq.forEach((f, i) => {
      this._osc(win ? 'triangle' : 'sawtooth', f, t + i * 0.14, win ? 0.3 : 0.25, 0.14);
      if (win) this._osc('sine', f * 2, t + i * 0.14, 0.25, 0.05);
    });
  },
  levelup() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    [392, 494, 587, 784].forEach((f, i) => this._osc('square', f, t + i * 0.09, 0.22, 0.08));
  },
  static() { if (!this.started) return; this._noise(this.ctx.currentTime, 0.25, 0.18, null, { type: 'highpass', freq: 2000, decay: 0.05 }); },

  /* ---------- loops: engine / siren / rain / ambience ---------- */
  engineStart() {
    if (!this.started || this._engineNodes) return;
    const c = this.ctx;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 60;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 91;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400; f.Q.value = 2;
    const g = c.createGain(); g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxBus);
    o1.start(); o2.start();
    this._engineNodes = { o1, o2, f, g };
  },
  engineUpdate(speed, throttle, inCar) {
    if (!this._engineNodes) return;
    const n = this._engineNodes;
    const rpm = 55 + Math.abs(speed) * 4.5 + (throttle > 0 ? 22 : 0);
    const t = this.ctx.currentTime;
    n.o1.frequency.setTargetAtTime(rpm, t, 0.08);
    n.o2.frequency.setTargetAtTime(rpm * 1.52, t, 0.08);
    n.f.frequency.setTargetAtTime(300 + Math.abs(speed) * 60, t, 0.1);
    n.g.gain.setTargetAtTime(inCar ? clamp(0.05 + Math.abs(speed) * 0.006 + (throttle > 0 ? 0.03 : 0), 0, 0.16) : 0, t, 0.12);
  },
  engineStop() {
    if (!this._engineNodes) return;
    try { this._engineNodes.o1.stop(); this._engineNodes.o2.stop(); } catch (e) { }
    this._engineNodes = null;
  },

  sirenStart() {
    if (!this.started || this._sirenNodes) return;
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 700;
    const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 1.4;
    const lg = c.createGain(); lg.gain.value = 160;
    lfo.connect(lg); lg.connect(o.frequency);
    const g = c.createGain(); g.gain.value = 0;
    o.connect(g); g.connect(this.sfxBus);
    o.start(); lfo.start();
    this._sirenNodes = { o, g };
  },
  sirenUpdate(vol) {
    if (!this._sirenNodes) return;
    this._sirenNodes.g.gain.setTargetAtTime(vol * 0.08, this.ctx.currentTime, 0.2);
  },
  sirenStop() {
    if (!this._sirenNodes) return;
    try { this._sirenNodes.o.stop(); } catch (e) { }
    this._sirenNodes = null;
  },

  rainSet(on, intensity) {
    if (!this.started) return;
    if (on && !this._rainOn) {
      const c = this.ctx;
      const src = c.createBufferSource(); src.buffer = this._noiseBuf; src.loop = true; src.playbackRate.value = 0.8;
      const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900;
      const g = c.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.ambBus);
      src.start();
      this._rainGain = g; this._rainOn = true;
    }
    if (!on && this._rainOn) { try { this._rainGain.disconnect(); } catch (e) { } this._rainGain = null; this._rainOn = false; }
    if (this._rainGain) this._rainGain.gain.setTargetAtTime(0.10 * intensity, this.ctx.currentTime, 1.2);
  },

  _startAmbience() {
    const c = this.ctx;
    // low city rumble
    const src = c.createBufferSource(); src.buffer = this._noiseBuf; src.loop = true; src.playbackRate.value = 0.3;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    const g = c.createGain(); g.gain.value = 0.05;
    src.connect(f); f.connect(g); g.connect(this.ambBus);
    src.start();
    this._ambNodes = { src };
  },
  honkMaybe(dt, trafficNearby) {
    // random distant honks for city flavor
    this._honkTimer -= dt;
    if (this._honkTimer <= 0) {
      this._honkTimer = 4 + Math.random() * 14;
      if (trafficNearby && Math.random() < 0.5 && this.started) {
        const t = this.ctx.currentTime;
        const f = 300 + Math.random() * 300;
        this._osc('sawtooth', f, t, 0.3, 0.03); this._osc('sawtooth', f * 1.26, t, 0.3, 0.03);
      }
    }
  },

  /* ---------- master scheduler for radio ---------- */
  _startScheduler() {
    const tick = () => {
      if (!this.ctx) return;
      try { if (this.radio) this.radio.tick(); } catch (e) { console.warn('radio tick', e); }
      setTimeout(tick, 90);
    };
    tick();
  },

  /* radio controls */
  radioToggle() { if (!this.started) return; this.radioOn = !this.radioOn; if (this.radioOn) this.radio.play(); else this.radio.stop(); return this.radioOn; },
  radioNext() {
    if (!this.started) return;
    this._stationIdx = (this._stationIdx + 1) % this.radio.stations.length;
    this.static();
    if (this.radioOn) { this.radio.play(); }
    return this.stationName();
  },
  stationName() { return this.started ? this.radio.stations[this._stationIdx].name : 'OFF'; },
};

/* ============================================================
   RadioEngine — procedural music sequencer
   ============================================================ */
class RadioEngine {
  constructor(sound) {
    this.s = sound;
    this.stations = [
      this._makeVolt(), this._makeLowFi(), this._makePulse(), this._makeSignalLost(),
    ];
    this.cur = 0;
    this.playing = false;
    this.step = 0;
    this.nextTime = 0;
    this.bar = 0;
    this.rng = mulberry32(12345);
  }
  play() { this.playing = true; this.step = 0; this.bar = 0; this.nextTime = this.s.ctx.currentTime + 0.08; this.rng = mulberry32((Math.random() * 1e9) | 0); }
  stop() { this.playing = false; }

  _makeVolt() {
    return {
      name: 'VOLT FM 101.3', bpm: 106, key: 110, // A
      chords: [[0, 3, 7], [-4, 0, 5], [3, 7, 10], [-2, 2, 5]], // Am F C G-ish
      style: 'synthwave',
    };
  }
  _makeLowFi() {
    return {
      name: 'LOW/FI 88.8', bpm: 74, key: 98, // G
      chords: [[0, 4, 7, 11], [-3, 2, 5, 9], [-7, 0, 4, 7], [-5, -1, 2, 7]], // maj7 voicings
      style: 'lofi',
    };
  }
  _makePulse() {
    return {
      name: 'PULSE 201.9', bpm: 128, key: 87.3, // F
      chords: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [-2, 1, 5]],
      style: 'techno',
    };
  }
  _makeSignalLost() {
    return { name: 'SIGNAL LOST ┃┃┃', bpm: 60, key: 55, chords: [[0, 1, 6], [0, 1, 6], [-1, 0, 6], [0, 1, 6]], style: 'dark' };
  }

  tick() {
    if (!this.playing || !this.s.started) return;
    const st = this.stations[this.s._stationIdx];
    const c = this.s.ctx;
    const spb = 60 / st.bpm / 4; // 16th note
    while (this.nextTime < c.currentTime + 0.18) {
      this._step(st, this.step, this.bar, this.nextTime);
      this.step++;
      if (this.step >= 16) { this.step = 0; this.bar++; }
      this.nextTime += spb;
    }
  }

  _f(st, semi) { return st.key * Math.pow(2, semi / 12); }

  _step(st, step, bar, t) {
    const s = this.s, mus = s.musBus;
    const beat = step % 4, barStep = step; // 0..15
    const chord = st.chords[bar % st.chords.length];
    const r = this.rng();

    if (st.style === 'synthwave') {
      // kick 4 on floor
      if (beat === 0) this._kick(t, 0.5);
      if (barStep === 8 && bar % 2 === 1) this._snare(t, 0.35);
      if (barStep === 4 || barStep === 12) this._snare(t, 0.35);
      if (beat === 2 || (beat === 0 && r < 0.5)) this._hat(t, 0.12);
      // bass 8ths
      if (step % 2 === 0) s._osc('sawtooth', this._f(st, chord[0] - 12), t, spb2(st, 1.8), 0.16, mus, { glide: this._f(st, chord[0] - 12) });
      // arp 16ths
      const arpNote = chord[(step + bar) % chord.length] + (step % 8 >= 4 ? 12 : 0);
      s._osc('square', this._f(st, arpNote + 12), t, 0.09, 0.045, mus);
      // pad on bar start
      if (step === 0) chord.forEach(sm => s._osc('sawtooth', this._f(st, sm), t, spb2(st, 16), 0.018, mus));
      // lead hook
      if (bar % 4 === 3 && step % 4 === 0 && r < 0.8) {
        s._osc('triangle', this._f(st, chord[2] + 12), t, 0.35, 0.06, mus);
      }
    } else if (st.style === 'lofi') {
      // swung soft drums
      if (barStep === 0 || barStep === 10) this._kick(t, 0.4);
      if (barStep === 4 || barStep === 12) this._snare(t, 0.18);
      if (step % 2 === 0) this._hat(t, 0.05, step % 4 === 0 ? 1 : 0.75);
      if (step === 0) {
        chord.forEach((sm, i) => s._osc('triangle', this._f(st, sm), t + i * 0.012, spb2(st, 15), 0.05, mus));
      }
      if (barStep === 6 && r < 0.6) s._osc('sine', this._f(st, chord[(bar + 1) % chord.length] + 12), t, 0.5, 0.05, mus);
      // vinyl crackle
      if (r < 0.22) s._noise(t, 0.03, 0.02, mus, { type: 'highpass', freq: 4000 });
    } else if (st.style === 'techno') {
      if (beat === 0) this._kick(t, 0.6);
      if (step % 4 === 2) this._hat(t, 0.14);
      if (barStep === 8) this._snare(t, 0.2);
      // rumble bass offbeat
      if (step % 4 === 2) s._osc('sawtooth', this._f(st, chord[0] - 12), t, 0.11, 0.14, mus, { glide: this._f(st, chord[0] - 12) * 0.99 });
      // acid blip
      if (r < 0.35) s._osc('square', this._f(st, chord[(step * 3) % chord.length] + 12), t, 0.07, 0.05, mus, { glide: this._f(st, chord[0] + 24) });
      if (step === 0) s._osc('sawtooth', this._f(st, chord[0]), t, spb2(st, 16), 0.02, mus);
    } else { // dark / signal lost
      if (beat === 0 && bar % 2 === 0) this._kick(t, 0.7);
      if (step === 0) chord.forEach(sm => s._osc('sawtooth', this._f(st, sm), t, spb2(st, 30), 0.03, mus));
      if (r < 0.05) s._noise(t, 0.2, 0.06, mus, { type: 'bandpass', freq: 800 + r * 20000, q: 20 });
      if (barStep === 8 && r < 0.4) s._osc('sine', this._f(st, 12 + chord[1]), t, 1.2, 0.03, mus);
    }
  }

  _kick(t, g) {
    const s = this.s, c = s.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    const gn = c.createGain();
    gn.gain.setValueAtTime(g * 0.5, t); gn.gain.setTargetAtTime(0, t + 0.02, 0.08);
    o.connect(gn); gn.connect(s.musBus); o.start(t); o.stop(t + 0.5);
  }
  _snare(t, g) {
    const s = this.s, c = s.ctx;
    const src = c.createBufferSource(); src.buffer = s._noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
    const gn = c.createGain();
    gn.gain.setValueAtTime(g * 0.4, t); gn.gain.setTargetAtTime(0, t, 0.06);
    src.connect(f); f.connect(gn); gn.connect(s.musBus); src.start(t); src.stop(t + 0.3);
  }
  _hat(t, g, open = 1) {
    const s = this.s, c = s.ctx;
    const src = c.createBufferSource(); src.buffer = s._noiseBuf; src.loop = true; src.playbackRate.value = 1.6;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 8000;
    const gn = c.createGain();
    gn.gain.setValueAtTime(g * 0.35, t); gn.gain.setTargetAtTime(0, t + 0.01, 0.02 * open);
    src.connect(f); f.connect(gn); gn.connect(s.musBus); src.start(t); src.stop(t + 0.4);
  }
}
function spb2(st, beats) { return (60 / st.bpm) * beats * 0.92; }
