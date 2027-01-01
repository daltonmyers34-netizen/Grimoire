// ============================================================
// THE BIG ONES: class powers from level 14 up, on top of deeds.js.
// mightyPowers and mightyWays put them on the sheet, mightyDeed carries them out, mightyTurn and mightyEnd
// are what they do by themselves at the start and the end of somebody's turn.
// ============================================================
function landed(pc) { var c = heroOut(pc), ids = c && c.turnUsed && c.turnUsed.landed || []; return combatants.filter(function(x) { return ids.indexOf(x.id) >= 0 && x.hp > 0 && !outOfPlay(x); }).map(function(x) { return x.id; }); }
function palmed(c) { return combatants.filter(function(x) { return x.humming && x.humming === c.id && x.hp > 0; }); }
// Paid from a pool they already have: a monk's ki, a sorcerer's points
function mightyWays(pc, pool) {
  var c = heroOut(pc), out = [];
  if (pool === 'ki' && knows(pc, 'Quivering Palm')) { var fists = landed(pc).filter(function(id) { return (c.turnUsed.fists || []).indexOf(id) >= 0; }); out.push({ id: 'hum', deed: true, cost: 'free', ask: 'foe', n: 3, only: fists, why: fists.length ? '' : 'Right after one of your punches hits', name: 'Quivering Palm', text: 'Set a tremor going in someone you just punched. Nothing happens until you end it. Takes 3.' }); }
  if (pool === 'sorcery' && knows(pc, 'Draconic Presence')) [['Frightened', 'Frighten everyone near you'], ['Charmed', 'Awe everyone near you']].forEach(function(x) { out.push({ id: 'awe' + x[0], deed: true, cost: 'action', n: 5, name: x[1], text: 'Enemies who start their turn within 60 ft need a Wisdom save, or they\'re ' + low(x[0]) + '. For a minute, as long as you concentrate. Takes 5.' }); });
  return out;
}
function mightyPowers(pc, add) {
  var c = heroOut(pc), hit = landed(pc), marked = c ? palmed(c) : [];
  if (marked.length) add('tremor', 'Quivering Palm', 99, 'long', [{ id: 'tremor', deed: true, cost: 'action', ask: 'foe', ft: 9999, only: marked.map(function(x) { return x.id; }), name: 'End the tremor', text: 'They need a Constitution save. If it fails they drop to 0 HP, and if not they take 10d10 necrotic.' }], 'Humming in ' + sayNames(marked.map(function(x) { return x.name; })));
  if (knows(pc, 'Hurl Through Hell')) add('hurl', 'Hurl Through Hell', 1, 'long', [{ id: 'hurl', deed: true, cost: 'free', ask: 'foe', ft: 9999, only: hit, why: hit.length ? '' : 'Right after one of your attacks hits', name: 'Hurl them through hell', text: 'They\'re gone until the end of your next turn, and come back with 10d10 psychic.' }]);
  if (knows(pc, 'Holy Nimbus')) add('nimbus', 'Holy Nimbus', 1, 'long', [{ id: 'nimbus', deed: true, cost: 'action', name: 'Shine like the sun', text: 'For a minute, enemies who start their turn within 30 ft take 10 radiant.' }]);
  if (knows(pc, 'Overchannel')) {
    var n = (pc.spent || {}).over || 0, ready = c && fx(c, 'over');
    add('over', 'Overchannel', 99, 'long', ready ? [] : [{ id: 'over', deed: true, cost: 'free', name: 'Overchannel your next spell', text: 'A level 1 to 5 spell does all the damage it can.' + (n ? ' It hurts this time: ' + (n + 1) + 'd12 necrotic for every level of the spell.' : '') }], ready ? 'Your next spell does all it can' : n ? 'The next one hurts you' : 'The first one is free, after that it hurts');
  }
}
// undefined: not one of these. false: nothing was spent
function mightyDeed(pc, c, w, foe, say, no) {
  var quit = function(t) { undoLastSilently(); no(t); return false; }, dc = function(ab) { return 8 + getProfBonus(heroLv(pc)) + hMod(effectiveAbility(pc, ab)); };
  if (!/^(hum|tremor|hurl|nimbus|over|awe\w+)$/.test(w.id)) return undefined; if (!c || !combatActive) return quit('Only in a fight');
  if (w.only && (!foe || w.only.indexOf(foe.id) < 0)) return quit(w.why || 'Not them');
  if (w.id === 'hum') { combatants.forEach(function(x) { if (x.humming === c.id) delete x.humming; }); foe.humming = c.id; say(foe.name + ' feels a faint tremor'); }
  else if (w.id === 'tremor') { delete foe.humming; logCombat(pc.name + ' ended the tremor in ' + foe.name, 'info'); promptSave(foe, 'con', dc('wis'), { source: 'Quivering Palm', by: c.id, leave: { kind: 'tremor', by: pc.name } }); }
  else if (w.id === 'hurl') {
    if (!sufferCondition(foe, 'Away', { keep: true })) return quit(foe.name + ' can\'t be sent away'); foe.condMeta.Away = { hell: c.id, turns: combatants[currentTurn] === c ? 2 : 1 };
    c.turnUsed.landed = []; say(foe.name + ' falls through a hole in the world');
  } else if (w.id === 'nimbus') { giveEffect(c, 'Holy Nimbus', 10, { nimbus: 10, glow: true, sight: 30 }); say(pc.name + ' shines like the sun'); }
  else if (w.id === 'over') { giveEffect(c, 'Overchannel', 10, { over: true }); pc.spent = pc.spent || {}; pc.spent.over = (pc.spent.over || 0) + 1; } // a long rest clears it
  else {
    if (c.concentrating) { dropLinkedConditions(c.name, c.concentrating); logCombat(c.name + ' let go of ' + c.concentrating, 'info'); } c.concentrating = 'Draconic Presence';
    giveEffect(c, 'Draconic Presence', 10, { presence: w.id.slice(3), dc: dc('cha') }, { caster: c.name, spell: 'Draconic Presence' }); combatants.forEach(function(x) { x.calm = (x.calm || []).filter(function(i) { return i !== c.id; }); });
    say(w.id === 'aweCharmed' ? 'Nobody can look away from ' + pc.name : pc.name + ' has the eyes of a dragon');
  }
  return true;
}
// An attack or a spell attack by a hero landed
function noteLanded(c, t, a) { var tu = ensureTurnUsed(c); tu.landed = (tu.landed || []).concat(t.id); if (a && /unarmed|fist|flurry/i.test(a.name || '')) tu.fists = (tu.fists || []).concat(t.id); }

// Start of an enemy's turn: who is it standing too close to?
function mightyTurn(c) {
  var me = mapState.tokens[c.id]; if (c.type !== 'enemy' || c.hp <= 0 || outOfPlay(c) || !me) return;
  combatants.forEach(function(x) {
    var at = mapState.tokens[x.id]; if (x.type !== 'ally' || x.hp <= 0 || !at || outOfPlay(x)) return; var ft = gapFt(at, me), sun = fx(x, 'nimbus'), awe = fx(x, 'presence');
    if (sun && ft <= 30 && !wallIn(at, me)) hurtLine.push({ title: c.name + ' stands in ' + x.name + '\'s light', note: '10 radiant at the start of its turn within 30 ft.', dice: '10', type: 'radiant', ids: [c.id], say: 'was burned by ' + x.name + '\'s light' });
    if (awe && ft <= (awe.effects.near || 60) && (c.calm || []).indexOf(x.id) < 0 && !hasCond(c, awe.effects.presence)) promptSave(c, 'wis', awe.effects.dc, { source: x.name + '\'s presence', by: x.id, condition: awe.effects.presence, link: awe.effects.near ? null : { caster: x.name, spell: 'Draconic Presence' }, leave: { kind: 'calm', id: x.id } });
  });
}
// End of a warlock's turn: back from hell
function mightyEnd(c) {
  combatants.forEach(function(t) {
    var A = hasCond(t, 'Away') && (t.condMeta || {}).Away; if (!A || A.hell !== c.id || --A.turns > 0) return;
    dropCond(t, 'Away'); logCombat(t.name + ' is back', 'info'); if (/fiend/.test(kindOf(t))) return;
    hurtLine.push({ title: t.name + ' is back from hell', note: '10d10 psychic for what it saw there. ' + c.name + ' rolls.', dice: '10d10', type: 'psychic', ids: [t.id], say: 'saw things nobody should' }); nextHurt();
  });
}
function tremorEnds(t, o, passed) {
  if (t.hp <= 0) return;
  if (!passed) { var was = t.hp; applyHpDamage(t, t.hp + (t.tempHp || 0), {}); logCombat(t.name + ' dropped', 'damage', was + ' to ' + t.hp + ' HP'); return; }
  hurtLine.push({ title: 'The tremor in ' + t.name, note: '10d10 necrotic. ' + o.by + ' rolls.', dice: '10d10', type: 'necrotic', ids: [t.id], say: 'was shaken from inside' }); nextHurt();
}
// The most the dice can do, or 0. Called once for a spell, and it uses the effect up
function overchannels(c, pc, spell, dice, up) {
  var s = fx(c, 'storm'), most = function() { return diceMax(dice) + (up > 0 && spell.upcastDice ? up * diceMax(spell.upcastDice) : 0); }; if (s && STORMY.test(low(spell.damageType || '')) && /d/.test(dice || '')) { endEffect(c, s); return most(); }
  var b = fx(c, 'over'); if (!b || !(spell.level > 0) || spell.level > 5 || spell.itemId || !/d/.test(dice || '') || spell.kind !== 'attack' && spell.kind !== 'save' || classLv(pc, 'Wizard') < 14) return 0;
  endEffect(c, b); var n = (pc.spent || {}).over || 0;
  if (n > 1) { hurtLine.push({ title: c.name + ' pushed the magic too far', note: n * spell.level + 'd12 necrotic, and nothing makes it less. ' + c.name + ' rolls.', dice: n * spell.level + 'd12', type: '', ids: [c.id], say: 'pushed the magic too far' }); setTimeout(nextHurt, 400); }
  return most();
}
// Nature's Sanctuary: beasts and plants think twice. The same question as the Sanctuary spell, or null
function wildFriend(a, t) {
  var pc = t.type === 'ally' && heroOf(t); if (!pc || !knows(pc, 'Nature\'s Sanctuary') || !/beast|plant/.test(kindOf(a)) || (a.calm || []).indexOf(t.id) >= 0) return null;
  return { wild: true, effects: { sanct: 8 + getProfBonus(heroLv(pc)) + hMod(effectiveAbility(pc, 'wis')) } };
}
// Tranquility: a monk of the open hand wakes up with a Sanctuary around them, until they hurt somebody
function calmMonks() {
  var calm = aliveHeroes().filter(function(p) { return knows(p, 'Tranquility'); }); if (!calm.length) return;
  calm.forEach(function(p) {
    var c = heroOut(p), dc = 8 + getProfBonus(p.level) + hMod(effectiveAbility(p, 'wis')); if (c) return giveEffect(c, 'Sanctuary', A_LONG_TIME, { sanct: dc });
    var m = p.marks = p.marks || { cut: 0, conds: [], why: '' }; // not in the turn order: it waits with them
    m.buffs = (m.buffs || []).filter(function(b) { return b.name !== 'Sanctuary'; }).concat({ id: uniqueId(), name: 'Sanctuary', rounds: A_LONG_TIME, icon: '', effects: { sanct: dc }, link: null });
  });
}
// Indomitable Might: the die that gets a Strength check to their score, 0 when it doesn't count
function mightFloor(pc, key) { // what the d20 counts as at least
  var c = pc && heroOut(pc), talks = pc && fx(c || { buffs: (pc.marks || {}).buffs }, 'glib'), glib = talks && (key === 'cha' || SKILL_ABILITY[key] === 'cha') ? 15 : 0;
  return pc && (key === 'athletics' || key === 'str') && knows(pc, 'Indomitable Might') ? Math.max(0, effectiveAbility(pc, 'str') - checkBonusFor(c || { name: pc.name, type: 'ally', conditions: [] }, key)) : glib;
}
