// ============================================================
// DOORS — a door is a prop on the map: { icon: 'door', shut, locked: DC, secret, tried }.
// Shut, it stops people and sight (walls.js counts it as wall). Players tap it to open it.
// `locked` reaches the phones only once somebody tried the handle; `secret` ones look like wall until found.
// ============================================================
function doorAt(x, y) { return (mapState.props || []).find(function(p) { return thingKind(p) === 'door' && p.x === x && p.y === y; }); }
function doorMoved(p) {
  if (carveFogAroundParty()) renderCombatants(); renderMap(); syncMapState(); if (window.cloudSaveNow) window.cloudSaveNow();
}

// ── The DM ───────────────────────────────────────────────────
function doorMenu(id) {
  var p = mapState.props.find(function(o) { return o.id === id; }); if (!p) return;
  var b = function(what, label, gold) { return '<button class="btn ' + (gold ? 'btn-gold' : 'btn-ghost') + '" onclick="doorDo(' + JSON.stringify(id).replace(/"/g, '&quot;') + ',\'' + what + '\')">' + label + '</button>'; };
  popup('door-modal', 400, 1200, '<h3>' + (p.secret ? 'Secret door' : 'Door') + '</h3><p class="note" style="margin-bottom:12px;">' +
    (!p.shut ? 'It\'s open.' : p.locked ? 'It\'s locked. Picking it or breaking it takes a ' + p.locked + '.' : 'It\'s shut, not locked. Players can open it.') + (p.secret ? ' To the players it looks like wall.' : '') + '</p>' +
    '<div style="display:grid;gap:8px;">' + (p.shut ? b('open', 'Open it', true) : b('shut', 'Shut it', true)) + (p.locked ? b('unlock', 'Unlock it') : b('lock', 'Lock it')) + (p.secret ? b('found', 'The players find it') : b('secret', 'Make it secret')) + '</div>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'door-modal\')">Close</button></div>');
}
function doorDo(id, what) {
  var p = mapState.props.find(function(o) { return o.id === id; }); shut('door-modal'); if (!p) return;
  if (what === 'lock') return askText('How hard is the lock?', { value: 15, number: true, ok: 'Lock it', note: '10 is easy, 15 is a decent lock, 20 is a very good one.' }, function(v) { snapshotBeforeAction('locking a door', true); p.locked = Math.max(1, Math.min(40, parseInt(v, 10) || 15)); p.shut = true; delete p.tried; doorMoved(p); });
  if (what === 'shut' && combatants.some(function(c) { var t = mapState.tokens[c.id]; return t && t.x === p.x && t.y === p.y; })) return showToast('Someone is standing in the doorway', 'warn');
  snapshotBeforeAction({ open: 'opening a door', shut: 'shutting a door', unlock: 'unlocking a door', secret: 'hiding a door', found: 'showing a door' }[what], true);
  if (what === 'open') { p.shut = false; delete p.secret; }
  if (what === 'shut' || what === 'secret') p.shut = true;
  if (what === 'unlock') { delete p.locked; delete p.tried; }
  if (what === 'secret') p.secret = true;
  if (what === 'found') { delete p.secret; logCombat('The party found a secret door', 'info'); }
  doorMoved(p);
}

// ── Walking up to something on the map ───────────────────────
// In a fight you have to be next to it already. Between fights you simply go there. false: you didn't make it
function walkUpTo(c, p, what) {
  var at = mapState.tokens[c.id]; if (dmDistFt(at, p) <= 5 && (thingKind(p) === 'door' || !wallIn(at, p))) return true;
  if (combatActive) { rejectPlayer(c, 'Get next to ' + what + ' first'); return false; }
  var W = walkFrom(mapState, at, 1e9, whoWalks(c), combatants.filter(function(o) { return !isSecret(o, mapState); })), spots = Object.keys(W).filter(function(k) { return k !== 'back'; }).map(function(k) { var q = k.split(','); return { x: +q[0], y: +q[1], ft: W[k] }; })
    .filter(function(q) { return Math.abs(q.x - p.x) + Math.abs(q.y - p.y) === 1 && !wallIn(q, p); }).sort(function(a, b) { return a.ft - b.ft; }), spot = spots.find(function(q) { return openSquare(q.x, q.y, c); });
  // A friend in the way: stand as close behind them as you can and reach past
  var pal = !spot && spots.length && combatants.some(function(o) { var t = mapState.tokens[o.id]; return t && o.type === 'ally' && t.x === spots[0].x && t.y === spots[0].y; });
  if (pal) {
    var V = walkFrom(mapState, spots[0], 20), back = Object.keys(V).filter(function(k) { return k !== 'back'; }).sort(function(a, b) { return V[a] - V[b]; }).map(function(k) { var q = k.split(','); return { x: +q[0], y: +q[1] }; }), i = back.findIndex(function(q) { return q.x === at.x && q.y === at.y; });
    spot = back.find(function(q, n) { return i >= 0 && n >= i ? q.x === at.x && q.y === at.y : W[q.x + ',' + q.y] !== undefined && openSquare(q.x, q.y, c) && !trapAt(q); }); if (spot && spot.x === at.x && spot.y === at.y) return true;
  }
  if (!spot) { rejectPlayer(c, spots.length ? 'Someone is standing in front of ' + what : 'There\'s no way to ' + what + ' from here'); return false; }
  processPlayerMove({ combatantId: c.id, x: spot.x, y: spot.y }, true); at = mapState.tokens[c.id]; return at.x === spot.x && at.y === spot.y; // something may have stopped them on the way
}

// ── A player at the door ─────────────────────────────────────
// Dexterity, plus proficiency for those trained with thieves' tools. null without the tools
function lockBonus(c) {
  var pc = heroOf(c) || party.find(function(p) { return p.name === c.name; }); if (!pc || !(pc.inventory || []).some(function(i) { return /thie(f|ves)\W*s?\W+tools|lock ?picks/i.test(i.name); })) return null;
  return checkBonusFor(c, 'dex') + (classLv(pc, 'Rogue') ? getProfBonus(pc.level || 1) : 0);
}
// req: { x, y, how: '' (the handle) | 'pick' | 'force', roll, extra }
function processDoor(req) {
  var c = combatants.find(function(o) { return o.id === req.combatantId; }), p = doorAt(+req.x, +req.y); if (!c || c.type !== 'ally' || !mapState.tokens[c.id] || !p || p.secret || !requireTurn(c)) return;
  var no = function(why, title) { rejectPlayer(c, why, title); }, can = combatantCanAct(c), how = req.how; if (!can.ok) return no('You can\'t do that: ' + low(can.reason));
  if (!walkUpTo(c, p, 'the door')) return;
  if (!p.shut) {
    if (combatants.some(function(o) { var t = mapState.tokens[o.id]; return t && t.x === p.x && t.y === p.y; })) return no('Someone is in the doorway');
    p.shut = true; logCombat(c.name + ' shut a door', 'info'); return doorMoved(p);
  }
  if (p.ours && p.locked) { p.shut = false; logCombat(c.name + ' opened a door', 'info'); return doorMoved(p); } // their own Arcane Lock
  if (p.locked && how !== 'pick' && how !== 'force') { p.tried = true; no('You can pick the lock with thieves\' tools, or try to break it down.', 'It\'s locked'); logCombat(c.name + ' found a locked door', 'info'); renderMap(); return syncMapState(); }
  if (p.locked) {
    var tools = lockBonus(c); if (how === 'pick' && tools === null) return no('You need thieves\' tools for that');
    var cost = how === 'pick' ? handCost(c) : 'action'; if (combatActive && !actionAvailable(c, cost)) return no('Already used your action this turn');
    snapshotBeforeAction(c.name + ' at a locked door', true); if (combatActive) spendActionFor(c, cost);
    var die = Math.max(1, Math.min(20, parseInt(req.roll, 10) || 1)), total = die + (how === 'pick' ? tools : checkBonusFor(c, 'str')) + addTableDice(c, 'check', req.extra), good = total >= p.locked, dc = p.locked;
    if (!good) { logCombat(c.name + (how === 'pick' ? ' couldn\'t pick the lock' : ' couldn\'t break the door down'), 'info', total + ' against ' + dc); showToast(combatLog[0].text, 'info'); no(how === 'pick' ? 'The lock won\'t give.' : 'It shakes, but it holds.', total + ' isn\'t enough'); return renderCombatants(); }
    delete p.locked; delete p.tried; logCombat(c.name + (how === 'pick' ? ' picked the lock' : ' broke the door down'), 'heal', total + ' against ' + dc);
  } else logCombat(c.name + ' opened a door', 'info');
  var hid = combatants.filter(function(o) { return o.type === 'enemy' && o.hp > 0 && !o.hidden && isSecret(o, mapState); });
  p.shut = false; carveFogAroundParty(); var met = hid.filter(function(o) { return !isSecret(o, mapState); });
  if (met.length) { var saw = sayWho(met, true); no(cap(saw), 'Behind the door'); logCombat('Behind it: ' + saw, 'info'); }
  showToast(combatLog[met.length ? 1 : 0].text, 'info'); renderCombatants(); doorMoved(p);
}
