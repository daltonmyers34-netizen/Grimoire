// ============================================================
// TONIGHT — the evening, scene by scene. The DM types a line for each ("Old mill:
// forest at night, 6 wolves") or keeps a table that is already set up. At the game one
// press puts the map, the creatures and the words to read out in place.
// A place that is left stays as it was left. None of this is ever sent to the players.
// ============================================================
var tonight = { at: 0, list: [] };
// A scene: { id, name (the only part players see, on the TV), text, map, time, weather, fog, step, lurker, dark,
//   foes: [{ name, count, c }], hide, say, notes, hand, stageId, kept: { map, pic, who: [{ c, x, y }], heroes }, been, first }
// map: 'stay' (whatever is out), 'place:crypt', 'draw:forest', 'saved:<id>', 'kept'
var sceneOpen = true, _sceneBusy = false, _sceneEd = null, _scenePics = {};
var SCENE_DRAWS = { road: 'Open road', field: 'Field', forest: 'Forest', dungeon: 'Dungeon', tavern: 'Tavern', town: 'Town', open: 'Nothing on it' };
var SCENE_ROOM = 320000; // letters of campaign the whole evening may take

function sceneById(id) { return tonight.list.find(function(s) { return s.id === id; }); }
function sceneNext() { var i = tonight.list.findIndex(function(s) { return s.id === tonight.at; }); return tonight.list.slice(i + 1).find(function(s) { return !(s.been && s.map === 'stay'); }) || null; } // whoever already walked in doesn't do it twice
function scenePlace(s) { return s.map.indexOf('place:') === 0 ? s.map.slice(6) : ''; }
// What the players may read: the name of where they are, if the DM gave it one
function sceneSign() { var s = sceneById(mapState.sceneId); return s && s.name || ''; }
function scenesSaved() { renderTonight(); renderSceneBar(); if (window.cloudSave) window.cloudSave(); }

// ── A typed line becomes a scene ─────────────────────────────
function readPlan(text) {
  text = String(text).trim(); var m = text.match(/^([^:,.;]{2,40}):\s*(\S[\s\S]*)$/), rest = m ? m[2] : text, d = readScene(rest), low1 = text.toLowerCase();
  var mine = savedMaps.find(function(sm) { return sm.name.length > 3 && low1.indexOf(sm.name.toLowerCase()) >= 0; }), draw = /\b(dungeon|maze|labyrinth)\b/i.test(rest) ? 'dungeon' : /\b(road|highway|trail)\b/i.test(rest) ? 'road' : /\b(fields?|plains?|meadows?|hills?|farm|grassland|open ground)\b/i.test(rest) ? 'field' : '';
  var s = { id: uniqueId(), name: m ? m[1].trim() : '', text: rest, map: mine ? 'saved:' + mine.id : draw === 'dungeon' || draw && !d.template ? 'draw:' + draw : d.template ? 'place:' + d.template : 'stay',
    time: d.time, weather: d.weather, fog: d.fog, step: d.step, lurker: d.lurker, torches: d.torches, dark: draw === 'dungeon', foes: d.foes, hide: /\b(hidden|hiding|ambush\w*|lurk\w*|sneak\w*)\b/i.test(rest), say: '', notes: '', hand: 0 };
  // Your own people, by their whole name or just the first: an evil one is an enemy, anybody else simply stands there
  npcs.forEach(function(n) {
    var first = n.name.split(' ')[0], says = function(w) { return w.length > 2 && (' ' + rest.replace(/[^\w' -]|'s\b/g, ' ') + ' ').indexOf(' ' + w + ' ') >= 0; };
    if (!(says(n.name) || !/^(the|old|big|captain|lord|lady|sir|king|queen|brother|sister|father|mother|young|little)$/i.test(first) && says(first)) || s.foes.some(function(f) { return low(f.name) === low(n.name); })) return;
    var c = { type: /evil/i.test(n.alignment || '') ? 'enemy' : 'neutral', hp: parseInt(n.hp) || 10, maxHp: parseInt(n.hp) || 10, ac: parseInt(n.ac) || 10 }; if (/^[\d/]+$/.test(n.cr)) c.cr = n.cr; if (n.base) c.base = n.base;
    s.foes.push({ name: n.name, count: 1, c: c });
  });
  // A ready-made place has its own light. Anywhere else it's a plain day unless the line says so
  if (!scenePlace(s)) { if (!/night|moon|dark|day|noon|morning|sunny|dusk|sunset|dawn|evening|twilight/i.test(rest)) s.time = 'day'; if (!/fog|mist|haze/i.test(rest)) s.fog = 0; s.step = 0; }
  return s;
}

// ── A scene in words ─────────────────────────────────────────
function sceneTitle(s) { return s.name || (s.text ? cap(s.text.length > 60 ? s.text.slice(0, 57).trim() + '...' : s.text) : sceneWhere(s)); }
function sceneWhere(s) {
  var k = scenePlace(s), v = s.map.slice(6), sm = s.map.indexOf('saved:') === 0 && savedMaps.find(function(x) { return String(x.id) === v; });
  return k ? placeLabel(k) : s.map === 'kept' ? (s.stray ? 'As you left it' : 'As you set it up') : s.map.indexOf('draw:') === 0 ? SCENE_DRAWS[s.map.slice(5)] : sm ? sm.name : s.map === 'stay' ? 'On the map that\'s out' : 'A map you deleted';
}
function sceneFolk(s) { // [{ name, n, cr, hp }], whoever is there and on their feet
  var by = {}, here = mapState.sceneId && s.id === mapState.sceneId && !s.draft, put = function(name, n, c) { var e = by[name] = by[name] || { name: name, n: 0, cr: c && c.cr, hp: c && c.maxHp, foe: !c || c.type !== 'neutral' }; e.n += n; };
  if (here) combatants.forEach(function(c) { if (c.type !== 'ally' && c.hp > 0) put(baseCreatureName(c.name), 1, c); });
  else if (s.kept) s.kept.who.forEach(function(w) { if (w.c.hp > 0) put(baseCreatureName(w.c.name), 1, w.c); });
  s.foes.forEach(function(f) { put(f.name, f.count, f.c); });
  return Object.keys(by).map(function(k) { return by[k]; });
}
function sayFolk(l) { return sayNames(l.map(function(f) { var known = knownMonster(f.name), n = known ? low(f.name) : f.name; return f.n > 1 ? f.n + ' ' + manyOf(n) : known ? anA(n) : n; })); }
function sceneRank(folk) { var foes = []; folk.forEach(function(f) { if (f.foe) for (var i = 0; i < f.n; i++) foes.push({ name: f.name, cr: f.cr, hp: f.hp }); }); return fightRank(foes); }
function sceneLine(s) {
  var folk = sceneFolk(s), rank = sceneRank(folk), sky = { rain: 'rain', storm: 'a storm', snow: 'snow' }[s.weather], under = PLACES[scenePlace(s)] && PLACES[scenePlace(s)].under, mood = s.map === 'stay' ? [] : [under ? '' : s.time === 'night' ? 'night' : s.time === 'dusk' ? 'dusk' : '', sky || '', s.fog >= 0.5 ? 'fog' : ''].filter(Boolean);
  var out = esc(sceneWhere(s) + (mood.length ? ', ' + mood.join(', ') : '') + '.');
  if (folk.length) out += ' ' + esc(cap(sayFolk(folk))) + (s.hide && s.foes.length ? ', hidden' : '') + '.' + (rank >= 0 ? ' <b' + (rank > 3 ? ' class="foe"' : '') + '>' + cap(FIGHT_SAYS[rank][0]) + '.</b>' : '');
  return out;
}

// ── The page ─────────────────────────────────────────────────
function renderTonight() {
  var box = document.getElementById('tonight-list'); if (!box) return;
  var next = sceneNext(), n = tonight.list.length;
  box.innerHTML = n ? tonight.list.map(function(s, i) {
    var here = s.id === tonight.at;
    return '<li class="panel scene' + (here ? ' here' : '') + '"><div class="grow"><h3' + (s.name ? ' class="name"' : '') + '>' + esc(sceneTitle(s)) + '</h3><p>' + sceneLine(s) + '</p>' + (s.say ? '<p class="note scene-say">' + esc(s.say) + '</p>' : '') + '</div>' +
      '<div class="chips">' + (here ? '<span class="ally">You are here</span>' : '<button class="btn ' + (s === next ? 'btn-gold' : 'btn-ghost') + ' btn-sm" onclick="sceneGo(' + s.id + ')">' + (s.map === 'stay' ? 'Bring them in' : 'Go') + '</button>') +
      '<button class="btn btn-ghost btn-sm" onclick="sceneEdit(' + s.id + ')">Edit</button>' +
      (n > 1 ? '<button class="btn btn-ghost btn-sm" ' + (i ? '' : 'disabled ') + 'onclick="sceneMove(' + s.id + ',-1)">Up</button><button class="btn btn-ghost btn-sm" ' + (i < n - 1 ? '' : 'disabled ') + 'onclick="sceneMove(' + s.id + ',1)">Down</button>' : '') + '</div></li>';
  }).join('') : '<li class="empty-state">Type one line for each thing that could happen tonight, or paste a list from your notes. When you get there, one press puts the map and the creatures on the table.<br><button class="btn btn-ghost" style="margin-top:12px;" onclick="openEvening()">Or take a ready-made evening</button></li>';
  document.getElementById('tonight-clear').hidden = !tonight.list.some(function(s) { return s.been && s.id !== tonight.at; });
}
function scenePeek() {
  var v = document.getElementById('tonight-new').value.trim(), box = document.getElementById('tonight-peek');
  box.innerHTML = v ? sceneLine(readPlan(v)) : 'A name, a colon, then what is there. The name is what players see on the TV, and you can leave it out.';
}
function sceneAdd(e) {
  e.preventDefault(); var i = document.getElementById('tonight-new'), v = i.value.trim(); if (!v) { fillIn(i, 'Say what happens, like: Old mill: forest at night, 6 wolves'); return; }
  tonight.list.push(readPlan(v)); i.value = ''; scenePeek(); scenesSaved(); i.focus(); i.scrollIntoView({ block: 'nearest' });
}
// A whole list from somebody's notes: every line is a scene
function scenePaste(e) {
  var l = ((e.clipboardData || {}).getData ? e.clipboardData.getData('text') : '').split(/\r?\n/).map(function(t) { return t.replace(/^\s*(?:[-*\u2022]|\d+[.)])\s+/, '').trim(); }).filter(Boolean); if (l.length < 2) return;
  e.preventDefault(); l.slice(0, 30).forEach(function(t) { tonight.list.push(readPlan(t.slice(0, 200))); }); scenesSaved(); showToast(Math.min(30, l.length) + ' scenes added', 'success');
}
function sceneMove(id, by) {
  var l = tonight.list, i = l.findIndex(function(s) { return s.id === id; }), to = i + by; if (i < 0 || to < 0 || to >= l.length) return;
  var s = l.splice(i, 1)[0]; l.splice(to, 0, s); scenesSaved();
  var row = document.querySelectorAll('#tonight-list .scene')[to], b = row && [].slice.call(row.querySelectorAll('button')).filter(function(x) { return x.textContent === (by < 0 ? 'Up' : 'Down'); })[0]; if (b) b.focus();
}
function sceneDrop(s) { if (s.kept && s.kept.pic && window.dropPicture) window.dropPicture('scene-' + s.id); delete _scenePics[s.id]; if (s.stageId && s.stageId !== stage.liveId) delete stage.scenes[s.stageId]; tonight.list = tonight.list.filter(function(x) { return x !== s; }); if (tonight.at === s.id) tonight.at = 0; if (mapState.sceneId === s.id) delete mapState.sceneId; }
function sceneDelete(id) {
  var s = sceneById(id); if (!s || !isSure('Delete ' + sceneTitle(s) + '?' + (s.kept ? ' How you left it goes too.' : ''), 'Delete', function() { sceneDelete(id); })) return;
  shut('scene-modal'); sceneDrop(s); scenesSaved();
}
function sceneClear() {
  var l = tonight.list.filter(function(s) { return s.been && s.id !== tonight.at; }); if (!l.length || !isSure('Clear the ' + (l.length > 1 ? l.length + ' scenes' : 'scene') + ' you\'ve been to?', 'Clear', sceneClear)) return;
  l.forEach(sceneDrop); scenesSaved();
}

// ── Changing one ─────────────────────────────────────────────
function sceneEdit(id) {
  var s = sceneById(id), here = mapState.sceneId === id; if (!s) return; _sceneEd = JSON.parse(JSON.stringify(Object.assign({}, s, { kept: s.kept ? { who: s.kept.who } : null })));
  var opt = function(v, label) { return '<option value="' + esc(v) + '"' + (_sceneEd.map === v ? ' selected' : '') + '>' + esc(label) + '</option>'; };
  popup('scene-modal', 560, 1200, '<h3>' + esc(sceneTitle(s)) + '</h3>' +
    '<div class="field-group"><label for="sc-name">Name (players see it on the TV)</label><input id="sc-name" maxlength="60" autocomplete="off" value="' + esc(s.name) + '"></div>' +
    (here ? '<p style="margin-bottom:12px;">You are here now. Change the map and the creatures on the Play screen.</p>' : '<div class="field-group"><label for="sc-map">Where</label><select id="sc-map" onchange="_sceneEd.map=this.value;_sceneEd.dark=this.value===\'draw:dungeon\';sceneEditMood()">' +
      (s.map === 'kept' ? opt('kept', sceneWhere(s)) : '') + opt('stay', 'The map that\'s out, more creatures arrive') + '<optgroup label="Ready-made places">' + ['rope-bridge'].concat(Object.keys(PLACES)).map(function(k) { return opt('place:' + k, placeLabel(k)); }).join('') + '</optgroup><optgroup label="Draw a new one">' +
      Object.keys(SCENE_DRAWS).map(function(k) { return opt('draw:' + k, SCENE_DRAWS[k]); }).join('') + '</optgroup>' + (savedMaps.length ? '<optgroup label="Maps you saved">' + savedMaps.map(function(sm) { return opt('saved:' + sm.id, sm.name); }).join('') + '</optgroup>' : '') + '</select><div id="sc-mood"></div></div>' +
    '<div class="field-group"><label for="sc-foe">Who is there</label><div id="sc-foes"></div><div class="fold-row"><input id="sc-foe" list="all-monsters-datalist" autocomplete="off" placeholder="3 goblins" style="flex:3 1 160px;" onkeydown="if(event.key===\'Enter\'){event.preventDefault();sceneEditFoe();}"><button type="button" class="btn btn-ghost" onclick="sceneEditFoe()">Add</button>' +
      (battlePresets.length ? '<select aria-label="A fight you saved" onchange="sceneEditPreset(this)"><option value="">A fight you saved</option>' + battlePresets.map(function(p, i) { return '<option value="' + i + '">' + esc(p.name) + '</option>'; }).join('') + '</select>' : '') + '</div></div>') +
    '<div class="field-group"><label for="sc-say">Read out when they arrive</label><textarea id="sc-say" rows="4" maxlength="3000">' + esc(s.say) + '</textarea></div>' +
    '<div class="field-group"><label for="sc-notes">Notes for you</label><textarea id="sc-notes" rows="3" maxlength="3000">' + esc(s.notes) + '</textarea></div>' +
    (handouts.length ? '<div class="field-group"><label for="sc-hand">Handout to have ready</label><select id="sc-hand"><option value="0">None</option>' + handouts.map(function(h) { return '<option value="' + h.id + '"' + (h.id === s.hand ? ' selected' : '') + '>' + esc(h.title) + '</option>'; }).join('') + '</select></div>' : '') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="sceneSave(' + id + ')">Save</button><button class="btn btn-danger" onclick="sceneDelete(' + id + ')">Delete</button><span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'scene-modal\')">Cancel</button></div>');
  if (!here) { sceneEditMood(); sceneEditFolk(); }
}
function sceneEditMood() {
  var e = _sceneEd, P = PLACES[scenePlace(e)], fogs = [[0, 'No fog'], [0.35, 'Light fog'], [0.6, 'Fog'], [0.85, 'Heavy fog']], fi = 0; fogs.forEach(function(f, i) { if (Math.abs(f[0] - e.fog) < Math.abs(fogs[fi][0] - e.fog)) fi = i; });
  var chips = function(key, list, now) { return '<div class="chips mt-2">' + list.map(function(o) { return '<button type="button" class="chip" aria-pressed="' + (o[0] === now) + '" onclick="_sceneEd.' + key + '=' + esc(JSON.stringify(o[0])) + ';sceneEditMood()">' + o[1] + '</button>'; }).join('') + '</div>'; };
  document.getElementById('sc-mood').innerHTML = e.map === 'stay' || e.kept ? '' : (P && P.under ? '' : chips('time', STAGE_TIMES, e.time) + chips('weather', STAGE_SKY, e.weather)) + chips('fog', fogs, fogs[fi][0]) +
    (P ? '' : '<label class="st-check mt-2"><input type="checkbox"' + (e.dark ? ' checked' : '') + ' onchange="_sceneEd.dark=this.checked"> Hidden until the heroes walk there</label>');
}
function sceneEditFolk() {
  var e = _sceneEd, there = e.kept ? sceneFolk({ kept: e.kept, foes: [] }) : [], rank = sceneRank(sceneFolk(e));
  document.getElementById('sc-foes').innerHTML = (e.kept ? '<p class="mt-2">Already there: ' + (there.length ? esc(sayFolk(there)) : 'nobody') + '.' + (e.map !== 'kept' ? ' <button type="button" class="btn btn-ghost btn-sm" onclick="sceneEditFresh()">Start it over</button>' : '') + '</p>' : '') +
    e.foes.map(function(f, i) { return '<div class="item-row"><span class="grow">' + esc(f.count > 1 ? f.count + ' ' + manyOf(f.name) : f.name) + (f.mask ? '<span class="dim">, looks like ' + esc(low(f.mask)) + '</span>' : '') + '</span>' + (f.count < 2 && !f.c ? '<button type="button" class="btn btn-ghost btn-sm" onclick="sceneEditMask(' + i + ')">Disguise</button>' : '') + '<button type="button" class="btn btn-ghost btn-sm" aria-label="One less" onclick="sceneEditCount(' + i + ',-1)">&minus;</button><button type="button" class="btn btn-ghost btn-sm" aria-label="One more"' + (f.c || f.mask ? ' disabled' : '') + ' onclick="sceneEditCount(' + i + ',1)">+</button></div>'; }).join('') +
    (e.foes.length ? '<label class="st-check mt-2"><input type="checkbox"' + (e.hide ? ' checked' : '') + ' onchange="_sceneEd.hide=this.checked"> The players don\'t see them until I say so</label>' : '') + '<p class="note" style="margin:6px 0;">' + (rank >= 0 ? cap(FIGHT_SAYS[rank][0]) + ' for your party. ' + FIGHT_SAYS[rank][1] : '') + '</p>';
}
function sceneEditMask(i) { var f = _sceneEd.foes[i]; askText('Who do the players see?', { value: f.mask || '', picks: MASKS, note: 'The ' + low(f.name) + ' stands there as somebody else until you show what it is. Leave it empty for no disguise.', ok: 'Put it on' }, function(v) { if (v.trim()) f.mask = v.trim(); else delete f.mask; sceneEditFolk(); }); }
function sceneEditCount(i, by) { var f = _sceneEd.foes[i]; f.count = Math.min(12, f.count + by); if (f.count < 1) _sceneEd.foes.splice(i, 1); sceneEditFolk(); }
function sceneEditFoe() {
  var i = document.getElementById('sc-foe'), v = i.value.trim(); if (!v) return fillIn(i, 'Which creature? Type it');
  var mask = readMask(v), k = mask ? { n: 1, name: mask[0] } : countedName(v), db = knownMonster(k.name), name = db ? db.name : k.name, had = _sceneEd.foes.find(function(f) { return f.name === name && !f.c && !f.mask && !mask; });
  if (had) had.count = Math.min(12, had.count + (k.n || 1)); else _sceneEd.foes.push(Object.assign({ name: name, count: k.n || 1 }, mask ? { mask: mask[1] } : {}));
  i.value = ''; sceneEditFolk(); i.focus();
}
function sceneEditPreset(sel) { var p = battlePresets[sel.value]; sel.value = ''; if (!p) return; p.combatants.forEach(function(c) { _sceneEd.foes.push({ name: baseCreatureName(c.name), count: 1, c: JSON.parse(JSON.stringify(c)) }); }); sceneEditFolk(); }
function sceneEditFresh() { var e = _sceneEd; e.kept = null; e.foes = (e.first || []).concat(e.foes); e.been = false; e.first = null; e.fresh = true; sceneEditFolk(); sceneEditMood(); }
function sceneSave(id) {
  var s = sceneById(id), e = _sceneEd, val = function(k) { var el = document.getElementById('sc-' + k); return el ? el.value.trim() : ''; }; if (!s) return shut('scene-modal');
  if (mapState.sceneId === id) { ['name', 'say', 'notes'].forEach(function(k) { s[k] = val(k); }); s.hand = +val('hand') || 0; if (s.name && s.stageId && stage.scenes[s.stageId]) stage.scenes[s.stageId].name = s.name; shut('scene-modal'); scenesSaved(); tvPush(); return; }
  if (val('foe')) sceneEditFoe();
  if (s.kept && e.map !== s.map) sceneEditFresh(); // somewhere else: how the old place was left means nothing there
  if (e.fresh) { if (s.kept && s.kept.pic && window.dropPicture) window.dropPicture('scene-' + id); if (s.stageId && s.stageId !== stage.liveId) delete stage.scenes[s.stageId]; delete s.kept; delete s.stageId; if (tonight.at === id) tonight.at = 0; }
  ['map', 'time', 'weather', 'fog', 'dark', 'foes', 'hide', 'been', 'first'].forEach(function(k) { s[k] = e[k]; });
  if (e.map !== 'place:' + (readScene(s.text).template || '')) s.step = 0;
  s.name = val('name'); s.say = val('say'); s.notes = val('notes'); s.hand = +val('hand') || 0;
  shut('scene-modal'); scenesSaved();
}

// ── The table, as it stands ──────────────────────────────────
// A place on the 3D table keeps its own map (stage.scenes); any other map is copied here, its picture in a document of its own
function tableCopy(id) {
  var spot = function(c) { return mapState.tokens[c.id] || {}; }, out = { map: null, pic: false, who: [], heroes: [] };
  combatants.forEach(function(c) {
    var p = spot(c); if (c.type === 'ally') { if (p.x !== undefined) out.heroes.push({ name: c.name, x: p.x, y: p.y }); return; }
    var k = JSON.parse(JSON.stringify(c)); delete k.turnUsed; out.who.push({ c: k, x: p.x, y: p.y });
  });
  if (onStage(mapState)) return out;
  var pic = mapState.bgImage || ''; out.map = JSON.parse(JSON.stringify(Object.assign({}, mapState, { tokens: {}, bgImage: pic.indexOf('data:') === 0 ? '' : pic }))); delete out.map.hiddenFromPlayers;
  out.map.props = (out.map.props || []).filter(function(p) { return p.kind !== 'aoe'; });
  if (pic.indexOf('data:') === 0) {
    out.pic = true; if (_scenePics[id] !== pic) { _scenePics[id] = pic; if (window.storePicture) window.storePicture('scene-' + id, pic).catch(function() { showToast('The picture of this map couldn\'t be kept. Sign in and try again.', 'warn', 9000); }); }
  }
  return out;
}
// The places left longest ago forget first; the ones kept by hand never do
function scenesFit() {
  var old = tonight.list.filter(function(s) { return s.kept && s.map !== 'kept' && s.id !== tonight.at; }).sort(function(a, b) { return (a.left || 0) - (b.left || 0); });
  while (JSON.stringify(tonight).length > SCENE_ROOM && old.length) { var s = old.shift(); if (s.kept.pic && window.dropPicture) window.dropPicture('scene-' + s.id); s.foes = (s.first || []).concat(s.foes); delete s.kept; delete s.stageId; s.been = false; }
  return JSON.stringify(tonight).length <= SCENE_ROOM;
}
function keepTable() {
  if (combatActive) { showToast('End the fight first', 'info'); return; }
  var foes = combatants.filter(function(c) { return c.type !== 'ally' && c.hp > 0; }), said = foes.length ? cap(sayFolk(sceneFolk({ kept: { who: foes.map(function(c) { return { c: c }; }) }, foes: [] }))) : '';
  askText('Keep this table for later', { note: 'The map and everyone on it but the heroes. Players see this name on the TV when you go there.', value: sceneSign() }, function(name) {
    var here = sceneById(mapState.sceneId), s = here || { id: uniqueId(), name: '', text: said || 'A map', map: 'kept', time: 'day', weather: '', fog: 0, step: 0, foes: [], hide: false, say: '', notes: '', hand: 0 };
    if (!here) { mapState.sceneId = s.id; if (onStage(mapState)) { s.stageId = stage.liveId; s.map = 'place:' + liveScene().template; } }
    s.name = name; s.kept = tableCopy(s.id); if (!here) { s.first = []; tonight.list.push(s); tonight.at = tonight.at && sceneById(tonight.at) ? tonight.at : 0; }
    if (!scenesFit()) { if (!here) sceneDrop(s); showToast('There\'s no room for another. Delete a scene you don\'t need any more.', 'warn', 9000); return; }
    scenesSaved(); showToast('Kept. It\'s under Story, Tonight.', 'success');
  });
}

// ── Going there ──────────────────────────────────────────────
// What Undo has to put back in the plan itself
function sceneMarks() { return { at: tonight.at, list: tonight.list.map(function(s) { return JSON.stringify({ id: s.id, kept: s.kept, foes: s.foes, first: s.first, been: s.been, stageId: s.stageId, left: s.left }); }) }; }
function sceneUnmark(m) {
  tonight.at = m.at; var had = m.list.map(function(t) { return JSON.parse(t); });
  tonight.list = tonight.list.filter(function(s) { return !s.stray || had.some(function(h) { return h.id === s.id; }); });
  had.forEach(function(h) { var s = sceneById(h.id); if (s) ['kept', 'foes', 'first', 'been', 'stageId', 'left'].forEach(function(k) { if (h[k] === undefined) delete s[k]; else s[k] = h[k]; }); });
  if (!sceneById(tonight.at)) tonight.at = 0; if (mapState.sceneId && !sceneById(mapState.sceneId)) delete mapState.sceneId; // deleted since
  renderTonight(); renderSceneBar();
}
// The table being left is kept as it is. One that was never planned gets a line of its own, so nothing is lost
function sceneStow(next) {
  var b = sceneById(mapState.sceneId);
  if (!b) {
    if (!combatants.some(function(c) { return c.type !== 'ally' && c.hp > 0; })) return;
    b = { id: uniqueId(), stray: true, name: '', text: 'What was on the table before', map: 'kept', time: 'day', weather: '', fog: 0, step: 0, foes: [], hide: false, say: '', notes: '', hand: 0, first: [] };
    if (onStage(mapState) && liveScene()) { b.stageId = stage.liveId; b.map = 'place:' + liveScene().template; b.text = liveScene().name; }
    mapState.sceneId = b.id; tonight.list.splice(tonight.list.indexOf(next), 0, b);
  }
  b.kept = tableCopy(b.id); b.been = true; b.left = Date.now(); if (!b.first) b.first = b.foes; b.foes = [];
}
async function sceneGo(id) {
  var s = sceneById(id); if (!s || _sceneBusy) return;
  var stay = s.map === 'stay', back = !stay && mapState.sceneId === id;
  if (!stay && !back && combatActive && combatants.some(function(c) { return c.type === 'enemy' && c.hp > 0 && !lurks(c); }) && !isSure('Leave this fight?\n\nWhoever is still standing stays behind. You can come back to them.', 'Leave it', function() { sceneGo(id); })) return;
  if (stay && s.been && !isSure('Bring them in again?\n\n' + cap(sayFolk(sceneFolk(s))) + ' came in once already.', 'Bring them in', function() { sceneGo(id); })) return;
  // The picture first: once the table starts to change it has to be all there
  var sm = s.map.indexOf('saved:') === 0 && !s.kept && savedMaps.find(function(x) { return 'saved:' + x.id === s.map; }), key = s.kept && s.kept.pic ? 'scene-' + id : sm && sm.bgImage === 'own' ? 'map-' + sm.id : '', pic = '';
  if (s.map.indexOf('saved:') === 0 && !s.kept && !sm) { showToast('That map was deleted. Pick another one.', 'warn'); sceneEdit(id); return; }
  if (key && !back) {
    pic = (s.kept ? _scenePics[id] : mapPics[sm.id]) || '';
    if (!pic) { _sceneBusy = true; try { pic = window.loadPicture ? await window.loadPicture(key) : ''; } catch (e) {} _sceneBusy = false; if (pic) { if (s.kept) _scenePics[id] = pic; else mapPics[sm.id] = pic; } else showToast('The picture of this map didn\'t load', 'warn'); }
  }
  snapshotBeforeAction(/^On the (way|road)/.test(s.name || '') ? 'the trouble on the road' : (stay ? 'bringing in ' : 'going to ') + sceneTitle(s), true);
  // A scene that says what time it is moves the clock there, unless it's that time already
  if (s.hour && !s.been && !stay && minutesUntil(s.hour) < 1380) untilHour(s.hour, { inside: true, hush: true });
  if (stay) sceneArrive(s);
  else if (!back) { sceneStow(s); if (combatActive) closeFight(); sceneSet(s, sm, pic); }
  tonight.at = id; s.been = true; sceneOpen = true; scenesFit(); if (!stay && !back) sceneFlag(s);
  finishRosterChange(); renderDirector(); stageRefresh(true); mapSyncControls();
  if (!stay && !back && s.name) logCombat(s.name, 'round');
  renderTonight(); switchTab('initiative'); playSide('order'); renderSceneBar();
  if (window.cloudSaveNow) window.cloudSaveNow();
}
// A scene named after a place on the world map is that place: going there moves the party's flag
function sceneNamed(name) { return tonight.list.find(function(s) { return s.map !== 'stay' && s.name && low(s.name) === low(name); }); }
function sceneFlag(s) {
  var p = s.name && (worldMap.pins || []).find(function(q) { return low(q.name) === low(s.name); }), step = undoStack[undoStack.length - 1]; if (!p || worldMap.at === p.id) return;
  if (step) step.flag = { at: worldMap.at || null, party: worldMap.party || null, pin: p.id, hidden: !!p.hidden };
  moveParty(p); setOff(p.name); // before the new place is there
}
function sceneFlagBack(f) { // only if it still stands where the scene put it
  var p = pinById(f.pin); if (!p || worldMap.at !== p.id) return;
  worldMap.at = f.at; worldMap.party = f.party; p.hidden = f.hidden; renderWorldMapTab();
}
function planAt(name) { switchTab('tonight'); var i = document.getElementById('tonight-new'); i.value = name + ': '; i.focus(); scenePeek(); }
// A ready-made scene knows where somebody stands: '10,11', or '15,road,0' counted from where the road runs there.
// Text, because the cloud refuses lists inside lists
function sceneSpot(p) {
  p = p.split(','); if (p[1] !== 'road') return { x: +p[0], y: +p[1] }; var ys = (mapState.roads || []).filter(function(k) { return +k.split(',')[0] === +p[0]; }).map(function(k) { return +k.split(',')[1]; });
  return { x: +p[0], y: (ys.length ? Math.min.apply(null, ys) : Math.floor(mapState.rows / 2)) + +p[2] };
}
function sceneArrive(s) {
  s.foes.forEach(function(f) {
    var db = knownMonster(f.name) || {}, mine = f.c || (db.hp ? {} : (combatants.concat.apply([], battlePresets.map(function(p) { return p.combatants; })).find(function(c) { return low(baseCreatureName(c.name)) === low(f.name); }) || {}));
    var person = npcs.find(function(n) { return n.name === f.name; });
    for (var i = 0; i < f.count; i++) { var c = addCreature(Object.assign(JSON.parse(JSON.stringify(mine)), { name: tableName(f.name), type: mine.type || 'enemy', init: kinInit(f.name, db.init), hidden: !!s.hide && !f.seen }), { batch: true }), spot = f.at && f.at[i] && sceneSpot(f.at[i]); if (spot && openSquare(spot.x, spot.y, c)) mapState.tokens[c.id] = spot; if (f.mask) { putMask(c, f.mask, false); if (f.calm && c.mask) c.mask.calm = true; } else if (person) maskPerson(c, person, c.type === 'enemy'); }
  });
}
function sceneSet(s, sm, pic) {
  var k = scenePlace(s), gone = combatants.filter(function(c) { return c.type !== 'ally'; }), was = s.stageId && stage.scenes[s.stageId];
  combatants = combatants.filter(function(c) { return c.type === 'ally'; }); currentTurn = -1; openRow = null; entrance = null; forgetAsking(gone);
  hereHeroes().forEach(function(p) { if (!combatants.some(function(c) { return c.type === 'ally' && c.name === p.name; })) addHero(p, 0); });
  if (k) {
    putMapAway();
    if (was) { stage.liveId = s.stageId; mapState = was.map ? JSON.parse(JSON.stringify(was.map)) : freshStageMap(k); }
    else { s.stageId = stageRecord({ template: k, name: s.name || (PLACES[k] ? PLACES[k].name : 'The Rope Bridge'), fog: s.fog, time: s.time, weather: s.weather, lurker: s.lurker, torches: s.torches !== false, step: s.step }, '').id; mapState = freshStageMap(k); }
    if (s.name) stage.scenes[s.stageId].name = s.name;
  } else {
    if (onStage(mapState)) putMapAway(); stage.prevMap = null; stage.liveId = '';
    var base = s.kept && s.kept.map || sm; mapState = Object.assign(defaultMapState(), base ? JSON.parse(JSON.stringify(base)) : { cols: 24, rows: 16, ground: 'grass', seed: Math.floor(Math.random() * 100000) });
    delete mapState.id; delete mapState.name; delete mapState.savedAt; if (pic) mapState.bgImage = pic; else if (mapState.bgImage === 'own') delete mapState.bgImage;
    if (!base) { if (s.map === 'draw:dungeon') { mapState.cols = 26; mapState.rows = 17; } var draw = { forest: mapGenForest, dungeon: mapGenDungeon, tavern: mapGenTavern, town: mapGenTown, road: mapGenRoad, field: mapGenField }[s.map.slice(5)]; if (draw) draw(); }
    if (was) stage.liveId = s.stageId; else if (s.time !== 'day' || s.weather || s.fog) s.stageId = stageRecord({ template: 'board', name: s.name, fog: s.fog, time: s.time, weather: s.weather, torches: true }, '').id;
  }
  mapState.hiddenFromPlayers = false; mapState.tokens = {}; mapState.sceneId = s.id;
  if (s.houses && !s.kept && !was) s.houses.forEach(function(b) { mapState.buildings = (mapState.buildings || []).concat(Object.assign({}, b)); mapState.props = mapState.props.filter(function(o) { return o.x < b.x - 1 || o.y < b.y - 1 || o.x > b.x + b.w || o.y > b.y + b.h + 1; }); });
  if (s.props && !s.kept && !was) s.props.forEach(function(p) { var at = sceneSpot(p.at); mapState.props = (mapState.props || []).filter(function(o) { return o.x !== at.x || o.y !== at.y; }).concat(Object.assign({ id: uniqueId(), x: at.x, y: at.y, icon: p.icon, size: 1 }, JSON.parse(JSON.stringify(p.more)))); });
  if (s.kept) {
    s.kept.who.forEach(function(w) { var c = JSON.parse(JSON.stringify(w.c)); combatants.push(c); if (w.x !== undefined) mapState.tokens[c.id] = { x: w.x, y: w.y }; });
    s.kept.heroes.forEach(function(h) { var c = combatants.find(function(x) { return x.type === 'ally' && x.name === h.name; }); if (c) mapState.tokens[c.id] = { x: h.x, y: h.y }; });
  } else if (!k && s.dark) startExploring();
  sceneArrive(s); if (!s.first) s.first = s.foes; s.foes = []; s.kept = s.kept || null;
  if (k) placeOnBanks(false); else if (mapState.autoReveal) { mapTokenList(false); carveFogAroundParty(); }
}

// A quest that comes with the scene: it's on the phones once they say yes
function sceneJob(id) {
  var s = sceneById(id), j = s && s.job; if (!j) return; delete s.job;
  quests.unshift({ id: uniqueId(), status: 'active', createdAt: new Date().toISOString(), title: j.title, giver: j.giver, notes: j.notes, notesHidden: false });
  renderQuests(); questsChanged(); scenesSaved(); showToast('"' + j.title + '" is on everybody\'s phone', 'success');
}

// ── On the Play screen: where we are, and what's next ────────
function renderSceneBar() {
  var box = document.getElementById('scene-bar'); if (!box) return;
  var s = sceneById(tonight.at), next = sceneNext(), h = s && s.hand && handById(s.hand), more = s && (s.say || s.notes || h || s.job), out = '';
  if (more) out += '<div class="scene-now"><button class="scene-top" aria-expanded="' + sceneOpen + '" onclick="sceneOpen=!sceneOpen;renderSceneBar()"><b class="grow">' + esc(sceneTitle(s)) + '</b><span>' + (sceneOpen ? 'Hide' : 'Show') + '</span></button>' +
    (sceneOpen ? (s.say ? '<p class="scene-read">' + esc(s.say) + '</p>' : '') + (s.notes ? '<p class="note scene-notes">' + esc(s.notes) + '</p>' : '') + (h ? '<button class="btn btn-ghost btn-sm" onclick="askHand(' + h.id + ')">' + (handGiven(h) ? 'They have ' : 'Hand out ') + esc(h.title) + '</button>' : '') + (s.job ? '<button class="btn btn-ghost btn-sm" onclick="sceneJob(' + s.id + ')">They take the job</button>' : '') : '') + '</div>';
  // In a fight only more creatures can come next; anywhere else has to wait
  if (next && (!combatActive || next.map === 'stay')) out += '<div class="scene-next"><span class="grow">Next: ' + esc(sceneTitle(next)) + '</span><button class="btn btn-ghost btn-sm" onclick="sceneGo(' + next.id + ')">' + (next.map === 'stay' ? 'Bring them in' : 'Go') + '</button></div>';
  strangersHere().slice(0, 3).forEach(function(n) { out += '<div class="scene-next"><span class="grow">Not met yet: ' + esc(firstName(n)) + '</span><button class="btn btn-ghost btn-sm" onclick="askMeet(' + n.id + ')">They meet</button><button class="btn btn-ghost btn-sm" onclick="_notYet[' + n.id + ']=1;renderSceneBar()">Not yet</button></div>'; });
  box.innerHTML = out; box.hidden = !out;
}
