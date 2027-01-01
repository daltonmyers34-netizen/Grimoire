// ============================================================
// INITIATIVE / COMBAT TRACKER
// ============================================================

// combatLog declared in app.js

// Alias: currentRound mirrors the global `round` variable
// (kept in sync so code referencing either name works)
Object.defineProperty(window, 'currentRound', {
  get: function() { return round; },
  set: function(v) { round = v; },
  configurable: true
});

// Sync state to cloud/localStorage after any combat change
// DM edits the shared group notes — same field the players see/edit.
var _partyNotesTimer = null;
function saveGroupNotesDM(text) {
  if (typeof partyNotes !== 'undefined') partyNotes = String(text || '');
  if (_partyNotesTimer) clearTimeout(_partyNotesTimer);
  _partyNotesTimer = setTimeout(function() { if (window.cloudSave) window.cloudSave(); }, 600);
}

function syncCombatState() {
  // Catch-all: make sure every enemy carries a creature type (manual adds, AI-gen,
  // legacy saves) so slayer weapons and type effects always have something to key on.
  if (typeof inferCreatureType === 'function') {
    combatants.forEach(function(c) {
      if (c.type === 'enemy' && c.creatureType === undefined) c.creatureType = inferCreatureType(c.name);
    });
  }
  if (window.cloudSave) window.cloudSave();
}

function addCombatant() {
  var val = function(id) { return document.getElementById(id).value.trim(); }, mask = readMask(val('new-name')), counted = mask ? { n: 1, name: mask[0] } : countedName(val('new-name')), name = counted.name;
  if (!name) { fillIn(document.getElementById('new-name'), 'Who joins? Type a name'); return; }
  var db = knownMonster(name) || (val('new-type') === 'enemy' && statsFor(name)), hp = parseInt(val('new-hp')) || (db && db.hp) || 10, ac = parseInt(val('new-ac')) || (db && db.ac) || 10;
  var n = counted.n || Math.min(12, Math.max(1, parseInt(val('new-count')) || 1)), init = parseInt(val('new-init')) || (db ? val('new-type') === 'enemy' ? kinInit(name, db.init) : Math.max(1, 1 + Math.floor(Math.random() * 20) + (db.init || 0)) : 0);
  snapshotBeforeAction('adding ' + (n > 1 ? n + ' ' : '') + name);
  for (var i = 0; i < n; i++) addCreature({ name: name, init: init, hp: hp, maxHp: hp, ac: ac, type: val('new-type') }, { batch: true });
  if (mask) putMask(combatants.filter(function(c) { return !c.mask && baseCreatureName(c.name) === name; }).pop(), mask[1], false);
  finishRosterChange();
  ['new-name', 'new-init', 'new-hp', 'new-ac'].forEach(function(id) { document.getElementById(id).value = ''; });
  document.getElementById('new-count').value = 1; document.getElementById('new-name').focus();
  showToast(mask ? name + ' added. The players see ' + asSeen(mask[1], true) : (n > 1 ? n + ' ' + manyOf(name) : name) + ' added', 'success');
}

// After the roster changes, place any new token and redraw + sync the map so
// enemies appear/disappear live without regenerating the map.
function refreshMapRoster() {
  if (typeof ensureTokensPlaced === 'function') try { ensureTokensPlaced(); } catch (e) {}
  if (typeof renderMap === 'function') try { renderMap(); } catch (e) {}
  if (typeof syncMapState === 'function') syncMapState();
}

// Add a combatant from a monster database entry
function addCombatantFromDB(m) {
  addCreature({
    name: m.name,
    init: kinInit(m.name, m.initiative_bonus || m.init),
    hp: parseInt(m.hp) || 10, maxHp: parseInt(m.hp) || 10, ac: parseInt(m.ac) || 10,
    type: m.type || 'enemy', cr: m.cr, creatureType: m.creatureType, actions: m.actions
  });
  showToast(m.name + ' added', 'success');
}

// Inspiration is a POINT COUNT — the ★ button grants one; the badge / player spends one.
function toggleCombatantInspiration(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  c.inspiration = (parseInt(c.inspiration) || 0) + 1;
  var pc = party.find(function(p) { return p.name === c.name && c.type === 'ally'; });
  if (pc) { pc.inspiration = c.inspiration; savePartyStorage(); }
  renderCombatants();
  syncCombatState();
  if (typeof logCombat === 'function') logCombat(c.name + ' gained Inspiration', 'heal');
  showToast(c.name + ' has Inspiration' + (c.inspiration > 1 ? ' (' + c.inspiration + ')' : ''), 'success');
}

function spendCombatantInspiration(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  var n = parseInt(c.inspiration) || 0;
  if (n <= 0) return;
  c.inspiration = n - 1;
  var pc = party.find(function(p) { return p.name === c.name && c.type === 'ally'; });
  if (pc) { pc.inspiration = c.inspiration; savePartyStorage(); }
  renderCombatants();
  syncCombatState();
  if (typeof logCombat === 'function') logCombat(c.name + ' spent Inspiration to roll with advantage', 'info');
  showToast(c.name + ' spent Inspiration', 'info');
}

// They stop on purpose. Costs nothing, at any time
function letGoOf(c) {
  if (!c || !c.concentrating) return; var spell = c.concentrating;
  snapshotBeforeAction(c.name + ' letting go of ' + spell); c.concentrating = null; dropLinkedConditions(c.name, spell); logCombat(c.name + ' let go of ' + spell, 'info');
  renderCombatants(); syncCombatState(); if (window.cloudSaveNow) window.cloudSaveNow();
}
// What a spell or power on somebody does, from the chip in their row
function showEffect(id, bid) {
  var c = combatants.find(function(x) { return x.id === id; }), b = c && (c.buffs || []).find(function(x) { return String(x.id) === String(bid); }); if (!b) return;
  popup('effect-modal', 420, 1000, '<h2>' + esc(b.name) + '</h2><p class="note">On ' + esc(c.name) + '</p>' + effectSays(b, true).map(function(x) { return '<p>' + esc(x) + '.</p>'; }).join('') + '<p class="note">' + esc(effectLasts(b, c.name, true)) + '</p>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="takeEffectOff(' + id + ',\'' + esc(b.id) + '\')">Take it off</button><button class="btn btn-gold" onclick="shut(\'effect-modal\')">Close</button></div>');
}
function takeEffectOff(id, bid) {
  var c = combatants.find(function(x) { return x.id === id; }), b = c && (c.buffs || []).find(function(x) { return String(x.id) === String(bid); }); shut('effect-modal'); if (!b) return;
  snapshotBeforeAction('taking ' + b.name + ' off ' + c.name); endEffect(c, b); renderCombatants(); syncCombatState();
}
function setCombatantConc(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  if (c.concentrating) { letGoOf(c); showToast(c.name + ' stopped concentrating', 'info'); return; }
  var pc = party.find(function(p) { return p.name === c.name; }), s = pc ? null : statsFor(c), names = pc ? (pc.spells || []).map(function(x) { return x.name; }) : s && s.cast ? [].concat(s.cast.spells || []).map(function(x) { return x.name || x; }) : [];
  askText('What is ' + c.name + ' concentrating on?', { ok: 'Set it', picks: names.filter(function(n) { var x = findSpell(n); return x && x.concentration; }) }, function(spell) {
    c.concentrating = spell || 'a spell';
    renderCombatants();
    syncCombatState();
    showToast(c.name + ' is concentrating on ' + c.concentrating, 'success');
  });
}

// Check concentration on damage
function checkConcentration(c, damage) {
  if (!c.concentrating || damage <= 0) return; if (c.hp > 0 && neverLetsGo(c)) return;
  if (c.hp <= 0) { holdSpell(c, c.concentrating, false, 'dropped', 'nothing'); return; }
  var song = fx(c, 'song') && heroOf(c) ? Math.max(1, plus0(heroOf(c), 'int')) : 0, dc = Math.max(10, Math.floor(damage / 2)) - song;
  var bonus = typeof saveBonusFor === 'function' ? saveBonusFor(c, 'con') : 0;
  var spell = c.concentrating;
  // A hero's own player rolls this, on their phone
  if (heroOf(c)) { promptSave(c, 'con', dc, { kind: 'focus', tag: spell, source: 'Keep ' + spell + ' going', prompt: 'You got hurt. Can you keep ' + spell + ' going? Roll a d20.' + (song ? ' Your song makes it ' + song + ' easier.' : '') }); return; }
  requestRolls('Does ' + c.name + ' keep ' + spell + ' going?', [{ id: 'r', label: c.name + ', Constitution save', sub: 'DC ' + dc + ', ' + signed(bonus), adv: 0 }],
    function(results) { var total = (results.r || 10) + bonus; holdSpell(c, spell, total >= dc, total, dc); });
}
function holdSpell(c, spell, kept, total, dc) {
    if (c.concentrating !== spell) return; // already gone
    if (kept) {
      logCombat(c.name + ' kept concentrating on ' + spell, 'info', total + ' against DC ' + dc);
      showToast(c.name + ' kept concentrating on ' + spell, 'info');
    } else {
      c.concentrating = null;
      if (typeof dropLinkedConditions === 'function') dropLinkedConditions(c.name, spell);
      logCombat(c.name + ' lost concentration on ' + spell, 'damage', c.hp > 0 ? total + ' against DC ' + dc : '');
      showToast(c.name + ' lost ' + spell, 'danger');
      renderCombatants();
      syncCombatState();
    }
    renderCombatLog();
}

// Refill item charges on rest: a short rest refills only 'short'-recharge items;
// a long rest refills everything (short, long, and dawn items).
function restoreItemCharges(restType) {
  party.forEach(function(pc) {
    (pc.inventory || []).forEach(function(it) {
      if (!it.charges || typeof it.charges.max !== 'number') return;
      var per = it.charges.per === undefined ? 'long' : it.charges.per; // '' is never
      if (per && (restType === 'long' || per === 'short')) it.charges.left = it.charges.max;
    });
  });
}

function longRest() {
  if (!isSure((combatActive ? 'A fight is still going. ' : '') + 'Take a long rest? Everyone gets their HP, spell slots and powers back.', 'Take the rest', function() { longRest(); })) return;
  snapshotBeforeAction('the long rest'); restUp(); passTime(toMorning(), { inside: true, hush: true, why: 'The party took a long rest' }); remember('rest', { text: 'You took a long rest' });
  showToast('Long rest taken. HP, spell slots and powers are back. It\'s ' + clockSays(), 'success');
}
function restUp() {
  tossAndTurn();
  aliveHeroes().forEach(function(pc) {
    if (sleepsBadly(pc)) return;
    pc.exhaustion = Math.max(0, (pc.exhaustion || 0) - 1); // one level per long rest (5e)
    pc.lastRest = 'long';
    pc.currentHp = pc.maxhp;
    if (pc.spellSlots) pc.spellSlots.forEach(function(sl) { sl.used = 0; });
  }); restPets();
  sleepItOff(); getToKnow();
  combatants.forEach(function(c) {
    if (c.type !== 'ally') return;
    if (c.isDead || heroOf(c) && sleepsBadly(heroOf(c))) return;
    c.exhaustion = Math.max(0, (c.exhaustion || 0) - 1);
    c.tempHp = 0; (c.buffs || []).slice().forEach(function(b) { if (!(b.effects || {}).check) endEffect(c, b); }); c.buffs = lessPale(c.buffs);
    healCreature(c, c.maxHp);
  });
  restPowers('long'); restoreItemCharges('long'); calmMonks();
  savePartyStorage();
  renderParty();
  renderCombatants();
  renderCombatLog();
  syncCombatState();
}

// Edit initiative inline (second/correct definition — uses init-disp-{id})
function editInit(id) {
  var c = combatants.find(function(x) { return x.id === id; }), el = document.getElementById('init-disp-' + id);
  if (!c || !el) return;
  var inp = document.createElement('input'), done = false;
  inp.type = 'number'; inp.value = c.init || ''; inp.setAttribute('aria-label', 'Initiative for ' + c.name);
  inp.style.cssText = 'width:42px;padding:2px;text-align:center;font-weight:700;';
  inp.onclick = function(e) { e.stopPropagation(); };
  el.replaceWith(inp); inp.focus(); inp.select();
  function finish(keep) {
    if (done) return; done = true;
    var v = parseInt(inp.value);
    if (keep && !isNaN(v) && v !== c.init) { c.init = v; sortInitiative(); syncCombatState(); }
    renderCombatants();
  }
  inp.addEventListener('blur', function() { finish(true); });
  inp.addEventListener('keydown', function(e) { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
}

// Edit HP inline
function editHP(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  var el = document.getElementById('hp-num-' + id);
  if (!el) return;
  var old = c.hp;
  var inp = document.createElement('input');
  inp.type = 'number'; inp.value = old;
  inp.style.cssText = 'width:50px;font-size:15px;font-weight:bold;color:var(--text-primary);background:rgba(0,0,0,0.8);border:1px solid var(--gold);border-radius:3px;text-align:center;padding:2px;';
  el.innerHTML = '';
  el.appendChild(inp);
  inp.focus(); inp.select();
  function commit() {
    var v = parseInt(inp.value);
    c.hp = isNaN(v) ? old : Math.max(0, Math.min(c.maxHp, v));
    renderCombatants();
    syncCombatState();
  }
  inp.addEventListener('blur', commit);
  inp.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') inp.blur();
    if (e.key === 'Escape') { c.hp = old; renderCombatants(); }
  });
}

function commitInit(id, val) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  var n = parseInt(val);
  if (!isNaN(n)) c.init = n;
  sortInitiative();
  renderCombatants();
  syncCombatState();
}


function startCombat() {
  if (combatants.length === 0) { playSide('add'); showToast('Add the party and some enemies first', 'info'); return; }
  if (combatActive && !isSure('Start again from round 1? The fight is on round ' + round + ' now.', 'Start again', function() { startCombat(); })) return;
  snapshotBeforeAction('starting the fight');
  if (!combatActive) combatants = combatants.filter(function(c) { // the last fight's bodies
    if (c.type !== 'enemy' || c.hp > 0) return true;
    delete mapState.tokens[c.id]; return false;
  });
  openRow = null; telling = null; if (sideShown === 'add' && document.body.dataset.area === 'play' && document.body.dataset.tab !== 'stage') playSide('order');
  combatActive = true; freshFight();
  round = 1;
  currentTurn = 0;
  // Skip past anyone surprised (or otherwise unable to take a turn) at the top
  var guard = 0;
  while (guard++ < combatants.length && skipInTurnOrder(combatants[currentTurn])) { currentTurn++; if (currentTurn >= combatants.length) { currentTurn = 0; round++; } }
  if (typeof resetBossState === 'function') resetBossState();
  if (typeof startTurnFor === 'function') startTurnFor(combatants[currentTurn]);
  var boss = combatants.filter(function(c) { return isBoss(c) && !c.hidden && !lurks(c) && c.hp > 0; }).sort(function(a, b) { return b.maxHp - a.maxHp; })[0];
  entrance = boss ? { id: boss.id, n: uniqueId() } : null;
  updateRoundDisplay();
  renderCombatants();
  syncCombatState();
  if (typeof checkLairActions === 'function') checkLairActions(); // initiative 20, round 1
}

// Exploring: whoever sits in a room nobody has looked into yet takes no turns. They join the moment they're seen
// (`awake`), and stay in the fight when they slip back into the dark
function lurks(c) { return !c.awake && inTheDark(c); }
function inTheDark(c) { return !!mapState.autoReveal && c.type === 'enemy' && !c.hidden && fogHides(mapState, c.id); }
function wakeSeen() { if (combatActive && mapState.autoReveal) combatants.forEach(function(c) { if (c.type === 'enemy' && !c.awake && !c.hidden && !inTheDark(c)) c.awake = true; }); }
function skipInTurnOrder(c) {
  if (!c) return false;
  if (c.hidden || lurks(c)) return true;
  if (hasCond(c, 'Away') && !ethereal(c) && !((c.condMeta || {}).Away || {}).saveAbility && !((c.condMeta || {}).Away || {}).back) return true; // banished
  if (c.type === 'neutral') { if ((c.conditions || []).length && c.hp > 0) endTurnProcessing(c); return true; } // on nobody's side: the innkeeper doesn't take turns (Whose side changes that)
  if (runBy(c)) return true; // a summon or pet acts on its owner's turn
  // Surprised creatures lose their whole first turn (round 1 only)
  if (round === 1 && c.surprised) {
    c.surprised = false;
    logCombat(c.name + ' is surprised and misses their first turn', 'info');
    return true;
  }
  if (c.hp > 0) return false;
  // At 0 HP: dying ALLIES still take turns (death saves!) — dead/stable don't
  if (c.type === 'ally' && !c.isDead && (c.conditions || []).indexOf('Stable') < 0) return false;
  return true;
}

function nextTurn() {
  if (!combatActive || combatants.length === 0) return;
  var alive = combatants.filter(function(c) { return c.hp > 0 && !c.hidden; });
  if (alive.length === 0) return;

  openRow = null;
  snapshotBeforeAction('ending ' + ((combatants[currentTurn] || {}).name || 'the') + (combatants[currentTurn] ? "'s" : '') + ' turn');
  // Outgoing combatant: repeat condition saves, tick durations (all auto)
  if (typeof endTurnProcessing === 'function' && combatants[currentTurn]) {
    endTurnProcessing(combatants[currentTurn]); combatants.filter(function(x) { return x.hp > 0 && runBy(x) === combatants[currentTurn]; }).forEach(endTurnProcessing);
  }
  if (typeof clearPendingReaction === 'function') clearPendingReaction(); // reaction window closes

  var safety = 0;
  var maxIter = combatants.length;

  var prevRound = round, ended = combatants[currentTurn];
  var same = goesAgain(ended); // Time Stop
  if (!same) currentTurn++;
  if (currentTurn >= combatants.length) { currentTurn = 0; round++; }
  while (!same && skipInTurnOrder(combatants[currentTurn])) {
    currentTurn++;
    if (currentTurn >= combatants.length) { currentTurn = 0; round++; }
    safety++;
    if (safety > maxIter) break; // prevent infinite loop
  }
  var roundAdvanced = round > prevRound;
  if (typeof startTurnFor === 'function') startTurnFor(combatants[currentTurn]);
  legMoment = ended ? { id: ended.id, turn: round + ':' + combatants[currentTurn].id } : null;
  updateRoundDisplay();
  renderCombatants();
  syncCombatState();

  // New round → the lair stirs on initiative 20
  if (roundAdvanced && typeof checkLairActions === 'function') checkLairActions();

  showDeathBar(); // a dying hero rolls on their own phone, the DM can do it for them

  if (turnTimerActive) startTurnTimer();
}

// Go to the previous turn
function prevTurn() {
  if (!combatActive || combatants.length === 0) return;
  var alive = combatants.filter(function(c) { return c.hp > 0 && !c.hidden; });
  if (alive.length === 0) return;

  openRow = null;
  snapshotBeforeAction('going back a turn');
  var safety = 0;
  var maxIter = combatants.length;

  currentTurn--;
  if (currentTurn < 0) {
    currentTurn = combatants.length - 1;
    if (round > 1) round--;
  }
  while (combatants[currentTurn] && (combatants[currentTurn].hp <= 0 || combatants[currentTurn].hidden || lurks(combatants[currentTurn]))) {
    currentTurn--;
    if (currentTurn < 0) {
      currentTurn = combatants.length - 1;
      if (round > 1) round--;
    }
    safety++;
    if (safety > maxIter) break;
  }
  updateRoundDisplay();
  renderCombatants();
  syncCombatState();

  if (turnTimerActive) startTurnTimer();
}

// End combat and stop the timer
function endCombat() {
  if (!combatActive) return;
  snapshotBeforeAction('ending the fight'); closeFight();
  renderCombatants();
  syncCombatState();
  // Loot or XP still waiting? Put it in front of the DM.
  if (lootWaiting()) { if (document.body.dataset.area === 'play') playSide('loot'); showToast('The fight is over. There\'s ' + (noXP ? 'loot' : 'loot or XP') + ' to hand out.', 'info'); }
  else showToast('The fight is over', 'info');
}
function closeFight() {
  combatActive = false; currentTurn = -1; round = 0; openRow = null; entrance = null; hurtLine = []; shut('hurt-modal'); endShortZones();
  combatants.forEach(function(c) { delete c.ongoing; delete c.awake; (c.buffs || []).slice().forEach(function(b) { if (b.rounds <= 100) endEffect(c, b); }); }); // short effects end with the fight
  combatants.forEach(function(c) { if (c.type === 'ally' && c.pcId) c.init = 0; }); // the next fight is a new roll
  stopTurnTimer();
}

function resetCombat() {
  if (!combatants.length || !isSure('Clear everyone out of the turn order?\n\nHeroes keep the HP they have now, and Undo brings the fight back.', 'Clear them out', function() { resetCombat(); })) return;
  snapshotBeforeAction('clearing everyone out');
  rememberHeroHp();
  var gone = combatants; combatants = []; currentTurn = -1; round = 0; combatActive = false; openRow = null; forgetAsking(gone);
  stopTurnTimer();
  renderCombatants();
  renderMap();
  syncCombatState();
}

// The line above the map: whose turn, who's next, and the one button to press.
function updateRoundDisplay() {
  var el = document.getElementById('fight-now'); if (!el) return;
  var cur = combatActive ? combatants[currentTurn] : null, go = document.getElementById('fight-go');
  var name = function(c) { return '<b class="' + (c.type === 'enemy' ? 'foe' : c.type === 'ally' ? 'ally' : '') + '">' + esc(c.name) + '</b>'; };
  var foes = combatants.filter(function(c) { return c.type === 'enemy' && !lurks(c); }), beaten = (foes.length > 0 || mistLeft && !!cur) && foes.every(function(c) { return c.hp <= 0; }), won = !!cur && beaten;
  if (cur) {
    var next = null;
    for (var i = 1; i < combatants.length && !next; i++) { var n = combatants[(currentTurn + i) % combatants.length]; if (!n.hidden && !lurks(n) && (n.hp > 0 || (n.type === 'ally' && !n.isDead && n.conditions.indexOf('Stable') < 0))) next = n; }
    el.innerHTML = 'Round ' + round + name(cur) + (won ? 'Every enemy is down.' : partyDown() ? '<button class="btn btn-ghost btn-sm" onclick="askWipe()">Nobody is left standing. What now?</button>' : next ? 'then ' + esc(next.name) : '');
  } else el.textContent = combatants.length ? (beaten ? 'The fight is over' : 'No fight running') : '';
  go.textContent = won ? 'End the fight' : combatActive ? 'Next turn' : 'Start the fight';
  go.hidden = !combatants.length || (!cur && beaten); // nobody left to fight
  document.getElementById('fight-back').hidden = !combatActive;
  document.getElementById('fight-end').hidden = !combatActive; renderClock();
}
function fightGo() {
  if (!combatActive && party.length && !combatants.some(function(c) { return c.type === 'enemy' && c.hp > 0 && !lurks(c); }) &&
    !isSure((combatants.some(lurks) ? 'Start a fight with nobody in sight? The enemies here are still in the dark. The fight can start when the party finds them.' : 'Start a fight with no enemies? You can put some in on the Add page first.'), 'Start anyway', fightGo)) return;
  if (!combatActive) return combatants.length && party.length && !combatants.some(function(c) { return c.type === 'ally' && c.init; }) || combatants.some(function(c) { return c.pcId && c.hp > 0 && !c.init; }) ? addPartyToInitiative(true) : startCombat();
  var foes = combatants.filter(function(c) { return c.type === 'enemy' && !lurks(c); });
  if (foes.length && foes.every(function(c) { return c.hp <= 0; })) return endCombat();
  nextTurn();
}

var openRow = null;      // which creature is unfolded: null = whoever's turn it is, 0 = nobody
var statRow = null;      // whose attacks and traits are showing
function rowOpen(id) {
  var shown = openRow === null ? (combatActive && combatants[currentTurn] ? combatants[currentTurn].id : 0) : openRow;
  openRow = shown === id ? 0 : id; renderCombatants();
}
// "Action used, bonus action left, 15 ft left"
function turnLeft(c) {
  var can = combatantCanAct(c); if (!can.ok) return cap(low(can.reason)) + ', so no turn. Press Next turn';
  var u = c.turnUsed || {}, max = maxActionsFor(c), left = Math.max(0, max - (u.actions || 0));
  var ft = Math.max(0, combatantSpeedFt(c, heroBaseSpeed(c)) * dashFactor(c) - (u.movedFt || 0));
  var has = [left > 1 ? left + ' actions' : left ? 'action' : '', u.bonus ? '' : 'bonus action', ft >= 5 ? Math.floor(ft / 5) * 5 + ' ft of movement' : ''].filter(Boolean);
  return (has.length ? cap(sayNames(has)) + ' left' : 'Nothing left this turn') + (c.reactionUsed ? '. Reaction used' : '');
}
function rowHTML(c, i) {
  var turn = combatActive && i === currentTurn, down = c.hp <= 0, sh = shapeOf(c), now = sh || c, open = openRow === null ? turn : openRow === c.id;
  var pct = Math.max(0, Math.min(100, now.hp / now.maxHp * 100)), id = c.id, hero = c.type === 'ally' && party.find(function(p) { return p.name === c.name; });
  var insp = parseInt(c.inspiration) || 0, ex = exhaustionLevel(c), dying = down && c.type === 'ally' && !c.isDead && c.conditions.indexOf('Stable') < 0;
  var tags = c.conditions.map(function(cond) {
    var rd = c.condMeta && c.condMeta[cond] && c.condMeta[cond].rounds, info = CONDITION_INFO[cond] || COND_SAYS[cond] || '';
    return '<button class="cond-badge tell" title="' + esc(info) + '" onclick="event.stopPropagation();showCondition(' + id + ',\'' + esc(cond) + '\')">' + esc(cond === 'Bardic Die' ? 'Bard\'s die' : cond === 'Clung to' && clingersOn(c)[0] ? clingersOn(c)[0].name + ' hanging on' : cond) + (typeof rd === 'number' ? ', ' + rd + (rd === 1 ? ' round' : ' rounds') : '') + '</button>';
  }), held = c.concentrating && (c.buffs || []).find(function(b) { return b.name.indexOf(c.concentrating) === 0; }); // one chip says both
  tags = tags.concat((c.buffs || []).filter(function(b) { return b !== held; }).map(function(b) { return '<button class="cond-badge tell' + (badEffect(b) ? '' : ' good') + '" title="' + esc(effectSays(b, true).join('. ')) + '" onclick="event.stopPropagation();showEffect(' + id + ',\'' + esc(b.id) + '\')">' + esc(b.name) + (b.rounds > 60 ? '' : ', ' + b.rounds + (b.rounds === 1 ? ' round' : ' rounds')) + '</button>'; }));
  if (c.mask) tags.push('<span class="cond-badge gold">Really ' + esc(anA(trueName(c))) + '</span>');
  if (sh) tags.push('<span class="cond-badge good">' + esc(sh.name) + ', ' + c.hp + ' of ' + c.maxHp + ' HP underneath</span>');
  if (c.concentrating) tags.push('<span class="cond-badge magic">' + esc(held ? held.name + ', concentrating' : 'Concentrating on ' + c.concentrating) + '</span>');
  if (insp) tags.push('<button class="cond-badge gold" title="Click to spend one" onclick="event.stopPropagation();spendCombatantInspiration(' + id + ')">Inspiration' + (insp > 1 ? ' (' + insp + ')' : '') + '</button>');
  if (ex) tags.push('<span class="cond-badge" title="' + esc(EXHAUSTION_TEXT[ex] || '') + '">Exhaustion ' + ex + '</span>');
  if (c.surprised) tags.push('<span class="cond-badge gold">Surprised</span>');
  if (combatActive && !turn && !down && c.legendary && c.type !== 'ally') tags.push('<button class="cond-badge gold" title="Use one at the end of someone else\'s turn" onclick="event.stopPropagation();dmOpenActMenu(' + id + ')">Legendary: ' + Math.max(0, c.legendary.max - (c.legendary.used || 0)) + ' left</button>');
  if (c.readied) tags.push('<button class="cond-badge gold ready" title="Press it when it happens" onclick="event.stopPropagation();clearReadied(' + c.id + ')">Ready to ' + esc(readyTo(c.readied)) + (c.readied.trigger ? ', when ' + esc(low(c.readied.trigger)) : '') + ' <b>Now</b></button>');
  if (down && (c.type !== 'ally' || c.isDead)) tags = []; // nobody needs to know that a dead goblin is frightened
  var pips = function(kind, n) { return [0, 1, 2].map(function(k) { return '<button class="death-pip ' + kind + (k < n ? ' filled' : '') + '" aria-label="' + (kind === 'success' ? 'Saved ' : 'Failed ') + (k + 1) + '" onclick="toggleDeathSave(' + id + ',\'' + kind + '\',' + k + ')"></button>'; }).join(' '); };
  var hp = down ? (c.isDead ? 'Dead' : c.type === 'ally' ? (dying ? 'Dying' : 'Stable') : 'Down') : now.hp + '<span class="max"> / ' + now.maxHp + '</span>' + (c.tempHp > 0 ? ' <span class="temp" title="Temporary HP">+' + c.tempHp + '</span>' : '');
  var html = '<li class="combatant' + (turn ? ' active-turn' : '') + (down ? ' dead' : '') + (open ? ' open' : '') + (c.hidden || inTheDark(c) ? ' unseen' : '') + '" data-id="' + id + '">' +
    '<div class="c-top" onclick="rowOpen(' + id + ')">' +
      '<button class="combatant-init" title="Change initiative" onclick="event.stopPropagation();editInit(' + id + ')" id="init-disp-' + id + '">' + (c.type !== 'neutral' && c.init || '–') + '</button>' +
      '<div class="c-name ' + c.type + '">' + esc(c.name) + '</div>' +
      '<div class="c-nums"><span class="hp-number-wrap" id="hp-num-' + id + '">' + hp + '</span><span class="ac">AC ' + acNow(c) + '</span></div>' +
      '<div class="combatant-hp-bar"><div class="combatant-hp-fill ' + (pct > 50 ? '' : pct > 25 ? 'medium' : 'low') + '" style="width:' + pct + '%"></div></div>' +
      '<div class="c-tags">' + tags.join('') + '</div>' +
    '</div>';
  if (!open) return html + '</li>';
  var stats = hero ? '' : statBlock(c);
  return html + '<div class="c-more">' +
    (turn && !down ? turnChips(c) : '') +
    (dying ? '<div class="c-left" style="display:flex;gap:6px 14px;flex-wrap:wrap;align-items:center;"><span>Death saves: made ' + pips('success', c.deathSuccess || 0) + '</span><span>failed ' + pips('fail', c.deathFail || 0) + '</span></div>' : '') +
    (hero && hero.dead ? '<div class="c-left">' + (hero.dead.by ? 'Killed by ' + esc(hero.dead.by) + '. ' : '') + '<button class="btn btn-ghost btn-sm" onclick="askBack(' + hero.id + ')">What now?</button></div>' : '<div class="c-btns"><button class="btn btn-sm ' + (turn && combatantCanAct(c).ok ? 'btn-gold' : 'btn-ghost') + '" onclick="dmOpenActMenu(' + id + ')">Act</button>' + (turn && packOf(c).length > 1 ? '<button class="btn btn-ghost btn-sm" onclick="openPack(' + id + ')">' + (packOf(c).length === 2 ? 'Both' : 'All ' + packOf(c).length) + ' at once</button>' : '') +
      '<button class="btn btn-ghost btn-sm" onclick="openHPModal(' + id + ')">Damage or heal</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="openCondModal(' + id + ')">Conditions</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="dmRequestCheck(' + id + ')">Ask for a roll</button></div>') +
    '<div class="c-small">' +
      (hero ? '<button onclick="openInventoryModal(' + hero.id + ')">Bag</button><button onclick="editPlayer(' + hero.id + ')">Sheet</button><button onclick="toggleCombatantInspiration(' + id + ')">Give inspiration</button>' : '') +
      '<button onclick="setCombatantConc(' + id + ')">' + (c.concentrating ? 'Stop concentrating' : 'Concentrating on…') + '</button>' +
      (down ? '' : '<button onclick="dmChangeShape(' + id + ')">' + (sh ? 'Change back' : 'Change shape') + '</button>') +
      '<button onclick="toggleCombatantVisibility(' + id + ')">' + (c.hidden ? 'Show to players' : 'Hide from players') + '</button>' +
      (!hero && !down ? c.mask ? '<button onclick="showTrue(' + id + ')">Show what it is</button><button onclick="askMask(' + id + ')">Another disguise</button>' : '<button onclick="askMask(' + id + ')">Disguise</button>' : '') +
      (!hero && !down && !c.mask ? '<button onclick="makeEntrance(' + id + ')">Make an entrance</button>' : '') + (!hero && !down && !c.mask ? '<button onclick="askRuns(' + id + ')">Whose side</button>' : '') +
      (!combatActive || round < 2 ? '<button onclick="toggleSurprise(' + id + ')">' + (c.surprised ? 'Not surprised' : 'Surprised') + '</button>' : '') +
      '<button onclick="removeCombatant(' + id + ')">Remove</button></div>' +
    (stats ? '<details' + (statRow === id ? ' open' : '') + ' ontoggle="statRow=this.open?' + id + ':(statRow===' + id + '?null:statRow)"><summary>Attacks and traits</summary>' + stats + '</details>' : '') +
  '</div></li>';
}
// The map shows whose turn it is, who is down and who is hurt, so it follows the list
var _mapSoon = 0;
var showLurkers = false, showFallen = false;
function renderCombatants() {
  showReactBar();
  if (!_mapSoon) _mapSoon = requestAnimationFrame(function() { _mapSoon = 0; try { renderMap(); } catch (e) {} });
  rememberHeroHp();
  try { ensureTokensPlaced(); } catch(e) {}
  updateRoundDisplay(); if (typeof renderSceneBar === 'function') renderSceneBar();
  var list = document.getElementById('combatant-list'); if (!list) return;
  if (!combatants.length) {
    list.innerHTML = '<li class="empty-state">Nobody is in the turn order yet.<div class="chips" style="justify-content:center;margin-top:14px;">' + (party.length ? '<button class="btn btn-gold" onclick="addPartyToInitiative()">Add the party</button><button class="btn btn-ghost" onclick="askDelve()">Make a dungeon</button>' + (tonight.list.length ? '' : '<button class="btn btn-ghost" onclick="switchTab(\'tonight\')">Plan the evening</button>') : '<button class="btn btn-gold" onclick="openPlayerView()">Invite your players</button><button class="btn btn-ghost" onclick="addCharacter()">Make a character</button>' + (tonight.list.length ? '' : '<button class="btn btn-ghost" onclick="openEvening()">Play a ready-made adventure</button>')) + '<button class="btn btn-ghost" onclick="playSide(\'add\')">Add a creature</button></div></li>';
    return;
  }
  // A dungeon full of monsters nobody has met yet would bury the fight at hand: those fold away at the bottom
  var away = combatants.filter(lurks); if (away.length < 3) away = [];
  // So do the monsters that are down, once there are a few
  var gone = combatants.filter(function(c, i) { return c.type !== 'ally' && c.hp <= 0 && !(combatActive && i === currentTurn); }); if (gone.length < 3) gone = [];
  list.innerHTML = combatants.map(function(c, i) { return (i === currentTurn ? legendaryStrip() : '') + (away.indexOf(c) < 0 && gone.indexOf(c) < 0 ? rowHTML(c, i) : ''); }).join('') + (gone.length ? '<li class="waiting"><button class="btn btn-ghost btn-sm" aria-expanded="' + showFallen + '" onclick="showFallen=!showFallen;renderCombatants()">' + (showFallen ? 'Hide the ' + gone.length + ' who are down' : gone.length + ' are down') + '</button></li>' + (showFallen || gone.some(function(c) { return c.id === openRow; }) ? gone.map(function(c) { return rowHTML(c, combatants.indexOf(c)); }).join('') : '') : '') + (away.length ? '<li class="waiting"><button class="btn btn-ghost btn-sm" aria-expanded="' + showLurkers + '" onclick="showLurkers=!showLurkers;renderCombatants()">' + (showLurkers ? 'Hide the ' + away.length + ' still out of sight' : away.length + ' more still out of sight') + '</button></li>' + (showLurkers || away.some(function(c) { return c.id === openRow; }) ? away.map(function(c) { return rowHTML(c, combatants.indexOf(c)); }).join('') : '') : '');
  var on = combatActive && combatants[currentTurn], key = on ? round + ':' + on.id : '';
  if (key !== list.dataset.turn) { list.dataset.turn = key; var li = list.querySelector('.active-turn'), box = list.parentNode; if (li && (li.offsetTop - box.offsetTop < box.scrollTop || li.offsetTop - box.offsetTop + li.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = li.offsetTop - box.offsetTop - 60; }
}

function openHPModal(id) {
  var amtEl = document.getElementById('hp-amount');
  if (amtEl) amtEl.value = '';
  hpTargetId = id;
  var c = combatants.find(function(x) { return x.id === id; });
  document.getElementById('modal-title').textContent = c.name + ', ' + c.hp + ' of ' + c.maxHp + ' HP';
  document.getElementById('hp-amount').value = '';
  document.getElementById('hp-modal').classList.add('show');
  setTimeout(function() { document.getElementById('hp-amount').focus(); }, 50);
}

// BUG FIX: `type` parameter is properly used to determine damage vs heal
function applyHP(type) {
  var amount = parseInt(document.getElementById('hp-amount').value) || 0;
  var c = combatants.find(function(x) { return x.id === hpTargetId; });
  if (!c) return;
  if (!type) type = 'damage'; // default to damage if type is undefined
  var isDamage = type === 'damage';
  snapshotBeforeAction((isDamage ? amount + ' damage to ' : type === 'temp' ? 'temp HP on ' : 'healing ') + c.name);
  var prevHp = c.hp;
  var defNote = '';
  if (isDamage) {
    // Typed damage runs through the defenses pipeline (resist/immune/vuln)
    var dmgTypeEl = document.getElementById('hp-dmg-type');
    var dmgType = dmgTypeEl ? dmgTypeEl.value : '';
    if (typeof applyDamageWithDefenses === 'function') {
      var def = applyDamageWithDefenses(c, amount, dmgType);
      if (def.taken !== amount) defNote = ' (' + def.notes.join(', ') + ')';
      amount = def.taken;
    }
    if (typeof applyHpDamage === 'function') {
      var dd = applyHpDamage(c, amount, {});
      if (dd.notes.length) defNote += ' (' + dd.notes.join(', ') + ')';
    } else {
      c.hp = Math.max(0, c.hp - amount);
    }
  } else if (type === 'temp') {
    // Temporary HP — separate pool, doesn't stack (keep the higher)
    if (typeof grantTempHp === 'function') grantTempHp(c, amount);
    else c.tempHp = Math.max(c.tempHp || 0, amount);
  } else {
    healCreature(c, amount);
  }
  if (isDamage && amount > 0) checkConcentration(c, amount);
  if (type === 'temp') {
    if (amount > 0) {
      logCombat(c.name + ' gained ' + amount + ' temporary HP', 'heal');
      showToast(c.name + ' has ' + (c.tempHp || 0) + ' temporary HP', 'info');
    }
  } else if (amount > 0 || defNote) {
    logCombat(c.name + (isDamage ? ' took ' + amount + ' damage' + defNote : ' healed ' + amount), isDamage ? 'damage' : 'heal', prevHp + ' to ' + c.hp + ' HP');
    if (defNote) showToast(c.name + ':' + defNote, 'info');
  }
  closeHPModal();
  renderCombatants();
  syncCombatState();
  // Animate after render
  requestAnimationFrame(function() {
    var numEl = document.getElementById('hp-num-' + c.id);
    if (numEl) {
      numEl.classList.remove('hp-damage-flash', 'hp-heal-flash');
      void numEl.offsetWidth;
      numEl.classList.add(isDamage ? 'hp-damage-flash' : 'hp-heal-flash');
    }
    // Floating number
    var li = document.querySelector('.combatant[data-id="' + c.id + '"]');
    if (li && amount > 0) {
      var rect = li.getBoundingClientRect();
      var floater = document.createElement('div');
      floater.className = 'hp-float ' + (isDamage ? 'damage' : 'heal');
      floater.textContent = (isDamage ? '-' : '+') + amount;
      floater.style.left = (rect.right - 110) + 'px';
      floater.style.top  = (rect.top + 2) + 'px';
      document.body.appendChild(floater);
      setTimeout(function() { floater.remove(); }, 1500);
    }
  });
}

// Renamed from closeModal to closeHPModal — delegates to the global closeModal
function closeHPModal() {
  closeModal('hp-modal');
}

var COND_LIST = ['Bleeding', 'Blinded', 'Burning', 'Charmed', 'Confused', 'Cursed', 'Deafened', 'Diseased', 'Entranced', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible', 'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious', 'Asleep', 'Turned', 'Hidden', 'Hastened', 'Slowed', 'Half Cover', '3/4 Cover'];
function openCondModal(id) {
  condTargetId = id;
  var c = combatants.find(function(x) { return x.id === id; }); if (!c) return;
  document.getElementById('cond-title').textContent = c.name;
  renderCondChips();
  document.getElementById('cond-modal').classList.add('show');
}
function renderCondChips() {
  var c = combatants.find(function(x) { return x.id === condTargetId; }); if (!c) return;
  document.getElementById('cond-chips').innerHTML = COND_LIST.concat(c.conditions.filter(function(x) { return COND_LIST.indexOf(x) < 0; })).map(function(x) {
    return '<button class="chip" aria-pressed="' + (c.conditions.indexOf(x) >= 0) + '" title="' + esc((typeof CONDITION_INFO !== 'undefined' && CONDITION_INFO[x]) || '') + '" onclick="toggleCondition(\'' + esc(x) + '\')">' + esc(x) + '</button>';
  }).join('');
  renderDefenseChips(); renderCondDurations(); renderCondBuffs(); renderExhaustionRow();
}

// Buff picker + active-buff list inside the condition modal
// Buff picker + active-buff list inside the condition dialog
function renderCondBuffs() {
  var wrap = document.getElementById('cond-buffs'), c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!wrap || !c) return;
  var on = {}; (c.buffs || []).forEach(function(b) { on[b.name] = b.rounds; });
  wrap.className = 'chips';
  wrap.innerHTML = Object.keys(BUFF_LIBRARY).map(function(n) {
    var js = n.replace(/'/g, "\\'"), act = on[n] !== undefined;
    return '<button class="chip" aria-pressed="' + act + '" title="' + esc(BUFF_LIBRARY[n].desc || '') + '" onclick="' + (act ? 'removeCombatantBuff' : 'applyCombatantBuff') + '(\'' + esc(js) + '\')">' + esc(n) + (act ? ', ' + on[n] + ' rounds' : '') + '</button>';
  }).join('');
}
function applyCombatantBuff(name) {
  var c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!c || typeof applyBuff !== 'function') return;
  applyBuff(c, name);
  renderCondBuffs();
}
function removeCombatantBuff(name) {
  var c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!c || typeof removeBuff !== 'function') return;
  removeBuff(c, name);
  renderCondBuffs();
}

// Per-condition round timers — set a duration, it ticks down each turn end
function renderCondDurations() {
  var wrap = document.getElementById('cond-durations'), c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!wrap || !c) return;
  var active = c.conditions.filter(function(x) { return ['Stable', 'Half Cover', '3/4 Cover'].indexOf(x) < 0; });
  if (!active.length) { wrap.innerHTML = '<div class="note">Nothing to time yet.</div>'; return; }
  wrap.innerHTML = active.map(function(cond) {
    var rd = c.condMeta && c.condMeta[cond] && c.condMeta[cond].rounds, js = esc(cond.replace(/'/g, "\\'"));
    return '<div style="display:flex;align-items:center;gap:8px;padding:3px 0;"><span class="grow">' + esc(cond) + '</span>' +
      '<button class="btn btn-ghost btn-sm" aria-label="Fewer rounds" onclick="bumpCondRounds(\'' + js + '\',-1)">−</button>' +
      '<span style="min-width:112px;text-align:center;">' + (typeof rd === 'number' ? rd + (rd === 1 ? ' round' : ' rounds') : 'until you end it') + '</span>' +
      '<button class="btn btn-ghost btn-sm" aria-label="More rounds" onclick="bumpCondRounds(\'' + js + '\',1)">+</button></div>';
  }).join('');
}

function bumpCondRounds(cond, delta) {
  var c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!c) return;
  c.condMeta = c.condMeta || {};
  c.condMeta[cond] = c.condMeta[cond] || {};
  var cur = typeof c.condMeta[cond].rounds === 'number' ? c.condMeta[cond].rounds : 0;
  var next = Math.max(0, cur + delta);
  if (next === 0 && delta < 0) { delete c.condMeta[cond].rounds; }
  else c.condMeta[cond].rounds = next;
  renderCondDurations();
  renderCombatants();
  syncCombatState();
}


function renderExhaustionRow() {
  var wrap = document.getElementById('exhaustion-row'), c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!wrap || !c) return;
  var lvl = exhaustionLevel(c);
  wrap.innerHTML = '<div class="chips">' + [0, 1, 2, 3, 4, 5, 6].map(function(i) { return '<button class="chip" aria-pressed="' + (i === lvl) + '" onclick="setExhaustionLevel(' + i + ')">' + (i === 0 ? 'None' : i) + '</button>'; }).join('') + '</div>' +
    (lvl ? '<div class="note" style="margin-top:6px;">' + esc(EXHAUSTION_TEXT[lvl]) + (lvl > 1 ? ' (and everything below it)' : '') + '</div>' : '');
}

function setExhaustionLevel(level) {
  var c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!c) return;
  level = Math.max(0, Math.min(6, level));
  c.exhaustion = level;
  // Keep the linked party sheet in sync (survives a long rest / persists)
  var pc = party.find(function(p) { return p.name === c.name && c.type === 'ally'; });
  if (pc) pc.exhaustion = level;
  // Level 4+ halves max HP — clamp current HP into the new ceiling
  if (typeof effectiveMaxHp === 'function') {
    var em = effectiveMaxHp(c);
    if (c.hp > em) c.hp = em;
  }
  // Level 6 is death
  if (level >= 6) {
    c.hp = 0;
    if (c.type === 'ally') c.isDead = true;
    logCombat(c.name + ' died of exhaustion', 'damage');
    showToast(c.name + ' died of exhaustion', 'danger');
  } else if (level > 0) {
    logCombat(c.name + ' is at exhaustion ' + level, 'info');
  }
  renderExhaustionRow();
  renderCombatants();
  syncCombatState();
}

// Defenses editor: resist / immune / vulnerable per damage type
function renderDefenseChips() {
  var wrap = document.getElementById('defense-chips'), c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!wrap || !c) return;
  // One button per damage type: each click goes to the next of normal, resists, immune, weak to
  wrap.innerHTML = '<div class="chips">' + DAMAGE_TYPES.map(function(t) {
    var st = defenseOf(c, t);
    return '<button class="chip" aria-pressed="' + !!st + '" onclick="cycleDefense(\'' + t + '\')">' + t.charAt(0).toUpperCase() + t.slice(1) + (st ? ': ' + { resist: 'half', immune: 'none', vuln: 'double' }[st] : '') + '</button>';
  }).join('') + (heroOf(c) ? '' : (function(h) { return '<button class="chip" aria-pressed="' + !!h + '" onclick="cycleHide()">Weapons without magic' + (h ? ': ' + (h.cut === 'none' ? 'none' : 'half') + (h.but ? ', not ' + (h.but === 'silver' ? 'silvered' : h.but) + ' ones' : '') : '') + '</button>'; })(hideOf(c))) + '</div>' + (c.type === 'enemy' ? renderRevealRow(c) : '');
}
function defenseOf(c, t) { return ['immune', 'resist', 'vuln'].find(function(k) { return (c[k] || []).indexOf(t) >= 0; }) || ''; }
function cycleDefense(t) {
  var c = combatants.find(function(x) { return x.id === condTargetId; }); if (!c) return;
  var order = ['', 'resist', 'immune', 'vuln'], next = order[(order.indexOf(defenseOf(c, t)) + 1) % 4];
  ['resist', 'immune', 'vuln'].forEach(function(k) { c[k] = (c[k] || []).filter(function(x) { return x !== t; }); });
  if (next) c[next].push(t);
  renderDefenseChips(); renderCombatants(); syncCombatState();
}

function renderRevealRow(c) {
  return '<p style="margin:14px 0 8px;color:var(--soft);"><b style="color:var(--text);">Players can see</b> its name, plus what you turn on here or what they learn by fighting it</p><div class="chips">' +
    [['typeKnown', 'Creature type'], ['acKnown', 'AC'], ['defsKnown', 'Resistances'], ['allKnown', 'Everything']].map(function(o) {
      return '<button class="chip" aria-pressed="' + !!c[o[0]] + '" onclick="toggleReveal(\'' + o[0] + '\')">' + o[1] + '</button>';
    }).join('') + '</div>';
}


// Toggle a condition on the currently targeted combatant
function toggleCondition(cond) {
  var c = combatants.find(function(x) { return x.id === condTargetId; }); if (!c) return;
  var had = c.conditions.indexOf(cond) >= 0;
  snapshotBeforeAction((had ? 'taking ' : 'putting ') + cond + (had ? ' off ' : ' on ') + c.name);
  c.conditions = had ? c.conditions.filter(function(x) { return x !== cond; }) : c.conditions.concat(cond);
  if (had && c.condMeta) delete c.condMeta[cond];
  renderCondChips(); renderCombatants(); syncCombatState();
}


function removeCondition(id, cond) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  snapshotBeforeAction('removing ' + cond + ' from ' + c.name);
  dropCond(c, cond);
  renderCombatants();
  syncCombatState();
}

function closeCondModal() {
  document.getElementById('cond-modal').classList.remove('show');
  condTargetId = null;
}

// Toggle combatant visibility (hidden from players)
function toggleCombatantVisibility(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  c.hidden = !c.hidden;
  renderCombatants();
  syncCombatState();
  showToast((c.hidden ? 'Players can\'t see ' : 'Players can see ') + c.name, 'info');
}

// Surprise: a marked creature loses its first turn (round 1). Mark before Start Combat.
function toggleSurprise(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  if (!c.surprised && hasGift(heroOf(c), 'awake')) { showToast('Nothing surprises ' + c.name, 'info'); return; }
  c.surprised = !c.surprised;
  renderCombatants();
  syncCombatState();
  showToast(c.name + (c.surprised ? ' will miss their first turn' : ' isn\'t surprised'), 'info');
}

// Roll initiative for all combatants that don't have a manual initiative set
function rollInitiativeAll() {
  // Only creatures without a roll: never overwrite what a player rolled at the table
  var unset = combatants.filter(function(c) { return !c.init; });
  if (!unset.length) { showToast('Everyone already has initiative. Click a number to change it.', 'info'); return; }
  unset.forEach(function(c) {
    var pc = party.find(function(p) { return p.name === c.name; }), db = knownMonster(c.name);
    var bonus = pc ? heroInitBonus(pc) : (db && db.init) || 0;
    c.init = Math.max(1, Math.floor(Math.random() * 20) + 1 + bonus);
  });
  sortInitiative();
  renderCombatants();
  syncCombatState();
  showToast('Initiative rolled for ' + unset.length + (unset.length === 1 ? ' creature' : ' creatures'), 'success');
}


// ─── Turn Timer ──────────────────────────────────────────────
function toggleTurnTimer() {
  if (turnTimerActive) stopTurnTimer(); else { turnTimerActive = true; startTurnTimer(); }
  document.getElementById('turn-timer-display').hidden = !turnTimerActive;
  document.getElementById('turn-timer-btn').textContent = turnTimerActive ? 'Stop timing turns' : 'Time each turn';
}

function startTurnTimer() {
  clearInterval(turnTimerInt); turnTimerSecs = 0;
  var el = document.getElementById('turn-timer-value');
  var show = function() { el.textContent = Math.floor(turnTimerSecs / 60) + ':' + String(turnTimerSecs % 60).padStart(2, '0'); el.className = turnTimerSecs >= 60 ? 'long' : ''; };
  show(); turnTimerInt = setInterval(function() { turnTimerSecs++; show(); }, 1000);
}

function stopTurnTimer() {
  clearInterval(turnTimerInt); turnTimerInt = null; turnTimerSecs = 0; turnTimerActive = false;
  document.getElementById('turn-timer-display').hidden = true;
  document.getElementById('turn-timer-btn').textContent = 'Time each turn';
}

// ─── Death Saves ─────────────────────────────────────────────
function toggleDeathSave(id, type, index) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  var key = type === 'success' ? 'deathSuccess' : 'deathFail';
  var current = c[key] || 0;
  c[key] = current > index ? index : index + 1;
  if (c.deathSuccess >= 3) {
    c.conditions = (c.conditions || []).filter(function(x) { return x !== 'Unconscious'; });
    c.conditions.push('Stable');
    c.deathSuccess = 0; c.deathFail = 0;
    showToast(c.name + ' is stable', 'success');
  } else if (c.deathFail >= 3) {
    showToast(c.name + ' died', 'danger');
  }
  renderCombatants();
  syncCombatState();
}


// ─── AoE Damage ──────────────────────────────────────────────
function openAoEModal() {
  aoeSelected = new Set();
  document.getElementById('aoe-target-list').innerHTML = combatants.filter(function(c) { return !c.isDead; }).map(function(c) {
    return '<label class="aoe-target-item"><input type="checkbox" data-id="' + c.id + '" onchange="aoeToggle(' + c.id + ', this.checked)"><span class="' + (c.type === 'ally' ? 'ally' : c.type === 'enemy' ? 'foe' : '') + '">' + esc(c.name) + '</span><span class="target-hp">' + c.hp + ' of ' + c.maxHp + ' HP</span></label>';
  }).join('') || '<div class="note">Nobody is in the turn order.</div>';
  document.getElementById('aoe-amount').value = '';
  openModal('modal-aoe'); document.getElementById('aoe-amount').focus();
}

function aoeToggle(id, checked) {
  if (checked) aoeSelected.add(id); else aoeSelected.delete(id);
}


function aoeSelectAll(type) {
  var checkboxes = document.querySelectorAll('#aoe-target-list input[type=checkbox]');
  checkboxes.forEach(function(cb) {
    var id = parseInt(cb.dataset.id);
    var c  = combatants.find(function(x) { return x.id === id; });
    if (!c) return;
    var match = type === 'all' || type === 'none' ? true :
                type === 'enemy' ? c.type === 'enemy' : c.type === 'ally';
    cb.checked = type !== 'none' && match;
    if (cb.checked) aoeSelected.add(id); else aoeSelected.delete(id);
  });
}

// Goes through the same damage and healing as everything else, so temp HP, death saves,
// concentration and Undo all behave.
function applyAoE(kind) {
  var amt = Math.max(0, parseInt(document.getElementById('aoe-amount').value) || 0), dt = document.getElementById('aoe-dmg-type').value;
  var who = combatants.filter(function(c) { return aoeSelected.has(c.id); });
  if (!amt || !who.length) { showToast(amt ? 'Pick who it hits' : 'Type how much', 'info'); return; }
  snapshotBeforeAction((kind === 'heal' ? 'healing ' : 'damaging ') + who.length + (who.length === 1 ? ' creature' : ' creatures'));
  var lines = who.map(function(c) {
    if (kind === 'heal') return c.name + ' +' + healCreature(c, amt);
    var d = applyDamageWithDefenses(c, amt, dt), r = applyHpDamage(c, d.taken, {});
    if (d.taken > 0) checkConcentration(c, d.taken);
    var notes = d.notes.concat(r.notes || []);
    return c.name + ' −' + d.taken + (notes.length ? ' (' + notes.join(', ') + ')' : '');
  });
  logCombat((kind === 'heal' ? 'Healing: ' : (dt ? dt.charAt(0).toUpperCase() + dt.slice(1) + ' damage: ' : 'Damage: ')) + lines.join(', '), kind === 'heal' ? 'heal' : 'damage');
  closeModal('modal-aoe'); renderCombatants(); syncCombatState();
}


// ============================================================
// BATTLE PRESETS
// ============================================================
function renderPresets() {
  var grid = document.getElementById('preset-grid'); if (!grid) return;
  grid.innerHTML = battlePresets.map(function(p, i) {
    return '<div class="preset-card" style="cursor:default;"><div class="preset-card-name">' + esc(p.name) + '</div><div class="preset-card-meta">' + esc(p.combatants.map(function(c) { return c.name; }).join(', ')) + '</div>' +
      '<div class="chips" style="margin-top:8px;"><button class="btn btn-ghost btn-sm" onclick="loadPreset(' + i + ')">Bring it in</button><button class="btn btn-ghost btn-sm" onclick="deletePreset(' + i + ')">Delete</button></div></div>';
  }).join('') || (savedEncounters && savedEncounters.length ? '' : '<div class="note">Set a fight up before the session, save it here, and bring it in with one click.</div>');
}


function openSavePresetModal() {
  if (!combatants.length) { showToast('Put someone in the turn order first', 'info'); return; }
  askText('Name this fight', { value: combatants.filter(function(c) { return c.type === 'enemy'; }).map(function(c) { return baseCreatureName(c.name); }).filter(function(n, i, a) { return a.indexOf(n) === i; }).join(' and ') }, savePreset);
}
function savePreset(name) {
  if (!name) return;
  // Heroes join a fight from the party list, so only the others are kept
  var keep = combatants.filter(function(c) { return !party.some(function(p) { return p.name === c.name; }); });
  if (!keep.length) keep = combatants;
  battlePresets.push({ name: name.trim(), combatants: keep.map(function(c) { return Object.assign({}, JSON.parse(JSON.stringify(c)), { hp: c.maxHp, conditions: [], turnUsed: undefined, _xpBanked: undefined, _dropped: undefined, isDead: false }); }) });
  savePresets();
  showToast('Saved "' + name.trim() + '"', 'success');
}
function savePresets() { localStorage.setItem('dm_presets', JSON.stringify(battlePresets)); renderPresets(); if (window.cloudSave) window.cloudSave(); }

function loadPreset(idx) {
  var p = battlePresets[idx]; if (!p) return;
  snapshotBeforeAction('bringing in ' + p.name);
  p.combatants.forEach(function(c) { addCreature(Object.assign({}, c, { init: kinInit(c.name, (knownMonster(baseCreatureName(c.name)) || {}).init) }), { batch: true }); });
  finishRosterChange(); playSide('order');
}

function deletePreset(idx) {
  if (!isSure('Delete "' + battlePresets[idx].name + '"?', 'Delete', function() { deletePreset(idx); })) return;
  battlePresets.splice(idx, 1); savePresets();
}

// ─── Combat Log ──────────────────────────────────────────────
function renderCombatLog() {
  var el = document.getElementById('combat-log-list'); if (!el) return;
  el.innerHTML = combatLog.slice(0, 100).map(function(e) {
    return '<div class="log-row ' + esc(e.type || '') + '"><time>' + (e.round && e.round !== '—' ? 'Round ' + esc(e.round) : esc(e.time)) + '</time><span>' + esc(e.text) + (e.detail ? '<small>' + esc(e.detail) + '</small>' : '') + '</span></div>';
  }).join('') || '<div class="empty-state">Hits, saves and healing get written down here.</div>';
}

// openEncounterModal and closeEncounterModal defined in ai.js

// ─── How hard is this fight ──────────────────────────────────
// XP per hero and level where a fight stops being trivial: easy, fair, hard, deadly
var FIGHT_XP = {1:[25,50,75,100],2:[50,100,150,200],3:[75,150,225,400],4:[125,250,375,500],5:[250,500,750,1100],6:[300,600,900,1400],7:[350,750,1100,1700],8:[450,900,1400,2100],9:[550,1100,1600,2400],10:[600,1200,1900,2800],11:[800,1600,2400,3600],12:[1000,2000,3000,4500],13:[1100,2200,3400,5100],14:[1250,2500,3800,5700],15:[1400,2800,4300,6400],16:[1600,3200,4800,7200],17:[2000,3900,5900,8800],18:[2100,4200,6300,9500],19:[2400,4900,7300,10900],20:[2800,5700,8500,12700]};
var FIGHT_SAYS = [['no trouble', 'They won\'t notice it.'], ['easy', 'They should win without much harm.'], ['fair', 'It costs them some HP and spells.'], ['hard', 'Somebody could go down.'], ['deadly', 'Somebody could die.']];
function fightRank(foes) { // foes: [{ name, hp, cr }]
  var heroes = party.filter(function(p) { return combatants.some(function(c) { return c.type === 'ally' && c.name === p.name; }); }); if (!heroes.length) heroes = hereHeroes();
  if (!heroes.length || !foes.length) return -1;
  var xp = foes.reduce(function(n, e) { var m = knownMonster(e.name); return n + xpForCR(e.cr !== undefined && e.cr !== '' ? crNumber(e.cr) : m ? crNumber(m.cr) : guessCR(e.hp)); }, 0), n = foes.length;
  // Many weak ones are worse than they look, and a small party feels it more
  var step = (n > 14 ? 5 : n > 10 ? 4 : n > 6 ? 3 : n > 2 ? 2 : n > 1 ? 1 : 0) + (heroes.length < 3 ? 1 : heroes.length > 5 ? -1 : 0);
  xp *= step < 0 ? 0.5 : [1, 1.5, 2, 2.5, 3, 4, 5][step];
  return [0, 1, 2, 3].filter(function(k) { return xp >= heroes.reduce(function(t, p) { return t + FIGHT_XP[Math.max(1, Math.min(20, parseInt(p.level) || 1))][k]; }, 0); }).length;
}
function crNumber(cr) { var f = String(cr).split('/'); return f[1] ? f[0] / f[1] : parseFloat(cr) || 0; }
function guessCR(hp) { hp = parseInt(hp) || 10; var at = [[6, 0], [14, 0.125], [28, 0.25], [56, 0.5], [84, 1], [114, 2], [149, 3], [189, 4], [224, 5]].find(function(x) { return hp <= x[0]; }); return at ? at[1] : Math.min(30, 5 + Math.ceil((hp - 224) / 20)); }
// Under the Add form: the fight as it stands, and with what's being typed
function renderOdds() {
  var box = document.getElementById('fight-odds'); if (!box || document.getElementById('side-add').hidden) return;
  var val = function(id) { return document.getElementById(id).value.trim(); }, foes = combatants.filter(function(c) { return c.type === 'enemy' && c.hp > 0; }).map(function(c) { return { name: c.name, hp: c.maxHp, cr: c.cr }; }), now = fightRank(foes);
  var counted = countedName(val('new-name')), name = counted.name, kind = knownMonster(name) ? low(name) : name, n = counted.n || Math.min(12, Math.max(1, parseInt(val('new-count')) || 1)), next = -1;
  if (name && val('new-type') === 'enemy' && (knownMonster(name) || val('new-hp'))) next = fightRank(foes.concat(Array.from({ length: n }, function() { return { name: name, hp: val('new-hp') }; })));
  var say = function(k) { return '<b' + (k > 3 ? ' class="foe"' : '') + '>' + FIGHT_SAYS[k][0] + '</b>'; }, skin = name && val('new-type') === 'enemy' && knownMonster(name) ? noAnswer({ name: name, base: kind, type: 'enemy' }) : '';
  box.innerHTML = next >= 0 ? 'With ' + esc(n > 1 ? n + ' ' + (foes.some(function(f) { return low(baseCreatureName(f.name)) === low(name); }) ? 'more ' : '') + manyOf(kind) : knownMonster(name) ? anA(kind) : name) + ': ' + say(next) + '. ' + FIGHT_SAYS[next][1] : now >= 0 ? 'This fight is ' + say(now) + '. ' + FIGHT_SAYS[now][1] : '';
  if (skin) box.innerHTML += '<br>' + esc(skin);
}


// ============================================================
// COMBATANT HOVER CARD
// ============================================================


