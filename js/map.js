// ============================================================
// BATTLE MAP — grid canvas, props, fog of war, combat tokens
// ============================================================

var mapState = defaultMapState();
var mapTool = 'move';        // move | prop | fog | reveal | erase
var mapSelectedProp = 'tree';
var mapDrag = null;          // {kind:'token'|'prop', id, offX, offY}
var mapFogPainting = false;
var mapNeedsSync = false;

function defaultMapState() {
  return {
    cols: 22,
    rows: 14,
    cell: 40,
    ground: 'stone',
    seed: 7,
    props: [],
    walls: [],
    roads: [],
    buildings: [],
    fog: [],
    tokens: {}
  };
}

var mapMeasure = null;       // {x0,y0,x1,y1} while dragging with the ruler
var mapAoEHover = null;      // cell under the cursor while the AoE tool is armed
var mapSelectedAoE = { r: 4, color: '255,120,30' }; // radius in cells (20ft fireball default)


var MAP_GROUNDS = {
  stone: 'Stone',
  grass: 'Grass',
  wood: 'Wood floor',
  cave: 'Cave',
  sand: 'Sand',
  water: 'Water',
  snow: 'Snow'
};

function syncMapState() {
  if (window.cloudSave) window.cloudSave();
}

// Late arrivals walk onto the map: place tokens for any combatant
// that doesn't have one yet (called on every initiative change)
function ensureTokensPlaced() {
  if (typeof mapState === 'undefined') return;
  var before = Object.keys(mapState.tokens || {}).length;
  mapTokenList(false); // allocates positions for anyone missing
  if (Object.keys(mapState.tokens).length !== before) {
    if (typeof renderMap === 'function') renderMap();
    syncMapState();
  }
}

// Background image (uploaded battle map from a book/PDF screenshot)
var _bgImageCache = {};
function mapBgImage(m) {
  if (!m.bgImage) return null;
  var img = _bgImageCache[m.bgImage];
  if (img) return img.complete && img.naturalWidth ? img : null; // one that won't load must not take the map down with it
  img = new Image();
  img.onload = function() { if (typeof renderMap === 'function') renderMap(); };
  img.src = m.bgImage;
  _bgImageCache = {}; // keep only the current one
  _bgImageCache[m.bgImage] = img;
  return null;
}

function uploadBattleMapImage(file) {
  var link = URL.createObjectURL(file), img = new Image();
  img.onerror = function() { URL.revokeObjectURL(link); showToast('That file isn\'t a picture this browser can read', 'warn'); };
  img.onload = function() {
    var n = squaresAcross(img), tall = img.height / img.width; URL.revokeObjectURL(link);
    askText('How many squares wide is it?', { value: n || mapState.cols, number: true, ok: 'Use this picture', note: n ? 'It looks like ' + n + ' to me. Count them if you\'re not sure.' : 'Count the squares along the top. If it has none, one square is 5 feet.' }, function(v) {
      var cols = Math.max(6, Math.min(60, parseInt(v, 10) || n || 22)), rows = Math.max(4, Math.min(60, Math.round(cols * tall)));
      keepPicture(file, 2000, 340000, 'maps/battle-' + Date.now() + '.jpg', function(src) {
        snapshotBeforeAction('putting up a picture', true);
        if (!mapState.bgImage) { mapState.walls = []; mapState.roads = []; mapState.buildings = []; mapState.props = []; mapState.fog = []; delete mapState.autoReveal; delete mapState.start; } // what was drawn doesn't fit the picture
        if (mapState.cols !== cols || mapState.rows !== rows) mapState.tokens = {};
        mapState.cols = cols; mapState.rows = rows; mapState.bgImage = src; mapSyncControls(); renderMap(); syncMapState(); showToast('That\'s your battle map now. Draw walls over it if you want them to count.', 'success', 7000);
      });
    });
  };
  img.src = link;
}
// Count the squares printed on a map: which even spacing catches the most dark or light lines? 0 when there's no clear grid
function squaresAcross(img) {
  var w = Math.min(1200, img.width), h = Math.max(1, Math.round(img.height * w / img.width)), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  var g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h); var D = g.getImageData(0, 0, w, h).data, lum = function(x, y) { var i = (y * w + x) * 4; return D[i] + D[i + 1] + D[i + 2]; };
  // How much each column (or row) of dots stands out from the ones beside it, all the way along
  var lines = function(n, m, at) {
    var out = []; for (var i = 0; i < n; i++) { var t = 0; if (i > 1 && i < n - 2) for (var j = 0; j < m; j += 2) t += Math.max(-60, Math.min(60, (at(i - 2, j) + at(i + 2, j)) / 2 - at(i, j))); out.push(Math.abs(t) / m); }
    var mean = out.reduce(function(a, b) { return a + b; }, 0) / n, sd = Math.sqrt(out.reduce(function(a, b) { return a + (b - mean) * (b - mean); }, 0) / n) || 1; return out.map(function(v) { return Math.min(4, (v - mean) / sd); });
  };
  var X = lines(w, h, lum), Y = lines(h, w, function(i, j) { return lum(j, i); });
  var comb = function(L, step) { var best = 0; for (var o = 0; o < step; o++) { var t = 0, c = 0; for (var q = o; q < L.length - 2; q += step) { var k = Math.round(q); t += Math.max(L[k] || 0, L[k + 1] || 0, L[k - 1] || 0); c++; } if (c > 3) best = Math.max(best, t / c * Math.sqrt(c)); } return best; };
  var all = []; for (var n = 8; n <= 60; n++) if (w / n >= 9) all.push({ n: n, v: comb(X, w / n) + comb(Y, w / n) });
  all.sort(function(a, b) { return b.v - a.v; }); var typical = all.length ? all[Math.floor(all.length / 2)].v : 0;
  return all.length && all[0].v > typical * 1.5 && all[0].v > 9 ? all[0].n : 0;
}

function clearBattleMapImage() {
  if (!mapState.bgImage) return; snapshotBeforeAction('taking the picture away', true);
  mapState.bgImage = null;
  renderMap();
  syncMapState();
}

// A photo as a small enough JPEG. room: how many letters it may take (the campaign has to stay under 1 MB)
function shrinkPicture(file, maxDim, room, cb) {
  var link = URL.createObjectURL(file), img = new Image();
  img.onload = function() {
    var url, dim = maxDim, q = 0.8, cv = document.createElement('canvas');
    for (var i = 0; i < 14; i++) {
      var k = Math.min(1, dim / Math.max(img.width, img.height)); cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
      var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
      url = cv.toDataURL('image/jpeg', q); if (!room || url.length <= room) break;
      if (q > 0.62) q -= 0.09; else dim *= 0.85;
    }
    URL.revokeObjectURL(link); cb(url);
  };
  img.onerror = function() { URL.revokeObjectURL(link); showToast('That file isn\'t a picture this browser can read', 'warn'); };
  img.src = link;
}
// Big in cloud storage if there is any, otherwise small enough to live in the campaign
function keepPicture(file, maxDim, room, path, done) {
  showToast('Uploading the picture', 'info');
  var small = function() { shrinkPicture(file, maxDim, room, done); };
  if (!window.uploadToStorage) return small();
  shrinkPicture(file, maxDim, 0, function(url) { window.uploadToStorage(url, path).then(function(link) { if (link) done(link); else small(); }); });
}

function toggleMapGrid() {
  mapState.gridOn = mapState.gridOn === false ? true : false;
  renderMap();
  syncMapState();
}

// Battle map visibility: players only see it when you say so
function toggleMapVisibility() {
  mapState.hiddenFromPlayers = !mapState.hiddenFromPlayers;
  mapSyncControls(); syncMapState();
  showToast(mapState.hiddenFromPlayers ? 'Players can\'t see this map now. They still have the world map.' : 'Players can see this map', 'info');
}

// ─── Rendering ───────────────────────────────────────────────
// The whole map fits the window, so nobody is ever off to the side. Zoom in when you want detail.
var mapZoom = 1;
function mapZoomBy(dir) {
  mapZoom = dir ? Math.max(1, Math.min(4, mapZoom * (dir > 0 ? 1.35 : 1 / 1.35))) : 1; if (mapZoom < 1.05) mapZoom = 1;
  var cv = document.getElementById('battle-map-canvas'), box = cv.parentNode, cx = (box.scrollLeft + box.clientWidth / 2) / (box.scrollWidth || 1), cy = (box.scrollTop + box.clientHeight / 2) / (box.scrollHeight || 1);
  fitMapCanvas(); box.scrollLeft = cx * box.scrollWidth - box.clientWidth / 2; box.scrollTop = cy * box.scrollHeight - box.clientHeight / 2;
}
// Zoom so that what's under this spot on the screen stays there (two fingers, or a trackpad)
function mapZoomAt(z, sx, sy) {
  var cv = document.getElementById('battle-map-canvas'), box = document.getElementById('map-scroll'), r = cv.getBoundingClientRect(), fx = (sx - r.left) / r.width, fy = (sy - r.top) / r.height;
  mapZoom = Math.max(1, Math.min(4, z)); fitMapCanvas(); r = cv.getBoundingClientRect();
  box.scrollLeft += r.left + fx * r.width - sx; box.scrollTop += r.top + fy * r.height - sy;
}
// Fingers on the map. One does what the mouse does, two move and zoom. Nothing happens until it's clear which of the two it is
function mapTouch(canvas) {
  var one = null, two = null, at = function(t) { return { clientX: t.clientX, clientY: t.clientY, preventDefault: function() {} }; };
  var pair = function(e) { var a = e.touches[0], b = e.touches[1]; return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1 }; };
  canvas.addEventListener('touchstart', function(e) {
    if (e.touches.length > 1) { e.preventDefault(); if (one && one.on) mapMouseUp(); one = null; two = Object.assign(pair(e), { z: mapZoom }); return; }
    var p = at(e.touches[0]), pt = mapEventCell(p); two = null;
    if (mapTool === 'move' && !mapHitToken(pt) && !mapHitProp(pt) && !mapHitBuilding(pt) && !(typeof mapHitRope === 'function' && mapHitRope(p))) { one = null; return; } // empty ground: the page scrolls as usual
    e.preventDefault(); one = { p: p, on: false };
  }, { passive: false });
  canvas.addEventListener('touchmove', function(e) {
    if (two && e.touches.length > 1) {
      e.preventDefault(); var n = pair(e), box = document.getElementById('map-scroll'); mapZoomAt(two.z * n.d / two.d, n.x, n.y); box.scrollLeft -= n.x - two.x; box.scrollTop -= n.y - two.y; two.x = n.x; two.y = n.y; return;
    }
    if (!one) return; e.preventDefault(); var p = at(e.touches[0]);
    if (!one.on) { if (Math.hypot(p.clientX - one.p.clientX, p.clientY - one.p.clientY) < 8) return; one.on = true; mapMouseDown(one.p); }
    mapMouseMove(p);
  }, { passive: false });
  canvas.addEventListener('touchend', function(e) {
    if (e.touches.length) return; two = null; if (!one) return; e.preventDefault();
    if (!one.on) mapMouseDown(one.p); one = null; mapMouseUp(); if (mapAoEHover) { mapAoEHover = null; renderMap(); }
  }, { passive: false });
  canvas.addEventListener('touchcancel', function() { if (one && one.on) mapMouseUp(); one = two = null; });
}
function fitMapCanvas() {
  var cv = document.getElementById('battle-map-canvas'), box = document.getElementById('map-scroll'); if (!cv || !cv.width || !box || !box.clientWidth) return; // tab not showing
  var k = Math.min(box.clientWidth / cv.width, box.clientHeight / cv.height, 2) * mapZoom, px = Math.floor(cv.width * k) + 'px'; if (cv.style.width !== px) { cv.style.width = px; cancelAnimationFrame(fitMapCanvas.again); fitMapCanvas.again = requestAnimationFrame(renderMap); } // names keep their size
}
window.addEventListener('resize', fitMapCanvas);
document.addEventListener('DOMContentLoaded', function() { if (window.ResizeObserver) new ResizeObserver(fitMapCanvas).observe(document.getElementById('map-scroll')); });
function toggleMapSetup(btn) { var on = document.getElementById('tab-map').classList.toggle('show-setup'); btn.setAttribute('aria-expanded', on); document.getElementById('rename-houses').hidden = !(mapState.buildings || []).length; btn.textContent = on ? 'Close' : 'Change map'; }
function renderMap() {
  var canvas = document.getElementById('battle-map-canvas');
  if (!canvas) return;
  var m = mapState;
  canvas.width = m.cols * m.cell;
  canvas.height = m.rows * m.cell;
  fitMapCanvas();
  document.getElementById('picture-off').hidden = !m.bgImage;
  var ctx = canvas.getContext('2d');

  var s = m.place && liveScene();
  drawBoard(ctx, m, { cuts: stageCuts(), step: s ? s.step || 0 : 0, pic: mapBgImage(m) });
  drawAreas(ctx, m);
  var ways = mapDrag ? mapDrag.ways : reachShown && reachShown.ways; if (ways) drawReach(ctx, m, ways);
  drawMapTokens(ctx, m, false);
  drawMapFog(ctx, m, false);
  drawMapGrid(ctx, m);
  drawMapMeasure(ctx, m);
  // Ghost preview: see the blast before you commit
  if (mapTool === 'aoe' && mapAoEHover) {
    var gx = (mapAoEHover.x + 0.5) * m.cell, gy = (mapAoEHover.y + 0.5) * m.cell;
    ctx.beginPath();
    ctx.arc(gx, gy, mapSelectedAoE.r * m.cell, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(' + mapSelectedAoE.color + ',0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(' + mapSelectedAoE.color + ',0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function mapHitBuilding(pt) {
  var bs = mapState.buildings || [];
  for (var i = bs.length - 1; i >= 0; i--) {
    var b = bs[i];
    if (pt.x >= b.x && pt.x < b.x + b.w && pt.y >= b.y && pt.y < b.y + b.h) return b;
  }
  return null;
}

function drawMapMeasure(ctx, m) {
  if (!mapMeasure) return;
  var x0 = (mapMeasure.x0 + 0.5) * m.cell, y0 = (mapMeasure.y0 + 0.5) * m.cell;
  var x1 = (mapMeasure.x1 + 0.5) * m.cell, y1 = (mapMeasure.y1 + 0.5) * m.cell;
  ctx.beginPath();
  ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.strokeStyle = '#ffe066';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([8, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  // 5-10-5 variant rule: diagonals alternate 5 ft, 10 ft, 5 ft...
  var dx = Math.abs(mapMeasure.x1 - mapMeasure.x0);
  var dy = Math.abs(mapMeasure.y1 - mapMeasure.y0);
  var diag = Math.min(dx, dy);
  var straight = Math.max(dx, dy) - diag;
  var ft = straight * 5 + diag * 5 + Math.floor(diag / 2) * 5;
  var label = ft + ' ft';
  var mx = (x0 + x1) / 2, my = (y0 + y1) / 2 - 12;
  ctx.font = 'bold 15px "Alegreya Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.strokeText(label, mx, my);
  ctx.fillStyle = '#ffe066';
  ctx.fillText(label, mx, my);
}

function drawMapGrid(ctx, m) {
  if (m.gridOn === false) return;
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1;
  for (var x = 0; x <= m.cols; x++) {
    ctx.beginPath(); ctx.moveTo(x*m.cell + 0.5, 0); ctx.lineTo(x*m.cell + 0.5, m.rows*m.cell); ctx.stroke();
  }
  for (var y = 0; y <= m.rows; y++) {
    ctx.beginPath(); ctx.moveTo(0, y*m.cell + 0.5); ctx.lineTo(m.cols*m.cell, y*m.cell + 0.5); ctx.stroke();
  }
}

function mapTokenList(forPlayers) {
  // Tokens derive from live combatants; positions live in mapState.tokens
  var list = [];
  var placedAllies = 0, placedEnemies = 0;
  var cmbs = (typeof combatants !== 'undefined' && combatants) ? combatants : [];
  cmbs.forEach(function(c) {
    if (forPlayers && c.hidden) return;
    var pos = mapState.tokens[c.id];
    if (!pos) {
      // First sighting: on open ground the two sides face each other, about 40 ft apart.
      // Anywhere with walls, allies enter bottom-left and enemies top-right.
      var open = !mapState.start && !(mapState.walls || []).length && !mapState.place && !mapState.gorge && !mapState.bgImage && mapState.cols >= 14 && mapState.rows >= 8;
      if (open) {
        var mine = c.type === 'ally', n = mine ? placedAllies : placedEnemies, side = Math.floor(n / 5), row = n % 5, gap = mapState.rows >= 12 ? 2 : 1; // every other square, so names have room
        var mid = Math.floor(mapState.cols / 2), down = Math.floor(mapState.rows / 2) + (row % 2 ? -1 : 1) * Math.ceil(row / 2) * gap;
        pos = { x: Math.max(1, Math.min(mapState.cols - 2, mine ? mid - 4 - side : mid + 4 + side)), y: down };
      } else if (c.type === 'ally') {
        pos = { x: 1 + (placedAllies % (mapState.cols - 2)), y: mapState.rows - 2 };
      } else {
        pos = { x: mapState.cols - 2 - (placedEnemies % (mapState.cols - 2)), y: 1 };
      }
      var kin = null, lurk = c.type !== 'ally' && mapState.autoReveal && (mapState.fog || []).length, unseen = function(p) { return !lurk || mapState.fog.indexOf(p.x + ',' + p.y) >= 0; };
      // Exploring in the dark: enemies wait where nobody has looked yet, the same kind together
      if (lurk) {
        kin = cmbs.find(function(o) { return o !== c && o.type !== 'ally' && mapState.tokens[o.id] && fogHides(mapState, o.id) && baseCreatureName(o.name) === baseCreatureName(c.name); });
        var dark = mapState.fog.filter(function(k) { return (mapState.walls || []).indexOf(k) < 0; }).map(function(k) { var q = k.split(','); return { x: +q[0], y: +q[1] }; }), roomy = dark.filter(function(q) { return [[1, 0], [0, 1], [1, 1]].every(function(v) { return (mapState.walls || []).indexOf((q.x + v[0]) + ',' + (q.y + v[1])) < 0; }); });
        var lair = kin ? mapState.tokens[kin.id] : (roomy.length ? roomy : dark)[Math.floor(Math.random() * (roomy.length || dark.length))]; if (lair) pos = { x: lair.x, y: lair.y };
      }
      // taken, or a wall: the closest free square to it
      var blocked = function(p) {
        return list.some(function(t){ return t.x === p.x && t.y === p.y; }) ||
               cmbs.some(function(o) { var op = o.id !== c.id && mapState.tokens[o.id]; return op && op.x === p.x && op.y === p.y; }) ||
               gorgeAt(mapState, p.x) || placeSolid(mapState, p.x, p.y) || (mapState.props || []).some(function(o) { return thingKind(o) === 'chest' && o.x === p.x && o.y === p.y; }) || (mapState.walls || []).concat(shutDoors(mapState)).indexOf(p.x + ',' + p.y) >= 0;
      };
      // Friends start together: beside each other as you'd walk it, not on the other side of a wall
      var near = c.type === 'ally' ? cmbs.find(function(o) { return o !== c && o.type === 'ally' && mapState.tokens[o.id]; }) : kin, from = near ? mapState.tokens[near.id] : c.type === 'ally' && mapState.start;
      if (from && !open && ((mapState.walls || []).length || mapState.start)) {
        var W = walkFrom(mapState, from, 1e9), close = Object.keys(W).filter(function(k) { return k !== 'back'; }).map(function(k) { var q = k.split(','); return { x: +q[0], y: +q[1], ft: W[k] }; }).sort(function(p, q) { return p.ft - q.ft; }).find(function(p) { return unseen(p) && !blocked(p) && !trapAt(p); }); // friends of theirs stay out of sight too
        if (close) pos = { x: close.x, y: close.y };
      }
      if (blocked(pos)) {
        var all = [], want = pos; for (var ry = 0; ry < mapState.rows; ry++) for (var rx = 0; rx < mapState.cols; rx++) all.push({ x: rx, y: ry });
        all.sort(function(p, q) { return Math.hypot(p.x - want.x, p.y - want.y) - Math.hypot(q.x - want.x, q.y - want.y); });
        pos = all.find(function(p) { return unseen(p) && !blocked(p); }) || all.find(function(p) { return !blocked(p); }) || want;
      }
      mapState.tokens[c.id] = pos;
      mapNeedsSync = true;
    }
    if (c.type === 'ally') placedAllies++; else placedEnemies++;
    var there = ethereal(c); if (outOfPlay(c) && !there) return; // a ghost in the Ethereal Plane: faint, and only for the DM
    list.push({ id: c.id, x: pos.x, y: pos.y, name: c.name, type: c.type, hp: c.hp, maxHp: c.maxHp, hidden: !!c.hidden || there, dead: c.hp <= 0, tempHp: c.tempHp || 0, concentrating: !!c.concentrating, size: c.size });
  });
  return list;
}

var _portraitCache = {};
function portraitImg(src) {
  if (!src) return null;
  var img = _portraitCache[src];
  if (img) return img.complete && img.naturalWidth ? img : null; // one that won't load must not take the map down with it
  img = new Image();
  img.onload = function() { if (typeof renderMap === 'function') renderMap(); };
  img.src = src;
  _portraitCache[src] = img;
  return null;
}

function drawMapTokens(ctx, m, forPlayers) {
  var tokens = mapTokenList(forPlayers);
  // Small ones on top of big ones
  tokens.slice().sort(function(a, b) { return tokenRadius(m, b) - tokenRadius(m, a); }).forEach(function(t) {
    var cx = (t.x + 0.5) * m.cell, cy = (t.y + 0.5) * m.cell, r = tokenRadius(m, t);
    // whose turn it is
    if (combatActive && combatants[currentTurn] && combatants[currentTurn].id === t.id) {
      ctx.beginPath(); ctx.arc(cx, cy, r + 9, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,208,80,0.22)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffd050'; ctx.stroke();
    }
    // body
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI*2);
    ctx.fillStyle = t.dead ? '#3a3a3a' : (t.type === 'ally' ? '#2d6a4f' : t.type === 'enemy' ? '#8b1a1a' : '#5a5a7a');
    ctx.globalAlpha = t.hidden ? 0.45 : 1;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = t.dead ? '#666' : (t.type === 'ally' ? '#7ee0a8' : t.type === 'enemy' ? '#ff8080' : '#b0b0d0');
    ctx.stroke();
    // hp ring
    if (!t.dead && t.maxHp > 0) {
      var pct = Math.max(0, Math.min(1, t.hp / t.maxHp));
      ctx.beginPath();
      ctx.arc(cx, cy, r + 3, -Math.PI/2, -Math.PI/2 + pct * Math.PI * 2);
      ctx.strokeStyle = pct > 0.5 ? '#4caf50' : pct > 0.25 ? '#ff9800' : '#f44336';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // temp HP: a cyan ring just outside (proportional, capped at a full loop)
      if (t.tempHp > 0) {
        var tpct = Math.max(0, Math.min(1, t.tempHp / t.maxHp));
        ctx.beginPath();
        ctx.arc(cx, cy, r + 6, -Math.PI/2, -Math.PI/2 + tpct * Math.PI * 2);
        ctx.strokeStyle = '#64c8ff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    // concentration marker (purple dot, top-right)
    if (!t.dead && t.concentrating) {
      ctx.beginPath();
      ctx.arc(cx + r * 0.72, cy - r * 0.72, m.cell * 0.11, 0, Math.PI * 2);
      ctx.fillStyle = '#b080ff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + Math.floor(m.cell * 0.15) + 'px "Alegreya Sans", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('C', cx + r * 0.72, cy - r * 0.72 + 0.5);
    }
    // portrait or initials
    var pcFace = (typeof party !== 'undefined') && party.find(function(p) { return p.name === t.name && (p.portrait || p.avatarFace); });
    var known = !pcFace && !t.dead && npcs.find(function(n) { return n.met && n.face && (n.name === t.name || n.met.name === t.name); });
    var face = pcFace && !t.dead ? portraitImg(pcFace.portrait || pcFace.avatarFace) : known ? portraitImg(known.face) : null;
    if (face) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(face, cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
    } else {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + Math.floor(r * 0.8) + 'px "Alegreya Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var initials = String(t.name).split(' ').map(function(w){ return w[0]; }).join('').toUpperCase().slice(0, 2);
      if (t.dead) drawFallen(ctx, cx, cy, r); else ctx.fillText(initials, cx, cy);
    }
    ctx.globalAlpha = 1;
  });
  drawTokenNames(ctx, tokens.filter(function(t) { return !t.dead || t.type === 'ally'; }).map(function(t) { return { x: (t.x + 0.5) * m.cell, y: (t.y + 0.5) * m.cell, r: tokenRadius(m, t) + (combatActive && combatants[currentTurn] && combatants[currentTurn].id === t.id ? 9 : 0), name: t.name, first: combatActive && combatants[currentTurn] && combatants[currentTurn].id === t.id }; }));
}

function drawMapFog(ctx, m, forPlayers) {
  if (!m.fog || !m.fog.length) return;
  ctx.fillStyle = forPlayers ? '#0d0804' : 'rgba(5,3,2,0.55)';
  m.fog.forEach(function(key) {
    var parts = key.split(',');
    ctx.fillRect(parseInt(parts[0]) * m.cell, parseInt(parts[1]) * m.cell, m.cell, m.cell);
  });
}

// ─── Tools / toolbar ─────────────────────────────────────────
function setMapTool(tool) {
  mapTool = tool;
  document.querySelectorAll('.map-tool-btn').forEach(function(b) { b.classList.toggle('active', b.dataset.tool === tool); });
  document.querySelectorAll('.map-ctx').forEach(function(r) { r.hidden = r.dataset.for.split(' ').indexOf(tool) < 0; });
  document.getElementById('battle-map-canvas').style.cursor = tool === 'move' ? 'grab' : 'crosshair';
}

function setMapAoE(radiusFt, color, btn) {
  mapSelectedAoE = { r: radiusFt / 5, color: color };
  document.querySelectorAll('.map-aoe-btn').forEach(function(b) { b.setAttribute('aria-pressed', b === btn); });
}

function setMapProp(icon, btn) {
  mapSelectedProp = icon;
  document.querySelectorAll('.map-prop-btn').forEach(function(b) { b.classList.remove('active'); });
  if (btn) btn.classList.add('active');
}

function setMapGround(val) {
  mapState.ground = val;
  renderMap();
  syncMapState();
}

function setMapSize() {
  var c = parseInt(document.getElementById('map-cols').value) || 22;
  var r = parseInt(document.getElementById('map-rows').value) || 14;
  mapState.cols = Math.max(6, Math.min(60, c));
  mapState.rows = Math.max(6, Math.min(60, r));
  renderMap();
  syncMapState();
}

function mapFogAll() {
  var fog = [];
  for (var y = 0; y < mapState.rows; y++)
    for (var x = 0; x < mapState.cols; x++)
      fog.push(x + ',' + y);
  mapState.fog = fog;
  renderMap();
  syncMapState();
  showToast('All fog. Clear it as they explore.', 'info');
}

function mapClearFog() {
  mapState.fog = [];
  renderMap();
  syncMapState();
}

function mapClearProps() {
  if (!isSure('Remove all props from the map?', 'Remove them', function() { mapClearProps(); })) return;
  mapState.props = [];
  renderMap();
  syncMapState();
}

function mapNewMap() {
  var ground = mapState.ground, cols = mapState.cols, rows = mapState.rows, away = mapState.hiddenFromPlayers;
  mapState = defaultMapState(); if (away) mapState.hiddenFromPlayers = true;
  mapState.ground = ground; mapState.cols = cols; mapState.rows = rows;
  mapState.seed = Math.floor(Math.random() * 100000);
  renderMap();
  syncMapState();
}

// Where the heroes come in, from now on and whenever this map is used again
function mapStartHere() {
  var c = combatants.find(function(o) { return o.type === 'ally' && mapState.tokens[o.id]; }); if (!c) { showToast('Put the heroes on the map first', 'info'); return; }
  mapState.start = { x: mapState.tokens[c.id].x, y: mapState.tokens[c.id].y }; syncMapState(); showToast('The heroes start here on this map', 'success');
}
function mapResetTokens() {
  mapState.tokens = {};
  renderMap();
  syncMapState();
  showToast('Everyone is back at the start', 'info');
}

// ─── Mouse interaction ───────────────────────────────────────
function mapEventCell(e) {
  var canvas = document.getElementById('battle-map-canvas');
  var rect = canvas.getBoundingClientRect();
  var scaleX = canvas.width / rect.width;
  var scaleY = canvas.height / rect.height;
  var px = (e.clientX - rect.left) * scaleX;
  var py = (e.clientY - rect.top) * scaleY;
  return {
    px: px, py: py,
    x: Math.floor(px / mapState.cell),
    y: Math.floor(py / mapState.cell)
  };
}

function mapHitToken(pt) {
  // The one whose middle is nearest, counting how big it is
  var best = null, near = 1;
  mapTokenList(false).forEach(function(t) {
    var d = Math.hypot(pt.px - (t.x + 0.5) * mapState.cell, pt.py - (t.y + 0.5) * mapState.cell) / (tokenRadius(mapState, t) * 1.18);
    if (d <= near) { near = d; best = t; }
  });
  return best;
}

function mapHitProp(pt) {
  var props = mapState.props || [];
  for (var i = props.length - 1; i >= 0; i--) {
    var p = props[i];
    if (p.squares) { if (p.squares.indexOf(pt.x + ',' + pt.y) >= 0) return p; continue; }
    var span = p.kind === 'aoe' ? 1 : (p.cells || 1);
    if (pt.x >= p.x && pt.x < p.x + span && pt.y >= p.y && pt.y < p.y + span) return p;
  }
  return null;
}

function mapResizeProp(p, delta) {
  if (p.kind === 'aoe') return;
  var next = Math.max(1, Math.min(4, (p.cells || 1) + delta));
  if (next === (p.cells || 1)) return;
  p.cells = next;
  renderMap();
  syncMapState();
  showToast('Now ' + (next * 5) + ' ft across', 'info');
}

function mapPaintFog(pt, reveal) {
  if (pt.x < 0 || pt.y < 0 || pt.x >= mapState.cols || pt.y >= mapState.rows) return;
  var key = pt.x + ',' + pt.y;
  var idx = mapState.fog.indexOf(key);
  if (reveal) {
    if (idx >= 0) { mapState.fog.splice(idx, 1); mapNeedsSync = true; }
  } else {
    if (idx < 0) { mapState.fog.push(key); mapNeedsSync = true; }
  }
}

function mapMouseDown(e) {
  e.preventDefault();
  var pt = mapEventCell(e);

  if (mapTool === 'move') {
    var t = mapHitToken(pt);
    if (t) { mapDrag = { kind: 'token', id: t.id, fromX: t.x, fromY: t.y, ways: dragReach(t.id, { x: t.x, y: t.y }) }; return; }
    var rope = typeof mapHitRope === 'function' && mapHitRope(e);
    if (rope) { stageCutRope(rope); return; }
    var p = mapHitProp(pt);
    if (p) { mapDrag = { kind: 'prop', id: p.id, fromX: p.x, fromY: p.y }; return; }
    var b = mapHitBuilding(pt);
    if (b) { mapDrag = { kind: 'building', id: b.id, offX: pt.x - b.x, offY: pt.y - b.y }; return; }
  }
  else if (mapTool === 'prop') {
    if (pt.x < 0 || pt.y < 0 || pt.x >= mapState.cols || pt.y >= mapState.rows) return;
    var fresh = { id: uniqueId(), x: pt.x, y: pt.y, icon: mapSelectedProp, size: 0.8 }; mapState.props.push(fresh);
    if (mapSelectedProp === 'trap') Object.assign(fresh, newTrap(pt.x, pt.y));
    if (mapSelectedProp === 'door') { fresh.shut = true; mapState.walls = (mapState.walls || []).filter(function(k) { return k !== pt.x + ',' + pt.y; }); } // a door goes in a wall
    renderMap();
    mapNeedsSync = true;
  }
  else if (mapTool === 'fog' || mapTool === 'reveal') {
    mapFogPainting = true;
    mapPaintFog(pt, mapTool === 'reveal');
    renderMap();
  }
  else if (mapTool === 'wall') {
    if (pt.x < 0 || pt.y < 0 || pt.x >= mapState.cols || pt.y >= mapState.rows) return;
    mapFogPainting = true; // reuse the drag-paint flag
    mapPaintWall(pt);
    renderMap();
  }
  else if (mapTool === 'measure') {
    mapMeasure = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
    mapFogPainting = true;
    renderMap();
  }
  else if (mapTool === 'aoe') {
    if (pt.x < 0 || pt.y < 0 || pt.x >= mapState.cols || pt.y >= mapState.rows) return;
    mapState.props.push({ id: Date.now(), kind: 'aoe', x: pt.x, y: pt.y, r: mapSelectedAoE.r, color: mapSelectedAoE.color });
    renderMap();
    mapNeedsSync = true;
  }
  else if (mapTool === 'erase') {
    var hit = mapHitProp(pt);
    if (hit) {
      if (hit.kind === 'aoe') eraseZone(hit, pt); else mapState.props = mapState.props.filter(function(p) { return p.id !== hit.id; });
      renderMap();
      mapNeedsSync = true;
    } else {
      var wkey = pt.x + ',' + pt.y;
      var widx = (mapState.walls || []).indexOf(wkey);
      if (widx >= 0) {
        mapState.walls.splice(widx, 1);
        renderMap();
        mapNeedsSync = true;
      }
    }
  }
}

function mapPaintWall(pt) {
  if (pt.x < 0 || pt.y < 0 || pt.x >= mapState.cols || pt.y >= mapState.rows) return;
  if (!mapState.walls) mapState.walls = [];
  var key = pt.x + ',' + pt.y;
  if (mapState.walls.indexOf(key) < 0) { mapState.walls.push(key); mapNeedsSync = true; }
}

function mapMouseMove(e) {
  var pt = mapEventCell(e);
  if (mapTool === 'aoe') {
    if (!mapAoEHover || mapAoEHover.x !== pt.x || mapAoEHover.y !== pt.y) {
      mapAoEHover = { x: pt.x, y: pt.y };
      renderMap();
    }
  } else if (mapAoEHover) { mapAoEHover = null; renderMap(); }
  if (mapDrag) {
    if (pt.x < 0 || pt.y < 0 || pt.x >= mapState.cols || pt.y >= mapState.rows) return;
    if (mapDrag.kind === 'token') {
      mapState.tokens[mapDrag.id] = { x: pt.x, y: pt.y };
    } else if (mapDrag.kind === 'building') {
      var b = (mapState.buildings || []).find(function(bb) { return bb.id === mapDrag.id; });
      if (b) {
        b.x = Math.max(0, Math.min(mapState.cols - b.w, pt.x - mapDrag.offX));
        b.y = Math.max(0, Math.min(mapState.rows - b.h, pt.y - mapDrag.offY));
      }
    } else {
      var p = mapState.props.find(function(pp) { return pp.id === mapDrag.id; });
      if (p) { p.x = pt.x; p.y = pt.y; }
    }
    renderMap();
    mapNeedsSync = true;
  } else if (mapFogPainting) {
    if (mapTool === 'measure' && mapMeasure) {
      mapMeasure.x1 = pt.x; mapMeasure.y1 = pt.y;
      renderMap();
    } else if (mapTool === 'wall') {
      mapPaintWall(pt);
      renderMap();
    } else {
      mapPaintFog(pt, mapTool === 'reveal');
      renderMap();
    }
  }
}

function mapMouseUp() {
  if (mapDrag || mapFogPainting || mapNeedsSync) {
    var wasTokenDrag = mapDrag && mapDrag.kind === 'token';
    // A click on a token that didn't move → open its action menu (tap-to-act, like
    // the player view). Drags still move the token as before.
    if (wasTokenDrag) {
      var npc = mapState.tokens[mapDrag.id];
      if (npc && npc.x === mapDrag.fromX && npc.y === mapDrag.fromY) {
        var clickedId = mapDrag.id;
        mapDrag = null; mapFogPainting = false; mapNeedsSync = false;
        if (typeof dmOpenActMenu === 'function') dmOpenActMenu(clickedId);
        return;
      }
    }
    if (mapDrag && mapDrag.kind === 'prop') { // a click on a door, a chest or a trap
      var dr = mapState.props.find(function(p) { return p.id === mapDrag.id; });
      if (dr && /^(door|chest|trap)$/.test(thingKind(dr)) && dr.x === mapDrag.fromX && dr.y === mapDrag.fromY) { mapDrag = null; mapFogPainting = false; mapNeedsSync = false; thingMenu(dr.id); return; }
    }
    // Occupied square? Snap back.
    if (wasTokenDrag) {
      var np = mapState.tokens[mapDrag.id];
      var clash = np && combatants.some(function(o) {
        if (o.id === mapDrag.id || o.hp <= 0) return false;
        var op = mapState.tokens[o.id];
        return op && op !== np && op.x === np.x && op.y === np.y;
      });
      if (clash) {
        mapState.tokens[mapDrag.id] = { x: mapDrag.fromX, y: mapDrag.fromY };
        renderMap();
        showToast('Someone is standing there', 'warn');
        mapDrag = null; mapFogPainting = false; mapNeedsSync = false;
        return;
      }
      // Undo puts the token (and its movement) back: snapshot the board as it was before the drag
      if (np && (np.x !== mapDrag.fromX || np.y !== mapDrag.fromY)) {
        var dragged = combatants.find(function(c) { return c.id === mapDrag.id; });
        mapState.tokens[mapDrag.id] = { x: mapDrag.fromX, y: mapDrag.fromY };
        snapshotBeforeAction('moving ' + (dragged ? dragged.name : 'a token'));
        mapState.tokens[mapDrag.id] = np;
        if (dragged) dragAlong(dragged, { x: mapDrag.fromX, y: mapDrag.fromY });
      }
      // Movement is counted like a player's, and more than the rules allow asks first
      var mv = combatants.find(function(c) { return c.id === mapDrag.id; }), to = mapState.tokens[mapDrag.id];
      if (mv && to && (to.x !== mapDrag.fromX || to.y !== mapDrag.fromY)) {
        var drag = { id: mapDrag.id, fromX: mapDrag.fromX, fromY: mapDrag.fromY }; mapDrag = null; mapFogPainting = false; renderMap();
        fairDrag(mv, { x: drag.fromX, y: drag.fromY }, to, function() { mapFinalizeTokenDrop(drag); }, function() {
          dropSnapshot(); mapState.tokens[drag.id] = { x: drag.fromX, y: drag.fromY }; dragAlong(mv, to); renderMap(); mapNeedsSync = false;
        });
        return;
      }
    }
    var dropSnap = wasTokenDrag && mapDrag ? { id: mapDrag.id, fromX: mapDrag.fromX, fromY: mapDrag.fromY } : null;
    mapDrag = null;
    mapFogPainting = false;
    if (mapMeasure) { mapMeasure = null; renderMap(); }
    if (dropSnap) mapFinalizeTokenDrop(dropSnap);
    else if (mapNeedsSync) { mapNeedsSync = false; syncMapState(); }
  }
}

// Finalize a token drop: opportunity attacks, fog reveal, and map sync.
function mapFinalizeTokenDrop(drag) {
  if (typeof checkOpportunityAttacks === 'function') {
    var moved = combatants.find(function(c) { return c.id === drag.id; });
    var newPos = mapState.tokens[drag.id];
    if (moved && newPos && (newPos.x !== drag.fromX || newPos.y !== drag.fromY)) {
      if (moved.willBlink) { delete moved.willBlink; moved.blinkedNow = true; moved.blinked = (moved.blinked || 0) + 1; renderCombatants(); } // it teleported: gone in a puff, and nobody gets a swing at it
      else if (moved.slip && moved.slip.used) delete moved.slip; else checkOpportunityAttacks(moved, { x: drag.fromX, y: drag.fromY }, newPos);
      zoneWalk(moved, { x: drag.fromX, y: drag.fromY }, moved.blinkedNow ? [newPos] : walkSteps(mapState, { x: drag.fromX, y: drag.fromY }, newPos, whoWalks(moved), combatants) || [newPos]); delete moved.blinkedNow;
      if (moved.type === 'ally' && moved.hp > 0) { var tr = trapAt(newPos); if (tr) fireTrap(tr, moved); else spotTraps(moved, newPos); }
    }
  }
  if (typeof carveFogAroundParty === 'function' && carveFogAroundParty()) renderMap();
  if (mapNeedsSync) { mapNeedsSync = false; syncMapState(); }
}

// ─── Init ────────────────────────────────────────────────────
function initMapTab() {
  var canvas = document.getElementById('battle-map-canvas');
  if (!canvas) return;
  if (!canvas._mapBound) {
    canvas._mapBound = true;
    canvas.addEventListener('mousedown', mapMouseDown);
    canvas.addEventListener('mousemove', mapMouseMove);
    window.addEventListener('mouseup', mapMouseUp); mapTouch(canvas);
    canvas.addEventListener('contextmenu', function(e) {
      // right-click deletes a prop regardless of tool
      e.preventDefault();
      var pt = mapEventCell(e);
      var hit = mapHitProp(pt);
      if (hit) {
        mapState.props = mapState.props.filter(function(p) { return p.id !== hit.id; });
        renderMap();
        syncMapState();
        return;
      }
      var bhit = mapHitBuilding(pt);
      if (bhit) askSure('Remove ' + (bhit.name || 'this building') + '?', 'Remove', function() {
        mapState.buildings = mapState.buildings.filter(function(b) { return b.id !== bhit.id; });
        renderMap();
        syncMapState();
      });
    });
    // Scroll wheel over a prop resizes it (1×1 up to 4×4)
    canvas.addEventListener('wheel', function(e) {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); mapZoomAt(mapZoom * Math.exp(-e.deltaY / (Math.abs(e.deltaY) > 50 ? 400 : 60)), e.clientX, e.clientY); return; } // two fingers on a trackpad
      var pt = mapEventCell(e);
      var hit = mapHitProp(pt);
      if (!hit || hit.kind === 'aoe') return; // let the page scroll normally
      e.preventDefault();
      mapResizeProp(hit, e.deltaY < 0 ? 1 : -1);
    }, { passive: false });
    // Double-click: act as a token, cycle prop size, or rename a building
    canvas.addEventListener('dblclick', function(e) {
      var pt = mapEventCell(e);
      var tok = mapHitToken(pt);
      if (tok && typeof dmOpenActMenu === 'function') {
        dmOpenActMenu(tok.id);
        return;
      }
      var hit = mapHitProp(pt);
      if (hit && hit.kind !== 'aoe') {
        var next = (hit.cells || 1) >= 4 ? 1 : (hit.cells || 1) + 1;
        hit.cells = next;
        renderMap();
        syncMapState();
        showToast('Now ' + (next * 5) + ' ft across', 'info');
        return;
      }
      var bhit = mapHitBuilding(pt);
      if (bhit) {
        askText('What is this building?', { value: bhit.name || '' }, function(name) { bhit.name = name; renderMap(); syncMapState(); });
      }
    });
    // Build prop palette
    var palette = document.getElementById('map-prop-palette');
    if (palette) {
      palette.innerHTML = Object.keys(THING_NAMES).map(function(k) {
        return '<button class="map-prop-btn' + (k === mapSelectedProp ? ' active' : '') + '" onclick="setMapProp(\'' + k + '\', this)"><canvas width="68" height="68" data-thing="' + k + '"></canvas>' + THING_NAMES[k] + '</button>';
      }).join('');
      palette.querySelectorAll('canvas').forEach(function(c) { drawThing(c.getContext('2d'), c.dataset.thing, 34, 34, 46, 0.4); });
    }
    // Ground selector
    var gsel = document.getElementById('map-ground');
    if (gsel) {
      gsel.innerHTML = Object.keys(MAP_GROUNDS).map(function(k) {
        return '<option value="' + k + '">' + MAP_GROUNDS[k] + '</option>';
      }).join('');
    }
  }
  mapSyncControls();
  renderMap();
  renderSavedMaps();
  // First render may have auto-placed new tokens — push them to players
  if (mapNeedsSync) { mapNeedsSync = false; syncMapState(); }
}

// ============================================================
// MAP GENERATORS — procedural dungeon / tavern / forest
// ============================================================

// Keep the "Change map" controls honest about the map that's showing
function mapSyncControls() {
  var set = function(id, v) { var e = document.getElementById(id); if (e && document.activeElement !== e) e.value = v; };
  set('map-ground', mapState.ground); set('map-cols', mapState.cols); set('map-rows', mapState.rows);
  var v = document.getElementById('map-vis-btn'), a = document.getElementById('auto-reveal-btn');
  if (v) { v.textContent = mapState.hiddenFromPlayers ? 'Hidden from players' : 'Players see this map'; v.setAttribute('aria-pressed', !!mapState.hiddenFromPlayers); }
  if (a) a.setAttribute('aria-pressed', !!mapState.autoReveal);
  var ex = document.getElementById('map-explore'); if (ex) ex.checked = mapExplore;
}

function mapRandInt(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }

// The buttons go through here, so Undo brings back the map you had
var mapExplore = localStorage.getItem('dm_explore') === '1'; // new maps start hidden, kept per device
function drawNewMap(draw) { snapshotBeforeAction('drawing a new map', true); delete mapState.sceneId; delete mapState.start; delete mapState.bgImage; draw(); if (mapExplore) startExploring(); if (draw !== mapNewMap) showToast('Not right? Make another.', 'success'); }
function setMapExplore(on) { mapExplore = on; localStorage.setItem('dm_explore', on ? '1' : '0'); }
function mapGenDungeon() {
  var m = mapState;
  m.ground = Math.random() < 0.5 ? 'stone' : 'cave';
  m.seed = Math.floor(Math.random() * 100000);
  m.props = [];
  m.tokens = {};
  m.fog = [];
  m.roads = [];
  m.buildings = [];

  // Start with everything as wall, carve rooms + corridors
  var floor = {};
  var rooms = [];
  var attempts = 0;
  var targetRooms = mapRandInt(4, 7);
  while (rooms.length < targetRooms && attempts < 80) {
    attempts++;
    var w = mapRandInt(3, 6), h = mapRandInt(3, 5);
    var x = mapRandInt(1, m.cols - w - 2), y = mapRandInt(1, m.rows - h - 2);
    var overlaps = rooms.some(function(r) {
      return x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y;
    });
    if (overlaps) continue;
    rooms.push({ x: x, y: y, w: w, h: h, cx: x + Math.floor(w/2), cy: y + Math.floor(h/2) });
  }
  rooms.forEach(function(r) {
    for (var yy = r.y; yy < r.y + r.h; yy++)
      for (var xx = r.x; xx < r.x + r.w; xx++)
        floor[xx + ',' + yy] = true;
  });
  // L-shaped corridors between consecutive room centers
  for (var i = 1; i < rooms.length; i++) {
    var a = rooms[i - 1], b = rooms[i];
    var x0 = a.cx, y0 = a.cy, x1 = b.cx, y1 = b.cy;
    var xx2, yy2;
    if (Math.random() < 0.5) {
      for (xx2 = Math.min(x0, x1); xx2 <= Math.max(x0, x1); xx2++) floor[xx2 + ',' + y0] = true;
      for (yy2 = Math.min(y0, y1); yy2 <= Math.max(y0, y1); yy2++) floor[x1 + ',' + yy2] = true;
    } else {
      for (yy2 = Math.min(y0, y1); yy2 <= Math.max(y0, y1); yy2++) floor[x0 + ',' + yy2] = true;
      for (xx2 = Math.min(x0, x1); xx2 <= Math.max(x0, x1); xx2++) floor[xx2 + ',' + y1] = true;
    }
  }
  // Walls = every non-floor cell
  var walls = [];
  for (var wy = 0; wy < m.rows; wy++)
    for (var wx = 0; wx < m.cols; wx++)
      if (!floor[wx + ',' + wy]) walls.push(wx + ',' + wy);
  m.walls = walls;

  // The heroes come in at one end, and the last room is the longest walk from there
  var stepsFrom = function(r) {
    var far = {}, line = [[r.cx, r.cy]]; far[r.cx + ',' + r.cy] = 0;
    for (var q = 0; q < line.length; q++) [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function(v) { var nx = line[q][0] + v[0], ny = line[q][1] + v[1], k = nx + ',' + ny; if (floor[k] && far[k] === undefined) { far[k] = far[line[q][0] + ',' + line[q][1]] + 1; line.push([nx, ny]); } });
    return function(o) { return far[o.cx + ',' + o.cy] || 0; };
  };
  var ends = { n: -1 };
  rooms.forEach(function(r) { var far = stepsFrom(r); rooms.forEach(function(o) { if (far(o) > ends.n) ends = { n: far(o), from: r, far: far }; }); });
  rooms.sort(function(a, b) { return ends.far(a) - ends.far(b); });

  // A shut door where a corridor meets a room. The last room is where the good things are, so that one may be locked
  var solid = function(x, y) { return !floor[x + ',' + y]; }, doors = {}, ring = {};
  rooms.forEach(function(r, idx) {
    for (var dy = r.y - 1; dy <= r.y + r.h; dy++) for (var dx = r.x - 1; dx <= r.x + r.w; dx++) {
      var side = dx < r.x || dx >= r.x + r.w, end = dy < r.y || dy >= r.y + r.h, k = dx + ',' + dy; if (side === end || solid(dx, dy)) continue;
      var gap = side ? solid(dx, dy - 1) && solid(dx, dy + 1) : solid(dx - 1, dy) && solid(dx + 1, dy); if (!gap || doors[k] || doors[(dx - 1) + ',' + dy] || doors[(dx + 1) + ',' + dy] || doors[dx + ',' + (dy - 1)] || doors[dx + ',' + (dy + 1)]) continue;
      var last = idx === rooms.length - 1; if (!last && Math.random() < 0.25) continue;
      doors[k] = { id: uniqueId(), x: dx, y: dy, icon: 'door', size: 0.8, shut: true }; ring[idx] = (ring[idx] || []).concat(doors[k]);
    }
  });
  if (Math.random() < 0.5) (ring[rooms.length - 1] || []).forEach(function(d) { d.locked = 13; });
  Object.keys(doors).forEach(function(k) { m.props.push(doors[k]); });

  // Dress the rooms: torches, a chest, bones
  rooms.forEach(function(r, idx) {
    m.props.push({ id: Date.now() + idx * 7 + 1, x: r.x, y: r.y, icon: 'candle', size: 0.6 });
    if (idx === rooms.length - 1) {
      m.props.push({ id: Date.now() + idx * 7 + 2, x: r.cx, y: r.cy, icon: 'chest', size: 0.8 });
    }
    if (Math.random() < 0.4) {
      m.props.push({ id: Date.now() + idx * 7 + 3, x: r.x + r.w - 1, y: r.y + r.h - 1, icon: Math.random() < 0.5 ? 'skull' : 'bones', size: 0.7 });
    }
    if (idx && r.w > 3 && r.h > 3 && Math.random() < 0.35) { // part of the ceiling has come down
      var bx = mapRandInt(r.x + 1, r.x + r.w - 2), by = mapRandInt(r.y + 1, r.y + r.h - 2);
      [[0, 0], [1, 0], [0, 1], [-1, 0], [1, 1]].slice(0, mapRandInt(2, 5)).forEach(function(q) { var x = bx + q[0], y = by + q[1]; if (x < r.x || y < r.y || x >= r.x + r.w || y >= r.y + r.h || m.props.some(function(p) { return p.x === x && p.y === y; })) return; m.props.push({ id: uniqueId(), x: x, y: y, icon: 'rubble', size: 0.8 }); });
    }
  });

  // A trap or two in the corridors, where nobody is standing
  var inRoom = function(x, y) { return rooms.some(function(r) { return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; }); }, halls = shuffleArray(Object.keys(floor).map(function(k) { var p = k.split(','); return { x: +p[0], y: +p[1] }; }).filter(function(p) { return !inRoom(p.x, p.y) && !doors[p.x + ',' + p.y]; })), traps = halls.slice(0, mapRandInt(0, 2));
  traps.forEach(function(p) { m.props.push(newTrap(p.x, p.y)); });

  // Now and then a closet behind a secret door, with a chest in it (only when the map starts hidden, or everyone would see it)
  var nooks = []; if (mapExplore && Math.random() < 0.6) rooms.forEach(function(r) {
    for (var ny = r.y; ny < r.y + r.h; ny++) [[r.x - 1, -1], [r.x + r.w, 1]].forEach(function(s) { var in1 = s[0] + s[1], in2 = in1 + s[1], ok = in2 > 0 && in2 < m.cols - 1 && ny > 0 && ny < m.rows - 1;
      for (var q = 0; ok && q <= 3; q++) for (var v = -1; v <= 1; v++) if ((q || !v) && solid(s[0] + s[1] * q, ny + v) === false) ok = false; if (ok) nooks.push({ d: s[0], a: in1, b: in2, y: ny }); });
  });
  var nook = nooks[Math.floor(Math.random() * nooks.length)];
  if (nook) { m.walls = m.walls.filter(function(k) { return [nook.d, nook.a, nook.b].every(function(x) { return k !== x + ',' + nook.y; }); }); m.props.push({ id: uniqueId(), x: nook.d, y: nook.y, icon: 'door', size: 0.8, shut: true, secret: true, dc: 14 }, { id: uniqueId(), x: nook.b, y: nook.y, icon: 'chest', size: 0.8 }); }

  m.start = { x: rooms[0].cx, y: rooms[0].cy }; // the heroes come in here, far from the best room

  mapSyncControls();
  renderMap();
  syncMapState();
  showToast(rooms.length + ' rooms, ' + (traps.length ? traps.length === 1 ? 'a hidden trap' : traps.length + ' hidden traps' : 'no traps') + (nook ? ', a chest, and another behind a secret door' : ' and a chest') + '. Click any of them to change it.', 'success');
  return rooms;
}

function mapGenTavern() {
  var m = mapState;
  m.ground = 'wood';
  m.seed = Math.floor(Math.random() * 100000);
  m.props = [];
  m.tokens = {};
  m.fog = [];
  m.roads = [];
  m.buildings = [];

  // Outer walls with a door on the south side
  var walls = [];
  for (var x = 0; x < m.cols; x++) { walls.push(x + ',0'); walls.push(x + ',' + (m.rows - 1)); }
  for (var y = 0; y < m.rows; y++) { walls.push('0,' + y); walls.push((m.cols - 1) + ',' + y); }
  var doorX = Math.floor(m.cols / 2);
  walls = walls.filter(function(k) { return k !== doorX + ',' + (m.rows - 1) && k !== (doorX + 1) + ',' + (m.rows - 1); });
  m.walls = walls;
  m.props.push({ id: Date.now(), x: doorX, y: m.rows - 1, icon: 'door', size: 0.85 });

  // Bar along the top: barrels + counter
  for (var bx = 2; bx < Math.min(m.cols - 2, 9); bx++) {
    m.props.push({ id: Date.now() + bx * 3 + 1, x: bx, y: 2, icon: 'barrel', size: 0.75 });
  }
  // Fireplace on the east wall
  m.props.push({ id: Date.now() + 500, x: m.cols - 2, y: Math.floor(m.rows / 2), icon: 'fire', size: 0.8 });
  // Tables with chairs scattered in the common room
  var tables = mapRandInt(4, 6);
  for (var t = 0; t < tables; t++) {
    var tx = mapRandInt(3, m.cols - 4), ty = mapRandInt(5, m.rows - 4);
    m.props.push({ id: Date.now() + 600 + t * 5, x: tx, y: ty, icon: 'table', size: 0.75 });
    if (Math.random() < 0.7) m.props.push({ id: Date.now() + 601 + t * 5, x: tx + 1, y: ty, icon: 'table', size: 0.75 });
  }
  // Candles for mood
  m.props.push({ id: Date.now() + 900, x: 2, y: m.rows - 3, icon: 'candle', size: 0.6 });

  mapSyncControls();
  renderMap();
  syncMapState();
  showToast('The bar is at the top and the door is at the bottom', 'success');
}

function mapGenForest() {
  var m = mapState;
  m.ground = 'grass';
  m.seed = Math.floor(Math.random() * 100000);
  m.props = [];
  m.walls = [];
  m.tokens = {};
  m.fog = [];
  m.roads = [];
  m.buildings = [];

  // Tree clusters
  var clusters = mapRandInt(4, 6);
  for (var c = 0; c < clusters; c++) {
    var cx = mapRandInt(2, m.cols - 3), cy = mapRandInt(2, m.rows - 3);
    var size = mapRandInt(3, 7);
    for (var i = 0; i < size; i++) {
      var tx = Math.max(0, Math.min(m.cols - 1, cx + mapRandInt(-2, 2)));
      var ty = Math.max(0, Math.min(m.rows - 1, cy + mapRandInt(-2, 2)));
      m.props.push({ id: Date.now() + c * 100 + i, x: tx, y: ty, icon: Math.random() < 0.5 ? 'tree' : 'pine', size: 0.85 });
    }
  }
  // Rocks and undergrowth
  var scatter = mapRandInt(4, 8);
  for (var s = 0; s < scatter; s++) {
    m.props.push({ id: Date.now() + 1000 + s, x: mapRandInt(0, m.cols - 1), y: mapRandInt(0, m.rows - 1), icon: Math.random() < 0.5 ? 'rock' : 'bush', size: 0.7 });
  }
  // A campfire clearing near the middle
  if (Math.random() < 0.7) {
    m.props.push({ id: Date.now() + 2000, x: Math.floor(m.cols / 2), y: Math.floor(m.rows / 2), icon: 'fire', size: 0.8 });
    m.props.push({ id: Date.now() + 2001, x: Math.floor(m.cols / 2) + 1, y: Math.floor(m.rows / 2), icon: 'log', size: 0.7 });
  }

  mapSyncControls();
  renderMap();
  syncMapState();
}

// Out in the open: a road that wanders across, or a field, with trees and stones to hide behind
function mapGenRoad() { mapGenOutside(true); }
function mapGenField() { mapGenOutside(false); }
function mapGenOutside(road) {
  var m = mapState, used = {}, y = Math.floor(m.rows / 2), x, n = 0;
  m.ground = 'grass'; m.seed = Math.floor(Math.random() * 100000); m.props = []; m.walls = []; m.tokens = {}; m.fog = []; m.roads = []; m.buildings = [];
  if (road) for (x = 0; x < m.cols; x++) {
    [0, 1].forEach(function(k) { m.roads.push(x + ',' + (y + k)); }); used[x] = y;
    if (x % 4 === 3 && Math.random() < 0.6) { y = Math.max(3, Math.min(m.rows - 5, y + (Math.random() < 0.5 ? -1 : 1))); m.roads.push(x + ',' + y, x + ',' + (y + 1)); }
  }
  m.roads = m.roads.filter(function(k, i, a) { return a.indexOf(k) === i; });
  var put = function(icon, px, py, size) {
    px = Math.round(px); py = Math.round(py); if (px < 0 || py < 0 || px >= m.cols || py >= m.rows || used[px + ',' + py] || road && py >= used[px] - 1 && py <= used[px] + 2) return;
    used[px + ',' + py] = 1; m.props.push({ id: uniqueId(), x: px, y: py, icon: icon, size: size }); n++;
  };
  // Trees stand together at the edges, a few loose ones farther in
  for (var c = mapRandInt(5, 7); c > 0; c--) { var top = c % 2, cx = mapRandInt(0, m.cols - 1), cy = top ? mapRandInt(0, 2) : mapRandInt(m.rows - 3, m.rows - 1); for (var i = mapRandInt(3, 5); i > 0; i--) put(Math.random() < 0.6 ? 'tree' : 'pine', cx + mapRandInt(-2, 2), cy + mapRandInt(-1, 1), 0.9); }
  for (c = mapRandInt(6, 10); c > 0; c--) put(['rock', 'rock', 'bush', 'bush', 'log'][mapRandInt(0, 4)], mapRandInt(1, m.cols - 2), mapRandInt(1, m.rows - 2), 0.75);
  mapSyncControls(); renderMap(); syncMapState();
}

// ============================================================
// SAVED MAPS — prep maps ahead of the session
// ============================================================
function saveCurrentMap() {
  if (mapState.gorge || mapState.place) { showToast('This place is already remembered. You can find it on the 3D table page.', 'info'); return; }
  askText('Name this map', {}, saveMapAs);
}
function saveMapAs(name) {
  name = name || 'My map';
  // Everything about the place, how far they've explored it too. Not who stands where: that belongs to the fight at hand
  var snapshot = Object.assign(JSON.parse(JSON.stringify(mapState)), { id: uniqueId(), name: name, savedAt: new Date().toISOString() }), pic = snapshot.bgImage || '';
  delete snapshot.tokens; delete snapshot.hiddenFromPlayers; delete snapshot.sceneId; snapshot.props = (snapshot.props || []).filter(function(p) { return p.kind !== 'aoe'; });
  if (pic.indexOf('data:') === 0) { snapshot.bgImage = 'own'; mapPics[snapshot.id] = pic; } // a picture gets its own document, the campaign has no room for it
  var existing = savedMaps.findIndex(function(sm) { return sm.name === name; });
  if (existing >= 0) {
    if (!isSure('Replace the ' + name + ' you saved before?', 'Replace it', function() { saveMapAs(name); })) return;
    forgetMapPicture(savedMaps[existing]); savedMaps[existing] = snapshot;
  } else {
    savedMaps.push(snapshot);
  }
  renderSavedMaps();
  syncMapState();
  if (snapshot.bgImage !== 'own') { showToast('Saved ' + name, 'success'); return; }
  (window.storePicture ? window.storePicture('map-' + snapshot.id, pic) : Promise.reject()).then(function() { showToast('Saved ' + name, 'success'); }, function() { showToast('Saved ' + name + ', but its picture couldn\'t be kept. Sign in and save it again.', 'warn', 9000); });
}
var mapPics = {}; // pictures of saved maps this browser has already seen
function forgetMapPicture(sm) { if (sm && sm.bgImage === 'own') { delete mapPics[sm.id]; if (window.dropPicture) window.dropPicture('map-' + sm.id); } }

function loadSavedMap(idx) {
  var sm = savedMaps[idx];
  if (!sm) return;
  if (sm.bgImage !== 'own' || mapPics[sm.id]) return useSavedMap(sm, sm.bgImage === 'own' ? mapPics[sm.id] : sm.bgImage);
  (window.loadPicture ? window.loadPicture('map-' + sm.id) : Promise.reject()).catch(function() { return ''; }).then(function(pic) {
    if (pic) mapPics[sm.id] = pic; else showToast('The picture of ' + sm.name + ' didn\'t load', 'warn'); useSavedMap(sm, pic);
  });
}
function useSavedMap(sm, pic) {
  snapshotBeforeAction('going to ' + sm.name, true);
  var m = Object.assign(defaultMapState(), JSON.parse(JSON.stringify(sm)), { hiddenFromPlayers: !!mapState.hiddenFromPlayers, tokens: {} });
  delete m.id; delete m.name; delete m.savedAt; if (pic) m.bgImage = pic; else delete m.bgImage;
  mapState = m; if (mapState.autoReveal) { mapTokenList(false); carveFogAroundParty(); }
  mapSyncControls();
  renderMap();
  syncMapState();
  showToast(sm.name + ' is on the table', 'success');
}

function deleteSavedMap(idx) {
  var sm = savedMaps[idx];
  if (!sm) return;
  if (!isSure('Delete saved map "' + sm.name + '"?', 'Delete', function() { deleteSavedMap(idx); })) return;
  forgetMapPicture(sm); savedMaps.splice(idx, 1);
  renderSavedMaps();
  syncMapState();
}

function renderSavedMaps() {
  var grid = document.getElementById('saved-maps-grid'); if (!grid) return;
  grid.innerHTML = (savedMaps || []).map(function(sm, i) {
    return '<div class="preset-card" style="cursor:default;"><div class="preset-card-name">' + esc(sm.name) + '</div><div class="preset-card-meta">' + esc(MAP_GROUNDS[sm.ground] || sm.ground || '') + ', ' + sm.cols + ' by ' + sm.rows + '</div>' +
      '<div class="chips" style="margin-top:8px;"><button class="btn btn-ghost btn-sm" onclick="loadSavedMap(' + i + ')">Use it</button><button class="btn btn-ghost btn-sm" onclick="deleteSavedMap(' + i + ')">Delete</button></div></div>';
  }).join('');
}

// ============================================================
// TOWN GENERATOR — roads, labeled buildings, crisp canvas text
// ============================================================
var TOWN_NAME_PARTS = {
  innFirst:  ['The Gilded', 'The Prancing', 'The Rusty', 'The Drunken', 'The Silver', 'The Laughing', 'The Sleeping', 'The Golden', 'The Broken', 'The Wandering'],
  innSecond: ['Flagon', 'Pony', 'Anchor', 'Griffin', 'Stag', 'Barrel', 'Dragon', 'Goose', 'Lantern', 'Boar'],
  smith:     ['Ironhand Forge', 'The Anvil', 'Hammerfall Smithy', 'Emberworks', 'Steelsong Forge', 'The Bellows'],
  temple:    ['Temple of Dawn', 'Silver Flame Shrine', 'Moonwell Chapel', 'Sanctum of the Oak', 'The High Seat'],
  shop:      ['Threadneedle & Sons', 'The Curio Cabinet', 'Salt & Sundries', 'The Gilded Scale', 'Wyrmwood Goods', 'The Copper Kettle', 'Hearthside Provisions'],
  guard:     ['The Watchhouse', 'North Gatehouse', 'Garrison Hall'],
  stable:    ['The Hitching Post', 'Swifthoof Stables', 'The Old Paddock']
};

function townPickName(type) {
  var P = TOWN_NAME_PARTS;
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  if (type === 'inn') return pick(P.innFirst) + ' ' + pick(P.innSecond);
  if (type === 'smithy') return pick(P.smith);
  if (type === 'temple') return pick(P.temple);
  if (type === 'guardhouse') return pick(P.guard);
  if (type === 'stable') return pick(P.stable);
  if (type === 'shop') return pick(P.shop);
  return ''; // plain houses stay unlabeled
}

function mapGenTown() {
  var m = mapState;
  m.ground = 'grass';
  m.seed = Math.floor(Math.random() * 100000);
  m.props = [];
  m.walls = [];
  m.tokens = {};
  m.fog = [];
  m.roads = [];
  m.buildings = [];

  // Main road (horizontal, 2 cells wide) + cross road (vertical)
  var mainY = Math.floor(m.rows / 2);
  var crossX = Math.floor(m.cols / 2) + mapRandInt(-3, 3);
  for (var x = 0; x < m.cols; x++) { m.roads.push(x + ',' + mainY); m.roads.push(x + ',' + (mainY + 1)); }
  for (var y = 0; y < m.rows; y++) { m.roads.push(crossX + ',' + y); m.roads.push((crossX + 1) + ',' + y); }

  // Buildings hug the roads — one of each specialty, rest are houses
  var types = ['inn', 'smithy', 'temple', 'shop', 'guardhouse', 'stable', 'house', 'house', 'shop', 'house'];
  var placed = [];
  function overlapsAny(bx, by, bw, bh) {
    // keep off roads and other buildings (with 1-cell gap)
    for (var yy = by; yy < by + bh; yy++)
      for (var xx = bx; xx < bx + bw; xx++)
        if (m.roads.indexOf(xx + ',' + yy) >= 0) return true;
    return placed.some(function(b) {
      return bx < b.x + b.w + 1 && bx + bw + 1 > b.x && by < b.y + b.h + 1 && by + bh + 1 > b.y;
    });
  }
  var idCounter = Date.now();
  types.forEach(function(type) {
    var bw = type === 'house' ? mapRandInt(2, 3) : mapRandInt(3, 5);
    var bh = type === 'house' ? 2 : mapRandInt(2, 3);
    // try positions adjacent to a road
    for (var attempt = 0; attempt < 60; attempt++) {
      var nearMain = Math.random() < 0.6;
      var bx, by;
      if (nearMain) {
        bx = mapRandInt(0, m.cols - bw);
        by = Math.random() < 0.5 ? mainY - bh - 1 : mainY + 3;
      } else {
        bx = Math.random() < 0.5 ? crossX - bw - 1 : crossX + 3;
        by = mapRandInt(0, m.rows - bh);
      }
      if (bx < 0 || by < 0 || bx + bw > m.cols || by + bh > m.rows) continue;
      if (overlapsAny(bx, by, bw, bh)) continue;
      var b = { id: ++idCounter, x: bx, y: by, w: bw, h: bh, type: type, name: townPickName(type) };
      placed.push(b);
      break;
    }
  });
  m.buildings = placed;

  // Street dressing: well at the crossroads, a few barrels/trees
  m.props.push({ id: ++idCounter, x: crossX - 1, y: mainY - 1, icon: 'urn', size: 0.7 });
  for (var s = 0; s < 4; s++) {
    var px2 = mapRandInt(0, m.cols - 1), py2 = mapRandInt(0, m.rows - 1);
    if (m.roads.indexOf(px2 + ',' + py2) >= 0) continue;
    if (placed.some(function(b) { return px2 >= b.x && px2 < b.x + b.w && py2 >= b.y && py2 < b.y + b.h; })) continue;
    m.props.push({ id: ++idCounter, x: px2, y: py2, icon: Math.random() < 0.6 ? 'tree' : 'barrel', size: 0.8 });
  }

  mapSyncControls();
  renderMap();
  syncMapState();
  showToast(placed.length + ' buildings. Double-click one to rename it.', 'success');
}

// Optional: let the AI re-flavor all building names (needs API key)
async function mapAIRenameBuildings() {
  var m = mapState;
  var named = (m.buildings || []).filter(function(b) { return b.type !== 'house'; });
  if (!named.length) { showToast('Make a town first', 'info'); return; }
  try {
    showToast('Thinking of names', 'info');
    var list = named.map(function(b, i) { return (i + 1) + '. ' + b.type; }).join('\n');
    var raw = await callClaudeAPI(
      'Invent evocative D&D fantasy establishment names for these buildings in a small town. Reply with ONLY a JSON array of strings in the same order, no other text. Keep each under 26 characters.\n' + list, 1000);
    var names = JSON.parse(raw);
    named.forEach(function(b, i) { if (names[i]) b.name = String(names[i]).slice(0, 30); });
    renderMap();
    syncMapState();
    showToast('The buildings have new names', 'success');
  } catch(e) {
    showToast('That didn\'t work: ' + e.message, 'danger');
  }
}
