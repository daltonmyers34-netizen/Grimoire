// ============================================================
// POWERS THAT RUN OUT: Rage, Ki, Channel Divinity, Lay on Hands, Hit Dice…
// limitedPowers(pc) is the one list, by class and level. What's been spent is
// pc.spent[key]; rests give it back. Phones get the list as pc.sheet.powers and
// send { type: 'usePower', pcId, key, way, n, target, roll }.
//   way.cost   action, bonus or free     way.n     how many it takes (1 if left out)
//   way.ask    friend, foe, amount, roll or slot: what the phone asks first
// ============================================================
var DRAGON_BREATH = 'Tell your DM where you breathe. Everyone there makes a Dexterity or Constitution save.';
function limitedPowers(pc) {
  var lv = parseInt(pc.level, 10) || 1, cls = pc.cls, out = [], f = pc.features || [], spent = pc.spent || {}, race = String(pc.race || '').toLowerCase();
  var mod = function(k) { return Math.floor((effectiveAbility(pc, k) - 10) / 2); }, step = function(list) { return list.reduce(function(n, x) { return lv >= x[0] ? x[1] : n; }, 0); };
  var add = function(key, name, max, per, ways) { if (max > 0) out.push({ key: key, name: name, max: max, left: Math.max(0, max - (spent[key] || 0)), per: per, ways: ways }); };
  if (cls === 'Barbarian' || f.indexOf('Rage') >= 0) add('rage', 'Rage', step([[1, 2], [3, 3], [6, 4], [12, 5], [17, 6], [20, 99]]), 'long', []);
  if (f.indexOf('Second Wind') >= 0) add('wind', 'Second Wind', 1, 'short', []);
  if (f.indexOf('Action Surge') >= 0) add('surge', 'Action Surge', lv >= 17 ? 2 : 1, 'short', []);
  if (cls === 'Fighter') add('indomitable', 'Indomitable', step([[9, 1], [13, 2], [17, 3]]), 'long', [{ id: 'note', cost: 'free', name: 'Roll a failed save again', text: 'You have to take the new roll. Tell your DM.' }]);
  if (f.indexOf('Bardic Inspiration') >= 0) add('bardic', 'Bardic Inspiration', Math.max(1, mod('cha')), lv >= 5 ? 'short' : 'long', []);
  if (cls === 'Monk') add('ki', 'Ki', lv >= 2 ? lv : 0, 'short', [
    { id: 'flurry', cost: 'bonus', name: 'Flurry of Blows', text: 'Two unarmed strikes. Do it after you attack.' },
    { id: 'dodge', cost: 'bonus', name: 'Patient Defense', text: 'Dodge as a bonus action.' },
    { id: 'dash', cost: 'bonus', name: 'Step of the Wind: dash', text: 'Move your whole speed again.' },
    { id: 'slip', cost: 'bonus', name: 'Step of the Wind: disengage', text: 'Walk away without anyone swinging at you.' }].concat(
    lv >= 5 ? [{ id: 'stun', cost: 'free', ask: 'foe', name: 'Stunning Strike', text: 'Right after you hit someone. They save or are stunned.' }] : [], [{ id: 'note', cost: 'free', ask: 'amount', name: 'Something else', text: 'Spend ki on another power.' }]));
  if (cls === 'Cleric' || cls === 'Paladin') {
    var pal = cls === 'Paladin', oath = low(pc.sub || ''), ways = [{ id: 'turn', cost: 'action', name: pal ? 'Turn the Unholy' : 'Turn Undead', text: 'Undead' + (pal ? ' and fiends' : '') + ' within 30 ft save or flee from you.' }];
    if (/life/.test(oath)) ways.push({ id: 'life', cost: 'action', name: 'Preserve Life', text: 'Heal everyone hurt within 30 ft, ' + lv * 5 + ' HP shared out, up to half their HP.' });
    if (pal) ways.push({ id: 'weapon', cost: 'action', name: 'Sacred Weapon', text: signed(Math.max(1, mod('cha'))) + ' to hit for a minute.' });
    ways.push({ id: 'note', cost: 'action', name: 'Something else', text: 'Another power your DM allows.' });
    add('channel', 'Channel Divinity', pal ? (lv >= 3 ? 1 : 0) : step([[2, 1], [6, 2], [18, 3]]), 'short', ways);
  }
  if (cls === 'Paladin') {
    add('hands', 'Lay on Hands', lv * 5, 'long', [{ id: 'heal', cost: 'action', ask: 'friend', amount: true, name: 'Heal with a touch', text: 'As many HP as you like, from what\'s left.' }, { id: 'cure', cost: 'action', ask: 'friend', n: 5, name: 'Cure poison', text: 'Takes 5.' }]);
    add('sense', 'Divine Sense', 1 + Math.max(0, mod('cha')), 'long', [{ id: 'note', cost: 'action', name: 'Feel for good and evil', text: 'You notice celestials, fiends and undead within 60 ft. Ask your DM.' }]);
  }
  if (cls === 'Druid') add('shape', 'Wild Shape', lv >= 2 ? 2 : 0, 'short', pc.shape ? [] : [{ id: 'beast', cost: moonDruid(pc) ? 'bonus' : 'action', ask: 'beast', name: 'Turn into a beast', text: 'Its HP and attacks instead of yours, for up to ' + Math.floor(lv / 2) + ' hour' + (lv > 3 ? 's' : '') + '.', beasts: beastList(wildLimit(pc)).map(function(k) { return { name: k, line: beastLine(k) }; }) }]);
  if (cls === 'Sorcerer') add('sorcery', 'Sorcery points', lv >= 2 ? lv : 0, 'long', [{ id: 'note', cost: 'free', ask: 'amount', name: 'Bend a spell', text: 'Metamagic: twinned, quickened and the rest.' }, { id: 'slot', cost: 'bonus', ask: 'slot', name: 'Turn points into a spell slot', text: '2 points for level 1, 3 for level 2, 5 for level 3.' }]);
  if (cls === 'Wizard') add('recovery', 'Arcane Recovery', 1, 'long', [{ id: 'recover', cost: 'free', peace: true, name: 'Get spell slots back', text: 'After a short rest, up to ' + Math.ceil(lv / 2) + ' level' + (lv > 2 ? 's' : '') + ' of slots.' }]);
  if (/dragonborn/.test(race)) add('breath', 'Breath Weapon', 1, 'short', [{ id: 'note', cost: 'action', name: 'Breathe', text: DRAGON_BREATH }]);
  if (/half-?orc/.test(race)) add('endure', 'Relentless Endurance', 1, 'long', []);
  var die = HIT_DIE[cls] || 8, con = mod('con');
  add('hd', 'Hit Dice', lv, 'half', [{ id: 'hd', cost: 'free', ask: 'dice', peace: true, die: die, con: con, name: 'Rest and heal', text: 'Each is a d' + die + signedOrNot(con) + '. Roll them on a short rest.' }]);
  return out;
}
function signedOrNot(n) { return n ? (n > 0 ? '+' : '-') + Math.abs(n) : ''; }
function heroOf(c) { return c && c.type === 'ally' ? party.find(function(p) { return p.name === c.name; }) : null; }
function usesLeft(pc, key) { var p = pc && limitedPowers(pc).find(function(x) { return x.key === key; }); return p ? p.left : 0; }
function spendUse(pc, key, n) {
  var p = pc && limitedPowers(pc).find(function(x) { return x.key === key; }); if (!p || p.max === 99) return;
  pc.spent = pc.spent || {}; pc.spent[key] = Math.max(0, Math.min(p.max, (pc.spent[key] || 0) + (n === undefined ? 1 : n)));
}
// Rests: 'short' brings back the short ones, 'long' everything and half the Hit Dice
function restPowers(rest) {
  party.forEach(function(pc) {
    if (rest === 'long') dropShape(pc);
    var had = pc.spent || {}, now = {};
    limitedPowers(pc).forEach(function(p) {
      var s = had[p.key] || 0; if (!s) return;
      if (p.key === 'hd') s = rest === 'long' ? Math.max(0, s - Math.max(1, Math.floor(p.max / 2))) : s; else if (rest === 'long' || p.per === 'short') s = 0;
      if (s) now[p.key] = s;
    });
    pc.spent = now;
  });
}
function healHero(pc, n) {
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; });
  if (c) { var got = healCreature(c, n); pc.currentHp = c.hp; return got; }
  var was = typeof pc.currentHp === 'number' ? pc.currentHp : pc.maxhp; pc.currentHp = Math.min(pc.maxhp, was + n); return pc.currentHp - was;
}

function processUsePower(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; }), c = pc && combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }), p = pc && limitedPowers(pc).find(function(x) { return x.key === req.key; }); if (!p) return;
  var done = function() { showRest(); savePartyStorage(); renderParty(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); }, no = function(t) { if (c) rejectPlayer(c, t); else showToast(pc.name + ': ' + t, 'warn'); };
  if (req.way === 'back') { if (p.left < p.max) { snapshotBeforeAction(pc.name + '\'s ' + p.name); spendUse(pc, p.key, -1); done(); } return; } // tapped by mistake
  var w = p.ways.find(function(x) { return x.id === req.way; }); if (!w) return;
  var n = w.n || (w.ask === 'amount' || w.amount || w.ask === 'dice' ? Math.max(1, Math.min(999, parseInt(req.n, 10) || 1)) : 1), level = Math.max(1, Math.min(5, parseInt(req.n, 10) || 1));
  if (w.ask === 'slot') n = [0, 2, 3, 5, 6, 7][level];
  if (p.left < n) { no(p.left ? 'You only have ' + p.left + ' left' : 'None left. It comes back when you rest'); return; }
  if (combatActive && c) {
    if (w.peace) { no('That needs a rest'); return; }
    if (!requireTurn(c)) return;
    var can = combatantCanAct(c); if (!can.ok) { no('You can\'t: ' + low(can.reason)); return; }
    if (w.cost !== 'free' && !actionAvailable(c, w.cost)) { no('Already used your ' + w.cost + ' this turn'); return; }
  }
  // Ki spent on something every hero can do: the ordinary rules, paid with the bonus action
  var plain = { dodge: 'Dodge', dash: 'Dash', slip: 'Disengage' }[w.id];
  if (plain) { if (c && processToggleFeature({ combatantId: c.id, feature: plain }, 'bonus')) { spendUse(pc, p.key, n); done(); } else if (!c) no('Only in a fight'); return; }
  var friend = w.ask === 'friend' ? party.find(function(x) { return x.id === req.target; }) : null, fc = friend && combatants.find(function(x) { return x.type === 'ally' && x.name === friend.name; }), foe = w.ask === 'foe' ? combatants.find(function(x) { return x.id === req.target && x.type !== 'ally' && x.hp > 0; }) : null;
  if (w.ask === 'friend' && !friend || w.ask === 'foe' && !foe) return;
  var tooFar = function(t) { return combatActive && c && t && t !== c && mapState.tokens && mapState.tokens[c.id] && mapState.tokens[t.id] && gapFt(mapState.tokens[c.id], mapState.tokens[t.id]) > 5; };
  if (tooFar(fc) || tooFar(foe)) { no('You need to be next to them'); return; }
  if (fc && fc.isDead) { no(friend.name + ' is dead'); return; }
  if (w.id === 'beast' && !canBecome(pc, req.beast)) { no('You can\'t become that yet'); return; }
  if (w.id === 'turn' && !turnable(pc, c).length) { no('Nothing within 30 ft fears a holy symbol, so you still have it'); return; }
  snapshotBeforeAction(pc.name + '\'s ' + (w.id === 'note' || w.id === 'hd' || w.id === 'beast' ? p.name : w.name));
  if (combatActive && c && w.cost !== 'free') spendActionFor(c, w.cost);
  var say = function(t, detail) { logCombat(t, 'heal', detail || ''); showToast(t, 'success'); };
  if (w.id === 'heal') { var got = healHero(friend, n); if (!got) { undoLastSilently(); no(friend.name + ' isn\'t hurt'); return; } n = got; say(pc.name + ' laid hands on ' + (friend === pc ? 'their own wounds' : friend.name) + ' and healed ' + got); }
  else if (w.id === 'cure') { if (fc) { fc.conditions = (fc.conditions || []).filter(function(x) { return x !== 'Poisoned'; }); if (fc.condMeta) delete fc.condMeta.Poisoned; } say(pc.name + ' cured ' + (friend === pc ? 'their own' : friend.name + '\'s') + ' poison'); }
  else if (w.id === 'hd') { var each = Math.max(0, Math.min(n * w.die, parseInt(req.roll, 10) || 0)) + n * w.con, up = healHero(pc, Math.max(0, each)); say(pc.name + ' rested and healed ' + up, n + ' Hit ' + (n > 1 ? 'Dice' : 'Die')); }
  else if (w.id === 'slot') { var s = (pc.spellSlots || [])[level - 1]; if (!s || !s.used) { undoLastSilently(); no('You have no spent level ' + level + ' slot'); return; } s.used--; say(pc.name + ' turned sorcery points into a level ' + level + ' slot'); }
  else if (w.id === 'recover') { var left = Math.ceil((parseInt(pc.level, 10) || 1) / 2), any = 0; for (var l = Math.min(5, left); l > 0; l--) { var sl = (pc.spellSlots || [])[l - 1]; while (sl && sl.used > 0 && left >= l) { sl.used--; left -= l; any++; } } if (!any) { undoLastSilently(); no('You haven\'t spent any slots yet'); return; } say(pc.name + ' got ' + any + ' spell slot' + (any > 1 ? 's' : '') + ' back'); }
  else if (w.id === 'flurry') { if (c) ensureTurnUsed(c).flurry = 2; say(pc.name + ' used Flurry of Blows'); }
  else if (w.id === 'weapon') { if (c) giveEffect(c, 'Sacred Weapon', 10, { attack: Math.max(1, Math.floor((effectiveAbility(pc, 'cha') - 10) / 2)) }); say(pc.name + '\'s weapon shines with holy light'); }
  else if (w.id === 'life') shareHealing(pc, c, (parseInt(pc.level, 10) || 1) * 5, say);
  else if (w.id === 'beast') { takeShape(pc, req.beast, 'wild'); say(pc.name + ' turned into ' + anA(req.beast)); }
  else if (w.id === 'turn') turnUnholy(pc, c);
  else if (w.id === 'stun') promptSave(foe, 'con', 8 + getProfBonus(parseInt(pc.level, 10) || 1) + Math.floor((effectiveAbility(pc, 'wis') - 10) / 2), { condition: 'Stunned', duration: 1, source: 'Stunning Strike' });
  else say(pc.name + ' used ' + p.name + (w.ask === 'amount' ? ', ' + n + ' point' + (n > 1 ? 's' : '') : ''));
  spendUse(pc, p.key, n); done();
}
// Preserve Life: the worst off first, one HP at a time, nobody above half
function shareHealing(pc, c, pool, say) {
  var at = function(p) { return combatants.find(function(x) { return x.type === 'ally' && x.name === p.name; }); };
  var near = party.filter(function(p) { var x = at(p); return !(x && x.isDead) && (!c || !x || x === c || !(mapState.tokens || {})[c.id] || !(mapState.tokens || {})[x.id] || gapFt(mapState.tokens[c.id], mapState.tokens[x.id]) <= 30); });
  var row = near.map(function(p) { var x = at(p), hp = x ? x.hp : typeof p.currentHp === 'number' ? p.currentHp : p.maxhp; return { p: p, hp: hp, was: hp, cap: Math.floor((x ? x.maxHp : p.maxhp) / 2) }; });
  while (pool > 0) { var low1 = row.filter(function(r) { return r.hp < r.cap; }).sort(function(a, b) { return a.hp - b.hp; })[0]; if (!low1) break; low1.hp++; pool--; }
  row = row.filter(function(r) { return r.hp > r.was; }); row.forEach(function(r) { healHero(r.p, r.hp - r.was); });
  say(pc.name + ' used Preserve Life' + (row.length ? '. ' + row.map(function(r) { return r.p.name + ' healed ' + (r.hp - r.was); }).join(', ') : ', but nobody was below half'));
}
function turnable(pc, c) {
  var kinds = pc.cls === 'Paladin' ? /undead|fiend/i : /undead/i;
  return combatants.filter(function(x) { return x.type !== 'ally' && x.hp > 0 && kinds.test(x.creatureType || inferCreatureType(x.name) || '') && (!c || !(mapState.tokens || {})[c.id] || !(mapState.tokens || {})[x.id] || gapFt(mapState.tokens[c.id], mapState.tokens[x.id]) <= 30); });
}
function turnUnholy(pc, c) {
  var lv = parseInt(pc.level, 10) || 1, dc = spellSaveDC(pc, {}), crMax = pc.cls === 'Cleric' ? [[17, 4], [14, 3], [11, 2], [8, 1], [5, 0.5]].filter(function(x) { return lv >= x[0]; })[0] : null;
  var who = turnable(pc, c); logCombat(pc.name + ' held up a holy symbol', 'info');
  requestRolls(pc.name + ' turns them: Wisdom save', who.map(function(x) { return { id: 't' + x.id, label: x.name, sub: 'DC ' + dc + ', ' + signed(saveBonusFor(x, 'wis')), adv: saveAdvFor(x, true) }; }), function(res) {
    who.forEach(function(x) {
      var r = res['t' + x.id]; if (r === undefined || r === null) return; var total = r + saveBonusFor(x, 'wis'), d = total + ' against DC ' + dc;
      if (total >= dc) { logCombat(x.name + ' stood its ground', 'info', d); return; }
      if (crMax && cvCrNum(x) <= crMax[1]) { applyHpDamage(x, x.hp, {}); logCombat(x.name + ' was destroyed by holy light', 'death', d); return; }
      sufferCondition(x, 'Turned', { duration: 10 }); logCombat(x.name + ' turned and fled from ' + pc.name, 'info', d);
    });
    renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
  });
}

// ── Short rest: everyone rolls their own Hit Dice ────────────
function shortRest() {
  if (!party.length) { showToast('Add the heroes on the Party page first', 'info'); return; }
  if (combatActive) { showToast('End the fight first', 'info'); return; }
  snapshotBeforeAction('the short rest');
  party.forEach(function(pc) { if (pc.cls === 'Warlock' && pc.spellSlots) pc.spellSlots.forEach(function(s) { s.used = 0; }); pc.lastRest = 'short'; });
  restPowers('short'); restoreItemCharges('short');
  logCombat('The party took a short rest', 'round'); window.restAsk = { id: uniqueId() };
  savePartyStorage(); renderParty(); renderCombatants(); syncCombatState(); if (window.cloudSaveNow) window.cloudSaveNow();
  showRest(true);
}
function showRest(open) {
  if (!open && !document.getElementById('rest-modal')) return;
  var rows = party.map(function(pc) {
    var hp = typeof pc.currentHp === 'number' ? pc.currentHp : pc.maxhp, p = limitedPowers(pc).find(function(x) { return x.key === 'hd'; }), hurt = hp < pc.maxhp;
    return '<div class="item-row"><div class="grow"><b>' + esc(pc.name) + '</b><div class="dim">' + (hurt ? hp + ' of ' + pc.maxhp + ' HP. ' + p.left + ' of ' + p.max + ' Hit Dice left, d' + p.ways[0].die : 'Not hurt') + '</div></div>' + (hurt && p.left ? '<button class="btn btn-ghost btn-sm" onclick="restFor(' + pc.id + ')">Roll for them</button>' : '') + '</div>';
  }).join('');
  popup('rest-modal', 440, 2500, '<h3>Short rest</h3><p class="note">Anyone who\'s hurt can roll Hit Dice on their phone now. Their HP goes up here as they do.</p>' + rows + '<div class="modal-btns"><button class="btn btn-gold" onclick="shut(\'rest-modal\')">Done</button></div>');
}
// One Hit Die at a time for somebody without a phone
function restFor(id) {
  var pc = party.find(function(p) { return p.id === id; }), w = limitedPowers(pc).find(function(x) { return x.key === 'hd'; }).ways[0];
  askText('A Hit Die for ' + pc.name, { number: true, ok: 'Heal', note: 'Type what the d' + w.die + ' shows.' + (w.con ? ' Constitution (' + signed(w.con) + ') is added for you.' : '') }, function(v) { if (parseInt(v, 10) > 0) processUsePower({ pcId: id, key: 'hd', way: 'hd', n: 1, roll: v }); });
}
