// ============================================================
// WHAT IT DOES, IN WORDS: a spell or power that's on somebody right now, for the phones and the DM's rows.
// effectSays(b) reads the effect itself, so a new spell explains itself without anybody writing a line.
// ============================================================
var ABILITY_WORD = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
function sayList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
function effectSays(b, them) { // them: about somebody else, for the DM
  var e = b.effects || {}, out = [], plus = function(n) { return (n > 0 ? '+' : '') + n; };
  var which = function(v) { return String(v).split(',').map(function(k) { return ABILITY_WORD[k] || k; }); };
  var harm = function(list) { return list.length > 9 ? 'nearly everything' : list.length === 3 && list.indexOf('slashing') >= 0 && list.indexOf('piercing') >= 0 ? 'weapons' : sayList(list); };
  if (e.ac) out.push(plus(e.ac) + ' AC'); if (e.burns) out.push(e.burns.dice + ' ' + e.burns.type + ' at the end of your turn'); if (e.dizzy) out.push('Disadvantage on every check'); if (e.rooted) out.push('You can\'t move'); if (e.berserk) out.push('It attacks whoever is nearest, friend or foe, until somebody destroys it or it is whole again'); if (e.noHeal) out.push('Nothing gives you HP back'); if (e.rattled) out.push('Disadvantage on ' + (e.always ? 'every attack' : 'your next attack')); if (e.lit) out.push('The next attack against you has advantage'); if (e.dumb) out.push('You can\'t cast spells or make sense of words');
  if (e.order) out.push('On your next turn you have to ' + ({ grovel: 'drop to the ground', halt: 'stand still', flee: 'run away', approach: 'come closer', drop: 'drop what you hold' }[e.order] || 'obey'));
  if (e.attack && e.attack === e.damage) out.push(plus(e.attack) + ' to hit and damage'); else { if (e.attack) out.push(plus(e.attack) + ' to hit'); if (e.damage) out.push(plus(e.damage) + ' damage'); }
  if (e.save) out.push(plus(e.save) + ' on ' + (e.check ? 'saves and checks. A long rest takes one off' : 'saves'));
  if (e.maxHp) out.push(plus(e.maxHp) + ' HP, full and current');
  if (e.tempEach) out.push(e.tempEach + ' temporary HP at the start of every turn');
  if (b.name === 'Flying') out.push('You\'re in the air');
  if (e.glib) out.push('Charisma checks never roll under 15');
  if (e.drift) out.push('Floats, ' + e.drift + ' ft a turn');
  if (e.speed) out.push(Math.abs(e.speed) + ' ft ' + (e.speed > 0 ? 'faster' : 'slower'));
  if (e.extraAction) out.push('One more action every turn');
  if (e.quick) out.push('Dash is a bonus action');
  if (e.advAttack) out.push('Advantage on attacks');
  if (e.foesDis) out.push('Attacks against you have disadvantage');
  if (e.images) out.push(e.images === 1 ? 'One copy left. A hit may land on it' : e.images + ' copies left. A hit may land on one of them');
  if (e.sanct) out.push('Anyone who wants to hurt you needs a Wisdom save of ' + e.sanct + ' first. It ends when you attack');
  if (e.wards) out.push('Fiends, undead and their like have disadvantage against you');
  if (e.missVs) out.push('Disadvantage on attacks against whoever cursed you');
  if (e.extraDamageOnHit) out.push((e.once ? 'Your next hit does ' : e.onlyVs ? 'Your hits on ' + (b.name.split(' on ')[1] || 'them') + ' do ' : 'Your hits do ') + e.extraDamageOnHit + ' more' + (e.extraDamageType ? ' ' + e.extraDamageType : ''));
  if (e.strike && !e.extraDamageOnHit) out.push('It goes off with your next hit'); if (e.gnaw) out.push(e.gnaw.dice + ' ' + e.gnaw.type + ' at the start of every turn' + (e.gnaw.ab ? ', until you make the save' : '')); if (e.boom) out.push(e.boom.dice + ' thunder if you walk anywhere'); if (e.breath) out.push('Breathe ' + e.breath.type + ': ' + e.breath.dice + ' in a 15 ft cone, as an action'); if (e.spellproof) out.push('Advantage on saves against magic'); if (e.noArrows) out.push('Ranged attacks against you have disadvantage'); if (e.glides) out.push('Nobody gets a swing at you when you walk away'); if (e.halfTurn) out.push('You can walk or act on your turn, not both'); if (e.allFoes) out.push('Everyone looks like an enemy. Chance decides who you attack'); if (e.chills) out.push('Only within 10 ft, and whoever you hit can\'t heal for a turn');
  if (e.lessOnHit) out.push('Your weapon hits do ' + e.lessOnHit + ' less');
  if (e.blade) out.push('Attack with it: ' + e.blade.dice + ' ' + e.blade.damageType);
  if (e.thorns) out.push('Whoever hits you up close takes ' + e.thorns.dice + ' ' + e.thorns.type);
  if (e.resist && e.resist.length) out.push('Half damage from ' + harm(e.resist));
  if (e.hide) out.push('Half damage from weapons without magic'); if (e.enchants) out.push('The weapon counts as magic');
  if (e.immune && e.immune.length) out.push('No damage from ' + sayList(e.immune));
  if (e.conditionImmune && e.conditionImmune.length) out.push('Can\'t be ' + sayList(e.conditionImmune).toLowerCase().replace(/ and ([a-z]+)$/, ' or $1'));
  if (e.saveEdge) out.push('Advantage on ' + (e.saveEdge === 'all' ? 'every save' : sayList(which(e.saveEdge)) + ' saves')); if (e.dexSaveAdv) out.push('Advantage on Dexterity saves');
  if (e.calm) out.push('Advantage on saves against fear and charm'); if (e.againstPoison) out.push('Advantage on saves against poison');
  if (e.edge) out.push('Advantage on ' + (e.edge === 'all' ? 'every check' : sayList(which(e.edge)) + ' checks')); if (e.worse) out.push('Disadvantage on ' + sayList(which(e.worse)) + ' checks and saves');
  if (e.skill) Object.keys(e.skill).forEach(function(k) { out.push(plus(e.skill[k]) + ' to ' + k.charAt(0).toUpperCase() + k.slice(1)); });
  if (e.maxHeal) out.push('Healing always does the most it can'); if (e.ward) out.push('The next time you\'d drop, you stay at 1 HP');
  if (e.sees) out.push('You see the invisible'); if (e.glow) out.push('You carry light, ' + e.sight + ' ft around you'); else if (e.sight) out.push('You see ' + e.sight + ' ft in the dark');
  if (e.blink) out.push('You roll after each turn. On 11 or more you\'re gone until your next'); if (e.soft) out.push('You fall slowly and land unhurt');
  if (e.nimbus) out.push('Enemies who start their turn within 30 ft take ' + e.nimbus + ' radiant');
  if (e.presence) out.push('Enemies who start their turn within ' + (e.near || 60) + ' ft need a Wisdom save of ' + e.dc + ' or they\'re ' + e.presence.toLowerCase());
  if (e.advVs) out.push('Advantage on attacks against ' + (b.name.split(' on ')[1] || 'one creature')); if (e.advNear) out.push('Advantage on attacks against anyone next to you'); if (e.onlyHim) out.push('Disadvantage on attacks against anyone but whoever did this'); if (e.emptyHanded) out.push('Disarmed. Disadvantage with weapons');
  if (e.hexCurse) out.push(e.hexCurse < 0 ? 'Waiting for somebody new' : 'More damage to them, and a crit on 19'); if (e.weakTo) out.push('Disadvantage on the next save against that fighter\'s spells'); if (e.mends) out.push(e.mends + ' HP back every turn'); if (e.elder) out.push('Enemies within 10 ft have disadvantage on saves against your magic'); if (e.corona) out.push('Enemies within 60 ft have disadvantage on saves against fire and radiant spells'); if (e.storm) out.push('Your next lightning or thunder damage is as high as it can be'); if (e.song) out.push('Better at keeping your concentration');
  if (e.over) out.push('Your next spell of level 1 to 5 does all the damage it can');
  if (e.turns) out.push('You take several turns in a row');
  if (e.bond) out.push('Whoever cast it takes the same damage as you');
  if (!out.length && typeof SPELL_SAYS !== 'undefined' && SPELL_SAYS[b.name]) out.push(SPELL_SAYS[b.name]);
  return them ? out.map(function(t) {
    return t.replace(/\b(against|hurt|hits|cursed|around|as) you\b/g, '$1 them').replace(/\bYour\b/g, 'Their').replace(/\byour\b/g, 'their').replace(/\bYou\b/g, 'They').replace(/\byou\b/g, 'they');
  }) : out;
}
// Who keeps it going, and for how long
function effectLasts(b, me, them) {
  if ((b.effects || {}).check) return ''; var n = b.rounds, by = b.link && b.link.caster, left = n > 600 ? 'It lasts for hours.' : n > 60 ? 'It lasts well past this fight.' : typeof n === 'number' ? n + (n === 1 ? ' round' : ' rounds') + ' left.' : '';
  return (by ? 'It ends when ' + (by === me ? them ? 'they stop' : 'you stop' : by + ' stops') + ' concentrating. ' : '') + left;
}
// A curse, not a gift
function badEffect(b) { var e = b.effects || {}; return e.speed < 0 && b.name !== 'Gaseous Form' || e.attack < 0 || e.save < 0 || !!(e.worse || e.missVs || e.onlyHim || e.emptyHanded || e.weakTo || e.lessOnHit || e.noHeal || e.rattled || e.gnaw || e.boom || e.halfTurn || e.allFoes || e.lit || e.dumb || e.order || e.rooted || e.burns); }

// ── Conditions ───────────────────────────────────────────────
// The ones the app puts on by itself. The book's own are in CONDITION_INFO
var COND_SAYS = {
  Grappling: 'Holding somebody, who comes along at half speed.', Stable: 'At 0 HP but not dying. Any healing wakes them.', 'Clung to': 'Something hangs on to them. An action and a Strength check pulls it off.',
  'Taken over': 'Something else is in their head. The DM says what they do, until they drop or it\'s driven out.', Confused: 'No reactions, and a die at the start of each turn says what they do.', Raging: 'Advantage on Strength checks and saves, more damage with Strength attacks, and half damage from weapons.',
  Reckless: 'Advantage on their Strength attacks, and everybody has advantage against them until their next turn.', Dodging: 'Attacks against them have disadvantage and their Dexterity saves have advantage, until their next turn.',
  Hastened: 'Double speed, +2 AC, advantage on Dexterity saves and one more action.', Slowed: 'Slower than usual.', Shielded: '+5 AC until their next turn.', Blessed: 'A d4 more on attacks and saves.', Baned: 'A d4 less on attacks and saves.',
  'Bardic Die': 'A bard\'s die to add to one attack, check or save.', Guided: 'A d4 to add to one check.', Warded: 'A d4 to add to one save.', 'Half Cover': '+2 AC and Dexterity saves.', '3/4 Cover': '+5 AC and Dexterity saves.',
  Disengaged: 'Nobody gets a swing at them when they walk off, until the turn is over.', Hidden: 'Nobody knows where they are. Advantage on their next attack, and that gives them away.', Turned: 'Has to run from whoever turned it, and can\'t react. Being hurt ends it.',
  Asleep: 'Fast asleep. Damage wakes them, and so does a friend with an action.', Blurred: 'Attacks against them have disadvantage.', Entranced: 'Can\'t move or act until something hurts them or a friend shakes them awake.', Dancing: 'Can\'t go anywhere. Their attacks have disadvantage, attacks against them have advantage.',
  Outlined: 'Glowing. Attacks against them have advantage and hiding is no use.', Helped: 'Advantage on their next attack or check.', Away: 'Somewhere else for now. Nobody reaches them, and they reach nobody.', Lifted: 'Hanging 20 ft in the air.', Weakened: 'Their Strength attacks do half damage.',
  Calmed: 'Doesn\'t feel like fighting until somebody hurts them.', Mist: 'A cloud of mist. It can drift through the smallest crack, but not attack, cast or talk.'
};
// How it got there and how it ends, in sentences
function condEnds(c, cond) {
  var m = (c.condMeta || {})[cond] || {}, by = m.by && byId(m.by), out = [];
  if (by) out.push((cond === 'Grappled' ? 'Held by ' : 'Because of ') + by.name);
  if (m.linkedSpell) out.push('It\'s ' + (m.linkedCaster || 'someone') + '\'s ' + m.linkedSpell + ', and ends when they stop concentrating');
  if (m.saveAbility && m.saveDC) out.push((ABILITY[m.saveAbility] || cap(m.saveAbility)) + ' save, DC ' + m.saveDC + ', at the end of each turn to shake it off');
  if (typeof m.rounds === 'number') out.push(m.rounds < 2 ? 'Gone after this round' : m.rounds + ' rounds left');
  return out;
}
function showCondition(id, cond) {
  var c = byId(id); if (!c || (c.conditions || []).indexOf(cond) < 0) return; var says = CONDITION_INFO[cond] || COND_SAYS[cond] || '', ends = condEnds(c, cond), arg = "(" + id + ",'" + esc(cond) + "')";
  popup('effect-modal', 420, 1000, '<h2>' + esc(cond === 'Bardic Die' ? 'Bard\'s die' : cond) + '</h2><p class="note">' + esc(c.name) + '</p>' + (says ? '<p>' + esc(says) + '</p>' : '') + ends.map(function(x) { return '<p class="note">' + esc(x) + '.</p>'; }).join('') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="shut(\'effect-modal\');removeCondition' + arg + '">Take it off</button><button class="btn btn-ghost" onclick="shut(\'effect-modal\')">Close</button></div>');
}

// What each of them takes away, the worst first
var CURES = { 'lesser restoration': ['Paralyzed', 'Diseased', 'Blinded', 'Poisoned', 'Deafened'], 'remove curse': ['Rotting', 'Cursed'], 'lay on hands': ['Diseased', 'Poisoned'],
  'greater restoration': ['Petrified', 'Rotting', 'Cursed', 'Charmed', 'Paralyzed', 'Stunned', 'Blinded', 'Poisoned', 'Deafened'] };

// ── An attack and a spell in one line, for the phones and the paper sheet ──
function lowly(t) { return String(t || '').toLowerCase(); }
function plusOr(n) { return n >= 0 ? '+' + n : '' + n; }
function attackSaid(a) {
  return a.kind === 'heal' ? 'Heals ' + hEsc(a.dice) + ', ' + (a.range || 5) + ' ft' : plusOr(a.bonus || 0) + ' to hit, ' + hEsc(a.dice || 'no') + ' ' + hEsc(lowly(a.damageType)) + (a.damageType ? '' : 'damage') + ', ' + (a.thrown ? (a.range || 5) + ' ft, or thrown ' + rangeSays(a, a.thrown) : (a.fromItem && a.melee && a.range > 10 ? 'swung, or thrown ' : '') + rangeSays(a, a.range || 5)) + (a.oneUse ? a.onlyHurts ? ', ' + a.left + ' left. Only hurts undead and fiends' : (a.applyCondition === 'Burning' ? ', and they keep burning' : '') + ', ' + a.left + ' left' : '') + (a.chargesMax ? ', ' + a.chargesLeft + ' of ' + a.chargesMax + ' charges' : '');
}
function spellSaid(s) { // as castReady made it
  var slow = s.itemId ? '' : castingTime(s.name);
  return [SPELL_SAYS[s.name] && (!s.dice || s.pool || s.kind === 'buff' || s.name === 'False Life') ? SPELL_SAYS[s.name] : s.kind === 'heal' ? (s.dice ? 'Heals ' + hEsc(s.dice) : 'Heals') : s.kind === 'save' ? (ABILITY_WORD[s.saveAbility] || 'Dexterity') + ' save' + (s.dice ? ', ' + hEsc(s.dice) + ' ' + hEsc(lowly(s.damageType)) + (s.mix ? ' and ' + s.mix.dice + ' ' + s.mix.type : '') : '') : s.kind === 'attack' ? (s.sure ? 'Never misses, ' : s.rays > 1 ? s.rays + ' rays, each ' : 'Attack, ') + hEsc(s.dice) + ' ' + hEsc(lowly(s.damageType)) + (s.mix ? ', then ' + s.mix.dice + ' ' + s.mix.type + ' around them' : '') : s.applyCondition ? 'Makes someone ' + hEsc(lowly(s.applyCondition)) : '',
  !s.dice && / ft|any distance|anywhere|far away/.test(SPELL_SAYS[s.name] || '') ? '' : s.aoeFt ? s.aoeFt + ' ft ' + ({ cone: 'cone', line: 'line', cube: 'cube in front of you', wall: 'wall', ring: 'around a spot' }[s.aoeShape] || (s.me ? 'around you' : 'around a spot')) : s.range === 0 ? '' : (s.range || 60) <= 5 ? 'touch' : (s.range || 60) + ' ft', s.push && s.dice ? 'throws them back ' + s.push + ' ft' : '', SPELL_ALSO[lowly(s.name)] || '', s.concentration ? 'concentration' : '', slow ? 'takes ' + slow : '', s.itemId ? 'from your ' + hEsc(s.from) + (s.uses ? ', ' + s.uses + ' left' : '') : s.atWill && s.level > 0 ? 'no slot' : ''].filter(Boolean).join(', ').replace(/ ,/g, ',').replace(/^./, function(x) { return x.toUpperCase(); });
}
