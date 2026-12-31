// ============================================================
// WALLS — what a wall means, for the DM app, the phones and the TV alike:
// you walk around it, you can't aim through it, and a blast doesn't reach past it.
// The DM can still drag anyone anywhere.
// ============================================================
function wallSet(m, mover, folk) {
  var S = {}; ((m && m.walls) || []).forEach(function(k) { S[k] = 1; });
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
  if (!m || !a || !b || !(m.walls || []).length && !(m.buildings || []).length) return false;
  var S = wallSet(m), mine = {}; mine[a.x + ',' + a.y] = mine[b.x + ',' + b.y] = 1;
  if (!(m.place && step)) (m.buildings || []).forEach(function(h) { var inside = function(p) { return p.x >= h.x && p.x < h.x + h.w && p.y >= h.y && p.y < h.y + h.h; }; if (inside(a) || inside(b)) return; for (var y = h.y; y < h.y + h.h; y++) for (var x = h.x; x < h.x + h.w; x++) S[x + ',' + y] = 1; });
  var n = Math.ceil(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) * 8) || 1, off = [[0, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]];
  return !off.some(function(p) { return off.some(function(q) {
    for (var i = 0; i <= n; i++) { var k = Math.floor(a.x + 0.5 + p[0] + (b.x + q[0] - a.x - p[0]) * i / n) + ',' + Math.floor(a.y + 0.5 + p[1] + (b.y + q[1] - a.y - p[1]) * i / n); if (S[k] && !mine[k]) return false; }
    return true;
  }); });
}
