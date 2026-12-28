// The hero. Five airframes, one grumpy face. Drawn from shapes in its own units (nose to the right),
// so the same drawing serves the sky at 1x and the hangar at 3x.
import { Pen, Surf, hex, mix, TAU } from './raster.js';
import { INK, R } from './palette.js';

const W = hex('#ffffff'), EYE = hex('#1a1030'), LIDS = [null, R.red, R.red, R.yellow, R.navy, R.white];

export const FORMS = [
  null,
  { name: 'Crate Hopper', blurb: 'Plywood, twine and bad temper.' },
  { name: 'Red Biplane', blurb: 'Twice the wings, twice the attitude.' },
  { name: 'Gold Racer', blurb: 'Won a trophy. Will not stop mentioning it.' },
  { name: 'Iron Bruiser', blurb: 'Too heavy to argue with.' },
  { name: 'Storm Jet', blurb: 'Finally fast enough to be this cross.' },
];

function prop(p, x, y, L, st, S) {
  // a spinning blade: when fast, a flickering pair of blurred strokes
  const t = st.prop || 0;
  if (st.spin > 0.25) {
    const k = Math.floor(t * 3) % 3, len = L * (0.72 + 0.14 * k);
    p.poly([[x - 0.6, y - len], [x + 0.9, y - len], [x + 0.9, y + len], [x - 0.6, y + len]], k === 1 ? R.cream[2] : R.cream[3]);
    if (k !== 2) p.poly([[x - 0.6, y - len * 0.45], [x + 0.9, y - len * 0.45], [x + 0.9, y + len * 0.5], [x - 0.6, y + len * 0.5]], R.wood[2]);
  } else {
    const l = L * Math.max(0.25, Math.abs(Math.cos(t * TAU * 0.5)));
    p.poly([[x - 0.9, y - l], [x + 0.9, y - l], [x + 0.9, y + l], [x - 0.9, y + l]], R.wood, { lift: 0.1 });
    p.poly([[x - 0.9, y - l], [x + 0.9, y - l], [x + 0.9, y - l + 1.4], [x - 0.9, y - l + 1.4]], R.yellow[3]);
    p.poly([[x - 0.9, y + l - 1.4], [x + 0.9, y + l - 1.4], [x + 0.9, y + l], [x - 0.9, y + l]], R.yellow[3]);
  }
}
const wheel = (p, x, y, r, S) => { p.oval(x, y, r + 0.7, r + 0.7, INK); p.oval(x, y, r, r, R.rubber); p.oval(x, y, r * 0.42, r * 0.42, R.steel[3]); };

/** Big cross eyes and a heavy brow. look: where the pupils point (-1..1), mood: cross | hurt | glee | strain | wide */
function face(p, x, y, r, st, lid) {
  const lx = (st.lookX ?? 0.6), ly = (st.lookY ?? 0), mood = st.mood || 'cross', S = p.k;
  const g = r * 0.92;                     // half the distance between eyes
  const blink = st.blink && mood !== 'hurt';
  for (const s of [-1, 1]) {
    const ex = x + s * g, R2 = s > 0 ? r * 0.94 : r;
    p.oval(ex, y, R2 + 1 / S + 0.25, R2 + 1 / S + 0.25, INK);
    p.oval(ex, y, R2, R2, blink ? lid[2] : W);
    if (mood === 'hurt') {
      const d = r * 0.5; p.line(ex - d, y - d, ex + d, y + d, EYE, S > 1 ? 0.9 : 0.6); p.line(ex - d, y + d, ex + d, y - d, EYE, S > 1 ? 0.9 : 0.6);
    } else if (!blink) {
      const pr = mood === 'wide' ? r * 0.3 : r * 0.46;
      const px = ex + lx * (R2 - pr) * 0.85 - s * r * 0.12, py = y + ly * (R2 - pr) * 0.8;
      p.oval(px, py, Math.max(pr, 1), Math.max(pr, 1), EYE);
      if (S > 1) p.oval(px - pr * 0.35, py - pr * 0.4, pr * 0.34, pr * 0.34, W);
    }
  }
  // the brow: two slabs that meet low in the middle
  const up = mood === 'wide' ? 1.7 : mood === 'glee' ? 1.1 : mood === 'strain' ? -0.5 : 0;
  const tilt = mood === 'wide' ? -0.5 : mood === 'hurt' ? -0.6 : mood === 'glee' ? 0.45 : mood === 'strain' ? 1.25 : 1;
  const bt = y - r * 0.62 - up, th = Math.max(r * 0.42, 1.25);
  p.poly([[x - g - r * 1.1, bt - r * 0.85 * tilt], [x + 0.2, bt + r * 0.35 * tilt], [x + 0.2, bt + r * 0.35 * tilt + th], [x - g - r * 1.05, bt - r * 0.85 * tilt + th]], INK);
  p.poly([[x + g + r * 1.05, bt - r * 0.75 * tilt], [x - 0.2, bt + r * 0.35 * tilt], [x - 0.2, bt + r * 0.35 * tilt + th], [x + g + r * 1.0, bt - r * 0.75 * tilt + th]], INK);
}

const BODY = {
  1(p, st, S) {
    const patch = (u, v) => (Math.abs(((u + 40) % 7) - 0.5) < 0.42 / (S > 1 ? 1.6 : 1) ? -0.3 : 0) + (S > 1 && Math.sin(u * 2.1 + Math.sin(v * 1.7) * 2) > 0.86 ? -0.22 : 0);
    // far wing, tail
    p.poly([[-2, 3], [7, 3], [5, 6.5], [-3, 6.5]], R.teal[0]);
    p.poly([[-17.5, -11.5], [-12.5, -11.5], [-8.5, -3], [-17, -3]], R.teal);
    wheel(p, 4.5, 10, 2.6, S); p.line(2.2, 6, 4, 9, INK, 0.9); p.line(7, 6, 5, 9, INK, 0.9);
    // the box of a body
    p.poly([[-17.5, -4.5], [-8, -7], [2, -8.5], [11, -7.5], [15, -4], [15, 4.5], [11, 7.5], [-4, 7], [-14, 3.5], [-17.5, 0]], R.wood, { tex: patch });
    p.poly([[-13, -3.4], [-9, -3.9], [-9, 0.3], [-13, 0.4]], R.cream, { lift: -0.1 });              // a mended patch
    if (S > 1) for (const [x, y] of [[-12.4, -2.9], [-9.6, -3.3], [-12.4, -0.2], [-9.6, -0.3]]) p.oval(x, y, 0.32, 0.32, R.wood[0]);
    p.poly([[13, -5.2], [16.6, -4], [16.6, 4.2], [13, 5.4]], R.steel);                              // tin nose
    p.poly([[-18.5, -2.6], [-11, -3], [-10.5, -1.4], [-18.5, -0.8]], R.teal, { lift: 0.1 });          // tailplane
    // near wing: a door, more or less
    p.poly([[-7, 1.4], [5.5, 1.4], [3.4, 6], [-9, 6]], R.teal);
    if (S > 1) { p.oval(2.6, 3.4, 0.7, 0.7, R.gold[3]); p.line(-5.5, 2.4, -6.7, 5, R.teal[1], 0.4); p.line(-1.4, 2.4, -2.4, 5, R.teal[1], 0.4); }
    face(p, 5.6, -4.6, 3.7, st, R.wood);
    p.oval(17, 0, 1.9, 1.9, R.red);
    prop(p, 18.6, 0, 9, st, S);
  },
  2(p, st, S) {
    p.poly([[-3, 4], [8, 4], [6, 7.5], [-4, 7.5]], R.red[0]);
    p.poly([[-18, -12], [-13.5, -12.5], [-9, -3], [-17.5, -3]], R.cream);
    p.poly([[-17.6, -9.4], [-12.4, -9.8], [-11.2, -7.4], [-17.6, -7]], R.red[2]);
    wheel(p, 5, 10.6, 2.9, S); p.line(2.5, 6, 4.5, 9.5, INK, 0.9); p.line(8, 6, 5.5, 9.5, INK, 0.9);
    p.poly([[-18.5, -3.5], [-9, -6.8], [2, -8.4], [10, -8], [14.5, -5], [15.5, 0], [14.5, 5], [10, 7.6], [-3, 7], [-13, 3], [-18.5, 0]], R.red, S > 1 ? { tex: (u) => (Math.abs(((u + 40) % 8) - 0.3) < 0.2 ? -0.2 : 0) } : undefined);
    p.poly([[-15, -2.4], [-1, -3], [-1, 0.6], [-14, 0.6]], R.cream, { lift: 0.05 });
    p.poly([[13, -5.6], [16.6, -4.2], [16.6, 4.4], [13, 5.6]], R.gold);
    p.poly([[-19.5, -2.4], [-12, -2.8], [-11.5, -1], [-19.5, -0.6]], R.red, { lift: 0.1 });
    // struts, then both wings
    p.line(-4.5, 3, -3, -12, R.wood[1], 1); p.line(-1, 3, 0.6, -12, R.wood[1], 1);
    p.poly([[-8.5, 1.6], [7, 1.6], [5, 6], [-10.5, 6]], R.red);
    p.poly([[-6.5, 1.6], [-4.3, 1.6], [-6.3, 6], [-8.5, 6]], R.cream[3]);
    face(p, 6, -4.7, 3.8, st, R.red);
    p.poly([[-8.5, -14.6], [7.5, -14.6], [5.5, -10.8], [-10.5, -10.8]], R.red);
    p.poly([[-6.5, -14.6], [-4.3, -14.6], [-6.3, -10.8], [-8.5, -10.8]], R.cream[3]);
    p.oval(17.2, 0, 2.1, 2.1, R.cream);
    prop(p, 19, 0, 10, st, S);
  },
  3(p, st, S) {
    p.poly([[-2, 3], [8, 3], [2, 9], [-5, 9]], R.yellow[0]);
    p.poly([[-20, -11.5], [-16, -12.2], [-8, -4], [-18, -3]], R.blue);
    wheel(p, 3, 10, 2.2, S); p.poly([[0.5, 6], [6, 6], [5.4, 10.4], [1, 10.4]], R.yellow);
    p.poly([[-20.5, -3], [-9, -6], [1, -8.2], [9, -7.8], [15, -5.2], [18, -1], [17, 3.4], [11, 6.6], [-2, 6.4], [-13, 2.6], [-20.5, -0.2]], R.yellow);
    p.poly([[-20, -2], [-6, -3.4], [16, 0.2], [16.8, 2.4], [-6, 0.8], [-19, 0]], R.blue, { lift: 0.08 });
    p.oval(-6.5, -1.6, 3.4, 3.4, R.white[3]); p.poly([[-7.2, -3.6], [-5.6, -3.6], [-5.6, 0.5], [-7.2, 0.5]], INK);          // number 1
    p.poly([[-21.5, -2.4], [-14, -2.8], [-13, -1], [-21.5, -0.4]], R.blue, { lift: 0.1 });
    p.poly([[-7, 1.4], [6.5, 1.4], [0.5, 7], [-11, 7]], R.yellow);
    p.poly([[-9.2, 4], [3.8, 4], [2.6, 5.2], [-10, 5.2]], R.blue[2]);
    for (let i = 0; i < 3; i++) p.poly([[8 + i * 2.1, 2.6], [9.4 + i * 2.1, 2.4], [9.1 + i * 2.1, 5.2 - i * 0.6], [7.8 + i * 2.1, 5.4 - i * 0.6]], INK);
    face(p, 5.6, -4.6, 3.8, st, R.yellow);
    p.poly([[16.4, -3.2], [20.4, -0.4], [20.4, 1], [16.4, 3.4]], R.blue);
    prop(p, 18.9, 0.2, 10, st, S);
  },
  4(p, st, S) {
    p.poly([[-4, 4], [9, 4], [5, 9], [-7, 9]], R.navy[0]);
    p.poly([[-20.5, -13], [-15, -13.4], [-10, -4], [-20, -3]], R.navy);
    p.poly([[-20.2, -11], [-14, -11.4], [-13, -9.2], [-20.2, -8.8]], R.tomato[2]);
    wheel(p, 6, 11, 3, S); wheel(p, -13, 6.5, 1.5, S);
    const seam = (u) => (S > 1 && Math.abs(((u + 40) % 6) - 0.3) < 0.16 ? -0.24 : 0);
    p.poly([[-21, -4.5], [-10, -8], [1, -9.8], [10, -9.2], [16, -6.4], [18.6, -1], [17.6, 4.4], [12, 8.4], [-2, 8.4], [-14, 4], [-21, 0.6]], R.navy, { tex: seam });
    // shark mouth
    p.poly([[4, 2.6], [18.4, -0.6], [17.2, 5.2], [11, 7.8]], R.tomato[1]);
    for (let i = 0; i < 4; i++) { const a = 5.4 + i * 3.1, b = 2.4 - i * 0.68; p.poly([[a, b], [a + 2.9, b - 0.65], [a + 1.6, b + 2.4]], W); }
    for (let i = 0; i < 2; i++) p.poly([[10.4 + i * 3, 7.8 - i * 1.4], [13 + i * 2.8, 6.8 - i * 1.6], [11.4 + i * 2.9, 5.2 - i * 0.9]], W);
    p.poly([[-22, -3.4], [-14, -3.8], [-13, -1.6], [-22, -1.2]], R.navy, { lift: 0.12 });
    p.poly([[-9, 1.4], [6, 1.4], [2, 7.2], [-13, 7.2]], R.steel);
    p.poly([[-3, 0.6], [5, 0.6], [6.4, 2.4], [5, 4.6], [-3, 4.6]], R.navy); p.oval(6.2, 2.5, 1.1, 1.8, R.gold);            // wing engine
    if (S > 1) for (let i = 0; i < 7; i++) p.oval(-16 + i * 2.2, -1.2 + i * 0.16, 0.34, 0.34, R.navy[1]);
    for (let i = 0; i < 3; i++) p.poly([[-3.4 + i * 2, -7.6], [-2.2 + i * 2, -7.6], [-2.6 + i * 2, -5.9], [-3.8 + i * 2, -5.9]], R.tomato[2]);  // exhaust
    face(p, 7, -5.4, 4, st, R.navy);
    p.oval(18.8, -0.4, 2.2, 2.4, R.tomato);
    prop(p, 20.6, -0.4, 11, st, S);
  },
  5(p, st, S) {
    p.poly([[-6, 3], [5, 3], [-3, 9], [-11, 9]], R.white[0]);
    p.poly([[-20, -14.5], [-14.6, -14.8], [-7, -5], [-19, -4]], R.violet);
    p.poly([[-20, -13], [-15, -13.3], [-13.6, -11.4], [-20, -11]], R.gold[2]);
    p.oval(-19.5, -0.4, 2.8, 4.2, R.rubber); p.oval(-20.4, -0.4, 1.6, 2.8, st.throttle ? R.gold[4] : R.tomato[1]);
    p.poly([[-19.5, -5.4], [-9, -8], [2, -9], [10, -8], [17, -4.4], [22.5, 0.4], [16, 4], [9, 6.4], [-6, 6.4], [-19.5, 4.4]], R.white, S > 1 ? { tex: (u) => (Math.abs(((u + 41) % 9) - 0.3) < 0.16 ? -0.2 : 0) } : undefined);
    p.poly([[16.4, -4.6], [22.5, 0.4], [16, 4]], R.violet);
    p.poly([[-19, 0.2], [12, 1.4], [16, 0.6], [14, 3.4], [-6, 3.6], [-19, 2.4]], R.violet, { lift: 0.1 });
    p.poly([[-19, 2.4], [-6, 3.6], [14, 3.4], [12, 4.6], [-6, 4.8], [-19, 3.4]], R.gold[2]);
    p.poly([[4, 3.4], [11, 3], [10, 6.6], [2, 6.8]], R.rubber); p.poly([[4, 3.4], [6, 3.3], [4.6, 6.7], [2, 6.8]], R.steel[3]);     // intake
    p.poly([[-22, -4.4], [-15, -4.6], [-12, -2.6], [-22, -2.2]], R.violet, { lift: 0.12 });
    p.poly([[-7, 0.6], [5, 0.6], [-6, 7.4], [-15, 7.4]], R.white);
    p.poly([[-9.6, 4.4], [-1, 4.4], [-3, 5.7], [-11.6, 5.7]], R.violet[2]);
    face(p, 7.4, -4.6, 3.9, st, R.violet);
  },
};

/** Paint the plane onto a surface at (x, y), angle a (clockwise), scale k. */
export function drawPlane(surf, pen, x, y, a, k, form, st) {
  pen.place(x, y, a, k);
  BODY[form](pen, st, k);
}

/** A sprite of the plane for UI or parked use. */
export function planeSprite(form, k = 1, st = {}, a = 0) {
  const W = Math.ceil(52 * k), H = Math.ceil(40 * k), s = new Surf(W, H), p = new Pen(s);
  drawPlane(s, p, W / 2, H / 2 + 1 * k, a, k, form, { lookX: 0.6, lookY: 0.1, spin: 0, prop: 0, ...st });
  s.outline(INK);
  return s;
}
