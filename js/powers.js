// ============================================================
// POWERS THAT RUN OUT: Rage, Ki, Channel Divinity, Lay on Hands, Hit Dice…
// limitedPowers(pc) is the one list, by class and level. What's been spent is
// pc.spent[key]; rests give it back. Phones get the list as pc.sheet.powers and
// send { type: 'usePower', pcId, key, way, n, target, roll }.
//   way.cost   action, bonus or free     way.n     how many it takes (1 if left out)
//   way.ask    friend, foe, amount, roll or slot: what the phone asks first
// ============================================================
// Metamagic. `spells` in each way lists what it can bend, `did` is how the log says it. castSpell carries the choice as `bend`
var BENDS = {
  careful: { name: 'Careful spell', did: 'shaped', n: 1, text: 'Friends caught in it make the save by themselves.', fits: function(s) { return s.kind === 'save' && s.aoeFt; } },
  distant: { name: 'Distant spell', did: 'stretched', n: 1, text: 'It reaches twice as far.', fits: function(s) { return s.range > 0; } },
  empowered: { name: 'Empowered spell', did: 'empowered', n: 1, text: 'Roll some of the damage dice again.', fits: function(s) { return s.dice && s.kind !== 'heal' && s.damageType; } },
  extended: { name: 'Extended spell', did: 'extended', n: 1, text: 'It lasts twice as long.', fits: function(s) { return s.concentration || s.kind === 'buff'; } },
  heightened: { name: 'Heightened spell', did: 'heightened', n: 3, text: 'One creature has disadvantage on the save.', fits: function(s) { return s.kind === 'save'; } },
  quickened: { name: 'Quickened spell', did: 'quickened', n: 2, text: 'Cast it with your bonus action. After that, no more big spells this turn, only cantrips.', fits: function(s) { return spellCost(s) === 'action'; } },
  subtle: { name: 'Subtle spell', did: 'quietly cast', n: 1, text: 'No words and no gestures, so nobody can counter it.', fits: function() { return true; } },
  twinned: { name: 'Twinned spell', did: 'twinned', n: 1, text: 'It hits a second target too. Costs as many points as the spell\'s level.', fits: function(s) { return !s.aoeFt && !s.rays && !s.sure && !s.free && !(s.many > 1) && s.range > 0; } }
};
function bendsKnown(pc) { return (pc.bends || []).filter(function(k) { return BENDS[k]; }); }
function bendWays(pc, lv) {
  var most = lv >= 17 ? 4 : lv >= 10 ? 3 : lv >= 3 ? 2 : 0, known = bendsKnown(pc), ready = (pc.spells || []).map(function(s) { return castReady(pc, s); });
  if (!most) return [];
  var pick = { id: 'learn', cost: 'free', ask: 'pick', count: most, picked: known, name: known.length >= most ? 'Change your metamagic' : 'Pick your metamagic', peace: known.length >= most, text: 'You know ' + most + ' ways to bend a spell.',
    picks: Object.keys(BENDS).map(function(k) { return { id: k, name: BENDS[k].name, line: BENDS[k].text }; }) };
  return known.map(function(k) {
    var b = BENDS[k], again = Math.max(1, hMod(effectiveAbility(pc, 'cha')));
    return { id: k, bend: true, cost: k === 'quickened' ? 'bonus' : 'action', n: b.n, again: again, name: b.name, text: b.text + (k === 'twinned' ? '' : ' ' + b.n + (b.n > 1 ? ' points.' : ' point.')), spells: ready.filter(b.fits).map(function(s) { return s.name; }) };
  }).concat([pick]);
}
// A dragonborn's breath depends on the dragon in the family. It is cast like a spell, from castSpell
var DRAGONS = { black: ['acid', 'line'], blue: ['lightning', 'line'], brass: ['fire', 'line'], bronze: ['lightning', 'line'], copper: ['acid', 'line'], gold: ['fire', 'cone'], green: ['poison', 'cone', 'con'], red: ['fire', 'cone'], silver: ['cold', 'cone', 'con'], white: ['cold', 'cone', 'con'] };
function dragonOf(pc) { return DRAGONS[pc.dragon] ? pc.dragon : Object.keys(DRAGONS).find(function(k) { return low(pc.race || '').indexOf(k) >= 0; }) || ''; }
function breathSpell(pc) {
  var d = DRAGONS[dragonOf(pc)], lv = parseInt(pc.level, 10) || 1; if (!d || !/dragonborn/i.test(pc.race || '')) return null;
  return { name: cap(d[0]) + ' breath', level: 0, kind: 'save', saveAbility: d[2] || 'dex', saveDC: 8 + getProfBonus(lv) + hMod(effectiveAbility(pc, 'con')), dice: (lv >= 16 ? 5 : lv >= 11 ? 4 : lv >= 6 ? 3 : 2) + 'd6', damageType: d[0], aoeShape: d[1], aoeFt: d[1] === 'line' ? 30 : 15, range: 0, halfOnSave: true, power: 'breath' };
}
function breathWays(pc) {
  var s = breathSpell(pc), mine = dragonOf(pc);
  var pick = { id: 'dragon', cost: 'free', ask: 'pick', count: 1, picked: mine ? [mine] : [], peace: !!mine, name: mine ? 'Change your dragon' : 'Pick your dragon', text: 'It decides what you breathe, and what barely hurts you.',
    picks: Object.keys(DRAGONS).map(function(k) { return { id: k, name: cap(k), line: cap(DRAGONS[k][0]) + ', ' + (DRAGONS[k][1] === 'line' ? '30 ft line' : '15 ft cone') }; }) };
  return s ? [{ id: 'breathe', cost: 'action', spell: s, name: 'Breathe ' + s.damageType, text: s.aoeFt + ' ft ' + s.aoeShape + ', ' + s.dice + ' ' + s.damageType + '. ' + ABILITY[s.saveAbility] + ' save, DC ' + s.saveDC + ', for half.' }, pick] : [pick];
}
function limitedPowers(pc) {
  var lv = heroLv(pc), as = function(k) { lv = heroLv(pc, k); return classLv(pc, k) > 0; }, out = [], f = pc.features || [], spent = pc.spent || {}, race = String(pc.race || '').toLowerCase();
  var mod = function(k) { return Math.floor((effectiveAbility(pc, k) - 10) / 2); }, step = function(list) { return list.reduce(function(n, x) { return lv >= x[0] ? x[1] : n; }, 0); };
  var add = function(key, name, max, per, ways, line) { if (max > 0) out.push(Object.assign({ key: key, name: name, max: max, left: Math.max(0, max - (spent[key] || 0)), per: per, ways: ways }, line ? { line: line } : {})); }, given = givenSpells(pc), picked = function(list, keys) { return keys.map(function(k) { return list[k] && list[k].name; }).filter(Boolean).join(', '); };
  // as('Monk') asks if they are one, and from there lv counts only those levels
  if (as('Barbarian') || f.indexOf('Rage') >= 0) add('rage', 'Rage', step([[1, 2], [3, 3], [6, 4], [12, 5], [17, 6], [20, 99]]), 'long', []);
  var fights = as('Fighter');
  if (f.indexOf('Second Wind') >= 0) add('wind', 'Second Wind', 1, 'short', []);
  if (f.indexOf('Action Surge') >= 0) add('surge', 'Action Surge', lv >= 17 ? 2 : 1, 'short', []);
  if (fights) add('indomitable', 'Indomitable', step([[9, 1], [13, 2], [17, 3]]), 'long', []);
  as('Bard'); if (f.indexOf('Bardic Inspiration') >= 0) add('bardic', 'Bardic Inspiration', Math.max(1, mod('cha')), lv >= 5 ? 'short' : 'long', []);
  if (as('Monk')) add('ki', 'Ki', lv >= 2 ? lv : 0, 'short', pathWays(pc, 'ki').concat(mightyWays(pc, 'ki'), [
    { id: 'flurry', cost: 'bonus', name: 'Flurry of Blows', text: 'Two unarmed strikes, after you attack.' },
    { id: 'dodge', cost: 'bonus', name: 'Patient Defense', text: 'Dodge as a bonus action.' },
    { id: 'dash', cost: 'bonus', name: 'Step of the Wind: dash', text: 'Move your whole speed again.' },
    { id: 'slip', cost: 'bonus', name: 'Step of the Wind: disengage', text: 'Walk away without anyone swinging at you.' }].concat(
    lv >= 18 ? [{ id: 'empty', deed: true, cost: 'action', n: 4, name: 'Empty Body', text: 'Invisible for a minute, and half damage from everything but force. Takes 4.' }] : [], lv >= 5 ? [{ id: 'stun', cost: 'free', ask: 'foe', name: 'Stunning Strike', text: 'Right after you hit someone. They save or are stunned.' }] : [], [{ id: 'note', cost: 'free', ask: 'amount', name: 'Spend ki yourself', text: 'For a power that isn\'t in the list.' }])));
  if (as('Cleric') || as('Paladin')) {
    var pal = !classLv(pc, 'Cleric'), oath = low(subOf(pc, 'Cleric')), sworn = classLv(pc, 'Paladin') && pathOf(halfOf(pc, 'Paladin')), old = !sworn || sworn.srd, ways = pal && !old ? [] : [{ id: 'turn', cost: 'action', name: pal ? 'Turn the Unholy' : 'Turn Undead', text: 'Undead' + (pal ? ' and fiends' : '') + ' within 30 ft save or flee from you.' }];
    if (/life/.test(oath)) ways.push({ id: 'life', cost: 'action', name: 'Preserve Life', text: 'Heal everyone hurt within 30 ft, ' + lv * 5 + ' HP shared out, up to half their HP.' });
    if (classLv(pc, 'Paladin') >= 3 && old) ways.push({ id: 'weapon', cost: 'action', name: 'Sacred Weapon', text: signed(Math.max(1, mod('cha'))) + ' to hit for a minute.' });
    ways = ways.concat(pathWays(pc, 'channel')); ways.push({ id: 'note', cost: 'action', name: 'Something else', text: 'Another power your DM allows.' });
    add('channel', 'Channel Divinity', pal ? (lv >= 3 ? 1 : 0) : step([[2, 1], [6, 2], [18, 3]]), 'short', ways);
  }
  if (as('Paladin')) {
    add('hands', 'Lay on Hands', lv * 5, 'long', [{ id: 'heal', cost: 'action', ask: 'friend', amount: true, name: 'Heal with a touch', text: 'As many HP as you like, from what\'s left.' }, { id: 'cure', cost: 'action', ask: 'friend', n: 5, name: 'Cure poison or disease', text: 'Takes 5.' }]);
    add('sense', 'Divine Sense', 1 + Math.max(0, mod('cha')), 'long', [{ id: 'sense', deed: true, cost: 'action', name: 'Feel for good and evil', text: 'You notice celestials, fiends and undead within 60 ft.' }]);
  }
  if (as('Druid')) add('shape', 'Wild Shape', lv >= 2 ? 2 : 0, 'short', pc.shape ? [] : [{ id: 'beast', cost: moonDruid(pc) ? 'bonus' : 'action', ask: 'beast', name: 'Turn into a beast', text: 'Its HP and attacks instead of yours, for up to ' + Math.floor(lv / 2) + ' hour' + (lv > 3 ? 's' : '') + '.', beasts: shapesFor(pc).map(function(k) { return { name: k, line: (ELEMENT_SHAPES.indexOf(k) >= 0 ? 'Takes both uses. ' : '') + beastLine(k) }; }) }]);
  if (as('Sorcerer')) add('sorcery', 'Sorcery points', lv >= 2 ? lv : 0, 'long', bendWays(pc, lv).concat(mightyWays(pc, 'sorcery'), [{ id: 'slot', cost: 'bonus', ask: 'slot', name: 'Turn points into a spell slot', text: '2 points for level 1, 3 for level 2, 5 for level 3.', why: (pc.spellSlots || []).some(function(s) { return s && s.used; }) ? '' : 'You have all your slots' }]));
  if (as('Wizard')) add('recovery', 'Arcane Recovery', 1, 'long', [{ id: 'recover', cost: 'free', peace: true, name: 'Get spell slots back', text: 'After a short rest, up to ' + Math.ceil(lv / 2) + ' level' + (lv > 2 ? 's' : '') + ' of slots.' }]);
  if (/dragonborn/.test(race)) add('breath', 'Breath Weapon', 1, 'short', breathWays(pc));
  if (as('Sorcerer') && knows(pc, 'Dragon Ancestor') && !/dragonborn/.test(race)) add('ancestor', 'Dragon Ancestor', 99, 'long', breathWays(pc), dragonOf(pc) ? cap(dragonOf(pc)) + ' dragon' : 'Not picked yet');
  if (as('Warlock') && lv >= 2) add('pacts', 'Invocations', 99, 'long', pactWays(pc), picked(PACTS, pc.pacts || []) || 'Not picked yet');
  if (knows(pc, 'Hunter\'s Prey')) add('prey', 'Hunter\'s Prey', 99, 'long', [pickWay('prey', PREY, 1, pc.prey ? [pc.prey] : [], pc.prey ? 'Change how you hunt' : 'Pick how you hunt', 'What you learned about fighting.')], picked(PREY, [pc.prey]) || 'Not picked yet');
  deedPowers(pc, add); giftPowers(pc, add);
  Object.keys(given).forEach(function(n) { if (/^born/.test(given[n])) add(given[n], n, 1, 'long', [], 'Once a day without a slot'); });
  if (/half-?orc/.test(race)) add('endure', 'Relentless Endurance', 1, 'long', []);
  // One pile for each class: a fighter's d10s and a rogue's d8s
  var con = mod('con'), song = songFor(pc), piles = halves(pc);
  piles.forEach(function(h, i) { var die = HIT_DIE[h.cls] || 8; add(i ? 'hd2' : 'hd', piles.length > 1 ? 'Hit Dice, d' + die : 'Hit Dice', heroLv(h), 'half', [{ id: 'hd', song: song || undefined, cost: 'free', ask: 'dice', peace: true, die: die, con: con, name: 'Rest and heal', text: 'Each is a d' + die + signedOrNot(con) + '. Roll them on a short rest.' }]); });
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
    if (sleepsBadly(pc)) return; if (rest === 'long') dropShape(pc);
    var had = pc.spent || {}, now = {};
    limitedPowers(pc).forEach(function(p) {
      var s = had[p.key] || 0; if (!s) return;
      if (/^hd/.test(p.key)) s = rest === 'long' ? Math.max(0, s - Math.max(1, Math.floor(p.max / 2))) : s; else if (rest === 'long' || p.per === 'short') s = 0;
      if (s) now[p.key] = s;
    });
    if (rest === 'short' && now.sorcery && knows(pc, 'Sorcerous Restoration')) now.sorcery = Math.max(0, now.sorcery - 4);
    pc.spent = now; delete pc.tended; pathRest(pc, rest === 'long');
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
  if (w.bend || w.spell) return; // those arrive as castSpell
  if (w.ask === 'pick') {
    var chose = (Array.isArray(req.picks) ? req.picks : []).filter(function(k, i, all) { return w.picks.some(function(x) { return x.id === k; }) && all.indexOf(k) === i; }).slice(0, w.count); if (!chose.length) return;
    if (w.id === 'learn') pc.bends = chose; else if (w.id === 'pacts') pc.pacts = chose; else if (w.id === 'prey') pc.prey = chose[0]; else if (w.deed || w.many) deedPick(pc, w.id, w.many ? chose : chose[0]); else if (!breathSpell(Object.assign({}, pc, { dragon: chose[0] }))) pc.dragon = chose[0];
    else { var before = DRAGONS[dragonOf(pc)]; pc.resist = (pc.resist || []).filter(function(r) { return !before || r !== before[0]; }).concat([DRAGONS[chose[0]][0]]); pc.dragon = chose[0]; recomputePcCombat(pc); }
    showToast(pc.name + ' picked ' + sayNames(chose.map(function(k) { return low(w.picks.find(function(x) { return x.id === k; }).name); })), 'success'); done(); return;
  }
  var n = w.n || (w.ask === 'amount' || w.amount || w.ask === 'dice' ? Math.max(1, Math.min(999, parseInt(req.n, 10) || 1)) : 1), level = Math.max(1, Math.min(5, parseInt(req.n, 10) || 1));
  if (w.ask === 'slot') n = [0, 2, 3, 5, 6, 7][level]; if (w.gratis) n = 0; if (w.id === 'beast' && ELEMENT_SHAPES.indexOf(req.beast) >= 0) n = 2;
  if (p.left < n) { no(p.left ? 'You only have ' + p.left + ' left' : 'None left. It comes back when you rest'); return; }
  if (combatActive && c) {
    if (w.peace) { no('That needs a rest'); return; }
    if (!w.any && !requireTurn(c)) return;
    var can = combatantCanAct(c); if (!can.ok && !w.any) { no('You can\'t: ' + low(can.reason)); return; }
    if (w.cost !== 'free' && !actionAvailable(c, w.cost)) { no('Already used your ' + w.cost + ' this turn'); return; }
  }
  // Ki spent on something every hero can do: the ordinary rules, paid with the bonus action
  var plain = { dodge: 'Dodge', dash: 'Dash', slip: 'Disengage' }[w.id];
  if (plain) { if (c && processToggleFeature({ combatantId: c.id, feature: plain }, 'bonus')) { spendUse(pc, p.key, n); done(); } else if (!c) no('Only in a fight'); return; }
  var friend = w.ask === 'friend' ? party.find(function(x) { return x.id === req.target; }) : null, fc = friend && combatants.find(function(x) { return x.type === 'ally' && x.name === friend.name; }), foe = w.ask === 'foe' ? combatants.find(function(x) { return x.id === req.target && x.type !== 'ally' && x.hp > 0; }) : null;
  if (w.ask === 'friend' && !friend || w.ask === 'foe' && !foe) return;
  var tooFar = function(t) { return combatActive && c && t && t !== c && mapState.tokens && mapState.tokens[c.id] && mapState.tokens[t.id] && gapFt(mapState.tokens[c.id], mapState.tokens[t.id]) > (w.ft || 5); };
  if (tooFar(fc) || tooFar(foe)) { no(w.ft ? 'That\'s too far away' : 'You need to be next to them'); return; }
  if (fc && fc.isDead) { no(friend.name + ' is dead'); return; }
  if (w.id === 'cure' && nothingToCure('Lay on Hands', fc || { conditions: ((friend.marks || {}).conds || []) })) { no((friend === pc ? 'You\'re' : friend.name + ' is') + ' not poisoned or sick, so you still have it'); return; }
  if (w.id === 'beast' && !canBecome(pc, req.beast)) { no('You can\'t become that yet'); return; }
  if (w.id === 'turn' && !turnable(pc, c).length) { no('Nothing within 30 ft fears a holy symbol, so you still have it'); return; }
  snapshotBeforeAction(pc.name + '\'s ' + (w.id === 'note' || w.id === 'hd' || w.id === 'beast' ? p.name : w.name));
  if (combatActive && c && w.cost !== 'free') spendActionFor(c, w.cost);
  var say = function(t, detail) { logCombat(t, 'heal', detail || ''); showToast(t, 'success'); };
  if (w.deed) { if (doDeed(pc, c, w, foe || fc, req, say, no) === false) return; }
  else if (w.id === 'heal') { var got = healHero(friend, n); if (!got) { undoLastSilently(); no(friend.name + ' isn\'t hurt'); return; } n = got; say(pc.name + ' laid hands on ' + (friend === pc ? 'their own wounds' : friend.name) + ' and healed ' + got); }
  else if (w.id === 'cure') { if (fc) { fc.conditions = (fc.conditions || []).filter(function(x) { return x !== 'Poisoned' && x !== 'Diseased'; }); if (fc.condMeta) { delete fc.condMeta.Poisoned; delete fc.condMeta.Diseased; } } say(pc.name + ' cured ' + (friend === pc ? 'themselves' : friend.name)); }
  else if (w.id === 'hd') { var each = Math.max(0, Math.min(n * w.die, parseInt(req.roll, 10) || 0) + (w.song ? Math.max(0, Math.min(w.song.die, parseInt(req.song, 10) || 0)) : 0)) + n * w.con, up = healHero(pc, Math.max(0, each)); if (w.song && req.song) pc.sang = restAsk.id; say(pc.name + ' rested and healed ' + up + (w.song && req.song ? ', to ' + (w.song.by === pc.name ? 'their own' : w.song.by + '\'s') + ' music' : ''), n + ' Hit ' + (n > 1 ? 'Dice' : 'Die')); }
  else if (w.id === 'slot') { var s = (pc.spellSlots || [])[level - 1]; if (!s || !s.used) { undoLastSilently(); no('You have no spent level ' + level + ' slot'); return; } s.used--; say(pc.name + ' turned sorcery points into a level ' + level + ' slot'); }
  else if (w.id === 'recover') { var left = Math.ceil((classLv(pc, 'Wizard') || heroLv(pc, 'Druid')) / 2), any = 0; for (var l = Math.min(5, left); l > 0; l--) { var sl = (pc.spellSlots || [])[l - 1]; while (sl && sl.used > 0 && left >= l) { sl.used--; left -= l; any++; } } if (!any) { undoLastSilently(); no('You haven\'t spent any slots yet'); return; } say(pc.name + ' got ' + any + ' spell slot' + (any > 1 ? 's' : '') + ' back'); }
  else if (w.id === 'flurry') { if (c) ensureTurnUsed(c).flurry = 2; say(pc.name + ' used Flurry of Blows'); }
  else if (w.id === 'weapon') { if (c) giveEffect(c, 'Sacred Weapon', 10, { attack: Math.max(1, Math.floor((effectiveAbility(pc, 'cha') - 10) / 2)), enchants: true }); say(pc.name + '\'s weapon shines with holy light'); }
  else if (w.id === 'life') shareHealing(pc, c, heroLv(pc, 'Cleric') * 5, say);
  else if (w.id === 'beast') { takeShape(pc, req.beast, 'wild'); say(pc.name + ' turned into ' + anA(req.beast)); }
  else if (w.id === 'turn') turnUnholy(pc, c);
  else if (w.id === 'stun') { if (c) delete ensureTurnUsed(c).struck; promptSave(foe, 'con', 8 + getProfBonus(parseInt(pc.level, 10) || 1) + Math.floor((effectiveAbility(pc, 'wis') - 10) / 2), { condition: 'Stunned', duration: 1, source: 'Stunning Strike' }); }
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
  var kinds = classLv(pc, 'Paladin') ? /undead|fiend/i : /undead/i;
  return combatants.filter(function(x) { return x.type !== 'ally' && x.hp > 0 && !natural(x, 'Turn Immunity') && kinds.test(x.creatureType || inferCreatureType(x.name) || '') && (!c || !(mapState.tokens || {})[c.id] || !(mapState.tokens || {})[x.id] || gapFt(mapState.tokens[c.id], mapState.tokens[x.id]) <= 30); });
}
function turnUnholy(pc, c) {
  var lv = classLv(pc, 'Cleric'), dc = spellSaveDC(pc, {}), crMax = lv ? [[17, 4], [14, 3], [11, 2], [8, 1], [5, 0.5]].filter(function(x) { return lv >= x[0]; })[0] : null;
  var who = turnable(pc, c); logCombat(pc.name + ' held up a holy symbol', 'info');
  requestRolls(pc.name + ' turns them: Wisdom save', who.map(function(x) { return { id: 't' + x.id, label: x.name, sub: 'DC ' + dc + ', ' + signed(saveBonusFor(x, 'wis')), adv: Math.min(1, saveAdvFor(x, true, 'wis') + (natural(x, 'Turn Resistance') || natural(x, 'Turn Defiance') ? 1 : 0)), save: { id: x.id, dc: dc, bonus: saveBonusFor(x, 'wis') } }; }), function(res) {
    who.forEach(function(x) {
      var r = res['t' + x.id]; if (r === undefined || r === null) return; var total = r + saveBonusFor(x, 'wis'), d = total + ' against DC ' + dc;
      if (total >= dc || maybeLegendaryResist(x)) { logCombat(x.name + ' stood its ground', 'info', d); return; }
      if (crMax && cvCrNum(x) <= crMax[1]) { applyHpDamage(x, x.hp, { sure: true }); logCombat(x.name + ' was destroyed by holy light', 'death', d); return; }
      sufferCondition(x, 'Turned', { duration: 10, by: c.id }); logCombat(x.name + ' can\'t bear the sight of it and has to run', 'info', d);
    });
    renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
  });
}

// ── Short rest: everyone rolls their own Hit Dice ────────────
function shortRest() {
  if (!party.length) { showToast('Add the heroes on the Party page first', 'info'); return; }
  if (combatActive) { showToast('End the fight first', 'info'); return; }
  snapshotBeforeAction('the short rest');
  tossAndTurn(); party.forEach(function(pc) { if (sleepsBadly(pc)) return; restPact(pc); pc.lastRest = 'short'; }); strengthBack();
  restPowers('short'); restoreItemCharges('short');
  getToKnow(); passTime(60, { inside: true, hush: true, why: 'The party took a short rest' }); window.restAsk = { id: uniqueId() };
  savePartyStorage(); renderParty(); renderCombatants(); syncCombatState(); if (window.cloudSaveNow) window.cloudSaveNow();
  showRest(true);
}
// The Hit Dice to roll next: with two classes there are two piles
function diceLeft(pc) { var l = limitedPowers(pc).filter(function(x) { return /^hd/.test(x.key); }); return l.find(function(x) { return x.left > 0; }) || l[0]; }
function showRest(open) {
  if (!open && !document.getElementById('rest-modal')) return;
  var rows = aliveHeroes().filter(function(pc) { return !sleepsBadly(pc); }).map(function(pc) {
    var hp = typeof pc.currentHp === 'number' ? pc.currentHp : pc.maxhp, p = diceLeft(pc), hurt = hp < pc.maxhp;
    return '<div class="item-row"><div class="grow"><b>' + esc(pc.name) + '</b><div class="dim">' + (hurt ? hp + ' of ' + pc.maxhp + ' HP. ' + p.left + ' of ' + p.max + ' Hit Dice left, d' + p.ways[0].die : 'Not hurt') + '</div></div>' + (hurt && p.left ? '<button class="btn btn-ghost btn-sm" onclick="restFor(' + pc.id + ')">Roll for them</button>' : '') + '</div>';
  }).join('');
  popup('rest-modal', 440, 2500, '<h3>Short rest</h3><p class="note">Anyone who\'s hurt can roll Hit Dice on their phone now. Their HP goes up here as they do.</p>' + rows + '<div class="modal-btns"><button class="btn btn-gold" onclick="shut(\'rest-modal\')">Done</button></div>');
}
// One Hit Die at a time for somebody without a phone
function restFor(id) {
  var pc = party.find(function(p) { return p.id === id; }), w = diceLeft(pc).ways[0];
  askText('A Hit Die for ' + pc.name, { number: true, ok: 'Heal', note: 'Type what the d' + w.die + ' shows.' + (w.con ? ' Constitution (' + signed(w.con) + ') is added for you.' : '') }, function(v) { if (parseInt(v, 10) > 0) processUsePower({ pcId: id, key: diceLeft(pc).key, way: 'hd', n: 1, roll: v }); });
}
