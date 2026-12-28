// One flight from first stretch to last gremlin, or to wherever you come down: owns the simulation, the clock, the controls and
// what every event feels like. Knows nothing about menus; it calls out through `on`.
import { Sim, DT, SLING, PULL } from './sim/sim.js';
import { Run, SITES } from './sim/run.js';
import { statsOf, haulOf, planeLevel, formOf } from './sim/stats.js';
import { PLACES } from './sim/levels.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), HAT = Object.fromEntries(PLACES.map((p) => [p.id, p.id]));
const FIRE = ['#1a0a14', '#6e1a12', '#c8361a', '#f47a24', '#ffc23c', '#fff07a', '#ffffff'], GOLD = ['#3d1a05', '#8a3f14', '#d07a16', '#ffb81f', '#ffd23a', '#ffe98a', '#fff6cf', '#ffffff'], YELL = ['BONK!', 'POP!', 'OOF!', 'WHAM!', 'SPLAT!', 'NOPE!'];
const AIM = { lo: -1.42, hi: 0.42, min: 0.16 };           // steepest, shallowest, and the pull that counts as a throw

export class Game {
  constructor(view, audio, save) {
    this.view = view; this.audio = audio; this.save = save; this.on = {}; this.sim = null; this.acc = 0; this.stop = 0; this.slow = 0; this.live = false; this.paused = false; this.held = new Set(); this.ptr = new Map(); this.keyAim = null; this.after = 0; this.demo = false;
    view.onSeat = () => { this.audio.play('seat'); };
    this._bind();
  }
  /** haul: the endless flight. Otherwise a single fort. */
  start(level, { demo = false, intro = true, haul = false } = {}) {
    this.sim?.destroy(); this.level = level; this.demo = demo; const lv = planeLevel(this.save.up);
    this.haul = haul; this.sim = haul ? new Run(level, haulOf(this.save.up)) : new Sim(level, statsOf(this.save.up)); this.diving = new Set(); this.acc = 0; this.stop = 0; this.slow = 0; this.after = 0; this.done = null; this.keyAim = null; this.held.clear(); this.ptr.clear(); this.paused = false; this.live = !demo; this.flew = 0;
    this.view.setSim(this.sim, HAT[level.place], formOf(lv)); this.view.cheer = this.view.jeer = 0;
    if (intro && !demo && !haul) this.view.intro(); else { this.view.pan = null; this.view.cam.x = -22; this.view.cam.y = 0; }
    this.audio.engine(null); this._drain(); this.view.hop = null; this.on.change?.();
  }
  end() { this.live = false; this.audio.engine(null); this.audio.stretch(0); }
  get ready() { return this.live && !this.paused && this.sim?.phase === 'ready' && !!this.sim.plane && !this.view.hop; }
  get flying() { return this.live && !this.paused && this.sim?.plane?.state === 'fly'; }

  // ---- the clock ---------------------------------------------------------------------------------
  /** Freeze the world for a beat. The longest request wins; asks never add up. */
  hold(s) { this.stop = Math.max(this.stop, s); }
  frame(dt) {
    if (!this.sim) return; dt = Math.max(0, dt); // a frame can be stamped earlier than the clock we started from
    let k = 1; if (this.paused) k = 0; else if (this.stop > 0) { this.stop -= dt; k = 0; } else if (this.slow > 0) { this.slow -= dt; k = this.slow > 0.25 ? 0.28 : 0.28 + (0.25 - Math.max(0, this.slow)) * 2.9; }
    const s = dt * k * (this.haul ? 1.25 : 1), v = this.view; // the long haul runs a little quick: it is about speed
    if (!this.demo || k) { this.acc = Math.min(this.acc + s, DT * 6); while (this.acc >= DT) { if (this.haul) this.sim.steer(this.held.size > 0 && this.live, this.diving.size > 0 && this.live); else this.sim.throttle(this.held.size > 0 && this.live); this.sim.step(); this.acc -= DT; this._drain(); } }
    v.cheer = Math.max(0, (v.cheer || 0) - s); v.jeer = Math.max(0, (v.jeer || 0) - s);
    v.update(this.paused ? 0 : dt, s);
    const p = this.sim.plane; this.audio.engine(p && p.state === 'fly' && this.live && !this.paused ? { v: Math.min(620, Math.hypot(p.vx, p.vy)), burn: p.burning || p.rocket > 0, x: this._pan(p.x) } : null);
    if (this.done && !this.paused && (this.after -= dt) <= 0) { const d = this.done; this.done = null; this.live = false; this.on.end?.(d); }
  }
  _pan(x) { return clamp(((x - this.view.cam.x) / this.view.w) * 2 - 1, -0.8, 0.8); }

  // ---- what things feel like -----------------------------------------------------------------------
  _drain() {
    const { sim, view: v, audio: A } = this, fx = v.fx;
    for (const e of sim.events.splice(0)) {
      const pan = e.x === undefined ? 0 : this._pan(e.x);
      switch (e.type) {
        case 'load': if (this.live && sim.used) { v.hop = { t: 0, d: 0.46 }; A.play('hop'); } this.on.change?.(); break;
        case 'launch': {
          v.old = v.trail; v.trail = []; v.last = this.lastAim; v.aim = null; v.free = null; v.pan = null; this.flew = 0;
          v.bandT = 1; v.shake(0.16 + e.pull * 0.22); v.dust(SLING.x - 16, -2, 9, 'dust', 60, 30); v.grass(SLING.x, 70, 9 * e.pull); v.scare(SLING.x, -30, 240); fx.add('poof', SLING.x - Math.cos(e.a) * 8, SLING.y - Math.sin(e.a) * 8, { rate: 1.5 });
          A.stretch(0); A.play('twang', { k: e.pull }); this.on.launch?.(); this.on.change?.(); break;
        }
        // the long haul
        case 'rocket': fx.add('boom', e.x - Math.cos(e.a) * 24, e.y - Math.sin(e.a) * 24, { rate: 1.4 }); v.shake(0.5); this.hold(0.045); v.pop('ROCKET', e.x, e.y - 18, '#ffb58a', 2, 0.8); A.play('rocket'); v.parts.push({ k: 'chip', c: 0xff2f31e0, d: 0xff2c0f5a, long: 9, x: e.x, y: e.y + 8, vx: sim.plane.vx * 0.4, vy: 30, s: 2, a: e.a, va: 9, t: 0, life: 2.6, g: 300, drag: 0.4, bounce: true }); this.on.change?.(); break;
        case 'ring': fx.add('spark', e.x, e.y); v.pop(e.n > 1 ? `BOOST X${e.n}` : 'BOOST', e.x + 20, e.y - 20, '#ffe056', e.n > 2 ? 2 : 1); v.shake(0.24); A.play('ring', { n: e.n, pan }); break;
        case 'can': fx.add('collect', e.x, e.y, { rate: 1.4 }); v.pop('+FUEL', e.x, e.y - 14, '#ffb58a', 2); A.play('can', { pan }); break;
        case 'kit': fx.add('collect', e.x, e.y, { rate: 1.4 }); v.pop('+ROCKET', e.x, e.y - 14, '#ffe056', 2); A.play('buy'); this.on.change?.(); break;
        case 'case': fx.add('collect', e.x, e.y, { rate: 1.4, palette: GOLD }); v.scraps(e.x, e.y - 26, ['#ff6a45', '#fff1d2']); v.pop('+25', e.x, e.y - 14, '#ffe056', 2); A.play('coin', { n: 6, pan }); this.on.change?.(); break;
        case 'soft': { const T = { reykjavik: ['#ffffff', '#c9ecfc'], prairie: ['#ffb81f', '#ffe056'], paris: ['#ff6a45', '#fff1d2'], cairo: ['#e0312f', '#ffcf3d'], kyoto: ['#57aaf5', '#ffffff'], storm: ['#7cc24b', '#1f8a83'] }[e.site.place]; v.scraps(e.x, e.y, T); v.scraps(e.x, e.y, T); v.dust(e.x, e.y, 8, e.site.place === 'reykjavik' ? 'snow' : 'dust', 90, 90); v.pop('POOMF', e.x, e.y - 20, '#fff1d2', 2); v.shake(0.24); this.hold(0.035); A.play('soft', { pan }); break; }
        case 'boing': v.dust(e.x, 0, 8, 'smoke', 90, 30); v.pop('BOING!', e.x, e.y - 22, '#ff9ad0', 3, 1); v.shake(0.38); this.hold(0.06); v.scare(e.x, 0, 400); A.play('boing', { k: clamp(e.v / 400, 0.3, 1), pan }); break;
        case 'fling': fx.add('spark', e.x + 30, e.y - 6); v.pop('FLUNG', e.x + 20, e.y - 22, '#ffe056', 2); v.shake(0.36); this.hold(0.04); A.play('fling', { pan }); break;
        case 'shed': fx.add('plasma', e.x, e.y, { palette: FIRE }); for (let i = 0; i < 4; i++) fx.add('firework', e.x + (i - 1.5) * 74, e.y - 90 - (i % 2) * 46, { delay: 0.06 + i * 0.1 }); v.pop('KABOOM', e.x, e.y - 34, '#ffcf3d', 3, 1.1); v.dust(e.x, 0, 16, 'dark', 130, 90); v.grass(e.x, 190, 13); v.scare(e.x, 0, 700); v.shake(0.85); this.hold(0.09); A.play('blast', { k: 1, pan }); break;
        case 'skip': fx.add('spark', e.x, 0); this._splash(e.x, 8, e.vx); v.pop(e.n > 1 ? `SKIP X${e.n}` : 'SKIP', e.x, -16, '#b5e4ff', Math.min(3, 1 + (e.n >> 1))); v.shake(0.16); if (e.site) e.site.sv = 6; A.play('skip', { n: e.n, pan }); break;
        case 'splash': this._splash(e.x, 26, e.vx * 0.3); v.shake(0.45); this.hold(0.05); A.play('splash', { pan }); break;
        case 'glue': for (let i = 0; i < 18; i++) v.parts.push({ k: 'chip', c: 0xffcc70e0, d: 0xff80247a, x: e.x, y: -2, vx: (Math.random() - 0.4) * 190, vy: -60 - Math.random() * 150, s: 2, a: 0, va: 0, t: 0, life: 0.9, g: 420, drag: 0.4, bounce: true }); v.pop('SPLURT', e.x, -20, '#f8b3d2', 3, 1.1); v.shake(0.5); this.hold(0.07); A.play('glue', { pan }); break;
        case 'touch': v.pop('TOUCHDOWN', e.x + 20, -26, '#ffffff', 2, 1.1); v.dust(e.x - 10, -1, 10, 'smoke', 60, 26); v.shake(0.16); A.play('screech', { pan }); this.on.hint?.('touch'); break;
        case 'off': v.pop('AND GO', e.x, e.y - 18, '#ffe056', 2); v.dust(e.x - 10, -1, 6, 'dust', 50, 24); A.play('whoosh', { pan }); break;
        case 'bump': { const k = clamp(e.v / 420, 0.2, 1); this.hold(0.02 + k * 0.04); v.shake(0.2 + k * 0.34); if (k > 0.4) fx.add('landing', e.x, 0); v.dust(e.x, -1, 9 + k * 9, 'dust', 110, 60); v.grass(e.x, 90, 10 * k); v.scare(e.x, 0, 300); if (e.steep || k > 0.7) v.pop(YELL[Math.floor(Math.random() * YELL.length)], e.x, -18, '#ffffff', 2); A.play('crash', { k, pan }); break; }
        case 'scrape': v.dust(e.x, -1, 8, 'dust', 70, 30); v.grass(e.x, 60, 7); v.shake(0.16); A.play('thud', { m: 'ground', k: 0.7, pan }); break;
        case 'bonk': { const k = clamp(e.v / 420, 0.2, 1); fx.add('spark', e.x + 10, e.y); v.shake(0.2 + k * 0.25); this.hold(0.03); A.play('crash', { k: k * 0.8, pan }); break; }
        case 'kick': v.pop('BOMB JUMP', e.x, e.y - 20, '#ffb58a', 2); break;
        case 'record': fx.add('confetti', e.x, e.y - 10); v.pop(e.what === 'far' ? 'NEW BEST' : 'NEW HEIGHT', e.x, e.y - 34, '#ffe056', 3, 1.5); v.shake(0.2); A.play('combo', { n: 3 }); this.on.record?.(e.what); break;
        case 'hm': v.pop(`${e.n} M UP`, e.x, e.y - 26, '#b5e4ff', 2, 1.1); A.play('combo', { n: Math.min(8, e.n / 500) }); break;
        case 'km': this.on.km?.(e.n); break;
        case 'stage': this.on.stage?.(e); break;
        case 'down': {
          if (this.demo) break; A.engine(null); const p = SITES[e.kind]?.pay || 1; if (e.kind !== 'lake' && e.kind !== 'glue') { v.dust(e.x, -1, 8, 'smoke', 40, 40); fx.add('poof', e.x, e.y); } A.play(p >= 1.4 ? 'won' : 'poof', { pan }); if (p >= 1.4) for (let i = 0; i < 3; i++) fx.add('firework', v.w * (0.3 + i * 0.2), v.gy * (0.4 + (i % 2) * 0.14), { screen: true, delay: 0.1 + i * 0.16 });
          this.done = { haul: true, ...sim.bill, end: e, beatD: !!sim.beatD || !sim.best.d, beatH: !!sim.beatH || !sim.best.h }; this.after = 1.15; break;
        }
        case 'drop': A.play('drop', { pan }); this.on.change?.(); break;
        case 'dry': A.play('dry', { pan }); v.pop('EMPTY', e.x, e.y - 14, '#ffb58a'); this.on.dry?.(); break;
        case 'lift': A.play('whoosh', { pan }); v.pop('LIFT', e.x, e.y - 14, '#b5e4ff', 1); v.shake(0.15); break;
        case 'zap': fx.add('zap', e.x, e.y + 12); v.flashPlane = this.save.opt.flash ? 5 : 0; v.shake(0.42); this.hold(0.06); A.play('zap', { pan }); v.pop('-FUEL', e.x, e.y - 16, '#fff29a'); break;
        case 'crash': {
          const k = clamp(e.v / 380, 0.2, 1); this.hold(0.03 + k * 0.04); v.shake(0.22 + k * 0.3); A.play('crash', { k, pan });
          if (e.y > -26) { fx.add('landing', e.x, 0); v.dust(e.x, -1, 14, 'dust', 110, 60); v.grass(e.x, 80, 9 * k); } else fx.add('spark', e.x + 10, e.y); break;
        }
        case 'thud': if (e.v > 70) { A.play('thud', { m: e.m, k: clamp(e.v / 320, 0.1, 1), pan }); if (e.ground && e.v > 110) { v.dust(e.x, -1, Math.min(7, e.v / 40), 'dust', 46, 20); v.grass(e.x, 26, 4); } else if (e.v > 230 && !e.plane) fx.add('spark', e.x, e.y); } break;
        case 'ouch': A.play('ouch', { pan }); break;
        case 'break': v.chips(e); v.dust(e.x, e.y, 3, 'dust', 40, 24); A.play('break', { m: e.m, k: clamp((e.w * e.h) / 500, 0.3, 1.2), pan, n: e.combo }); v.shake(e.byPlane ? 0.13 : 0.07); if (e.byPlane) this.hold(0.022); if (e.combo > 0 && e.combo % 5 === 0) { v.pop(`${e.combo} HIT`, e.x, e.y - 10, '#ffcf3d', 2, 1); A.play('combo', { n: e.combo / 5 }); } break;
        case 'pop': {
          const king = e.size === 'k', last = !e.left;
          if (king || last || e.combo > 2) fx.add('pow', e.x, e.y - 6, { text: king ? 'BOOM!' : YELL[Math.floor(Math.random() * YELL.length)] }); if (!king) fx.add('poof', e.x, e.y, { rate: 1.2 }); v.pop(`+${e.pts}`, e.x, e.y - 12, '#ffe056', king ? 3 : 2, 1.1); v.shake(king ? 0.6 : 0.3); v.dust(e.x, e.y, king ? 12 : 5, 'smoke', 60, 40);
          A.play('pop', { size: e.size, n: e.combo, pan }); if (king) { v.pop('KING DOWN', e.x, e.y - 34, '#ff9ad0', 2, 1.6); }
          this.hold(last ? 0.13 : king ? 0.11 : 0.05); if (last && this.live) this.slow = 0.75; this.on.change?.(); break;
        }
        case 'blast': fx.add(e.why === 'tnt' ? 'plasma' : 'boom', e.x, e.y, e.why === 'tnt' ? { palette: FIRE } : {}); if (e.why === 'tnt') fx.add('boom', e.x + 8, e.y + 4, { delay: 0.07 }); v.dust(e.x, e.y, 14, 'dark', 90, 70); v.shake(e.why === 'tnt' ? 0.7 : 0.45); v.grass(e.x, 150, 12); v.scare(e.x, e.y, 500); this.hold(0.06); A.play('blast', { k: e.r / 58, pan }); break;
        case 'balloon': { const c = [['#ff6a45', '#fff1d2'], ['#57aaf5', '#ffcf3d'], ['#a96be6', '#fff1d2']][e.color % 3]; fx.add('spark', e.x, e.y); v.scraps(e.x, e.y, c); v.shake(0.16); this.hold(0.03); A.play('balloon', { pan }); break; }
        case 'geyser': fx.add('geyser', e.x, 0, { height: Math.min(150, e.h * 0.62), rate: 5 / (e.hold + 0.9) }); if (Math.abs(e.x - v.cam.x - v.w / 2) < v.w * 0.7) A.play('geyser', { pan }); break;
        case 'coin': fx.add('collect', e.x, e.y, { rate: 1.5, palette: GOLD }); A.play('coin', { n: e.n, pan }); this.on.coin?.(e); this.on.change?.(); break;
        case 'retire': if (!e.away) { fx.add('poof', e.x, e.y); v.dust(e.x, e.y, 6, 'smoke', 40, 30); A.play('poof', { pan }); } else A.play('away'); if (this.sim.gremlins.length) v.jeer = 1.4; this.on.change?.(); break;
        case 'won': {
          if (this.demo) break; v.cheer = 5; A.engine(null); A.play('won'); const cx = v.w / 2;
          for (let i = 0; i < 4; i++) fx.add('firework', cx + (i - 1.5) * v.w * 0.21, v.gy * (0.34 + (i % 2) * 0.14), { screen: true, delay: 0.35 + i * 0.22 });
          this.done = { won: true, stars: e.stars, spare: e.spare, coins: sim.coinsWon }; this.after = 1.5; break;
        }
        case 'lost': if (this.demo) break; v.jeer = 9; A.play('lost'); this.done = { won: false, stars: 0, spare: 0, coins: sim.coinsWon }; this.after = 0.95; break;
      }
    }
  }

  _splash(x, n, vx) { for (let i = 0; i < n * 1.6; i++) this.view.parts.push({ k: 'chip', c: [0xffffffff, 0xfff4d086, 0xffe0a045][i % 3], d: 0xffc0722a, x: x + (Math.random() - 0.5) * 16, y: -2, vx: vx * 0.25 + (Math.random() - 0.5) * 130, vy: -70 - Math.random() * (90 + n * 6), s: 1 + (i % 2), a: 0, va: 0, t: 0, life: 0.6 + Math.random() * 0.4, g: 460, drag: 0.2 }); this.view.dust(x, -2, n / 3, 'snow', 50, 50); }

  // ---- hands ---------------------------------------------------------------------------------------
  _bind() {
    const c = this.view.canvas, V = this.view, grab = () => Math.max(30, 40 / V.px);
    c.addEventListener('pointerdown', (e) => {
      if (!this.live || this.paused) return; this.audio.wake(); const dive = this.haul && this.flying && (e.pointerType === 'mouse' ? e.button === 2 : e.clientX < innerWidth * 0.36); if (e.pointerType === 'mouse' && e.button === 2 && !dive) { this.drop(); return; } if (e.button && !dive) return;
      e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* gone already */ }
      if (this.flying) { this.ptr.set(e.pointerId, { k: 'gas' }); (dive ? this.diving : this.held).add(e.pointerId); return; }
      const w = V.toWorld(e.clientX, e.clientY);
      if (this.ready && ![...this.ptr.values()].some((p) => p.k === 'aim') && Math.hypot(w.x - SLING.x, w.y - SLING.y) < grab()) { V.pan = null; V.free = null; this.keyAim = null; this.ptr.set(e.pointerId, { k: 'aim' }); this._aimAt(w); this.audio.play('grab'); this.on.grab?.(); }
      else if (!this.ptr.size && !this.haul) { V.pan = null; this.ptr.set(e.pointerId, { k: 'look', x: e.clientX, cam: V.cam.x }); }
    });
    c.addEventListener('pointermove', (e) => {
      const p = this.ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { const w = V.toWorld(e.clientX, e.clientY), over = this.ready && Math.hypot(w.x - SLING.x, w.y - SLING.y) < grab(); c.style.cursor = over ? 'grab' : ''; } return; }
      if (p.k === 'aim' && this.ready) { c.style.cursor = 'grabbing'; this._aimAt(V.toWorld(e.clientX, e.clientY)); }
      else if (p.k === 'look') { const lo = -22, hi = Math.max(lo, V.world + 40 - V.w); let x = p.cam - (e.clientX - p.x) / V.px; if (x < lo) x = lo - (lo - x) * 0.25; if (x > hi) x = hi + (x - hi) * 0.25; V.free = { x: clamp(x, lo, hi) }; p.moved = true; }
    });
    const up = (e, cancel) => {
      const p = this.ptr.get(e.pointerId); if (!p) return; this.ptr.delete(e.pointerId); this.held.delete(e.pointerId); this.diving?.delete(e.pointerId); c.style.cursor = '';
      if (p.k === 'aim') this._release(cancel); else if (p.k === 'look') { clearTimeout(this.lookT); this.lookT = setTimeout(() => { if (!this.ptr.size) V.free = null; }, 1100); }
    };
    c.addEventListener('pointerup', (e) => up(e, false)); c.addEventListener('pointercancel', (e) => up(e, true)); c.addEventListener('lostpointercapture', (e) => up(e, true));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { this.held.clear(); this.diving?.clear(); });
  }
  _aimAt(w) {
    const dx = SLING.x - w.x, dy = SLING.y - w.y, d = Math.hypot(dx, dy); let a = Math.atan2(dy, dx); const c = clamp(a, AIM.lo, AIM.hi), off = Math.abs(a - c);
    this._setAim(c, clamp((d * Math.max(0, Math.cos(off))) / PULL, 0, 1));
  }
  _setAim(a, pull) {
    const was = this.view.aim?.pull || 0; this.view.aim = { a, pull }; this.view.last = null; this.audio.stretch(pull);
    if (pull >= 1 && was < 1) this.audio.play('taut'); this.view.bandT = 0;
  }
  _release(cancel) {
    const q = this.view.aim; this.audio.stretch(0); if (!q) return;
    if (cancel || q.pull < AIM.min || !this.ready) { this.view.aim = null; this.view.last = this.lastAim || null; this.view.bandT = 0.7; if (!cancel) this.audio.play('slack'); return; }
    this.lastAim = { ...q }; this.sim.launch(q.a, q.pull); this._drain();
  }
  drop() { if (this.flying && this.sim.drop()) this._drain(); else if (this.flying) this.audio.play('slack'); }

  boost() { if (this.haul && this.flying) { if (this.sim.boost()) this._drain(); else this.audio.play('slack'); } }

  /** Returns true when the key was ours. */
  key(code, down, repeat) {
    if (!this.live || this.paused) return false;
    const gas = code === 'Space' || (code === 'ArrowUp' && this.flying) || (code === 'KeyW' && this.flying);
    if (!down) { if (this.diving?.delete(code) || this.held.delete(code)) return true; if (this.keyAim?.keys.delete(code)) return true; return false; }
    if (this.flying && this.haul) { const f = { Space: 'up', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowRight: 'boost', KeyD: 'boost', KeyX: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost', KeyB: 'drop', Enter: 'drop' }[code]; if (f && !repeat) { if (f === 'up') this.held.add(code); else if (f === 'down') this.diving.add(code); else this[f](); } return !!f; }
    if (this.flying) { if (gas) { if (!repeat) this.held.add(code); return true; } if (['ArrowDown', 'KeyB', 'KeyS', 'Enter'].includes(code)) { if (!repeat) this.drop(); return true; } return false; }
    if (!this.ready) return gas;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) { this.view.pan = null; this.view.free = null; if (!this.keyAim) { this.keyAim = { keys: new Set() }; if (!this.view.aim) { const l = this.lastAim || { a: -0.5, pull: 0.8 }; this._setAim(l.a, l.pull); this.on.grab?.(); } } this.keyAim.keys.add(code); return true; }
    if (code === 'Space' || code === 'Enter') { if (!repeat) { if (this.view.aim) { this.keyAim = null; this._release(false); } else { const l = this.lastAim || { a: -0.5, pull: 0.8 }; this.keyAim = { keys: new Set() }; this._setAim(l.a, l.pull); this.on.grab?.(); } } return true; }
    return false;
  }
  keys(dt) { // arrows nudge the aim while held
    const k = this.keyAim; if (!k || !this.view.aim || !k.keys.size) return; const q = this.view.aim, H = (c) => (k.keys.has(c) ? 1 : 0);
    this._setAim(clamp(q.a + (H('ArrowDown') - H('ArrowUp')) * dt * 0.7, AIM.lo, AIM.hi), clamp(q.pull + (H('ArrowLeft') - H('ArrowRight')) * dt * 0.7, 0, 1));
  }
}
