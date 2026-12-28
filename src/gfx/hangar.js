// The hangar: your plane, much too close, on a turntable. The door looks out on wherever you are.
import { Surf, Pen, hex, clamp, lerp, hash, bayer, mix } from './raster.js';
import { INK, R } from './palette.js';
import { planeSprite } from './plane.js';
import { gremlinSprite } from './gremlin.js';
import { blockSprite } from './blocks.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const spr = (s) => ({ c: s.canvas(), w: s.w, h: s.h, s });
const WALL = ['#1f1a3e', '#29234f', '#352e63', '#443c78', '#5b5292', '#7a70ae'].map(hex), FLOOR = ['#2a2448', '#3a3260', '#4d4478', '#665c92', '#857bae', '#aca3cc'].map(hex);
const WARM = hex('#ffd98a'), SPOT = { engine: [12, -3], wings: [0, -5], tank: [-7, 2], nose: [17, 0], cargo: [-3, 7], boost: [-6, 9] };

export class HangarView {
  constructor(view) { this.v = view; this.t = 0; this.look = { x: 0.6, y: 0 }; this.y = 0; this.vy = 0; this.glee = 0; this.cache = new Map(); this.evo = null; this.wob = 0; this.peek = 3;
    addEventListener('pointermove', (e) => { this.ptr = { x: e.clientX / view.px, y: e.clientY / view.px }; }, { passive: true });
    view.canvas.addEventListener('pointerdown', (e) => { if (!this.live || !this.box) return; const x = e.clientX / view.px, y = e.clientY / view.px; if (Math.abs(x - this.cx) < 26 * this.k && Math.abs(y - this.fy + 16 * this.k) < 20 * this.k) { this.wob = 1; this.vy = -70; this.onPoke?.(); } });
  }
  prepare(place, form) {
    const { v } = this, f = this.room || { x: 0, y: 0, w: v.w, h: v.h }; this.form = form; if (v.place !== place || !v.sc) v.setPlace(place, v.world || 760);
    const key = `${v.w}|${v.h}|${[f.x, f.y, f.w, f.h].map(Math.round)}`; if (key === this.key) return; this.key = key;
    const { w, h } = v, cx = (this.cx = Math.round(f.x + f.w / 2)), k = (this.k = clamp(Math.floor(Math.min(f.w / 60, f.h / 47) * 2) / 2, 1.5, 5)), fy = (this.fy = Math.round(f.y + f.h * (f.h > 300 ? 0.8 : 0.84))), by = (this.by = fy - Math.round(9 * k));
    const dw = Math.round(Math.min(f.w * 0.84, 56 * k + 60)), dh = Math.round(Math.min(by - f.y - 18, 44 * k)), D = (this.door = { x: cx - (dw >> 1), y: by - dh, w: dw, h: dh }), s = new Surf(w, h);
    const lamps = (this.lamps = [cx - Math.round(dw * 0.31), cx + Math.round(dw * 0.31)]), ly = (this.ly = Math.max(12, D.y + 12)), arch = (x) => { const u = (x + 0.5 - cx) / (dw / 2); return D.y + Math.round((1 - Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 3.2))) * dh * 0.42); };
    s.paint(0, 0, w, by, (x, y) => {
      const inX = x >= D.x && x < D.x + D.w, top = inX ? arch(x) : 1e9; if (inX && y >= top) return 0;
      const near = inX ? top - y : Math.min(Math.abs(x - D.x), Math.abs(x - D.x - D.w + 1)); if (near <= 5 && (inX || y > D.y + dh * 0.4)) return near === 5 ? INK : near > 3 ? R.steel[3] : near > 1 ? R.steel[2] : INK;
      const rib = x % 12, light = 1 - clamp(Math.hypot((x - cx) / (dw * 0.75), (y - by) / (by * 1.1)) * 0.95), t = 1 + light * 2.2 + (bayer(x, y) - 0.5) * 0.9, seam = y % 58 === 57 ? -1 : 0; return WALL[clamp(Math.round(t) + (rib === 0 ? -1 : rib === 1 ? 1 : 0) + seam, 0, 5)];
    });
    s.paint(0, by, w, h, (x, y) => {
      const d = y - by; if (d < 2) return INK; if (d < 8 && x >= D.x && x < D.x + D.w) return (x + d) % 16 < 8 ? (d < 3 ? R.yellow[4] : R.yellow[3]) : INK; if (d === 8 && x >= D.x && x < D.x + D.w) return INK;
      const u = (x - cx) / (60 + d * 1.5), line = Math.abs(u * 3 - Math.round(u * 3)) < 0.012 + 0.4 / (60 + d), row = [22, 46, 80, 126, 186].includes(d), pool = 1 - Math.hypot((x - cx) / (34 * k), (y - fy) / (9.5 * k)), t = 1.1 + clamp(pool * 2.4, 0, 2.6) + (bayer(x, y) - 0.5) * 0.9 - d * 0.004; return FLOOR[clamp(Math.round(t) - (line || row ? 1 : 0), 0, 5)];
    });
    const put = (type, v0, x, y) => { const q = blockSprite(type, v0, 0, 0).s; s.blit(q, Math.round(x - q.w / 2), Math.round(y - q.h + 1)); return q.h - 2; };
    const pile = (x, ...l) => { let y = by + 7; for (const [t, q] of l) y -= put(t, q, x, y); }; const L = D.x, r = D.x + D.w;
    pile(L - 30, ['crate', 0], ['case', 2], ['case', 4]); pile(L - 58, ['big', 0], ['trunk', 1]); pile(L - 92, ['drum', 0], ['tyre', 0]); pile(r + 26, ['trunk', 3], ['case', 0]); pile(r + 56, ['drum', 0]); pile(r + 84, ['big', 0], ['crate', 0], ['case', 5]); pile(r + 122, ['trunk', 2], ['trunk', 5], ['case', 1]);
    // the turntable
    const p = new Pen(s), rw = 27 * k, rh = 6.4 * k, lip = Math.round(3 + k); this.tt = { rw, rh, lip }; for (let j = lip; j >= 0; j--) { s.paint(cx - rw - 2, fy - rh - 2, cx + rw + 2, fy + rh + lip + 4, (x, y) => { const u = (x + 0.5 - cx) / rw, q = (y + 0.5 - fy - j) / rh, d = u * u + q * q; if (d > 1) return 0; return j ? (j === lip ? INK : R.wood[j > lip * 0.6 ? 0 : 1]) : d > 0.93 ? R.plank[4] : d > 0.86 ? R.plank[0] : Math.abs(((y - fy) / rh) * 3.2 - Math.round(((y - fy) / rh) * 3.2)) < 0.09 ? R.plank[1] : R.plank[2 + (u < -0.1 && q < 0.2 ? 1 : 0)]; }); }
    for (const x of lamps) { s.rect(x, 0, 1, ly - 8, INK); p.poly([[x - 11, ly], [x - 5, ly - 8], [x + 6, ly - 8], [x + 12, ly]], R.teal); s.rect(x - 11, ly, 23, 1, INK); s.rect(x - 4, ly + 1, 9, 2, R.gold[4]); }
    this.bg = s.canvas(); this.cache.clear();
    // light cones, as a dithered wash
    const c = new Surf(w, h); for (const x of lamps) c.paint(0, ly + 3, w, fy + rh, (X, Y) => { const d = Y - ly, half = 9 + d * 0.42, u = Math.abs(X - x) / half; return u < 1 && (1 - u) * 0.75 - d / (h * 1.5) > bayer(X, Y) * 0.9 ? ((WARM & 0xffffff) | (26 << 24)) >>> 0 : 0; }); this.cone = c.canvas();
    this.peekX = L - 58;
  }
  // ---- things that happen --------------------------------------------------------------------------
  bought(part) { const [x, y] = SPOT[part], k = this.k, X = this.cx + x * k, Y = this.fy - 14 * k + y * k, fx = this.v.fx; this.vy = -110; this.wob = 1; this.glee = 1.1; fx.add('collect', X, Y, { screen: true, palette: ['#3d1a05', '#8a3f14', '#d07a16', '#ffb81f', '#ffd23a', '#ffe98a', '#fff6cf', '#ffffff'], rate: 1.2 }); fx.add('spark', X, Y, { screen: true }); }
  evolve(from, to) { this.form = to; if (still()) { this.glee = 2; return Promise.resolve(); } return new Promise((done) => { this.evo = { t: 0, from, to, done, burst: false }; }); }
  update(dt) {
    this.t += dt; this.glee = Math.max(0, this.glee - dt); this.wob = Math.max(0, this.wob - dt * 1.6); this.vy += 620 * dt; this.y += this.vy * dt; if (this.y > 0) { if (this.vy > 60) this.v.shake(0.1); this.y = 0; this.vy = Math.abs(this.vy) > 50 ? -this.vy * 0.3 : 0; }
    if (this.ptr) { const a = Math.atan2(this.ptr.y - this.fy + 18 * this.k, this.ptr.x - this.cx - 5 * this.k), d = Math.min(1, Math.hypot(this.ptr.x - this.cx, this.ptr.y - this.fy + 18 * this.k) / 60); this.look.x += (Math.cos(a) * d - this.look.x) * Math.min(1, dt * 12); this.look.y += (Math.sin(a) * d - this.look.y) * Math.min(1, dt * 12); }
    const E = this.evo; if (E) { E.t += dt; if (E.t > 1.15 && !E.burst) { E.burst = true; this.glee = 3; this.vy = -150; const y = this.fy - 15 * this.k, fx = this.v.fx; this.v.shake(0.55); fx.add('firework', this.cx, y, { screen: true }); fx.add('confetti', this.cx, y - 20, { screen: true }); fx.add('firework', this.cx - 26 * this.k, y - 30, { screen: true, delay: 0.25 }); fx.add('firework', this.cx + 26 * this.k, y - 20, { screen: true, delay: 0.42 }); this.onBurst?.(); } if (E.t > 1.9) { this.evo = null; E.done(); } }
  }
  _sprite(form, st, white) { const key = [form, st.mood, st.blink, st.lookX, st.lookY, white].join(); let e = this.cache.get(key); if (!e) { const s = planeSprite(form, this.k, st); if (white) for (let i = 0; i < s.buf.length; i++) if (s.buf[i]) s.buf[i] = 0xffffffff; if (this.cache.size > 60) this.cache.clear(); this.cache.set(key, (e = spr(s))); } return e; }
  draw() {
    const { v } = this, { g, w, h, sc } = v, D = this.door, E = this.evo; const sh = v.trauma ** 2, ox = Math.round(Math.sin(v.shakeT * 51) * sh * 9), oy = Math.round(Math.sin(v.shakeT * 69) * sh * 7);
    // outside
    g.save(); g.beginPath(); g.rect(D.x, D.y, D.w, D.h + 2); g.clip(); const gy = this.by - 6; g.drawImage(sc.skyC, D.x + (D.w >> 1) - (w >> 1), gy - v.gy); for (const c of sc.Cl) { const m = D.w + c.s.w + 60; g.drawImage(c.c, Math.round(D.x - c.s.w + ((c.x + this.t * c.v) % m)), Math.round(D.y + c.y * D.h * 0.7)); } for (const l of sc.L) g.drawImage(l.c, Math.round(D.x - 60 - l.par * 60), Math.round(gy - l.up)); g.drawImage(sc.G, D.x - 460, gy - sc.ground.top); g.restore();
    g.drawImage(this.bg, ox, oy);
    this._gremlin(g); const j = E && E.t < 1.15 ? Math.round(Math.sin(this.t * 70) * (E.t * 2.4)) : Math.round(Math.sin(this.t * 46) * this.wob * 2), blink = (this.t * 0.55) % 1 > 0.955, q = (x) => Math.round(x * 2) / 2;
    const air = clamp(-this.y / (8 * this.k)); g.fillStyle = 'rgba(29,20,51,.4)'; const sw = Math.round(this.k * (18 - air * 5)); g.fillRect(this.cx - sw + ox, this.fy - 1 + oy, sw * 2, Math.max(2, Math.round(this.k))); g.fillRect(this.cx - Math.round(sw * 0.8) + ox, this.fy - 2 + oy, Math.round(sw * 1.6), Math.round(this.k) + 2);
    let form = E ? (E.t < 1.15 ? E.from : E.to) : this.form, white = false; if (E && E.t < 1.15) { const beat = E.t < 0.45 ? 0 : Math.floor((E.t - 0.45) * (8 + (E.t - 0.45) * 22)); white = E.t > 0.45; form = beat % 2 ? E.to : E.from; } else if (E && E.t < 1.22) white = true;
    const mood = E && E.t < 1.15 ? 'strain' : this.glee > 0 ? 'glee' : 'cross', e = this._sprite(form, { mood, blink, lookX: q(this.look.x), lookY: q(this.look.y) }, white), breathe = still() ? 0 : Math.round(Math.sin(this.t * 2.1) * 0.6);
    g.drawImage(e.c, Math.round(this.cx - e.w / 2) + j + ox, Math.round(this.fy - e.h + 5.4 * this.k + this.y + breathe) + oy); this.box = true;
    g.globalCompositeOperation = 'lighter'; g.drawImage(this.cone, ox, oy); g.globalCompositeOperation = 'source-over';
    if (E && E.t < 1.15 && E.t > 0.2) { g.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) { const a = hash(i, 3) * 6.28, u = 1 - ((this.t * 1.8 + hash(i, 4)) % 1), rr = u * 34 * this.k; g.fillRect(Math.round(this.cx + Math.cos(a) * rr), Math.round(this.fy - 14 * this.k + Math.sin(a) * rr * 0.7), 2, 2); } }
  }
  _gremlin(g) { // someone has been hiding behind the crates this whole time
    const c = (this.t + 5) % 9, up = c > 6.6 && c < 8.8 ? Math.min(1, (c - 6.6) * 5, (8.8 - c) * 6) : 0; if (up <= 0 || this.glee > 0 || this.peekX < 10) return; if (!this.gr) this.gr = [false, true].map((blink) => spr(gremlinSprite('s', { mood: 'idle', blink, lookX: 0.9, lookY: 0.4, hat: 'prairie', wig: 0, squash: 0 }))); const e = this.gr[c % 0.9 > 0.8 ? 1 : 0], top = this.by + 7 - 30 - 16; g.save(); g.beginPath(); g.rect(this.peekX - 20, 0, 40, top); g.clip(); g.drawImage(e.c, this.peekX - (e.w >> 1), Math.round(top + 2 - up * (e.h - 7))); g.restore();
  }
}
