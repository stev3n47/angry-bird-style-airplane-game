// Small painted things the menus use: icons, stars, plane parts, passport stamps, the title lettering.
import { createFrame, painterFor } from '../../vendor/pixelfx/core/index.js';
import { Surf, Pen, hex, hash, clamp, TAU, bayer } from '../gfx/raster.js';
import { INK, R } from '../gfx/palette.js';

/** Put a painted surface in the page, sized in art pixels. */
export function pic(s, cls = '') { const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').putImageData(s.image(), 0, 0); c.className = `pic ${cls}`; c.style.setProperty('--w', s.w); c.style.setProperty('--h', s.h); c.setAttribute('aria-hidden', 'true'); return c; }

const GRID = {
  pause: ['###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###'],
  play: ['##......', '####....', '######..', '########', '########', '######..', '####....', '##......'],
  retry: ['..####.##', '.##..####', '##....###', '##...####', '##.......', '##.....##', '.##...##.', '..#####..'],
  next: ['...##....', '...###...', '#######..', '########.', '########.', '#######..', '...###...', '...##....'],
  back: ['....##...', '...###...', '..#######', '.########', '.########', '..#######', '...###...', '....##...'],
  map: ['##.###.##', '##.###.##', '##.###.##', '##.###.##', '##.###.##', '##.###.##', '##.###.##', '#...#...#'],
  wrench: ['.....##.', '....##..', '....##.#', '....####', '...####.', '..###...', '.###....', '##......'],
  gear: ['...###...', '.#.###.#.', '.#######.', '###...###', '###...###', '###...###', '.#######.', '.#.###.#.', '...###...'],
  sound: ['...#..#..', '..##...#.', '####.#..#', '####..#.#', '####..#.#', '####.#..#', '..##...#.', '...#..#..'], mute: ['...#.....', '..##.....', '####.#.#.', '####..#..', '####..#..', '####.#.#.', '..##.....', '...#.....'],
  music: ['...######', '...######', '...#....#', '...#....#', '...#....#', '.###..###', '####.####', '.##...##.'], lock: ['..####..', '.##..##.', '.##..##.', '########', '###..###', '###..###', '########', '########'],
  close: ['##....##', '###..###', '.######.', '..####..', '..####..', '.######.', '###..###', '##....##'], bag: ['..####..', '..#..#..', '########', '##.##.##', '##.##.##', '##.##.##', '########', '.#....#.'],
  rocket: ['......###', '.....####', '....####.', '.##.###..', '.######..', '..####...', '.#####...', '##..##...', '#...#....'],
  check: ['.......##', '......###', '.....###.', '##..###..', '######...', '.####....', '..##.....'],
};
export function icon(name) { const g = GRID[name], w = g[0].length, h = g.length; let d = ''; g.forEach((r, y) => { for (let x = 0; x < w; x++) if (r[x] === '#') { let n = 1; while (r[x + n] === '#') n++; d += `M${x} ${y}h${n}v1h-${n}z`; x += n; } }); const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--w', w); s.style.setProperty('--h', h); s.innerHTML = `<path d="${d}" fill="currentColor" shape-rendering="crispEdges"/>`; return s; }

const cache = {}, once = (k, f) => (cache[k] ??= f());
export const star = (on, big = false) => once(`star${on}${big}`, () => {
  const r = big ? 14 : 5.4, W = Math.ceil(r * 2) + 5, s = new Surf(W, W), p = new Pen(s), c = W / 2, pts = [], fat = 0.56; for (let i = 0; i < 10; i++) { const a = -TAU / 4 + (i * TAU) / 10, q = i % 2 ? r * fat : r; pts.push([c + Math.cos(a) * q, c + 0.6 + Math.sin(a) * q]); }
  p.poly(pts, on ? R.gold : ['#463c6c', '#51477a', '#5d5288', '#5d5288', '#6d629a'].map(hex)); if (on && big) { p.poly([[c - 1, c - 9], [c - 3.2, c - 3], [c - 9, c - 2.6], [c - 4.6, c + 1]], R.gold[4]); p.poly([[c, c + 0.6], [c + 11.6, c - 3], [c + 5, c + 3.4], [c + 7.4, c + 11]], R.gold[1]); p.poly([[c, c + 0.6], [c + 5, c + 3.4], [c + 7.4, c + 11], [c, c + 7]], R.gold[2]); } s.outline(INK); return s;
});
export const coin = () => once('coin', () => { const s = new Surf(13, 13), p = new Pen(s); p.oval(6.5, 6.5, 5, 5, R.gold); p.oval(6.5, 6.5, 3, 3, R.gold[3]); p.poly([[6, 4], [7.4, 4], [7.4, 9], [6, 9]], R.gold[1]); s.outline(INK); return s; });
export const part = (id) => once(`part${id}`, () => {
  const s = new Surf(24, 22), p = new Pen(s);
  if (id === 'engine') { p.poly([[4, 6], [14, 5], [17, 8], [17, 15], [14, 18], [4, 17]], R.steel); for (const x of [7, 10, 13]) p.poly([[x, 5], [x + 1, 5], [x + 1, 18], [x, 18]], R.steel[0]); p.poly([[17, 9], [21, 11.5], [17, 14]], R.tomato); p.poly([[18, 1], [20, 1], [20.6, 10], [18, 10]], R.wood); p.poly([[18, 13], [20.6, 13], [20, 21], [18, 21]], R.wood); p.poly([[2, 9], [4, 8], [4, 15], [2, 14]], R.wood[1]); }
  if (id === 'wings') { p.poly([[2, 13], [8, 5], [22, 3], [22, 7], [14, 11], [6, 16]], R.tomato); p.poly([[14, 4.2], [18, 3.6], [15, 10.4], [11, 12]], R.cream); p.poly([[4, 18], [10, 13], [21, 11], [21, 14], [12, 17.5], [6, 20]], R.blue); }
  if (id === 'tank') { p.poly([[4, 7], [7, 4], [19, 4], [19, 19], [4, 19]], R.tomato); p.poly([[8, 1.6], [12, 1.6], [12, 4], [8, 4]], R.steel); p.poly([[14, 2], [18, 2], [18, 3.4], [14, 3.4]], R.tomato[1]); p.line(7, 9, 16, 17, R.tomato[1], 1.4); p.line(16, 9, 7, 17, R.tomato[1], 1.4); p.oval(11.5, 13, 3, 3, R.yellow); }
  if (id === 'nose') { p.poly([[3, 5], [10, 4], [17, 8], [22, 11.5], [17, 15], [10, 19], [3, 18]], R.yellow); for (const x of [6, 13]) p.poly([[x, 4], [x + 3, 4], [x + 3, 19], [x, 19]], R.rubber); for (let y = 0; y < 22; y++) for (let x = 0; x < 24; x++) { const top = x < 10 ? 5 - (x - 3) / 7 : x < 17 ? 4 + ((x - 10) * 4) / 7 : 8 + ((x - 17) * 3.5) / 5, bot = x < 10 ? 18 + (x - 3) / 7 : x < 17 ? 19 - ((x - 10) * 4) / 7 : 15 - ((x - 17) * 3.5) / 5; if (y + 0.5 < top || y + 0.5 > bot) s.px(x, y, 0); } }
  if (id === 'cargo') { p.poly([[2, 7], [21, 7], [21, 19], [2, 19]], R.teal); p.poly([[8, 3], [15, 3], [15, 7], [13, 7], [13, 5], [10, 5], [10, 7], [8, 7]], R.wood); for (const x of [5, 16]) p.poly([[x, 7], [x + 2.4, 7], [x + 2.4, 19], [x, 19]], R.wood); p.oval(11.5, 13, 2.4, 2.4, R.yellow); p.poly([[2, 12.6], [5, 12.6], [5, 13.6], [2, 13.6]], R.teal[0]); }
  if (id === 'boost') { p.poly([[4, 6], [16, 6], [16, 11], [4, 11]], R.tomato); p.poly([[16, 5.4], [22, 8.5], [16, 11.6]], R.cream); p.poly([[2, 4], [7, 6], [7, 11], [2, 13]], R.blue); p.poly([[8, 13], [18, 13], [18, 17.4], [8, 17.4]], R.yellow); p.poly([[18, 12.6], [23, 15.2], [18, 17.8]], R.cream); p.poly([[6, 11.6], [10, 13], [10, 17.4], [6, 19]], R.blue); p.poly([[10, 6], [12, 6], [12, 11], [10, 11]], R.white[3]); }
  s.outline(INK); return s;
});
/** A passport stamp in the place's own ink, a little worn where the pad ran dry. */
export function stamp(code, ink) {
  const W = 72, H = 46, s = new Surf(W, H), c = hex(ink), cx = W / 2, cy = H / 2, ring = (rx, ry, t) => s.paint(0, 0, W, H, (x, y) => { const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry), e = Math.hypot((x + 0.5 - cx) / (rx - t), (y + 0.5 - cy) / (ry - t)); return d <= 1 && e > 1 ? c : 0; });
  ring(35, 22, 2); ring(31, 18, 1); const f = createFrame(W, H), p = painterFor(f), [w, th] = p.measure(code, { scale: 2, font: 'big' }); p.text(code, Math.round(cx - w / 2), Math.round(cy - th / 2) + 1, 0xffffffff, { scale: 2, font: 'big' });
  for (let i = 0; i < f.color.length; i++) if (f.color[i]) s.buf[i] = c; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (hash(x >> 1, y >> 1, 4) > 0.9 && bayer(x, y) > 0.3) s.px(x, y, 0); return s;
}
/** The title, cut from the display face, fattened, lit from above and given a thick wooden side. */
export function lettering(word, m, family) {
  const size = (1000 / 38) * m, c = new OffscreenCanvas(Math.ceil(size * 1.2), Math.ceil(size * 1.5)), g = c.getContext('2d', { willReadFrequently: true }); g.font = `${size}px ${family}`; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; const out = []; let x = 0; const fat = m * 0.72, deep = m + 3, tuck = m, top = hex('#fffdf0'), RP = [hex('#d9531e'), hex('#f58a1f'), hex('#ffb52b'), hex('#ffd447'), hex('#ffee8f')], S0 = hex('#8f2b3a'), S1 = hex('#6b1c3c');
  for (const ch of word) {
    const adv = Math.round((g.measureText(ch).width / size) * (1000 / 38)) * m; g.clearRect(0, 0, c.width, c.height); g.fillText(ch, 4 * m, Math.round(size * 1.05)); const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height + deep, on = (a, b) => a >= 0 && b >= 0 && a < W && b < c.height && d[(b * W + a) * 4 + 3] > 128, s = new Surf(W, H), mk = new Uint8Array(W * H), r = Math.ceil(fat);
    for (let b = 0; b < c.height; b++) for (let a = 0; a < W; a++) { let hit = on(a, b); for (let j = -r; j <= r && !hit; j++) for (let i = -r; i <= r && !hit; i++) if (i * i + j * j <= fat * fat + 0.3 && on(a + i, b + j)) hit = true; if (hit) mk[b * W + a] = 1; }
    const cap = size * 1.05 - size * 0.722, base = size * 1.05; for (let b = 0; b < c.height; b++) for (let a = 0; a < W; a++) if (mk[b * W + a]) for (let k = deep; k > 0; k--) s.px(a, b + k, k > deep - 1 ? S1 : S0);
    for (let b = 0; b < c.height; b++) for (let a = 0; a < W; a++) if (mk[b * W + a]) { const t = clamp((b - cap) / (base - cap + 2 * m)), q = 4 - t * 4.2 + (bayer(a, b) - 0.5) * 0.7; s.px(a, b, !mk[(b - 1) * W + a] ? top : !mk[(b + 1) * W + a] ? RP[0] : RP[clamp(Math.round(q), 0, 4)]); }
    s.outline(INK, { diag: true }); out.push({ c: s.canvas(), x: x - 4 * m, w: adv, base: Math.round(base) }); x += adv - tuck;
  }
  return { l: out, w: x, h: Math.round(size * 0.95) };
}
