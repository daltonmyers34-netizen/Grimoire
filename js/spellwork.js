// ============================================================
// SPELLWORK: what a spell does beyond its dice.
//   many / more   how many it reaches, and how many more per slot level above its own
//   again         using it again on a later turn, without a slot: 'bonus', 'action' or 'free'
//   pool          no save: the dice are HP, and that many HP of creatures get the condition, weakest first
//   spare         who inside the area is left alone: 'self' or 'friends'
//   me            the area is always around the caster
//   gives         what it leaves behind (below)
// Spells that aren't here do what the spell list says (dice, save, condition), or are up to the DM.
// castReady puts these on the spell, so phones only show them.
// ============================================================
var SPELL_WORK = {
  // `mix`: a second kind of damage in the same blast. `was`: how the dice were written down before there was a mix
  // `near`: everyone that close to the target saves against the second kind, hit or miss. `up`: more of it per bigger slot
  'ice knife': { mix: { dice: '2d6', type: 'cold', near: 5, up: 1 } },
  'ice storm': { mix: { dice: '4d6', type: 'cold' } }, 'flame strike': { mix: { dice: '4d6', type: 'radiant', was: '8d6' } }, 'meteor swarm': { mix: { dice: '20d6', type: 'bludgeoning', was: '40d6' } }, 'destructive wave': { mix: { dice: '5d6', type: 'radiant', was: '10d6' }, spare: 'friends', me: true },
  'bless': { many: 3, more: 1 }, 'bane': { many: 3, more: 1 }, 'aid': { many: 3 }, 'heroism': { more: 1 }, 'longstrider': { more: 1 }, 'fly': { more: 1 },
  'invisibility': { more: 1 }, 'greater invisibility': { does: 'Invisible' }, 'hold person': { more: 1 }, 'hold monster': { more: 1 }, 'charm person': { more: 1 }, 'banishment': { more: 1 },
  'mass healing word': { many: 6 }, 'mass cure wounds': { many: 6, spare: 'foes' }, 'prayer of healing': { many: 6 },
  'sleep': { pool: 'Asleep' }, 'color spray': { pool: 'Blinded', rounds: 1, dice: '6d10', up: '2d10' },
  'spiritual weapon': { again: 'bonus' }, 'flaming sphere': { again: 'bonus' }, 'heat metal': { again: 'bonus' }, 'arcane sword': { again: 'bonus' },
  'globe of invulnerability': { me: true }, 'antimagic field': { me: true }, 'antilife shell': { me: true }, 'tiny hut': { me: true },
  'moonbeam': { again: 'action' }, 'telekinesis': { again: 'action' }, 'call lightning': { again: 'action' }, 'vampiric touch': { again: 'action' }, 'sunbeam': { again: 'action' }, 'witch bolt': { again: 'action', sureAgain: true },
  'spirit guardians': { again: 'free', me: true, spare: 'friends' }, 'thunderwave': { spare: 'self', shape: 'cube', push: 10 }, 'gust of wind': { spare: 'self', push: 15 }, 'word of radiance': { me: true, spare: 'friends' },
  'hex': { again: 'bonus', mark: true }, 'hunter\'s mark': { again: 'bonus', mark: true }
};
var A_LONG_TIME = 4800; // rounds. Anything over 60 is shown without a count

function workOf(name) { return SPELL_WORK[low(String(name || '').replace(/[’`]/g, '\'')).trim()] || {}; }
function spellReach(s, up) { var w = workOf(s.name); return (w.many || 1) + (w.more || 0) * Math.max(0, up || 0); }

// A timed effect from a spell. With a link it ends when the caster stops concentrating
function giveEffect(c, name, rounds, effects, link) {
  (c.buffs || []).filter(function(b) { return b.name === name; }).forEach(function(b) { endEffect(c, b); });
  c.buffs = (c.buffs || []).concat({ id: uniqueId(), name: name, rounds: rounds, icon: '', effects: effects, link: link || null });
  if (effects.maxHp) { c.maxHp += effects.maxHp; c.hp += effects.maxHp; }
  return name;
}
function endEffect(c, b) {
  c.buffs = (c.buffs || []).filter(function(x) { return x !== b; });
  if (b.effects && b.effects.maxHp) { c.maxHp = Math.max(1, c.maxHp - b.effects.maxHp); c.hp = Math.min(c.hp, c.maxHp); }
}

// Each returns what to call it ("blessed"), or { no: 'why nothing happened' }.
// o: caster, pc, up (levels above the spell's own), mod, amount (the dice), link, spell
var SPELL_GIVES = {
  'mage armor': function(t, o) {
    var h = heroOf(t); if (h && wornArmor(h)) return { no: t.name + ' is wearing armor, so it does nothing' };
    giveEffect(t, 'Mage Armor', A_LONG_TIME, { ac: h ? Math.max(0, 13 + hMod(effectiveAbility(h, 'dex')) - baseAC(h)) : 3 }); return 'wrapped in Mage Armor';
  },
  'polymorph': function(t, o) { if (t.type !== o.caster.type) return; setTimeout(function() { askPolymorph(t, o.link); }); return 'about to be something else'; }, // enemies save first
  'guidance': function(t, o) { sufferCondition(t, 'Guided', { duration: 10, link: o.link }); return 'guided on their next check'; },
  'resistance': function(t, o) { sufferCondition(t, 'Warded', { duration: 10, link: o.link }); return 'warded for their next save'; },
  'shield of faith': function(t, o) { giveEffect(t, 'Shield of Faith', 100, { ac: 2 }, o.link); return 'shielded by faith'; },
  'barkskin': function(t, o) { giveEffect(t, 'Barkskin', 600, { ac: Math.max(0, 16 - (t.ac || 10) - conditionACMod(t)) }, o.link); return 'as tough as bark'; },
  'longstrider': function(t) { giveEffect(t, 'Longstrider', 600, { speed: 10 }); return 'faster'; },
  'fly': function(t, o) { giveEffect(t, 'Flying', 100, { speed: Math.max(0, 60 - (heroOf(t) ? heroBaseSpeed(t) : parseInt(t.speed, 10) || 30)) }, o.link); return 'flying'; },
  'heroism': function(t, o) { giveEffect(t, 'Heroism', 10, { tempEach: Math.max(1, o.mod), conditionImmune: ['Frightened'] }, o.link); t.conditions = t.conditions.filter(function(x) { return x !== 'Frightened'; }); return 'full of courage'; },
  'aid': function(t, o) { if (t.isDead) return { no: t.name + ' is dead' }; var n = 5 + 5 * o.up; giveEffect(t, 'Aid', A_LONG_TIME, { maxHp: n }); if (t.hp > 0) t.conditions = t.conditions.filter(function(x) { return x !== 'Unconscious' && x !== 'Stable'; }); return n + ' HP tougher'; },
  'false life': function(t, o) { var n = o.amount + 5 * o.up; grantTempHp(t, n); return 'holding ' + t.tempHp + ' temporary HP'; },
  'blur': function(t, o) { sufferCondition(t, 'Blurred', { duration: 10, link: o.link }); return 'blurred'; },
  'stoneskin': function(t, o) { giveEffect(t, 'Stoneskin', 600, { hide: true }, o.link); return 'as hard as stone'; },
  'magic weapon': function(t, o) { var n = o.up >= 4 ? 3 : o.up >= 2 ? 2 : 1; giveEffect(t, 'Magic Weapon', 600, { attack: n, damage: n, enchants: true }, o.link); return 'holding a +' + n + ' weapon'; },
  'divine favor': function(t, o) { giveEffect(o.caster, 'Divine Favor', 10, { extraDamageOnHit: '1d4', extraDamageType: 'radiant', weapon: true }, o.link); return 'favored by a god'; },
  'hex': function(t, o) { return markFoe(t, o, 'Hex', { extraDamageOnHit: '1d6', extraDamageType: 'necrotic' }); },
  'hunter\'s mark': function(t, o) { return markFoe(t, o, 'Hunter\'s Mark', { extraDamageOnHit: '1d6', extraDamageType: '', weapon: true }); },
  'protection from poison': function(t) { t.conditions = t.conditions.filter(function(x) { return x !== 'Poisoned'; }); giveEffect(t, 'Protection from Poison', 600, { resist: ['poison'] }); return 'safe from poison'; },
  'lesser restoration': function(t) { return cureOne(t, CURES['lesser restoration']); },
  'remove curse': function(t) { return cureOne(t, CURES['remove curse']); },
  'greater restoration': function(t) { var worst = noMind(t) ? 'Stunned' : hasCond(t, 'Petrified') ? 'Petrified' : ''; if (worst) return cureOne(t, [worst]); if (exhaustionLevel(t)) { t.exhaustion--; return 'less exhausted'; } if (t.hpCut) { t.maxHp += t.hpCut; delete t.hpCut; return 'whole again'; } return cureOne(t, CURES['greater restoration']); },
  'spare the dying': function(t) { if (t.hp > 0 || t.isDead) return { no: t.name + (t.isDead ? ' is past saving that way' : ' isn\'t dying') }; if (t.conditions.indexOf('Stable') < 0) t.conditions.push('Stable'); t.deathSuccess = 0; t.deathFail = 0; return 'stable'; },
  'revivify': function(t) { return raise(t, 1, 'Revivify'); }, 'raise dead': function(t) { return raise(t, 1, 'Raise Dead', true); }, 'reincarnate': function(t) { return raise(t, 999, 'Reincarnate'); },
  'resurrection': function(t) { return raise(t, 999, 'Resurrection', true); }, 'true resurrection': function(t) { return raise(t, 999, 'True Resurrection'); },
  'goodberry': function(t, o) {
    if (!o.pc) return { no: 'No bag to put them in' }; o.pc.inventory = o.pc.inventory || [];
    var had = o.pc.inventory.find(function(i) { return i.name === 'Goodberry'; });
    if (had) had.qty = 10; else o.pc.inventory.push({ id: uniqueId(), name: 'Goodberry', qty: 10, slot: 'potion', healDice: '1' });
    savePartyStorage(); return 'holding ten goodberries';
  }
};
function markFoe(t, o, name, effects) {
  (o.caster.buffs || []).filter(function(b) { return b.effects && b.effects.onlyVs && b.name.indexOf(name) === 0; }).forEach(function(b) { endEffect(o.caster, b); });
  effects.onlyVs = t.id; giveEffect(o.caster, name + ' on ' + t.name, 600, effects, o.link); return name === 'Hex' ? 'hexed' : 'marked';
}
// What each of them takes away, the worst first
var CURES = { 'lesser restoration': ['Paralyzed', 'Diseased', 'Blinded', 'Poisoned', 'Deafened'], 'remove curse': ['Rotting', 'Cursed'], 'lay on hands': ['Diseased', 'Poisoned'],
  'greater restoration': ['Petrified', 'Rotting', 'Cursed', 'Charmed', 'Paralyzed', 'Stunned', 'Blinded', 'Poisoned', 'Deafened'] };
// Nobody should lose a slot on somebody who has nothing
function nothingToCure(name, t) {
  if (low(name) === 'dispel magic' && t) return t.type === 'ally' && !spellsOn(t).length; // on an enemy it costs the slot, or it would give away what's on them
  var l = CURES[low(name)]; if (!l || !t) return false;
  return !l.some(function(x) { return hasCond(t, x); }) && !(low(name) === 'greater restoration' && (noMind(t) || exhaustionLevel(t) || t.hpCut));
}
function curseGone(t) { combatants.forEach(function(x) { (x.buffs || []).filter(function(b) { return x === t ? /^Cursed by /.test(b.name) : b.name === 'Curse on ' + t.name; }).forEach(function(b) { endEffect(x, b); }); }); }
function cureOne(t, list) {
  var c = list.find(function(x) { return t.conditions.indexOf(x) >= 0; }); if (!c) return { no: 'There\'s nothing on ' + t.name + ' it can cure' };
  t.conditions = t.conditions.filter(function(x) { return x !== c; }); if (t.condMeta) delete t.condMeta[c]; if (c === 'Cursed') curseGone(t); return 'no longer ' + low(c);
}

// Sleep and Color Spray: weakest first, until the dice run out. Anyone it can't touch is passed over
function poolSpell(name, targets, total, rounds, caster) {
  if (caster) logCombat(caster.name + ' cast ' + name, 'info', total + ' HP worth');
  var cond = workOf(name).pool, left = total, out = [];
  targets.filter(function(t) { return t.hp > 0 && t.conditions.indexOf(cond) < 0 && t.conditions.indexOf('Unconscious') < 0; }).sort(function(a, b) { return a.hp - b.hp; }).forEach(function(t) {
    var h = heroOf(t), kind = low(t.creatureType || (t.type !== 'ally' && typeof inferCreatureType === 'function' ? inferCreatureType(t.name) : '') || ''), e = { name: t.name, type: t.type };
    if (cond === 'Asleep' && (kind === 'undead' || h && /elf|drow/i.test(h.race || '') || (t.conditionImmune || []).some(function(x) { return /charmed|unconscious/i.test(x); }))) { e.buffed = 'not affected'; out.push(e); logCombat(t.name + ' can\'t be put to sleep by magic', 'info'); return; }
    if (t.hp > left) { left = 0; e.buffed = 'not affected'; out.push(e); return; }
    left -= t.hp;
    if (sufferCondition(t, cond, { duration: rounds || 10 })) { e.buffed = low(cond); logCombat(t.name + (cond === 'Asleep' ? ' fell asleep' : ' was blinded') + ' from ' + name, 'damage'); } else e.buffed = 'not affected';
    out.push(e);
  });
  if (!out.length) logCombat(name + ' reached nobody', 'info');
  return out;
}

// ── A spell held back for the right moment ───────────────────
// The slot goes now and holding it takes concentration. readied = { action, trigger, spell, slot, now }: `now` once the DM says it happens
function readySpell(c, req) {
  var pc = heroOf(c), own = pc && heroSpells(pc).find(function(x) { return !x.itemId && cleanText(x.name, 400).toLowerCase() === low(String(req.spell)); }), s = own && castReady(pc, own), no = function(t) { rejectPlayer(c, t); return false; }; if (!s) return no('That spell isn\'t on your character sheet');
  if (spellCost(s) !== 'action' || s.summon || s.slow) return no('That one can\'t be held back');
  var can = combatantCanAct(c); if (!can.ok) return no('You can\'t cast: ' + low(can.reason)); if (pc.shape) return no('You can\'t cast spells as ' + anA(pc.shape.name)); if (silenced(c)) return no(whyMute(c));
  if (twoSpells(c, s.level || 0, 'action')) return no('After a bonus action spell only a cantrip fits this turn');
  var lv = s.level ? Math.max(s.level, Math.min(9, parseInt(req.slotLevel, 10) || s.level)) : 0, slot = lv && !s.atWill ? (pc.spellSlots || [])[lv - 1] : null;
  if (lv && !s.atWill && (!slot || slot.used >= slot.max)) return no('No level ' + lv + ' slots left');
  snapshotBeforeAction(c.name + ' holding back ' + s.name); spendActionFor(c, 'action'); noteSpell(c, s.name, s.level || 0, 'action');
  if (slot) slot.used++; else if (s.atWill && s.paidBy !== 'free') spendUse(pc, s.paidBy);
  if (c.concentrating) { var was = c.concentrating; dropLinkedConditions(c.name, was); logCombat(c.name + ' let go of ' + was + ' to hold ' + s.name, 'info'); }
  c.concentrating = s.name; c.readied = { action: 'Cast ' + s.name, trigger: String(req.trigger || '').slice(0, 120), spell: s.name, slot: lv }; savePartyStorage(); return true;
}
function readyTo(r) { return r.spell ? 'cast ' + r.spell : low(r.action); }
function heldSpell(c, name) { var r = c && c.readied; return r && r.spell && low(r.spell) === low(name) ? r : null; }
// Hurt and lost it, or they started concentrating on something else
function tidyHeld() {
  combatants.forEach(function(c) { if (c.readied && c.readied.spell && low(c.concentrating || '') !== low(c.readied.spell)) { logCombat(c.name + ' lost the ' + c.readied.spell + ' they were holding', 'info'); c.readied = null; } });
}
function letHeldGo(c) { if (c.readied && c.readied.spell && low(c.concentrating || '') === low(c.readied.spell)) c.concentrating = null; c.readied = null; }

// ── Spells that keep going without another slot ──────────────
function keptSpell(c, name) {
  return (c.ongoing || []).find(function(k) { return low(k.name) === low(name) && (!k.conc || low(c.concentrating || '') === low(name)); }) || null;
}
function keepSpell(c, spell, slot) {
  c.ongoing = (c.ongoing || []).filter(function(k) { return low(k.name) !== low(spell.name); }).concat({ name: spell.name, slot: slot, left: spell.concentration ? 600 : 10, conc: !!spell.concentration });
}
// End of each of its turns
function tickKept(c) { if (c.ongoing) c.ongoing = c.ongoing.filter(function(k) { return --k.left > 0; }); }
// The caster stopped concentrating
function endLinkedEffects(casterName, spellName) {
  var gone = [];
  combatants.forEach(function(c) {
    (c.buffs || []).filter(function(b) { return b.link && b.link.caster === casterName && b.link.spell === spellName; }).forEach(function(b) { endEffect(c, b); gone.push(/ on /.test(b.name) ? b.name + ' ended' : c.name + ' no longer has ' + b.name); });
    if (c.name === casterName && c.ongoing) c.ongoing = c.ongoing.filter(function(k) { return !(k.conc && k.name === spellName); });
  });
  return gone;
}
// Invisibility (the level 2 one) ends when you attack or cast
function showYourself(c) {
  var m = c.condMeta && c.condMeta.Invisible; var of = low(m && m.linkedSpell || ''); if (of !== 'invisibility' && of !== 'mislead' || (c.conditions || []).indexOf('Invisible') < 0) return false;
  c.conditions = c.conditions.filter(function(x) { return x !== 'Invisible'; }); delete c.condMeta.Invisible;
  if (!combatants.some(function(x) { var n = x.condMeta && x.condMeta.Invisible; return n && n.linkedCaster === m.linkedCaster; })) { var by = combatants.find(function(x) { return x.name === m.linkedCaster; }); if (by && low(by.concentrating || '') === of) by.concentrating = null; }
  logCombat(c.name + ' can be seen again', 'info'); return true;
}

// ── Sneak Attack: advantage, or a friend next to the target. Once a turn ──
function sneakDice(attacker, target, a, ctx) {
  var pc = party.find(function(p) { return p.name === attacker.name && (p.features || []).indexOf('Sneak Attack') >= 0; });
  if (!pc || a.spell || a.forcesSave || ensureTurnUsed(attacker).sneakUsed || ctx.net < 0) return '';
  if (/great|maul|mace|hammer|\baxe|battleaxe|handaxe|longsword|glaive|halberd|pike|club|staff|flail|morningstar|spear|javelin|trident|unarmed|fist/i.test(a.name)) return ''; // needs a light, quick weapon or a ranged one
  if (ctx.net === 0) {
    var tok = mapState.tokens || {}, at = tok[target.id];
    if (!combatants.some(function(c) { return c.id !== attacker.id && c.id !== target.id && c.type !== target.type && c.type !== 'neutral' && c.hp > 0 && combatantCanAct(c).ok && (!at || tok[c.id] && gapFt(at, tok[c.id]) <= 5); })) return '';
  }
  return Math.ceil(heroLv(pc, 'Rogue') / 2) + 'd6';
}

// ── The DM casts for a hero (their phone is dead, or the player is late) ──
var _castFor = null;
function heroSpellRows(c, pc) {
  if (!heroSpells(pc).length) return '';
  var slots = (pc.spellSlots || []).map(function(s, i) { return s.max ? 'level ' + (i + 1) + ': ' + (s.max - s.used) + ' of ' + s.max : ''; }).filter(Boolean);
  return '<details class="act-spells"' + (effectiveActions(pc).length ? '' : ' open') + '><summary>Spells' + (slots.length ? '. Slots left, ' + slots.join(', ') : '') + '</summary>' + heroSpells(pc).map(function(s, i) {
    return { i: i, s: castReady(pc, s) };
  }).sort(function(a, b) { return (a.s.level || 0) - (b.s.level || 0); }).map(function(x) {
    var s = x.s, no = (s.level || 0) > 0 && !s.atWill && !keptSpell(c, s.name) && !heldSpell(c, s.name) && !(pc.spellSlots || []).some(function(sl, k) { return k + 1 >= s.level && sl.max > sl.used; });
    return '<button class="pick-row' + (no ? ' far' : '') + '" onclick="dmCastFor(' + c.id + ',' + x.i + ')"><b>' + esc(s.name) + '</b><span>' + esc([s.itemId ? 'From the ' + s.from + (s.uses ? ', ' + s.uses + ' left' : '') : heldSpell(c, s.name) ? 'They\'re holding it' : keptSpell(c, s.name) ? 'Again, no slot' : s.level ? 'Level ' + s.level : 'Cantrip', { bonus: 'Bonus action', reaction: 'Reaction' }[spellCost(s)] || '', SPELL_SAYS[s.name] || '', no ? 'No slots left' : ''].filter(Boolean).join('. ')) + '</span></button>';
  }).join('') + '</details>';
}
function dmCastFor(id, i) {
  var c = combatants.find(function(x) { return x.id === id; }), pc = heroOf(c); if (!pc || !heroSpells(pc)[i]) return;
  var s = castReady(pc, heroSpells(pc)[i]), held = heldSpell(c, s.name), kept = combatActive && !held ? keptSpell(c, s.name) : null, free = (pc.spellSlots || []).map(function(sl, k) { return { l: k + 1, n: sl.max - sl.used }; }).filter(function(x) { return x.l >= (s.level || 0) && x.n > 0; });
  if (s.atWill && s.level) free = [{ l: s.level, n: 1 }]; if (held) free = held.slot ? [{ l: held.slot, n: 1 }] : [];
  if (s.level && !kept && !free.length) { showToast(pc.name + ' has no slots left for ' + s.name, 'warn'); return; }
  var a = { area: s.aoeFt ? { shape: s.aoeShape || 'sphere', ft: s.aoeFt, range: s.me ? 0 : s.range, self: !!s.me, solid: s.solid } : null }, aims = s.aoeFt ? areaAims(c, a) : [], on = {}, kind = s.kind === 'heal' || s.kind === 'buff';
  if (aims.length) aims[0].hit.forEach(function(t) { on[t] = 1; }); else if (!s.range && !s.aoeFt && s.kind !== 'attack' && s.kind !== 'save') on[c.id] = 1;
  if (s.spare) combatants.forEach(function(t) { if (t === c || s.spare === 'friends' && t.type === c.type) delete on[t.id]; });
  _castFor = { id: id, i: i, s: s, aims: aims, at: aims[0] && aims[0].at, on: on, kept: kept, slot: kept ? kept.slot : s.level ? free[0].l : 0, free: free, friendly: kind };
  drawCastFor();
}
function drawCastFor() {
  var F = _castFor; if (F.s.choose && !F.s.choice) F.s = wayOf(F.s, F.s.choose[0].id); F.friendly = !F.s.foe && (F.s.kind === 'heal' || F.s.kind === 'buff'); var s = F.s, c = combatants.find(function(x) { return x.id === F.id; }), tok = mapState.tokens || {}, from = tok[c.id], keep = {};
  ['cf-roll', 'cf-dice', 'cf-mix'].forEach(function(k) { var el = document.getElementById(k); keep[k] = el ? el.value : ''; });
  var most = s.aoeFt ? 0 : spellReach(s, F.slot - (s.level || 0)), list = s.free || s.friends || s.go ? [] : combatants.filter(function(t) { return t.hp > 0 || t.type === 'ally'; }).sort(function(x, y) { return (!!F.on[y.id] - !!F.on[x.id]) || ((x.type === 'ally') - (y.type === 'ally')) * (F.friendly ? -1 : 1); });
  var up = Math.max(0, F.slot - (s.level || 0)), dice = s.dice ? sayDice(s.dice, s.upcastDice, up) : '', num = function(k, label) { return '<div class="fold-row mt-3" style="align-items:center;"><label for="' + k + '" class="grow">' + label + '</label><input id="' + k + '" type="number" min="1" style="flex:0 0 92px;font-size:22px;text-align:center;" placeholder="Roll" value="' + esc(keep[k]) + '"></div>'; };
  popup('dm-act-modal', 460, 2600, '<h3>' + esc(s.name) + '</h3><p class="note" style="margin-bottom:12px;">' + esc(c.name) + ' casts it. ' + esc(SPELL_SAYS[s.name] || '') + '</p>' +
    (F.kept || F.free.length < 2 || !s.level ? '' : '<div class="chips" style="margin-bottom:12px;">' + F.free.map(function(x) { return '<button class="btn btn-sm ' + (x.l === F.slot ? 'btn-on' : 'btn-ghost') + '" onclick="_castFor.slot=' + x.l + ';drawCastFor()">Level ' + x.l + ' slot</button>'; }).join('') + '</div>') +
    (s.choose ? '<div class="chips" style="margin-bottom:8px;">' + s.choose.map(function(w, n) { return '<button class="btn btn-sm ' + (w.id === s.choice ? 'btn-on' : 'btn-ghost') + '" onclick="_castFor.s=wayOf(_castFor.s,_castFor.s.choose[' + n + '].id);drawCastFor()">' + esc(w.name) + '</button>'; }).join('') + '</div><p class="note" style="margin-bottom:12px;">' + s.choose.filter(function(w) { return w.id === s.choice; }).map(function(w) { return esc([(w.by || {})[F.slot], w.text].filter(Boolean).join('. ')); }).join('') + '</p>' : '') +
    (s.go && !s.spot ? '<p class="note" style="margin-bottom:12px;">Cast it, then drag them to where they appear.</p>' : '') +
    (F.aims.length > 1 ? '<div class="chips" style="margin-bottom:12px;">' + F.aims.map(function(m, n) { return '<button class="btn btn-sm ' + (m.at === F.at ? 'btn-on' : 'btn-ghost') + '" onclick="castForAt(' + n + ')">' + esc(m.name) + (m.far ? ', too far' : '') + '</button>'; }).join('') + '</div>' : '') +
    (list.length ? '<div class="act-head">' + (most > 1 ? 'Up to ' + most : most ? 'On whom' : 'Who it catches') + '</div><div class="aim-list">' + list.map(function(t) {
      return '<label class="aim-row' + (F.on[t.id] ? ' on' : '') + '"><input type="' + (most === 1 ? 'radio' : 'checkbox') + '" name="cf-who"' + (F.on[t.id] ? ' checked' : '') + ' onchange="castForTick(' + t.id + ',this.checked,' + most + ')"><b class="' + (t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(t.name) + '</b><span>' + [t.hp + ' of ' + t.maxHp + ' HP', from && tok[t.id] ? gapFt(from, tok[t.id]) + ' ft' : ''].filter(Boolean).join(', ') + '</span></label>';
    }).join('') + '</div>' : '') +
    (s.kind === 'attack' && !s.sure && !(F.kept && s.sureAgain) ? num('cf-roll', 'Their d20') : '') + (/d/.test(dice) ? num('cf-dice', 'Dice, <b>' + esc(dice) + '</b>' + (s.mix ? ' ' + low(s.damageType) : '')) + (s.mix ? num('cf-mix', 'And <b>' + mixDice(s.mix, F.slot - (s.level || 0)) + '</b> ' + s.mix.type + (s.mix.near ? ', within ' + s.mix.near + ' ft of them, hit or miss' : '')) : '') : '') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="castForGo()">Cast it</button><button class="btn btn-ghost" onclick="dmOpenActMenu(' + c.id + ')">Back</button></div>');
}
function mixDice(mix, up) { return mix.up && up > 0 ? mix.dice.replace(/^\d+/, function(n) { return +n + up * mix.up; }) : mix.dice; }
function castForAt(n) { var m = _castFor.aims[n], c = combatants.find(function(x) { return x.id === _castFor.id; }); _castFor.at = m.at; _castFor.on = {}; m.hit.forEach(function(t) { var x = combatants.find(function(y) { return y.id === t; }); if (!(_castFor.s.spare && (x === c || _castFor.s.spare === 'friends' && x.type === c.type))) _castFor.on[t] = 1; }); drawCastFor(); }
function castForTick(id, on, most) {
  var F = _castFor; if (most === 1) F.on = {}; if (on) { if (most > 1 && Object.keys(F.on).length >= most) { showToast('It reaches ' + most + ' at most', 'info'); drawCastFor(); return; } F.on[id] = 1; } else delete F.on[id];
  drawCastFor();
}
function castForGo(sure) {
  var F = _castFor, ids = combatants.filter(function(t) { return F.on[t.id]; }).map(function(t) { return t.id; }), val = function(k) { var el = document.getElementById(k); return el && el.value !== '' ? parseInt(el.value, 10) : null; }, pc = heroOf(combatants.find(function(x) { return x.id === F.id; }));
  if (!ids.length && !F.s.free && !F.s.friends && !F.s.go && !F.s.aoeFt) { showToast('Pick someone first', 'info'); return; }
  if (sure !== true) { var cc = byId(F.id); return askFair(cc, brokenRules(cc, { name: F.s.name, kind: 'spell', spell: true, level: F.s.itemId ? 0 : F.s.level || 0, again: !!(F.kept || F.s.itemId || heldSpell(cc, F.s.name)), cost: heldSpell(cc, F.s.name) ? 'reaction' : F.kept ? F.s.again : spellCost(F.s) }), function() { castForGo(true); }); }
  var req = { dm: true, combatantId: F.id, pcId: pc.id, spell: { name: F.s.name, itemId: F.s.itemId }, choice: F.s.choice, slotLevel: F.slot, targetIds: ids, center: F.at || null, roll: val('cf-roll'), damageRoll: val('cf-dice'), mixRoll: val('cf-mix') };
  shut('dm-act-modal'); processCastSpell(req);
}

// ── Casting between fights ───────────────────────────────────
// Given ten more minutes, these need no slot (SRD 5.1)
var RITUALS = ['Alarm', 'Animal Messenger', 'Augury', 'Commune', 'Commune With Nature', 'Comprehend Languages', 'Contact Other Plane', 'Detect Magic', 'Detect Poison and Disease', 'Divination', 'Find Familiar', 'Floating Disk', 'Forbiddance', 'Gentle Repose', 'Identify', 'Illusory Script', 'Instant Summons', 'Locate Animals or Plants', 'Magic Mouth', 'Meld Into Stone', 'Phantom Steed', 'Purify Food and Drink', 'Silence', 'Speak with Animals', 'Telepathic Bond', 'Tiny Hut', 'Unseen Servant', 'Water Breathing', 'Water Walk'];
function asRitual(pc, s) { return halves(pc).some(function(h) { return /^(Bard|Cleric|Druid|Wizard)$/.test(h.cls); }) && !s.itemId && RITUALS.indexOf(s.name) >= 0; }
// Nobody has to be in the turn order for a healing word. The phone names heroes as 'pc:<id>'
function processQuietCast(req) {
  withHeroes(function() {
    req.combatantId = idOf('pc:' + req.pcId); if (req.targetId) req.targetId = idOf(req.targetId); if (Array.isArray(req.targetIds)) req.targetIds = req.targetIds.map(idOf);
    processCastSpell(req);
  });
}
