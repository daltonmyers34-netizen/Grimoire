// ============================================================
// GEAR — the ordinary things in a bag that do something: flasks to throw, a
// healer's kit, and what happens to whoever is on fire. Goes by the item's name,
// so it also works for things that were in a bag long before this existed.
// ============================================================
var GEAR = [
  { re: /^alchemist['’]?s['’]? fire/i, says: 'Throw it: 1d4 fire, and they keep burning', act: { dice: '1d4', damageType: 'fire', applyCondition: 'Burning' } },
  { re: /^(vial of )?acid( vial| flask)?$/i, says: 'Throw it: 2d6 acid', act: { dice: '2d6', damageType: 'acid' } },
  { re: /^(flask of )?holy water/i, says: 'Throw it: 2d6 radiant to undead and fiends', act: { dice: '2d6', damageType: 'radiant', onlyHurts: ['undead', 'fiend'] } },
  { re: /^healer['’]?s['’]? kit/i, kit: 10 },
  { re: /^antitoxin/i, says: 'Advantage on saves against poison' }
];
function gearOf(it) { return (it && GEAR.find(function(g) { return g.re.test(String(it.name || '').trim()); })) || null; }
function gearSays(it) { var g = gearOf(it); return !g ? '' : g.kit ? 'Stops someone dying, no roll. ' + kitLeft(it, g) + ' uses left' : g.says; }
function kitLeft(it, g) { return typeof it.uses === 'number' ? it.uses : g.kit; }

// Every flask in the bag is an attack: Dexterity to hit, gone once thrown
function throwables(pc) {
  var dex = Math.floor((effectiveAbility(pc, 'dex') - 10) / 2);
  return (pc.inventory || []).filter(function(it) { var g = gearOf(it); return g && g.act && it.qty !== 0; }).map(function(it) {
    return Object.assign({ kind: 'attack', name: it.name, bonus: dex, range: 20, fromItem: true, oneUse: true, sourceItemId: it.id, left: it.qty || 1 }, gearOf(it).act);
  });
}
function takeOne(pc, id) {
  var it = pc && (pc.inventory || []).find(function(i) { return i.id === id; }); if (!it) return false;
  it.qty = (it.qty || 1) - 1; if (it.qty <= 0) pc.inventory = pc.inventory.filter(function(i) { return i !== it; });
  savePartyStorage(); return true;
}

// ── Keeping someone alive ────────────────────────────────────
// A healer's kit just works. With bare hands it's Medicine against 10
function processSteady(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; }), t = combatants.find(function(x) { return x.id === req.targetId; }), pc = heroOf(c), tok = mapState.tokens || {};
  if (!c || !pc || !t || !requireTurn(c)) return;
  var no = function(why) { rejectPlayer(c, why); }, can = combatantCanAct(c);
  if (!can.ok) return no('You can\'t do that: ' + low(can.reason));
  if (req.wake) {
    if (!canWake(t)) return no(t.name + ' is awake already');
    if (tok[c.id] && tok[t.id] && gapFt(tok[c.id], tok[t.id]) > 5) return no('Get within 5 ft of ' + t.name + ' first');
    if (combatActive && !actionAvailable(c, 'action')) return no('Already used your action this turn');
    return shakeAwake(c, t);
  }
  if (t.hp > 0 || t.isDead || (t.conditions || []).indexOf('Stable') >= 0) return no(t.name + (t.isDead ? ' is gone' : ' isn\'t dying'));
  if (tok[c.id] && tok[t.id] && gapFt(tok[c.id], tok[t.id]) > 5) return no('Get within 5 ft of ' + t.name + ' first');
  if (combatActive && !actionAvailable(c, 'action')) return no('Already used your action this turn');
  var kit = req.itemId ? (pc.inventory || []).find(function(i) { return i.id === req.itemId && (gearOf(i) || {}).kit; }) : null;
  if (req.itemId && !kit) return no('You don\'t have a healer\'s kit any more');
  snapshotBeforeAction(c.name + ' helping ' + t.name); if (combatActive) spendActionFor(c, 'action');
  if (kit) {
    useKit(pc, kit); savePartyStorage();
    makeStable(t); logCombat(c.name + ' patched up ' + t.name + ' with a healer\'s kit. ' + t.name + ' is ' + (hasGift(pc, 'medic') ? 'awake again' : 'stable'), 'heal'); if (hasGift(pc, 'medic')) healCreature(t, 1);
  } else {
    var die = Math.max(1, Math.min(20, parseInt(req.roll, 10) || 1)), total = die + checkBonusFor(c, 'medicine') + addTableDice(c, 'check', req.extra), good = total >= 10;
    if (good) makeStable(t);
    logCombat(c.name + (good ? ' stopped the bleeding. ' + t.name + ' is stable' : ' tried to stop ' + t.name + '\'s bleeding and couldn\'t'), good ? 'heal' : 'info', 'Medicine ' + total + ' against 10');
  }
  showToast(combatLog[0].text, 'info'); renderCombatants(); renderParty(); if (window.cloudSaveNow) window.cloudSaveNow();
}
// Asleep, or staring at a Hypnotic Pattern: a friend's action brings them round
function canWake(t) { return t && t.hp > 0 && (hasCond(t, 'Asleep') || hasCond(t, 'Entranced')); }
function shakeAwake(c, t) {
  snapshotBeforeAction(c.name + ' waking ' + t.name); if (combatActive) spendActionFor(c, 'action');
  comeRound(t); logCombat(c.name + ' shook ' + t.name + ' awake', 'heal'); showToast(combatLog[0].text, 'info');
  renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
}
function comeRound(t) { dropCond(t, 'Asleep'); dropCond(t, 'Entranced'); }
// The same for the DM's creatures
function dmWake(id, tid) { var c = byId(id), t = byId(tid); if (!c || !canWake(t)) return; askFair(c, brokenRules(c, { name: 'Wake', kind: 'other' }), function() { shut('dm-act-modal'); shakeAwake(c, t); }); }
function sleepersBy(c) { var tok = mapState.tokens || {}; return combatants.filter(function(t) { return t !== c && t.type === c.type && canWake(t) && (!tok[c.id] || !tok[t.id] || gapFt(tok[c.id], tok[t.id]) <= 5); }); }
function makeStable(t) {
  t.conditions = t.conditions || []; if (t.conditions.indexOf('Stable') < 0) t.conditions.push('Stable');
  t.deathSuccess = 0; t.deathFail = 0;
}

// ── On fire ──────────────────────────────────────────────────
// Hurts at the start of each turn until they spend an action putting it out (Dexterity, DC 10)
function askBurn(c) {
  if ((c.conditions || []).indexOf('Burning') < 0 || c.hp <= 0) return;
  popup('burn-modal', 400, 2650, '<h3>' + esc(c.name) + ' is on fire</h3><p>1d4 fire at the start of their turn.</p><div class="fold-row mt-3" style="align-items:center;"><input id="burn-dmg" type="number" min="0" inputmode="numeric" aria-label="Fire damage" placeholder="1d4" style="flex:0 0 92px;font-size:22px;text-align:center;">' +
    '<button class="btn btn-ghost" onclick="document.getElementById(\'burn-dmg\').value=rollDiceExpr(\'1d4\').total">Roll</button><span class="grow"></span><button class="btn btn-gold" onclick="burn(' + c.id + ')">Deal it</button></div>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="putOut(' + c.id + ')">The fire is out</button></div>', function() {});
  document.getElementById('burn-dmg').focus();
}
function burn(id) {
  var c = combatants.find(function(x) { return x.id === id; }), v = document.getElementById('burn-dmg').value, n = v === '' ? rollDiceExpr('1d4').total : Math.max(0, parseInt(v, 10) || 0); shut('burn-modal'); if (!c) return;
  snapshotBeforeAction(c.name + ' burning'); var def = applyDamageWithDefenses(c, n, 'fire'); var fell = applyHpDamage(c, def.taken, {}).notes;
  logCombat(c.name + ' burned' + saidFor(def.taken, 'fire') + also(fell), 'damage'); if (def.taken) checkConcentration(c, def.taken);
  renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
}
function putOut(id) {
  var c = combatants.find(function(x) { return x.id === id; }); shut('burn-modal'); if (!c) return;
  c.conditions = c.conditions.filter(function(x) { return x !== 'Burning'; }); if (c.condMeta) delete c.condMeta.Burning;
  logCombat(c.name + ' isn\'t burning any more', 'info'); renderCombatants(); if (window.cloudSave) window.cloudSave();
}
// Someone on fire can roll about on the ground: their action, Dexterity against 10
function processDouse(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; }); if (!c || (c.conditions || []).indexOf('Burning') < 0 || !requireTurn(c)) return;
  if (combatActive && !actionAvailable(c, 'action')) { rejectPlayer(c, 'Already used your action this turn'); return; }
  snapshotBeforeAction(c.name + ' putting out the fire'); if (combatActive) spendActionFor(c, 'action');
  var total = Math.max(1, Math.min(20, parseInt(req.roll, 10) || 1)) + checkBonusFor(c, 'dex') + addTableDice(c, 'check', req.extra);
  if (total >= 10) putOut(c.id); else logCombat(c.name + ' tried to put out the fire and couldn\'t', 'info', 'Dexterity ' + total + ' against 10');
  renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
}

// ── Between fights ───────────────────────────────────────────
// HP lives in the turn order. When a hero isn't in it, a potion or a healing hand still has to land somewhere:
// everyone steps in for a moment, and steps out again unless something is still working on them
function idOf(id) { var pc = party.find(function(p) { return 'pc:' + p.id === String(id); }), c = pc && combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); return c ? c.id : id; }
function withHeroes(run) {
  if (combatActive) return run();
  var here = party.map(function(p) { return addHero(p, 0); }).filter(function(x) { return x.added; }).map(function(x) { x.hero.passing = true; return x.hero.id; });
  try { run(); } finally {
    if (here.length) {
      rememberHeroHp();
      combatants = combatants.filter(function(c) { return here.indexOf(c.id) < 0 || (c.buffs || []).length || (c.conditions || []).length || c.tempHp || c.concentrating; });
      combatants.forEach(function(c) { delete c.passing; });
      savePartyStorage(); renderCombatants(); renderParty();
    }
  }
}
