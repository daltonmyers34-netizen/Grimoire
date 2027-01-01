// ============================================================
// WHAT THE PATHS DO: a battle master's tricks, a totem, a cleric's domain, a hexblade's curse, a bladesong.
// Who has what, with the text, is in js/data/paths.js. Here: pathPowers and pathWays put the ones a player
// presses on the sheet (through deedPowers), pathDeed carries them out, powerSpells are the ones cast like a
// spell without a slot. The rest is asked for by the engine at its own moment: pathEdges (advantage),
// pathRiders and pathHurts (more damage), pathResist, pathOffers and friendOffers (reactions), pathSwing
// (after every attack), pathKill, pathCast (after a spell).
// ============================================================
var TOTEMS = {
  bear: { name: 'Bear', line: 'While you rage, half damage from everything but psychic.' },
  eagle: { name: 'Eagle', line: 'While you rage, swings at you as you run past have disadvantage, and Dash is a bonus action.' },
  wolf: { name: 'Wolf', line: 'While you rage, friends have advantage up close on anyone you stand next to.' }
};
// when: hit, miss (right after an attack), bonus, free, hurt or dodged (a reaction, offered by itself)
var TRICKS = {
  trip: { name: 'Trip', when: 'hit', line: 'After a hit: the die is extra damage, and they make a Strength save or fall over.' },
  push: { name: 'Push', when: 'hit', line: 'After a hit: the die is extra damage, and they make a Strength save or fly back 15 ft.' },
  scare: { name: 'Scare', when: 'hit', line: 'After a hit: the die is extra damage, and they make a Wisdom save or are frightened of you for a round.' },
  goad: { name: 'Taunt', when: 'hit', line: 'After a hit: the die is extra damage, and they make a Wisdom save or have disadvantage against anyone but you for a round.' },
  disarm: { name: 'Disarm', when: 'hit', line: 'After a hit: the die is extra damage, and they make a Strength save or drop what they hold.' },
  open: { name: 'Make an opening', when: 'hit', line: 'After a hit: the die is extra damage, and the next attack on them by a friend has advantage.' },
  sweep: { name: 'Sweep', when: 'hit', near: true, line: 'After a hit up close: the die is damage to somebody else next to them.' },
  aim: { name: 'Steady aim', when: 'miss', line: 'After a miss: add the die to the attack. It may hit after all.' },
  feint: { name: 'Feint', when: 'bonus', line: 'A bonus action: your next attack on someone next to you has advantage, and does the die more damage.' },
  rally: { name: 'Rally', when: 'bonus', line: 'A bonus action: a friend gets the die plus your Charisma in temporary HP.' },
  dance: { name: 'Footwork', when: 'free', line: 'While you move this turn, the die is added to your AC.' },
  parry: { name: 'Parry', when: 'hurt', line: 'When you\'re hit up close: take the die plus your Dexterity less. Your phone asks.' },
  riposte: { name: 'Riposte', when: 'dodged', line: 'When someone misses you up close: swing back, with the die as extra damage. Your phone asks.' }
};
var KI_ARTS = {
  whip: { name: 'Water whip', n: 2, line: '30 ft. 3d10, Dexterity save for half. A bad save also pulls them off their feet.', spell: { kind: 'save', saveAbility: 'dex', dice: '3d10', damageType: 'bludgeoning', halfOnSave: true, range: 30 } },
  air: { name: 'Fist of air', n: 2, line: '30 ft. 3d10, Strength save for half. A bad save throws them back 20 ft.', spell: { kind: 'save', saveAbility: 'str', dice: '3d10', damageType: 'bludgeoning', halfOnSave: true, range: 30 } },
  fire: { name: 'Fire fists', n: 1, line: 'Your next hit this turn does 1d10 fire more.' },
  burn: { name: 'Burning Hands', n: 2, cast: 'Burning Hands' }, wave: { name: 'Thunderwave', n: 2, cast: 'Thunderwave' }, wind: { name: 'Gust of Wind', n: 2, cast: 'Gust of Wind' },
  hold: { name: 'Hold Person', n: 3, lv: 6, cast: 'Hold Person' }, shatter: { name: 'Shatter', n: 3, lv: 6, cast: 'Shatter' },
  ball: { name: 'Fireball', n: 4, lv: 11, cast: 'Fireball' }, fly: { name: 'Fly', n: 4, lv: 11, cast: 'Fly' }, fog: { name: 'Gaseous Form', n: 4, lv: 11, cast: 'Gaseous Form' },
  skin: { name: 'Stoneskin', n: 5, lv: 17, cast: 'Stoneskin' }, wall: { name: 'Wall of Fire', n: 5, lv: 17, cast: 'Wall of Fire' }, cold: { name: 'Cone of Cold', n: 6, lv: 17, cast: 'Cone of Cold' }
};
var STONES = { eyes: { name: 'See in the dark', line: '60 ft.' }, feet: { name: 'Faster feet', line: '10 ft more.' }, heart: { name: 'Steady heart', line: 'Good at Constitution saves.' } };
['acid', 'cold', 'fire', 'lightning', 'thunder'].forEach(function(t) { STONES[t] = { name: 'Safe from ' + t, line: 'Half damage from it.' }; });
var PROTECTIVE = /^(shield|mage armor|alarm|protection from|sanctuary|absorb elements|aid|lesser restoration|arcane lock|warding bond|counterspell|dispel magic|glyph of warding|magic circle|nondetection|remove curse|beacon of hope|banishment|death ward|freedom of movement|stoneskin|private sanctum|dispel evil|greater restoration|planar binding|globe of|forbiddance|guards and wards|symbol|antimagic|mind blank|holy aura|prismatic wall|imprisonment|invulnerability)/i;
var SEEING = /^(detect|identify|comprehend|augury|locate|see invis|clairvoyance|tongues|arcane eye|commune|contact other|legend lore|scrying|true seeing|telepathic bond|find the path|foresight|speak with|mind spike|hunter's mark|beast sense|find traps|divination|guidance|true strike)/i;
var DEATHLY = /^(blight|vampiric touch|ray of enfeeblement|finger of death|circle of death|inflict wounds|harm|chill touch|toll the dead|ray of sickness|bestow curse|eyebite|animate dead|create undead)/i;
var STORMY = /^(lightning|thunder)$/;

function isRaging(c) { return !!c && hasCond(c, 'Raging'); }
function spirit(c, k) { var pc = isRaging(c) && heroOf(c); return !!pc && !pc.shape && pc.totem === k && knows(pc, 'Totem Spirit'); }
function pathDC(pc, ab) { return 8 + getProfBonus(heroLv(pc)) + hMod(effectiveAbility(pc, ab)); }
function fightDC(pc) { return Math.max(pathDC(pc, 'str'), pathDC(pc, 'dex')); }
function trickDie(pc) { var lv = heroLv(pc, 'Fighter'); return lv >= 18 ? 12 : lv >= 10 ? 10 : 8; }
function tricksKnown(pc) { return (pc.tricks || []).filter(function(k) { return TRICKS[k]; }); }
function plus0(pc, ab) { return Math.max(0, hMod(effectiveAbility(pc, ab))); }
function beside(t, skip) { return combatants.filter(function(x) { var p = mapState.tokens[x.id], q = mapState.tokens[t.id]; return x !== t && x.type === 'enemy' && x.hp > 0 && !x.hidden && p && q && gapFt(p, q) <= 5 && !(skip && skip(x)); }); }
function wardMost(pc) { return 2 * heroLv(pc, 'Wizard') + plus0(pc, 'int'); }
function artsLearned(pc) { var lv = heroLv(pc, 'Monk'); return (pc.arts || []).filter(function(k) { return KI_ARTS[k] && (KI_ARTS[k].lv || 3) <= lv; }); }

// Spells paid with ki, for givenSpells (traits.js): 'ki*2' is two points
function kiSpells(pc, out) {
  if (knows(pc, 'Shadow Arts')) ['Darkness', 'Darkvision', 'Pass Without Trace', 'Silence'].forEach(function(n) { out[n] = 'ki*2'; });
  if (knows(pc, 'Disciple of the Elements')) artsLearned(pc).forEach(function(k) { if (KI_ARTS[k].cast) out[KI_ARTS[k].cast] = 'ki*' + KI_ARTS[k].n; });
  if (knows(pc, 'Thousand Forms')) out['Alter Self'] = 'free';
  if (knows(pc, 'Shapechanger')) out.Polymorph = 'newform';
  if (knows(pc, 'Undead Thralls')) out['Animate Dead'] = 'slot';
}
function paidWith(v) { var m = /^(.+)\*(\d+)$/.exec(v); return m ? { key: m[1], n: +m[2] } : { key: v, n: 1 }; }
function canPayFor(pc, v) { var p = paidWith(v), spent = (pc.spent || {})[p.key] || 0; return p.key === 'ki' ? heroLv(pc, 'Monk') - spent >= p.n : !spent; }

// ── On the sheet ─────────────────────────────────────────────
function pickMany(id, list, count, now, name, text) { return Object.assign(pickWay(id, list, count, now, name, text), { many: true }); }
function pathWays(pc, pool) {
  var c = heroOut(pc), out = [], k = function(n) { return knows(pc, n); }, tu = c && c.turnUsed || {}, missed = tu.missNow && byId(tu.missNow.id);
  if (pool === 'channel') {
    var dc = spellSaveDC(pc, {}), lv = heroLv(pc, 'Cleric'), cast = function(id, name, text, s, cost) { out.push({ id: id, cost: cost || 'action', name: name, text: text, spell: Object.assign({ name: name, level: 0, kind: 'save', saveDC: dc, range: 0, cost: cost || 'action' }, s) }); };
    if (k('Radiance of the Dawn')) cast('dawn', 'Radiance of the Dawn', 'Enemies within 30 ft: 2d10+' + lv + ' radiant, Constitution save for half. Magic darkness goes out.', { saveAbility: 'con', dice: '2d10+' + lv, damageType: 'radiant', aoeFt: 30, aoeShape: 'sphere', me: true, spare: 'friends', halfOnSave: true });
    if (k('Charm Animals and Plants')) cast('charm', 'Charm Animals and Plants', 'Beasts and plants within 30 ft need a Wisdom save, or they\'re charmed until they\'re hurt.', { saveAbility: 'wis', applyCondition: 'Charmed', aoeFt: 30, aoeShape: 'sphere', me: true, spare: 'friends', kinds: 'beast|plant' });
    if (k('Read Thoughts')) cast('read', 'Read Thoughts', 'Someone within 60 ft needs a Wisdom save, or you hear what\'s on their mind. Your DM tells you.', { saveAbility: 'wis', range: 60, foe: true });
    if (k('Nature\'s Wrath')) cast('vines', 'Nature\'s Wrath', 'Vines grab someone within 10 ft. A Strength save, or they\'re stuck until they get free.', { saveAbility: 'str', range: 10, foe: true, applyCondition: 'Restrained' });
    if (k('Turn the Faithless')) cast('faithless', 'Turn the Faithless', 'Fey and fiends within 30 ft need a Wisdom save or have to run.', { saveAbility: 'wis', applyCondition: 'Turned', aoeFt: 30, aoeShape: 'sphere', me: true, spare: 'friends', kinds: 'fey|fiend' });
    if (k('Abjure Enemy')) cast('abjure', 'Abjure Enemy', 'Someone within 60 ft needs a Wisdom save, or they\'re frightened and can\'t move.', { saveAbility: 'wis', range: 60, foe: true, applyCondition: 'Frightened' });
    if (k('Vow of Enmity')) out.push({ id: 'vow', deed: true, cost: 'bonus', ask: 'foe', ft: 10, who: 'Who did you swear to bring down?', name: 'Vow of Enmity', text: 'Advantage on every attack against one creature within 10 ft, for a minute.' });
    if (k('Destructive Wrath')) out.push({ id: 'storm', deed: true, cost: 'free', name: 'Destructive Wrath', text: 'Your next lightning or thunder damage is as high as it can be.' });
    if (k('Invoke Duplicity')) out.push({ id: 'double', deed: true, cost: 'action', name: 'Invoke Duplicity', text: 'A double of you for a minute. Advantage on attacks against anyone you both stand next to.' });
    if (k('Cloak of Shadows') && classLv(pc, 'Cleric')) out.push({ id: 'cloak', deed: true, cost: 'action', name: 'Cloak of Shadows', text: 'Invisible until the end of your next turn, or until you attack or cast.' });
    if (k('Guided Strike')) out.push({ id: 'guided', deed: true, now: true, cost: 'free', name: 'Guided Strike', text: missed ? '+10 on that attack on ' + missed.name + '.' : '+10 on an attack that just missed.', why: missed ? '' : 'Right after you miss' });
    if (k('Knowledge of the Ages')) out.push({ id: 'ages', deed: true, cost: 'action', name: 'Knowledge of the Ages', text: 'Trained in any one skill or tool for ten minutes. Say which one.' });
  }
  if (pool === 'ki') {
    if (k('Shadow Step')) out.push({ id: 'step', cost: 'bonus', free: true, name: 'Shadow Step', text: 'From one dark spot to another, up to 60 ft. Then advantage on your next melee attack this turn. No ki.', spell: { name: 'Shadow Step', level: 0, kind: 'buff', go: 60, see: true, range: 0, cost: 'bonus' } });
    if (k('Cloak of Shadows') && classLv(pc, 'Monk')) out.push({ id: 'cloak', deed: true, gratis: true, cost: 'action', name: 'Cloak of Shadows', text: 'In the dark: invisible until you attack, cast, or step into the light. No ki.' });
    if (k('Disciple of the Elements')) {
      artsLearned(pc).forEach(function(x) { var a = KI_ARTS[x]; if (a.spell) out.push({ id: 'art' + x, cost: 'action', n: a.n, name: a.name, text: a.line + ' Takes ' + a.n + '.', spell: Object.assign({ name: a.name, level: 0, saveDC: pathDC(pc, 'wis'), foe: true, cost: 'action' }, a.spell) }); else if (!a.cast) out.push({ id: 'art' + x, deed: true, cost: 'free', n: a.n, name: a.name, text: a.line + ' Takes ' + a.n + '.' }); });
      var ml = heroLv(pc, 'Monk'), most = ml >= 17 ? 4 : ml >= 11 ? 3 : ml >= 6 ? 2 : 1, list = {}; Object.keys(KI_ARTS).forEach(function(x) { if ((KI_ARTS[x].lv || 3) <= ml) list[x] = { name: KI_ARTS[x].name, line: (KI_ARTS[x].line || SPELL_SAYS[KI_ARTS[x].cast] || '') + ' ' + KI_ARTS[x].n + ' ki.' }; });
      var got = artsLearned(pc); out.push(pickMany('arts', list, most, got, got.length >= most ? 'Change your disciplines' : 'Pick your disciplines', 'You know ' + most + '.'));
    }
  }
  return out;
}
function pathPowers(pc, add) {
  var k = function(n) { return knows(pc, n); }, c = heroOut(pc), tu = c && c.turnUsed || {}, always = function(key, name, ways, line) { add(key, name, 99, 'long', ways, line); }, prof = getProfBonus(heroLv(pc));
  var hit = tu.hitNow && byId(tu.hitNow.id), miss = tu.missNow && byId(tu.missNow.id), onHit = hit && hit.hp > 0 ? '' : 'Right after you hit someone', dice = function(d) { return (tu.hitNow && tu.hitNow.crit && hit ? '2d' : '1d') + d; };
  var one = function(id, list, name, now, text) { return Object.assign(pickWay(id, list, 1, now && list[now] ? [now] : [], now && list[now] ? 'Change your ' + name : 'Pick your ' + name, text), { deed: true }); };
  var way = function(id, cost, name, text, o) { return Object.assign({ id: id, deed: true, cost: cost, name: name, text: text }, o); };
  var cast = function(id, cost, name, text, s) { return { id: id, cost: cost, name: name, text: text, spell: Object.assign({ name: name, level: 0, kind: 'save', range: 0, cost: cost }, s) }; };
  // Barbarians
  if (k('Totem Spirit')) { var tw = [one('totem', TOTEMS, 'animal', pc.totem, 'It decides what your rage does.')]; if (k('Totemic Attunement') && pc.totem === 'wolf' && isRaging(c)) tw.unshift(way('fell', 'bonus', 'Pull them down', hit ? hit.name + ' falls over.' : 'Someone Large or smaller you just hit falls over.', { now: true, why: onHit || (sizeRank(hit) > 3 ? 'Too big for that' : '') })); always('totem', pc.totem ? 'Totem: ' + low((TOTEMS[pc.totem] || {}).name || '') : 'Totem Spirit', tw, pc.totem ? TOTEMS[pc.totem].line.replace(/\.$/, '') : 'Not picked yet'); }
  var breathing = dragonWays(pc); if (breathing.length) always('breathe', 'Dragon\'s Breath', breathing);
  if (k('Zealous Presence')) add('zeal', 'Zealous Presence', 1, 'long', [way('zeal', 'bonus', 'Shout', 'Friends within 60 ft have advantage on attacks and saves until your next turn.')]);
  // Bards
  if (k('Blade Flourish')) {
    var bd = bardDie(pc), free = k('Master\'s Flourish'), none = !free && !usesLeft0(pc, 'bardic') ? 'No inspiration left' : tu.flourished ? 'Once a turn' : onHit, d = free ? 6 : bd, tell = free ? '' : ' Takes an inspiration die.';
    always('flourish', 'Blade Flourish', [['guard', 'Guard', 'the die is extra damage, and goes on your AC until your next turn.'], ['cut', 'Cut through', 'the die is extra damage, to them and to one more next to you.'], ['shove', 'Drive them back', 'the die is extra damage, and they go back 5 ft plus the die.']].map(function(x) { return way('fl' + x[0], 'free', x[1], (hit ? hit.name + ': ' : 'After a hit: ') + x[2] + tell, { now: true, ask: 'roll', die: dice(d), go: x[1], why: none }); }), 'Once a turn, right after you hit');
  }
  // Clerics
  if (k('Warding Flare')) add('flare', 'Warding Flare', Math.max(1, plus0(pc, 'wis')), 'long', [], 'Your phone asks when someone hits you' + (k('Improved Flare') ? ' or a friend' : ''));
  if (k('Wrath of the Storm')) add('wrath', 'Wrath of the Storm', Math.max(1, plus0(pc, 'wis')), 'long', [], 'Your phone asks when someone next to you hits you');
  if (k('War Priest')) add('priest', 'War Priest', Math.max(1, plus0(pc, 'wis')), 'long', [], 'One more swing as your bonus action, after you attack');
  if (k('Corona of Light')) always('corona', 'Corona of Light', [way('corona', 'action', 'Shine', 'For a minute, enemies within 60 ft have disadvantage on saves against fire and radiant spells.')]);
  if (k('Blessing of the Trickster')) always('trick', 'Blessing of the Trickster', [way('trick', 'action', 'Help a friend sneak', 'Touch a friend: advantage on Stealth for an hour.', { ask: 'friend', well: true })]);
  // Druids
  if (k('Circle Spells') && subOf(pc, 'Druid')) { var land = {}; Object.keys(LANDS).forEach(function(l) { land[l] = { name: cap(LANDS[l].name || l), line: byLevel(LANDS[l].spells, 9).join(', ') + '.' }; }); always('land', pc.land ? 'Your land: ' + low((land[pc.land] || {}).name || '') : 'Your land', [one('land', land, 'land', pc.land, 'Its spells are always ready, on top of the ones you prepare.')], pc.land ? 'Its spells are always ready' : 'Not picked yet'); }
  if (k('Combat Wild Shape') && pc.shape) always('lick', 'Combat Wild Shape', (pc.spellSlots || []).map(function(s, i) { return s && s.max > s.used && i < 5 ? way('lick' + (i + 1), 'bonus', 'Heal ' + (i + 1) + 'd8', 'Takes a level ' + (i + 1) + ' slot.', { ask: 'roll', die: (i + 1) + 'd8', go: 'Heal', why: c && shapeOf(c).hp >= shapeOf(c).maxHp ? 'You\'re not hurt' : '' }) : null; }).filter(Boolean), 'As a beast, a slot heals you');
  // Fighters
  if (k('Combat Superiority')) {
    var fl = heroLv(pc, 'Fighter'), die = trickDie(pc), mine = tricksKnown(pc), most = fl >= 15 ? 9 : fl >= 10 ? 7 : fl >= 7 ? 5 : 3, used = tu.hitNow && tu.hitNow.used ? 'One for each attack' : '';
    add('tricks', 'Superiority Dice', fl >= 15 ? 6 : fl >= 7 ? 5 : 4, 'short', mine.map(function(x) {
      var T = TRICKS[x], o = { ask: 'roll', die: '1d' + die, go: T.name }, text = T.line.replace(/^After a [^:]+: |^A bonus action: /, ''); text = cap(text);
      if (T.when === 'hurt' || T.when === 'dodged') return null;
      if (T.when === 'hit') { o.now = true; o.die = dice(die); o.why = onHit || used; if (T.near) { var by = hit ? beside(hit, function(y) { return !within(c, y, 5); }) : []; o.ask = 'foe'; o.ft = 15; o.who = 'Who else does it hit?'; o.only = by.map(function(y) { return y.id; }); o.why = o.why || (!tu.hitNow.melee ? 'Only up close' : by.length ? '' : 'Nobody else is next to you both'); } else if (hit) text = hit.name + '. ' + text; }
      if (T.when === 'miss') { o.now = true; o.why = miss ? '' : 'Right after you miss'; if (miss) text = 'Add it to that attack on ' + miss.name + '.'; }
      if (x === 'feint') { o.ask = 'foe'; o.who = 'Who do you fool?'; delete o.die; } if (x === 'rally') { o.ask = 'friend'; o.ft = 60; o.well = true; }
      return way('tr' + x, T.when === 'bonus' ? 'bonus' : 'free', T.name, text, o);
    }).filter(Boolean).concat(pickMany('tricks', TRICKS, most, mine, mine.length >= most ? 'Change your maneuvers' : 'Pick your maneuvers', 'You know ' + most + '. Each use takes a die.')), mine.length ? 'd' + die + '. ' + mine.map(function(x) { return TRICKS[x].name; }).join(', ') : 'Pick your maneuvers first');
  }
  if (k('Fighting Spirit')) { var sl = heroLv(pc, 'Fighter'), th = sl >= 15 ? 15 : sl >= 10 ? 10 : 5; add('spirit', 'Fighting Spirit', 3, 'long', [way('spirit', 'bonus', 'Fighting Spirit', 'Advantage on your weapon attacks this turn, and ' + th + ' temporary HP.')]); }
  if (k('Arcane Charge')) always('blinkin', 'Arcane Charge', [Object.assign(cast('blinkin', 'free', 'Arcane Charge', 'With Action Surge: teleport 30 ft.', { kind: 'buff', go: 30, see: true }), { now: true, why: c && c._surgeExtra && !tu.charged ? '' : 'When you use Action Surge' })]);
  // Paladins
  if (k('Undying Sentinel')) add('undying', 'Undying Sentinel', 1, 'long', [], 'The first time you\'d drop, you stay at 1 HP');
  if (k('Elder Champion')) add('elder', 'Elder Champion', 1, 'long', [way('elder', 'action', 'Become a force of nature', 'For a minute: 10 HP back every turn, and enemies within 10 ft have disadvantage on saves against your magic.')]);
  if (k('Avenging Angel')) add('angel', 'Avenging Angel', 1, 'long', [way('angel', 'action', 'Spread your wings', 'For an hour: you fly 60 ft, and enemies who start their turn within 30 ft need a Wisdom save or they\'re frightened.')]);
  // Rogues
  if (k('Versatile Trickster')) always('handy', 'Versatile Trickster', [way('handy', 'bonus', 'Distract them with your Mage Hand', 'Advantage on attacks against someone within 30 ft this turn.', { ask: 'foe', ft: 30, who: 'Who does the hand bother?' })]);
  if (k('Panache')) always('panache', 'Panache', [way('panache', 'action', 'Get under their skin', 'Your Persuasion against their Insight. For a minute they have disadvantage against anyone but you.', { ask: 'foe', ft: 60, die: '1d20', who: 'Who can hear you?' })]);
  if (k('Elegant Maneuver')) always('elegant', 'Elegant Maneuver', [way('elegant', 'bonus', 'Elegant Maneuver', 'Advantage on your next Acrobatics or Athletics check this turn.')]);
  if (k('Master Duelist')) add('duelist', 'Master Duelist', 1, 'short', [way('duelist', 'free', 'Roll it again', miss ? 'That attack on ' + miss.name + ', with advantage. Roll two d20s and type the better one.' : 'After a miss, roll again with advantage.', { now: true, ask: 'roll', die: '1d20', go: 'Attack again', why: miss ? '' : 'Right after you miss' })]);
  // Sorcerers
  if (k('Wild Magic Surge')) always('surges', 'Wild Magic Surge', [way('surge', 'free', 'Roll for a surge', 'You just cast a spell. Roll a d20, and on a 1 something strange happens.', { now: true, ask: 'roll', die: '1d20', go: 'See what happens', why: pc.surge ? '' : 'After a spell with a slot' })]);
  if (k('Tides of Chaos')) add('tides', 'Tides of Chaos', 1, 'long', [way('tides', 'free', 'Tides of Chaos', 'Advantage on your next attack, check or save.')]);
  // Warlocks
  if (k('Fey Presence')) add('fey', 'Fey Presence', 1, 'short', [cast('fey', 'action', 'Fey Presence', 'Everyone in a 10 ft cube next to you needs a Wisdom save, or they\'re charmed or frightened for a turn.', { saveDC: pathDC(pc, 'cha'), saveAbility: 'wis', aoeFt: 10, aoeShape: 'cube', choose: [{ id: 'Charmed', name: 'Charm them', text: 'They won\'t hurt you', as: { applyCondition: 'Charmed' } }, { id: 'Frightened', name: 'Frighten them', text: 'They keep away', as: { applyCondition: 'Frightened' } }] })]);
  if (k('Misty Escape')) add('mist', 'Misty Escape', 1, 'short', [], 'Your phone asks when something hurts you');
  if (k('Dark Delirium')) add('dream', 'Dark Delirium', 1, 'short', [cast('dream', 'action', 'Dark Delirium', 'Someone within 60 ft needs a Wisdom save, or they\'re lost in a dream until something hurts them. You concentrate.', { saveDC: pathDC(pc, 'cha'), saveAbility: 'wis', range: 60, foe: true, applyCondition: 'Entranced', concentration: true })]);
  if (k('Entropic Ward')) add('entropy', 'Entropic Ward', 1, 'short', [], 'Your phone asks when someone hits you');
  if (k('Hexblade\'s Curse')) { var moves = c && c.hexFree; add('hexed', 'Hexblade\'s Curse', 1, 'short', [way('hexed', 'bonus', 'Curse someone', '+' + prof + ' damage to them, a crit on 19, and HP back if they die. Within 30 ft, for a minute.', { ask: 'foe', ft: 30, who: 'Who do you curse?' })]); if (moves) always('hexmove', 'Master of Hexes', [way('hexmove', 'free', 'Move the curse', 'To somebody else within 30 ft.', { ask: 'foe', ft: 30, now: true, who: 'Who\'s next?' })]); }
  if (k('Accursed Specter')) add('specter', 'Accursed Specter', 1, 'long', [way('specter', 'free', 'Raise a specter', 'From somebody you killed. It serves you until your next long rest.', { why: combatants.some(function(x) { return x.type === 'enemy' && x.hp <= 0; }) ? '' : 'Right after someone dies' })]);
  // Wizards
  if (k('Arcane Ward')) always('ward', 'Arcane Ward', [], typeof pc.ward === 'number' ? pc.ward + ' of ' + wardMost(pc) + ' HP. It takes the damage first' : 'Cast a protective spell with a slot and it goes up, ' + wardMost(pc) + ' HP');
  if (k('Bladesong')) add('song', 'Bladesong', prof, 'long', [way('song', 'bonus', 'Bladesong', signed(Math.max(1, plus0(pc, 'int'))) + ' AC and concentration, 10 ft faster, advantage on Acrobatics. For a minute.')]);
  if (k('Portent')) {
    var omens = pc.omens || [], n = k('Greater Portent') ? 3 : 2, seen = {}, left = n - ((pc.spent || {}).portent || 0) - omens.length;
    add('portent', 'Portent', n, 'long', (left > 0 ? [way('omen', 'free', 'Write down a die', 'Roll a d20 and keep it for later. ' + left + ' to go.', { ask: 'roll', die: '1d20', go: 'Write it down', gratis: true, any: true })] : []).concat(omens.filter(function(x) { return seen[x] ? false : (seen[x] = 1); }).map(function(x) { return way('say' + x, 'free', 'Use the ' + x, 'Say it before someone rolls. Their d20 is ' + x + '.', { any: true }); })), omens.length ? 'You have ' + sayNames(omens.map(String)) : left > 0 ? 'Roll your dice for today' : 'Used up');
  }
  if (k('Benign Transposition')) add('swap', 'Benign Transposition', 1, 'long', [cast('swap', 'action', 'Benign Transposition', 'Teleport 30 ft.', { kind: 'buff', go: 30, see: true })]);
  if (k('Hypnotic Gaze')) always('gaze', 'Hypnotic Gaze', [cast('gaze', 'action', 'Hypnotic Gaze', 'Someone next to you needs a Wisdom save, or they stand there dazed until something hurts them.', { saveDC: spellSaveDC(pc, {}), saveAbility: 'wis', range: 5, foe: true, applyCondition: 'Entranced' })]);
  if (k('Illusory Self')) add('mirror', 'Illusory Self', 1, 'short', [], 'Your phone asks when someone hits you');
  if (k('Shapechanger')) add('newform', 'Shapechanger', 1, 'short', [], 'Polymorph without a slot, on yourself');
  if (k('Command Undead')) always('undead', 'Command Undead', [cast('undead', 'action', 'Command Undead', 'An undead within 60 ft needs a Charisma save, or it\'s yours.', { saveDC: spellSaveDC(pc, {}), saveAbility: 'cha', range: 60, foe: true, applyCondition: 'Charmed' })]);
  if (k('Transmuter\'s Stone')) always('stone', 'Transmuter\'s Stone', [one('stone', STONES, 'stone\'s gift', pc.stone, 'You can change it when you cast a changing spell.')], pc.stone ? STONES[pc.stone].name : 'Not picked yet');
  if (k('The Third Eye')) always('third', 'The Third Eye', [way('third', 'action', 'Open it', 'See 60 ft in the dark and see the invisible, until you rest.')]);
}
// Without going through limitedPowers, which asks us
function usesLeft0(pc, key) { return key === 'bardic' ? Math.max(1, plus0(pc, 'cha')) - ((pc.spent || {}).bardic || 0) > 0 : false; }

// ── Powers that are cast like a spell ────────────────────────
// A dragonborn's breath, a cleric's light: { ...spell, power (the pool it's paid from), n }
function powerSpells(pc) {
  return limitedPowers(pc).reduce(function(out, p) { return out.concat(p.ways.filter(function(w) { return w.spell; }).map(function(w) { return Object.assign({}, w.spell, { power: p.key, n: w.free || p.max === 99 ? 0 : w.n || 1, left: p.left, why: w.why || '' }); })); }, []);
}
Object.assign(SPELL_WORK, { 'charm animals and plants': { lasts: true }, 'turn the faithless': { lasts: true }, 'abjure enemy': { lasts: true }, 'fey presence': { brief: true }, 'dark delirium': { lasts: true }, 'hypnotic gaze': { lasts: true }, 'command undead': { lasts: true }, 'fist of air': { push: 20 } });
Object.assign(SPELL_FAILS, {
  'water whip': function(t) { return sufferCondition(t, 'Prone') ? 'pulled off their feet' : ''; },
  'abjure enemy': function(t) { giveEffect(t, 'Abjure Enemy', 10, { rooted: true }); return 'too afraid to move'; },
  'read thoughts': function(t, o) { showToast(t.name + ' failed. Tell ' + o.caster.name + ' what\'s on their mind', 'info', 8000); return 'an open book'; },
  'command undead': function(t, o) { t.charmedFor = o.caster.name; showToast(t.name + ' obeys ' + o.caster.name + ' now. Open its row and press Whose side', 'info', 9000); return 'under ' + o.caster.name + '\'s command'; }
});
// One of them was used
function powerCast(c, pc, s) {
  if (s.n) spendUse(pc, s.power, s.n);
  if (s.name === 'Shadow Step') giveEffect(c, 'Shadow Step', 1, { advAttack: true, oneRoll: true, turnOnly: true }); if (s.name === 'Arcane Charge') ensureTurnUsed(c).charged = true;
}
// Who a power works on, when it doesn't work on everybody
function rightKind(spell, t) { return !spell.kinds || new RegExp(spell.kinds).test(kindOf(t) || low(t.creatureType || inferCreatureType(t.name) || '')); }

// ── Doing them ───────────────────────────────────────────────
// More damage after the fact, through their defences like any other
function pathHurt(c, t, n, type, what) {
  if (!(n > 0) || t.hp <= 0) return; var was = t.hp, d = applyDamageWithDefenses(t, n, low(type || ''), null, { by: c, a: { fromItem: true, magical: true, name: what } }), h = applyHpDamage(t, d.taken, { riderDamage: true, by: c });
  if (d.taken) checkConcentration(t, d.taken); logCombat(what + ' hurt ' + t.name + ' for ' + d.taken + also(d.notes.concat(h.notes)), 'damage', was + ' to ' + t.hp + ' HP'); onKill(c, t);
}
// That miss was a hit after all: their phone asks for the damage
function hitAfterAll(c, more, name, roll) {
  var tu = ensureTurnUsed(c), m = tu.missNow, t = m && byId(m.id), a = m && trustedAction(c, m.name); if (!t || !a || t.hp <= 0) return 'gone';
  a = Object.assign({}, a, { free: name, rolled: (m.rolled || 0) + more }); var hr = attackHitResult(c, t, a, roll || m.roll); if (!hr.hit) return 'no';
  delete tu.missNow; rollsDamage(c, t, a, hr); return '';
}
// undefined: not one of these. false: nothing was spent
function pathDeed(pc, c, w, foe, req, say, no) {
  var quit = function(t) { undoLastSilently(); no(t); return false; }, id = w.id, tu = c ? ensureTurnUsed(c) : {}, hit = tu.hitNow && byId(tu.hitNow.id), type = tu.hitNow && tu.hitNow.type, most = w.die ? diceMax(w.die) : 0, roll = Math.max(1, Math.min(most || 1, parseInt(req.roll, 10) || 1));
  var fx10 = function(name, rounds, o) { giveEffect(c, name, rounds, o); };
  if (id === 'omen') { pc.omens = (pc.omens || []).concat(roll); say(pc.name + ' wrote down a ' + roll); return true; }
  if (/^say\d+$/.test(id)) { var v = +id.slice(3); pc.omens = pc.omens.slice(); pc.omens.splice(pc.omens.indexOf(v), 1); logCombat(pc.name + ' saw this coming. The next d20 is ' + v, 'info'); showToast(pc.name + ' uses Portent: the next d20 is ' + v + '. Type it instead of rolling', 'success', 12000); return true; }
  if (id === 'ages') { say(pc.name + ' knows more than they did a moment ago'); return true; }
  if (id === 'trick') { if (!foe) { var f = party.find(function(x) { return x.id === req.target; }); if (!f) return quit('Who?'); withHeroes(function() { giveEffect(heroOut(f), 'Blessing of the Trickster', 600, { edge: 'stealth' }); }); } else giveEffect(foe, 'Blessing of the Trickster', 600, { edge: 'stealth' }); say(pc.name + ' made somebody harder to hear'); return true; }
  if (id === 'third') { withHeroes(function() { giveEffect(heroOut(pc), 'The Third Eye', 4800, { sight: 60, sees: true }); }); say(pc.name + ' opened their third eye'); return true; }
  if (!/^(fell|zeal|fl(guard|cut|shove)|corona|lick\d|tr\w+|spirit|elder|angel|handy|panache|elegant|duelist|surge|tides|hexed|hexmove|specter|song|vow|storm|double|cloak|guided|artfire)$/.test(id)) return undefined;
  if (!c) return quit('Only in a fight'); if (w.why) return quit(w.why); if (!combatActive && !/^(tides|surge|specter)$/.test(id)) return quit('Only in a fight');
  if (id === 'fell') { if (!sufferCondition(hit, 'Prone')) return quit(hit.name + ' can\'t be knocked over'); say(pc.name + ' pulled ' + hit.name + ' to the ground'); }
  else if (id === 'zeal') { combatants.forEach(function(x) { if (x !== c && x.type === 'ally' && x.hp > 0 && within(c, x, 60)) giveEffect(x, 'Zealous Presence', x === c ? 2 : 1, { advAttack: true, saveEdge: 'all' }); }); say(pc.name + ' roars, and everyone stands taller'); }
  else if (/^fl/.test(id)) {
    if (!knows(pc, 'Master\'s Flourish')) spendUse(pc, 'bardic'); tu.flourished = true; var once = tu.hitNow.crit ? Math.ceil(roll / 2) : roll; pathHurt(c, hit, roll, type, pc.name + '\'s flourish');
    if (id === 'flguard') { fx10('Blade Flourish', 2, { ac: once, tillTurn: true }); }
    else if (id === 'flcut') { var x = beside(c, function(y) { return y === hit; })[0]; if (x) pathHurt(c, x, roll, type, pc.name + '\'s flourish'); }
    else if (hit.hp > 0) { blastBack(c, hit, 5 * Math.max(1, Math.floor((5 + once) / 5))); renderMap(); syncMapState(); }
  }
  else if (id === 'corona') { fx10('Corona of Light', 10, { corona: true, glow: true, sight: 60 }); say(pc.name + ' shines like noon'); }
  else if (/^lick/.test(id)) { var s = (pc.spellSlots || [])[+id.slice(4) - 1], sh = shapeOf(c); if (!s || s.used >= s.max || !sh) return quit('You have no slot like that left'); s.used++; var b4 = sh.hp; sh.hp = Math.min(sh.maxHp, sh.hp + roll); say(pc.name + ' healed ' + (sh.hp - b4)); }
  else if (/^tr/.test(id)) return trick(pc, c, id.slice(2), foe, hit, roll, type, say, quit);
  else if (id === 'spirit') { fx10('Fighting Spirit', 1, { advAttack: true, turnOnly: true }); var lv = heroLv(pc, 'Fighter'); grantTempHp(c, lv >= 15 ? 15 : lv >= 10 ? 10 : 5); say(pc.name + ' digs deep'); }
  else if (id === 'elder') { fx10('Elder Champion', 10, { mends: 10, elder: true }); say(pc.name + ' looks like the forest got up and walked'); }
  else if (id === 'angel') { fx10('Flying', 600, { speed: Math.max(0, 60 - heroBaseSpeed(c)) }); fx10('Avenging Angel', 600, { presence: 'Frightened', dc: spellSaveDC(pc, {}), near: 30 }); combatants.forEach(function(x) { x.calm = (x.calm || []).filter(function(i) { return i !== c.id; }); }); say(pc.name + ' spreads a pair of wings'); }
  else if (id === 'handy') { fx10('Mage Hand on ' + foe.name, 1, { advVs: foe.id, turnOnly: true }); say('Something invisible pokes ' + foe.name); }
  else if (id === 'vow') { fx10('Vow of Enmity', 10, { advVs: foe.id, vow: foe.id }); say(pc.name + ' swore to bring ' + foe.name + ' down'); }
  else if (id === 'panache') {
    var mine = roll + checkBonusFor(c, 'persuasion'), ib = monsterCheck(foe, 'insight'); logCombat(pc.name + ' talks to ' + foe.name + ' in just the wrong tone', 'info', mine + ' Persuasion');
    requestRolls('Does ' + foe.name + ' fall for it?', [{ id: 'r', label: foe.name + ', Insight', sub: 'more than ' + (mine - 1) + ', ' + signed(ib), adv: edgeOn(foe, 'check:insight').n }], function(res) { var n = (res.r || 10) + ib, t = byId(foe.id); if (!t) return; if (n >= mine) logCombat(t.name + ' isn\'t impressed', 'info', n + ' against ' + mine); else { giveEffect(t, 'Panache', 10, { onlyHim: c.id }); logCombat(t.name + ' only has eyes for ' + pc.name, 'info', n + ' against ' + mine); } renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); });
  }
  else if (id === 'elegant') fx10('Elegant Maneuver', 1, { edge: 'acrobatics,athletics', oneRoll: true, turnOnly: true });
  else if (id === 'duelist') { var was = tu.missNow.roll, r = hitAfterAll(c, 0, 'Master Duelist', Math.max(was, roll)); if (r === 'gone') return quit('Too late for that'); if (r) { delete tu.missNow; say(pc.name + ' tried again and still missed'); } }
  else if (id === 'guided') { var g = hitAfterAll(c, 10, 'Guided Strike'); if (g === 'gone') return quit('Too late for that'); if (g) return quit('Even +10 wouldn\'t have been enough, so you still have it'); }
  else if (id === 'surge') { delete pc.surge; if (roll > 1 && !pc.tideDue) say(pc.name + '\'s magic behaves itself', 'd20: ' + roll); else wildSurge(pc, c, say); if (pc.tideDue) { delete pc.tideDue; if (pc.spent) pc.spent.tides = 0; } }
  else if (id === 'tides') { fx10('Tides of Chaos', 100, { advAttack: true, edge: 'all', saveEdge: 'all', oneRoll: true }); pc.tideDue = true; }
  else if (id === 'hexed' || id === 'hexmove') { delete c.hexFree; var old = fx(c, 'hexCurse'), rounds = old ? old.rounds : 10; (c.buffs || []).filter(function(b) { return (b.effects || {}).hexCurse; }).forEach(function(b) { endEffect(c, b); }); fx10('Curse on ' + foe.name, rounds, { hexCurse: foe.id }); say(pc.name + ' cursed ' + foe.name); }
  else if (id === 'specter') { var m = { id: uniqueId(), type: 'ally', owner: pc.name, name: numberedName('Specter'), base: 'Specter', init: c.init, conditions: [], summoned: { by: c.name, spell: 'Accursed Specter', stays: true } }, st = MONSTER_STATS.Specter; Object.assign(m, { hp: st.hp, maxHp: st.hp, ac: st.ac, creatureType: 'undead' }); learnStats(m); combatants.splice(combatants.indexOf(c) + 1, 0, m); var at = mapState.tokens[c.id] && freeNear(mapState.tokens[c.id], m, c); if (at) mapState.tokens[m.id] = at; grantTempHp(m, Math.floor(heroLv(pc, 'Warlock') / 2)); say('Something grey gets up and follows ' + pc.name); }
  else if (id === 'song') { var armor = wornArmor(pc); if (shieldUp(pc) || armor && armorDex(armor.name) !== 99 && !/leather|padded|robe/i.test(armor.name)) return quit('Not with a shield or heavier armor'); fx10('Bladesong', 10, { ac: Math.max(1, plus0(pc, 'int')), speed: 10, edge: 'acrobatics', song: true }); say(pc.name + ' starts to sing'); }
  else if (id === 'storm') fx10('Destructive Wrath', 2, { storm: true });
  else if (id === 'double') { fx10('Invoke Duplicity', 10, { advNear: true }); say('There are two of ' + pc.name + ' now'); }
  else if (id === 'cloak') { sufferCondition(c, 'Invisible', { duration: classLv(pc, 'Cleric') ? 2 : 100 }); say(pc.name + ' fades into the shadows'); }
  else if (id === 'artfire') fx10('Fire fists', 1, { extraDamageOnHit: '1d10', extraDamageType: 'fire', once: true, turnOnly: true });
  return true;
}
function trick(pc, c, k, foe, hit, roll, type, say, quit) {
  var tu = ensureTurnUsed(c), dc = fightDC(pc), T = TRICKS[k], name = pc.name + '\'s ' + low(T.name), src = { source: T.name, by: c.id };
  if (T.when === 'hit') {
    if (tu.hitNow.used) return quit('One for each attack'); tu.hitNow.used = true; if (k !== 'sweep') pathHurt(c, hit, roll, type, name);
    if (k === 'sweep') { if (!foe || w0(foe, hit, c)) return quit('They have to be next to you both'); pathHurt(c, foe, roll, type, name); }
    else if (hit.hp <= 0) return true;
    else if (k === 'trip') { if (sizeRank(hit) > 3) say(hit.name + ' is too big to trip'); else promptSave(hit, 'str', dc, Object.assign({ condition: 'Prone' }, src)); }
    else if (k === 'push') { if (sizeRank(hit) > 3) say(hit.name + ' is too big to push'); else promptSave(hit, 'str', dc, Object.assign({ kind: 'thrown', push: { by: c.id, ft: 15 } }, src)); }
    else if (k === 'scare') promptSave(hit, 'wis', dc, Object.assign({ condition: 'Frightened', duration: 1 }, src));
    else if (k === 'goad') promptSave(hit, 'wis', dc, Object.assign({ leave: { kind: 'effect', name: 'Taunted', rounds: 1, effects: { onlyHim: c.id }, says: 'only wants ' + pc.name } }, src));
    else if (k === 'disarm') promptSave(hit, 'str', dc, Object.assign({ leave: { kind: 'effect', name: 'Disarmed', rounds: 1, effects: { emptyHanded: true }, says: 'dropped what they held' } }, src));
    else if (k === 'open') giveEffect(hit, 'An opening', 1, { lit: true, notFor: c.id });
  } else if (k === 'aim') { var r = hitAfterAll(c, roll, 'Steady aim'); if (r === 'gone') return quit('Too late for that'); if (r) { delete tu.missNow; say(pc.name + ' took another breath and still missed'); } }
  else if (k === 'feint') { giveEffect(c, 'Feint on ' + foe.name, 1, { advVs: foe.id, onlyVs: foe.id, extraDamageOnHit: '1d' + trickDie(pc), extraDamageType: '', oneSwing: true, turnOnly: true }); say(pc.name + ' faked out ' + foe.name); }
  else if (k === 'rally') { if (!foe) return quit('Who?'); var n = roll + plus0(pc, 'cha'); grantTempHp(foe, n); say(pc.name + ' rallied ' + (foe === c ? 'themselves' : foe.name) + ' with ' + n + ' temporary HP'); }
  else if (k === 'dance') { giveEffect(c, 'Footwork', 1, { ac: roll, turnOnly: true }); say(pc.name + ' is hard to pin down, +' + roll + ' AC'); }
  return true;
}
function w0(foe, hit, c) { return foe === hit || !within(foe, hit, 5) || !within(foe, c, 5); }

// Wild magic, out of our own hat
var SURGES = [
  ['vanishes from sight', function(pc, c) { sufferCondition(c, 'Invisible', { duration: 10 }); }],
  ['flares up like a torch. Everyone within 10 ft needs a Constitution save or can\'t see for a round', function(pc, c) { combatants.filter(function(x) { return x !== c && x.hp > 0 && mapState.tokens[x.id] && within(c, x, 10); }).forEach(function(x) { promptSave(x, 'con', spellSaveDC(pc, {}), { condition: 'Blinded', duration: 1, source: 'Wild magic', by: c.id }); }); }],
  ['feels wonderful and heals', function(pc, c) { var n = rollDiceExpr('2d10').total; healCreature(c, n); return n; }],
  ['gets every sorcery point back', function(pc) { if (pc.spent) pc.spent.sorcery = 0; }],
  ['floats up into the air for a minute', function(pc, c) { giveEffect(c, 'Flying', 10, {}); }],
  ['glows so brightly that the next attack on them has advantage', function(pc, c) { giveEffect(c, 'Wild glow', 10, { lit: true }); }],
  ['is surrounded by three copies', function(pc, c) { giveEffect(c, 'Mirror Image', 10, { images: 3 }); }],
  ['turns bright blue until they next sleep'], ['can only shout for the next minute'], ['smells strongly of fresh bread. So does everyone within 30 ft'],
  ['grows a long beard of feathers that comes off with a sneeze'], ['hears every coin in the room begin to hum'],
  ['stands in a burst of fire', function(pc, c) { hurtLine.push({ title: 'Fire all around ' + pc.name, note: '2d6 fire to everyone within 5 ft, ' + pc.name + ' too.', dice: '2d6', type: 'fire', ids: [c.id].concat(combatants.filter(function(x) { return x !== c && x.hp > 0 && mapState.tokens[x.id] && mapState.tokens[c.id] && within(c, x, 5); }).map(function(x) { return x.id; })), say: 'got burned' }); setTimeout(nextHurt, 300); }],
  ['moves like lightning', function(pc, c) { giveEffect(c, 'Wild speed', 10, { speed: 30 }); }],
  ['gets a shell of force', function(pc, c) { giveEffect(c, 'Wild shell', 10, { ac: 2 }); }],
  ['gets a spell slot back', function(pc) { var s = (pc.spellSlots || []).filter(function(x) { return x && x.used; })[0]; if (s) s.used--; }]
];
function wildSurge(pc, c, say) { var s = SURGES[Math.floor(Math.random() * SURGES.length)], n = s[1] && s[1](pc, c); say('Wild magic! ' + pc.name + ' ' + s[0] + (n ? ' ' + n : '')); }

// ── Advantage and the other way round ────────────────────────
// [{ n, why }]. Phones get these worked out (pathEdgesFor), so a player knows before they roll
function pathEdges(a, t, melee, act) {
  var out = [], pc = heroOf(a), good = function(w) { out.push({ n: 1, why: w }); }, bad = function(w) { out.push({ n: -1, why: w }); };
  (a.buffs || []).forEach(function(b) { var e = b.effects || {}; if (e.advVs === t.id || e.advNear && within(a, t, 5)) good(b.name.replace(/ on .*/, '')); if (e.onlyHim && e.onlyHim !== t.id) bad(b.name === 'Taunted' ? 'taunted' : low(b.name)); if (e.emptyHanded && !(act && act.spell) && !/bite|claw|tail|slam|fist|hoof|horn|sting|tentacle|unarmed/i.test(act && act.name || '')) bad('it dropped its weapon'); });
  if (!melee && fx(t, 'noArrows') && act && !act.spell) bad('the wind around them');
  if (melee && a.type === 'ally' && combatants.some(function(x) { return x !== a && x.hp > 0 && spirit(x, 'wolf') && mapState.tokens[x.id] && mapState.tokens[t.id] && within(x, t, 5); })) good('the wolf is on them');
  if (a.type !== 'ally' && combatants.some(function(x) { return x !== t && x.hp > 0 && spirit(x, 'bear') && knows(heroOf(x), 'Totemic Attunement') && mapState.tokens[x.id] && mapState.tokens[a.id] && within(x, a, 5); })) bad('the bear is right there');
  if (act && act.opportunity && spirit(t, 'eagle')) bad('fast as an eagle');
  return out;
}
function pathEdgesFor(c) { // for the phones: { id: [{ n, why, near }] }
  var out = {}; if (!combatActive || !c || !heroOf(c)) return out;
  combatants.forEach(function(t) {
    if (t.type === 'ally' || t.hp <= 0 || isSecret(t, mapState)) return; var far = pathEdges(c, t, false), near = pathEdges(c, t, true), first = strikesFirst(c, t); if (first) far.push({ n: 1, why: first });
    near = near.filter(function(x) { return !far.some(function(y) { return y.why === x.why; }); }).map(function(x) { return Object.assign({ near: true }, x); }); if (far.length || near.length) out[t.id] = far.concat(near);
  }); return out;
}
// Saves against a hero's spell: -1 when they have it harder. `sly`: cast from hiding
function saveAgainst(pc, c, t, spell, sly) {
  var weak = (t.buffs || []).find(function(b) { return (b.effects || {}).weakTo === c.id; }); if (weak) endEffect(t, weak);
  return weak || sly && knows(pc, 'Magical Ambush') || fx(c, 'corona') && /fire|radiant/.test(low(spell.damageType || '')) && within(c, t, 60) || fx(c, 'elder') && within(c, t, 10) || spell.name === 'Abjure Enemy' && /fiend|undead/.test(kindOf(t) || '') ? 1 : 0;
}

// ── More damage ──────────────────────────────────────────────
function pathRiders(pc, c, t, a, once) {
  if (isRaging(c) && knows(pc, 'Divine Fury')) once('fury', { dice: '1d6+' + Math.max(1, Math.floor(heroLv(pc, 'Barbarian') / 2)), type: 'radiant', label: 'Divine Fury' });
  if (a.free === 'Dread Ambusher') once('dread', { dice: '1d8', type: a.damageType || '', label: 'Dread Ambusher' });
}
function strikeType(pc, a) { return { Tempest: 'thunder', Trickery: 'poison', Nature: 'cold', War: low(a.damageType || '') }[pathName(halfOf(pc, 'Cleric') || {})] || 'radiant'; }
// Flat numbers on every hit: [{ n, why }]. melee: with a blade in hand
function pathHurts(c, t, melee) {
  var pc = heroOf(c), out = [], h = fx(c, 'hexCurse'); if (!pc) return out;
  if (h && h.effects.hexCurse === t.id) out.push({ n: getProfBonus(heroLv(pc)), why: 'the curse' });
  if (melee && fx(c, 'song') && knows(pc, 'Song of Victory')) out.push({ n: Math.max(1, plus0(pc, 'int')), why: 'the song' });
  return out;
}
function critsOn(c, t, n) { var h = fx(c, 'hexCurse'); return h && h.effects.hexCurse === t.id ? Math.min(19, n) : n; }

// ── Less damage ──────────────────────────────────────────────
var magicHurts = false; // while a spell's damage is being settled (resolveSaveOutcome)
function pathResist(t, type, swing) {
  var pc = t.type === 'ally' && heroOf(t); if (!pc) return '';
  if (spirit(t, 'bear') && type !== 'psychic') return 'the bear';
  if (type === 'psychic' && knows(pc, 'Thought Shield')) return 'Thought Shield';
  if (type === 'necrotic' && knows(pc, 'Inured to Undeath')) return 'Inured to Undeath';
  if (/^(slashing|piercing|bludgeoning)$/.test(type) && swing && knows(pc, 'Avatar of Battle') && !magicSwing(swing.by, swing.a || {})) return 'Avatar of Battle';
  if (pc.stone === type && knows(pc, 'Transmuter\'s Stone')) return 'the stone';
  if (magicHurts || swing && swing.a && swing.a.spell) { if (knows(pc, 'Spell Resistance')) return 'Spell Resistance'; if (combatants.some(function(x) { var p = x.type === 'ally' && x.hp > 0 && heroOf(x); return p && knows(p, 'Aura of Warding') && combatantCanAct(x).ok && within(x, t, heroLv(p, 'Paladin') >= 18 ? 30 : 10); })) return 'Aura of Warding'; }
  return '';
}
// An abjurer's ward takes it first
function pathSoak(t, taken, notes) {
  var pc = taken > 0 && heroOf(t); if (!pc || !(pc.ward > 0) || !knows(pc, 'Arcane Ward')) return 0; var n = Math.min(pc.ward, taken); pc.ward -= n; notes.push('the ward took ' + n + (pc.ward ? ', ' + pc.ward + ' left' : ' and is gone')); return n;
}
// 0 HP, but not yet
function pathStands(t, notes) {
  var pc = heroOf(t); if (!pc || pc.shape) return;
  if (usesLeft(pc, 'undying')) { spendUse(pc, 'undying'); t.hp = 1; notes.push(t.name + ' won\'t die today'); }
  else if (isRaging(t) && knows(pc, 'Rage Beyond Death')) { t.hp = 1; t.beyond = true; notes.push(t.name + ' should be down, but the rage won\'t let them'); }
}
// Before every draw of the turn order: what ends with a rage
function tidyPaths() { combatants.forEach(function(c) { if (c.beyond && !isRaging(c)) { delete c.beyond; if (c.hp === 1) { applyHpDamage(c, 1 + (c.tempHp || 0), { sure: true }); logCombat(c.name + '\'s rage is over, and so is what kept them up', 'damage'); } } else if (c.beyond && c.hp > 1) delete c.beyond; }); }

// ── After an attack ──────────────────────────────────────────
function pathSwing(c, pc, t, a, hit, crit, r) {
  var tu = ensureTurnUsed(c), melee = isMeleeAttack(c, t, a), mine = combatants[currentTurn] === c, weapon = !a.spell && (a.fromItem || /unarmed/i.test(a.name)); delete tu.hitNow; delete tu.missNow;
  (c.buffs || []).slice().forEach(function(b) { var e = b.effects || {}; if (e.oneSwing && (e.advVs === t.id || e.onlyVs === t.id) || e.oneRoll && e.advAttack) endEffect(c, b); });
  if (a.spends) spendUse(pc, a.spends);
  if (weapon && hit) { tu.hitNow = { id: t.id, crit: !!crit, melee: melee, type: a.damageType || '' }; if (knows(pc, 'Eldritch Strike') && t.hp > 0) giveEffect(t, 'Shaken by ' + c.name, 2, { weakTo: c.id }); }
  if (weapon && !hit && r && r.roll) tu.missNow = { id: t.id, name: a.name, roll: r.roll, rolled: a.rolled || 0 };
  if (!mine || !weapon) return;
  var all = combatants.filter(function(x) { return x.type === 'enemy' && x.hp > 0 && !x.hidden; }).map(function(x) { return x.id; });
  if (round === 1 && knows(pc, 'Dread Ambusher') && !tu.dreadful && !a.free) { tu.dreadful = true; tu.extra = { ids: all, any: true, once: true, name: 'Dread Ambusher' }; }
  if (!hit && !a.free && knows(pc, 'Stalker\'s Flurry') && !tu.stalked && !tu.extra) { tu.stalked = true; tu.extra = { ids: all, any: true, name: 'Stalker\'s Flurry', one: true }; }
  if (hit && round === 1 && r && r.amount > 0 && knows(pc, 'Death Strike') && cutsDeep(c, t) && t.hp > 0) promptSave(t, 'con', pathDC(pc, 'dex'), { source: 'Death Strike', by: c.id, half: { amount: r.amount, type: '', onSave: 'none', caster: c.name, after: true } });
}
// The extra swing as a bonus action that some paths get: after a cantrip, after any spell, or a few times a day
function pathSwings(pc, acts) {
  var c = heroOut(pc), tu = c && c.turnUsed || {}, base = acts.find(function(x) { return x.fromItem && x.cost !== 'bonus' && x.dice; }); if (!c || !base || !combatActive) return [];
  var add = function(tag, o) { return [Object.assign({}, base, { name: base.name + ' (' + tag + ')', cost: 'bonus' }, o)]; }, cast = tu.castNow;
  if (cast && (knows(pc, 'Improved War Magic') || knows(pc, 'War Magic') && !cast.level)) return add('war magic');
  if (cast && knows(pc, 'Battle Magic')) return add('battle magic');
  return knows(pc, 'War Priest') && Math.max(1, plus0(pc, 'wis')) > ((pc.spent || {}).priest || 0) ? add('war priest', { after: true, spends: 'priest' }) : [];
}
// spell: { name, slot } when magic did it
function pathKill(c, t, spell) {
  var pc = heroOf(c); if (!pc || !t || t.hp > 0 || t.type === 'ally') return; var h = fx(c, 'hexCurse'), lv;
  if (h && h.effects.hexCurse === t.id) { if (knows(pc, 'Master of Hexes')) { c.hexFree = true; h.effects.hexCurse = -1; } else endEffect(c, h); lv = Math.max(1, heroLv(pc, 'Warlock') + hMod(effectiveAbility(pc, 'cha'))); var got = knows(pc, 'Master of Hexes') ? 0 : healCreature(c, lv); if (got) logCombat(c.name + ' gets ' + got + ' HP from the curse', 'heal'); }
  var tu = combatActive ? ensureTurnUsed(c) : {}; if (!spell || !(spell.slot > 0) || tu.reaped || !knows(pc, 'Grim Harvest') || /undead|construct/.test(kindOf(t) || '')) return;
  tu.reaped = true; var n = healCreature(c, spell.slot * (DEATHLY.test(spell.name) ? 3 : 2)); if (n) logCombat(c.name + ' harvested ' + n + ' HP', 'heal');
}
// After a spell somebody paid for
function pathCast(c, pc, spell, slot, paid, cost) {
  if (combatActive && cost === 'action') ensureTurnUsed(c).castNow = { level: spell.level || 0 };
  if (!paid || !(slot > 0)) return;
  if (knows(pc, 'Arcane Ward') && PROTECTIVE.test(spell.name)) { var m = wardMost(pc), up = typeof pc.ward !== 'number'; pc.ward = up ? m : Math.min(m, pc.ward + 2 * slot); logCombat(pc.name + '\'s ward ' + (up ? 'goes up' : 'mends') + ', ' + pc.ward + ' HP', 'heal'); }
  if (knows(pc, 'Wild Magic Surge')) pc.surge = true;
  if (slot > 1 && SEEING.test(spell.name) && knows(pc, 'Expert Divination')) for (var i = Math.min(5, slot - 1); i > 0; i--) { var s = (pc.spellSlots || [])[i - 1]; if (s && s.used > 0) { s.used--; logCombat(pc.name + ' gets a level ' + i + ' slot back', 'heal'); break; } }
}
// Lightning from a tempest cleric throws people back
function pathShock(c, pc, t, type, taken) { if (taken > 0 && low(type || '') === 'lightning' && t.hp > 0 && sizeRank(t) <= 3 && knows(pc, 'Thunderbolt Strike')) blastBack(c, t, 10); }
function pathOneRoll(c, save) { (c.buffs || []).slice().forEach(function(b) { var e = b.effects || {}; if (e.oneRoll && (save ? e.saveEdge || e.save : e.edge)) endEffect(c, b); }); }

// Focused Conjuration: a hit never breaks a conjurer's own kind of spell
var CALLED = /^(conjure|find |fog cloud|grease|web|cloud of daggers|flaming sphere|stinking cloud|sleet storm|cloudkill|insect plague|evard|spirit guardians|entangle|wall of thorns|incendiary|summon|maze|hunger of|guardian of faith|create bonfire|watery sphere|flock of)/i;
function neverLetsGo(c) { var pc = heroOf(c); return !!pc && knows(pc, 'Focused Conjuration') && CALLED.test(c.concentrating || ''); }

// ── Turns and fights ─────────────────────────────────────────
function pathTurn(c) { // the start of somebody's turn
  (c.buffs || []).slice().forEach(function(b) { if ((b.effects || {}).tillTurn) endEffect(c, b); }); if (!isRaging(c)) delete c.focused;
  var b = fx(c, 'mends'), got = b && c.hp > 0 ? healCreature(c, b.effects.mends) : 0; if (got) logCombat(c.name + ' gets ' + got + ' HP back', 'heal');
}
function pathTurnEnd(c) { (c.buffs || []).slice().forEach(function(b) { if ((b.effects || {}).turnOnly) endEffect(c, b); }); }
function pathFight() { party.forEach(function(pc) { if (!heroOut(pc)) return; [['Relentless', 'tricks'], ['Tireless Spirit', 'spirit']].forEach(function(x) { if (knows(pc, x[0]) && !usesLeft(pc, x[1])) spendUse(pc, x[1], -1); }); }); }
function pathRest(pc, long) { if (long) { delete pc.ward; delete pc.omens; delete pc.surge; delete pc.tideDue; } }
function pathInit(pc) { return (knows(pc, 'Dread Ambusher') ? plus0(pc, 'wis') : 0) + (knows(pc, 'Rakish Audacity') ? plus0(pc, 'cha') : 0); }
function pathSaves(pc) { return (knows(pc, 'Iron Mind') || knows(pc, 'Elegant Courtier') ? ['wis'] : []).concat(pc.stone === 'heart' && knows(pc, 'Transmuter\'s Stone') ? ['con'] : []); }
function pathFeet(c, pc) { return (combatActive && round === 1 && knows(pc, 'Dread Ambusher') ? 10 : 0) + (pc.stone === 'feet' && knows(pc, 'Transmuter\'s Stone') ? 10 : 0) + (combatActive && (c.turnUsed || {}).attacked && knows(pc, 'Blade Flourish') ? 10 : 0); }
function pathWings(c, pc) { return isRaging(c) && pc.totem === 'eagle' && knows(pc, 'Totemic Attunement') || knows(pc, 'Stormborn') && openSky() ? heroBaseSpeed(pc) : 0; }
function loneDuel(c, t) { // Rakish Audacity: nobody else close
  return knows(heroOf(c), 'Rakish Audacity') && mapState.tokens[c.id] && mapState.tokens[t.id] && within(c, t, 5) && !combatants.some(function(x) { return x !== c && x !== t && x.hp > 0 && mapState.tokens[x.id] && within(c, x, 5); });
}

// ── Reactions ────────────────────────────────────────────────
// A second d20 that could make it miss, like the Protection style
function spoil(r, name, desc, go) { var need = r.targetAC - (r.total - r.roll) - 1; need = Math.max(1, Math.min(19, need)); return { spell: name, dice: '1d20', type: '', go: go, under: need, desc: desc + ' Roll a second d20 for the attack. ' + (need > 1 ? need + ' or less makes it miss' : 'Only a 1 makes it miss') }; }
function canSpoil(r) { return r.hit && !r.dis && !r.auto && r.amount > 0; }
function pathOffers(t, pc, r, a, by) {
  var out = [], k = function(n) { return knows(pc, n); }, near = within(t, by, 5), sees = canSee(t, by), two = function(name, desc, go) { out.push(spoil(r, name, desc, go)); };
  var lv = heroLv(pc, 'Fighter'), die = '1d' + trickDie(pc), tricks = k('Combat Superiority') && usesLeft(pc, 'tricks') ? tricksKnown(pc) : [], swing = near && swingsAt(t, 5).length;
  if (canSpoil(r) && sees) {
    if (k('Warding Flare') && usesLeft(pc, 'flare') && within(t, by, 30)) two('Warding Flare', 'A flash in their eyes.', 'Blind them');
    if (k('Shadowy Dodge') && !r.adv) two('Shadowy Dodge', 'Slip into the dark.', 'Slip away'); if (k('Entropic Ward') && usesLeft(pc, 'entropy')) two('Entropic Ward', 'Bend their luck.', 'Bend it');
  }
  if (r.hit && r.amount > 0) {
    if (k('Illusory Self') && usesLeft(pc, 'mirror')) out.push({ spell: 'Illusory Self', go: 'Let it hit the double', desc: 'It hits a double of you instead, and you take none of the ' + r.amount });
    if (k('Armor of Hexes') && (fx(t, 'hexCurse') || { effects: {} }).effects.hexCurse === by.id) out.push({ spell: 'Armor of Hexes', dice: '1d6', type: '', go: 'Roll it', over: 4, desc: 'The curse gets in the way. Roll a d6: on 4 or more it misses' });
    if (tricks.indexOf('parry') >= 0 && !a.spell && near) out.push({ spell: 'Parry', dice: die + signedOrNot(hMod(effectiveAbility(pc, 'dex'))), type: '', go: 'Parry', desc: 'Take ' + die + signedOrNot(hMod(effectiveAbility(pc, 'dex'))) + ' less. Costs a superiority die' });
    if (k('Wrath of the Storm') && near && sees && usesLeft(pc, 'wrath')) out.push({ spell: 'Wrath of the Storm', dice: '2d8', type: 'lightning', go: 'Strike back', desc: '2d8 lightning at ' + by.name + ', half on a Dexterity save' });
    if (fx(t, 'song') && k('Song of Defense')) { var lvl = (pc.spellSlots || []).findIndex(function(s, i) { return s && s.max > s.used && (5 * (i + 1) >= r.amount); }); if (lvl < 0) for (var i = (pc.spellSlots || []).length - 1; i >= 0 && lvl < 0; i--) if (pc.spellSlots[i] && pc.spellSlots[i].max > pc.spellSlots[i].used) lvl = i; if (lvl >= 0) out.push({ spell: 'Song of Defense', go: 'Turn it aside', slot: lvl + 1, desc: 'Take ' + Math.min(r.amount, 5 * (lvl + 1)) + ' less. Costs a level ' + (lvl + 1) + ' slot' }); }
    if (k('Dampen Elements') && /acid|cold|fire|lightning|thunder/.test(low(r.damageType || ''))) out.push({ spell: 'Dampen Elements', go: 'Dampen it', desc: 'Take ' + Math.floor(r.amount / 2) + ' instead of ' + r.amount });
    if (k('Instinctive Charm') && sees && within(t, by, 30) && beside(by).concat(combatants.filter(function(x) { return x !== t && x.type === 'ally' && x.hp > 0 && within(x, by, 5); })).length) out.push({ spell: 'Instinctive Charm', go: 'Turn it away', desc: by.name + ' makes a Wisdom save, or hits whoever else is closest' });
    if (k('Misty Escape') && usesLeft(pc, 'mist')) out.push({ spell: 'Misty Escape', go: 'Vanish', desc: 'You take the ' + r.amount + ', turn invisible until your next turn, and appear up to 60 ft away. Tell your DM where' });
  }
  if (r.hit === false && tricks.indexOf('riposte') >= 0 && swing) out.push({ spell: 'Riposte', go: 'Swing back', desc: by.name + ' left themselves open. Swing back, with ' + die + ' extra damage' });
  if ((fx(t, 'vow') || { effects: {} }).effects.vow === by.id && k('Soul of Vengeance') && swing) out.push({ spell: 'Soul of Vengeance', go: 'Swing back', desc: 'Swing at ' + by.name });
  return out;
}
// Somebody else who can spoil it
function friendOffer(x, pc, t, r, by) {
  if (canSpoil(r) && knows(pc, 'Improved Flare') && usesLeft(pc, 'flare') && within(x, t, 30) && within(x, by, 30)) return spoil(r, 'Warding Flare', 'A flash in their eyes.', 'Blind them');
  if (r.hit && r.amount > 0 && knows(pc, 'Dampen Elements') && within(x, t, 30) && /acid|cold|fire|lightning|thunder/.test(low(r.damageType || ''))) return { spell: 'Dampen Elements', go: 'Dampen it', desc: t.name + ' takes ' + Math.floor(r.amount / 2) + ' instead of ' + r.amount };
  if (r.hit && r.amount > 0 && knows(pc, 'Projected Ward') && pc.ward > 0 && within(x, t, 30)) return { spell: 'Projected Ward', go: 'Take it', desc: 'Your ward takes ' + Math.min(pc.ward, r.amount) + ' of the ' + r.amount + '. It has ' + pc.ward };
  return null;
}
var PATH_POOL = { 'Warding Flare': 'flare', 'Entropic Ward': 'entropy', 'Illusory Self': 'mirror', 'Parry': 'tricks', 'Wrath of the Storm': 'wrath', 'Misty Escape': 'mist', 'Riposte': 'tricks' };
// The answer from the phone. true when it was one of these
function pathReact(req, P, me, pc) {
  var o = (P.offers || []).find(function(x) { return x.spell === req.spell; }), hurt = P.hurtId ? byId(P.hurtId) : me, by = byId(P.attackerId), name = o && o.spell; if (!o || !hurt || !by || !/^(Warding Flare|Shadowy Dodge|Entropic Ward|Illusory Self|Armor of Hexes|Parry|Wrath of the Storm|Song of Defense|Dampen Elements|Instinctive Charm|Misty Escape|Riposte|Soul of Vengeance|Projected Ward|Silvery Barbs)$/.test(name)) return false;
  var typed = parseInt(req.damage, 10), n = o.dice ? typed > 0 ? Math.min(diceMax(o.dice), typed) : rollDiceExpr(o.dice).total : 0, whose = hurt === me ? 'It' : hurt.name, less = 0, missed = false, said = '', who = hurt === me ? '' : ' ' + hurt.name;
  if (PATH_POOL[name]) spendUse(pc, PATH_POOL[name]); if (name === 'Silvery Barbs') { burnLowestSlot(pc, 1); giveEffect(hurt, 'Silvery Barbs', 10, { advAttack: true, edge: 'all', saveEdge: 'all', oneRoll: true }); }
  if (o.under) { missed = n <= o.under; less = missed ? P.amount : (P.was || {}).crit && n < 20 ? Math.floor(P.amount / 2) : 0; said = me.name + ' used ' + name + '. ' + (missed ? 'It misses' + who : less ? 'It still hits, but not as hard' : 'It still hits' + who); if (missed && name === 'Entropic Ward') giveEffect(me, 'Entropic Ward', 2, { advVs: by.id, oneSwing: true }); }
  else if (name === 'Illusory Self') { missed = true; less = P.amount; said = 'It went right through a double of ' + me.name; }
  else if (name === 'Armor of Hexes') { missed = n >= o.over; less = missed ? P.amount : 0; said = missed ? 'The curse pulled the blow away from ' + me.name : 'The curse didn\'t stop it'; }
  else if (name === 'Parry') { less = Math.min(P.amount, n); said = me.name + ' parried and took ' + less + ' less'; }
  else if (name === 'Song of Defense') { var s = pc.spellSlots[o.slot - 1]; if (s) s.used++; less = Math.min(P.amount, 5 * o.slot); said = me.name + ' danced away from it and took ' + less + ' less'; }
  else if (name === 'Dampen Elements') { less = P.amount - Math.floor(P.amount / 2); said = me.name + ' dampened it. ' + hurt.name + ' takes ' + less + ' less'; }
  else if (name === 'Projected Ward') { less = Math.min(P.amount, pc.ward || 0); pc.ward -= less; said = me.name + '\'s ward took ' + less + ' for ' + hurt.name; }
  else if (name === 'Misty Escape') { sufferCondition(me, 'Invisible', { duration: 1 }); me.willBlink = true; said = me.name + ' is gone in a puff of mist'; showToast(me.name + ' appears up to 60 ft away. Ask where, and drag them there', 'info', 9000); }
  else if (name === 'Riposte' || name === 'Soul of Vengeance') { if (name === 'Riposte') giveEffect(me, 'Riposte on ' + by.name, 1, { onlyVs: by.id, extraDamageOnHit: '1d' + trickDie(pc), extraDamageType: '', oneSwing: true }); swingBack(me, by); return true; }
  else {
    var dex = name === 'Wrath of the Storm', ab = dex ? 'dex' : 'wis', dc = spellSaveDC(pc, {}), sb = saveBonusFor(by, ab); logCombat(me.name + ' used ' + name, 'info');
    requestRolls(name, [{ id: 'r', label: by.name + ', ' + ABILITY[ab] + ' save', sub: 'DC ' + dc + ', ' + signed(sb), adv: saveAdvFor(by, true, ab), save: { id: by.id, dc: dc, bonus: sb } }], function(res) {
      by = byId(by.id); me = byId(me.id); if (!by || !me) return; var tot = (res.r || 10) + sb, ok = tot >= dc || maybeLegendaryResist(by);
      if (dex) { var d = applyDamageWithDefenses(by, ok ? Math.floor(n / 2) : n, 'lightning'), h = applyHpDamage(by, d.taken, { by: me }); logCombat(name + saidHit(by.name, d.taken, 'lightning') + (ok ? ', after a good save' : '') + also(d.notes.concat(h.notes)), 'damage', tot + ' against DC ' + dc); if (!ok) pathShock(me, pc, by, 'lightning', d.taken); }
      else if (ok) logCombat(by.name + ' sees through it', 'info', tot + ' against DC ' + dc);
      else { restoreAfterReaction(me, P, P.amount, true); logCombat(by.name + '\'s blow swings wide of ' + me.name, 'heal', tot + ' against DC ' + dc); showToast(by.name + ' hits whoever else is closest to it. Roll that attack', 'info', 9000); }
      renderCombatants(); renderMap(); if (window.cloudSaveNow) window.cloudSaveNow();
    }); return true;
  }
  if (less) restoreAfterReaction(hurt, P, less, missed);
  logCombat(said, less ? 'heal' : 'info', o.dice ? o.dice + ' came up ' + n : ''); showToast(said, 'success');
  window.lastActionResult = { id: uniqueId(), kind: 'spell', caster: me.name, spellName: name, slotLevel: 0, targets: [], notes: [said], ts: new Date().toISOString() };
  return true;
}
