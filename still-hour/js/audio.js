// Procedural score and sound design. Everything here is synthesized.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const CH = {
  Dm: [38, 50, 57, 62, 65], Bb: [34, 46, 53, 58, 62], F: [41, 48, 57, 60, 65], C: [36, 48, 55, 60, 64], Am: [45, 52, 57, 60, 64],
  Gm: [43, 50, 55, 58, 62], A: [45, 52, 57, 61, 64], Eb: [39, 51, 58, 63, 67], Dsus: [38, 50, 57, 62, 64], Cs: [37, 49, 52, 55, 61]
};
const THEME = [[69, 1], [74, 1], [76, 1], [77, 3], [76, 1], [74, 1], [72, 1], [69, 3], [70, 1], [69, 1], [67, 1], [65, 2], [64, 1], [62, 6]];

export const AU = {
  ctx: null, ready: false, mood: 'none', vol: { music: 0.55, sfx: 0.9 },
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = C.createGain(); this.master.gain.value = 0.85;
    this.comp = C.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 3;
    this.lp = C.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = 0.7;
    this.master.connect(this.lp); this.lp.connect(this.comp); this.comp.connect(C.destination);
    this.music = C.createGain(); this.music.gain.value = this.vol.music; this.music.connect(this.master);
    this.sfxBus = C.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.master);
    this.rev = C.createConvolver(); this.rev.buffer = this.impulse(4.5, 2.6);
    this.revGain = C.createGain(); this.revGain.gain.value = 0.7; this.rev.connect(this.revGain); this.revGain.connect(this.master);
    this.noiseBuf = (() => { const b = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    this.ready = true;
    this.startWind();
    this.nextT = C.currentTime + 0.1; this.stepN = 0;
    setInterval(() => this.tick(), 60);
  },
  impulse(sec, decay) {
    const C = this.ctx, n = C.sampleRate * sec, b = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  },
  env(g, t, a, peak, d, sus = 0) {
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sus, 0.0001), t + a + d);
  },
  out(node, dry = 1, wet = 0.3, bus) {
    const C = this.ctx; const g = C.createGain(); g.gain.value = dry; node.connect(g); g.connect(bus || this.music);
    if (wet > 0) { const w = C.createGain(); w.gain.value = wet; node.connect(w); w.connect(this.rev); }
  },
  noise(t, dur) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(t, Math.random()); s.stop(t + dur + 0.05); return s; },
  // ---------- instruments ----------
  pad(notes, t, dur, vol = 0.05, cut = 900) {
    const C = this.ctx; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.5;
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(2, dur * 0.35));
    g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.5);
    for (const m of notes) for (const det of [-7, 6]) {
      const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 1.6);
    }
    f.connect(g); this.out(g, 1, 0.5);
  },
  cello(m, t, dur, vol = 0.09) {
    const C = this.ctx; const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
    const lfo = C.createOscillator(); lfo.frequency.value = 5.2; const lg = C.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(mtof(m) * 0.006, t + 0.6);
    lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 1);
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 1.2;
    const f2 = C.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 420; f2.gain.value = 6;
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.22); g.gain.setValueAtTime(vol * 0.85, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
    o.connect(f); f.connect(f2); f2.connect(g); o.start(t); o.stop(t + dur + 0.6); this.out(g, 1, 0.55);
  },
  choir(notes, t, dur, vol = 0.04) {
    const C = this.ctx; const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 1.8); g.gain.setValueAtTime(vol, t + dur * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + dur + 2);
    for (const fq of [650, 1080, 2650]) {
      const bp = C.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fq; bp.Q.value = 9; bp.connect(g);
      for (const m of notes) for (const det of [-9, 0, 8]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(bp); o.start(t); o.stop(t + dur + 2.1); }
    }
    this.out(g, 1, 0.8);
  },
  pluck(m, t, vol = 0.08) {
    const C = this.ctx; const o = C.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m);
    const o2 = C.createOscillator(); o2.type = 'sine'; o2.frequency.value = mtof(m) * 2;
    const g = C.createGain(); this.env(g, t, 0.005, vol, 1.6); o.connect(g); o2.connect(g); o.start(t); o2.start(t); o.stop(t + 1.8); o2.stop(t + 1.8); this.out(g, 1, 0.4);
  },
  taiko(t, vol = 0.5, p = 1) {
    const C = this.ctx; const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110 * p, t); o.frequency.exponentialRampToValueAtTime(42 * p, t + 0.35);
    const g = C.createGain(); this.env(g, t, 0.004, vol, 0.6); o.connect(g); o.start(t); o.stop(t + 0.7);
    const n = this.noise(t, 0.12); const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; const ng = C.createGain(); this.env(ng, t, 0.002, vol * 0.5, 0.1); n.connect(f); f.connect(ng);
    this.out(g, 1, 0.25); this.out(ng, 1, 0.2);
  },
  low(m, t, dur, vol = 0.12) {
    const C = this.ctx; const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = C.createGain(); this.env(g, t, 0.01, vol, dur); o.connect(f); f.connect(g); o.start(t); o.stop(t + dur + 0.1); this.out(g, 1, 0.15);
  },
  brass(notes, t, dur, vol = 0.05) {
    const C = this.ctx; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(250, t); f.frequency.linearRampToValueAtTime(2200, t + 0.12); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
    for (const m of notes) for (const d of [-5, 5]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = d; o.connect(f); o.start(t); o.stop(t + dur + 0.5); }
    f.connect(g); this.out(g, 1, 0.45);
  },
  bellAt(t, f0 = 98, vol = 0.35, bus) {
    const C = this.ctx; const parts = [[0.5, 1, 9], [1, 0.8, 7], [1.19, 0.5, 5], [1.56, 0.35, 4], [2, 0.4, 3.5], [2.51, 0.22, 2.5], [3.01, 0.18, 2], [4.07, 0.12, 1.5], [5.43, 0.08, 1]];
    const g = C.createGain(); g.gain.value = vol;
    for (const [r, a, d] of parts) {
      const o = C.createOscillator(); o.type = 'sine'; o.frequency.value = f0 * r * (1 + (Math.random() - .5) * 0.003);
      const og = C.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(a, t + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, t + d * 1.6);
      o.connect(og); og.connect(g); o.start(t); o.stop(t + d * 1.6 + 0.1);
    }
    this.out(g, 0.8, 1.0, bus || this.sfxBus);
  },
  // ---------- music ----------
  setMood(m) {
    if (!this.ready || m === this.mood) { this.mood = m; return; }
    const C = this.ctx, t = C.currentTime;
    this.music.gain.cancelScheduledValues(t); this.music.gain.setValueAtTime(this.music.gain.value, t); this.music.gain.linearRampToValueAtTime(0.0001, t + 0.9);
    setTimeout(() => {
      this.mood = m; this.stepN = 0; this.nextT = this.ctx.currentTime + 0.05;
      const t2 = this.ctx.currentTime; this.music.gain.cancelScheduledValues(t2); this.music.gain.setValueAtTime(0.0001, t2); this.music.gain.linearRampToValueAtTime(this.vol.music, t2 + 1.2);
    }, 950);
    this.mood = '_switch';
  },
  tick() {
    if (!this.ready || this.mood === '_switch') return;
    const C = this.ctx; const M = this.moods[this.mood]; if (!M) return;
    while (this.nextT < C.currentTime + 0.3) { M.call(this, this.stepN, this.nextT); this.nextT += M.sd || 0.25; this.stepN++; }
  },
  moods: {
    none() { },
    // lonely ash plains: drone + sparse chords + far cello
    calm(s, t) {
      const bar = 32; // 32 * .25 = 8s
      const prog = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A'];
      if (s % bar === 0) { const c = CH[prog[(s / bar) % 8]]; this.pad(c.slice(1), t, 8.2, 0.022, 700); this.low(c[0] - 12, t, 7.5, 0.07); }
      if (s % 8 === 4 && Math.random() < 0.35) this.pluck(CH[prog[Math.floor(s / bar) % 8]][2 + (Math.random() * 3 | 0)] + 12, t, 0.04);
      if (s % (bar * 2) === 16) { const n = THEME[(s / 64 | 0) % THEME.length]; this.cello(n[0] - 12, t, 3.5, 0.045); }
    },
    tension(s, t) {
      const bar = 16;
      if (s % bar === 0) { this.pad([50, 51, 57], t, 4.2, 0.02, 500); this.low(26, t, 3.8, 0.1); }
      if (s % 4 === 0) this.low(38, t, 0.3, 0.05);
      if (s % 32 === 8) this.bellAt(t, 196, 0.06, this.music);
      if (s % 16 === 12 && Math.random() < .5) this.pluck(86 + (Math.random() * 3 | 0), t, 0.02);
    },
    combat(s, t) {
      const bar = 16; const prog = ['Dm', 'Bb', 'C', 'A']; const c = CH[prog[(s / bar | 0) % 4]];
      const st = s % bar;
      if ([0, 6, 8, 11, 14].includes(st)) this.taiko(t, st === 0 ? 0.55 : 0.32, st === 0 ? 0.9 : 1.1);
      if (st % 2 === 0) this.low(c[0] - (st % 4 === 0 ? 12 : 0), t, 0.16, st % 8 === 0 ? 0.11 : 0.07);
      if (st === 0) { this.pad(c.slice(2), t, 2.5, 0.022, 1200); if ((s / bar | 0) % 2 === 0) this.brass(c.slice(1, 4), t, 0.6, 0.035); }
      if (st === 8 && (s / bar | 0) % 4 === 3) this.brass(c.slice(1, 4), t, 0.4, 0.03);
    },
    boss(s, t) {
      const bar = 16; const prog = ['Dm', 'Eb', 'Dm', 'Cs']; const c = CH[prog[(s / bar | 0) % 4]];
      const st = s % bar;
      if ([0, 3, 6, 8, 10, 12, 14].includes(st)) this.taiko(t, st === 0 || st === 8 ? 0.6 : 0.3, st === 0 ? 0.8 : 1.05);
      if (st % 2 === 0) this.low(c[0] - 12, t, 0.15, 0.11);
      if (st === 0) { this.choir(c.slice(2, 5), t, 2.3, 0.03); this.brass(c.slice(1, 4), t, 0.9, 0.04); }
      if (st === 0 && (s / bar | 0) % 2 === 0) this.bellAt(t, 73.4, 0.12, this.music);
    },
    sad(s, t) {
      const bar = 24; const prog = ['Dm', 'Bb', 'Gm', 'A'];
      if (s % bar === 0) { const c = CH[prog[(s / bar) % 4]]; this.pad(c.slice(1), t, 6.2, 0.028, 800); this.low(c[0] - 12, t, 6, 0.06); }
      // theme on cello
      const L = THEME.reduce((a, n) => a + n[1], 0) * 4; const k = s % (L + 16);
      let acc = 0; for (const n of THEME) { if (k === acc) this.cello(n[0] - 12, t, n[1] * 0.25 * 4 * 0.98, 0.06); acc += n[1] * 4; }
    },
    theme(s, t) {
      const L = THEME.reduce((a, n) => a + n[1], 0) * 4; // steps of .25
      const k = s % (L + 8);
      const prog = ['Dm', 'Am', 'Bb', 'Dm'];
      if (k % 24 === 0 && k < L) { const c = CH[prog[(k / 24) % 4]]; this.pad(c.slice(1), t, 6.2, 0.026, 900); this.choir(c.slice(2, 4), t, 6, 0.022); this.low(c[0] - 12, t, 6, 0.07); }
      let acc = 0; for (const n of THEME) { if (k === acc) this.cello(n[0], t, n[1] * 0.98, 0.07); acc += n[1] * 4; }
      if (k === 0) this.bellAt(t, 98, 0.12, this.music);
    },
    ride(s, t) {
      const bar = 16; const prog = ['Dm', 'F', 'C', 'Bb']; const c = CH[prog[(s / bar | 0) % 4]]; const st = s % bar;
      if (st % 4 === 0 || st === 6 || st === 14) this.taiko(t, 0.22, 1.25);
      if (st % 2 === 0) this.pluck(c[1 + (st / 2) % 4] + 12, t, 0.035);
      if (st === 0) { this.pad(c.slice(1), t, 2.6, 0.02, 1000); }
      const L = THEME.reduce((a, n) => a + n[1], 0) * 2; const k = s % (L + 16);
      let acc = 0; for (const n of THEME) { if (k === acc) this.cello(n[0] - 12, t, n[1] * 0.3, 0.05); acc += n[1] * 2; }
    },
    camp(s, t) {
      const bar = 24; const prog = ['Dm', 'F', 'Bb', 'C'];
      const c = CH[prog[(s / bar | 0) % 4]];
      if (s % bar === 0) this.pad(c.slice(1, 4), t, 6, 0.016, 600);
      if (s % 3 === 0) this.pluck(c[1 + ((s / 3) % 4)] + 12, t, 0.03);
    },
  },
  sd: null,
  // ---------- ambience ----------
  startWind() {
    const C = this.ctx; const n = C.createBufferSource(); n.buffer = this.noiseBuf; n.loop = true;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.6;
    const lfo = C.createOscillator(); lfo.frequency.value = 0.07; const lg = C.createGain(); lg.gain.value = 250; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    this.windG = C.createGain(); this.windG.gain.value = 0.05; n.connect(f); f.connect(this.windG); this.windG.connect(this.master); n.start();
  },
  wind(v) { if (this.ready) this.windG.gain.linearRampToValueAtTime(v, this.ctx.currentTime + 1.5); },
  // ---------- sfx ----------
  sweep(type, f0, f1, dur, vol, q = 1.5) {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime; const n = this.noise(t, dur);
    const f = C.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = C.createGain(); this.env(g, t, dur * 0.3, vol, dur * 0.7); n.connect(f); f.connect(g); this.out(g, 1, 0.15, this.sfxBus);
  },
  swing(heavy) { this.sweep('bandpass', heavy ? 300 : 500, heavy ? 1500 : 2800, heavy ? 0.3 : 0.2, heavy ? 0.5 : 0.35, 2); },
  whoosh() { this.sweep('lowpass', 2500, 300, 0.3, 0.3, 0.8); },
  hit(bone) {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime;
    const o = C.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    const g = C.createGain(); this.env(g, t, 0.003, 0.6, 0.2); o.connect(g); o.start(t); o.stop(t + 0.25); this.out(g, 1, 0.1, this.sfxBus);
    const n = this.noise(t, 0.1); const f = C.createBiquadFilter(); f.type = bone ? 'highpass' : 'lowpass'; f.frequency.value = bone ? 1800 : 1400;
    const ng = C.createGain(); this.env(ng, t, 0.002, 0.45, 0.09); n.connect(f); f.connect(ng); this.out(ng, 1, 0.1, this.sfxBus);
    if (bone) for (let i = 0; i < 4; i++) { const tt = t + 0.02 + Math.random() * 0.09; const c = this.noise(tt, 0.02); const cg = C.createGain(); this.env(cg, tt, 0.001, 0.25, 0.015); const hf = C.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 2500; c.connect(hf); hf.connect(cg); this.out(cg, 1, 0, this.sfxBus); }
  },
  clang(big) {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime; const f0 = big ? 330 : 560;
    const g = C.createGain(); g.gain.value = big ? 0.5 : 0.38;
    for (const [r, a, d] of [[1, 1, 0.9], [2.76, 0.6, 0.6], [5.4, 0.4, 0.4], [8.93, 0.25, 0.25], [1.5, 0.3, 0.5]]) {
      const o = C.createOscillator(); o.frequency.value = f0 * r; const og = C.createGain(); this.env(og, t, 0.002, a, d * (big ? 1.6 : 1)); o.connect(og); og.connect(g); o.start(t); o.stop(t + d * 1.7);
    }
    this.out(g, 1, 0.6, this.sfxBus);
    const n = this.noise(t, 0.05); const ng = C.createGain(); this.env(ng, t, 0.001, 0.5, 0.04); n.connect(ng); this.out(ng, 1, 0.2, this.sfxBus);
  },
  thud(vol = 0.7) { if (!this.ready) return; const t = this.ctx.currentTime; this.taikoSfx(t, vol); },
  taikoSfx(t, vol) {
    const C = this.ctx; const o = C.createOscillator(); o.frequency.setValueAtTime(80, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const g = C.createGain(); this.env(g, t, 0.004, vol, 0.8); o.connect(g); o.start(t); o.stop(t + 0.9); this.out(g, 1, 0.5, this.sfxBus);
    const n = this.noise(t, 0.4); const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; const ng = C.createGain(); this.env(ng, t, 0.01, vol * 0.6, 0.4); n.connect(f); f.connect(ng); this.out(ng, 1, 0.4, this.sfxBus);
  },
  step(v = 0.08) { if (!this.ready) return; const C = this.ctx, t = C.currentTime; const n = this.noise(t, 0.08); const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380 + Math.random() * 200; const g = C.createGain(); this.env(g, t, 0.005, v, 0.07); n.connect(f); f.connect(g); this.out(g, 1, 0, this.sfxBus); },
  hoof() { if (!this.ready) return; const C = this.ctx, t = C.currentTime; for (const dt of [0, 0.09]) { const o = C.createOscillator(); o.frequency.setValueAtTime(140, t + dt); o.frequency.exponentialRampToValueAtTime(60, t + dt + 0.06); const g = C.createGain(); this.env(g, t + dt, 0.002, 0.18, 0.08); o.connect(g); o.start(t + dt); o.stop(t + dt + 0.12); this.out(g, 1, 0.05, this.sfxBus); } this.step(0.1); },
  bell(vol = 0.5, f0 = 98) { if (!this.ready) return; this.bellAt(this.ctx.currentTime + 0.01, f0, vol); },
  orb() { if (!this.ready) return; const C = this.ctx, t = C.currentTime; const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.5); const g = C.createGain(); this.env(g, t, 0.02, 0.15, 0.5); o.connect(g); o.start(t); o.stop(t + 0.6); this.out(g, 1, 0.6, this.sfxBus); },
  boom(vol = 0.8) {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime; this.taikoSfx(t, vol);
    const n = this.noise(t, 1.5); const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2000, t); f.frequency.exponentialRampToValueAtTime(80, t + 1.4); const g = C.createGain(); this.env(g, t, 0.01, vol * 0.5, 1.4); n.connect(f); f.connect(g); this.out(g, 1, 0.8, this.sfxBus);
  },
  roar(vol = 0.5) {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime;
    for (const fr of [62, 93, 124]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(fr, t); o.frequency.linearRampToValueAtTime(fr * 0.8, t + 1.2); const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 2; const g = C.createGain(); this.env(g, t, 0.15, vol * 0.3, 1.1); o.connect(f); f.connect(g); o.start(t); o.stop(t + 1.4); this.out(g, 1, 0.6, this.sfxBus); }
    this.sweep('bandpass', 400, 200, 1.2, vol * 0.4, 3);
  },
  heartbeat() { if (!this.ready) return; const C = this.ctx, t = C.currentTime; for (const [d, v] of [[0, 0.5], [0.22, 0.35]]) { const o = C.createOscillator(); o.frequency.setValueAtTime(60, t + d); o.frequency.exponentialRampToValueAtTime(35, t + d + 0.15); const g = C.createGain(); this.env(g, t + d, 0.01, v, 0.18); o.connect(g); o.start(t + d); o.stop(t + d + 0.25); this.out(g, 1, 0.05, this.sfxBus); } },
  stillEnter() {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime;
    this.sweep('bandpass', 200, 3000, 0.5, 0.4, 1);
    this.lp.frequency.cancelScheduledValues(t); this.lp.frequency.setValueAtTime(this.lp.frequency.value, t); this.lp.frequency.exponentialRampToValueAtTime(650, t + 0.4);
    this.bellAt(t + 0.05, 196, 0.25, this.sfxBus);
    this.heartbeat();
  },
  stillExit() {
    if (!this.ready) return; const C = this.ctx, t = C.currentTime;
    this.lp.frequency.cancelScheduledValues(t); this.lp.frequency.setValueAtTime(this.lp.frequency.value, t); this.lp.frequency.exponentialRampToValueAtTime(20000, t + 0.35);
    this.boom(0.9); this.sweep('lowpass', 4000, 200, 0.6, 0.4, 0.8);
  },
  muffle(on) { if (!this.ready) return; const t = this.ctx.currentTime; this.lp.frequency.cancelScheduledValues(t); this.lp.frequency.setValueAtTime(this.lp.frequency.value, t); this.lp.frequency.exponentialRampToValueAtTime(on ? 900 : 20000, t + 0.6); },
  tick2() { if (!this.ready) return; const C = this.ctx, t = C.currentTime; const o = C.createOscillator(); o.type = 'square'; o.frequency.value = 2200; const f = C.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; const g = C.createGain(); this.env(g, t, 0.001, 0.06, 0.03); o.connect(f); f.connect(g); o.start(t); o.stop(t + 0.05); this.out(g, 1, 0.3, this.sfxBus); },
};
AU.moods.combat.sd = 0.15; AU.moods.boss.sd = 0.16; AU.moods.ride.sd = 0.14; AU.moods.tension.sd = 0.25;
AU.moods.theme.sd = 0.25; AU.moods.sad.sd = 0.25; AU.moods.calm.sd = 0.25; AU.moods.camp.sd = 0.3;
