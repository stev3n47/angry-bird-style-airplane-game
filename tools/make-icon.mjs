// Paints icon.png from the game's own plane. Usage: node tools/make-icon.mjs
import { Surf, Pen, mix, hex } from '../src/gfx/raster.js';
import { planeSprite } from '../src/gfx/plane.js';
import { savePNG } from './png.mjs';
const N = 64, s = new Surf(N, N), p = new Pen(s), top = hex('#4a9eee'), low = hex('#d4f0ee');
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) s.buf[y * N + x] = mix(top, low, Math.min(1, Math.max(0, Math.round((y / N) * 5 + ((x + y) & 1 ? 0.25 : -0.25)) / 5)));
const cloud = [hex('#c9ecfc'), hex('#ffffff'), hex('#ffffff')]; for (const [x, y, r] of [[8, 50, 8], [20, 54, 9], [34, 58, 9], [50, 55, 10], [61, 51, 7]]) p.oval(x, y, r, r * 0.8, cloud[2]);
for (let y = 58; y < N; y++) for (let x = 0; x < N; x++) if (y > 60 || (x + y) & 1) s.buf[y * N + x] = cloud[0];
const q = planeSprite(1, 1.25, { mood: 'cross', lookX: 0.8 }, -0.3), ox = Math.round((N - q.w) / 2), oy = Math.round((N - q.h) / 2) - 3;
for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) { const c = q.buf[y * q.w + x], X = x + ox, Y = y + oy; if (c >>> 24 && X >= 0 && Y >= 0 && X < N && Y < N) s.buf[Y * N + X] = c; }
savePNG(new URL('../icon.png', import.meta.url).pathname, s, 4);
