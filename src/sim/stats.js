// The hangar: six parts, five steps each. Every number the plane flies by comes from here.
export const PARTS = [
  { id: 'engine', name: 'Engine', does: 'Harder launch, stronger throttle', unit: (s) => `${Math.round(s.thrust)} kN` },
  { id: 'wings',  name: 'Wings',  does: 'Longer glide, tighter climb',      unit: (s) => `${Math.round(s.lift * 100)}% lift` },
  { id: 'tank',   name: 'Fuel tank', does: 'More seconds of throttle',      unit: (s) => `${s.fuel.toFixed(1)} s` },
  { id: 'boost',  name: 'Rockets',   does: 'Strap-on boosters, one shove each', unit: (s) => `${s.rockets} ${s.rockets > 1 ? 'rockets' : 'rocket'}` },
  { id: 'nose',   name: 'Nose cone', does: 'Ploughs through forts, bounces off fields', unit: (s) => `×${(s.punch / 1.0).toFixed(1)} hit` },
  { id: 'cargo',  name: 'Cargo bay', does: 'Drop lost luggage that explodes', unit: (s) => (s.cargo ? `${s.cargo} ${s.cargo > 1 ? 'bags' : 'bag'}` : 'None') },
];
export const MAX_TIER = 5;
export const COST = [90, 220, 480, 950, 1700];
export const fresh = () => ({ engine: 0, wings: 0, tank: 0, boost: 0, nose: 0, cargo: 0 });

export function statsOf(u) {
  return {
    launch: 316 + u.engine * 10,                 // px/s at full pull
    thrust: 15 + u.engine * 2.4,                 // m/s² along the nose
    lift: 0.16 + u.wings * 0.085,                // share of gravity the wings hold up at speed
    turn: 1.7 + u.wings * 0.22,                  // rad/s of climb while throttling
    fuel: 0.7 + u.tank * 0.38,                   // seconds
    rockets: 1 + u.boost,
    punch: 1 + u.nose * 0.26, mass: 1.1 + u.nose * 0.22,
    cargo: u.cargo, blast: [0, 44, 48, 52, 58, 66][u.cargo],
  };
}
/** The same plane set up for the long haul: a bigger sky needs more of everything. */
export function haulOf(u) {
  const s = statsOf(u);
  return { ...s, launch: 350 + u.engine * 34, thrust: 12.5 + u.engine * 2.3, cap: 400 + u.engine * 44, lift: 0.24 + u.wings * 0.11, drag: 0.2 - u.wings * 0.018, turn: 1.5 + u.wings * 0.12, fuel: 1 + u.tank * 0.62, push: 560 + u.boost * 60, punch: s.punch * 1.7, keep: 0.6 + u.nose * 0.055 };
}
export const planeLevel = (u) => 1 + PARTS.reduce((n, p) => n + u[p.id], 0);
export const formOf = (level) => (level >= 25 ? 5 : level >= 18 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);
export const FORM_AT = [0, 1, 5, 11, 18, 25];
