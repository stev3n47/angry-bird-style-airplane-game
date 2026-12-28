// Level scripts read like a parts list. Pieces are dropped from above and land on whatever is already there.
import { TYPES } from '../gfx/blocks.js';
const GR = { s: 8, m: 11, k: 17 };

export function build(sim, level) {
  const tops = []; // [x0, x1, height]
  const under = (x0, x1) => tops.reduce((h, t) => (t[0] < x1 - 1.5 && t[1] > x0 + 1.5 ? Math.max(h, t[2]) : h), 0);
  let v = 0;
  const b = {
    put(type, x, o = {}) {
      const T = TYPES[type], h = o.y ?? under(x - T.w / 2, x + T.w / 2);
      sim.addBlock(type, x, -h - T.h / 2, 0, o.v ?? v++ % 6); tops.push([x - T.w / 2, x + T.w / 2, h + T.h]); return b;
    },
    stack(x, ...types) { for (const t of types) b.put(t, x); return b; },
    g(size, x, o = {}) { const r = GR[size], h = o.y ?? under(x - r, x + r); sim.addGremlin(size, x, -h - r); tops.push([x - r, x + r, h + 2 * r]); return b; },
    /** A run of n rooms from x: shared posts, one roof piece each. who: inside, on: on the roof. */
    row(x, n = 1, { post = 'post', top = 'plank', who = [], on = [], span = 48 } = {}) {
      const base = Math.max(...Array.from({ length: n + 1 }, (_, i) => under(x + i * span - 4, x + i * span + 4)));
      const E = TYPES[post].w / 2;
      for (let i = 0; i <= n; i++) b.put(post, x + i * span + (i === 0 ? E : i === n ? -E : 0));
      for (let i = 0; i < n; i++) if (who[i]) b.g(who[i], x + (i + 0.5) * span, { y: base });
      const h = base + TYPES[post].h; for (let i = 0; i < n; i++) b.put(top, x + (i + 0.5) * span, { y: h });
      for (let i = 0; i < n; i++) if (on[i]) (GR[on[i]] ? b.g(on[i], x + (i + 0.5) * span) : b.put(on[i], x + (i + 0.5) * span));
      return b;
    },
    ledge(x, w, h) { sim.addLedge(x, w, h); tops.push([x - w / 2, x + w / 2, h]); return b; },
    balloon(x, h, { who, load, deck = 40, color = 0 } = {}) {
      sim.addBalloon(x, -h, { deck, color }); const t = h + 4;
      if (load) sim.addBlock(load, x, -t - TYPES[load].h / 2, 0, v++ % 6);
      if (who) sim.addGremlin(who, x, -t - GR[who] - (load ? TYPES[load].h : 0)); return b;
    },
    arc(x0, h0, x1, h1, lift, n) { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; sim.coins.push({ x: x0 + (x1 - x0) * t, y: -(h0 + (h1 - h0) * t + lift * 4 * t * (1 - t)), i, got: false }); } return b; },
    geyser(x, { h = 210, every = 3.4, hold = 1.7, at = 0 } = {}) { sim.geysers.push({ x, h, every, hold, t: at, on: false }); return b; },
    cloud(x, h, r = 24) { sim.clouds.push({ x, x0: x, y: -h, r, cool: 0 }); return b; },
  };
  level.build(b);
}
