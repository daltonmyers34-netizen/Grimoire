// ============================================================
// GORGE 2D — the chasm and rope bridge on the flat battle map.
// Shared by the DM's map and the phones so both always agree.
// mapState.gorge = {x0,x1,y0,y1}: columns of the drop, rows of the bridge.
// cuts = ropes cut so far, in order ('nw','sw','ne','se').
// ============================================================
function gorgeAt(m, x) { return !!(m && m.gorge && x >= m.gorge.x0 && x <= m.gorge.x1); }
function gorgeOnBridge(m, x, y) { return gorgeAt(m, x) && y >= m.gorge.y0 && y <= m.gorge.y1; }
function gorgeBroken(cuts) { return !!cuts && cuts.length >= 2; }
// Is whoever stands here down at the river? `sc` is the scene: ropes cut, and who caught a rope or flew
function gorgeLow(m, sc, p) {
  if (!p || !gorgeAt(m, p.x) || (gorgeOnBridge(m, p.x, p.y) && !gorgeBroken(sc && sc.bridge && sc.bridge.cuts))) return false;
  var fates = (sc && sc.fates) || {};
  return !Object.keys(m.tokens || {}).some(function(id) { var t = m.tokens[id]; return t.x === p.x && t.y === p.y && /hover|cling/.test(fates[id] || ''); });
}
// The river is 40 ft down: from the bank you can shoot at someone there, not stab them
function gorgeDrop(m, sc, a, b) { return m && m.gorge && gorgeLow(m, sc, a) !== gorgeLow(m, sc, b) ? 40 : 0; }
// Rope posts in map squares, for drawing and for tapping
function gorgePosts(m) {
  var g = m.gorge;
  return { nw: { x: g.x0 - 0.12, y: g.y0 }, sw: { x: g.x0 - 0.12, y: g.y1 + 1 }, ne: { x: g.x1 + 1.12, y: g.y0 }, se: { x: g.x1 + 1.12, y: g.y1 + 1 } };
}
// Why a walk to (x, y) isn't possible on foot, or '' if it is
function gorgeBlocks(m, cuts, from, x, y, flies) {
  if (!m || !m.gorge || flies) return '';
  var g = m.gorge, down = gorgeBroken(cuts), toG = gorgeAt(m, x), side = function(cx) { return cx < g.x0 ? -1 : cx > g.x1 ? 1 : 0; };
  var pit = !down && from && gorgeAt(m, from.x) && !gorgeOnBridge(m, from.x, from.y); // went over the edge
  if (pit) return toG && !gorgeOnBridge(m, x, y) ? '' : 'You need to climb out. Ask your DM.';
  if (toG && !down && !gorgeOnBridge(m, x, y)) return "That's a long way down. Stay on the bridge.";
  if (down && from) {
    if (side(from.x) !== side(x)) return side(from.x) === 0 ? 'You need to climb out. Ask your DM.' : 'The bridge is gone. Ask your DM for another way.';
  }
  return '';
}
function drawGorge2D(ctx, m, cuts) {
  if (!m || !m.gorge) return;
  cuts = cuts || [];
  var g = m.gorge, C = m.cell, H = m.rows * C, down = gorgeBroken(cuts), y;
  var jag = function(s, i) { var h = Math.sin((i + 3) * 12.9898 + s * 78.2 + (m.seed || 1)) * 43758.5; return (h - Math.floor(h) - 0.5) * C * 0.34; };
  var edge = function(s, inset) { // cliff line down the map, calmer beside the bridge
    var X = s < 0 ? g.x0 * C : (g.x1 + 1) * C, pts = [];
    for (var i = 0; i <= m.rows * 2; i++) { var row = i / 2, calm = row >= g.y0 - 0.5 && row <= g.y1 + 1.5 ? 0.15 : 1; pts.push([X - s * inset * C + jag(s, i) * calm, row * C]); }
    return pts;
  };
  ctx.save();
  // The drop: ledges getting darker towards the river
  [[0, '#5b5049'], [0.45, '#453c3b'], [1.0, '#322d31'], [1.7, '#231f27']].forEach(function(l) {
    var a = edge(-1, l[0]), b = edge(1, l[0]).reverse();
    ctx.beginPath(); a.concat(b).forEach(function(p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
    ctx.closePath(); ctx.fillStyle = l[1]; ctx.fill();
  });
  var mid = (g.x0 + g.x1 + 1) / 2 * C;
  ctx.strokeStyle = 'rgba(70,120,140,0.55)'; ctx.lineWidth = C * 1.5; ctx.lineJoin = 'round'; ctx.beginPath();
  for (y = 0; y <= H; y += C / 2) { var wx = mid + Math.sin(y / C * 0.7) * C * 0.6; if (y) ctx.lineTo(wx, y); else ctx.moveTo(wx, y); }
  ctx.stroke();
  // The bridge
  var x0 = g.x0 * C, x1 = (g.x1 + 1) * C, y0 = g.y0 * C, y1 = (g.y1 + 1) * C, n = Math.round((x1 - x0) / (C * 0.36)), P = gorgePosts(m);
  var held = function(k) { return cuts.indexOf(k) < 0; };
  if (!down) {
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n, sagN = 0, sagS = 0;
      if (cuts.length === 1) { var k = cuts[0], nearEnd = k[1] === 'w' ? 1 - t : t; if (k[0] === 'n') sagN = nearEnd * nearEnd * C * 0.5; else sagS = nearEnd * nearEnd * C * 0.5; }
      ctx.fillStyle = i % 3 ? '#7d5a38' : '#6b4b2e';
      ctx.fillRect(x0 + t * (x1 - x0) - C * 0.14, y0 + 3 + sagN, C * 0.28, y1 - y0 - 6 - sagN - sagS);
    }
    ctx.strokeStyle = '#c9a26a'; ctx.lineWidth = 2.5;
    [['n', y0 + 2], ['s', y1 - 2]].forEach(function(r) {
      ctx.beginPath(); ctx.moveTo(x0, r[1]);
      ctx.quadraticCurveTo((x0 + x1) / 2, r[1] + (cuts.some(function(c) { return c[0] === r[0]; }) ? (r[0] === 'n' ? 1 : -1) * C * 0.35 : 0), x1, r[1]); ctx.stroke();
    });
  } else {
    // It hangs from whichever end still holds; the rest is on the rocks
    var loose = cuts[1][1], base = loose === 'w' ? x1 : x0, dir = loose === 'w' ? -1 : 1;
    for (var j = 0; j < 5; j++) { ctx.fillStyle = '#6b4b2e'; ctx.fillRect(base + dir * (j * C * 0.2 + 3) - 3, y0 + 4 + j * 2, C * 0.13, y1 - y0 - 8 - j * 4); }
    for (var q = 0; q < 9; q++) { ctx.save(); ctx.translate(mid + jag(1, q) * 8, y0 - C * 0.6 + q * C * 0.38); ctx.rotate(jag(2, q)); ctx.fillStyle = q % 2 ? '#5c4129' : '#74522f'; ctx.fillRect(-C * 0.4, -3, C * 0.8, 6); ctx.restore(); }
  }
  Object.keys(P).forEach(function(k) {
    ctx.beginPath(); ctx.arc(P[k].x * C, P[k].y * C, C * 0.17, 0, 7); ctx.fillStyle = held(k) ? '#d8b070' : '#5a2a20'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1d130b'; ctx.stroke();
  });
  ctx.restore();
}
