// Every sound here is made on the spot from oscillators and noise. No files, nothing to license.
import { TUNES } from './tunes.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mtof = (m) => 440 * 2 ** ((m - 69) / 12), R = (a, b) => a + Math.random() * (b - a);

export class Audio {
  constructor(opt) { this.opt = opt; this.ctx = null; this.want = null; this.last = {}; this.tick = 0; }
  /** Browsers only allow sound after a tap or key, so this is called from those. */
  wake() {
    if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { this.ctx = new C(); } catch { return; } this._graph(); }
    if (this.ctx.state !== 'running') this.ctx.resume?.().catch(() => {}); this._music();
  }
  _graph(c = this.ctx) {
    this.master = c.createDynamicsCompressor(); this.master.threshold.value = -14; this.master.ratio.value = 5; this.master.attack.value = 0.004; this.master.release.value = 0.16; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.opt.sound ? 0.8 : 0; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = 0; this.mus.connect(this.master);
    const d = c.createDelay(1), f = c.createGain(), lp = c.createBiquadFilter(); d.delayTime.value = 0.29; f.gain.value = 0.3; lp.type = 'lowpass'; lp.frequency.value = 2100; this.echo = c.createGain(); this.echo.gain.value = 0.28; this.echo.connect(d); d.connect(lp); lp.connect(f); f.connect(d); lp.connect(this.mus);
    const n = c.sampleRate; this.hiss = c.createBuffer(1, n, n); const b = this.hiss.getChannelData(0); for (let i = 0; i < n; i++) b[i] = Math.random() * 2 - 1;
  }
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.sfx.gain.setTargetAtTime(this.opt.sound ? 0.8 : 0, t, 0.03); this._music(); }
  suspend(on) { if (!this.ctx) return; if (on) this.ctx.suspend?.().catch(() => {}); else this.ctx.resume?.().catch(() => {}); }

  // ---- two voices ----------------------------------------------------------------------------------
  tone({ type = 'triangle', f = 440, to, d = 0.12, g = 0.2, at = 0, a = 0.003, pan = 0, lp, vib, out = this.sfx, hold = 0 }) {
    const c = this.ctx, t = c.currentTime + Math.max(0, at), o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.setValueAtTime(Math.max(20, f), t); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
    if (vib) { const l = c.createOscillator(), k = c.createGain(); l.frequency.value = vib[0]; k.gain.value = vib[1]; l.connect(k); k.connect(o.frequency); l.start(t); l.stop(t + d + hold + 0.05); }
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + a); if (hold) e.gain.setValueAtTime(g, t + a + hold); e.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
    let n = o; if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp, t); q.Q.value = 1; n.connect(q); n = q; } n.connect(e); this._out(e, pan, out); o.start(t); o.stop(t + a + hold + d + 0.03);
  }
  noise({ f = 1200, to, q = 0.8, type = 'bandpass', d = 0.15, g = 0.25, at = 0, a = 0.002, pan = 0, out = this.sfx, rate = 1 }) {
    const c = this.ctx, t = c.currentTime + Math.max(0, at), s = c.createBufferSource(), b = c.createBiquadFilter(), e = c.createGain(); s.buffer = this.hiss; s.loop = true; s.playbackRate.value = rate; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + d);
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + d); s.connect(b); b.connect(e); this._out(e, pan, out); s.start(t, Math.random() * 0.7); s.stop(t + a + d + 0.03);
  }
  _out(n, pan, out) { if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n.connect(p); p.connect(out); } else n.connect(out); }

  // ---- one-shots -----------------------------------------------------------------------------------
  play(name, o = {}) {
    if (!this.ctx || !this.opt.sound || this.ctx.state !== 'running') return; const now = this.ctx.currentTime, key = name + (o.m || ''), gap = { thud: 0.05, break: 0.022, coin: 0.02, ouch: 0.12, creak: 0.03 }[name] ?? 0.01; if (now - (this.last[key] ?? -1) < gap) return; this.last[key] = now; VOICE[name]?.(this, { pan: 0, k: 1, n: 1, ...o });
  }
  /** The rubber creaks in little ticks as it stretches. */
  stretch(k) { const n = Math.floor(k * 14); if (n !== this.tick && k > 0) this.play('creak', { k, up: n > this.tick }); this.tick = k ? n : 0; }
  engine(s) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    if (!s || !this.opt.sound) { if (this.eng) { const e = this.eng; this.eng = null; e.g.gain.cancelScheduledValues(t); e.g.gain.setTargetAtTime(0, t, 0.05); for (const o of e.o) o.stop(t + 0.4); } return; }
    if (!this.eng) { const g = c.createGain(), lp = c.createBiquadFilter(), a = c.createOscillator(), b = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), n = c.createBufferSource(), ng = c.createGain(), nf = c.createBiquadFilter(); g.gain.value = 0; lp.type = 'lowpass'; lp.Q.value = 2; a.type = 'sawtooth'; b.type = 'square'; l.type = 'square'; lg.gain.value = 0.35; n.buffer = this.hiss; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.5; ng.gain.value = 0; const m = c.createGain(); m.gain.value = 0.65; l.connect(lg); lg.connect(m.gain); a.connect(m); b.connect(m); m.connect(lp); lp.connect(g); n.connect(nf); nf.connect(ng); ng.connect(g); g.connect(this.sfx); for (const o of [a, b, l, n]) o.start(); this.eng = { g, lp, a, b, l, ng, nf, o: [a, b, l, n] }; }
    const e = this.eng, f = 46 + s.v * 0.13 + (s.burn ? 34 : 0); e.a.frequency.setTargetAtTime(f, t, 0.05); e.b.frequency.setTargetAtTime(f * 0.501, t, 0.05); e.l.frequency.setTargetAtTime(16 + s.v * 0.045 + (s.burn ? 12 : 0), t, 0.05); e.lp.frequency.setTargetAtTime(s.burn ? 1500 : 520 + s.v * 0.7, t, 0.06); e.ng.gain.setTargetAtTime(s.burn ? 0.9 : 0.12 + s.v * 0.0005, t, 0.05); e.nf.frequency.setTargetAtTime(600 + s.v * 2.4, t, 0.05); e.g.gain.setTargetAtTime(s.burn ? 0.13 : 0.06, t, 0.05);
  }

  // ---- music ---------------------------------------------------------------------------------------
  music(id) { this.want = id; this._music(); }
  duck(on) { this.low = on; this._music(); }
  _music() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, on = this.opt.music && this.want; this.mus.gain.setTargetAtTime(on ? (this.low ? 0.15 : 0.3) : 0, t, on ? 0.35 : 0.12);
    if (on && this.tune !== this.want) { this.tune = this.want; this.step = 0; this.next = t + 0.12; } if (on && !this.timer) this.timer = setInterval(() => this._ahead(), 60); if (!on && this.timer) { clearInterval(this.timer); this.timer = 0; this.tune = null; }
  }
  _ahead(until = this.ctx.currentTime + 0.22) { if (this.ctx.state !== 'running') return; const T = TUNES[this.tune]; if (!T) return; if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime + 0.05; const len = 60 / T.bpm / 2; while (this.next < until) { this._beat(T, this.step, this.next - this.ctx.currentTime, len); this.next += len * (this.step % 2 ? 1 - T.swing : 1 + T.swing); this.step++; } }
  _beat(T, i, at, len) {
    const bar = T.bar, b = Math.floor(i / bar) % T.chords.length, s = i % bar, ch = T.chords[b], deg = (d) => T.root + T.scale[((d % T.scale.length) + T.scale.length) % T.scale.length] + 12 * Math.floor(d / T.scale.length), out = this.mus;
    const loop = Math.floor(i / (bar * T.chords.length)) % T.form.length, line = T.lines[T.form[loop]];
    const bs = T.bass[s]; if (bs !== undefined && bs !== null) this.tone({ type: 'triangle', f: mtof(deg(ch + bs) - 12), d: len * 1.5, g: 0.5, at, out });
    const ar = T.arp[s]; if (ar !== undefined && ar !== null) this._pluck(T.pluck, mtof(deg(ch + ar)), at, len, 0.17);
    if (line) { const q = line[(b * bar + s) % line.length]; if (q !== null && q !== undefined) { let n = 1; while (line[(b * bar + s + n) % line.length] === undefined && n < 8) n++; this._lead(T.lead, mtof(deg(q) + 12), at, len * n); } }
    const dr = T.drum[s]; if (dr === 1) this.tone({ type: 'sine', f: 120, to: 46, d: 0.13, g: 0.5, at, out }); else if (dr === 2) this.noise({ f: 1900, q: 0.7, d: 0.07, g: 0.15, at, out }); else if (dr === 3) this.noise({ f: 7000, type: 'highpass', d: 0.03, g: 0.07, at, out });
  }
  _pluck(kind, f, at, len, g) {
    if (kind === 'banjo') { this.tone({ type: 'sawtooth', f, d: 0.16, g: g * 0.8, at, lp: 3200, out: this.mus }); this.tone({ type: 'square', f: f * 2, d: 0.05, g: g * 0.25, at, out: this.mus }); }
    else if (kind === 'koto') { this.tone({ type: 'triangle', f, d: 0.7, g: g * 1.4, at, out: this.mus }); this.tone({ type: 'sawtooth', f, d: 0.09, g: g * 0.5, at, lp: 2600, out: this.echo }); }
    else if (kind === 'bell') { this.tone({ type: 'sine', f: f * 2, d: 1.3, g: g * 0.9, at, out: this.echo }); this.tone({ type: 'sine', f: f * 5.4, d: 0.3, g: g * 0.2, at, out: this.mus }); this.tone({ type: 'sine', f: f * 2, d: 0.9, g: g * 0.6, at, out: this.mus }); }
    else if (kind === 'chop') this.tone({ type: 'sawtooth', f, d: 0.1, g: g * 0.8, at, lp: 1500, out: this.mus });
    else this.tone({ type: 'square', f, d: 0.09, g: g * 0.5, at, lp: 2400, out: this.mus });
  }
  _lead(kind, f, at, len) {
    const d = Math.min(0.5, len * 0.6), hold = Math.max(0, len * 0.45); if (kind === 'reed') { this.tone({ type: 'sawtooth', f: f / 2, a: 0.03, d, hold, g: 0.13, at, lp: 1700, vib: [5.4, 3], out: this.mus }); this.tone({ type: 'square', f: f / 2 * 1.004, a: 0.03, d, hold, g: 0.07, at, lp: 1500, out: this.echo }); }
    else if (kind === 'flute') { this.tone({ type: 'sine', f, a: 0.05, d, hold, g: 0.2, at, vib: [5, 5], out: this.mus }); this.tone({ type: 'triangle', f, a: 0.05, d, hold, g: 0.09, at, out: this.echo }); }
    else if (kind === 'whistle') { this.tone({ type: 'triangle', f, a: 0.012, d, hold, g: 0.19, at, vib: [6, 4], out: this.mus }); this.tone({ type: 'sine', f: f * 2, d: d * 0.5, g: 0.03, at, out: this.echo }); }
    else { this.tone({ type: 'square', f: f / 2, a: 0.008, d, hold, g: 0.09, at, lp: 2000, vib: [6, 3], out: this.mus }); this.tone({ type: 'square', f: f / 2 * 1.006, a: 0.008, d, hold, g: 0.05, at, lp: 1400, out: this.echo }); }
  }
}

const up = (n) => 2 ** (([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, Math.max(0, n - 1))]) / 12);
const VOICE = {
  grab: (A) => { A.tone({ f: 210, to: 260, d: 0.05, g: 0.16 }); A.noise({ f: 2400, d: 0.03, g: 0.07 }); },
  creak: (A, { k, up: u }) => { A.tone({ type: 'sawtooth', f: 90 + k * 170 + R(-5, 5), to: (90 + k * 170) * (u ? 1.12 : 0.9), d: 0.035, g: 0.075, lp: 1300 }); },
  taut: (A) => { A.tone({ type: 'square', f: 330, to: 350, d: 0.06, g: 0.07, lp: 1500 }); },
  slack: (A) => A.tone({ f: 190, to: 110, d: 0.09, g: 0.14 }),
  twang: (A, { k }) => { A.tone({ type: 'sawtooth', f: 130 + k * 70, to: 58, d: 0.32, g: 0.3, lp: 1500, vib: [34, 26] }); A.tone({ type: 'triangle', f: 420 * (0.7 + k * 0.5), to: 170, d: 0.16, g: 0.26 }); A.noise({ f: 700, to: 2800, q: 0.6, d: 0.28, g: 0.28 * k, a: 0.02 }); },
  hop: (A) => A.tone({ f: 260, to: 540, d: 0.12, g: 0.15 }), seat: (A) => { A.tone({ f: 170, to: 120, d: 0.06, g: 0.2 }); A.noise({ f: 900, d: 0.04, g: 0.1 }); },
  drop: (A, { pan }) => { A.tone({ type: 'sine', f: 900, to: 260, d: 0.42, g: 0.14, pan }); A.noise({ f: 1200, d: 0.04, g: 0.13, pan }); },
  dry: (A, { pan }) => { for (let i = 0; i < 3; i++) A.tone({ type: 'square', f: 130 - i * 18, to: 70, d: 0.05, g: 0.13, at: i * 0.075, lp: 900, pan }); },
  whoosh: (A, { pan }) => A.noise({ f: 400, to: 2600, q: 0.8, d: 0.4, g: 0.3, a: 0.05, pan }), away: (A) => A.tone({ type: 'sine', f: 640, to: 190, d: 0.6, g: 0.08 }),
  zap: (A, { pan }) => { for (let i = 0; i < 5; i++) A.tone({ type: 'square', f: R(500, 2100), to: R(90, 300), d: 0.05, g: 0.13, at: i * 0.033, pan }); A.noise({ f: 4200, q: 0.5, d: 0.2, g: 0.24, pan }); A.tone({ type: 'sine', f: 80, to: 40, d: 0.4, g: 0.28, pan }); },
  crash: (A, { k, pan }) => { A.noise({ f: 1500, to: 240, q: 0.5, d: 0.26, g: 0.35 * k, pan }); A.tone({ type: 'sine', f: 150, to: 45, d: 0.2, g: 0.5 * k, pan }); A.tone({ type: 'square', f: 480, to: 210, d: 0.07, g: 0.1 * k, at: 0.02, lp: 1700, pan }); },
  thud: (A, { m, k, pan }) => { const w = { wood: [190, 700], case: [150, 480], glass: [900, 4200], ice: [760, 3600], stone: [95, 420], tnt: [170, 600], steel: [420, 2600], ground: [85, 260], body: [130, 380] }[m] || [150, 500]; A.tone({ type: m === 'glass' || m === 'ice' ? 'sine' : 'triangle', f: w[0] * R(0.92, 1.08), to: w[0] * 0.55, d: 0.07, g: 0.2 * k + 0.03, pan }); A.noise({ f: w[1] * R(0.9, 1.1), q: 1, d: 0.045, g: 0.18 * k, pan }); },
  break: (A, { m, k, pan }) => {
    if (m === 'glass' || m === 'ice') { const B = m === 'ice' ? 0.8 : 1; A.noise({ f: 5200 * B, type: 'highpass', d: 0.13, g: 0.2, pan }); for (let i = 0; i < 6; i++) A.tone({ type: 'sine', f: R(1900, 5200) * B, d: R(0.05, 0.22), g: 0.055, at: i * 0.019 + R(0, 0.02), pan }); }
    else if (m === 'stone') { A.noise({ f: 520, to: 130, q: 0.6, d: 0.3, g: 0.5 * k, pan }); A.tone({ type: 'sine', f: 90, to: 38, d: 0.22, g: 0.4, pan }); for (let i = 0; i < 3; i++) A.noise({ f: R(400, 900), d: 0.04, g: 0.14, at: 0.05 + i * 0.05, pan }); }
    else if (m === 'case') { A.noise({ f: 900, to: 380, q: 0.8, d: 0.12, g: 0.28, pan }); A.tone({ type: 'square', f: 1250, to: 900, d: 0.03, g: 0.07, pan }); A.tone({ type: 'square', f: 1500, d: 0.03, g: 0.06, at: 0.045, pan }); }
    else { const c = R(0.88, 1.12); A.noise({ f: 1700 * c, to: 520, q: 0.9, d: 0.1, g: 0.4 * k, pan }); A.tone({ type: 'triangle', f: 260 * c, to: 110, d: 0.09, g: 0.28 * k, pan }); A.noise({ f: 2600 * c, q: 2, d: 0.03, g: 0.18, at: 0.035, pan }); }
  },
  ouch: (A, { pan }) => { const f = R(520, 700); A.tone({ type: 'square', f, to: f * 1.5, d: 0.07, g: 0.09, lp: 2400, pan }); },
  pop: (A, { size, n, pan }) => { const s = { s: 1, m: 0.78, k: 0.5 }[size] || 1, u = up(n); A.tone({ type: 'square', f: 760 * s * u, to: 190 * s, d: 0.16, g: 0.16, lp: 3000, pan }); A.tone({ type: 'sine', f: 300 * s * u, to: 980 * s * u, d: 0.09, g: 0.3, pan }); A.noise({ f: 1400, q: 0.7, d: 0.07, g: 0.26, pan }); if (size === 'k') { A.tone({ type: 'sawtooth', f: 210, to: 52, d: 0.7, g: 0.24, lp: 1000, vib: [9, 18] }); } A.tone({ f: 523 * u, d: 0.12, g: 0.13, at: 0.07 }); A.tone({ f: 784 * u, d: 0.18, g: 0.12, at: 0.13 }); },
  combo: (A, { n }) => { for (let i = 0; i < 3; i++) A.tone({ type: 'square', f: 523 * up(n + i * 2), d: 0.08, g: 0.07, at: i * 0.05, lp: 3000 }); },
  blast: (A, { k, pan }) => { A.noise({ f: 900, to: 70, type: 'lowpass', q: 0.4, d: 0.75 * k, g: 0.85, pan }); A.tone({ type: 'sine', f: 130, to: 28, d: 0.55, g: 0.8, pan }); A.noise({ f: 3000, d: 0.05, g: 0.35, pan }); for (let i = 0; i < 5; i++) A.noise({ f: R(500, 1600), d: 0.05, g: 0.1, at: 0.16 + i * R(0.04, 0.09), pan }); },
  balloon: (A, { pan }) => { A.noise({ f: 2400, q: 0.4, d: 0.05, g: 0.5, pan }); A.tone({ type: 'sine', f: 620, to: 90, d: 0.09, g: 0.32, pan }); },
  geyser: (A, { pan }) => { A.noise({ f: 500, to: 1900, q: 0.6, d: 0.8, g: 0.13, a: 0.12, pan }); },
  coin: (A, { n, pan }) => { const f = 988 * up(n); A.tone({ type: 'square', f, d: 0.05, g: 0.075, lp: 5200, pan }); A.tone({ type: 'square', f: f * 1.335, d: 0.2, g: 0.075, at: 0.045, lp: 5200, pan }); },
  poof: (A, { pan }) => A.noise({ f: 800, to: 260, q: 0.5, d: 0.22, g: 0.2, a: 0.01, pan }),
  won: (A) => { [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.32]].forEach(([f, at], i) => { A.tone({ type: 'square', f, d: i === 3 ? 0.55 : 0.12, g: 0.12, at, lp: 3200, vib: i === 3 ? [6, 8] : null }); A.tone({ type: 'triangle', f: f / 2, d: i === 3 ? 0.55 : 0.12, g: 0.18, at }); }); },
  lost: (A) => { [[330, 0], [294, 0.16], [262, 0.32], [196, 0.5]].forEach(([f, at], i) => A.tone({ type: 'sawtooth', f, to: i === 3 ? f * 0.8 : f, d: i === 3 ? 0.55 : 0.13, g: 0.13, at, lp: 1100, vib: [6, 7] })); },
  star: (A, { n }) => { const f = [659, 784, 1047][n - 1] || 659; A.tone({ type: 'sine', f: 120, to: 60, d: 0.1, g: 0.4 }); A.tone({ type: 'square', f, d: 0.16, g: 0.11, lp: 4200, at: 0.01 }); A.tone({ type: 'sine', f: f * 2, d: 0.4, g: 0.12, at: 0.03 }); },
  tally: (A, { n }) => A.tone({ type: 'square', f: 880 + n * 14, d: 0.025, g: 0.045, lp: 4200 }),
  tap: (A) => { A.tone({ f: 430, to: 330, d: 0.035, g: 0.13 }); A.noise({ f: 2600, d: 0.018, g: 0.05 }); }, back: (A) => A.tone({ f: 330, to: 230, d: 0.05, g: 0.12 }), no: (A) => { A.tone({ type: 'square', f: 170, d: 0.05, g: 0.08, lp: 900 }); A.tone({ type: 'square', f: 140, d: 0.08, g: 0.08, at: 0.07, lp: 900 }); },
  buy: (A) => { A.noise({ f: 3000, q: 2, d: 0.04, g: 0.2 }); A.tone({ type: 'sine', f: 180, to: 90, d: 0.09, g: 0.36 }); [659, 880, 1319].forEach((f, i) => A.tone({ type: 'square', f, d: 0.1, g: 0.08, at: 0.05 + i * 0.055, lp: 4200 })); },
  ratchet: (A) => { for (let i = 0; i < 5; i++) A.noise({ f: 2200 + i * 160, q: 3, d: 0.02, g: 0.17, at: i * 0.04 }); },
  charge: (A) => { A.tone({ type: 'sawtooth', f: 80, to: 900, d: 1.15, g: 0.13, a: 0.3, lp: 2200, vib: [18, 14] }); A.noise({ f: 300, to: 5000, d: 1.1, g: 0.14, a: 0.4 }); },
  evolve: (A) => { A.play('blast', { k: 0.7 }); [523, 659, 784, 1047, 1319].forEach((f, i) => A.tone({ type: 'square', f, d: 0.4, g: 0.09, at: 0.05 + i * 0.07, lp: 4200 })); },
  stamp: (A) => { A.tone({ type: 'sine', f: 140, to: 50, d: 0.12, g: 0.6 }); A.noise({ f: 700, q: 0.6, d: 0.07, g: 0.35 }); }, fly: (A) => { A.tone({ type: 'sawtooth', f: 70, to: 120, d: 0.9, g: 0.12, a: 0.15, lp: 700, vib: [22, 9] }); A.noise({ f: 500, to: 1500, d: 0.9, g: 0.1, a: 0.3 }); },
  rocket: (A) => { A.noise({ f: 300, to: 2600, q: 0.4, d: 0.85, g: 0.55, a: 0.02 }); A.noise({ f: 5200, type: 'highpass', d: 0.4, g: 0.12 }); A.tone({ type: 'sawtooth', f: 60, to: 230, d: 0.7, g: 0.26, lp: 900, vib: [31, 18] }); A.tone({ type: 'sine', f: 140, to: 40, d: 0.25, g: 0.6 }); },
  ring: (A, { n, pan }) => { const u = up(Math.min(11, n + 1)); for (let i = 0; i < 3; i++) A.tone({ type: 'square', f: 587 * u * (1 + i * 0.335), d: 0.09, g: 0.08, at: i * 0.035, lp: 4600, pan }); A.noise({ f: 700, to: 4200, q: 0.7, d: 0.3, g: 0.22, pan }); },
  can: (A, { pan }) => { for (let i = 0; i < 4; i++) A.tone({ type: 'sine', f: 210 + i * 80, to: 330 + i * 110, d: 0.07, g: 0.2, at: i * 0.06, pan }); A.tone({ type: 'square', f: 988, d: 0.12, g: 0.07, at: 0.24, lp: 4000, pan }); },
  soft: (A, { pan }) => { A.noise({ f: 620, to: 180, q: 0.4, d: 0.24, g: 0.5, a: 0.006, pan }); A.tone({ type: 'sine', f: 130, to: 250, d: 0.18, g: 0.34, pan }); },
  boing: (A, { k, pan }) => { A.tone({ type: 'triangle', f: 110, to: 520 + k * 180, d: 0.34, g: 0.42, vib: [17, 46], pan }); A.tone({ type: 'square', f: 220, to: 900, d: 0.2, g: 0.07, lp: 2400, vib: [17, 60], pan }); A.noise({ f: 500, d: 0.06, g: 0.3, pan }); },
  fling: (A, { pan }) => { for (let i = 0; i < 4; i++) A.noise({ f: 1800 + i * 300, q: 3, d: 0.02, g: 0.2, at: i * 0.022, pan }); A.tone({ type: 'sawtooth', f: 120, to: 480, d: 0.22, g: 0.2, at: 0.06, lp: 1800, pan }); A.noise({ f: 700, to: 3200, q: 0.6, d: 0.3, g: 0.26, at: 0.08, pan }); },
  skip: (A, { n, pan }) => { A.noise({ f: 2600, to: 900, q: 0.6, d: 0.13, g: 0.34, pan }); A.tone({ type: 'sine', f: 420 * up(Math.min(11, n)), to: 900 * up(Math.min(11, n)), d: 0.09, g: 0.24, pan }); },
  splash: (A, { pan }) => { A.noise({ f: 1500, to: 300, q: 0.3, d: 0.6, g: 0.5, a: 0.01, pan }); A.tone({ type: 'sine', f: 200, to: 60, d: 0.3, g: 0.4, pan }); for (let i = 0; i < 5; i++) A.tone({ type: 'sine', f: R(300, 700), to: R(700, 1200), d: 0.05, g: 0.09, at: 0.3 + i * 0.07, pan }); },
  glue: (A, { pan }) => { A.noise({ f: 340, to: 120, q: 1.6, d: 0.32, g: 0.7, pan }); A.tone({ type: 'sine', f: 260, to: 70, d: 0.28, g: 0.4, vib: [12, 30], pan }); },
  screech: (A, { pan }) => { A.noise({ f: 2300, to: 1500, q: 5, d: 0.2, g: 0.32, pan }); A.tone({ type: 'sine', f: 90, to: 60, d: 0.1, g: 0.3, pan }); A.noise({ f: 2100, to: 1400, q: 5, d: 0.16, g: 0.2, at: 0.16, pan }); },
  cloud: (A) => A.noise({ f: 350, to: 1300, q: 0.5, d: 0.42, g: 0.13, a: 0.1 }), poke: (A) => { A.tone({ type: 'sawtooth', f: 120, to: 85, d: 0.2, g: 0.2, lp: 700, vib: [24, 14] }); },
};
