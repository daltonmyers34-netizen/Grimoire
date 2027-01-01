// Names under the tokens, for the DM map and the phones. They stay the same size
// on screen however far the map is zoomed out, never sit on top of each other, and keep off the others' tokens.
// list: [{ x, y, r, name, first }] in canvas pixels, `first` gets its place before the rest
function drawTokenNames(ctx, list) {
  var shown = ctx.canvas.clientWidth, k = shown ? ctx.canvas.width / shown : 1, px = 14 * k, taken = [], box = ctx.canvas.parentElement, cr = ctx.canvas.getBoundingClientRect(), br = box ? box.getBoundingClientRect() : cr, z = cr.width ? ctx.canvas.width / cr.width : 1;
  var see = { l: (br.left - cr.left) * z, r: (br.right - cr.left) * z, t: (br.top - cr.top) * z, b: (br.bottom - cr.top) * z }; // the part of the map on screen now
  ctx.save();
  ctx.font = '700 ' + px + 'px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgba(10,8,6,0.9)'; ctx.fillStyle = '#fff';
  list.slice().sort(function(a, b) { return (b.first ? 1 : 0) - (a.first ? 1 : 0); }).forEach(function(t) {
    var w = ctx.measureText(t.name).width / 2 + 3 * k, W = ctx.canvas.width, H = ctx.canvas.height, up = t.r + px * 0.75, side = t.r + w + 2 * k, best = null, mid = Math.max(w, Math.min(W - w, t.x));
    // Under, over, right or left of the token, or over and under it to one side: wherever it hides the least of the others
    [[mid, t.y + up], [mid, t.y - up], [t.x + side, t.y], [t.x - side, t.y], [t.x - w + t.r, t.y - up], [t.x + w - t.r, t.y - up], [t.x - w + t.r, t.y + up], [t.x + w - t.r, t.y + up]].forEach(function(p, n) {
      var x = p[0], y = p[1]; if (x < w || x > W - w || y < px / 2 || y > H - px / 2 || taken.some(function(b) { return Math.abs(b.x - x) < b.w + w && Math.abs(b.y - y) < px; })) return;
      var bad = n * 0.01; list.forEach(function(o) { if (o === t) return; var dx = Math.min(x + w, o.x + o.r) - Math.max(x - w, o.x - o.r), dy = Math.min(y + px * 0.4, o.y + o.r) - Math.max(y - px * 0.4, o.y - o.r); if (dx > 0 && dy > 0) bad += dx * dy / (o.r * o.r); });
      if (br.width && t.x > see.l && t.x < see.r) bad += (Math.max(0, x + w - see.r) + Math.max(0, see.l - x + w)) / w * 1.5 + (y + px / 2 > see.b && t.y < see.b || y - px / 2 < see.t && t.y > see.t ? 1.5 : 0);
      if (!best || bad < best.bad - 0.03) best = { x: x, y: y, w: w, bad: bad };
    });
    if (!best) return;
    taken.push(best); ctx.strokeText(t.name, best.x, best.y); ctx.fillText(t.name, best.x, best.y);
  });
  ctx.restore();
}
// A cross over someone who is down
function drawFallen(ctx, x, y, r) {
  ctx.beginPath(); ctx.moveTo(x - r * 0.4, y - r * 0.4); ctx.lineTo(x + r * 0.4, y + r * 0.4); ctx.moveTo(x + r * 0.4, y - r * 0.4); ctx.lineTo(x - r * 0.4, y + r * 0.4);
  ctx.lineWidth = Math.max(2, r * 0.16); ctx.strokeStyle = '#a8a098'; ctx.stroke();
}

// Where a spell is right now: circles, cones, lines, cubes and walls. `p.squares` is a wall, square by square
var WALL_LOOKS = { stone: ['#8d8577', '#5d564b'], ice: ['#bfe4f7', '#7fb4d3'], force: ['rgba(190,170,255,0.45)', '#c9b8ff'] };
// Where somebody can still get to: a light wash, with a line around the edge of it. `ways` comes from walkFrom
function drawReach(ctx, m, ways) {
  var C = m.cell, line = function(x, y, a, b) { ctx.moveTo(x * C, y * C); ctx.lineTo((x + a) * C, (y + b) * C); };
  ctx.save(); ctx.beginPath();
  for (var y = 0; y < m.rows; y++) for (var x = 0; x < m.cols; x++) {
    if (ways[x + ',' + y] === undefined) continue; ctx.fillStyle = 'rgba(228,176,74,0.15)'; ctx.fillRect(x * C, y * C, C, C);
    if (ways[(x - 1) + ',' + y] === undefined) line(x, y, 0, 1); if (ways[(x + 1) + ',' + y] === undefined) line(x + 1, y, 0, 1); if (ways[x + ',' + (y - 1)] === undefined) line(x, y, 1, 0); if (ways[x + ',' + (y + 1)] === undefined) line(x, y + 1, 1, 0);
  }
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(20,14,8,0.55)'; ctx.lineWidth = C * 0.14; ctx.stroke(); ctx.strokeStyle = 'rgba(228,176,74,0.95)'; ctx.lineWidth = C * 0.07; ctx.stroke(); ctx.restore();
}
function drawAreas(ctx, m) {
  (m.props || []).forEach(function(p) { if (p.kind === 'aoe') drawArea(ctx, m, p); });
}
function drawArea(ctx, m, p) {
  var C = m.cell, rgb = p.color || '255,120,30', cx = (p.x + 0.5) * C, cy = (p.y + 0.5) * C, r = p.r * C, label = p.spell || '';
  ctx.save(); ctx.lineWidth = Math.max(2, C * 0.05);
  if (p.squares) {
    var is = {}, look = WALL_LOOKS[p.solid], bits = p.squares.map(function(k) { is[k] = 1; var q = k.split(','); return [+q[0], +q[1]]; });
    if (p.hot) { ctx.fillStyle = 'rgba(' + rgb + ',0.13)'; for (var y = 0; y < m.rows; y++) for (var x = 0; x < m.cols; x++) if (!is[x + ',' + y] && hotSide(p, { x: x, y: y })) ctx.fillRect(x * C, y * C, C, C); }
    ctx.fillStyle = look ? look[0] : 'rgba(' + rgb + ',0.5)'; bits.forEach(function(q) { ctx.fillRect(q[0] * C, q[1] * C, C, C); });
    ctx.strokeStyle = look ? look[1] : 'rgba(' + rgb + ',0.95)'; ctx.beginPath(); // the outline only, not every square
    bits.forEach(function(q) {
      var X = q[0] * C, Y = q[1] * C, e = function(dx, dy, a, b, c, d) { if (!is[(q[0] + dx) + ',' + (q[1] + dy)]) { ctx.moveTo(X + a * C, Y + b * C); ctx.lineTo(X + c * C, Y + d * C); } };
      e(0, -1, 0, 0, 1, 0); e(0, 1, 0, 1, 1, 1); e(-1, 0, 0, 0, 0, 1); e(1, 0, 1, 0, 1, 1);
    });
    ctx.stroke();
  } else {
    ctx.beginPath();
    if (p.shape === 'cube') { var q = cubeAt(p, { x: p.tx, y: p.ty }, p.r * 5); ctx.rect(q.x * C, q.y * C, q.n * C, q.n * C); label = ''; }
    else if (p.eye) { eyeFan(m, p).forEach(function(q, i) { ctx[i ? 'lineTo' : 'moveTo'](q[0] * C, q[1] * C); }); ctx.closePath(); label = ''; }
    else if (p.shape === 'cone' || p.shape === 'line') {
      var a = Math.atan2(p.ty - p.y, p.tx - p.x), w = C * 0.5; label = '';
      if (p.shape === 'cone') { ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a - 0.49, a + 0.49); ctx.closePath(); }
      else { ctx.translate(cx, cy); ctx.rotate(a); ctx.rect(0, -w, r, w * 2); ctx.rotate(-a); ctx.translate(-cx, -cy); }
    } else ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(' + rgb + ',' + (p.eye ? 0.16 : /^daylight$/i.test(p.spell || '') ? 0.07 : 0.2) + ')'; ctx.fill(); ctx.strokeStyle = 'rgba(' + rgb + ',0.8)'; ctx.setLineDash([C * 0.15, C * 0.1]); ctx.stroke(); ctx.setLineDash([]);
  }
  if (label && !p.squares && p.r > 1) { // the name along the top edge, out of the way of whoever stands in it
    ctx.font = '700 ' + Math.max(11, Math.round(C * 0.3)) + 'px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var ty = Math.max(C * 0.3, cy - r + C * 0.32); ctx.lineWidth = Math.max(3, C * 0.09); ctx.strokeStyle = 'rgba(12,9,6,0.75)'; ctx.lineJoin = 'round'; ctx.strokeText(label, cx, ty); ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.fillText(label, cx, ty);
  }
  ctx.restore();
}
