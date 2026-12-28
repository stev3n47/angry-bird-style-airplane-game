// Six painted places. Each is a stack of planes (sky, far, mid, near, ground) baked once in whole pixels,
// plus a little data about what lives and moves there. Light falls from the upper left everywhere.
import { Surf, Pen, hex, ramp, mix, dith, bayer, hash, noise1, fbm1, fbm2, rng, clamp, lerp, TAU } from './raster.js';
import { INK, R } from './palette.js';

const H = (l) => l.map(hex);

// ---- shared brushes ------------------------------------------------------------------------------
/** A hill line. h(x) gives height above the plane's foot. Top edge catches light, slopes facing left are lit. */
function hill(s, foot, h, r, { tex, rim = 1, depth = 70 } = {}) {
  for (let x = 0; x < s.w; x++) {
    const t = Math.round(foot - h(x)), sl = h(x + 3) - h(x - 3);
    for (let y = Math.max(0, t); y < s.h; y++) {
      const d = y - t; let v = d < rim ? 1 : 0.68 + clamp(sl * 0.05, -0.2, 0.2) - (d / depth) * 0.5;
      if (tex) v += tex(x, y, d); s.buf[y * s.w + x] = dith(r, v, x, y, 0.35);
    }
  }
}
/** A round-headed tree or bush made of shaded lumps. */
function clump(p, x, y, r, col, seed, n = 5) {
  const L = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + hash(i, seed), k = 0.35 + hash(i, seed, 2) * 0.35; L.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.7, r * (0.5 + hash(i, seed, 3) * 0.22)]); }
  L.sort((a, b) => a[1] + a[2] - b[1] - b[2]); for (const [a, b, c] of L) p.oval(a, b, c, c * 0.92, col);
}
function tree(p, x, foot, h, r, col, seed, trunk = R.wood) {
  p.poly([[x - 1.2, foot], [x - 0.8, foot - h], [x + 1, foot - h], [x + 1.6, foot]], trunk[1]); clump(p, x, foot - h - r * 0.4, r, col, seed, 6);
}
function cloud(w, r, seed) {
  const h = Math.ceil(w * 0.42), s = new Surf(w, h), n = 5 + Math.floor(w / 22), base = h - 3, B = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, k = Math.sin(t * Math.PI); B.push([w * (0.1 + 0.8 * t), base - h * 0.16 * k - hash(i, seed) * h * 0.12 * k, h * (0.16 + 0.26 * k * (0.7 + hash(i, seed, 1) * 0.5))]); }
  s.paint(0, 0, w, base + 1, (x, y) => {
    let best = 0, v = 0; for (const [cx, cy, cr] of B) { const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy) / cr; if (d < 1) { const k = clamp(0.62 - dx / cr * 0.22 - dy / cr * 0.5); if (!best || k > v) v = Math.max(v, k); best = 1; } }
    if (!best) return 0; v -= Math.max(0, (y - (base - h * 0.2)) / (h * 0.5)); return dith(r, v, x, y, 0.3);
  });
  return s;
}
function skyfill(s, r, foot, { band = 0.4, haze = 0 } = {}) {
  s.paint(0, 0, s.w, s.h, (x, y) => dith(r, clamp(y / foot) ** (1 - haze), x, y, band));
}
const glow = (s, cx, cy, rad, c, k) => s.paint(cx - rad, cy - rad, cx + rad, cy + rad, (x, y) => { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / rad; if (d > 1) return 0; const q = Math.floor((1 - d) * 5) / 5; const o = s.get(x, y); return o ? mix(o, c, q * k) : 0; });
function ground(s, top, g, soil, { tuft = 0.5, bits = [], stone = R.stone, seed = 3, strata = 12 } = {}) {
  for (let x = 0; x < s.w; x++) {
    const lip = 5 + Math.floor(noise1(x * 0.16, seed) * 5 + (hash(x >> 1, seed) > 0.7 ? 2 : 0));
    for (let y = top; y < s.h; y++) {
      const d = y - top; let c;
      if (d === 0) c = g[4]; else if (d < 2) c = g[3]; else if (d < lip) c = g[(x + d * 2) % 7 === 0 ? 3 : 2]; else if (d === lip) c = g[1]; else if (d === lip + 1) c = soil[0];
      else { const k = Math.floor((d + noise1(x * 0.03, seed + 4) * 14) / strata); const n = hash(x >> 1, y >> 1, seed); c = soil[clamp(3 - Math.min(3, Math.floor(k * 0.7)) + (n > 0.93 ? 1 : n < 0.06 ? -1 : 0), 0, 4)]; }
      s.buf[y * s.w + x] = c;
    }
  }
  const r = rng(seed * 97), p = new Pen(s);
  for (let x = 20; x < s.w; x += r.range(26, 70)) { const y = top + r.range(18, Math.max(20, s.h - top - 6)), q = r.range(2, 5); p.oval(x, y, q * 1.3, q, stone); }
  for (const b of bits) for (let x = r.range(30, 200); x < s.w; x += r.range(180, 420)) b(p, x, top + r.range(22, 38), r);
}
const bone = (p, x, y) => { p.poly([[x - 6, y - 1], [x + 6, y - 1], [x + 6, y + 1], [x - 6, y + 1]], R.cream); for (const a of [-6, 6]) { p.oval(x + a, y - 1.4, 1.7, 1.7, R.cream); p.oval(x + a, y + 1.6, 1.7, 1.7, R.cream); } };
const buriedCase = (p, x, y, r) => { const c = r.pick([R.tomato, R.teal, R.violet]); p.place(0, 0, r.range(-0.2, 0.2)); p.place(x, y, r.range(-0.4, 0.4)); p.poly([[-7, -5], [7, -5], [7, 5], [-7, 5]], c); p.poly([[-4, -5], [-2.5, -5], [-2.5, 5], [-4, 5]], R.wood[1]); p.poly([[2.5, -5], [4, -5], [4, 5], [2.5, 5]], R.wood[1]); p.place(0, 0); };

// ---- the places ----------------------------------------------------------------------------------
// each: sky ramp, ground ramps, grass for the living blades, cloud ramp, and painters for far / mid / near planes.
const PLACES = {
  prairie: {
    sky: H(['#2f86e0', '#4ba0ee', '#74bdf5', '#a4d9f7', '#d3eef2', '#f7f6d6']), foot: 0.98,
    cloud: H(['#8fb8e8', '#bcd9f4', '#e4f1fb', '#ffffff', '#ffffff']),
    grass: H(['#1d5a3f', '#2f8344', '#55ad45', '#8ed14c', '#d3ef6c']), soil: H(['#3b2138', '#5a2f3a', '#7f4a3f', '#a4684a', '#c78a5c']),
    sun: { x: 0.2, y: 0.24, r: 15, c: H(['#fff3b8', '#fffbe6']), glow: hex('#fff4c0'), k: 0.55 },
    far(s, f) {
      hill(s, f, (x) => 44 + fbm1(x * 0.012, 2) * 40, H(['#6fa9c9', '#83bcd0', '#9acdd4', '#b5dcd6']));
      hill(s, f, (x) => 24 + fbm1(x * 0.018, 9) * 34, H(['#4d9a96', '#63ad97', '#82c199', '#a8d5a0']));
    },
    mid(s, f) {
      const w = (x) => 20 + fbm1(x * 0.013, 5) * 30;
      hill(s, f, w, H(['#c7913a', '#dfae45', '#f0c957', '#fbe27e']), { tex: (x, y, d) => (Math.floor((x * 0.5 + d * 2.2) / 5) % 2 ? 0.1 : -0.1) - (d > 2 && d % 6 === 0 ? 0.12 : 0) });
      const p = new Pen(s), r = rng(4);
      for (let x = 30; x < s.w; x += r.range(90, 190)) { for (let i = 0; i < 3 + r.int(0, 2); i++) tree(p, x + i * r.range(8, 12), f - w(x + i * 10) + 3, r.range(4, 7), r.range(6, 9), H(['#1f5e4f', '#2f7f50', '#52a354', '#8bc562', '#c0e07a']), i + x | 0); }
      for (const x of [150, s.w * 0.62]) barn(p, x, f - w(x) + 5);
    },
    near(s, f) {
      const w = (x) => 10 + fbm1(x * 0.02, 12) * 20;
      hill(s, f, w, H(['#2c7a45', '#3f9446', '#62b34a', '#93cf55']), { tex: (x, y) => (hash(x >> 2, y >> 1, 3) > 0.86 ? 0.14 : 0) });
      const p = new Pen(s), r = rng(8);
      for (let x = 10; x < s.w; x += 13) { const y = f - w(x) + 2; p.poly([[x, y - 9], [x + 2, y - 9], [x + 2, y + 2], [x, y + 2]], R.white); p.poly([[x, y - 7], [x + 13, f - w(x + 13) + 2 - 7], [x + 13, f - w(x + 13) + 2 - 5.4], [x, y - 5.4]], R.white[3]); p.poly([[x, y - 3.6], [x + 13, f - w(x + 13) - 1.6], [x + 13, f - w(x + 13)], [x, y - 2]], R.white[2]); }
      for (let x = 60; x < s.w; x += r.range(120, 260)) { clump(p, x, f - w(x) - 2, r.range(7, 11), H(['#1c5a40', '#2c7a45', '#4fa049', '#86c552', '#c4e56e']), x | 0, 6); }
    },
    live: { mills: [[0.36, 'mid']], birds: 4, flies: 5 }, ground: (s, top, me) => ground(s, top, me.grass, me.soil, { bits: [buriedCase, bone] }), blades: 1,
  },
  paris: {
    sky: H(['#24408f', '#3f63ad', '#7d8fc4', '#c8a5c0', '#f7b79a', '#ffd98f', '#fff0b8']), foot: 0.98,
    cloud: H(['#a77fb0', '#e09aa8', '#ffc0a0', '#ffe0b0', '#fff4d0']),
    grass: H(['#1f4552', '#2b6a5b', '#4a8f57', '#86b653', '#d8dc6e']), soil: H(['#2f2140', '#4a3250', '#6e4d5c', '#94706a', '#ba9680']),
    sun: { x: 0.7, y: 0.66, r: 19, c: H(['#ffe9a0', '#fff8dc']), glow: hex('#ffe08a'), k: 0.7 },
    far(s, f) {
      const c = H(['#8d7fae', '#a68cb4', '#c79db4', '#e2b3b0']);
      hill(s, f, (x) => 30 + fbm1(x * 0.02, 2) * 14, c);
      const r = rng(3); for (let x = 0; x < s.w; x += r.range(7, 15)) { const h = r.range(26, 48), w = r.range(7, 14); s.rect(x, f - h, w, h, c[1]); s.rect(x, f - h, 1, h, c[2]); s.rect(x + 2, f - h - 3, 2, 3, c[1]); }
      eiffel(s, Math.round(s.w * 0.5), f - 22, 150, H(['#6b5c8f', '#84709f', '#a988a8', '#d3a6a8']));
    },
    mid(s, f) {
      const r = rng(11), W = H(['#77709f', '#8d83ad', '#a999b8', '#c8b0bd', '#e2c6bf']), Z = H(['#5a5f94', '#6b72a6', '#8790bd']);
      for (let x = -6; x < s.w; ) { const w = r.int(30, 52), h = r.int(42, 66), roof = r.int(12, 17); haussmann(s, x, f, w, h, roof, W, Z, r); x += w; }
    },
    near(s, f) {
      const p = new Pen(s), r = rng(5), T = H(['#22335a', '#2f5563', '#4b7a5e', '#8aa35a', '#dcc667']);
      s.rect(0, f - 9, s.w, 9 + 40, hex('#3b4a72')); s.rect(0, f - 9, s.w, 1, hex('#a9a0bd')); s.rect(0, f - 8, s.w, 1, hex('#6d6d9a')); for (let x = 0; x < s.w; x += 4) s.rect(x, f - 6, 1, 6, hex('#262f58')); // quay rail
      for (let x = 24; x < s.w; x += r.range(52, 88)) { tree(p, x, f, r.range(15, 19), r.range(11, 15), T, x | 0, R.navy); if (r() > 0.4) lamp(p, s, x + 26, f); }
    },
    live: { lights: 'mid', birds: 5, flies: 3 }, ground: (s, top, me) => ground(s, top, me.grass, me.soil, { bits: [buriedCase], seed: 5 }), blades: 1,
  },
  cairo: {
    sky: H(['#1583c9', '#38a5d8', '#74c6df', '#b6dfd6', '#f0e6b8', '#ffdc98']), foot: 0.98,
    cloud: H(['#cfe0dc', '#ecefdc', '#fff8e4', '#ffffff', '#ffffff']),
    grass: H(['#8a4a2c', '#c07a3a', '#e6a94f', '#f9cf74', '#fff0b4']), soil: H(['#4d2334', '#73353a', '#9d5340', '#c4774a', '#e09a5c']),
    sun: { x: 0.16, y: 0.18, r: 17, c: H(['#fff6c4', '#ffffff']), glow: hex('#fff2b0'), k: 0.7 },
    far(s, f) {
      hill(s, f, (x) => 26 + fbm1(x * 0.01, 4) * 22, H(['#d9a877', '#e6bb84', '#f1cf97', '#fbe3b4']));
      pyramid(s, s.w * 0.4, f - 24, 150, 96); pyramid(s, s.w * 0.58, f - 22, 112, 72); pyramid(s, s.w * 0.69, f - 20, 64, 40);
      hill(s, f, (x) => 16 + fbm1(x * 0.016, 14) * 16, H(['#d39a5e', '#e2ae6a', '#efc47c', '#fbdb9b']));
    },
    mid(s, f) {
      const w = (x) => 18 + noise1(x * 0.012, 7) * 30, p = new Pen(s), r = rng(6);
      hill(s, f, w, H(['#b5703c', '#cf8b48', '#e6a859', '#f7c777']), { tex: (x, y, d) => (Math.sin((x + d * 3) * 0.35 + fbm1(x * 0.05) * 6) > 0.72 ? 0.12 : 0) });
      for (const x of [70, s.w * 0.3, s.w * 0.55, s.w * 0.84]) { const y = f - w(x) + 5; for (let i = 0; i < 3; i++) mudhouse(p, s, x + i * 17 - 10, y + i, r.int(12, 18), r.int(12, 20), r); palm(p, x + 48, y + 4, r.range(22, 30), 1, r); palm(p, x - 18, y + 3, r.range(16, 22), -1, r); }
    },
    near(s, f) {
      const w = (x) => 8 + noise1(x * 0.017, 21) * 18, p = new Pen(s), r = rng(9);
      hill(s, f, w, H(['#a35c33', '#c07a3f', '#dd9c50', '#f3bf6e']), { tex: (x, y, d) => (Math.sin((x - d * 2) * 0.28 + fbm1(x * 0.04, 3) * 7) > 0.8 ? 0.14 : 0) });
      for (let x = 40; x < s.w; x += r.range(110, 210)) { palm(p, x, f - w(x) + 3, r.range(34, 46), r() > 0.5 ? 1 : -1, r); if (r() > 0.5) cactus(p, x + 40, f - w(x + 40) + 2, r); }
    },
    live: { heat: 1, birds: 3 }, ground: (s, top, me) => ground(s, top, me.grass, me.soil, { bits: [bone, bone], stone: R.sand, seed: 9 }), blades: 0.25,
  },
  kyoto: {
    sky: H(['#5fb7e6', '#8accec', '#b7def0', '#dceaf2', '#fbe3ea', '#ffd3df']), foot: 0.98,
    cloud: H(['#e3b9d4', '#f4d2e0', '#fdeaf0', '#ffffff', '#ffffff']),
    grass: H(['#21514a', '#33784f', '#5ea254', '#9bc95d', '#e2ec86']), soil: H(['#35203f', '#523049', '#774a55', '#9e6b62', '#c49277']),
    sun: { x: 0.8, y: 0.34, r: 20, c: H(['#ff7f78', '#ff9d86']), glow: hex('#ffd0c4'), k: 0.5 },
    far(s, f) {
      const c = Math.round(s.w * 0.42), F = H(['#7d8fc0', '#97a6cf', '#b6c1de', '#d5dbea']);
      s.paint(0, 0, s.w, f + 40, (x, y) => { const d = Math.abs(x - c), h = 142 * Math.exp(-d / 96) + 6 - (d < 9 ? (9 - d) * 0.9 : 0), t = f - 10 - h; if (y < t) return 0; const snow = y < f - 10 - 142 * 0.62 + (noise1(x * 0.22, 3) * 22 - 6); return snow ? (x < c - 4 || hash(x >> 2, y >> 2) > 0.9 ? hex('#ffffff') : hex('#dfe4f6')) : dith(F, 0.75 - (y - t) / 150 - (x > c ? 0.2 : 0), x, y, 0.35); });
      hill(s, f, (x) => 26 + fbm1(x * 0.022, 6) * 30, H(['#7fa7b8', '#94bbc0', '#b0cfca', '#cfe2d6']));
      mist(s, f - 28, 9, hex('#f7eef3'));
    },
    mid(s, f) {
      const w = (x) => 18 + fbm1(x * 0.018, 8) * 34, p = new Pen(s), r = rng(12);
      hill(s, f, w, H(['#3f7c74', '#549579', '#76b184', '#a6cf96']), { tex: (x, y) => (hash(x >> 2, y >> 2, 5) > 0.8 ? 0.13 : 0) });
      for (let x = 8; x < s.w; x += r.range(16, 40)) clump(p, x, f - w(x) + 1, r.range(5, 9), r() > 0.45 ? SAKURA : H(['#2c6660', '#3f8068', '#5f9d70', '#93c07f', '#c9df9a']), x | 0, 5);
      pagoda(p, s.w * 0.2, f - w(s.w * 0.2) + 4, 1.15); pagoda(p, s.w * 0.7, f - w(s.w * 0.7) + 4, 0.85);
    },
    near(s, f) {
      const w = (x) => 7 + fbm1(x * 0.022, 17) * 16, p = new Pen(s), r = rng(15);
      hill(s, f, w, H(['#2d6a50', '#3f8453', '#61a259', '#93c566']));
      let k = 0; for (let x = 34; x < s.w; x += r.range(95, 150)) { const y = f - w(x) + 3; if (k++ % 3 !== 1) sakura(p, x, y, r.range(28, 38), r); else torii(p, x, y, 1.1); lantern(p, x + 46, f - w(x + 46) + 3); }
    },
    live: { petals: 34, birds: 3 }, ground: (s, top, me) => ground(s, top, me.grass, me.soil, { bits: [buriedCase], seed: 12 }), blades: 1,
  },
  reykjavik: {
    sky: H(['#0b0f33', '#121a4a', '#1b2d68', '#284a86', '#3b6f9f', '#5f9cb4']), foot: 0.98, night: true, stars: 150,
    cloud: H(['#1c2c60', '#28407c', '#3a5a96', '#5580b4', '#7ea6cc']),
    grass: H(['#5a86c4', '#8fb8e6', '#c6e0f6', '#eef8ff', '#ffffff']), soil: H(['#1c2150', '#2c3a74', '#42589a', '#5d7cbc', '#83a5d8']),
    sun: { x: 0.8, y: 0.2, r: 12, c: H(['#dfeaff', '#ffffff']), glow: hex('#a8c8ff'), k: 0.35, moon: true },
    far(s, f) {
      peaks(s, f, 96, 0.013, 3, H(['#23366f', '#2f4a86', '#4467a2', '#6f95c4']), H(['#8fb0dc', '#c3daf2', '#eef7ff']));
      peaks(s, f, 62, 0.02, 8, H(['#1d2f63', '#28427a', '#3a5c96', '#5b84b6']), H(['#7fa3d4', '#b4d0ee', '#e6f3ff']));
    },
    mid(s, f) {
      const w = (x) => 16 + fbm1(x * 0.016, 5) * 22, p = new Pen(s), r = rng(21);
      hill(s, f, w, H(['#3a5a9c', '#5a82bd', '#8fb4dd', '#cbe2f6']));
      for (const x of [60, s.w * 0.36, s.w * 0.72]) for (let i = 0; i < 5; i++) cabin(p, s, x + i * 20 + r.range(-2, 2), f - w(x + i * 20) + 4, r.int(12, 16), r.int(9, 12), r.pick([R.tomato, R.teal, R.gold, R.blue, R.cream]));
      kirkja(p, s, s.w * 0.36 + 118, f - w(s.w * 0.36 + 118) + 4);
    },
    near(s, f) {
      const w = (x) => 8 + fbm1(x * 0.02, 31) * 18, p = new Pen(s), r = rng(25);
      hill(s, f, w, H(['#4a74b8', '#76a2d8', '#b1d0f0', '#e8f5ff']), { tex: (x, y, d) => (d > 3 && hash(x >> 2, y >> 1, 4) > 0.9 ? -0.16 : 0) });
      for (let x = 20; x < s.w; x += r.range(34, 90)) fir(p, x, f - w(x) + 3, r.range(20, 36));
    },
    live: { snow: 60, aurora: 1, lights: 'mid' }, ground: (s, top, me) => ground(s, top, me.grass, me.soil, { bits: [bone], stone: R.ice, seed: 21 }), blades: 0.12,
  },
  storm: {
    sky: H(['#150f33', '#241a4c', '#3f2a66', '#6a3f79', '#a65c7c', '#e58d72', '#ffc377']), foot: 0.98, night: true,
    cloud: H(['#1a1438', '#2a2050', '#433268', '#6d4a80', '#a56b8a']),
    grass: H(['#173746', '#20554f', '#35784f', '#6a9e4f', '#b6c95e']), soil: H(['#22173a', '#382548', '#573b58', '#7c5a66', '#a37f76']),
    sun: { x: 0.62, y: 0.86, r: 24, c: H(['#ffd98a', '#fff0c0']), glow: hex('#ffb36a'), k: 0.6 },
    far(s, f) {
      s.paint(0, f - 30, s.w, s.h, (x, y) => { const d = y - (f - 30), n = Math.sin(x * 0.09 + d * 1.7) + Math.sin(x * 0.041 - d); return dith(H(['#2b2358', '#4a3370', '#7d4c80', '#c77a78']), clamp(0.8 - d / 40 + (n > 1.25 ? 0.35 : 0)), x, y, 0.4); });
      const p = new Pen(s); for (const [x, k] of [[s.w * 0.2, 1], [s.w * 0.52, 0.7], [s.w * 0.82, 1.2]]) { p.oval(x, f - 27, 44 * k, 13 * k, H(['#1f1a48', '#2b2458', '#3d2f68'])); s.rect(x - 46 * k, f - 28, 92 * k, 14, 0); }
      s.paint(0, f - 28, s.w, f - 12, (x, y) => (s.get(x, y) ? 0 : dith(H(['#4a3370', '#7d4c80', '#c77a78']), 0.8 - (y - f + 30) / 30, x, y, 0.4)));
      ship(p, s.w * 0.66, f - 22);
    },
    mid(s, f) {
      s.paint(0, f - 14, s.w, s.h, (x, y) => { const d = y - (f - 14), n = Math.sin(x * 0.07 + d * 0.9 + noise1(x * 0.03) * 4); return dith(H(['#1b2a55', '#28406f', '#3f6288', '#86a3ac']), clamp(0.55 - d / 46 + (n > 0.86 ? 0.5 : 0)), x, y, 0.35); });
      const p = new Pen(s), r = rng(31), w = (x) => Math.max(0, 20 - Math.abs(((x + 120) % 420) - 210) * 0.17) * 1.2;
      for (let x = 0; x < s.w; x++) { const h = w(x); if (h > 0.5) for (let y = Math.round(f - 6 - h); y < f + 4; y++) s.px(x, y, dith(H(['#152f44', '#1e4a4c', '#2f6a4e', '#5b8f50']), 0.8 - (y - (f - 6 - h)) / 26, x, y, 0.4)); }
      for (let x = 30; x < s.w; x += r.range(30, 60)) if (w(x) > 7) palm(p, x, f - 5 - w(x), r.range(22, 34), -1, r, H(['#123044', '#1b4a4a', '#2d6b4c', '#5f9650', '#a5bd5c']));
    },
    near(s, f) {
      const w = (x) => 7 + fbm1(x * 0.02, 41) * 16, p = new Pen(s), r = rng(33);
      hill(s, f, w, H(['#1a3f48', '#24594c', '#3a764c', '#6d9a4e']));
      for (let x = 60; x < s.w; x += r.range(110, 200)) palm(p, x, f - w(x) + 3, r.range(38, 52), -1, r, H(['#14323f', '#1f5048', '#357148', '#6f9c4c', '#b9c85c']));
      for (let x = 110; x < s.w; x += r.range(200, 320)) wreck(p, x, f - w(x) + 4);
    },
    live: { rain: 90, bolts: 1 }, ground: (s, top, me) => ground(s, top, me.grass, me.soil, { bits: [bone, buriedCase], seed: 33 }), blades: 1.1,
  },
};

// ---- set pieces ----------------------------------------------------------------------------------
const SAKURA = H(['#a8487c', '#d86f9c', '#f59ab8', '#ffc3d4', '#ffecf0']);
function barn(p, x, y) {
  p.poly([[x - 17, y], [x - 17, y - 16], [x + 17, y - 16], [x + 17, y]], R.red[2]); p.poly([[x + 6, y], [x + 6, y - 16], [x + 17, y - 16], [x + 17, y]], R.red[1]);
  p.poly([[x - 20, y - 15], [x - 13, y - 25], [x, y - 31], [x + 13, y - 25], [x + 20, y - 15]], R.navy); p.poly([[x - 14, y - 15], [x - 9, y - 22], [x, y - 27], [x + 9, y - 22], [x + 14, y - 15]], R.red[2]);
  p.poly([[x - 6, y], [x - 6, y - 11], [x + 6, y - 11], [x + 6, y]], R.white[2]); p.poly([[x - 5, y], [x - 5, y - 10], [x + 5, y - 10], [x + 5, y]], R.red[1]); p.line(x - 5, y - 10, x + 5, y - 1, R.white[2]); p.line(x + 5, y - 10, x - 5, y - 1, R.white[2]);
  p.poly([[x - 3, y - 22], [x + 3, y - 22], [x + 3, y - 17], [x - 3, y - 17]], R.white[2]); p.poly([[x - 2, y - 21], [x + 2, y - 21], [x + 2, y - 18], [x - 2, y - 18]], INK);
  p.poly([[x + 21, y], [x + 21, y - 31], [x + 31, y - 31], [x + 31, y]], R.steel); p.oval(x + 26, y - 31, 5, 5, R.red);
}
function eiffel(s, cx, foot, h, c) {
  for (let y = 0; y < h; y++) {
    const t = y / h, half = t < 0.06 ? 1 : 1.4 + 2.4 * t + 24 * Math.pow(t, 3.4), Y = foot - h + y, leg = 2 + t * 7.5;
    const deck = Math.abs(t - 0.38) < 0.016 || Math.abs(t - 0.66) < 0.02;
    for (let x = Math.round(cx - half - (deck ? 2 : 0)); x <= Math.round(cx + half + (deck ? 2 : 0)); x++) {
      const e = half - Math.abs(x - cx), hollow = t > 0.4 && e > leg && !deck, arch = t > 0.68 && Math.hypot((x - cx) / 17, (Y - foot) / 34) < 1;
      if (hollow && (t > 0.68 ? arch || true : true)) { if (t < 0.66 && (x + Y) % 5 === 0) s.px(x, Y, c[1]); continue; }
      s.px(x, Y, deck ? c[2] : (x + Y) % 3 === 0 && e > 0.8 ? c[0] : x < cx ? c[2] : c[1]);
    }
  }
}
function haussmann(s, x, f, w, h, roof, W, Z, r) {
  const t = f - h; s.rect(x, t, w, h + 40, W[2]); s.rect(x, t, 1, h + 40, W[3]); s.rect(x + w - 1, t, 1, h + 40, W[1]);
  for (let y = 0; y < roof; y++) { const i = Math.floor((roof - 1 - y) / 4); s.rect(x + i, t - roof + y, w - i * 2, 1, y < 1 ? Z[2] : y % 4 === 3 ? Z[0] : Z[1]); }
  s.rect(x - 1, t, w + 2, 2, W[4]); s.rect(x - 1, t + 2, w + 2, 1, W[1]);
  for (let i = 0; i < 2; i++) { const cx = x + 4 + r.int(0, w - 12); s.rect(cx, t - roof - 5, 6, 7, W[1]); s.rect(cx, t - roof - 5, 6, 1, W[3]); s.rect(cx + 1, t - roof - 7, 1, 2, hex('#c0604e')); s.rect(cx + 4, t - roof - 7, 1, 2, hex('#c0604e')); }
  const lit = hex('#ffe3a0'), dim = hex('#746f9f');
  for (let wx = x + 4; wx < x + w - 5; wx += 7) { const on = hash(wx, 1) > 0.5; s.rect(wx, t - roof + 5, 4, 5, W[3]); s.rect(wx + 1, t - roof + 6, 2, 4, on ? lit : dim); }
  for (let wy = t + 6; wy < f - 3; wy += 12) { for (let wx = x + 4; wx < x + w - 5; wx += 7) { const on = hash(wx, wy) > 0.55; s.rect(wx, wy, 3, 7, on ? lit : dim); s.rect(wx - 1, wy + 7, 5, 1, W[0]); s.rect(wx, wy - 1, 3, 1, W[4]); if (on) s.px(wx, wy, hex('#fff6cc')); } s.rect(x + 1, wy + 9, w - 2, 1, W[1]); }
}
function lamp(p, s, x, y) { p.poly([[x, y], [x, y - 22], [x + 1.4, y - 22], [x + 1.4, y]], hex('#1e2550')); p.oval(x + 0.7, y - 24, 2.6, 2.9, hex('#ffe9a0')); p.oval(x + 0.2, y - 24.6, 1.2, 1.4, hex('#fffbe6')); p.poly([[x - 2, y - 27], [x + 3.4, y - 27], [x + 0.7, y - 29.4]], hex('#1e2550')); glow(s, x + 1, y - 24, 13, hex('#ffd98a'), 0.42); }
function pyramid(s, cx, foot, half, h) {
  cx = Math.round(cx); const L = H(['#d99a54', '#ecb364', '#fbcf80', '#ffe5a8']), D = H(['#8d5545', '#a5684c', '#bd7f58']), ridge = cx + half * 0.24;
  for (let y = 0; y < h + 14; y++) { const t = Math.min(1, y / h), Y = Math.round(foot - h + y), hw = Math.round(half * (y / h)); for (let x = cx - hw; x <= cx + hw; x++) { const e = cx + (ridge - cx) * (y / h); const lit = x < e, row = y % 5 === 4, j = hash(x >> 3, y, 4) > 0.86; s.px(x, Y, lit ? L[row ? 1 : j ? 3 : 2] : D[row ? 0 : j ? 2 : 1]); } if (y < h * 0.16) for (let x = cx - hw; x <= cx + hw; x++) s.px(x, Y, x < cx + (ridge - cx) * t ? hex('#fff6d8') : hex('#d8b490')); }
}
function palm(p, x, y, h, lean, r, G = H(['#1d4f46', '#2b7350', '#4b9a50', '#8cc256', '#d3e673'])) {
  const tx = x + lean * h * 0.22, ty = y - h, n = 7;
  for (let i = 0; i <= h; i += 1) { const t = i / h, X = x + (tx - x) * t * t, w = 1.7 - t * 0.6; p.poly([[X - w, y - i], [X + w, y - i], [X + w, y - i - 1.4], [X - w, y - i - 1.4]], Math.floor(i / 3) % 2 ? R.wood[1] : R.wood[2]); }
  for (let i = 0; i < n; i++) { const a = -Math.PI * 0.06 - (i / (n - 1)) * Math.PI * 0.88, L = h * 0.42 * (0.85 + hash(i, x | 0) * 0.3), ex = tx + Math.cos(a) * L, ey = ty + Math.sin(a) * L * 0.5 + Math.abs(Math.cos(a)) * L * 0.42, mx = tx + Math.cos(a) * L * 0.55, my = ty + Math.sin(a) * L * 0.62 - L * 0.12; p.poly([[tx, ty - 0.8], [mx, my - L * 0.13], [ex, ey], [mx, my + L * 0.1], [tx, ty + 1]], G); }
  p.oval(tx - 1.6, ty + 1.6, 1.5, 1.5, R.wood[1]); p.oval(tx + 1.4, ty + 2, 1.5, 1.5, R.wood[0]);
}
function cactus(p, x, y, r) { const G = R.green; p.poly([[x - 2, y], [x - 2, y - 13], [x, y - 15], [x + 2, y - 13], [x + 2, y]], G); p.poly([[x - 6, y - 10], [x - 4, y - 10], [x - 4, y - 6], [x, y - 6], [x, y - 4], [x - 6, y - 4]], G); p.poly([[x + 5, y - 12], [x + 7, y - 12], [x + 7, y - 6], [x, y - 6], [x, y - 8], [x + 5, y - 8]], G); }
function mudhouse(p, s, x, y, w, h, r) { const C = H(['#9c5b3c', '#c27f4c', '#e2a765', '#f6cd8a']); p.poly([[x, y], [x, y - h], [x + w, y - h], [x + w, y]], C[2]); p.poly([[x + w * 0.62, y], [x + w * 0.62, y - h], [x + w, y - h], [x + w, y]], C[1]); s.rect(x, y - h, w, 1, C[3]); for (let i = 0; i < w; i += 4) s.rect(x + i, y - h - 2, 2, 2, C[2]); s.rect(x + 3, y - h + 5, 2, 3, C[0]); if (w > 14) s.rect(x + 8, y - h + 5, 2, 3, C[0]); s.rect(x + (w >> 1) - 1, y - 6, 4, 6, hex('#6b3438')); if (r() > 0.5) { p.oval(x + w / 2, y - h, w * 0.3, w * 0.28, H(['#c27f4c', '#e2a765', '#f6cd8a', '#ffe9b8'])); } }
function mist(s, y, h, c) { s.paint(0, y - h, s.w, y + h, (x, Y) => { const d = Math.abs(Y - y) / h + (fbm1(x * 0.02, 4) - 0.5) * 0.9, o = s.get(x, Y); return o && d < 1 && 1 - d > bayer(x, Y) * 0.9 + 0.25 ? mix(o, c, 0.6) : 0; }); }
function pagoda(p, x, y, k) {
  const C = R.tomato, T = H(['#2a2a52', '#3c4570', '#5a6a92', '#8fa3bd']);
  for (let i = 0; i < 4; i++) { const w = (17 - i * 2.8) * k, b = y - i * 13 * k; p.poly([[x - w * 0.62, b], [x - w * 0.62, b - 10 * k], [x + w * 0.62, b - 10 * k], [x + w * 0.62, b]], C[2]); p.poly([[x + w * 0.2, b], [x + w * 0.2, b - 10 * k], [x + w * 0.62, b - 10 * k], [x + w * 0.62, b]], C[1]); p.poly([[x - w * 0.36, b - 1], [x - w * 0.36, b - 6 * k], [x - w * 0.05, b - 6 * k], [x - w * 0.05, b - 1]], hex('#ffe3a0')); p.poly([[x + w * 0.05, b - 1], [x + w * 0.05, b - 6 * k], [x + w * 0.36, b - 6 * k], [x + w * 0.36, b - 1]], hex('#f4c47c')); p.poly([[x - w * 1.12, b - 7.4 * k], [x - w * 0.9, b - 9.4 * k], [x - w * 0.4, b - 13.4 * k], [x + w * 0.4, b - 13.4 * k], [x + w * 0.9, b - 9.4 * k], [x + w * 1.12, b - 7.4 * k], [x + w * 0.85, b - 7.6 * k], [x - w * 0.85, b - 7.6 * k]], T); }
  p.poly([[x - 0.7, y - 50 * k], [x - 0.7, y - 66 * k], [x + 0.7, y - 66 * k], [x + 0.7, y - 50 * k]], R.gold[2]); for (let i = 0; i < 3; i++) p.poly([[x - 2, y - (54 + i * 3.4) * k], [x + 2, y - (54 + i * 3.4) * k], [x + 2, y - (55 + i * 3.4) * k], [x - 2, y - (55 + i * 3.4) * k]], R.gold[3]);
}
function sakura(p, x, y, h, r) { const tx = x + 4; p.poly([[x - 2.6, y], [x - 1, y - h * 0.5], [tx - 1, y - h], [tx + 1, y - h], [x + 2.2, y - h * 0.5], [x + 3, y]], H(['#3c2442', '#5b3750', '#7d5262'])); p.line(x, y - h * 0.5, x - 12, y - h * 0.86, hex('#5b3750'), 1.6); p.line(x + 1, y - h * 0.55, x + 15, y - h * 0.84, hex('#5b3750'), 1.6); clump(p, x - 13, y - h * 0.95, 11, SAKURA, 3 + x | 0, 6); clump(p, x + 16, y - h * 0.93, 11, SAKURA, 5 + x | 0, 6); clump(p, tx, y - h * 1.18, 14, SAKURA, 7 + x | 0, 7); }
function torii(p, x, y, k) { const C = R.tomato; for (const s of [-1, 1]) { p.poly([[x + s * 12 * k - 1.8, y], [x + s * 11 * k - 1.6, y - 28 * k], [x + s * 11 * k + 1.8, y - 28 * k], [x + s * 12 * k + 2, y]], C); p.poly([[x + s * 12 * k - 2.4, y], [x + s * 12 * k - 2.4, y - 4], [x + s * 12 * k + 2.6, y - 4], [x + s * 12 * k + 2.6, y]], INK); } p.poly([[x - 14 * k, y - 21 * k], [x + 14 * k, y - 21 * k], [x + 14 * k, y - 23.4 * k], [x - 14 * k, y - 23.4 * k]], C); p.poly([[x - 19 * k, y - 32 * k], [x - 16 * k, y - 27.4 * k], [x + 16 * k, y - 27.4 * k], [x + 19 * k, y - 32 * k], [x, y - 30 * k]], C); p.poly([[x - 19.6 * k, y - 34 * k], [x - 18.6 * k, y - 31.4 * k], [x, y - 29.4 * k], [x + 18.6 * k, y - 31.4 * k], [x + 19.6 * k, y - 34 * k], [x, y - 31.6 * k]], INK); }
function lantern(p, x, y) { const C = R.stone; p.poly([[x - 3, y], [x - 1.6, y - 2], [x - 1.6, y - 8], [x + 1.6, y - 8], [x + 1.6, y - 2], [x + 3, y]], C); p.poly([[x - 3, y - 8], [x + 3, y - 8], [x + 3, y - 12], [x - 3, y - 12]], C); p.poly([[x - 1.2, y - 9], [x + 1.4, y - 9], [x + 1.4, y - 11.4], [x - 1.2, y - 11.4]], hex('#ffd98a')); p.poly([[x - 5, y - 12], [x, y - 16], [x + 5, y - 12]], C); }
function peaks(s, f, h, q, seed, r, snow) {
  const e = (x) => { const u = x * q; const i = Math.floor(u), t = u - i, a = hash(i, seed), b = hash(i + 1, seed); const saw = i % 2 ? 1 - t : t; return h * (0.42 + 0.58 * lerp(a, b, t)) * (0.55 + 0.45 * saw) + (noise1(x * 0.16, seed) - 0.5) * 7; };
  for (let x = 0; x < s.w; x++) { const H0 = e(x), sl = e(x + 2) - e(x - 2), t = Math.round(f - H0), lit = sl > -0.2; for (let y = Math.max(0, t); y < s.h; y++) { const d = y - t, line = h * 0.34 + (noise1(x * 0.2, seed + 3) - 0.5) * 20 - (h - H0) * 0.45; s.buf[y * s.w + x] = d < line ? snow[lit ? (hash(x >> 2, y >> 2, seed) > 0.85 ? 1 : 2) : 0] : dith(r, (lit ? 0.75 : 0.32) - d / (h * 2.2), x, y, 0.35); } }
}
function cabin(p, s, x, y, w, h, c) { x |= 0; y |= 0; s.rect(x, y - h, w, h + 3, c[2]); s.rect(x + w - 3, y - h, 3, h + 3, c[1]); for (let i = 2; i < h; i += 3) s.rect(x, y - h + i, w, 1, c[1]); p.poly([[x - 2, y - h + 1], [x + w * 0.5, y - h - 8], [x + w + 2, y - h + 1]], R.white); s.rect(x + 3, y - h + 4, 3, 3, hex('#ffe08a')); s.rect(x + w - 6, y - h + 4, 3, 3, hex('#ffe08a')); glow(s, x + w / 2, y - h + 5, 13, hex('#ffcf7a'), 0.3); }
function kirkja(p, s, x, y) { const C = R.white; for (let i = 6; i >= 0; i--) for (const d of [-1, 1]) p.poly([[x + d * i * 3.4 - 1.8, y], [x + d * i * 3.4 - 1.8, y - 46 + i * 6.2], [x + d * i * 3.4 + 1.8, y - 46 + i * 6.2], [x + d * i * 3.4 + 1.8, y]], C[i % 2 ? 1 : 2]); p.poly([[x - 3, y], [x - 3, y - 50], [x, y - 58], [x + 3, y - 50], [x + 3, y]], C); s.rect(x - 1, y - 40, 2, 8, hex('#ffe08a')); s.rect(x - 1, y - 6, 3, 6, hex('#ffe08a')); glow(s, x, y - 34, 18, hex('#ffcf7a'), 0.3); }
function fir(p, x, y, h) { const G = H(['#10274e', '#1b4260', '#2f6670', '#5a9a8c']); p.poly([[x - 1, y], [x - 1, y - 5], [x + 1, y - 5], [x + 1, y]], hex('#2a2148')); for (let i = 0; i < 4; i++) { const w = h * (0.3 - i * 0.058), b = y - 3 - i * h * 0.21; p.poly([[x - w, b], [x, b - h * 0.36], [x + w, b]], G); p.poly([[x - w * 0.55, b - h * 0.15], [x, b - h * 0.36], [x + w * 0.4, b - h * 0.2], [x + w * 0.1, b - h * 0.17]], R.white[3]); } }
function ship(p, x, y) { const C = H(['#1a1440', '#281e52', '#3c2c66']); p.poly([[x - 26, y - 6], [x + 26, y - 9], [x + 20, y], [x - 20, y]], C); for (const m of [-10, 6]) { p.poly([[x + m, y - 6], [x + m, y - 40], [x + m + 1.3, y - 40], [x + m + 1.3, y - 6]], C[1]); p.poly([[x + m - 9, y - 34], [x + m + 8, y - 36], [x + m + 11, y - 24], [x + m - 7, y - 22]], C); p.poly([[x + m - 10, y - 20], [x + m + 10, y - 22], [x + m + 12, y - 10], [x + m - 9, y - 9]], C); } }
function wreck(p, x, y) { p.poly([[x - 22, y - 13], [x - 17, y - 2], [x + 16, y + 1], [x + 25, y - 18], [x + 12, y - 11]], R.wood); for (let i = -1; i < 3; i++) p.poly([[x + i * 8, y - 11], [x + i * 8 + 1.6, y - 11], [x + i * 8 + 1, y], [x + i * 8 - 0.6, y]], R.wood[0]); p.poly([[x - 2, y - 10], [x + 5, y - 38], [x + 7, y - 37], [x + 1, y - 9]], R.wood); p.poly([[x + 4, y - 34], [x + 19, y - 26], [x + 13, y - 22], [x + 16, y - 17], [x + 3, y - 21]], R.cream); }

/**
 * Bake a place for a view of w x h pixels, a world `world` wide, with the ground line at screen y `gy`.
 * Returns surfaces with their parallax: x scroll = cam.x * par, y scroll = cam.y * parY.
 */
export function bakeScene(id, w, h, world, gy, { up = 0, margin = 20 } = {}) {
  const me = PLACES[id], skyH = h + 60, foot = gy + 40; let sky = new Surf(w, skyH);
  skyfill(sky, me.sky, foot * me.foot);
  if (me.stars) { const r = rng(5); for (let i = 0; i < me.stars * (w * h) / 170000; i++) { const x = r.int(0, w), y = r.int(0, gy * 0.8), b = r(); sky.px(x, y, hex(b > 0.8 ? '#ffffff' : b > 0.4 ? '#a9c4f4' : '#5f7fc4')); if (b > 0.95) { sky.px(x + 1, y, hex('#a9c4f4')); sky.px(x - 1, y, hex('#a9c4f4')); sky.px(x, y + 1, hex('#a9c4f4')); sky.px(x, y - 1, hex('#a9c4f4')); } } }
  if (up) sky = heavens(sky, me.sky[0], up, S7(id));
  const S = me.sun, sx = Math.round(w * S.x), span = Math.min(gy, 330), sy = Math.round(gy - span + span * S.y + 14) + up;
  glow(sky, sx, sy, S.r * 5, S.glow, S.k); sky.disc(sx, sy, S.r, S.c[0]); sky.disc(sx - 1, sy - 1, S.r - 3, S.c[1]);
  if (S.moon) { for (const [a, b, q] of [[-3, -2, 3], [4, 3, 2.4], [-1, 5, 1.6]]) sky.disc(sx + a, sy + b, q, hex('#c4d6f6')); }
  const plane = (name, par, parY, high) => { const W = Math.ceil(w + Math.max(0, world - w + margin + 140) * par) + 40, s = new Surf(W, high + 70); me[name](s, high); return { s, par, parY, up: high, name }; };
  const layers = [plane('far', 0.12, 0.25, 210), plane('mid', 0.3, 0.42, 130), plane('near', 0.58, 0.68, 100)];
  const gt = Math.max(60, h - gy + 24), g = new Surf(world + 900, gt + 6); me.ground(g, 6, me);
  const clouds = Array.from({ length: Math.ceil(w / 100) + 2 }, (_, i) => ({ s: cloud([92, 60, 124, 46, 76][(i + S.r) % 5], me.cloud, i + S.r), x: ((i + hash(i, S.r) * 0.8) / (Math.ceil(w / 100) + 2)) * (w + 160), y: 0.04 + hash(i, S.r, 7) * 0.5, v: 2 + hash(i, 4) * 5, par: 0.05 + (i % 3) * 0.03 }));
  return { id, sky, up, margin, layers, land: up ? landscape(id, w, h, world, me) : null, ground: { s: g, x0: -420, top: 6 }, clouds, live: me.live, grass: me.grass, soil: me.soil, tint: [me.sky[Math.max(1, me.sky.length - 3)], me.sky[me.sky.length - 1]], blades: me.blades, night: !!me.night, w, h, gy, sun: { x: sx, y: sy - up } };
}
const S7 = (id) => ['prairie', 'paris', 'cairo', 'kyoto', 'reykjavik', 'storm'].indexOf(id);

/** The sky carries on upwards: blue thins to violet, then black, with more stars the higher you get. */
function heavens(low, from, up, seed) {
  const { w } = low, s = new Surf(w, low.h + up), V = hex('#2b1f6e'), K = hex('#07040f'), r = [K, mix(K, V, 0.45), mix(K, V, 0.85), mix(V, from, 0.3), mix(V, from, 0.62), mix(V, from, 0.86), from], q = rng(77 + seed);
  s.paint(0, 0, w, up, (x, y) => dith(r, (y / up) ** 0.9, x, y, 0.5)); s.buf.set(low.buf, up * w);
  for (let i = 0; i < (w * up) / 210; i++) { const y = Math.floor(q() ** 1.7 * up * 0.86), x = q.int(0, w), b = q(), c = hex(b > 0.8 ? '#ffffff' : b > 0.45 ? '#b9c4ff' : '#7a6fc0'); s.px(x, y, c); if (b > 0.965) for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s.px(x + a, y + d, hex('#8f8be0')); }
  // a ringed planet and a small cratered moon, somewhere to aim for
  const px = w * (0.24 + ((seed * 0.37) % 0.5)), py = up * 0.2, C = [H(['#8a3f5c', '#c8627a', '#f0a08a', '#ffd9a8']), H(['#2a5a8a', '#4a94b8', '#8fd0cf', '#dcf8e0']), H(['#7a4a9a', '#a874c4', '#d8a8e4', '#f8dcff'])][seed % 3], p = new Pen(s), ring = (front) => s.paint(px - 34, py - 16, px + 34, py + 16, (x, y) => { const u = (x + 0.5 - px) * 0.97 + (y + 0.5 - py) * 0.24, v = (y + 0.5 - py) * 0.97 - (x + 0.5 - px) * 0.24, d = Math.hypot(u / 30, v / 7); return d < 1 && d > 0.7 && v > 0 === front ? (d > 0.86 ? C[3] : C[2]) : 0; });
  ring(false); p.oval(px, py, 13, 13, C); s.paint(px - 13, py - 13, px + 13, py + 13, (x, y) => (Math.hypot(x + 0.5 - px, y + 0.5 - py) < 12.4 && Math.sin((y - py) * 0.9 + (x - px) * 0.12) > 0.72 ? mix(s.get(x, y), C[0], 0.35) : 0)); ring(true);
  const mx = (px + w * 0.45) % w, my = up * 0.44; p.oval(mx, my, 8, 8, H(['#5a5a80', '#8b91ad', '#c1cad6', '#f4f8f7'])); for (const [a, b, c] of [[-2, -2, 2], [3, 2, 1.6], [-1, 4, 1.2]]) s.disc(mx + a, my + b, c, hex('#8b91ad')); return s;
}
/** What the country looks like from high up: fields, rivers and towns running back to a hazy horizon. */
function landscape(id, w, h, world, me) {
  const H0 = Math.round(Math.max(92, h * 0.27)), W = Math.ceil(w + world * 0.1) + 60, s = new Surf(W, H0), haze = me.sky[me.sky.length - 1], sea = id === 'storm', G = me.grass, D = me.soil, water = sea ? H(['#1b2a55', '#28406f', '#3f6288', '#86a3ac']) : id === 'reykjavik' ? H(['#1c3a78', '#2c5a9c', '#4a86c0', '#8fc4e4']) : H(['#2a6aa8', '#3f8fc8', '#6cb8e0', '#c0ecf4']);
  for (let y = 0; y < H0; y++) {
    const d = y / H0, row = Math.floor(Math.sqrt(y + 0.5) * 1.15), y0 = (row / 1.15) ** 2, cell = 9 + y0 * 0.62, off = hash(row, 5) * cell, fog = clamp(1 - d * 1.9) ** 1.4 * 0.86;
    for (let x = 0; x < W; x++) {
      const u = (x + off + (y - y0) * 0.7) / cell, i = Math.floor(u), n = hash(i, row, 9), edge = u - i < 1.3 / cell || y - y0 < 1; let c;
      const land = fbm2(x * 0.012 + 3, d * 2.2, 21 + S7(id)), riv = Math.abs(x - W * 0.3 - Math.sin(d * 5 + 1) * 60 * d - ((Math.round(x / 420) * 420 - W * 0.3) | 0)) < 1 + d * 13;
      if (sea ? land < 0.56 : id === 'reykjavik' ? land < 0.36 : riv && id !== 'prairie') c = dith(water, 0.42 + (Math.sin(x * 0.14 + y * 1.9) > 0.9 ? 0.5 : 0), x, y, 0.4);
      else if (sea && land < 0.575) c = hex('#f0d9a0');
      else { c = n > 0.86 ? D[3] : n > 0.6 ? G[3] : n > 0.3 ? G[2] : n > 0.14 ? G[4] : G[1]; if (edge) c = G[0]; else if (n > 0.6 && n < 0.86 && (y + i) % 3 === 0) c = G[2]; const t = hash(x >> 1, y >> 1, 31); if (t > 0.985) c = id === 'paris' || id === 'kyoto' || id === 'reykjavik' ? hex(['#ffd9cf', '#f7694a', '#fff1d2'][Math.floor(n * 3)]) : G[0]; }
      s.buf[y * W + x] = fog > 0.02 ? mix(c, haze, Math.round(fog * 10) / 10) : c;
    }
  }
  for (let x = 0; x < W; x++) { const k = Math.floor(noise1(x * 0.05, 3) * 3); for (let y = 0; y < k; y++) s.buf[y * W + x] = 0; } return s;
}
