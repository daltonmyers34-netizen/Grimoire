// ============================================================
// PLACES — the ready-made scenes of the Living Table.
// One catalogue read by the DM map, the phones and the TV, so all three
// always agree. A place is: a grid, what each square is made of, and its
// big moments (steps). mapState.place = {k, cols, rows, seed}; how far the
// moment has gone lives in the scene (scene.step), never in the map.
// Add a place: one entry here, and its look in js/world3d/places.js.
// ============================================================
var PLACE_W = 22, PLACE_H = 14;
function placeRnd(x, y, s) { var h = Math.sin(x * 127.1 + y * 311.7 + (s || 1) * 74.7) * 43758.5453; return h - Math.floor(h); }
function _in(x, y, x0, y0, x1, y1) { return x >= x0 && x <= x1 && y >= y0 && y <= y1; }
function _box(x0, y0, x1, y1, gaps) { var o = [], x, y; for (x = x0; x <= x1; x++) for (y = y0; y <= y1; y++) if ((x === x0 || x === x1 || y === y0 || y === y1) && (gaps || []).indexOf(x + ',' + y) < 0) o.push(x + ',' + y); return o; }
function _prop(x, y, icon) { return { x: x, y: y, icon: icon, size: 1 }; }
function _edge(icon, test) { var o = [], x, y; for (y = 0; y < PLACE_H; y++) for (x = 0; x < PLACE_W; x++) if (test(x, y)) o.push(_prop(x, y, typeof icon === 'function' ? icon(x, y) : icon)); return o; }
// The ship's outline on the flat map: square stern, pointed bow, every deck square inside
function hullPath(ctx, C) { ctx.moveTo(1.8 * C, 4.5 * C); ctx.quadraticCurveTo(3 * C, 3.85 * C, 5 * C, 3.85 * C); ctx.lineTo(15 * C, 3.85 * C); ctx.quadraticCurveTo(19.6 * C, 3.9 * C, 21.5 * C, 7 * C); ctx.quadraticCurveTo(19.6 * C, 10.1 * C, 15 * C, 10.15 * C); ctx.lineTo(5 * C, 10.15 * C); ctx.quadraticCurveTo(3 * C, 10.15 * C, 1.8 * C, 9.5 * C); ctx.closePath(); }
function shipHalf(x) { return x < 2 || x > 19 ? 0 : x > 15 ? 3 - (x - 15) * 0.62 : x < 4 ? 2.6 : 3; }

var PLACES = {
  tavern: {
    label: 'Tavern', name: 'The Tavern', re: /\b(tavern|inn|alehouse|pub|taproom|common room|bar ?room)\b/i, example: 'A crowded tavern at night, rain outside, three bandits', time: 'night', fog: 0.05, ground: 'grass',
    walls: _box(3, 2, 18, 11, ['10,11', '11,11']),
    props: [_prop(6, 6, 'table'), _prop(9, 8, 'table'), _prop(13, 6, 'table'), _prop(15, 9, 'table'), _prop(6, 9, 'table'), _prop(5, 3, 'barrel'), _prop(7, 3, 'keg'), _prop(9, 3, 'keg'), _prop(17, 10, 'crate'), _prop(4, 10, 'barrel'), _prop(16, 3, 'fire')],
    tile: function(x, y) { return _in(x, y, 5, 4, 12, 4) ? 'bar' : _in(x, y, 3, 2, 18, 11) ? 'floor' : (x === 10 || x === 11) && y > 11 ? 'path' : 'grass'; },
    area: function(x, y) { return _in(x, y, 4, 3, 17, 10); },
    steps: [
      { go: 'Set it on fire', title: 'Fire', log: 'The tavern is on fire', past: 'The tavern caught fire', now: 'The tavern is burning', dice: '2d6', type: 'fire', save: 'dex', dc: 12, half: true, hint: 'Everyone inside is in the smoke and flames.' },
      { go: 'Bring the roof down', title: 'The roof comes down', log: 'The burning roof crashes in', past: 'The burning roof crashed in', now: 'Burned to the ground', dice: '4d6', type: 'fire', save: 'dex', dc: 14, half: true, hint: 'Burning beams land on everyone still inside.' }]
  },
  town: {
    label: 'Town street', name: 'The Market Street', re: /\b(town|village|street|market|city|alley|town square|hamlet)\b/i, example: 'Village street at dusk, light fog, four goblins', time: 'dusk', fog: 0.12, ground: 'grass', walls: [],
    buildings: [{ x: 1, y: 1, w: 4, h: 4, type: 'house' }, { x: 6, y: 1, w: 4, h: 4, type: 'inn' }, { x: 12, y: 1, w: 4, h: 4, type: 'smithy' }, { x: 17, y: 1, w: 4, h: 4, type: 'house' }],
    props: [_prop(5, 6, 'crate'), _prop(10, 5, 'barrel'), _prop(16, 6, 'crate'), _prop(11, 9, 'fountain'), _prop(2, 10, 'tree'), _prop(19, 10, 'pine'), _prop(4, 12, 'pine'), _prop(17, 12, 'tree'), _prop(0, 7, 'tree'), _prop(8, 10, 'barrel')],
    tile: function(x, y) { return _in(x, y, 0, 6, 21, 8) || (_in(x, y, 9, 5, 12, 13)) ? 'path' : 'grass'; },
    area: function(x, y) { return _in(x, y, 5, 1, 16, 6); },
    steps: [
      { go: 'Set the street on fire', title: 'Fire', log: 'The street is burning', past: 'The street caught fire', now: 'The street is burning', dice: '2d6', type: 'fire', save: 'dex', dc: 12, half: true, hint: 'Everyone near the two burning buildings.' },
      { go: 'Let the houses fall', title: 'The houses fall', log: 'The burning houses collapse', past: 'The burning houses collapsed', now: 'Two buildings burned down', dice: '3d6', type: 'fire', save: 'dex', dc: 13, half: true, hint: 'Everyone in the shadow of the walls.' }]
  },
  crypt: {
    label: 'Crypt', name: 'The Crypt', re: /\b(crypt|tomb|catacombs?|mausoleum|dungeon|undercroft|burial|sepulch\w+|temple|ruins?)\b/i, example: 'Forgotten crypt, thin mist, five skeletons and a wight', time: 'night', fog: 0.35, ground: 'stone', under: true,
    walls: _box(1, 1, 20, 12, ['1,6', '1,7', '20,6', '20,7']).concat(['5,4', '9,4', '12,4', '16,4', '5,9', '9,9', '12,9', '16,9']),
    props: [_prop(3, 3, 'coffin'), _prop(7, 3, 'coffin'), _prop(14, 3, 'coffin'), _prop(18, 3, 'coffin'), _prop(3, 10, 'coffin'), _prop(18, 10, 'coffin'), _prop(7, 11, 'urn'), _prop(14, 11, 'urn')],
    tile: function(x, y) { return _in(x, y, 9, 2, 12, 3) ? 'dais' : 'stone'; },
    area: function(x, y) { return _in(x, y, 7, 3, 14, 10); },
    steps: [{ go: 'Bring the ceiling down', title: 'The ceiling gives way', log: 'The pillars crack and the ceiling comes down', past: 'The pillars cracked and the ceiling came down', now: 'The middle of the hall has caved in', dice: '4d6', type: 'bludgeoning', save: 'dex', dc: 14, half: true, hint: 'Everyone between the four middle pillars.' }]
  },
  lair: {
    label: "Dragon's lair", name: 'The Dragon\'s Lair', re: /\b(lair|cavern|cave|volcan\w+|lava|magma|hoard|underdark)\b/i, example: "Dragon's lair full of gold and lava, an adult red dragon", time: 'night', fog: 0.2, ground: 'cave', under: true,
    walls: _edge('', function(x, y) { var d = Math.min(x, y, 21 - x, 13 - y); return d === 0 || (d === 1 && placeRnd(x, y, 4) > 0.55 && !_in(x, y, 0, 5, 1, 8)); }).filter(function(p) { return !_in(p.x, p.y, 0, 6, 1, 7); }).map(function(p) { return p.x + ',' + p.y; }),
    props: [_prop(18, 3, 'chest'), _prop(16, 2, 'chest'), _prop(4, 3, 'rock'), _prop(12, 3, 'rock'), _prop(3, 11, 'rock')],
    tile: function(x, y) { var c = 10.4 + Math.sin(x * 0.55 + 1) * 1.1; return Math.abs(y - c) < 0.95 && !(x === 10 || x === 11) ? 'lava' : _in(x, y, 14, 2, 19, 5) ? 'gold' : 'rock'; },
    area: function(x, y) { return _in(x, y, 4, 3, 13, 9); },
    spots: { foe: [[16, 5], [14, 7], [15, 9], [18, 7], [13, 5], [17, 8], [12, 7], [18, 9]] },
    steps: [{ go: 'Shake the mountain', title: 'The mountain shakes', log: 'The cavern roof falls and the lava rises', past: 'The cavern roof fell and the lava rose', now: 'The roof has fallen and the lava is high', dice: '4d6', type: 'bludgeoning', save: 'dex', dc: 15, half: true, hint: 'Everyone under the falling rock. Lava touching a creature is up to you.' }]
  },
  ship: {
    label: 'Ship at sea', name: 'The Open Sea', re: /\b(ship|boat|galleon|at sea|open sea|ocean|aboard|sailing|deck|pirates?|kraken)\b/i, example: 'Aboard a ship in a storm, three sahuagin over the rail, something huge under the waves', time: 'day', fog: 0.1, ground: 'water', walls: [],
    props: [_prop(4, 5, 'crate'), _prop(4, 8, 'barrel'), _prop(12, 5, 'crate'), _prop(12, 8, 'barrel')],
    tile: function(x, y) { return Math.abs(y - 6.5) < shipHalf(x) ? 'deck' : 'sea'; },
    area: function(x, y, step) { return step === 2 ? _in(x, y, 8, 5, 18, 8) : Math.abs(y - 6.5) > shipHalf(x) - 1.6 && Math.abs(y - 6.5) < shipHalf(x); },
    spots: { ally: [[6, 6], [5, 7], [6, 8], [5, 5], [7, 7], [3, 6], [7, 5], [3, 7]], foe: [[14, 6], [15, 7], [13, 7], [15, 5], [16, 6], [14, 8], [17, 7], [11, 6]] },
    steps: [
      { go: 'Something takes hold', title: 'It has the ship', log: 'Tentacles rise out of the sea and take hold of the ship', past: 'Tentacles rose out of the sea and took hold of the ship', now: 'Tentacles hold the ship', dice: '3d6', type: 'bludgeoning', save: 'str', dc: 14, half: false, hint: 'Everyone standing at the rails.' },
      { go: 'Snap the mast', title: 'The mast is falling', log: 'The main mast snaps and falls along the deck', past: 'The main mast snapped and fell along the deck', now: 'The mast is down', dice: '4d6', type: 'bludgeoning', save: 'dex', dc: 14, half: true, hint: 'Everyone along the middle of the deck.' }]
  },
  swamp: {
    label: 'Swamp', name: 'The Drowned Wood', re: /\b(swamp|bog|marsh|bayou|mire|wetlands?|fen)\b/i, example: 'Swamp at night, thick fog, a hydra', time: 'night', fog: 0.6, ground: 'grass', walls: [],
    props: _edge('pine', function(x, y) { var d = Math.min(x, y, 21 - x, 13 - y); return d < 2 && placeRnd(x, y, 9) > 0.72; }).concat([_prop(4, 4, 'pine'), _prop(12, 10, 'rock')]),
    tile: function(x, y) { var v = Math.sin(x * 0.7 + 1.3) * Math.cos(y * 0.8 + 0.4) + Math.sin(x * 0.31 + y * 0.52) * 0.6; return v > 0.42 ? 'water' : 'mud'; },
    area: function(x, y) { return _in(x, y, 4, 5, 13, 6); },
    steps: [{ go: 'Drop the dead tree', title: 'It\'s coming down', log: 'A dead tree crashes down across the path', past: 'A dead tree crashed down across the path', now: 'A dead tree lies across the path', dice: '3d6', type: 'bludgeoning', save: 'dex', dc: 13, half: true, hint: 'Everyone in the line where the tree lands.' }]
  },
  forest: {
    label: 'Forest camp', name: 'The Forest Camp', re: /\b(forest|woods?|grove|clearing|camp\w*|jungle|wilderness|trees)\b/i, example: 'Forest camp at night, light mist, a pack of four wolves', time: 'night', fog: 0.15, ground: 'grass', walls: [],
    props: _edge(function(x, y) { return (x + y) % 2 ? 'tree' : 'pine'; }, function(x, y) { var d = Math.min(x, y, 21 - x); return (d < 2 && placeRnd(x, y, 5) > 0.5) || (y === 13 && (x < 3 || x > 18)); }).concat([_prop(9, 7, 'fire'), _prop(6, 10, 'tent'), _prop(11, 10, 'tent'), _prop(13, 4, 'rock'), _prop(4, 4, 'tree')]),
    tile: function(x, y) { var c = 17 + Math.sin(y * 0.7) * 1.2; return Math.abs(x - c) < 0.9 && y !== 7 ? 'water' : Math.abs(y - 7 - Math.sin(x * 0.4)) < 0.8 ? 'path' : 'grass'; },
    area: function(x, y) { return _in(x, y, 4, 5, 13, 6); },
    steps: [{ go: 'Drop the great tree', title: 'It\'s coming down', log: 'The great tree crashes down across the camp', past: 'The great tree crashed down across the camp', now: 'The great tree lies across the camp', dice: '4d6', type: 'bludgeoning', save: 'dex', dc: 13, half: true, hint: 'Everyone in the line where the tree lands.' }]
  }
};
// Everything that can stand on a map
var THING_NAMES = { tree: 'Tree', pine: 'Pine', bush: 'Bush', rock: 'Rock', rubble: 'Rubble', log: 'Log', fire: 'Campfire', tent: 'Tent', table: 'Table', chair: 'Stool', barrel: 'Barrel', keg: 'Keg', crate: 'Crate', chest: 'Chest', candle: 'Candles', door: 'Door', coffin: 'Coffin', urn: 'Urn', statue: 'Statue', skull: 'Skull', bones: 'Bones', trap: 'Trap', fountain: 'Fountain', egg: 'Egg', house: 'House' };
// What older saved maps call them
var OLD_THINGS = { '🌳': 'tree', '🌲': 'pine', '🌿': 'bush', '🪨': 'rock', '⛰': 'rock', '🪵': 'log', '🔥': 'fire', '⛺': 'tent', '🪑': 'table', '🛢': 'barrel', '🍺': 'keg', '📦': 'crate', '💰': 'chest', '🕯': 'candle', '🚪': 'door', '⚰': 'coffin', '⚱': 'urn', '🏺': 'urn', '🗿': 'statue', '💀': 'skull', '🦴': 'bones', '⛲': 'fountain', '🏠': 'house', '🏛': 'house' };
function thingKind(p) { var k = String(p.icon || '').replace(/\uFE0F/g, ''); return THING_NAMES[k] ? k : OLD_THINGS[k] || ''; }

var PLACE_SPOTS = { ally: [[6, 7], [5, 8], [7, 8], [5, 6], [4, 7], [7, 6], [4, 9], [6, 5]], foe: [[14, 7], [15, 5], [15, 8], [13, 8], [16, 6], [14, 9], [16, 8], [13, 5]] };

function placeOf(m) { return m && m.place && PLACES[m.place.k] || null; }
function placeMap(k) {
  var p = PLACES[k], n = 0, id = function(o) { return Object.assign({ id: 'pl' + (n++) }, o); };
  return { cols: PLACE_W, rows: PLACE_H, ground: p.ground, seed: 11, hiddenFromPlayers: false, walls: p.walls.slice(), props: p.props.map(id), buildings: (p.buildings || []).map(function(b) { return id(b); }),
    place: { k: k, cols: PLACE_W, rows: PLACE_H, seed: 11 } };
}
// Somewhere nobody should start: walls, lava, deep water, the bar
function placeSolid(m, x, y) { var p = placeOf(m); if (!p) return false; return ['sea', 'lava', 'water', 'bar'].indexOf(p.tile(x, y)) >= 0 || (m.walls || []).indexOf(x + ',' + y) >= 0 || (m.props || []).some(function(q) { return q.x === x && q.y === y; }) || (m.buildings || []).some(function(b) { return _in(x, y, b.x, b.y, b.x + b.w - 1, b.y + b.h - 1); }); }

function drawPlace2D(ctx, m, step) {
  var p = placeOf(m); if (!p) return; var C = m.cell, x, y, k, r, seed = m.place.seed; step = step || 0;
  ctx.save();
  var mark = function(fn) { for (y = 0; y < m.rows; y++) for (x = 0; x < m.cols; x++) if (p.area(x, y, step)) fn(x, y, placeRnd(x, y, 77), placeRnd(x, y, 78)); };
  var log = function(x0, y0, len, w, c) { ctx.fillStyle = c; ctx.fillRect(x0 * C, (y0 - w / 2) * C, len * C, w * C); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x0 * C, y0 * C, len * C, w / 2 * C); };
  if (m.place.k === 'ship') {
    ctx.beginPath(); hullPath(ctx, C); ctx.lineWidth = C * 0.26; ctx.strokeStyle = '#2c1b0f'; ctx.stroke(); ctx.lineWidth = C * 0.13; ctx.strokeStyle = '#6d4727'; ctx.stroke();
    [[8.5, 7], [14.5, 7]].forEach(function(q) { ctx.beginPath(); ctx.arc(q[0] * C, q[1] * C, C * 0.24, 0, 7); ctx.fillStyle = '#3a2414'; ctx.fill(); });
    if (step >= 1) { ctx.lineCap = 'round'; for (k = 0; k < 6; k++) {
      // An arm out of the water and over the rail, thinner towards the tip, suckers down one side
      var top = k % 2, bx = 3.6 + k * 2.6, by = top ? 2.4 : 11.6, d = top ? 1 : -1, pts = [], n;
      for (n = 0; n <= 14; n++) { var t = n / 14; pts.push([bx + Math.sin(t * 3.6 + k) * 0.55 + t * 0.5, by + d * t * 3.3]); }
      [['rgba(0,0,0,0.3)', 0.1, 0], ['#5d2a3c', 0, 0], ['#8a4358', 0, 0.12]].forEach(function(l) { for (n = 0; n < 14; n++) { ctx.beginPath(); ctx.moveTo((pts[n][0] + l[1]) * C, (pts[n][1] + l[1]) * C); ctx.lineTo((pts[n + 1][0] + l[1]) * C, (pts[n + 1][1] + l[1]) * C); ctx.lineWidth = Math.max(0.07, 0.46 * (1 - n / 16) - l[2]) * C; ctx.strokeStyle = l[0]; ctx.stroke(); } });
      ctx.fillStyle = '#d9a3a8'; for (n = 2; n < 13; n++) { ctx.beginPath(); ctx.arc((pts[n][0] - 0.09 * (1 - n / 16)) * C, pts[n][1] * C, C * 0.055 * (1.2 - n / 16), 0, 7); ctx.fill(); }
    } }
    if (step >= 2) { log(8.5, 7, 9.5, 0.42, '#6b4526'); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(12.1 * C, 5.3 * C, 2.7 * C, 3.5 * C); [0, 1, 2, 3, 4].forEach(function(i) { ctx.fillStyle = i % 2 ? '#cfc3a4' : '#ddd2b6'; ctx.fillRect((12 + i * 0.52) * C, (5.2 + (i % 2) * 0.12) * C, 0.53 * C, 3.4 * C); }); }
  } else if (p.steps.length === 2 && step) {
    mark(function(x, y, a, b) { ctx.fillStyle = 'rgba(16,10,8,' + (step === 2 ? 0.72 : 0.34) + ')'; ctx.fillRect(x * C, y * C, C, C); if (step === 1 && a > 0.62) drawThing(ctx, 'blaze', (x + 0.5) * C, (y + 0.2 + b * 0.6) * C, C * (0.8 + b * 0.7), a); if (step === 2 && a > 0.8) { ctx.save(); ctx.translate((x + 0.5) * C, (y + 0.5) * C); ctx.rotate(b * 3); ctx.fillStyle = '#17100b'; ctx.fillRect(-C, -C * 0.09, C * 2, C * 0.26); ctx.fillStyle = '#4a3323'; ctx.fillRect(-C, -C * 0.13, C * 2, C * 0.2); ctx.fillStyle = '#d8621d'; ctx.fillRect(C * 0.86, -C * 0.13, C * 0.14, C * 0.2); ctx.restore(); } });
  } else if (step) {
    if (m.place.k === 'swamp' || m.place.k === 'forest') { log(4.5, 6, 9, m.place.k === 'forest' ? 0.8 : 0.5, '#5a4130'); for (k = 0; k < 9; k++) drawThing(ctx, m.place.k === 'forest' ? 'tree' : 'bush', (11.6 + placeRnd(k, 1, 2) * 2.4) * C, (4.9 + placeRnd(k, 2, 3) * 2.2) * C, C * (1 + placeRnd(k, 3, 4) * 0.5), placeRnd(k, 4, 5)); }
    else mark(function(x, y, a, b) { if (a < 0.42) return; ctx.fillStyle = a > 0.75 ? '#8b8178' : '#5f5751'; ctx.beginPath(); for (var i = 0; i < 6; i++) { var t = i / 6 * 6.28, R = C * (0.24 + 0.22 * placeRnd(x + i, y, 5)); ctx.lineTo((x + 0.5) * C + Math.cos(t) * R, (y + 0.35 + b * 0.3) * C + Math.sin(t) * R); } ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.stroke(); });
  }
  ctx.restore();
}
