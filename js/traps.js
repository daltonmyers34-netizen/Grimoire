// ============================================================
// CHESTS AND TRAPS — more props on the map with something behind them.
// { icon: 'chest', loot: [names], gp, locked: DC, tried, opened: loot id }  tapped by a player, it puts its things on the ground
// { icon: 'trap', kind, dc, secret, done }  one DC to notice it, dodge it and take it apart
// What's in a chest and what a trap does never reach the phones (projectForPlayers).
// ============================================================
var TRAPS = {
  darts:  { name: 'Dart trap', line: 'Darts shoot out of the wall', save: 'dex', dice: '2d6', type: 'piercing', good: 'none' },
  blade:  { name: 'Swinging blade', line: 'A blade swings down from above', save: 'dex', dice: '3d6', type: 'slashing', good: 'half' },
  pit:    { name: 'Pit', line: 'The floor drops away', save: 'dex', dice: '2d6', type: 'bludgeoning', good: 'none' },
  gas:    { name: 'Poison gas', line: 'Green gas hisses out of the floor', save: 'con', dice: '2d8', type: 'poison', good: 'half' },
  fire:   { name: 'Fire jet', line: 'Fire roars up from the floor', save: 'dex', dice: '2d8', type: 'fire', good: 'half' }
};
function propById(id) { return (mapState.props || []).find(function(p) { return p.id === id; }); }
function partyLevel() { return party.length ? Math.round(party.reduce(function(n, p) { return n + (parseInt(p.level, 10) || 1); }, 0) / party.length) : 1; }
function trapAt(p) { return (mapState.props || []).find(function(o) { return thingKind(o) === 'trap' && !o.done && o.x === p.x && o.y === p.y; }); }
function newTrap(x, y, kind) { return { id: uniqueId(), x: x, y: y, icon: 'trap', size: 0.8, secret: true, dc: 13, kind: kind || Object.keys(TRAPS)[Math.floor(Math.random() * 5)] }; }
// Stronger heroes meet nastier traps
function trapDice(t) { var lv = partyLevel(), k = lv < 5 ? 1 : lv < 11 ? 2 : 3; return TRAPS[t.kind].dice.replace(/^\d+/, function(n) { return n * k; }); }

// ── Noticing and stepping on them ────────────────────────────
// Passive Perception against the trap, within 15 ft and with nothing in the way
function spotTraps(c, at) {
  var e = edgeOn(c, 'perception').n || 0, eyes = 10 + checkBonusFor(c, 'perception') + e * 5 + giftSum(heroOf(c), 'notice');
  return (mapState.props || []).filter(function(p) {
    if (thingKind(p) !== 'trap' || !p.secret || p.done || eyes < p.dc || dmDistFt(at, p) > 15 || wallIn(at, p)) return false; delete p.secret; return true;
  });
}
// Somebody rolled Perception or Investigation: is there anything within 30 ft they could have found?
// The DM hears what it is and what it takes, and decides
function fogAtProp(p) { return (mapState.fog || []).indexOf(p.x + ',' + p.y) >= 0; }
function searchRound(c, total) {
  var at = c && mapState.tokens[c.id]; if (!at) return; if (hidingFrom(c).length) { findHiders(c, total); renderCombatants(); }
  var near = (mapState.props || []).filter(function(p) {
    if (p.mimic) return dmDistFt(at, p) <= 30 && !fogAtProp(p) && !wallIn(at, p); if (!p.secret || p.done || dmDistFt(at, p) > 30) return false; if (thingKind(p) !== 'door') return thingKind(p) === 'trap' && !wallIn(at, p);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(function(v) { var q = { x: p.x + v[0], y: p.y + v[1] }, k = q.x + ',' + q.y; return (mapState.walls || []).indexOf(k) < 0 && mapState.fog.indexOf(k) < 0 && !wallIn(at, q); });
  }); if (!near.length) return;
  var says = function(p) { return (p.mimic ? 'that the chest is a mimic' : thingKind(p) === 'door' ? 'a secret door' : 'a hidden trap') + ' (' + (p.dc || 15) + ')'; }, got = near.filter(function(p) { return total >= (p.dc || 15); });
  if (!got.length) { showToast(c.name + ' got ' + total + ' and misses ' + near.map(says).join(' and '), 'info', 9000); return; }
  popup('search-modal', 400, 2640, '<h3>' + esc(c.name) + ' looks around</h3><p style="margin-bottom:12px;">With ' + total + ' they\'d find ' + got.map(says).join(' and ') + '.</p>' +
    '<div class="modal-btns"><button class="btn btn-gold grow" id="search-yes">They find it</button><button class="btn btn-ghost" onclick="shut(\'search-modal\')">Not yet</button></div>', function() {});
  document.getElementById('search-yes').onclick = function() {
    shut('search-modal'); var teeth = got.filter(function(p) { return p.mimic; }); got = got.filter(function(p) { return !p.mimic; }); teeth.forEach(function(p) { mimicWakes(p, c, true); }); if (!got.length) return;
    snapshotBeforeAction('finding something', true); var ids = got.map(function(p) { return p.id; }), what = sayNames(got.map(function(p) { return thingKind(p) === 'door' ? 'a secret door' : 'a trap'; }));
    ids.forEach(function(id) { var p = propById(id); if (p) delete p.secret; });
    logCombat(c.name + ' found ' + what, 'info'); rejectPlayer(c, cap(what) + '. It\'s on the map now', 'You found something'); renderMap(); syncMapState(); if (window.cloudSaveNow) window.cloudSaveNow();
  };
}
var _trap = null;
// The DM decides whether it really goes off, and for how much
function fireTrap(p, c) {
  var t = TRAPS[p.kind] || TRAPS.darts, dice = trapDice({ kind: TRAPS[p.kind] ? p.kind : 'darts' }); _trap = { id: p.id, who: c.id };
  popup('trap-modal', 420, 2650, '<h3>' + esc(c.name) + ' steps on a trap</h3><p style="margin-bottom:10px;">' + t.line + '. ' + ABILITY[t.save] + ' save, DC ' + p.dc + (t.good === 'half' ? ', half damage on a good one.' : ', no damage on a good one.') + '</p>' +
    '<div class="field-group"><label for="trap-dmg">Damage, ' + dice + ' ' + t.type + '</label><input id="trap-dmg" type="number" inputmode="numeric" min="0" value="' + rollDiceExpr(dice).total + '"></div>' +
    '<div class="modal-btns"><button class="btn btn-gold grow" onclick="trapGoes()">It goes off</button><button class="btn btn-ghost" onclick="shut(\'trap-modal\')">Not this time</button></div>', function() {});
}
function trapGoes() {
  var p = _trap && propById(_trap.id), c = _trap && combatants.find(function(o) { return o.id === _trap.who; }), n = Math.max(0, parseInt(document.getElementById('trap-dmg').value, 10) || 0); shut('trap-modal'); _trap = null; if (!p || !c) return;
  var t = TRAPS[p.kind] || TRAPS.darts; snapshotBeforeAction('the trap'); p.done = true; delete p.secret;
  logCombat(c.name + ' stepped on a trap. ' + t.line, 'info'); renderMap(); syncMapState();
  promptSave(c, t.save, p.dc, { source: t.name, prompt: t.line + '.', half: { amount: n, type: t.type, onSave: t.good } });
}

// ── Chests ───────────────────────────────────────────────────
function chestLoot() {
  var lv = partyLevel(), some = function(a) { return a[Math.floor(Math.random() * a.length)]; }, out = { items: ['Potion of Healing'], gp: Math.round((Math.random() * 15 + 12) * lv) }, most = lv < 3 ? 1 : lv < 8 ? 2 : lv < 14 ? 3 : 4;
  if (Math.random() < 0.5) out.items.push(some(CV_MUNDANE_DROPS)); if (Math.random() < 0.4) out.items.push('Gem worth ' + (lv < 5 ? 10 : lv < 11 ? 50 : 100) + ' gold');
  if (Math.random() < 0.35) { var pool = ITEM_LIBRARY.filter(function(i) { return i.slot !== 'potion' && cvItemTier(i) <= most; }); if (pool.length) out.items.unshift(some(pool).name); }
  return out;
}
function fillChest(p) { var l = chestLoot(); p.loot = l.items; p.gp = l.gp; }
function chestSays(p) { return (p.loot || []).concat(p.gp ? [p.gp + ' gold'] : []).join(', '); }
// Some chests have teeth: the prop goes and the creature stands there
function mimicWakes(p, c, noticed) {
  snapshotBeforeAction('the mimic', true); mapState.props = mapState.props.filter(function(o) { return o !== p; });
  var m = addCreature({ name: 'Mimic', type: 'enemy', init: Math.floor(Math.random() * 20) + 2 }, { batch: true }); mapState.tokens[m.id] = { x: p.x, y: p.y };
  finishRosterChange(); entrance = { id: m.id, n: uniqueId() };
  logCombat(c ? c.name + (noticed ? ' noticed that the chest was a mimic' : ' reached for the chest, and it was a mimic') : 'The chest was a mimic', 'round'); showToast(combatLog[0].text + (combatActive ? '' : '. Start the fight when you\'re ready'), 'info', 9000);
  if (c) rejectPlayer(c, noticed ? 'That\'s no chest. It\'s a mimic.' : 'It has teeth, and it\'s awake. That\'s no chest, it\'s a mimic.', 'The chest moves');
  renderCombatants(); renderMap(); syncMapState(); if (window.cloudSaveNow) window.cloudSaveNow();
}
function openChest(p, c) {
  if (p.mimic) return mimicWakes(p, c);
  if (!p.loot && !p.gp) { if (autoLoot) fillChest(p); else p.loot = []; }
  var l = { id: uniqueId(), from: 'Chest', items: (p.loot || []).slice(), gp: p.gp || 0, given: {}, gpGiven: false }, what = chestSays({ loot: veilAll(l).items, gp: l.gp }); p.opened = l.id; delete p.loot; delete p.gp; delete p.locked; delete p.tried;
  if (what) battlefieldLoot.push(l); logCombat((c ? c.name + ' opened a chest' : 'The chest is open') + (what ? '. Inside: ' + what : '. It\'s empty'), 'info'); showToast(combatLog[0].text, 'info');
  if (c) { rejectPlayer(c, what || 'It\'s empty', 'The chest is open', what ? l.id : null); }
  renderCvLoot(); renderMap(); syncMapState(); if (window.cloudSaveNow) window.cloudSaveNow();
}

// ── The DM's little menus ────────────────────────────────────
function thingMenu(id) {
  var p = propById(id); if (!p) return; var kind = thingKind(p); if (kind === 'door') return doorMenu(id);
  var ref = JSON.stringify(id).replace(/"/g, '&quot;'), b = function(what, label, cls) { return '<button class="btn ' + (cls || 'btn-ghost') + '" onclick="thingDo(' + ref + ',\'' + what + '\')">' + label + '</button>'; }, h, says, all;
  if (kind === 'chest') {
    h = p.mimic ? 'Mimic' : 'Chest'; says = p.mimic ? 'It looks like a chest, until somebody opens it.' : p.opened ? 'It\'s open. What was in it is under Loot.' : (chestSays(p) ? 'Inside: ' + esc(chestSays(p)) + '.' : p.loot || !autoLoot ? 'It\'s empty.' : 'Something suitable will be in it.') + (p.locked ? ' Locked, ' + p.locked + ' to open.' : '');
    all = p.opened ? '' : p.mimic ? b('open', 'It wakes up now', 'btn-gold') + b('tame', 'Make it an ordinary chest') : b('open', 'Open it', 'btn-gold') + b('put', 'Put something in') + b('gold', 'Set the gold') + b('fill', 'Fill it for me') + (chestSays(p) ? b('empty', 'Empty it') : '') + (p.locked ? b('unlock', 'Unlock it') : b('lock', 'Lock it')) + b('teeth', 'Make it a mimic');
  } else {
    var t = TRAPS[p.kind] || TRAPS.darts; h = t.name; says = t.line + '. ' + trapDice({ kind: TRAPS[p.kind] ? p.kind : 'darts' }) + ' ' + t.type + ', ' + ABILITY[t.save] + ' save, DC ' + p.dc + '. ' + (p.done ? 'It\'s harmless now.' : p.secret ? 'The players can\'t see it.' : 'The players can see it.');
    all = '<div class="chips">' + Object.keys(TRAPS).map(function(k) { return '<button class="chip" aria-pressed="' + (k === p.kind) + '" onclick="thingDo(' + ref + ',\'kind:' + k + '\')">' + TRAPS[k].name + '</button>'; }).join('') + '</div>' + b('dc', 'Change the DC') + (p.done ? b('arm', 'Set it again') : (p.secret ? b('show', 'The players notice it') : b('hide', 'Hide it')) + b('off', 'Make it harmless'));
  }
  popup('door-modal', 420, 1200, '<h3>' + h + '</h3><p class="note" style="margin-bottom:12px;">' + says + '</p><div style="display:grid;gap:8px;">' + all + '</div><div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'door-modal\')">Close</button></div>');
}
function thingDo(id, what) {
  var p = propById(id); if (!p) return shut('door-modal'); var again = function() { renderMap(); syncMapState(); thingMenu(id); };
  if (what === 'put') return askText('What goes in the chest?', { ok: 'Put it in' }, function(v) { if (v) p.loot = (p.loot || []).concat(v); again(); });
  if (what === 'gold') return askText('How much gold?', { value: p.gp || 0, number: true }, function(v) { p.gp = Math.max(0, parseInt(v, 10) || 0); again(); });
  if (what === 'lock') return askText('How hard is the lock?', { value: 15, number: true, ok: 'Lock it' }, function(v) { p.locked = Math.max(1, Math.min(40, parseInt(v, 10) || 15)); delete p.tried; again(); });
  if (what === 'dc') return askText('How hard is it to notice, dodge or disarm?', { value: p.dc, number: true }, function(v) { p.dc = Math.max(1, Math.min(40, parseInt(v, 10) || 13)); again(); });
  if (what === 'open') { shut('door-modal'); if (!p.mimic) snapshotBeforeAction('opening the chest'); return openChest(p); }
  if (what === 'teeth') p.mimic = true; if (what === 'tame') delete p.mimic;
  if (what === 'fill') fillChest(p); if (what === 'empty') { p.loot = []; p.gp = 0; } if (what === 'unlock') { delete p.locked; delete p.tried; }
  if (what === 'show') delete p.secret; if (what === 'hide') p.secret = true; if (what === 'off') { p.done = true; delete p.secret; } if (what === 'arm') { delete p.done; p.secret = true; }
  if (what.indexOf('kind:') === 0) p.kind = what.slice(5); again();
}

// ── A player at a chest, or taking a trap apart ──────────────
function processThing(req) {
  var c = combatants.find(function(o) { return o.id === req.combatantId; }), p = (mapState.props || []).find(function(o) { return o.x === +req.x && o.y === +req.y && /^(chest|trap)$/.test(thingKind(o)) && !o.secret; }); if (!c || c.type !== 'ally' || !p || !mapState.tokens[c.id] || !requireTurn(c)) return;
  var no = function(why, title) { rejectPlayer(c, why, title); }, can = combatantCanAct(c), chest = thingKind(p) === 'chest', how = req.how; if (!can.ok) return no('You can\'t do that: ' + low(can.reason));
  if (chest ? p.opened : p.done) return no(chest ? 'It\'s already open' : 'It\'s already harmless');
  if (!walkUpTo(c, p, chest ? 'the chest' : 'the trap')) return;
  if (chest && !p.locked) return openChest(p, c);
  if (chest && how !== 'pick' && how !== 'force') { p.tried = true; no('You can pick the lock with thieves\' tools, or try to break it open.', 'It\'s locked'); return syncMapState(); }
  var tools = lockBonus(c), dc = chest ? p.locked : p.dc; if ((!chest || how === 'pick') && tools === null) return no('You need thieves\' tools for that');
  var cost = !chest || how === 'pick' ? handCost(c) : 'action'; if (combatActive && !actionAvailable(c, cost)) return no('Already used your action this turn');
  snapshotBeforeAction(c.name + (chest ? ' at the chest' : ' at the trap')); if (combatActive) spendActionFor(c, cost);
  var die = Math.max(1, Math.min(20, parseInt(req.roll, 10) || 1)), total = die + (chest && how === 'force' ? checkBonusFor(c, 'str') : tools) + addTableDice(c, 'check', req.extra), good = total >= dc;
  if (chest) { if (good) { renderCombatants(); return openChest(p, c); } logCombat(c.name + ' couldn\'t get the chest open', 'info', total + ' against ' + dc); no(how === 'pick' ? 'The lock won\'t give.' : 'It holds.', total + ' isn\'t enough'); }
  else if (good) { p.done = true; logCombat(c.name + ' took the trap apart', 'heal', total + ' against ' + dc); no('It can\'t hurt anyone now.', 'Trap disarmed'); }
  else { logCombat(c.name + ' couldn\'t disarm the trap', 'info', total + ' against ' + dc); if (total <= dc - 5) { no('You hear a click.', 'That went wrong'); fireTrap(p, c); } else no('It\'s still set. Nothing happened yet.', total + ' isn\'t enough'); }
  showToast(combatLog[0].text, 'info'); renderCombatants(); renderMap(); syncMapState();
}
