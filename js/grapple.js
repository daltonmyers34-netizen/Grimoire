// ============================================================
// HANDS ON — grab, shove, drag along, break free.
// A contest: Athletics against the other one's Athletics or Acrobatics, a tie
// changes nothing. Heroes roll on their phones, everyone else in the DM's roll box.
// `condMeta.Grappled = { by, dc }`: who holds them, or the number a monster's grip asks for.
// ============================================================
var SIZE_ORDER = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan'];
function sizeRank(c) { var i = SIZE_ORDER.indexOf(cap(low(c.size || (statsFor(c) || {}).size || ''))); return i < 0 ? 2 : i; }
function byId(id) { return combatants.find(function(x) { return String(x.id) === String(id); }); }
function gripOn(c) { return (c.conditions || []).indexOf('Grappled') >= 0 && c.condMeta && c.condMeta.Grappled || null; }
function heldBy(c) { return combatants.filter(function(t) { var g = gripOn(t); return g && String(g.by) === String(c.id); }); }
function apartFt(a, b) { var p = (mapState.tokens || {})[a.id], q = (mapState.tokens || {})[b.id]; return p && q ? gapFt(p, q) : 0; }
// A grip holds as far as the arm that made it: a roper's tendril 50 ft, a hand 5
function gripFt(c) {
  return ((statsFor(c) || {}).actions || []).concat(c.actions || []).reduce(function(n, a) { return a.kind === 'attack' && (/^(Grappled|Restrained)$/.test(a.applyCondition || '') || /grappled/i.test(a.text || '')) ? Math.max(n, parseInt(a.range) || 5) : n; }, 5);
}
function bestWrestle(c) { return checkBonusFor(c, 'acrobatics') > checkBonusFor(c, 'athletics') ? 'acrobatics' : 'athletics'; }

// ── A player tries it ────────────────────────────────────────
function processWrestle(req) {
  var c = byId(req.combatantId), t = byId(req.targetId), what = req.what; if (!c || c.type !== 'ally' || !requireTurn(c)) return;
  if (what === 'release') { heldBy(c).forEach(function(x) { letGo(x, c.name + ' let go of ' + x.name); }); return wrestleDone(); }
  if (what === 'pull') return pullLoose(c, req);
  if (what === 'escape') t = c;
  if (!t || ['grapple', 'down', 'push', 'escape'].indexOf(what) < 0) return;
  var no = cantWrestle(c, t, what); if (no) return rejectPlayer(c, no);
  var roll = Math.max(1, Math.min(20, parseInt(req.roll, 10) || 1));
  snapshotBeforeAction(c.name + (what === 'escape' ? ' breaking free' : what === 'grapple' ? ' grabbing ' + t.name : ' shoving ' + t.name));
  if (req.asBonus && quickWrestle(c, what)) { if (combatActive && !actionAvailable(c, 'bonus')) { dropSnapshot(); return rejectPlayer(c, 'Already used your bonus action this turn'); } if (combatActive) spendActionFor(c, 'bonus'); }
  else if (!payWrestle(c, what, 'player')) return;
  contest(c, t, what, roll + checkBonusFor(c, what === 'escape' ? bestWrestle(c) : 'athletics') + addTableDice(c, 'check', req.extra));
}
function cantWrestle(c, t, what) {
  var can = combatantCanAct(c); if (!can.ok) return 'You can\'t: ' + low(can.reason);
  if (what === 'escape') return gripOn(c) || (c.conditions || []).indexOf('Grappled') >= 0 ? '' : 'Nobody is holding you';
  if (t.id === c.id || t.hp <= 0) return 'Pick someone else';
  if (apartFt(c, t) > 5) return t.name + ' is too far away';
  if (sizeRank(t) > sizeRank(c) + 1) return t.name + ' is far too big for that';
  if (what === 'grapple' && (t.conditions || []).indexOf('Grappled') >= 0) return t.name + ' is already held';
  return '';
}
// Grabbing and shoving replace one attack. Breaking free takes the action.
function payWrestle(c, what, source) {
  if (what !== 'escape') return payFor(c, { kind: 'attack', name: 'Grapple' }, source) !== false;
  if (combatActive && !actionAvailable(c, 'action')) { if (source === 'player') { rejectPlayer(c, 'Already used your action this turn'); dropSnapshot(); return false; } }
  if (combatActive) spendActionFor(c, 'action');
  return true;
}

// ── The other side rolls ─────────────────────────────────────
function contest(c, t, what, total) {
  var grip = what === 'escape' ? gripOn(c) || {} : null, other = grip ? byId(grip.by) : t;
  if (grip && !(other && other.type === 'ally') && grip.dc) return settle(c, t, what, total < grip.dc, total + ' against DC ' + grip.dc);
  if (grip && !other) { // held by something the app doesn't know about
    renderCombatants(); return askText('How hard is it for ' + c.name + ' to break free?', { number: true, value: 13, ok: 'That\'s the DC', note: c.name + ' got ' + total + '.' }, function(v) { settle(c, t, what, total < (parseInt(v, 10) || 13), total + ' against DC ' + v); });
  }
  if (!combatantCanAct(other).ok) return settle(c, t, what, false, other.name + ' can\'t resist');
  var key = grip ? 'athletics' : bestWrestle(other), title = c.name + (what === 'grapple' ? ' tries to grab ' + other.name : what === 'escape' ? ' tries to break free' : ' tries to shove ' + other.name);
  logCombat(title, 'info', total + ' on Athletics' + (grip ? ' or Acrobatics' : ''));
  if (other.type === 'ally' && party.some(function(p) { return p.name === other.name; })) {
    return promptCheck(other, key, total, { label: checkLabel(key) + (grip ? ' to hold on to ' + c.name : ' to resist ' + c.name), source: title, contest: { by: c.id, on: t.id, what: what, total: total } });
  }
  renderCombatants();
  requestRolls(title, [{ id: 'r', label: other.name, sub: checkLabel(key) + ', ' + signed(checkBonusFor(other, key)) + ', needs ' + total }], function(r) {
    var n = (parseInt(r.r, 10) || 1) + checkBonusFor(other, key); settle(c, t, what, n >= total, total + ' against ' + n);
  });
}
// A hero's phone answered (from resolveCheckOutcome)
function contestAnswered(k, passed, total) {
  if (k.hide) { if (byId(k.hide)) hideAnswered(byId(k.hide), total); return; }
  if (k.counter) { var f = _countering; _countering = null; if (f) f(passed, total); return; }
  var c = byId(k.by), t = byId(k.on); if (k.what === 'body') { if (!c || !t) return; if (passed) { logCombat(t.name + ' kept ' + c.name + ' out of their head', 'info', total + ' against ' + k.total); showToast(t.name + ' keeps it out', 'info'); } else stealBody(c, t); renderCombatants(); renderMap(); return; }
  if (c && t) settle(c, t, k.what, passed, k.total + ' against ' + total); }

function settle(c, t, what, resisted, detail) {
  var say = function(text, type) { logCombat(text, type || 'info', detail); showToast(text, resisted ? 'info' : 'success'); if (resisted && c.type === 'ally') rejectPlayer(c, text); };
  if (resisted) say(what === 'escape' ? c.name + ' couldn\'t break free' : what === 'grapple' ? t.name + ' slipped out of ' + c.name + '\'s hands' : t.name + ' stood firm against ' + c.name);
  else if (what === 'escape') letGo(c, c.name + ' broke free', detail);
  else if (what === 'grapple') { if (sufferCondition(t, 'Grappled')) { holdOn(c, t); say(c.name + ' grabbed ' + t.name, 'damage'); } }
  else if (what === 'down') { if (sufferCondition(t, 'Prone')) say(c.name + ' knocked ' + t.name + ' to the ground', 'damage'); }
  else pushBack(c, t, say);
  wrestleDone();
}
function wrestleDone() { renderCombatants(); renderMap(); if (window.cloudSaveNow) window.cloudSaveNow(); }

// ── Holding ──────────────────────────────────────────────────
function holdOn(c, t, dc) {
  t.condMeta = t.condMeta || {}; t.condMeta.Grappled = Object.assign({}, t.condMeta.Grappled, { by: c.id }, dc ? { dc: dc } : {});
  if (c.type === 'ally' && (c.conditions = c.conditions || []).indexOf('Grappling') < 0) c.conditions.push('Grappling');
}
function letGo(t, line, detail) {
  var g = gripOn(t); if (g && g.tight) dropCond(t, 'Restrained');
  t.conditions = (t.conditions || []).filter(function(x) { return x !== 'Grappled'; }); if (t.condMeta) delete t.condMeta.Grappled;
  if (line) { logCombat(line, 'info', detail); showToast(line, 'info'); }
}
// Grips that no longer make sense: the holder is down, gone, helpless or somewhere else
function tidyGrips() {
  combatants.forEach(function(t) {
    var g = gripOn(t); if (!g || !g.by) return; var c = byId(g.by);
    if (!c || c.hp <= 0 || t.hp <= 0 || !combatantCanAct(c).ok && !muddled(c) || apartFt(c, t) > Math.max(10, gripFt(c))) letGo(t, t.hp > 0 ? t.name + ' is free again' : '');
  });
  combatants.forEach(function(c) { if ((c.conditions || []).indexOf('Grappling') >= 0 && !heldBy(c).length) c.conditions = c.conditions.filter(function(x) { return x !== 'Grappling'; }); });
}
// Whoever you hold comes along when you walk
function dragAlong(c, from) {
  var at = mapState.tokens[c.id]; if (!at || !from) return;
  heldBy(c).forEach(function(t) {
    if (apartFt(c, t) <= gripFt(c)) return; var best = null;
    for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
      var x = at.x + dx, y = at.y + dy; if (!dx && !dy || !openSquare(x, y, t)) continue;
      if (gorgeAt(mapState, x) && !gorgeOnBridge(mapState, x, y)) continue;
      var d = Math.abs(x - from.x) + Math.abs(y - from.y); if (!best || d < best.d) best = { x: x, y: y, d: d };
    }
    if (best) mapState.tokens[t.id] = { x: best.x, y: best.y };
  });
}
function openSquare(x, y, t) {
  return x >= 0 && y >= 0 && x < mapState.cols && y < mapState.rows && !placeSolid(mapState, x, y) && (mapState.walls || []).concat(shutDoors(mapState)).indexOf(x + ',' + y) < 0 &&
    !combatants.some(function(o) { var p = mapState.tokens[o.id]; return o.id !== t.id && o.hp > 0 && !hasCond(o, 'Away') && p && p.x === x && p.y === y; });
}

// ── Shoving ──────────────────────────────────────────────────
function pushBack(c, t, say) {
  var a = mapState.tokens[c.id], b = mapState.tokens[t.id]; if (!a || !b) return say(c.name + ' pushed ' + t.name + ' back 5 ft', 'damage');
  var x = b.x + Math.sign(b.x - a.x), y = b.y + Math.sign(b.y - a.y);
  if (!openSquare(x, y, t)) return say(c.name + ' shoved ' + t.name + ', but there was nowhere to go');
  mapState.tokens[t.id] = { x: x, y: y }; t.flung = (t.flung || 0) + 1;
  if (gorgeAt(mapState, x) && !gorgeOnBridge(mapState, x, y) && !gorgeBroken(stageCuts())) return overTheEdge(c, say);
  say(c.name + ' pushed ' + t.name + ' back 5 ft', 'damage'); zoneWalk(t, b, [{ x: x, y: y }], true);
}

// ── The DM does it ───────────────────────────────────────────
function dmWrestle(id, what, sure) {
  var c = byId(id); if (!c) return;
  if (!sure) return askFair(c, brokenRules(c, what === 'escape' ? { name: 'Breaking free', kind: 'other' } : { name: 'Grapple', kind: 'attack' }), function() { dmWrestle(id, what, true); });
  if (what === 'escape') return dmWrestleRoll(id, id, what);
  var near = combatants.filter(function(t) { return t.id !== c.id && t.hp > 0 && t.type !== c.type && apartFt(c, t) <= 5; });
  popup('dm-act-modal', 440, 2600, '<h3>' + (what === 'grapple' ? 'Grab' : 'Shove') + ' who?</h3>' + (near.map(function(t) {
    var big = sizeRank(t) > sizeRank(c) + 1 ? 'Too big' : '', go = function(k) { return 'dmWrestleRoll(' + c.id + ',' + t.id + ',\'' + k + '\')'; };
    return what === 'grapple' ? '<button class="pick-row" onclick="' + go('grapple') + '"><b class="' + (t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(t.name) + '</b><span>' + big + '</span></button>'
      : '<div class="item-row"><b class="grow ' + (t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(t.name) + (big ? '<small>' + big + '</small>' : '') + '</b><button class="btn btn-ghost btn-sm" onclick="' + go('down') + '">Knock down</button><button class="btn btn-ghost btn-sm" onclick="' + go('push') + '">Push back 5 ft</button></div>';
  }).join('') || '<div class="note">Nobody is within 5 ft.</div>') + '<div class="modal-btns"><button class="btn btn-ghost" onclick="dmOpenActMenu(' + id + ')">Back</button></div>');
}
function dmWrestleRoll(id, on, what) {
  var c = byId(id), t = byId(on), key = what === 'escape' ? bestWrestle(c) : 'athletics'; if (!c || !t) return; shut('dm-act-modal');
  requestRolls(c.name + (what === 'escape' ? ' tries to break free' : what === 'grapple' ? ' grabs at ' + t.name : ' shoves ' + t.name), [{ id: 'r', label: c.name, sub: checkLabel(key) + ', ' + signed(checkBonusFor(c, key)) }], function(r) {
    snapshotBeforeAction(c.name + (what === 'escape' ? ' breaking free' : what === 'grapple' ? ' grabbing ' + t.name : ' shoving ' + t.name));
    payWrestle(c, what, 'dm'); contest(c, t, what, (parseInt(r.r, 10) || 1) + checkBonusFor(c, key));
  });
}

// ── Attacks that need a good grip first ──────────────────────
// A vampire's bite, a succubus' kiss: only on somebody it holds, or who can't or won't fight it off. By creature and action
var NEEDS_GRIP = [
  [/^Vampire( Spawn)?$/, /^Bite$/, 'held charmed weak', 'only bites somebody it holds, somebody restrained or helpless, or somebody it has charmed'],
  [/^(Succubus|Incubus)$/, /^Draining Kiss$/, 'charmed', 'can only kiss somebody who\'s charmed or lets it happen'],
  [/^Chuul$/, /^Tentacles$/, 'held', 'only does this to somebody in its pincers'], [/^Otyugh$/, /^Tentacle Slam$/, 'held', 'only slams people it holds'],
  [/^Kraken$/, /^Fling$/, 'held', 'only throws people it holds'], [/^Shambling Mound$/, /^Engulf$/, 'held', 'only swallows up somebody it holds'],
  [/^Mind Flayer/, /^Extract Brain$/, 'both', 'needs somebody it holds who can\'t fight back']
];
// '' when it can, or why it can't
function whyNotThem(c, a, t) {
  if (a.kind !== 'heal' && charmedBy(c, t)) return c.name + ' is charmed and won\'t hurt ' + t.name + '.';
  if (/ Ray$/.test(a.name) && t && c && !a.spell && inField(mapState.tokens[t.id])) return t.name + ' stands ' + fieldSays(mapState.tokens[t.id]) + ', and the rays are magic too.';
  if (a.spell && wontWork(a.name, t)) return wontWork(a.name, t); if (a.spell && c && t && keptOut(c, a.name, a.from || a.level || 0, t)) return keptOut(c, a.name, a.from || a.level || 0, t);
  if (c && t && clungTo(c) && a.kind === 'attack') { if (clungTo(c) !== t) return c.name + ' is hanging on to ' + clungTo(c).name + '.'; if (clingKind(c).drinks) return c.name + ' drinks at the start of its turn. It doesn\'t attack while it hangs on.'; }
  if (t && (a.leave || {}).kind === 'rust' && !feelersFind(t)) return t.name + ' has nothing on them that rusts.';
  if (!c || !t || c.type === t.type || shapeOf(c)) return ''; var who = statsName(c) || baseCreatureName(c.name), rule = NEEDS_GRIP.find(function(r) { return r[0].test(who) && r[1].test(a.name); }); if (!rule) return '';
  var held = !!gripOn(t) && String(gripOn(t).by) === String(c.id), weak = hasCond(t, 'Restrained') || !combatantCanAct(t).ok, w = rule[2];
  return (w === 'both' ? held && !combatantCanAct(t).ok : held && /held/.test(w) || hasCond(t, 'Charmed') && /charmed/.test(w) || weak && /weak/.test(w)) ? '' : c.name + ' ' + rule[3] + '.';
}
// Why an action has nobody to choose, when it's not the distance: "Only bites somebody it holds…"
function gripRule(c, a) {
  if (shapeOf(c)) return ''; var who = statsName(c) || baseCreatureName(c.name), rule = NEEDS_GRIP.find(function(r) { return r[0].test(who) && r[1].test(a.name); }); if (!rule) return '';
  var foes = combatants.filter(function(t) { return t.type !== c.type && t.type !== 'neutral' && t.hp > 0; }); return foes.length && foes.every(function(t) { return whyNotThem(c, a, t); }) ? cap(rule[3]) : '';
}
// "Instead of dealing damage, it can grapple the target": what's the number to break free, or 0
function grabDC(c, a, t) { return a.kind === 'attack' && /nstead of dealing damage[^.]*grapple/.test(actText(c, a)) && !hasCond(t, 'Grappled') ? escapeDC(c, a) : 0; }
function grabOnly(a) { return Object.assign({}, a, { noDamage: true, applyCondition: 'Grappled' }); }
function dmGrabInstead(id, tid, i, roll) {
  var a = (window.__dmActActions || [])[i]; if (!a) return; shut('dm-hit-modal');
  resolveCombatAction(id, tid, grabOnly(a), { roll: roll, source: 'dm', damageRoll: 0 }); dmNextAttack(id);
}
