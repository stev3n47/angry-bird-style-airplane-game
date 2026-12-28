// Small lettering inside the world (scores, combos), using pixelfx's pixel font, inked and cached.
import { createFrame, painterFor } from '../../vendor/pixelfx/core/index.js';
import { Surf, hex } from './raster.js';
import { INK } from './palette.js';
const cache = new Map();
export function label(str, color = '#ffffff', scale = 1, font = 'big') {
  const key = str + color + scale + font; let e = cache.get(key); if (e) return e;
  const f = createFrame(str.length * 9 * scale + 12, 12 * scale + 8), p = painterFor(f);
  p.text(str, 4, 4, hex(color), { scale, font });
  const s = new Surf(f.w, f.h); s.buf.set(f.color);
  let x1 = 0, y1 = 0; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.buf[y * s.w + x]) { x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  s.outline(INK, { diag: true }); const c = s.canvas(); e = { c, w: x1 + 3, h: y1 + 3 };
  if (cache.size > 200) cache.clear(); cache.set(key, e); return e;
}
