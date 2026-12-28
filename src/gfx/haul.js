// How the long haul looks: the streaming country, the view from high up, the places to come down on,
// and the strip along the bottom that shows what is under you. Mixed into View.
import { hex, css, clamp, lerp, hash, TAU, mix } from './raster.js';
import { INK, R } from './palette.js';
import { bakeScene } from './scenery.js';
import { pack } from './bake.worker.js';
import { ART } from './sites.js';
import { label } from './text.js';
import { SLING } from '../sim/sim.js';
import { STAGE, siteName, SITES } from '../sim/run.js';

const HIGH = 700, WIDE = STAGE + 900, plain = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

export const Haul = {
  // ---- painting ahead of time -----------------------------------------------------------------------------
  _worker() { if (this.wk !== undefined) return this.wk; this.wk = null; try { const w = new Worker(new URL('./bake.worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => { const j = this.jobs.get(data.key); this.jobs.delete(data.key); j?.(data.sc || null); }; w.onerror = () => { this.wk = null; for (const j of this.jobs.values()) j(null); this.jobs.clear(); }; this.wk = w; } catch { /* no workers here: it is painted under cover of a cloud instead */ } return this.wk; },
  /** Resolves when a place is painted and ready to fly over. */
  prepare(id) {
    const size = `${this.w}x${this.h}`, key = `${id}|${size}`; this.lands ??= new Map(); this.jobs ??= new Map(); let e = this.lands.get(key); if (e) { this.lands.delete(key); this.lands.set(key, e); return e.p; }
    const args = [id, this.w, this.h, WIDE, this.gy, { up: HIGH, margin: 160 }], local = () => pack(bakeScene(...args), (c) => c); e = { sc: null, args }; this.lands.set(key, e); while (this.lands.size > 3) this.lands.delete(this.lands.keys().next().value);
    const w = this._worker(); e.p = (w ? new Promise((r) => { this.jobs.set(key, r); w.postMessage([key, ...args]); }).then((sc) => sc || local()) : Promise.resolve().then(local)).then((sc) => (e.sc ??= sc)); return e.p;
  },
  _land(id) { const e = this.lands?.get(`${id}|${this.w}x${this.h}`); if (e?.sc) return e.sc; this.prepare(id); const q = this.lands.get(`${id}|${this.w}x${this.h}`); return (q.sc ??= pack(bakeScene(...q.args), (c) => c)); },
  /** Switch the country under the plane. x: where it begins. */
  stage(id, x) { this.setPlace(id, WIDE, x, this._land(id)); },

  // ---- where to look ----------------------------------------------------------------------------------------
  _haulCam(p, dt) {
    const c = this.cam, v = Math.hypot(p.vx, p.vy), W = this.w, rest = p.state === 'sling'; if (this.free) this.free = null;
    const tx = rest ? -22 : p.x - W * (this.tall ? 0.27 : 0.3) + clamp(p.vx * 0.05, 0, 22) - clamp((v - 380) * 0.06, 0, 26), ty = rest ? 0 : Math.max(0, -p.y - this.gy * (this.tall ? 0.6 : 0.52) + clamp(p.vy * 0.16, -26, 52) - (p.ground ? 0 : p.vy / 6.5) * (p.vy < 0 ? 0.9 : 0.6)); const kx = rest ? 5 : 11, ky = rest ? 5 : 6.5; // the last term cancels the lag of the smoothing, so a steep climb never leaves the frame
    c.x += (Math.max(tx, -22) - c.x) * (1 - Math.exp(-kx * dt)); c.y += (ty - c.y) * (1 - Math.exp(-ky * dt)); if (!rest && Math.abs(p.x - c.x - W * 0.3) > W * 0.5) c.x = tx;
  },

  // ---- sky and country ----------------------------------------------------------------------------------------
  _haulBack(cx, cy, X, Y) {
    const { g, sc, w, h, gy } = this, rx = cx - this.ox; g.drawImage(sc.skyC, 0, Math.round(-sc.up - 30 + Math.min(sc.up + 30, 30 * clamp(cy / 250) + cy * 0.17))); if (sc.live.aurora) { this.aurLift = Math.round(cy * 0.17); this._aurora(); }
    if (this.flash > 0 && cy < 500 && this.flashOK !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches) { g.globalAlpha = Math.min(0.38, this.flash * 1.8); g.fillStyle = '#b9b5ff'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; this._bolt(); }
    for (const c of sc.Cl) { const q = c.x + this.t * c.v * (sc.id === 'storm' ? 2.4 : 1), m = w + c.s.w + 40, y = Math.round(c.y * gy * 0.9 + cy * 0.4); if (y < h) g.drawImage(c.c, Math.round(((((q - cx * c.par) % m) + m) % m) - c.s.w), y); }
    this._puffs(cx, cy, 0.34, 1);
    for (const l of sc.L) { const lx = Math.round(-(rx + sc.margin) * l.par), ly = Math.round(gy - l.up + cy * l.parY) + (l.name === 'near' ? 2 : 0); if (ly > h) continue; g.drawImage(l.c, lx, ly); if (l.name === 'mid' && sc.live.mills) this._mill(lx + l.s.w * 0.36, ly + l.up - 36); if (l.name === 'far' && sc.id === 'storm') this._glitter(ly + l.up - 26); }
    const k = smooth((cy - gy * 0.55) / 420); if (k > 0) { const y = Math.round(h - (sc.land.h - 6) * k + clamp((cy - 1400) / 4200) * sc.land.h * 0.42); g.drawImage(sc.landC, Math.round(-(rx + 160) * 0.1), y); this._puffs(cx, cy, 0.12, 0, y + 14); }
    this._puffs(cx, cy, 0.66, 2);
  },
  /** Clouds that hang at real heights, thickest just above a kilometre. Hashed, so the sky never runs out. */
  _puffs(cx, cy, par, seed, floor) {
    const { g, sc, w, h, gy } = this, cw = floor ? 150 : 290, ch = floor ? 40 : 170, ax = cx * par + this.t * 3, ay = floor ? 0 : cy * par, i0 = Math.floor(ax / cw) - 1, i1 = Math.floor((ax + w) / cw) + 1;
    if (floor) { for (let i = i0; i <= i1; i++) for (let j = 0; j < 2; j++) if (hash(i, j, 71) > 0.5) { const c = sc.Cl[Math.floor(hash(i, j, 72) * sc.Cl.length)], n = c.s.w * 0.55; g.drawImage(c.c, Math.round(i * cw + hash(i, j, 73) * cw - ax), Math.round(floor + j * 30 + hash(i, j, 74) * 18), Math.round(n), Math.round(c.s.h * 0.45)); } return; }
    const j0 = Math.floor((ay - (h - gy)) / ch) - 1, j1 = Math.floor((ay + gy) / ch) + 1;
    for (let j = Math.max(1, j0); j <= j1; j++) { const alt = (j * ch) / par, p = alt < 260 ? 0 : alt < 1500 ? 0.5 : alt < 2700 ? 0.26 : 0; for (let i = i0; i <= i1; i++) if (hash(i, j, seed) < p) { const c = sc.Cl[Math.floor(hash(i, j, seed + 9) * sc.Cl.length)]; g.drawImage(c.c, Math.round(i * cw + hash(i, j, seed + 5) * cw * 0.6 - ax), Math.round(gy - j * ch + ay - hash(i, j, seed + 7) * 80)); } }
  },

  // ---- places to come down ---------------------------------------------------------------------------------------
  /** Squash a thing that has just been landed on, keeping its feet on the ground. */
  _foot(e, x, sq = 0, dy = 0) { const g = this.g, k = clamp(1 - sq * 0.55, 0.55, 1.3), hh = Math.round(e.h * k), ww = Math.round(e.w * (1 + (1 - k) * 0.4)), y = this._Y(0) + dy; if (hh === e.h) g.drawImage(e.c, x - (e.w >> 1), y - e.h); else g.drawImage(e.c, x - (ww >> 1), y - hh, ww, hh); },
  _sitesBack(X, Y) {
    const { g, sim, w } = this; this._Y = Y; if (Y(-80) > this.h) return;
    for (const s of sim.sites) { const x = X(s.x); if (x < -s.w || x > w + s.w) continue;
      if (s.kind === 'soft') this._foot(ART.soft(s.place), x, s.sq, 2); else if (s.kind === 'castle') { this._foot(ART.castle(s.v), x, s.sq + Math.sin(this.t * 2.2 + s.x) * 0.02, 2); }
      else if (s.kind === 'shed') { this._foot(ART.shed(s.used), x, 0, 2); if (!s.used && Math.random() < 0.12) this.parts.push({ k: 'puff', tone: 'fire', x: s.x + 8 + Math.random() * 4, y: -46, vx: 10, vy: -24, r: 1, t: 0, life: 0.4, g: 60, drag: 0 }); if (s.used && Math.random() < 0.1) this.parts.push({ k: 'puff', tone: 'dark', x: s.x + (Math.random() - 0.5) * 30, y: -8, vx: 4, vy: -20, r: 2 + Math.random() * 2, t: 0, life: 1, g: -12, drag: 1 }); }
      else if (s.kind === 'belt') { const y = Y(0), o = Math.floor(this.t * 34) % 14; this._foot(ART.belt(), x, 0, 2); g.fillStyle = css(R.yellow[3]); for (let i = 0; i < 8; i++) { const a = x - 56 + i * 14 + o; if (a < x + 54) { g.fillRect(a, y - 21, 2, 1); g.fillRect(a + 1, y - 20, 2, 1); g.fillRect(a, y - 19, 2, 1); } } for (let i = 0; i < 3; i++) { const u = (this.t * 0.42 + i / 3 + s.v) % 1, b = this.bagS[(i + s.v) % 4]; b.c ??= b.canvas(); g.drawImage(b.c, Math.round(x - 60 + u * 104), y - 39 + (u > 0.93 ? -3 : 0)); } }
      else if (s.kind === 'runway') { const e = ART.runway(s.w), y = Y(0); g.drawImage(e.c, x - (e.w >> 1), y - 56); const sx = x - (s.w >> 1) + 34, k = Math.sin(this.t * 3) * 1.5; for (let i = 0; i < 4; i++) { g.fillStyle = css(i % 2 ? R.cream[3] : R.tomato[2]); g.fillRect(sx + i * 5, Math.round(y - 30 + i * 0.8 + k * i * 0.35), 5, 6 - i); } }
      else if (s.kind === 'glue') g.drawImage(ART.sign().c, x - (s.w >> 1) - 24, Y(0) - 28); else if (s.kind === 'lake' && s.place !== 'paris') { g.drawImage(ART.reeds().c, x - (s.w >> 1) - 14, Y(0) - 27); g.drawImage(ART.reeds().c, x + (s.w >> 1) - 10, Y(0) - 27); } }
  },
  _sitesFront(X, Y) { // what is let into the ground, drawn over it
    const { g, sim, w } = this, y = Y(0); if (y > this.h + 4) return;
    for (const s of sim.sites) { const x = X(s.x), a = x - (s.w >> 1); if (a > w + 30 || a + s.w < -30) continue;
      if (s.kind === 'runway') { g.drawImage(ART.runway(s.w).c, 0, 55, s.w + 8, 11, a - 4, y - 1, s.w + 8, 11); for (let i = 0; i <= s.w; i += 38) { const on = (this.t * 2.4 - i / 90) % 1 > 0.6 || (this.t * 2.4 - i / 90) % 1 < -0.4; g.fillStyle = '#1d1433'; g.fillRect(a + i - 1, y - 3, 4, 3); g.fillStyle = on ? '#fff29a' : '#d07a16'; g.fillRect(a + i, y - 3, 2, 2); } }
      if (s.kind === 'lake' || s.kind === 'glue') {
        const lake = s.kind === 'lake', e = lake ? ART.lake(s.place, s.w) : ART.glue(s.w); g.drawImage(e.c, a - 3, y - 3); g.fillStyle = lake ? '#ffffff' : '#ffc4ee';
        for (let i = 0; i < s.w / 22; i++) { const u = hash(i, s.x) * (s.w - 30) + 12 + Math.sin(this.t * 1.3 + i) * 3, d = 2 + hash(i, 3) * 6; if ((this.t * 0.6 + hash(i, 9) * 4) % 1 < 0.6) g.fillRect(Math.round(a + u), Math.round(y + d), 3 + Math.floor(hash(i, 5) * 5), 1); }
        if (lake && (s.place === 'prairie' || s.place === 'storm' || s.v % 2)) { const q = ART.duck(), t = this.t * 0.25 + s.v; g.save(); g.translate(Math.round(x + Math.sin(t) * s.w * 0.22), Math.round(y - 11 + Math.sin(this.t * 2.4) * 1 + s.sq * 4)); if (Math.cos(t) < 0) g.scale(-1, 1); g.drawImage(q.c, -8, 0); g.restore(); }
        if (lake && s.place === 'reykjavik' && Math.random() < 0.16) this.parts.push({ k: 'puff', tone: 'snow', x: s.x + (Math.random() - 0.5) * s.w * 0.8, y: -2, vx: 3, vy: -14, r: 2 + Math.random() * 2, t: 0, life: 1.4, g: -6, drag: 0.6 });
        if (!lake) for (let i = 0; i < 5; i++) { const k = (this.t * (0.5 + hash(i, 4) * 0.5) + hash(i, 6)) % 1, r = Math.round(k * 4); if (k < 0.86) { g.fillStyle = '#7a2480'; g.fillRect(Math.round(a + 14 + hash(i, s.x) * (s.w - 28)) - r, y + 1 - r, r * 2, r + 1); g.fillStyle = '#e070cc'; g.fillRect(Math.round(a + 14 + hash(i, s.x) * (s.w - 28)) - r + 1, y + 1 - r, Math.max(1, r), 1); } }
      } }
  },

  // ---- in the air ----------------------------------------------------------------------------------------------------
  _airBack(X, Y) {
    const { g, sim, w, h } = this; this.ringF = [];
    for (const o of sim.air) { const x = X(o.x), bob = Math.sin(this.t * 1.7 + o.i) * 3, y = Y(o.y + bob); if (x < -60 || x > w + 60 || y < -70 || y > h + 70) { if (!o.got) this._hint(o, x, y); continue; }
      if (o.k === 'ring') { const k = o.got ? clamp((sim.t - o.t) * 5) : 0; if (k >= 1) continue; const e = ART.ring(Math.floor(this.t * 6 + o.i) % 3); if (k) { g.globalAlpha = 1 - k; const q = 1 + k * 0.7; for (const f of e) g.drawImage(f.c, Math.round(x - 13 * q), Math.round(y - 37 * q), Math.round(26 * q), Math.round(74 * q)); g.globalAlpha = 1; } else { g.drawImage(e[0].c, x - 13, y - 37); this.ringF.push([e[1], x - 13, y - 37]); g.fillStyle = '#ffe056'; for (let i = 0; i < 3; i++) { const u = (this.t * 1.6 + i / 3) % 1; g.globalAlpha = 1 - u; for (let d = -3; d <= 3; d++) g.fillRect(Math.round(x + 4 + u * 26 - Math.abs(d)), y + d, 2, 1); } g.globalAlpha = 1; } continue; }
      if (o.got) continue; if (o.k === 'ball') { g.drawImage(this.ball[o.c % 3].c, x - 22, y - 22); continue; }
      if (o.k === 'case') { const b = this.bagS[o.i % 4]; b.c ??= b.canvas(); g.drawImage(ART.chute().c, x - 17, y - 36); g.drawImage(b.c, x - 9, y - 8); continue; }
      const e = o.k === 'can' ? ART.can() : ART.kit(), r = 13 + Math.sin(this.t * 5) * 1.5; g.globalAlpha = 0.35; g.fillStyle = '#ffffff'; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + this.t; g.fillRect(Math.round(x + Math.cos(a) * r * 1.3), Math.round(y + Math.sin(a) * r * 1.3), 2, 2); } g.globalAlpha = 1; g.drawImage(e.c, x - (e.w >> 1), y - (e.h >> 1)); }
  },
  /** A small arrow at the edge for boosts just out of view. */
  _hint(o, x, y) { if (o.k === 'ball' || o.k === 'case' || x < this.w * 0.3 || x > this.w + 260 || (y > 0 && y < this.h)) return; const g = this.g, up = y <= 0, X = Math.min(x, this.w - 40); if (Math.abs(y < 0 ? y : y - this.h) > 330) return; const a = up ? Math.round(74 / this.px) : this.h - 62, s = up ? 1 : -1; g.fillStyle = '#1d1433'; for (let i = 0; i < 6; i++) g.fillRect(X - i - 1, a + i * s, i * 2 + 3, 1); g.fillStyle = o.k === 'can' ? '#ff6a45' : '#ffcf3d'; for (let i = 1; i < 5; i++) g.fillRect(X - i + 1, a + i * s, i * 2 - 1, 1); },
  _airFront() { for (const [e, x, y] of this.ringF || []) this.g.drawImage(e.c, x, y); },
  _marks(X, Y) { // the furthest you have ever been, as a line in the sky to cross
    const { g, sim, h, w } = this, x = X(SLING.x + sim.best.d); if (sim.best.d < 300 || x < -40 || x > w + 40) return; g.fillStyle = '#ffcf3d'; const y0 = Math.min(h, Y(0)); for (let y = y0 - ((Math.round(this.cy) % 12) + 12) % 12; y > 0; y -= 12) { g.fillStyle = '#1d1433'; g.fillRect(x - 1, y - 7, 4, 8); g.fillStyle = '#ffcf3d'; g.fillRect(x, y - 6, 2, 6); } const l = label('BEST', '#ffcf3d', 1), a = clamp(Y(-60), 40, h - 80); g.drawImage(l.c, x + 6, Math.round(a));
  },
  _speed(p) { // lines in the air when you are really moving
    const v = Math.hypot(p.vx, p.vy); if (p.state !== 'fly' || v < 430) return; const g = this.g, k = clamp((v - 430) / 380), c = p.vx / v, s = p.vy / v, { w, h } = this; g.fillStyle = '#ffffff';
    for (let i = 0; i < 26; i++) { if (hash(i, 7) > 0.3 + k * 0.7) continue; const z = 0.6 + hash(i, 3) * 0.9, d = this.t * v * z * 1.5, m = w + 160, x = m - ((hash(i, 1) * m + d) % m) - 60, y = (((hash(i, 2) * h - d * s * 0.6) % h) + h) % h, L = Math.round((14 + 44 * k) * z); g.globalAlpha = (0.16 + 0.34 * k) * z * 0.8; for (let q = 0; q < L; q += 2) g.fillRect(Math.round(x + q * c), Math.round(y + q * s), 2, 1); } g.globalAlpha = 1;
  },

  // ---- the strip: what is under you, and where you would come down -----------------------------------------------------
  _strip(p, dt) {
    const { g, sim, sc, w, h } = this, on = p.state === 'fly' ? 1 : 0; this.stripA = clamp((this.stripA || 0) + (on ? 4 : -5) * dt); if (this.stripA <= 0) return;
    const wide = this.tall ? w - 24 : Math.round(clamp(w * 0.56, 210, 360)), H = 30, x0 = this.tall ? 12 : Math.round((w - wide) / 2) - (w < 520 ? 26 : 0), low = Math.round((this.tall ? 104 : 10) / (this.tall ? this.px : 1)), y0 = Math.round(h - low - H + (1 - smooth(this.stripA)) * 60), left = p.x - wide * 0.1 * 8, S = (x) => x0 + Math.round((x - left) / 8), gl = y0 + 22;
    if ((this.askT = (this.askT || 0) - dt) <= 0 && on) { this.askT = 0.06; this.fall = sim.predict(); } const f = this.fall;
    g.fillStyle = '#1d1433'; g.fillRect(x0 - 4, y0 - 3, wide + 8, H + 6); g.fillRect(x0 - 3, y0 - 4, wide + 6, H + 8); g.fillStyle = '#ffcf3d'; g.fillRect(x0 - 3, y0 - 3, wide + 6, H + 6); g.fillStyle = '#d07a16'; g.fillRect(x0 - 3, y0 + H + 1, wide + 6, 2); g.fillStyle = '#1d1433'; g.fillRect(x0 - 1, y0 - 1, wide + 2, H + 2);
    g.save(); g.beginPath(); g.rect(x0, y0, wide, H); g.clip(); g.fillStyle = css(sc.tint[0]); g.fillRect(x0, y0, wide, H); g.fillStyle = css(sc.tint[1]); g.fillRect(x0, y0 + 10, wide, H); g.fillStyle = css(mix(sc.tint[1], sc.grass[2], 0.5)); for (let i = 0; i < wide; i += 2) { const u = left * 0.6 + i * 8, k = Math.round(4 + Math.sin(u * 0.0031) * 2.4 + Math.sin(u * 0.0083) * 1.6); g.fillRect(x0 + i, gl - k, 2, k); }
    g.fillStyle = css(sc.grass[2]); g.fillRect(x0, gl, wide, 3); g.fillStyle = css(sc.grass[4]); g.fillRect(x0, gl, wide, 1); g.fillStyle = css(sc.soil[2]); g.fillRect(x0, gl + 3, wide, H);
    for (let e = Math.ceil(left / STAGE) * STAGE; e < left + wide * 8; e += STAGE) { const x = S(e); g.fillStyle = '#ffffff'; for (let y = y0; y < y0 + H; y += 4) g.fillRect(x, y, 2, 2); }
    if (sim.best.d > 300) { const x = S(SLING.x + sim.best.d); if (x > x0 - 9 && x < x0 + wide) { g.fillStyle = '#1d1433'; g.fillRect(x, gl - 14, 1, 14); g.fillRect(x + 1, gl - 14, 8, 6); g.fillStyle = '#ffcf3d'; g.fillRect(x + 1, gl - 13, 7, 4); } }
    const hot = f?.site; for (const s of sim.sites) { const x = S(s.x); if (x < x0 - 30 || x > x0 + wide + 30) continue; const e = ART.small(s.kind, s.place, s.w), up = s === hot ? Math.round(Math.abs(Math.sin(this.t * 7)) * 2) : 0; if (s.used) g.globalAlpha = 0.35; g.drawImage(e.c, x - (e.w >> 1), gl - 15 - (s.kind === 'lake' || s.kind === 'glue' || s.kind === 'runway' ? 0 : up)); g.globalAlpha = 1; }
    const px = S(p.x), py = gl - 4 - Math.round(clamp(-p.y / 34, 0, 13)); g.fillStyle = '#1d1433'; g.fillRect(px - 4, py - 1, 9, 4); g.fillRect(px - 4, py - 3, 3, 3); g.fillStyle = '#ff6a45'; g.fillRect(px - 3, py, 7, 2); g.fillRect(px - 3, py - 2, 1, 2);
    if (f) { const x = clamp(S(f.x), x0 + 5, x0 + wide - 6), far = S(f.x) > x0 + wide - 4, b = Math.round(Math.sin(this.t * 9)), c = !hot ? '#ffffff' : hot.kind === 'glue' ? '#ff6a45' : '#fff29a'; g.fillStyle = '#1d1433'; for (let i = -1; i < 6; i++) g.fillRect(x - 5 + Math.max(0, i), y0 + 1 + i + b + 1, 11 - Math.max(0, i) * 2, 1); g.fillStyle = c; for (let i = 0; i < 4; i++) g.fillRect(x - 4 + i, y0 + 2 + i + b, 9 - i * 2, 1); if (far) { g.fillStyle = c; for (let i = 0; i < 4; i++) g.fillRect(x0 + wide - 4 + i - 1, gl - 9 + i, 1, 7 - i * 2); } }
    g.restore();
    const kind = f ? f.site?.kind || 'field' : null, key = kind && `${kind}|${f.site?.place || ''}`; if (key !== this.saidK) { this.saidK = key; this.saidT = 0; this.onFall?.(kind && siteName(kind, f.site?.place || sim.place(f.x)), kind && (SITES[kind]?.does || 'A bump and a scrape')); } this.saidT = (this.saidT || 0) + dt;
    if (kind && !this.tall && this.stripA > 0.9) { const a = label(plain(siteName(kind, f.site?.place || sim.place(f.x))), kind === 'glue' ? '#ffb58a' : kind === 'field' ? '#dfe3f2' : '#ffe056', 1), t = SITES[kind] ? label(plain(SITES[kind].does), '#ffffff', 1) : label('A BUMP AND A SCRAPE', '#ffffff', 1), y = y0 - 17 - Math.round((1 - smooth(this.saidT * 7)) * 3), all = a.w + 6 + t.w, x = Math.round(x0 + wide / 2 - (all <= wide ? all : a.w) / 2); g.globalAlpha = smooth(this.saidT * 9); g.drawImage(a.c, x, y); if (all <= wide) g.drawImage(t.c, x + a.w + 6, y); g.globalAlpha = 1; }
  },
  /** A bracket on the ground itself, once you are low enough to see it. */
  _spot(X, Y) { const f = this.fall, p = this.sim.plane; if (!f || p.state !== 'fly' || p.ground || Y(0) > this.h) return; const g = this.g, x = X(f.x), top = Y(-(f.site && !f.site.used ? f.site.h : 0)), r = 9 + Math.round(Math.sin(this.t * 9) * 1.5); if (x > this.w + 10) return; for (const [c, o] of [['#1d1433', 1], ['#ffffff', 0]]) { g.fillStyle = c; for (const s of [-1, 1]) { g.fillRect(x + s * r - o, top - 7 - o, 2 + o * 2, 5 + o * 2); g.fillRect(x + (s < 0 ? -r : r - 3) - o, top - 3 - o, 5 + o * 2, 2 + o * 2); } } },
  /** An altimeter that rolls past the right-hand edge. */
  _tape(p) {
    const { g, w, h, sim } = this; if (this.stripA <= 0) return; const alt = Math.max(0, -p.y - 9), y0 = Math.round((this.tall ? 150 : 72) / this.px), y1 = h - Math.round((this.tall ? 250 : 104) / this.px), mid = Math.round((y0 + y1) / 2), X = w - 4; if (y1 - y0 < 50) return; g.globalAlpha = 0.9 * smooth(this.stripA);
    for (let a = Math.floor((alt - (y1 - mid) * 2.5) / 25) * 25; a <= alt + (mid - y0) * 2.5; a += 25) { if (a < 0) continue; const y = Math.round(mid - (a - alt) / 2.5), L = a % 100 === 0 ? 9 : a % 50 === 0 ? 6 : 3; if (y < y0 || y > y1) continue; g.fillStyle = '#1d1433'; g.fillRect(X - L - 1, y - 1, L + 2, 3); g.fillStyle = '#ffffff'; g.fillRect(X - L, y, L, 1); if (a % 200 === 0) { const l = label(String(a), '#ffffff', this.px < 1.6 ? 2 : 1, 'mini'); g.drawImage(l.c, X - 12 - l.w, y - (l.h >> 1) - 1); } }
    if (sim.best.h > 150) { const y = Math.round(mid - (sim.best.h - alt) / 2.5); if (y > y0 && y < y1) { g.fillStyle = '#1d1433'; g.fillRect(X - 16, y - 2, 17, 4); g.fillStyle = '#ffcf3d'; g.fillRect(X - 15, y - 1, 15, 2); } } g.fillStyle = '#1d1433'; for (let i = 0; i < 6; i++) g.fillRect(X - 17 + i - 1, mid - 5 + i - 1, 2, 12 - i * 2 + 1); g.fillStyle = '#ff6a45'; for (let i = 0; i < 5; i++) g.fillRect(X - 17 + i, mid - 4 + i, 1, 9 - i * 2); g.globalAlpha = 1;
  },
};
