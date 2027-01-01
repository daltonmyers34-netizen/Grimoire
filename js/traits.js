// Powers that are always on: race traits, class features, a warlock's invocations. Nobody presses anything.
// The rules engine asks here at the moment each one matters, so a power has one line and one job.

var RACE_WORDS = ['half-elf', 'half-orc', 'halfling', 'gnome', 'dwarf', 'elf', 'dragonborn', 'tiefling'];
function raceTraits(pc) {
  var r = low(pc.race || '').replace(/half ?(elf|orc)/, 'half-$1').replace('drow', 'dark elf'), all = Object.keys(HERO_RACES), w = RACE_WORDS.find(function(x) { return r.indexOf(x) >= 0; });
  var k = all.find(function(x) { return low(x) === r; }) || (w && all.find(function(x) { return low(x).slice(-w.length) === w; }));
  return k ? HERO_RACES[k].traits : [];
}
// Does this hero have it at their level? Class, subclass or race
function knows(pc, name) {
  return !!pc && (raceTraits(pc).indexOf(name) >= 0 || heroPowers(pc).some(function(p) { return p.name.replace(/ \(.*\)$/, '') === name; }) || pc.last && LAST_GUARDS[pc.last] && LAST_GUARDS[pc.last].name === name && classLv(pc, 'Ranger') >= 15);
}
function heroLv(pc, cls) { return cls && classLv(pc, cls) || parseInt(pc.level, 10) || 1; } // with a class: only the levels in that one
function addFlat(dice, n) { var m = String(dice).match(/^(.*?)([+-]\d+)?$/), t = (parseInt(m[2], 10) || 0) + n; return m[1] + (t ? signed(t) : ''); }

// ── Advantage on saves and checks, and why ───────────────────
// key: 'save:dex', a skill, or an ability. o: { magic, condition, type }
function edgeOn(c, key, o) {
  o = o || {}; var pc = heroOf(c) || (c && c.id === undefined ? party.find(function(p) { return p.name === c.name; }) : null), on = (c && c.conditions) || [], is = function(x) { return on.indexOf(x) >= 0; };
  var save = key.indexOf('save:') === 0, ab = save ? key.slice(5) : SKILL_ABILITY[key] || key, good = [], bad = [], tired = exhaustionLevel(c);
  if (is('Raging') && ab === 'str') good.push('your rage');
  giftsOf(pc).forEach(function(g) { if (g.edge && g.edge === (save ? o.kind === 'focus' ? 'focus' : o.magic && 'magic' : key)) good.push(g.name); });
  if (pc && !pc.shape) (pc.inventory || []).forEach(function(it) { if (it.equipped && it.edge && it.edge === (save ? o.magic && 'magic' : key)) good.push('your ' + low(it.name)); });
  good = good.concat(bornWith(c, save, ab, key, o));
  if (save) {
    if (ab === 'dex') {
      if (knows(pc, 'Danger Sense') && !is('Blinded') && !is('Deafened') && combatantCanAct(c).ok) good.push('Danger Sense');
      if (is('Dodging')) good.push('you\'re dodging'); if (is('Hastened')) good.push('Haste'); if (is('Slowed') || is('Restrained')) bad.push('you\'re ' + (is('Restrained') ? 'restrained' : 'slowed'));
    }
    if (o.magic && hasMagicResistance(c)) good.push('magic resistance'); if (o.magic && fx(c, 'spellproof')) good.push('Circle of Power'); if (o.magic && o.by && c && hasGift(pc, 'slayer') && byId(o.by) && mapState.tokens[c.id] && mapState.tokens[o.by] && gapFt(mapState.tokens[c.id], mapState.tokens[o.by]) <= 5) good.push('Mage Slayer');
    if (o.magic && o.by && c && fx(c, 'nimbus') && byId(o.by) && /fiend|undead/.test(kindOf(byId(o.by)))) good.push('Holy Nimbus');
    if (o.magic && /int|wis|cha/.test(ab) && knows(pc, 'Gnome Cunning')) good.push('Gnome Cunning');
    if (o.condition === 'Frightened' && natural(c, 'Brave')) good.push('it\'s brave'); if (/Charmed|Entranced/.test(o.condition || '') && natural(c, 'Fey Ancestry')) good.push('Fey Ancestry');
    if (o.condition === 'Frightened' && knows(pc, 'Brave')) good.push('you\'re brave'); if (o.condition === 'Frightened' && pc && pc.guard === 'steel' && knows(pc, 'Defensive Tactics')) good.push('Steel Will');
    if (/Frightened|Charmed|Entranced/.test(o.condition || '') && c && fx(c, 'calm')) good.push(fx(c, 'calm').effects.calm === c.name ? 'your own music' : fx(c, 'calm').effects.calm + '\'s music');
    if (/Charmed|Entranced/.test(o.condition || '') && knows(pc, 'Fey Ancestry')) good.push('Fey Ancestry');
    if ((o.condition === 'Poisoned' || low(o.type || '') === 'poison') && pc && (knows(pc, 'Dwarven Resilience') || /stout/i.test(pc.race))) good.push('poison barely touches you');
    if ((o.condition === 'Poisoned' || low(o.type || '') === 'poison') && (c && c.buffs || []).some(function(b) { return b.effects && b.effects.againstPoison; })) good.push('Antitoxin');
    if (tired >= 3) bad.push('you\'re exhausted'); if (c && sunHurts(c) === 'all') bad.push('the sun hurts it');
  } else {
    if (c && sunHurts(c) && (key === 'perception' || sunHurts(c) !== 'eyes')) bad.push('the sun is in its eyes');
    if (tired >= 1) bad.push('you\'re exhausted');
    if (is('Poisoned')) bad.push('you\'re poisoned'); if (is('Frightened') && seesFear(c)) bad.push('you\'re frightened');
    if (key === 'stealth' && knows(pc, 'Supreme Sneak') && !(combatActive && c && (c.turnUsed || {}).movedFt > combatantSpeedFt(c) / 2)) good.push('Supreme Sneak');
    if (key === 'initiative' && knows(pc, 'Feral Instinct')) good.push('Feral Instinct');
  }
  magicEdgeOn(c, save, ab).forEach(function(w) { if (w[0] === '-') bad.push(w.slice(1)); else good.push(w); });
  return { n: (good.length ? 1 : 0) - (bad.length ? 1 : 0), why: sayNames(good.concat(bad)) };
}
// Stunned, paralysed or asleep: Strength and Dexterity saves fail by themselves. The roll that stands for it, or 0
function lostSave(c, ability, dc) {
  return /^(str|dex)$/i.test(ability) && (c.conditions || []).some(function(x) { return /^(Paralyzed|Stunned|Unconscious|Petrified|Asleep)$/.test(x); }) ? Math.min(1, dc - 1 - saveBonusFor(c, low(ability))) || -1 : 0;
}
function saveProfs(pc) { var got = bookSaves(pc); giftsOf(pc).forEach(function(g) { (g.saves || []).forEach(function(k) { if (got.indexOf(k) < 0) got = got.concat(k); }); }); return got; }
function bookSaves(pc) {
  if (knows(pc, 'Diamond Soul')) return Object.keys(ABILITY);
  var own = SAVE_PROFICIENCIES[pc.cls] || []; return (knows(pc, 'Slippery Mind') ? ['wis'] : []).concat(pathSaves(pc)).reduce(function(l, k) { return l.indexOf(k) < 0 ? l.concat(k) : l; }, own);
}

// ── A paladin's aura: 10 ft around them, 30 from level 18 ────
function auraFrom(c, name) {
  return party.filter(function(pc) {
    if (!knows(pc, name)) return false; if (pc.name === c.name) return c.id === undefined || c.hp > 0;
    var p = c.type === 'ally' && combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }), at = mapState.tokens || {};
    return p && p.hp > 0 && combatantCanAct(p).ok && at[p.id] && at[c.id] && apartFt(p, c) <= (heroLv(pc, 'Paladin') >= 18 ? 30 : 10);
  });
}
function auraSave(c) { return auraFrom(c, 'Aura of Protection').reduce(function(n, pc) { return Math.max(n, 1, hMod(effectiveAbility(pc, 'cha'))); }, 0); }
// Conditions that never take hold. Says why, or ''
// `from`: what did it. Magic can't put an elf to sleep, but poison on a drow's bolt can
function shrugsOff(c, cond, from, by) {
  var who = by && combatants.find(function(x) { return x.id === by || x.name === by; }), pc = heroOf(c), raging = (c.conditions || []).indexOf('Raging') >= 0;
  if (cond === 'Frightened' && auraFrom(c, 'Aura of Courage').length) return 'the paladin is close';
  if (/Charmed|Entranced/.test(cond) && auraFrom(c, 'Aura of Devotion').length) return 'the paladin is close';
  if (/Frightened|Charmed|Entranced/.test(cond) && raging && knows(pc, 'Mindless Rage')) return 'too angry for that';
  if (/Frightened|Charmed|Entranced/.test(cond) && who && /^(elemental|fey)/.test(kindOf(who) || '') && knows(pc, 'Nature\'s Ward')) return 'nature protects them';
  if (/Charmed|Entranced/.test(cond) && knows(pc, 'Beguiling Defenses')) return 'the fey taught them better';
  if (cond === 'Diseased' && ['Divine Health', 'Purity of Body', 'Nature\'s Ward'].some(function(n) { return knows(pc, n); })) return 'they never get sick';
  if (cond === 'Bleeding' && !living(c)) return 'there\'s nothing to bleed';
  if (cond === 'Entranced' && (c.conditionImmune || []).indexOf('Charmed') >= 0) return 'nothing charms it';
  if (cond === 'Asleep' && (!living(c) || (c.conditionImmune || []).indexOf('Unconscious') >= 0)) return 'it never sleeps';
  if (cond === 'Asleep' && /\bray$|dust$|^slumber|^sleep$/i.test(from || '') && (knows(heroOf(c), 'Fey Ancestry') || natural(c, 'Fey Ancestry'))) return 'magic can\'t put elves to sleep';
  if (cond === 'Burning' && (c.immune || []).indexOf('fire') >= 0) return 'fire does nothing';
  return cond === 'Poisoned' && (knows(pc, 'Purity of Body') || knows(pc, 'Nature\'s Ward')) ? 'poison does nothing' : '';
}

// A thief's fingers are quick: locks, traps and the like with the bonus action, while it's still there
function handCost(c) { return knows(heroOf(c), 'Fast Hands') && actionAvailable(c, 'bonus') ? 'bonus' : 'action'; }

// ── Hitting things ───────────────────────────────────────────
// Weapon dice on a crit: doubled, and one more for half-orcs and angry barbarians
function critDiceFor(c, a, crit) {
  var d = critDiceExpr(a.dice, crit), pc = crit && a.melee ? heroOf(c) : null; if (!pc) return d;
  var lv = heroLv(pc, 'Barbarian'), n = (knows(pc, 'Savage Attacks') ? 1 : 0) + (knows(pc, 'Brutal Critical') ? lv >= 17 ? 3 : lv >= 13 ? 2 : 1 : 0);
  return n ? d.replace(/^(\d+)d/, function(x, k) { return +k + n + 'd'; }) : d;
}
function alwaysRiders(c, t, a) {
  var pc = heroOf(c), out = [], tu = combatActive ? ensureTurnUsed(c) : {}, once = function(key, r) { if (tu[key]) return; tu[key] = true; out.push(r); };
  if (!pc) natureRiders(c, t, a, once); if (!pc || pc.shape || !a.fromItem) return out; pathRiders(pc, c, t, a, once);
  if (a.melee && knows(pc, 'Improved Divine Smite')) out.push({ dice: '1d8', type: 'radiant' });
  if (pc.prey === 'colossus' && t.hp > 0 && t.hp < t.maxHp) once('slayer', { dice: '1d8', type: a.damageType || '', label: 'Colossus Slayer' });
  if (knows(pc, 'Divine Strike')) once('strike', { dice: (heroLv(pc, 'Cleric') >= 14 ? 2 : 1) + 'd8', type: strikeType(pc, a), label: 'Divine Strike' });
  return out;
}
function onKill(c, t, spell) {
  pathKill(c, t, spell);
  var pc = heroOf(c); if (!pc || !t || t.hp > 0 || t.type === 'ally' || !knows(pc, 'Dark One\'s Blessing')) return;
  var n = Math.max(1, hMod(effectiveAbility(pc, 'cha')) + heroLv(pc, 'Warlock')); if ((c.tempHp || 0) >= n) return; grantTempHp(c, n); logCombat(c.name + ' gets ' + n + ' temporary HP from their patron', 'heal');
}
// Repelling Blast: straight back, as far as there is room
function blastBack(c, t, ft) {
  var a = mapState.tokens[c.id], b = mapState.tokens[t.id], n = 0, b0 = b, way = []; if (!a || !b || t.hp <= 0) return;
  t.flung = (t.flung || 0) + 1; // the TV throws them instead of letting them walk
  var dx = Math.sign(b.x - a.x) * (Math.abs(b.x - a.x) * 2 >= Math.abs(b.y - a.y) ? 1 : 0), dy = Math.sign(b.y - a.y) * (Math.abs(b.y - a.y) * 2 >= Math.abs(b.x - a.x) ? 1 : 0);
  while (n < (ft || 10) / 5) {
    var x = b.x + dx, y = b.y + dy, k = n + 1;
    // Somebody standing there doesn't stop them if there is room behind; a wall does
    while (k < (ft || 10) / 5 && !openSquare(x, y, t) && combatants.some(function(o) { var p = mapState.tokens[o.id]; return o.hp > 0 && p && p.x === x && p.y === y; })) { x += dx; y += dy; k++; }
    if (!openSquare(x, y, t)) break;
    b = mapState.tokens[t.id] = { x: x, y: y }; n = k; way.push(b);
    if (gorgeAt(mapState, x) && !gorgeOnBridge(mapState, x, y) && !gorgeBroken(stageCuts())) { overTheEdge(c, function(s) { logCombat(s, 'damage'); }); return; }
  }
  if (n) { logCombat(t.name + ' was thrown back ' + n * 5 + ' ft', 'damage'); zoneWalk(t, b0, way, true); }
}

// ── Skills ───────────────────────────────────────────────────
function halfProf(pc, ability) {
  var p = getProfBonus(heroLv(pc)); return knows(pc, 'Jack of All Trades') ? Math.floor(p / 2) : /str|dex|con/.test(ability) && knows(pc, 'Remarkable Athlete') ? Math.ceil(p / 2) : 0;
}
function skillRank(pc, key) { var r = (pc.skills && pc.skills[key]) || 0; return !r && /^(deception|persuasion)$/.test(key) && (pc.pacts || []).indexOf('beguiling') >= 0 ? 1 : r; }
// Reliable Talent: in what a rogue is good at, nothing below a 10
function reliable(pc, key, roll) { roll = Math.max(roll, mightFloor(pc, key)); return pc && roll < 10 && skillRank(pc, key) && knows(pc, 'Reliable Talent') ? 10 : roll; }

// ── Spells ───────────────────────────────────────────────────
// Eldritch invocations. spell: cast without a slot, self: only on yourself, lv: from this level
var PACTS = {
  agonizing: { name: 'Agonizing Blast', line: 'Eldritch Blast does more damage, by your Charisma.' },
  repelling: { name: 'Repelling Blast', line: 'Eldritch Blast throws them back 10 ft.' },
  spear: { name: 'Eldritch Spear', line: 'Eldritch Blast reaches 300 ft.' },
  armor: { name: 'Armor of Shadows', line: 'Mage Armor on yourself, no slot.', spell: 'Mage Armor', self: true },
  vigor: { name: 'Fiendish Vigor', line: 'False Life on yourself, no slot.', spell: 'False Life', self: true },
  beguiling: { name: 'Beguiling Influence', line: 'You\'re trained in Deception and Persuasion.' },
  devil: { name: 'Devil\'s Sight', line: 'You see 120 ft in any darkness, magical too.' },
  masks: { name: 'Mask of Many Faces', line: 'Disguise Self, no slot.', spell: 'Disguise Self', self: true },
  visions: { name: 'Misty Visions', line: 'Silent Image, no slot.', spell: 'Silent Image' },
  detect: { name: 'Eldritch Sight', line: 'Detect Magic, no slot.', spell: 'Detect Magic' },
  beast: { name: 'Beast Speech', line: 'Speak with Animals, no slot.', spell: 'Speak with Animals' },
  runes: { name: 'Eyes of the Rune Keeper', line: 'You can read any writing.' },
  thirsting: { name: 'Thirsting Blade', line: 'You attack twice with your weapon.', lv: 5 },
  leap: { name: 'Otherworldly Leap', line: 'Jump on yourself, no slot.', spell: 'Jump', self: true, lv: 9 },
  ascend: { name: 'Ascendant Step', line: 'Levitate on yourself, no slot.', spell: 'Levitate', self: true, lv: 9 },
  grave: { name: 'Whispers of the Grave', line: 'Speak with Dead, no slot.', spell: 'Speak with Dead', lv: 9 },
  drinker: { name: 'Lifedrinker', line: 'Your weapon does more damage, by your Charisma.', lv: 12 },
  forms: { name: 'Master of Myriad Forms', line: 'Alter Self, no slot.', spell: 'Alter Self', self: true, lv: 15 },
  witch: { name: 'Witch Sight', line: 'You see through disguises and illusions within 30 ft.', lv: 15 }
};
var PREY = {
  colossus: { name: 'Colossus Slayer', line: 'Once a turn, 1d8 more on someone who\'s already hurt.' },
  giant: { name: 'Giant Killer', line: 'When something big swings at you up close, you can swing back.' },
  horde: { name: 'Horde Breaker', line: 'Once a turn, one more attack on someone next to your target.' }
};
function hasPact(pc, k) { return classLv(pc, 'Warlock') > 0 && (pc.pacts || []).indexOf(k) >= 0; }
function pickWay(id, list, count, picked, name, text) {
  return { id: id, cost: 'free', ask: 'pick', count: count, picked: picked, peace: picked.length >= count, name: name, text: text, picks: Object.keys(list).map(function(k) { return { id: k, name: list[k].name, line: list[k].line }; }) };
}
function pactWays(pc) {
  var lv = heroLv(pc, 'Warlock'), most = lv >= 18 ? 8 : lv >= 15 ? 7 : lv >= 12 ? 6 : lv >= 9 ? 5 : lv >= 7 ? 4 : lv >= 5 ? 3 : 2, can = {}; Object.keys(PACTS).forEach(function(k) { if ((PACTS[k].lv || 2) <= lv) can[k] = PACTS[k]; });
  var mine = (pc.pacts || []).filter(function(k) { return can[k]; }); return [pickWay('pacts', can, most, mine, mine.length >= most ? 'Change your invocations' : 'Pick your invocations', 'You know ' + most + '. They work by themselves.')];
}
// Spells that come from somewhere else than a spell list: { name: 'free' or the once-a-day power that pays for it }
function givenSpells(pc) {
  var out = {}, lv = heroLv(pc), t = raceTraits(pc), dark = /dark elf|drow/i.test(pc.race || '');
  if (classLv(pc, 'Warlock')) (pc.pacts || []).forEach(function(k) { if (PACTS[k] && PACTS[k].spell) out[PACTS[k].spell] = 'free'; });
  chosenSpells(pc).forEach(function(x) { var n = (pc.chosen || {})[x.key]; if (n) out[n] = x.per === 'free' ? 'free' : x.key; });
  if (t.indexOf('Infernal Legacy') >= 0) { out.Thaumaturgy = 'free'; if (lv >= 3) out['Hellish Rebuke'] = 'born3'; if (lv >= 5) out.Darkness = 'born5'; }
  if (dark) { out['Dancing Lights'] = 'free'; if (lv >= 3) out['Faerie Fire'] = 'born3'; if (lv >= 5) out.Darkness = 'born5'; }
  giftSpells(pc, out); kiSpells(pc, out); pathSpells(pc).forEach(function(n) { if (!out[n]) out[n] = spellLevel(n) ? 'slot' : 'free'; }); return out; // 'slot': always ready, paid for like any other
}
// Wands, staffs and rings that cast a real spell: `grantSpell.name` is the spell ("Fireball (wand)" counts too).
// Each is its own line in the spell list, paid for with the item's charges, with the item's own DC and to-hit
function itemSpell(it) { var g = it && it.grantSpell; return g && g.name ? findSpell(String(g.name).replace(/\s*\(.*\)\s*$/, '')) : null; }
function itemSpells(pc) {
  return onThem(pc).filter(function(it) { return itemSpell(it) && (!it.charges || chargesLeft(it) > 0); }).map(function(it) {
    var g = it.grantSpell, s = Object.assign({}, itemSpell(it), { itemId: it.id, from: it.name, atWill: true, paidBy: 'free' });
    if (g.dice) s.dice = g.dice; if (g.saveDC) s.saveDC = g.saveDC; s.bonus = g.bonus || (g.saveDC ? g.saveDC - 8 : 5); if (it.charges) s.uses = chargesLeft(it); return s;
  });
}
function chargesLeft(it) { return typeof it.charges.left === 'number' ? it.charges.left : it.charges.max; }
function heroSpells(pc) {
  var own = pc.spells || [], given = givenSpells(pc);
  return own.concat(Object.keys(given).filter(function(n) { return findSpell(n) && !own.some(function(s) { return low(s.name) === low(n); }); }).map(function(n) { return Object.assign({}, findSpell(n)); }), itemSpells(pc));
}
// The last touch on a spell from castReady
function spellTraits(pc, o) {
  if (o.itemId) { delete o.grows; return o; } // the wand does it, not you
  var n = low(o.name || ''), given = givenSpells(pc), k = Object.keys(given).find(function(x) { return low(x) === n; }), cha = hMod(effectiveAbility(pc, 'cha')), hurts = o.dice && o.damageType && /save|attack/.test(o.kind);
  if (k && given[k] !== 'slot' && (given[k] === 'free' || canPayFor(pc, given[k]))) {
    o.atWill = true; o.paidBy = paidWith(given[k]).key; if (paidWith(given[k]).n > 1) { o.payN = paidWith(given[k]).n; o.costs = o.payN + ' ' + o.paidBy; } if (given[k] !== 'free' && n === 'hellish rebuke') o.castAt = 2;
    var pact = (pc.pacts || []).map(function(x) { return PACTS[x]; }).find(function(x) { return x && x.spell === k; }); if (pact && pact.self) o.range = 0;
    if (!halves(pc).some(castsWith)) { var will = hMod(effectiveAbility(pc, o.paidBy === 'ki' ? 'wis' : mindOf(pc))); o.saveDC = 8 + getProfBonus(heroLv(pc)) + will; o.bonus = getProfBonus(heroLv(pc)) + will; }
  }
  // Two classes, two minds: each spell keeps its own numbers
  if (pc.also && mindOf(pc, o) !== mindOf(pc) && !o.saveDC) { o.saveDC = spellSaveDC(pc, o); if (o.bonus === undefined) o.bonus = spellAttackBonus(pc, o); }
  if (n === 'eldritch blast') { if (hasPact(pc, 'agonizing') && cha > 0) o.dice = addFlat(o.dice, cha); if (hasPact(pc, 'spear')) o.range = 300; }
  if (o.kind === 'attack' && o.range > 5 && hasGift(pc, 'farSpell')) o.range *= 2;
  if (o.kind === 'heal' && o.level > 0 && o.dice && knows(pc, 'Disciple of Life')) { o.dice = addFlat(o.dice, 2 + o.level); if (o.upcastDice) o.upcastDice = addFlat(o.upcastDice, 1); }
  if (hurts && !(o.level > 0) && o.kind === 'save' && knows(pc, 'Potent Cantrip')) o.halfOnSave = true;
  if (hurts && !o.rays && knows(pc, 'Empowered Evocation')) o.dice = addFlat(o.dice, Math.max(0, hMod(effectiveAbility(pc, 'int'))));
  if (hurts && !o.rays && knows(pc, 'Elemental Affinity') && DRAGONS[pc.dragon] && low(o.damageType) === DRAGONS[pc.dragon][0]) o.dice = addFlat(o.dice, Math.max(0, cha));
  return o;
}
