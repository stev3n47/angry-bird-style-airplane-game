// The long haul: one throw, then stay up. The world streams past through all six places, and whatever
// is underneath when you come down decides how the flight goes on. One pixel is one metre.
import { Sim, DT, SLING, POINTS } from './sim.js';
import { build } from './build.js';
import { PLACES } from './levels.js';
import { rng } from '../gfx/raster.js';

export const STAGE = 6000, LAP = STAGE * 6;                // metres of each place, and once round the world
const G = 160, REST = 9, SEE = 3000;                       // gravity, the plane's belly, how far ahead the world exists
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Everything you can come down on. w, h: size in metres. pay: what resting there does to the winnings.
export const SITES = {
  soft:   { w: 64,  h: 24, does: 'Soft bounce',                pay: 1.5 },
  castle: { w: 96,  h: 38, does: 'Big bounce',                 pay: 1.2 },
  runway: { w: 380, h: 0,  does: 'Refuel. Stop here for double', pay: 2 },
  lake:   { w: 300, h: 0,  does: 'Come in flat and skip',      pay: 1.3 },
  shed:   { w: 58,  h: 28, does: 'Blasts you onward',          pay: 1.2 },
  belt:   { w: 120, h: 22, does: 'Flings you forward',         pay: 1.2 },
  fort:   { w: 150, h: 0,  does: 'Smash it for coins',         pay: 1.4 },
  geyser: { w: 40,  h: 0,  does: 'Free lift, if it blows',     pay: 1 },
  glue:   { w: 130, h: 0,  does: 'Stops you dead',             pay: 1 },
};
const SOFT = { prairie: 'Haystack', paris: 'Café awning', cairo: 'Carpet pile', kyoto: 'Futon stack', reykjavik: 'Snowdrift', storm: 'Hammock' };
const LAKE = { prairie: 'Duck pond', paris: 'The Seine', cairo: 'Oasis', kyoto: 'Koi pond', reykjavik: 'Hot spring', storm: 'Lagoon' };
export const siteName = (kind, place) => ({ soft: SOFT[place], lake: LAKE[place], castle: 'Bouncy castle', runway: 'Runway', shed: 'Fireworks shed', belt: 'Baggage belt', fort: 'Gremlin fort', geyser: 'Geyser', glue: 'Glue pit', field: 'Open field' })[kind];
//             soft castle runway lake shed belt fort geyser glue
const ODDS = { prairie: [26, 14, 11, 14, 8, 10, 12, 0, 6], paris: [18, 16, 11, 18, 9, 10, 14, 0, 8], cairo: [16, 12, 10, 10, 20, 10, 16, 0, 10], kyoto: [18, 14, 10, 16, 10, 12, 14, 0, 11], reykjavik: [16, 11, 10, 12, 8, 10, 14, 20, 12], storm: [14, 13, 10, 18, 12, 11, 16, 0, 16] };
const KINDS = ['soft', 'castle', 'runway', 'lake', 'shed', 'belt', 'fort', 'geyser', 'glue'];
const WELCOME = [[470, 'soft'], [760, 'castle'], [1230, 'runway'], [1790, 'lake'], [2230, 'belt'], [2580, 'fort'], [2990, 'shed']];
const BITS = { prairie: ['post', 'plank', 'crate', 'big'], paris: ['gpost', 'gplank', 'crate', 'big'], cairo: ['post', 'plank', 'scube', 'sbig'], kyoto: ['post', 'plank', 'crate', 'big'], reykjavik: ['ipost', 'iplank', 'icube', 'ibig'], storm: ['post', 'plank', 'scube', 'big'] };

/** One slice of flying. Wings only ever turn you, so height and speed trade honestly: dive to go fast, pull to turn it into height. */
export function air(q, S, c, dt) {
  let sp = Math.hypot(q.vx, q.vy) || 1, an = Math.atan2(q.vy, q.vx); const thin = clamp((-q.y - 3400) / 2600, 0, 0.92), can = clamp(sp / 190, 0.2, 1.15) * (1 - thin * 0.7); let turn = 0, work = 0;
  if (!c.dive) turn -= ((S.lift * clamp((sp / 240) ** 2, 0, 1.7) * (1 - thin) * G) / Math.max(sp, 70)) * clamp((an + 0.35) / 0.35, 0, 1);
  if (c.pull && an > -1.15) { work = S.turn * can * (c.burn || c.rocket ? 1 : 0.55); turn -= work; if (!c.burn && !c.rocket) work *= 7; }
  if (c.dive && an < 1.3) { work = S.turn * 1.25 * can; turn += work; }
  an += turn * dt; sp -= sp * (S.drag + work * 0.05) * dt + (sp > 460 ? (sp - 460) * 0.55 * dt : 0);
  if (c.burn && sp < S.cap) sp = Math.min(S.cap, sp + S.thrust * 16 * (1 - thin * 0.5) * dt); if (c.rocket) sp = Math.min(980, sp + (S.push + G) * dt);
  q.vx = Math.cos(an) * sp; q.vy = Math.sin(an) * sp + G * dt;
}

export class Run extends Sim {
  // level: { place, seed, best: { d, h } }
  _ground() { // runs before anything else in the parent
    const l = this.level; this.haul = true; this.from = PLACES.findIndex((p) => p.id === l.place); this.R = rng(l.seed || 1); this.sites = []; this.air = []; this.tiles = []; this.stage = 0; this.made = 420; this.lift = 520; this.n = 0; this.kind = null; this.top = 0; this.far = 0; this.chain = 0; this.ctl = { pull: false, dive: false }; this.best = l.best || { d: 0, h: 0 }; this.km = 1; this.hm = 1; this.look = 0; this.goal = null;
  }
  constructor(level, stats) { super({ planes: 1, width: STAGE, build() {}, ...level }, stats); this._grow(SLING.x); }
  place(x) { return PLACES[(this.from + Math.max(0, Math.floor(x / STAGE))) % PLACES.length].id; }
  siteAt(x, pad = 0) { for (const s of this.sites) if (Math.abs(x - s.x) < s.w / 2 + pad) return s; return null; }
  get dist() { return Math.round(this.far); }

  // ---- the world, made just ahead of you --------------------------------------------------------------
  _grow(x) {
    while (this.tiles.length * 1600 < x + SEE + 1600) { const i = this.tiles.length; this.tiles.push(this.world.box({ x: -800 + i * 1600 + 800, y: 60, w: 1600, h: 120, fixed: true, friction: 0.9, bounce: 0, data: { kind: 'ground' } })); }
    while (this.made < x + SEE) this._site(); while (this.lift < x + SEE - 400) this._sky();
    const old = x - 900, keep = (l, f) => { for (let i = l.length - 1; i >= 0; i--) if (l[i].x < old) { f?.(l[i]); l.splice(i, 1); } };
    keep(this.sites); keep(this.air); keep(this.coins); keep(this.geysers); keep(this.clouds); for (let i = this.gusts.length - 1; i >= 0; i--) if (this.gusts[i].x + this.gusts[i].w < old) this.gusts.splice(i, 1);
    keep(this.blocks, (b) => { b.data.gone = true; this.world.remove(b); }); keep(this.gremlins, (b) => { b.data.gone = true; this.world.remove(b); });
  }
  _site() {
    const R = this.R, x = this.made, st = Math.floor(x / STAGE), into = x - st * STAGE, id = this.place(x); let kind, at = x;
    if (into > STAGE - 700 && this.kind !== 'king') { kind = 'king'; at = st * STAGE + STAGE - 520; }
    else if (into > STAGE - 700) { this.made = (st + 1) * STAGE + 420; this.kind = null; return; }
    else if (!this.from && x < 3100 && this.n < WELCOME.length) [at, kind] = WELCOME[this.n];
    else { const o = ODDS[id]; do { let q = R() * o.reduce((a, b) => a + b, 0); kind = KINDS[o.findIndex((w) => (q -= w) < 0)]; } while (kind === this.kind); }
    this.n++; this.kind = kind; const T = SITES[kind === 'king' ? 'fort' : kind], w = kind === 'lake' ? R.int(230, 400) : kind === 'glue' ? R.int(90, 150) : kind === 'king' ? 210 : T.w; if (at === x && kind !== 'king') at = x + w / 2;
    const s = { kind: kind === 'king' ? 'fort' : kind, king: kind === 'king', x: Math.round(at), w, h: T.h, place: id, v: R.int(0, 5), sq: 0, sv: 0, used: false }; this.sites.push(s);
    if (s.kind === 'fort') this._fort(s, id); if (s.kind === 'geyser') this.geysers.push({ x: s.x, h: 260, every: 2.8, hold: 1.7, t: R() * 2.8, on: false });
    this.made = s.x + w / 2 + R.range(130, 330) + Math.min(160, x / 400);
  }
  _fort(s, id) {
    const R = this.R, [post, top, cube, big] = BITS[id], x = s.x, p = s.king ? 6 : R.int(0, 4); this.shield = 0.7;
    build(this, { build: (b) => {
      if (p === 0) b.row(x - 48, 2, { post, top, who: ['s', 's'], on: ['case', null] });
      if (p === 1) b.stack(x - 40, big, cube).g('s', x - 40).row(x - 16, 1, { post, top, who: ['m'], on: ['trunk'] }).stack(x + 52, cube).g('s', x + 52);
      if (p === 2) b.stack(x - 30, cube, cube, 'tnt').stack(x + 30, cube, cube).put(top, x, { y: 48 }).g('m', x, { y: 0 }).g('s', x);
      if (p === 3) b.row(x - 24, 1, { post, top, who: ['s'] }).row(x - 24, 1, { post, top, who: ['s'], on: ['case'] });
      if (p === 4) b.stack(x - 44, cube, 'case').g('s', x - 20).put('tnt', x + 2).g('s', x + 24).stack(x + 48, cube, cube).g('s', x + 48);
      if (p === 6) b.stack(x - 32, big, big).stack(x + 32, big, big).g('k', x).put(top, x, { y: 48 }).put('trunk', x).put('tnt', x - 60).g('m', x + 62).stack(x + 86, cube, cube).g('s', x + 86);
    } });
  }
  _sky() {
    const R = this.R, x = this.lift, id = this.place(x), into = x % STAGE; this.lift += 460; if (into < 250 || into > STAGE - 260) return; const arc = (h, n, k) => { const dy = R.range(-40, 40); for (let i = 0; i < n; i++) { const t = i / (n - 1); this.coins.push({ x: x + i * 21, y: -(h + dy * t + k * 4 * t * (1 - t)), i, got: false }); } }, put = (k, h, o) => this.air.push({ k, x: x + R.range(0, 380), y: -h, i: this.n + this.air.length, got: false, ...o });
    if (R() < 0.62) arc(R.range(60, 260), R.int(5, 8), R.range(10, 40)); if (R() < 0.2) put('ring', R.range(90, 420)); if (R() < 0.1) put('can', R.range(80, 460)); if (R() < (id === 'paris' ? 0.26 : 0.12)) put('ball', R.range(110, 380), { c: R.int(0, 2) });
    if (R() < 0.42) arc(R.range(420, 1100), R.int(6, 9), R.range(10, 50)); if (R() < 0.3) put('ring', R.range(520, 1500)); if (R() < 0.16) put('can', R.range(600, 1500)); if (R() < 0.05) put('kit', R.range(200, 900)); if (R() < 0.3) put('case', R.range(900, 1700)); if (R() < 0.42) put('case', R.range(1700, 3600)); if (R() < 0.26) put('ring', R.range(1700, 3400));
    if (R() < (id === 'kyoto' ? 0.16 : 0.07)) this.gusts.push({ x: x + R.range(0, 200), w: 110, y: -820, h: 770, fy: -300 }); if (R() < 0.09) this.gusts.push({ x, w: 1500, y: -R.range(1250, 2100), h: 170, fx: 150, fy: -70 });
    if (x > 2500 && R() < (id === 'storm' ? 0.55 : 0.12)) this.clouds.push({ x: x + 200, x0: x + 200, y: -R.range(150, 620), r: 24, cool: 0 });
  }

  // ---- hands --------------------------------------------------------------------------------------------
  steer(pull, dive) { this.ctl.pull = !!pull; this.ctl.dive = !!dive && !pull; }
  _load() { super._load(); if (this.plane) Object.assign(this.plane, { rockets: this.stats.rockets, rocket: 0, ground: null, skips: 0 }); }
  boost() {
    const p = this.plane; if (!p || p.state !== 'fly' || p.rockets <= 0 || p.rocket > 0.25 || p.t < 0.1) return false; p.rockets--; p.rocket = 0.85;
    if (p.ground || p.vy > 0) { const v = Math.hypot(p.vx, p.vy); this.world.vel(p.body, Math.max(p.vx, v * 0.92, 60), p.ground ? -120 : -v * 0.22); p.ground = null; } this.emit('rocket', { x: p.x, y: p.y, a: p.a, left: p.rockets }); return true;
  }
  throttle() {}

  // ---- flying ---------------------------------------------------------------------------------------------
  _fly(p) {
    const b = p.body, S = this.stats, c = this.ctl; p.t += DT; p.rocket = Math.max(0, p.rocket - DT);
    if (p.ground) return this._roll(p); const q = { vx: b.vx, vy: b.vy, y: p.y }, burn = (c.pull || p.spool > 0) && p.fuel > 0; p.spool = c.pull && !p.pulled ? 0.3 : Math.max(0, (p.spool || 0) - DT); p.pulled = c.pull; // a lit engine burns for a beat, so tapping is not free
    if (burn) { p.fuel = Math.max(0, p.fuel - DT); if (!p.fuel) this.emit('dry', { x: p.x, y: p.y }); } p.burning = burn; p.diving = c.dive;
    air(q, S, { pull: c.pull, burn, dive: c.dive, rocket: p.rocket > 0 }, DT);
    for (const g of this.gusts) if (p.x > g.x && p.x < g.x + g.w && p.y > g.y && p.y < g.y + g.h) { q.vx += (g.fx || 0) * DT; q.vy += (g.fy || 0) * DT; if (!g.hit) { g.hit = 1; this.emit('lift', { x: p.x, y: p.y, jet: !!g.fx }); } }
    for (const g of this.geysers) if (g.on && Math.abs(p.x - g.x) < 24 && p.y > -g.h) { q.vy = Math.min(q.vy - 1500 * DT, 0); if (!g.hit) { g.hit = 1; this.emit('lift', { x: p.x, y: p.y }); } }
    for (const k of this.clouds) if (k.cool <= 0 && Math.hypot(p.x - k.x, (p.y - k.y) * 1.3) < k.r + 10) { k.cool = 1.2; p.fuel = Math.max(0, p.fuel - 0.6); q.vy += 80; q.vx *= 0.84; this.emit('zap', { x: p.x, y: p.y, cx: k.x, cy: k.y }); }
    const s = this.siteAt(p.x + 8), floor = -REST - (s && !s.used ? s.h : 0); if (q.vy >= 0 && p.y + q.vy * DT >= floor) this._land(p, q, s && !(s.used && s.h) ? s : null);
    if (p.ground) q.vy = (-REST - p.y) / DT; if (p.state !== 'fly') return;
    this.world.vel(b, q.vx, q.vy); this._point(p, p.ground ? 0 : Math.atan2(q.vy, q.vx));
    p.still = Math.hypot(q.vx, q.vy) < 26 ? p.still + DT : 0; if (p.still > 0.5) this._down(p, s);
  }
  _point(p, to) { let d = to - p.body.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; this.world.spin(p.body, clamp(d * 14, -14, 14)); }
  /** Down it comes. What it comes down on decides the rest. */
  _land(p, q, s) {
    const v = q.vy, an = Math.atan2(q.vy, q.vx), S = this.stats, at = { x: p.x, y: -(s?.h || 0), v, vx: q.vx, site: s }, push = (vx, vy) => { q.vx = vx; q.vy = vy; p.hits++; }, hit = (sq) => { if (s) { s.sv = sq; } };
    switch (s?.kind) {
      case 'soft': if (q.vx < 120 && v < 160) { hit(4); q.vx = 0; q.vy = 0; this._down(p, s); return; } hit(9); push(q.vx * 0.9, -clamp(110 + v * 0.62, 130, 420)); this.emit('soft', at); return;
      case 'castle': hit(13); push(Math.max(q.vx, 190) + 25, -clamp(230 + v * 0.8, 290, 640)); this.emit('boing', at); return;
      case 'belt': hit(6); push(Math.max(q.vx, 150) + 270, -clamp(190 + v * 0.35, 210, 380)); this.emit('fling', at); return;
      case 'shed': s.used = true; push(Math.max(q.vx, 170) + 190, -470); this.emit('shed', at); return;
      case 'lake': if (q.vx > 110 && an < 0.95) { push(q.vx * 0.9, -clamp(58 + v * 0.55, 70, 300)); p.skips++; this.emit('skip', { ...at, n: p.skips }); return; } q.vx = q.vy = 0; this.emit('splash', at); this._down(p, s); return;
      case 'glue': q.vx = q.vy = 0; hit(5); this.emit('glue', at); this._down(p, s); return;
      case 'runway': if (v < 330 && an < 0.95) { p.ground = 'runway'; if (!s.met) { s.met = 1; this.emit('touch', at); } return; } break;
    }
    p.skips = 0; const steep = an > 1.05, k = steep ? 0.5 : S.keep; // a plain field: it costs you, but it does not have to end you
    if (v < 85 || q.vx < 50) { q.vx *= 0.94; p.ground = 'field'; this.emit('scrape', at); return; } push(q.vx * k, -v * (steep ? 0.26 : 0.4)); this.emit('bump', { ...at, steep });
  }
  _roll(p) {
    const c = this.ctl, b = p.body, s = this.siteAt(p.x + 8), way = s?.kind === 'runway' && p.ground === 'runway'; let vx = b.vx; p.diving = c.dive; p.ground = way ? 'runway' : 'field'; p.burning = c.pull && p.fuel > 0;
    if (way) p.fuel = Math.min(this.stats.fuel, p.fuel + this.stats.fuel * 0.42 * DT); if (p.burning) { p.fuel -= DT * 0.6; vx = Math.min(this.stats.cap, vx + this.stats.thrust * 16 * DT); }
    if (s && !s.used && (s.h || s.kind === 'lake' || s.kind === 'glue')) { p.ground = null; const q = { vx, vy: 60, y: p.y }; this._land(p, q, s); if (p.state === 'fly') this.world.vel(b, q.vx, q.vy); return; }
    const k = c.dive ? 420 : way ? 110 : 210; vx = Math.max(0, vx - k * DT); let vy = (-REST - p.y) / DT; if (Math.abs(vy) > 200) vy = Math.sign(vy) * 200;
    if (p.burning && vx > 165) { p.ground = null; vy = -120; this.emit('off', { x: p.x, y: p.y }); } this.world.vel(b, vx, vy); this._point(p, 0); if (vx < 12) this._down(p, s);
  }
  _down(p, s) { // that is the flight
    if (p.state !== 'fly') return; p.state = 'down'; p.burning = false; p.rocket = 0; const kind = s?.kind || 'field'; this.world.vel(p.body, 0, 0); this.world.setGravity(p.body, kind === 'lake' ? 0 : 1);
    this.end = { kind, place: this.place(p.x), pay: SITES[kind]?.pay || 1, king: s?.king }; this.phase = 'done'; const won = this.coinsWon, d = this.dist, h = Math.round(this.top);
    this.bill = { dist: d, height: h, coins: won, forDist: Math.floor(d / 16), forHeight: Math.floor(h / 4), pay: this.end.pay }; this.bill.total = Math.round((won + this.bill.forDist + this.bill.forHeight) * this.end.pay); this.emit('down', { x: p.x, y: p.y, ...this.end });
  }
  // a fort slows you and rattles you, it does not end you
  _crash(p) { if (p.state !== 'fly' || (p.bonk || 0) > this.t) return; p.bonk = this.t + 0.3; this.emit('bonk', { x: p.x, y: p.y, v: Math.hypot(p.vx, p.vy) }); }
  _passes(a, b) { const pl = a.data?.kind === 'plane' ? a : b.data?.kind === 'plane' ? b : null, o = pl === a ? b : a; if (pl && o.data?.kind === 'ground') return pl.data.plane.state === 'fly'; return super._passes(a, b); }
  _blast(x, y, r, power, why) {
    super._blast(x, y, r, power, why); const p = this.plane; if (p?.state === 'fly') { const d = Math.hypot(p.x - x, p.y - y); if (d < 150) { const k = 1 - d / 190; this.queue.push(() => { if (p.body.raw) this.world.vel(p.body, p.body.vx + 60 * k, Math.min(p.body.vy, 40) - 330 * k); }); p.ground = null; this.emit('kick', { x: p.x, y: p.y }); } }
    for (const s of this.sites) if (s.kind === 'shed' && !s.used && Math.abs(s.x - x) < r + s.w / 2 && y > -80) { s.used = true; this.emit('shed', { x: s.x, y: -s.h, v: 0, site: s }); }
  }

  // ---- time -------------------------------------------------------------------------------------------------
  step() {
    this.t += DT; this.shield = Math.max(0, this.shield - DT); if (this.comboT > 0 && (this.comboT -= DT) <= 0) this.combo = 0; const p = this.plane; p.px = p.x; p.py = p.y; p.pa = p.a;
    for (const g of this.geysers) { g.t = (g.t + DT) % g.every; const on = g.t < g.hold; if (on && !g.on) { g.hit = 0; if (Math.abs(g.x - p.x) < 900) this.emit('geyser', { x: g.x, h: g.h, hold: g.hold }); } g.on = on; }
    for (const c of this.clouds) { c.cool -= DT; c.x = c.x0 + Math.sin(this.t * 0.7 + c.x0) * 16; } for (const s of this.sites) { s.sv += (-s.sq * 210 - s.sv * 9) * DT; s.sq += s.sv * DT; }
    if (p.state === 'fly') this._fly(p); this.world.step(DT); for (const f of this.queue.splice(0)) f();
    if (p.body) { const b = p.body; p.x = b.x; p.y = b.y; p.a = b.a; p.vx = b.vx; p.vy = b.vy; if (p.state === 'fly') this._take(p); }
    for (const b of [...this.bags]) { b.data.t += DT; if (b.data.t > 6 || b.y > 60) this._boom(b); }
    if (p.state === 'fly') this._count(p); if ((this.look -= DT) <= 0) { this.look = 0.25; this._grow(p.x); }
  }
  _take(p) {
    const near = (o, r) => Math.hypot(o.x - p.x, o.y - p.y) < r;
    for (const c of this.coins) { if (c.got || c.x > p.x + 90 || c.x < p.x - 90) continue; if (near(c, 60)) { c.x += (p.x - c.x) * 0.14; c.y += (p.y - c.y) * 0.14; } if (near(c, 23)) { c.got = true; this.coinsWon += POINTS.coin; this.streak = (this.streak || 0) + 1; this.emit('coin', { x: c.x, y: c.y, n: this.streak }); } }
    for (const o of this.air) {
      if (o.got || Math.abs(o.x - p.x) > 60) continue; const e = { x: o.x, y: o.y, i: o.i, c: o.c };
      if (o.k === 'ring') { if ((p.px - o.x) * (p.x - o.x) <= 0 && Math.abs(p.y - o.y) < 34) { o.got = true; o.t = this.t; const v = Math.hypot(p.vx, p.vy), k = (Math.min(820, v + 190)) / v; this.world.vel(p.body, p.vx * k, p.vy * k - 26); this.emit('ring', { ...e, n: ++this.chain }); } else if (p.x > o.x + 30 && !o.miss) { o.miss = 1; this.chain = 0; } }
      else if (o.k === 'ball') { if (near(o, 27)) { o.got = true; this.world.vel(p.body, p.vx + 40, -Math.max(260, Math.abs(p.vy) * 0.7)); this.emit('balloon', { ...e, color: o.c || 0 }); } }
      else if (near(o, 27)) { o.got = true; if (o.k === 'can') { p.fuel = Math.min(this.stats.fuel, p.fuel + this.stats.fuel * 0.35); this.emit('can', e); } else if (o.k === 'kit') { p.rockets++; this.emit('kit', e); } else { this.coinsWon += 25; this.emit('case', e); } }
    }
  }
  _count(p) {
    this.far = Math.max(this.far, p.x - SLING.x); this.top = Math.max(this.top, -p.y - REST); const st = Math.max(0, Math.floor(p.x / STAGE));
    if (st > this.stage) { this.stage = st; this.emit('stage', { place: this.place(p.x), n: st, lap: st % 6 === 0 }); }
    if (this.best.d > 300 && !this.beatD && this.far > this.best.d) { this.beatD = true; this.emit('record', { what: 'far', x: p.x, y: p.y }); } if (this.best.h > 150 && !this.beatH && this.top > this.best.h) { this.beatH = true; this.emit('record', { what: 'high', x: p.x, y: p.y }); }
    if (this.far >= this.km * 1000) { this.emit('km', { n: this.km, x: p.x, y: p.y }); this.km++; } if (this.top >= this.hm * 500) { this.emit('hm', { n: this.hm * 500, x: p.x, y: p.y }); this.hm++; }
  }
  /** Where it comes down if you let go now, and on what. */
  predict() {
    const p = this.plane; if (!p || p.state !== 'fly') return null; if (p.ground) return { x: p.x, site: this.siteAt(p.x), pts: [] }; const q = { x: p.x, y: p.y, vx: p.vx, vy: p.vy }, dt = 1 / 20, pts = []; let left = p.rocket;
    for (let i = 0; i < 900; i++) { air(q, this.stats, { rocket: (left -= dt) > 0 }, dt); q.x += q.vx * dt; q.y += q.vy * dt; if (i % 3 === 0) pts.push([q.x, q.y]); const s = this.siteAt(q.x); if (q.vy > 0 && q.y > -REST - (s && !s.used ? s.h : 0)) return { x: q.x, site: s, pts }; }
    return { x: q.x, site: null, pts };
  }
  preview(a, pull, n) { const q = { x: SLING.x, y: SLING.y, vx: Math.cos(a) * this.stats.launch * pull, vy: Math.sin(a) * this.stats.launch * pull }, pts = []; for (let i = 0; i < n; i++) { air(q, this.stats, {}, DT); q.x += q.vx * DT; q.y += q.vy * DT; if (q.y > -6) break; pts.push([q.x, q.y]); } return pts; }
}
