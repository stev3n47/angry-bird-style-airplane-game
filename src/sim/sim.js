// One flight school level, no pictures: slingshot, flight, forts, gremlins, rules.
// It reports what happened through `events`; the renderer and the sound listen to those.
import { World } from './physics.js';
import { TYPES, MATERIAL } from '../gfx/blocks.js';
import { build } from './build.js';

export const DT = 1 / 60;
export const SLING = { x: 84, y: -46 };
export const PULL = 54;                                    // px of band at full power
const GR = { s: { r: 8, hp: 3.2, mass: 0.9 }, m: { r: 11, hp: 8, mass: 1.7 }, k: { r: 17, hp: 26, mass: 3.6 } };
export const POINTS = { s: 15, m: 25, k: 100, coin: 5, spare: 40 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Sim {
  constructor(level, stats) {
    this.level = level; this.stats = stats; this.events = []; this.t = 0;
    this.world = new World(10);
    this.blocks = []; this.gremlins = []; this.coins = []; this.balloons = []; this.bags = []; this.geysers = []; this.gusts = level.gusts || []; this.clouds = []; this.ledges = [];
    this.planesLeft = level.planes; this.used = 0; this.phase = 'ready'; this.coinsWon = 0; this.combo = 0; this.comboT = 0; this.shield = 0.7; this.queue = [];
    this._ground(); build(this, level);
    this.world.onHit = (a, b, v, nx, ny, x, y) => this._hit(a, b, v, nx, ny, x, y);
    this.world.passes = (a, b) => this._passes(a, b);
    this.width = level.width;
    this._load();
  }
  _ground() { this.world.box({ x: 700, y: 60, w: 4000, h: 120, fixed: true, friction: 0.9, bounce: 0, data: { kind: 'ground' } }); }
  emit(type, o = {}) { o.type = type; this.events.push(o); }
  destroy() { this.world.destroy(); }

  // ---- building blocks -------------------------------------------------------------------------
  addBlock(type, x, y, a = 0, v = 0) {
    const T = TYPES[type], M = MATERIAL[T.m], area = (T.w * T.h) / 256;
    const o = { x, y, a, w: T.w, h: T.h, r: T.w / 2, mass: Math.max(0.12, area * M.dens), friction: M.fric, bounce: M.rest, data: null, adamp: T.round ? 0.8 : 0.3 };
    const b = T.round ? this.world.ball(o) : this.world.box(o);
    const hp = M.hp * Math.sqrt(area);
    b.data = { kind: 'block', type, m: T.m, hp, max: hp, v, body: b }; this.blocks.push(b); return b;
  }
  addGremlin(size, x, y) {
    const G = GR[size], b = this.world.ball({ x, y: y ?? -G.r, r: G.r, mass: G.mass, friction: 0.9, bounce: 0.25, adamp: 4 });
    b.data = { kind: 'gremlin', size, hp: G.hp, max: G.hp, body: b, seed: this.gremlins.length * 1.7 }; this.gremlins.push(b); return b;
  }
  addLedge(x, w, h) { // solid ground that stands up
    const b = this.world.box({ x, y: -h / 2, w, h, fixed: true, friction: 0.9, bounce: 0 }); b.data = { kind: 'ledge', w, h }; this.ledges.push(b); return b;
  }
  /** A deck hung from a balloon. It hovers until the balloon pops. */
  addBalloon(x, y, { deck = 40, color = 0 } = {}) {
    const d = this.world.box({ x, y, w: deck, h: 8, mass: 1.6, friction: 0.9, bounce: 0, gravity: 0, damp: 2.5, adamp: 6 });
    d.data = { kind: 'deck', body: d, w: deck };
    const bl = { x, y: y - 58, r: 17, deck: d, home: { x, y }, color, alive: true, sway: x * 0.013 };
    this.balloons.push(bl); return bl;
  }

  // ---- the plane -------------------------------------------------------------------------------
  _load() {
    if (this.planesLeft <= 0) { this.plane = null; return; }
    this.plane = { state: 'sling', x: SLING.x, y: SLING.y, a: 0, vx: 0, vy: 0, fuel: this.stats.fuel, cargo: this.stats.cargo, throttle: false, body: null, t: 0, still: 0, hits: 0, px: SLING.x, py: SLING.y, pa: 0 };
    this.phase = 'ready'; this.emit('load');
  }
  /** pull: 0..1, a: launch angle (radians, y down, so up is negative) */
  launch(a, pull) {
    const p = this.plane; if (!p || p.state !== 'sling') return false;
    const v = this.stats.launch * clamp(pull, 0, 1);
    p.x = SLING.x; p.y = SLING.y; p.a = a; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.state = 'fly'; p.t = 0;
    p.body = this.world.hull([[-15, -5], [-13, 4], [-2, 8], [10, 7], [16, 2], [16, -3], [9, -9], [-3, -8]], { x: p.x, y: p.y, a, mass: this.stats.mass, friction: 0.5, bounce: 0.18, fast: true, gravity: 0, damp: 0, adamp: 1.2, w: 32, h: 16 });
    p.body.data = { kind: 'plane', plane: p }; this.world.vel(p.body, p.vx, p.vy);
    this.planesLeft--; this.used++; this.phase = 'fly'; this.combo = 0; this.emit('launch', { a, pull }); return true;
  }
  throttle(on) { if (this.plane) this.plane.throttle = !!on; }
  drop() {
    const p = this.plane; if (!p || p.state !== 'fly' || p.cargo <= 0 || p.t < 0.12) return false;
    p.cargo--;
    const b = this.world.box({ x: p.x - Math.sin(-p.a) * 2, y: p.y + 15, w: 14, h: 10, mass: 0.6, friction: 0.7, bounce: 0.1, fast: true });
    b.data = { kind: 'bag', body: b, t: 0, v: this.bags.length + this.used }; this.world.vel(b, p.vx * 0.75, p.vy * 0.4 + 60); this.world.spin(b, 4);
    this.bags.push(b); this.emit('drop', { x: b.x, y: b.y }); return true;
  }
  _fly(p) {
    const b = p.body, S = this.stats; p.t += DT;
    let vx = b.vx, vy = b.vy; let sp = Math.hypot(vx, vy) || 1, ang = Math.atan2(vy, vx);
    const burn = p.throttle && p.fuel > 0;
    if (burn) {
      p.fuel = Math.max(0, p.fuel - DT);
      const lim = -1.05; if (ang > lim) ang = Math.max(lim, ang - S.turn * DT * clamp(sp / 180, 0.4, 1.2));
      sp = Math.min(sp + S.thrust * 16 * DT, 470); vx = Math.cos(ang) * sp; vy = Math.sin(ang) * sp;
      vy += 160 * DT * 0.35;
      if (!p.fuel) this.emit('dry', { x: p.x, y: p.y });
    } else {
      const lift = S.lift * clamp(vx / 230, 0, 1.25);        // wings only work when air goes over them
      vy += 160 * DT * (1 - lift);
    }
    p.burning = burn;
    const drag = 1 - 0.045 * DT; vx *= drag;
    for (const g of this.gusts) if (p.x > g.x && p.x < g.x + g.w && p.y > g.y && p.y < g.y + g.h) { vx += (g.fx || 0) * DT; vy += (g.fy || 0) * DT; p.gust = 1; }
    for (const g of this.geysers) if (g.on && Math.abs(p.x - g.x) < 20 && p.y > -g.h) { vy -= 900 * DT; if (!g.hit) { g.hit = 1; this.emit('lift', { x: p.x, y: p.y }); } }
    for (const c of this.clouds) if (Math.hypot(p.x - c.x, (p.y - c.y) * 1.3) < c.r + 10 && c.cool <= 0) { c.cool = 1.2; p.fuel = Math.max(0, p.fuel - 0.5); vy += 90; vx *= 0.82; this.emit('zap', { x: p.x, y: p.y, cx: c.x, cy: c.y }); }
    if (p.y < -640) vy = Math.max(vy, 0);
    this.world.vel(b, vx, vy);
    let d = Math.atan2(vy, vx) - b.a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    this.world.spin(b, clamp(d * 14, -12, 12));
  }
  _crash(p) { if (p.state !== 'fly') return; p.state = 'crash'; p.burning = false; p.crashT = 0; this.world.setGravity(p.body, 1); this.emit('crash', { x: p.x, y: p.y, v: Math.hypot(p.vx, p.vy) }); }

  // ---- contact rules ---------------------------------------------------------------------------
  /** A strong enough plane goes straight through what it breaks, and pays for it in speed. */
  _passes(a, b) {
    const pl = a.data?.kind === 'plane' ? a : b.data?.kind === 'plane' ? b : null; if (!pl) return false;
    const o = pl === a ? b : a, d = o.data, p = pl.data.plane; if (!d || (d.kind !== 'block' && d.kind !== 'gremlin') || p.state !== 'fly') return false;
    if (d.gone) return true;
    if (Math.abs(o.x - pl.x) > 60 || Math.abs(o.y - pl.y) > 60) return false;
    const nx = o.x - pl.x, ny = o.y - pl.y, n = Math.hypot(nx, ny) || 1;
    // is it really touching? validate also runs for near misses
    if (!this._touch(pl, o)) return false;
    const v = Math.max(((pl.vx - o.vx) * nx + (pl.vy - o.vy) * ny) / n, Math.hypot(pl.vx, pl.vy) * 0.55);
    const dmg = this._force(pl, o, v);
    if (dmg < d.hp) return false;
    d.gone = true; const cost = clamp((d.hp / dmg) * 0.5 * (d.kind === 'gremlin' ? 0.5 : 1), 0.03, 0.5);
    pl.vx *= 1 - cost; pl.vy *= 1 - cost; this.queue.push(() => { if (pl.raw) this.world.vel(pl, pl.vx, pl.vy); });
    this.queue.push(() => this._break(o, dmg, pl.vx, pl.vy, true)); p.hits++;
    return true;
  }
  _touch(pl, o) {
    const c = Math.cos(o.a), s = Math.sin(o.a), hw = o.r && !o.w ? o.r : (o.w || 0) / 2, hh = o.r && !o.w ? o.r : (o.h || 0) / 2;
    const ca = Math.cos(pl.a), sa = Math.sin(pl.a);
    for (const [x, y, r] of [[13, -1, 5], [3, -1, 9], [-9, -1, 6]]) {
      const X = pl.x + x * ca - y * sa - o.x, Y = pl.y + x * sa + y * ca - o.y, u = X * c + Y * s, v = -X * s + Y * c;
      const dx = Math.max(Math.abs(u) - hw, 0), dy = Math.max(Math.abs(v) - hh, 0); if (dx * dx + dy * dy < (r + 2.5) * (r + 2.5)) return true;
    }
    return false;
  }
  _force(a, b, v) {
    const ma = a.fixed ? 1e9 : a.mass, mb = b.fixed ? 1e9 : b.mass, m = 1 / (1 / ma + 1 / mb);
    let k = m * (v / 16);
    const pl = a.data?.kind === 'plane' || b.data?.kind === 'plane'; if (pl) k *= this.stats.punch * 1.9;
    return k;
  }
  _hit(a, b, v, nx, ny, x, y) {
    const A = a.data, B = b.data; if (!A || !B) return;
    const plane = A.kind === 'plane' ? A.plane : B.kind === 'plane' ? B.plane : null, bag = A.kind === 'bag' ? a : B.kind === 'bag' ? b : null;
    if (bag && v > 30) { this.queue.push(() => this._boom(bag)); return; }
    const f = this._force(a, b, v);
    if (plane && plane.state === 'fly' && v > 40) this.queue.push(() => this._crash(plane));
    if (v > 45) this.emit('thud', { x, y, v, f, m: A.m || B.m || (A.kind === 'ground' || B.kind === 'ground' ? 'ground' : 'body'), plane: !!plane, ground: A.kind === 'ground' || B.kind === 'ground' });
    if (this.shield > 0 && !plane) return;
    for (const [s, o] of [[a, b], [b, a]]) {
      const d = s.data; if ((d.kind !== 'block' && d.kind !== 'gremlin') || d.gone) continue;
      const soft = d.kind === 'gremlin' ? 1.0 : 2.2; if (f < soft) continue;
      const dmg = f - soft * 0.6; d.hp -= dmg; d.jolt = 1;
      if (d.hp <= 0) { d.gone = true; const vx = o.vx, vy = o.vy; this.queue.push(() => this._break(s, dmg, vx, vy, !!plane)); }
      else if (d.kind === 'gremlin') this.emit('ouch', { x: s.x, y: s.y, body: s });
    }
  }
  _break(b, dmg, vx, vy, byPlane) {
    if (b.dead) return; const d = b.data, x = b.x, y = b.y;
    this.combo++; this.comboT = 1.6;
    if (d.kind === 'gremlin') {
      this.gremlins.splice(this.gremlins.indexOf(b), 1); const pts = POINTS[d.size]; this.coinsWon += pts;
      this.emit('pop', { x, y, size: d.size, vx: b.vx, vy: b.vy, pts, left: this.gremlins.length, combo: this.combo });
    } else {
      this.blocks.splice(this.blocks.indexOf(b), 1); this.coinsWon += 1;
      this.emit('break', { x, y, a: b.a, w: b.w, h: b.h, m: d.m, v: d.v, block: d.type, vx, vy, byPlane, combo: this.combo });
    }
    this.world.remove(b);
    if (d.m === 'tnt') this._blast(x, y, 58, 30, 'tnt');
    // whatever leaned on it wakes up
    for (const o of this.blocks) if (Math.abs(o.x - x) < 60 && Math.abs(o.y - y) < 60) this.world.wake(o);
    for (const o of this.gremlins) if (Math.abs(o.x - x) < 60 && Math.abs(o.y - y) < 60) this.world.wake(o);
  }
  _boom(b) { if (b.dead) return; const { x, y } = b; this.bags.splice(this.bags.indexOf(b), 1); this.world.remove(b); this._blast(x, y, this.stats.blast, 16 + this.stats.blast * 0.14, 'bag'); }
  _blast(x, y, r, power, why) {
    this.emit('blast', { x, y, r, why });
    for (const o of [...this.blocks, ...this.gremlins, ...this.bags]) {
      const dx = o.x - x, dy = o.y - y, d = Math.max(0, Math.hypot(dx, dy) - Math.min(o.w || o.r, o.h || o.r) / 2); if (d > r || o.dead) continue;
      const k = 1 - (d / r) * 0.7, n = Math.hypot(dx, dy) || 1, kick = (150 * k * power) / 24 / Math.sqrt(Math.max(0.5, o.mass));
      this.world.vel(o, o.vx + (dx / n) * kick, o.vy + (dy / n) * kick - 40 * k); this.world.spin(o, o.va + (dx > 0 ? 3 : -3) * k);
      const e = o.data; if (e.gone) continue;
      if (e.kind === 'bag') continue;
      e.hp -= power * k * (e.kind === 'gremlin' ? 0.8 : 0.75);
      if (e.hp <= 0) { e.gone = true; this.queue.push(() => this._break(o, power, (dx / n) * kick, (dy / n) * kick)); }
    }
    for (const bl of this.balloons) if (bl.alive && Math.hypot(bl.x - x, bl.y - y) < r + bl.r) this._pop(bl);
  }
  _pop(bl) { bl.alive = false; this.world.setGravity(bl.deck, 1); this.world.wake(bl.deck); this.emit('balloon', { x: bl.x, y: bl.y, color: bl.color }); }

  // ---- time ------------------------------------------------------------------------------------
  step() {
    this.t += DT; this.shield = Math.max(0, this.shield - DT);
    if (this.comboT > 0 && (this.comboT -= DT) <= 0) this.combo = 0;
    const p = this.plane;
    if (p) { p.px = p.x; p.py = p.y; p.pa = p.a; }
    for (const g of this.geysers) { g.t = (g.t + DT) % g.every; const on = g.t < g.hold; if (on && !g.on) { g.hit = 0; this.emit('geyser', { x: g.x, h: g.h, hold: g.hold }); } g.on = on; }
    for (const c of this.clouds) { c.cool -= DT; c.x = c.x0 + Math.sin(this.t * 0.7 + c.x0) * 16; }
    if (p?.state === 'fly') this._fly(p);
    for (const bl of this.balloons) {
      if (!bl.alive) continue; const d = bl.deck, ty = bl.home.y + Math.sin(this.t * 1.1 + bl.sway) * 3, tx = bl.home.x + Math.sin(this.t * 0.6 + bl.sway) * 2;
      this.world.vel(d, d.vx + (tx - d.x) * 0.12, d.vy * 0.86 + (ty - d.y) * 0.5); this.world.spin(d, d.va * 0.8 - d.a * 1.2);
      bl.x = d.x + d.a * 20; bl.y = d.y - 58;
      if (p?.body && p.state !== 'sling' && Math.hypot(p.x + Math.cos(p.a) * 8 - bl.x, p.y + Math.sin(p.a) * 8 - bl.y) < bl.r + 9) this._pop(bl);
    }
    this.world.step(DT);
    for (const f of this.queue.splice(0)) f();
    if (p?.body && !p.body.dead) {
      const b = p.body; p.x = b.x; p.y = b.y; p.a = b.a; p.vx = b.vx; p.vy = b.vy;
      for (const c of this.coins) if (!c.got && Math.hypot(c.x - p.x, c.y - p.y) < 21) { c.got = true; this.coinsWon += POINTS.coin; this.emit('coin', { x: c.x, y: c.y, n: ++this.streak || (this.streak = 1) }); }
      if (p.state === 'crash') {
        p.crashT += DT; p.still = Math.hypot(p.vx, p.vy) < 14 ? p.still + DT : 0;
        if (p.still > 0.55 || p.crashT > 5.5) this._retire(p);
      } else if (p.t > 14) this._crash(p);
      if (p.x > this.width + 260 || p.x < -260) this._retire(p, true);
    }
    for (const b of [...this.bags]) { b.data.t += DT; if (b.data.t > 4) this._boom(b); }
    for (const l of [this.blocks, this.gremlins]) for (const b of [...l]) if (b.x > this.width + 420 || b.x < -300 || b.y > 200) { b.data.gone = true; this._break(b, 0, 0, 0); }
    this._rules();
  }
  _retire(p, away) { this.emit('retire', { x: p.x, y: p.y, away: !!away }); this.world.remove(p.body); this.plane = null; this.streak = 0; this.phase = 'settle'; this.settleT = 0; }
  _rules() {
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (!this.gremlins.length) { this.phase = 'won'; this.coinsWon += this.planesLeft * POINTS.spare; this.emit('won', { stars: this.stars(), spare: this.planesLeft }); return; }
    if (this.phase === 'settle') {
      this.settleT += DT; const busy = [...this.blocks, ...this.gremlins].some((b) => b.awake && Math.hypot(b.vx, b.vy) > 16);
      if ((this.settleT > 0.45 && !busy) || this.settleT > 3) { if (this.planesLeft > 0) this._load(); else { this.phase = 'lost'; this.emit('lost'); } }
    }
  }
  stars() { const par = this.level.par || 1; return this.used <= par ? 3 : this.used <= par + 1 ? 2 : 1; }
}

/** The path a launch would take with the engine off, for the aiming dots. */
export function preview(stats, a, pull, steps = 48) {
  const pts = []; let x = SLING.x, y = SLING.y, v = stats.launch * pull, vx = Math.cos(a) * v, vy = Math.sin(a) * v;
  for (let i = 0; i < steps; i++) { const lift = stats.lift * clamp(vx / 230, 0, 1.25); vy += 160 * DT * (1 - lift); vx *= 1 - 0.045 * DT; x += vx * DT; y += vy * DT; if (y > -6) break; pts.push([x, y]); }
  return pts;
}
