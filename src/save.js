// Progress lives in this browser only. If storage is blocked the game still plays, it just forgets.
import { LEVELS, PLACES, levelsOf } from './sim/levels.js';
import { PARTS, MAX_TIER, fresh } from './sim/stats.js';
const KEY = 'slingwing.v1';
const blank = () => ({ v: 1, coins: 0, up: fresh(), stars: {}, at: 'prairie', best: { d: 0, h: 0, n: 0 }, reach: {}, seen: {}, opt: { sound: true, music: true, shake: true, flash: true } });

function tidy(d) { // never trust what was stored
  const s = blank(); if (!d || typeof d !== 'object') return s;
  s.coins = Math.max(0, Math.floor(+d.coins || 0));
  for (const p of PARTS) s.up[p.id] = Math.max(0, Math.min(MAX_TIER, Math.floor(+d.up?.[p.id] || 0)));
  for (const l of LEVELS) { const n = Math.floor(+d.stars?.[l.id] || 0); if (n > 0) s.stars[l.id] = Math.min(3, n); }
  for (const k of ['d', 'h', 'n']) s.best[k] = Math.max(0, Math.min(1e7, Math.floor(+d.best?.[k] || 0))); for (const p of PLACES) if (d.reach?.[p.id]) s.reach[p.id] = 1;
  if (PLACES.some((p) => p.id === d.at)) s.at = d.at;
  if (d.seen && typeof d.seen === 'object') for (const k of Object.keys(d.seen).slice(0, 60)) s.seen[k] = 1;
  for (const k of Object.keys(s.opt)) if (typeof d.opt?.[k] === 'boolean') s.opt[k] = d.opt[k];
  if (!open(s, s.at)) s.at = 'prairie';
  return s;
}
export function load() { try { return tidy(JSON.parse(localStorage.getItem(KEY))); } catch { return blank(); } }
export function store(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode, blocked storage: carry on */ } }
export const restore = tidy;

/** A place opens when you have flown there, or when the king before it has fallen. A fort opens when the one before it is cleared. */
export function open(s, place) { const i = PLACES.findIndex((p) => p.id === place); return i <= 0 || !!s.reach[place] || !!s.stars[`${PLACES[i - 1].id}-4`]; }
export function levelOpen(s, l) { return open(s, l.place) && (l.n === 1 || !!s.stars[`${l.place}-${l.n - 1}`]); }
export const starsAt = (s, place) => levelsOf(place).reduce((n, l) => n + (s.stars[l.id] || 0), 0);
export const doneAt = (s, place) => levelsOf(place).every((l) => s.stars[l.id]);
/** Where to send someone who just presses play. */
export function nextLevel(s) { return LEVELS.find((l) => levelOpen(s, l) && !s.stars[l.id]) || LEVELS[LEVELS.length - 1]; }
