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
function badEffect(b) { var e = b.effects || {}; return e.speed < 0 && b.name !== 'Gaseous Form' || e.attack < 0 || e.save < 0 || !!(e.worse || e.missVs || e.lessOnHit || e.noHeal || e.rattled || e.lit || e.dumb || e.order || e.rooted || e.burns); }
