// ============================================================
// WORLD PAINTER — a map of the land from one number.
// The same seed gives the same coast, hills, rivers and roads on every screen,
// so only the number is saved and sent, never a picture.
// ============================================================
var WORLD_W = 1400, WORLD_H = 1000;
function worldDice(seed) { var a = seed | 0; return function() { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Smooth noise from whole-number arithmetic, so no two browsers disagree about a coastline
function worldNoise(seed) {
  var at = function(x, y) { var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  var one = function(x, y) { var X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); var a = at(X, Y), b = at(X + 1, Y), c = at(X, Y + 1), d = at(X + 1, Y + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  return function(x, y, oct) { var s = 0, k = 0.5, t = 0; for (var i = 0; i < oct; i++) { s += one(x, y) * k; t += k; k *= 0.5; x = x * 2 + 17.3; y = y * 2 + 9.1; } return s / t; };
}
// The smallest number comes out first
function worldHeap() {
  var A = [], up = function(i) { while (i) { var p = (i - 1) >> 1; if (A[p][0] <= A[i][0]) break; var t = A[p]; A[p] = A[i]; A[i] = t; i = p; } };
  return { push: function(k, v) { A.push([k, v]); up(A.length - 1); }, pop: function() {
    var top = A[0], last = A.pop(), i = 0; if (A.length) { A[0] = last; for (;;) { var l = i * 2 + 1, m = i; if (l < A.length && A[l][0] < A[m][0]) m = l; if (l + 1 < A.length && A[l + 1][0] < A[m][0]) m = l + 1; if (m === i) break; var t = A[m]; A[m] = A[i]; A[i] = t; i = m; } }
    return top; }, size: function() { return A.length; } };
}
var WORLD_NAMES = {
  a: ['Ash', 'Black', 'Bram', 'Cold', 'Crow', 'Dun', 'Elder', 'Fen', 'Grey', 'Hart', 'High', 'Kings', 'Long', 'Mill', 'Moss', 'North', 'Old', 'Red', 'Salt', 'Stone', 'Thorn', 'West', 'White', 'Wolf'],
  b: ['bridge', 'by', 'church', 'cross', 'den', 'ferry', 'field', 'ford', 'gate', 'ham', 'hill', 'hollow', 'ley', 'market', 'mere', 'mouth', 'stead', 'ton', 'wall', 'wick'],
  two: ['Three Elms', 'Candle End', 'Hangman\'s Rest', 'Low Barrow', 'Saint Orrin', 'Widow\'s Quay', 'Tallow', 'Merrow', 'Pell', 'Under Hythe', 'Nine Wells', 'Lantern Row'],
  land: ['The Marches of ', 'The Vale of ', 'The Isle of ', 'The Coast of ', 'The Reach of ', '', ''], of: ['Orrin', 'Calder', 'Maer', 'Tarn', 'Isbrand', 'Vessen', 'Hallow', 'Corrin', 'Aldermere', 'Brannoch']
};

function planWorld(seed) {
  var rnd = worldDice(seed), noise = worldNoise(seed), S = 4, w = WORLD_W / S + 1, h = WORLD_H / S + 1, H = new Float32Array(w * h), M = new Float32Array(w * h), x, y, i, best;
  var ox = 0.5 + (rnd() - 0.5) * 0.16, oy = 0.5 + (rnd() - 0.5) * 0.12, open = Math.floor(rnd() * 5); // open: a side where the land runs off the map
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    var u = x / (w - 1), v = y / (h - 1), dx = (u - ox) * 2, dy = (v - oy) * 2; if (open === 1 && dx < 0 || open === 2 && dx > 0) dx *= 0.35; if (open === 3 && dy < 0 || open === 4 && dy > 0) dy *= 0.35;
    var d = Math.sqrt(dx * dx + dy * dy); H[y * w + x] = noise(x / 62 + 5, y / 62 + 5, 6) * 1.25 - d * d * 0.42 - 0.17; M[y * w + x] = noise(x / 46 + 90, y / 46 + 40, 3);
  }
  // Heights as steps from the sea: 0 = shore, 1 = the tallest peak
  var sea = 0.3, top = 0; for (i = 0; i < H.length; i++) if (H[i] > top) top = H[i]; for (i = 0; i < H.length; i++) H[i] = (H[i] - sea) / (top - sea);
  var P = { seed: seed, S: S, w: w, h: h, H: H, M: M, rivers: [], towns: [], roads: [] };
  P.at = function(A, px, py) { var X = Math.max(0, Math.min(w - 1.001, px / S)), Y = Math.max(0, Math.min(h - 1.001, py / S)), a = X | 0, b = Y | 0, u = X - a, v = Y - b, k = b * w + a; return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + w] * (1 - u) + A[k + w + 1] * u) * v; };
  // Let the sea rise square by square: the way it came in is the way a river gets out
  var out = new Int32Array(w * h).fill(-2), Q = worldHeap(), k, o; for (i = 0; i < H.length; i++) if (H[i] < 0) { out[i] = -1; Q.push(H[i], i); }
  while (Q.size()) { o = Q.pop(); k = o[1]; x = k % w; y = (k - x) / w; for (var ax = -1; ax <= 1; ax++) for (var ay = -1; ay <= 1; ay++) { var X = x + ax, Y = y + ay, n = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || out[n] !== -2) continue; out[n] = k; Q.push(Math.max(o[0], H[n]) + (ax && ay ? 0.0004 : 0), n); } }
  var wet = {};
  for (var t = 0; t < 300 && P.rivers.length < 6; t++) {
    x = 8 + Math.floor(rnd() * (w - 16)); y = 8 + Math.floor(rnd() * (h - 16)); k = y * w + x; if (H[k] < (t < 150 ? 0.5 : 0.3) || P.rivers.some(function(q) { return Math.abs(q[0][0] / S - x) + Math.abs(q[0][1] / S - y) < 55; })) continue;
    var path = []; while (k >= 0) { x = k % w; y = (k - x) / w; path.push([x * S, y * S]); if (wet[x + ',' + y]) break; k = out[k]; }
    if (path.length < 24) continue; P.rivers.push(path); path.forEach(function(q) { wet[q[0] / S + ',' + q[1] / S] = 1; });
  }
  P.towns = [];
  // People settle by water, on ground that isn't too steep, away from each other
  var spots = []; for (i = 0; i < 900; i++) { x = Math.floor((0.07 + rnd() * 0.86) * w); y = Math.floor((0.07 + rnd() * 0.84) * h); var q = H[y * w + x]; if (q < 0.05 || q > 0.5) continue; var near = 0, sh = 0; for (var a = -6; a <= 6; a += 3) for (var b = -6; b <= 6; b += 3) { for (var e = 0; e < 3; e++) if (wet[(x + a + e) + ',' + (y + b + e)]) near = 1; if (H[Math.max(0, Math.min(h - 1, y + b)) * w + x + a] < 0) sh = 1; } spots.push({ x: x * S, y: y * S, s: near * 0.8 + sh * 0.6 + (0.5 - q) + rnd() * 0.5 }); }
  spots.sort(function(a, b) { return b.s - a.s; });
  spots.forEach(function(p) { if (P.towns.length < 7 && P.towns.every(function(t) { return Math.abs(t.x - p.x) > 150 || Math.abs(t.y - p.y) > 95; })) P.towns.push({ x: p.x, y: p.y }); });
  var used = {}, pick = function(l) { return l[Math.floor(rnd() * l.length)]; };
  P.towns.forEach(function(t, i) { do { t.name = rnd() < 0.28 ? pick(WORLD_NAMES.two) : pick(WORLD_NAMES.a) + pick(WORLD_NAMES.b); } while (used[t.name]); used[t.name] = 1; t.city = i === 0; });
  P.name = pick(WORLD_NAMES.land) + pick(WORLD_NAMES.of);
  // Roads: each town to the nearest one already joined up, going round the hills
  var R = 4, gw = Math.floor(w / R), gh = Math.floor(h / R), cost = function(gx, gy) { var q = H[gy * R * w + gx * R]; return q < 0.015 ? 60 : 1 + Math.max(0, q - 0.3) * 26 + (wet[gx * R + ',' + gy * R] ? 2 : 0); };
  var joined = P.towns.slice(0, 1), left = P.towns.slice(1);
  while (left.length) {
    best = null; left.forEach(function(t) { joined.forEach(function(j) { var d = Math.hypot(t.x - j.x, t.y - j.y); if (!best || d < best[0]) best = [d, t, j]; }); }); left.splice(left.indexOf(best[1]), 1); joined.push(best[1]);
    var from = [Math.round(best[2].x / S / R), Math.round(best[2].y / S / R)], to = [Math.round(best[1].x / S / R), Math.round(best[1].y / S / R)], D = new Float64Array(gw * gh).fill(1e9), back = new Int32Array(gw * gh).fill(-1), start = from[1] * gw + from[0]; Q = worldHeap(); Q.push(0, start); D[start] = 0; var goal = to[1] * gw + to[0];
    while (Q.size()) {
      var cur = Q.pop(); if (cur[1] === goal) break; if (cur[0] > D[cur[1]]) continue; var gx = cur[1] % gw, gy = (cur[1] - gx) / gw;
      for (var ex = -1; ex <= 1; ex++) for (var ey = -1; ey <= 1; ey++) { var nx = gx + ex, ny = gy + ey; if ((!ex && !ey) || nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1) continue; var nd = cur[0] + cost(nx, ny) * (ex && ey ? 1.41 : 1), nk = ny * gw + nx; if (nd < D[nk]) { D[nk] = nd; back[nk] = cur[1]; Q.push(nd, nk); } }
    }
    if (D[goal] < 1e8) { // cut into stretches of road and stretches of ferry
      var line = []; for (k = goal; k >= 0; k = back[k]) line.push([(k % gw) * R * S, Math.floor(k / gw) * R * S]); line[0] = [best[1].x, best[1].y]; line[line.length - 1] = [best[2].x, best[2].y];
      var bit = null; line.forEach(function(p, i) { var at = i && i < line.length - 1 && P.at(H, p[0], p[1]) < 0; if (!bit || bit.sea !== at) { if (bit) bit.line.push(p); bit = { sea: at, line: [bit ? bit.line[bit.line.length - 1] : p] }; P.roads.push(bit); } if (bit.line[bit.line.length - 1] !== p) bit.line.push(p); });
      P.roads = P.roads.filter(function(b) { return b.line.length > 1; });
    }
  }
  return P;
}
// The way from a to b in picture pixels: along the roads where there are some, round the hills, by ship if it has to be
function worldRoute(P, a, b) {
  var R = 4, S = P.S * R, gw = Math.floor(P.w / R), gh = Math.floor(P.h / R), road = {}, cell = function(p) { return [Math.max(1, Math.min(gw - 2, Math.round(p[0] / S))), Math.max(1, Math.min(gh - 2, Math.round(p[1] / S)))]; };
  P.roads.forEach(function(r) { r.line.forEach(function(p) { road[Math.round(p[0] / S) + ',' + Math.round(p[1] / S)] = 1; }); });
  var from = cell(a), to = cell(b), D = new Float64Array(gw * gh).fill(1e9), back = new Int32Array(gw * gh).fill(-1), Q = worldHeap(), start = from[1] * gw + from[0], goal = to[1] * gw + to[0], k; if (start === goal) return [a, b]; D[start] = 0; Q.push(0, start);
  while (Q.size()) {
    var cur = Q.pop(); if (cur[1] === goal) break; if (cur[0] > D[cur[1]]) continue; var x = cur[1] % gw, y = (cur[1] - x) / gw;
    for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) { var nx = x + i, ny = y + j; if ((!i && !j) || nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1) continue;
      var q = P.H[ny * R * P.w + nx * R], c = road[nx + ',' + ny] ? 0.45 : q < 0.015 ? 3 : 1 + Math.max(0, q - 0.3) * 20, d = cur[0] + c * (i && j ? 1.41 : 1), n = ny * gw + nx; if (d < D[n]) { D[n] = d; back[n] = cur[1]; Q.push(d, n); } }
  }
  var line = []; for (k = goal; k >= 0; k = back[k]) line.push([(k % gw) * S, Math.floor(k / gw) * S]); line.reverse(); line = line.filter(function(p, i) { return i % 2 === 0 || i === line.length - 1; }); line[0] = a; line[line.length - 1] = b; return line;
}
function worldCurve(ctx, pts, every) { var p = pts.filter(function(q, i) { return i % every === 0 || i === pts.length - 1; }); ctx.beginPath(); if (!p.length) return; ctx.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]); ctx.stroke(); }

function paintWorld(P) {
  var cv = document.createElement('canvas'), W = cv.width = WORLD_W, H = cv.height = WORLD_H, ctx = cv.getContext('2d'), img = ctx.createImageData(W, H), px = img.data, x, y, i = 0, rnd = worldDice(P.seed + 7);
  var mix = function(a, b, t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
    var q = P.at(P.H, x, y), c;
    if (q < 0) { // paler where it is shallow
      var d = -q; c = mix([139, 165, 163], [82, 113, 121], d * 2.6);
    } else {
      var m = P.at(P.M, x, y), slope = P.at(P.H, x + 5, y + 5) - P.at(P.H, x - 5, y - 5); // light from the top left
      c = mix([196, 182, 134], [150, 158, 104], (m - 0.38) * 3.4); c = mix(c, [168, 146, 112], (q - 0.3) * 2.6); c = mix(c, [204, 198, 188], (q - 0.78) * 5);
      if (q < 0.03) c = mix([216, 201, 158], c, q / 0.03); var s = slope * 260; c = [c[0] - s, c[1] - s, c[2] - s * 0.9]; if (q < 0.008) c = [84, 70, 50];
    }
    px[i++] = c[0]; px[i++] = c[1]; px[i++] = c[2]; px[i++] = 255;
  }
  ctx.putImageData(img, 0, 0); ctx.lineCap = ctx.lineJoin = 'round';
  P.rivers.forEach(function(r) { ctx.strokeStyle = '#4f727a'; ctx.lineWidth = 5; worldCurve(ctx, r, 3); ctx.strokeStyle = '#8fb0b1'; ctx.lineWidth = 2.6; worldCurve(ctx, r, 3); });
  P.roads.forEach(function(r) { ctx.setLineDash(r.sea ? [2, 9] : [9, 8]); ctx.strokeStyle = r.sea ? 'rgba(235,238,225,0.75)' : 'rgba(74,48,26,0.85)'; ctx.lineWidth = 2.6; worldCurve(ctx, r.line, 2); }); ctx.setLineDash([]);
  // Mountains, hills and woods, back to front
  var far = function(X, Y, r) { return P.towns.every(function(t) { return Math.abs(t.x - X) > r + 20 || t.y - Y > r + 26 || Y - t.y > r + 30; }) && P.rivers.every(function(v) { return v.every(function(p) { return Math.abs(p[0] - X) > r * 0.6 || Math.abs(p[1] - Y) > r * 0.5; }); }); };
  var step = 22, things = [];
  for (y = 20; y < H - 14; y += step) for (x = 14; x < W - 14; x += step) {
    var X = x + (rnd() - 0.5) * step * 0.9, Y = y + (rnd() - 0.5) * step * 0.9, a = P.at(P.H, X, Y), wd = P.at(P.M, X, Y), z = rnd();
    if (a > 0.55 && z < 0.5) { if (far(X, Y, 22)) things.push([Y, X, 'peak', 16 + (a - 0.55) * 46 + z * 8, rnd()]); }
    else if (a > 0.4 && z < 0.32) { if (far(X, Y, 14)) things.push([Y, X, 'hill', 9 + z * 14, rnd()]); }
    else if (a > 0.06 && a < 0.5 && wd > 0.56 && z < 0.9) { if (far(X, Y, 10)) things.push([Y, X, 'wood', 8 + z * 4, rnd()]); }
  }
  things.sort(function(a, b) { return a[0] - b[0]; }).forEach(function(t) {
    var Y = t[0], X = t[1], s = t[3], r = t[4];
    if (t[2] === 'peak') {
      var tip = [X + (r - 0.5) * s * 0.4, Y - s * 1.25], mid = [X + (r - 0.3) * s * 0.35, Y - s * 0.45], foot = [X + (r - 0.5) * s * 0.3, Y + s * 0.12];
      ctx.fillStyle = '#c3b393'; ctx.beginPath(); ctx.moveTo(X - s, Y); ctx.lineTo(X - s * 0.45, Y - s * 0.62); ctx.lineTo(tip[0], tip[1]); ctx.lineTo(X + s * 0.5, Y - s * 0.5); ctx.lineTo(X + s, Y); ctx.quadraticCurveTo(X, Y + s * 0.2, X - s, Y); ctx.fill();
      ctx.fillStyle = '#7d6a50'; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(X + s * 0.5, Y - s * 0.5); ctx.lineTo(X + s, Y); ctx.lineTo(foot[0], foot[1]); ctx.lineTo(mid[0], mid[1]); ctx.closePath(); ctx.fill();
      if (s > 24) { ctx.fillStyle = '#efe9dc'; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(tip[0] + s * 0.24, tip[1] + s * 0.38); ctx.lineTo(tip[0] + s * 0.06, tip[1] + s * 0.3); ctx.lineTo(tip[0] - s * 0.06, tip[1] + s * 0.44); ctx.lineTo(tip[0] - s * 0.22, tip[1] + s * 0.36); ctx.closePath(); ctx.fill(); }
      ctx.strokeStyle = '#46382a'; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(X - s, Y); ctx.lineTo(X - s * 0.45, Y - s * 0.62); ctx.lineTo(tip[0], tip[1]); ctx.lineTo(X + s * 0.5, Y - s * 0.5); ctx.lineTo(X + s, Y); ctx.stroke();
    } else if (t[2] === 'hill') {
      ctx.fillStyle = 'rgba(178,162,118,0.95)'; ctx.beginPath(); ctx.moveTo(X - s, Y); ctx.quadraticCurveTo(X, Y - s * 1.3, X + s, Y); ctx.fill(); ctx.strokeStyle = 'rgba(70,56,42,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X - s, Y); ctx.quadraticCurveTo(X, Y - s * 1.3, X + s, Y); ctx.moveTo(X + s * 0.25, Y - s * 0.45); ctx.lineTo(X + s * 0.5, Y - s * 0.1); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(40,40,20,0.28)'; ctx.beginPath(); ctx.ellipse(X + 3, Y + s * 0.5, s * 0.9, s * 0.35, 0, 0, 7); ctx.fill();
      if (r > 0.45) { ctx.fillStyle = '#45592f'; ctx.beginPath(); ctx.arc(X, Y - s * 0.3, s * 0.8, 0, 7); ctx.fill(); ctx.fillStyle = '#6b7f42'; ctx.beginPath(); ctx.arc(X - s * 0.22, Y - s * 0.5, s * 0.45, 0, 7); ctx.fill(); }
      else { ctx.fillStyle = '#35502f'; ctx.beginPath(); ctx.moveTo(X, Y - s * 1.5); ctx.lineTo(X + s * 0.68, Y + s * 0.4); ctx.lineTo(X - s * 0.68, Y + s * 0.4); ctx.fill(); ctx.fillStyle = '#557044'; ctx.beginPath(); ctx.moveTo(X, Y - s * 1.5); ctx.lineTo(X - s * 0.02, Y + s * 0.4); ctx.lineTo(X - s * 0.68, Y + s * 0.4); ctx.fill(); }
    }
  });
  return cv;
}
// What to show for a campaign's world: the DM's own picture, or one painted here and kept
var _world = {};
function worldPicture(w) {
  if (!w) return ''; if (w.image) return w.image; if (!w.seed) return '';
  if (_world.seed !== w.seed) _world = { seed: w.seed, url: paintWorld(planWorld(w.seed)).toDataURL('image/jpeg', 0.9) };
  return _world.url;
}
var PIN_KINDS = { city: 'City', town: 'Town or village', den: 'Dungeon, ruin or cave', wild: 'Forest or wilds', other: 'Something else' };
// Names and marks laid over the picture. They stay the same size however far you zoom in
function pinText(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); } // the phone page keeps its own esc() to itself
function worldPins(w) {
  return (w.pins || []).map(function(p) { return '<button type="button" class="pin pin-' + (PIN_KINDS[p.kind] ? p.kind : 'other') + (p.hidden ? ' pin-hidden' : '') + '" data-pin="' + pinText(p.id) + '" style="left:' + p.x + '%;top:' + p.y + '%"><i></i><b>' + pinText(p.name) + '</b></button>'; }).join('') +
    (w.party ? '<div class="pin-party" data-party style="left:' + w.party.x + '%;top:' + w.party.y + '%" title="The party is here"><svg viewBox="0 0 24 34"><path d="M5 33V2" stroke="#1c140c" stroke-width="4"/><path d="M5 33V2" stroke="#7b5a34" stroke-width="2"/><path d="M6 2l17 5.5L6 14z" fill="#e4b04a" stroke="#1c140c" stroke-width="1.6"/></svg></div>' : '');
}

// Zooming any map with two fingers, on a screen or a trackpad. `zoom()` says how far in it is, `zoom(z)` sets it.
// What's under the fingers stays under them. `done` runs when they let go
function pinchZoom(box, map, zoom, done) {
  var g = null, later = 0, pair = function(e) { var a = e.touches[0], b = e.touches[1]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 }; };
  var grab = function(p) { var r = map.getBoundingClientRect(); return { z: zoom(), d: p.d, fx: (p.x - r.left) / r.width, fy: (p.y - r.top) / r.height }; };
  var hold = function(z, h, p) { zoom(z); var r = map.getBoundingClientRect(); box.scrollLeft += r.left + h.fx * r.width - p.x; box.scrollTop += r.top + h.fy * r.height - p.y; };
  box.addEventListener('touchstart', function(e) { if (e.touches.length !== 2) return; e.preventDefault(); g = grab(pair(e)); }, { passive: false });
  box.addEventListener('touchmove', function(e) { if (!g || e.touches.length < 2) return; if (e.cancelable) e.preventDefault(); var n = pair(e); hold(g.z * n.d / g.d, g, n); }, { passive: false });
  var end = function(e) { if (g && e.touches.length < 2) { g = null; if (done) done(); } };
  box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
  box.addEventListener('wheel', function(e) { // a trackpad says it this way, and so does Ctrl with the mouse wheel
    if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); var p = { x: e.clientX, y: e.clientY }; hold(zoom() * Math.exp(-e.deltaY / (Math.abs(e.deltaY) > 50 ? 400 : 60)), grab(p), p); clearTimeout(later); if (done) later = setTimeout(done, 150);
  }, { passive: false });
}
