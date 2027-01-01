// ============================================================
// WHAT THE SPELLS IN js/data/more-spells.js DO, besides their dice (DM side)
// `strike` on a buff: what the next weapon hit brings along (the smites, Hail of Thorns, Ensnaring Strike), settled by
// struck() from usedUp (magic.js). `up`: 'melee' or 'bow' when it only goes with that kind.
// `gnaw`: hurts at the start of every turn. `boom`: thunder when they walk. `absorb`, `breath`: see below.
// ============================================================
var WEAPONS3 = ['bludgeoning', 'piercing', 'slashing'], FIVE = ['acid', 'cold', 'fire', 'lightning', 'thunder'];
function pickType(list) { return list.map(function(t) { return { id: t, name: cap(t), text: '' }; }); }
function pcStep(pc) { return cantripStep(pc ? heroLv(pc) : 1); }
function letDown(c, name) { if (low(c.concentrating || '') === low(name)) { dropLinkedConditions(c.name, c.concentrating); c.concentrating = ''; } }
// Everyone close to a spot saves. The dice are rolled at the table and typed by the DM first
function burstAt(c, at, ft, o, spare) {
  var near = combatants.filter(function(x) { var p = mapState.tokens[x.id]; return x !== spare && p && x.hp > 0 && !outOfPlay(x) && gapFt(at, p) <= ft && !wallIn(at, p); }); if (!near.length) return;
  hurtLine.push({ title: o.name + ' bursts', note: o.dice + ' ' + o.type + ' to ' + sayNames(near.map(function(x) { return x.name; })) + ', ' + ABILITY[o.ab] + ' save for half. ' + c.name + ' rolls it, type the total.', dice: o.dice, type: o.type, ids: [], then: function(n) {
    askSaves(near.filter(function(x) { return byId(x.id); }), { name: o.name, spell: true, dice: o.dice, damageType: o.type, saveAbility: o.ab, saveDC: o.dc, saveHalf: true }, n, c, at);
  } }); nextHurt();
}

Object.assign(SPELL_WORK, {
  'sword burst': { me: true, spare: 'self' }, 'thunderclap': { me: true, spare: 'self' }, 'arms of hadar': { me: true, spare: 'self' }, 'earth tremor': { me: true, spare: 'self' },
  'create bonfire': {}, 'mind whip': { more: 1 }, 'grasping vine': { again: 'bonus' }, 'far step': { go: 60, again: 'bonus' }, 'thunder step': { go: 90 },
  'aura of vitality': { again: 'bonus', both: true }, 'crown of stars': { again: 'bonus', both: true, times: 7 }, 'healing spirit': { again: 'free', times: 'mod' },
  'crusader\'s mantle': { friends: 30 }, 'aura of life': { friends: 30 }, 'aura of purity': { friends: 30 }, 'circle of power': { friends: 30 },
  'elemental weapon': { choose: pickType(FIVE) }, 'dragon\'s breath': { choose: pickType(['acid', 'cold', 'fire', 'lightning', 'poison']) }, 'spirit shroud': { own: true, choose: pickType(['radiant', 'necrotic', 'cold']) },
  'absorb elements': { own: true, choose: pickType(FIVE) }, 'steel wind strike': { shots: 5 }
});
['acid', 'cold', 'fire', 'force', 'lightning', 'poison', 'psychic', 'thunder'].forEach(function(t, i, all) { if (!i) SPELL_WORK['chaos bolt'] = { choose: all.map(function(x, k) { return { id: x, name: (k + 1) + ', ' + x, text: k ? '' : 'Roll your 2d8 and 1d6 first, and go by either d8', as: { damageType: x } }; }) }; });
['blade ward', 'booming blade', 'green-flame blade', 'armor of agathys', 'ensnaring strike', 'hail of thorns', 'searing smite', 'thunderous smite', 'wrathful smite', 'blinding smite', 'staggering smite', 'banishing smite', 'zephyr strike', 'shadow blade', 'warding wind', 'shadow of moil'].forEach(function(n) { SPELL_WORK[n] = { own: true }; });

// ── What they give ───────────────────────────────────────────
function smite(name, dice, type, strike, o) { giveEffect(o.caster, name, 10, Object.assign({ weapon: true, once: true, strike: Object.assign({ dc: o.dc, up: o.up, name: name, sort: 'melee' }, strike) }, dice ? { extraDamageOnHit: dice, extraDamageType: type } : {}), o.link); return 'ready to strike'; }
function bladeSwing(t, o, name, type) { // Booming Blade, Green-Flame Blade: the swing comes with the spell
  var c = o.caster; if (!combatActive) return { no: 'It only means something in a fight' };
  var k = pcStep(o.pc) - 1, ids = combatants.filter(function(x) { return x.type !== c.type && x.hp > 0 && !outOfPlay(x) && within(c, x, 10); }).map(function(x) { return x.id; }); if (!ids.length) return { no: 'Nobody is close enough to swing at' };
  ensureTurnUsed(c).extra = { ids: ids, one: true, name: name };
  giveEffect(c, name, 1, Object.assign({ weapon: true, once: true, turnOnly: true, strike: { name: name, sort: 'melee', dice: k, mod: o.mod } }, k ? { extraDamageOnHit: k + 'd8', extraDamageType: type } : {})); return 'ready to swing. That attack is free';
}
Object.assign(SPELL_GIVES, {
  'blade ward': function(t, o) { giveEffect(o.caster, 'Blade Ward', 2, { resist: WEAPONS3.slice() }); return 'warded against weapons'; },
  'booming blade': function(t, o) { return bladeSwing(t, o, 'Booming Blade', 'thunder'); },
  'green-flame blade': function(t, o) { return bladeSwing(t, o, 'Green-Flame Blade', 'fire'); },
  'absorb elements': function(t, o) { soakUp(o.caster, FIVE.indexOf(o.choice) >= 0 ? o.choice : 'fire', 1 + o.up); return 'holding on to some of it'; },
  'armor of agathys': function(t, o) { var n = 5 + 5 * o.up; grantTempHp(o.caster, n); giveEffect(o.caster, 'Armor of Agathys', 600, { thorns: { dice: String(n), type: 'cold' }, frost: true }); return 'covered in frost, ' + o.caster.tempHp + ' temporary HP'; },
  'ensnaring strike': function(t, o) { return smite('Ensnaring Strike', '', '', { ab: 'str', cond: 'Restrained', sort: '', gnaw: { dice: (1 + o.up) + 'd6', type: 'piercing', while: 'Restrained' } }, o); },
  'hail of thorns': function(t, o) { return smite('Hail of Thorns', '', '', { sort: 'bow', burst: Math.min(6, 1 + o.up) + 'd10' }, o); },
  'searing smite': function(t, o) { return smite('Searing Smite', (1 + o.up) + 'd6', 'fire', { gnaw: { dice: '1d6', type: 'fire', ab: 'con' } }, o); },
  'thunderous smite': function(t, o) { return smite('Thunderous Smite', '2d6', 'thunder', { ab: 'str', cond: 'Prone', push: 10, over: true }, o); },
  'wrathful smite': function(t, o) { return smite('Wrathful Smite', '1d6', 'psychic', { ab: 'wis', cond: 'Frightened' }, o); },
  'blinding smite': function(t, o) { return smite('Blinding Smite', '3d8', 'radiant', { ab: 'con', cond: 'Blinded' }, o); },
  'staggering smite': function(t, o) { return smite('Staggering Smite', '4d6', 'psychic', { ab: 'wis', leave: { kind: 'effect', name: 'Staggered', rounds: 1, effects: { rattled: true, always: true, dizzy: true }, says: 'is reeling' }, over: true }, o); },
  'banishing smite': function(t, o) { return smite('Banishing Smite', '5d10', 'force', { sort: '', gone: 50 }, o); },
  'zephyr strike': function(t, o) { giveEffect(o.caster, 'Zephyr Strike', 10, { glides: true, zephyr: true, weapon: true, once: true, advAttack: true, extraDamageOnHit: '1d8', extraDamageType: 'force', strike: { name: 'Zephyr Strike', sort: '', wind: true } }, o.link); return 'as quick as the wind'; },
  'dragon\'s breath': function(t, o) { giveEffect(t, 'Dragon\'s Breath', 10, { breath: { type: o.choice || 'fire', dice: (3 + o.up) + 'd6', dc: o.dc } }, o.link); return 'breathing ' + (o.choice || 'fire'); },
  'shadow blade': function(t, o) {
    var c = o.caster, pc = o.pc, n = o.up >= 5 ? 5 : o.up >= 3 ? 4 : o.up >= 1 ? 3 : 2, m = pc ? Math.max(hMod(effectiveAbility(pc, 'str')), hMod(effectiveAbility(pc, 'dex'))) : 3;
    giveEffect(c, 'Shadow Blade', 10, { blade: { name: 'Shadow Blade', dice: n + 'd8' + (m ? signed(m) : ''), damageType: 'psychic', range: 5, melee: true, magical: true, bonus: m + getProfBonus(pc ? heroLv(pc) : 5) } }, o.link); return 'holding a blade of shadow';
  },
  'warding wind': function(t, o) { giveEffect(o.caster, 'Warding Wind', 100, { noArrows: true }, o.link); return 'inside a ring of wind'; },
  'crusader\'s mantle': function(t, o) { giveEffect(t, 'Crusader\'s Mantle', 10, { extraDamageOnHit: '1d4', extraDamageType: 'radiant', weapon: true }, o.link); return 'full of holy fire'; },
  'elemental weapon': function(t, o) { var n = o.up >= 4 ? 3 : o.up >= 2 ? 2 : 1; giveEffect(t, 'Elemental Weapon', 600, { attack: n, enchants: true, extraDamageOnHit: n + 'd4', extraDamageType: o.choice || 'fire', weapon: true }, o.link); return 'holding a weapon full of ' + (o.choice || 'fire'); },
  'holy weapon': function(t, o) { giveEffect(t, 'Holy Weapon', 600, { enchants: true, extraDamageOnHit: '2d8', extraDamageType: 'radiant', weapon: true }, o.link); return 'holding a shining weapon'; },
  'spirit shroud': function(t, o) { giveEffect(o.caster, 'Spirit Shroud', 10, { extraDamageOnHit: (1 + Math.floor(o.up / 2)) + 'd8', extraDamageType: o.choice || 'radiant', chills: true }, o.link); return 'surrounded by spirits'; },
  'life transference': function(t, o) {
    var c = o.caster; if (t === c) return { no: 'It has to be somebody else' }; if (t.isDead) return { no: t.name + ' is dead' }; // nothing lowers what it costs
    applyHpDamage(c, o.amount, {}); checkConcentration(c, o.amount); var n = healCreature(t, o.amount * 2); return n + ' HP better, and ' + c.name + ' lost ' + o.amount;
  },
  'aura of life': function(t, o) { giveEffect(t, 'Aura of Life', 100, { resist: ['necrotic'] }, o.link); return 'hard to drain'; },
  'aura of purity': function(t, o) { giveEffect(t, 'Aura of Purity', 100, { resist: ['poison'], calm: true, againstPoison: true }, o.link); return 'safe from poison'; },
  'circle of power': function(t, o) { giveEffect(t, 'Circle of Power', 100, { spellproof: true }, o.link); return 'hard to enchant'; },
  'shadow of moil': function(t, o) { giveEffect(o.caster, 'Shadow of Moil', 10, { foesDis: true, advAttack: true, resist: ['radiant'], thorns: { dice: '2d8', type: 'necrotic' } }, o.link); return 'wrapped in shadow'; },
  'power word heal': function(t) { if (t.isDead) return { no: t.name + ' is dead' }; healCreature(t, t.maxHp); ['Charmed', 'Frightened', 'Paralyzed', 'Stunned', 'Prone'].forEach(function(x) { if (hasCond(t, x)) dropCond(t, x); }); return 'whole again'; }
});

// ── What a failed save or a hit leaves ───────────────────────
Object.assign(SPELL_FAILS, {
  'mind sliver': function(t) { giveEffect(t, 'Mind Sliver', 1, { save: -2, oneRoll: true }); return 'worse at the next save'; },
  'lightning lure': function(t, o) { return dragIn(o.caster, t, 10) ? 'pulled closer' : ''; },
  'frostbite': function(t) { giveEffect(t, 'Frostbite', 1, { rattled: true }); return 'numb with cold'; },
  'infestation': function(t) { var p = mapState.tokens[t.id], go = [[0, -1], [1, 0], [0, 1], [-1, 0]][Math.floor(Math.random() * 4)], q = p && { x: p.x + go[0], y: p.y + go[1] }; if (!q || !openSquare(q.x, q.y, t) || wallIn(p, q)) return ''; mapState.tokens[t.id] = q; return 'stumbling about'; },
  'arms of hadar': function(t) { t.reactionUsed = true; return 'without a reaction until its turn'; },
  'compelled duel': function(t, o) { giveEffect(t, 'Duel with ' + o.caster.name, 10, { onlyHim: o.caster.id }, o.link); return 'drawn to ' + o.caster.name; },
  'dissonant whispers': function(t, o) {
    if (t.reactionUsed) return ''; t.reactionUsed = true; var at = mapState.tokens[t.id], p = at && runFrom(t, o.caster); if (!p) return 'terrified';
    mapState.tokens[t.id] = { x: p.x, y: p.y }; checkOpportunityAttacks(t, at, p); zoneWalk(t, at, walkSteps(mapState, at, p, whoWalks(t), combatants) || [p]); return 'running away';
  },
  'ray of sickness': function(t, o) { promptSave(t, 'con', o.dc, { source: 'Ray of Sickness', condition: 'Poisoned', duration: 1, magic: true, by: o.caster.id, prompt: 'Your stomach turns. Roll a d20.' }); return ''; },
  'mind whip': function(t) { t.reactionUsed = true; giveEffect(t, 'Mind Whip', 1, { halfTurn: true }); return 'able to do only one thing on its turn'; },
  'phantasmal force': function(t, o) { giveEffect(t, 'Phantasmal Force', 10, { gnaw: { dice: '1d6', type: 'psychic', dc: o.dc } }, o.link); return 'sure that it\'s real'; },
  'enemies abound': function(t, o) { giveEffect(t, 'Enemies Abound', 10, { allFoes: true }, o.link); return 'seeing enemies everywhere'; },
  'grasping vine': function(t, o) { return dragIn(o.caster, t, 20) ? 'pulled in by the vine' : ''; },
  'vitriolic sphere': function(t) { giveEffect(t, 'Acid', 1, { burns: { dice: '5d4', type: 'acid' } }); return 'covered in acid'; },
  'sickening radiance': function(t) { t.exhaustion = Math.min(6, exhaustionLevel(t) + 1); return 'more exhausted'; }
});
function runFrom(t, c) { // the farthest square from somebody they can get to
  var at = mapState.tokens[t.id], q = mapState.tokens[c.id], ft = combatantSpeedFt(t, heroBaseSpeed(t)); if (!at || !q || ft < 5) return null; var W = walkFrom(mapState, at, ft, whoWalks(t), combatants), now = gapFt(at, q);
  return Object.keys(W).map(function(k) { var z = k.split(','), p = { x: +z[0], y: +z[1], ft: W[k] }; p.w = gapFt(p, q); return p; }).filter(function(p) { return p.w > now && openSquare(p.x, p.y, t) && !trapAt(p); }).sort(function(a, b) { return b.w - a.w || a.ft - b.ft; })[0] || null;
}
Object.assign(STAYS, { 'create bonfire': { at: 'end' }, 'hunger of hadar': { at: 'start', sure: true }, 'sickening radiance': { at: 'start' }, 'cordon of arrows': { at: 'end' } });
SPELL_WORK['hunger of hadar'] = { calm: true };

// ── Weapon hits that carry something ─────────────────────────
// Spirit Shroud: whoever is hit can't heal for a turn
function shroudChills(c, t) { if (t && t.hp > 0 && fx(c, 'chills') && within(c, t, 10)) giveEffect(t, 'Spirits at them', 1, { noHeal: true }); }
// Does this effect go with this attack at all? Asked for the extra dice too (buffOnHitDice)
function goesWith(b, c, t, a) {
  if (b.effects && b.effects.chills && t && !within(c, t, 10)) return false; var s = b.effects && b.effects.strike; if (!s || !s.sort || !a) return true; if (a.spell) return false;
  return s.sort === 'bow' ? !a.melee && (parseInt(a.range, 10) || 5) > 15 : isMeleeAttack(c, t, a);
}
function struck(c, t, a, b) {
  var s = b.effects.strike, name = s.name, link = low(c.concentrating || '') === low(name) ? { caster: c.name, spell: name } : null, hero = heroOf(c); if (!t) return;
  if (s.burst) { var at = mapState.tokens[t.id]; letDown(c, name); if (at) burstAt(c, at, 5, { name: name, dice: s.burst, type: 'piercing', ab: 'dex', dc: s.dc }); return; }
  if (name === 'Booming Blade') { if (t.hp > 0) { giveEffect(t, 'Booming Blade', 1, { boom: { dice: (s.dice + 1) + 'd8' } }); logCombat(t.name + ' hums with thunder. Walking will hurt', 'info'); } return; }
  if (name === 'Green-Flame Blade') {
    var next = combatants.filter(function(x) { return x !== t && x.type === t.type && x.hp > 0 && !outOfPlay(x) && !x.hidden && within(t, x, 5); })[0], dice = s.dice ? s.dice + 'd8' + (s.mod ? signed(s.mod) : '') : String(Math.max(0, s.mod)); if (!next || dice === '0') return;
    hurtLine.push({ title: 'Green fire jumps to ' + next.name, note: dice + ' fire, no save.', dice: dice, type: 'fire', ids: [next.id], say: 'was burned by the green fire' }); nextHurt(); return;
  }
  if (s.wind) return letDown(c, name);
  if (t.hp <= 0) return letDown(c, name);
  if (s.gone) { if (t.hp <= s.gone && sufferCondition(t, 'Away', { link: link, by: c.id, spell: name })) logCombat(t.name + ' is gone', 'damage'); else letDown(c, name); return; }
  if (s.gnaw && !s.ab) { giveEffect(t, name, 10, { gnaw: Object.assign({ dc: s.dc }, s.gnaw) }, link); logCombat(t.name + ' is burning', 'damage'); return; }
  if (s.gnaw) giveEffect(t, name, 10, { gnaw: s.gnaw }, link); // goes by itself when the vines don't hold
  promptSave(t, s.ab, s.dc, { source: name, condition: s.cond || '', duration: s.over ? 0 : 10, link: s.over ? null : link, magic: true, by: c.id, push: s.push ? { by: c.id, ft: s.push } : null, leave: s.leave || null, prompt: c.name + '\'s ' + name + ' got you. Roll a d20.' });
  if (s.over) letDown(c, name);
}
// A miss with the swing of Booming Blade: nothing left of it
function bladeMissed(c, a) { if (!a.spell) (c.buffs || []).slice().forEach(function(b) { if (/^(Booming|Green-Flame) Blade$/.test(b.name) && b.effects.strike) endEffect(c, b); }); }
function boomWalk(c) {
  var b = fx(c, 'boom'); if (!b || !combatActive) return; endEffect(c, b);
  hurtLine.push({ title: 'Thunder breaks loose around ' + c.name, note: b.effects.boom.dice + ' thunder, because they walked.', dice: b.effects.boom.dice, type: 'thunder', ids: [c.id], say: 'walked into the thunder of the Booming Blade' }); nextHurt();
}

// ── The start and end of a turn ──────────────────────────────
function moreTurn(c) {
  (c.buffs || []).slice().forEach(function(b) {
    var g = (b.effects || {}).gnaw; if (!g || c.hp <= 0) return; if (g.while && !hasCond(c, g.while)) return endEffect(c, b);
    hurtLine.push({ title: b.name + ' hurts ' + c.name, note: g.dice + ' ' + g.type + (g.ab ? '. First a ' + ABILITY[g.ab] + ' save, DC ' + g.dc + ': if they make it, it\'s over.' : '.'), dice: g.dice, type: g.type, ids: [c.id], say: 'was hurt by ' + b.name,
      stopSays: g.ab ? 'They made it, it\'s over' : g.while ? 'They got loose' : 'They see through it', skip: function() { var x = byId(c.id), e = x && (x.buffs || []).find(function(y) { return y.id === b.id; }); if (!e) return; var by = e.link && combatants.find(function(y) { return y.name === e.link.caster; }); endEffect(x, e); logCombat(x.name + ' is rid of ' + b.name, 'heal'); if (by) letDown(by, b.name); } });
  });
  if (c.hp === 0 && !c.isDead && fx(c, 'resist') && fxName(c, 'Aura of Life') && healCreature(c, 1)) logCombat(c.name + ' gets up, thanks to the Aura of Life', 'heal');
  nextHurt();
}
function moreTurnEnd(c) { // the other half of Hunger of Hadar
  var at = mapState.tokens[c.id]; if (!combatActive || !at || c.hp <= 0) return;
  zonesHere().forEach(function(p) {
    if (low(p.spell) !== 'hunger of hadar' || !inZone(p, c, at)) return; var hero = heroOf(c), z = p.z, meta = { source: p.spell, magic: true, prompt: 'Something wet and cold finds you in the dark. Roll a d20.' };
    hurtLine.push({ title: c.name + ' ends the turn in the ' + p.spell, note: 'Dexterity save, DC ' + z.dc + '. 2d6 acid on a bad save.' + (hero ? ' ' + c.name + '\'s phone asks for the save.' : ''), dice: '2d6', type: 'acid', ids: [c.id], zone: { ab: 'dex', dc: z.dc, half: false, by: String(p.hold || '').split('|')[0], meta: meta }, ask: !hero && !resistLeft(c.id) && !lostSave(c, 'dex', z.dc) }); nextHurt();
  });
}

// ── Spells to use again and again ────────────────────────────
function keptMore(c, pc, spell, kept) { // after it's cast, the first time or again
  var W = workOf(spell.name), k = keptSpell(c, spell.name); if (!k) return;
  if (!kept && W.both) ensureTurnUsed(c).bonus = true; // the first one is this turn's bonus action
  if (W.times && !kept) { k.times = W.times === 'mod' ? Math.max(2, 1 + hMod(effectiveAbility(pc, mindOf(pc, spell)))) : W.times; if (!spell.concentration) k.left = 600; }
  if (W.times && --k.times <= 0) { c.ongoing = c.ongoing.filter(function(x) { return x !== k; }); logCombat(c.name + '\'s ' + spell.name + ' is used up', 'info'); letDown(c, spell.name); }
}
function afterStep(c, pc, spell, slot, from) { if (low(spell.name) === 'thunder step' && from) burstAt(c, from, 10, { name: spell.name, dice: slot + 'd10', type: 'thunder', ab: 'con', dc: spellSaveDC(pc, spell) }, c); }
// Dragon's Breath: a power on the sheet of whoever has it, as long as it lasts
function dragonWays(pc) {
  var c = heroOut(pc), b = c && fx(c, 'breath'), e = b && b.effects.breath; if (!e) return [];
  return [{ id: 'breathe', cost: 'action', name: 'Breathe ' + e.type, text: e.dice + ' ' + e.type + ' in a 15 ft cone, Dexterity save for half.', spell: { name: 'Breath of ' + e.type, level: 0, kind: 'save', saveAbility: 'dex', saveDC: e.dc, dice: e.dice, damageType: e.type, aoeShape: 'cone', aoeFt: 15, range: 0, cost: 'action', halfOnSave: true } }];
}

// ── Absorb Elements and Silvery Barbs: answers on the phone ──
function soakUp(c, type, n) {
  giveEffect(c, 'Absorb Elements', 2, { resist: [type], tillTurn: true });
  giveEffect(c, 'Stored ' + type, 2, { weapon: true, once: true, extraDamageOnHit: n + 'd6', extraDamageType: type, strike: { name: 'Stored ' + type, sort: 'melee', wind: true } });
}
function hasReady(pc, c, name) { return !silenced(c) && !shapeOf(c) && heroSpells(pc).some(function(s) { return s.name === name && !s.itemId; }) && (pc.spellSlots || []).some(function(s) { return s.max > 0 && s.used < s.max; }); }
function soakOffer(t, pc, r) {
  var type = low(r.damageType || ''); if (!(r.amount > 1) || FIVE.indexOf(type) < 0 || !hasReady(pc, t, 'Absorb Elements') || fxName(t, 'Absorb Elements')) return [];
  return [{ spell: 'Absorb Elements', soak: type, desc: 'Take ' + Math.floor(r.amount / 2) + ' instead of ' + r.amount + ', and your next melee hit does more ' + type }];
}
function barbsOffer(x, pc, t, r, by) { return canSpoil(r) && !r.crit && hasReady(pc, x, 'Silvery Barbs') && within(x, by, 60) && canSee(x, by) ? spoil(r, 'Silvery Barbs', 'A word at the right moment.', 'Say it') : null; }
// A fireball or a dragon's breath, after the save: only Absorb Elements helps now
function soakAsk(c, type, taken, was, by) {
  var pc = heroOf(c); if (!combatActive || !pc || !by || window.pendingReaction || c.reactionUsed || c.hp <= 0 || !combatantCanAct(c).ok) return; var o = soakOffer(c, pc, { amount: taken, damageType: type }); if (!o.length) return;
  window.pendingReaction = { id: uniqueId(), targetId: c.id, targetName: c.name, asked: [], hurtId: null, hurt: '', attackerId: by.id, attackerName: by.name, amount: taken, offers: o, was: null, hpBefore: was.hp, tempBefore: was.temp, failsBefore: 0, ts: new Date().toISOString() }; showReactBar();
}
function wordReact(req, P, me, pc) { // true when it was Absorb Elements
  var o = (P.offers || []).find(function(x) { return x.spell === req.spell; }); if (!o || !o.soak) return false;
  var slot = burnLowestSlot(pc, 1), less = P.amount - Math.floor(P.amount / 2); restoreAfterReaction(me, P, less); soakUp(me, o.soak, slot);
  logCombat(me.name + ' cast Absorb Elements and took ' + less + ' less', 'heal'); showToast(me.name + ' cast Absorb Elements', 'success');
  window.lastActionResult = { id: uniqueId(), kind: 'spell', caster: me.name, spellName: 'Absorb Elements', slotLevel: slot, targets: [], notes: ['Took ' + less + ' less', 'The next melee hit does ' + slot + 'd6 ' + o.soak], ts: new Date().toISOString() }; return true;
}

// ── Spirits that come when they're called ────────────────────
// things: name, count, size, HP, AC, to hit, dice. `fit` works out the rest from the slot and the caster
function callSpirit(hp, more, from, ac, kind, acts) {
  return function(m, c, pc, slot, pick) {
    var A = acts[pick], n = Math.floor(slot / 2); m.hp = m.maxHp = (A.hp || hp) + more * (slot - from); m.ac = ac + slot; m.creatureType = kind; if (A.speed) m.speed = A.speed; if (A.look) m.look = A.look; m.multiattack = Math.max(1, n);
    m.actions = [{ name: A.name, kind: 'attack', bonus: pc ? spellAttackBonus(pc) : 7, range: A.range || 5, melee: !A.range, dice: A.dice + '+' + (A.plus + slot), damageType: A.type, riderDamage: A.extra ? [A.extra] : undefined, magical: true }];
  };
}
function thingRow(name, size, hp, ac, dice) { return [name, 1, size, hp, ac, 7, dice]; }
Object.assign(CALLS, {
  'summon beast': { times: { 2: 1 }, one: true, things: { 'Of the land': thingRow('Beast Spirit', 'Small', 30, 13, '1d8+6'), 'Of the sea': thingRow('Beast Spirit', 'Small', 30, 13, '1d8+6'), 'Of the air': thingRow('Beast Spirit', 'Small', 20, 13, '1d8+6') },
    fit: callSpirit(30, 5, 2, 11, 'beast', { 'Of the land': { name: 'Maul', dice: '1d8', plus: 4, type: 'piercing', look: 'wolf' }, 'Of the sea': { name: 'Maul', dice: '1d8', plus: 4, type: 'piercing', look: 'crocodile' }, 'Of the air': { hp: 20, speed: 60, name: 'Maul', dice: '1d8', plus: 4, type: 'piercing', look: 'eagle' } }) },
  'summon fey': { times: { 3: 1 }, one: true, things: { 'Furious': thingRow('Fey Spirit', 'Small', 30, 15, '1d6+6'), 'Cheerful': thingRow('Fey Spirit', 'Small', 30, 15, '1d6+6'), 'Tricky': thingRow('Fey Spirit', 'Small', 30, 15, '1d6+6') },
    fit: callSpirit(30, 10, 3, 12, 'fey', ['Furious', 'Cheerful', 'Tricky'].reduce(function(o, k) { o[k] = { name: 'Shortsword', dice: '1d6', plus: 3, type: 'piercing', extra: { dice: '1d6', type: 'force' }, look: 'sprite', speed: 40 }; return o; }, {})) },
  'summon undead': { times: { 3: 1 }, one: true, things: { 'Ghostly': thingRow('Undead Spirit', 'Medium', 30, 14, '1d8+6'), 'Rotten': thingRow('Undead Spirit', 'Medium', 30, 14, '1d6+6'), 'Bones': thingRow('Undead Spirit', 'Medium', 20, 14, '2d4+6') },
    fit: callSpirit(30, 10, 3, 11, 'undead', { 'Ghostly': { name: 'Deathly touch', dice: '1d8', plus: 3, type: 'necrotic', look: 'ghost', speed: 40 }, 'Rotten': { name: 'Rotting claw', dice: '1d6', plus: 3, type: 'slashing', look: 'zombie' }, 'Bones': { hp: 20, name: 'Grave bolt', range: 150, dice: '2d4', plus: 3, type: 'necrotic', look: 'skeleton' } }) },
  'tiny servant': { each: 3, more: 2, stays: true, things: { 'A small thing with legs': ['Tiny Servant', 1, 'Tiny', 10, 15, 5, '1d4+3'] } }
});
['summon beast', 'summon fey', 'summon undead', 'tiny servant'].forEach(function(n) { SPELL_WORK[n] = { own: true, summon: true, choose: callChoices(n) }; });
RITUALS.push('Beast Sense', 'Feign Death', 'Meld into Stone', 'Skywrite');
