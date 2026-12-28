// A tiny software rasteriser. Everything in the world is drawn from shapes, straight onto whole pixels:
// no anti-aliasing, no rotated bitmaps. Outlines stay one pixel wide and light keeps coming from above
// whatever angle a thing is at.

export const rgb = (r, g, b) => ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
export function hex(h) {
  if (typeof h === 'number') return h;
  const v = parseInt(h.slice(1), 16);
  return rgb(v >> 16, (v >> 8) & 255, v & 255);
}
export const ramp = (...list) => list.flat().map(hex);
export function mix(a, b, t) {
  const f = (s) => ((a >>> s) & 255) + (((b >>> s) & 255) - ((a >>> s) & 255)) * t;
  return rgb(f(0) + 0.5, f(8) + 0.5, f(16) + 0.5);
}
export const css = (c) => `rgb(${c & 255} ${(c >>> 8) & 255} ${(c >>> 16) & 255})`;
export const withAlpha = (c, a) => (((c & 0xffffff) | (Math.round(a * 255) << 24)) >>> 0);

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

// deterministic noise, so every visit paints the same place
export function hash(x, y = 0, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise1(x, s = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i, 0, s), hash(i + 1, 0, s), u);
}
export function noise2(x, y, s = 0) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), u), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v);
}
export const fbm1 = (x, s = 0) => noise1(x, s) * 0.55 + noise1(x * 2.1, s + 7) * 0.28 + noise1(x * 4.3, s + 13) * 0.17;
export const fbm2 = (x, y, s = 0) => noise2(x, y, s) * 0.55 + noise2(x * 2.1, y * 2.1, s + 7) * 0.28 + noise2(x * 4.3, y * 4.3, s + 13) * 0.17;
export function rng(seed) {
  let s = seed >>> 0 || 1;
  const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => Math.floor(a + (b - a + 1) * next());
  next.pick = (l) => l[Math.floor(next() * l.length)];
  return next;
}

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Ordered dither threshold in 0..1 for a pixel. */
export const bayer = (x, y) => (B4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
/** Pick a ramp step for t in 0..1, dithering only in a narrow band between two steps so clusters stay calm. */
export function dith(r, t, x, y, band = 0.5) {
  const v = clamp(t) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(v)), f = v - i;
  const k = (f - 0.5) / band + 0.5;
  return r[k > bayer(x, y) ? i + 1 : i];
}

export class Surf {
  constructor(w, h) {
    this.w = w | 0; this.h = h | 0;
    this.buf = new Uint32Array(this.w * this.h);
  }
  clear() { this.buf.fill(0); return this; }
  px(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.buf[y * this.w + x] = c; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.buf[y * this.w + x] : 0; }
  rect(x, y, w, h, c) {
    const x0 = Math.max(0, x | 0), x1 = Math.min(this.w, (x + w) | 0), y0 = Math.max(0, y | 0), y1 = Math.min(this.h, (y + h) | 0);
    for (let j = y0; j < y1; j++) this.buf.fill(c, j * this.w + x0, Math.max(j * this.w + x0, j * this.w + x1));
  }
  /** Fill where fn(x, y) returns a colour (0 or undefined: leave). */
  paint(x0, y0, x1, y1, fn) {
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(this.w, Math.ceil(x1)); y1 = Math.min(this.h, Math.ceil(y1));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = fn(x, y); if (c) this.buf[y * this.w + x] = c; }
  }
  line(x0, y0, x1, y1, c, w = 1) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
      if (w <= 1) this.px(Math.floor(x), Math.floor(y), c);
      else this.disc(x, y, w / 2, c);
    }
  }
  disc(cx, cy, r, c) {
    const R = r * r;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= R) this.px(x, y, typeof c === 'function' ? c(x, y) : c);
    }
  }
  /** Alpha-over copy of another surface. */
  blit(s, dx, dy, flip = false) {
    dx |= 0; dy |= 0;
    for (let y = 0; y < s.h; y++) {
      const Y = y + dy; if (Y < 0 || Y >= this.h) continue;
      for (let x = 0; x < s.w; x++) {
        const c = s.buf[y * s.w + (flip ? s.w - 1 - x : x)];
        if (c >>> 24) { const X = x + dx; if (X >= 0 && X < this.w) this.buf[Y * this.w + X] = c; }
      }
    }
    return this;
  }
  /** One-pixel ink line round everything opaque so far. */
  outline(c, { diag = false, soft = null } = {}) {
    const { w, h, buf } = this, src = buf.slice();
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[y * w + x] >>> 24;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (src[y * w + x] >>> 24) continue;
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) || (diag && (on(x - 1, y - 1) || on(x + 1, y - 1) || on(x - 1, y + 1) || on(x + 1, y + 1))))
        buf[y * w + x] = soft && on(x, y + 1) && !on(x, y - 1) ? soft : c;
    }
    return this;
  }
  image() { return new ImageData(new Uint8ClampedArray(this.buf.buffer, this.buf.byteOffset, this.buf.byteLength), this.w, this.h); }
  canvas() {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(this.w, this.h) : Object.assign(document.createElement('canvas'), { width: this.w, height: this.h });
    c.getContext('2d').putImageData(this.image(), 0, 0);
    return c;
  }
}

/**
 * A pen draws shapes given in a thing's own units, placed at (x, y), turned by `a`, scaled by `s`.
 * `solid` shades a shape as if it were round: each pixel looks towards the light until it leaves the shape,
 * and the share of that walk picks the ramp step (dark to bright).
 */
export class Pen {
  constructor(surf) { this.s = surf; this.mask = new Uint8Array(surf.w * surf.h); this.place(0, 0); }
  place(x, y, a = 0, k = 1, flip = 1) {
    this.x = x; this.y = y; this.k = k; this.f = flip; this.c = Math.cos(a); this.n = Math.sin(a); this.a = a;
    return this;
  }
  X(x, y) { return this.x + (x * this.f * this.c - y * this.n) * this.k; }
  Y(x, y) { return this.y + (x * this.f * this.n + y * this.c) * this.k; }
  U(X, Y) { return (((X - this.x) * this.c + (Y - this.y) * this.n) / this.k) * this.f; }
  V(X, Y) { return (-(X - this.x) * this.n + (Y - this.y) * this.c) / this.k; }

  _poly(pts) {
    const P = pts.map(([x, y]) => [this.X(x, y), this.Y(x, y)]);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return this._scan(x0, y0, x1, y1, (px, py) => {
      let inside = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xi, yi] = P[i], [xj, yj] = P[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    });
  }
  _oval(cx, cy, rx, ry) {
    const X = this.X(cx, cy), Y = this.Y(cx, cy), R = Math.max(rx, ry) * this.k + 1;
    return this._scan(X - R, Y - R, X + R, Y + R, (px, py) => {
      const u = (this.U(px, py) - cx) / rx, v = (this.V(px, py) - cy) / ry;
      return u * u + v * v <= 1;
    });
  }
  _scan(x0, y0, x1, y1, inside) {
    const { w, h } = this.s, m = this.mask, L = [];
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w - 1, Math.ceil(x1)); y1 = Math.min(h - 1, Math.ceil(y1));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x + 0.5, y + 0.5)) { m[y * w + x] = 1; L.push(y * w + x); }
    return L;
  }
  _fill(L, col, o) {
    const { w } = this.s, buf = this.s.buf, m = this.mask;
    if (typeof col === 'number') { for (const i of L) buf[i] = col; }
    else {
      // light from the upper left, always in screen space
      const lx = o?.lx ?? -0.35, ly = o?.ly ?? -0.94, max = 40 * this.k, n = col.length - 1, lift = o?.lift ?? 0;
      for (const i of L) {
        const x = i % w, y = (i / w) | 0;
        let a = 0, b = 0;
        for (let d = 1; d < max; d++) { const X = Math.round(x + lx * d), Y = Math.round(y + ly * d); if (X < 0 || Y < 0 || X >= w || Y >= this.s.h || !m[Y * w + X]) break; a = d; }
        for (let d = 1; d < max; d++) { const X = Math.round(x - lx * d), Y = Math.round(y - ly * d); if (X < 0 || Y < 0 || X >= w || Y >= this.s.h || !m[Y * w + X]) break; b = d; }
        let t = (a + 0.5) / (a + b + 1);                // 0 at the lit rim, 1 at the shaded one
        t = 1 - t + lift;
        if (o?.tex) t += o.tex(this.U(x + 0.5, y + 0.5), this.V(x + 0.5, y + 0.5));
        // lit rim thin, broad middle, shaded belly
        const e = t > 0.86 ? 1 : t > 0.5 ? 0.72 : t > 0.24 ? 0.45 : 0.16;
        buf[i] = col[Math.max(0, Math.min(n, Math.round(e * n)))];
      }
    }
    for (const i of L) m[i] = 0;
    return this;
  }
  poly(pts, col, o) { return this._fill(this._poly(pts), col, o); }
  oval(cx, cy, rx, ry, col, o) { return this._fill(this._oval(cx, cy, rx, ry), col, o); }
  dot(x, y, c) { this.s.px(Math.floor(this.X(x, y)), Math.floor(this.Y(x, y)), c); return this; }
  line(x0, y0, x1, y1, c, w = 1) { this.s.line(this.X(x0, y0), this.Y(x0, y0), this.X(x1, y1), this.Y(x1, y1), c, w * this.k); return this; }
}
