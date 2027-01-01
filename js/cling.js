// ============================================================
// WHAT HANGS ON, SQUEEZES OR SWALLOWS: a stirge on your neck, a cloaker over your face, a chain that
// tightens, a cube you end up inside of. `c.cling = { id, at, ft, drank, face, easy }`: who it hangs on.
// The one underneath has the condition "Clung to" and can pull it off (request wrestle, what: 'pull').
// Also Strength lost to a shadow (`pc.strCut`) and poison that burns every turn (`condMeta.Poisoned.venom`).
// ============================================================
var CLINGS = {
  'Stirge': { does: 'Blood Drain', drinks: '1d4+3', full: 10 },
  'Cloaker': { does: 'Bite', dc: 16, big: 'Large', face: 'Large' },
  'Darkmantle': { does: 'Crush', dc: 13, big: 'Gargantuan', face: 'Medium' }
};
function clingKind(c) { return CLINGS[statsName(c) || baseCreatureName(c.name)]; }
function clungTo(c) { return c && c.cling ? byId(c.cling.id) : null; }
function clingersOn(t) { return combatants.filter(function(c) { return c.cling && c.hp > 0 && String(c.cling.id) === String(t.id); }); }
// A hit that hangs on (from hitExtras)
function hangsOn(c, t, a, result) {
  var K = clingKind(c), tok = mapState.tokens || {}, A = tok[c.id], B = tok[t.id]; if (!K || a.name !== K.does || c.cling || t.hp <= 0) return;
  if (K.big && sizeRank(t) > SIZE_ORDER.indexOf(K.big)) return;
  c.cling = { id: t.id, at: B ? { x: B.x, y: B.y } : null, ft: A && B ? gapFt(A, B) : 5, drank: 0, easy: !K.dc };
  t.conditions = t.conditions || []; if (!hasCond(t, 'Clung to')) t.conditions.push('Clung to');
  if (K.face && result.adv && sizeRank(t) <= SIZE_ORDER.indexOf(K.face) && !hasCond(t, 'Blinded') && sufferCondition(t, 'Blinded')) c.cling.face = true;
  result.notes.push(c.name + ' hangs on' + (c.cling.face ? ' to their face, and ' + t.name + ' can\'t see' : ''));
}
function dropOff(c, line, detail) {
  var t = clungTo(c), k = c.cling; delete c.cling; if (!t) return;
  if (!clingersOn(t).length) dropCond(t, 'Clung to'); if (k.face) dropCond(t, 'Blinded');
  if (line) { logCombat(line, 'info', detail); showToast(line, 'info'); }
}
// Before every redraw: it rides along with whoever it hangs on, and lets go when that makes no sense any more
function tidyClings() {
  var tok = mapState.tokens || {};
  combatants.forEach(function(c) {
    var k = c.cling; if (!k) return; var t = clungTo(c), A = tok[c.id], B = tok[k.id]; if (!t) { delete c.cling; return; }
    if (c.hp <= 0 || t.isDead || t.type !== 'ally' && t.hp <= 0 || !hasCond(t, 'Clung to') || outOfPlay(t) || outOfPlay(c) || !combatantCanAct(c).ok) return dropOff(c);
    if (!A || !B) return; var moved = k.at && (k.at.x !== B.x || k.at.y !== B.y);
    if (gapFt(A, B) > Math.max(5, k.ft)) { if (!moved) return dropOff(c, c.name + ' lets go of ' + t.name); var q = freeNear(B, c); if (q) tok[c.id] = q; }
    k.at = { x: B.x, y: B.y };
  });
  combatants.forEach(function(t) { if (hasCond(t, 'Clung to') && !clingersOn(t).length) dropCond(t, 'Clung to'); });
}
// Hurt that comes with a turn: blood drunk, a grip that squeezes, venom (from turnHurts)
function clingHurts(c) {
  var t = clungTo(c), K = clingKind(c), V = hasCond(c, 'Poisoned') && ((c.condMeta || {}).Poisoned || {}).venom; if (c.hp <= 0) return;
  if (t && K && K.drinks && !t.isDead) hurtLine.push({ title: c.name + ' drinks', note: t.name + ' loses ' + K.drinks + ' HP. It lets go once it has had ' + K.full + '.', dice: K.drinks, type: '', ids: [t.id], say: 'lost blood to ' + c.name, then: function(n) { clingDrank(c.id, n); } });
  if (V && V !== true) hurtLine.push({ title: 'The venom burns ' + c.name, note: V + ' poison at the start of their turn.', dice: V, type: 'poison', ids: [c.id], say: 'was burned by the venom' });
  var g = gripOn(c), h = g && byId(g.by), sq = h && squeeze(h, /(?:takes|loses) \d+ \((\d+d\d+(?: ?\+ ?\d+)?)\) (\w+) damage at the start of each of its turns|at the start of each of the target's turns, the target takes \d+ \((\d+d\d+(?: ?\+ ?\d+)?)\) (\w+)/i);
  if (sq) hurtLine.push({ title: h.name + ' tightens its grip', note: c.name + ': ' + sq.dice + ' ' + sq.type + '.', dice: sq.dice, type: sq.type, ids: [c.id], say: 'was hurt in ' + h.name + '\'s grip' });
  var all = heldBy(c), cr = all.length && squeeze(c, /at the start of each of the [\w ]+'s turns, each target grappled by it takes \d+ \((\d+d\d+(?: ?\+ ?\d+)?)\) (\w+)/i);
  if (cr) hurtLine.push({ title: 'Held by ' + c.name, note: sayNames(all.map(function(x) { return x.name; })) + ': ' + cr.dice + ' ' + cr.type + '.', dice: cr.dice, type: cr.type, ids: all.map(function(x) { return x.id; }), say: 'was hurt in ' + c.name + '\'s grip' });
}
function squeeze(h, re) {
  var hit = null; ((statsFor(h) || {}).actions || []).some(function(a) { var m = /grappl/i.test(a.text || '') && re.exec(a.text); if (m) hit = { dice: (m[1] || m[3]).replace(/ /g, ''), type: low(m[2] || m[4]) }; return m; }); return hit;
}
function clingDrank(id, n) {
  var c = byId(id), K = c && clingKind(c); if (!c || !c.cling) return;
  c.cling.drank += n; if (c.cling.drank >= K.full) dropOff(c, c.name + ' has drunk its fill and lets go');
}
// A player pulls it off, or works free of the cube
function pullLoose(c, req) {
  var can = combatantCanAct(c), on = clingersOn(c)[0], w = hasCond(c, 'Swallowed') && (c.condMeta || {}).Swallowed, dc = on ? clingKind(on).dc || 0 : w && w.out;
  if (!can.ok) return rejectPlayer(c, 'You can\'t: ' + low(can.reason)); if (!on && !dc) return rejectPlayer(c, 'There\'s nothing to pull off');
  snapshotBeforeAction(c.name + ' pulling free'); if (!payWrestle(c, 'escape', 'player')) return;
  var total = Math.max(1, Math.min(20, parseInt(req.roll, 10) || 1)) + checkBonusFor(c, 'str') + addTableDice(c, 'check', req.extra), detail = dc ? total + ' against DC ' + dc : '';
  if (dc && total < dc) { logCombat(c.name + ' couldn\'t get free', 'info', detail); rejectPlayer(c, 'It won\'t let go', 'Not free yet'); }
  else if (on) dropOff(on, c.name + ' pulled ' + on.name + ' off', detail);
  else letOut(c, c.name + ' got out of ' + (byId(w.by) || { name: 'it' }).name);
  wrestleDone();
}
function dmPull(id) {
  var c = byId(id), on = clingersOn(c)[0], dc = on && clingKind(on).dc || ((c.condMeta || {}).Swallowed || {}).out; shut('dm-act-modal');
  askFair(c, brokenRules(c, { name: 'Pulling free', kind: 'other' }), function() {
    if (!dc) return pullLoose(c, { roll: 20 });
    requestRolls(c.name + ' tries to get free', [{ id: 'r', label: c.name, sub: 'Strength, ' + signed(checkBonusFor(c, 'str')) + ', needs ' + dc }], function(r) { pullLoose(c, { roll: r.r }); });
  });
}

// ── Inside a cube, a mound, a worm that bites first ──────────
// o: { dice, type, out (DC to get out with Strength), save }
function gulp(c, t, o) {
  if (!c || hasCond(t, 'Swallowed') || t.isDead) return false; letGo(t); dropCond(t, 'Restrained'); if (!sufferCondition(t, 'Swallowed')) return false;
  t.condMeta = t.condMeta || {}; t.condMeta.Swallowed = { by: c.id, dice: o.dice, type: o.type }; if (o.out) t.condMeta.Swallowed.out = o.out; if (o.save) t.condMeta.Swallowed.save = o.save; return true;
}
(function() {
  var act = function(who, name) { return ((MONSTER_STATS[who] || {}).actions || []).find(function(a) { return a.name === name; }) || {}; }, w = act('Purple Worm', 'Bite'), e = act('Gelatinous Cube', 'Engulf'), wh = act('Water Elemental', 'Whelm');
  delete w.applyCondition; delete w.saveAbility; delete w.saveDC; delete w.swallow; // the save is for being swallowed, see leavesBehind
  delete e.applyCondition; e.leave = { kind: 'gulp', dice: '6d6', type: 'acid', out: 12 };
  wh.leave = { kind: 'hold', dc: 14 };
})();
// A shambling mound wraps itself around whoever it holds
OWN_WAYS['Engulf'] = function(c) {
  var t = heldBy(c).find(function(x) { return sizeRank(x) <= 2; }); if (!t) return 'It has to have hold of somebody first. Two slams on the same one do it';
  return gulp(c, t, { dice: '2d8+4', type: 'bludgeoning', out: 14, save: 'A Constitution save of 14 or more and it does nothing.' }) ? t.name + ' is inside ' + c.name : '';
};
// "If both attacks hit a Medium or smaller target, the target is grappled"
function bothHit(c, t, result) {
  var m = /If both attacks hit an? (\w+) or smaller target, the target is grappled \(escape DC (\d+)\)/.exec((statsFor(c) || {}).multiText || ''), tu = c.turnUsed; if (!m || !tu) return;
  if (tu.hitOnce === t.id && sizeRank(t) <= SIZE_ORDER.indexOf(m[1]) && !gripOn(t) && sufferCondition(t, 'Grappled')) { holdOn(c, t, +m[2]); result.notes.push(t.name + ' is in its grip'); }
  tu.hitOnce = t.id;
}

// ── Strength that drains away ────────────────────────────────
function strengthGone(t, n, say) {
  var pc = heroOf(t), has = pc ? effectiveAbility(pc, 'str') : (((statsFor(t) || {}).ab || [])[0] || 10) - (t.strCut || 0);
  if (n >= has) { dieNow(t); return say(t.name + ' has no strength left, and dies'); }
  if (pc) { pc.strCut = (pc.strCut || 0) + n; recomputePcCombat(pc); } else t.strCut = (t.strCut || 0) + n;
  say(t.name + ' lost ' + n + ' Strength, until a rest', (has - n) + ' left');
}
function strengthBack() { party.forEach(function(pc) { if (pc.strCut) { delete pc.strCut; recomputePcCombat(pc); } }); combatants.forEach(function(c) { delete c.strCut; }); }
