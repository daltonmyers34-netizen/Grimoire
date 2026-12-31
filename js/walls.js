// ============================================================
// WALLS — what a wall means, for the DM app, the phones and the TV alike:
// you walk around it, you can't aim through it, and a blast doesn't reach past it.
// The DM can still drag anyone anywhere.
// ============================================================
function shutDoors(m) { return ((m && m.props) || []).filter(function(p) { return p.shut && thingKind(p) === 'door'; }).map(function(p) { return p.x + ',' + p.y; }); }
function wallSet(m, mover, folk) {
  var S = {}; ((m && m.walls) || []).concat(shutDoors(m)).forEach(function(k) { S[k] = 1; });
  // Someone who doesn't want you past them is in the way too, unless one of you is two sizes bigger (SRD 5.1)
  var size = function(c) { var i = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'].indexOf(c.size); return i < 0 ? 2 : i; };
  if (mover) (folk || []).forEach(function(c) {
    var p = (m.tokens || {})[c.id]; if (!p || c.hp <= 0 || c.hidden || c.type === 'neutral' || c.type === mover.type || Math.abs(size(c) - size(mover)) > 1 || mover.nimble && size(c) > size(mover)) return;
    S[p.x + ',' + p.y] = 1;
  });
  return S;
}
// How far it is to walk to every square, in feet, going around walls: { 'x,y': ft }. Every second diagonal costs 10
function walkFrom(m, from, most, mover, folk) {
  var S = wallSet(m, mover, folk), start = from.x + ',' + from.y, stuck = ((m && m.walls) || []).indexOf(start) >= 0, seen = {}, out = {}, back = {}, layers = [[{ x: from.x, y: from.y, odd: 0, by: '' }]];
  out[start] = 0;
  for (var d = 0; d < layers.length; d++) (layers[d] || []).forEach(function(n) {
    var k = n.x + ',' + n.y, id = k + n.odd; if (seen[id]) return; seen[id] = 1; if (out[k] === undefined || out[k] > d * 5 || k === start) { if (out[k] === undefined) back[k] = n.by; out[k] = Math.min(out[k] === undefined ? 1e9 : out[k], d * 5); }
    for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) {
      var x = n.x + dx, y = n.y + dy, slant = dx && dy; if (!dx && !dy || x < 0 || y < 0 || x >= m.cols || y >= m.rows) continue;
      if (S[x + ',' + y] && !stuck || slant && !stuck && ((m.walls || []).indexOf(n.x + ',' + y) >= 0 || (m.walls || []).indexOf(x + ',' + n.y) >= 0)) continue; // no squeezing past a corner
      var cost = slant && n.odd ? 2 : 1, at = d + cost; if (at * 5 > most) continue;
      (layers[at] = layers[at] || []).push({ x: x, y: y, odd: slant ? 1 - n.odd : n.odd, by: k });
    }
  });
  out.back = back; return out;
}
// The squares to step through, for whoever is drawing the walk
function walkSteps(m, from, to) {
  var W = walkFrom(m, from, 1e9), k = to.x + ',' + to.y, out = []; if (W[k] === undefined) return null;
  for (var n = 0; k && k !== from.x + ',' + from.y && n < 500; n++) { var p = k.split(','); out.unshift({ x: +p[0], y: +p[1] }); k = W.back[k]; }
  return out;
}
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
// How far an attack reaches as a swing, in feet: 5, 10 for a glaive, 15 to 20 for a dragon's tail. 0: it is only ever shot or thrown
var THROWN_WEAPON = /dagger|handaxe|hand axe|spear|javelin|trident|light hammer|hatchet/i;
function swingReach(a) {
  var r = parseInt(a.range, 10) || 5; if (r <= 5) return 5;
  if (THROWN_WEAPON.test(a.name || '')) return 5;
  return a.melee && r > 20 ? 5 : a.melee ? r : r > 20 || a.spell || a.thrown || /\b(nets?|darts?|spit|slings?|\w*bow|blowgun|rock|web)\b/i.test(a.name || '') ? 0 : r;
}
// Darkness, fog and thick clouds: nobody looks into, out of or through one. `keen` = { dark, fog }: how many feet
// somebody sees in it all the same (blindsight, truesight, Devil's Sight). Returns the spell that's in the way
var MURK = /^(darkness|fog cloud|stinking cloud|sleet storm|cloudkill|incendiary cloud)$/i;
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
  var S = wallSet(m), out = {}, homes = m.buildings || [], inside = function(h, x, y) { return x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h; };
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
    if (far(from, x, y) > ft && !(lamps || []).some(function(l) { return far(l, x, y) <= 20 && clear(l, x, y); })) continue;
    if (clear(from, x, y)) out[x + ',' + y] = 1;
  }
  homes.forEach(function(h) { var hit = false, all = []; for (var y = h.y; y < h.y + h.h; y++) for (var x = h.x; x < h.x + h.w; x++) { all.push(x + ',' + y); hit = hit || !!out[x + ',' + y]; } if (hit) all.forEach(function(k) { out[k] = 1; }); }); // half a roof looks silly
  return out;
}

// Someone swallowed only reaches what swallowed them, and nobody outside reaches them. Says why, or ''
function bellyBetween(c, t, folk) {
  var inside = function(x) { var w = x && (x.conditions || []).indexOf('Swallowed') >= 0 && x.condMeta && x.condMeta.Swallowed; return w ? String(w.by) : ''; }, A = inside(c), B = inside(t);
  var name = function(id) { return ((folk || []).find(function(x) { return String(x.id) === id; }) || {}).name || 'it'; };
  if (!A && !B || c === t || c.id === t.id || A === B || A === String(t.id) || B === String(c.id)) return '';
  return A ? 'you\'re inside ' + name(A) : 'inside ' + name(B);
}
