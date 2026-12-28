// The camera and everything it sees. Reads the simulation, never changes it.
import { Surf, Pen, hex, css, clamp, lerp, hash, noise1, TAU, mix, withAlpha, dith } from './raster.js';
import { INK, R } from './palette.js';
import { bakeScene } from './scenery.js';
import { drawPlane, planeSprite } from './plane.js';
import { drawGremlin, RADIUS } from './gremlin.js';
import { blockSprite, MATERIAL, caseRamp } from './blocks.js';
import { FxLayer } from './fx.js';
import { label } from './text.js';
import { SLING, PULL, preview } from '../sim/sim.js';
import { Haul } from './haul.js';

const RAD = Math.PI / 180, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mk = (w, h) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingEnabled = false; return { c, g }; };
const spr = (s) => ({ c: s.canvas(), w: s.w, h: s.h });

// ---- small painted props -------------------------------------------------------------------------
function slingArt() {
  const back = new Surf(56, 76), front = new Surf(56, 76), b = new Pen(back), f = new Pen(front), W = R.wood;
  b.poly([[30, 40], [35, 22], [34, 14], [38, 13], [40, 22], [35, 44]], W); b.poly([[33, 15], [39, 14], [39, 19], [34, 20]], R.cream);
  f.poly([[24, 74], [25, 44], [17, 26], [15, 14], [20, 12], [23, 24], [30, 38], [33, 44], [33, 74]], W, { tex: (u, v) => (Math.sin(v * 0.9 + u * 0.4) > 0.86 ? -0.25 : 0) });
  f.poly([[14, 14], [20, 12], [21, 18], [16, 20]], R.cream); for (const y of [46, 50, 54]) f.poly([[24, y], [34, y - 1], [34, y + 2], [24, y + 3]], R.cream);
  f.poly([[14, 74], [18, 67], [40, 67], [44, 74]], R.stone);
  back.outline(INK); front.outline(INK); return { back: spr(back), front: spr(front) };
}
function balloonArt(i) {
  const [A, B] = [[R.tomato, R.cream], [R.blue, R.yellow], [R.violet, R.cream]][i % 3], s = new Surf(44, 52), p = new Pen(s);
  p.oval(22, 20, 17, 18.5, A); p.poly([[11, 32], [33, 32], [26, 43], [18, 43]], A);
  s.paint(0, 0, 44, 44, (x, y) => { const c = s.get(x, y); if (!c) return 0; const u = (x + 0.5 - 22) / Math.max(2, Math.sqrt(Math.max(1, 1 - ((y - 20) / 24) ** 2)) * 17), k = Math.floor((Math.asin(clamp(u, -1, 1)) / Math.PI + 0.5) * 6); if (k % 2) return 0; const n = A.indexOf(c); return n >= 0 ? B[n] : 0; });
  p.poly([[17, 43], [27, 43], [27, 45], [17, 45]], R.wood[1]); s.outline(INK); return spr(s);
}
function deckArt(w) { const s = new Surf(w + 2, 12), p = new Pen(s); s.rect(1, 2, w, 8, R.plank[2]); s.rect(1, 2, w, 1, R.plank[4]); s.rect(1, 3, w, 1, R.plank[3]); s.rect(1, 9, w, 1, R.plank[0]); for (let x = 5; x < w; x += 7) s.rect(x, 3, 1, 6, R.plank[1]); s.outline(INK); return spr(s); }
function ledgeArt(w, h, sc) { const g = sc.grass, d = sc.soil, s = new Surf(w + 6, h + 12); for (let x = 0; x < w; x++) { const lip = 5 + Math.floor(noise1(x * 0.2, w) * 4), e = Math.min(x, w - 1 - x), cut = e < 3 ? 3 - e : 0; for (let y = cut; y < h + 4; y++) { const n = hash((x + (y >> 3) * 5) >> 3, y >> 3, w), seam = y % 8 === 0 || (x + (y >> 3) * 5) % 13 === 0; s.px(x + 3, y + 3, y - cut < 1 ? g[4] : y - cut < 2 ? g[3] : y < lip ? g[2] : y === lip ? g[1] : e < 2 ? d[1] : seam ? d[1] : n > 0.7 ? d[4] : n < 0.2 ? d[2] : d[3]); } } s.outline(INK); return spr(s); }
function cloudArt(mad) { const s = new Surf(64, 46), p = new Pen(s), C = [hex('#1c1740'), hex('#2f2a5e'), hex('#4a4684'), hex('#7a78b4'), hex('#b4b2de')]; for (const [x, y, r] of [[18, 26, 12], [46, 27, 12], [32, 19, 15], [32, 29, 13], [11, 31, 7], [54, 31, 7]]) p.oval(x, y, r, r * 0.86, C); for (const k of [-1, 1]) { p.oval(32 + k * 7, 23, 5, 5, INK); p.oval(32 + k * 7, 23, 4, 4, hex(mad ? '#fff6a8' : '#ffffff')); p.oval(32 + k * 6, 24, 1.8, 1.8, INK); p.poly([[32 + k * 1, 21], [32 + k * 14, 14], [32 + k * 14, 17], [32 + k * 1, 24]], INK); } p.poly([[25, 32], [39, 32], [36, 35], [28, 35]], INK); s.outline(INK); return spr(s); }
function coinArt() { return [6, 5, 3, 1, 3, 5].map((w, i) => { const s = new Surf(16, 16), p = new Pen(s); p.oval(8, 8, Math.max(1, w), 6, R.gold); if (w > 3) { p.oval(8, 8, w - 2, 4, R.gold[3]); p.poly([[7.4, 5], [9, 5], [9, 11], [7.4, 11]], R.gold[1]); } s.outline(INK); return spr(s); }); }
function bagArt(v) { const s = new Surf(18, 16), p = new Pen(s), c = caseRamp(v); p.poly([[2, 4], [16, 4], [16, 14], [2, 14]], c); s.rect(7, 2, 4, 1, R.wood[1]); s.rect(4, 4, 2, 10, R.wood[1]); s.rect(12, 4, 2, 10, R.wood[1]); s.rect(8, 7, 2, 2, hex('#ffe45c')); s.rect(8, 10, 2, 2, hex('#ffe45c')); s.outline(INK); return s; }
const BIRD = { prairie: ['#1d1433', '#3a3350', '#ffb81f'], paris: ['#6a7aac', '#cfd6ee', '#f7694a'], cairo: ['#ffffff', '#d5dbea', '#1d1433'], kyoto: ['#a164a0', '#f8b3d2', '#ffb81f'], reykjavik: ['#1d1433', '#ffffff', '#f7694a'], storm: ['#dfe3f2', '#a7abd0', '#ffb81f'] };
function birdArt(id) {
  const [a, b, c] = BIRD[id].map(hex), F = {
    stand: ['...aa.', '..aabc', '.aaab.', 'aaabb.', '.aabb.', '..c.c.'], peck: ['......', '..aa..', '.aaaa.', 'aaabab', '.aabbc', '..c.c.'],
    up: ['.a.....', '.aa....', '..aaaab', '..aabbc', '...bb..', '.......'], down: ['.......', '.......', '..aaaab', 'aaaabbc', '.aa....', '.a.....'] };
  return Object.fromEntries(Object.entries(F).map(([k, l]) => { const s = new Surf(9, 8); l.forEach((r, y) => [...r].forEach((q, x) => q !== '.' && s.px(x + 1, y + 1, { a, b, c }[q]))); return [k, spr(s)]; }));
}
const puffs = new Map();
function puff(r, tone) { const k = `${r}|${tone}`; let e = puffs.get(k); if (!e) { const s = new Surf(r * 2 + 2, r * 2 + 2), c = PUFF[tone]; new Pen(s).oval(r + 1, r + 1, r, r, r > 2 ? c : c[3]); e = spr(s); puffs.set(k, e); } return e; }
const PUFF = { smoke: ['#8a84b0', '#b9b5d4', '#dcdcee', '#f6f6ff', '#ffffff'].map(hex), dark: ['#2a2440', '#443c5c', '#665c80', '#8f86a6', '#bcb4cc'].map(hex), dust: ['#8d6a5a', '#b48f72', '#d6b78e', '#eed9b0', '#fff2d4'].map(hex), snow: ['#8fb0dc', '#bcd4f0', '#ddecfb', '#f7fcff', '#ffffff'].map(hex), fire: ['#c8361a', '#f47a24', '#ffb035', '#ffe27a', '#fff8d6'].map(hex), blue: ['#4a7cf0', '#7cc0ff', '#a8dcff', '#dcf4ff', '#ffffff'].map(hex) };

export class View {
  constructor(canvas) {
    this.canvas = canvas; this.g = canvas.getContext('2d', { alpha: false }); this.fx = new FxLayer(); this.scenes = new Map();
    this.cam = { x: 0, y: 0, tx: 0, ty: 0 }; this.trauma = 0; this.shakeT = 0; this.shakeK = 1; this.t = 0; this.parts = []; this.pops = []; this.trail = []; this.old = [];
    this.pl = { s: new Surf(72, 72), ...mk(72, 72) }; this.pl.pen = new Pen(this.pl.s); this.grSprites = new Map();
    this.sling = slingArt(); this.coin = coinArt(); this.ball = [0, 1, 2].map(balloonArt); this.cloudA = [cloudArt(false), cloudArt(true)]; this.bagS = [0, 1, 2, 3].map((v) => bagArt(v)); this.wait = new Map();
    this.ox = 0; this.resize();
  }
  resize() {
    const dpr = window.devicePixelRatio || 1, dw = Math.max(1, Math.round(innerWidth * dpr)), dh = Math.max(1, Math.round(innerHeight * dpr)), tall = dh > dw * 1.05;
    // whole device pixels per art pixel, always
    let k = tall ? Math.round(dw / 400) : Math.min(Math.round(dh / 330), Math.round(dw / 480)); this.k = k = Math.max(1, k);
    this.w = Math.ceil(dw / k); this.h = Math.ceil(dh / k); this.tall = tall;
    this.gy = tall ? Math.round(this.h * 0.7) : this.h - Math.max(46, Math.round(this.h * 0.15));
    const c = this.canvas; c.width = this.w; c.height = this.h; c.style.width = `${(this.w * k) / dpr}px`; c.style.height = `${(this.h * k) / dpr}px`; this.px = k / dpr;
    document.documentElement.style.setProperty('--px', `${this.px}px`); this.g.imageSmoothingEnabled = false;
    this.fx.resize(this.w, this.h); this.scenes.clear(); this.strip = { s: new Surf(this.w, 22), ...mk(this.w, 22) }; this.aur = { s: new Surf(this.w, 150), ...mk(this.w, 150) };
    if (this.place) { if (this.sim?.haul) this.stage(this.place, this.ox); else this.setPlace(this.place, this.world); }
  }
  // screen (css px) <-> world
  toWorld(cx, cy) { return { x: cx / this.px + this.cam.x, y: cy / this.px - this.gy - this.cam.y }; }
  setPlace(id, world = 760, ox = 0, ready = null) { // ox: where in the world this scenery begins
    this.place = id; this.world = world; this.ox = ox; const key = `${id}|${world}`; let sc = ready || this.scenes.get(key); if (sc && !sc.birds) sc.birds = birdArt(id);
    if (!sc) {
      const b = bakeScene(id, this.w, this.h, world, this.gy);
      sc = { ...b, skyC: b.sky.canvas(), L: b.layers.map((l) => ({ ...l, c: l.s.canvas() })), G: b.ground.s.canvas(), Cl: b.clouds.map((c) => ({ ...c, c: c.s.canvas() })), birds: birdArt(id) };
      if (this.scenes.size > 2) this.scenes.clear(); this.scenes.set(key, sc);
    }
    this.sc = sc; this.ledges = new Map(); this.decks = new Map();
    // the living bits: blades of grass, birds, weather
    this.blades = []; const step = 3 / Math.max(0.1, sc.blades); for (let x = -60, i = 0; x < world + 420; x += step * (0.6 + hash(i, 3) * 0.8), i++) this.blades.push({ x: Math.round(x) + ox, h: 3 + Math.floor(hash(i, 1) * 4.6) + (hash(i, 8) > 0.94 ? 3 : 0), p: hash(i, 2) * 9, b: 0, v: 0, f: hash(i, 8) > 0.965 ? 1 + Math.floor(hash(i, 9) * 3) : 0 });
    this.birds = Array.from({ length: (sc.live.birds || 0) * (world > 3000 ? 7 : 1) }, (_, i) => ({ x: ox + 150 + hash(i, 41) * (world - 250) * (i % 2 ? 0.35 : 1), y: 0, mode: 'peck', t: hash(i, 4) * 4, d: hash(i, 5) > 0.5 ? 1 : -1, vx: 0, vy: 0 }));
    this.flies = Array.from({ length: (sc.live.flies || 0) * (world > 3000 ? 5 : 1) }, (_, i) => ({ x: ox + 60 + hash(i, 51) * world * 0.8, y: -14, p: hash(i, 6) * 20, c: ['#fff29a', '#ffa979', '#dfb0ff', '#b5e4ff'][i % 4] }));
    const n = (sc.live.petals || sc.live.snow || sc.live.rain || 0) * (this.w * this.h) / 200000;
    this.motes = Array.from({ length: Math.round(n) }, (_, i) => ({ x: hash(i, 61) * this.w, y: hash(i, 62) * this.h, z: 0.5 + hash(i, 63), p: hash(i, 64) * 9, vx: 0, vy: 0 }));
    this.bolt = 5;
  }
  setSim(sim, hat, form) {
    this.sim = sim; this.hat = hat; this.form = form; this.parts.length = 0; this.pops.length = 0; this.trail = []; this.old = []; this.fx.clear(); this.trauma = 0; if (sim.haul) this.stage(sim.level.place, 0); else this.setPlace(sim.level.place, sim.level.width);
    this.fall = null; this.stripA = 0; this.saidK = null;
    this.hop = null; this.aim = null; this.last = null; this.bandT = 0; this.lookT = 0; this.gr = new Map(); this.free = null; this.grass(-1e9, 0, 0);
  }
  // ---- feedback ----------------------------------------------------------------------------------
  shake(k) { this.trauma = Math.min(1, this.trauma + k * this.shakeK * (still() ? 0.25 : 1)); }
  pop(str, x, y, color = '#ffffff', scale = 1, life = 0.9) { // words never land on top of each other: a new one climbs until it is clear
    const l = label(str, color, scale), hit = (q) => q.t < 0.55 && Math.abs(q.x - x) < (q.l.w + l.w) / 2 + 6 && Math.abs(q.y - y) < (q.l.h + l.h) / 2; for (let i = 0; i < 6; i++) { const q = this.pops.find(hit); if (!q) break; y = q.y - (q.l.h + l.h) / 2 - 1; }
    this.pops.push({ l, x, y, t: 0, life, dx: this.pops.length ? 0 : (Math.random() - 0.5) * 12 });
  }
  dust(x, y, n, tone = 'dust', sp = 40, up = 26) { if (tone === 'dust' && this.place === 'reykjavik') tone = 'snow'; for (let i = 0; i < n; i++) this.parts.push({ k: 'puff', tone, x: x + (Math.random() - 0.5) * 8, y: y - Math.random() * 3, vx: (Math.random() - 0.5) * 2 * sp, vy: -Math.random() * up, r: 2 + Math.random() * 3.4, t: 0, life: 0.4 + Math.random() * 0.5, g: -10, drag: 3 }); }
  chips(e) {
    const r = e.m === 'case' ? caseRamp(e.v) : MATERIAL[e.m].ramp, c = Math.cos(e.a), s = Math.sin(e.a), n = Math.min(26, 6 + (e.w * e.h) / 26), glass = e.m === 'glass' || e.m === 'ice';
    for (let i = 0; i < n; i++) { const u = (Math.random() - 0.5) * e.w, v = (Math.random() - 0.5) * e.h; this.parts.push({ k: 'chip', c: r[1 + Math.floor(Math.random() * 4)], d: r[0], long: !glass && Math.random() > 0.55 ? 3 + Math.random() * 5 : 0, x: e.x + u * c - v * s, y: e.y + u * s + v * c, vx: e.vx * (0.25 + Math.random() * 0.45) + (Math.random() - 0.5) * 110, vy: e.vy * 0.3 - 30 - Math.random() * 110, s: glass ? 1 + (Math.random() > 0.6) : 1 + Math.floor(Math.random() * 3), a: Math.random() * 6, va: (Math.random() - 0.5) * 20, t: 0, life: 0.7 + Math.random() * 0.9, g: 420, drag: 0.4, bounce: true }); }
    if (e.m === 'case') for (let i = 0; i < 7; i++) this.parts.push({ k: 'cloth', c: [R.white[3], R.tomato[3], R.blue[3], R.yellow[3], R.teal[3]][i % 5], x: e.x, y: e.y, vx: e.vx * 0.3 + (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 110, s: 2 + (i % 2), a: Math.random() * 6, va: 5, t: 0, life: 1.8 + Math.random(), g: 130, drag: 1.6 });
  }
  /** Bits of balloon, fluttering down. */
  scraps(x, y, colors) { for (let i = 0; i < 16; i++) this.parts.push({ k: 'cloth', c: hex(colors[i % colors.length]), x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 24, vx: (Math.random() - 0.5) * 190, vy: -20 - Math.random() * 110, s: 2 + (i % 2), a: Math.random() * 6, va: 6, t: 0, life: 1.1 + Math.random(), g: 130, drag: 1.8 }); }
  /** Push the grass near x: a gust from something passing or landing. */
  grass(x, r, f) { for (const b of this.blades) { const d = Math.abs(b.x - x); if (d < r) b.v += (f + Math.sign(b.x - x) * Math.abs(f) * 0.4) * (1 - d / r); } }
  scare(x, y, r) { for (const b of this.birds) if (b.mode !== 'fly' && Math.hypot(b.x - x, (b.y - y) * 0.6) < r) { b.mode = 'fly'; b.d = b.x > x ? 1 : -1; b.vx = b.d * (60 + Math.random() * 60); b.vy = -50 - Math.random() * 50; b.t = 0; } }

  // ---- time --------------------------------------------------------------------------------------
  update(dt, sdt) { // dt: real seconds, sdt: game seconds (0 while frozen)
    this.t += sdt; this.dt = Math.min(0.033, sdt); this.fx.update(sdt); const sim = this.sim, sc = this.sc, p = sim?.plane;
    this.trauma = Math.max(0, this.trauma - dt * 1.7); this.shakeT += dt;
    for (const q of this.parts) {
      q.t += sdt; q.vy += (q.g || 0) * sdt; const d = Math.exp(-(q.drag || 0) * sdt); q.vx *= d; if (q.k !== 'chip') q.vy *= d; q.x += q.vx * sdt; q.y += q.vy * sdt; if (q.a !== undefined) q.a += q.va * sdt;
      if (q.bounce && q.y > -1) { q.y = -1; q.vy *= -0.38; q.vx *= 0.6; q.va *= 0.5; }
      if (q.k === 'cloth') { q.vx += Math.sin(this.t * 6 + q.a) * 60 * sdt; if (q.y > -1) { q.y = -1; q.vx = q.vy = 0; } }
    }
    this.parts = this.parts.filter((q) => q.t < q.life); if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420);
    for (const q of this.pops) q.t += dt; this.pops = this.pops.filter((q) => q.t < q.life);
    // wind: a slow swell plus any gust zone on the level
    const wind = (x) => 0.7 + Math.sin(this.t * 0.9 + x * 0.013) * 0.8 + Math.sin(this.t * 2.3 + x * 0.04) * 0.35 + (sc.id === 'storm' ? 1.9 : 0);
    this.wind = wind; const gusts = sim?.gusts || [];
    if (sdt > 0) {
      const lo = this.cam.x - 20, hi = this.cam.x + this.w + 20;
      for (const b of this.blades) { if (b.x < lo || b.x > hi) continue; let f = wind(b.x) + Math.sin(this.t * 5 + b.p) * 0.35; for (const g of gusts) if (b.x > g.x && b.x < g.x + g.w) f += (g.fx || 0) * 0.02; b.v += (f - b.b) * 60 * sdt; b.v *= Math.exp(-7 * sdt); b.b = clamp(b.b + b.v * sdt * 8, -6, 6); }
      if (p && p.state !== 'sling' && p.y > -60) { this.grass(p.x, 34, clamp(p.vx * 0.012, -5, 5) * sdt * 60 * (1 + p.y / 60) * 0.5); }
      if (p && p.state !== 'sling') this.scare(p.x, p.y, 70);
      for (const b of this.birds) { b.t += sdt; if (b.mode === 'fly') { b.x += b.vx * sdt; b.y += b.vy * sdt; b.vy = lerp(b.vy, -28, sdt); if (b.y < -this.gy - 80 || b.t > 12) { b.mode = 'gone'; b.t = 0; } } else if (b.mode === 'gone') { if (b.t > 7 && (!p || p.state === 'sling')) { b.mode = 'land'; b.x = this.cam.x + 60 + Math.random() * this.w * 0.6; b.y = -120; b.t = 0; } } else if (b.mode === 'land') { b.y += 46 * sdt; b.x += b.d * 22 * sdt; if (b.y >= 0) { b.y = 0; b.mode = 'peck'; } } else if (b.t > 2.4) { b.t = Math.random(); if (Math.random() > 0.6) b.d *= -1; if (Math.random() > 0.5) b.x += b.d * 3; } }
      for (const m of this.motes) {
        const wx = this.cam.x + m.x, w = wind(wx); let gx = 0, gy = 0; for (const g of gusts) if (wx > g.x && wx < g.x + g.w) { gx += (g.fx || 0) * 0.55; gy += (g.fy || 0) * 0.4; }
        if (p && p.state !== 'sling') { const dx = m.x - (p.x - this.cam.x), dy = m.y - (p.y + this.gy + this.cam.y), d = Math.hypot(dx, dy); if (d < 44) { m.vx += (p.vx * 1.4 - dy * 3) * (1 - d / 44) * sdt * 4; m.vy += dx * 5 * (1 - d / 44) * sdt * 4; } }
        m.vx *= Math.exp(-2.4 * sdt); m.vy *= Math.exp(-2.4 * sdt);
        if (sc.live.rain) { m.x -= (110 + w * 14) * m.z * sdt; m.y += 430 * m.z * sdt; }
        else if (sc.live.snow) { m.x += (w * 9 * m.z + Math.sin(this.t + m.p) * 7 + m.vx + gx) * sdt; m.y += (15 * m.z + 5 + m.vy + gy) * sdt; }
        else { m.x += (w * 14 * m.z + Math.sin(this.t * 1.7 + m.p) * 13 + m.vx + gx) * sdt; m.y += (15 * m.z + Math.sin(this.t * 2.3 + m.p) * 9 + m.vy + gy) * sdt; }
        if (m.y > this.h || m.y < -14) { m.y = m.y < 0 ? this.h - 4 : -8; m.x = Math.random() * this.w; } if (m.x < -14) m.x += this.w + 24; if (m.x > this.w + 14) m.x -= this.w + 24;
      }
      if (sc.live.bolts && (this.bolt -= sdt) < 0) { this.bolt = 4 + Math.random() * 7; this.boltX = 60 + Math.random() * (this.w - 120); this.flash = 0.22; }
      this.flash = Math.max(0, (this.flash || 0) - sdt);
    }
    // plane smoke, sparks and streaks
    if (p && p.state !== 'sling' && sdt > 0) {
      const c = Math.cos(p.a), s = Math.sin(p.a);
      this.puffT = (this.puffT || 0) + sdt;
      if (p.state === 'fly' && this.puffT > 0.055) { this.puffT = 0; this.trail.push({ x: p.x - c * 18, y: p.y - s * 18, r: this.trail.length % 3 }); }
      if (p.burning) { const jet = this.form === 5; for (let i = 0; i < 2; i++) this.parts.push({ k: 'puff', tone: Math.random() > 0.35 ? (jet ? 'blue' : 'fire') : 'smoke', x: p.x - c * (17 + Math.random() * 5), y: p.y - s * 17, vx: p.vx * 0.25 - c * 50 + (Math.random() - 0.5) * 26, vy: p.vy * 0.25 - s * 50 + (Math.random() - 0.5) * 26, r: 1.4 + Math.random() * 2.4, t: 0, life: 0.18 + Math.random() * 0.26, g: -20, drag: 2 }); }
      if (p.rocket > 0) for (let i = 0; i < 5; i++) this.parts.push({ k: 'puff', tone: Math.random() > 0.3 ? 'fire' : 'smoke', x: p.x - c * (18 + Math.random() * 12) - s * 8, y: p.y - s * 18 + c * 8, vx: p.vx * 0.3 - c * 120 + (Math.random() - 0.5) * 60, vy: p.vy * 0.3 - s * 120 + (Math.random() - 0.5) * 60, r: 2 + Math.random() * 4.5, t: 0, life: 0.25 + Math.random() * 0.5, g: -20, drag: 2.4 });
      if (p.ground === 'field' && p.state === 'fly' && p.vx > 40 && Math.random() < 0.7) this.dust(p.x - 8, -1, 1, 'dust', 26, 30); else if (p.ground === 'runway' && p.vx > 60 && Math.random() < 0.5) this.parts.push({ k: 'chip', c: hex('#fff29a'), d: hex('#f47a24'), x: p.x - 4, y: -2, vx: -40 - Math.random() * 60, vy: -30 - Math.random() * 60, s: 1, a: 0, va: 0, t: 0, life: 0.3, g: 300, drag: 0 });
      if (this.trail.length > 260) this.trail.splice(0, 60);
      if (p.state === 'crash' && Math.hypot(p.vx, p.vy) > 60 && Math.random() < 0.4) this.parts.push({ k: 'puff', tone: 'dark', x: p.x, y: p.y - 4, vx: (Math.random() - 0.5) * 14, vy: -18, r: 1.5 + Math.random() * 2.6, t: 0, life: 0.5 + Math.random() * 0.4, g: -20, drag: 1.4 });
    }
    if (this.hop) { this.hop.t += dt; if (this.hop.t >= this.hop.d) { this.hop = null; this.bandT = 1; this.onSeat?.(); } }
    this.bandT = Math.max(0, this.bandT - dt * 2.4);
    this._camera(dt);
  }
  _camera(dt) {
    const c = this.cam, sim = this.sim, p = sim?.plane, W = this.w, min = -22, max = Math.max(min, this.world + 40 - W); let k = 6; if (sim?.haul && p) { this._haulCam(p, dt); return; }
    if (this.free) { c.tx = this.free.x; c.ty = 0; k = 14; }
    else if (this.pan) { this.pan.t += dt; const q = clamp((this.pan.t - this.pan.hold) / this.pan.d), e = q < 0.5 ? 4 * q ** 3 : 1 - (-2 * q + 2) ** 3 / 2; c.x = c.tx = lerp(this.pan.from, min, e); c.y = c.ty = 0; if (q >= 1) this.pan = null; return; }
    else if (p && p.state !== 'sling') { c.tx = p.x - W * (this.tall ? 0.42 : 0.36) + clamp(p.vx * 0.12, -20, 46); c.ty = Math.max(0, -p.y - this.gy + 74); k = 9; }
    else if (sim && (sim.phase === 'settle' || sim.phase === 'won' || sim.phase === 'lost')) { c.ty = 0; k = 3; }
    else { c.tx = min; c.ty = 0; k = 4.5; }
    c.tx = clamp(c.tx, min, max); c.x += (c.tx - c.x) * (1 - Math.exp(-k * dt)); c.y += (c.ty - c.y) * (1 - Math.exp(-k * dt));
  }
  intro() { const from = clamp(Math.max(...this.sim.gremlins.map((g) => g.x), 480) - this.w * 0.62, -22, Math.max(-22, this.world + 40 - this.w)); this.cam.x = from; this.cam.y = 0; if (from - -22 < 24 || still()) { this.cam.x = -22; return; } this.pan = { t: 0, hold: 0.7, d: 0.55 + from / 900, from }; }

  // ---- drawing -----------------------------------------------------------------------------------
  draw(al = 1) { if (!this.sc) return; this._scene(al); const p = this.sim?.plane; if (this.sim?.haul) { if (p && !this.quiet) { this._speed(p); this._tape(p); this._strip(p, this.dt || 0); } } else this._scope(al); }
  /** A spyglass on the fort, for when the thing you are aiming at is off the edge of the screen. */
  _scope(al) {
    const { sim, w, gy } = this, far = sim && sim.phase === 'ready' && !this.free && !this.pan && !this.noScope && sim.gremlins.some((b) => b.x > this.cam.x + w - 12), to = far ? 1 : 0;
    this.scopeA = clamp((this.scopeA || 0) + (to > (this.scopeA || 0) ? 0.12 : -0.2)); if (this.scopeA <= 0 || !sim.gremlins.length) return;
    const xs = sim.gremlins.map((b) => b.x), a = Math.min(...xs) - 44, b = Math.max(...xs) + 44, top = Math.max(...sim.gremlins.map((q) => -q.y)) + 46, tall = this.tall, sw = Math.round(clamp(b - a, 130, tall ? w - 24 : w * 0.4)), sh = Math.round(clamp(top + 16, 84, Math.min(gy * 0.5, tall ? 210 : 150))), mid = (a + b) / 2;
    if (!this.sc2 || this.sc2.c.width !== w || this.sc2.c.height !== this.h) this.sc2 = mk(w, this.h); const g = this.g, cam = this.cam, tr = this.trauma; this.g = this.sc2.g; this.cam = { x: mid - w / 2, y: 0 }; this.trauma = 0; this._scene(al, true); this.g = g; this.cam = cam; this.trauma = tr;
    const x = tall ? (w - sw) >> 1 : w - sw - Math.round(20 / this.px), y = Math.round(76 / this.px); g.globalAlpha = this.scopeA; g.fillStyle = '#1d1433'; g.fillRect(x - 4, y - 3, sw + 8, sh + 6); g.fillRect(x - 3, y - 4, sw + 6, sh + 8); g.fillStyle = '#ffcf3d'; g.fillRect(x - 3, y - 3, sw + 6, sh + 6); g.fillStyle = '#d07a16'; g.fillRect(x - 3, y + sh + 1, sw + 6, 2); g.fillStyle = '#1d1433'; g.fillRect(x - 1, y - 1, sw + 2, sh + 2);
    g.drawImage(this.sc2.c, Math.round(w / 2 - sw / 2), gy + 14 - sh, sw, sh, x, y, sw, sh); g.globalAlpha = 1;
  }
  _scene(al, peek = false) {
    const { g, sc, w, h, gy, sim } = this;
    const sh = this.trauma ** 2, ox = Math.round(Math.sin(this.shakeT * 51) * sh * 9), oy = Math.round(Math.sin(this.shakeT * 69) * sh * 7);
    const cx = Math.round(this.cam.x) + ox, cy = Math.round(this.cam.y) + oy; this.cx = cx; this.cy = cy; const X = (x) => Math.round(x - cx), Y = (y) => Math.round(y + gy + cy);
    if (sim?.haul) this._haulBack(cx, cy, X, Y); else {
    // sky
    g.drawImage(sc.skyC, 0, Math.min(0, Math.round(-30 + Math.min(30, cy * 0.12)))); if (sc.live.aurora) this._aurora();
    if (this.flash > 0 && !still() && this.flashOK !== false) { g.globalAlpha = Math.min(0.38, this.flash * 1.8); g.fillStyle = '#b9b5ff'; g.fillRect(0, 0, w, gy + cy); g.globalAlpha = 1; this._bolt(); }
    for (const c of sc.Cl) { const q = c.x + this.t * c.v * (sc.id === 'storm' ? 2.4 : 1), m = w + c.s.w + 40; g.drawImage(c.c, Math.round(((((q - cx * c.par) % m) + m) % m) - c.s.w), Math.round(c.y * gy * 0.9 + cy * 0.2)); }
    for (const l of sc.L) { const lx = Math.round(-20 * l.par - cx * l.par), ly = Math.round(gy - l.up + cy * l.parY) + (l.name === 'near' ? 2 : 0); g.drawImage(l.c, lx, ly); if (l.name === 'mid' && sc.live.mills) this._mill(lx + l.s.w * 0.36, ly + l.up - 36); if (l.name === 'far' && sc.id === 'storm') this._glitter(ly + l.up - 26); }
    }
    this._gusts(X, Y);
    if (sim) this._world(X, Y, al);
    this._parts(X, Y); if (!peek) this.fx.draw(g, cx, cy + gy); this._pops(X, Y);
    if (sim) this._aim(X, Y);
    this._motes();
  }
  _world(X, Y, al) {
    const { g, sim, sc } = this, A = al, lp = (b, k) => b['p' + k] + (b[k] - b['p' + k]) * A;
    // earlier flight, faint, then this one
    for (const [list, a] of [[this.old, 0.45], [this.trail, 0.95]]) { g.globalAlpha = a; for (const q of list) { const e = puff(q.r === 0 ? 2 : 1, 'smoke'); g.drawImage(e.c, X(q.x) - e.w / 2, Y(q.y) - e.h / 2); } g.globalAlpha = 1; }
    for (const l of sim.ledges) { let e = this.ledges.get(l); if (!e) this.ledges.set(l, (e = ledgeArt(l.data.w, l.data.h, sc))); g.drawImage(e.c, X(l.x - l.data.w / 2) - 3, Y(-l.data.h) - 3); }
    if (sim.haul) { this._marks(X, Y); this._sitesBack(X, Y); this._airBack(X, Y); }
    for (const q of sim.geysers) this._geyser(q, X, Y); const lo = this.cam.x - 20, hi = lo + this.w + 40;
    for (const c of sim.coins) if (!c.got && c.x > lo && c.x < hi) { const e = this.coin[Math.floor(this.t * 9 + c.i * 0.8) % 6]; g.drawImage(e.c, X(c.x) - 8, Y(c.y + Math.sin(this.t * 2.6 + c.i * 0.7) * 1.6) - 8); }
    for (const b of sim.balloons) { const d = b.deck, dx = X(lp(d, 'x')), dy = Y(lp(d, 'y')); if (b.alive) { const bx = X(b.x), by = Y(b.y); for (const s of [-1, 1]) this._line(bx + s * 4, by + 24, dx + s * (d.data.w / 2 - 3), dy - 4, INK); g.drawImage(this.ball[b.color % 3].c, bx - 22, by - 20); } let e = this.decks.get(d.data.w); if (!e) this.decks.set(d.data.w, (e = deckArt(d.data.w))); const a = lp(d, 'a'); if (Math.abs(a) < 0.03) g.drawImage(e.c, dx - e.w / 2, dy - 6); else { const p = blockSprite(d.data.w > 40 ? 'plank' : 'beam', 1, 0, a); g.drawImage(p.c, dx - Math.floor(p.ox), dy - Math.floor(p.oy)); } }
    g.drawImage(this.sling.back.c, X(SLING.x) - 36, Y(0) - 74); this._queue(X, Y);
    for (const b of sim.blocks) { const d = b.data, wear = d.hp > d.max * 0.72 ? 0 : d.hp > d.max * 0.36 ? 1 : 2, e = blockSprite(d.type, d.v, wear, lp(b, 'a')); g.drawImage(e.c, X(lp(b, 'x') - e.ox), Y(lp(b, 'y') - e.oy)); }
    for (const b of sim.gremlins) this._gremlin(b, X, Y, lp);
    for (const c of sim.clouds) { const e = this.cloudA[c.cool > 0 ? 1 : 0], j = c.cool > 0.9 ? Math.round(Math.sin(this.t * 60) * 2) : 0; g.drawImage(e.c, X(c.x) - 32 + j, Y(c.y + Math.sin(this.t * 1.6 + c.x0) * 2) - 24); if (Math.random() < 0.02) this.parts.push({ k: 'zap', x: c.x + (Math.random() - 0.5) * 30, y: c.y + 14, t: 0, life: 0.12, vx: 0, vy: 0 }); }
    for (const b of sim.bags) { const s = this.bagS[b.data.v % 4]; if (!s.c) s.c = s.canvas(); const q = Math.round(b.a / (Math.PI / 2)) * (Math.PI / 2); g.save(); g.translate(X(lp(b, 'x')), Y(lp(b, 'y'))); g.rotate(q); g.drawImage(s.c, -9, -8); g.restore(); }
    const p = sim.plane; if (p) this._plane(p, X, Y, lp); if (sim.haul) this._airFront();
    g.drawImage(this.sling.front.c, X(SLING.x) - 36, Y(0) - 74);
    if (Y(0) < this.h + 60) { g.drawImage(sc.G, X(sc.ground.x0 + this.ox), Y(0) - sc.ground.top); this._grass(X, Y); if (sim.haul) { this._sitesFront(X, Y); this._spot(X, Y); } } this._birds(X, Y);
    for (const f of this.flies) { const x = f.x + Math.sin(this.t * 0.5 + f.p) * 30, y = f.y - 8 - Math.sin(this.t * 0.8 + f.p * 2) * 8, o = Math.floor(this.t * 9 + f.p) % 2; g.fillStyle = f.c; const a = X(x), b = Y(y); g.fillRect(a - (o ? 2 : 1), b - 1, o ? 2 : 1, 2); g.fillRect(a + 1, b - 1, o ? 2 : 1, 2); g.fillStyle = '#1d1433'; g.fillRect(a, b - 1, 1, 3); }
  }
  _line(x0, y0, x1, y1, c, w = 1) { const g = this.g, n = Math.max(1, Math.abs(Math.round(x1) - Math.round(x0)), Math.abs(Math.round(y1) - Math.round(y0))); g.fillStyle = css(c); for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, w); }
  _queue(X, Y) { // the next planes, idling by the sling
    const { sim, g } = this, n = sim.planesLeft - (sim.plane?.state === 'sling' ? 1 : 0);
    for (let i = 0; i < n; i++) { const jolly = this.cheer > 0 ? Math.abs(Math.sin(this.t * 9 + i)) * 5 : 0, mood = this.cheer > 0 ? 'glee' : 'cross', blink = (this.t * 0.7 + i * 0.37) % 1 > 0.94, key = `${this.form}|${mood}|${blink}|${Math.floor(this.t * 6) % 4}`; let e = this.wait.get(key); if (!e) { if (this.wait.size > 40) this.wait.clear(); this.wait.set(key, (e = spr(planeSprite(this.form, 1, { mood, blink, spin: 0, prop: (Math.floor(this.t * 6) % 4) / 8 })))); } g.drawImage(e.c, X(38 - i * 46) - 26, Y(-13 - jolly) - 21); }
  }
  _band(x, y, X, Y, front) { // rubber: thinner and hotter as it stretches
    const d = Math.hypot(x - SLING.x, y - SLING.y) / PULL, c = d > 0.85 ? R.tomato : R.wood, w = d > 0.7 ? 2 : 3, wob = this.bandT > 0 && !this.aim ? Math.sin(this.bandT * 40) * this.bandT * 4 : 0;
    const [ax, ay] = front ? [SLING.x - 19, SLING.y - 11] : [SLING.x + 1, SLING.y - 11];
    this._line(X(ax), Y(ay) - 1, X(x), Y(y + wob) - 1, INK, w + 2); this._line(X(ax) + 1, Y(ay), X(x) + 1, Y(y + wob), front ? c[2] : c[1], w);
  }
  _plane(p, X, Y, lp) {
    const { g, pl } = this; let x = lp(p, 'x'), y = lp(p, 'y'), a = lp(p, 'a'), mood = 'cross', spin = 1, lx = 0.7, ly = 0;
    if (p.state === 'sling') {
      spin = 0; x = SLING.x; y = SLING.y; a = -0.12;
      if (this.hop) { const q = clamp(this.hop.t / this.hop.d), e = 1 - (1 - q) ** 2; x = lerp(38, SLING.x, e); y = lerp(-13, SLING.y, q) - Math.sin(q * Math.PI) * 26; a = -Math.sin(q * Math.PI) * 0.5; mood = 'wide'; }
      else if (this.aim) { const j = this.aim.pull > 0.86 ? Math.sin(this.shakeT * 70) * 0.8 : 0; x -= Math.cos(this.aim.a) * this.aim.pull * PULL + j; y -= Math.sin(this.aim.a) * this.aim.pull * PULL; a = this.aim.a; mood = this.aim.pull > 0.55 ? 'strain' : 'cross'; spin = this.aim.pull > 0.3 ? 1 : 0; }
      if (!this.hop) { const c = Math.cos(a), s = Math.sin(a); this._band(x - c * 12, y - s * 12 + 2, X, Y, false); }
    } else if (p.state === 'crash' || p.state === 'down') { mood = 'hurt'; spin = 0; } else if (p.rocket > 0) mood = 'strain'; else if (p.diving) mood = 'strain'; else if (p.burning) mood = 'strain'; else if (p.vy > 150) mood = 'wide';
    const tgt = this.sim.haul ? (this.fall && p.state === 'fly' && p.vy > 40 ? this.fall && { x: this.fall.x, y: 0 } : null) : this.sim.gremlins[0]; if (tgt && p.state !== 'crash') { const q = Math.atan2(tgt.y - y, tgt.x - x) - a; lx = Math.cos(q); ly = Math.sin(q); }
    this.prop = (this.prop || 0) + (spin ? 0.37 : 0.004);
    pl.s.clear(); const X0 = Math.round(x - this.cx), Y0 = Math.round(y + this.gy + this.cy); drawPlane(pl.s, pl.pen, 36, 36, a, 1, this.form, { mood, spin, prop: this.prop, lookX: lx, lookY: ly, blink: p.state === 'sling' && (this.t * 0.6) % 1 > 0.95, throttle: p.burning }); if (p.rockets > 0 || p.rocket > 0) { pl.pen.poly([[-13, 6.5], [3, 6.5], [3, 10.5], [-13, 10.5]], R.tomato); pl.pen.poly([[3, 6.2], [8, 8.5], [3, 10.8]], R.cream); pl.pen.poly([[-15, 5.6], [-11, 6.5], [-11, 10.5], [-15, 11.6]], R.blue); } pl.s.outline(INK);
    if (p.state === 'fly' && this.flashPlane > 0) { this.flashPlane--; for (let i = 0; i < pl.s.buf.length; i++) if (pl.s.buf[i]) pl.s.buf[i] = 0xffffffff; }
    pl.g.putImageData(pl.img || (pl.img = pl.s.image()), 0, 0); g.drawImage(pl.c, X0 - 36, Y0 - 36);
    if (p.state === 'sling' && !this.hop) { const c = Math.cos(a), s = Math.sin(a); this._band(x - c * 12, y - s * 12 + 2, X, Y, true); g.fillStyle = css(R.wood[0]); g.fillRect(X(x - c * 13) - 2, Y(y - s * 13) - 2, 5, 7); }
    if (p.state === 'fly') { // fuel: a small tube under the belly
      const W = 24, f = p.fuel / this.sim.stats.fuel, bx = X0 - 12, by = Y0 + 19, low = f < 0.3 && Math.floor(this.t * 10) % 2; g.fillStyle = '#1d1433'; g.fillRect(bx - 1, by - 1, W + 2, 5); g.fillStyle = '#4d4468'; g.fillRect(bx, by, W, 3); g.fillStyle = low ? '#ffffff' : f < 0.3 ? '#ff6a45' : '#ffcf3d'; g.fillRect(bx, by, Math.round(W * f), 3); g.fillStyle = '#fff29a'; if (!low) g.fillRect(bx, by, Math.round(W * f), 1);
      for (let i = 0; i < p.cargo; i++) { g.fillStyle = '#1d1433'; g.fillRect(bx + i * 6 - 1, by + 5, 6, 5); g.fillStyle = '#ff6a45'; g.fillRect(bx + i * 6, by + 6, 4, 3); }
      for (let i = 0; i < (p.rockets || 0); i++) { const y = by + (p.cargo ? 12 : 5); g.fillStyle = '#1d1433'; g.fillRect(bx + i * 4 - 1, y, 5, 7); g.fillStyle = '#fff1d2'; g.fillRect(bx + i * 4, y + 1, 3, 1); g.fillStyle = '#e0312f'; g.fillRect(bx + i * 4, y + 2, 3, 4); }
    }
  }
  _gremlin(b, X, Y, lp) {
    const { g, sim } = this, d = b.data, p = sim.plane, x = lp(b, 'x'), y = lp(b, 'y'); let q = this.gr.get(b); if (!q) this.gr.set(b, (q = { sq: 0, v: 0, m: 0 }));
    const near = p && p.state !== 'sling' ? Math.hypot(p.x - x, p.y - y) : 1e9, moving = Math.hypot(b.vx, b.vy); q.v += (-q.sq * 260 - q.v * 14) * this.dt; q.sq += q.v * this.dt; if (d.jolt) { d.jolt = 0; q.v += 14; q.m = 0.7; } q.m -= this.dt;
    const mood = q.m > 0 ? 'hurt' : near < 230 || moving > 40 ? 'fear' : sim.phase === 'lost' || this.jeer > 0 || (sim.phase === 'ready' && (this.t * 0.16 + d.seed) % 1 > 0.86) ? 'laugh' : 'idle';
    let lx = -0.8, ly = 0; if (p) { const k = Math.atan2(p.y - y, p.x - x) - b.a; lx = Math.cos(k); ly = Math.sin(k); }
    const bounce = mood === 'laugh' ? Math.abs(Math.sin(this.t * 11 + d.seed)) * 2 : 0, A = Math.round(lp(b, 'a') / (TAU / 40)), S = Math.round(clamp(q.sq + (mood === 'fear' ? Math.sin(this.t * 40) * 0.12 : Math.sin(this.t * 3 + d.seed) * 0.13), -0.6, 0.8) * 5) / 5, wig = Math.round(Math.sin(this.t * 4 + d.seed) * 1.4), bl = (this.t * 0.45 + d.seed) % 1 > 0.95, LX = Math.round(lx * 2) / 2, LY = Math.round(ly * 2) / 2, hurt = d.hp < d.max * 0.6 ? 1 : 0;
    const key = [d.size, mood, A, S, wig, bl, LX, LY, hurt, this.hat].join(); let e = this.grSprites.get(key);
    if (!e) { const r = RADIUS[d.size], W = Math.ceil(r * 4.4), s = new Surf(W, W), pen = (this.grPens ??= new Map()).get(W) || new Pen(s); this.grPens.set(W, pen); pen.s = s; drawGremlin(s, pen, W / 2, W / 2, A * (TAU / 40), d.size, { mood, squash: S, wig, blink: bl, lookX: LX, lookY: LY, hurt, hat: this.hat }); s.outline(INK); e = spr(s); if (this.grSprites.size > 900) this.grSprites.clear(); this.grSprites.set(key, e); }
    g.drawImage(e.c, X(x) - (e.w >> 1), Y(y - bounce) - (e.h >> 1));
  }
  _grass(X, Y) {
    const { s, g: sg, c } = this.strip, col = this.sc.grass, H = s.h; s.clear(); const F = [0, R.tomato[3], R.yellow[3], R.white[3]];
    const cut = this.sim?.haul ? this.sim.sites.filter((q) => q.kind === 'lake' || q.kind === 'runway' || q.kind === 'glue') : null;
    for (const b of this.blades) { const x = X(b.x); if (x < -8 || x > this.w + 8 || cut?.some((q) => Math.abs(b.x - q.x) < q.w / 2 - 2)) continue; for (let j = 0; j < b.h; j++) { const k = (j + 1) / b.h, dx = Math.round(b.b * k * k * (b.h / 5)); s.px(x + dx, H - 2 - j, col[Math.min(4, 1 + Math.floor(k * 3.4))]); if (b.f && j === b.h - 1) { s.px(x + dx - 1, H - 3 - j, F[b.f]); s.px(x + dx + 1, H - 3 - j, F[b.f]); s.px(x + dx, H - 4 - j, F[b.f]); s.px(x + dx, H - 3 - j, R.gold[4]); } } }
    sg.putImageData(this.strip.img?.width === s.w ? this.strip.img : (this.strip.img = s.image()), 0, 0); this.g.drawImage(c, 0, Y(0) - H + 3);
  }
  _birds(X, Y) { const { g, sc } = this; for (const b of this.birds) { if (b.mode === 'gone') continue; const f = b.mode === 'fly' || b.mode === 'land' ? (Math.floor(b.t * 11) % 2 ? 'up' : 'down') : b.t % 1.2 < 0.35 ? 'peck' : 'stand', e = sc.birds[f], x = X(b.x), y = Y(b.y) - 8; if (b.d < 0) { g.save(); g.translate(x + 4, y); g.scale(-1, 1); g.drawImage(e.c, -4, 0); g.restore(); } else g.drawImage(e.c, x - 4, y); } }
  _parts(X, Y) {
    const { g } = this;
    for (const q of this.parts) { const k = q.t / q.life, x = X(q.x), y = Y(q.y);
      if (q.k === 'puff') { const r = Math.max(1, Math.round(q.r * (k < 0.2 ? 0.7 + k * 1.5 : 1 - (k - 0.2) * 0.9))), e = puff(r, q.tone); g.drawImage(e.c, x - r, y - r); }
      else if (q.k === 'zap') { g.fillStyle = '#c8f0ff'; for (let i = 0, a = x; i < 14; i++) { g.fillRect(a, y + i, 1, 1); a += Math.random() > 0.5 ? 1 : -1; } }
      else { if (k > 0.75 && Math.floor(q.t * 24) % 2) continue; if (q.long) { const c = Math.cos(q.a) * q.long * 0.5, s = Math.sin(q.a) * q.long * 0.5; this._line(x - c, y - s + 1, x + c, y + s + 1, q.d); this._line(x - c, y - s, x + c, y + s, q.c); } else { if (q.k === 'chip' && q.s > 1) { g.fillStyle = css(q.d); g.fillRect(x, y + 1, q.s, q.s); } g.fillStyle = css(q.c); g.fillRect(x, y, q.s, q.k === 'cloth' ? 1 + (Math.floor(q.a) & 1) * (q.s - 1) : q.s); } } }
  }
  _pops(X, Y) { const { g } = this; for (const q of this.pops) { const k = q.t / q.life, e = 1 - (1 - Math.min(1, k * 1.6)) ** 3; if (k > 0.8 && Math.floor(q.t * 30) % 2) continue; g.drawImage(q.l.c, Math.round(X(q.x + q.dx * e) - q.l.w / 2), Math.round(clamp(Y(q.y - 10 - e * 24), 4, this.h - 20))); } }
  _coach(X, Y) { // a hand that shows the one gesture the whole game rests on
    if (!this.hand) { const s = new Surf(15, 17), W = hex('#ffffff'), S = hex('#cfd6ee'), m = ['..##.......', '..##.......', '..##.......', '..##.##....', '..##.##.##.', '#.##.##.##.', '##########.', '##########.', '##########.', '.########..', '.########..', '..######...']; m.forEach((r, y) => [...r].forEach((c, x) => c === '#' && s.px(x + 2, y + 2, x > 8 || y > 9 ? S : W))); s.outline(INK); this.hand = spr(s); }
    const g = this.g, T = still() ? 1.1 : this.t % 2.6, k = clamp((T - 0.35) / 0.75), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, a = -0.5, d = e * PULL * 0.9, up = T > 1.6; if (T > 2.1) return;
    if (k > 0.1 && !up) { const pts = this.sim.preview ? this.sim.preview(a, e * 0.9, 40) : preview(this.sim.stats, a, e * 0.9, 40); g.globalAlpha = 0.8; for (let i = 5; i < pts.length; i += 6) { g.fillStyle = '#1d1433'; g.fillRect(X(pts[i][0]) - 1, Y(pts[i][1]) - 1, 4, 4); g.fillStyle = '#ffffff'; g.fillRect(X(pts[i][0]), Y(pts[i][1]), 2, 2); } g.globalAlpha = 1; }
    g.drawImage(this.hand.c, X(SLING.x - Math.cos(a) * d) - 3, Y(SLING.y - Math.sin(a) * d) - (up ? 6 : 1) + (T < 0.3 ? Math.round((0.3 - T) * 20) : 0));
  }
  _aim(X, Y) {
    const { g, sim } = this; if (this.coach && !this.aim && !this.pan && sim.phase === 'ready') this._coach(X, Y); if (this.last && sim.phase === 'ready' && !this.hop) { const a = X(SLING.x - Math.cos(this.last.a) * this.last.pull * PULL), b = Y(SLING.y - Math.sin(this.last.a) * this.last.pull * PULL); g.globalAlpha = 0.75; g.fillStyle = '#ffffff'; for (const d of [-3, -2, 2, 3]) { g.fillRect(a + d, b, 1, 1); g.fillRect(a, b + d, 1, 1); } g.globalAlpha = 1; }
    if (!this.aim || this.aim.pull < 0.12) return; const pts = sim.preview ? sim.preview(this.aim.a, this.aim.pull, 74) : preview(sim.stats, this.aim.a, this.aim.pull, 74), o = Math.floor((this.t * 22) % 6);
    for (let i = 5 + o; i < pts.length; i += 6) { const k = i / 74, s = k < 0.35 ? 3 : k < 0.7 ? 2 : 1, x = X(pts[i][0]), y = Y(pts[i][1]); g.fillStyle = '#1d1433'; g.fillRect(x - 1, y - 1, s + 2, s + 2); g.fillStyle = this.aim.pull > 0.97 ? '#ffe45c' : '#ffffff'; g.fillRect(x, y, s, s); }
  }
  _motes() {
    const { g, sc } = this; if (!this.motes.length) return;
    if (sc.live.rain) { g.fillStyle = '#a5b5e0'; const gy = this.gy + this.cy; for (const m of this.motes) { const L = 3 + Math.floor(m.z * 5); g.globalAlpha = 0.25 + m.z * 0.3; for (let i = 0; i < L; i++) g.fillRect(Math.round(m.x + i * 0.3), Math.round(m.y - i), 1, 1); if (m.y > gy - 8 && m.y < gy + 2) { g.fillRect(Math.round(m.x) - 2, gy - 2, 1, 1); g.fillRect(Math.round(m.x) + 2, gy - 3, 1, 1); } } g.globalAlpha = 1; return; }
    if (sc.live.snow) { for (const m of this.motes) { g.fillStyle = m.z > 1.1 ? '#ffffff' : '#b9d2f2'; const s = m.z > 1.2 ? 2 : 1; g.fillRect(Math.round(m.x), Math.round(m.y), s, s); } return; }
    for (const m of this.motes) { const f = Math.floor(this.t * 6 * m.z + m.p) % 4, x = Math.round(m.x), y = Math.round(m.y); g.fillStyle = m.z > 1 ? '#ffc3d4' : '#f59ab8'; if (f === 0) g.fillRect(x, y, 3, 2); else if (f === 1) { g.fillRect(x, y, 2, 1); g.fillRect(x + 1, y + 1, 2, 1); } else if (f === 2) g.fillRect(x, y, 3, 1); else { g.fillRect(x + 1, y, 2, 1); g.fillRect(x, y + 1, 2, 1); } if (m.z > 1.2) { g.fillStyle = '#ffecf0'; g.fillRect(x, y, 1, 1); } }
  }
  _gusts(X, Y) { // moving air you can read: streaks along the way it blows
    const { g, sim } = this; if (!sim) return;
    for (const z of sim.gusts) { const up = Math.abs(z.fy || 0) > Math.abs(z.fx || 0), n = Math.round((z.w * z.h) / 1500), sp = up ? 130 : 110, dir = Math.sign(up ? z.fy : z.fx); g.fillStyle = '#ffffff';
      for (let i = 0; i < n; i++) { const L = 10 + hash(i, 3) * 20, q = this.t * sp * (0.7 + hash(i, 5) * 0.6) * dir, span = up ? z.h : z.w; let u = (((hash(i, 1) * span + q) % span) + span) % span; const v = hash(i, 2) * (up ? z.w : z.h), e = Math.min(1, Math.min(u, span - u) / 18); g.globalAlpha = 0.5 * e * (0.5 + hash(i, 6) * 0.5); for (let j = 0; j < L; j += 1) { const wv = Math.round(Math.sin((u + j) * 0.09 + i) * 2); if (up) g.fillRect(X(z.x + v) + wv, Y(z.y + u - j * dir), 1, 1); else g.fillRect(X(z.x + u - j * dir), Y(z.y + v) + wv, 1, 1); } } g.globalAlpha = 1; }
  }
  _geyser(q, X, Y) { const { g } = this, x = X(q.x), y = Y(0); g.fillStyle = '#1d1433'; g.fillRect(x - 12, y - 3, 24, 4); g.fillStyle = '#5f9ae0'; g.fillRect(x - 10, y - 2, 20, 2); g.fillStyle = '#c9ecfc'; g.fillRect(x - 6 + Math.round(Math.sin(this.t * 3) * 3), y - 2, 5, 1); const left = q.every - q.t; if (!q.on && left < 0.9 && Math.random() < 0.5) this.parts.push({ k: 'puff', tone: 'blue', x: q.x + (Math.random() - 0.5) * 14, y: -3, vx: 0, vy: -20 - Math.random() * 30, r: 1 + Math.random() * 2, t: 0, life: 0.4, g: 40, drag: 0 }); }
  _mill(x, y) { const { g } = this; x = Math.round(x); y = Math.round(y); for (let i = 0; i < 30; i++) { const w = 1 + Math.floor(i / 9); this._line(x - w, y + i, x - w, y + i, R.white[1]); this._line(x + w, y + i, x + w, y + i, R.white[1]); if (i % 6 === 0) this._line(x - w, y + i, x + w, y + i, R.white[1]); } const a = this.t * 1.7; for (let k = 0; k < 6; k++) { const b = a + (k / 6) * TAU, c = Math.cos(b), s = Math.sin(b); this._line(x + c * 2, y + s * 2, x + c * 11, y + s * 11, R.white[3]); this._line(x + c * 6 - s, y + s * 6 + c, x + c * 11 - s * 2, y + s * 11 + c * 2, R.white[2]); } g.fillStyle = css(R.tomato[2]); g.fillRect(x - 1, y - 1, 3, 3); }
  _glitter(y) { const { g } = this; g.fillStyle = '#ffd98a'; for (let i = 0; i < 40; i++) { const k = (this.t * 0.8 + hash(i, 1) * 5) % 1; if (k > 0.5) continue; const d = hash(i, 2) * 14; g.fillRect(Math.round(this.sc.sun.x + (hash(i, 3 + Math.floor(this.t * 0.8 + hash(i, 1) * 5)) - 0.5) * (24 + d * 5)), Math.round(y + d), 2 + Math.floor(d / 5), 1); } }
  _bolt() { let x = this.boltX; this.g.fillStyle = '#ffffff'; const h = this.gy * 0.62; for (let y = 0; y < h; y++) { this.g.fillRect(Math.round(x), y, y < h * 0.6 ? 2 : 1, 1); x += (hash(y >> 2, Math.floor(this.boltX)) - 0.5) * 3.4; } }
  _aurora() {
    const { s, g: ag, c } = this.aur, w = s.w, H = s.h; if (!still() || !this.aurDone) { this.aurDone = true; s.clear(); const t = this.t;
      for (let x = 0; x < w; x += 2) for (let k = 0; k < 2; k++) { const u = x * 0.006 + k * 3, base = 74 + k * 24 + Math.sin(u * 3 + t * 0.22 + k) * 20 + Math.sin(u * 7.3 - t * 0.16) * 8, a = noise1(x * 0.03 + t * 0.35, k + 5) * noise1(x * 0.009 - t * 0.1, k + 9) * 1.7, L = 22 + noise1(x * 0.05 + t * 0.4, k) * 46; if (a < 0.16) continue; for (let j = 0; j < L; j += 2) { const q = (1 - j / L) ** 1.4 * a * (j < 3 ? 1.4 : 1), y = Math.round(base - j), i = Math.min(3, Math.floor(q * 4.6)); if (i < 1) continue; const col = j / L > 0.5 ? [0, 0x3a1530, 0x55204a, 0x702c62][i] : [0, 0x2c3a0a, 0x4a6412, 0x6e9a26][i]; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) s.px(x + dx, y + dy, (0xff000000 | col) >>> 0); } }
      ag.putImageData(this.aur.img?.width === w ? this.aur.img : (this.aur.img = s.image()), 0, 0); }
    const g = this.g; g.globalCompositeOperation = 'lighter'; g.drawImage(c, 0, Math.round(this.gy * 0.12) + (this.sim?.haul ? this.aurLift || 0 : 0)); g.globalCompositeOperation = 'source-over';
  }
}
Object.assign(View.prototype, Haul);
