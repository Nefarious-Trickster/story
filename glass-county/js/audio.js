// Synthesized score and sound design. Nothing is sampled.
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// open-string guitar voicings (D modal), bass + 4 notes
const CH = { D: [38, 50, 57, 62, 66], G: [43, 50, 55, 59, 62], A: [45, 52, 57, 61, 64], Bm: [47, 50, 54, 59, 62], Em: [40, 52, 55, 59, 64], C: [36, 48, 55, 60, 64], F: [41, 48, 53, 57, 60], Dm: [38, 50, 57, 62, 65] };
const PROG = { ride: ['D', 'D', 'G', 'D', 'Bm', 'G', 'A', 'A'], camp: ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D'], rows: ['Dm', 'Dm', 'F', 'Dm'], tension: ['Dm', 'Dm', 'Dm', 'C'], city: ['Dm', 'F', 'C', 'Dm', 'Dm', 'F', 'C', 'C'], combat: ['Dm', 'Dm', 'C', 'Dm', 'F', 'C', 'Dm', 'Dm'] };

export const AU = {
  ctx: null, ready: false, mood: 'none', vol: { music: 0.5, sfx: 0.9 },
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = C.createGain(); this.master.gain.value = 0.85;
    this.comp = C.createDynamicsCompressor(); this.comp.threshold.value = -12; this.comp.ratio.value = 3.5;
    this.lp = C.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000;
    this.master.connect(this.lp); this.lp.connect(this.comp); this.comp.connect(C.destination);
    this.music = C.createGain(); this.music.gain.value = this.vol.music; this.music.connect(this.master);
    this.sfxBus = C.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.master);
    this.rev = C.createConvolver(); this.rev.buffer = this.impulse(3.2, 2.4);
    this.revGain = C.createGain(); this.revGain.gain.value = 0.55; this.rev.connect(this.revGain); this.revGain.connect(this.master);
    this.noiseBuf = (() => { const b = C.createBuffer(1, C.sampleRate * 2, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
    this.ready = true; this.startWind();
    this.nextT = C.currentTime + 0.1; this.stepN = 0;
    setInterval(() => this.tick(), 50);
  },
  impulse(sec, decay) { const C = this.ctx, n = C.sampleRate * sec, b = C.createBuffer(2, n, C.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; },
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  out(node, dry = 1, wet = 0.3, bus, pan = 0) {
    const C = this.ctx; let n = node;
    if (pan) { const p = C.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); n = p; }
    const g = C.createGain(); g.gain.value = dry; n.connect(g); g.connect(bus || this.music);
    if (wet > 0) { const w = C.createGain(); w.gain.value = wet; n.connect(w); w.connect(this.rev); }
  },
  noise(t, dur, f, q, peak, type = 'bandpass', bus, wet = 0.2, pan = 0, a = 0.003) {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.7 + Math.random() * 0.6;
    const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = C.createGain(); this.env(g, t, a, peak, dur); s.connect(fl); fl.connect(g); this.out(g, 1, wet, bus || this.sfxBus, pan);
    s.start(t, Math.random()); s.stop(t + dur + a + 0.1); return fl;
  },
  tone(t, f, dur, peak, type = 'sine', bus, wet = 0.3, a = 0.005, pan = 0) {
    const C = this.ctx, o = C.createOscillator(); o.type = type; o.frequency.value = f; const g = C.createGain(); this.env(g, t, a, peak, dur); o.connect(g); this.out(g, 1, wet, bus || this.sfxBus, pan); o.start(t); o.stop(t + a + dur + 0.05); return o;
  },
  // plucked string (Karplus-ish via filtered saw + fast decay), with optional slide
  pluck(t, m, v = 0.12, dur = 2.2, slide = 0) {
    const C = this.ctx, o = C.createOscillator(); o.type = 'sawtooth'; const f = mtof(m);
    o.frequency.setValueAtTime(slide ? mtof(m - slide) : f, t); if (slide) o.frequency.exponentialRampToValueAtTime(f, t + 0.18);
    const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 6, t); fl.frequency.exponentialRampToValueAtTime(f * 1.2, t + 0.6); fl.Q.value = 2;
    const g = C.createGain(); this.env(g, t, 0.004, v, dur); o.connect(fl); fl.connect(g); this.out(g, 1, 0.35); o.start(t); o.stop(t + dur + 0.1);
  },
  pad(t, notes, dur, v = 0.03, bright = 900) {
    const C = this.ctx;
    for (const m of notes) for (const det of [-6, 6]) {
      const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
      const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = bright; const g = C.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(fl); fl.connect(g); this.out(g, 1, 0.5); o.start(t); o.stop(t + dur + 0.1);
    }
  },
  bass(t, m, dur, v = 0.14) { const C = this.ctx, o = C.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m); const g = C.createGain(); this.env(g, t, 0.01, v, dur); o.connect(g); this.out(g, 1, 0.1); o.start(t); o.stop(t + dur + 0.1); },
  kick(t, v = 0.5) { const C = this.ctx, o = C.createOscillator(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.25); const g = C.createGain(); this.env(g, t, 0.002, v, 0.35); o.connect(g); this.out(g, 1, 0.1); o.start(t); o.stop(t + 0.5); },
  setMood(m) { if (this.mood === m) return; this.mood = m; this.stepN = 0; },
  tick() {
    if (!this.ready) return; const C = this.ctx;
    while (this.nextT < C.currentTime + 0.25) { this.play(this.nextT, this.stepN++); this.nextT += this.mood === 'combat' ? 0.15 : 0.25; }
  },
  play(t, n) {
    const m = this.mood; if (m === 'none') return;
    const prog = PROG[m] || PROG.ride; const bar = Math.floor(n / 16), b = n % 16; const ch = CH[prog[bar % prog.length]];
    if (m === 'ride' || m === 'camp') {
      const pat = m === 'ride' ? [0, 3, 6, 8, 11, 14] : [0, 6, 10];
      if (b === 0) { this.bass(t, ch[0], 3.2, 0.12); if (bar % 2 === 0) this.pad(t, ch.slice(1, 4).map(x => x + 12), 4.2, 0.012, 1400); }
      if (pat.includes(b)) { const k = pat.indexOf(b); this.pluck(t, ch[1 + (k % 4)] + (k > 3 ? 12 : 0), 0.07, 2.4, (bar % 4 === 3 && k === 0) ? 2 : 0); }
      if (m === 'ride' && b % 4 === 2) this.noise(t, 0.05, 6000, 1, 0.012, 'highpass', this.music, 0);
    } else if (m === 'rows' || m === 'tension') {
      if (b === 0) { this.pad(t, [ch[0], ch[0] + 7, ch[0] + 13], 4.4, m === 'tension' ? 0.03 : 0.022, 500); }
      if (b === 8 && bar % 2) this.tone(t, mtof(ch[2] + 24), 3, 0.012, 'sine', this.music, 0.8, 0.8);
      if (m === 'tension' && b % 8 === 0) this.kick(t, 0.22);
      if (m === 'rows' && b === 4 && bar % 3 === 0) this.pluck(t, ch[3] + 12, 0.05, 3, 1);
    } else if (m === 'city') {
      if (b === 0) { this.pad(t, [ch[0] + 12, ch[1] + 12, ch[2] + 12], 4.3, 0.016, 700); this.bass(t, ch[0] - 12, 3.6, 0.09); }
      if (b % 2 === 0) this.tone(t, mtof(ch[0] + 24), 0.09, 0.006, 'square', this.music, 0.6, 0.004);
      if ((b === 6 || b === 13) && bar % 2) this.tone(t, mtof(ch[3] + 24), 1.6, 0.012, 'triangle', this.music, 0.8, 0.02);
      if (b === 8) this.kick(t, 0.12);
    } else if (m === 'combat') {
      if (b % 4 === 0) this.kick(t, 0.42);
      if (b === 4 || b === 12) this.noise(t, 0.12, 1800, 0.8, 0.12, 'bandpass', this.music, 0.15);
      if (b % 2 === 0) this.bass(t, ch[0] + (b % 8 === 6 ? 7 : 0), 0.14, 0.14);
      if (b === 0) this.pad(t, [ch[1], ch[2], ch[3]], 2.6, 0.02, 1100);
      if ([0, 3, 6, 10, 13].includes(b) && bar % 2) this.pluck(t, ch[2] + 12 + (b === 13 ? 3 : 0), 0.06, 0.6);
    }
  },
  // ----- world sfx (pos-aware: d = distance, pan -1..1) -----
  startWind() {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6;
    const g = C.createGain(); g.gain.value = 0.05; s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start();
    this.windG = g; this.windF = f;
    setInterval(() => { const t = C.currentTime; f.frequency.setTargetAtTime(300 + Math.random() * 400, t, 1.5); g.gain.setTargetAtTime((this.windAmt ?? 0.05) * (0.6 + Math.random() * 0.8), t, 1.2); }, 1300);
  },
  att(d) { return 1 / (1 + (d || 0) / 18); },
  shot(kind = 'rev', d = 0, pan = 0) {
    if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d);
    const big = kind === 'rifle' ? 1.3 : kind === 'shotgun' ? 1.5 : 1;
    this.noise(t, 0.09 * big, 2400, 0.7, 0.9 * a, 'lowpass', null, 0.6 * (0.4 + (1 - a)), pan);
    this.noise(t, 0.4 * big, 700, 0.8, 0.5 * a, 'lowpass', null, 0.6, pan, 0.005);
    const o = this.tone(t, 140, 0.18, 0.5 * a, 'sine', null, 0.2, 0.002, pan); o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
    // the Basin's echo off the walls
    this.noise(t + 0.25 + d / 340, 0.6, 500, 0.6, 0.08 * a, 'lowpass', null, 1, -pan);
  },
  zip(pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime; const f = this.noise(t, 0.12, 3000, 6, 0.12, 'bandpass', null, 0.1, pan); f.frequency.exponentialRampToValueAtTime(900, t + 0.12); },
  ric(d = 0, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime; const o = this.tone(t, 2400 + Math.random() * 800, 0.3, 0.05 * this.att(d), 'sine', null, 0.5, 0.002, pan); o.frequency.exponentialRampToValueAtTime(700, t + 0.3); },
  hit(v = 1, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime; this.noise(t, 0.08, 400, 1, 0.35 * v, 'lowpass', null, 0.05, pan); this.tone(t, 90, 0.1, 0.25 * v, 'sine', null, 0, 0.002, pan); },
  punch(pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime; this.noise(t, 0.07, 900, 1.2, 0.4, 'lowpass', null, 0.05, pan); this.tone(t, 70, 0.12, 0.3, 'sine', null, 0, 0.002, pan); },
  whoosh() { if (!this.ready) return; const t = this.ctx.currentTime; const f = this.noise(t, 0.2, 600, 1.5, 0.1, 'bandpass', null, 0.1, 0, 0.05); f.frequency.exponentialRampToValueAtTime(2000, t + 0.2); },
  click() { if (!this.ready) return; const t = this.ctx.currentTime; this.noise(t, 0.02, 4000, 3, 0.15, 'bandpass', null, 0); },
  reload() { if (!this.ready) return; const t = this.ctx.currentTime; [0, 0.25, 0.5, 0.75, 1.0, 1.25].forEach(k => this.noise(t + k * 0.7, 0.03, 3500, 4, 0.1, 'bandpass', null, 0)); this.noise(t + 1.3, 0.05, 1500, 2, 0.2, 'bandpass', null, 0); },
  dry() { if (!this.ready) return; const t = this.ctx.currentTime; this.noise(t, 0.015, 5000, 5, 0.18, 'bandpass', null, 0); },
  step(surface = 'dirt', v = 1) { if (!this.ready) return; const t = this.ctx.currentTime; this.noise(t, 0.06, surface === 'conc' ? 1800 : 900, 1.2, 0.035 * v, 'bandpass', null, surface === 'conc' ? 0.3 : 0.05); },
  hoof(v = 1, d = 0, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d); this.noise(t, 0.05, 500, 2, 0.12 * v * a, 'bandpass', null, 0.08, pan); this.tone(t, 120, 0.05, 0.06 * v * a, 'sine', null, 0, 0.002, pan); },
  snort() { if (!this.ready) return; const t = this.ctx.currentTime; this.noise(t, 0.35, 700, 0.8, 0.12, 'bandpass', null, 0.1, 0, 0.03); },
  whistle() { if (!this.ready) return; const t = this.ctx.currentTime; const o = this.tone(t, 1900, 0.25, 0.08, 'sine', null, 0.3, 0.02); o.frequency.linearRampToValueAtTime(2500, t + 0.12); o.frequency.linearRampToValueAtTime(1800, t + 0.27); const o2 = this.tone(t + 0.32, 2300, 0.3, 0.08, 'sine', null, 0.3, 0.02); o2.frequency.linearRampToValueAtTime(2800, t + 0.5); },
  // the night bell: huge inharmonic bell from the lift tower, rolling echo
  bell(v = 1) {
    if (!this.ready) return; const t = this.ctx.currentTime;
    for (const [r, a, d] of [[1, 0.25, 9], [2.01, 0.12, 6], [2.74, 0.1, 5], [3.42, 0.06, 4], [5.4, 0.04, 2.5], [0.5, 0.18, 10]]) this.tone(t, 98 * r, d, a * v, 'sine', this.sfxBus, 1.2, 0.01);
    for (let k = 1; k < 4; k++) this.tone(t + k * 1.1, 98, 5, 0.05 * v / k, 'sine', this.sfxBus, 1.5, 0.05);
  },
  grind(on, v = 1) { // moving walls: low rumble + screeching steel
    if (!this.ready) return; const C = this.ctx, t = C.currentTime;
    if (on && !this.grindN) {
      const s = C.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 160;
      const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55 * v, t + 1.5); s.connect(f); f.connect(g); this.out(g, 1, 0.6, this.sfxBus); s.start();
      const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 47; const og = C.createGain(); og.gain.value = 0.05 * v; o.connect(og); this.out(og, 1, 0.5, this.sfxBus); o.start();
      this.grindN = { s, g, o, og };
      this.screech = setInterval(() => { if (Math.random() < 0.5) { const tt = C.currentTime; const x = this.tone(tt, 600 + Math.random() * 900, 1.2, 0.025 * v, 'sawtooth', this.sfxBus, 1, 0.3); x.frequency.linearRampToValueAtTime(400 + Math.random() * 600, tt + 1.4); } }, 1200);
    } else if (!on && this.grindN) {
      const n = this.grindN; n.g.gain.setTargetAtTime(0.0001, t, 0.5); n.og.gain.setTargetAtTime(0.0001, t, 0.5); setTimeout(() => { n.s.stop(); n.o.stop(); }, 3000); this.grindN = null; clearInterval(this.screech);
      this.noise(t, 1.2, 120, 0.7, 0.5 * v, 'lowpass', null, 0.8); // the final thud
    }
  },
  stomp(d = 0, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d * 0.5); this.kick(t, 0.5 * a); this.noise(t, 0.3, 200, 0.7, 0.3 * a, 'lowpass', null, 0.5, pan); },
  servo(d = 0, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d * 0.6); const o = this.tone(t, 300, 0.6, 0.04 * a, 'square', null, 0.4, 0.05, pan); o.frequency.linearRampToValueAtTime(520, t + 0.5); },
  // two-stroke putter; pitch follows speed. Called every ~0.12 s per bike.
  engine(spd = 0, d = 0, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d * 0.7); const f = 55 + spd * 7; for (let k = 0; k < 3; k++) this.tone(t + k * 0.04, f * (1 + k * 0.01), 0.05, 0.018 * a, 'sawtooth', null, 0, 0.003, pan); },
  scan(d = 0) { if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d * 0.5); for (let k = 0; k < 3; k++) this.tone(t + k * 0.12, 1400 - k * 200, 0.08, 0.04 * a, 'square', null, 0.6, 0.002); },
  chitter(d = 0, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d); for (let k = 0; k < 5; k++) this.noise(t + k * 0.04, 0.02, 3000 + Math.random() * 2000, 6, 0.06 * a, 'bandpass', null, 0.1, pan); },
  deadline(on) { if (!this.ready) return; const t = this.ctx.currentTime; const o = this.tone(t, on ? 900 : 200, 0.5, 0.08, 'sine', null, 0.6, 0.01); o.frequency.exponentialRampToValueAtTime(on ? 200 : 900, t + 0.45); this.lp.frequency.setTargetAtTime(on ? 1400 : 20000, t, 0.12); },
  mark() { if (!this.ready) return; const t = this.ctx.currentTime; this.tone(t, 1760, 0.08, 0.06, 'square', null, 0.2, 0.002); },
  heart() { if (!this.ready) return; const t = this.ctx.currentTime; this.kick(t, 0.25); this.kick(t + 0.18, 0.15); },
  tick2() { if (!this.ready) return; const t = this.ctx.currentTime; this.tone(t, 1200, 0.04, 0.03, 'sine', null, 0.1, 0.002); },
  crackle(v) { if (!this.ready || Math.random() > 0.3) return; const t = this.ctx.currentTime; this.noise(t, 0.02, 2500 + Math.random() * 2000, 3, 0.05 * v, 'bandpass', null, 0.05); },
  // a loop of noise for rain on hard ground; amt 0..1, set over a second or so
  rain(amt) {
    if (!this.ready) return; const C = this.ctx;
    if (!this.rainG) { const s = C.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900; const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000; const g = C.createGain(); g.gain.value = 0; s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.sfxBus); s.start(); this.rainG = g; this.rainLP = lp; }
    this.rainG.gain.setTargetAtTime(0.11 * amt, C.currentTime, 0.6); this.rainLP.frequency.setTargetAtTime(amt < 0.5 ? 1800 : 7000, C.currentTime, 0.6);
  },
  train(d = 0, pan = 0) { if (!this.ready) return; const t = this.ctx.currentTime, a = this.att(d * 0.25); this.noise(t, 0.5, 160, 0.6, 0.2 * a, 'lowpass', null, 0.3, pan, 0.2); this.noise(t + 0.1, 0.3, 2400, 4, 0.02 * a, 'bandpass', null, 0.3, pan); },
  siren(v = 1) { // the lift tower: a long rising-falling note from far off
    if (!this.ready) return; const C = this.ctx, t = C.currentTime;
    for (const [f0, dt] of [[220, 0], [221.5, 0.02]]) {
      const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t + dt); o.frequency.linearRampToValueAtTime(f0 * 1.9, t + 2.6); o.frequency.setValueAtTime(f0 * 1.9, t + 4.6); o.frequency.linearRampToValueAtTime(f0 * 0.8, t + 7.5);
      const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const g = C.createGain(); this.env(g, t + dt, 1.2, 0.05 * v, 6.5);
      o.connect(lp); lp.connect(g); this.out(g, 0.6, 0.9, this.sfxBus); o.start(t + dt); o.stop(t + 8);
    }
  },
  alarm() { if (!this.ready) return; const t = this.ctx.currentTime; for (let k = 0; k < 2; k++) { const o = this.tone(t + k * 0.5, 620, 0.42, 0.035, 'square', null, 0.4, 0.02); o.frequency.linearRampToValueAtTime(880, t + k * 0.5 + 0.4); } },
  splash(v = 1) { if (!this.ready) return; const t = this.ctx.currentTime; this.noise(t, 0.18, 900 + Math.random() * 500, 0.8, 0.05 * v, 'bandpass', null, 0.2); },
  beep(ok = true) { if (!this.ready) return; const t = this.ctx.currentTime; this.tone(t, ok ? 1320 : 330, 0.12, 0.05, 'sine', null, 0.1, 0.003); if (ok) this.tone(t + 0.13, 1760, 0.1, 0.04, 'sine', null, 0.1, 0.003); },
  muffle(on) { if (!this.ready) return; this.lp.frequency.setTargetAtTime(on ? 900 : 20000, this.ctx.currentTime, 0.3); },
};
