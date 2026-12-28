// Plays every level headlessly: does the fort stand still, and can a bot with the plane you would
// plausibly own by then win it? Run: node tools/check-levels.mjs [games] [levelId]
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import init from '../vendor/jolt/jolt-physics.wasm-compat.js';
import { loadPhysics } from '../src/sim/physics.js';
import { Sim, SLING, DT, preview } from '../src/sim/sim.js';
import { LEVELS } from '../src/sim/levels.js';
import { statsOf, fresh, PARTS } from '../src/sim/stats.js';
const games = isMainThread ? +(process.argv[2] || 24) : workerData.games, only = isMainThread ? process.argv[3] : null;
let seed = 7; const R = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function kit(i) { const u = fresh(), PART = PARTS.filter((p) => p.id !== 'boost'), /* rockets are for the long haul only */ n = Math.min(25, Math.round(i * 0.8)); for (let k = 0; k < n; k++) u[PART[k % PART.length].id]++; for (const p of PARTS) u[p.id] = Math.min(5, u[p.id]); return u; }

function aim(sim, noise) { // pick a target, search for a launch that passes near it, then miss a little
  const g = sim.gremlins[Math.floor(R() * sim.gremlins.length)]; let best = null;
  for (let k = 0; k < 90; k++) {
    const a = -0.05 - R() * 1.1, pull = 0.55 + R() * 0.45, on = R() < 0.6 ? 0.2 + R() * 0.8 : 9, len = R() * sim.stats.fuel;
    let x = SLING.x, y = SLING.y, v = sim.stats.launch * pull, vx = Math.cos(a) * v, vy = Math.sin(a) * v, d = 1e9;
    for (let t = 0; t < 4; t += DT) {
      if (t > on && t < on + len) { let an = Math.atan2(vy, vx), sp = Math.hypot(vx, vy); an = Math.max(-1.05, an - sim.stats.turn * DT); sp = Math.min(470, sp + sim.stats.thrust * 16 * DT); vx = Math.cos(an) * sp; vy = Math.sin(an) * sp; }
      else vy += 160 * DT * (1 - sim.stats.lift * Math.min(1.25, vx / 230));
      for (const w of sim.gusts) if (x > w.x && x < w.x + w.w && y > w.y) { vx += (w.fx || 0) * DT; vy += (w.fy || 0) * DT; }
      x += vx * DT; y += vy * DT; d = Math.min(d, Math.hypot(x - g.x, y - g.y)); if (y > -4) break;
    }
    if (!best || d < best.d) best = { d, a, pull, on, off: on + len, gx: g.x };
  }
  best.a += (R() - 0.5) * noise; best.pull = Math.min(1, best.pull + (R() - 0.5) * noise); return best;
}
function play(level, u, noise) {
  const sim = new Sim(level, statsOf(u)); let plan = null, dropped = 0, t = 0;
  for (let i = 0; i < 60; i++) sim.step();
  while (sim.phase !== 'won' && sim.phase !== 'lost' && t < 90) {
    if (sim.phase === 'ready') { plan = aim(sim, noise); dropped = 0; sim.launch(plan.a, plan.pull); }
    if (sim.phase === 'fly' && sim.plane) { const p = sim.plane; sim.throttle(p.t > plan.on && p.t < plan.off); if (!dropped && p.cargo && p.state === 'fly' && Math.abs(p.x + p.vx * 0.35 - plan.gx) < 26) { sim.drop(); dropped = 1; } }
    sim.step(); sim.events.length = 0; t += DT;
  }
  const r = { won: sim.phase === 'won', stars: sim.phase === 'won' ? sim.stars() : 0, coins: sim.coinsWon, t }; sim.destroy(); return r;
}
function report(l) {
  seed = 7 + l.i * 101; // each level gets its own luck, so results don't depend on which worker ran it
  const s = new Sim(l, statsOf(fresh())), rides = (b) => s.balloons.some((k) => Math.abs(b.x - k.home.x) < 26 && b.y < k.home.y + 6);
  const at = [...s.blocks, ...s.gremlins].map((b) => [b, b.x, b.y, rides(b) ? 16 : 5]), g0 = s.gremlins.length, n0 = s.blocks.length;
  for (let i = 0; i < 300; i++) s.step();
  const loose = at.filter(([b, x, y, k]) => b.dead || Math.hypot(b.x - x, b.y - y) > k).map(([b]) => b.data.type || b.data.size), gone = n0 - s.blocks.length + g0 - s.gremlins.length; s.destroy();
  const half = Math.ceil(games / 2), res = Array.from({ length: games }, () => play(l, kit(l.i), 0.07)), w = res.filter((r) => r.won), stock = Array.from({ length: half }, () => play(l, fresh(), 0.07)).filter((r) => r.won).length / half;
  const st = [1, 2, 3].map((k) => w.filter((r) => r.stars === k).length), ok = !loose.length && !gone && w.length / games >= 0.25, pc = (x) => `${(x * 100).toFixed(0).padStart(3)}%`;
  return { ok, line: `${ok ? 'ok ' : 'BAD'} ${l.id.padEnd(12)} ${l.name.padEnd(24)} blocks ${String(n0).padStart(2)}  gremlins ${g0}  win ${pc(w.length / games)} (stock plane ${pc(stock)})  stars ${st.join('/')}  coins ${(w.reduce((a, r) => a + r.coins, 0) / (w.length || 1)).toFixed(0)}${loose.length ? '  LOOSE ' + loose.join(',') : ''}` };
}
if (!isMainThread) { await loadPhysics(init); parentPort.on('message', (i) => parentPort.postMessage({ i, ...report(LEVELS[i]) })); parentPort.postMessage(null); }
else {
  const todo = LEVELS.filter((l) => !only || l.id.startsWith(only)).map((l) => l.i), out = {}; let left = todo.length;
  await new Promise((done) => {
    for (let k = 0; k < Math.min(cpus().length, todo.length); k++) {
      const w = new Worker(new URL(import.meta.url), { workerData: { games } });
      w.on('error', (e) => { console.error(e); process.exit(2); });
      w.on('message', (m) => { if (m) { out[m.i] = m; if (!--left) done(); } if (todo.length) w.postMessage(todo.shift()); else if (m) w.terminate(); });
    }
  });
  const rows = Object.values(out); rows.forEach((r) => console.log(r.line)); process.exit(rows.every((r) => r.ok) ? 0 : 1);
}
