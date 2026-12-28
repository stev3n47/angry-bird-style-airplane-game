// Gremlins: the old airfield pests. Three sizes, one hat per destination.
import { Pen, Surf, hex, TAU } from './raster.js';
import { INK, R } from './palette.js';

const W = hex('#ffffff'), EYE = hex('#1a1030'), YE = hex('#ffe45c'), MOUTH = hex('#4a1038'), TON = hex('#f0637c');
export const RADIUS = { s: 8, m: 11, k: 17 };
const SKIN = { s: R.goblin, m: R.plum, k: R.goblin };

const HATS = {
  prairie(p, r) { // straw hat
    p.oval(0, -r * 0.78, r * 1.25, r * 0.26, R.gold); p.poly([[-r * 0.6, -r * 0.8], [-r * 0.45, -r * 1.35], [r * 0.45, -r * 1.35], [r * 0.6, -r * 0.8]], R.gold); p.poly([[-r * 0.6, -r * 0.98], [r * 0.6, -r * 0.98], [r * 0.6, -r * 0.8], [-r * 0.6, -r * 0.8]], R.tomato[2]);
  },
  paris(p, r) { // beret
    p.oval(-r * 0.12, -r * 0.92, r * 0.95, r * 0.36, R.navy); p.poly([[-r * 0.1, -r * 1.5], [r * 0.12, -r * 1.5], [r * 0.12, -r * 1.1], [-r * 0.1, -r * 1.1]], R.navy[2]);
  },
  cairo(p, r) { // pith helmet
    p.oval(0, -r * 0.72, r * 1.2, r * 0.24, R.cream); p.oval(0, -r * 0.95, r * 0.74, r * 0.5, R.cream); p.poly([[-r * 0.74, -r * 0.95], [r * 0.74, -r * 0.95], [r * 0.74, -r * 0.76], [-r * 0.74, -r * 0.76]], R.wood[1]);
  },
  kyoto(p, r) { // headband with a sun
    p.poly([[-r * 0.95, -r * 0.7], [r * 0.95, -r * 0.7], [r * 0.98, -r * 0.38], [-r * 0.98, -r * 0.38]], R.white); p.oval(r * 0.05, -r * 0.54, r * 0.17 + 0.3, r * 0.17 + 0.3, R.tomato[2]);
    p.poly([[-r * 0.9, -r * 0.66], [-r * 1.5, -r * 1.0], [-r * 1.35, -r * 0.55]], R.white); p.poly([[-r * 0.9, -r * 0.5], [-r * 1.5, -r * 0.3], [-r * 1.2, -r * 0.2]], R.white);
  },
  reykjavik(p, r) { // wool hat with a bobble
    p.poly([[-r * 0.86, -r * 0.62], [-r * 0.6, -r * 1.25], [r * 0.6, -r * 1.25], [r * 0.86, -r * 0.62]], R.tomato); p.poly([[-r * 0.95, -r * 0.8], [r * 0.95, -r * 0.8], [r * 0.95, -r * 0.5], [-r * 0.95, -r * 0.5]], R.white); p.oval(0, -r * 1.4, r * 0.3 + 0.4, r * 0.3 + 0.4, R.white);
  },
  storm(p, r) { // sou'wester
    p.poly([[-r * 1.4, -r * 0.4], [-r * 0.8, -r * 0.85], [r * 0.8, -r * 0.85], [r * 1.05, -r * 0.6], [r * 0.6, -r * 0.55], [-r * 0.6, -r * 0.55]], R.yellow); p.oval(0, -r * 0.92, r * 0.78, r * 0.48, R.yellow);
  },
};
const crown = (p, r) => {
  p.poly([[-r * 0.62, -r * 0.78], [-r * 0.74, -r * 1.45], [-r * 0.34, -r * 1.12], [0, -r * 1.6], [r * 0.34, -r * 1.12], [r * 0.74, -r * 1.45], [r * 0.62, -r * 0.78]], R.gold);
  p.oval(0, -r * 0.98, r * 0.12, r * 0.14, R.tomato[2]); p.oval(-r * 0.4, -r * 0.94, r * 0.09, r * 0.1, R.blue[3]); p.oval(r * 0.4, -r * 0.94, r * 0.09, r * 0.1, R.blue[3]);
};

/**
 * st: { lookX, lookY, mood: idle | fear | laugh | hurt, blink, hurt (0..1 damage), hat, wig (ear wiggle), sx, sy }
 */
export function drawGremlin(surf, pen, x, y, a, size, st = {}, k = 1) {
  const p = pen.place(x, y, a, k), r = RADIUS[size], skin = SKIN[size], mood = st.mood || 'idle', w = st.wig || 0;
  const sq = st.squash || 0, rx = r * (1 + sq * 0.22), ry = r * (1 - sq * 0.22), by = r - ry;
  // ears: long, notched, never still
  for (const s of [-1, 1]) {
    const e = mood === 'fear' ? 0.5 : -0.35 - w * 0.3 * s;
    p.poly([[s * rx * 0.62, by - ry * 0.52], [s * rx * 1.72, by + ry * (e - 0.25)], [s * rx * 0.86, by + ry * 0.16]], skin);
    p.poly([[s * rx * 0.84, by - ry * 0.3], [s * rx * 1.4, by + ry * (e - 0.12)], [s * rx * 0.9, by + ry * 0.02]], R.plum[size === 'm' ? 4 : 3]);
  }
  p.oval(-rx * 0.45, by + ry * 0.94, rx * 0.36, ry * 0.2, skin[1]); p.oval(rx * 0.45, by + ry * 0.94, rx * 0.36, ry * 0.2, skin[1]);   // feet
  p.oval(0, by, rx, ry * 0.98, skin);
  p.oval(0, by + ry * 0.5, rx * 0.56, ry * 0.38, skin[4]);                                                                         // belly
  // mouth
  const my = by + ry * 0.34;
  if (mood === 'laugh') { p.oval(0, my + r * 0.05, rx * 0.5, ry * 0.3, MOUTH); p.poly([[-rx * 0.4, my - r * 0.14], [-rx * 0.14, my - r * 0.14], [-rx * 0.27, my + r * 0.12]], W); p.poly([[rx * 0.14, my - r * 0.14], [rx * 0.4, my - r * 0.14], [rx * 0.27, my + r * 0.12]], W); if (r > 8) p.oval(0, my + ry * 0.2, rx * 0.22, ry * 0.1, TON); }
  else if (mood === 'fear' || mood === 'hurt') p.oval(0, my + r * 0.06, rx * 0.22, ry * 0.2, MOUTH);
  else { p.poly([[-rx * 0.5, my - r * 0.08], [rx * 0.5, my - r * 0.08], [rx * 0.3, my + r * 0.14], [-rx * 0.3, my + r * 0.14]], MOUTH); p.poly([[-rx * 0.36, my + r * 0.12], [-rx * 0.1, my + r * 0.12], [-rx * 0.23, my - r * 0.24]], W); p.poly([[rx * 0.1, my + r * 0.12], [rx * 0.36, my + r * 0.12], [rx * 0.23, my - r * 0.24]], W); }
  // eyes, mismatched
  const ey = by - ry * 0.16, eR = r * 0.36;
  for (const s of [-1, 1]) {
    const q = eR * (s < 0 ? 1.12 : 0.92) * (mood === 'fear' ? 1.18 : 1), ex = s * rx * 0.4;
    p.oval(ex, ey, q + 0.7, q + 0.7, INK);
    if (st.blink || mood === 'laugh') { p.oval(ex, ey, q, q, skin[2]); p.line(ex - q * 0.8, ey + (mood === 'laugh' ? 0.4 : 0), ex + q * 0.8, ey + (mood === 'laugh' ? 0.4 : 0), INK, 0.6); continue; }
    p.oval(ex, ey, q, q, size === 'm' ? W : YE);
    if (mood === 'hurt') { p.line(ex - q * 0.6, ey - q * 0.6, ex + q * 0.6, ey + q * 0.6, INK, 0.7); p.line(ex - q * 0.6, ey + q * 0.6, ex + q * 0.6, ey - q * 0.6, INK, 0.7); continue; }
    const pr = Math.max(mood === 'fear' ? q * 0.34 : q * 0.5, 0.95);
    p.oval(ex + (st.lookX ?? -0.7) * (q - pr) * 0.9, ey + (st.lookY ?? 0) * (q - pr) * 0.9, pr, pr, EYE);
  }
  if (size === 'k') crown(p, r); else (HATS[st.hat] || HATS.prairie)(p, r);
  if ((st.hurt || 0) > 0.3) { // sticking plaster
    p.poly([[rx * 0.42, by - ry * 0.72], [rx * 0.92, by - ry * 0.4], [rx * 0.82, by - ry * 0.18], [rx * 0.32, by - ry * 0.5]], R.cream[3]);
    p.oval(rx * 0.62, by - ry * 0.45, r * 0.08, r * 0.08, R.cream[1]);
  }
}
export function gremlinSprite(size, st = {}, k = 1) {
  const r = RADIUS[size], W = Math.ceil(r * 4.4 * k), H = Math.ceil(r * 3.4 * k), s = new Surf(W, H), p = new Pen(s);
  drawGremlin(s, p, W / 2, H - (r + 2) * k, 0, size, st, k); s.outline(INK); return s;
}
