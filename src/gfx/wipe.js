// Flying through a cloud: how the game gets from one screen to another. Quarter of a second each way.
import { Surf, Pen, hex, hash, clamp } from './raster.js';
const T = ['#a9bfe8', '#cfdff6', '#eef5ff', '#ffffff', '#ffffff'].map(hex), still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Wipe {
  constructor(view) { this.v = view; this.p = 0; this.dir = 0; this.puffs = [20, 28, 36].map((r) => { const s = new Surf(r * 2 + 2, r * 2 + 2); new Pen(s).oval(r + 1, r + 1, r, r, T); return { c: s.canvas(), r }; }); }
  get busy() { return this.dir !== 0 || this.p > 0; }
  cover() { this.dir = 1; this.p = 0; return new Promise((r) => { this.done = r; }); }
  reveal() { this.dir = -1; this.p = 1; return new Promise((r) => { this.done = r; }); }
  update(dt) { if (!this.dir) return; const d = still() ? 0.12 : this.dir > 0 ? 0.26 : 0.3; this.p = clamp(this.p + (this.dir * dt) / d); if (this.p === (this.dir > 0 ? 1 : 0)) { this.dir = 0; const f = this.done; this.done = null; f?.(); } }
  draw() {
    if (this.p <= 0) return; const { g, w, h } = this.v; if (still()) { g.globalAlpha = this.p; g.fillStyle = '#eef5ff'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; return; }
    if (this.p >= 1) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); return; }
    const out = this.dir < 0, u = out ? 1 - this.p : this.p, e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2, span = w + 110, edge = Math.round(w + 55 - e * span); // the same bank of cloud sweeps right to left both times
    g.fillStyle = '#ffffff'; if (out) g.fillRect(0, 0, Math.max(0, edge), h); else g.fillRect(Math.max(0, edge), 0, w, h);
    for (let y = -10, i = 0; y < h + 30; y += 19, i++) { const q = this.puffs[Math.floor(hash(i, 2) * 3)], x = edge + (hash(i, 5) - 0.5) * 30; g.drawImage(q.c, Math.round(x - q.r), Math.round(y - q.r)); }
  }
}
