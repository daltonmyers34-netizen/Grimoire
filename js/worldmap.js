// ============================================================
// WORLD MAP — the DM's page. A picture (uploaded, or painted by worldpaint.js),
// places on it you can tap, drag, name and hide, and a flag where the party is.
// worldMap = { image | seed, name, pins: [{id, name, kind, x, y, note, hidden, place}], party: {x, y} }, x and y in percent
// ============================================================
var worldZoom = 1;
function renderWorldMapTab() {
  var view = document.getElementById('worldmap-view'); if (!view) return; var src = worldPicture(worldMap), old = document.getElementById('wm-scroll'), at = old ? [old.scrollLeft, old.scrollTop] : [0, 0];
  document.getElementById('worldmap-name').value = worldMap.name || '';
  document.getElementById('worldmap-remove').hidden = !src;
  if (!src) { view.innerHTML = '<div class="empty-state">No map yet. Upload a picture, or press "Draw one for me" and get a coast, mountains, roads and towns. Players can look at it on their phones.</div>'; return; }
  view.innerHTML = '<div class="wm-bar"><span class="note grow">Tap the map to add a place. Drag places and the flag to move them.</span><button class="btn btn-ghost btn-sm" aria-label="Zoom out" onclick="zoomWorld(-1)">−</button><button class="btn btn-ghost btn-sm" onclick="zoomWorld(0)">Whole map</button><button class="btn btn-ghost btn-sm" aria-label="Zoom in" onclick="zoomWorld(1)">+</button></div>' +
    '<div id="wm-scroll"><div id="wm-map"><img src="' + esc(src) + '" alt="Map of ' + esc(worldMap.name || 'the world') + '" draggable="false" onload="fitWorld()">' + worldPins(worldMap) + '</div></div>';
  fitWorld(); var box = document.getElementById('wm-scroll'); box.scrollLeft = at[0]; box.scrollTop = at[1]; bindWorld(document.getElementById('wm-map'));
}
function fitWorld() {
  var box = document.getElementById('wm-scroll'), map = document.getElementById('wm-map'), img = map && map.querySelector('img'); if (!img || !img.naturalWidth || !box.clientWidth) return;
  map.style.width = Math.floor(Math.min(box.clientWidth, window.innerHeight * 0.74 * img.naturalWidth / img.naturalHeight) * worldZoom) + 'px';
}
function zoomWorld(dir) {
  var b = document.getElementById('wm-scroll'), cx = (b.scrollLeft + b.clientWidth / 2) / b.scrollWidth, cy = (b.scrollTop + b.clientHeight / 2) / b.scrollHeight;
  worldZoom = dir ? Math.max(1, Math.min(4, worldZoom * (dir > 0 ? 1.5 : 1 / 1.5))) : 1; fitWorld(); b.scrollLeft = cx * b.scrollWidth - b.clientWidth / 2; b.scrollTop = cy * b.scrollHeight - b.clientHeight / 2;
}
window.addEventListener('resize', fitWorld);
function bindWorld(map) {
  var hold = null; pinchZoom(document.getElementById('wm-scroll'), map, function(z) { if (z) { worldZoom = Math.max(1, Math.min(4, z)); fitWorld(); } return worldZoom; });
  var where = function(e) { var r = map.getBoundingClientRect(), c = function(v) { return Math.round(Math.max(1, Math.min(99, v * 100)) * 10) / 10; }; return { x: c((e.clientX - r.left) / r.width), y: c((e.clientY - r.top) / r.height) }; };
  map.onpointerdown = function(e) {
    if (e.button || !e.isPrimary) { hold = null; return; } var el = e.target.closest('[data-pin],[data-party]');
    hold = { el: el, x: e.clientX, y: e.clientY, box: document.getElementById('wm-scroll'), moved: false }; if (el) { e.preventDefault(); map.setPointerCapture(e.pointerId); } hold.sx = hold.box.scrollLeft; hold.sy = hold.box.scrollTop;
  };
  map.onpointermove = function(e) {
    if (!hold || !e.isPrimary) return; if (!hold.moved && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 6) return; hold.moved = true;
    if (hold.el) { var p = where(e); hold.el.style.left = p.x + '%'; hold.el.style.top = p.y + '%'; }
    else if (e.pointerType === 'mouse') { hold.box.scrollLeft = hold.sx - (e.clientX - hold.x); hold.box.scrollTop = hold.sy - (e.clientY - hold.y); }
  };
  map.onpointercancel = function() { hold = null; };
  map.onpointerup = function(e) {
    var h = hold, p = where(e); hold = null; if (!h) return;
    if (!h.el) { if (!h.moved) openPin(null, p); return; }
    if (h.el.dataset.party !== undefined) { if (h.moved) moveParty(p); return; }
    var pin = pinById(h.el.dataset.pin); if (!pin) return; if (!h.moved) { openPin(pin.id); return; }
    pin.x = p.x; pin.y = p.y; syncMapState();
  };
  // Keyboard: Enter on a place opens it
  map.onkeydown = function(e) { var el = e.target.closest('[data-pin]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPin(el.dataset.pin); } };
}
function pinById(id) { return (worldMap.pins || []).filter(function(p) { return String(p.id) === String(id); })[0]; }

// The party's flag. Setting it down on a place means they arrived there.
var voyage = null, _cameFrom = null; // the trip the TV is showing: { id, from, to, name, mins, leg } (leg 1 stops halfway, 2 goes on from there). A passing moment, never saved
var _onward = null; // the second half of a trip that something got in the way of
function stayHere() { _onward = voyage = null; tvPush(); }
function goOnward() { var v = _onward; _onward = null; if (v && !combatActive) sendOff(Object.assign({}, v, { id: uniqueId(), leg: 2 })); }
function setOff(name, mins, halfway) {
  var a = _cameFrom, b = worldMap.party; _cameFrom = null; if (!a || !b || combatActive || Math.hypot(a.x - b.x, a.y - b.y) < 2 || !worldPicture(worldMap)) return;
  var v = { id: uniqueId(), from: { x: a.x, y: a.y }, to: { x: b.x, y: b.y }, name: name || '', mins: mins || 0, leg: halfway ? 1 : 0 }; _onward = halfway ? v : null; sendOff(v);
}
function sendOff(v) {
  voyage = v; tvPush(); if (window.cloudSaveNow) window.cloudSaveNow();
  setTimeout(function() { if (voyage === v) voyage = null; }, v.leg === 1 ? 900000 : 20000); // halfway, the map stays up until the DM goes on
}
function moveParty(p) {
  _cameFrom = worldMap.party || null;
  var near = null; (worldMap.pins || []).forEach(function(q) { var d = Math.hypot((q.x - p.x) * 1.4, q.y - p.y); if (d < 4 && (!near || d < near.d)) near = { d: d, pin: q }; });
  var was = worldMap.at; worldMap.party = near ? { x: near.pin.x, y: near.pin.y } : p; worldMap.at = near ? near.pin.id : null;
  if (near && worldMap.at !== was) { near.pin.hidden = false; remember('note', { text: 'You arrived at ' + near.pin.name }); showToast('The party is at ' + near.pin.name, 'success'); if (was || worldTotalHours !== 6) askTrip(near.pin.name); }
  syncMapState(); renderWorldMapTab();
}

// ── One place ────────────────────────────────────────────────
function openPin(id, at) {
  var p = id ? pinById(id) : { name: '', kind: 'town', note: '', x: at.x, y: at.y }; if (!p) return; var here = id && String(worldMap.at) === String(id);
  var scene = id && sceneNamed(p.name); // planned under Tonight
  popup('pin-modal', 440, 1200, '<h3>' + (id ? esc(p.name) : 'A new place') + '</h3>' +
    '<form onsubmit="savePin(event,\'' + (id ? esc(id) : '') + '\',' + p.x + ',' + p.y + ')">' +
    '<div class="field-group"><label for="pin-name">Name</label><input id="pin-name" autocomplete="off" value="' + esc(p.name) + '"></div>' +
    '<div class="field-group mt-2"><label for="pin-kind">What is it</label><select id="pin-kind">' + Object.keys(PIN_KINDS).map(function(k) { return '<option value="' + k + '"' + (k === p.kind ? ' selected' : '') + '>' + PIN_KINDS[k] + '</option>'; }).join('') + '</select></div>' +
    '<div class="field-group mt-2"><label for="pin-note">What the players know about it</label><textarea id="pin-note" rows="3">' + esc(p.note || '') + '</textarea></div>' +
    '<label class="st-check mt-3"><input type="checkbox" id="pin-seen"' + (p.hidden ? '' : ' checked') + '> Players can see it</label>' +
    '<div class="modal-btns"><button class="btn btn-gold grow">' + (id ? 'Save' : 'Add it') + '</button><button type="button" class="btn btn-ghost" onclick="shut(\'pin-modal\')">Cancel</button></div></form>' +
    (id ? '<div class="modal-sec"><div class="chips">' + (here ? '<span class="note">The party is here.</span>' : '<button class="btn btn-ghost btn-sm" onclick="shut(\'pin-modal\');moveParty(pinById(\'' + esc(id) + '\'))">The party is here</button>') +
      '<button class="btn btn-ghost btn-sm" onclick="pinNotes(\'' + esc(id) + '\')">Your notes on it</button>' + (scene ? '<button class="btn btn-ghost btn-sm" onclick="shut(\'pin-modal\');sceneGo(' + scene.id + ')">Go there now</button>' : '<button class="btn btn-ghost btn-sm" onclick="shut(\'pin-modal\');planAt(pinById(\'' + esc(id) + '\').name)">Plan a scene here</button><button class="btn btn-ghost btn-sm" onclick="pinBattle(\'' + esc(id) + '\')">Draw a battle map of it</button>') + '<button class="btn btn-ghost btn-sm" onclick="removePin(\'' + esc(id) + '\')">Remove</button></div></div>' : ''));
  if (!id) document.getElementById('pin-name').focus();
}
function savePin(e, id, x, y) {
  e.preventDefault(); var v = function(k) { return document.getElementById('pin-' + k); }, name = v('name').value.trim(); if (!name) { fillIn(v('name'), 'The place needs a name'); return; }
  var p = id && pinById(id); if (!p) { p = { id: 'w' + uniqueId(), x: x, y: y }; (worldMap.pins = worldMap.pins || []).push(p); }
  p.name = name; p.kind = v('kind').value; p.note = v('note').value.trim(); p.hidden = !v('seen').checked; worldMap.edited = true;
  shut('pin-modal'); syncMapState(); renderWorldMapTab();
}
function removePin(id) { var p = pinById(id); if (!p || !isSure('Take ' + p.name + ' off the map?', 'Take it off', function() { removePin(id); })) return; worldMap.pins = worldMap.pins.filter(function(q) { return q !== p; }); if (worldMap.at === p.id) worldMap.at = null; shut('pin-modal'); syncMapState(); renderWorldMapTab(); }
// Its page under Places, made the first time you ask for it
function pinNotes(id) {
  var p = pinById(id), l = locations.filter(function(x) { return x.id === p.place || low(x.name) === low(p.name); })[0];
  if (!l) { l = { id: uniqueId(), name: p.name, type: { city: 'City', town: 'Town / Village', den: 'Dungeon', wild: 'Forest / Wilderness' }[p.kind] || 'Other', desc: p.note || '', notes: '' }; locations.unshift(l); }
  p.place = l.id; shut('pin-modal'); syncMapState(); switchTab('locations'); renderLocations(); editLocation(l.id);
}
function pinBattle(id) {
  var p = pinById(id), draw = { den: mapGenDungeon, wild: mapGenForest }[p.kind] || mapGenTown; if (combatActive && !isSure('Swap the map for a new one? There is a fight going on.', 'Swap it', function() { pinBattle(id); })) return;
  shut('pin-modal'); switchTab('map'); drawNewMap(draw);
}

// ── The picture ──────────────────────────────────────────────
function uploadWorldMapImage(file) {
  keepPicture(file, 2400, 220000, 'maps/world-' + Date.now() + '.jpg', function(src) {
    worldMap.image = src; delete worldMap.seed; syncMapState(); renderWorldMapTab(); showToast('That\'s your world map now', 'success');
  });
}
function generateWorldMap() {
  if ((worldMap.image || worldMap.edited) && !isSure('Draw a new world? The map you have now, and the places on it, will be gone.', 'Draw a new one', function() { generateWorldMap(); })) return;
  var P = planWorld(1 + Math.floor(Math.random() * 2000000000)); worldZoom = 1;
  var pins = P.towns.map(function(t, i) { return { id: 'w' + uniqueId(), name: t.name, kind: t.city ? 'city' : 'town', x: Math.round(t.x / WORLD_W * 1000) / 10, y: Math.round(t.y / WORLD_H * 1000) / 10 }; });
  worldMap = { image: null, seed: P.seed, name: P.name, pins: pins, party: pins[0] ? { x: pins[0].x, y: pins[0].y } : null, at: pins[0] ? pins[0].id : null };
  syncMapState(); renderWorldMapTab(); showToast('This is ' + P.name + '. Draw again for somewhere else.', 'success');
}
function deleteWorldMap() {
  if (!isSure('Remove the world map and the places on it? Players will lose it too.', 'Remove it', function() { deleteWorldMap(); })) return;
  worldMap = { image: null, name: '' }; syncMapState(); renderWorldMapTab();
}
