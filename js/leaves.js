// ============================================================
// WHAT A SPELL LEAVES ON WHOEVER IT GOT, besides the damage: Ray of Frost slows, Vicious Mockery rattles,
// Guiding Bolt lights them up for the next attack. More of SPELL_FAILS (magic.js), run by spellLeaves() after
// a hit or a failed save, whoever cast it.
// Effects of its own: `noHeal`, `rattled` (disadvantage on the next attack, `always` for every one), `lit` (the next
// attack against them has advantage), `order` (Command), `dumb` (can't cast)
// ============================================================
var ORDERS = {
  grovel: { name: 'Grovel', text: 'It drops to the ground and its turn ends', says: 'drop to the ground, and that\'s the turn' },
  halt: { name: 'Halt', text: 'It stands still and does nothing', says: 'stand still and do nothing' },
  flee: { name: 'Flee', text: 'It spends its turn getting away from you', says: 'run away the fastest way there is' },
  approach: { name: 'Approach', text: 'It comes straight to you, and its turn ends', says: 'come closer, and that\'s the turn' },
  drop: { name: 'Drop', text: 'It drops what it holds, and its turn ends', says: 'drop everything you hold, and that\'s the turn' }
};
Object.assign(SPELL_WORK, {
  'command': { more: 1, choose: Object.keys(ORDERS).map(function(k) { return { id: k, name: ORDERS[k].name, text: ORDERS[k].text }; }) },
  'acid splash': { many: 2 }, 'chain lightning': { many: 4, more: 1 }
});
Object.assign(SPELL_FAILS, {
  'ray of frost': function(t) { giveEffect(t, 'Ray of Frost', 1, { speed: -10 }); return '10 ft slower'; },
  'chill touch': function(t, o) { giveEffect(t, 'Chill Touch', 1, Object.assign({ noHeal: true }, kindOf(t) === 'undead' ? { missVs: o.caster.id } : {})); return 'unable to heal for a round'; },
  'shocking grasp': function(t) { t.reactionUsed = true; return 'without a reaction until its turn'; },
  'thorn whip': function(t, o) { return !/Huge|Gargantuan/.test(t.size || '') && dragIn(o.caster, t, 10) ? 'pulled closer' : ''; },
  'vicious mockery': function(t) { giveEffect(t, 'Vicious Mockery', 1, { rattled: true }); return 'rattled'; },
  'guiding bolt': function(t) { giveEffect(t, 'Guiding Bolt', 2, { lit: true }); return 'lit up for the next attack'; },
  'heat metal': function(t) { giveEffect(t, 'Heat Metal', 1, { rattled: true, always: true }); return 'burning, unless they drop it'; },
  'harm': function(t, o) { if (o.taken > 0) leave(t, { kind: 'drain', n: Math.min(o.taken, t.maxHp - 1) }); return ''; },
  'feeblemind': function(t) { giveEffect(t, 'Feeblemind', 14400, { worse: 'int,cha', dumb: true }); return 'left with the mind of an animal'; },
  'reverse gravity': function(t, o) { return sufferCondition(t, 'Lifted', { link: o.link }) ? 'falling upwards' : ''; },
  'command': function(t, o) { var k = ORDERS[o.choice] ? o.choice : 'halt'; giveEffect(t, 'Command: ' + low(ORDERS[k].name), 1, { order: k, by: o.caster.id }); return 'under orders to ' + low(ORDERS[k].name); },
  'disintegrate': function(t) { if (t.hp > 0) return ''; dieNow(t); return 'a pile of dust'; }
});
// Returns what happened, for the log. o: { caster, pc, choice, dc, link, taken }
SPELL_FAILS['acid arrow'] = function(t, o) { var n = Math.max(2, (parseInt(o.dice, 10) || 4) - 2); giveEffect(t, 'Acid', 2, { burns: { dice: n + 'd4', type: 'acid' } }); return 'covered in acid'; };
function spellLeaves(t, name, o) {
  var f = SPELL_FAILS[low(name)]; if (!f || t.hp <= 0 && low(name) !== 'disintegrate' || !o.caster) return ''; return f(t, o) || '';
}
// An attack uses up what was waiting for one
function spentEdges(a, t) {
  [[a, 'rattled'], [t, 'lit']].forEach(function(x) { (x[0].buffs || []).slice().forEach(function(b) { if (b.effects && b.effects[x[1]] && !b.effects.always && b.effects.notFor !== a.id) endEffect(x[0], b); }); });
}
// The start of a turn under orders
function obey(c) {
  var b = fx(c, 'order'); if (!b) return; var k = b.effects.order; if (k === 'grovel') sufferCondition(c, 'Prone');
  showToast(c.name + ' has to ' + ORDERS[k].says.replace('you hold', 'they hold'), 'warn', 6000);
}
// Sheets from before these numbers were put right
var OLD_NUMBERS = { 'phantasmal killer': '4d10', 'disintegrate': '10d6', 'finger of death': '7d8' };
function rightNumbers(o, n, known) {
  if (!known) return; if (OLD_NUMBERS[n] && o.dice === OLD_NUMBERS[n]) { o.dice = known.dice; if (!known.dice) o.upcastDice = ''; o.aoeFt = known.aoeFt || 0; o.halfOnSave = known.halfOnSave; }
  if (known.sure && o.kind === 'save') { o.kind = 'attack'; o.sure = true; }
}
