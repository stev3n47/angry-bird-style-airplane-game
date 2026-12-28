// The menus: plain DOM laid over the picture. This file builds and shows them; it decides nothing.
import { PLACES, LEVELS, levelsOf } from '../sim/levels.js';
import { PARTS, MAX_TIER, COST, statsOf, planeLevel, formOf, FORM_AT } from '../sim/stats.js';
import { FORMS } from '../gfx/plane.js';
import { open, levelOpen, starsAt, doneAt, nextLevel } from '../save.js';
import { pic, icon, star, coin, part, stamp } from './art.js';

const nf = new Intl.NumberFormat('en-US');
/** h('button.btn', { onclick }, 'text', node) */
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' '); if (props instanceof Node || Array.isArray(props) || typeof props === 'string') { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) { if (v === undefined || v === null || (v === false && !k.startsWith('aria-'))) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b); else e.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : v); }
  e.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false)); return e;
}
export const btn = (cls, label, onclick, o = {}) => h(`button.btn${cls ? '.' + cls : ''}`, { type: 'button', onclick, ...o.attr }, h('span.face', o.icon ? icon(o.icon) : null, o.pic || null, label ? h('span.lbl', label) : null, o.after || null));
const iconBtn = (name, label, onclick, cls = '') => btn(`square${cls ? '.' + cls : ''}`, '', onclick, { icon: name, attr: { 'aria-label': label, title: label } });
const purse = () => h('div.purse', { role: 'status', 'aria-label': 'Coins' }, pic(coin()), h('span.num', '0'));
const stars = (n, big, of = 3) => h('span.stars', { role: 'img', 'aria-label': `${n} of ${of} stars` }, Array.from({ length: of }, (_, i) => pic(star(i < n, big))));

export class UI {
  constructor(root, act, save) {
    this.root = root; this.act = act; this.save = save; this.screens = {}; this.money = 0;
    for (const k of ['title', 'map', 'hangar', 'hud']) root.append((this.screens[k] = h(`section.screen.${k}`, { inert: true })));
    this._title(); this._map(); this._hangar(); this._hud(); this._modal(); root.append((this.live = h('div.sr', { 'aria-live': 'polite' })));
  }
  show(name) { for (const [k, e] of Object.entries(this.screens)) { const on = k === name; e.toggleAttribute('data-on', on); e.inert = !on; } this.on = name; }
  say(t) { this.live.textContent = t; }
  toggleIcons() { const o = this.save.opt; for (const [k, a, b, word] of [['sound', 'sound', 'mute', 'Sound'], ['music', 'music', 'music', 'Music']]) for (const e of this.root.querySelectorAll(`[data-opt=${k}]`)) { e.setAttribute('aria-pressed', o[k]); e.setAttribute('aria-label', `${word} ${o[k] ? 'on' : 'off'}`); e.title = `${word} ${o[k] ? 'on' : 'off'}`; e.querySelector('.icon').replaceWith(icon(o[k] ? a : b)); } }

  // ---- title ---------------------------------------------------------------------------------------
  _title() {
    const s = this.screens.title, t = (k, w) => { const b = iconBtn(k, w, () => this.act.opt(k, !this.save.opt[k])); b.dataset.opt = k; b.classList.add('quiet'); return b; };
    s.append(h('h1.sr', 'Slingwing'), h('div.start', (this.play = btn('primary.big', 'Play', () => this.act.play())), (this.resume = h('p.where', '')), (this.also = h('div.also', btn('', 'Map', () => this.act.map(), { icon: 'map' }), btn('', 'Hangar', () => this.act.hangar(), { icon: 'wrench', after: h('span.badge', { hidden: true }) })))), h('div.corner', t('sound', 'Sound'), t('music', 'Music')));
  }
  title() { const B = this.save.best, S = this.save, began = B.n || Object.keys(S.stars).length; this.resume.textContent = B.n ? `Best ${nf.format(B.d)} m far, ${nf.format(B.h)} m high` : 'Gremlins took the luggage. Chase it round the world.'; this.also.hidden = !began; this.toggleIcons(); this._badge(); }

  // ---- map -----------------------------------------------------------------------------------------
  _map() {
    const s = this.screens.map; this.pins = {}; this.pinBox = h('div.pins'); for (const p of PLACES) { const b = h('button.pin', { type: 'button', onclick: () => this.act.place(p.id) }, h('span.tag', p.name)); this.pins[p.id] = b; this.pinBox.append(b); }
    this.badge = h('span.badge', { hidden: true }); s.append(this.pinBox, h('header.bar', iconBtn('back', 'Title', () => this.act.title()), iconBtn('gear', 'Settings', () => this.act.settings()), h('span.gap'), (this.mapPurse = purse()), btn('', 'Hangar', () => this.act.hangar(), { icon: 'wrench', after: this.badge })), (this.pass = h('div.pass')));
  }
  map(place, { slide = true } = {}) {
    const S = this.save, P = PLACES.find((p) => p.id === place), i = PLACES.indexOf(P), on = open(S, place), next = nextLevel(S), done = doneAt(S, place);
    for (const p of PLACES) { const o = open(S, p.id), b = this.pins[p.id]; b.toggleAttribute('data-here', p.id === place); b.toggleAttribute('data-shut', !o); b.setAttribute('aria-label', `${p.name}, ${o ? `${starsAt(S, p.id)} of 12 stars` : 'locked'}`); if (p.id === place) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current'); }
    const flights = levelsOf(place).map((l) => { const can = levelOpen(S, l), n = S.stars[l.id] || 0, here = l.id === next.id; return h(`button.flight${here ? '.next' : ''}`, { type: 'button', onclick: () => this.act.level(l), disabled: !can, 'aria-label': `Flight ${l.n}, ${l.name}${can ? `, ${n} of 3 stars` : ', locked'}` }, h('span.no', String(l.n)), h('span.name', l.name), can ? stars(n) : icon('lock')); });
    const face = h('div.main', h('div.head', h('span.code', P.code), h('div', h('h2', P.name), h('p.sub', on ? P.news : `Fly here in one go, or beat the king in ${PLACES[i - 1]?.name}.`)), on ? btn('primary', 'Take off', () => this.act.haul(P.id), { icon: 'next' }) : null), on ? h('p.sect', 'Gremlin forts') : null, on ? h('div.flights', flights) : null);
    const stub = on ? h('div.stub', done ? h('div.stampbox', { 'data-fresh': false }, pic(stamp(P.code, P.ink), 'stamp')) : h('div.count', h('strong.num', `${starsAt(S, place)}`), h('span', 'of 12 stars'))) : h('div.stub', btn('', `Go to ${PLACES.find((p) => p.id === next.place).name}`, () => this.act.place(next.place)));
    this.pass.replaceChildren(face, stub); this.pass.style.setProperty('--stock', P.stock); this.pass.style.setProperty('--stamp', P.ink); this.pass.toggleAttribute('data-shut', !on); if (slide) this.passUp(true); this.coins(S.coins); this._badge();
  }
  passUp(on) { this.pass.toggleAttribute('data-up', on); this.pass.inert = !on; }
  slam() { const b = this.pass.querySelector('.stampbox'); if (b) b.setAttribute('data-fresh', 'true'); }
  placePins(f) { for (const p of PLACES) { const q = f(p.id); this.pins[p.id].style.transform = `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px)`; } }
  _badge() { const S = this.save, n = PARTS.filter((p) => S.up[p.id] < MAX_TIER && COST[S.up[p.id]] <= S.coins).length; for (const b of this.root.querySelectorAll('.badge')) { b.hidden = !n; b.textContent = n; b.setAttribute('aria-label', `${n} upgrades you can afford`); } return n; }

  // ---- money: counts up, never jumps -----------------------------------------------------------------
  coins(n, quick = true) { clearInterval(this.roll); const set = (v) => { for (const e of this.root.querySelectorAll('.purse .num')) e.textContent = nf.format(v); }; if (quick || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.money = n; set(n); return; } const from = this.money, t0 = performance.now(); this.money = n; this.roll = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 380), e = 1 - (1 - k) ** 3; set(Math.round(from + (n - from) * e)); if (k === 1) clearInterval(this.roll); }, 33); }

  // ---- hangar --------------------------------------------------------------------------------------
  _hangar() {
    const s = this.screens.hangar; this.rows = {}; const list = h('ul.parts');
    for (const p of PARTS) { const pips = h('span.pips', { role: 'img' }, Array.from({ length: MAX_TIER }, () => h('i'))), stat = h('span.stat'), b = h('button.btn.price', { type: 'button', onclick: () => this.act.buy(p.id) }, h('span.face', pic(coin()), h('span.num'))); this.rows[p.id] = { pips, stat, b, li: h('li', pic(part(p.id), 'gear'), h('div.what', h('h3', p.name), h('p', p.does), h('div.line', pips, stat)), b) }; list.append(this.rows[p.id].li); }
    this.lv = h('span.num'); this.form = h('h2'); this.blurb = h('p.sub'); this.goal = h('p.goal'); this.bar = h('i');
    s.append(h('header.bar', iconBtn('back', 'Back to the map', () => this.act.back()), h('span.gap'), purse()), (this.plate = h('div.plate', h('span.lv', 'Level ', this.lv), this.form, this.blurb)), (this.bench = h('div.bench', h('div.track', h('span.rail', this.bar), this.goal), list)));
  }
  hangar() {
    const S = this.save, L = planeLevel(S.up), f = formOf(L), now = statsOf(S.up); this.lv.textContent = L; this.form.textContent = FORMS[f].name; this.blurb.textContent = FORMS[f].blurb;
    const lo = FORM_AT[f], hi = FORM_AT[f + 1]; this.bar.style.transform = `scaleX(${hi ? (L - lo) / (hi - lo) : 1})`; this.goal.textContent = hi ? `${FORMS[f + 1].name} at level ${hi}` : 'Every airframe unlocked';
    for (const p of PARTS) { const r = this.rows[p.id], t = S.up[p.id], full = t >= MAX_TIER, c = COST[t], ok = !full && c <= S.coins; [...r.pips.children].forEach((i, k) => i.toggleAttribute('data-on', k < t)); r.pips.setAttribute('aria-label', `${t} of ${MAX_TIER}`); r.stat.replaceChildren(p.unit(now), ...(full ? [] : [h('span.to', '→'), h('b', p.unit(statsOf({ ...S.up, [p.id]: t + 1 })))]));
      r.b.toggleAttribute('data-full', full); r.b.toggleAttribute('data-poor', !ok && !full); r.b.setAttribute('aria-disabled', !ok); r.b.querySelector('.num').textContent = full ? 'Full' : nf.format(c); r.b.setAttribute('aria-label', full ? `${p.name} is full` : ok ? `Upgrade ${p.name} for ${c} coins` : `${p.name} costs ${c} coins. You need ${c - S.coins} more`); }
  }
  bought(id) { const r = this.rows[id], i = [...r.pips.children].filter((e) => e.hasAttribute('data-on')).pop(); i?.animate?.([{ transform: 'scale(1.9)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(0.23,1,0.32,1)' }); }
  refuse(id) { this.rows[id].b.animate?.([0, -3, 3, -2, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 220 }); }

  // ---- in the air ---------------------------------------------------------------------------------
  _hud() {
    const s = this.screens.hud; this.bags = h('span.num', '0'); this.drop = h('button.btn.drop', { type: 'button', 'aria-label': 'Drop luggage', onpointerdown: (e) => { e.preventDefault(); this.act.drop(); } }, h('span.face', icon('bag'), this.bags));
    this.drop.addEventListener('click', (e) => { if (e.detail === 0) this.act.drop(); });
    this.shots = h('span.num', '0'); this.fire = h('button.btn.fire', { type: 'button', 'aria-label': 'Fire a rocket', onpointerdown: (e) => { e.preventDefault(); this.act.boost(); } }, h('span.face', icon('rocket'), this.shots)); this.fire.addEventListener('click', (e) => { if (e.detail === 0) this.act.boost(); });
    this.mD = h('span.num', '0'); this.mH = h('b.num', '0'); this.mN = h('span'); this.mBar = h('i'); this.gauge = h('div.meter', { 'aria-hidden': 'true' }, h('p.dist', this.mD, h('span.u', 'm')), h('p.up', this.mH, ' m high'), h('p.leg', h('span.rail', this.mBar), this.mN)); this.welcome = h('div.arrive', { 'aria-hidden': 'true' }, h('h2'), h('p')); this.under = h('div.below', { 'aria-hidden': 'true' }, h('b'), h('span')); s.append(this.gauge, this.welcome, this.under, this.fire);
    s.append(h('header.bar', iconBtn('pause', 'Pause', () => this.act.pause()), iconBtn('retry', 'Restart flight', () => this.act.restart(), 'quiet'), (this.flight = h('p.flightname')), h('span.gap'), (this.runPurse = h('div.purse', { 'aria-label': 'Coins this flight' }, pic(coin()), h('span.run', '0')))), (this.tip = h('p.tip')), this.drop);
  }
  haul(on) { this.screens.hud.toggleAttribute('data-haul', on); this.welcome.removeAttribute('data-on'); }
  /** Called every frame, so it only touches what has changed. */
  meter(d, hi, next, left) { if (d !== this._d) { this._d = d; this.mD.textContent = nf.format(d); } if (hi !== this._h) { this._h = hi; this.mH.textContent = nf.format(hi); } if (next !== this._n) { this._n = next; this.mN.textContent = next; } const k = Math.round((1 - left / 6000) * 200) / 200; if (k !== this._k) { this._k = k; this.mBar.style.transform = `scaleX(${Math.max(0, k)})`; } }
  below(name, does) { this.under.children[0].textContent = name || ''; this.under.children[1].textContent = does || ''; this.under.toggleAttribute('data-on', !!name); }
  arrive(t, sub) { const w = this.welcome; w.children[0].textContent = t; w.children[1].textContent = sub; w.setAttribute('data-on', ''); clearTimeout(this.wT); this.wT = setTimeout(() => w.removeAttribute('data-on'), 2300); }
  rockets(n, ready) { this.fire.toggleAttribute('data-on', !!ready); this.fire.toggleAttribute('data-none', !n); this.shots.textContent = n; this.fire.setAttribute('aria-label', `Fire a rocket, ${n} left`); }
  hud(level) { const P = PLACES.find((p) => p.id === level.place); this.flight.replaceChildren(h('b', level.name), h('span', ` ${P.name} ${level.n}`)); }
  run(n) { this.runPurse.querySelector('.run').textContent = nf.format(n); }
  hint(t) { if (t) this.tip.textContent = t; this.tip.toggleAttribute('data-on', !!t); }
  cargo(n, ready) { this.drop.toggleAttribute('data-on', n > 0 && ready); this.bags.textContent = n; }

  // ---- dialogs ------------------------------------------------------------------------------------
  _modal() { this.dlg = h('div.modal', { role: 'dialog', 'aria-modal': 'true', inert: true, onpointerdown: (e) => { if (e.target === this.dlg) this.dismiss?.(); } }); this.root.append(this.dlg); }
  dialog(card, dismiss) { this.dismiss = dismiss || null; this.dlg.replaceChildren(card); this.dlg.inert = false; this.dlg.setAttribute('aria-label', card.querySelector('h2')?.textContent || 'Dialog'); void this.dlg.offsetWidth; this.dlg.setAttribute('data-on', ''); this.back = document.activeElement; for (const e of Object.values(this.screens)) e.inert = true; card.querySelector('[data-first]')?.focus({ preventScroll: true }); }
  shut() { if (this.dlg.inert) return; this.dlg.removeAttribute('data-on'); this.dlg.inert = true; this.dismiss = null; for (const [k, e] of Object.entries(this.screens)) e.inert = k !== this.on; if (this.back?.isConnected) this.back.focus?.({ preventScroll: true }); }
  get shown() { return !this.dlg.inert; }
  settings({ playing, resume, restart, leave }) {
    const sw = (k, name) => h('button.switch', { type: 'button', role: 'switch', 'aria-checked': this.save.opt[k], onclick: (e) => { const v = !this.save.opt[k]; this.act.opt(k, v); e.currentTarget.setAttribute('aria-checked', v); } }, h('span', name), h('i', h('b')));
    this.dialog(h('div.card.menu', h('h2', playing ? 'Paused' : 'Settings'), h('div.switches', sw('sound', 'Sound'), sw('music', 'Music'), sw('shake', 'Screen shake'), sw('flash', 'Flashes')), h('div.acts', btn('primary', playing ? 'Resume' : 'Done', resume, { attr: { 'data-first': true } }), playing ? btn('', 'Restart', restart, { icon: 'retry' }) : null, playing ? btn('', 'Map', leave, { icon: 'map' }) : null)), resume);
  }
  /** The bill for a long haul. */
  landed(r) {
    const rows = [['Distance', `+${nf.format(r.forDist)}`], ['Height', `+${nf.format(r.forHeight)}`], ['Picked up', `+${nf.format(r.coins)}`], r.pay > 1 ? ['Landing', `×${r.pay}`] : null].filter(Boolean), total = h('strong.num', '0'), tag = (on) => (on ? h('span.new', 'New best') : null), dist = h('strong.num', nf.format(r.dist)), high = h('strong.num', nf.format(r.height));
    const card = h('div.card.result.landed', { style: { '--stock': r.place.stock, '--stamp': r.place.ink } }, h('p.sub', `${r.site}, ${r.place.name}`), h('h2', r.title), h('div.marks', h('p', dist, h('span', 'm far'), tag(r.far)), h('p', high, h('span', 'm high'), tag(r.high))), h('dl', rows.map(([a, b]) => h('div', h('dt', a), h('dd', b)))), h('p.total', pic(coin()), total), h('p.why', r.goal),
      h('div.acts', btn('primary', 'Fly again', r.again, { icon: 'retry', attr: { 'data-first': true } }), btn(r.can ? 'gold' : '', 'Hangar', r.hangar, { icon: 'wrench', after: h('span.badge', { hidden: true }) }), btn('', 'Map', r.leave, { icon: 'map' })));
    this.dialog(card); this._badge(); this._count(total, r.had, r.now, 340, r.onTally);
  }
  _count(el, from, to, wait, tally) { const still = matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now() + (still ? 0 : wait); let last = -1; const tick = () => { if (!el.isConnected) return; const k = Math.max(0, Math.min(1, (performance.now() - t0) / 620)), v = still ? to : Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (v !== last) { el.textContent = nf.format(v); if (last >= 0) tally(k * 10); last = v; } if (v !== to) requestAnimationFrame(tick); }; tick(); }
  result(r) {
    const P = PLACES.find((p) => p.id === r.level.place), rows = [['Coins', r.coins], r.bonus ? ['New stars', r.bonus] : null].filter(Boolean), total = h('strong.num', '0');
    const card = h(`div.card.result${r.won ? '' : '.lost'}`, { style: { '--stock': r.won ? P.stock : '#e6e1f4', '--stamp': P.ink } }, h('p.sub', `${P.name}, flight ${r.level.n}`), h('h2', r.title), r.won ? h('div.big', Array.from({ length: 3 }, (_, i) => h('span.slot', pic(star(false, true)), i < r.stars ? pic(star(true, true), 'lit') : null))) : h('p.why', r.why),
      h('dl', rows.map(([a, b]) => h('div', h('dt', a), h('dd', `+${nf.format(b)}`)))), h('p.total', pic(coin()), total), h('div.acts', btn('primary', r.main.label, r.main.go, { icon: r.main.icon, attr: { 'data-first': true } }), r.won ? btn('', 'Again', r.again, { icon: 'retry' }) : btn('', 'Map', r.leave, { icon: 'map' }), r.won ? btn('', 'Map', r.leave, { icon: 'map' }) : null, btn('', 'Hangar', r.hangar, { icon: 'wrench', after: h('span.badge', { hidden: true }) })));
    this.dialog(card); this._badge(); const still = matchMedia('(prefers-reduced-motion: reduce)').matches; [...card.querySelectorAll('.lit')].forEach((e, i) => { e.style.setProperty('--d', `${still ? 0 : 260 + i * 190}ms`); setTimeout(() => this.shown && r.onStar(i + 1), still ? 0 : 330 + i * 190); });
    this._count(total, r.had, r.now, 320 + r.stars * 190, r.onTally);
  }
}
export { LEVELS };
