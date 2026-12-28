// Fort pieces. Each type paints its own face in local pixels; turned copies are sampled from that face and
// get their ink line redrawn at the new angle, so a tumbling plank is as crisp as a resting one.
import { Surf, hex, hash, mix, clamp } from './raster.js';
import { INK, R } from './palette.js';

// w, h in px; m: material (physics + sound); hp; look: which painter
export const TYPES = {
  crate:  { w: 16, h: 16, m: 'wood' },  big:    { w: 24, h: 24, m: 'wood', look: 'crate' },
  post:   { w: 8,  h: 32, m: 'wood' },  short:  { w: 8,  h: 16, m: 'wood', look: 'post' },
  plank:  { w: 48, h: 8,  m: 'wood' },  beam:   { w: 32, h: 8,  m: 'wood', look: 'plank' },
  gcube:  { w: 16, h: 16, m: 'glass', look: 'glass' }, gpost: { w: 8, h: 32, m: 'glass', look: 'glass' }, gplank: { w: 48, h: 8, m: 'glass', look: 'glass' },
  icube:  { w: 16, h: 16, m: 'ice', look: 'ice' }, ipost: { w: 8, h: 32, m: 'ice', look: 'ice' }, iplank: { w: 48, h: 8, m: 'ice', look: 'ice' }, ibig: { w: 24, h: 24, m: 'ice', look: 'ice' },
  scube:  { w: 16, h: 16, m: 'stone', look: 'stone' }, spost: { w: 10, h: 32, m: 'stone', look: 'stone' }, slab: { w: 48, h: 10, m: 'stone', look: 'stone' }, sbig: { w: 24, h: 24, m: 'stone', look: 'stone' },
  case:   { w: 22, h: 14, m: 'case' },  trunk:  { w: 30, h: 18, m: 'case', look: 'case' },
  tnt:    { w: 16, h: 16, m: 'tnt' },
  drum:   { w: 14, h: 20, m: 'metal' },
  tyre:   { w: 18, h: 18, m: 'rubber', round: true },
};
export const MATERIAL = {
  wood:   { dens: 0.55, fric: 0.65, rest: 0.05, hp: 9,   ramp: R.plank },
  glass:  { dens: 0.6,  fric: 0.45, rest: 0.02, hp: 3.2, ramp: R.glass },
  ice:    { dens: 0.7,  fric: 0.12, rest: 0.02, hp: 5,   ramp: R.ice },
  stone:  { dens: 1.6,  fric: 0.8,  rest: 0.02, hp: 30,  ramp: R.stone },
  case:   { dens: 0.35, fric: 0.6,  rest: 0.12, hp: 5,   ramp: R.wood },
  tnt:    { dens: 0.6,  fric: 0.6,  rest: 0.05, hp: 4,   ramp: R.tomato },
  metal:  { dens: 0.9,  fric: 0.5,  rest: 0.1,  hp: 40,  ramp: R.steel },
  rubber: { dens: 0.4,  fric: 0.9,  rest: 0.72, hp: 60,  ramp: R.rubber },
};
const CASES = [R.tomato, R.teal, R.violet, R.gold, R.blue, R.wood];

function frame(s, r, w, h, d = 1) { // lit top and left, shaded bottom and right
  s.rect(0, 0, w, d, r[4]); s.rect(0, 0, d, h, r[3]); s.rect(0, h - d, w, d, r[1]); s.rect(w - d, 0, d, h, r[1]); s.px(0, h - 1, r[2]); s.px(w - 1, 0, r[3]);
}
const PAINT = {
  crate(s, w, h, v) {
    const r = R.plank, b = w > 20 ? 4 : 3;
    s.paint(0, 0, w, h, (x, y) => r[(y - b) % 5 === 4 ? 0 : hash(x >> 2, y, v) > 0.8 ? 1 : 2]);
    for (let i = 0; i < w; i++) { for (let k = -1; k <= 1; k++) s.px(i + k, h - 1 - i, k === -1 ? r[4] : k === 1 ? r[1] : r[3]); }
    s.rect(0, 0, w, b, r[3]); s.rect(0, h - b, w, b, r[2]); s.rect(0, 0, b, h, r[3]); s.rect(w - b, 0, b, h, r[2]);
    s.rect(b, b, w - 2 * b, 1, r[0]); s.rect(b, b, 1, h - 2 * b, r[0]);
    frame(s, r, w, h);
    for (const [x, y] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) s.px(x, y, r[0]);
  },
  plank(s, w, h, v) {
    const r = R.plank;
    s.paint(0, 0, w, h, (x, y) => (y === 3 && hash(x >> 3, 1, v) > 0.3) || (y === 5 && hash(x >> 2, 2, v) > 0.6) ? r[1] : r[y < 3 ? 3 : 2]);
    frame(s, r, w, h);
    for (const x of [2, w - 3]) { s.px(x, 2, r[0]); s.px(x, h - 3, r[0]); }
    s.rect((w * 0.3 + v * 7) | 0, 1, 1, h - 2, r[1]);
  },
  post(s, w, h, v) {
    const r = R.plank;
    s.paint(0, 0, w, h, (x, y) => (x === 3 && hash(1, y >> 3, v) > 0.3) || (x === 5 && hash(2, y >> 2, v) > 0.6) ? r[1] : r[x < 3 ? 3 : 2]);
    frame(s, r, w, h);
    s.rect(1, 3, w - 2, 1, r[1]); s.rect(1, h - 4, w - 2, 1, r[1]); s.px(w >> 1, 1, r[0]); s.px(w >> 1, h - 2, r[0]);
  },
  glass(s, w, h, v) {
    const r = R.glass;
    s.paint(0, 0, w, h, (x, y) => { const d = (x + y + v * 5) % 22; return d < 3 || d === 5 ? r[4] : d < 10 ? r[3] : r[2]; });
    frame(s, [r[0], r[1], r[2], r[4], r[4]], w, h);
  },
  ice(s, w, h, v) {
    const r = R.ice;
    s.paint(0, 0, w, h, (x, y) => { const d = (x * 2 + y * 3 + v * 9) % 31, n = hash(x >> 2, y >> 2, v); return d < 3 ? r[4] : n > 0.78 ? r[3] : y > h * 0.6 ? r[1] : r[2]; });
    s.rect(0, 0, w, 2, r[4]); for (let x = 0; x < w; x++) if (hash(x >> 1, 3, v) > 0.5) s.px(x, 2, r[4]);  // snow cap
    s.rect(0, h - 1, w, 1, r[0]); s.rect(w - 1, 2, 1, h - 2, r[1]); s.rect(0, 2, 1, h - 2, r[3]);
  },
  stone(s, w, h, v) {
    const r = R.stone;
    s.paint(0, 0, w, h, (x, y) => { const n = hash(x >> 1, y >> 1, v + 3); return n > 0.9 ? r[3] : n < 0.12 ? r[1] : r[2]; });
    frame(s, r, w, h); s.rect(1, 1, w - 2, 1, r[3]);
    if (w > 20) { s.rect(w >> 1, 1, 1, h - 2, r[1]); if (h > 20) s.rect(1, h >> 1, w - 2, 1, r[1]); } else if (h > 20) s.rect(1, h >> 1, w - 2, 1, r[1]);
  },
  case(s, w, h, v) {
    const r = CASES[v % CASES.length], t = 3;
    s.rect(0, t, w, h - t, r[2]); s.rect(0, t, w, 2, r[3]); s.rect(0, t, w, 1, r[4]); s.rect(0, h - 2, w, 2, r[1]); s.rect(0, h - 1, w, 1, r[0]);
    s.rect((w >> 1) - 3, 0, 6, 1, R.wood[1]); s.rect((w >> 1) - 3, 1, 1, 2, R.wood[1]); s.rect((w >> 1) + 2, 1, 1, 2, R.wood[1]);
    for (const x of [4, w - 6]) { s.rect(x, t, 2, h - t, R.wood[1]); s.rect(x, t, 1, h - t, R.wood[2]); s.px(x, t + 4, R.gold[3]); s.px(x + 1, t + 4, R.gold[2]); }
    s.rect((w >> 1) - 2, t + 4, 4, 3, R.cream[3]); s.px((w >> 1) - 1, t + 5, r[1]); s.px(w >> 1, t + 5, r[1]);    // a travel sticker
    s.px(0, t, 0); s.px(w - 1, t, 0); s.px(0, h - 1, 0); s.px(w - 1, h - 1, 0);
  },
  tnt(s, w, h) {
    const r = R.tomato;
    s.paint(0, 0, w, h, (x) => r[x % 4 === 3 ? 1 : x % 4 === 0 ? 3 : 2]); frame(s, r, w, h);
    s.rect(0, 5, w, 7, R.cream[3]); s.rect(0, 5, w, 1, R.cream[4]); s.rect(0, 11, w, 1, R.cream[1]);
    const g = ['###.#.#.###', '.#..###..#.', '.#..#.#..#.']; // TNT
    g.forEach((l, y) => [...l].forEach((c, x) => c === '#' && s.px(x + 3, y + 7, INK)));
  },
  drum(s, w, h) {
    const r = R.steel, c = [1, 2, 3, 4, 4, 3, 3, 2, 2, 2, 2, 1, 1, 1];
    s.paint(0, 0, w, h, (x) => r[c[x]]); s.rect(0, 0, w, 2, r[4]); s.rect(0, 6, w, 1, r[0]); s.rect(0, 13, w, 1, r[0]); s.rect(0, 7, w, 1, r[4]); s.rect(0, 14, w, 1, r[4]); s.rect(0, h - 1, w, 1, r[0]);
    s.rect(4, 8, 6, 5, R.gold[2]); s.rect(6, 9, 2, 3, INK);
  },
  tyre(s, w, h) {
    const c = w / 2; s.paint(0, 0, w, h, (x, y) => { const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy); if (d > c) return 0; if (d < 3) return R.steel[d < 1.5 ? 1 : 3]; if (d < 4) return R.rubber[0]; const a = Math.atan2(dy, dx); return R.rubber[d > c - 2 ? (Math.floor((a + 7) * 3.2) % 2 ? 1 : 3) : dx + dy < -2 ? 3 : 2]; });
  },
};

const faces = new Map(), turned = new Map();
/** The upright face of a piece, with cracks for how worn it is (0, 1, 2). */
function face(type, v, wear) {
  const key = `${type}|${v}|${wear}`; let s = faces.get(key); if (s) return s;
  const T = TYPES[type]; s = new Surf(T.w, T.h); PAINT[T.look || type](s, T.w, T.h, v);
  if (wear) {
    const r = MATERIAL[T.m].ramp, dark = T.m === 'glass' || T.m === 'ice' ? r[4] : r[0], n = wear * 2;
    for (let i = 0; i < n; i++) {
      let x = hash(i, 5, v + wear) * T.w, y = i % 2 ? 0 : T.h - 1, dx = (hash(i, 6, v) - 0.5) * 2, dy = i % 2 ? 1 : -1;
      const L = (T.w + T.h) * (0.25 + 0.2 * wear) * (0.6 + hash(i, 9, v) * 0.6);
      for (let j = 0; j < L; j++) { s.px(Math.floor(x), Math.floor(y), dark); if (hash(j, i, v) > 0.6) dx = clamp(dx + (hash(j, i, 8) - 0.5) * 2, -1.2, 1.2); x += dx * 0.8; y += dy * (hash(j, i, 4) > 0.3 ? 1 : 0); }
    }
    if (wear > 1) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [T.w - 1, T.h - 1], [T.w - 2, T.h - 1], [T.w - 1, T.h - 2], [T.w - 1, 0]]) s.px(x, y, 0);
  }
  faces.set(key, s); return s;
}
const STEPS = 128;
/** A cached canvas of the piece at an angle: { c, ox, oy } with (ox, oy) the piece's centre. */
export function blockSprite(type, v, wear, a) {
  const step = ((Math.round((a / (Math.PI * 2)) * STEPS) % STEPS) + STEPS) % STEPS, key = `${type}|${v}|${wear}|${step}`;
  let e = turned.get(key); if (e) return e;
  const f = face(type, v, wear), { w, h } = f;
  let s;
  if (step === 0) { s = new Surf(w + 2, h + 2); s.blit(f, 1, 1); }
  else {
    const ang = (step / STEPS) * Math.PI * 2, c = Math.cos(ang), n = Math.sin(ang);
    const Wd = Math.ceil(Math.abs(w * c) + Math.abs(h * n)) + 4, Hd = Math.ceil(Math.abs(w * n) + Math.abs(h * c)) + 4;
    const W = Wd + ((Wd ^ w) & 1), H = Hd + ((Hd ^ h) & 1);
    s = new Surf(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - W / 2, dy = y + 0.5 - H / 2, u = Math.floor(dx * c + dy * n + w / 2), q = Math.floor(-dx * n + dy * c + h / 2);
      if (u >= 0 && q >= 0 && u < w && q < h) s.buf[y * W + x] = f.buf[q * w + u];
    }
  }
  s.outline(INK);
  e = { c: s.canvas ? (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined' ? s : s.canvas()) : s, ox: s.w / 2, oy: s.h / 2, s };
  if (turned.size > 4000) turned.clear();
  turned.set(key, e); return e;
}
export const caseRamp = (v) => CASES[v % CASES.length];
