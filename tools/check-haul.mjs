// Flies the long haul headlessly: a bot of middling skill plays a whole career, spending its winnings as it
// goes, so the prices and the distances can be tuned together. Run: node tools/check-haul.mjs [careers]
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import init from '../vendor/jolt/jolt-physics.wasm-compat.js';
import { loadPhysics } from '../src/sim/physics.js';
import { Run, LAP } from '../src/sim/run.js';
import { DT } from '../src/sim/sim.js';
import { haulOf, fresh, PARTS, COST, MAX_TIER, planeLevel } from '../src/sim/stats.js';

/** skill 0: throws and holds the button. skill 1: also looks where it will land and steers for something good. */
export function flight(u, seed, skill, place = 'prairie') {
  const s = new Run({ place, seed, best: { d: 0, h: 0 } }, haulOf(u)), p = s.plane, GOOD = { castle: 3, belt: 3, shed: 3, soft: 2, runway: 2, lake: 1, geyser: 1, fort: 0, glue: -3 }; const tally = {}; let bad = '';
  for (let i = 0; i < 40; i++) s.step(); s.launch(-0.62, 1); let t = 0, want = 0, hand = false, since = 0;
  while (s.phase !== 'done' && t < 400) {
    const low = -p.y < 260 && p.vy > 0, soon = -p.y < 170 && p.vy > 40; let pull = low || (p.fuel > s.stats.fuel * 0.55 && p.vy > -60 && -p.y < 1600), dive = false;
    if (skill && Math.round(t * 60) % 6 === 0) { const q = s.predict(), k = GOOD[q?.site?.kind] ?? -1; want = k >= 1 ? 1 : 0; }
    if (skill && want && !p.ground) { pull = p.fuel > s.stats.fuel * 0.7 && !soon; } if (p.ground) pull = true;
    if (p.rockets && ((soon && !want && p.fuel <= 0) || (p.ground && p.vx < 150 && p.fuel <= 0.05))) s.boost(); if (skill && p.cargo && soon && !want && -p.y < 90 && p.fuel <= 0 && !p.rockets) s.drop();
    since += DT; if (pull !== hand && since > 0.24) { hand = pull; since = 0; } s.steer(hand, dive); s.step(); // a hand, not a machine: about four changes a second at most
    t += DT; for (const e of s.events.splice(0)) tally[e.type] = (tally[e.type] || 0) + 1; if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) { bad = 'not a number'; break; } if (p.y > 40) { bad = 'under the ground'; break; }
  }
  const r = { ...(s.bill || {}), t, end: s.end?.kind, tally, bad: bad || (s.phase !== 'done' ? 'never ended' : '') }; s.destroy(); return r;
}
if (isMainThread && process.argv[1] === new URL(import.meta.url).pathname) {
  const n = +(process.argv[2] || 4), rows = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { i } }); w.on('message', done); w.on('error', no); })));
  let ok = true; for (const r of rows) { console.log(r.text); ok &&= !r.bad; } process.exit(ok ? 0 : 1);
} else if (!isMainThread && workerData?.i !== undefined) {
  await loadPhysics(init); const { i } = workerData, skill = i % 2, u = fresh(); let coins = 0, best = 0, lines = [], bad = 0, air = 0, sec = 0; const ends = {}, seen = {};
  for (let f = 1; f <= 45; f++) {
    const r = flight(u, i * 1000 + f, skill); if (r.bad) { bad++; lines.push(`  BAD ${r.bad} at flight ${f}`); } coins += r.total || 0; sec += r.t; ends[r.end] = (ends[r.end] || 0) + 1; for (const k in r.tally) seen[k] = (seen[k] || 0) + r.tally[k];
    if (r.dist > best) { const a = Math.floor(best / 6000), b = Math.floor(r.dist / 6000); best = r.dist; if (b > a) lines.push(`  flight ${String(f).padStart(2)}  level ${String(planeLevel(u)).padStart(2)}  ${String(r.dist).padStart(6)} m  ${String(r.height).padStart(5)} m up  ${r.t.toFixed(0)} s  +${r.total}`); }
    if (f <= 6 || f % 10 === 0) lines.push(`    ${String(f).padStart(2)}: level ${planeLevel(u)}  ${r.dist} m, ${r.height} m up, ${r.t.toFixed(0)} s, ${r.end}, +${r.total}`);
    for (;;) { const c = PARTS.filter((p) => u[p.id] < MAX_TIER).sort((a, b) => u[a.id] - u[b.id])[0]; if (!c || COST[u[c.id]] > coins) break; coins -= COST[u[c.id]]; u[c.id]++; }
    air = f; if (best > LAP) break;
  }
  parentPort.postMessage({ bad, text: `career ${i}, ${skill ? 'steers for a spot' : 'just holds the button'}: best ${best} m of ${LAP} after ${air} flights, ${(sec / 60).toFixed(0)} min in the air, level ${planeLevel(u)}\n${lines.join('\n')}\n  ended in ${JSON.stringify(ends)}\n  events ${JSON.stringify(seen)}` }); process.exit(0);
}
