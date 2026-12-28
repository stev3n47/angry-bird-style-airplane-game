// The travel desk: a raised, painted world with the route pinned across it and your plane parked on it.
import { Surf, Pen, hex, clamp, lerp, hash, noise1, fbm2, mix, TAU, bayer } from './raster.js';
import { INK, R } from './palette.js';
import { planeSprite } from './plane.js';
import { LAND } from '../data/land.js';
import { PLACES } from '../sim/levels.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const spr = (s) => ({ c: s.canvas(), w: s.w, h: s.h });
const SEA = ['#1f3f9a', '#2551b0', '#2c66c4', '#3a80d4', '#5fa6e6', '#9fd4f2', '#e8faff'].map(hex);
const CLIFF = ['#8a5a4a', '#6a4450', '#3c2c58'].map(hex);
const BIO = {
  meadow: ['#2f7d4a', '#58a94e', '#8cca58', '#bfe272'].map(hex), wood: ['#1f6650', '#3b8f56', '#68b35a', '#98cf66'].map(hex), jungle: ['#176052', '#2b8a52', '#4fae52', '#86ce5c'].map(hex),
  sand: ['#c07a44', '#e6b168', '#f7d58c', '#ffecb4'].map(hex), ice: ['#8fb4de', '#c4dff3', '#eaf7fd', '#ffffff'].map(hex), steppe: ['#8a9a4a', '#b8bd5c', '#dcd57a', '#f3eb9e'].map(hex),
};
let mask = null;
function land() { // unpack once: 1 byte per cell
  if (mask) return mask; mask = new Uint8Array(LAND.w * LAND.h);
  LAND.rows.forEach((r, y) => { let x = 0, v = 0; for (const n of r.split(' ')) { const k = parseInt(n, 36); if (v) mask.fill(1, y * LAND.w + x, y * LAND.w + x + k); x += k; v ^= 1; } }); return mask;
}
const inBox = (lat, lon, a, b, c, d) => { const e = Math.min(lat - a, b - lat, (lon - c) * 0.7, (d - lon) * 0.7) + (noise1(lon * 0.16 + lat * 0.05, a) - 0.5) * 11 + (noise1(lat * 0.21 - lon * 0.06, c) - 0.5) * 9; return clamp(e / 11 + 0.5); };
function biome(lat, lon, n) {
  const ice = Math.max(clamp((lat - 67) / 5 + 0.5), inBox(lat, lon, 59, 84, -58, -18)); if (ice > 0.35 + n * 0.4) return 'ice';
  const sand = Math.max(inBox(lat, lon, 15, 34, -20, 58), inBox(lat, lon, 20, 32, 44, 74), inBox(lat, lon, 37, 47, 74, 114), inBox(lat, lon, -31, -18, 117, 143), inBox(lat, lon, 26, 40, -119, -103) * 0.9, inBox(lat, lon, -28, -17, 14, 24)); if (sand > 0.3 + n * 0.45) return 'sand';
  if (sand > 0.12 + n * 0.3 || inBox(lat, lon, 44, 53, 34, 84) > 0.4 + n * 0.3 || inBox(lat, lon, 33, 50, -108, -96) > 0.45 + n * 0.3) return 'steppe';
  if (Math.abs(lat + 2) < 11 + n * 5) return 'jungle'; if (lat > 51 + n * 8) return 'wood'; return n > 0.56 ? 'wood' : 'meadow';
}
const PEAKS = [[-116, 52], [-113, 48], [-110, 44], [-107, 39.5], [-106, 36], [-119, 56], [-125, 60], [-77, -8], [-73, -14], [-69, -20], [-70, -28], [-70.5, -35], [-72, -43], [-75, 1], [8, 46], [12, 47], [43, 42.4], [70, 37], [76, 34], [82, 30], [88, 28.6], [94, 29], [60, 57], [60, 62], [100, 33], [92, 47], [98, 50], [37, -3], [38, 9], [138, 36.4], [147, -36], [170, -44], [103, 56], [128, 62], [140, 66]];
function peak(k, snow) { const s = new Surf(20, 14), p = new Pen(s), h = 7 + k * 4; p.poly([[2, 13], [9, 13 - h], [17, 13]], ['#4d4a78', '#736f9c', '#9c98bc', '#c6c4d8', '#eceaf2'].map(hex)); p.poly([[9, 13 - h], [12, 13 - h * 0.55], [9.6, 13 - h * 0.62], [7.6, 13 - h * 0.5], [6, 13 - h * 0.6]], snow ? R.white[4] : R.white[2]); s.outline(hex('#3d3868')); return s; }
function tree(kind) { const s = new Surf(9, 11), p = new Pen(s), g = kind === 1 ? ['#144b46', '#1f6650', '#3b8f56', '#68b35a', '#98cf66'].map(hex) : ['#1f6a4a', '#358c4c', '#5fb350', '#97d05c', '#d0ea80'].map(hex); s.rect(4, 8, 1, 2, R.wood[0]); if (kind === 1) p.poly([[1, 8.6], [4.5, 1], [8, 8.6]], g); else p.oval(4.5, 5, 3.2, 3.4, g); s.outline(hex('#174a4a')); return s; }

// ---- landmarks, one per stop ------------------------------------------------------------------------
const ICON = {
  prairie(p, s) { p.poly([[7, 29], [7, 17], [16, 10], [25, 17], [25, 29]], R.tomato); p.poly([[4, 18], [16, 8], [28, 18], [26, 20], [16, 12], [6, 20]], R.navy); p.poly([[12, 29], [12, 21], [20, 21], [20, 29]], R.white[3]); p.line(12.5, 21.5, 19.5, 28.5, R.tomato[2]); p.line(19.5, 21.5, 12.5, 28.5, R.tomato[2]); p.poly([[27, 29], [27, 13], [31, 13], [31, 29]], R.steel); p.oval(29, 12.5, 2.6, 2.6, R.tomato); },
  paris(p, s) { const C = ['#5a3348', '#8a4a50', '#b8705c', '#dc9c78', '#f6cca0'].map(hex); p.poly([[8, 29], [14, 16], [18, 16], [24, 29], [20, 29], [16, 23], [12, 29]], C); p.poly([[13.4, 17], [15, 5], [17, 5], [18.6, 17]], C); p.poly([[11.5, 18], [20.5, 18], [20.5, 19.6], [11.5, 19.6]], C[4]); p.poly([[14, 10.5], [18, 10.5], [18, 11.8], [14, 11.8]], C[4]); p.poly([[15.4, 2], [16.6, 2], [16.6, 5], [15.4, 5]], C[1]); p.poly([[16.6, 2], [21, 3.2], [16.6, 4.6]], R.blue[2]); },
  cairo(p, s) { p.poly([[1, 29], [13, 9], [25, 29]], R.sand); p.poly([[13, 9], [25, 29], [16, 29]], R.sand[1]); p.poly([[18, 29], [25, 17], [32, 29]], R.sand); p.poly([[25, 17], [32, 29], [27, 29]], R.sand[1]); for (const y of [15, 20, 25]) p.line(13 - (y - 9) * 0.55, y, 13 + (y - 9) * 0.2, y, R.sand[1]); p.poly([[11.4, 11.6], [13, 9], [14.6, 11.6]], R.gold[4]); },
  kyoto(p, s) { const roof = (y, w) => p.poly([[16 - w, y + 3], [16 - w * 0.5, y], [16 + w * 0.5, y], [16 + w, y + 3], [16 + w * 0.8, y + 4], [16 - w * 0.8, y + 4]], R.navy); for (const [y, w] of [[23, 9], [16, 7.6], [9, 6]]) p.poly([[16 - w * 0.56, y + 2], [16 + w * 0.56, y + 2], [16 + w * 0.56, y + 7], [16 - w * 0.56, y + 7]], R.tomato); roof(21, 13); roof(14, 11); roof(7, 9); p.line(16, 7, 16, 2, R.gold[3]); p.oval(27, 25, 4.6, 4, R.plum); p.poly([[26.5, 28], [27.8, 28], [27.8, 30], [26.5, 30]], R.wood[1]); },
  reykjavik(p, s) { p.poly([[2, 29], [12, 13], [15, 15], [18, 13], [29, 29]], ['#2a2850', '#45437a', '#6a689c', '#9490b8', '#c4c0d8'].map(hex)); p.poly([[8, 19.4], [12, 13], [15, 15], [18, 13], [22, 19], [19, 18.4], [16.4, 21], [13, 18.4], [10.4, 21]], R.white[4]); for (const [x, y, r] of [[15, 10, 2.6], [17.4, 6.4, 3.2], [14.6, 3.6, 2.6]]) p.oval(x, y, r, r, R.ice); },
  storm(p, s) { const C = ['#1c1740', '#3a3470', '#57529a', '#8380be', '#c0bee6'].map(hex); p.poly([[14, 18], [20, 18], [17, 22], [20, 22], [13, 30], [15, 24], [12, 24]], R.gold[3]); for (const [x, y, r] of [[8, 14, 5.6], [24, 14, 5.6], [16, 10, 7.6], [16, 15, 6]]) p.oval(x, y, r, r * 0.86, C); for (const k of [-1, 1]) { p.oval(16 + k * 3.4, 12.5, 2.4, 2.4, INK); p.oval(16 + k * 3.4, 12.5, 1.7, 1.7, R.white[4]); p.oval(16 + k * 3, 13, 0.8, 0.8, INK); } },
};
export function iconSurf(id, k = 1) { const s = new Surf(Math.ceil(34 * k), Math.ceil(33 * k)), p = new Pen(s); p.place(0, 0, 0, k); ICON[id](p, s); s.outline(INK); return s; }

export class MapView {
  constructor(view) { this.v = view; this.t = 0; this.cam = { x: 0, y: 0 }; this.trail = []; this.trip = null; this.free = null; this.bind(); }
  size() { const { w, h, tall } = this.v; return `${w}|${h}|${tall}`; }
  prepare() {
    if (this.key === this.size()) return; this.key = this.size(); const { w, h, tall } = this.v, Z = (this.Z = Math.max(tall ? 1.45 : 1, (w + 8) / LAND.w)), pad = tall ? 190 : 44;
    const W = Math.round(LAND.w * Z), H = Math.max(Math.round(LAND.h * Z) + pad + 40, h + 40); this.W = W; this.H = H; this.pad = pad; const M = land();
    const at = (x, y) => { const u = x / Z - 0.5, v = y / Z - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p, q) => (q < 0 || q >= LAND.h ? 0 : M[q * LAND.w + (((p % LAND.w) + LAND.w) % LAND.w)]); return Z === 1 ? g(Math.round(u), Math.round(v)) : (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b > 0.5 ? 1 : 0; };
    const solid = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) solid[y * W + x] = at(x + 0.5, y - pad + 0.5);
    // distance to shore, capped, by a cheap two-pass sweep
    const D = new Uint8Array(W * H).fill(40); for (let i = 0; i < D.length; i++) if (solid[i]) D[i] = 0;
    for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; D[i] = Math.min(D[i], D[i - 1] + 1, D[i - W] + 1, D[i - W - 1] + 1, D[i - W + 1] + 1); }
    for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; D[i] = Math.min(D[i], D[i + 1] + 1, D[i + W] + 1, D[i + W + 1] + 1, D[i + W - 1] + 1); }
    const s = new Surf(W, H), lat = (y) => LAND.north - ((y - pad) / Z / LAND.h) * (LAND.north - LAND.south), lon = (x) => (x / Z / LAND.w) * 360 - 180, CL = 4;
    for (let y = 0; y < H; y++) { const la = lat(y), row = y * W; for (let x = 0; x < W; x++) {
      const i = row + x; let c;
      if (solid[i]) {
        const lo = lon(x), n = fbm2(x * 0.09, y * 0.09, 3), b = BIO[biome(la, lo, noise1(x * 0.07 + y * 0.05, 5) * 0.5 + n * 0.5)], N = y > 0 && solid[i - W], E = x > 0 && solid[i - 1], S = y < H - 1 && solid[i + W];
        const t = 0.32 + n * 0.75 + (bayer(x, y) - 0.5) * 0.36; c = b[clamp(Math.round(t * 2), 0, 2)]; if (!N || !E) c = b[3]; else if (!S) c = b[0];
      } else {
        let up = 0; for (let k = 1; k <= CL; k++) if (y - k >= 0 && solid[i - k * W]) { up = k; break; }
        if (up) c = up === 1 ? CLIFF[0] : up === CL ? CLIFF[2] : CLIFF[(x * 7 + y * 3) % 11 < 2 ? 0 : 1];
        else { const d = D[i] + noise1(x * 0.11 + y * 0.07, 9) * 3 - 1.4, q = d < 3 ? 5 : d < 6 ? 4 : 3 - clamp((d - 6) / 26 + (bayer(x, y) - 0.5) * 0.34) * 2.6; c = SEA[clamp(Math.round(q), 0, 5)]; if (D[i] === 1 || (up === 0 && y > CL && solid[i - (CL + 1) * W])) c = SEA[6]; const gx = Math.abs(((lo360(x, Z)) % 30) - 0) < 0.26, gy = Math.abs((la + 90) % 30) < 0.24; if ((gx || gy) && d > 8 && (x + y) % 4 < 2) c = mix(c, SEA[4], 0.5); }
      }
      s.buf[i] = c;
    } }
    const P = (lo, la) => [((lo + 180) / 360) * W, ((LAND.north - la) / (LAND.north - LAND.south)) * LAND.h * Z + pad], put = (q, x, y) => s.blit(q, Math.round(x - q.w / 2), Math.round(y - q.h + 2));
    const deco = []; for (const [lo, la] of PEAKS) { const [x, y] = P(lo, la); for (let k = 0; k < 2; k++) deco.push([y + k * 3, x + (k ? 7 : -3), peak(hash(lo, k) * 0.8 + 0.2, Math.abs(la) > 34 || k === 0)]); }
    const T = [tree(0), tree(1)], near = (x, y) => PLACES.some((p) => { const [a, b] = P(p.lon, p.lat); return Math.abs(a - x) < 21 && y > b - 30 && y < b + 14; });
    for (let y = 8; y < H - 8; y += 6) for (let x = 6; x < W - 6; x += 7) { const X = Math.round(x + (hash(x, y, 1) - 0.5) * 6), Y = Math.round(y + (hash(x, y, 2) - 0.5) * 5), i = Y * W + X; if (!solid[i] || !solid[i - 4] || !solid[i + 4] || !solid[Math.max(0, i - 3 * W)]) continue; const la = lat(Y), lo = lon(X), b = biome(la, lo, noise1(X * 0.07 + Y * 0.05, 5) * 0.5 + fbm2(X * 0.09, Y * 0.09, 3) * 0.5), f = { wood: 0.55, jungle: 0.6, meadow: 0.12 }[b] || 0; if (hash(x, y, 3) < f * (0.4 + fbm2(X * 0.04, Y * 0.04, 8))) deco.push([Y, X, T[b === 'wood' ? 1 : 0]]); }
    deco.filter(([y, x]) => !near(x, y)).sort((a, b) => a[0] - b[0]).forEach(([y, x, q]) => put(q, x, y));
    this._rose(s, P(-36, -36)); this.art = s.canvas();
    this.spots = Object.fromEntries(PLACES.map((p) => { const [x, y] = P(p.lon, p.lat); return [p.id, { x: Math.round(x), y: Math.round(y) }]; }));
    this.icons = Object.fromEntries(PLACES.map((p) => { const a = iconSurf(p.id), b = iconSurf(p.id); for (let i = 0; i < b.buf.length; i++) { const c = b.buf[i]; if (!c) continue; const l = ((c & 255) * 0.35 + ((c >> 8) & 255) * 0.45 + ((c >> 16) & 255) * 0.2) / 255; b.buf[i] = mix(hex('#233a80'), hex('#8fb6e4'), l); } return [p.id, { on: spr(a), off: spr(b) }]; }));
    this.waves = Array.from({ length: 90 }, (_, i) => ({ x: hash(i, 1) * W, y: hash(i, 2) * H, p: hash(i, 3) * 6 })).filter((q) => D[Math.floor(q.y) * W + Math.floor(q.x)] > 9);
    this.sky = Array.from({ length: 5 }, (_, i) => ({ x: hash(i, 7) * W, y: pad + hash(i, 8) * (H - pad) * 0.8, v: 3 + hash(i, 9) * 4, s: this._cloud(i) }));
  }
  _rose(s, [x, y]) { const p = new Pen(s), L = SEA[5], D = SEA[1]; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - TAU / 4, r = i % 2 ? 9 : 17, c = Math.cos(a), q = Math.sin(a), w = 3.2; p.poly([[x, y], [x + c * r, y + q * r], [x - q * w + c * 3, y + c * w + q * 3]], L); p.poly([[x, y], [x + c * r, y + q * r], [x + q * w + c * 3, y - c * w + q * 3]], D); } p.oval(x, y, 2.4, 2.4, SEA[6]); }
  _cloud(i) { const s = new Surf(56, 26), p = new Pen(s), sh = new Surf(56, 26), n = 4 + (i % 3); for (let k = 0; k < n; k++) { const x = 10 + (k / (n - 1)) * 36, r = 6 + hash(i, k) * 5 * (1 - Math.abs(k / (n - 1) - 0.5)); p.oval(x, 17 - r * 0.4, r, r * 0.8, R.white); } for (let j = 0; j < s.buf.length; j++) if (s.buf[j]) sh.buf[j] = (hex('#1d2f7a') & 0xffffff) | (70 << 24); return { a: spr(s), b: spr(sh) }; }
  // ---- where things are ----------------------------------------------------------------------------
  /** A place in css pixels on screen, for the button that sits on it. */
  pin(id) { const p = this.spots[id], k = this.v.px; return { x: (p.x - this.cam.x) * k, y: (p.y - this.cam.y) * k }; }
  _want(q) { const { w, h } = this.v, f = this.room || { x: 0, y: 0, w, h }; return { x: clamp(q.x - f.x - f.w / 2, 0, this.W - w), y: clamp(q.y - f.y - f.h * 0.5, 0, Math.max(0, this.H - h)) }; }
  look(id, jump) { this.at = id; this.free = null; if (jump) { const t = this._want(this.spots[id]); this.cam.x = t.x; this.cam.y = t.y; } }
  arc(a, b) { const A = this.spots[a], B = this.spots[b], d = Math.hypot(B.x - A.x, B.y - A.y), up = Math.min(70 * this.Z, d * 0.26); return (t) => ({ x: lerp(A.x, B.x, t), y: lerp(A.y, B.y, t) - up * 4 * t * (1 - t) - 8 }); }
  /** Fly there. Resolves on landing. */
  fly(a, b) { const f = this.arc(a, b), A = this.spots[a], B = this.spots[b], d = Math.hypot(B.x - A.x, B.y - A.y), dur = still() ? 0.01 : clamp(0.75 + d / 420, 0.85, 1.6); this.at = b; this.free = null; this.trail = []; return new Promise((done) => { this.trip = { f, t: 0, dur, done, x0: A.x, dir: B.x >= A.x ? 1 : -1 }; }); }
  update(dt) {
    this.t += dt; if (this.trip) { const T = this.trip; T.t += dt; if (T.t >= T.dur) { this.trip = null; this.trail = []; T.done(); } }
    const T = this.trip, e = T ? ease(T.t / T.dur) : 0, q = T ? T.f(e) : this.spots[this.at], w = this.free || this._want(q), k = 1 - Math.exp(-(T ? 7 : 6) * dt); this.cam.x += (w.x - this.cam.x) * k; this.cam.y += (w.y - this.cam.y) * k;
    for (const c of this.sky) { c.x += c.v * dt; if (c.x > this.W + 60) c.x = -60; }
  }
  draw(open, form, home) {
    const { g, w, h } = this.v, cx = Math.round(this.cam.x), cy = Math.round(this.cam.y); g.drawImage(this.art, -cx, -cy);
    g.fillStyle = '#9fd4f2'; for (const q of this.waves) { const f = Math.floor(this.t * 1.6 + q.p) % 4; if (f === 3) continue; const x = Math.round(q.x - cx), y = Math.round(q.y - cy); g.fillRect(x + f, y, 3, 1); g.fillRect(x + f - 1, y + 1, 1, 1); g.fillRect(x + f + 3, y + 1, 1, 1); }
    for (const c of this.sky) g.drawImage(c.s.b.c, Math.round(c.x - cx) + 9, Math.round(c.y - cy) + 24);
    // the route: flown legs in white dashes, the rest only pencilled in
    for (let i = 0; i + 1 < PLACES.length; i++) { const a = PLACES[i].id, b = PLACES[i + 1].id, f = this.arc(a, b), on = open(b), n = Math.round(Math.hypot(this.spots[b].x - this.spots[a].x, this.spots[b].y - this.spots[a].y) / 2.2); for (let k = 3; k < n - 2; k++) { if (on ? k % 4 > 1 : k % 4) continue; const q = f(k / n), x = Math.round(q.x - cx), y = Math.round(q.y - cy + 8); if (on) { g.fillStyle = '#1d1433'; g.fillRect(x - 1, y - 1, 4, 4); } } for (let k = 3; k < n - 2; k++) { if (on ? k % 4 > 1 : k % 4) continue; const q = f(k / n), x = Math.round(q.x - cx), y = Math.round(q.y - cy + 8); g.fillStyle = on ? '#ffffff' : '#bfe0f6'; g.fillRect(x, y, on ? 2 : 1, on ? 2 : 1); } }
    for (const p of [...PLACES].sort((a, b) => this.spots[a.id].y - this.spots[b.id].y)) { const s = this.spots[p.id], on = open(p.id), e = this.icons[p.id][on ? 'on' : 'off']; g.fillStyle = 'rgba(29,20,51,.35)'; g.fillRect(Math.round(s.x - cx) - 12, Math.round(s.y - cy) - 1, 24, 3); g.fillRect(Math.round(s.x - cx) - 9, Math.round(s.y - cy) + 2, 18, 1); g.drawImage(e.c, Math.round(s.x - cx) - (e.w >> 1), Math.round(s.y - cy) - e.h + 3); }
    if (!this.trip && home) { const q = this.spots[home], key = `${form}|parked|${(this.t * 0.6) % 1 > 0.95}`, e = (this.pl ??= new Map()).get(key) || (this.pl.set(key, spr(planeSprite(form, 1, { mood: 'cross', blink: key.endsWith('true'), lookX: 0.4 }))), this.pl.get(key)); g.drawImage(e.c, Math.round(q.x - cx) - 46, Math.round(q.y - cy) - 26 + (still() ? 0 : Math.round(Math.sin(this.t * 2.4)))); }
    this._boat(cx, cy);
    if (this.trip) { const T = this.trip, k = ease(T.t / T.dur), q = T.f(k), r = T.f(Math.min(1, k + 0.02)), l = T.f(Math.max(0, k - 0.02)), a = Math.atan2(r.y - l.y, r.x - l.x), rise = Math.sin(k * Math.PI) * 10, n = this.trail; if (!n.length || Math.hypot(n[n.length - 1].x - q.x, n[n.length - 1].y - q.y) > 6) n.push({ x: q.x, y: q.y - rise }); g.fillStyle = '#ffffff'; n.forEach((m, i) => { const s = i % 2 ? 2 : 3; g.fillRect(Math.round(m.x - cx), Math.round(m.y - cy), s, s); });
      const A = Math.round((T.dir > 0 ? a : Math.PI - a) / (TAU / 24)) * (TAU / 24), key = `${form}|${A}`, e = (this.pl ??= new Map()).get(key) || (this.pl.set(key, spr(planeSprite(form, 1, { mood: 'glee', spin: 1, prop: 0.3, lookX: 0.8, lookY: 0 }, A))), this.pl.get(key)), x = Math.round(q.x - cx), y = Math.round(q.y - cy - rise); g.fillStyle = 'rgba(29,20,51,.3)'; g.fillRect(x - 12, y + Math.round(16 + rise * 1.4), 24, 3);
      g.save(); g.translate(x, y); if (T.dir < 0) g.scale(-1, 1); g.drawImage(e.c, -(e.w >> 1), -(e.h >> 1)); g.restore(); }
    for (const c of this.sky) g.drawImage(c.s.a.c, Math.round(c.x - cx), Math.round(c.y - cy));
  }
  _boat(cx, cy) { const { g } = this.v; if (!this.boat) { const s = new Surf(18, 15), p = new Pen(s); p.poly([[2, 9], [16, 9], [13, 13], [4, 13]], R.wood); p.poly([[8.5, 1], [8.5, 8], [14, 8]], R.white); p.poly([[7.5, 2.5], [7.5, 8], [3.5, 8]], R.tomato); s.outline(INK); this.boat = spr(s); } const u = (this.t * 0.01) % 1, x = this.W * (0.33 + u * 0.1), y = this.pad + LAND.h * this.Z * (0.44 + Math.sin(u * 9) * 0.02), b = Math.round(Math.sin(this.t * 2)); g.drawImage(this.boat.c, Math.round(x - cx), Math.round(y - cy) + b); g.fillStyle = '#e8faff'; g.fillRect(Math.round(x - cx) - 5, Math.round(y - cy) + 14, 9, 1); }
  bind() { // drag the map about; it follows the finger exactly and resists at the edges
    const c = this.v.canvas; let d = null; c.addEventListener('pointerdown', (e) => { if (!this.live || this.trip || d || e.button) return; d = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y }; try { c.setPointerCapture(e.pointerId); } catch { /* fine */ } });
    c.addEventListener('pointermove', (e) => { if (!d || d.id !== e.pointerId) return; const k = this.v.px, soft = (v, hi) => (v < 0 ? v * 0.3 : v > hi ? hi + (v - hi) * 0.3 : v), x = soft(d.cx - (e.clientX - d.x) / k, this.W - this.v.w), y = soft(d.cy - (e.clientY - d.y) / k, Math.max(0, this.H - this.v.h)); this.cam.x = clamp(x, 0, this.W - this.v.w); this.cam.y = clamp(y, 0, Math.max(0, this.H - this.v.h)); this.free = { ...this.cam }; });
    const up = (e) => { if (d?.id === e.pointerId) d = null; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  }
}
const lo360 = (x, Z) => (x / Z / LAND.w) * 360;
const ease = (t) => { t = clamp(t); return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; };
