// Wires it together: which screen you are on, what the buttons do, what gets saved.
import { loadPhysics } from './sim/physics.js';
import { LEVELS, PLACES } from './sim/levels.js';
import { STAGE, siteName } from './sim/run.js';
import { COST, MAX_TIER, planeLevel, formOf, PARTS } from './sim/stats.js';
import { View } from './gfx/view.js';
import { MapView } from './gfx/map.js';
import { HangarView } from './gfx/hangar.js';
import { Wipe } from './gfx/wipe.js';
import { lettering } from './ui/art.js';
import { UI } from './ui/ui.js';
import { Audio } from './audio/audio.js';
import { Game } from './game.js';
import { load, store, open, levelOpen, nextLevel, doneAt } from './save.js';

const touch = matchMedia('(pointer: coarse)').matches;
const TIPS = { aim: 'Drag the plane back and let go.', throttle: touch ? 'In the air, hold anywhere to throttle up. Fuel is short.' : 'In the air, hold the mouse or space to throttle up. Fuel is short.', balloon: 'Pop a balloon and whatever it carries falls.', tnt: 'TNT goes off if you hit it. Stone barely notices you.', wind: 'Watch the petals. This wind pushes you back, so aim long.', geyser: 'Fly over a geyser as it blows for free height.', cloud: 'Thunderheads drain your fuel. Go round them.', cargo: touch ? 'You have luggage to drop. Tap the bag while flying.' : 'You have luggage to drop. Right-click or press B while flying.' };
const STAR = 30, reduce = matchMedia('(prefers-reduced-motion: reduce)');
const S = load(), canvas = document.getElementById('game'), root = document.documentElement, audio = new Audio(S.opt), view = new View(canvas), game = new Game(view, audio, S), map = new MapView(view), hangar = new HangarView(view), wipe = new Wipe(view);
let stage = 'boot', busy = false, logo = null, logoT = 0, level = null, wasForm = 1;

// ---- moving between screens ---------------------------------------------------------------------------
/** Through a cloud: cover, swap while nobody can see, uncover. */
async function go(fn) { if (busy) return; busy = true; audio.play('cloud'); await wipe.cover(); ui.shut(); try { await fn(); } finally { ui.toggleIcons(); requestAnimationFrame(() => requestAnimationFrame(() => { busy = false; wipe.reveal().then(() => after?.()); })); } let after = arrive; arrive = null; }
let arrive = null; // something to do once the cloud has cleared
function leave() { game.end(); map.live = hangar.live = false; view.fx.clear(); view.aim = null; ui.hint(null); ui.cargo(0, false); ui.rockets(0, false); ui.below(null); audio.duck(false); }

function toTitle() { leave(); stage = 'title'; view.quiet = true; game.start({ place: S.at, seed: 1, best: S.best }, { demo: true, haul: true }); view.pan = null; audio.music(S.at); logoT = 0; layout(); ui.title(); ui.show('title'); }
/** The main event: one throw, as far and as high as it goes. */
const after6 = (id, n = 1) => PLACES[(PLACES.findIndex((p) => p.id === id) + n) % PLACES.length].id;
function toHaul(place = S.at) {
  leave(); stage = 'play'; view.quiet = false; S.at = place; level = { haul: true, id: 'haul', place, seed: (Math.random() * 1e9) | 0, best: { ...S.best } }; game.start(level, { haul: true }); ui.haul(true); ui.show('hud'); ui.run(0); ui.meter(0, 0, PLACES.find((p) => p.id === after6(place)).name, STAGE); audio.music(place); audio.duck(false); wasForm = formOf(planeLevel(S.up)); view.prepare(after6(place));
  said = null; const n = S.best.n; view.coach = !n; game.tipKey = null; ui.hint(!n ? 'Drag the plane back and let go. Far and high both pay.' : n < 3 ? 'The strip at the bottom shows what you are about to land on.' : S.up.cargo && !S.seen['tip:bomb'] ? (touch ? 'Tap the bag near the ground: the blast throws you back up.' : 'Press B near the ground: the blast throws you back up.') : null);
}
const fly1 = (place = S.at) => go(async () => { await view.prepare(place); toHaul(place); });
let said = null; const once = (k, t, ms = 3200) => { if (S.seen[`tip:${k}`] || stage !== 'play') return; S.seen[`tip:${k}`] = 1; ui.hint(t); clearTimeout(said); said = setTimeout(() => stage === 'play' && ui.hint(null), ms); };
view.onFall = (n, d) => ui.below(n, d);
game.on.dry = () => { if (game.haul && game.sim.plane?.rockets) once('rocket', touch ? 'Out of fuel. Tap the rocket for a shove.' : 'Out of fuel. Press X or the right arrow to fire a rocket.'); };
game.on.hint = (k) => { if (k === 'touch') once('runway', touch ? 'Hold to take off again, or roll to a stop for double coins.' : 'Hold space to take off again, or roll to a stop for double coins.', 2600); };
game.on.stage = (e) => { // over the border: fly through a cloud and come out in the next country
  const sim = game.sim, P = PLACES.find((p) => p.id === e.place), fresh = !S.reach[e.place] && e.place !== 'prairie', swap = () => { if (game.sim !== sim || stage !== 'play') return; view.hat = e.place; view.stage(e.place, e.n * STAGE); view.prepare(after6(e.place)); };
  if (fresh) { S.reach[e.place] = 1; sim.coinsWon += 250; } if (e.lap) { sim.coinsWon += 5000; S.seen.lap = 1; } store(S); audio.music(e.place); audio.play('cloud'); if (busy) swap(); else wipe.cover().then(() => { swap(); wipe.reveal(); });
  ui.arrive(e.lap ? 'Round the world!' : P.name, e.lap ? '+5,000 coins. Keep going.' : fresh ? '+250 coins. You can take off from here now.' : `${PLACES.length - (e.n % PLACES.length)} countries to go`); ui.say(`Now over ${P.name}`); if (fresh || e.lap) audio.play('won');
};
function toPlay(l, intro = true) { view.quiet = false; ui.haul(false); leave(); stage = 'play'; level = l; S.at = l.place; game.start(l, { intro }); ui.hud(l); ui.show('hud'); ui.run(0); audio.music(l.place); audio.duck(false); wasForm = formOf(planeLevel(S.up)); tip(); }
function toMap(at = S.at) { leave(); stage = 'map'; map.prepare(); ui.passUp(false); ui.show('map'); ui.map(at); room(); map.look(at, true); map.live = true; audio.music(at); audio.duck(true); }
function toHangar() { leave(); stage = 'hangar'; ui.show('hangar'); ui.hangar(); ui.coins(S.coins); room(); hangar.prepare(S.at, formOf(planeLevel(S.up))); hangar.live = true; hangar.glee = 0; audio.music(S.at); audio.duck(true); }

/** How much of the picture the menus leave free, in art pixels. */
function room() {
  const k = view.px, W = innerWidth, H = innerHeight;
  if (stage === 'map') { const p = ui.pass, top = 70, bottom = H - p.offsetHeight - 24; map.room = { x: 0, y: top / k, w: W / k, h: Math.max(60, bottom - top) / k }; }
  if (stage === 'hangar') { const b = ui.bench.getBoundingClientRect(), wide = b.left > W * 0.3, top = wide ? 56 : 150; hangar.room = wide ? { x: 0, y: top / k, w: b.left / k, h: (H - top - (H < 520 ? 0 : 20)) / k } : { x: 0, y: top / k, w: W / k, h: (b.top - top - 6) / k }; }
}
function layout() {
  const d = devicePixelRatio || 1, u = 1000 / 38 / d, fit = (t) => `${Math.max(1, Math.round(t / u)) * u}px`, small = view.px < 1.6; // the pixel face only looks right at whole multiples of its own dots
  root.style.setProperty('--f1', fit(26)); root.style.setProperty('--f2', fit(37)); root.style.setProperty('--f3', fit(51)); root.style.setProperty('--m', small ? 2 : 1); root.style.setProperty('--m2', small ? 1.5 : 1); root.style.setProperty('--ip', `${small ? 2 * view.px : view.px}px`);
  if (fontsIn) { const n = 9 * 15; logo = lettering('Slingwing', Math.max(2, Math.min(4, Math.floor((view.w - 20) / n))), "'Geist Pixel'"); const top = Math.round(Math.max(24, (view.tall ? view.gy * 0.2 : view.gy * 0.13))); logo.y = top; root.style.setProperty('--start', `${(top + logo.h + (view.h < 260 ? 14 : 26)) * view.px}px`); }
}
let fontsIn = false;
function drawLogo() { if (!logo) return; const g = view.g, x0 = Math.round((view.w - logo.w) / 2); logo.l.forEach((q, i) => { const t = reduce.matches ? 1 : Math.max(0, Math.min(1, (logoT - 0.12 - i * 0.035) / 0.46)), e = 1 - (1 - t) ** 4, bob = reduce.matches ? 0 : Math.round(Math.sin(view.t * 1.7 + i * 0.55) * 1.4 * e); if (t > 0) g.drawImage(q.c, x0 + q.x, Math.round(logo.y - (1 - e) * (logo.y + logo.h + 20)) + bob - Math.round(logo.h * 0.1)); }); }

// ---- tips ---------------------------------------------------------------------------------------------
function tip() { let k = level.tip; if (!k && S.up.cargo && !S.seen['tip:cargo']) k = 'cargo'; ui.hint(k && (!S.seen[`tip:${k}`] || k === 'aim') ? TIPS[k] : null); view.coach = k === 'aim' && !S.seen['tip:aim']; game.tipKey = k; }
game.on.grab = () => { view.coach = false; if (game.haul) return; if (game.tipKey !== 'throttle' && game.tipKey !== 'cargo') ui.hint(null); };
game.on.launch = () => { if (game.haul) { view.coach = false; if (S.up.cargo) S.seen['tip:bomb'] = 1; clearTimeout(said); ui.hint(null); once('climb', touch ? 'Hold the right side to climb. Hold the left side to dive.' : 'Hold the mouse or space to climb. Down arrow or right-click dives.', 4200); return; } const k = game.tipKey; view.coach = false; if (k) { S.seen[`tip:${k}`] = 1; store(S); if (k === 'throttle' || k === 'cargo') setTimeout(() => stage === 'play' && ui.hint(null), 1600); else ui.hint(null); game.tipKey = null; } };
game.on.change = () => { if (stage !== 'play' || !game.sim) return; ui.run(game.sim.coinsWon); const p = game.sim.plane; ui.cargo(p?.cargo || 0, p?.state === 'fly'); ui.rockets(p?.rockets || 0, game.haul && p?.state === 'fly'); };

// ---- the end of a flight --------------------------------------------------------------------------------
const LANDED = { field: 'Crash landed', soft: 'Soft landing', castle: 'All bounced out', runway: 'Textbook landing', lake: 'Splashdown', shed: 'Went out with a bang', belt: 'Baggage claim', fort: 'Crashed the party', geyser: 'All steamed up', glue: 'Thoroughly stuck' };
function landed(r) {
  ui.hint(null); ui.cargo(0, false); ui.rockets(0, false); ui.below(null); audio.duck(true); const had = S.coins, first = !S.best.n; S.coins += r.total; S.best.n++; const far = r.dist > S.best.d, high = r.height > S.best.h; S.best.d = Math.max(S.best.d, r.dist); S.best.h = Math.max(S.best.h, r.height); store(S);
  const next = PLACES.find((p) => p.id === after6(level.place, Math.floor(r.dist / STAGE) + 1)), left = STAGE - ((r.dist + 84) % STAGE), can = PARTS.some((p) => S.up[p.id] < MAX_TIER && COST[S.up[p.id]] <= S.coins);
  ui.landed({ ...r, place: PLACES.find((p) => p.id === r.end.place), title: LANDED[r.end.kind], site: siteName(r.end.kind, r.end.place), far: far && !first, high: high && !first, goal: `${(Math.ceil(left / 10) * 10).toLocaleString('en')} m more and you reach ${next.name}.`, had, now: S.coins, can, again: () => redo(), leave: () => go(() => toMap(S.at)), hangar: () => go(toHangar), onTally: (n) => audio.play('tally', { n }) }); ui.say(`${LANDED[r.end.kind]}. ${r.dist} metres, ${r.height} metres high`); if (far && !first) audio.play('star', { n: 3 });
}
game.on.end = (r) => {
  if (stage === 'play' && r.haul) return landed(r);
  if (stage !== 'play') return; ui.hint(null); const had = S.coins, before = S.stars[level.id] || 0, more = Math.max(0, r.stars - before), bonus = more * STAR, firstKing = r.won && level.king && !before, l = level; S.coins += r.coins + bonus; if (r.won) S.stars[l.id] = Math.max(before, r.stars); store(S); audio.duck(true); ui.cargo(0, false);
  const i = PLACES.findIndex((p) => p.id === l.place), dest = firstKing ? PLACES[i + 1] : null, after = LEVELS[l.i + 1], last = l.i === LEVELS.length - 1, base = { level: l, ...r, bonus, had, now: S.coins, again: () => redo(), leave: () => go(() => toMap()), hangar: () => go(toHangar), onStar: (n) => audio.play('star', { n }), onTally: (n) => audio.play('tally', { n }) };
  if (r.won) ui.result({ ...base, title: last && firstKing ? 'Every last bag' : r.stars === 3 ? 'Flawless' : r.stars === 2 ? 'Nicely done' : 'Cleared', main: dest ? { label: `Fly to ${dest.name}`, icon: 'next', go: () => travel(l.place, dest.id) } : after && levelOpen(S, after) && after.place === l.place ? { label: `Next: ${after.name}`, icon: 'next', go: () => go(() => toPlay(after)) } : { label: 'Back to the map', icon: 'map', go: () => go(() => toMap()) } });
  else { const can = PARTS.some((p) => S.up[p.id] < MAX_TIER && COST[S.up[p.id]] <= S.coins), n = game.sim.gremlins.length; ui.result({ ...base, title: 'Out of planes', why: `${n === 1 ? 'One gremlin is' : `${n} gremlins are`} still laughing. ${can ? 'You can afford an upgrade.' : 'You keep the coins.'}`, main: { label: 'Try again', icon: 'retry', go: () => redo() } }); }
  ui.say(r.won ? `Flight cleared with ${r.stars} stars` : 'Out of planes');
};
function redo() { ui.shut(); audio.play('ratchet'); if (level.haul) fly1(level.place); else toPlay(level, false); }

// ---- travel: the one long, showy animation, because it only happens when you have earned it ----------------
function travel(a, b) { go(() => { toMap(a); ui.passUp(false); arrive = () => fly(a, b); }); }
let flying = false;
async function fly(a, b) {
  if (flying) return; flying = true; map.live = false; ui.passUp(false); audio.play('fly'); ui.pinBox.inert = true; await map.fly(a, b); flying = false; ui.pinBox.inert = false; if (stage !== 'map') return; map.live = true;
  S.at = b; const fresh = !S.seen[`at:${b}`]; S.seen[`at:${b}`] = 1; store(S); ui.map(b); room(); map.look(b); audio.music(b); if (fresh) audio.play('won'); if (doneAt(S, b)) setTimeout(() => { if (stage === 'map' && map.at === b) { ui.slam(); audio.play('stamp'); view.shake(0.18); } }, 260);
}

// ---- what the buttons do ---------------------------------------------------------------------------------
const tap = (f, s = 'tap') => (...a) => { audio.wake(); audio.play(s); return f(...a); };
const act = {
  play: tap(() => { fly1(); }), haul: tap((id) => fly1(id)), map: tap(() => go(() => toMap())),
  settings: tap(() => ui.settings({ playing: false, resume: tap(() => ui.shut(), 'back') })),
  opt: (k, v) => { audio.wake(); S.opt[k] = v; view.shakeK = S.opt.shake ? 1 : 0; view.flashOK = S.opt.flash; audio.apply(); if (k !== 'music') audio.play('tap'); if (k === 'shake' && v) view.shake(0.4); store(S); ui.toggleIcons(); },
  hangar: tap(() => go(toHangar)), back: tap(() => go(() => toMap()), 'back'), title: tap(() => go(async () => { await view.prepare(S.at); toTitle(); }), 'back'),
  level: tap((l) => go(() => toPlay(l))),
  place: (id) => { audio.wake(); if (busy || flying || stage !== 'map' || id === map.at) return; if (!open(S, id)) { audio.play('no'); map.look(id); ui.map(id); room(); map.look(id); return; } audio.play('tap'); const from = S.at; if (id === from) { ui.map(id); room(); map.look(id); return; } fly(from, id); },
  pause: tap(() => pause()), restart: tap(() => { if (stage === 'play' && !busy) { if (level.haul) fly1(level.place); else toPlay(level, false); } }, 'ratchet'), drop: () => { audio.wake(); game.drop(); }, boost: () => { audio.wake(); game.boost(); },
  buy: (id) => {
    audio.wake(); if (hangar.evo || stage !== 'hangar') return; const t = S.up[id]; if (t >= MAX_TIER) return; if (COST[t] > S.coins) { audio.play('no'); ui.refuse(id); ui.say(`You need ${COST[t] - S.coins} more coins`); return; }
    const from = formOf(planeLevel(S.up)); S.coins -= COST[t]; S.up[id]++; store(S); const L = planeLevel(S.up), to = formOf(L); audio.play('buy'); hangar.bought(id); ui.coins(S.coins, false); ui.say(`Plane level ${L}`);
    if (to !== from) { ui.bench.inert = true; audio.play('charge'); hangar.evolve(from, to).then(() => { ui.bench.inert = false; }); if (reduce.matches) ui.hangar(); } else ui.hangar(); ui.bought(id);
  },
};
hangar.onBurst = () => { audio.play('evolve'); ui.hangar(); ui.plate.animate?.([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(0.23,1,0.32,1)' }); }; hangar.onPoke = () => { audio.wake(); audio.play('poke'); };
function pause() { if (stage !== 'play' || game.paused || ui.shown || !game.live) return; game.paused = true; game.held.clear(); game.diving?.clear(); audio.duck(true); audio.engine(null); ui.settings({ playing: true, resume: tap(resume, 'back'), restart: tap(() => redo()), leave: tap(() => go(() => toMap()), 'back') }); }
function resume() { ui.shut(); game.paused = false; audio.duck(false); }

const ui = new UI(document.getElementById('ui'), act, S); view.shakeK = S.opt.shake ? 1 : 0; view.flashOK = S.opt.flash;

// ---- keys ------------------------------------------------------------------------------------------------
const down = new Set();
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; const on = e.target.closest?.('button'), fire = e.code === 'Space' || e.code === 'Enter'; if (e.repeat && on && fire) { e.preventDefault(); return; } down.add(e.code); audio.wake();
  if (e.code === 'KeyM' && !e.repeat) { act.opt('sound', !S.opt.sound); act.opt('music', S.opt.sound); return; }
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { if (ui.shown) { ui.dismiss?.(); return; } if (stage === 'play') act.pause(); else if (stage === 'hangar') act.back(); else if (stage === 'map') act.title(); return; }
  if (stage === 'play' && !ui.shown) { if (e.code === 'KeyR' && !e.repeat) { act.restart(); return; } if (on && fire && on.matches(':focus-visible')) return; if (game.key(e.code, true, e.repeat)) e.preventDefault(); }
});
addEventListener('keyup', (e) => { if (!down.delete(e.code) && e.target.closest?.('button')) e.preventDefault(); if (stage === 'play') game.key(e.code, false); });
addEventListener('pointerdown', () => audio.wake(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); audio.suspend(true); } else audio.suspend(false); });
addEventListener('gesturestart', (e) => e.preventDefault()); addEventListener('dblclick', (e) => e.preventDefault());

let sized = `${innerWidth}|${innerHeight}|${devicePixelRatio}`, rt = 0;
function resized() { const now = `${innerWidth}|${innerHeight}|${devicePixelRatio}`; if (now === sized) return; sized = now; view.resize(); layout(); if (stage === 'map') { map.prepare(); room(); map.look(map.at, true); } if (stage === 'hangar') { room(); hangar.prepare(S.at, hangar.form); } if (game.haul) { for (const i of [0, 1]) view.prepare(after6(view.place, i)); } else if (stage === 'play' || stage === 'title') { view.pan = null; view.cam.x = Math.min(view.cam.x, Math.max(-22, view.world + 40 - view.w)); } }
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(resized, 90); });

// ---- the frame ---------------------------------------------------------------------------------------------
let last = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.max(0, Math.min(0.1, (now - (last || now)) / 1000)); last = now; tick(dt);
}
function tick(dt) {
  wipe.update(dt);
  if (stage === 'play' || stage === 'title') { game.keys(dt); game.frame(dt); if (game.sim) view.draw(Math.min(1, game.acc * 60)); if (stage === 'play' && game.haul) { const q = game.sim, p = q.plane; if (p && p.state !== 'sling') { const n = Math.floor(Math.max(0, p.x) / STAGE) + 1; ui.meter(q.dist, Math.max(0, Math.round(-p.y - 9)), PLACES.find((c) => c.id === after6(level.place, n)).name, n * STAGE - p.x); } } if (stage === 'title') { logoT += dt; drawLogo(); } }
  else if (stage === 'map') { map.update(dt); view.trauma = Math.max(0, view.trauma - dt * 1.7); map.draw((id) => open(S, id), formOf(planeLevel(S.up)), S.at); ui.placePins((id) => map.pin(id)); }
  else if (stage === 'hangar') { view.trauma = Math.max(0, view.trauma - dt * 1.7); view.shakeT += dt; hangar.update(dt); view.fx.update(dt); hangar.draw(); view.fx.draw(view.g, 0, 0); }
  wipe.draw();
}

// ---- go ------------------------------------------------------------------------------------------------------
(async () => {
  const face = document.fonts.load("26px 'Geist Pixel'", 'Slingwing').catch(() => {});
  try {
    const { default: init } = await import('../vendor/jolt/jolt-physics.wasm-compat.js'); await Promise.all([loadPhysics(init), face, view.prepare(S.at)]); fontsIn = true; toTitle(); requestAnimationFrame(frame); requestAnimationFrame(() => document.getElementById('boot').toggleAttribute('data-off', true)); setTimeout(() => (map.prepare(), 0), 900);
  } catch (e) { console.error(e); document.querySelector('#boot p').textContent = 'The game could not start in this browser. Try updating it, or another one.'; document.querySelector('#boot i').remove(); }
})();
if (new URLSearchParams(location.search).has('test')) window.slingwing = { S, game, view, map, hangar, ui, audio, act, tick, get stage() { return stage; }, get busy() { return busy; }, go, toPlay, toMap, toHangar, toHaul, fly1, wipe, LEVELS };
