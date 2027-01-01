// ============================================================
// PEOPLE YOU'VE MET — "who was that innkeeper again?"
// The DM presses "They meet Marta": Marta steps up on the TV, opens on every phone, and stays
// there under Party with room for what the players know. n.met = { name, as, look, at } is a copy
// the DM has checked, so a spy sent out as a cook stays a cook. n.known is what the players wrote.
// The face is the 3D figure's own (n.look, or worked out by folkLook), or a picture (n.own).
// ============================================================
var MET_ROOM = 60000; // letters of picture the phones' snapshot can spare: it goes out again with every move
var MET_FACES = 12;   // drawn faces kept and sent, newest first. Phones draw the older ones themselves
var folkBig = {};     // id -> an uploaded picture at full size (own cloud document, pic-folk-<id>)
var folkFaces = {};    // id -> { key, url }, drawn on this computer
var _faceQueue = [], _faceBusy = false, _whoTimer = null;

function personById(id) { return npcs.find(function(n) { return n.id === id; }); }
function firstName(n) { var w = String(n.name || '').split(' '); return /^(the|old|big|captain|lord|lady|sir|dame|widow|master|doctor|king|queen|brother|sister|father|mother|young|little|a|an)$/i.test(w[0]) ? n.name : w[0]; }

// ── What they look like ──────────────────────────────────────
// Race and job say most of it; what the DM wrote ("grey beard", "a red coat") counts for more
function folkLook(n) {
  if (n.look) return cleanAvatar(n.look);
  var a = guessAvatar({ name: n.name, race: n.race, cls: '' }), job = low(n.role), t = low(n.desc), h = 5, i;
  for (i = 0; i < n.name.length; i++) h = (h * 33 + n.name.charCodeAt(i)) >>> 0;
  var is = function(r) { return r.test(job); };
  a.shield = 'none'; if (a.hat !== 'halo') a.hat = 'none'; a.cape = 'no'; a.weapon = 'none';
  if (is(/guard|knight|soldier|captain|watch|mercen|paladin|fighter|bounty/)) { a.body = 'knight'; a.weapon = 'sword'; if (is(/guard|soldier|watch/)) a.hat = a.head === 'person' && a.horns === 'none' ? 'helmet' : 'none'; }
  else if (is(/mage|wizard|witch|sorc|warlock|alchem|enchant|druid/)) { a.body = 'mage'; a.weapon = 'staff'; if (is(/wizard|mage|witch/) && a.head === 'person' && a.horns === 'none') a.hat = 'wizard'; }
  else if (is(/priest|cleric|monk|nun|noble|lord|lady|baron|count|duke|king|queen|sage|scholar|scribe|librar|heal|doctor|herbal|judge|mayor|bard/)) { a.body = 'mage'; if (is(/king|queen|prince/)) a.hat = 'crown'; if (is(/noble|lord|lady|baron|count|duke|king|queen|prince/)) a.cape = 'yes'; }
  else if (is(/beggar|hunter|ranger|scout|track|bandit/)) { a.body = 'hooded'; if (is(/hunter|ranger|scout/)) a.weapon = 'crossbow'; }
  else if (is(/barbar|chief/)) { a.body = 'barbarian'; a.weapon = 'axe'; }
  else a.body = 'rogue'; // a spy or an assassin too: a face gives nothing away
  if (is(/innkeep|barkeep|bartend|barmaid|brew/)) a.weapon = 'mug';
  if (is(/child|orphan|urchin|\bkid\b|\bboy\b|\bgirl\b/)) { a.build = 'small'; a.beard = 'none'; }
  if (h % 5 === 0) a.hair = 'long';
  if (/\bbald|shav(ed|en) head/.test(t)) a.hair = 'shaved';
  if (/long hair|braid|wild hair|mane/.test(t)) a.hair = 'long';
  if (/beard/.test(t) && !/no beard|beardless/.test(t)) a.beard = /long|braided|big|huge|bushy|great/.test(t) ? 'long' : 'short';
  if (/\b(very |so |too )?old\b|elderly|ancient|wrinkl|gr[ea]y(ing)? (hair|beard|braid)|white (hair|beard|braid)|silver hair/.test(t) && !/old (boots|coat|scar|hat|friend|sword|armor|clothes)/.test(t)) a.hairColor = /gr[ea]y/.test(t) ? 'grey' : 'white';
  var hair = t.match(/\b(black|brown|chestnut|ginger|blonde?|red|blue|green|pink|purple)(-| )hair/); if (hair) a.hairColor = hair[1] === 'blond' ? 'blonde' : hair[1] === 'red' ? 'ginger' : hair[1];
  if (/\btall(er)?\b/.test(t)) a.build = 'tall'; else if (/\b(huge|giant|enormous|massive)\b (man|woman|person|figure|body|half|orc)/.test(t)) a.build = 'big'; else if (/\b(stout|fat|heavy|round belly|broad)\b/.test(t)) a.build = 'stout'; else if (/\b(thin|skinny|gaunt|slim|lanky)\b/.test(t)) a.build = 'slim';
  if (/\bhood(ed)?\b/.test(t)) a.body = 'hooded'; if (/\bcrown\b/.test(t)) a.hat = 'crown'; if (/\brobes?\b/.test(t)) a.body = 'mage'; if (/plate armor|full armor/.test(t)) a.body = 'knight';
  var c = t.match(/\b(red|orange|gold|green|teal|blue|purple|pink|brown|white|gr[ea]y|black)\b[a-z ]{0,12}\b(coat|cloak|robes?|dress|gown|shirt|tunic|apron|hood|clothes|cape|vest)\b/) || t.match(/\b(?:dressed|clad|all) in (red|green|blue|purple|brown|white|gr[ea]y|black)\b/); if (c) a.outfit = c[1].replace('gray', 'grey');
  return a;
}
function faceKey(n) { return JSON.stringify(folkLook(n)); }
function faceNow(n) { if (n.face) return n.face; var f = folkFaces[n.id]; return f && f.key === faceKey(n) ? f.url : ''; }
function faceHTML(n, px) { var u = faceNow(n); if (!u) lookForFaces(); return '<span class="folk-face" data-face="' + n.id + '" style="width:' + px + 'px;height:' + px + 'px;' + (u ? 'background-image:url(' + u + ')' : '') + '">' + (u ? '' : esc(String(n.name || '?').charAt(0).toUpperCase())) + '</span>'; }
// Only the faces on the screen are drawn, one after the other, so a page of a hundred people opens at once
var _faceEye = null, _faceLook = null;
function lookForFaces() {
  if (_faceLook) return; _faceLook = setTimeout(function() {
    _faceLook = null; if (!window.IntersectionObserver) return;
    if (!_faceEye) _faceEye = new IntersectionObserver(function(l) { l.forEach(function(e) { if (!e.isIntersecting) return; _faceEye.unobserve(e.target); var n = personById(+e.target.dataset.face); if (n) drawFace(n); }); });
    document.querySelectorAll('.folk-face[data-face]').forEach(function(e) { if (!e.style.backgroundImage) _faceEye.observe(e); });
  }, 0);
}
function drawFace(n) {
  return new Promise(function(done) {
    var had = faceNow(n); if (had) { done(had); return; }
    _faceQueue.push({ id: n.id, done: done }); if (!_faceBusy) nextFace();
  });
}
async function nextFace() {
  _faceBusy = true; var m = null;
  try { m = await import('./world3d/creator.js'); } catch (e) { console.warn('faces', e); }
  while (_faceQueue.length) {
    var j = _faceQueue.shift(); if (j.hero) { if (m) try { await heroFace(j.hero, m); } catch (e) { console.warn('face', e); _noFaces = true; } await new Promise(function(r) { setTimeout(r, 12); }); continue; }
    var n = personById(j.id), url = n ? faceNow(n) : '';
    if (n && !url && m) try { url = await m.headShot(folkLook(n), 112); folkFaces[n.id] = { key: faceKey(n), url: url }; showFace(n.id, url); } catch (e) { console.warn('face', e); m = null; }
    j.done(url || ''); await new Promise(function(r) { setTimeout(r, 12); }); // let the page breathe
  }
  if (m) m.headShotDone(); _faceBusy = false; if (_faceQueue.length) nextFace();
}
// Heroes without a picture get the head the TV shows, so the map and the phones have a face and not two letters.
// `pc.faceKey` says it was made here and from what: it's made again when they change, and left alone once a player has designed one
var _noFaces = false;
function heroLook(pc) { return pc.avatar ? cleanAvatar(pc.avatar) : guessAvatar(pc); }
function heroFaces() {
  if (_noFaces || typeof guessAvatar !== 'function') return;
  party.forEach(function(pc) {
    if (pc.portrait || pc.avatarFace && (!pc.faceKey || pc.faceKey === JSON.stringify(heroLook(pc))) || _faceQueue.some(function(j) { return j.hero === pc.id; })) return;
    _faceQueue.push({ hero: pc.id }); if (!_faceBusy) nextFace();
  });
}
async function heroFace(id, m) {
  var pc = party.find(function(p) { return p.id === id; }), key = pc && JSON.stringify(heroLook(pc)); if (!pc || pc.portrait || pc.avatarFace && (!pc.faceKey || pc.faceKey === key)) return;
  var url = await m.headShot(heroLook(pc), 112); pc = party.find(function(p) { return p.id === id; }); if (!pc || pc.portrait || !url) return;
  pc.avatarFace = url; pc.faceKey = key; savePartyStorage(); renderParty(); renderMap(); if (window.cloudSave) window.cloudSave();
}
function showFace(id, url) { document.querySelectorAll('[data-face="' + id + '"]').forEach(function(e) { e.style.backgroundImage = url ? 'url(' + url + ')' : ''; e.textContent = url ? '' : e.textContent; }); }
function lookChanged(n) {
  delete folkFaces[n.id]; if (!n.met || !n.own) delete n.face;
  drawFace(n).then(function(u) { if (n.met && u) n.face = u; showFace(n.id, u); renderNPCs(npcSearch()); if (window.cloudSave) window.cloudSave(); });
}
function npcSearch() { var e = document.getElementById('npc-search'); return e ? e.value.toLowerCase().trim() : ''; }
function designFolk(id) {
  var n = personById(id); if (!n) return;
  import('./world3d/creator.js').then(function(m) {
    return m.openCreator({ pc: { name: n.name, race: n.race, avatar: folkLook(n) }, onSave: function(av) { n.look = cleanAvatar(av); if (n.big === 'own' && window.dropPicture) window.dropPicture('folk-' + n.id); delete n.own; delete n.big; delete n.face; lookChanged(n); } });
  }).catch(function(e) { console.error(e); showToast('Couldn\'t open the 3D look editor. Check your connection.', 'warn'); });
}
function folkPicture(id, file) {
  shrinkPicture(file, 128, 6000, function(url) {
    var n = personById(id); if (!n || !cleanFace(url)) { showToast('That picture didn\'t work. Try another one.', 'warn'); return; }
    n.face = url; n.own = true; delete n.big; showFace(id, url); renderNPCs(npcSearch()); if (window.cloudSave) window.cloudSave();
    shrinkPicture(file, 640, 120000, async function(big) { // for the TV
      folkBig[id] = big; try { var link = window.uploadToStorage ? await window.uploadToStorage(big, 'people/' + id + '.jpg') : null; if (!link && window.storePicture) { await window.storePicture('folk-' + id, big); link = 'own'; } if (link) { n.big = link; if (window.cloudSave) window.cloudSave(); } } catch (e) { console.warn('picture', e); }
    });
  });
}

// ── Meeting them ─────────────────────────────────────────────
function seemsTo(n) { var r = n.race && !/^(unknown|human)$/i.test(n.race) ? n.race : '', j = n.role && !/^(npc|unknown)$/i.test(n.role) ? n.role : ''; return cap(low([r, j].filter(Boolean).join(' '))); }
function askMeet(id) {
  var n = personById(id); if (!n) return; var m = n.met || { name: n.name, as: seemsTo(n), look: n.desc || '' };
  popup('meet-modal', 480, 2650, '<div class="meet-top">' + faceHTML(n, 84) + '<div class="grow"><h3>' + (n.met ? 'What they know of ' : 'They meet ') + esc(firstName(n)) + '</h3><p class="note">Only what\'s on this page reaches the players.</p></div></div>' +
    '<div class="field-group"><label for="meet-name">The name they give</label><input id="meet-name" maxlength="60" autocomplete="off" value="' + esc(m.name) + '"></div>' +
    '<div class="field-group"><label for="meet-as">Who they seem to be</label><input id="meet-as" maxlength="60" autocomplete="off" value="' + esc(m.as) + '"></div>' +
    '<div class="field-group"><label for="meet-look">What the players see</label><textarea id="meet-look" rows="3" maxlength="600">' + esc(m.look) + '</textarea></div>' +
    '<div class="chips"><button class="btn btn-ghost btn-sm" onclick="designFolk(' + id + ')">Change their look</button><label class="btn btn-ghost btn-sm">Use a picture<input type="file" accept="image/*" hidden onchange="if(this.files[0])folkPicture(' + id + ',this.files[0]);this.value=\'\'"></label></div>' +
    '<div class="modal-btns"><button class="btn btn-gold" id="meet-go" onclick="meetNow(' + id + ')">' + (n.met ? 'Save' : 'They meet') + '</button>' + (n.met ? '<button class="btn btn-ghost" onclick="unmeet(' + id + ')">Take them off the phones</button>' : '') + '<span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'meet-modal\')">Cancel</button></div>');
}
async function meetNow(id) {
  var n = personById(id), v = function(k) { return document.getElementById('meet-' + k).value.trim(); }, name = v('name'); if (!n) return;
  if (!name) { fillIn(document.getElementById('meet-name'), 'What do the players call them?'); return; }
  var had = n.met, b = document.getElementById('meet-go'); n.met = { name: name, as: v('as'), look: v('look'), at: had ? had.at : Date.now() };
  if (name !== (had ? had.name : n.name)) combatants.forEach(function(c) { if (c.name === (had ? had.name : n.name) && !(c.type === 'ally' && isHero(c.name))) c.name = name; });
  b.disabled = true; var u = await drawFace(n); if (!n.met) return; if (u) n.face = u;
  npcs.filter(function(x) { return x.met && x.face && !x.own; }).sort(function(x, y) { return y.met.at - x.met.at; }).slice(MET_FACES).forEach(function(x) { delete x.face; });
  if (!had) n.met.beat = remember('met', { who: name, as: n.met.as }).id;
  else story.beats.forEach(function(x) { if (x.id === n.met.beat) { x.who = name; x.as = n.met.as; } });
  if (had) n.met.beat = had.beat;
  shut('meet-modal'); closeNPCDetailBtn(); metChanged();
  if (!had) { personOnTV(id); showToast(name + ' is on their phones now, under Party', 'success'); }
}
function unmeet(id) {
  var n = personById(id); if (!n || !n.met) return; story.beats = story.beats.filter(function(b) { return b.id !== n.met.beat; });
  delete n.met; if (!n.own) delete n.face; if (telling && telling.who === id) telling = null; shut('meet-modal'); closeNPCDetailBtn(); metChanged();
}
function metChanged() { renderNPCs(npcSearch()); renderCombatants(); renderMap(); renderSceneBar(); if (typeof renderStory === 'function') renderStory(); if (window.cloudSaveNow) window.cloudSaveNow(); }
// They step up in front of everybody for a moment, then the table is back
function personOnTV(id) {
  clearTimeout(_whoTimer); var n = personById(id); if (!n || !n.met || !tvConnected()) return;
  if (n.own && !folkBig[id] && n.big) { if (n.big !== 'own') folkBig[id] = n.big; else if (window.loadPicture) { window.loadPicture('folk-' + id).then(function(p) { folkBig[id] = p || n.face; personOnTV(id); }, function() { folkBig[id] = n.face; personOnTV(id); }); return; } }
  var mine = telling = { id: uniqueId(), who: id }; if (window.cloudSaveNow) window.cloudSaveNow();
  _whoTimer = setTimeout(function() { if (telling === mine) { telling = null; if (window.cloudSaveNow) window.cloudSaveNow(); } }, 11000);
}

// ── What goes out ────────────────────────────────────────────
function publicPeople(forTV) {
  var room = MET_ROOM, up = telling && telling.who;
  return npcs.filter(function(n) { return n.met; }).sort(function(a, b) { return b.met.at - a.met.at; }).map(function(n) {
    var pic = n.face || ''; if (pic.length > room) pic = ''; else room -= pic.length;
    var out = { id: n.id, name: n.met.name, as: n.met.as, look: n.met.look, at: n.met.at, note: n.known || '', pic: pic }; if (!n.own && (!pic || n.id === up)) out.avatar = folkLook(n); if (forTV && n.own && folkBig[n.id]) out.pic = folkBig[n.id]; return out;
  });
}
// Somebody of yours standing on the table: same face there as on the phones
function folkOf(c) { return c.type === 'ally' && isHero(c.name) ? null : npcs.find(function(n) { return n.name === c.name || n.met && n.met.name === c.name; }) || null; }
function tableName(name) { var n = npcs.find(function(x) { return x.name === name && x.met; }); return n ? n.met.name : name; } // the one they gave
// On the table or behind an open counter, and the players haven't been introduced
var _notYet = {}; // the DM said no; asked again next time the app opens
function strangersHere() {
  return combatants.filter(function(c) { return !c.hidden && c.hp > 0 && !lurks(c); }).map(folkOf)
    .concat(shops.filter(function(s) { return s.open && s.npcName; }).map(function(s) { return npcs.find(function(n) { return n.name === s.npcName; }); }))
    .filter(function(n, i, l) { return n && !n.met && !_notYet[n.id] && l.indexOf(n) === i; });
}
// What the players wrote. Two who write at once both keep their words
function processPersonNote(req) {
  var n = personById(req.id); if (!n || !n.met) return; var text = String(req.text || '').slice(0, 2000), now = n.known || '';
  n.known = now && now !== String(req.was || '') && text.indexOf(now) < 0 ? (now + '\n' + text).slice(0, 2000) : text;
  if (window.cloudSaveNow) window.cloudSaveNow();
}
// "Marta, a dwarf innkeeper"
function sayMet(b) { var a = String(b.as || ''); return b.who + (a ? ', ' + (/^(an?|the|my|your|our|his|her|their|somebody|someone) /i.test(a) || /^\S+'s /.test(a) ? '' : /^[aeiou]/i.test(a) ? 'an ' : 'a ') + a.charAt(0).toLowerCase() + a.slice(1) : ''); }
