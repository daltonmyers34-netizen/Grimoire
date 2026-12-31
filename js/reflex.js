// ============================================================
// REACTIONS besides Shield and Rebuke on the phones: a knight parries, a mage throws up a
// Shield, a jelly splits in two, a monk bats an arrow away, a bard's word takes the edge off a blow.
// ============================================================

// ── A creature that's about to be hit ────────────────────────
// The DM gets asked before the player rolls damage. `go` runs once that's settled.
var _parry = null; // { id, n }: extra AC against this one attack (conditionACMod)
function foeAnswers(by, t, a, roll, total, go) {
  if (!combatActive || !t || t.type === 'ally' || t.reactionUsed || t.hp <= 0 || roll === 20 || a.auto || !combatantCanAct(t).ok || shapeOf(t)) return false;
  var ac = (t.ac || 10) + conditionACMod(t), list = [], s = statsFor(t) || {}, melee = !a.spell && (a.melee || !(parseInt(a.range, 10) > 15)) && apartFt(by, t) <= 15;
  var p = melee && canSee(t, by) && (s.reactions || []).find(function(r) { return r.name === 'Parry'; }), n = p && parseInt((/adds (\d+)/.exec(p.text) || [])[1], 10), sh = !silenced(t) && monsterSpells(t).find(function(x) { return x.name === 'Shield'; });
  if (n && total >= ac && total < ac + n) list.push({ name: 'Parry', n: n, text: signed(n) + ' AC against this one attack' });
  if (sh && !spentWhy(t, sh) && total >= ac && total < ac + 5) list.push({ name: 'Shield', n: 5, a: sh, text: '+5 AC until its next turn. ' + (sh.slot ? slotsLeft(t, sh.slot) + ' slots of that level left' : 'It can do this any time') });
  if (!list.length) return false;
  if (by.type === 'ally') holdOnFor(by.id);
  popup('answer-modal', 420, 2750, '<h3>' + esc(t.name) + ' is about to be hit</h3><p class="note" style="margin-bottom:14px;">' + esc(by.name) + '\'s ' + total + ' beats AC ' + ac + '. ' + esc(t.name) + ' can still make it miss with its reaction.</p>' +
    list.map(function(o, i) { return '<button class="pick-row" data-answer="' + i + '"><b>' + o.name + '</b><span>' + esc(o.text) + '</span></button>'; }).join('') + '<div class="modal-btns"><button class="btn btn-gold" data-answer="no">Take the hit</button></div>', function() {});
  document.querySelectorAll('#answer-modal [data-answer]').forEach(function(b) { b.onclick = function() {
    var o = list[+b.dataset.answer]; shut('answer-modal'); dmHolds = 0; if (!o) return go(false);
    _parry = { id: t.id, n: o.n }; try { go(true); } finally { _parry = null; }
    t = byId(t.id); if (!t) return; t.reactionUsed = true; if (o.a) { markUsed(t, o.a); sufferCondition(t, 'Shielded', {}); }
    logCombat(t.name + (o.a ? ' cast Shield' : ' parried'), 'info'); if (window.lastActionResult) (window.lastActionResult.notes = window.lastActionResult.notes || []).push(t.name + (o.a ? ' cast Shield' : ' parried it'));
    renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
  }; });
  return true;
}

// ── Puddings and jellies ─────────────────────────────────────
function splitMark(t, type) { if (/^(lightning|slashing)$/.test(low(type)) && t.type !== 'ally' && ((statsFor(t) || {}).reactions || []).some(function(r) { return r.name === 'Split'; })) t.splitNow = true; }
function tidySplits() {
  combatants.filter(function(c) { return c.splitNow; }).forEach(function(c) {
    delete c.splitNow; if (c.hp < 10 || sizeRank(c) < 2 || shapeOf(c)) return;
    var half = Math.floor(c.hp / 2), size = SIZE_ORDER[sizeRank(c) - 1], at = mapState.tokens[c.id], was = c.name, up = combatants[currentTurn]; c.hp = c.maxHp = half; c.size = size;
    var n = addCreature({ name: baseCreatureName(c.name), base: c.base, type: c.type, hp: half, maxHp: half, ac: c.ac, size: size, init: c.init, cr: c.cr, look: c.look, hidden: c.hidden, half: true, loot: [], creatureType: c.creatureType, knownDefs: (c.knownDefs || []).slice() }, { batch: true });
    combatants.splice(combatants.indexOf(n), 1); combatants.splice(combatants.indexOf(c) + 1, 0, n); if (up) currentTurn = combatants.indexOf(up);
    var q = at && freeNear(at, n, c); if (q) mapState.tokens[n.id] = q;
    logCombat(was + ' splits in two', 'damage', half + ' HP each'); showToast(was + ' splits in two, ' + half + ' HP each', 'warn'); renderMap(); syncMapState();
  });
}

// ── Heroes ───────────────────────────────────────────────────
// What the hurt hero can do about it, next to Shield and the rest
function moreOffers(t, pc, result, a) {
  var out = [], bow = result.hit && !a.spell && result.amount > 0 && (!a.melee && (parseInt(a.range, 10) || 5) > 15 || a.thrown && a.flew);
  if (bow && knows(pc, 'Deflect Missiles')) out.push({ spell: 'Deflect Missiles', dice: '1d10' + signed(hMod(effectiveAbility(pc, 'dex')) + heroLv(pc)), type: '', go: 'Bat it away', desc: 'Take 1d10' + signed(hMod(effectiveAbility(pc, 'dex')) + heroLv(pc)) + ' less' });
  return out;
}
// A bard nearby can spend an inspiration die on it. Asked only when the hurt one has no answer of their own
function bardOffer(t, result, by) {
  if (!result.hit || !combatActive || by.type === 'ally') return null;
  var bard = combatants.find(function(x) { var pc = x !== t && heroOf(x), p = mapState.tokens[x.id], q = mapState.tokens[by.id]; return pc && x.hp > 0 && !x.reactionUsed && combatantCanAct(x).ok && !shapeOf(x) && !silenced(x) && canSee(x, by) && knows(pc, 'Cutting Words') && usesLeft(pc, 'bardic') && (!p || !q || gapFt(p, q) <= 60) && !(by.conditionImmune || []).some(function(i) { return low(i) === 'charmed'; }); });
  if (!bard) return null; var die = 'd' + bardDie(heroOf(bard)), by1 = result.total - result.targetAC + 1, out = [];
  if (result.roll !== 20 && by1 <= +die.slice(1)) out.push({ spell: 'Cutting Words', dice: '1' + die, type: '', go: 'Say it', need: by1, desc: 'Take 1' + die + ' off the attack. ' + (by1 > 1 ? by1 + ' or more makes it miss' : 'Any number makes it miss') });
  else if (result.amount > 0) out.push({ spell: 'Cutting Words', dice: '1' + die, type: '', go: 'Say it', desc: 'Take 1' + die + ' off the damage' });
  return out.length ? { bard: bard, offers: out } : null;
}
function bardDie(pc) { var l = heroLv(pc); return l >= 15 ? 12 : l >= 10 ? 10 : l >= 5 ? 8 : 6; }
// The answer from the phone. true when it was one of these
function moreReactions(req, P, me, pc) {
  var o = (P.offers || []).find(function(x) { return x.spell === req.spell; }), hurt = P.hurtId ? byId(P.hurtId) : me; if (!o || !hurt || ['Deflect Missiles', 'Cutting Words'].indexOf(o.spell) < 0) return false;
  var typed = parseInt(req.damage, 10), n = typed > 0 ? Math.min(diceMax(o.dice), typed) : rollDiceExpr(o.dice).total, less = o.need ? (n >= o.need ? P.amount : 0) : Math.min(P.amount, n), word = o.spell === 'Cutting Words';
  if (word) spendUse(pc, 'bardic'); if (less) restoreAfterReaction(hurt, P, less);
  var said = word ? me.name + ' threw ' + P.attackerName + ' off with a cutting word. ' + (o.need ? less ? 'It misses ' + hurt.name : 'It still hits ' + hurt.name : hurt.name + ' takes ' + less + ' less') : me.name + (less >= P.amount ? ' caught it' : ' knocked it aside and took ' + less + ' less');
  logCombat(said, less ? 'heal' : 'info', o.dice + ' came up ' + n); showToast(said, 'success');
  window.lastActionResult = { id: uniqueId(), kind: 'spell', caster: me.name, spellName: o.spell, slotLevel: 0, targets: [], notes: [said], ts: new Date().toISOString() };
  return true;
}
