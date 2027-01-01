// ============================================================
// REACTIONS besides Shield and Rebuke on the phones: a knight parries, a mage throws up a
// Shield, a jelly splits in two, a monk bats an arrow away, a bard's word takes the edge off a blow.
// ============================================================

// ── A creature that's about to be hit ────────────────────────
// The DM gets asked before the player rolls damage. `go` runs once that's settled.
var _parry = null; // { id, n }: extra AC against this one attack (conditionACMod)
function answerOf(t, name) { var s = shapeOf(t) ? null : statsFor(t); return s && (s.reactions || []).concat(s.traits || []).find(function(r) { return r.name.indexOf(name) === 0; }); }
function foeAnswers(by, t, a, roll, total, go) {
  if (!combatActive || !t || t.type === 'ally' || t.reactionUsed || t.hp <= 0 || a.auto || !combatantCanAct(t).ok || shapeOf(t)) return false;
  var ac = (t.ac || 10) + conditionACMod(t), list = [], s = statsFor(t) || {}, melee = !a.spell && (a.melee || !(parseInt(a.range, 10) > 15)) && apartFt(by, t) <= 15;
  var crit = roll === 20, p = !crit && melee && canSee(t, by) && answerOf(t, 'Parry'), n = p && parseInt((/adds (\d+)/.exec(p.text) || [])[1], 10), sh = !crit && !silenced(t) && monsterSpells(t).find(function(x) { return x.name === 'Shield'; });
  if (n && total >= ac && total < ac + n) list.push({ name: 'Parry', n: n, text: signed(n) + ' AC against this one attack' });
  if (sh && !spentWhy(t, sh) && total >= ac && total < ac + 5) list.push({ name: 'Shield', n: 5, a: sh, text: '+5 AC until its next turn. ' + (sh.slot ? slotsLeft(t, slotFor(t, sh.slot)) + ' slots of that level left' : 'It can do this any time') });
  if (answerOf(t, 'Shove a Goblin') && canSee(t, by)) combatants.filter(function(x) { return x !== t && x !== by && x.type === t.type && x.hp > 0 && /goblin/i.test(statsName(x) || x.name) && apartFt(x, t) <= 5; }).slice(0, 3).forEach(function(x) { list.push({ name: 'Pull ' + x.name + ' in front', other: x.id, text: 'They swap places, and ' + x.name + ' gets hit instead' }); });
  if (!list.length) return false;
  if (by.type === 'ally') holdOnFor(by.id);
  popup('answer-modal', 420, 2750, '<h3>' + esc(t.name) + ' is about to be hit</h3><p class="note" style="margin-bottom:14px;">' + esc(by.name) + '\'s ' + total + ' beats AC ' + ac + '. ' + esc(t.name) + ' can still do something about it with its reaction.</p>' +
    list.map(function(o, i) { return '<button class="pick-row" data-answer="' + i + '"><b>' + o.name + '</b><span>' + esc(o.text) + '</span></button>'; }).join('') + '<div class="modal-btns"><button class="btn btn-gold" data-answer="no">Take the hit</button></div>', function() {});
  document.querySelectorAll('#answer-modal [data-answer]').forEach(function(b) { b.onclick = function() {
    var o = list[+b.dataset.answer]; shut('answer-modal'); dmHolds = 0; if (!o) return go(false);
    if (o.other) {
      var x = byId(o.other), T = mapState.tokens, p = T[t.id]; t = byId(t.id); if (!x || !t) return go(false); if (p && T[x.id]) { T[t.id] = T[x.id]; T[x.id] = p; }
      t.reactionUsed = true; logCombat(t.name + ' pulled ' + x.name + ' in front of it', 'info'); renderCombatants(); renderMap(); return go(true, x);
    }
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
function moreOffers(t, pc, result, a, by) {
  var out = [], bow = result.hit && !a.spell && result.amount > 0 && (!a.melee && (parseInt(a.range, 10) || 5) > 15 || a.thrown && a.flew);
  if (bow && knows(pc, 'Deflect Missiles')) out.push({ spell: 'Deflect Missiles', dice: '1d10' + signed(hMod(effectiveAbility(pc, 'dex')) + heroLv(pc, 'Monk')), type: '', go: 'Bat it away', desc: 'Take 1d10' + signed(hMod(effectiveAbility(pc, 'dex')) + heroLv(pc, 'Monk')) + ' less' });
  var edge = getProfBonus(heroLv(pc)), blade = !a.spell && !bow && hasGift(pc, 'parry') && (pc.inventory || []).some(function(i) { return i.equipped && i.slot === 'weapon' && /rapier|dagger|short ?sword|scimitar|whip/i.test(i.name); });
  if (blade && result.hit && result.roll !== 20 && result.amount > 0 && result.total < result.targetAC + edge) out.push({ spell: 'Defensive Duelist', go: 'Parry it', desc: '+' + edge + ' AC against this one. That ' + result.total + ' misses and you take none of the ' + result.amount });
  var barb = result.hit && barbsOffer(t, pc, t, result, by); if (barb) out.push(barb);
  return out.concat(pathOffers(t, pc, result, a, by), backOffer(t, pc, result, by));
}
// Somebody else can still spoil it: a shield held in front of a friend, a bard's word. One is asked at a time,
// once the hurt one has no answer of their own. `asked` are the ids who already said no
function helpOffer(t, result, by, asked) {
  if (!result.hit || !combatActive || by.type === 'ally') return null;
  for (var i = 0; i < combatants.length; i++) {
    var x = combatants[i], pc = x !== t && heroOf(x); if (!pc || asked.indexOf(x.id) >= 0 || x.hp <= 0 || x.reactionUsed || !combatantCanAct(x).ok || shapeOf(x) || !canSee(x, by)) continue;
    var o = guardOffer(x, pc, t, result) || barbsOffer(x, pc, t, result, by) || wordOffer(x, pc, result, by) || friendOffer(x, pc, t, result, by); if (o) return { who: x, offers: [o] };
  }
  return null;
}
// The Protection style: the attacker has disadvantage, so there is a second d20
function guardOffer(x, pc, t, r) {
  var p = mapState.tokens[x.id], q = mapState.tokens[t.id], low1 = r.targetAC - (r.total - r.roll) - 1; // a second die this low misses
  if ((pc.features || []).indexOf('Protection') < 0 || r.auto || r.dis || !(r.amount > 0) || p && q && gapFt(p, q) > 5 || !(pc.inventory || []).some(function(i) { return i.equipped && i.slot === 'shield'; })) return null;
  low1 = Math.max(1, Math.min(19, low1));
  return { spell: 'Protection', dice: '1d20', type: '', go: 'Shield them', under: low1, desc: 'Hold your shield in the way and roll a second d20 for ' + (low1 > 1 ? 'the attack. ' + low1 + ' or less makes it miss' : 'the attack. Only a 1 makes it miss') };
}
function wordOffer(x, pc, r, by) {
  var p = mapState.tokens[x.id], q = mapState.tokens[by.id], need = r.total - r.targetAC + 1;
  if (silenced(x) || !knows(pc, 'Cutting Words') || !usesLeft(pc, 'bardic') || p && q && gapFt(p, q) > 60 || (by.conditionImmune || []).some(function(i) { return low(i) === 'charmed'; })) return null;
  var die = bardDie(pc), o = { spell: 'Cutting Words', dice: '1d' + die, type: '', go: 'Say it' };
  if (r.roll !== 20 && need <= die) { o.need = need; o.desc = 'Take 1d' + die + ' off the attack. ' + (need > 1 ? need + ' or more makes it miss' : 'Any number makes it miss'); }
  else if (r.amount > 0) o.desc = 'Take 1d' + die + ' off the damage'; else return null;
  return o;
}
function bardDie(pc) { var l = heroLv(pc, 'Bard'); return l >= 15 ? 12 : l >= 10 ? 10 : l >= 5 ? 8 : 6; }
// The answer from the phone. true when it was one of these
function moreReactions(req, P, me, pc) {
  if (wordReact(req, P, me, pc) || pathReact(req, P, me, pc)) return true;
  if (req.spell === 'Defensive Duelist' && (P.offers || []).some(function(x) { return x.spell === req.spell; })) {
    restoreAfterReaction(me, P, P.amount, true); logCombat(me.name + ' parried it and took nothing', 'heal', P.amount + ' damage undone'); showToast(me.name + ' parried it', 'success');
    window.lastActionResult = { id: uniqueId(), kind: 'spell', caster: me.name, spellName: 'Defensive Duelist', slotLevel: 0, targets: [], notes: [me.name + ' parried it'], ts: new Date().toISOString() }; return true;
  }
  if (/^(Retaliation|Giant Killer)$/.test(req.spell) && byId(P.attackerId)) { swingBack(me, byId(P.attackerId)); return true; }
  var o = (P.offers || []).find(function(x) { return x.spell === req.spell; }), hurt = P.hurtId ? byId(P.hurtId) : me; if (!o || !hurt || ['Deflect Missiles', 'Cutting Words', 'Protection'].indexOf(o.spell) < 0) return false;
  var typed = parseInt(req.damage, 10), n = typed > 0 ? Math.min(diceMax(o.dice), typed) : rollDiceExpr(o.dice).total, word = o.spell === 'Cutting Words', guard = o.spell === 'Protection',
    less = guard ? (n <= o.under ? P.amount : (P.was || {}).crit && n < 20 ? Math.floor(P.amount / 2) : 0) : o.need ? (n >= o.need ? P.amount : 0) : Math.min(P.amount, n); // a critical hit has to come up twice
  if (word) spendUse(pc, 'bardic'); if (less) restoreAfterReaction(hurt, P, less, guard ? n <= o.under : o.need ? n >= o.need : false);
  var said = guard ? me.name + ' held a shield in front of ' + hurt.name + '. ' + (less >= P.amount ? 'It misses' : less ? 'It still hits, but not as hard' : 'It still hits') : word ? me.name + ' threw ' + P.attackerName + ' off with a cutting word. ' + (o.need ? less ? 'It misses ' + hurt.name : 'It still hits ' + hurt.name : hurt.name + ' takes ' + less + ' less') : me.name + (less >= P.amount ? ' caught it' : ' knocked it aside and took ' + less + ' less');
  logCombat(said, less ? 'heal' : 'info', o.dice + ' came up ' + n); showToast(said, 'success');
  window.lastActionResult = { id: uniqueId(), kind: 'spell', caster: me.name, spellName: o.spell, slotLevel: 0, targets: [], notes: [said], ts: new Date().toISOString() };
  return true;
}
