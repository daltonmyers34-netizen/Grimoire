// ============================================================
// BOARD 2D — the flat battle map, painted from above.
// Shared by the DM's map and the phones: ground, roads, walls, houses and
// everything standing around. It is painted once and kept until something moves.
// ============================================================
var BOARD_INK = {
  stone: '#6b665f', cave: '#4b443f', wood: '#7d5836', grass: '#55703c', sand: '#b89a66', water: '#2f6272', snow: '#c6cbd0',
  floor: '#7d5836', bar: '#50331e', path: '#8d7452', dais: '#867e73', rock: '#544c48', gold: '#8a6a34', lava: '#d9501c', mud: '#5b5139', deck: '#8b6740', sea: '#235264'
};
// Lowest first. Soft ones creep a little over their neighbours, so banks and paths aren't stair-shaped
var BOARD_ORDER = ['sea', 'snow', 'sand', 'mud', 'cave', 'rock', 'grass', 'path', 'gold', 'water', 'lava', 'stone', 'dais', 'wood', 'floor', 'deck', 'bar'];
var BOARD_SOFT = { path: 1, gold: 1, water: 1, lava: 1, mud: 1 };
var BOARD_LIKE = { wood: 'planks', floor: 'planks', deck: 'planks', bar: 'planks', stone: 'slabs', dais: 'slabs', grass: 'grass', cave: 'rough', rock: 'rough', mud: 'rough', path: 'dirt', sand: 'dirt', snow: 'dirt', gold: 'coins', water: 'waves', sea: 'waves', lava: 'waves' };

function bRnd(x, y, s) { var h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h); }
function bEach(list, fn) { (list || []).forEach(function(k) { var p = k.split(','); fn(parseInt(p[0]), parseInt(p[1])); }); }

// ── Ground ───────────────────────────────────────────────────
function boardGround(ctx, m, step) {
  var kinds = {}, place = typeof placeOf === 'function' && placeOf(m), roads = {}, x, y, k;
  bEach(m.roads, function(x, y) { roads[x + ',' + y] = 1; });
  for (y = 0; y < m.rows; y++) for (x = 0; x < m.cols; x++) {
    k = roads[x + ',' + y] ? 'path' : place ? place.tile(x, y) : BOARD_INK[m.ground] ? m.ground : 'stone';
    if (step && k === 'rock' && m.place.k === 'lair' && (place.tile(x, y + 1) === 'lava' || place.tile(x, y - 1) === 'lava')) k = 'lava'; // it rose
    (kinds[k] = kinds[k] || []).push([x, y]);
  }
  // Something solid under every soft edge
  var under = place ? place.ground : m.ground; if (!BOARD_INK[under]) under = 'stone';
  ctx.fillStyle = BOARD_INK[under]; ctx.fillRect(0, 0, m.cols * m.cell, m.rows * m.cell);
  BOARD_ORDER.forEach(function(k) { if (kinds[k]) groundPatch(ctx, m, k, kinds[k]); });
}
// The outline of a patch: corners rounded only where it really turns, edges a little uneven
function cellsPath(ctx, cells, C, grow, round) {
  var is = {}; ctx.beginPath(); if (round) cells.forEach(function(c) { is[c[0] + ',' + c[1]] = 1; });
  cells.forEach(function(c) {
    var x = c[0] * C - grow, y = c[1] * C - grow, w = C + grow * 2; if (!round) { ctx.rect(x, y, w, w); return; }
    var at = function(dx, dy) { return is[(c[0] + dx) + ',' + (c[1] + dy)]; }, r = function(dx, dy) { return at(dx, 0) || at(0, dy) ? 0 : round; }, a = r(-1, -1), b = r(1, -1), d = r(1, 1), e = r(-1, 1);
    ctx.moveTo(x + a, y); ctx.lineTo(x + w - b, y); ctx.arcTo(x + w, y, x + w, y + b, b); ctx.lineTo(x + w, y + w - d); ctx.arcTo(x + w, y + w, x + w - d, y + w, d); ctx.lineTo(x + e, y + w); ctx.arcTo(x, y + w, x, y + w - e, e); ctx.lineTo(x, y + a); ctx.arcTo(x, y, x + a, y, a); ctx.closePath();
    [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(function(n, i) {
      if (at(n[0], n[1])) return;
      var t = bRnd(c[0], c[1], i + 50), ex = (c[0] + 0.5 + n[0] * 0.5 + n[1] * (t - 0.5) * 0.7) * C + n[0] * grow * 0.8, ey = (c[1] + 0.5 + n[1] * 0.5 + n[0] * (t - 0.5) * 0.7) * C + n[1] * grow * 0.8, L = C * (0.26 + t * 0.16), S = C * (0.05 + t * 0.08);
      ctx.moveTo(ex + (n[1] ? L : S), ey); ctx.ellipse(ex, ey, n[1] ? L : S, n[1] ? S : L, 0, 0, 6.2832);
    });
  });
  // Inside corners are filled in a little, the way water and feet wear them
  var done = {}; if (round) cells.forEach(function(c) {
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function(q) {
      // the empty square beside this one, with another of ours above or below it
      var ex = c[0] + q[0], ey = c[1], k = ex + ',' + ey + q; if (is[ex + ',' + ey] || !is[ex + ',' + (ey + q[1])] || done[k]) return; done[k] = 1;
      var x = (ex + (q[0] > 0 ? 0 : 1)) * C + q[0] * grow, y = (ey + (q[1] > 0 ? 1 : 0)) * C - q[1] * grow, R = C * 0.5; ctx.moveTo(x - q[0], y + q[1]); ctx.lineTo(x + q[0] * R, y + q[1]); ctx.lineTo(x + q[0] * R, y); ctx.quadraticCurveTo(x, y, x, y - q[1] * R); ctx.lineTo(x - q[0], y - q[1] * R); ctx.closePath();
    });
  });
}
function groundPatch(ctx, m, kind, cells) {
  var C = m.cell, seed = m.seed || 1, like = BOARD_LIKE[kind], soft = BOARD_SOFT[kind], i;
  ctx.save();
  if (soft) { cellsPath(ctx, cells, C, C * 0.2, C * 0.42); ctx.fillStyle = kind === 'lava' ? '#2c211d' : kind === 'water' ? '#6a6146' : 'rgba(40,28,16,0.28)'; ctx.fill(); }
  if (kind === 'deck') { ctx.beginPath(); hullPath(ctx, C); } else cellsPath(ctx, cells, C, soft ? C * 0.12 : 0, soft ? C * 0.36 : 0);
  ctx.fillStyle = BOARD_INK[kind]; ctx.fill(); ctx.clip();
  // Broad light and dark patches that ignore the squares
  if (like !== 'planks' && like !== 'slabs') cells.forEach(function(c) {
    var r = bRnd(c[0], c[1], seed); if (r < 0.45) return;
    var x = (c[0] + bRnd(c[0], c[1], 3)) * C, y = (c[1] + bRnd(c[0], c[1], 4)) * C, R = C * (1.1 + r * 1.3), g = ctx.createRadialGradient(x, y, 0, x, y, R), ink = r > 0.72 ? '255,240,200,' : '0,0,0,';
    g.addColorStop(0, 'rgba(' + ink + (r > 0.72 ? 0.09 : 0.13) + ')'); g.addColorStop(1, 'rgba(' + ink + '0)'); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
  });
  if (kind === 'deck') { cells = []; for (i = 0; i < 6 * 21; i++) cells.push([1 + i % 21, 4 + Math.floor(i / 21)]); } // boards right up to the rail
  cells.forEach(function(c) { GROUND_MARKS[like](ctx, c[0], c[1], C, seed, kind); });
  ctx.restore();
}
var GROUND_MARKS = {
  // Long boards with their ends staggered
  planks: function(ctx, x, y, C, s) {
    for (var i = 0; i < 3; i++) {
      var row = y * 3 + i, h = C / 3, shift = Math.floor(bRnd(row, 1, s) * 3), board = Math.floor((x + shift) / 3), r = bRnd(board, row, s + 2), top = row * h;
      ctx.fillStyle = r > 0.5 ? 'rgba(255,226,180,' + ((r - 0.5) * 0.16) + ')' : 'rgba(20,8,0,' + ((0.5 - r) * 0.36) + ')'; ctx.fillRect(x * C, top, C + 0.5, h);
      ctx.fillStyle = 'rgba(24,12,4,0.5)'; ctx.fillRect(x * C, top, C + 0.5, 1); if ((x + shift) % 3 === 0) ctx.fillRect(x * C, top, 1, h);
    }
  },
  // Paving: two stones, or one big one, to a square
  slabs: function(ctx, x, y, C, s) {
    var r = bRnd(x, y, s), g = 1, one = function(px, py, w, h, q) {
      ctx.fillStyle = q > 0.5 ? 'rgba(255,246,226,' + (q - 0.5) * 0.17 + ')' : 'rgba(0,0,0,' + (0.5 - q) * 0.3 + ')'; ctx.fillRect(px, py, w, h);
      ctx.fillStyle = 'rgba(18,14,12,0.5)'; ctx.fillRect(px, py, w, g); ctx.fillRect(px, py, g, h); ctx.fillStyle = 'rgba(255,250,235,0.06)'; ctx.fillRect(px + g, py + g, w - g, g);
    }, X = x * C, Y = y * C;
    if (r < 0.4) one(X, Y, C, C, bRnd(x, y, s + 1)); else if (r < 0.72) { one(X, Y, C * 0.55, C, bRnd(x, y, s + 1)); one(X + C * 0.55, Y, C * 0.45, C, bRnd(x, y, s + 2)); } else { one(X, Y, C, C * 0.5, bRnd(x, y, s + 1)); one(X, Y + C * 0.5, C, C * 0.5, bRnd(x, y, s + 2)); }
    if (r > 0.93) { ctx.strokeStyle = 'rgba(12,9,8,0.45)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X + C * 0.2, Y); ctx.lineTo(X + C * 0.45, Y + C * 0.4); ctx.lineTo(X + C * 0.38, Y + C * 0.65); ctx.lineTo(X + C * 0.7, Y + C); ctx.stroke(); }
  },
  grass: function(ctx, x, y, C, s) {
    for (var i = 0; i < 3; i++) {
      var r = bRnd(x, y, s + i * 7); if (r < 0.35) continue; var px = (x + bRnd(x, y, i + 11)) * C, py = (y + bRnd(x, y, i + 21)) * C, h = C * (0.07 + r * 0.07);
      ctx.strokeStyle = r > 0.7 ? 'rgba(170,190,110,0.34)' : 'rgba(20,34,12,0.34)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px - h * 0.7, py - h * 0.7); ctx.lineTo(px, py); ctx.lineTo(px + h * 0.2, py - h); ctx.moveTo(px, py); ctx.lineTo(px + h * 0.9, py - h * 0.5); ctx.stroke();
    }
  },
  rough: function(ctx, x, y, C, s) {
    var r = bRnd(x, y, s + 5), px = (x + bRnd(x, y, 12)) * C, py = (y + bRnd(x, y, 22)) * C;
    if (r > 0.5) { ctx.strokeStyle = 'rgba(0,0,0,0.26)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + C * (r - 0.3), py + C * 0.12); ctx.lineTo(px + C * r * 0.9, py + C * (0.6 - r) * 0.8); ctx.stroke(); }
    if (r < 0.3) { ctx.fillStyle = 'rgba(255,240,220,0.08)'; ctx.beginPath(); ctx.ellipse(px, py, C * 0.11, C * 0.07, r * 9, 0, 7); ctx.fill(); }
  },
  dirt: function(ctx, x, y, C, s) {
    for (var i = 0; i < 2; i++) { var r = bRnd(x, y, s + i * 5 + 40); if (r < 0.4) continue; ctx.fillStyle = r > 0.75 ? 'rgba(255,248,228,0.13)' : 'rgba(30,20,10,0.15)'; ctx.beginPath(); ctx.ellipse((x + bRnd(x, y, i + 13)) * C, (y + bRnd(x, y, i + 23)) * C, C * 0.06 * r + 1, C * 0.04 * r + 0.8, r * 6, 0, 7); ctx.fill(); }
  },
  coins: function(ctx, x, y, C, s) {
    for (var i = 0; i < 16; i++) { var px = (x + bRnd(x, y, i + 30)) * C, py = (y + bRnd(x, y, i + 60)) * C, r = bRnd(x, y, i + 90); ctx.fillStyle = r > 0.6 ? '#e3b856' : r > 0.25 ? '#c4943a' : '#94692a'; ctx.beginPath(); ctx.ellipse(px, py, C * 0.075, C * 0.055, r * 6, 0, 7); ctx.fill(); }
  },
  waves: function(ctx, x, y, C, s, kind) {
    var r = bRnd(x, y, s + 9), px = (x + 0.1 + r * 0.4) * C, py = (y + bRnd(x, y, 14)) * C;
    if (kind === 'lava') {
      if (r > 0.45) { ctx.fillStyle = r > 0.75 ? '#8f2f14' : '#f39a34'; ctx.beginPath(); ctx.ellipse(px, py, C * (0.16 + r * 0.22), C * (0.08 + r * 0.1), r * 5, 0, 7); ctx.fill(); }
      return;
    }
    if (r < 0.4) return; ctx.strokeStyle = 'rgba(200,226,226,0.2)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + C * 0.16, py - C * 0.09, px + C * 0.32, py); ctx.quadraticCurveTo(px + C * 0.48, py + C * 0.09, px + C * 0.62, py); ctx.stroke();
  }
};

// ── Walls and houses ─────────────────────────────────────────
function boardWalls(ctx, m) {
  var C = m.cell, is = {}, cells = [], deep = C * 0.26; bEach(m.walls, function(x, y) { is[x + ',' + y] = 1; cells.push([x, y]); }); if (!cells.length) return;
  var at = function(x, y) { return is[x + ',' + y] || x < 0 || y < 0 || x >= m.cols || y >= m.rows; };
  // Shade on the floor beside them
  ctx.fillStyle = 'rgba(0,0,0,0.26)'; cells.forEach(function(c) { ctx.fillRect(c[0] * C, c[1] * C, C + (at(c[0] + 1, c[1]) ? 0 : C * 0.16), C + (at(c[0], c[1] + 1) ? 0 : C * 0.2)); });
  var earth = m.ground === 'cave' || (m.place && /lair|cave/.test(m.place.k)), top = earth ? '#2b2522' : '#3d3731';
  cells.forEach(function(c) {
    var x = c[0] * C, y = c[1] * C, r = bRnd(c[0], c[1], 5); ctx.fillStyle = top; ctx.fillRect(x, y, C + 0.5, C + 0.5);
    // Only the edge of a wall is worth detail: solid rock behind it stays quiet
    var edge = !at(c[0] - 1, c[1]) || !at(c[0] + 1, c[1]) || !at(c[0], c[1] - 1) || !at(c[0], c[1] + 1); if (!edge) { ctx.fillStyle = 'rgba(0,0,0,' + (earth ? 0.12 : 0.3) + ')'; ctx.fillRect(x, y, C + 0.5, C + 0.5); return; }
    if (!earth) ctx.fillStyle = r > 0.5 ? 'rgba(255,240,215,' + (r - 0.5) * 0.1 + ')' : 'rgba(0,0,0,' + (0.5 - r) * 0.22 + ')'; if (!earth) ctx.fillRect(x, y, C, C);
    if (!earth) { ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y + C * 0.5); ctx.lineTo(x + C, y + C * 0.5); ctx.moveTo(x + C * 0.5, y); ctx.lineTo(x + C * 0.5, y + C * 0.5); ctx.moveTo(x + C * 0.05, y + C * 0.5); ctx.lineTo(x + C * 0.05, y + C); ctx.stroke(); }
    // The side facing us
    if (!at(c[0], c[1] + 1)) { ctx.fillStyle = earth ? '#1a1513' : '#26201c'; ctx.fillRect(x, y + C - deep, C + 0.5, deep); ctx.fillStyle = 'rgba(255,240,215,0.14)'; ctx.fillRect(x, y + C - deep, C + 0.5, 1.5); }
    ctx.fillStyle = 'rgba(255,240,215,0.1)'; if (!at(c[0], c[1] - 1)) ctx.fillRect(x, y, C + 0.5, 1.5); if (!at(c[0] - 1, c[1])) ctx.fillRect(x, y, 1.5, C + 0.5); if (!at(c[0] + 1, c[1])) ctx.fillRect(x + C - 1.5, y, 1.5, C + 0.5);
  });
}
var ROOFS = { inn: '#8a4b28', smithy: '#56555a', temple: '#77788f', shop: '#7c6431', house: '#70563a', guardhouse: '#4f5d69', stable: '#80603a' };
function boardHouses(ctx, m) {
  var C = m.cell;
  (m.buildings || []).forEach(function(b) {
    var x = b.x * C + 3, y = b.y * C + 3, w = b.w * C - 6, h = b.h * C - 6, wide = w >= h, step = C * 0.2, i, j;
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x + C * 0.14, y + C * 0.18, w, h);
    ctx.fillStyle = '#3a2b1d'; ctx.fillRect(x + w / 2 - C * 0.2, y + h - 2, C * 0.4, C * 0.16); // doorstep
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = ROOFS[b.type] || ROOFS.house; ctx.fillRect(x, y, w, h);
    // Two slopes, one in the light, with courses of tiles
    ctx.fillStyle = 'rgba(255,236,200,0.1)'; if (wide) ctx.fillRect(x, y, w, h / 2); else ctx.fillRect(x, y, w / 2, h); ctx.fillStyle = 'rgba(0,0,0,0.17)'; if (wide) ctx.fillRect(x, y + h / 2, w, h / 2); else ctx.fillRect(x + w / 2, y, w / 2, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1; ctx.beginPath();
    for (i = 0; i * step < (wide ? h : w); i++) { var o = i * step; if (wide) { ctx.moveTo(x, y + o); ctx.lineTo(x + w, y + o); } else { ctx.moveTo(x + o, y); ctx.lineTo(x + o, y + h); }
      for (j = 0; j * step * 1.5 < (wide ? w : h); j++) { var q = (j + (i % 2) / 2) * step * 1.5; if (wide) { ctx.moveTo(x + q, y + o); ctx.lineTo(x + q, y + o + step); } else { ctx.moveTo(x + o, y + q); ctx.lineTo(x + o + step, y + q); } } } ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.42)'; ctx.lineWidth = 3; ctx.beginPath(); if (wide) { ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); } else { ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); } ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#1f1610'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#4d463f'; ctx.fillRect(x + w * 0.76, y + h * 0.2, C * 0.26, C * 0.26); ctx.fillStyle = '#17110d'; ctx.fillRect(x + w * 0.76 + C * 0.07, y + h * 0.2 + C * 0.07, C * 0.12, C * 0.12); // chimney
    if (b.name) {
      ctx.font = '700 ' + Math.max(13, Math.floor(C * 0.32)) + 'px "Alegreya Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(18,12,8,0.9)'; ctx.strokeText(b.name, x + w / 2, y + h / 2); ctx.fillStyle = '#f3e6c8'; ctx.fillText(b.name, x + w / 2, y + h / 2);
    }
  });
}

// ── Things ───────────────────────────────────────────────────
// Each is drawn around 0,0 in units of one square: (g = brush, r = 0..1 that is always the same for this one)
function thingBrush(ctx) {
  var g = {
    dot: function(x, y, r, c, ry, a) { ctx.beginPath(); ctx.ellipse(x, y, r, ry || r, a || 0, 0, 7); ctx.fillStyle = c; ctx.fill(); },
    box: function(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); },
    line: function(pts, w, c, close) { ctx.beginPath(); pts.forEach(function(p) { ctx.lineTo(p[0], p[1]); }); if (close) ctx.closePath(); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke(); },
    poly: function(pts, c) { ctx.beginPath(); pts.forEach(function(p) { ctx.lineTo(p[0], p[1]); }); ctx.closePath(); ctx.fillStyle = c; ctx.fill(); },
    ring: function(x, y, r, w, c) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); },
    // A bumpy blob, for leaves and stones
    lump: function(x, y, r, n, bump, seed, c) { ctx.beginPath(); for (var i = 0; i < n; i++) { var a = i / n * 6.283, b = (i + 0.5) / n * 6.283, q = r * (1 - bump * bRnd(i, seed, 3)), z = r * (1 + bump); ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); ctx.quadraticCurveTo(x + Math.cos(b) * z, y + Math.sin(b) * z, x + Math.cos(a + 6.283 / n) * r * (1 - bump * bRnd((i + 1) % n, seed, 3)), y + Math.sin(a + 6.283 / n) * r * (1 - bump * bRnd((i + 1) % n, seed, 3))); } ctx.closePath(); ctx.fillStyle = c; ctx.fill(); }
  };
  return g;
}
var THINGS = {
  tree: function(g, r) { var s = r * 50 | 0, d = r > 0.5; g.lump(0.1, 0.14, 0.62, 9, 0.16, s, 'rgba(0,0,0,0.3)'); g.lump(0, 0, 0.62, 9, 0.16, s, d ? '#33491f' : '#3a5224'); g.lump(-0.06, -0.07, 0.46, 8, 0.16, s + 1, d ? '#46602b' : '#50692f'); g.lump(-0.13, -0.15, 0.26, 7, 0.16, s + 2, d ? '#5d783a' : '#6b8540'); },
  pine: function(g, r) { var star = function(R, n, c, o) { var p = []; for (var i = 0; i < n * 2; i++) { var a = i / n * 3.1416 + r * 3, q = i % 2 ? R * 0.68 : R; p.push([Math.cos(a) * q + (o || 0), Math.sin(a) * q + (o || 0) * 1.3]); } g.poly(p, c); }; star(0.6, 10, 'rgba(0,0,0,0.3)', 0.1); star(0.6, 10, '#22382a'); star(0.43, 9, '#2f4b35'); star(0.26, 8, '#416045'); g.dot(0, 0, 0.05, '#5d7d5c'); },
  bush: function(g, r) { var s = r * 50 | 0; g.lump(0.05, 0.08, 0.34, 7, 0.2, s, 'rgba(0,0,0,0.26)'); g.lump(0, 0, 0.34, 7, 0.2, s, '#4a6530'); g.lump(-0.05, -0.05, 0.2, 6, 0.2, s + 1, '#67823f'); },
  rock: function(g, r) { var p = [], q = [], n = 7; for (var i = 0; i < n; i++) { var a = i / n * 6.283 + r * 5, R = 0.33 + 0.12 * bRnd(i, r * 90, 1); p.push([Math.cos(a) * R * 1.1, Math.sin(a) * R * 0.92]); q.push([Math.cos(a) * R * 0.62 - 0.05, Math.sin(a) * R * 0.5 - 0.07]); } g.poly(p.map(function(v) { return [v[0] + 0.07, v[1] + 0.1]; }), 'rgba(0,0,0,0.3)'); g.poly(p, '#5f5a55'); g.poly(q, '#87817a'); g.line([q[0], p[0]], 0.025, 'rgba(0,0,0,0.25)'); g.line([q[2], p[2]], 0.025, 'rgba(0,0,0,0.25)'); g.line([q[4], p[4]], 0.025, 'rgba(0,0,0,0.25)'); },
  rubble: function(g, r) { for (var i = 0; i < 13; i++) { var a = i * 2.4 + r * 6, d = Math.sqrt(i / 13) * 0.42, x = Math.cos(a) * d, y = Math.sin(a) * d, q = 0.07 + 0.07 * bRnd(i, r * 90, 2), s = i + (r * 50 | 0); g.lump(x + 0.02, y + 0.04, q * 1.1, 5, 0.25, s, 'rgba(0,0,0,0.32)'); g.lump(x, y, q, 5, 0.25, s, ['#6a635c', '#7d756c', '#59534d'][i % 3]); g.lump(x - 0.015, y - 0.02, q * 0.55, 5, 0.25, s, ['#857d73', '#968d82', '#726b63'][i % 3]); } },
  log: function(g, r) { g.box(-0.42, -0.06, 0.88, 0.26, 'rgba(0,0,0,0.26)'); g.box(-0.42, -0.14, 0.84, 0.26, '#5f432a'); g.box(-0.42, -0.14, 0.84, 0.08, '#7a5938'); g.dot(0.42, -0.01, 0.07, '#b08a58', 0.13); g.dot(0.42, -0.01, 0.035, '#8a6639', 0.07); g.line([[-0.25, 0.03], [0.1, 0.03]], 0.02, 'rgba(0,0,0,0.3)'); },
  fire: function(g, r) { for (var i = 0; i < 9; i++) { var a = i / 9 * 6.283; g.dot(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.1, i % 2 ? '#6d665f' : '#837b72'); } g.dot(0, 0, 0.28, '#1f1713'); g.line([[-0.22, -0.14], [0.22, 0.14]], 0.1, '#4a3120'); g.line([[-0.2, 0.17], [0.2, -0.17]], 0.1, '#5a3d27'); g.poly([[-0.17, 0.08], [-0.12, -0.12], [-0.05, -0.02], [0.02, -0.25], [0.1, -0.04], [0.16, -0.12], [0.17, 0.1], [0, 0.18]], '#e8701f'); g.poly([[-0.08, 0.08], [-0.03, -0.04], [0.02, -0.12], [0.08, 0.06], [0, 0.13]], '#ffd36a'); },
  // Loose flames, for when a place burns
  blaze: function(g, r) { var s = r > 0.8 ? 1 : -1; g.dot(0, 0.12, 0.4, 'rgba(255,120,30,0.16)', 0.3); g.poly([[-0.3, 0.2], [-0.27 * s - 0.03, -0.12], [-0.13, 0.02], [-0.06 * s, -0.42], [0.11, -0.04], [0.23 * s + 0.03, -0.24], [0.31, 0.2], [0.12, 0.31], [-0.14, 0.31]], '#dd5a17'); g.poly([[-0.19, 0.2], [-0.13, -0.02], [-0.02, 0.05], [0.04 * s, -0.2], [0.12, 0.06], [0.2, 0.02], [0.18, 0.22], [0, 0.29]], '#f59a2c'); g.poly([[-0.08, 0.22], [-0.03, 0.08], [0.03, 0.0], [0.09, 0.2], [0, 0.27]], '#ffdf8a'); },
  tent: function(g, r) { g.poly([[-0.52, -0.36], [0.62, -0.3], [0.62, 0.52], [-0.44, 0.5]], 'rgba(0,0,0,0.26)'); g.poly([[-0.55, -0.45], [0, -0.45], [0, 0.42], [-0.55, 0.42]], r > 0.5 ? '#9a7b52' : '#7d8a68'); g.poly([[0, -0.45], [0.55, -0.45], [0.55, 0.42], [0, 0.42]], r > 0.5 ? '#77603f' : '#5f6b50'); g.poly([[-0.14, 0.42], [0, 0.02], [0.14, 0.42]], '#221a13'); g.line([[0, -0.52], [0, 0.46]], 0.035, '#3b2a1b'); [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.42], [0.55, 0.42]].forEach(function(p) { g.line([p, [p[0] * 1.2, p[1] * 1.18]], 0.02, '#c9b48c'); }); },
  table: function(g, r) { [0.5, 2.1, 3.7, 5.2].forEach(function(a) { var x = Math.cos(a + r) * 0.46, y = Math.sin(a + r) * 0.46; g.dot(x + 0.03, y + 0.05, 0.11, 'rgba(0,0,0,0.3)'); g.dot(x, y, 0.11, '#6b4729'); g.dot(x, y, 0.07, '#845b36'); }); g.dot(0.05, 0.08, 0.34, 'rgba(0,0,0,0.3)'); g.dot(0, 0, 0.34, '#5a3a20'); g.dot(0, 0, 0.3, '#93693f'); [-0.1, 0.1].forEach(function(y) { g.line([[-0.28, y], [0.28, y]], 0.015, 'rgba(40,20,5,0.4)'); }); g.dot(-0.09, -0.03, 0.055, '#cbb88f'); g.dot(0.12, 0.05, 0.05, '#4b3523'); g.dot(0.12, 0.05, 0.034, '#c98f2e'); },
  chair: function(g) { g.dot(0.04, 0.06, 0.19, 'rgba(0,0,0,0.3)'); g.dot(0, 0, 0.19, '#5f3f24'); g.dot(0, 0, 0.14, '#8a6139'); },
  barrel: function(g) { g.dot(0.06, 0.09, 0.34, 'rgba(0,0,0,0.32)'); g.dot(0, 0, 0.34, '#4e3420'); g.ring(0, 0, 0.31, 0.045, '#7f7a72'); g.dot(0, 0, 0.27, '#a5774a'); [-0.13, 0, 0.13].forEach(function(x) { g.line([[x, -0.22], [x, 0.22]], 0.015, 'rgba(40,20,5,0.5)'); }); g.dot(0.06, 0.12, 0.04, '#3a2413'); },
  keg: function(g) { g.box(-0.3, -0.18, 0.68, 0.54, 'rgba(0,0,0,0.28)'); g.box(-0.36, -0.2, 0.08, 0.4, '#3c2817'); g.box(0.28, -0.2, 0.08, 0.4, '#3c2817'); g.dot(0, 0, 0.4, '#7e5631', 0.26); g.dot(0, -0.07, 0.34, '#96693f', 0.12); [-0.22, 0.22].forEach(function(x) { g.line([[x, -0.21], [x, 0.21]], 0.045, '#77716a'); }); g.box(-0.03, 0.2, 0.06, 0.14, '#b98a3a'); },
  crate: function(g, r) { g.box(-0.3, -0.26, 0.7, 0.7, 'rgba(0,0,0,0.3)'); g.box(-0.35, -0.35, 0.7, 0.7, '#5c4024'); g.box(-0.29, -0.29, 0.58, 0.58, '#94703f'); [-0.1, 0.1].forEach(function(y) { g.line([[-0.28, y], [0.28, y]], 0.018, 'rgba(40,20,5,0.45)'); }); g.line([[-0.26, 0.26], [0.26, -0.26]], 0.09, '#77552f'); },
  chest: function(g) { g.dot(0.05, 0.2, 0.44, 'rgba(0,0,0,0.26)', 0.2); g.box(-0.34, -0.26, 0.68, 0.5, '#5a3a20'); g.box(-0.34, -0.26, 0.68, 0.2, '#7d5530'); g.box(-0.34, -0.07, 0.68, 0.035, '#241509'); [-0.24, 0.17].forEach(function(x) { g.box(x, -0.26, 0.07, 0.5, '#c59a43'); }); g.box(-0.06, -0.11, 0.12, 0.13, '#e3b856'); [[-0.36, 0.28], [-0.24, 0.33], [0.3, 0.3], [0.4, 0.22], [0.02, 0.33]].forEach(function(p) { g.dot(p[0], p[1], 0.055, '#e3b856'); g.dot(p[0], p[1], 0.03, '#b98a3a'); }); },
  candle: function(g) { g.dot(0, 0.02, 0.42, 'rgba(255,200,110,0.13)'); [[-0.13, 0.06, 0.1], [0.12, 0.1, 0.085], [0.02, -0.12, 0.11]].forEach(function(c) { g.dot(c[0], c[1] + 0.03, c[2] + 0.03, '#a89a80'); g.dot(c[0], c[1], c[2], '#e9dfc4'); g.poly([[c[0] - 0.035, c[1] + 0.02], [c[0], c[1] - 0.1], [c[0] + 0.035, c[1] + 0.02]], '#f08a28'); }); },
  door: function(g) { g.box(-0.5, -0.14, 1, 0.28, '#2b1c10'); g.box(-0.44, -0.1, 0.88, 0.2, '#8a5c33'); [-0.22, 0, 0.22].forEach(function(x) { g.line([[x, -0.1], [x, 0.1]], 0.018, 'rgba(30,14,4,0.6)'); }); g.box(-0.44, -0.03, 0.3, 0.05, '#7d7871'); g.dot(0.33, 0.02, 0.05, '#c9a04a'); },
  coffin: function(g) { var p = [[-0.2, -0.62], [0.2, -0.62], [0.34, -0.3], [0.24, 0.62], [-0.24, 0.62], [-0.34, -0.3]]; g.poly(p.map(function(v) { return [v[0] + 0.08, v[1] + 0.08]; }), 'rgba(0,0,0,0.34)'); g.poly(p, '#6d675f'); g.poly(p.map(function(v) { return [v[0] * 0.78, v[1] * 0.87]; }), '#948c80'); g.line([[0, -0.38], [0, 0.32]], 0.06, '#6d675f'); g.line([[-0.14, -0.16], [0.14, -0.16]], 0.06, '#6d675f'); },
  urn: function(g) { g.dot(0.06, 0.09, 0.27, 'rgba(0,0,0,0.32)'); g.dot(0, 0, 0.27, '#7f4f30'); g.dot(-0.03, -0.03, 0.2, '#a36b43'); g.dot(0, 0, 0.13, '#6a4027'); g.dot(0, 0, 0.09, '#1d120b'); },
  statue: function(g) { g.box(-0.3, -0.25, 0.7, 0.7, 'rgba(0,0,0,0.3)'); g.box(-0.36, -0.36, 0.72, 0.72, '#5f5a54'); g.box(-0.29, -0.29, 0.58, 0.58, '#7c766e'); g.dot(0, 0.03, 0.25, '#9c958a', 0.15); g.dot(0, -0.01, 0.1, '#b9b1a4'); g.line([[0.2, 0.05], [0.26, -0.24]], 0.05, '#b9b1a4'); },
  egg: function(g) { g.dot(0.04, 0.08, 0.3, 'rgba(0,0,0,0.32)'); g.dot(0, 0, 0.42, '#8f7c58'); g.dot(0, 0, 0.36, '#b9a67e'); g.dot(0, 0, 0.3, '#6e5d40'); g.dot(0, 0, 0.25, '#8a5a3c', 0.3); g.dot(-0.02, -0.03, 0.2, '#b9794c', 0.25); g.dot(0.06, 0.08, 0.04, '#7fa88a'); g.dot(-0.09, 0.07, 0.035, '#7fa88a'); g.dot(0.1, -0.08, 0.035, '#7fa88a'); g.dot(-0.07, -0.12, 0.05, '#e3b48a'); },
  skull: function(g) { g.dot(0.03, 0.05, 0.21, 'rgba(0,0,0,0.3)'); g.dot(0, -0.03, 0.2, '#cfc5ad'); g.box(-0.1, 0.08, 0.2, 0.12, '#bdb299'); g.dot(-0.075, -0.01, 0.055, '#241c15'); g.dot(0.075, -0.01, 0.055, '#241c15'); g.poly([[-0.02, 0.09], [0, 0.05], [0.02, 0.09]], '#241c15'); [-0.05, 0, 0.05].forEach(function(x) { g.line([[x, 0.13], [x, 0.2]], 0.014, '#241c15'); }); },
  bones: function(g, r) { var b = function(x, y, a, l) { var c = Math.cos(a) * l, s = Math.sin(a) * l; g.line([[x - c, y - s + 0.03], [x + c, y + s + 0.03]], 0.09, 'rgba(0,0,0,0.25)'); g.line([[x - c, y - s], [x + c, y + s]], 0.06, '#cfc5ad'); [-1, 1].forEach(function(e) { g.dot(x + c * e - s * 0.18, y + s * e + c * 0.18, 0.05, '#cfc5ad'); g.dot(x + c * e + s * 0.18, y + s * e - c * 0.18, 0.05, '#cfc5ad'); }); }; b(-0.05, 0.08, r * 3, 0.24); b(0.12, -0.12, r * 3 + 1.4, 0.18); },
  trap: function(g) { g.box(-0.4, -0.4, 0.8, 0.8, '#1c1512'); g.box(-0.35, -0.35, 0.7, 0.7, '#3b3029'); [-0.18, 0.18].forEach(function(x) { [-0.18, 0.18].forEach(function(y) { g.poly([[x - 0.1, y + 0.1], [x, y - 0.13], [x + 0.1, y + 0.1]], '#a9a199'); }); }); },
  fountain: function(g) { g.dot(0.07, 0.1, 0.72, 'rgba(0,0,0,0.3)'); g.dot(0, 0, 0.72, '#77716a'); g.dot(0, 0, 0.58, '#2f6272'); g.ring(0, 0, 0.42, 0.03, 'rgba(210,232,232,0.35)'); g.ring(0, 0, 0.29, 0.03, 'rgba(210,232,232,0.5)'); g.dot(0, 0, 0.17, '#8f887f'); g.dot(0, 0, 0.1, '#bfe0e2'); },
  house: function(g) { g.box(-0.36, -0.3, 0.86, 0.8, 'rgba(0,0,0,0.3)'); g.box(-0.44, -0.4, 0.88, 0.8, '#7a5733'); g.box(-0.44, 0, 0.88, 0.4, '#5f4327'); [-0.27, -0.13, 0.14, 0.27].forEach(function(y) { g.line([[-0.44, y], [0.44, y]], 0.018, 'rgba(0,0,0,0.25)'); }); g.line([[-0.44, 0], [0.44, 0]], 0.05, '#2c1d10'); }
};
function drawThing(ctx, kind, x, y, size, seed) {
  var f = THINGS[kind]; if (!f) return false;
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size); f(thingBrush(ctx), seed || 0); ctx.restore(); return true;
}
function boardThings(ctx, m) {
  var C = m.cell, list = (m.props || []).filter(function(p) { return p.kind !== 'aoe'; });
  // Tall things over low ones
  list.slice().sort(function(a, b) { var t = function(p) { return /^(tree|pine)$/.test(thingKind(p)) ? 1 : 0; }; return t(a) - t(b) || a.y - b.y; }).forEach(function(p) {
    var span = p.cells || 1, x = (p.x + span / 2) * C, y = (p.y + span / 2) * C;
    if (thingKind(p) === 'door') { // turned to fit its wall, swung aside when open
      var W = (m.walls || []), hz = W.indexOf((p.x - 1) + ',' + p.y) >= 0 || W.indexOf((p.x + 1) + ',' + p.y) >= 0, up = !hz && (W.indexOf(p.x + ',' + (p.y - 1)) >= 0 || W.indexOf(p.x + ',' + (p.y + 1)) >= 0), way = up || hz;
      ctx.save(); ctx.translate(x, y); if (up) ctx.rotate(Math.PI / 2); if (p.shut) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-C / 2, -C * 0.1, C, C * 0.36); } else if (way) { ctx.translate(-C * 0.42, 0); ctx.rotate(1.35); ctx.translate(C * 0.5, 0); }
      drawThing(ctx, 'door', 0, 0, C, 0); if (p.locked) { ctx.fillStyle = '#d9a441'; ctx.fillRect(-C * 0.09, -C * 0.1, C * 0.18, C * 0.2); ctx.fillStyle = '#20140b'; ctx.fillRect(-C * 0.02, -C * 0.05, C * 0.04, C * 0.1); }
      if (p.secret) { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2; ctx.strokeRect(-C * 0.46, -C * 0.3, C * 0.92, C * 0.6); } ctx.restore(); return;
    }
    if (p.done || p.opened || p.secret) ctx.globalAlpha = 0.55; var drawn = drawThing(ctx, thingKind(p), x, y, C * span, bRnd(p.x, p.y, 8)); ctx.globalAlpha = 1;
    if (p.secret) { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2; ctx.strokeRect(x - C * 0.44, y - C * 0.44, C * 0.88, C * 0.88); ctx.setLineDash([]); } if (drawn) return;
    ctx.font = Math.floor(C * span * 0.7) + 'px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f3e6c8'; ctx.fillText(p.icon || '', x, y);
  });
}

// ── All of it ────────────────────────────────────────────────
var _board = { key: '', cv: null };
// pic: the DM's own map picture, `false` while it is still loading, or undefined for none
function drawBoard(ctx, m, o) {
  var step = o.step || 0, key = JSON.stringify([m.cols, m.rows, m.cell, m.ground, m.seed, m.walls, m.roads, m.buildings, m.gorge, m.place, (m.props || []).filter(function(p) { return p.kind !== 'aoe'; }), o.cuts, step, m.bgImage ? m.bgImage.length + m.bgImage.slice(-40) + !!o.pic : '']);
  if (_board.key !== key || !_board.cv) {
    var cv = _board.cv || (_board.cv = document.createElement('canvas')), c; cv.width = m.cols * m.cell; cv.height = m.rows * m.cell; c = cv.getContext('2d'); _board.key = key;
    if (m.bgImage) { if (o.pic) c.drawImage(o.pic, 0, 0, cv.width, cv.height); else { c.fillStyle = '#181210'; c.fillRect(0, 0, cv.width, cv.height); } } else boardGround(c, m, step);
    if (m.gorge) drawGorge2D(c, m, o.cuts || []);
    boardWalls(c, m); boardHouses(c, m); boardThings(c, m);
    if (m.place) drawPlace2D(c, m, step);
  }
  ctx.drawImage(_board.cv, 0, 0);
}
// How far a creature reaches from the middle of its square, in pixels: big ones look big
function tokenRadius(m, c) { return m.cell * 0.38 * ({ Tiny: 0.8, Large: 1.45, Huge: 2, Gargantuan: 2.6 }[c && c.size] || 1) * (grownNow(c) > 0 ? 1.35 : grownNow(c) < 0 ? 0.65 : 1); }
// Enlarged or shrunk by a spell (phones get it as `seen`)
function grownNow(c) { return !c ? 0 : c.seen ? c.seen.grown || 0 : (c.buffs || []).some(function(b) { return b.name === 'Enlarged'; }) ? 1 : (c.buffs || []).some(function(b) { return b.name === 'Shrunk'; }) ? -1 : 0; }
