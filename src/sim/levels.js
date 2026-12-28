// Six stops round the world, four levels each. Every stop introduces one new thing, lets you try it
// somewhere cheap, then builds to a fort with the Gremlin King in it.
export const PLACES = [
  { id: 'prairie',   name: 'Kansas',    code: 'KAN', land: 'United States', lat: 38.5, lon: -98, news: 'Gremlins took the luggage. All of it.', stock: '#d8efc4', ink: '#2f6d3a' },
  { id: 'paris',     name: 'Paris',     code: 'PAR', land: 'France',   lat: 48.8, lon: 2.3,  news: 'New here: balloons. Pop one and whatever it carries falls.', stock: '#ffd9cf', ink: '#b23a5e' },
  { id: 'cairo',     name: 'Cairo',     code: 'CAI', land: 'Egypt',    lat: 30, lon: 31.2,   news: 'New here: stone, and the TNT to deal with it.', stock: '#ffe3a6', ink: '#a8541c' },
  { id: 'kyoto',     name: 'Kyoto',     code: 'KYO', land: 'Japan',    lat: 35, lon: 135.8,  news: 'New here: wind. Watch the petals, then aim off.', stock: '#ffd3e4', ink: '#a12f6b' },
  { id: 'reykjavik', name: 'Reykjavik', code: 'REY', land: 'Iceland',  lat: 64.1, lon: -21.9, news: 'New here: geysers. Free height, if you time it.', stock: '#cfeaf7', ink: '#22589a' },
  { id: 'storm',     name: 'Bermuda',   code: 'BDA', land: 'Atlantic', lat: 32.3, lon: -64.8, news: 'New here: thunderheads. They drink your fuel.', stock: '#d9d2f0', ink: '#4b2f92' },
];

const L = (place, name, o, build) => ({ place, name, planes: 3, par: 1, width: 760, ...o, build });

export const LEVELS = [
  // ---------------------------------------------------------------- Kansas: aim, then throttle
  L('prairie', 'First grudge', { tip: 'aim' }, (b) => b.put('crate', 432).put('crate', 448).g('s', 440).put('case', 500).put('trunk', 526).arc(190, 108, 360, 92, 26, 6)),
  L('prairie', 'Open house', { tip: 'throttle', planes: 4 }, (b) => b.row(446, 2, { who: ['s', null], on: ['s', 'case'] }).put('crate', 428).arc(200, 128, 400, 150, 34, 7)),
  L('prairie', 'Lost and found', { width: 800, planes: 4 }, (b) => b.stack(420, 'crate', 'crate').g('s', 420).row(470, 1, { who: ['m'], on: ['trunk'] }).stack(552, 'big', 'case').g('s', 552).arc(220, 120, 420, 130, 40, 7)),
  L('prairie', 'The barn', { width: 840, par: 2, planes: 4, king: true }, (b) => b.stack(456, 'big', 'big').stack(520, 'big', 'big').g('k', 488).put('plank', 488, { y: 48 }).put('beam', 456, { y: 56 }).put('beam', 520, { y: 56 }).put('case', 488, { y: 56 }).g('s', 574).put('crate', 600).g('s', 600).arc(210, 130, 440, 140, 50, 8)),

  // ---------------------------------------------------------------- Paris: glass and balloons
  L('paris', 'Window shopping', { width: 800 }, (b) => b.row(440, 2, { post: 'gpost', top: 'gplank', who: ['s', 's'] }).row(464, 1, { post: 'gpost', top: 'gplank', who: ['s'] }).arc(210, 100, 400, 80, 40, 7)),
  L('paris', 'Hot air', { width: 820, tip: 'balloon' }, (b) => b.balloon(500, 92, { who: 's', color: 0 }).balloon(580, 132, { who: 's', color: 1 }).stack(440, 'crate', 'case').arc(230, 150, 470, 170, 30, 7)),
  L('paris', 'Special delivery', { width: 840, par: 1 }, (b) => b.balloon(476, 142, { load: 'big', color: 2 }).row(452, 1, { post: 'gpost', top: 'gplank', who: ['m'] }).row(536, 1, { post: 'post', top: 'gplank', who: ['s'], on: ['s'] }).arc(230, 170, 450, 210, 26, 7)),
  L('paris', 'The pavilion', { width: 880, par: 2, planes: 4, king: true }, (b) => b.row(452, 3, { post: 'gpost', top: 'gplank', who: ['s', null, 's'], on: [null, null, null] }).stack(494, 'big', 'big').stack(554, 'big', 'big').g('k', 524).put('gplank', 524, { y: 88 }).put('trunk', 524).balloon(420, 150, { who: 's', color: 0 }).balloon(636, 150, { load: 'big', color: 1 }).arc(230, 150, 420, 215, 20, 7)),

  // ---------------------------------------------------------------- Cairo: stone and TNT
  L('cairo', 'Short fuse', { width: 820, tip: 'tnt' }, (b) => b.stack(446, 'scube', 'scube', 'scube').put('tnt', 466).g('s', 488).stack(512, 'scube', 'scube').g('s', 512).arc(220, 110, 420, 100, 40, 7)),
  L('cairo', 'Little pyramid', { width: 840 }, (b) => { for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) b.put('scube', 440 + i * 16); b.g('s', 480).put('slab', 480, { y: 16 }).put('scube', 448, { y: 16 }).put('scube', 512, { y: 16 }).put('tnt', 480).put('scube', 464, { y: 26 }).put('scube', 496, { y: 26 }).put('beam', 480, { y: 42 }).g('m', 480).put('crate', 560).g('s', 560).arc(220, 130, 440, 120, 50, 8); }),
  L('cairo', 'High mesa', { width: 900, par: 1 }, (b) => b.ledge(560, 150, 72).row(506, 2, { who: ['s', null], on: ['s', 'tnt'] }).g('m', 620).stack(452, 'crate', 'crate').g('s', 452).arc(230, 160, 480, 190, 40, 8)),
  L('cairo', 'Tomb of the king', { width: 920, par: 2, planes: 4, king: true }, (b) => b.stack(466, 'sbig', 'sbig').stack(530, 'sbig', 'sbig').g('k', 498).put('slab', 498, { y: 48 }).put('tnt', 498).put('scube', 481, { y: 58 }).put('scube', 515, { y: 58 }).put('beam', 498, { y: 74 }).g('s', 498).put('tnt', 442).put('tnt', 554).stack(600, 'scube', 'scube').g('m', 600).g('s', 576).arc(220, 140, 460, 150, 60, 9)),

  // ---------------------------------------------------------------- Kyoto: wind
  L('kyoto', 'Headwind', { width: 840, tip: 'wind', gusts: [{ x: 250, y: -330, w: 120, h: 330, fx: -170 }] }, (b) => b.row(452, 2, { who: ['s', null], on: ['s', null] }).put('case', 524).g('s', 580).arc(240, 130, 440, 120, 40, 7)),
  L('kyoto', 'Three roofs', { width: 860, gusts: [{ x: 260, y: -360, w: 110, h: 360, fx: -190 }] }, (b) => b.row(470, 2, { who: ['m', null], on: [] }).row(494, 1, { who: ['s'], top: 'plank' }).put('beam', 518).g('s', 518).put('case', 600).arc(230, 170, 480, 200, 30, 8)),
  L('kyoto', 'Updraft', { width: 940, planes: 4, par: 2, gusts: [{ x: 330, y: -420, w: 90, h: 420, fy: -420 }] }, (b) => b.ledge(600, 130, 118).row(548, 2, { who: ['s', 'm'], on: [null, 's'] }).stack(500, 'crate', 'crate').g('s', 500).arc(320, 110, 560, 230, 20, 8)),
  L('kyoto', 'The golden roof', { width: 940, par: 2, planes: 4, king: true, gusts: [{ x: 270, y: -420, w: 90, h: 420, fx: -210 }, { x: 640, y: -380, w: 90, h: 380, fx: -140 }] }, (b) => b.row(464, 3, { who: ['s', null, 's'], on: [] }).row(488, 2, { who: ['s', null], on: [] }).stack(512, 'short').stack(560, 'short').put('plank', 536).g('k', 536).stack(660, 'crate', 'crate').g('m', 660).arc(230, 180, 520, 260, 20, 9)),

  // ---------------------------------------------------------------- Reykjavik: ice and geysers
  L('reykjavik', 'Thin ice', { width: 840 }, (b) => b.row(446, 2, { post: 'ipost', top: 'iplank', who: ['s', 'm'], on: ['icube', 's'] }).stack(570, 'ibig').g('s', 570).arc(220, 110, 430, 100, 50, 7)),
  L('reykjavik', 'Free lift', { width: 920, planes: 4, par: 2, tip: 'geyser' }, (b) => b.geyser(330, { every: 3, hold: 1.8 }).ledge(486, 40, 104).ledge(580, 148, 60).row(530, 2, { post: 'ipost', top: 'iplank', who: ['s', 's'], on: ['s', null] }).arc(320, 90, 330, 240, 0, 5).arc(380, 236, 540, 150, 12, 5)),
  L('reykjavik', 'Ice hotel', { width: 920, par: 1 }, (b) => b.row(452, 3, { post: 'ipost', top: 'iplank', who: ['s', 'm', 's'], on: [null, null, null] }).row(476, 2, { post: 'ipost', top: 'iplank', who: ['s', null], on: ['icube', null] }).put('icube', 524).put('tnt', 640).g('m', 664).geyser(372, { every: 3.6, hold: 1.4, at: 1.8 }).arc(230, 140, 470, 150, 50, 8)),
  L('reykjavik', 'The frozen throne', { width: 980, par: 2, planes: 4, king: true }, (b) => b.geyser(360, { every: 3.2, hold: 1.6 }).ledge(560, 210, 48).stack(506, 'ibig', 'ibig').stack(570, 'ibig', 'ibig').g('k', 538).put('iplank', 538, { y: 96 }).put('icube', 506, { y: 96 }).put('icube', 570, { y: 96 }).g('s', 538).row(600, 1, { post: 'ipost', top: 'iplank', who: ['m'], on: ['s'] }).put('tnt', 480).stack(700, 'scube', 'scube').g('s', 700).arc(240, 170, 500, 200, 40, 9)),

  // ---------------------------------------------------------------- Bermuda: everything at once
  L('storm', 'Weather warning', { width: 880, tip: 'cloud' }, (b) => b.cloud(350, 170).row(470, 2, { who: ['m', 's'], on: ['drum', 's'] }).stack(610, 'crate', 'crate').g('s', 610).arc(230, 90, 440, 80, 40, 7)),
  L('storm', 'Wreck of the Bagatelle', { width: 960, planes: 4, par: 2 }, (b) => b.cloud(330, 210).cloud(440, 130, 20).ledge(570, 170, 40).put('drum', 504).row(530, 2, { who: ['m', 's'], on: ['trunk', 's'] }).put('tnt', 636).g('s', 700).put('tyre', 460).arc(220, 60, 420, 60, 30, 7)),
  L('storm', 'Eye of it', { width: 1000, par: 2, planes: 4, gusts: [{ x: 300, y: -420, w: 80, h: 420, fy: -380 }] }, (b) => b.cloud(430, 160).balloon(520, 190, { who: 'm', color: 2 }).ledge(640, 120, 90).row(592, 2, { post: 'spost', top: 'slab', who: ['m', 's'], on: ['tnt', 's'] }).stack(520, 'sbig', 'crate').g('s', 520).put('tnt', 548).arc(310, 120, 500, 270, 10, 8)),
  L('storm', 'Return of the luggage', { width: 1060, par: 2, planes: 5, king: true }, (b) => b.cloud(340, 220).cloud(470, 170).stack(484, 'scube', 'scube', 'scube').put('tnt', 504).ledge(620, 200, 36).stack(556, 'sbig', 'sbig').stack(620, 'sbig', 'sbig').g('k', 588).put('slab', 588, { y: 84 }).put('tnt', 588).put('trunk', 547, { y: 84 }).row(640, 1, { post: 'spost', top: 'slab', who: ['m'], on: ['s'] }).stack(704, 'trunk', 'case', 'trunk').g('m', 704).balloon(700, 200, { who: 's', load: 'big', color: 0 }).put('drum', 780).g('s', 800).arc(230, 70, 460, 60, 40, 9)),
].map((l, i) => ({ ...l, id: `${l.place}-${(i % 4) + 1}`, n: (i % 4) + 1, i }));
export const levelsOf = (place) => LEVELS.filter((l) => l.place === place);
