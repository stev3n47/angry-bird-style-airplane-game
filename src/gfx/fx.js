// The effects layer. pixelfx draws into one frame the size of the screen; it is shown as two passes:
// its colours over the scene, then its light added on top, so fire and sparks really glow.
import { createFrame, createFx } from '../../vendor/pixelfx/core/index.js';
import * as poof from '../../vendor/pixelfx/fx/spawn/poof.js';
import * as boom from '../../vendor/pixelfx/fx/explosions/small-explosion.js';
import * as pow from '../../vendor/pixelfx/fx/explosions/cartoon-pow.js';
import * as plasma from '../../vendor/pixelfx/fx/explosions/plasma-explosion.js';
import * as firework from '../../vendor/pixelfx/fx/explosions/firework-burst.js';
import * as spark from '../../vendor/pixelfx/fx/impacts/hit-spark.js';
import * as landing from '../../vendor/pixelfx/fx/impacts/heavy-landing.js';
import * as crit from '../../vendor/pixelfx/fx/impacts/crit-hit.js';
import * as collect from '../../vendor/pixelfx/fx/pickups/collect-burst.js';
import * as geyser from '../../vendor/pixelfx/fx/water/geyser.js';
import * as zap from '../../vendor/pixelfx/fx/lightning/zap-hit.js';
import * as confetti from '../../vendor/pixelfx/fx/ui/confetti.js';

const LIB = { poof, boom, pow, plasma, firework, spark, landing, crit, collect, geyser, zap, confetti };
// where each effect's own origin sits relative to the point we hand it (they stand on a floor, we give centres)
const OFF = { poof: 14, spark: 20, collect: 14 };

export class FxLayer {
  constructor() { this.list = []; this.due = 1; }
  resize(w, h) {
    this.w = w; this.h = h; this.f = createFrame(w, h);
    const mk = () => { const c = new OffscreenCanvas(w, h); return { c, g: c.getContext('2d') }; };
    this.col = mk(); this.lit = mk();
    this.colImg = new ImageData(new Uint8ClampedArray(this.f.color.buffer), w, h); this.litImg = new ImageData(new Uint8ClampedArray(this.f.light.buffer), w, h);
    this.box = null;
  }
  add(name, x, y, o = {}) {
    const mod = LIB[name]; if (!mod) return null; if (this.list.length > 15) this.list.shift();
    const { delay = 0, rate = 1, screen = false, ttl, ...opts } = o;
    const fx = createFx(mod, { seed: (Math.random() * 1e6) | 0, ...opts, x: 0, y: 0 });
    const e = { fx, x, y: y + (OFF[name] || 0), delay, rate, screen, ttl, m: mod.meta }; this.list.push(e); if (!delay) this.due = 1; return e;
  }
  clear() { this.list.length = 0; this.due = 1; }
  update(dt) {
    this.due += dt;
    for (const e of this.list) { if (e.delay > 0) { e.delay -= dt; continue; } e.fx.update(dt * e.rate); if (e.ttl && (e.ttl -= dt) <= 0) { e.ttl = 0; e.end = true; } }
    this.list = this.list.filter((e) => !e.end && !e.fx.done());
  }
  draw(g, camX, camY) {
    const { f, w, h } = this;
    // the effects are drawn for 30 frames a second; in between, show the last frame again, moved with the camera
    if (this.due < 0.031 && this.list.length) { if (this.box) this._show(g, this.at[0] - camX, camY - this.at[1]); return; }
    this.due = 0; this.at = [camX, camY];
    if (this.box) { const [x0, y0, x1, y1] = this.box; for (let y = y0; y < y1; y++) { f.color.fill(0, y * w + x0, y * w + x1); f.light.fill(0, y * w + x0, y * w + x1); } this.box = null; }
    let X0 = w, Y0 = h, X1 = 0, Y1 = 0;
    for (const e of this.list) {
      if (e.delay > 0) continue;
      const x = Math.round(e.screen ? e.x : e.x - camX), y = Math.round(e.screen ? e.y : e.y + camY), [sw, sh] = e.m.size, [ox, oy] = e.m.origin, L = Math.max(ox, sw - ox) + 14;
      const a = Math.max(0, x - L), b = Math.max(0, y - oy - 14), c = Math.min(w, x + L), d = Math.min(h, y + sh - oy + 14); if (a >= c || b >= d) continue;
      e.fx.options.x = x; e.fx.options.y = y; e.fx.draw(f);
      X0 = Math.min(X0, a); Y0 = Math.min(Y0, b); X1 = Math.max(X1, c); Y1 = Math.max(Y1, d);
    }
    if (X0 >= X1) return;
    this.box = [X0, Y0, X1, Y1]; const L = f.light;
    for (let y = Y0; y < Y1; y++) for (let i = y * w + X0, n = y * w + X1; i < n; i++) L[i] |= 0xff000000;
    this.col.g.putImageData(this.colImg, 0, 0, X0, Y0, X1 - X0, Y1 - Y0); this.lit.g.putImageData(this.litImg, 0, 0, X0, Y0, X1 - X0, Y1 - Y0);
    this._show(g, 0, 0);
  }
  _show(g, dx, dy) {
    const [x, y, X, Y] = this.box, a = X - x, b = Y - y; dx = Math.round(dx); dy = Math.round(dy);
    g.drawImage(this.col.c, x, y, a, b, x + dx, y + dy, a, b); g.globalCompositeOperation = 'lighter'; g.drawImage(this.lit.c, x, y, a, b, x + dx, y + dy, a, b); g.globalCompositeOperation = 'source-over';
  }
}
