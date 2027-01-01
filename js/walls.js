// ============================================================
// WALLS — what a wall means, for the DM app, the phones and the TV alike:
// you walk around it, you can't aim through it, and a blast doesn't reach past it.
// The DM can still drag anyone anywhere.
// ============================================================
// Everything that counts as a wall for now: shut doors, and walls made of magic. `looking`: you can see through a Wall of Force
function shutDoors(m, looking) {
  var out = []; ((m && m.props) || []).forEach(function(p) { if (p.kind === 'aoe') { if (p.solid && p.squares && !(looking && p.solid === 'force')) out = out.concat(p.squares); } else if (p.shut && thingKind(p) === 'door') out.push(p.x + ',' + p.y); });
  return out;
}
// The squares a wall of magic stands on. It lies across the way from the caster to the spot they picked, unless they
// turned it (0 to 3, an eighth of a circle each), and grows from there both ways until something stops it.
// `ring`: all the way around the spot instead. `tight`: no gaps to slip through on a slant
function wallSquares(m, at, from, ft, o) {
  o = o || {}; var S = {}, out = [], got = {}, n = Math.max(1, Math.round(ft / 5)); (m.walls || []).concat(shutDoors(m)).forEach(function(k) { S[k] = 1; });
  var put = function(x, y) { var k = x + ',' + y; if (x < 0 || y < 0 || x >= m.cols || y >= m.rows || S[k]) return false; if (!got[k]) { got[k] = 1; out.push(k); } return true; };
  if (o.ring) { for (var y = -n; y <= n; y++) for (var x = -n; x <= n; x++) if (Math.max(Math.abs(x), Math.abs(y)) === n) put(at.x + x, at.y + y); return out; }
  var t = wallTurn(at, from, o.turn), d = [[1, 0], [1, 1], [0, 1], [-1, 1]][t], ends = [true, true]; if (t % 2) n = Math.max(1, Math.round(n * 0.75));
  if (!put(at.x, at.y)) return out;
  for (var i = 1, left = n - 1; left > 0 && (ends[0] || ends[1]); i++) [1, -1].forEach(function(way, e) {
    if (!ends[e] || left <= 0) return; var px = at.x + d[0] * i * way, py = at.y + d[1] * i * way;
    if (t % 2 && o.tight && !put(px, py - d[1] * way) && !put(px - d[0] * way, py)) { ends[e] = false; return; }
    if (put(px, py)) left--; else ends[e] = false;
  });
  return out;
}
function wallTurn(at, from, turn) {
  if (turn !== undefined && turn !== null && turn !== '' && !isNaN(turn)) return ((parseInt(turn, 10) % 4) + 4) % 4;
  if (!from || from.x === at.x && from.y === at.y) return 0;
  return (((Math.round(Math.atan2(at.y - from.y, at.x - from.x) / (Math.PI / 4)) + 2) % 4) + 4) % 4;
}
// The hot side of a Wall of Fire: everything within `ft` on the side away from the caster
function hotSide(p, q) {
  if (!p.hot || !p.squares) return false; var near = p.squares.some(function(k) { var c = k.split(','); return Math.max(Math.abs(c[0] - q.x), Math.abs(c[1] - q.y)) <= p.hot.ft / 5; });
  return near && (q.x - p.x) * p.hot.x + (q.y - p.y) * p.hot.y > 0.4;
}
function wallSet(m, mover, folk, looking) {
  var S = {}; ((m && m.walls) || []).concat(shutDoors(m, looking)).forEach(function(k) { S[k] = 1; });
  // Someone who doesn't want you past them is in the way too, unless one of you is two sizes bigger (SRD 5.1)
  var size = function(c) { var i = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].indexOf(c.size); return i < 0 ? 2 : i; };
  if (mover && !(mover.ease && (mover.ease.air || mover.ease.thin))) (folk || []).forEach(function(c) {
    var p = (m.tokens || {})[c.id]; if (!p || c.hp <= 0 || c.hidden || outOfPlay(c) || c.type === 'neutral' || c.type === mover.type || Math.abs(size(c) - size(mover)) > 1 || mover.nimble && size(c) > size(mover)) return;
    S[p.x + ',' + p.y] = 1;
  });
  return S;
}
// Ground that costs double: { 'x,y': 'water', 'plants', 'webs', 'rubble' or 'magic' }. What doesn't slow somebody is in their `ease` (ground.js)
var SLOW_SPELLS = /^(web|entangle|grease|spike growth|sleet storm|ice storm|(evard's )?black tentacles|insect plague|blade barrier|wall of thorns)$/i;
function slowGround(m, folk, mover) {
  var out = {}, place = typeof placeOf === 'function' && placeOf(m), x, y; if (!m) return out;
  if (place) for (y = 0; y < m.rows; y++) for (x = 0; x < m.cols; x++) if (['water', 'sea', 'lava'].indexOf(place.tile(x, y)) >= 0) out[x + ',' + y] = 'water';
  (folk || []).forEach(function(c) { // the ground round a gibbering mouther
    var p = c.mire && mover && c.type !== mover.type && c.hp > 0 && !c.hidden && (m.tokens || {})[c.id], n = c.mire / 5; if (!p) return;
    for (y = Math.max(0, p.y - n); y <= Math.min(m.rows - 1, p.y + n); y++) for (x = Math.max(0, p.x - n); x <= Math.min(m.cols - 1, p.x + n); x++) out[x + ',' + y] = 'magic';
  });
  (m.props || []).forEach(function(p) {
    if (p.kind !== 'aoe') { var w = { bush: 'plants', rubble: 'rubble' }[thingKind(p)]; if (w) out[p.x + ',' + p.y] = w; return; }
    var guard = /^spirit guardians$/i.test(p.spell || '') && mover && (folk || []).find(function(c) { return c.name === String(p.hold).split('|')[0]; });
    if (guard ? guard.type === mover.type : !SLOW_SPELLS.test(p.spell || '')) return; var kind = /^web$/i.test(p.spell) ? 'webs' : 'magic';
    if (p.squares) { p.squares.forEach(function(k) { out[k] = kind; }); return; } var r = Math.ceil(p.r || 0);
    for (y = Math.max(0, p.y - r); y <= Math.min(m.rows - 1, p.y + r); y++) for (x = Math.max(0, p.x - r); x <= Math.min(m.cols - 1, p.x + r); x++) { var dx = Math.abs(x - p.x), dy = Math.abs(y - p.y); if (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2) <= p.r && !wallBetween(m, p, { x: x, y: y })) out[x + ',' + y] = kind; }
  });
  return out;
}
// Why somebody can't get there. A door nobody has seen yet is not worth a hint
function noWaySays(m, from, to, mover, folk) {
  var open = Object.assign({}, m, { props: (m.props || []).filter(function(p) { return !(p.shut && !p.secret && (m.fog || []).indexOf(p.x + ',' + p.y) < 0 && thingKind(p) === 'door'); }) });
  return walkFrom(open, from, 1e9, mover, folk)[to.x + ',' + to.y] === undefined ? 'There\'s no way through to there' : 'A shut door is in the way';
}
// How far it is to walk to every square, in feet, going around walls: { 'x,y': ft }. Every second diagonal costs 10
function walkFrom(m, from, most, mover, folk) {
  var ease = mover && mover.ease || {}, slow = ease.air || ease.all ? {} : slowGround(m, folk, mover), S = wallSet(m, mover, folk), start = from.x + ',' + from.y, stuck = ((m && m.walls) || []).indexOf(start) >= 0, seen = {}, out = {}, back = {}, layers = [[{ x: from.x, y: from.y, odd: 0, by: '' }]];
  out[start] = 0;
  for (var d = 0; d < layers.length; d++) (layers[d] || []).forEach(function(n) {
    var k = n.x + ',' + n.y, id = k + n.odd; if (seen[id]) return; seen[id] = 1; if (out[k] === undefined || out[k] > d * 5 || k === start) { if (out[k] === undefined) back[k] = n.by; out[k] = Math.min(out[k] === undefined ? 1e9 : out[k], d * 5); }
    for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) {
      var x = n.x + dx, y = n.y + dy, slant = dx && dy; if (!dx && !dy || x < 0 || y < 0 || x >= m.cols || y >= m.rows) continue;
      var solid = S[x + ',' + y]; if (!ease.ghost && solid && !stuck || slant && !stuck && !ease.ghost && ((m.walls || []).indexOf(n.x + ',' + y) >= 0 || (m.walls || []).indexOf(x + ',' + n.y) >= 0)) continue; // no squeezing past a corner
      var cost = (slant && n.odd ? 2 : 1) * (slow[x + ',' + y] && !ease[slow[x + ',' + y]] || solid && ease.ghost ? 2 : 1), at = d + cost; if (at * 5 > most) continue;
      (layers[at] = layers[at] || []).push({ x: x, y: y, odd: slant ? 1 - n.odd : n.odd, by: k });
    }
  });
  Object.defineProperty(out, 'back', { value: back }); // the way here, kept out of loops over the squares
  return out;
}
// The squares to step through, for whoever is drawing the walk
function walkSteps(m, from, to, mover, folk) {
  var W = walkFrom(m, from, 1e9, mover, folk), k = to.x + ',' + to.y, out = []; if (W[k] === undefined) return null;
  for (var n = 0; k && k !== from.x + ',' + from.y && n < 500; n++) { var p = k.split(','); out.unshift({ x: +p[0], y: +p[1] }); k = W.back[k]; }
  return out;
}
// Would it have been shorter on good ground?
function slowOnWay(m, from, to, mover, folk) { var k = to.x + ',' + to.y, free = Object.assign({}, mover, { ease: Object.assign({}, mover && mover.ease, { all: 1 }) }); return walkFrom(m, from, 1e9, mover, folk)[k] > walkFrom(m, from, 1e9, free, folk)[k]; }
// Is there a wall in the way? One clear line between the two squares is enough to see and hit each other. `step`: what has happened to the place, houses that came down hide nobody
function wallBetween(m, a, b, step) {
  if (!m || !a || !b || !(m.walls || []).length && !(m.buildings || []).length && !shutDoors(m).length) return false;
  var S = wallSet(m), mine = {}; mine[a.x + ',' + a.y] = mine[b.x + ',' + b.y] = 1;
  if (!(m.place && step)) (m.buildings || []).forEach(function(h) { var inside = function(p) { return p.x >= h.x && p.x < h.x + h.w && p.y >= h.y && p.y < h.y + h.h; }; if (inside(a) || inside(b)) return; for (var y = h.y; y < h.y + h.h; y++) for (var x = h.x; x < h.x + h.w; x++) S[x + ',' + y] = 1; });
  var n = Math.ceil(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 8) || 1, off = [[0, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]];
  return !off.some(function(p) { return off.some(function(q) {
    for (var i = 0; i <= n; i++) { var k = Math.floor(a.x + 0.5 + p[0] + (b.x + q[0] - a.x - p[0]) * i / n) + ',' + Math.floor(a.y + 0.5 + p[1] + (b.y + q[1] - a.y - p[1]) * i / n); if (S[k] && !mine[k]) return false; }
    return true;
  }); });
}
// A beholder's look lying on the ground: the edge of the cone in squares, cut off where a wall or the map ends
function eyeFan(m, p) {
  var S = wallSet(m), a = Math.atan2(p.ty - p.y, p.tx - p.x), out = [[p.x + 0.5, p.y + 0.5]];
  for (var i = 0; i <= 48; i++) {
    var b = a - 0.49 + 0.98 * i / 48, X = Math.cos(b), Y = Math.sin(b), d = 0, x, y;
    while (d < p.r) { x = p.x + 0.5 + X * (d + 0.2); y = p.y + 0.5 + Y * (d + 0.2); if (x < 0 || y < 0 || x > m.cols || y > m.rows || S[Math.floor(x) + ',' + Math.floor(y)]) break; d += 0.2; }
    out.push([p.x + 0.5 + X * d, p.y + 0.5 + Y * d]);
  }
  return out;
}
// ── Cover ────────────────────────────────────────────────────
// What a shot from a to b has to get past: { n: 2 or 5, why: 'behind a tree' }, or null. Whatever stands
// closer to the target than to the shooter counts: a tree, a table, somebody else, the corner of a wall.
var COVERS = ['tree', 'pine', 'rock', 'log', 'tent', 'table', 'barrel', 'keg', 'crate', 'chest', 'coffin', 'statue', 'fountain'];
function coverFrom(m, a, b, who, t, folk) {
  if (!m || !a || !b) return null;
  var size = function(c) { var i = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].indexOf(c && c.size); return i < 0 ? 2 : i; }, big = size(t);
  var dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 2) return null;
  var between = function(p) { var k = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len; return k >= 0.5 && k < 1 && (p.x !== b.x || p.y !== b.y) && Math.hypot(a.x + dx * k - p.x, a.y + dy * k - p.y) < 0.45; };
  var S = wallSet(m), mine = {}, best = 4; mine[a.x + ',' + a.y] = mine[b.x + ',' + b.y] = 1;
  if (Object.keys(S).length) {
    // From the best spot in their square, how many corners of the target's square can they see?
    var n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 8), off = [[0, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]];
    best = Math.max.apply(null, off.map(function(p) { return off.slice(1).filter(function(q) {
      for (var i = 0; i <= n; i++) { var k = Math.floor(a.x + 0.5 + p[0] + (b.x + q[0] - a.x - p[0]) * i / n) + ',' + Math.floor(a.y + 0.5 + p[1] + (b.y + q[1] - a.y - p[1]) * i / n); if (S[k] && !mine[k]) return false; }
      return true;
    }).length; }));
  }
  if (best < 2) return { n: 5, why: 'mostly behind a corner' };
  var thing = big < 3 && (m.props || []).find(function(p) { return !p.kind && COVERS.indexOf(thingKind(p)) >= 0 && between(p); });
  if (thing) { var w = THING_NAMES[thingKind(thing)].toLowerCase().replace('pine', 'tree'); return { n: 2, why: 'behind a ' + w }; }
  if (best < 4) return { n: 2, why: 'half behind a corner' };
  var body = (folk || []).find(function(c) { var p = (m.tokens || {})[c.id]; return p && c !== who && c !== t && String(c.id) !== String((who || {}).id) && String(c.id) !== String((t || {}).id) && c.hp > 0 && !c.hidden && !outOfPlay(c) && size(c) >= big && between(p); });
  return body ? { n: 2, why: 'behind ' + body.name } : null;
}

// How far an attack reaches as a swing, in feet: 5, 10 for a glaive, 15 to 20 for a dragon's tail. 0: it is only ever shot or thrown
var THROWN_WEAPON = /dagger|handaxe|hand axe|spear|javelin|trident|light hammer|hatchet/i;
// Bows and thrown weapons carry further than they aim well: the long number, at disadvantage. 0 for everything else
function farReach(a) {
  var r = a && parseInt(a.thrown || a.range, 10) || 5, n = a && a.name || ''; if (!a || a.kind === 'heal' || a.spell || a.area || a.forcesSave || r < 15) return 0;
  if (/tail spike/i.test(n)) return r * 2; if (/\bnets?\b/i.test(n)) return 15;
  if (!THROWN_WEAPON.test(n) && !/bow|\bslings?\b|\bdarts?\b|blowgun|harpoon|\brock\b/i.test(n) && !(a.fromItem && !a.melee && r > 20)) return 0;
  return r === 20 ? 60 : r * 4;
}
function rangeSays(a, r) { var f = farReach(a); return r + (f > r ? '/' + f : '') + ' ft'; }
function swingReach(a) {
  var r = parseInt(a.range, 10) || 5; if (r <= 5) return 5;
  if (THROWN_WEAPON.test(a.name || '')) return 5;
  return a.melee && r > 20 ? 5 : a.melee ? r : r > 20 || a.spell || a.thrown || /\b(nets?|darts?|spit|slings?|\w*bow|blowgun|rock|web)\b/i.test(a.name || '') ? 0 : r;
}
// Darkness, fog and thick clouds: nobody looks into, out of or through one. `keen` = { dark, fog }: how many feet
// somebody sees in it all the same (blindsight, truesight, Devil's Sight). Returns the spell that's in the way
var MURK = /^(hunger of hadar|darkness|fog cloud|stinking cloud|sleet storm|cloudkill|incendiary cloud)$/i;
function murkBetween(m, a, b, keen) {
  if (!m || !a || !b) return ''; keen = keen || {};
  var dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy, ft = Math.sqrt(len) * 5;
  var z = (m.props || []).find(function(p) {
    if (p.kind !== 'aoe' || !MURK.test(p.spell || '') || ft <= ((/^darkness$/i.test(p.spell) ? keen.dark : keen.fog) || 0)) return false;
    var k = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0; return Math.hypot(a.x + dx * k - p.x, a.y + dy * k - p.y) <= p.r;
  });
  return z ? z.spell : '';
}
// What that does to an attack: [{ n, why }]
function murkEdges(m, a, b, keenA, keenB) {
  var mine = murkBetween(m, a, b, keenA), theirs = murkBetween(m, b, a, keenB), out = [];
  if (mine) out.push({ n: -1, why: 'can\'t see the target through the ' + mine.toLowerCase() }); if (theirs) out.push({ n: 1, why: 'the target can\'t see it coming through the ' + theirs.toLowerCase() }); return out;
}
// A cube of magic in front of someone (Thunderwave): the squares it fills, on the side they point at
function cubeAt(from, aim, ft) {
  var n = Math.max(1, Math.round(ft / 5)), dx = aim.x - from.x, dy = aim.y - from.y, flat = Math.abs(dx) >= Math.abs(dy), big = flat ? dx : dy, small = flat ? dy : dx; if (!big) big = 1;
  var out = big > 0 ? 1 : -n, across = Math.round(Math.max(-1, Math.min(1, small / Math.abs(big))) * (n + 1) / 2) - Math.floor((n - 1) / 2);
  return { x: from.x + (flat ? out : across), y: from.y + (flat ? across : out), n: n };
}
function inCube(from, aim, ft, p) { var q = cubeAt(from, aim, ft); return p.x >= q.x && p.x < q.x + q.n && p.y >= q.y && p.y < q.y + q.n; }
// Every square someone standing there can see: { 'x,y': 1 }. `ft` is how far their own light or dark eyes reach, `lamps` are lit torches in the room
function seenFrom(m, from, ft, lamps) {
  var S = wallSet(m, null, null, true), out = {}, homes = m.buildings || [], inside = function(h, x, y) { return x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h; };
  homes.forEach(function(h) { if (inside(h, from.x, from.y)) return; for (var y = h.y; y < h.y + h.h; y++) for (var x = h.x; x < h.x + h.w; x++) S[x + ',' + y] = 1; });
  var far = function(p, x, y) { var dx = Math.abs(p.x - x), dy = Math.abs(p.y - y); return (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2)) * 5; };
  var clear = function(p, x, y) {
    var n = Math.ceil(Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) * 5) || 1, me = p.x + ',' + p.y, it = x + ',' + y;
    return [[0, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]].some(function(q) {
      for (var i = 1; i < n; i++) { var k = Math.floor(p.x + 0.5 + (x + q[0] - p.x) * i / n) + ',' + Math.floor(p.y + 0.5 + (y + q[1] - p.y) * i / n); if (S[k] && k !== me && k !== it) return false; }
      return true;
    });
  };
  for (var y = 0; y < m.rows; y++) for (var x = 0; x < m.cols; x++) {
    if (far(from, x, y) > ft && !(lamps || []).some(function(l) { return far(l, x, y) <= (l.ft || 20) && clear(l, x, y); })) continue;
    if (clear(from, x, y)) out[x + ',' + y] = 1;
  }
  homes.forEach(function(h) { var hit = false, all = []; for (var y = h.y; y < h.y + h.h; y++) for (var x = h.x; x < h.x + h.w; x++) { all.push(x + ',' + y); hit = hit || !!out[x + ',' + y]; } if (hit) all.forEach(function(k) { out[k] = 1; }); }); // half a roof looks silly
  return out;
}

// Not standing on the map right now: swallowed, or sent away by a spell
// Confused and not themselves this turn: no moving, no acting, and no reactions in between (muddle.js)
function muddled(c) { return !!c && (c.conditions || []).indexOf('Confused') >= 0 && !/^(free|lash)$/.test(((c.condMeta || {}).Confused || {}).now || ''); }
function outOfPlay(c) { return !!c && (c.conditions || []).some(function(k) { return k === 'Swallowed' || k === 'Away'; }); }
// Someone swallowed only reaches what swallowed them, and nobody outside reaches them. Says why, or ''
function bellyBetween(c, t, folk) {
  var inside = function(x) { var w = x && (x.conditions || []).indexOf('Swallowed') >= 0 && x.condMeta && x.condMeta.Swallowed; return w ? String(w.by) : ''; }, A = inside(c), B = inside(t);
  if (c && t && c.id !== t.id) { var off = function(x) { return (x.conditions || []).indexOf('Away') >= 0; }; if (off(t)) return 'not here right now'; if (off(c)) return 'you\'re not there'; }
  var name = function(id) { return ((folk || []).find(function(x) { return String(x.id) === id; }) || {}).name || 'it'; };
  if (!A && !B || c === t || c.id === t.id || A === B || A === String(t.id) || B === String(c.id)) return '';
  return A ? 'you\'re inside ' + name(A) : 'inside ' + name(B);
}
