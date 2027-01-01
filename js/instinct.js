// What monsters do by habit, more of the traits in their stat blocks: orcs rush in, gnolls bite again after a kill,
// assassins strike first, ghosts walk through walls, swarms thin out, rust monsters eat armor, golems lose their temper.
// Like nature.js it asks `natural(c, name)`; numbers come out of the text.

// ── Saves and checks they are good at ────────────────────────
function bornWith(c, save, ab, key, o) {
  var s = c && !shapeOf(c) && !(c.type === 'ally' && heroOf(c)) ? statsFor(c) : null, k = o.condition || '', out = []; if (!s || !s.traits) return out;
  var has = function(name) { return natural(c, name); }, venom = k === 'Poisoned' || low(o.type || '') === 'poison';
  if (!save) return key === 'perception' && s.traits.some(function(t) { return /^(Keen |Two Heads|Two-Headed)/.test(t.name); }) ? ['its keen senses'] : out;
  if (/^(Blinded|Charmed|Deafened|Frightened|Stunned|Unconscious|Asleep)$/.test(k) && (has('Two Heads') || has('Two-Headed') || has('Multiple Heads'))) out.push('more than one head');
  if (/^(Charmed|Frightened)$/.test(k) && has('Dark Devotion')) out.push('its devotion');
  if (o.magic && has('Limited Magic Immunity')) out.push('magic hardly touches it');
  if (o.magic && /int|wis|cha/.test(ab) && has('Gnome Cunning')) out.push('Gnome Cunning');
  if ((o.magic || venom || /^(Charmed|Paralyzed)$/.test(k)) && has('Duergar Resilience')) out.push('it\'s a duergar');
  if (/^(Charmed|Frightened|Paralyzed|Poisoned|Stunned|Asleep)$/.test(k) && has('Stubborn Heart')) out.push('it\'s stubborn');
  if (k === 'Prone' && /str|dex/.test(ab) && has('Sure-Footed')) out.push('it\'s sure-footed');
  return out;
}

// ── First blood ──────────────────────────────────────────────
function knifeInTheDark(c) { return natural(c, 'Assassinate') || /assassin/i.test((c.type === 'ally' && !shapeOf(c) && heroOf(c) && subOf(heroOf(c), 'Rogue')) || ''); }
function strikesFirst(c, t) {
  if (!combatActive || round !== 1) return '';
  if (t.surprised && (natural(c, 'Ambusher') || natural(c, 'Out of Nowhere') || knifeInTheDark(c))) return 'they didn\'t see it coming';
  return knifeInTheDark(c) && combatants[currentTurn] === c && combatants.indexOf(t) > currentTurn ? 'they haven\'t moved yet' : '';
}
function cutsDeep(c, t) { return combatActive && round === 1 && t.surprised && !!knifeInTheDark(c); }

// ── Rampage: somebody went down, and it wants more ───────────
function wentWild(c, t, a, before) {
  if (!natural(c, 'Rampage') || !combatActive || a.cost === 'reaction' || !(before > 0) || t.hp > 0 || !isMeleeAttack(c, t, a)) return;
  var tu = ensureTurnUsed(c); if (tu.wild || !theirTurn(c) && !inPack(c)) return; var ft = Math.floor(combatantSpeedFt(c, heroBaseSpeed(c)) / 10) * 5;
  tu.wild = true; tu.movedFt = (tu.movedFt || 0) - ft; showToast(c.name + ' goes wild: ' + ft + ' ft more, and a bite as a bonus action', 'info', 5000);
}
function bitesAgain(c) {
  var tu = c.turnUsed || {}, a = tu.wild && !tu.bonus && (c.actions || []).find(function(x) { return /^bite$/i.test(x.name); });
  return a ? [Object.assign({}, a, { cost: 'bonus' })] : [];
}

// ── Moods ────────────────────────────────────────────────────
function moods(c) {
  var tough = natural(c, 'Too Tough to Fall'), n = parseInt(numIn(tough, /regains (\d+)/), 10), mad = natural(c, 'Berserk'), low60 = parseInt(numIn(mad, /with (\d+) hit points or fewer/), 10), on = fx(c, 'berserk');
  if (n && c.hp > 0 && c.hp <= c.maxHp / 2) { n = healCreature(c, n); if (n) { logCombat(c.name + ' refuses to fall', 'heal', n + ' HP back'); showToast(c.name + ' gets ' + n + ' HP back', 'info'); } }
  if (on && c.hp >= c.maxHp) endEffect(c, on);
  if (mad && !on && c.hp > 0 && c.hp <= low60) {
    var d = 1 + Math.floor(Math.random() * 6); if (d < 6) { logCombat(c.name + ' holds its temper', 'info', 'a ' + d + ', it loses it on a 6'); return; }
    giveEffect(c, 'Berserk', 999, { berserk: true }); logCombat(c.name + ' went berserk', 'round', 'a 6'); showToast(c.name + ' goes berserk. It attacks whoever is nearest', 'danger', 6000);
  }
}
// Fire scares a flesh golem, cold stiffens a water elemental. Called with every bit of damage
function flinches(c, type) {
  var turns = combatActive && combatants[currentTurn] === c ? 2 : 1;
  if (type === 'fire' && natural(c, 'Aversion of Fire')) giveEffect(c, 'Scared of fire', turns, { rattled: true, always: true });
  if (type === 'cold' && natural(c, 'Freeze')) giveEffect(c, 'Half frozen', turns, { speed: -parseInt(numIn(natural(c, 'Freeze'), /reduced by (\d+)/) || 20, 10) });
}

// ── Bad company: asked at the start of everyone's turn (tooClose, afflict.js) ──
function tooNear(c, x, near, dc, no, able, calm) {
  var babble = natural(x, 'Gibbering'), dough = natural(x, 'Aberrant Ground'), ugly = natural(x, 'Horrific Appearance'), mask = !x.reactionUsed && answerOf(x, 'Unnerving Mask'), me = mapState.tokens[c.id], at = mapState.tokens[x.id];
  if (babble && able && near(babble) && !no('Confused') && !hasCond(c, 'Deafened')) promptSave(c, 'wis', dc(babble), { source: x.name + '\'s babbling', condition: 'Confused', duration: 1, leave: { kind: 'muddled', how: 'gaze', now: true }, prompt: 'All those mouths, all talking at once. Roll a d20.' });
  if (dough && gapFt(at, me) <= 10 && !fliesNow(c)) promptSave(c, 'str', dc(dough), { source: 'The ground around ' + x.name, leave: { kind: 'stuck' }, prompt: 'The ground pulls at your feet like dough. Roll a d20.' });
  if (wallIn(at, me) || hasCond(c, 'Blinded') || no('Frightened') || hasCond(c, 'Frightened') || !able) return;
  if (ugly && !calm && near(ugly) && (c.type === 'ally' && heroOf(c) && !shapeOf(c) || /humanoid/i.test(c.creatureType || ''))) promptSave(c, 'wis', dc(ugly), { source: x.name, by: x.id, condition: 'Frightened', duration: 10, leave: { kind: 'calm', id: x.id }, prompt: 'You see what it really looks like. Roll a d20.' });
  if (mask && near(mask)) askSure('Should ' + x.name + ' show ' + c.name + ' a face they lost?\nIt takes its reaction. ' + c.name + ' makes a Wisdom save, DC ' + dc(mask) + ', or is frightened for this turn.', 'Show it', function() {
    x = byId(x.id); c = byId(c.id); if (!x || !c) return; x.reactionUsed = true;
    promptSave(c, 'wis', dc(mask), { source: x.name + '\'s mask', by: x.id, condition: 'Frightened', duration: 1, prompt: 'For a moment it has the face of somebody you lost. Roll a d20.' }); renderCombatants();
  });
}

// ── Bodies that aren't quite solid ───────────────────────────
// Added to `ease` (ground.js): ghost = through walls and people at double cost, thin = into somebody's square
function bodyEase(c, out) {
  if (natural(c, 'Incorporeal Movement')) out.ghost = 1;
  if (['Air Form', 'Water Form', 'Fire Form', 'Swarm', 'Only Mist', 'Ooze Cube'].some(function(n) { return natural(c, n); })) out.thin = 1;
}
// Ending a turn inside something solid hurts
function inTheWall(c) {
  var p = (mapState.tokens || {})[c.id]; if (!p || c.hp <= 0 || !natural(c, 'Incorporeal Movement') || ethereal(c) || !wallSet(mapState)[p.x + ',' + p.y]) return;
  hurtLine.push({ title: c.name + ' is inside a wall', note: '1d10 force for ending its turn in there.', dice: '1d10', type: 'force', ids: [c.id], say: 'was hurt by the wall it was in' }); nextHurt();
}
// A swarm with half its HP left bites half as hard. The ground round a mouther is hard going (`mire`, feet, phones get it too)
function tidyBodies() {
  combatants.forEach(function(c) {
    if (c.type === 'ally' && heroOf(c)) return;
    if (natural(c, 'Swarm') && !shapeOf(c)) (c.actions || []).forEach(function(a) {
      var m = /Or \d+ \((\d+d\d+(?: ?[+-] ?\d+)?)\)[^.]*half of its hit points or fewer/i.exec(actText(c, a)); if (!m) return;
      if (c.hp <= c.maxHp / 2) { if (!a.full) { a.full = a.dice; a.dice = m[1].replace(/ /g, ''); } } else if (a.full) { a.dice = a.full; delete a.full; }
    });
    var mud = c.hp > 0 && !shapeOf(c) && (natural(c, 'Aberrant Ground') && 10 || natural(c, 'Foul Ground') && 30); if (mud) c.mire = mud; else delete c.mire;
  });
}

// ── Rust ─────────────────────────────────────────────────────
// `it.rust` is how many points are gone: off a weapon's damage, off an armor's AC. Magic things don't rust
function madeOf(it) {
  var n = low(it.name);
  if (it.slot === 'armor' || it.slot === 'shield') return /wood/.test(n) ? 'wood' : it.slot === 'shield' || /mail|plate|splint|chain|scale|ring/.test(n) ? 'metal' : 'hide';
  return it.slot !== 'weapon' || /sling|whip|net\b|blowgun|unarmed/.test(n) ? '' : /bow|club|staff/.test(n) ? 'wood' : 'metal';
}
function canRust(it, soft) { var m = madeOf(it); return !!it.equipped && (m === 'metal' || !!soft && !!m) && !isMagicItem(it); }
function rustIt(pc, it, by) {
  it.rust = (it.rust || 0) + 1; var weapon = it.slot === 'weapon', gone = it.rust >= (weapon ? 5 : it.acBonus || 1), name = low(it.name);
  if (gone) { if (it.qty > 1) { it.qty--; delete it.rust; } else pc.inventory = pc.inventory.filter(function(x) { return x !== it; }); }
  var line = pc.name + '\'s ' + name + (gone ? ' fell apart' : madeOf(it) === 'metal' ? ' is rusting' : ' is being eaten away');
  logCombat(line, 'damage', by + (gone ? '' : ', ' + it.rust + ' less ' + (weapon ? 'damage' : 'AC'))); showToast(line + (gone ? '' : ': ' + it.rust + ' less ' + (weapon ? 'damage' : 'AC')), 'danger', 5000);
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); if (c) rejectPlayer(c, 'Your ' + name + (gone ? ' fell apart.' : (weapon ? ' does ' : ' gives ') + it.rust + ' less ' + (weapon ? 'damage' : 'AC') + ' now.'), by);
  recomputePcCombat(pc);
}
function wornThings(t) { var pc = t && t.type === 'ally' && !shapeOf(t) && heroOf(t); return pc ? pc.inventory || [] : []; }
// The weapon that hit it
function weaponRusts(c, t, a) {
  var tr = natural(t, 'Rust Metal') || natural(t, 'Corrode Metal') || natural(t, 'Corrosive Form'), pc = heroOf(c); if (!tr || !pc || !a.fromItem || !a.melee && !a.thrown) return;
  var it = wornThings(c).find(function(x) { return x.slot === 'weapon' && x.name === a.name.replace(/ \((off-hand|thrown)\)$/, '').replace(/, .*$/, ''); });
  if (it && canRust(it, /metal or wood/.test(tr.text))) rustIt(pc, it, 'From hitting ' + t.name);
}
// The armor it touched
function armorRusts(c, t, a) {
  var text = actText(c, a), m = /penalty to the AC it offers/.test(text) && a.kind === 'attack' && !a.forcesSave; if (!m) return;
  var it = wornThings(t).find(function(x) { return x.slot === 'armor' && canRust(x, !/metal armor/.test(text)); }); if (it) rustIt(heroOf(t), it, c.name + '\'s ' + low(a.name));
}
// A rust monster's feelers: armor first, then the shield, then what's in their hand
function feelersFind(t) { var L = wornThings(t).filter(function(x) { return canRust(x); }); return ['armor', 'shield', 'weapon'].map(function(s) { return L.find(function(x) { return x.slot === s; }); }).filter(Boolean)[0]; }
function feelers(t, by) { var it = feelersFind(t); if (it) rustIt(heroOf(t), it, (by ? by.name : 'The rust monster') + '\'s antennae'); }
function cleanRust(pcId, itemId) {
  var pc = party.find(function(p) { return p.id === pcId; }), it = pc && pc.inventory.find(function(x) { return String(x.id) === String(itemId); }); if (!it) return;
  snapshotBeforeAction('Mending ' + it.name); delete it.rust; recomputePcCombat(pc); showToast(it.name + ' is as good as new', 'success'); renderInventoryModal(); if (window.cloudSave) window.cloudSave();
}

// ── The bulette comes down ───────────────────────────────────
// It lands in the middle of them: whoever is in its square is pushed out first
function landsOn(c, at) {
  combatants.forEach(function(t) {
    var p = mapState.tokens[t.id]; if (t === c || !p || t.hp <= 0 || p.x !== at.x || p.y !== at.y) return;
    for (var r = 1; r < 3; r++) for (var dx = -r; dx <= r; dx++) for (var dy = -r; dy <= r; dy++) { var q = { x: at.x + dx, y: at.y + dy }; if (openSquare(q.x, q.y, t)) { mapState.tokens[t.id] = q; return; } }
  });
  mapState.tokens[c.id] = { x: at.x, y: at.y };
}
