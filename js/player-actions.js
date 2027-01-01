// ============================================================
// COMBAT RULES ENGINE — damage types, defenses, conditions,
// riders, undo, and the player-request pipeline.
// The DM app is always the authority; players only send requests.
// ============================================================

var DAMAGE_TYPES = ['slashing','piercing','bludgeoning','fire','cold','lightning','thunder','poison','acid','necrotic','radiant','force','psychic'];

// Mechanical effects of 5e conditions the engine can adjudicate.
// attackersAdv/attackersDis: attacks AGAINST this creature.
// selfDis: this creature's own attacks. autoCritMelee: melee hits auto-crit.
// cantAct: no actions. speedZero / halfSpeed: movement gating.
var CONDITION_EFFECTS = {
  'Prone':        { meleeAttackersAdv: true, rangedAttackersDis: true, selfDis: true, halfSpeed: true },
  'Poisoned':     { selfDis: true },
  'Blinded':      { attackersAdv: true, selfDis: true },
  'Restrained':   { attackersAdv: true, selfDis: true, speedZero: true },
  'Grappled':     { speedZero: true },
  'Grappling':    { halfSpeed: true }, // they come along (grapple.js)
  'Paralyzed':    { attackersAdv: true, autoCritMelee: true, cantAct: true, speedZero: true },
  'Stunned':      { attackersAdv: true, cantAct: true, speedZero: true },
  'Unconscious':  { attackersAdv: true, autoCritMelee: true, cantAct: true, speedZero: true },
  'Incapacitated':{ cantAct: true },
  'Invisible':    { attackersDis: true, selfAdv: true },
  'Frightened':   { selfDis: true },
  'Petrified':    { attackersAdv: true, cantAct: true, speedZero: true, resistAll: true },
  'Charmed':      {}, // can't attack the charmer — needs source tracking, DM adjudicates
  'Deafened':     {},
  'Exhaustion':   { selfDis: true },
  'Stable':       {},
  'Burning':      {}, 'Bleeding': {}, 'Cursed': {}, 'Diseased': {}, 'Rotting': { noHeal: true }, 'Looking away': {},
  'Swallowed':    { selfDis: true, speedZero: true }, 'Clung to': {}, 'Confused': {}, 'Taken over': {}, // cling.js, muddle.js, famous.js
  // Class-feature stances (toggled, not afflictions)
  'Raging':       { resistPhysical: true, bonusMeleeDamage: 2 },
  'Reckless':     { selfAdv: true, attackersAdv: true },
  'Dodging':      { attackersDis: true },
  'Hastened':     { extraAction: 1, acMod: 2, speedFactor: 2 },
  'Slowed':       { acMod: -2, halfSpeed: true },
  'Shielded':     { acMod: 5 }, // Shield spell — until the start of their next turn
  'Blessed':      { attackMod: 2, saveMod: 2 },   // a d4: players roll it (TABLE_DICE), everyone else gets 2
  'Baned':        { attackMod: -2, saveMod: -2 },
  'Bardic Die':   {}, 'Guided': {}, 'Warded': {}, // one roll, see TABLE_DICE
  'Half Cover':   { acMod: 2, dexSaveMod: 2 },
  '3/4 Cover':    { acMod: 5, dexSaveMod: 5 },
  'Disengaged':   {},
  'Hidden':       { selfAdv: true, attackersDis: true }, // unseen: adv to attack, attackers have dis (revealed on attack)
  'Turned':       { cantAct: true }, // Turn Undead: it can only run. Damage ends it
  'Asleep':       { attackersAdv: true, autoCritMelee: true, cantAct: true, speedZero: true }, // any damage wakes them
  'Blurred':      { attackersDis: true },
  'Entranced':    { cantAct: true, speedZero: true },   // Hypnotic Pattern: damage or a friend's shake ends it
  'Dancing':      { attackersAdv: true, selfDis: true, speedZero: true }, // Irresistible Dance
  'Outlined':     { attackersAdv: true },                // Faerie Fire: everyone sees them clearly
  'Helped':       { selfAdv: true }                      // Help action granted you advantage on your next attack
};

// Toggleable class features → the stance condition they apply + action cost
var FEATURE_TOGGLES = {
  'Rage':            { condition: 'Raging',   cost: 'bonus'  },
  'Reckless Attack': { condition: 'Reckless', cost: 'free'   },
  'Dodge':           { condition: 'Dodging',  cost: 'action' },
  'Action Surge':    { instant: 'extraAction', cost: 'free'  }, // fighter: one more action, once per rest
  'Second Wind':     { instant: 'secondWind',  cost: 'bonus' }, // fighter: self-heal 1d10+level, once per rest
  'Disengage':       { condition: 'Disengaged', cost: 'action' }, // no opportunity attacks until your next turn
  'Dash':            { instant: 'dash',        cost: 'action' }, // your speed again, this turn
  'Hide':            { condition: 'Hidden',    cost: 'action' }   // Stealth — unseen until you attack or are found
};

// Rogues (level 2+) may Dash, Disengage or Hide as a bonus action
function hasCunningAction(pc) { return classLv(pc, 'Rogue') >= 2; }
var CUNNING = { Dash: 1, Disengage: 1, Hide: 1 };
// Spells the rules cast as a bonus action
var BONUS_SPELLS = /^(mass )?healing word$|^misty step$|^spiritual weapon$|^shield of faith$|^hex$|^hunter.s mark$|^sanctuary$|^divine favor$|^expeditious retreat$|^divine word$|^magic weapon$|^flame blade$|^shillelagh$|^(branding|searing|thunderous|wrathful|blinding|staggering|banishing) smite$|^ensnaring strike$|^hail of thorns$|^zephyr strike$|^holy weapon$|^compelled duel$|^kinetic jaunt$|^healing spirit$|^shadow blade$|^spirit shroud$|^far step$|^grasping vine$|^dragon.s breath$/i;
// Cast when something happens, on anyone's turn
var ON_ANY_TURN = /^(silvery barbs|counterspell|feather fall|absorb elements|shield|hellish rebuke)$/i;
function spellCost(s) { return ON_ANY_TURN.test(String(s.name || '').trim()) ? 'reaction' : s.cost === 'bonus' || (s.cost === undefined && BONUS_SPELLS.test(String(s.name || '').trim())) ? 'bonus' : 'action'; }
// Dashing adds your whole speed again; Action Surge can do it twice
function dashFactor(c) { return 1 + (Number(c.turnUsed && c.turnUsed.dashed) || 0); }

// ─── Action economy ──────────────────────────────────────────
function ensureTurnUsed(c) {
  if (!c.turnUsed) c.turnUsed = { actions: 0, bonus: false, movedFt: 0 };
  // migrate the old boolean shape
  if (c.turnUsed.actions === undefined) c.turnUsed.actions = c.turnUsed.action ? 1 : 0;
  return c.turnUsed;
}

// Attacks per Attack action: Extra Attack feature (PCs) or the
// multiattack count set in the monster action editor
function attacksPerActionFor(c) {
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === c.name; });
  if (pc && pc.shape) return Math.max(shapeStats(pc.shape).multi || 1, pc.shape.kind === 'wild' && (pc.features || []).indexOf('Extra Attack') >= 0 ? 2 : 1);
  if (pc && hasPact(pc, 'thirsting')) return 2;
  if (pc && ((pc.features || []).indexOf('Extra Attack') >= 0 || twiceByPath(pc))) return classLv(pc, 'Fighter') >= 20 ? 4 : classLv(pc, 'Fighter') >= 11 ? 3 : 2;
  // An item can grant Extra Attack (e.g. a Scimitar of Speed's flavor, homebrew gear)
  if (pc && typeof equipmentMods === 'function' && equipmentMods(pc).extraAttack) return 2;
  if (c.multiattack > 1) return c.multiattack;
  return 1;
}

// How many Actions this creature gets this turn (Haste, Action Surge...)
function maxActionsFor(c) {
  var max = 1 + (c._surgeExtra || 0);
  (c.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn];
    if (eff && eff.extraAction) max += eff.extraAction;
  });
  return max + buffMods(c).extraAction; // Haste grants an extra action
}

function actionAvailable(c, cost) {
  var tu = ensureTurnUsed(c);
  if (cost === 'bonus') return !tu.bonus;
  if (cost === 'reaction') return !c.reactionUsed;
  return tu.actions + (tu.attacksMade > 0 ? 1 : 0) < maxActionsFor(c); // halfway through the attacks, the action is taken
}

function spendActionFor(c, cost) {
  var tu = ensureTurnUsed(c);
  if (cost === 'bonus') tu.bonus = true;
  else if (cost === 'reaction') c.reactionUsed = true;
  else tu.actions++;
}

// Effective AC including condition modifiers (Haste +2, Slow -2)
function conditionACMod(c) {
  var m = 0;
  (c.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn];
    if (eff && eff.acMod) m += eff.acMod;
  });
  return m + buffMods(c).ac + (_parry && _parry.id === c.id ? _parry.n : 0);
}
// Their AC as it is right now, spells and cover and all: what every screen shows
function acNow(c) { return (parseInt(c.ac, 10) || 10) + conditionACMod(c); }

// ─── Timed buffs ─────────────────────────────────────────────
// A buff is a named, self-expiring effect (Haste, Bless, Heroism, a potion, a
// spell) stored on the combatant as { name, rounds, effects }. Buffs feed the same
// combat math as items/conditions and tick down in endTurnProcessing. Works for
// players AND monsters (a hasted enemy is just as real).
var BUFF_LIBRARY = {
  'Hasted':        { rounds: 10, effects: { ac: 2, extraAction: 1, dexSaveAdv: true },       desc: '+2 AC, an extra action, advantage on Dex saves' },
  'Blessed':       { rounds: 10, effects: { attack: 2, save: 2 },                            desc: '+2 to attacks and saves' },
  'Baned':         { rounds: 10, effects: { attack: -2, save: -2 },                          desc: '−2 to attacks and saves' },
  'Heroic':        { rounds: 10, effects: { tempHp: 10, conditionImmune: ['Frightened'] },   desc: '10 temporary HP, can\'t be frightened' },
  'Giant Might':   { rounds: 10, effects: { attack: 2, damage: 4, advStrength: true },        desc: 'Giant strength: hits harder' },
  'Raging':        { rounds: 10, effects: { damage: 2, resist: ['slashing','piercing','bludgeoning'] }, desc: '+2 damage up close, half damage from weapons' },
  'Shielded':      { rounds: 1,  effects: { ac: 5 },                                          desc: '+5 AC until their next turn' },
  'Hexed':         { rounds: 10, effects: { extraDamageOnHit: '1d6' },                        desc: '+1d6 necrotic when they hit' },
  'Hunter’s Mark': { rounds: 10, effects: { extraDamageOnHit: '1d6' },                        desc: '+1d6 when they hit' },
  'Fire Warded':   { rounds: 10, effects: { resist: ['fire'] },                              desc: 'Half damage from fire' },
  'Cold Warded':   { rounds: 10, effects: { resist: ['cold'] },                              desc: 'Half damage from cold' },
  'Mage Armor':    { rounds: 80, effects: { ac: 3 },                                          desc: '+3 AC' },
  'Hasted (Speed)':{ rounds: 10, effects: { ac: 2, extraAction: 1, speed: 30 },               desc: 'Faster, harder to hit, one more action' },
  'Invisible':     { rounds: 10, effects: { advAttack: true },                               desc: 'Unseen until they attack or cast' },
  'Flying':        { rounds: 10, effects: { speed: 20 },                                      desc: 'In the air, 20 ft faster' },
  'Antitoxin':     { rounds: 600, effects: { againstPoison: true },                           desc: 'Advantage on saves against poison' },
  'Protected':     { rounds: 10, effects: { ac: 1, save: 1 },                                 desc: '+1 to AC and saves' }
};

// Aggregate every active buff on a combatant into flat combat modifiers.
function buffMods(c) {
  var out = { ac: 0, attack: 0, damage: 0, save: 0, speed: 0, extraAction: 0, advAttack: false, dexSaveAdv: false, resist: [], conditionImmune: [] };
  if (!c || !c.buffs) return out;
  c.buffs.forEach(function(b) {
    var e = b.effects || {};
    out.ac += e.ac || 0; out.attack += e.attack || 0; out.damage += e.damage || 0;
    out.save += e.save || 0; out.speed += e.speed || 0; out.extraAction += e.extraAction || 0;
    if (e.advAttack) out.advAttack = true;
    if (e.dexSaveAdv) out.dexSaveAdv = true;
    (e.resist || []).forEach(function(t) { if (out.resist.indexOf(t) < 0) out.resist.push(t); });
    (e.conditionImmune || []).forEach(function(t) { if (out.conditionImmune.indexOf(t) < 0) out.conditionImmune.push(t); });
  });
  return out;
}
// Extra on-hit dice granted by buffs (Hex, Hunter's Mark) — folded in as rider damage.
function buffOnHitDice(c, target, a) {
  var riders = [];
  (c && c.buffs || []).forEach(function(b) {
    if (b.effects && b.effects.onlyVs && (!target || b.effects.onlyVs !== target.id) || b.effects && b.effects.weapon && a && a.spell || target && !goesWith(b, c, target, a)) return;
    if (b.effects && b.effects.extraDamageOnHit) riders.push({ dice: b.effects.extraDamageOnHit, type: b.effects.extraDamageType === undefined ? 'necrotic' : b.effects.extraDamageType || (a && a.damageType) || '', label: b.name.replace(/ on .*/, '') });
  });
  return riders;
}

// Apply a buff to a combatant. `key` is a BUFF_LIBRARY name or a full {name,rounds,effects}.
function applyBuff(c, key, rounds) {
  if (!c) return;
  var preset = typeof key === 'string' ? BUFF_LIBRARY[key] : key;
  var name = typeof key === 'string' ? key : (key && key.name);
  if (!preset || !name) return;
  c.buffs = (c.buffs || []).filter(function(b) { return b.name !== name; }); // refresh, don't stack
  var r = rounds || preset.rounds || 10;
  c.buffs.push({ id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()), name: name, rounds: r, icon: preset.icon || '', effects: preset.effects || {} });
  if (preset.effects && preset.effects.tempHp) grantTempHp(c, preset.effects.tempHp);
  if (typeof logCombat === 'function') logCombat(c.name + ' gained ' + name + (r > 60 ? '' : ' for ' + r + ' rounds'), 'heal');
  if (typeof showToast === 'function') showToast(c.name + ' has ' + name, 'success');
  if (typeof renderCombatants === 'function') renderCombatants();
  if (window.cloudSave) window.cloudSave();
}
function removeBuff(c, name) {
  if (!c || !c.buffs) return;
  c.buffs.filter(function(b) { return b.name === name; }).forEach(function(b) { endEffect(c, b); });
  if (typeof renderCombatants === 'function') renderCombatants();
  if (window.cloudSave) window.cloudSave();
}
// Tick every buff on a combatant down one round; drop the expired ones.
function tickBuffs(c) {
  if (!c || !c.buffs || !c.buffs.length) return;
  c.buffs.slice().forEach(function(b) {
    b.rounds = (b.rounds || 0) - 1;
    if (b.rounds <= 0) {
      if (typeof logCombat === 'function') logCombat(b.name + ' wore off ' + c.name, 'info');
      if (typeof showToast === 'function') showToast(b.name + ' wore off ' + c.name, 'info');
      endEffect(c, b);
    }
  });
}

// Called when a combatant's turn STARTS: fresh economy, stances that
// last "until the start of your next turn" fall off.
function startTurnFor(c) {
  if (!c) return;
  var stood = (mapState.tokens || {})[c.id]; c.turnUsed = { actions: 0, bonus: false, movedFt: earlyFeet(c) }; delete c.early; if (stood && c.type !== 'ally') c.turnUsed.from = { x: stood.x, y: stood.y }; // for a charge
  c._surgeExtra = 0;
  c.reactionUsed = false; delete c.snaps;
  combatants.forEach(function(x) { var r = x.reactionUsed && natural(x, 'Reactive'); if (r && r.name === 'Reactive') x.reactionUsed = false; }); // a marilith has one on every turn
  freshTurn(c); blinkBack(c); askBurn(c); knit(c); moods(c); pathTurn(c); moreTurn(c); mightyTurn(c); turnHurts(c); tickZones(c); confusedTurn(c);
  if (c.legendary) c.legendary.used = 0; // legendary pool refreshes on its own turn
  if (c.used && c.type !== 'ally') rechargeRolls(c);
  (c.buffs || []).forEach(function(b) { if (b.effects && b.effects.tempEach && c.hp > 0) grantTempHp(c, b.effects.tempEach); }); // Heroism
  clearBlasts(); // last turn's fireball burns out
  // Summons/minions share their owner's turn — fresh economy for them too
  combatants.forEach(function(u) {
    if (u.owner && u.owner === c.name) { u.turnUsed = { actions: 0, bonus: false, movedFt: 0 }; u.reactionUsed = false; }
  });
  var expiring = ['Reckless', 'Dodging', 'Disengaged', 'Shielded', 'Looking away'];
  if (c.conditions && c.conditions.some(function(x) { return expiring.indexOf(x) >= 0; })) {
    c.conditions = c.conditions.filter(function(x) { return expiring.indexOf(x) < 0; });
  }
  // An unused readied action is lost at the start of your next turn
  if (c.readied) { logCombat(c.name + ' never got to use what they readied', 'info'); letHeldGo(c); }
  tooClose(c); obey(c); zoneTurn(c, 'start');
}

// Called when a combatant's turn ENDS: repeat saves + durations (all auto)
function endTurnProcessing(c) {
  if (!c) return;
  delete c.gaveAway; if (c.condMeta && c.condMeta.Confused) { delete c.condMeta.Confused.now; delete c.condMeta.Confused.says; } zoneTurn(c, 'end'); digest(c); inTheWall(c); stillBurns(c); tickKept(c); askBlink(c); mightyEnd(c); moreTurnEnd(c); pathTurnEnd(c); tickBuffs(c); // timed buffs count down and expire on your turn's end
  if (!c.conditions || !c.conditions.length) return;
  var meta = c.condMeta || {}, rolls = [], hero = c.type === 'ally' && party.some(function(p) { return p.name === c.name; });
  c.conditions.slice().forEach(function(cond) {
    var m = meta[cond]; if (!m) return;
    if (m.wait) { m.wait--; return; } // turning to stone: the second save is a turn later
    if (m.rounds > 0 && --m.rounds <= 0) {
      c.conditions = c.conditions.filter(function(x) { return x !== cond; }); delete meta[cond];
      logCombat(c.name + ' is no longer ' + low(cond), 'info'); showToast(c.name + ' is no longer ' + low(cond), 'info');
    } else if (m.run && seesFear(c)) { return; // Fear: only out of its sight
    } else if (m.saveAbility && m.saveDC && c.hp > 0) {
      // Heroes roll this on their own phone, like any other save
      if (hero) promptSave(c, low(m.saveAbility), m.saveDC, { kind: 'shake', condition: cond, source: 'Still ' + low(cond), prompt: 'Try to shake it off. Roll a d20.' });
      else rolls.push({ id: cond, label: 'No longer ' + low(cond), sub: ABILITY[low(m.saveAbility)] + ' save, DC ' + m.saveDC + ', ' + signed(saveBonusFor(c, low(m.saveAbility))), adv: saveAdvFor(c, false, m.saveAbility, { condition: cond }), save: { id: c.id, dc: m.saveDC, bonus: saveBonusFor(c, low(m.saveAbility)) }, m: m });
    }
  });
  if (rolls.length) requestRolls('End of ' + c.name + '\'s turn', rolls, function(r) {
    rolls.forEach(function(x) { if ((c.conditions || []).indexOf(x.id) >= 0) resolveSaveOutcome(c, low(x.m.saveAbility), x.m.saveDC, r[x.id], { kind: 'shake', condition: x.id }); });
  });
}

// ─── Dice ────────────────────────────────────────────────────
function rollDiceExpr(str) {
  var m = String(str || '').trim().match(/^(\d*)d(\d+)\s*([+-]\s*\d+)?$/i);
  if (!m && /^\d*d\d+(\s*\+\s*\d*d?\d+)+$/i.test(String(str).trim())) { var all = String(str).split('+').map(rollDiceExpr), sum = function(k) { return all.reduce(function(n, x) { return n + x[k]; }, 0); }; return { total: sum('total'), rolls: all.reduce(function(l, x) { return l.concat(x.rolls); }, []), mod: sum('mod'), text: str }; }
  if (!m) { var flat = /^\d+$/.test(String(str || '').trim()) ? parseInt(str, 10) : 0; return { total: flat, rolls: [], mod: flat, text: str }; }
  var count = Math.min(parseInt(m[1]) || 1, 40);
  var sides = parseInt(m[2]);
  var mod = m[3] ? parseInt(m[3].replace(/\s/g, '')) : 0;
  var rolls = [];
  for (var i = 0; i < count; i++) rolls.push(Math.floor(Math.random() * sides) + 1);
  var total = rolls.reduce(function(a, b) { return a + b; }, 0) + mod;
  return { total: Math.max(0, total), rolls: rolls, mod: mod, text: str };
}

// Average result of a dice expression — used by the tactics hint to weigh
// which attack lands the biggest (or killing) blow.
// Everything a hit does, the extra dice too (a vampire's bite is mostly the draining)
function avgHit(a) { return (avgDiceExpr(a.dice) || 0) + (a.riderDamage || []).reduce(function(n, r) { return n + (r.vsType || r.onCrit ? 0 : avgDiceExpr(r.dice) || 0); }, 0); }
function avgDiceExpr(str) {
  var s = String(str || '').replace(/\s/g, ''); if (!/\dd\d|^d\d/i.test(s)) return 0;
  return (s.match(/[+-]?[^+-]+/g) || []).reduce(function(n, p) { var m = p.match(/^([+-]?)(\d*)d(\d+)$/i), v = m ? (parseInt(m[2]) || 1) * (parseInt(m[3]) + 1) / 2 * (m[1] === '-' ? -1 : 1) : parseInt(p) || 0; return n + v; }, 0);
}

function rollD20WithAdvState(advState) {
  var a = Math.floor(Math.random() * 20) + 1;
  if (advState === 0) return a;
  var b = Math.floor(Math.random() * 20) + 1;
  return advState > 0 ? Math.max(a, b) : Math.min(a, b);
}

// ─── Defenses: resistance / immunity / vulnerability ─────────
// Returns {taken, notes[]} applying 5e order: immune → resist → vulnerable.
function applyDamageWithDefenses(target, amount, dmgType, caster, swing) { // caster: the hero whose spell it is. swing: { by, a } when a weapon did it (hide.js)
  dmgType = low(dmgType || '');
  var drunk = drinksIn(target, amount, dmgType), thin = mistSoaks(target, dmgType, swing); if (drunk) return drunk; if (thin) return { taken: 0, notes: [thin] };
  if (amount > 0) { hurtWith(target, dmgType); splitMark(target, dmgType); }
  var notes = [];
  var taken = amount;
  var conds = target.conditions || [];
  var resistAll = conds.some(function(c) { return (CONDITION_EFFECTS[c] || {}).resistAll; });
  var buffResist = buffMods(target).resist; // timed buffs (Fire Warded, Rage...)
  if (/^(slashing|piercing|bludgeoning)$/.test(dmgType || '') && taken > 0 && target.type === 'ally' && hasGift(heroOf(target), 'thick') && armorDex((wornArmor(heroOf(target)) || {}).name) === 0) { taken = Math.max(0, taken - 3); notes.push('3 less through heavy armor'); }
  if (dmgType && DAMAGE_TYPES.indexOf(dmgType) >= 0) {
    if ((target.immune || []).indexOf(dmgType) >= 0 || (target.buffs || []).some(function(b) { return ((b.effects || {}).immune || []).indexOf(dmgType) >= 0; })) {
      notes.push('immune to ' + dmgType);
      return { taken: 0, notes: notes };
    }
    var skin = swing && amount > 0 ? hideCuts(target, dmgType, swing.by, swing.a) : '';
    if (skin === 'none') return { taken: 0, notes: ['ordinary weapons do nothing to it'], hide: true };
    var physRes = ['slashing','piercing','bludgeoning'].indexOf(dmgType) >= 0 &&
      conds.some(function(c) { return (CONDITION_EFFECTS[c] || {}).resistPhysical; });
    if (piercesFor(caster, dmgType) && !resistAll && !physRes) { if ((target.resist || []).indexOf(dmgType) >= 0 || buffResist.indexOf(dmgType) >= 0) notes.push('it burns through the resistance'); }
    else if ((target.resist || []).indexOf(dmgType) >= 0 || buffResist.indexOf(dmgType) >= 0 || resistAll || physRes || pathResist(target, dmgType, swing)) {
      taken = Math.floor(taken / 2);
      notes.push('halved to ' + taken + ' (' + (resistAll ? 'petrified' : physRes ? 'raging' : pathResist(target, dmgType, swing) || 'resists ' + dmgType) + ')');
    } else if (skin) { taken = Math.floor(taken / 2); notes.push('halved to ' + taken + ', ordinary weapons barely hurt ' + (heroOf(target) ? target.name : 'it')); var skinned = true; }
    if ((target.vuln || []).indexOf(dmgType) >= 0) {
      taken = taken * 2;
      notes.push('doubled to ' + taken + ' (vulnerable to ' + dmgType + ')');
    }
  } else if (resistAll) {
    taken = Math.floor(taken / 2);
    notes.push('halved to ' + taken + ' (petrified)');
  }
  return { taken: taken, notes: notes, hide: skinned };
}

// Central HP-loss application: temp HP soaks first, then real HP, with 5e's
// downed-target (auto death-save failures) and massive-damage instant-death
// rules. `taken` is post-resistance damage. Returns {realTaken, absorbed, notes}.
// opts: { crit } two failures instead of one on a downed target;
//        { riderDamage } same-hit add-on (Smite) — skip the separate auto-fail.
function applyHpDamage(target, taken, opts) {
  opts = opts || {};
  var notes = [];
  taken = Math.max(0, Math.round(taken)); if (taken > 0 && target.type === 'ally' && !opts.riderDamage) target.hurtLast = opts.by && opts.by.name && !opts.by.hidden ? killerName(opts.by.name) : '';
  if (taken > 0 && (target.conditions || []).indexOf('Turned') >= 0) { target.conditions = target.conditions.filter(function(x) { return x !== 'Turned'; }); if (target.condMeta) delete target.condMeta.Turned; }
  if (taken > 0 && hasCond(target, 'Calmed')) { dropCond(target, 'Calmed'); notes.push(target.name + ' isn\'t calm any more'); }
  if (taken > 0 && (hasCond(target, 'Asleep') || hasCond(target, 'Entranced'))) { comeRound(target); if (target.hp > taken) notes.push(target.name + ' wakes up'); }
  if (taken > 0 && !opts.riderDamage && target.hp > taken) charmStirs(target, opts.by, notes);
  var dyingAlly = target.hp <= 0 && target.type === 'ally' && !target.isDead &&
                  (target.conditions || []).indexOf('Stable') < 0;

  taken -= pathSoak(target, taken, notes);
  // Temp HP soaks first (doesn't stack with real HP; separate pool)
  var absorbed = 0;
  if ((target.tempHp || 0) > 0 && taken > 0) {
    absorbed = Math.min(target.tempHp, taken);
    target.tempHp = Math.max(0, target.tempHp - absorbed);
    taken -= absorbed;
    notes.push(absorbed + ' soaked by temp HP' + (target.tempHp > 0 ? ' (' + target.tempHp + ' left)' : ' (gone)'));
  }

  // A druid's bear, a polymorphed ogre: the borrowed body takes it first
  var soaked = shapeSoak(target, taken, notes); taken -= soaked;
  if (soaked && !taken) return { realTaken: soaked, absorbed: absorbed, notes: notes };

  // Damage to a creature already at 0 HP → death-save failures / instant death
  if (dyingAlly && taken > 0 && !opts.riderDamage) {
    if (taken >= (target.maxHp || 1)) {
      target.isDead = true;
      notes.push('that much damage kills outright');
      return { realTaken: 0, absorbed: absorbed, notes: notes, instantDeath: true };
    }
    var fails = opts.crit ? 2 : 1;
    target.deathFail = (target.deathFail || 0) + fails;
    notes.push('hit while down: ' + (fails > 1 ? fails + ' failed death saves' : 'a failed death save'));
    if (target.deathFail >= 3) { target.isDead = true; notes.push(target.name + ' dies'); }
    return { realTaken: 0, absorbed: absorbed, notes: notes, autoFail: fails };
  }

  var prevHp = target.hp;
  if (prevHp > 0 && taken >= prevHp && target.type !== 'ally' && staysUp(target, taken, opts, notes)) { target.hp = 1; return { realTaken: soaked + prevHp - 1, absorbed: absorbed, notes: notes }; }
  var overkill = taken - prevHp; // damage that spills past 0
  if (taken > 0 && overkill >= (target.maxHp || 1) && prevHp > 0) {
    target.hp = 0;
    if (target.type === 'ally') { target.isDead = true; notes.push('that much damage kills outright'); } else notes.push(target.name + ' goes down');
    return { realTaken: prevHp, absorbed: absorbed, notes: notes, instantDeath: true };
  }
  target.hp = Math.max(0, prevHp - taken);
  if (prevHp > 0 && target.hp === 0 && usesLeft(heroOf(target), 'endure')) { target.hp = 1; spendUse(heroOf(target), 'endure'); notes.push(target.name + ' refuses to go down'); }
  if (prevHp > 0 && target.hp === 0 && !opts.sure) pathStands(target, notes);
  if (prevHp > 0 && target.hp === 0 && !opts.sure) gritsTeeth(target, notes);
  if (prevHp > 0 && target.hp === 0) cheatsDeath(target, notes);
  if (prevHp > 0 && target.hp === 0) notes.push(target.name + ' goes down');
  shareWound(target, taken);
  return { realTaken: soaked + prevHp - target.hp, absorbed: absorbed, notes: notes };
}

// Every extra set of dice this hit brings: a flaming blade, Hex, a mace that burns the undead.
// Dice are already doubled on a crit. Players roll these by hand, so the phone gets the same list.
function ridersFor(attacker, target, a, crit) {
  var all = (a.riderDamage || []).concat(buffOnHitDice(attacker, target, a), alwaysRiders(attacker, target, a)), kind = low(target.creatureType || ''), vs = a.vsType && kind && (a.vsType[kind] || a.vsType[kind + 's'] || a.vsType.all);
  if (vs) all.push({ dice: vs, type: a.damageType || 'slashing', label: 'against ' + kind + 's' });
  return all.filter(function(r) { return r && r.dice && (crit || !r.onCrit); }).map(function(r) { return { dice: r.onCrit ? r.dice : doubled(r.dice, crit), type: r.type || '', label: r.label || '' }; });
}
// What the player typed for each of them, never more than the dice allow
function rolledRiders(riders, typed) {
  return (riders || []).map(function(r, i) { var n = parseInt((typed || [])[i], 10); return isNaN(n) ? r : Object.assign({}, r, { rolled: Math.max(0, Math.min(diceMax(r.dice), n)) }); });
}
// Apply a list of extra dice ({dice, type, label?, rolled?}) to a target
// that was just hit. Each entry is typed and passes through the target's defenses
// independently, then applied as riderDamage (won't itself trigger downed auto-fails).
function applyRiderDamage(target, riders, result, swing) {
  if (!riders || !riders.length || typeof rollDiceExpr !== 'function') return;
  riders.forEach(function(rd) {
    if (!rd || !rd.dice) return;
    var rt = rd.rolled !== undefined ? rd.rolled : rollDiceExpr(rd.dice).total;
    var rtype = rd.type || '';
    var rdef = applyDamageWithDefenses(target, rt, rtype, null, swing);
    var rdd = applyHpDamage(target, rdef.taken, { riderDamage: true, crit: result.crit });
    if (typeof checkConcentration === 'function' && rdef.taken > 0) checkConcentration(target, rdef.taken);
    result.riderTotal = (result.riderTotal || 0) + rdef.taken; result.byType = result.byType || {}; result.byType[low(rtype)] = (result.byType[low(rtype)] || 0) + rdef.taken;
    (result.sum || result.notes).push((result.sum ? '' : '+') + rdef.taken + (rtype ? ' ' + rtype : '') + (rd.label ? ' (' + rd.label + ')' : ''));
    if (rdef.notes && rdef.notes.length) result.notes = result.notes.concat(rdef.notes);
    if (rdd.notes && rdd.notes.length) result.notes = result.notes.concat(rdd.notes);
  });
}

// Temp HP grant — doesn't stack, you keep the higher pool (5e RAW).
function grantTempHp(target, amount) {
  amount = Math.max(0, parseInt(amount) || 0);
  if (!target) return;
  if (amount > (target.tempHp || 0)) target.tempHp = amount;
}

// ─── Condition queries ───────────────────────────────────────
function combatantCanAct(c) {
  var conds = c.conditions || [];
  for (var i = 0; i < conds.length; i++) {
    var eff = CONDITION_EFFECTS[conds[i]];
    if (eff && eff.cantAct) return { ok: false, reason: conds[i] };
  }
  if (c.hp <= 0) return { ok: false, reason: 'at 0 HP' };
  if (muddled(c)) return { ok: false, reason: 'Confused' };
  return { ok: true };
}

// Exhaustion 0–6 (5e RAW ladder). Read from the combatant.
function exhaustionLevel(c) { return Math.max(0, Math.min(6, (c && c.exhaustion) || 0)); }
var EXHAUSTION_TEXT = [
  '', 'Disadvantage on ability checks', 'Speed halved',
  'Disadvantage on attacks & saves', 'HP maximum halved', 'Speed reduced to 0', 'Death'
];
// Effective HP max (level 4+ halves it)
function effectiveMaxHp(c) {
  var m = c.maxHp || 1;
  return exhaustionLevel(c) >= 4 ? Math.floor(m / 2) : m;
}

function combatantSpeedFt(c, baseFt) {
  var speed = shapeFeet(c) || baseFt || 30;
  // Boots of Speed, winged boots, etc. add to base before conditions scale it.
  var spc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === c.name; });
  if (spc && typeof equipmentMods === 'function') speed += equipmentMods(spc).speed || 0;
  speed += buffMods(c).speed || 0; // Haste/Fly/Boots buffs
  if (spc && !groundedNow(c)) speed = Math.max(speed, flyFeet(c)); if (fx(c, 'drift')) speed = fx(c, 'drift').effects.drift; // a cloud of mist, whatever it wore
  if (spc && !shapeOf(c)) speed += pathFeet(c, spc); if (muddled(c) || fx(c, 'rooted')) return 0; var conds = c.conditions || [];
  for (var i = 0; i < conds.length; i++) {
    var eff = CONDITION_EFFECTS[conds[i]];
    if (!eff) continue;
    if (eff.speedZero) return 0;
    if (eff.speedFactor) speed = speed * eff.speedFactor;
    if (eff.halfSpeed) speed = Math.floor(speed / 2);
  }
  // Exhaustion: L2 half speed, L5 speed 0
  var ex = exhaustionLevel(c);
  if (ex >= 5) return 0;
  if (ex >= 2) speed = Math.floor(speed / 2);
  return speed;
}

// Net advantage state for an attack: +1 adv, -1 dis, 0 normal (adv+dis cancel per RAW)
// A dagger is a melee weapon you CAN throw: next to the target, it's a melee attack.
function isMeleeAttack(attacker, target, action) {
  var reach = swingReach(action), ap = (mapState.tokens || {})[attacker.id], tp = (mapState.tokens || {})[target.id];
  return reach > 0 && ((parseInt(action.range) || 5) <= 5 && !action.thrown || !ap || !tp || gapFt(ap, tp) <= reach);
}
function computeAttackContext(attacker, target, action) {
  var isMelee = isMeleeAttack(attacker, target, action), pA = (mapState.tokens || {})[attacker.id], pT = (mapState.tokens || {})[target.id];
  var close = (parseInt(action.range) || 5) <= 5 && !action.thrown || (pA && pT ? gapFt(pA, pT) <= 5 : isMelee); // right next to them, which is what matters against someone on the ground
  var adv = false, dis = false, autoCrit = false;
  var notes = [];
  // Firing a bow with a sword in your face: disadvantage
  if (!isMelee && typeof mapState !== 'undefined' && mapState.tokens) {
    var aPos = mapState.tokens[attacker.id];
    if (aPos) {
      var crowded = combatants.some(function(en) {
        if (en.id === attacker.id || en.hp <= 0 || en.type === attacker.type || en.type === 'neutral') return false;
        var ep = mapState.tokens[en.id];
        return ep && gapFt(aPos, ep) <= 5;
      });
      if (crowded && !hasGift(heroOf(attacker), 'closeShot')) { dis = true; notes.push('someone is too close to shoot well (disadvantage)'); }
    }
  }
  if (hasGift(heroOf(attacker), 'grip') && gripOn(target) && String(gripOn(target).by) === String(attacker.id)) { adv = true; notes.push('you have hold of them (advantage)'); }
  if (!isMelee && farReach(action) && pA && pT && gapFt(pA, pT) > (parseInt(action.thrown || action.range, 10) || 5) && !hasGift(heroOf(attacker), 'clear')) { dis = true; notes.push('a long shot (disadvantage)'); }
  (attacker.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn]; if (!eff || cn === 'Invisible' && fx(target, 'sees')) return;
    if (eff.selfDis && !(cn === 'Frightened' && !seesFear(attacker))) { dis = true; notes.push('you are ' + cn.toLowerCase() + ' (disadvantage)'); }
    if (eff.selfAdv) { adv = true; notes.push('you are ' + cn.toLowerCase() + ' (advantage)'); }
  });
  var eyes = eyesShut(attacker, target); if (eyes > 0) { adv = true; notes.push('target is looking away (advantage)'); } else if (eyes < 0) { dis = true; notes.push('you are looking away (disadvantage)'); }
  var hunt = hunts(attacker, target, isMelee); if (hunt) { adv = true; notes.push(hunt + ' (advantage)'); }
  if (sunHurts(attacker)) { dis = true; notes.push('the sun is in its eyes (disadvantage)'); }
  if (buffMods(attacker).advAttack) { adv = true; notes.push('buffed (advantage)'); }
  magicEdges(attacker, target).concat(pathEdges(attacker, target, isMelee, action)).forEach(function(m) { if (m.n > 0) adv = true; else dis = true; notes.push(m.why + (m.n > 0 ? ' (advantage)' : ' (disadvantage)')); });
  if (exhaustionLevel(attacker) >= 3) { dis = true; notes.push('exhaustion ' + exhaustionLevel(attacker) + ' (disadvantage)'); }
  (target.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn]; if (!eff || cn === 'Invisible' && fx(attacker, 'sees')) return;
    if (eff.attackersAdv) { adv = true; notes.push('target is ' + cn.toLowerCase() + ' (advantage)'); }
    if (eff.attackersDis) { dis = true; notes.push('target is ' + cn.toLowerCase() + ' (disadvantage)'); }
    if (eff.meleeAttackersAdv && close) { adv = true; notes.push('target is ' + cn.toLowerCase() + ', up close (advantage)'); }
    if (eff.rangedAttackersDis && !close) { dis = true; notes.push('target is ' + cn.toLowerCase() + ', from a distance (disadvantage)'); }
    if (eff.autoCritMelee && close) { autoCrit = true; notes.push('target is ' + low(cn) + ', so a hit up close is a crit'); }
  });
  if (cutsDeep(attacker, target)) { autoCrit = true; notes.push('target is surprised, so a hit is a crit'); }
  if (action.opportunity && target.type === 'ally' && (heroOf(target) || {}).guard === 'escape' && knows(heroOf(target), 'Defensive Tactics')) { dis = true; notes.push('Escape the Horde (disadvantage)'); }
  if (adv && slippery(target)) { adv = false; notes.push(target.name + ' is too slippery for advantage'); }
  var net = (adv && dis) ? 0 : adv ? 1 : dis ? -1 : 0;
  if (adv && dis) notes.push('advantage and disadvantage cancel out');
  var cover = isMelee ? null : coverOf(attacker, target, action); if (cover) notes.push(cover.why + ' (+' + cover.n + ' AC)');
  return { cover: cover, net: net, autoCrit: autoCrit, isMelee: isMelee, notes: notes };
}

// Ability mod for saves: PCs use their sheet + save proficiency; monsters estimate +1
// Something solid between a blast and them helps a Dexterity save: +2 or +5. `from` is where it comes from. Other creatures don't count here
function blastCover(t, ability, from) {
  var at = (mapState.tokens || {})[t.id]; if (!coverRule || low(ability) !== 'dex' || !from || !at) return null;
  var on = t.conditions || [], cov = coverFrom(mapState, from, at, null, t, []), n = cov ? cov.n - (on.indexOf('3/4 Cover') >= 0 ? 5 : on.indexOf('Half Cover') >= 0 ? 2 : 0) : 0; return n > 0 ? { n: n, why: cov.why } : null;
}
function saveSub(t, ability, from) { var c = blastCover(t, ability, from); return signed(saveBonusFor(t, low(ability), from)) + (c ? ', ' + c.why : ''); }
function saveBonusFor(combatant, ability, from) {
  if (ability === 'luck') return 0; // a bare d20 (Blink)
  var pc = combatant.type === 'enemy' ? null : party.find(function(p) { return p.name === combatant.name; });
  var bonus = pc ? 1 : monsterSave(combatant, low(ability));
  if (pc && pc[ability]) {
    var score = typeof effectiveAbility === 'function' ? effectiveAbility(pc, ability) : pc[ability];
    bonus = Math.floor((score - 10) / 2);
    var profs = saveProfs(pc);
    if (profs.indexOf(ability) >= 0) {
      bonus += typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
    }
  }
  if (pc && typeof equipmentMods === 'function') bonus += equipmentMods(pc).save || 0; // Cloak/Ring of Protection etc.
  bonus += auraSave(combatant) + (blastCover(combatant, ability, from) || { n: 0 }).n;
  bonus += buffMods(combatant).save || 0; // Bless/Bane and other timed buffs
  (combatant.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn];
    if (!eff) return;
    if (ability === 'dex' && eff.dexSaveMod) bonus += eff.dexSaveMod;
    if (eff.saveMod) bonus += eff.saveMod;
  });
  return bonus;
}

// Advantage state for a saving throw: -1 disadvantage (exhaustion 3+), else 0.
// Fed into the DM roll modal's `adv` so the table rolls twice, keeps the lower.
function saveAdvFor(combatant, magic, ability, o) { return edgeOn(combatant, 'save:' + low(ability || ''), Object.assign({ magic: magic }, o)).n; }

// ─── Saving throws — routed to the player who has to make them ───
// A player-controlled ally gets the prompt on THEIR phone (they roll their
// own d20); monsters roll at the DM's table via the roll modal.
function resolveSaveOutcome(c, ability, dc, roll, meta) {
  meta = meta || {};
  var sb = saveBonusFor(c, ability, meta.from);
  var total = (parseInt(roll) || 10) + sb + (meta.rolled || 0);
  var passed = total >= dc;
  if (!passed && typeof maybeLegendaryResist === 'function' && maybeLegendaryResist(c, ability)) passed = true;
  var kind = meta.kind || 'apply'; magicHurts = !!meta.magic; pathOneRoll(c, true);
  if (kind === 'blink') blinkAway(c, passed);
  else if (kind === 'grit') gritSettled(c, passed, total, dc);
  else if (kind === 'focus') { holdSpell(c, meta.tag, passed, total, dc); }
  else if (kind === 'shake') {
    // Re-save to throw off an ongoing condition (success removes it)
    if (passed) {
      c.conditions = (c.conditions || []).filter(function(x) { return x !== meta.condition; });
      if (c.condMeta) delete c.condMeta[meta.condition];
      logCombat(c.name + ' shook it off: no longer ' + low(meta.condition), 'heal', total + ' against DC ' + dc);
      showToast(c.name + ' is no longer ' + low(meta.condition), 'success');
    } else {
      if (meta.condition === 'Restrained' && c.condMeta && c.condMeta.Restrained && c.condMeta.Restrained.stone) turnToStone(c);
      else logCombat(c.name + ' is still ' + low(meta.condition), 'info', total + ' against DC ' + dc);
    }
  } else if (meta.half) {
    // Damage with a save: full on a failure, half (or none) on a success
    // Evasion: nothing on a good Dexterity save, half on a bad one
    var slip = meta.half.onSave !== 'none' && slipsAway(c, ability), share = function(n) { return slip ? (passed ? 0 : Math.floor(n / 2)) : passed ? (meta.half.onSave === 'none' ? 0 : meta.half.onSave === 'down' ? n : Math.floor(n / 2)) : n; };
    var down = meta.half.onSave === 'down' && !passed; // a banshee's wail: all of it on a good save, and a bad one drops you
    var dmg = share(meta.half.amount);
    var hd = down ? { taken: Math.max(0, c.hp) + (parseInt(c.tempHp, 10) || 0), notes: [] } : applyDamageWithDefenses(c, dmg, meta.half.type);
    (meta.half.more || []).forEach(function(x) { // a second kind of damage in the same blast
      var d2 = applyDamageWithDefenses(c, share(x.amount), x.type);
      hd.taken += d2.taken; hd.notes = hd.notes.concat(d2.notes);
    });
    var hpWas = { hp: c.hp, temp: c.tempHp || 0 }, hdd = applyHpDamage(c, hd.taken, { by: byId(meta.by) || combatants.find(function(x) { return x.name === meta.half.caster; }) }); if (slip) hdd.notes.push(slip);
    if (hdd.notes.length || c.hp <= 0) feedsOnDeath(byId(meta.by) || combatants.find(function(x) { return x.name === meta.half.caster; }), c, String(meta.source || ''), 0);
    learnDefense(c, meta.half.type, hd.notes); soakAsk(c, meta.half.type, hd.taken, hpWas, byId(meta.by) || combatants.find(function(x) { return x.name === meta.half.caster; }));
    if (hd.taken > 0) checkConcentration(c, hd.taken); if (meta.faint && hd.taken > 0) paralysed(c);
    logCombat((meta.source || 'It') + saidHit(c.name, hd.taken, (meta.half.more || []).length ? '' : meta.half.type) + (passed ? ', after a good save' : '') + also(hdd.notes), passed ? 'info' : 'damage', total + ' against DC ' + dc);
    showToast(c.name + (passed ? ' saved' : ' failed') + (hd.taken > 0 ? ' and took ' + hd.taken : ''), passed ? 'info' : 'warn');
    window.lastActionResult = { id: uniqueId(), kind: 'spell', after: !!meta.half.after, caster: meta.half.caster || meta.source, spellName: meta.source, slotLevel: 0, damageType: meta.half.type,
      targets: [{ name: c.name, type: c.type, save: { ability: ability.toUpperCase(), dc: dc, total: total, saved: passed }, taken: hd.taken, defNotes: hd.notes.concat(hdd.notes) }], notes: [], ts: new Date().toISOString() };
    if (!passed && meta.condition && c.hp > 0 && sufferCondition(c, meta.condition, { ability: ability, dc: dc, duration: meta.duration, link: meta.link, spell: meta.source, by: meta.by })) logCombat(c.name + ' is ' + low(meta.condition), 'damage');
  } else {
    // Save-or-suffer (apply the condition on a failure)
    if (passed) {
      logCombat(c.name + ' made the save' + (meta.condition ? ' and isn\'t ' + low(meta.condition) : ''), 'info', total + ' against DC ' + dc);
      showToast(c.name + ' made the save', 'info');
    } else if (meta.condition) {
      if (sufferCondition(c, meta.condition, { ability: ability, dc: dc, duration: meta.duration, link: meta.link, spell: meta.source, by: meta.by })) {
        logCombat(c.name + ' failed the save and is ' + low(meta.condition) + (meta.duration > 1 ? ' for ' + meta.duration + ' rounds' : ''), 'damage', total + ' against DC ' + dc);
        showToast(c.name + ' is ' + low(meta.condition), 'danger');
      } else showToast(c.name + ' can\'t be ' + low(meta.condition), 'info');
    } else {
      logCombat(c.name + ' failed the save', 'damage', total + ' against DC ' + dc);
      if (low(meta.source) === 'polymorph') askPolymorph(c, meta.link);
    }
  }
  if (!passed && meta.magic && meta.by) { var lft = spellLeaves(c, meta.source, { caster: byId(meta.by), choice: meta.choice, dc: dc, link: meta.link, taken: meta.half ? hd.taken : 0 }); if (lft) logCombat(c.name + ' is ' + lft, 'info'); }
  if (!passed && !meta.magic && meta.by && meta.condition) worseStill(c, byId(meta.by), meta.source, total, dc);
  if (meta.leave) leaveAfter(c, meta.leave, passed, total, dc, hd ? hd.taken : 0);
  if (!passed && meta.push) { var by = combatants.find(function(x) { return x.id === meta.push.by; }); if (by) { blastBack(by, c, meta.push.ft); renderMap(); syncMapState(); } }
  if (meta.tag && typeof stageSaveOutcome === 'function') stageSaveOutcome(meta.tag, c, passed);
  magicHurts = false; renderCombatants();
  if (window.cloudSave) window.cloudSave();
  return passed;
}

// ─── Ability & skill checks — routed to whoever makes them ───────
// Mirrors the saving-throw flow: a player ally rolls on their phone; a monster
// rolls at the DM's table. Bonus = ability mod (with item stat bonuses) + proficiency
// × skill rank (0/1/2 for none/proficient/expertise) + any item skill bonus.
var SKILL_ABILITY = {
  acrobatics:'dex', animal_handling:'wis', arcana:'int', athletics:'str', deception:'cha',
  history:'int', insight:'wis', intimidation:'cha', investigation:'int', medicine:'wis',
  nature:'int', perception:'wis', performance:'cha', persuasion:'cha', religion:'int',
  sleight_of_hand:'dex', stealth:'dex', survival:'wis'
};
function checkLabel(key) {
  if (SKILL_ABILITY[key]) return key.replace(/_/g, ' ').replace(/\b\w/g, function(c){ return c.toUpperCase(); });
  return String(key).toUpperCase() + ' check';
}
function checkBonusFor(combatant, checkKey) {
  var isSkill = SKILL_ABILITY.hasOwnProperty(checkKey);
  var ability = isSkill ? SKILL_ABILITY[checkKey] : checkKey;
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === combatant.name; });
  if (!pc) {
    return monsterCheck(combatant, checkKey);
  }
  var score = typeof effectiveAbility === 'function' ? effectiveAbility(pc, ability) : (pc[ability] || 10);
  var bonus = Math.floor((score - 10) / 2), rank = isSkill ? skillRank(pc, checkKey) : 0;
  if (!rank) bonus += halfProf(pc, ability);
  (combatant.buffs || []).forEach(function(b) { var e = b.effects || {}; bonus += ((e.skill || {})[checkKey] || 0) + (e.check || 0); }); // Pass Without Trace, back from the dead
  if (isSkill) {
    bonus += (typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2) * rank;
    var mods = typeof equipmentMods === 'function' ? equipmentMods(pc) : { skills: {} };
    bonus += (mods.skills && (mods.skills[checkKey] || 0)) + (mods.skills && mods.skills.all || 0);
    if (pc.shape) bonus = Math.max(bonus, (shapeStats(pc.shape).skills || {})[checkKey] || -9); // a wolf's nose
  }
  return bonus;
}
function resolveCheckOutcome(c, checkKey, dc, roll, meta) {
  meta = meta || {};
  var b = checkBonusFor(c, checkKey);
  var total = reliable(heroOf(c), checkKey, parseInt(roll) || 10) + b + (meta.rolled || 0);
  var passed = total >= dc;
  var label = meta.label || checkLabel(checkKey);
  if (meta.contest) { contestAnswered(meta.contest, passed, total); return passed; }
  if (c.type === 'ally' && /^(perception|investigation)$/.test(checkKey)) searchRound(c, total);
  if (passed) {
    logCombat(c.name + ' passed ' + label, 'heal', total + ' against DC ' + dc);
    showToast(c.name + ' passed ' + label + ' with ' + total, 'success');
  } else {
    logCombat(c.name + ' failed ' + label, 'info', total + ' against DC ' + dc);
    showToast(c.name + ' failed ' + label + ' with ' + total, 'warn');
  }
  if (window.cloudSave) window.cloudSave();
  return passed;
}
function promptCheck(target, checkKey, dc, meta) {
  meta = meta || {};
  if (!target) return;
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === target.name; });
  var b = checkBonusFor(target, checkKey), edge = edgeOn(target, checkKey);
  var label = meta.label || checkLabel(checkKey);
  if (pc && target.type === 'ally') {
    window.pendingCheck = {
      id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()),
      combatantId: target.id, pcName: target.name, check: checkKey, label: label,
      dc: dc, bonus: b, adv: edge.n, why: edge.why, source: meta.source || '', open: meta.open || '', contest: meta.contest || null
    };
    logCombat(target.name + ' was asked for ' + label, 'info', dc ? 'DC ' + dc : '');
    showCheckWaitBar();
    if (window.cloudSaveNow) window.cloudSaveNow(); else if (window.cloudSave) window.cloudSave();
  } else {
    requestRolls(label, [{ id: 'r', label: target.name, sub: 'DC ' + dc + ', ' + signed(b), adv: edge.n }],
      function(results) { resolveCheckOutcome(target, checkKey, dc, results.r, meta); });
  }
}
function showCheckWaitBar() {
  var old = document.getElementById('check-wait-bar'); if (old) old.remove();
  var p = window.pendingCheck; if (!p) return;
  var bar = document.createElement('div');
  bar.id = 'check-wait-bar'; bar.className = 'wait-bar';
  bar.innerHTML = '<div class="wait-row"><span>Waiting for <strong>' + esc(p.pcName) + '</strong>: ' + esc(p.label) + (p.dc ? ', DC ' + p.dc : '') + phoneNote(p.pcName) + '</span>' +
    '<button class="btn btn-gold btn-sm" onclick="dmRollPendingCheck()">Roll for them</button>' +
    '<button class="btn btn-ghost btn-sm" aria-label="Cancel this check" onclick="window.pendingCheck=null;showCheckWaitBar();cloudSaveNow&&cloudSaveNow()">Cancel</button></div>';
  document.body.appendChild(bar);
}
function dmRollPendingCheck() {
  var p = window.pendingCheck; if (!p) return;
  var c = combatants.find(function(x) { return x.id === p.combatantId; });
  requestRolls(p.label, [{ id: 'r', label: p.pcName, sub: (p.dc ? 'DC ' + p.dc + ', ' : '') + signed(p.bonus), adv: p.adv || 0 }], function(res) {
    if (window.pendingCheck !== p) return;
    window.pendingCheck = null; showCheckWaitBar();
    if (c) resolveCheckOutcome(c, p.check, p.dc, res.r, { label: p.label, source: p.source, contest: p.contest });
  });
}
function processPlayerSkillCheck(req) {
  var pending = window.pendingCheck;
  if (!pending || String(pending.id) !== String(req.checkId)) return;
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  window.pendingCheck = null; showCheckWaitBar();
  if (c) pathOneRoll(c, false);
  if (c) resolveCheckOutcome(c, pending.check, pending.dc, req.roll, { label: pending.label, source: pending.source, contest: pending.contest, rolled: addTableDice(c, 'check', req.extra) });
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// A player tapped a skill, score or save on their own phone and typed in their d20.
// If the DM had just asked for that very roll, this answers it.
function processPlayerRoll(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; }), key = String(req.key || ''), save = key.indexOf('save:') === 0 ? key.slice(5) : '';
  if (!pc || !(save ? ABILITY[save] : ABILITY[key] || SKILL_ABILITY[key]) || !req.roll) return;
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; });
  var asked = window.pendingCheck, owed = save && c && (window.saveQueue || []).find(function(q) { return q.combatantId === c.id && q.ability === save; });
  if (c && asked && asked.combatantId === c.id && asked.check === key) { processPlayerSkillCheck({ checkId: asked.id, combatantId: c.id, roll: req.roll, extra: req.extra }); return; }
  if (owed) { processPlayerSaveRoll({ saveId: owed.id, combatantId: c.id, roll: req.roll, extra: req.extra }); return; }
  if (window.rollCall && window.rollCall.key === key && callGot(pc.id, req.roll, req.extra)) return;
  if (!save) req.roll = reliable(pc, key, req.roll);
  var who = c || { name: pc.name, conditions: [] }, b = (save ? saveBonusFor(who, save) : checkBonusFor(who, key)) + addTableDice(c, save ? 'save' : 'check', req.extra), name = save ? ABILITY[save] + ' save' : SKILL_ABILITY[key] ? checkLabel(key) : ABILITY[key];
  logCombat(pc.name + ' rolled ' + name, 'info', (req.roll + b) + ', ' + (/^(8|11|18)$/.test(req.roll) ? 'an ' : 'a ') + req.roll + ' on the die');
  showToast(pc.name + ' rolled ' + (req.roll + b) + ' on ' + name, 'info', 9000); if (/^(perception|investigation)$/.test(key)) searchRound(c, req.roll + b);
  if (window.cloudSave) window.cloudSave();
}

// DM: ask a creature for an ability/skill check. Player allies roll on their phone;
// monsters roll in the DM modal. Opens a small picker for the skill + DC.
function dmRequestCheck(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var abil = Object.keys(ABILITY), opt = function(v, t) { return '<option value="' + v + '">' + t + '</option>'; };
  popup('dm-check-modal', 380, 2700, '<h3>Ask ' + esc(c.name) + ' for a roll</h3><div class="fold-row">' +
    '<div class="field-group" style="flex:3;"><label for="dmck-skill">Which roll</label><select id="dmck-skill"><optgroup label="Skills">' + Object.keys(SKILL_ABILITY).map(function(k) { return opt(k, checkLabel(k)); }).join('') +
    '</optgroup><optgroup label="Saving throws">' + abil.map(function(k) { return opt('save:' + k, ABILITY[k] + ' save'); }).join('') + '</optgroup><optgroup label="Plain ability">' + abil.map(function(k) { return opt(k, ABILITY[k]); }).join('') + '</optgroup></select></div>' +
    '<div class="field-group" style="flex:0 0 80px;"><label for="dmck-dc">DC</label><input id="dmck-dc" type="number" value="15" onkeydown="if(event.key===\'Enter\')dmFireCheck(' + combatantId + ')"></div></div>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="dmFireCheck(' + combatantId + ')">' + (c.type === 'ally' && party.some(function(p) { return p.name === c.name; }) ? 'Send it to their phone' : 'Roll it') + '</button><button class="btn btn-ghost" onclick="shut(\'dm-check-modal\')">Cancel</button></div>');
  document.getElementById('dmck-skill').value = 'perception';
}
function dmFireCheck(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var key = (document.getElementById('dmck-skill') || {}).value;
  var dc = parseInt((document.getElementById('dmck-dc') || {}).value) || 10;
  var m = document.getElementById('dm-check-modal'); if (m) m.remove();
  if (key.indexOf('save:') === 0) promptSave(c, key.slice(5), dc, { source: 'DM call' });
  else promptCheck(c, key, dc, {});
}

// What the phones are being asked right now is not part of the campaign. It is kept in this browser tab,
// so refreshing the DM's page in the middle of a save or a hit doesn't lose it.
var ASKING = ['saveQueue', 'pendingCheck', 'pendingDamage', 'pendingReaction', 'pendingSmite', 'restAsk', 'rollCall', 'whispers'];
function keepAsking() {
  try {
    var k = { at: Date.now() }; ASKING.forEach(function(n) { if (window[n]) k[n] = window[n]; });
    if (leaving) k.leaving = leaving; if (counterAsk) k.spell = { c: counterAsk.casterId, name: counterAsk.spell };
    sessionStorage.setItem('dm_asking', JSON.stringify(k));
  } catch (e) {}
}
function resumeAsking() {
  var k = null; try { k = JSON.parse(sessionStorage.getItem('dm_asking')); } catch (e) {}
  if (!k || Date.now() - k.at > 7200000) return;
  var here = function(id) { return id === undefined || combatants.some(function(c) { return c.id === id; }); };
  var fits = function(q) { return q && here(q.combatantId) && here(q.targetId) && here(q.attackerId); };
  ASKING.forEach(function(n) { window[n] = n === 'saveQueue' ? (k[n] || []).filter(fits) : fits(k[n]) ? k[n] : null; });
  window.pendingSave = window.saveQueue[0] || null;
  renderSaveWaitBar(); showCheckWaitBar(); showReactBar(); drawCall(); drawWhispers();
  var d = window.pendingDamage, by = d && combatants.find(function(c) { return c.id === d.combatantId; }), at = d && combatants.find(function(c) { return c.id === d.targetId; });
  if (d) showDamageWaitBar(by, at, d.crit);
  // Somebody leaving, or a readied attack: the same window again
  var L = k.leaving; if (L && !leaving && combatActive) {
    L.heroes = L.heroes.filter(function(h) { return byId(h.id); }); var who = L.heroes[0] && byId(L.heroes[0].id), m = L.moverId && byId(L.moverId);
    if (who && L.ready && who.readied) { leaving = L; readyWindow(who); }
    else if (who && m) { leaving = L; leaveWindow(m, (L.all || []).map(byId).filter(Boolean), L.heroes.map(function(h) { return byId(h.id); })); }
  }
  // A spell that was waiting for Counterspell never happened: nothing was spent, so it is simply cast again
  var S = k.spell, sc = S && byId(S.c); if (sc && !counterAsk) { delete k.spell; try { sessionStorage.setItem('dm_asking', JSON.stringify(k)); } catch (e) {} if (heroOf(sc)) rejectPlayer(sc, 'The DM\'s page was reloaded in the middle of ' + S.name + '. Nothing is spent, so cast it again', 'Cast it again'); else showToast(sc.name + ' was casting ' + S.name + ' when the page reloaded. Cast it again.', 'info', 8000); }
}
// Somebody left the table: nobody is waiting for a roll by them or against them any more
function forgetAsking(gone) {
  var names = function(q) { return q && gone.some(function(c) { return c.id === q.combatantId || c.id === q.targetId || c.id === q.attackerId; }); };
  ASKING.forEach(function(n) { if (n === 'saveQueue') window.saveQueue = (window.saveQueue || []).filter(function(q) { return !names(q); }); else if (names(window[n])) window[n] = null; });
  window.pendingSave = window.saveQueue[0] || null;
  if (!window.pendingDamage) { var bar = document.getElementById('damage-wait-bar'); if (bar) bar.remove(); }
  renderSaveWaitBar(); showCheckWaitBar(); showReactBar();
  if (leaving && gone.some(function(c) { return c.id === leaving.moverId; })) { leaving = null; shut('oa-modal'); }
  gone.forEach(function(c) { if (leaving) leaveSettled(c.id); });
  if (counterAsk && gone.some(function(c) { return c.id === counterAsk.casterId || counterAsk.heroes.some(function(h) { return h.id === c.id; }) || counterAsk.foes.indexOf(c.id) >= 0; })) { counterAsk = null; shut('counter-modal'); }
}
window.addEventListener('pagehide', keepAsking);
function promptSave(target, ability, dc, meta) {
  meta = meta || {};
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === target.name; });
  var sb = saveBonusFor(target, ability, meta.from), behind = blastCover(target, ability, meta.from);
  var edge = edgeOn(target, 'save:' + low(ability), { magic: meta.magic, by: meta.by, condition: meta.condition, kind: meta.kind, type: meta.half && meta.half.type }), adv = edge.n;
  var lost = lostSave(target, ability, dc); if (lost && !resistLeft(target.id)) { logCombat(target.name + ' can\'t move, so the save fails', 'info'); resolveSaveOutcome(target, ability, dc, lost, meta); return; }
  if (pc && target.type === 'ally') {
    // A queue: two heroes can be saving at once and neither prompt is lost
    window.saveQueue = (window.saveQueue || []).filter(function(q) { return !(q.combatantId === target.id && q.source === (meta.source || '')); });
    window.saveQueue.push({
      id: uniqueId(), combatantId: target.id, pcName: target.name, ability: ability, dc: dc,
      bonus: sb, adv: adv, why: edge.why, kind: meta.kind || 'apply', condition: meta.condition || '',
      duration: meta.duration || 0, half: meta.half || null, link: meta.link || null, push: meta.push || null, tag: meta.tag || '', leave: meta.leave || null, magic: !!meta.magic, faint: !!meta.faint, by: meta.by || null, choice: meta.choice || '', away: !!meta.away,
      source: meta.source || '', prompt: meta.prompt || '', from: meta.from || null, behind: behind ? behind.why : ''
    });
    if (meta.kind !== 'blink') logCombat(target.name + ' has to make ' + aRoll(ability) + ' save', 'info', 'DC ' + dc);
    saveQueueChanged();
  } else {
    requestRolls((meta.source ? meta.source + ': ' : '') + (ABILITY[ability] || ability) + ' save' + (meta.condition ? ' or ' + meta.condition : ''),
      [{ id: 'r', label: target.name, sub: 'DC ' + dc + ', ' + saveSub(target, ability, meta.from), adv: adv, fails: lost, save: { id: target.id, dc: dc, bonus: sb } }],
      function(results) { resolveSaveOutcome(target, ability, dc, results.r, meta); });
  }
}

function saveQueueChanged() {
  window.pendingSave = (window.saveQueue || [])[0] || null;
  renderSaveWaitBar();
  if (window.cloudSaveNow) window.cloudSaveNow(); else if (window.cloudSave) window.cloudSave();
}
// Floating DM bar: who still owes a save, with a "roll for them" on each
function renderSaveWaitBar() {
  var old = document.getElementById('save-wait-bar'); if (old) old.remove();
  var q = window.saveQueue || [];
  if (!q.length) return;
  var bar = document.createElement('div');
  bar.id = 'save-wait-bar'; bar.className = 'wait-bar';
  bar.innerHTML = '<div class="wait-title">Waiting for ' + (q.every(function(s) { return s.kind === 'blink'; }) ? 'a roll' : 'saves') + '</div>' + q.map(function(s) {
    return '<div class="wait-row"><span><strong>' + esc(s.pcName) + '</strong> ' + (s.kind === 'blink' ? 'Blink, gone on 11 or more' : esc(ABILITY[s.ability] || s.ability) + ', DC ' + s.dc + (s.source ? ', ' + esc(s.source) : '')) + phoneNote(s.pcName) + '</span>' +
      '<button class="btn btn-gold btn-sm" onclick="dmRollPendingSave(' + s.id + ')">Roll for them</button>' +
      '<button class="btn btn-ghost btn-sm" aria-label="Cancel this save" onclick="cancelSave(' + s.id + ')">Cancel</button></div>';
  }).join('');
  document.body.appendChild(bar);
}
function takeSave(match) {
  var i = (window.saveQueue || []).findIndex(match);
  return i < 0 ? null : window.saveQueue.splice(i, 1)[0];
}
function cancelSave(id) { takeSave(function(s) { return s.id === id; }); saveQueueChanged(); }
function finishSave(ps, c, roll) {
  if (c) resolveSaveOutcome(c, ps.ability, ps.dc, roll, ps);
  saveQueueChanged();
}

function dmRollPendingSave(id) {
  var ps = (window.saveQueue || []).find(function(s) { return id === undefined || s.id === id; }); if (!ps) return;
  var c = combatants.find(function(x) { return x.id === ps.combatantId; });
  if (!c) { cancelSave(ps.id); return; }
  requestRolls(c.name + ' saves', [{ id: 'r', label: c.name + ', ' + (ABILITY[low(ps.ability)] || ps.ability) + ' save', sub: 'DC ' + ps.dc + ', ' + signed(ps.bonus), adv: ps.adv }],
    function(results) {
      if (!takeSave(function(s) { return s.id === ps.id; })) return; // the player beat you to it
      finishSave(ps, c, results.r);
    });
}

// The player rolled their save on their phone
function processPlayerSaveRoll(req) {
  var ps = takeSave(function(s) { return s.combatantId === req.combatantId && (!req.saveId || String(s.id) === String(req.saveId)); });
  if (!ps) return;
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (req.away && ps.away && c) { lookAway(c, ps); saveQueueChanged(); return; }
  if (ps.again && c) { // Indomitable: they rolled once more, or let the first one stand
    if (req.keep) { finishSave(Object.assign({}, ps, { rolled: ps.again.rolled }), c, ps.again.roll); return; }
    if (ps.again.by === 'Fanatical Focus') c.focused = true; else spendUse(heroOf(c), 'indomitable'); logCombat(c.name + ' refused to give in and rolled again', 'info');
  }
  var now = Object.assign({}, ps, { rolled: addTableDice(c, 'save', req.extra) });
  if (c && askAgain(c, now, req.roll)) return;
  finishSave(now, c, req.roll);
}

// ─── Dice a player adds to their own d20 ─────────────────────
// Real dice at a real table: the phone asks for them next to the d20 and sends
// `extra: { Blessed: 3 }`. Left out, `flat` counts instead. `once`: gone when used.
var TABLE_DICE = {
  'Blessed':    { on: ['attack', 'save'], name: 'Bless', die: 4, flat: 2 },
  'Baned':      { on: ['attack', 'save'], name: 'Bane', die: 4, flat: -2, minus: true },
  'Bardic Die': { on: ['attack', 'save', 'check'], name: 'Your bard\'s die', die: 6, once: true },
  'Guided':     { on: ['check'], name: 'Guidance', die: 4, once: true },
  'Warded':     { on: ['save'], name: 'Resistance', die: 4, once: true }
};
function tableDice(c) { // what this hero can add right now, for their phone
  return (c.conditions || []).filter(function(k) { return TABLE_DICE[k]; }).map(function(k) { return Object.assign({ key: k }, TABLE_DICE[k], k === 'Bardic Die' && c.bardicDie ? { die: c.bardicDie } : {}); }).concat(ownDice(c));
}
// How far the rolled dice are from what is already counted, using up the ones that only work once
function addTableDice(c, kind, extra) {
  var sum = 0;
  if (c && extra && typeof extra === 'object') tableDice(c).forEach(function(d) {
    var n = parseInt(extra[d.key], 10); if (!n || n < 1 || n > d.die || d.on.indexOf(kind) < 0) return;
    sum += (d.minus ? -n : n) - (d.flat || 0);
    if (d.spend) { spendUse(heroOf(c), d.spend); logCombat(c.name + ' added ' + low(d.name).replace(/^your/, 'their'), 'info', '+' + n); return; }
    if (!d.once) return;
    var link = c.condMeta && c.condMeta[d.key]; c.conditions = c.conditions.filter(function(x) { return x !== d.key; }); if (link) delete c.condMeta[d.key];
    logCombat(c.name + ' added ' + d.name.replace(/^Your b/, 'the b'), 'info', '+' + n);
  });
  return sum;
}

// Attack roll modifier from conditions and timed buffs
function conditionAttackMod(c) {
  var m = 0;
  (c.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn];
    if (eff && eff.attackMod) m += eff.attackMod;
  });
  return m + buffMods(c).attack;
}

// A player's request got refused — tell THEIR screen, not just the DM's
function rejectPlayer(c, msg, title, loot) { // `loot`: show that pile right away
  window.lastRejection = { id: Date.now(), combatantId: (c && c.id) || c, name: (c && c.name) || '', msg: msg, title: title || '', loot: loot || null, ts: new Date().toISOString() };
  if (window.cloudSaveNow) window.cloudSaveNow();
}

function pvLogTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// text is what everyone reads; detail is the numbers behind it and stays with the DM
function low(s) { return String(s || '').toLowerCase(); }
function also(notes) { return (notes || []).length ? '. ' + notes.map(cap).join('. ') : ''; }
function saidFor(n, type) { return n > 0 ? ' for ' + n + (type ? ' ' + low(type) : '') : ', but it did no harm'; }
function saidHeal(n) { return n > 0 ? ' and healed ' + n : ', who was already at full health'; }
function saidHit(who, n, type) { return n > 0 ? ' hit ' + who + ' for ' + n + (type ? ' ' + low(type) : '') : ' did nothing to ' + who; }
function logCombat(text, type, detail) {
  var e = { round: currentRound || 0, text: text, type: type || 'info', time: pvLogTime() };
  if (detail) e.detail = detail;
  combatLog.unshift(e);
  if (combatLog.length > 200) combatLog.pop();
  if (typeof renderCombatLog === 'function') renderCombatLog();
}

// ─── Undo ────────────────────────────────────────────────────
// A stack, not a single slot: every step (HP, turns, attacks, the bridge) can be
// walked back one at a time, and the button always says what it will undo.
var undoStack = [];
// withMap: the whole map is about to be swapped, so undo has to bring it back too
function snapshotBeforeAction(label, withMap) {
  try {
    undoStack.push({ label: label || 'the last action', data: JSON.stringify({
      combatants: combatants, tokens: mapState.tokens || {}, props: (mapState.props || []),
      party: party, round: round, currentTurn: currentTurn, combatActive: combatActive,
      clock: worldTotalHours, weather: weatherNow, loot: battlefieldLoot, stash: partyInventory, pendingXP: pendingXP, xpLog: xpLog, totalXP: totalXP, stage: typeof stage !== 'undefined' ? stage : null, beats: typeof story !== 'undefined' ? story.beats : [], map: withMap ? mapState : null, scenes: withMap && typeof sceneMarks === 'function' ? sceneMarks() : null
    }) });
    if (undoStack.length > 15) undoStack.shift();
    renderUndo();
  } catch(e) { console.warn('undo snapshot', e); }
}
// The action was refused after its cost was paid: hand the cost back.
function undoLastSilently() {
  var step = undoStack.pop(); if (!step) return;
  combatants = JSON.parse(step.data).combatants; renderCombatants(); renderUndo();
}
function dropSnapshot() { undoStack.pop(); renderUndo(); }
function renderUndo() {
  var top = undoStack[undoStack.length - 1];
  document.querySelectorAll('[data-undo]').forEach(function(btn) {
    btn.disabled = !top; btn.title = top ? 'Undo ' + top.label + ' (Ctrl+Z)' : 'Nothing to undo yet';
    btn.textContent = 'Undo' + (top && btn.dataset.undo !== 'short' ? ' ' + top.label : '');
  });
}
document.addEventListener('keydown', function(e) {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 'z') return;
  var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return; // let typing undo itself
  if (document.getElementById('login-screen') && document.getElementById('login-screen').offsetParent) return;
  e.preventDefault(); undoLastAction();
});
function undoLastAction() {
  var step = undoStack.pop();
  if (!step) { showToast('Nothing to undo', 'info'); return; }
  var s = JSON.parse(step.data);
  combatants = s.combatants.filter(function(c) { return !c.passing; }); round = s.round; currentTurn = s.currentTurn; combatActive = s.combatActive;
  if (s.map) mapState = s.map; else { mapState.tokens = s.tokens; mapState.props = s.props; }
  if (s.scenes) sceneUnmark(s.scenes); if (step.flag) sceneFlagBack(step.flag);
  // Journals may have been written since: keep the newer text
  s.party.forEach(function(p) { var now = party.find(function(x) { return x.id === p.id; }); if (now) { p.journal = now.journal; p.avatar = now.avatar; p.avatarFace = now.avatarFace; p.faceKey = now.faceKey; } });
  if (s.clock !== undefined) { worldTotalHours = s.clock; weatherNow = s.weather || null; updateWorldDisplay(); renderWeather(); }
  party = s.party; battlefieldLoot = s.loot; if (s.stash) { partyInventory = s.stash; renderPartyInventory(); } pendingXP = s.pendingXP; xpLog = s.xpLog; totalXP = s.totalXP;
  if (typeof stage !== 'undefined' && s.stage) { stage = s.stage; if (typeof renderDirector === 'function') renderDirector(); }
  ['lastActionResult', 'pendingSave', 'pendingCheck', 'pendingDamage', 'pendingReaction', 'pendingSmite'].forEach(function(k) { window[k] = null; }); dmHolds = 0; ['answer-modal', 'fair-modal'].forEach(shut);
  window.saveQueue = []; if (typeof _stageFoes !== 'undefined') _stageFoes = {};
  ['save-wait-bar', 'damage-wait-bar', 'check-wait-bar', 'death-wait-bar', 'dm-roll-modal'].forEach(function(id) { var el = document.getElementById(id); if (el) el.remove(); });
  _rollGroups = {};
  if (typeof story !== 'undefined') { story.beats = s.beats || []; storyBaseline(); renderStory(); }
  if (typeof savePartyStorage === 'function') savePartyStorage();
  renderParty();
  updateRoundDisplay();
  renderCombatants(); renderMap(); renderUndo();
  if (typeof renderXP === 'function') renderXP();
  logCombat('The DM took back ' + step.label, 'round');
  showToast('Took back ' + step.label, 'success');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// Healing, done one way everywhere: getting up clears death saves and "Stable".
function healCreature(c, amount) {
  if (c.isDead || deadEyed(c) || hasCond(c, 'Rotting') || hasCond(c, 'Poisoned') && ((c.condMeta || {}).Poisoned || {}).venom || natural(c, 'Swarm') || fx(c, 'noHeal') || (mistOf(c) || {}).dying) return 0;
  if (amount > 0 && hasCond(c, 'Bleeding')) dropCond(c, 'Bleeding');
  var s = shapeOf(c); if (s) { var had = s.hp; s.hp = Math.min(s.maxHp, s.hp + Math.max(0, amount)); return s.hp - had; }
  var prev = c.hp;
  c.hp = Math.min(typeof effectiveMaxHp === 'function' ? effectiveMaxHp(c) : c.maxHp, c.hp + Math.max(0, amount));
  if (prev <= 0 && c.hp > 0) {
    c.conditions = (c.conditions || []).filter(function(x) { return x !== 'Unconscious' && x !== 'Stable'; });
    c.deathSuccess = 0; c.deathFail = 0;
  }
  return c.hp - prev;
}

// ─── Core resolver (used by both player requests and DM act-as) ─
// opts: { roll: number|null (raw d20; null = engine rolls with adv/dis), source: 'player'|'dm' }
function resolveCombatAction(attackerId, targetId, action, opts) {
  opts = opts || {};
  var attacker = combatants.find(function(x) { return x.id === attackerId; });
  var target = combatants.find(function(x) { return x.id === targetId; });
  var a = action || {};
  if (!attacker || !target || !a.name) return null;

  var can = combatantCanAct(attacker);
  if (!can.ok && opts.source !== 'dm') { // the DM has been asked already (fair.js)
    showToast(attacker.name + ' can\'t act: ' + low(can.reason), 'warn');
    if (opts.source === 'player') rejectPlayer(attacker, 'You can\'t act: ' + low(can.reason));
    return null;
  }
  if (window.pendingReaction && window.pendingReaction.targetId !== attacker.id) clearPendingReaction();
  if (window.pendingSmite && window.pendingSmite.attackerId !== attacker.id) window.pendingSmite = null;

  snapshotBeforeAction(attacker.name + "'s " + a.name); // before anything is spent

  var paid = payFor(attacker, a, opts.source); if (paid === false) return null;

  var result = {
    id: Date.now(),
    kind: a.kind === 'heal' ? 'heal' : 'attack',
    attacker: attacker.name,
    target: target.name,
    actionName: a.name,
    spell: !!a.spell, notes: paid ? [paid] : [],
    ts: new Date().toISOString()
  };

  if (a.forcesSave) return resolveForcedSave(attacker, target, a, opts);

  if (result.kind === 'attack') {
    endSanctuary(attacker);
    var ctx = computeAttackContext(attacker, target, a);
    result.advState = ctx.net;
    result.advNotes = ctx.notes;
    var hr = attackHitResult(attacker, target, a, opts.roll !== null && opts.roll !== undefined ? opts.roll : rollD20WithAdvState(ctx.net));
    var roll = hr.roll, bonus = hr.bonus, total = hr.total, effAC = hr.effAC, crit = hr.crit, hit = hr.hit;
    if (hr.condMod) result.notes.push((hr.condMod > 0 ? '+' : '') + hr.condMod + ' ' + ((attacker.conditions || []).indexOf('Blessed') >= 0 ? 'blessed' : (attacker.conditions || []).indexOf('Baned') >= 0 ? 'baned' : 'buff'));
    if (hr.critBlocked) result.notes.push(target.name + '\'s armor turns the crit into a normal hit'); // Adamantine
    result.roll = roll; result.bonus = bonus; result.total = total;
    result.targetAC = effAC; result.hit = hit; result.crit = hit && crit; result.dis = ctx.net < 0; result.adv = ctx.net > 0; result.auto = !!a.auto;
    learnFromAttack(target); var untouched = target.type === 'ally' && { saves: (window.saveQueue || []).map(function(q) { return q.id; }), conds: (target.conditions || []).slice(), cut: target.hpCut || 0, str: (heroOf(target) || {}).strCut || 0 };
    if (attacker.type === 'ally') consumeAmmoFor(attacker, a);
    // Attacking reveals a hidden creature and spends a Help advantage
    if ((attacker.conditions || []).indexOf('Hidden') >= 0 && (hit || ctx.isMelee || !hasGift(heroOf(attacker), 'lurk'))) {
      attacker.conditions = attacker.conditions.filter(function(x) { return x !== 'Hidden'; });
      result.notes.push('revealed by attacking');
    }
    showYourself(attacker); spentEdges(attacker, target);
    if ((attacker.conditions || []).indexOf('Helped') >= 0) {
      attacker.conditions = attacker.conditions.filter(function(x) { return x !== 'Helped'; });
      if (attacker.condMeta) delete attacker.condMeta['Helped'];
      result.notes.push('used the Help (advantage)');
    }

    if (hit && !imageChecked(attacker, target) && hitsAnImage(target, result.notes)) { hit = crit = false; result.hit = result.crit = false; }
    if (hit) {
      var amount;
      if (opts.damageRoll !== null && opts.damageRoll !== undefined) {
        // Damage entered/animated at the table already includes the crit dice
        amount = Math.max(0, parseInt(opts.damageRoll) || 0);
      } else {
        amount = rollDiceExpr(critDiceFor(attacker, a, result.crit)).total;
      }
      if (ctx.isMelee) {
        (attacker.conditions || []).forEach(function(cn) {
          var bmd = (CONDITION_EFFECTS[cn] || {}).bonusMeleeDamage;
          if (bmd && cn === 'Raging') { var rager = party.find(function(p) { return p.name === attacker.name; }), rl = rager ? heroLv(rager, 'Barbarian') : 1; bmd = rl >= 16 ? 4 : rl >= 9 ? 3 : 2; }
          if (bmd) { amount += bmd; result.notes.push(bmd + ' of it from rage'); }
        });
      }
      // Timed-buff flat damage (Giant Strength, Rage buff, etc.)
      var bDmg = buffMods(attacker).damage;
      if (bDmg) { amount += bDmg; result.notes.push(bDmg + ' of it from a spell'); }
      pathHurts(attacker, target, ctx.isMelee && !a.spell).forEach(function(x) { amount += x.n; result.notes.push(x.n + ' of it from ' + x.why); });
      var weak = !a.spell && fx(attacker, 'lessOnHit'); if (weak) { var less = Math.min(amount - 1, rollDiceExpr(weak.effects.lessOnHit).total); if (less > 0) { amount -= less; result.notes.push(less + ' less, it\'s small'); } }
      if (hasCond(attacker, 'Weakened') && !a.spell && (ctx.isMelee || a.thrown)) { amount = Math.floor(amount / 2); result.notes.push('half, its arms are weak'); }
      // Sneak Attack. A player who typed their damage was told to roll these dice with it
      var sneak = opts.sneak || sneakDice(attacker, target, a, ctx);
      if (sneak) {
        ensureTurnUsed(attacker).sneakUsed = true;
        if (opts.sneak) result.notes.push('Sneak Attack');
        else { var sn = rollDiceExpr(doubled(sneak, result.crit)).total; amount += sn; result.notes.push(sn + ' of it from Sneak Attack'); }
      }
      var dmgType = low(a.damageType || inferDamageType(a.name));
      var def = a.onlyHurts && a.onlyHurts.indexOf(low(target.creatureType || '')) < 0 ? { taken: 0, notes: ['it does nothing to ' + target.name] } : applyDamageWithDefenses(target, amount, dmgType, null, { by: attacker, a: a });
      result.rawAmount = amount;
      result.amount = def.taken; result.hitFor = def.taken;
      if (def.hide) target.hideKnown = true; else learnDefense(target, dmgType, def.notes);
      result.damageType = dmgType || '';
      result.notes = result.notes.concat(def.notes);
      var prevHp = target.hp, prevTemp = target.tempHp || 0, prevFails = target.deathFail || 0;
      var dd = applyHpDamage(target, def.taken, { crit: result.crit, attack: true, by: attacker });
      result.hpBefore = prevHp; result.tempBefore = prevTemp; result.failsBefore = prevFails;
      result.notes = result.notes.concat(dd.notes);
      if (typeof checkConcentration === 'function' && def.taken > 0) checkConcentration(target, def.taken);

      // Rider damage: extra dice of another type on every hit (e.g. a Flame Tongue's
      // 2d6 fire, the poison hatchet's 2d10 poison). Each rider is typed separately so
      // the target's own resistances/immunities apply per type. Weapon dice double on
      // a crit (5e RAW); the flat part does not. A rider flagged onCrit only lands on crits.
      result.sum = [def.taken + (a.damageType ? ' ' + low(a.damageType) : '')];
      applyRiderDamage(target, opts.riders || ridersFor(attacker, target, a, result.crit), result, { by: attacker, a: a });
      if (result.sum.length > 1) { result.notes.unshift(result.sum.join(', ')); result.amount += result.riderTotal || 0; result.mixed = true; } // the total first, then what it was made of
      delete result.sum; var falls = function(x) { return / goes down$/.test(x); }; result.notes = result.notes.filter(function(x) { return !falls(x); }).concat(result.notes.filter(falls));
      onKill(attacker, target, a.spell ? { name: a.name, slot: a.level || 0 } : null); if (a.spell) feedsOnDeath(attacker, target, a.name, a.from || a.level || 0); wentWild(attacker, target, a, result.hpBefore);

      // A condition that comes with the hit, straight away or after a save
      if (a.applyCondition && CONDITION_EFFECTS[a.applyCondition] !== undefined && target.hp > 0) {
        if (a.saveAbility && a.saveDC) {
          result.notes.push(target.name + ' has to save (' + (ABILITY[low(a.saveAbility)] || a.saveAbility) + ', DC ' + a.saveDC + ') or be ' + low(a.applyCondition));
          promptSave(target, a.saveAbility, a.saveDC, { kind: 'apply', condition: a.applyCondition, source: a.name, duration: a.saveDuration, leave: sleepsToo(attacker, a) });
        } else if (sufferCondition(target, a.applyCondition, { duration: a.saveDuration })) {
          result.appliedCondition = a.applyCondition;
          var dcOut = escapeDC(attacker, a);
          if (a.applyCondition === 'Grappled') holdOn(attacker, target, dcOut);
          else if (a.applyCondition === 'Restrained' && dcOut && sufferCondition(target, 'Grappled')) { holdOn(attacker, target, dcOut); target.condMeta.Grappled.tight = true; } // wrapped up: free of one is free of both
          result.notes.push(target.name + ' is ' + low(a.applyCondition));
        }
      }
      // Venom: more damage unless they save
      if (a.onHitSave && target.hp > 0) {
        var ven = a.onHitSave, venAmt = rollDiceExpr(ven.dice).total;
        result.notes.push(target.name + ' has to save against the ' + ven.type);
        promptSave(target, ven.ability, ven.dc, { source: a.name, half: { amount: venAmt, type: ven.type, onSave: ven.half ? 'half' : 'none', caster: attacker.name, after: true }, condition: ven.condition || '', duration: ven.duration || 0, faint: /is stable but poisoned/.test(actText(attacker, a)), prompt: 'The ' + ven.type + ' is in your blood. Roll a d20.' });
      }

      hitExtras(attacker, target, a, result);
      logCombat(attacker.name + (result.crit ? ' crit ' : ' hit ') + target.name + ' with ' + a.name + (a.noDamage && !result.amount ? '' : saidFor(result.amount, result.mixed ? '' : a.damageType)) + also(result.notes), 'damage', total + ' against AC ' + result.targetAC + ', ' + prevHp + ' to ' + target.hp + ' HP');
      showToast(attacker.name + (result.crit ? ' crit ' : ' hit ') + target.name + ' for ' + result.amount, 'success');
      leavesBehind(attacker, target, a, result); usedUp(attacker, a, target);
      if (a.spell) { var left = spellLeaves(target, a.name, { caster: attacker, dc: a.saveDC || ((statsFor(attacker) || {}).cast || {}).dc || 13, taken: result.amount, dice: a.dice, link: a.concentration ? { caster: attacker.name, spell: a.name } : null }); if (left) logCombat(target.name + ' is ' + left, 'info'); if (a.name === 'Vampiric Touch' && result.amount > 1) logCombat(attacker.name + ' drinks it in', 'heal', healCreature(attacker, Math.floor(result.amount / 2)) + ' HP back'); }
    } else {
      result.amount = 0;
      logCombat(attacker.name + ' missed ' + target.name + ' with ' + a.name + also(result.notes.filter(function(x) { return /a copy of/.test(x); })) + (hr.spoiled ? ', ' + hr.spoiled : ''), 'info', total + ' against AC ' + result.targetAC); if (a.spell && a.name === 'Acid Arrow') splashes(target, 'acid', a.dice, 'acid');
      showToast(attacker.name + ' missed ' + target.name, 'info');
    }
  } else {
    var heal = rollDiceExpr(a.dice);
    var prev = target.hp;
    healCreature(target, heal.total);
    result.amount = target.hp - prev;
    result.hit = true;
    // Healing wakes the unconscious
    if (prev === 0 && target.hp > 0) {
      result.notes.push(target.name + ' wakes up');
    }
    logCombat(attacker.name + ' used ' + a.name + ' on ' + target.name + saidHeal(result.amount) + also(result.notes), 'heal', prev + ' to ' + target.hp + ' HP');
    showToast(target.name + (result.amount ? ' healed ' + result.amount : ' was already at full health'), 'success');
  }

  if (result.kind === 'attack') { if (a.free) tookFree(attacker, target, a.free); if (!result.hit) bladeMissed(attacker, a); afterSwing(attacker, target, a, result.hit, result.crit, result); }
  window.lastActionResult = result;
  if (result.kind === 'attack' && target.type === 'ally') { result.left = whatItLeft(target, untouched); offerReaction(target, result, attacker, a); }
  // Divine Smite: a paladin just connected in melee — offer to burn a slot
  if (result.kind === 'attack' && result.hit && ctx.isMelee && opts.source === 'player' && target.hp > 0) {
    var smitePc = party.find(function(p) { return p.name === attacker.name && (p.features || []).indexOf('Divine Smite') >= 0; });
    if (smitePc && (smitePc.spellSlots || []).some(function(sl) { return sl.max > 0 && sl.used < sl.max; })) {
      window.pendingSmite = { id: Date.now(), attackerId: attacker.id, attackerName: attacker.name, targetId: target.id, targetName: target.name,
        slots: (smitePc.spellSlots || []).map(function(sl, i) { return { level: i + 1, free: sl.max - sl.used, max: sl.max }; }).filter(function(o) { return o.max > 0; }),
        crit: !!result.crit, holy: /undead|fiend/i.test(target.creatureType || ''), ts: new Date().toISOString() };
    }
  } else if (window.pendingSmite && opts.source === 'player') {
    window.pendingSmite = null;
  }
  renderCombatants();
  if (typeof renderMap === 'function') renderMap();
  if (window.cloudSave) window.cloudSave();
  return result;
}

// The last thing that happened, for phones and the TV: hidden creatures are left out of it, and an
// enemy's AC until the heroes have worked it out.
function publicFeed(r) {
  if (!r) return null;
  var secret = combatants.filter(function(c) { return isSecret(c, mapState); }).map(function(c) { return c.name; }), out = Object.assign({}, r);
  var target = combatants.find(function(c) { return c.name === r.target; });
  if (target && target.type !== 'ally' && !target.acKnown && !target.allKnown) delete out.targetAC;
  if (!secret.length) return out;
  ['attacker', 'caster', 'target'].forEach(function(k) { if (secret.indexOf(out[k]) >= 0) { if (k !== 'target') delete out.origin; delete out[k]; } });
  if (out.at) out.at = out.at.filter(function(n) { return secret.indexOf(n) < 0; });
  if (out.targets) out.targets = out.targets.filter(function(t) { return secret.indexOf(t.name) < 0; });
  if (out.notes) out.notes = out.notes.filter(function(t) { return !secret.some(function(n) { return String(t).indexOf(n) >= 0; }); });
  return out;
}

// What doing this costs: the action (or one swing of it), a legendary action, a charge, a spell slot.
// Call it right after the snapshot. False means it couldn't be paid for and nothing changed;
// otherwise a note such as "attack 1 of 2". The DM is never stopped by an action already used.
function payFor(attacker, a, source) {
  var cost = a.cost === 'bonus' ? 'bonus' : 'action', note = '', player = source === 'player';
  if (a.free) return a.free;
  if (a.flurry && combatActive && ensureTurnUsed(attacker).flurry > 0) { attacker.turnUsed.flurry--; return 'Flurry of Blows'; }
  var waited = cost === 'action' && a.cost !== 'legendary' && a.cost !== 'reaction' && letsGo(attacker); if (waited) { delete attacker.now; note = 'what it had ready'; }
  if (combatActive && a.withAttacks) { var along = ensureTurnUsed(attacker); (along.along = along.along || {})[a.name] = 1; } // comes free with the attacks, once
  if (combatActive && !waited && a.cost !== 'legendary' && a.cost !== 'reaction' && !a.withAttacks) {
    // Extra Attack and multiattack: several weapon swings to one action
    var per = a.kind === 'attack' && cost === 'action' && !a.forcesSave && !a.spell ? swingsWith(attacker, a) : 1;
    var tuE = ensureTurnUsed(attacker), midSwing = per > 1 && (tuE.attacksMade || 0) > 0;
    if (!midSwing && !actionAvailable(attacker, cost) && player) {
      showToast(attacker.name + ' already used their ' + cost + ' this turn', 'warn');
      rejectPlayer(attacker, 'Already used your ' + cost + ' this turn');
      dropSnapshot(); return false;
    }
    if (a.kind === 'attack' && cost === 'action' && !a.spell) tuE.attacked = true; // a bonus swing (`after`) goes with this
    if (per > 1) {
      tuE.multi = true; tuE.attacksMade = (tuE.attacksMade || 0) + 1;
      note = 'attack ' + tuE.attacksMade + ' of ' + per; tuE.swung = tuE.swung || {}; tuE.swung[plainName(a.name)] = (tuE.swung[plainName(a.name)] || 0) + 1;
      if (tuE.attacksMade >= per) { spendActionFor(attacker, cost); tuE.attacksMade = 0; delete tuE.swung; }
    } else spendActionFor(attacker, cost); // spent whether it hits or not
    if (a.spell) noteSpell(attacker, a.name, a.level || 0, cost);
  }
  if (a.cost === 'reaction' && combatActive) attacker.reactionUsed = true;
  if (a.cost === 'legendary' && attacker.legendary) {
    attacker.legendary.used = (attacker.legendary.used || 0) + (a.legCost || 1); attacker.legendary.at = turnStamp();
  }
  if (a.oneUse && !takeOne(heroOf(attacker), a.sourceItemId)) { undoLastSilently(); if (player) rejectPlayer(attacker, 'You have no ' + a.name + ' left'); return false; }
  // Wands and staves: spend a charge
  if (a.sourceItemId && a.chargesMax !== undefined && !spendItemCharge(attacker, a)) {
    showToast(a.name + ' has no charges left', 'warn');
    if (player) rejectPlayer(attacker, 'No charges left in ' + a.name + '. They come back on a rest.');
    undoLastSilently(); return false;
  }
  if (attacker.type !== 'ally') markUsed(attacker, a);
  return note;
}

// Put a condition on someone, with whatever ends it: a save each turn, a number of rounds, or the
// caster losing concentration (link). Says so if they can't have it.
var SHAKE_OFF = ['Confused', 'Paralyzed', 'Frightened', 'Stunned', 'Poisoned', 'Blinded', 'Restrained', 'Incapacitated', 'Unconscious', 'Slowed', 'Charmed', 'Away', 'Weakened'];
function sufferCondition(c, cond, o) {
  o = o || {};
  if ((c.conditionImmune || []).indexOf(cond) >= 0 || buffMods(c).conditionImmune.indexOf(cond) >= 0) {
    logCombat(c.name + ' can\'t be ' + low(cond), 'info'); return false;
  }
  var shrug = shrugsOff(c, cond, o.spell, o.by || o.link && o.link.caster); if (shrug) { logCombat(c.name + ' isn\'t ' + low(cond) + ', ' + shrug, 'info'); return false; }
  c.conditions = c.conditions || []; if (c.conditions.indexOf(cond) < 0) c.conditions.push(cond);
  if (c.concentrating && !o.keep && (CONDITION_EFFECTS[cond] || {}).cantAct) { var lost = c.concentrating; c.concentrating = null; dropLinkedConditions(c.name, lost); logCombat(c.name + ' lost concentration on ' + lost, 'info'); }
  var m = {}, n = parseInt(o.duration) || 0, W = workOf(o.spell || (o.link && o.link.spell) || ''); if (W.brief) n = 1; if (W.lasts) o = Object.assign({}, o, { ability: '', was: o.ability });
  if (n) m.rounds = n;
  if (o.ability && o.dc && n !== 1 && SHAKE_OFF.indexOf(cond) >= 0) { m.saveAbility = o.ability; m.saveDC = o.dc; }
  if (o.link) { m.linkedCaster = o.link.caster; m.linkedSpell = o.link.spell; }
  if (cond === 'Charmed') charmMeta(m, o);
  if (/^(Frightened|Turned)$/.test(cond)) { var scary = o.by && byId(o.by) || o.link && combatants.find(function(x) { return x.name === o.link.caster; }); if (scary && scary !== c) m.by = scary.id; if (/^(fear|eyebite)$/.test(low(o.spell || ''))) m.run = true; nightmare(m, o); }
  c.condMeta = c.condMeta || {}; if (Object.keys(m).length) c.condMeta[cond] = m; else delete c.condMeta[cond];
  return true;
}

// Wand of Fireballs, Wand of Paralysis…: no attack roll, the target saves instead.
function resolveForcedSave(attacker, target, a, opts) {
  var meta = { source: a.name.replace(/\s*\(.*\)$/, ''), condition: a.applyCondition || '', duration: a.saveDuration };
  if (a.dice) {
    var amount = opts.damageRoll !== null && opts.damageRoll !== undefined ? Math.max(0, parseInt(opts.damageRoll) || 0) : rollDiceExpr(a.dice).total;
    meta.half = { amount: amount, type: a.damageType || '', onSave: a.saveHalf ? 'half' : 'none', caster: attacker.name };
  }
  logCombat(attacker.name + ' used ' + a.name + ' on ' + target.name, 'info');
  promptSave(target, a.saveAbility, a.saveDC, meta);
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
  return { kind: 'save', attacker: attacker.name, target: target.name, actionName: a.name };
}

// ============================================================
// REACTIONS — Shield & Hellish Rebuke pop on the victim's phone.
// The offer dies when the next creature acts (too slow = too late).
// ============================================================
var REACTION_SPELLS = { 'Shield': 'hit', 'Hellish Rebuke': 'damaged' };

function clearPendingReaction() { window.pendingReaction = null; showReactBar(); }
// So the DM knows to wait a moment
function showReactBar() {
  var p = window.pendingReaction, bar = document.getElementById('react-wait-bar');
  if (!p) { if (bar) bar.remove(); return; }
  if (bar && bar.dataset.id === String(p.id)) return;
  if (!bar) { bar = document.createElement('div'); bar.id = 'react-wait-bar'; bar.className = 'wait-bar'; document.body.appendChild(bar); }
  bar.dataset.id = p.id;
  bar.innerHTML = '<div class="wait-row"><span><strong>' + esc(p.targetName) + '</strong> can answer with ' + esc(p.offers.map(function(o) { return o.spell; }).join(' or ')) + phoneNote(p.targetName) + '</span><button class="btn btn-ghost btn-sm" onclick="clearPendingReaction();cloudSaveNow&&cloudSaveNow()">Don\'t wait</button></div>';
}

function offerReaction(target, result, attacker, a, asked) {
  if (!combatActive) return;
  var pc = party.find(function(p) { return p.name === target.name; }), word = null;
  var offers = [];
  var able = pc && !target.reactionUsed && !asked; if (able) heroSpells(pc).forEach(function(s) {
    if (s.itemId || silenced(target)) return;
    var trig = REACTION_SPELLS[s.name];
    if (!trig) return;
    var lvl = Math.max(1, s.level || 1);
    var slotOk = (pc.spellSlots || []).some(function(sl, i) { return i + 1 >= lvl && sl.max > 0 && sl.used < sl.max; });
    var born = castReady(pc, s).atWill; if (!slotOk && !born) return;
    if (s.name === 'Shield' && result.hit && result.roll !== 20 && result.total < result.targetAC + 5) {
      offers.push({ spell: 'Shield', desc: '+5 AC until your next turn. That ' + result.total + ' misses and you take none of the ' + result.amount });
    }
    if (s.name === 'Hellish Rebuke' && result.hit && result.amount > 0) {
      var at = born ? 2 : (pc.spellSlots || []).findIndex(function(sl) { return sl.max > 0 && sl.used < sl.max; }) + 1;
      offers.push({ spell: 'Hellish Rebuke', dice: (1 + at) + 'd10', type: 'fire', desc: (1 + at) + 'd10 fire at ' + attacker.name + ', half on a Dexterity save' });
    }
  });
  // Uncanny Dodge (rogue feature): halve the damage — no slot needed
  if (able && result.hit && !silenced(target)) offers = offers.concat(soakOffer(target, pc, { amount: result.amount, damageType: (a || {}).damageType }));
  if (able) offers = offers.concat(moreOffers(target, pc, result, a || {}, attacker));
  if (able && ((pc.features || []).indexOf('Uncanny Dodge') >= 0 || knows(pc, 'Uncanny Dodge')) && result.hit && result.amount > 1) {
    offers.push({ spell: 'Uncanny Dodge', desc: 'Take ' + Math.floor(result.amount / 2) + ' instead of ' + result.amount });
  }
  if (!offers.length) { word = helpOffer(target, result, attacker, asked || []); if (!word) return; offers = word.offers; }
  window.pendingReaction = {
    id: uniqueId(), targetId: word ? word.who.id : target.id, targetName: word ? word.who.name : target.name, asked: asked || [], hurtId: word ? target.id : null, hurt: word ? target.name : '',
    attackerId: attacker.id, attackerName: attacker.name,
    amount: result.amount || 0, offers: offers, was: { left: result.left, crit: !!result.crit, dis: !!result.dis, auto: !!result.auto, hit: result.hit, roll: result.roll, total: result.total, targetAC: result.targetAC, amount: result.amount, hpBefore: result.hpBefore, tempBefore: result.tempBefore, failsBefore: result.failsBefore },
    hpBefore: result.hpBefore, tempBefore: result.tempBefore, failsBefore: result.failsBefore, ts: new Date().toISOString()
  };
}

function burnLowestSlot(pc, minLevel) {
  var slots = pc.spellSlots || [];
  for (var i = Math.max(1, minLevel) - 1; i < slots.length; i++) {
    if (slots[i].max > 0 && slots[i].used < slots[i].max) { slots[i].used++; return i + 1; }
  }
  return 0;
}

// Give back only what the blow really took: never more HP than before it landed.
// The saves, conditions and drained HP a hit brought with it, so a Shield in time takes those away too
function whatItLeft(t, was) {
  var saves = (window.saveQueue || []).filter(function(q) { return q.combatantId === t.id && was.saves.indexOf(q.id) < 0; });
  return { saves: saves.map(function(q) { return q.id; }), cut: (t.hpCut || 0) - was.cut, str: ((heroOf(t) || {}).strCut || 0) - (was.str || 0),
    conds: (t.conditions || []).concat(saves.map(function(q) { return q.condition; })).filter(function(x) { return x && x !== 'Unconscious' && was.conds.indexOf(x) < 0; }) };
}
function takeBackHit(t, P, missed, left) {
  if (t.gritting) { delete t.gritting; window.saveQueue = saveQueue.filter(function(q) { return !(q.combatantId === t.id && q.kind === 'grit'); }); var gp = heroOf(t); if (gp && gp.spent && gp.spent.grit) gp.spent.grit--; }
  var L = (P.was || {}).left; if (!L) return;
  window.saveQueue = (window.saveQueue || []).filter(function(q) {
    if (L.saves.indexOf(q.id) < 0) return true; if (missed) return false;
    if (q.kind === 'focus') { if (!left) return false; q.dc = Math.max(10, Math.floor(left / 2)); } return true;
  });
  if (missed) { L.conds.forEach(function(x) { dropCond(t, x); }); if (L.cut > 0) { t.maxHp += L.cut; t.hpCut -= L.cut; if (!t.hpCut) delete t.hpCut; } var hs = L.str > 0 && heroOf(t); if (hs) { hs.strCut -= L.str; if (!hs.strCut) delete hs.strCut; recomputePcCombat(hs); } }
  window.pendingSave = window.saveQueue[0] || null; renderSaveWaitBar();
}
function restoreAfterReaction(target, pending, undone, missed) {
  var before = typeof pending.hpBefore === 'number' ? pending.hpBefore : target.maxHp;
  var left = Math.max(0, pending.amount - undone); takeBackHit(target, pending, missed, left);
  var temp = pending.tempBefore || 0;
  target.tempHp = Math.max(0, temp - left);
  target.hp = Math.max(target.hp, before - Math.max(0, left - temp));
  target.deathFail = pending.failsBefore || 0;
  if (target.hp > 0) { target.isDead = false; target.conditions = (target.conditions || []).filter(function(x) { return x !== 'Unconscious'; }); }
}

function processPlayerReaction(req) {
  var pending = window.pendingReaction;
  if (!pending || pending.id !== req.reactionId || pending.targetId !== req.combatantId) {
    if (req.accept) showToast('Too late, that moment has passed', 'info');
    clearPendingReaction();
    if (window.cloudSave) window.cloudSave();
    return;
  }
  clearPendingReaction();
  if (!req.accept) { var hurt = byId(pending.hurtId || pending.targetId), by = byId(pending.attackerId); if (hurt && by && pending.was) offerReaction(hurt, pending.was, by, null, (pending.asked || []).concat(pending.targetId)); if (window.cloudSave) window.cloudSave(); return; } // now a friend may
  var target = combatants.find(function(x) { return x.id === pending.targetId; });
  var attacker = combatants.find(function(x) { return x.id === pending.attackerId; });
  var pc = party.find(function(p) { return target && p.name === target.name; });
  if (!target || !pc || target.reactionUsed) return;
  snapshotBeforeAction(target.name + "'s reaction");
  target.reactionUsed = true;

  if (moreReactions(req, pending, target, pc)) { /* reflex.js */ }
  else if (req.spell === 'Shield') {
    burnLowestSlot(pc, 1);
    restoreAfterReaction(target, pending, pending.amount, true);
    target.conditions = target.conditions || [];
    if (target.conditions.indexOf('Shielded') < 0) target.conditions.push('Shielded');
    logCombat(target.name + ' cast Shield and took none of it. +5 AC until their next turn', 'heal', pending.amount + ' damage undone');
    showToast(target.name + ' cast Shield', 'success');
    window.lastActionResult = { id: Date.now(), kind: 'spell', caster: target.name, spellName: 'Shield', slotLevel: 1,
      targets: [], notes: [pending.amount + ' damage undone', '+5 AC until their next turn'], ts: new Date().toISOString() };
  } else if (req.spell === 'Uncanny Dodge') {
    var back = pending.amount - Math.floor(pending.amount / 2);
    restoreAfterReaction(target, pending, back);
    logCombat(target.name + ' dodged the worst of it and took ' + back + ' less', 'heal');
    showToast(target.name + ' used Uncanny Dodge', 'success');
    window.lastActionResult = { id: Date.now(), kind: 'spell', caster: target.name, spellName: 'Uncanny Dodge', slotLevel: 0,
      targets: [], notes: ['Took ' + back + ' less'], ts: new Date().toISOString() };
  } else if (req.spell === 'Hellish Rebuke') {
    var reb = castReady(pc, heroSpells(pc).find(function(x) { return x.name === 'Hellish Rebuke'; }) || { name: 'Hellish Rebuke' }), offer = pending.offers.find(function(o) { return o.spell === 'Hellish Rebuke'; }) || {}, rdice = offer.dice || '2d10';
    if (reb.atWill) spendUse(pc, reb.paidBy, reb.payN); else burnLowestSlot(pc, 1);
    var dc = spellSaveDC(pc, reb);
    var sb = saveBonusFor(attacker, 'dex');
    logCombat(target.name + ' cast Hellish Rebuke at ' + attacker.name, 'damage');
    requestRolls('Hellish Rebuke', [{ id: 'r', label: attacker.name + ', Dexterity save', sub: 'DC ' + dc + ', ' + signed(sb), adv: saveAdvFor(attacker, true, 'dex'), save: { id: attacker.id, dc: dc, bonus: sb } }], function(results) {
      var total = (results.r || 10) + sb;
      var saved = total >= dc || maybeLegendaryResist(attacker);
      var dmg = parseInt(req.damage, 10) > 0 ? Math.min(diceMax(rdice), parseInt(req.damage, 10)) : rollDiceExpr(rdice).total;
      var amt = saved ? Math.floor(dmg / 2) : dmg;
      var def = applyDamageWithDefenses(attacker, amt, 'fire');
      var ddHR = applyHpDamage(attacker, def.taken, {});
      logCombat('Hellish Rebuke' + saidHit(attacker.name, def.taken, 'fire') + (saved ? ', after a good save' : '') + also(def.notes.concat(ddHR.notes)), 'damage', total + ' against DC ' + dc);
      window.lastActionResult = { id: Date.now(), kind: 'spell', caster: target.name, spellName: 'Hellish Rebuke', slotLevel: 1,
        targets: [{ name: attacker.name, type: attacker.type, save: { ability: 'DEX', dc: dc, roll: results.r || 10, bonus: sb, total: total, saved: saved }, taken: def.taken, defNotes: def.notes }],
        notes: [], ts: new Date().toISOString() };
      renderCombatants();
      if (window.cloudSave) window.cloudSave();
    });
  }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Player request pipeline ─────────────────────────────────
function processPlayerAction(req) {
  if (!req || !req.type || deadAsks(req)) return;
  var me = req.combatantId && byId(req.combatantId); if (me && takenOver(me) && combatActive && /^(move|action|castSpell|useItem|usePower|toggleFeature|endTurn|help|ready|standUp|wrestle|try|swing|door|thing|steady|douse)$/.test(req.type)) return rejectPlayer(me, 'It isn\'t you who moves this body right now. Your DM does', 'Somebody else is in there');
  try {
    if (req.type === 'move') processPlayerMove(req);
    else if (req.type === 'here') processHere(req);
    else if (req.type === 'action') processPlayerCombatAction(req);
    else if (req.type === 'endTurn') processPlayerEndTurn(req);
    else if (req.type === 'addCharacter') processPlayerAddCharacter(req);
    else if (req.type === 'setSpells') processPlayerSetSpells(req);
    else if (req.type === 'levelUp') processPlayerLevelUp(req);
    else if (req.type === 'usePower') withHeroes(function() { processUsePower(req); });
    else if (req.type === 'deathSave') processPlayerDeathSave(req);
    else if (req.type === 'toggleFeature') processToggleFeature(req);
    else if (req.type === 'equipItem') processEquipItem(req);
    else if (req.type === 'journal') processJournal(req);
    else if (req.type === 'setLook') processSetLook(req);
    else if (req.type === 'castSpell') { if (combatActive) processCastSpell(req); else processQuietCast(req); }
    else if (req.type === 'useItem') withHeroes(function() { processUseItem(req); });
    else if (req.type === 'steady') processSteady(req);
    else if (req.type === 'douse') processDouse(req);
    else if (req.type === 'letGo') letGoOf(combatants.find(function(x) { return x.id === req.combatantId && x.type === 'ally'; }));
    else if (req.type === 'door') processDoor(req);
    else if (req.type === 'thing') processThing(req);
    else if (req.type === 'reaction') processPlayerReaction(req);
    else if (req.type === 'counter') processCounter(req);
    else if (req.type === 'swing') processSwing(req);
    else if (req.type === 'smite') processPlayerSmite(req);
    else if (req.type === 'inspire') withHeroes(function() { if (req.pcId) req.combatantId = idOf('pc:' + req.pcId); req.targetId = idOf(req.targetId); processPlayerInspire(req); });
    else if (req.type === 'useInspiration') processUseInspiration(req);
    else if (req.type === 'standUp') processPlayerStandUp(req);
    else if (req.type === 'help') processPlayerHelp(req);
    else if (req.type === 'wrestle') processWrestle(req);
    else if (req.type === 'changeBack') processChangeBack(req);
    else if (req.type === 'ready') processPlayerReady(req);
    else if (req.type === 'try') processTry(req);
    else if (req.type === 'whisper') processWhisper(req);
    else if (req.type === 'pay') processPay(req);
    else if (req.type === 'saveRoll') processPlayerSaveRoll(req);
    else if (req.type === 'skillCheck') processPlayerSkillCheck(req);
    else if (req.type === 'roll') processPlayerRoll(req);
    else if (req.type === 'pickupLoot') processPickupLoot(req);
    else if (req.type === 'partyNote') processPartyNote(req);
    else if (req.type === 'canPlay') processCanPlay(req);
    else if (req.type === 'personNote') processPersonNote(req);
    else if (req.type === 'stashTake') processStashTake(req);
    else if (req.type === 'stashContribute') processStashContribute(req);
    else if (req.type === 'damageRoll') processPlayerDamageRoll(req);
    else if (req.type === 'initiative') processInitiativeRoll(req);
    else if (req.type === 'recategorize') processRecategorizeItem(req);
    else if (req.type === 'study' || req.type === 'attune') processKnowItem(req);
    else if (req.type === 'dropItem') processDropItem(req);
    else if (req.type === 'tradeOffer') processTradeOffer(req);
    else if (req.type === 'tradeAccept') processTradeAccept(req);
    else if (req.type === 'tradeDecline') processTradeDecline(req);
    else if (req.type === 'tradeP2P') processTradeProposeP2P(req);
    else if (req.type === 'tradeCounter') processTradeCounter(req);
  } catch(e) {
    console.error('processPlayerAction', e);
  }
}

function requireTurn(c) {
  if (!combatActive) return true;
  if (!combatants[currentTurn]) return false;
  var cur = combatants[currentTurn];
  if (cur.id === c.id) return true;
  if (c.owner && cur.name === c.owner) return true; // summons share their owner's turn
  showToast(c.name + ' tried to act out of turn', 'warn');
  rejectPlayer(c, 'It isn\'t your turn yet');
  return false;
}

function heroBaseSpeed(c) {
  var pc = party.find(function(p) { return p.name === c.name; });
  return parseInt((pc && pc.shape && pc.shape.speed) || (pc && pc.speed) || c.speed, 10) || 30;
}
// One of them leads and the rest come along, stepping where the leader stepped
function gatherRound(c) {
  var W = walkFrom(mapState, mapState.tokens[c.id], 1e9), spots = Object.keys(W).filter(function(k) { return k !== 'back' && W[k]; }).map(function(k) { var q = k.split(','); return { x: +q[0], y: +q[1], ft: W[k] }; }).sort(function(a, b) { return a.ft - b.ft; });
  combatants.forEach(function(o) {
    var at = mapState.tokens[o.id]; if (o === c || o.type !== 'ally' || o.hp <= 0 || !at || !combatantCanAct(o).ok || !(W[at.x + ',' + at.y] > 10)) return;
    var s = spots.find(function(q) { return openSquare(q.x, q.y, o) && !doorAt(q.x, q.y) && !trapAt(q) && !fogHides(mapState, c.id) && mapState.fog.indexOf(q.x + ',' + q.y) < 0; }); if (s && s.ft < W[at.x + ',' + at.y]) mapState.tokens[o.id] = { x: s.x, y: s.y };
  });
}
function processPlayerMove(req, sure) { // sure: the app itself is walking them up to something
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || c.type !== 'ally') return;
  if (!requireTurn(c)) return;
  var can = combatantCanAct(c);
  var speed = combatantSpeedFt(c, heroBaseSpeed(c)) * dashFactor(c);
  if (speed === 0 || !can.ok) {
    showToast(c.name + ' can\'t move: ' + low((c.conditions || []).join(', ') || can.reason), 'warn');
    rejectPlayer(c, 'You can\'t move: ' + low((c.conditions || []).join(', ') || can.reason));
    return;
  }
  if (typeof mapState === 'undefined') return;
  var x = Math.max(0, Math.min(mapState.cols - 1, parseInt(req.x) || 0));
  var y = Math.max(0, Math.min(mapState.rows - 1, parseInt(req.y) || 0));
  var drop = gorgeBlocks(mapState, typeof stageCuts === 'function' ? stageCuts() : [], mapState.tokens[c.id], x, y, fliesNow(c));
  if (drop) { showToast(c.name + ' tried to walk where there is no ground', 'warn'); rejectPlayer(c, drop); return; }
  // No two creatures in the same square
  var occupied = combatants.some(function(o) {
    if (o.id === c.id || o.hp <= 0) return false;
    var op = mapState.tokens[o.id];
    return op && op.x === x && op.y === y;
  });
  var bumped = occupied && combatants.find(function(o) { var op = mapState.tokens[o.id]; return o.id !== c.id && o.hp > 0 && op && op.x === x && op.y === y; });
  if (bumped && isSecret(bumped, mapState)) {
    // Don't give the ambush away: the phone hears nothing odd, the DM does
    showToast(c.name + ' is about to walk into ' + bumped.name + ' (unseen). Your call.', 'warn');
    rejectPlayer(c, 'Hold on, your DM is thinking about that move');
    return;
  }
  if (occupied) {
    showToast('That square is occupied', 'warn');
    rejectPlayer(c, 'That square is occupied');
    return;
  }
  // Movement budget: distance walked accumulates across the whole turn
  var from = mapState.tokens[c.id];
  var ways = from ? walkFrom(mapState, from, 1e9, whoWalks(c), combatants.filter(function(o) { return !isSecret(o, mapState); })) : {}, way = from ? ways[x + ',' + y] : 0;
  var fear = combatActive && from && tooScared(c, from, { x: x, y: y }); if (fear) { rejectPlayer(c, 'You\'re too frightened of ' + scaredOf(c).name + ' to go closer'); return; }
  if (way === undefined) { rejectPlayer(c, noWaySays(mapState, from, { x: x, y: y }, whoWalks(c), combatants.filter(function(o) { return !isSecret(o, mapState); }))); return; }
  if (!combatActive && !sure && (mapState.fog || []).indexOf(x + ',' + y) >= 0) { rejectPlayer(c, 'You can\'t see what\'s there yet'); return; }
  var dist = way;
  if (combatActive) {
    var tu = ensureTurnUsed(c);
    if (tu.movedFt + dist > speed) {
      showToast(c.name + ' only has ' + Math.max(0, speed - tu.movedFt) + ' ft of movement left', 'warn');
      rejectPlayer(c, 'Only ' + Math.max(0, speed - tu.movedFt) + ' ft of movement left');
      return;
    }
  }
  if (combatActive) snapshotBeforeAction(c.name + "'s move"); // strolling about between fights would only push real things off the undo list
  var goal = { x: x, y: y }, walked = from ? walkSteps(mapState, from, goal, whoWalks(c), combatants.filter(function(o) { return !isSecret(o, mapState); })) || [goal] : [goal], met = [], found = [], sprung = null;
  // Look around on the way. A hidden trap goes off underfoot; between fights they stop where something comes into view
  for (var st = 0; st < walked.length; st++) {
    var sq = walked[st], free = !combatants.some(function(o) { var p = o !== c && o.hp > 0 && mapState.tokens[o.id]; return p && p.x === sq.x && p.y === sq.y; }), trap = free && !fliesNow(c) && trapAt(sq);
    if (trap && (trap.secret || st === walked.length - 1)) { sprung = trap; goal = sq; break; }
    found = found.concat(spotTraps(c, sq)); if (combatActive) continue;
    var peek = carveFogAroundParty(c, [sq]); if (peek) met = met.concat(peek.met);
    if (free && (met.length || found.length)) { goal = sq; break; }
  }
  if (combatActive) ensureTurnUsed(c).movedFt += ways[goal.x + ',' + goal.y] || 0;
  mapState.tokens[c.id] = { x: goal.x, y: goal.y };
  if (from) checkOpportunityAttacks(c, from, goal);
  zoneWalk(c, from, walked.slice(0, walked.indexOf(goal) < 0 ? walked.length : walked.indexOf(goal) + 1));
  dragAlong(c, from); if (req.together && !combatActive) gatherRound(c);
  if (combatActive) carveFogAroundParty(c, walked);
  var saw = sayNames((met.length ? [sayWho(met, true)] : []).concat(found.map(function(p) { return 'a trap (' + low((TRAPS[p.kind] || TRAPS.darts).name) + ')'; })));
  if (saw) { rejectPlayer(c, cap(saw) + (found.length ? '. Tap it to take it apart.' : ''), 'You see something'); logCombat(c.name + ' spotted ' + saw, 'info'); }
  if (met.length) renderCombatants();
  if (sprung) { rejectPlayer(c, 'Something clicks under your foot', 'Uh oh'); fireTrap(sprung, c); }
  if (typeof renderMap === 'function') renderMap();
  if (combatActive) { logCombat(c.name + ' moved', 'info'); showToast(c.name + ' moved', 'info'); }
  if (window.cloudSave) window.cloudSave();
}

function trustedAction(c, name) {
  if (!name) return null;
  var pc = party.find(function(p) { return p.name === c.name; });
  var list = pc ? effectiveActions(pc).concat(c.actions || []) : (c.actions || []);
  var want = String(name).toLowerCase();
  // the request was cleaned on arrival, so compare against cleaned names too
  var is = function(x) { return x.name.toLowerCase() === want || cleanText(x.name, 400).toLowerCase() === want; };
  return list.find(is) || pc && bagWeapons(pc).find(is) || null;
}
function diceMax(expr) {
  var total = 0;
  String(expr || '').replace(/\s/g, '').replace(/([+-]?)(\d*)d(\d+)|([+-]\d+|^\d+$)/gi, function(m, sg, n, d, flat) {
    total += flat ? parseInt(flat, 10) : (parseInt(n, 10) || 1) * parseInt(d, 10); return '';
  });
  return Math.max(0, total);
}
function processPlayerCombatAction(req) {
  var attacker = combatants.find(function(x) { return x.id === req.combatantId; });
  var target = combatants.find(function(x) { return x.id === req.targetId; });
  if (!attacker || attacker.type !== 'ally') return;
  if (dmHolds === attacker.id) { rejectPlayer(attacker, 'Your DM is still deciding on the last one'); return; }
  if (!requireTurn(attacker)) return;
  // Never trust the numbers a phone sends: use the DM's own copy of that attack
  var a = trustedAction(attacker, (req.action || {}).name);
  if (!a) { rejectPlayer(attacker, "That isn't on your character sheet any more"); return; }
  if (target && charmedBy(attacker, target)) { rejectPlayer(attacker, 'You\'re charmed, and ' + target.name + ' is the last one you\'d hurt'); return; }
  var apart = target && bellyBetween(attacker, target, combatants); if (apart) { rejectPlayer(attacker, 'You can\'t reach ' + target.name + ': ' + apart); return; }
  if (a.draw) return askFair(attacker, drewTwice(attacker), function() { a = drawWeapon(attacker, heroOf(attacker), a); if (a) strikeWith(attacker, target, a, req); }, function() { rejectPlayer(attacker, 'You already drew a weapon this turn'); }, true);
  strikeWith(attacker, target, a, req);
}
function strikeWith(attacker, target, a, req, answered) {
  // Attacks: confirm the hit automatically, then the PLAYER rolls their own
  // damage on their phone. Heals and misses resolve straight away.
  if (a.kind !== 'heal' && !a.forcesSave && target) {
    // Economy pre-check so a blocked attack doesn't leave a dangling prompt —
    // if they can't attack, let resolveCombatAction reject + notify the player.
    var cost = a.cost === 'bonus' ? 'bonus' : 'action';
    var per = swingsWith(attacker, a);
    var tuE = ensureTurnUsed(attacker);
    var midSwing = per > 1 && (tuE.attacksMade || 0) > 0, gift = !answered && freeSwing(attacker, target, a); if (gift) a = Object.assign({}, a, { free: gift });
    if (combatActive && !a.free && a.cost !== 'legendary' && a.cost !== 'reaction' && !midSwing && !(a.flurry && tuE.flurry > 0) && !actionAvailable(attacker, cost)) {
      resolveCombatAction(attacker.id, target ? target.id : req.targetId, a, { roll: req.roll, source: 'player' });
      return;
    }
    if (req.extra && !answered) a = Object.assign({}, a, { rolled: addTableDice(attacker, 'attack', req.extra) });
    var hr = attackHitResult(attacker, target, a, req.roll);
    if (hr.hit && !answered && foeAnswers(attacker, target, a, hr.roll, hr.total, function(ok, other) { strikeWith(attacker, other || target, a, req, true); })) return;
    if (hr.hit) return rollsDamage(attacker, target, a, hr);
  }
  resolveCombatAction(attacker.id, target ? target.id : req.targetId, a, { roll: req.roll, source: 'player' });
}
// A hit: their phone asks for the damage
function rollsDamage(attacker, target, a, hr) {
      var tuE = ensureTurnUsed(attacker);
      window.pendingDamage = {
        id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()),
        combatantId: attacker.id, targetId: target.id, pcName: attacker.name, targetName: target.name,
        action: a, roll: hr.roll, crit: hr.crit,
        dice: critDiceFor(attacker, a, hr.crit), damageType: a.damageType || '', sneak: doubled(sneakDice(attacker, target, a, computeAttackContext(attacker, target, a)), hr.crit),
        riders: ridersFor(attacker, target, a, hr.crit)
      };
      if (a.fromItem && a.melee && hasGift(heroOf(attacker), 'savage') && !tuE.savage) { tuE.savage = true; window.pendingDamage.twice = true; }
      logCombat(attacker.name + (hr.crit ? ' crit ' : ' hit ') + target.name + ' with ' + a.name + ' and is rolling damage', 'info', hr.total + ' against AC ' + hr.effAC);
      if (window.cloudSaveNow) window.cloudSaveNow(); else if (window.cloudSave) window.cloudSave();
      showDamageWaitBar(attacker, target, hr.crit);
}

// Player rolled their damage on their phone
function processPlayerDamageRoll(req) {
  var pd = window.pendingDamage;
  if (!pd || pd.combatantId !== req.combatantId || (req.damageId && String(req.damageId) !== String(pd.id))) return;
  var bar = document.getElementById('damage-wait-bar'); if (bar) bar.remove();
  var amount = Math.max(0, Math.min(diceMax(pd.dice) + diceMax(pd.sneak), parseInt(req.damage) || 0)); // can't beat the dice
  window.pendingDamage = null;
  resolveCombatAction(pd.combatantId, pd.targetId, pd.action, { roll: pd.roll, source: 'player', damageRoll: amount, sneak: pd.sneak, riders: rolledRiders(pd.riders, req.extra) });
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// DM fallback bar while a player rolls their damage
function showDamageWaitBar(attacker, target, crit) {
  shut('damage-wait-bar');
  var bar = document.createElement('div');
  bar.id = 'damage-wait-bar'; bar.className = 'wait-bar';
  bar.innerHTML = '<div class="wait-row"><span><strong>' + esc(attacker.name) + '</strong> ' + (crit ? 'crits ' : 'hits ') + esc(target.name) + ' and is rolling damage' + phoneNote(attacker.name) + '</span>' +
    '<button class="btn btn-gold btn-sm" onclick="dmRollPendingDamage()">Roll for them</button><button class="btn btn-ghost btn-sm" onclick="shut(\'damage-wait-bar\')">Hide</button></div>';
  document.body.appendChild(bar);
}

function dmRollPendingDamage() {
  var pd = window.pendingDamage; if (!pd) return;
  var bar = document.getElementById('damage-wait-bar'); if (bar) bar.remove();
  var amount = rollDiceExpr(pd.dice).total + (pd.sneak ? rollDiceExpr(pd.sneak).total : 0);
  window.pendingDamage = null;
  resolveCombatAction(pd.combatantId, pd.targetId, pd.action, { roll: pd.roll, source: 'player', damageRoll: amount, sneak: pd.sneak, riders: pd.riders });
  if (window.cloudSaveNow) window.cloudSaveNow();
}

function processPlayerEndTurn(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || c.type !== 'ally' || !requireTurn(c)) return;
  if (!combatActive) return;
  logCombat(c.name + ' ended their turn', 'round');
  if (typeof nextTurn === 'function') nextTurn();
  if (window.cloudSave) window.cloudSave();
}

// ─── DM act-as: run any combatant's actions through the engine ─


function dmExecuteAction(attackerId, targetId, actionIdx) {
  var a = (window.__dmActActions || [])[actionIdx], c = byId(attackerId), t = byId(targetId); if (!a || !c) return;
  var p = (mapState.tokens || {})[attackerId], q = t && (mapState.tokens || {})[targetId], reach = Math.max(a.thrown || parseInt(a.range) || 5, farReach(a)), far = p && q && t !== c ? gapFt(p, q) : 0, broken = [];
  if (combatActive && far > reach) broken.push(t.name + ' is ' + far + ' ft away and ' + a.name + ' reaches ' + reach + ' ft.');
  else if (combatActive && far && wallIn(p, q)) broken.push('There\'s a wall between ' + c.name + ' and ' + t.name + '.');
  if (combatActive && whyNotThem(c, a, t)) broken.push(whyNotThem(c, a, t));
  askFair(c, broken, function() { shut('dm-act-modal'); dmDoAction(attackerId, targetId, a, actionIdx); });
}

function dmDoAction(attackerId, targetId, a, actionIdx) {
  if (a.forcesSave) return dmAimArea(attackerId, actionIdx, targetId);
  if (foeCastWaits(byId(attackerId), a, function() { dmDoAction(attackerId, targetId, a, actionIdx); })) return;
  if (a.kind !== 'heal' && sanctuaryAsks(byId(attackerId), byId(targetId), function() { dmDoAction(attackerId, targetId, a, actionIdx); })) return;
  if (a.kind === 'heal') {
    resolveCombatAction(attackerId, targetId, a, { roll: null, source: 'dm' });
    return;
  }
  var attacker = combatants.find(function(x) { return x.id === attackerId; });
  var target = combatants.find(function(x) { return x.id === targetId; });
  if (a.auto) return dmShowHitReveal(attackerId, targetId, actionIdx, 10); // Magic Missile never misses
  var ctx = (attacker && target) ? computeAttackContext(attacker, target, a) : { net: 0, notes: [] };
  requestRolls((attacker ? attacker.name : '?') + ', ' + a.name + ' on ' + (target ? target.name : '?'),
    [{ id: 'r', label: 'To hit', sub: [signed(a.bonus)].concat(ctx.notes).join(', '), adv: ctx.net }].concat(imageRow(target)),
    function(results, auto) {
      if (imageSettles(attacker, target, a, results)) return;
      dmShowHitReveal(attackerId, targetId, actionIdx, results.r, auto);
    });
}

// Shared hit math (no side effects) — used by the DM reveal and player damage routing
function attackHitResult(attacker, target, a, roll) {
  var ctx = computeAttackContext(attacker, target, a);
  roll = Math.max(1, Math.min(20, parseInt(roll) || 1));
  var condMod = conditionAttackMod(attacker) + (a.rolled || 0); // rolled: Bless and the like, on real dice
  var bonus = (parseInt(a.bonus) || 0) + condMod;
  var total = roll + bonus;
  var effAC = (target.ac || 10) + conditionACMod(target) + guardAC(attacker, target) + (ctx.cover ? ctx.cover.n : 0);
  var hit = a.auto || roll === 20 ? true : roll === 1 ? false : total >= effAC;
  var wouldCrit = hit && !a.auto && (roll >= critsOn(attacker, target, parseInt(a.critRange) || 20) || ctx.autoCrit);
  return { spoiled: !hit && ctx.cover && roll > 1 && total >= effAC - ctx.cover.n ? ctx.cover.why : '', ctx: ctx, roll: roll, bonus: bonus, condMod: condMod, total: total, effAC: effAC, hit: hit,
    crit: wouldCrit && !target.critImmune, critBlocked: wouldCrit && !!target.critImmune };
}
function critDiceExpr(dice, crit) {
  if (!crit) return dice || '1d6';
  var m = String(dice || '1d6').match(/^(\d*)d(\d+)(.*)$/i);
  return m ? (((parseInt(m[1]) || 1) * 2) + 'd' + m[2] + (m[3] || '')) : (dice || '1d6');
}

function doubled(dice, crit) { return dice && crit ? critDiceExpr(dice, true) : dice || ''; }

// Two-step attack: reveal HIT/MISS (neutral until it lands), then roll damage.
// auto: the app rolled the hit, so it rolls the damage into the box as well
function dmShowHitReveal(attackerId, targetId, actionIdx, roll, auto) {
  var a = (window.__dmActActions || [])[actionIdx];
  var attacker = combatants.find(function(x) { return x.id === attackerId; });
  var target = combatants.find(function(x) { return x.id === targetId; });
  if (!a || !attacker || !target) return;
  var hr = attackHitResult(attacker, target, a, roll);
  popup('dm-hit-modal', 380, 2700, '<div style="text-align:center;"><div>' + esc(attacker.name) + ', ' + esc(a.name) + ' on ' + esc(target.name) + '</div>' +
    '<div class="note">' + (a.auto ? 'Always hits' : hr.roll + ' ' + signed(hr.bonus) + ' is <b>' + hr.total + '</b> against AC ' + hr.effAC) + '</div>' +
    '<div id="dm-hit-verdict">&nbsp;</div><div id="dm-hit-body"></div></div>', function() {});
  // A beat of not knowing, then the answer
  setTimeout(function() {
    var v = document.getElementById('dm-hit-verdict');
    if (!v) return;
    v.textContent = hr.crit ? 'Critical hit' : hr.hit ? 'Hit' : 'Miss';
    v.className = hr.crit ? 'crit' : hr.hit ? 'hit' : 'miss';
    if (hr.hit && a.noDamage) { // a web or a net: no damage to roll
      document.getElementById('dm-hit-body').innerHTML = '<button class="btn btn-gold" onclick="shut(\'dm-hit-modal\');resolveCombatAction(' + attackerId + ',' + targetId + ',window.__dmActActions[' + actionIdx + '],{roll:' + hr.roll + ',source:\'dm\',damageRoll:0});dmNextAttack(' + attackerId + ')">' + (a.applyCondition ? esc(target.name) + ' is ' + low(a.applyCondition) : 'OK') + '</button>';
      document.querySelector('#dm-hit-body button').focus(); return;
    }
    if (hr.hit) return dmShowDamageStep(attackerId, targetId, actionIdx, hr.roll, hr.crit, auto);
    document.getElementById('dm-hit-body').innerHTML = '<button class="btn btn-gold" onclick="shut(\'dm-hit-modal\');dmNextAttack(' + attackerId + ')">OK</button>';
    document.querySelector('#dm-hit-body button').focus();
    resolveCombatAction(attackerId, targetId, a, { roll: hr.roll, source: 'dm' });
  }, 400);
}
// Multiattack: straight back to the menu while there are attacks left in the action
function dmNextAttack(attackerId) {
  var c = combatants.find(function(x) { return x.id === attackerId; }), made = c && c.turnUsed && c.turnUsed.attacksMade;
  if (combatActive && c && c.hp > 0 && combatants[currentTurn] === c && made && made < attacksPerActionFor(c) || combatActive && c && c.hp > 0 && combatants[currentTurn] === c && bitesAgain(c).length) dmOpenActMenu(attackerId);
}

// The damage-roll step: enter it, or animated auto-roll for suspense.
// The extra dice this hit brings, only to say so: asking uses them up, so the turn is put back as it was
function ridersToCome(c, t, a, crit) {
  if (!c || !t) return ''; var was = JSON.stringify(c), list = ridersFor(c, t, a, crit), tu = JSON.parse(was).turnUsed; if (tu) c.turnUsed = tu; else delete c.turnUsed;
  return list.map(function(r) { return r.dice + (r.type ? ' ' + low(r.type) : '') + (r.label ? ' (' + r.label + ')' : ''); }).join(', ');
}
function dmShowDamageStep(attackerId, targetId, actionIdx, roll, crit, auto) {
  var a = (window.__dmActActions || [])[actionIdx], body = document.getElementById('dm-hit-body');
  if (!a || !body) return;
  var dice = critDiceFor(combatants.find(function(x) { return x.id === attackerId; }), a, crit);
  var more = ridersToCome(byId(attackerId), byId(targetId), a, crit);
  body.innerHTML = '<div>Roll <b>' + esc(dice) + '</b>' + (crit ? ', dice doubled' : '') + '</div>' + (more ? '<div class="note">The app adds ' + esc(more) + '</div>' : '') +
    '<div class="fold-row mt-2" style="justify-content:center;align-items:center;"><input id="dm-dmg-input" type="number" min="0" aria-label="Damage" style="flex:0 0 110px;font-size:28px;text-align:center;">' +
    '<button class="btn btn-ghost" onclick="dmDamageAuto(\'' + dice.replace(/[^\dd+\- ]/gi, '') + '\')">Roll for me</button></div>' +
    '<button class="btn btn-gold mt-3" onclick="dmDamageApply(' + attackerId + ',' + targetId + ',' + actionIdx + ',' + roll + ')">Deal the damage</button>' + (grabDC(byId(attackerId), a, byId(targetId)) ? '<button class="btn btn-ghost mt-3" style="margin-left:8px;" onclick="dmGrabInstead(' + attackerId + ',' + targetId + ',' + actionIdx + ',' + roll + ')">Grab instead</button>' : '');
  var inp = document.getElementById('dm-dmg-input');
  inp.focus(); inp.addEventListener('keydown', function(e) { if (e.key === 'Enter') dmDamageApply(attackerId, targetId, actionIdx, roll); });
  if (auto) dmDamageAuto(dice.replace(/[^\dd+\- ]/gi, ''));
}

function dmDamageAuto(diceExpr) {
  var input = document.getElementById('dm-dmg-input'), total = rollDiceExpr(diceExpr).total, n = 0;
  input.dataset.total = total; // what it will land on, in case they don't wait for it
  input.oninput = function() { delete input.dataset.total; };
  (function spin() {
    if (!input.isConnected || !input.dataset.total) return;
    input.value = ++n >= 8 ? total : Math.max(1, Math.floor(Math.random() * (total + 6)));
    if (n < 8) setTimeout(spin, 25 + n * 12); else { delete input.dataset.total; input.focus(); }
  })();
}

function dmDamageApply(attackerId, targetId, actionIdx, roll) {
  var a = (window.__dmActActions || [])[actionIdx];
  var input = document.getElementById('dm-dmg-input');
  var dmgVal = input ? parseInt(input.dataset.total || input.value) : NaN;
  var m = document.getElementById('dm-hit-modal');
  if (m) m.remove();
  if (!a) return;
  var opts = { roll: roll, source: 'dm' };
  if (!isNaN(dmgVal)) opts.damageRoll = dmgVal; // else resolveCombatAction rolls it
  resolveCombatAction(attackerId, targetId, a, opts);
  dmNextAttack(attackerId);
}

// ─── Monster tactics hint ────────────────────────────────────


// ─── Damage type inference from action names ─────────────────
// "Fireball" → fire, "Longsword" → slashing, etc. Used when no
// explicit type is set, so attacks Just Work.
var DMG_TYPE_HINTS = [
  [/fire|flame|burn|scorch|ember|inferno|meteor/i, 'fire'],
  [/frost|ice|cold|freez|blizzard|chill/i, 'cold'],
  [/lightning|shock|storm|bolt(?!.*cross)/i, 'lightning'],
  [/thunder|boom|sonic/i, 'thunder'],
  [/poison|venom|toxi/i, 'poison'],
  [/acid|corro|melt/i, 'acid'],
  [/necro|drain|wither|blight|shadow/i, 'necrotic'],
  [/radiant|holy|smite|sacred|divine|sunbeam/i, 'radiant'],
  [/psychic|mind|psi/i, 'psychic'],
  [/force|magic missile|eldritch/i, 'force'],
  [/sword|blade|scimitar|axe|slash|claw|scythe|glaive|halberd/i, 'slashing'],
  [/bow|arrow|dagger|spear|pierc|rapier|bite|sting|javelin|lance|pike|trident|dart|crossbow|shortsword|stab|fang/i, 'piercing'],
  [/club|mace|hammer|maul|slam|staff|fist|punch|flail|bludgeon|smash/i, 'bludgeoning']
];

function inferDamageType(name) {
  var n = String(name || '');
  for (var i = 0; i < DMG_TYPE_HINTS.length; i++) {
    if (DMG_TYPE_HINTS[i][0].test(n)) return DMG_TYPE_HINTS[i][1];
  }
  return '';
}

// ─── Player self-registration from the Player View ───────────
// A hero swaps which spells they know or have ready. Spells from anywhere else (items, homebrew, the DM) stay
function processPlayerSetSpells(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; }), c = pc && combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); if (!pc || !Array.isArray(req.names)) return;
  if (combatActive && c) { rejectPlayer(c, 'Change your spells after the fight'); return; }
  var h = halfOf(pc, String(req.cls || '')) || halves(pc)[0], two = halves(pc).length > 1, L = heroLimits(heroChoices(h)), can = classSpells(h, L.top), left = [L.cantrips, L.spells], had = pc.spells || [], by = function(n) { return had.find(function(s) { return low(s.name) === low(n); }); };
  var names = req.names.map(String), pick = can.filter(function(n) { return names.some(function(m) { return low(cleanText(n, 400)) === low(m); }) && left[spellLevel(n) ? 1 : 0]-- > 0; });
  snapshotBeforeAction(pc.name + '\'s spells');
  pc.spells = had.filter(function(s) { return two && whose(pc, s) !== h.cls || !can.some(function(n) { return low(n) === low(s.name); }); });
  pc.spells = pc.spells.concat(pick.filter(function(n) { return !pc.spells.some(function(s) { return low(s.name) === low(n); }); }).map(function(n) { return Object.assign({}, by(n) || findSpell(n), two ? { of: h.cls } : {}); }));
  savePartyStorage(); renderParty(); showToast(pc.name + ' changed their spells', 'info'); if (window.cloudSaveNow) window.cloudSaveNow();
}
function processPlayerAddCharacter(req) {
  var ch = req.character || {};
  var name = String(ch.name || '').trim().slice(0, 40);
  if (!name) return;
  if (party.some(function(p) { return p.name.toLowerCase() === name.toLowerCase(); })) {
    showToast('Someone tried to join as ' + name + ', but there already is one', 'warn');
    return;
  }
  var clamp = function(v, lo, hi, dflt) { v = parseInt(v); return isNaN(v) ? dflt : Math.max(lo, Math.min(hi, v)); };
  var pc = {
    id: typeof uniqueId === 'function' ? uniqueId() : Date.now(),
    name: name,
    player: String(ch.player || '').trim().slice(0, 40),
    cls: ['Barbarian','Bard','Cleric','Druid','Fighter','Monk','Paladin','Ranger','Rogue','Sorcerer','Warlock','Wizard','Other'].indexOf(ch.cls) >= 0 ? ch.cls : 'Other',
    race: String(ch.race || '').trim().slice(0, 30),
    level: clamp(ch.level, 1, 20, 1),
    maxhp: clamp(ch.maxhp, 1, 999, 10),
    ac: clamp(ch.ac, 1, 30, 10),
    initBonus: clamp(ch.initBonus, -5, 15, 0),
    speed: clamp(ch.speed, 0, 120, 30),
    str: clamp(ch.str, 1, 30, 10), dex: clamp(ch.dex, 1, 30, 10), con: clamp(ch.con, 1, 30, 10),
    int: clamp(ch.int, 1, 30, 10), wis: clamp(ch.wis, 1, 30, 10), cha: clamp(ch.cha, 1, 30, 10),
    moves: '',
    actions: [],
    skills: {},
    spellSlots: typeof getDefaultSlots === 'function' ? getDefaultSlots(ch.cls, clamp(ch.level, 1, 20, 1)) : []
  };
  if (ch.roll) pc = buildHero(Object.assign({}, ch, { name: name })); // made step by step (newhero.js)
  party.push(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  showToast(name + ' joined the party' + (pc.player ? ', played by ' + pc.player : ''), 'success');
  logCombat(name + ' joined the party', 'info');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// ─── DM-side 5-10-5 distance (same math as the player view) ──
function dmDistFt(a, b) {
  var dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  var diag = Math.min(dx, dy), straight = Math.max(dx, dy) - diag;
  return straight * 5 + diag * 5 + Math.floor(diag / 2) * 5;
}

// How far apart two creatures are, the drop into the gorge included
function gapFt(a, b) { return Math.max(dmDistFt(a, b), gorgeDrop(mapState, liveScene(), a, b), Math.abs((a.up || 0) - (b.up || 0))); }
function wallIn(a, b) { return wallBetween(mapState, a, b, (liveScene() || {}).step); }
function whoWalks(c) { return Object.assign({}, c, { nimble: raceTraits(heroOf(c) || {}).indexOf('Halfling Nimbleness') >= 0, ease: easeOf(c) }); }

// ─── Player-entered death saves (private: that player + DM) ──
function showDeathBar() {
  var c = combatActive && combatants[currentTurn], bar = document.getElementById('death-wait-bar');
  if (!c || c.type !== 'ally' || c.hp > 0 || c.isDead || (c.conditions || []).indexOf('Stable') >= 0 || (c.turnUsed || {}).deathRolled) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'death-wait-bar'; bar.className = 'wait-bar'; document.body.appendChild(bar); }
  bar.innerHTML = '<div class="wait-row"><span><strong>' + esc(c.name) + '</strong> is dying and rolls a death save' + phoneNote(c.name) + '</span><button class="btn btn-gold btn-sm" onclick="dmDeathSave(' + c.id + ')">Roll for them</button></div>';
}
function dmDeathSave(id) {
  var c = byId(id); if (!c) return;
  requestRolls(c.name + ' is dying', [{ id: 'r', label: 'Death save', sub: '10 or more is good', adv: 0 }], function(r) { snapshotBeforeAction(c.name + "'s death save"); applyDeathSaveRoll(c, r.r); renderCombatants(); syncCombatState(); });
}
function applyDeathSaveRoll(c, roll) {
  if (combatActive) { ensureTurnUsed(c).deathRolled = true; showDeathBar(); }
  if (roll === 20) {
    c.hp = 1;
    c.deathSuccess = 0; c.deathFail = 0;
    c.conditions = (c.conditions || []).filter(function(x) { return x !== 'Unconscious'; });
    logCombat(c.name + ' rolled a 20 on a death save and is back up with 1 HP', 'heal');
    showToast(c.name + ' rolled a 20 and is back up', 'success');
  } else if (roll === 1) {
    c.deathFail = (c.deathFail || 0) + 2;
    logCombat(c.name + ' rolled a 1 on a death save. That counts as two failures', 'damage');
  } else if (roll >= 10) {
    c.deathSuccess = (c.deathSuccess || 0) + 1;
    logCombat(c.name + ' passed a death save', 'info', 'Rolled ' + roll);
  } else {
    c.deathFail = (c.deathFail || 0) + 1;
    logCombat(c.name + ' failed a death save', 'damage', 'Rolled ' + roll);
  }
  if (c.deathSuccess >= 3) {
    c.conditions = (c.conditions || []).filter(function(x) { return x !== 'Unconscious'; });
    if (c.conditions.indexOf('Stable') < 0) c.conditions.push('Stable');
    c.deathSuccess = 0; c.deathFail = 0;
    logCombat(c.name + ' is stable', 'heal');
    showToast(c.name + ' is stable', 'success');
  } else if (c.deathFail >= 3) {
    c.isDead = true;
    logCombat(c.name + ' died', 'damage');
    showToast(c.name + ' died', 'danger');
  }
}

function processPlayerDeathSave(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || c.type !== 'ally' || c.hp > 0 || combatActive && (c.turnUsed || {}).deathRolled) return; // the DM was quicker
  var roll = Math.max(1, Math.min(20, parseInt(req.roll) || 1));
  snapshotBeforeAction(c.name + "'s death save");
  applyDeathSaveRoll(c, roll);
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Toggleable class features (Rage / Reckless / Dodge) ────
function featureCost(c, req) {
  if (req.asBonus && req.feature === 'Dash' && (fx(c, 'quick') || spirit(c, 'eagle'))) return 'bonus';
  return req.asBonus && CUNNING[req.feature] && hasCunningAction(party.find(function(p) { return p.name === c.name; })) ? 'bonus' : FEATURE_TOGGLES[req.feature].cost;
}
function processToggleFeature(req, costs) { // costs: a monk pays Dodge or Dash with ki and the bonus action; true when it worked
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  var ft = FEATURE_TOGGLES[req.feature];
  if (!c || c.type !== 'ally' || !ft || !Object.prototype.hasOwnProperty.call(FEATURE_TOGGLES, req.feature)) return;
  if (ft.instant === 'secondWind') {
    if (!requireTurn(c)) return;
    if (!usesLeft(heroOf(c), 'wind')) { showToast(c.name + ' has no Second Wind left until a rest', 'warn'); rejectPlayer(c, 'Second Wind comes back on a rest'); return; }
    if (combatActive && !actionAvailable(c, 'bonus')) { showToast(c.name + ' has used their bonus action', 'warn'); rejectPlayer(c, 'Already used your bonus action'); return; }
    var swPc = party.find(function(p) { return p.name === c.name; });
    var heal = (parseInt(req.roll) > 0 ? Math.min(10, parseInt(req.roll)) : rollDiceExpr('1d10').total) + (swPc ? heroLv(swPc, 'Fighter') : 1);
    var prevSW = c.hp;
    healCreature(c, heal);
    spendUse(swPc, 'wind');
    if (combatActive) spendActionFor(c, 'bonus');
    logCombat(c.name + ' used Second Wind and healed ' + (c.hp - prevSW), 'heal', prevSW + ' to ' + c.hp + ' HP');
    showToast(c.name + ' healed ' + (c.hp - prevSW), 'success');
    window.lastActionResult = { id: Date.now(), kind: 'heal', attacker: c.name, target: c.name, actionName: 'Second Wind', amount: c.hp - prevSW, hit: true, notes: [], ts: new Date().toISOString() };
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
    return;
  }
  if (ft.instant === 'dash') {
    if (!requireTurn(c)) return;
    var canDash = combatantCanAct(c); if (!canDash.ok) { rejectPlayer(c, 'You can\'t dash: ' + low(canDash.reason)); return; }
    var dashCost = costs || featureCost(c, req);
    if (combatActive && !actionAvailable(c, dashCost)) { rejectPlayer(c, 'Already used your ' + dashCost + ' this turn'); return; }
    snapshotBeforeAction(c.name + "'s Dash");
    if (combatActive) spendActionFor(c, dashCost);
    ensureTurnUsed(c).dashed = (Number(ensureTurnUsed(c).dashed) || 0) + 1;
    logCombat(c.name + ' is dashing', 'info');
    showToast(c.name + ' is dashing', 'info');
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
    return true;
  }
  // Instant features (Action Surge): grant now, no stance
  if (ft.instant === 'extraAction') {
    if (!requireTurn(c)) return;
    if (!usesLeft(heroOf(c), 'surge')) { showToast(c.name + ' has no Action Surge left until a rest', 'warn'); rejectPlayer(c, 'Action Surge comes back on a rest'); return; }
    spendUse(heroOf(c), 'surge');
    c._surgeExtra = (c._surgeExtra || 0) + 1;
    logCombat(c.name + ' used Action Surge and gets another action', 'round');
    showToast(c.name + ' gets another action', 'success');
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
    return;
  }
  c.conditions = c.conditions || [];
  var active = c.conditions.indexOf(ft.condition) >= 0;

  if (active) {
    // Turning off is always free
    c.conditions = c.conditions.filter(function(x) { return x !== ft.condition; });
    logCombat(c.name + ' stopped using ' + req.feature, 'info');
    showToast(c.name + ' stopped using ' + req.feature, 'info');
  } else {
    if (!requireTurn(c)) return;
    var can = combatantCanAct(c);
    if (!can.ok) { showToast(c.name + ' can\'t use ' + req.feature + ': ' + low(can.reason), 'warn'); return; }
    var cost = costs || featureCost(c, req);
    if (req.feature === 'Rage' && !usesLeft(heroOf(c), 'rage')) { showToast(c.name + ' has no Rage left until a long rest', 'warn'); rejectPlayer(c, 'No Rage left. It comes back on a long rest'); return; }
    if (combatActive && cost !== 'free') {
      if (!actionAvailable(c, cost)) {
        showToast(c.name + ' already used their ' + cost + ' this turn', 'warn');
        rejectPlayer(c, 'Already used your ' + cost + ' this turn');
        return;
      }
      if (req.feature !== 'Hide') spendActionFor(c, cost);
    }
    if (req.feature === 'Hide') { tryHide(c, cost); return true; }
    c.conditions.push(ft.condition); if (req.feature === 'Rage') spendUse(heroOf(c), 'rage');
    logCombat(c.name + ' used ' + req.feature, 'info');
    showToast(c.name + ' used ' + req.feature, 'success');
  }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
  return true;
}

// ============================================================
// INVENTORY & EQUIPMENT — items shape stats, weapons make actions
// ============================================================
var ITEM_PRESETS = {
  'torch':          { slot: 'light',  lightFt: 20 },
  'lantern':        { slot: 'light',  lightFt: 30 },
  'hooded lantern': { slot: 'light',  lightFt: 30 },
  'candle':         { slot: 'light',  lightFt: 5 },
  'shield':         { slot: 'shield', acBonus: 2 },
  'leather armor':  { slot: 'armor',  acBonus: 1 },
  'studded leather':{ slot: 'armor',  acBonus: 2 },
  'hide armor':     { slot: 'armor',  acBonus: 2 },
  'chain shirt':    { slot: 'armor',  acBonus: 3 },
  'scale mail':     { slot: 'armor',  acBonus: 4 },
  'breastplate':    { slot: 'armor',  acBonus: 4 },
  'half plate':     { slot: 'armor',  acBonus: 5 },
  'chain mail':     { slot: 'armor',  acBonus: 6 },
  'plate':          { slot: 'armor',  acBonus: 8 },
  'plate armor':    { slot: 'armor',  acBonus: 8 },
  'potion of healing':          { slot: 'potion', healDice: '2d4+2' },
  'potion of greater healing':  { slot: 'potion', healDice: '4d4+4' },
  'potion of superior healing': { slot: 'potion', healDice: '8d4+8' },
  'potion of supreme healing':  { slot: 'potion', healDice: '10d4+20' },
  'antitoxin':                  { slot: 'potion', buff: 'Antitoxin' },
  'healing potion':             { slot: 'potion', healDice: '2d4+2' },
  'arrows':         { slot: 'ammo' },
  'arrow':          { slot: 'ammo' },
  'bolts':          { slot: 'ammo' },
  'crossbow bolts': { slot: 'ammo' },
  'sling bullets':  { slot: 'ammo' },
  'padded armor':   { slot: 'armor',  acBonus: 1 },
  'studded leather armor': { slot: 'armor', acBonus: 2 },
  'ring mail':      { slot: 'armor',  acBonus: 4 },
  'splint':         { slot: 'armor',  acBonus: 7 },
  'splint armor':   { slot: 'armor',  acBonus: 7 },
  'wooden shield':  { slot: 'shield', acBonus: 2 },
  'club':           { slot: 'weapon', dice: '1d4', range: 5,  damageType: 'bludgeoning' },
  'greatclub':      { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'bludgeoning' },
  'javelin':        { slot: 'weapon', dice: '1d6', range: 30, damageType: 'piercing' },
  'light hammer':   { slot: 'weapon', dice: '1d4', range: 20, damageType: 'bludgeoning' },
  'sickle':         { slot: 'weapon', dice: '1d4', range: 5,  damageType: 'slashing' },
  'dart':           { slot: 'weapon', dice: '1d4', range: 20, damageType: 'piercing' },
  'sling':          { slot: 'weapon', dice: '1d4', range: 30, damageType: 'bludgeoning' },
  'flail':          { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'bludgeoning' },
  'glaive':         { slot: 'weapon', dice: '1d10', range: 10, damageType: 'slashing' },
  'halberd':        { slot: 'weapon', dice: '1d10', range: 10, damageType: 'slashing' },
  'pike':           { slot: 'weapon', dice: '1d10', range: 10, damageType: 'piercing' },
  'lance':          { slot: 'weapon', dice: '1d12', range: 10, damageType: 'piercing' },
  'maul':           { slot: 'weapon', dice: '2d6', range: 5,  damageType: 'bludgeoning' },
  'morningstar':    { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'piercing' },
  'scimitar':       { slot: 'weapon', dice: '1d6', range: 5,  damageType: 'slashing' },
  'trident':        { slot: 'weapon', dice: '1d6', range: 20, damageType: 'piercing' },
  'war pick':       { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'piercing' },
  'whip':           { slot: 'weapon', dice: '1d4', range: 10, damageType: 'slashing' },
  'hand crossbow':  { slot: 'weapon', dice: '1d6', range: 30, damageType: 'piercing' },
  'heavy crossbow': { slot: 'weapon', dice: '1d10', range: 100, damageType: 'piercing' },
  'dagger':         { slot: 'weapon', dice: '1d4', range: 20, damageType: 'piercing' },
  'shortsword':     { slot: 'weapon', dice: '1d6', range: 5,  damageType: 'piercing' },
  'longsword':      { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'slashing' },
  'greatsword':     { slot: 'weapon', dice: '2d6', range: 5,  damageType: 'slashing' },
  'greataxe':       { slot: 'weapon', dice: '1d12', range: 5, damageType: 'slashing' },
  'handaxe':        { slot: 'weapon', dice: '1d6', range: 20, damageType: 'slashing' },
  'battleaxe':      { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'slashing' },
  'warhammer':      { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'bludgeoning' },
  'mace':           { slot: 'weapon', dice: '1d6', range: 5,  damageType: 'bludgeoning' },
  'quarterstaff':   { slot: 'weapon', dice: '1d6', range: 5,  damageType: 'bludgeoning' },
  'spear':          { slot: 'weapon', dice: '1d6', range: 20, damageType: 'piercing' },
  'rapier':         { slot: 'weapon', dice: '1d8', range: 5,  damageType: 'piercing' },
  'shortbow':       { slot: 'weapon', dice: '1d6', range: 80, damageType: 'piercing' },
  'longbow':        { slot: 'weapon', dice: '1d8', range: 150, damageType: 'piercing' },
  'light crossbow': { slot: 'weapon', dice: '1d8', range: 80, damageType: 'piercing' },
  'crossbow':       { slot: 'weapon', dice: '1d8', range: 80, damageType: 'piercing' }
};

function itemPresetFor(name) {
  return ITEM_PRESETS[String(name || '').trim().toLowerCase()] || null;
}

// ── Magic weapons (+1/+2/+3) ─────────────────────────────────
// A magic weapon's bonus adds to BOTH the attack roll and the damage roll
// (5e: "you have a +X bonus to attack and damage rolls made with this weapon").
// We read it from an explicit item.magicBonus (a DM can set any value) or parse
// a "+1".."+3" token from the item's name, so it works for loot, grants, and
// hand-typed items alike.
function weaponMagicBonus(item) {
  if (item && typeof item.magicBonus === 'number') return item.magicBonus;
  var m = String((item && item.name) || '').match(/\+\s*([1-9])\b/);
  return m ? parseInt(m[1], 10) : 0;
}

// Find the base-weapon preset behind a name, tolerating magic prefixes/suffixes
// so "+1 Longsword", "Longsword +2", and "Flame Tongue Longsword" all resolve to
// the longsword's dice/range/damage type. Longest key first so "shortsword" wins
// over any shorter partial.
var WEAPON_PRESET_KEYS = null;
function baseWeaponPreset(name) {
  var n = String(name || '').toLowerCase().replace(/[+-]\s*\d+/g, ' ').replace(/\s+/g, ' ').trim();
  if (ITEM_PRESETS[n] && ITEM_PRESETS[n].slot === 'weapon') return ITEM_PRESETS[n];
  if (!WEAPON_PRESET_KEYS) {
    WEAPON_PRESET_KEYS = Object.keys(ITEM_PRESETS)
      .filter(function(k) { return ITEM_PRESETS[k].slot === 'weapon'; })
      .sort(function(a, b) { return b.length - a.length; });
  }
  for (var i = 0; i < WEAPON_PRESET_KEYS.length; i++) {
    if (n.indexOf(WEAPON_PRESET_KEYS[i]) >= 0) return ITEM_PRESETS[WEAPON_PRESET_KEYS[i]];
  }
  return null;
}

// Fill in a weapon item's combat stats (dice/range/damageType/magicBonus) from
// its name without clobbering values a DM set by hand. Idempotent — safe to call
// on every equip/recompute. Ensures the +X and the correct base dice reach the
// player-view snapshot too (player-view reads item.dice / item.magicBonus).
// aggressive=true (used only by the one-time migration) also corrects the old
// blanket "1d6" default when the name clearly names a bigger base weapon —
// e.g. a "+1 Longsword" saved as 1d6 becomes 1d8. It never overrides dice that
// already differ from that default (a DM's hand-set custom die is preserved).
// A wand with a power is for casting with, not for hitting people
function isWand(it) { return /\bwand\b/i.test(it.name || '') && !!(it.grantSpell || it.grantAction); }
function hydrateWeaponStats(item, aggressive) {
  if (!item || item.slot !== 'weapon' || isWand(item)) return item;
  var preset = baseWeaponPreset(item.name);
  if (preset) {
    if (!item.dice || (aggressive && item.dice === '1d6' && preset.dice !== '1d6')) item.dice = preset.dice;
    if (item.range == null) item.range = preset.range;
    if (!item.damageType) item.damageType = preset.damageType;
  }
  if (!item.dice) item.dice = '1d6';
  if (item.range == null) item.range = 5;
  if (!item.damageType) item.damageType = (typeof inferDamageType === 'function' ? inferDamageType(item.name) : '') || 'bludgeoning';
  var b = weaponMagicBonus(item);
  if (b && item.magicBonus == null) item.magicBonus = b;
  return item;
}

// Guess a slot from an item's name so loot/grants arrive in the right category
// Any name that maps to a body slot in bodySlotFor should also be caught here
var WEARABLE_NAME_RE = /cloak|cape|mantle|shawl|\bring\b|amulet|necklace|pendant|periapt|medallion|torc|scarab|brooch|talisman|locket|choker|collar|goggles|lenses|spectacles|eyepatch|monocle|helm|helmet|crown|circlet|diadem|tiara|coronet|headband|hood|mask|\bhat\b|\bcap\b|veil|mitre|bracers|bracer|bracelet|bangle|vambrace|armlet|wristband|wristguard|gloves|glove|gauntlet|mittens|robe|tunic|shirt|vestment|\bvest\b|doublet|jerkin|blouse|chemise|surcoat|tabard|belt|girdle|sash|waistband|pants|trousers|leggings|legging|breeches|\bkilt\b|skirt|greaves|legguards|chausses|culottes|boots|\bboot\b|shoes|sandals|slippers|footwraps/i;
var WEAPON_NAME_RE = /sword|axe|bow|dagger|mace|hammer|spear|blade|staff|wand|whip|flail|crossbow|halberd|glaive|scimitar|rapier|club|maul|javelin|sling|trident|scythe|pike|morningstar/i;
// Which body slot a wearable occupies — so you can't wear two cloaks at once
// (but you can wear a cloak + amulet + 2 rings + boots simultaneously).
function bodySlotFor(item) {
  if (item && item.bodySlot) return item.bodySlot;
  var n = String((item && item.name) || item || '');
  if (/\bring\b/i.test(n)) return 'ring';                                                     // up to 8
  if (/cloak|cape|mantle|shawl/i.test(n)) return 'back';
  if (/amulet|necklace|pendant|periapt|medallion|torc|scarab|brooch|talisman|locket|choker|collar/i.test(n)) return 'neck';
  if (/goggles|lenses|spectacles|eyepatch|monocle|\beyes? of\b/i.test(n)) return 'eyes';
  if (/helm|helmet|crown|circlet|diadem|tiara|coronet|headband|hood|mask|\bhat\b|\bcap\b|veil|mitre/i.test(n)) return 'head';
  if (/bracelet|bangle|wristband/i.test(n)) return 'wrists';                                   // two allowed
  if (/bracers|bracer|vambrace|armlet|wristguard/i.test(n)) return 'arms';
  if (/gloves|glove|gauntlet|mittens/i.test(n)) return 'hands';
  if (/robe|tunic|shirt|vestment|\bvest\b|doublet|jerkin|blouse|chemise|surcoat|tabard/i.test(n)) return 'torso';
  if (/belt|girdle|sash|waistband/i.test(n)) return 'waist';
  if (/pants|trousers|leggings|legging|breeches|\bkilt\b|skirt|greaves|legguards|chausses|culottes/i.test(n)) return 'legs';
  if (/boots|\bboot\b|shoes|sandals|slippers|footwraps/i.test(n)) return 'feet';
  return 'trinket';                                                                            // generic wondrous item
}

// Body armor — worn on the torso (one at a time). Checked before clothing so
// "Chain Shirt" / "Scale Mail" file as armor, while "Silk Shirt" stays clothing.
var ARMOR_NAME_RE = /\barmou?r\b|padded|studded leather|leather armou?r|hide armou?r|chain shirt|chainshirt|scale mail|breastplate|half.?plate|ring mail|chain.?mail|splint|banded|brigandine|lamellar|cuirass|gambeson|\bplate\b|\bmail\b/i;
function inferItemSlot(name) {
  var n = String(name || '');
  var preset = itemPresetFor(n);
  if (preset && preset.slot) return preset.slot;
  if (/potion|elixir|philter|oil of/i.test(n)) return 'potion';
  if (/shield/i.test(n)) return 'shield';
  if (ARMOR_NAME_RE.test(n)) return 'armor';        // body armor → torso group
  if (WEARABLE_NAME_RE.test(n)) return 'wearable';
  if (WEAPON_NAME_RE.test(n)) return 'weapon';
  if (/torch|lantern|candle|lamp/i.test(n)) return 'light';
  if (/arrow|bolt|bullet|ammunition|dart/i.test(n)) return 'ammo';
  return 'gear';
}

// Effective AC = base AC + everything equipped (armor, shield, magic items)
function effectiveAC(pc) {
  if (pc.shape) return pc.shape.ac;
  return baseAC(pc) + (typeof equipmentMods === 'function' ? equipmentMods(pc).ac : 0) + (wornArmor(pc) && (pc.features || []).indexOf('Defense') >= 0 ? 1 : 0) - (pc.inventory || []).reduce(function(n, i) { return n + (i.equipped && (i.slot === 'armor' || i.slot === 'shield') && i.rust || 0); }, 0) + (hasGift(pc, 'twin') && (pc.inventory || []).filter(function(i) { return i.equipped && i.slot === 'weapon' && (i.range || 5) <= 20; }).length > 1 ? 1 : 0);
}
function wornArmor(pc) { return (pc.inventory || []).filter(function(i) { return i.equipped && i.slot === 'armor'; })[0]; }
// The number before gear. With acAuto it follows Dexterity, and heavy armor stops counting it; otherwise it's what the DM typed
function baseAC(pc) {
  if (!pc.acAuto) return pc.ac || 10;
  var s = {}, armor = wornArmor(pc); ['dex', 'con', 'wis'].forEach(function(k) { s[k] = effectiveAbility(pc, k); }); if (!armor) return Math.max(Math.max.apply(null, halves(pc).map(function(h) { return bareAC(h.cls, s); })), knows(pc, 'Draconic Resilience') ? 13 + hMod(s.dex) : 0);
  var most = armorDex(armor.name); if (most === 2 && hasGift(pc, 'limber')) most = 3; return 10 + (most ? Math.min(hMod(s.dex), most) : 0);
}

// Turn an item NAME (loot drop, DM-typed loot, shop stock) into a full inventory
// item. A name matching a library item inherits ALL its effect fields (so a dropped
// "Flame Tongue Longsword" keeps its rider damage); otherwise falls back to the
// weapon/armor presets, then a slot guess. Weapons are hydrated (base dice + magic).
function resolveItemFromName(name) {
  var item = {
    id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()),
    name: String(name || 'Item'), qty: 1,
    slot: (typeof inferItemSlot === 'function') ? inferItemSlot(name) : 'gear', equipped: false
  };
  var lib = (typeof ITEM_LIBRARY !== 'undefined')
    ? ITEM_LIBRARY.find(function(t) { return t.name.toLowerCase() === String(name).toLowerCase(); }) : null;
  if (lib) {
    Object.keys(lib).forEach(function(k) {
      if (k === 'desc') { item.desc = lib.desc; return; }
      item[k] = (lib[k] && typeof lib[k] === 'object') ? JSON.parse(JSON.stringify(lib[k])) : lib[k];
    });
    item.name = lib.name;
  } else {
    var preset = (typeof itemPresetFor === 'function') ? itemPresetFor(name) : null;
    if (preset) Object.keys(preset).forEach(function(k) { item[k] = preset[k]; });
  }
  if (item.slot === 'weapon' && typeof hydrateWeaponStats === 'function') hydrateWeaponStats(item);
  return item;
}

// One-time migration: bring every existing weapon in every character's bag up to
// date (fill base dice from the name, capture a +N magic bonus) so saves created
// before magic-weapon support fix themselves on load — no need to re-equip.
function migratePartyWeapons() {
  if (typeof party === 'undefined' || !Array.isArray(party)) return;
  party.forEach(function(pc) {
    (pc.inventory || []).forEach(function(it) { if (!it || it.truly || it.asleep) return; if (it.attune === undefined && it.equipped && (inLibrary(it.name) || {}).attune) it.attune = it.attuned = true; /* worn since before attuning existed */ if (it.slot === 'weapon') hydrateWeaponStats(it, true); settleMagic(it); if (it && it.slot === 'gear' && /^antitoxin$/i.test(it.name)) { it.slot = 'potion'; it.buff = 'Antitoxin'; } });
    if (typeof recomputePcCombat === 'function') try { recomputePcCombat(pc); } catch(e) {}
  });
}

// An equipped weapon becomes an attack action automatically:
// to-hit = ability mod + proficiency + magic + weapon/equip bonuses
// damage = dice + ability mod + magic + weapon/equip flat bonuses
// plus rider damage, on-hit saves, crit range, and vs-type bonuses passed through.
function bothHands(it) { return /great(axe|sword|club)|maul|halberd|glaive|\bpike\b|\bstaff\b|quarterstaff/i.test((it && it.name) || ''); }
function isLight(it) { return /dagger|shortsword|short sword|scimitar|handaxe|light hammer|sickle|\bclub|kukri|knife/i.test((it && it.name) || '') && !/greatclub/i.test(it.name); }
// Light blades can use Dexterity. Characters typed in by hand keep the better of the two, as they always have
function quickHands(pc, it) { return !pc.acAuto || it.finesse || classLv(pc, 'Monk') && !/great|maul|halberd|glaive|pike|lance/i.test(it.name || '') || /dagger|short ?sword|rapier|scimitar|whip|dart|kukri|knife|stiletto/i.test(it.name || ''); }
function isThrown(it) { return /dagger|handaxe|javelin|spear|trident|light hammer/i.test((it && it.name) || ''); } // thrown with the same arm you stab with
function weaponToAction(pc, item, offHand) {
  hydrateWeaponStats(item); // ensure a "+1 Longsword" carries 1d8 + its magic bonus
  var strMod = Math.floor((effectiveAbility(pc, 'str') - 10) / 2);
  var dexMod = Math.floor((effectiveAbility(pc, 'dex') - 10) / 2);
  var thrown = isThrown(item), isRanged = (item.range || 5) > 20 && !thrown, styles = pc.features || [];
  var abilityMod = isRanged ? dexMod : quickHands(pc, item) ? Math.max(strMod, dexMod) : strMod; if (knows(pc, 'Hex Warrior') && !bothHands(item)) abilityMod = Math.max(abilityMod, hMod(effectiveAbility(pc, 'cha')));
  var prof = typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
  var shot = isRanged ? ammoFor(pc) : null, magic = weaponMagicBonus(item) + (shot ? weaponMagicBonus(shot) : 0); // +X adds to attack AND damage, and good arrows add theirs
  var equip = typeof equipmentMods === 'function' ? equipmentMods(pc) : { attack: 0, damage: 0, critRange: 20 };
  // Two-weapon fighting: the off-hand attack is a bonus action and adds NO
  // ability modifier to its damage unless you have the Two-Weapon Fighting style.
  var dmgMod = abilityMod, magicHit = 0;
  if (offHand && (pc.features || []).indexOf('Two-Weapon Fighting') < 0 && dmgMod > 0) dmgMod = 0;
  if (isRanged && styles.indexOf('Archery') >= 0) magicHit = 2;
  if (!isRanged && !offHand && styles.indexOf('Dueling') >= 0 && !/great|maul|halberd|glaive|pike|lance/i.test(item.name) && (pc.inventory || []).filter(function(i) { return i.equipped && i.slot === 'weapon'; }).length < 2) dmgMod += 2;
  // Flat damage = ability + magic + this weapon's own +damage + any all-weapon bonus.
  var flat = dmgMod + magic + (parseInt(item.damageBonus) || 0) + (equip.damage || 0) - (item.rust || 0);
  var toHit = abilityMod + prof + magic + magicHit + (parseInt(item.toHitBonus) || 0) + (equip.attack || 0);
  if (!isRanged && !offHand && hasPact(pc, 'drinker')) flat += Math.max(1, hMod(effectiveAbility(pc, 'cha')));
  var critRange = Math.min(item.critRange || 20, equip.critRange || 20, knows(pc, 'Superior Critical') ? 18 : knows(pc, 'Improved Critical') ? 19 : 20);
  var act = {
    name: item.name + (offHand ? ' (off-hand)' : ''),
    kind: 'attack',
    range: item.range || 5,
    bonus: toHit,
    dice: (item.dice || '1d6') + (flat !== 0 ? (flat > 0 ? '+' : '') + flat : ''),
    damageType: item.damageType || inferDamageType(item.name),
    cost: offHand ? 'bonus' : undefined,
    melee: !isRanged,
    fromItem: true
  };
  if (isMagicItem(item) || shot && isMagicItem(shot)) act.magical = true; var metal = metalOf(shot && metalOf(shot.name) ? shot.name : isRanged ? '' : item.name); if (metal) act.metal = metal;
  if (!isRanged && !offHand && styles.indexOf('Great Weapon Fighting') >= 0 && bothHands(item)) act.again = true; // roll 1s and 2s once more
  if (offHand) act.after = true;
  applyWeaponRiders(act, item, critRange);
  return act;
}

// Copy an item's on-hit effects onto the attack action it produces, so both the
// DM engine and the player-view request carry them into resolveCombatAction.
function applyWeaponRiders(act, item, critRange) {
  if (critRange && critRange < 20) act.critRange = critRange;
  if (item.riderDamage && item.riderDamage.length) act.riderDamage = item.riderDamage.slice();
  if (item.vsType) act.vsType = item.vsType;
  var oh = item.onHitSave;
  if (oh && oh.ability && oh.dc && oh.condition) {
    act.applyCondition = oh.condition;
    act.saveAbility = oh.ability;
    act.saveDC = oh.dc;
    if (oh.duration) act.saveDuration = oh.duration;
    if (oh.onSaveHalf) act.saveHalf = true;
  }
  return act;
}

// The weapons in the bag, as attacks of their own: drawing one is free once a turn, and what no longer fits in two hands goes away
function handsFor(it) { return bothHands(it) || (it.range || 5) > 20 && !isThrown(it) && !/hand crossbow|sling|dart/i.test(it.name) ? 2 : 1; }
function putsAway(pc, item) {
  var held = (pc.inventory || []).filter(function(i) { return i.equipped && i.slot === 'weapon' && i !== item; }), room = 2 - handsFor(item) - ((pc.inventory || []).some(function(i) { return i.equipped && i.slot === 'shield'; }) ? 1 : 0), out = [];
  held.forEach(function(i) { var n = handsFor(i); if (n <= room) room -= n; else out.push(i); });
  return out;
}
function bagWeapons(pc) {
  if (pc.shape) return []; var have = {}; effectiveActions(pc).forEach(function(a) { have[low(a.name)] = 1; });
  return (pc.inventory || []).filter(function(it) { if (it.equipped || it.slot !== 'weapon' || isWand(it) || have[low(it.name)]) return false; hydrateWeaponStats(it); if (!it.dice) return false; have[low(it.name)] = 1; return true; }).map(function(it) {
    return Object.assign(weaponToAction(pc, it, false), { draw: it.id, away: putsAway(pc, it).map(function(x) { return x.name; }) });
  });
}
function drawWeapon(c, pc, a) {
  var it = (pc.inventory || []).find(function(i) { return i.id === a.draw; }); if (!it) return null; var away = putsAway(pc, it);
  away.forEach(function(x) { x.equipped = false; }); it.equipped = true; enforceSlotLimits(pc, it); recomputePcCombat(pc); if (combatActive) ensureTurnUsed(c).drew = it.name;
  logCombat(c.name + ' drew ' + theGear(it.name) + (away.length ? ' and put away ' + sayNames(away.map(function(x) { return theGear(x.name); })) : ''), 'info'); savePartyStorage(); renderParty();
  return effectiveActions(pc).find(function(x) { return x.name === a.name; }) || null;
}
function theGear(n) { return 'the ' + (/^[A-Z][a-z]+( [a-z]+)*$/.test(n) ? low(n) : n); }
function drewTwice(c) { var n = combatActive && (c.turnUsed || {}).drew; return n ? [c.name + ' already drew ' + theGear(n) + ' this turn. There\'s only time for one.'] : []; }

// Full action list: manual sheet actions + equipped weapons
function effectiveActions(pc) {
  if (pc.shape) return shapeActions(pc);
  var acts = (pc.actions || []).slice();
  // A monk's fists: an attack, and one more as the bonus action (two after Flurry of Blows)
  if (classLv(pc, 'Monk') && !acts.some(function(a) { return /unarmed/i.test(a.name); })) {
    var mlv = heroLv(pc, 'Monk'), hand = Math.max(effectiveAbility(pc, 'dex'), effectiveAbility(pc, 'str')), fm = Math.floor((hand - 10) / 2), gear = equipmentMods(pc);
    var fist = { name: 'Unarmed strike', kind: 'attack', range: 5, bonus: fm + getProfBonus(heroLv(pc)) + (gear.attack || 0), dice: '1d' + (mlv >= 17 ? 10 : mlv >= 11 ? 8 : mlv >= 5 ? 6 : 4) + signedOrNot(fm), damageType: 'Bludgeoning' };
    acts.push(fist, Object.assign({}, fist, { name: 'Extra unarmed strike', cost: 'bonus', flurry: true, after: true }));
  }
  if (!classLv(pc, 'Monk') && hasGift(pc, 'brawl') && !acts.some(function(a) { return /unarmed/i.test(a.name); })) {
    var sm = Math.floor((effectiveAbility(pc, 'str') - 10) / 2); acts.push({ name: 'Unarmed strike', kind: 'attack', range: 5, bonus: sm + getProfBonus(heroLv(pc)) + (equipmentMods(pc).attack || 0), dice: '1d4' + signedOrNot(sm), damageType: 'Bludgeoning' });
  }
  // Two-weapon fighting: a second equipped melee weapon becomes an off-hand
  // bonus-action attack. Find equipped melee weapons to know which is off-hand.
  var held = (pc.inventory || []).filter(function(it) { return it.equipped && it.slot === 'weapon' && it.dice && !isWand(it) && ((it.range || 5) <= 5 || isThrown(it)); });
  // A thrown weapon only counts when both are light; a sword and a dagger is one sword and one dagger
  var pair = held.length >= 2 && !held.slice(0, 2).some(bothHands) && ((held[0].range || 5) <= 5 && (held[1].range || 5) <= 5 || isLight(held[0]) && isLight(held[1])), off = pair ? held[1] : null;
  var has = function(name) { return acts.some(function(a) { return a.name.toLowerCase() === name.toLowerCase(); }); };
  (pc.inventory || []).forEach(function(it) {
    if (!it.equipped) return;
    if (it.slot === 'weapon' && it.dice && !isWand(it)) {
      if (!has(it.name)) acts.push(weaponToAction(pc, it, false));
      if (it === off && !has(it.name + ' (off-hand)')) acts.push(weaponToAction(pc, it, true));
    }
    itemGrantedActions(it).forEach(function(ga) {
      if (!acts.some(function(a) { return a.name.toLowerCase() === ga.name.toLowerCase(); })) acts.push(ga);
    });
  });
  giftsOf(pc).forEach(function(g) { itemGrantedActions(g).forEach(function(ga) { if (!has(ga.name)) acts.push(ga); }); });
  return acts.concat(pathSwings(pc, acts), giftSwings(pc, acts), frenzySwing(pc, acts), magicBlades(pc), throwables(pc));
}

// Build the usable action(s) an item grants (grantAction + grantSpell), tagged with
// the source item + charge state so use decrements charges (spendItemCharge).
function itemGrantedActions(it) {
  var out = [];
  var chargeInfo = it.charges ? { sourceItemId: it.id, chargesLeft: (typeof it.charges.left === 'number' ? it.charges.left : it.charges.max), chargesMax: it.charges.max } : { sourceItemId: it.id };
  if (it.grantAction && it.grantAction.name) out.push(Object.assign({ fromItem: true }, it.grantAction, chargeInfo));
  if (it.grantSpell && it.grantSpell.name && !itemSpell(it)) { // a real spell is cast from the spell list
    out.push(Object.assign({
      fromItem: true, forcesSave: !!(it.grantSpell.saveAbility && it.grantSpell.saveDC && !it.grantSpell.bonus), saveHalf: it.grantSpell.onSaveHalf !== false && !!it.grantSpell.dice,
      kind: it.grantSpell.kind || 'attack', name: it.grantSpell.name,
      dice: it.grantSpell.dice || '', range: it.grantSpell.range || 60, damageType: it.grantSpell.damageType || '',
      bonus: it.grantSpell.bonus || 0, applyCondition: it.grantSpell.condition,
      saveAbility: it.grantSpell.saveAbility, saveDC: it.grantSpell.saveDC, saveDuration: it.grantSpell.duration
    }, chargeInfo));
  }
  return out;
}

// Spend one charge for an item-granted action. Returns false if the item is out of
// charges (so the caller can reject the use). No-op (returns true) if the item is
// uncharged. Used by resolveCombatAction and processCastSpell.
function spendItemCharge(attacker, action) {
  if (!action || !action.sourceItemId) return true;
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === attacker.name; });
  var it = pc && (pc.inventory || []).find(function(i) { return i.id === action.sourceItemId; });
  if (!it || !it.charges || typeof it.charges.max !== 'number') return true;
  var left = typeof it.charges.left === 'number' ? it.charges.left : it.charges.max;
  if (left <= 0) return false;
  it.charges.left = left - 1;
  if (typeof savePartyStorage === 'function') savePartyStorage();
  return true;
}

// Recompute the linked combatant's AC after equipment changes
function recomputePcAC(pc) {
  var c = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (c) c.ac = effectiveAC(pc);
}

// The body region an item competes for, and how many can be worn there.
// Body armor and torso clothing share 'torso' — you wear one or the other.
function equipGroupFor(item) {
  switch (item.slot) {
    case 'weapon': return { key: 'weapon', max: 2 };
    case 'shield': return { key: 'shield', max: 1 };
    case 'light':  return { key: 'light',  max: 1 };
    case 'armor':  return { key: 'torso',  max: 1 }; // body armor is worn on the torso
    case 'wearable':
      var bs = bodySlotFor(item);
      return { key: bs, max: bs === 'ring' ? 8 : bs === 'wrists' ? 2 : 1 };
    default: return null; // gear / potion / ammo — not equippable
  }
}

// You only have one body: equipping bumps whatever else fills that region.
function enforceSlotLimits(pc, item) {
  if (!item.equipped) return [];
  var g = equipGroupFor(item);
  if (!g) return [];
  var unequipped = [];
  var same = (pc.inventory || []).filter(function(i) {
    if (!i.equipped) return false;
    var gg = equipGroupFor(i);
    return gg && gg.key === g.key;
  });
  while (same.length > g.max) {
    var o = same.find(function(i) { return i.id !== item.id; });
    if (!o) break;
    o.equipped = false; unequipped.push(o.name);
    same = same.filter(function(i) { return i.id !== o.id; });
  }
  return unequipped;
}

function processEquipItem(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  var item = (pc.inventory || []).find(function(i) { return i.id === req.itemId; });
  if (!item) return;
  item.equipped = !!req.equipped;
  var swapped = enforceSlotLimits(pc, item);
  if (swapped.length) showToast(pc.name + ' put away ' + swapped.join(', '), 'info');
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc); else recomputePcAC(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  showToast(pc.name + (item.equipped ? ' put on ' : ' took off ') + item.name, 'info');
  if (window.cloudSaveNow) window.cloudSaveNow(); // flush so the player sees it equip/unequip now
}

// Player re-files an item into a different category (fixes mis-slotted loot)
var INVENTORY_SLOTS = ['weapon', 'armor', 'shield', 'wearable', 'potion', 'light', 'ammo', 'gear'];
var EQUIPPABLE_SLOTS = ['weapon', 'armor', 'shield', 'wearable', 'light'];
function processRecategorizeItem(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  var item = (pc.inventory || []).find(function(i) { return i.id === req.itemId; });
  if (!item || INVENTORY_SLOTS.indexOf(req.slot) < 0) return;
  item.slot = req.slot;
  if (EQUIPPABLE_SLOTS.indexOf(req.slot) < 0) item.equipped = false; // can't wear misc/potions/ammo
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc); else if (typeof recomputePcAC === 'function') recomputePcAC(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  showToast(pc.name + ' sorted ' + item.name + ' under ' + req.slot, 'info');
}

// Player drops / discards an item
function processDropItem(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc || !pc.inventory) return;
  var item = pc.inventory.find(function(i) { return i.id === req.itemId; });
  if (!item) return;
  pc.inventory = pc.inventory.filter(function(i) { return i.id !== req.itemId; });
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc); else if (typeof recomputePcAC === 'function') recomputePcAC(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  showToast(pc.name + ' dropped ' + item.name, 'info');
  if (window.cloudSaveNow) window.cloudSaveNow(); // flush so the player's bag updates now
}

// A player designed how their hero looks in 3D
function processSetLook(req) { var pc = party.find(function(p) { return p.id === req.pcId; }); if (pc) setHeroLook(pc, req.avatar, req.face); }
function setHeroLook(pc, avatar, face) {
  var a = cleanAvatar(avatar); if (!a) return;
  pc.avatar = a; pc.avatarFace = cleanFace(face) || undefined; delete pc.faceKey;
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  if (typeof renderMap === 'function') renderMap();
  showToast(pc.name + ' has a new look', 'success');
  if (window.cloudSave) window.cloudSave();
}
function processJournal(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  pc.journal = String(req.text || '').slice(0, 20000);
  if (typeof savePartyStorage === 'function') savePartyStorage();
}

// Shared group notepad — any player can edit it (last write wins).
function processPartyNote(req) {
  if (typeof partyNotes === 'undefined') return;
  partyNotes = String(req.text || '').slice(0, 20000);
  if (window.cloudSaveNow) window.cloudSaveNow(); else if (window.cloudSave) window.cloudSave();
}

// Party stash (the loot-tab "Party Inventory"): a player takes an item into their bag.
function processStashTake(req) {
  if (typeof partyInventory === 'undefined') return;
  var pc = party.find(function(p) { return p.id === req.pcId; });
  var entry = partyInventory.find(function(e) { return String(e.id) === String(req.stashId); });
  if (!pc || !entry) return;
  var coin = !entry.item && String(entry.name).match(/^([\d,]+)\s*(gp|gold)$/i), item = unstash(entry, !!req.all); if (coin) pc.gold = (pc.gold || 0) + parseInt(coin[1].replace(/,/g, '')); else bagIt(pc, item);
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderPartyInventory === 'function') try { renderPartyInventory(); } catch (e) {}
  if (typeof renderParty === 'function') renderParty();
  showToast(pc.name + ' took ' + item.name + (item.qty > 1 ? ' (' + item.qty + ')' : '') + ' from the shared bag', 'info');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// A player contributes an item from their bag to the shared party stash.
function processStashContribute(req) {
  if (typeof partyInventory === 'undefined') return;
  var pc = party.find(function(p) { return p.id === req.pcId; });
  var item = pc && (pc.inventory || []).find(function(i) { return i.id === req.itemId; });
  if (!pc || !item) return;
  stashIt(JSON.parse(JSON.stringify(item)));
  pc.inventory = pc.inventory.filter(function(i) { return i.id !== req.itemId; });
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderPartyInventory === 'function') try { renderPartyInventory(); } catch (e) {}
  if (typeof renderParty === 'function') renderParty();
  showToast(pc.name + ' put ' + item.name + ' in the shared bag', 'info');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// ============================================================
// SPELLCASTING — slots burn, AoE auto-targets, saves auto-roll
// ============================================================
var CASTING_ABILITY = { Wizard: 'int', Cleric: 'wis', Druid: 'wis', Ranger: 'wis', Bard: 'cha', Sorcerer: 'cha', Warlock: 'cha', Paladin: 'cha' };

function spellSaveDC(pc, spell) {
  if (spell.saveDC) return spell.saveDC;
  var gear = equipmentMods(pc).spell;
  var ability = mindOf(pc, spell);
  var mod = Math.floor((effectiveAbility(pc, ability) - 10) / 2);
  var prof = typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
  return 8 + prof + mod + gear;
}

function spellAttackBonus(pc, spell) {
  var ability = mindOf(pc, spell);
  var mod = Math.floor((effectiveAbility(pc, ability) - 10) / 2);
  var prof = typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
  return prof + mod + equipmentMods(pc).spell;
}

// A spell the way THIS hero casts it: cantrips grow with level, healing adds their modifier, some spells send several rays
function cantripStep(lv) { return lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1; }
// A bigger slot changes something the dice don't show
var SLOT_MATTERS = /^(aid|false life|magic weapon|counterspell|dispel magic|bestow curse|animate dead|create undead|conjure .*|animate objects|glyph of warding|planar binding|geas|major image|globe of invulnerability|heroes' feast|sleep|color spray|polymorph|phantasmal killer|armor of agathys|shadow blade|elemental weapon|spirit shroud|summon (beast|fey|undead)|tiny servant)$/;
function castReady(pc, s) {
  var o = Object.assign({}, s), n = low(s.name || '').trim(), known = findSpell(s.name), step = cantripStep(parseInt(pc.level, 10) || 1), m = hMod(effectiveAbility(pc, mindOf(pc, s)));
  if (known) Object.keys(known).forEach(function(k) { if (o[k] === undefined || o[k] === null || o[k] === '') o[k] = known[k]; }); // a sheet may hold no more than the name
  rightNumbers(o, n, known); var w0 = workOf(s.name);
  if (n === 'magic missile') { o.sure = true; if (!o.dice || o.dice === '3d4') { o.dice = '3d4+3'; o.upcastDice = '1d4+1'; } }
  else if (n === 'scorching ray') { o.rays = 3; if (!o.dice || o.dice === '6d6') { o.dice = '2d6'; o.upcastDice = ''; } }
  else if (n === 'eldritch blast') o.rays = step;
  else if (w0.shots) o.shots = o.rays = w0.shots; // always that many, each on somebody else
  else if (n === 'chaos bolt' && o.dice === '2d8') o.dice = '2d8+1d6';
  else if (!(o.level > 0) && known && o.dice && o.dice === known.dice) o.dice = o.dice.replace(/^(\d+)d/, function(x, k) { return k * step + 'd'; }); // dice the DM typed stay as typed
  if (/^(mass )?(cure wounds|healing word)$|^prayer of healing$|^spiritual weapon$/.test(n) && o.dice && !/[+-]/.test(o.dice) && m) o.dice += (m > 0 ? '+' : '') + m;
  var w = workOf(s.name);
  if (w.many || w.more) { o.many = w.many || 1; o.more = w.more || 0; }
  ['again', 'spare', 'me', 'mark', 'pool', 'sureAgain', 'push'].forEach(function(k) { if (w[k]) o[k] = w[k]; });
  ['go', 'see', 'choose', 'summon', 'friends', 'prop', 'spot', 'feel'].forEach(function(k) { if (w[k]) o[k] = w[k]; });
  if (w.own || w.friends || w.go) o.range = 0; if (w.feel || w.go || NO_SPOT.test(n)) o.aoeFt = 0; if (w.feel) o.range = 0;
  if (n === 'ray of enfeeblement') o.kind = 'attack';
  if (w.shape) { o.aoeShape = w.shape; if (w.shape === 'cube') o.range = 0; } if (w.ft) o.aoeFt = w.ft; if (w.solid) o.solid = w.solid; if (w.hot) o.hot = w.hot;
  if (w.calm) { o.kind = 'buff'; o.dice = ''; } // casting it hurts nobody yet
  if (STAYS[n] && STAYS[n].mine && combatActive && combatants.some(function(x) { return x.name === pc.name && mapState.tokens[x.id]; })) delete o.again; // on the map it follows them and asks by itself
  if (w.does && !o.applyCondition) o.applyCondition = w.does;
  if (w.mix) { o.mix = { dice: w.mix.dice, type: w.mix.type }; if (w.mix.near) { o.mix.near = w.mix.near; o.aoeFt = 0; } if (w.mix.up) { o.mix.up = w.mix.up; o.upcastDice = ''; } if (o.dice === w.mix.was && known) o.dice = known.dice; }
  if (w.pool) { o.applyCondition = ''; o.damageType = ''; if (w.dice) { o.kind = 'save'; o.dice = w.dice; o.upcastDice = w.up; } }
  if (o.kind === 'buff' && !o.applyCondition && !SPELL_GIVES[n] && !SPELL_AIMS[known ? known.name : s.name]) o.free = true; // Light, Detect Magic: nobody to point it at
  if (SPELL_AIMS[known ? known.name : s.name] === 2) o.foe = true;
  if (o.level > 0 && (!known || o.upcastDice || (o.mix && o.mix.up) || o.more || o.rays && !o.shots || SLOT_MATTERS.test(n))) o.grows = true; // the phone asks which slot
  return spellTraits(pc, o);
}

// An area in the book, but nothing anybody has to point at on a battle map
var NO_SPOT = /^(teleport|word of recall|teleportation circle|creation|magnificent mansion|forbiddance|guards and wards|mirage arcane|hallucinatory terrain|hallow|private sanctum|antipathy\/sympathy|speak with plants|detect poison and disease|create or destroy water)$/;
function processCastSpell(req) {
  var caster = combatants.find(function(x) { return x.id === req.combatantId; });
  var pc = party.find(function(p) { return p.id === req.pcId; });
  var spell = req.spell || {};
  if (!caster || caster.type !== 'ally' || !pc || pc.name !== caster.name || !spell.name) return;
  // Only the NAME is taken from the phone. Dice, DC and level come from the
  // character sheet, with blanks filled from the spell database.
  var wantSpell = String(spell.name).toLowerCase();
  var onSheet = heroSpells(pc).find(function(x) { return x.name && (x.itemId || 0) === (parseInt(req.spell.itemId, 10) || 0) && (x.name.toLowerCase() === wantSpell || cleanText(x.name, 400).toLowerCase() === wantSpell); });
  // A power that works like a spell: a dragonborn's breath, a cleric's light (js/paths.js)
  var breath = onSheet ? null : powerSpells(pc).find(function(x) { return low(x.name) === wantSpell; }) || null; if (breath) { onSheet = breath; if (breath.n > breath.left || breath.why) { rejectPlayer(caster, breath.why || (breath.power === 'breath' ? 'Your breath comes back after a rest' : breath.left ? 'You only have ' + breath.left + ' left' : 'None left. It comes back when you rest')); return; } }
  if (!onSheet) { rejectPlayer(caster, req.spell.itemId ? 'It has no charges left, or you\'re not holding it' : "That spell isn't on your character sheet"); return; }
  var known = typeof findSpell === 'function' ? findSpell(onSheet.name) : null;
  spell = Object.assign({}, known || {});
  Object.keys(onSheet).forEach(function(k) {
    if (onSheet[k] !== undefined && onSheet[k] !== null && onSheet[k] !== '') spell[k] = onSheet[k];
  });
  spell = castReady(pc, spell); if (spell.choose) { spell = wayOf(spell, String(req.choice || '')); if (!spell.choice) spell = wayOf(spell, spell.choose[0].id); }
  if (!req.dm && !req.answered && !req.fair && !req.waited && dmHolds === caster.id) { rejectPlayer(caster, 'Your DM is still deciding on the last one'); return; }
  var held = combatActive && !spell.itemId ? heldSpell(caster, spell.name) : null; if (held && !held.now && !req.dm) held = null;
  var ray = combatActive && caster.turnUsed && caster.turnUsed.rays; if (!(ray && ray.react && ray.left > 0 && low(ray.name) === low(spell.name))) ray = null; // the rest of the rays of a spell cast as a reaction
  var goes = partingSpell(caster, pc, spell, req.askId); if (goes) { req.parting = goes.id; leaveSettled(caster.id); } else if (req.askId && !req.parting) { rejectPlayer(caster, 'Too late, they\'re gone'); return; }
  if (ray && ray.to) req.parting = ray.to; if (req.parting) { req.targetId = req.parting; delete req.targetIds; delete req.center; }
  if (!req.dm && !held && !req.parting && !ray && spellCost(spell) !== 'reaction' && !requireTurn(caster)) return;
  var can = combatantCanAct(caster);
  if (!can.ok) { showToast(caster.name + ' can\'t cast: ' + low(can.reason), 'warn'); rejectPlayer(caster, 'You can\'t cast: ' + low(can.reason)); return; }

  if (combatActive && !req.dm && !spell.itemId && castingTime(spell.name)) { rejectPlayer(caster, spell.name + ' takes ' + castingTime(spell.name) + ' to cast. Not in the middle of a fight'); return; }
  if (!req.dm && !breath && (!spell.itemId || inField(mapState.tokens[caster.id])) && silenced(caster)) { rejectPlayer(caster, whyMute(caster)); return; }

  // Validate the slot BEFORE mutating anything (so we can snapshot cleanly)
  var slotLevel = (spell.level || 0) > 0 ? Math.max(spell.level, Math.min(9, parseInt(req.slotLevel) || spell.level)) : 0; if (held) slotLevel = held.slot;
  // The second and third ray of a spell already paid for
  var rays = caster.turnUsed && caster.turnUsed.rays, more = !!(combatActive && rays && rays.left > 0 && low(rays.name) === low(spell.name)); if (more) slotLevel = rays.slot;
  // Swinging a Spiritual Weapon again, moving a Moonbeam, a new target for Hex: no slot
  var kept = combatActive && spell.again && !more && !held ? keptSpell(caster, spell.name) : null, onceMore = !!kept; if (kept) { slotLevel = kept.slot; if (spell.sureAgain) spell.sure = true; }
  if (kept && spell.mark && !req.dm) { var marked = (caster.buffs || []).map(function(b) { return b.effects && b.effects.onlyVs && b.name.indexOf(spell.name) === 0 ? combatants.find(function(x) { return x.id === b.effects.onlyVs; }) : null; }).filter(Boolean)[0]; if (marked && marked.hp > 0) { rejectPlayer(caster, marked.name + ' is still up. You can move it when they drop'); return; } }
  if (pc.shape && !kept && !req.dm) { rejectPlayer(caster, 'You can\'t cast spells as ' + anA(pc.shape.name)); return; }
  if (kept && spell.again === 'free' && ensureTurnUsed(caster)['did ' + spell.name]) { rejectPlayer(caster, 'You already did that this turn'); return; }
  var slot = null;
  if (held) { /* paid when they got it ready */ }
  else if (spell.atWill && !more && !kept) slotLevel = spell.castAt || spell.level || 0;
  else if (req.ritual && !combatActive && asRitual(pc, spell)) spell.slow = true;
  else if ((spell.level || 0) > 0 && !more && !kept) {
    slot = (pc.spellSlots || [])[slotLevel - 1];
    if (!slot || slot.used >= slot.max) {
      showToast(pc.name + ' has no level ' + slotLevel + ' slots left', 'warn');
      rejectPlayer(caster, 'No level ' + slotLevel + ' slots left');
      return;
    }
  }
  var castCost = held || req.parting ? 'reaction' : kept ? spell.again : breath && breath.cost === 'free' ? 'free' : spellCost(spell), sly = hasCond(caster, 'Hidden') || hasCond(caster, 'Invisible');
  // Metamagic: the points are checked here and spent with the slot
  var bend = !more && !kept && !held && !spell.itemId && bendsKnown(pc).indexOf(req.bend) >= 0 && BENDS[req.bend].fits(spell) ? req.bend : '', points = bend === 'twinned' ? Math.max(1, slotLevel) : bend ? BENDS[bend].n : 0;
  if (points > usesLeft(pc, 'sorcery')) { rejectPlayer(caster, 'That takes ' + points + ' sorcery points and you have ' + usesLeft(pc, 'sorcery')); return; }
  if (bend === 'quickened' && !req.parting) castCost = 'bonus';
  var twin = bend === 'twinned', twoShots = twin && spell.kind === 'attack' && combatActive; // each target gets its own attack roll
  if (combatActive && !more && !req.dm && castCost !== 'free' && !actionAvailable(caster, castCost)) {
    showToast(caster.name + ' already used their ' + castCost, 'warn');
    rejectPlayer(caster, 'Already used your ' + castCost + (castCost === 'reaction' ? '. It comes back on your turn' : ' this turn'));
    return;
  }

  // Two spells in one turn: the DM may allow it
  var fresh = !kept && !more && !held && !breath && !spell.itemId, both = fresh && !req.dm && !req.fair && twoSpells(caster, spell.level || 0, castCost);
  if (both) return askFair(caster, [caster.name + ' wants to cast ' + spell.name + '. ' + both], function() { req.fair = true; processCastSpell(req); }, function() { rejectPlayer(caster, castCost === 'bonus' ? 'A bonus action spell only goes with a cantrip, and you cast ' + caster.turnUsed.bigSpell : 'After a bonus action spell only a cantrip fits this turn'); if (window.cloudSaveNow) window.cloudSaveNow(); }, true);

  if (spell.go && req.center) { var bad = spell.spot ? cantSpot(caster, spell, req.center) : cantLand(caster, spell, req.center); if (bad) { rejectPlayer(caster, bad); return; } }

  var dear = combatActive && !req.dm && !spell.aoeFt && (spell.kind === 'attack' || spell.kind === 'save') && combatants.find(function(x) { return charmedBy(caster, x) && (x.id === req.targetId || (req.targetIds || []).indexOf(x.id) >= 0); });
  if (dear) { rejectPlayer(caster, 'You\'re charmed, and ' + dear.name + ' is the last one you\'d hurt'); return; }
  var well = !req.dm && nothingToCure(spell.name, byId(req.targetId)) && byId(req.targetId);
  if (well) { rejectPlayer(caster, (low(spell.name) === 'dispel magic' ? 'There\'s no spell on ' : 'There\'s nothing on ') + (well === caster ? 'you' : well.name) + (low(spell.name) === 'dispel magic' ? '' : ' it can cure') + ', so you still have the slot'); return; }
  var vain = req.vain || kept || more ? [] : (Array.isArray(req.targetIds) && req.targetIds.length ? req.targetIds : [req.targetId]).map(function(id) { var t = byId(id); return t && !(spell.aoeFt && req.center) ? wontWork(spell.name, t) : ''; }).filter(Boolean);
  if (vain.length) return askFair(caster, (req.dm ? [] : [caster.name + ' wants to cast ' + spell.name + '.']).concat(vain), function() { req.vain = true; processCastSpell(req); }, function() { rejectPlayer(caster, vain[0].split(/, and /)[0] + '. You still have the slot'); }, !req.dm);
  // An enemy mage may have something to say about it
  if (!req.dm && !req.waited && !kept && !more && !breath && !spell.itemId) { var again = function(by) { req.waited = true; req.countered = by; processCastSpell(req); }; if (mayBeCountered(caster, spell.name, slotLevel, again, again)) return; }

  if (!req.dm && !req.answered && spell.kind === 'attack' && !spell.sure && req.roll && req.targetId) {
    var aimed = combatants.find(function(x) { return x.id === req.targetId; }), d0 = parseInt(req.roll, 10) || 1, plus = (parseInt(spell.bonus !== undefined ? spell.bonus : spellAttackBonus(pc, spell), 10) || 0) + conditionAttackMod(caster) + Object.keys(req.extra || {}).reduce(function(n, k) { return n + (parseInt(req.extra[k], 10) || 0); }, 0);
    if (d0 > 1 && foeAnswers(caster, aimed, { spell: true, range: spell.range }, d0, d0 + plus, function(ok, other) { req.answered = true; if (other) req.targetId = other.id; processCastSpell(req); })) return;
  }

  // Snapshot the pre-cast world, THEN spend resources
  snapshotBeforeAction(caster.name + "'s " + spell.name, !!(spell.spot || spell.prop)); // those change the map itself
  if (held) { letHeldGo(caster); shut('oa-modal'); } showYourself(caster); if (spell.kind === 'attack' || spell.kind === 'save') endSanctuary(caster);
  if (more) rays.left--;
  else if (combatActive) { if (castCost === 'free') ensureTurnUsed(caster)['did ' + spell.name] = true; else spendActionFor(caster, castCost); if (fresh) noteSpell(caster, spell.name, spell.level || 0, castCost); if (!kept && spell.again === 'free') ensureTurnUsed(caster)['did ' + spell.name] = true; var shots = twoShots ? 2 : spell.shots ? spell.shots : spell.rays ? spell.rays + Math.max(0, slotLevel - (spell.level || 0)) * (spell.level ? 1 : 0) : 0; if (shots > 1) ensureTurnUsed(caster).rays = Object.assign({ name: spell.name, left: shots - 1, slot: slotLevel }, castCost === 'reaction' ? { react: true } : {}, req.parting ? { to: req.parting } : {}); }
  if (breath) powerCast(caster, pc, breath);
  if (spell.atWill && spell.paidBy !== 'free' && !more && !kept && !held) spendUse(pc, spell.paidBy, spell.payN);
  if (fresh) pathCast(caster, pc, spell, slotLevel, !!slot && !req.countered, castCost);
  if (spell.itemId && !more && !kept) spendItemCharge(caster, { sourceItemId: spell.itemId });
  if (bend) { spendUse(pc, 'sorcery', points); logCombat(caster.name + ' ' + BENDS[bend].did + ' ' + spell.name, 'info', points + (points > 1 ? ' sorcery points' : ' sorcery point')); }
  if (slot) {
    slot.used++;
    if (typeof savePartyStorage === 'function') savePartyStorage();
    if (typeof renderParty === 'function') renderParty();
  }

  if (req.countered) { if (caster.turnUsed) delete caster.turnUsed.rays; rejectPlayer(caster, req.countered.name + ' stopped it with Counterspell. The slot is gone', 'Countered'); renderCombatants(); return; }

  // Concentration: casting a new concentration spell drops the old one
  if (spell.concentration && !onceMore && !more) {
    if (caster.concentrating && typeof dropLinkedConditions === 'function') dropLinkedConditions(caster.name, caster.concentrating);
    if (caster.concentrating) logCombat(caster.name + ' let go of ' + caster.concentrating + ' to cast ' + spell.name, 'info');
    caster.concentrating = spell.name;
  }

  if (combatActive && spell.again && !kept) keepSpell(caster, spell, slotLevel);
  if (combatActive && spell.again) keptMore(caster, pc, spell, kept);

  // Resolve targets
  var targets = [], byHand = Array.isArray(req.targetIds) && req.targetIds.length ? req.targetIds : req.targetId ? [req.targetId] : [];
  if (spell.aoeFt && !req.center && spell.me) req.center = (mapState.tokens || {})[caster.id] || null;
  if (spell.aoeFt && req.center) {
    var casterPos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[caster.id] : null;
    targets = req.dm && byHand.length ? combatants.filter(function(x) { return byHand.indexOf(x.id) >= 0; }) : aoeTargetsFor(Object.assign({}, spell, { turn: req.turn, long: wallLong(spell, req) }), casterPos, req.center); // the DM ticks who it catches
    if (spell.spare) targets = targets.filter(function(t) { return spell.spare === 'foes' ? t.type === caster.type : t !== caster && (spell.spare === 'self' || t.type !== caster.type); });
    if (kept) clearBlasts(caster.name + '|' + spell.name);
    // The shape shows on the map until the next turn, or for as long as they concentrate on it
    if (spell.solid || spell.kind === 'buff' && !spell.applyCondition && !SPELL_GIVES[low(spell.name)]) targets = []; // it goes on a place, not on people
    var upBy = Math.max(0, slotLevel - (spell.level || 0)), known2 = findSpell(spell.name) || spell;
    settleZone(markBlast(casterPos ? spell.aoeShape || 'sphere' : 'sphere', casterPos || req.center, req.center, spell.aoeFt, spell.damageType, spell.concentration ? caster.name + '|' + spell.name : '', { turn: req.turn, long: wallLong(spell, req), solid: spell.solid, hot: spell.hot }), caster,
      { name: spell.name, dc: spellSaveDC(pc, spell), ab: spell.saveAbility, dice: moreDice(spell.dice || known2.dice, spell.upcastDice, upBy), type: spell.damageType, half: spell.halfOnSave !== false, cond: spell.applyCondition, push: workOf(spell.name).push }, targets);
    if (/^globe of/i.test(spell.name)) mapState.props[mapState.props.length - 1].keeps = slotLevel - 1; else if (/^antimagic/i.test(spell.name)) mapState.props[mapState.props.length - 1].rides = caster.id;
    renderMap();
  } else {
    var most = spell.aoeFt ? 99 : spellReach(spell, slotLevel - (spell.level || 0)) + (twin && !twoShots ? 1 : 0);
    byHand.forEach(function(id) { var t = combatants.find(function(x) { return x.id === id; }); if (t && targets.indexOf(t) < 0 && targets.length < most) targets.push(t); });
  }
  var safe = targets.filter(function(t) { return keptOut(caster, spell.name, slotLevel, t); }); safe.forEach(function(t) { logCombat(keptOut(caster, spell.name, slotLevel, t).replace(/\.$/, ''), 'info'); }); targets = targets.filter(function(t) { return safe.indexOf(t) < 0; }); shellAnswers(caster, spell.name, safe);
  if (spell.kinds) targets = targets.filter(function(t) { return rightKind(spell, t); });
  if (spell.friends) targets = combatants.filter(function(x) { var p = mapState.tokens[caster.id], q = mapState.tokens[x.id]; return x.type === caster.type && !x.isDead && (!p || !q || gapFt(p, q) <= spell.friends); });
  if (!targets.length) { if (spell.aoeFt && combatActive) showToast('Nobody is standing in ' + spell.name, 'info'); logCombat(caster.name + ' cast ' + spell.name + (spell.slow ? ' as a ritual' : ''), 'info'); }

  if (!more && !kept) hearWords(pc, spell, req.spell.words);
  var told = spell.spot ? useSpot(caster, spell, req.center) : spell.feel ? feelFor(caster, spell.feel) : []; told.forEach(function(x) { logCombat(caster.name + ': ' + x, 'info'); });
  if (spell.go && !spell.spot && req.center) { var stood = mapState.tokens[caster.id]; landAt(caster, req.center, spell.see ? null : byId(req.takes)); afterStep(caster, pc, spell, slotLevel, stood); } if (spell.summon) callThem(caster, pc, spell, slotLevel, spell.choice); if (spell.prop) knockOpen(caster); if (low(spell.name) === 'identify') askIdentify(caster);

  // Upcast: +upcastDice per level above base
  var dice = spell.dice || ''; if (low(spell.name) === 'toll the dead' && targets[0] && targets[0].hp < targets[0].maxHp) dice = dice.replace('d8', 'd12');
  var extraLevels = Math.max(0, slotLevel - (spell.level || 0));

  var feed = {
    id: Date.now(), kind: 'spell', attacker: caster.name, caster: caster.name,
    spellName: spell.name, actionName: spell.name, slotLevel: slotLevel,
    aoeFt: spell.aoeFt || 0, damageType: spell.damageType || '', spell: true, radius: spell.aoeFt || 0,
    shape: spell.aoeFt && req.center ? spell.aoeShape || 'sphere' : 'one', self: spell.aoeShape ? false : !spell.range, aim: spell.aoeFt && req.center ? { x: req.center.x, y: req.center.y } : null,
    origin: (mapState.tokens || {})[caster.id] || null, buff: spell.kind === 'buff',
    targets: [], notes: told, ts: new Date().toISOString()
  };

  var dc = spell.kind === 'save' ? spellSaveDC(pc, spell) : null;
  var savePending = [];

  // One roll of the dice for everyone it catches
  var typed = parseInt(req.damageRoll) > 0, oneRoll = typed ? parseInt(req.damageRoll) : rollDiceExpr(dice).total;
  var all = overchannels(caster, pc, spell, dice, extraLevels); if (all) { typed = true; oneRoll = all * (spell.kind === 'attack' && parseInt(req.roll, 10) === 20 ? 2 : 1); logCombat(caster.name + ' pushed ' + spell.name + ' as far as it goes', 'info'); }
  if (extraLevels > 0 && spell.upcastDice && !typed) for (var u = 0; u < extraLevels; u++) oneRoll += rollDiceExpr(spell.upcastDice).total;
  var mix = spell.mix ? { amount: parseInt(req.mixRoll, 10) > 0 ? parseInt(req.mixRoll, 10) : rollDiceExpr(mixDice(spell.mix, extraLevels)).total, type: spell.mix.type } : null;
  var link = spell.concentration ? { caster: caster.name, spell: spell.name, up: extraLevels } : null, gives = SPELL_GIVES[low(spell.name).replace(/[’`]/g, '\'').trim()];
  if (spell.pool) { feed.targets = poolSpell(spell.name, targets, oneRoll, workOf(spell.name).rounds, caster); targets = []; feed.at = null; }
  var diceMod = null, shared = {}; // Bless and the like, once for the whole spell
  targets.forEach(function(t) {
    var entry = { name: t.name, type: t.type }, baseDamage = oneRoll;
    t.conditions = t.conditions || [];
    var had = (t.buffs || []).map(function(b) { return b.id; });
    var got = gives && gives(t, { caster: caster, pc: pc, spell: spell, choice: spell.choice, dc: spellSaveDC(pc, spell), all: shared, up: extraLevels, amount: oneRoll, link: link, mod: hMod(effectiveAbility(pc, mindOf(pc, spell))) });
    if (bend === 'extended') (t.buffs || []).forEach(function(b) { if (had.indexOf(b.id) < 0 && b.rounds) b.rounds *= 2; });
    if (got) {
      if (got.no) { feed.notes.push(got.no); logCombat(caster.name + ' cast ' + spell.name + '. ' + got.no, 'info'); return; }
      entry.buffed = got; feed.targets.push(entry);
      logCombat(caster.name + ' cast ' + spell.name + (t === caster ? ' and is ' : ', and ' + t.name + ' is ') + got, 'heal'); return;
    }

    if (spell.kind === 'buff') {
      if (spell.applyCondition && CONDITION_EFFECTS[spell.applyCondition] !== undefined) {
        if (!sufferCondition(t, spell.applyCondition, { link: link })) return;
        entry.buffed = spell.applyCondition;
        logCombat(caster.name + ' cast ' + spell.name + (t === caster ? ' and is ' : ', and ' + t.name + ' is ') + low(spell.applyCondition), 'heal');
      } else {
        logCombat(caster.name + ' cast ' + spell.name + ' on ' + t.name, 'info');
      }
    } else if (spell.kind === 'heal') {
      var prev = t.hp; if (fx(t, 'maxHeal')) baseDamage = Math.max(baseDamage, diceMax(dice) + extraLevels * diceMax(spell.upcastDice || ''));
      healCreature(t, baseDamage);
      entry.healed = t.hp - prev;
      if (prev === 0 && t.hp > 0) {
        feed.notes.push(t.name + ' wakes up');
      }
      logCombat(caster.name + ' cast ' + spell.name + ' on ' + (t === caster ? 'themselves' : t.name) + saidHeal(entry.healed), 'heal');
      if (t !== caster && slotLevel > 0 && caster.hp < caster.maxHp && knows(pc, 'Blessed Healer') && !feed.blessed) { feed.blessed = true; logCombat(caster.name + ' heals ' + healCreature(caster, 2 + slotLevel) + ' too', 'heal'); }
    } else if (spell.kind === 'attack') {
      var roll = spell.sure ? 10 : req.roll ? Math.max(1, Math.min(20, parseInt(req.roll))) : rollD20WithAdvState(0);
      if (diceMod === null) diceMod = conditionAttackMod(caster) + addTableDice(caster, 'attack', req.extra);
      var bonus = (parseInt(spell.bonus !== undefined ? spell.bonus : spellAttackBonus(pc, spell), 10) || 0) + diceMod, cov = coverOf(caster, t, { range: spell.range || 60, sure: spell.sure, spell: true }), tAC = (t.ac || 10) + conditionACMod(t) + (cov ? cov.n : 0);
      var total = roll + bonus;
      var hit = spell.sure || roll === 20 ? true : roll === 1 ? false : total >= tAC, critic = hit && !spell.sure && roll >= critsOn(caster, t, 20);
      if (spell.sure) entry.sure = true; else spentEdges(caster, t);
      entry.roll = roll; entry.bonus = bonus; entry.total = total; entry.ac = tAC; entry.hit = hit;
      if (hit && !dice && SPELL_FAILS[low(spell.name)]) { entry.buffed = SPELL_FAILS[low(spell.name)](t, { caster: caster, pc: pc, dc: spellSaveDC(pc, spell), link: link }); logCombat(caster.name + ' hit ' + t.name + ' with ' + spell.name, 'damage', total + ' against AC ' + entry.ac); }
      else if (hit) {
        pathHurts(caster, t, false).forEach(function(x) { baseDamage += x.n; feed.notes.push(x.n + ' of it from ' + x.why); });
        var amt = critic && !typed ? baseDamage + rollDiceExpr(dice.replace(/[+-]\s*\d+$/, '')).total : baseDamage;
        var def = applyDamageWithDefenses(t, amt, spell.damageType, pc);
        var ddSA = applyHpDamage(t, def.taken, { crit: critic, attack: true, by: caster });
        entry.taken = def.taken;
        entry.defNotes = def.notes.concat(ddSA.notes);
        var extra = { crit: critic, notes: [], sum: [def.taken + (spell.damageType ? ' ' + low(spell.damageType) : '')] }; if (!spell.sure) applyRiderDamage(t, rolledRiders(ridersFor(caster, t, { spell: true, damageType: spell.damageType }, extra.crit), req.riders), extra); entry.defNotes = entry.defNotes.concat(extra.notes); // Hex
        if (extra.sum.length > 1) { entry.taken += extra.riderTotal || 0; entry.defNotes.unshift(extra.sum.join(', ')); entry.mixed = true; }
        if (low(spell.name) === 'vampiric touch' && def.taken > 0) { healCreature(caster, Math.floor(def.taken / 2)); entry.defNotes.push(caster.name + ' heals ' + Math.floor(def.taken / 2)); }
        if (def.taken > 0 && typeof checkConcentration === 'function') checkConcentration(t, def.taken);
        logCombat(caster.name + (critic ? ' crit ' : ' hit ') + t.name + ' with ' + spell.name + saidFor(entry.taken, entry.mixed ? '' : spell.damageType) + also(entry.defNotes), 'damage', spell.sure ? 'it never misses' : total + ' against AC ' + entry.ac);
        entry.buffed = spellLeaves(t, spell.name, { caster: caster, pc: pc, choice: spell.choice, dc: spellSaveDC(pc, spell), link: link, taken: entry.taken, dice: moreDice(dice, spell.upcastDice, extraLevels) }) || entry.buffed; if (entry.buffed) logCombat(t.name + ' is ' + entry.buffed, 'info');
        if (combatActive) noteLanded(caster, t); onKill(caster, t, { name: spell.name, slot: slotLevel }); pathShock(caster, pc, t, spell.damageType, def.taken); if (low(spell.name) === 'eldritch blast' && hasPact(pc, 'repelling')) blastBack(caster, t);
      } else {
        logCombat(caster.name + ' missed ' + t.name + ' with ' + spell.name + (cov && roll > 1 && total >= tAC - cov.n ? ', ' + cov.why : ''), 'info', total + ' against AC ' + entry.ac); if (low(spell.name) === 'acid arrow') splashes(t, 'acid', moreDice(dice, spell.upcastDice, extraLevels), 'acid');
      }
    } else {
      // Save-based (Fireball et al): rolls entered at the table via the DM modal
      savePending.push({ t: t, entry: entry, baseDamage: baseDamage });
      return; // entry pushed after the save resolves
    }
    feed.targets.push(entry);
  });

  function finalizeSpell() {
    window.lastActionResult = feed;
    showToast(caster.name + ' cast ' + spell.name + (targets.length === 1 ? ' on ' + targets[0].name : targets.length ? ' on ' + targets.length + ' creatures' : ''), 'success');
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
  }

  // Heroes caught in it roll on their own phones, or just make it if the caster shaped the spell around them
  var heroSaves = savePending.filter(function(sp) { return sp.t.type === 'ally' && party.some(function(p) { return p.name === sp.t.name; }); }), spared = bend === 'careful' ? Math.max(1, hMod(effectiveAbility(pc, 'cha'))) : 0;
  savePending = savePending.filter(function(sp) { return heroSaves.indexOf(sp) < 0; });
  if (heroSaves.length) feed.at = heroSaves.map(function(sp) { return sp.t.name; });
  // A fireball comes from where it bursts, everything else from the caster. Sacred Flame falls straight down
  var blastAt = low(spell.name) === 'sacred flame' ? null : spell.aoeFt && /^(sphere|)$/.test(spell.aoeShape || '') && req.center || (mapState.tokens || {})[caster.id] || null;
  var askHeroes = function() {
    var safe = knows(pc, 'Sculpt Spells') && spell.damageType && spell.kind === 'save' ? 1 + slotLevel : 0;
    heroSaves.forEach(function(sp) {
      if (safe > 0 && sp.t !== caster) { safe--; logCombat(caster.name + ' shaped ' + spell.name + ' around ' + sp.t.name, 'info'); return; }
      var ab = low(spell.saveAbility || 'dex'), meta = { from: blastAt, source: spell.name, condition: spell.applyCondition || '', magic: true, by: caster.id, choice: spell.choice, link: link, push: workOf(spell.name).push ? { by: caster.id, ft: workOf(spell.name).push } : null, prompt: (sp.t === caster ? 'You\'re caught in your own ' + spell.name : caster.name + ' cast ' + spell.name) + '. Roll a d20.' };
      if (sp.baseDamage) meta.half = { amount: sp.baseDamage, type: low(spell.damageType || ''), onSave: spell.halfOnSave !== false ? 'half' : 'none', caster: caster.name, after: true, more: mix ? [mix] : [] };
      if (spared > 0 && sp.t !== caster) { spared--; resolveSaveOutcome(sp.t, ab, dc, Math.max(1, dc - saveBonusFor(sp.t, ab, blastAt)), meta); } else promptSave(sp.t, ab, dc, meta);
    });
    if (heroSaves.length && window.cloudSave) window.cloudSave();
  };

  if (savePending.length) {
    var ability = (spell.saveAbility || 'dex').toUpperCase();
    var rollEntries = savePending.map(function(sp) {
      var sb = saveBonusFor(sp.t, spell.saveAbility || 'dex', blastAt);
      return { id: String(sp.t.id), label: sp.t.name, sub: saveSub(sp.t, spell.saveAbility || 'dex', blastAt), fails: lostSave(sp.t, spell.saveAbility || 'dex', dc), save: { id: sp.t.id, dc: dc, bonus: sb }, adv: Math.max(-1, saveAdvFor(sp.t, true, spell.saveAbility || 'dex', { condition: spell.applyCondition, type: spell.damageType }) - (bend === 'heightened' && (savePending.length === 1 || sp.t.id === req.hard) ? 1 : 0) - saveAgainst(pc, caster, sp.t, spell, sly)) };
    });
    requestRolls(caster.name + '\'s ' + spell.name + ': ' + (ABILITY[low(ability)] || ability) + ' saves, DC ' + dc, rollEntries, function(results) {
      var said = [];
      savePending.forEach(function(sp) {
        var t = sp.t, entry = sp.entry;
        var sb = saveBonusFor(t, spell.saveAbility || 'dex', blastAt);
        var sRoll = results[String(t.id)] || 10;
        var sTotal = sRoll + sb;
        var saved = sTotal >= dc;
        if (!saved && typeof maybeLegendaryResist === 'function' && maybeLegendaryResist(t, ability)) saved = true;
        entry.save = { ability: ability, dc: dc, roll: sRoll, bonus: sb, total: sTotal, saved: saved };
        var slip = spell.halfOnSave !== false && slipsAway(t, spell.saveAbility || 'dex'), part = function(n) { return slip ? saved ? 0 : Math.floor(n / 2) : !saved ? n : spell.halfOnSave !== false ? Math.floor(n / 2) : 0; };
        var amt2 = part(sp.baseDamage); if (low(spell.name) === 'harm') amt2 = Math.min(amt2, Math.max(0, t.hp - 1)); // it never kills
        var def2 = applyDamageWithDefenses(t, amt2, spell.damageType, pc), first = def2.taken;
        if (mix) { var more2 = applyDamageWithDefenses(t, part(mix.amount), mix.type, pc); learnDefense(t, mix.type, more2.notes); def2.taken += more2.taken; def2.notes = def2.notes.concat(more2.notes); if (more2.taken) entry.mixed = true; }
        var dd2 = applyHpDamage(t, def2.taken, { by: caster });
        entry.taken = def2.taken;
        if (slip) dd2.notes.push(slip); entry.defNotes = def2.notes.concat(dd2.notes); if (def2.taken) { onKill(caster, t, { name: spell.name, slot: slotLevel }); pathShock(caster, pc, t, spell.damageType, first); }
        learnDefense(t, spell.damageType, def2.notes);
        if (spell.applyCondition && !saved && t.hp > 0 && CONDITION_EFFECTS[spell.applyCondition] !== undefined &&
            sufferCondition(t, spell.applyCondition, { ability: spell.saveAbility || 'dex', dc: dc, duration: spell.applyCondition === 'Turned' || spell.name === 'Abjure Enemy' ? 10 : 0, by: caster.id, spell: spell.name, link: link })) entry.appliedCondition = spell.applyCondition;
        if (def2.taken > 0 && typeof checkConcentration === 'function') checkConcentration(t, def2.taken);
        if (!saved && low(spell.name) === 'polymorph') askPolymorph(t, link);
        if (!saved) entry.buffed = spellLeaves(t, spell.name, { caster: caster, pc: pc, choice: spell.choice, dc: dc, link: link, taken: def2.taken }) || entry.buffed;
said.push({ t: t, hurt: def2.taken, saved: saved, tail: (def2.taken ? ' for ' + def2.taken + (entry.mixed ? first ? '@ (' + first + ' ' + low(spell.damageType) + ', ' + (def2.taken - first) + ' ' + mix.type + ')' : ' ' + mix.type + '@' : (spell.damageType ? ' ' + low(spell.damageType) : '') + '@') + (saved ? ', after a good save' : '') : saved ? ', who saved' : '') + '|' + (entry.appliedCondition ? low(entry.appliedCondition) : '') + '|' + also(def2.notes.concat(dd2.notes.filter(function(n) { return !/ goes down$/.test(n); }))), fell: dd2.notes.some(function(n) { return / goes down$/.test(n); }), roll: sTotal });
        feed.targets.push(entry);
      });
      // The same thing happening to several is one line. Whoever the players can't see gets their own
      var lines = {}; said.forEach(function(x) { var k = (isSecret(x.t, mapState) ? x.t.id : '') + '/' + x.tail; (lines[k] = lines[k] || []).push(x); });
      Object.keys(lines).forEach(function(k) {
        var l = lines[k], x = l[0], tail = x.tail.split('|'), all = l.map(function(y) { return y.t; }), down = l.filter(function(y) { return y.fell && y.hurt; }).map(function(y) { return y.t; }), who = all.length > 2 ? sayWho(all) : sayNames(all.map(function(t) { return t.name; }));
        logCombat(caster.name + '\'s ' + spell.name + (x.hurt ? ' hit ' : x.saved ? ' did nothing to ' : ' worked on ') + who + tail[0].replace('@', l.length > 1 ? ' each' : '') + (tail[1] ? '. ' + (l.length > 1 ? 'They are ' : x.t.name + ' is ') + tail[1] : '') + tail[2] + (down.length ? '. ' + sayWho(down) + ' went down' : ''), x.saved ? 'info' : 'damage',
          (ABILITY[low(ability)] || ability) + ' save ' + l.map(function(y) { return y.roll; }).join(', ') + ' against DC ' + dc);
      });
      // Whoever failed is thrown back, the farthest first so they don't bump into each other
      var push = workOf(spell.name).push, here = (mapState.tokens || {})[caster.id], off = function(sp) { var p = mapState.tokens[sp.t.id]; return here && p ? dmDistFt(here, p) : 0; };
      if (push) { savePending.filter(function(sp) { return sp.entry.save && !sp.entry.save.saved; }).sort(function(a, b) { return off(b) - off(a); }).forEach(function(sp) { blastBack(caster, sp.t, push); }); renderMap(); syncMapState(); }
      finalizeSpell();
    });
  } else {
    finalizeSpell();
  }
  askHeroes();
  // Ice Knife: the shard bursts, hit or miss
  if (spell.mix && spell.mix.near && targets[0] && mapState.tokens[targets[0].id]) {
    var burst = mapState.tokens[targets[0].id], close = combatants.filter(function(x) { var p = mapState.tokens[x.id]; return p && (x.hp > 0 || downed(x)) && !outOfPlay(x) && gapFt(burst, p) <= spell.mix.near; });
    if (close.length) askSaves(close, { name: spell.name, spell: true, dice: spell.mix.dice, damageType: mix.type, saveAbility: 'dex', saveDC: spellSaveDC(pc, spell) }, mix.amount, caster, burst);
  }
}

// ============================================================
// MONSTER KNOWLEDGE — players learn stats by fighting
// ============================================================
// Attack rolls against a creature teach its AC (after 2 rolls).
// Triggered defenses (halved/immune/doubled) teach that damage type.
function learnFromAttack(target) {
  if (target.type === 'ally') return;
  target._atkRolls = (target._atkRolls || 0) + 1;
  // Recognizing WHAT a creature is comes quickly once you're in the thick of it.
  if (!target.typeKnown && (target.creatureType || (typeof inferCreatureType === 'function'))) {
    if (!target.creatureType && typeof inferCreatureType === 'function') target.creatureType = inferCreatureType(target.name);
    target.typeKnown = true;
  }
  if (target._atkRolls >= 2 && !target.acKnown) {
    target.acKnown = true;
    showToast('The party can now see ' + target.name + '\'s AC', 'info');
  }
}

function learnDefense(target, dmgType, notes) {
  if (target.type === 'ally' || !dmgType || !notes || !notes.length) return;
  target.knownDefs = target.knownDefs || [];
  if (target.knownDefs.indexOf(dmgType) < 0) {
    target.knownDefs.push(dmgType);
    showToast('The party now knows what ' + dmgType + ' does to ' + target.name, 'info');
  }
}

// DM reveal controls (used from the condition modal)
function toggleReveal(key) {
  var c = combatants.find(function(x) { return x.id === condTargetId; });
  if (!c) return;
  c[key] = !c[key];
  renderCombatants();
  if (typeof renderDefenseChips === 'function') renderDefenseChips();
  if (window.cloudSave) window.cloudSave();
  showToast((c[key] ? 'Players can see ' : 'Players can no longer see ') + c.name + '\'s ' + ({ acKnown: 'AC', hpKnown: 'HP', savesKnown: 'saves' }[key] || 'stats'), 'info');
}

// ============================================================
// EXPLORING — the fog lifts from what the heroes can really see
// ============================================================
function sightOf(c) {
  var out = !/^(stone|cave)$/.test(mapState.ground || 'stone'), night = out && openSky() && (liveScene() ? liveScene().time : skyAt(hourNow())) === 'night';
  if (out && !night) return 120; // daylight, or a lit room
  var pc = party.find(function(p) { return p.name === c.name; }), best = night ? 30 : 10; if (!pc) return best; // the moon helps a little
  (pc.inventory || []).forEach(function(it) { if (it.equipped && it.lightFt > best) best = it.lightFt; if (it.equipped && /goggles of night/i.test(it.name)) best = Math.max(best, 60); });
  if (knows(pc, 'Darkvision') || /elf|dwarf|gnome|orc|tiefling/i.test(pc.race || '')) best = Math.max(best, 60);
  if (knows(pc, 'Umbral Sight')) best = Math.max(best, best >= 60 ? 90 : 60); if (pc.stone === 'eyes' && knows(pc, 'Transmuter\'s Stone')) best = Math.max(best, 60);
  if (/drow|dark elf/i.test(pc.race || '') || hasPact(pc, 'devil')) best = 120;
  (c.buffs || []).forEach(function(b) { best = Math.max(best, b.effects && b.effects.sight || 0); });
  return best;
}
// `way`: the squares one hero just walked, so they see what they passed. Tells you who came into view
function carveFogAroundParty(who, way) {
  if (!mapState.autoReveal || !(mapState.fog || []).length) return null;
  var lamps = (mapState.props || []).filter(function(p) { return p.kind !== 'aoe' && /^(candle|fire)$/.test(thingKind(p)); }).concat((mapState.props || []).filter(function(p) { return p.kind === 'aoe' && low(p.spell || '') === 'daylight'; }).map(function(p) { return { x: p.x, y: p.y, ft: 60 }; })), seen = {}, before = combatants.filter(function(c) { return c.type === 'enemy' && c.hp > 0 && !c.hidden && fogHides(mapState, c.id); });
  combatants.forEach(function(c) {
    var at = mapState.tokens[c.id]; if (c.type !== 'ally' || c.hp <= 0 || !at || who && c !== who || (c.conditions || []).indexOf('Blinded') >= 0) return;
    (way || [at]).forEach(function(p) { Object.assign(seen, seenFrom(mapState, p, sightOf(c), lamps)); });
  });
  var n = mapState.fog.length; mapState.fog = mapState.fog.filter(function(k) { return !seen[k]; }); if (mapState.fog.length === n) return null;
  var met = before.filter(function(c) { return !fogHides(mapState, c.id); });
  if (met.length) showToast((who ? who.name + ' sees ' : 'The party sees ') + sayWho(met, true), 'warn');
  var big = met.find(isBoss); if (big) makeEntrance(big.id);
  return { met: met };
}
// Hide the whole map and let the players find it
function startExploring() {
  combatants.forEach(function(c) { delete c.awake; });
  if (!combatants.some(function(c) { return c.type === 'ally'; })) hereHeroes().forEach(function(p) { addHero(p, 0); });
  mapState.autoReveal = true; mapState.fog = []; for (var y = 0; y < mapState.rows; y++) for (var x = 0; x < mapState.cols; x++) mapState.fog.push(x + ',' + y);
  mapTokenList(false); carveFogAroundParty(); mapSyncControls(); renderCombatants(); renderMap(); syncMapState();
}

function toggleAutoReveal() {
  mapState.autoReveal = !mapState.autoReveal;
  mapSyncControls();
  if (mapState.autoReveal) carveFogAroundParty();
  renderMap();
  if (window.cloudSave) window.cloudSave();
}


// ─── Improvised attacks for bare stat-block monsters ─────────
// The monster database has hp/ac/cr only; give them a credible
// CR-scaled strike so the DM act button always works.
function crToNumber(cr) {
  if (typeof cr === 'number') return cr;
  var s = String(cr || '0');
  if (s.indexOf('/') > 0) { var p = s.split('/'); return (parseInt(p[0]) || 0) / (parseInt(p[1]) || 1); }
  return parseFloat(s) || 0;
}

function improvisedAttackFor(name, cr) {
  var n = crToNumber(cr);
  var bonus = Math.max(3, Math.min(12, Math.round(3 + n * 0.6)));
  var dice = n < 1 ? '1d6+2' : n < 4 ? '1d8+3' : n < 8 ? '2d8+4' : n < 13 ? '2d10+5' : '3d10+7';
  var dmgType = inferDamageType(name) || 'slashing';
  return { name: 'Strike', kind: 'attack', range: 5, bonus: bonus, dice: dice, damageType: dmgType, improvised: true };
}

// ============================================================
// DM ROLL ENTRY — every d20 the table rolls can be typed in,
// or auto-rolled per row / all at once. One modal, many rows.
// ============================================================
var _rollGroups = {};
var _rollGroupSeq = 0;

function requestRolls(title, entries, onDone) {
  // entries: [{ id, label, sub, bonus, adv (-1|0|1 for auto rolls) }]
  if (!entries || !entries.length) { onDone({}); return; }
  var gid = 'g' + (++_rollGroupSeq), sure = {}; entries.forEach(function(en) { if (en.fails && !(en.save && resistLeft(en.save.id))) sure[en.id] = en.fails; }); // helpless: nothing to roll
  if (Object.keys(sure).length === entries.length) { onDone(sure); return; }
  _rollGroups[gid] = { entries: entries, onDone: onDone, results: sure };
  var modal = document.getElementById('dm-roll-modal');
  if (!modal) {
    modal = popup('dm-roll-modal', 440, 2700, '<div id="dm-roll-rows"></div><div class="note mt-2">Type what the d20 shows. Bonuses are added for you.</div><div class="modal-btns"><button class="btn btn-gold" onclick="dmRollApply()">Done</button><button class="btn btn-ghost" id="dm-roll-auto" onclick="dmRollAutoAll()">Roll it for me</button></div>', function() {});
    modal.addEventListener('keydown', function(e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); dmRollApply(); } });
  }
  var rows = document.getElementById('dm-roll-rows'), head = document.createElement('h3');
  // "Ilse's Sacred Flame: Dexterity saves, DC 13" is a name and a line under it
  var cut = title.indexOf(': '); head.textContent = cut > 0 ? title.slice(0, cut) : title; if (rows.children.length) head.className = 'mt-3';
  rows.appendChild(head);
  if (cut > 0) { var under = document.createElement('p'); under.className = 'note'; under.style.margin = '-6px 0 6px'; under.textContent = cap(title.slice(cut + 2)); rows.appendChild(under); }
  entries.forEach(function(en) {
    var row = document.createElement('div');
    if (sure[en.id]) { row.className = 'item-row'; row.innerHTML = '<div class="grow"><b>' + esc(en.label) + '</b><small>Can\'t move, so it fails</small></div>'; rows.appendChild(row); return; }
    row.className = 'dm-roll-row item-row';
    row.dataset.gid = gid; row.dataset.eid = en.id; row.dataset.adv = en.adv || 0;
    row.innerHTML = '<div class="grow"><b>' + esc(en.label) + '</b>' + (en.sub ? '<small>' + esc(en.sub) + '</small>' : '') +
      (en.adv > 0 ? '<small class="good">Advantage: roll two, type the higher</small>' : en.adv < 0 ? '<small class="foe">Disadvantage: roll two, type the lower</small>' : '') + '</div>' +
      '<input type="number" min="1" max="20" inputmode="numeric" placeholder="d20" aria-label="d20 for ' + esc(en.label) + '" class="dm-roll-input">' +
      '<button class="btn btn-ghost btn-sm dm-roll-one" onclick="dmRollAutoRow(this)">Roll</button>' +
      (en.skippable ? '<button class="btn btn-ghost btn-sm" onclick="var r=this.closest(\'.dm-roll-row\');r.dataset.skipped=\'1\';r.style.opacity=\'.4\';this.disabled=true;this.textContent=\'Skipped\'">Skip</button>' : '');
    if (en.fails) { var fx = row.querySelector('input'); fx.value = en.fails; fx.hidden = true; row.querySelector('.grow').insertAdjacentHTML('beforeend', '<small>Can\'t move, so it fails</small>'); row.querySelector('.dm-roll-one').remove(); }
    rows.appendChild(row);
  });
  var all = rows.querySelectorAll('.dm-roll-row'), one = all.length === 1; // one die needs one roll button
  all.forEach(function(r) { var b = r.querySelector('.dm-roll-one'); if (b) b.hidden = one; });
  document.getElementById('dm-roll-auto').textContent = one ? 'Roll it for me' : 'Roll the rest for me';
  var first = Array.from(rows.querySelectorAll('.dm-roll-row input')).find(function(i) { return !i.value; });
  if (first) first.focus();
}

function dmRollAutoRow(btn) {
  var row = btn.closest('.dm-roll-row');
  var inp = row.querySelector('input');
  inp.value = row.dataset.auto = rollD20WithAdvState(parseInt(row.dataset.adv) || 0);
}

function dmRollAutoAll() {
  document.querySelectorAll('#dm-roll-rows .dm-roll-row').forEach(function(row) {
    var inp = row.querySelector('input');
    if (!inp.value) {
      inp.value = row.dataset.auto = rollD20WithAdvState(parseInt(row.dataset.adv) || 0);
    }
  });
  dmRollApply();
}

function dmRollApply() {
  var rows = document.querySelectorAll('#dm-roll-rows .dm-roll-row'), waits = false;
  rows.forEach(function(row) {
    var gid = row.dataset.gid, eid = row.dataset.eid;
    if (row.dataset.skipped === '1') return; // deliberately skipped — caller sees no result
    var inp = row.querySelector('input');
    var v = parseInt(inp.value);
    var en = _rollGroups[gid] && _rollGroups[gid].entries.find(function(x) { return String(x.id) === eid; });
    if (!(en && en.fails) && (!v || v < 1 || v > 20)) v = inp.value = row.dataset.auto = rollD20WithAdvState(parseInt(row.dataset.adv) || 0); // empty/invalid → auto
    if (en && resistWaits(row, en.save, v)) waits = true;
    if (_rollGroups[gid]) { _rollGroups[gid].results[eid] = v; if (String(v) === row.dataset.auto) _rollGroups[gid].auto = true; }
  });
  if (waits) return; // a boss failed: the DM decides about its legendary resistance first
  var modal = document.getElementById('dm-roll-modal');
  if (modal) modal.remove();
  Object.keys(_rollGroups).forEach(function(gid) {
    var g = _rollGroups[gid];
    delete _rollGroups[gid];
    try { g.onDone(g.results, g.auto); } catch(e) { console.error('roll group', e); }
  });
  _resist = {};
}

// ============================================================
// CUSTOM ITEM EFFECTS — anything you invent pulls into the stats
// ============================================================
function equipmentMods(pc) {
  if (pc.shape) pc = Object.assign({}, pc, { inventory: [] }); // gear melds into the new body
  var out = {
    ac: 0, speed: 0, stats: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    statSet: {}, // Gauntlets of Ogre Power etc. SET a score (highest wins), not add
    spell: 0, resist: [], immune: [], vuln: [], conditionImmune: [], actions: [],
    // combat-wide bonuses (apply to ALL attacks/saves, e.g. a Ring of Protection)
    attack: 0, damage: 0, save: 0, skills: {}, critRange: 20, extraAttack: false, critImmune: false
  };
  if (pc.tough && knows(pc, 'Fiendish Resilience')) out.resist.push(pc.tough);
  if (knows(pc, 'Purity of Body') || knows(pc, 'Nature\'s Ward')) out.immune.push('poison');
  onThem(pc).forEach(function(it) {
    if (it.critImmune) out.critImmune = true;
    if (it.acBonus) out.ac += it.acBonus;
    if (it.speedBonus) out.speed += it.speedBonus;
    if (it.statBonuses) Object.keys(out.stats).forEach(function(k) { out.stats[k] += it.statBonuses[k] || 0; });
    if (it.statSet) Object.keys(it.statSet).forEach(function(k) { if ((it.statSet[k] || 0) > (out.statSet[k] || 0)) out.statSet[k] = it.statSet[k]; });
    (it.grantResist || []).forEach(function(t) { if (out.resist.indexOf(t) < 0) out.resist.push(t); });
    (it.grantImmune || []).forEach(function(t) { if (out.immune.indexOf(t) < 0) out.immune.push(t); });
    (it.grantVuln || []).forEach(function(t) { if (out.vuln.indexOf(t) < 0) out.vuln.push(t); });
    (it.conditionImmune || []).forEach(function(t) { if (out.conditionImmune.indexOf(t) < 0) out.conditionImmune.push(t); });
    // Combat-wide bonuses only apply to weapon attacks when the item ISN'T itself a
    // weapon (a Ring of Protection buffs every attack; a sword's own +damage rides
    // only that sword and is handled in weaponToAction).
    if (it.slot !== 'weapon') {
      if (it.allAttackBonus) out.attack += it.allAttackBonus;
      if (it.allDamageBonus) out.damage += it.allDamageBonus;
    }
    if (it.saveBonus) out.save += it.saveBonus;
    if (it.spellBonus) out.spell += it.spellBonus;
    if (it.skillBonus) Object.keys(it.skillBonus).forEach(function(k) { out.skills[k] = (out.skills[k] || 0) + it.skillBonus[k]; });
    if (it.critRange && it.critRange < out.critRange) out.critRange = it.critRange;
    if (it.grantsExtraAttack) out.extraAttack = true;
    if (it.grantAction && it.grantAction.name) out.actions.push(Object.assign({ fromItem: true, sourceItemId: it.id }, it.grantAction));
    if (it.grantSpell && it.grantSpell.name) {
      out.actions.push({ fromItem: true, sourceItemId: it.id, name: it.grantSpell.name + ' (item)',
        kind: it.grantSpell.kind || 'attack', dice: it.grantSpell.dice || '', range: it.grantSpell.range || 60,
        damageType: it.grantSpell.damageType || '', saveAbility: it.grantSpell.saveAbility, saveDC: it.grantSpell.saveDC,
        applyCondition: it.grantSpell.condition, fromSpellItem: true });
    }
  });
  return out;
}

// Ability score including magic item bonuses. Additive bonuses stack on the base;
// a "set" item (Gauntlets of Ogre Power → STR 19, Headband of Intellect → INT 19)
// overrides to its score if higher, then additive bonuses apply on top (5e RAW).
function effectiveAbility(pc, ability) {
  if (pc.shape && pc.shape[ability]) return pc.shape[ability];
  var base = pc[ability] || 10;
  var mods = equipmentMods(pc);
  var set = mods.statSet[ability] || 0;
  return Math.max(0, Math.max(base, set) + (mods.stats[ability] || 0) - (ability === 'str' && pc.strCut || 0)); // a shadow's touch
}

// Push every equipment effect onto the live combatant
function recomputePcCombat(pc) {
  // Keep every weapon's combat stats (base dice + magic +X) current so the
  // player-view snapshot carries them — runs after any equip/category change.
  (pc.inventory || []).forEach(function(it) { settleMagic(it); if (it.slot === 'weapon' && !it.truly && !it.asleep) hydrateWeaponStats(it); });
  var c = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (!c) return;
  var mods = equipmentMods(pc);
  c.ac = effectiveAC(pc);
  var merge = function(base, extra) {
    var outArr = (base || []).slice();
    (extra || []).forEach(function(t) { if (outArr.indexOf(t) < 0) outArr.push(t); });
    return outArr;
  };
  var body = pc.shape ? shapeStats(pc.shape) : {};
  c.resist = merge(pc.resist, mods.resist.concat(body.resist || []));
  c.immune = merge(pc.immune, mods.immune.concat(body.immune || []));
  c.vuln = merge(pc.vuln, mods.vuln);
  c.conditionImmune = merge(pc.conditionImmune, mods.conditionImmune);
  if (mods.critImmune || pc.critImmune) c.critImmune = true; else delete c.critImmune; // Adamantine armor
}

// ============================================================
// MONSTER ACTION EDITOR + LEGENDARY ACTIONS
// ============================================================


// ============================================================
// AOE SHAPES — spheres, cones, and lines
// ============================================================
// How long they made their wall, never more than the spell allows
function wallLong(spell, req) { return spell.aoeShape === 'wall' ? Math.max(10, Math.min(spell.aoeFt, parseInt(req.long, 10) || Math.min(60, spell.aoeFt))) : 0; }
// origin: caster cell (cones/lines) · aim: tapped cell (sphere center, or direction)
function aoeTargetsFor(spell, origin, aim, allCombatants) {
  var lenFt = spell.aoeFt || 0;
  var shape = spell.aoeShape || 'sphere';
  var hits = [], W = shape === 'wall' || shape === 'ring' ? wallSquares(mapState, aim, origin, spell.long || lenFt, { turn: spell.turn, ring: shape === 'ring', tight: !!spell.solid }) : null;
  (allCombatants || combatants).forEach(function(c) {
    if (c.hp <= 0 && c.type === 'enemy' || outOfPlay(c)) return;
    var pos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[c.id] : null;
    if (W) { if (pos && W.indexOf(pos.x + ',' + pos.y) >= 0) hits.push(c); return; }
    if (!pos || wallIn(shape === 'sphere' ? aim : origin, pos)) return; // a wall stops it
    if (shape === 'sphere') {
      if (dmDistFt(pos, aim) <= lenFt) hits.push(c);
      return;
    }
    if (!origin) return;
    if (shape === 'cube') { if (inCube(origin, aim, lenFt, pos)) hits.push(c); return; }
    var vx = pos.x - origin.x, vy = pos.y - origin.y;
    var dx = aim.x - origin.x, dy = aim.y - origin.y;
    var dlen = Math.sqrt(dx * dx + dy * dy);
    if (dlen === 0) return;
    var ux = dx / dlen, uy = dy / dlen;
    var distFt = Math.sqrt(vx * vx + vy * vy) * 5;
    if (distFt === 0) return; // the caster isn't inside their own cone/line
    if (shape === 'cone') {
      var cos = (vx * ux + vy * uy) / (distFt / 5);
      if (distFt <= lenFt && cos >= 0.883) hits.push(c); // ~28° half-angle: width ≈ distance
    } else if (shape === 'line') {
      var t = (vx * ux + vy * uy) * 5;             // distance along the line, ft
      var perp = Math.abs(vx * uy - vy * ux) * 5;  // distance off the line, ft
      if (t > 0 && t <= lenFt && perp <= 4) hits.push(c);
    }
  });
  return hits;
}

// ============================================================
// OPPORTUNITY ATTACKS — leaving melee reach provokes
// ============================================================
// Heroes answer on their own phone (`leaving`, pvSnap `pendingLeave`, request `swing`); the DM's window is for everybody else and as a fallback
var leaving = null; // { id, moverId, mover, heroes: [{ id, name }] }
function swingsAt(c, ft) { // what they could hit with at that distance, hardest first
  var pc = heroOf(c), list = pc ? effectiveActions(pc) : c.actions || [];
  return list.filter(function(a) { return a.kind !== 'heal' && a.kind !== 'other' && !a.forcesSave && !a.area && !a.spell && a.cost !== 'legendary' && a.cost !== 'bonus' && a.dice && swingReach(a) >= ft; }).sort(function(a, b) { return avgHit(b) - avgHit(a); });
}
function checkOpportunityAttacks(mover, fromPos, toPos) {
  if (!combatActive || !fromPos || !toPos || fx(mover, 'glides') || mover.type === 'neutral' || (mistOf(mover) || {}).dying) return; // nobody swings at a bystander running for the door
  var threats = combatants.filter(function(c) {
    if (!canStop(c, mover) || charmedBy(c, mover) || c.id === mover.id || c.hp <= 0 || c.hidden || c.type === mover.type || c.type !== 'enemy' && c.type !== 'ally') return false;
    var pos = mapState.tokens[c.id]; if (!pos || c.reactionUsed || !combatantCanAct(c).ok) return false;
    if ((mover.conditions || []).indexOf('Invisible') >= 0 && !fx(c, 'sees') || murkBetween(mapState, pos, fromPos, keenOf(c)) || wallIn(pos, fromPos)) return false;
    var reach = Math.max.apply(null, swingsAt(c, 5).map(swingReach).concat(5));
    return gapFt(pos, fromPos) <= reach && gapFt(pos, toPos) > reach;
  });
  if (!threats.length) return;
  var asked = threats.filter(function(t) { return t.type === 'ally' && (heroOf(t) || t.owner) && (swingsAt(t, 5).length || hasGift(heroOf(t), 'warcast')); });
  leaving = asked.length ? { id: uniqueId(), moverId: mover.id, mover: mover.name, heroes: asked.map(function(t) { return { id: t.id, name: t.name }; }), all: threats.map(function(t) { return t.id; }) } : null;
  leaveWindow(mover, threats, asked);
  if (asked.length && window.cloudSaveNow) window.cloudSaveNow();
}
function leaveWindow(mover, threats, asked) {
  popup('oa-modal', 440, 2680, '<h3>' + esc(mover.name) + ' is leaving their reach</h3><p class="note">An opportunity attack uses their reaction.' + (asked.length ? ' ' + esc(sayNames(asked.map(function(t) { return t.owner || t.name; }))) + ' can answer on the phone.' : '') + '</p>' + threats.map(function(t) {
    var a = swingsAt(t, 5)[0]; return '<div class="item-row" id="oa-row-' + t.id + '"><b class="grow ' + (t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(t.name) + (a ? ' <span class="note">' + esc(a.name) + '</span>' : '') + '</b><button class="btn ' + (asked.indexOf(t) >= 0 ? 'btn-ghost' : 'btn-gold') + ' btn-sm" onclick="takeOpportunityAttack(' + t.id + ',' + mover.id + ')">' + (asked.indexOf(t) >= 0 ? 'Attack for them' : 'Attack') + '</button></div>';
  }).join('') + '<div class="modal-btns"><button class="btn btn-ghost" onclick="letThemGo()">Let them go</button></div>', letThemGo);
}
function letThemGo() { leaving = null; shut('oa-modal'); if (window.cloudSaveNow) window.cloudSaveNow(); }
function leaveSettled(id) { // this one has decided
  var row = document.getElementById('oa-row-' + id); if (row) row.remove();
  if (leaving) { leaving.heroes = leaving.heroes.filter(function(h) { return h.id !== id; }); leaving.all = (leaving.all || []).filter(function(x) { return x !== id; }); if (!leaving.heroes.length) leaving = null; }
  if (!document.querySelector('#oa-modal .item-row')) shut('oa-modal');
}
function takeOpportunityAttack(attackerId, targetId) {
  var attacker = byId(attackerId), target = byId(targetId); if (!attacker || !target) return;
  leaveSettled(attackerId);
  var melee = swingsAt(attacker, 5)[0] || improvisedAttackFor(attacker.name, '1/2'), oaAction = Object.assign({}, melee, { cost: 'reaction', opportunity: true });
  if (!headSnaps(attacker)) attacker.reactionUsed = true;
  var ctx = computeAttackContext(attacker, target, oaAction);
  requestRolls(attacker.name + ', opportunity attack on ' + target.name,
    [{ id: 'r', label: melee.name, sub: [signed(melee.bonus)].concat(ctx.notes).join(', '), adv: ctx.net }].concat(imageRow(target)),
    function(results) { if (!imageSettles(attacker, target, oaAction, results)) resolveCombatAction(attackerId, targetId, oaAction, { roll: results.r, source: 'dm' }); });
  if (window.cloudSaveNow) window.cloudSaveNow();
}
// From a phone: { askId, name, roll, extra }, or no name when they let it go
function processSwing(req) {
  var L = leaving, c = byId(req.combatantId), t = L && byId(L.moverId);
  if (!L || String(L.id) !== String(req.askId) || !c || !t && !L.ready || !L.heroes.some(function(h) { return h.id === c.id; })) { if (req.name && c) rejectPlayer(c, 'Too late, they\'re gone'); return; }
  if (L.ready) { // what they had ready: they pick the target now
    var at = byId(req.targetId), r = trustedAction(c, L.ready); leaveSettled(c.id); shut('oa-modal');
    if (!req.name || !at || !r) { showToast(c.name + ' keeps waiting', 'info'); if (window.cloudSaveNow) window.cloudSaveNow(); return; }
    c.readied = null; c.reactionUsed = true; return strikeWith(c, at, Object.assign({}, r, { cost: 'reaction' }), req);
  }
  leaveSettled(c.id);
  var a = req.name && trustedAction(c, req.name); if (!a || swingsAt(c, 5).every(function(x) { return x.name !== a.name; })) { if (window.cloudSaveNow) window.cloudSaveNow(); return; }
  c.reactionUsed = true; strikeWith(c, t, Object.assign({}, a, { cost: 'reaction' }), req);
}

// ============================================================
// CONSUMABLES — potions heal, ammo counts down
// ============================================================
function processUseItem(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  var item = (pc.inventory || []).find(function(i) { return i.id === req.itemId; });
  if (!item || (item.qty !== undefined && item.qty < 1)) return; // no qty means one
  var c = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });

  if (item.slot === 'potion' && item.truly) { processKnowItem({ type: 'study', pcId: pc.id, itemId: item.id }); return; } // a taste first
  if (item.slot === 'potion') {
    // Feeding someone else costs your ACTION and 5 ft reach; drinking it yourself
    // is a bonus action (your table rule) — and only during combat either way
    var drinker = c;
    var feeding = false;
    if (req.targetId && c && req.targetId !== c.id) {
      var tgt = combatants.find(function(x) { return x.id === req.targetId; });
      if (!tgt) return;
      var myPos2 = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[c.id] : null;
      var tPos2 = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[tgt.id] : null;
      if (myPos2 && tPos2 && gapFt(myPos2, tPos2) > 5) { rejectPlayer(c, 'Too far. Get within 5 ft to give them the potion.'); return; }
      drinker = tgt;
      feeding = true;
    }
    if (combatActive && c) {
      if (!requireTurn(c)) return;
      var potCost = feeding ? 'action' : 'bonus';
      if (!actionAvailable(c, potCost)) { showToast(pc.name + ' has used their ' + potCost, 'warn'); rejectPlayer(c, 'Already used your ' + potCost); return; }
      spendActionFor(c, potCost);
    }
    var healExpr = item.healDice || (item.buff ? null : '2d4+2'); // buff-only potions don't heal
    var heal = { total: !healExpr ? 0 : parseInt(req.heal, 10) >= 0 ? Math.min(diceMax(healExpr), parseInt(req.heal, 10)) : rollDiceExpr(healExpr).total };
    if (drinker && heal.total) {
      var prev = drinker.hp;
      healCreature(drinker, heal.total);
      logCombat(pc.name + (feeding ? ' gave ' + drinker.name + ' a ' : ' drank a ') + item.name + ' and healed ' + (feeding ? 'them for ' : '') + (drinker.hp - prev), 'heal', prev + ' to ' + drinker.hp + ' HP');
      window.lastActionResult = { id: Date.now(), kind: 'heal', attacker: pc.name, target: drinker.name, actionName: item.name, amount: drinker.hp - prev, hit: true, notes: feeding && prev === 0 ? [drinker.name + ' wakes up'] : [], ts: new Date().toISOString() };
    }
    // Buff potions (Haste, Heroism, Giant Strength, Fire Resistance…)
    if (item.buff && drinker && typeof applyBuff === 'function') {
      applyBuff(drinker, item.buff);
      logCombat(drinker.name + ' drank a ' + item.name, 'heal');
    }
    showToast(pc.name + (feeding ? ' gave ' + drinker.name + ' a ' : ' drank a ') + item.name + (heal.total ? ', healing ' + heal.total : ''), 'success');
  } else {
    showToast(pc.name + ' used ' + item.name, 'info');
    logCombat(pc.name + ' used ' + item.name, 'info');
  }

  item.qty = (item.qty || 1) - 1;
  if (item.qty <= 0) pc.inventory = pc.inventory.filter(function(i) { return i.id !== item.id; });
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// Ranged weapon shots consume equipped ammo
function ammoFor(pc) { var all = (pc.inventory || []).filter(function(i) { return i.slot === 'ammo' && (i.qty || 0) > 0; }); return all.find(function(i) { return i.equipped; }) || all[0] || null; } // what they'd shoot next
function consumeAmmoFor(attacker, action) {
  if (!action.fromItem || (parseInt(action.range) || 5) <= 20) return;
  var pc = party.find(function(p) { return p.name === attacker.name; });
  if (!pc) return;
  var ammo = ammoFor(pc);
  if (!ammo) { showToast(pc.name + ' has no arrows or bolts in their bag', 'warn'); return; }
  ammo.qty--;
  if (ammo.qty <= 0) {
    pc.inventory = pc.inventory.filter(function(i) { return i.id !== ammo.id; });
    showToast(pc.name + ' just fired the last ' + ammo.name.replace(/s$/, ''), 'warn');
  } else if (ammo.qty <= 5) {
    showToast(pc.name + ' has ' + ammo.qty + ' ' + ammo.name + ' left', 'info');
  }
  if (typeof savePartyStorage === 'function') savePartyStorage();
}

// ============================================================
// HOMEBREW SPELLBOOK — yours forever, across every campaign
// ============================================================
function upsertHomebrewSpell(spell) {
  if (typeof homebrewSpells === 'undefined') return false;
  if (typeof SPELL_DB !== 'undefined' && SPELL_DB.some(function(s) { return s.name.toLowerCase() === spell.name.toLowerCase(); })) return false;
  var idx = homebrewSpells.findIndex(function(s) { return s.name.toLowerCase() === spell.name.toLowerCase(); });
  var isNew = idx < 0;
  if (isNew) homebrewSpells.push(spell);
  else homebrewSpells[idx] = spell;
  try { localStorage.setItem('dm_homebrew_spells', JSON.stringify(homebrewSpells)); } catch(e) {}
  if (window.cloudSaveHomebrew) window.cloudSaveHomebrew();
  var dl = document.getElementById('spell-db-names');
  if (dl) dl.remove(); // rebuilt with homebrew on next open
  return isNew;
}

// ─── Divine Smite: burn a slot after the hit lands ───────────
function processPlayerSmite(req) {
  var pending = window.pendingSmite;
  if (!pending || pending.id !== req.smiteId || pending.attackerId !== req.combatantId) {
    if (req.accept !== false) showToast('Too late to smite, that moment has passed', 'info');
    window.pendingSmite = null;
    if (window.cloudSave) window.cloudSave();
    return;
  }
  window.pendingSmite = null;
  if (req.accept === false) { if (window.cloudSave) window.cloudSave(); return; }
  var attacker = combatants.find(function(x) { return x.id === pending.attackerId; });
  var target = combatants.find(function(x) { return x.id === pending.targetId; });
  var pc = party.find(function(p) { return attacker && p.name === attacker.name; });
  if (!attacker || !target || !pc) return;
  var lvl = Math.max(1, parseInt(req.slotLevel) || 1);
  var slot = (pc.spellSlots || [])[lvl - 1];
  if (!slot || slot.used >= slot.max) { rejectPlayer(attacker, 'No level ' + lvl + ' slot left for the smite'); return; }
  snapshotBeforeAction(attacker.name + "'s smite");
  slot.used++;
  if (typeof savePartyStorage === 'function') savePartyStorage();
  var diceCount = (Math.min(5, 1 + lvl) + (pending.holy ? 1 : 0)) * (pending.crit ? 2 : 1); // 2d8, one more for each level and against undead and fiends
  var dmg = { total: parseInt(req.damage, 10) >= 0 ? Math.min(diceCount * 8, parseInt(req.damage, 10)) : rollDiceExpr(diceCount + 'd8').total };
  var def = applyDamageWithDefenses(target, dmg.total, 'radiant');
  var fell = applyHpDamage(target, def.taken, { crit: pending.crit, riderDamage: true }).notes; onKill(attacker, target); def.notes = def.notes.concat(fell);
  logCombat(attacker.name + ' smote ' + target.name + ' for ' + def.taken + ' more radiant' + also(def.notes), 'damage', 'Level ' + lvl + ' slot');
  showToast(attacker.name + ' smote ' + target.name + ' for ' + def.taken + ' more', 'success');
  window.lastActionResult = { id: Date.now(), kind: 'spell', caster: attacker.name, spellName: 'Divine Smite', slotLevel: lvl,
    targets: [{ name: target.name, type: target.type, hit: true, taken: def.taken, defNotes: def.notes }],
    notes: [diceCount + 'd8 radiant' + (pending.crit ? ', doubled by the crit' : '')], ts: new Date().toISOString() };
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Bardic Inspiration: hand an ally the die ────────────────
function processPlayerInspire(req) {
  var bard = combatants.find(function(x) { return x.id === req.combatantId; });
  var target = combatants.find(function(x) { return x.id === req.targetId; });
  if (!bard || !target || !requireTurn(bard)) return;
  if (!usesLeft(heroOf(bard), 'bardic')) { rejectPlayer(bard, 'Bardic Inspiration comes back on a rest'); return; }
  if (combatActive && !actionAvailable(bard, 'bonus')) { rejectPlayer(bard, 'Already used your bonus action'); return; }
  if (combatActive) spendActionFor(bard, 'bonus');
  spendUse(heroOf(bard), 'bardic');
  target.conditions = target.conditions || [];
  if (target.conditions.indexOf('Bardic Die') < 0) target.conditions.push('Bardic Die');
  var bLv = heroOf(bard) ? heroLv(heroOf(bard), 'Bard') : 1; target.bardicDie = bLv >= 15 ? 12 : bLv >= 10 ? 10 : bLv >= 5 ? 8 : 6;
  logCombat(bard.name + ' inspired ' + target.name + ', who can add that die to one roll', 'heal');
  showToast(target.name + ' has a Bardic Inspiration die', 'success');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Player spends an Inspiration point (DM-granted) ─────────
function processUseInspiration(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  var n = parseInt(pc.inspiration) || 0;
  if (n <= 0) { showToast((pc.name || 'Someone') + ' has no Inspiration to spend', 'warn'); return; }
  pc.inspiration = n - 1;
  var c = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (c) c.inspiration = pc.inspiration;
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof logCombat === 'function') logCombat(pc.name + ' spent Inspiration to roll with advantage', 'heal');
  showToast(pc.name + ' spent Inspiration: advantage on this roll', 'success');
  if (typeof renderParty === 'function') renderParty();
  if (typeof renderCombatants === 'function') renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Stand up from Prone (half your movement) ────────────────
function processPlayerStandUp(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || !requireTurn(c)) return;
  if ((c.conditions || []).indexOf('Prone') < 0) return;
  var base = parseInt(req.baseSpeed) || 30;
  var cost = hasGift(heroOf(c), 'nimble') ? 5 : Math.floor(base / 2); base *= dashFactor(c);
  if (combatActive) {
    var tu = ensureTurnUsed(c);
    if (tu.movedFt + cost > base) { rejectPlayer(c, 'Standing up takes ' + cost + ' ft and you don\'t have that left'); return; }
    tu.movedFt += cost;
  }
  c.conditions = c.conditions.filter(function(x) { return x !== 'Prone'; });
  logCombat(c.name + ' stood up', 'info');
  showToast(c.name + ' stood up', 'info');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Help: give an ally advantage on their next attack ───────
function processPlayerHelp(req) {
  var helper = combatants.find(function(x) { return x.id === req.combatantId; });
  var ally = combatants.find(function(x) { return x.id === req.targetId; });
  if (!helper || !ally || !requireTurn(helper)) return;
  if (ally.id === helper.id) { rejectPlayer(helper, 'Pick someone other than yourself'); return; }
  if (combatActive && !actionAvailable(helper, 'action')) { rejectPlayer(helper, 'Already used your action this turn'); return; }
  var can = combatantCanAct(helper);
  if (!can.ok) { rejectPlayer(helper, 'You can\'t help: ' + low(can.reason)); return; }
  if (combatActive) spendActionFor(helper, 'action');
  ally.conditions = ally.conditions || [];
  if (ally.conditions.indexOf('Helped') < 0) ally.conditions.push('Helped');
  ally.condMeta = ally.condMeta || {};
  ally.condMeta['Helped'] = { by: helper.name, rounds: 1 }; // wears off if unused by their next turn
  logCombat(helper.name + ' is helping ' + ally.name + ', who gets advantage on their next attack', 'info');
  showToast(helper.name + ' is helping ' + ally.name, 'success');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Ready: declare a held action + trigger (DM resolves it) ─
function processPlayerReady(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c) return;
  if (req.wait) { if (c.readied && c.readied.now) { delete c.readied.now; shut('oa-modal'); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); } return; } // not yet, they keep holding it
  if (!requireTurn(c)) return;
  if (combatActive && !actionAvailable(c, 'action')) { rejectPlayer(c, 'Already used your action this turn'); return; }
  if (req.spell) { if (!combatActive || !readySpell(c, req)) return; }
  else { if (combatActive) spendActionFor(c, 'action');
  c.readied = { action: String(req.action || 'an action').slice(0, 60), trigger: String(req.trigger || '').slice(0, 120) };
  var atk = req.attack && trustedAction(c, req.attack); if (atk) c.readied.attack = atk.name; }
  logCombat(c.name + ' is ready to ' + readyTo(c.readied) + (c.readied.trigger ? ', when ' + low(c.readied.trigger) : ''), 'info');
  showToast(c.name + ' is waiting for the right moment', 'info');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

function readyWindow(c) {
  popup('oa-modal', 420, 2680, '<h3>Now, ' + esc(c.name) + '</h3><p class="note" style="margin-bottom:14px;">' + esc(c.readied.action) + '. ' + esc(c.owner || c.name) + ' can answer on the phone.</p><div class="modal-btns"><button class="btn btn-ghost" onclick="leaving=null;shut(\'oa-modal\');dmOpenActMenu(' + c.id + ')">Attack for them</button><button class="btn btn-ghost" onclick="letThemGo()">Not yet</button></div>', letThemGo);
}
function castHeld(id) { var c = byId(id), pc = heroOf(c); shut('oa-modal'); if (!c || !c.readied) return; var i = heroSpells(pc).findIndex(function(s) { return !s.itemId && low(s.name) === low(c.readied.spell); }); if (i >= 0) dmCastFor(id, i); }
// DM (or trigger) resolves / clears a readied action
function clearReadied(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c || !c.readied) return;
  // A spell they're holding: their phone casts it, or the DM does
  if (c.readied.spell && !c.reactionUsed && combatantCanAct(c).ok) {
    c.readied.now = uniqueId(); renderCombatants();
    popup('oa-modal', 420, 2680, '<h3>Now, ' + esc(c.name) + '</h3><p class="note" style="margin-bottom:14px;">' + esc(c.readied.action) + '. ' + esc(c.name) + ' can do it on the phone.</p><div class="modal-btns"><button class="btn btn-ghost" onclick="castHeld(' + c.id + ')">Cast it for them</button><button class="btn btn-ghost" onclick="processPlayerReady({combatantId:' + c.id + ',wait:true})">Not yet</button></div>');
    if (window.cloudSaveNow) window.cloudSaveNow(); return;
  }
  // A hero with an attack ready: their phone asks at whom, and they roll it
  if (c.readied.attack && c.type === 'ally' && !c.reactionUsed && combatantCanAct(c).ok) {
    leaving = { id: uniqueId(), ready: c.readied.attack, when: c.readied.trigger || '', heroes: [{ id: c.id, name: c.name }] };
    readyWindow(c);
    if (window.cloudSaveNow) window.cloudSaveNow(); return;
  }
  snapshotBeforeAction(c.name + ' done waiting');
  logCombat(c.name + (c.type !== 'ally' && combatActive ? ' was waiting for this' : ' is done waiting'), 'info', c.readied.action);
  if (c.type !== 'ally') { if (combatActive) c.now = fairNow(c); showToast('Now: ' + readyTo(c.readied), 'info'); setTimeout(function() { dmOpenActMenu(combatantId); }, 0); }
  letHeldGo(c);
  c.reactionUsed = true; // a readied action uses your reaction
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Concentration links: buff dies when the caster's focus breaks ──
function dropLinkedConditions(casterName, spellName) {
  clearBlasts(casterName + '|' + spellName); dropLinkedShapes(casterName, spellName);
  var dropped = endLinkedEffects(casterName, spellName);
  combatants.forEach(function(c) {
    var meta = c.condMeta || {};
    (c.conditions || []).slice().forEach(function(cond) {
      var m = meta[cond];
      if (m && m.linkedCaster === casterName && m.linkedSpell === spellName) {
        c.conditions = c.conditions.filter(function(x) { return x !== cond; });
        delete meta[cond];
        dropped.push(c.name + ' is no longer ' + low(cond));
      }
    });
  });
  if (dropped.length) {
    logCombat(sayNames(dropped), 'info');
    renderCombatants();
  }
}

// ─── DM economy overrides: you're the boss ───────────────────
function dmGrantAction(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  c._surgeExtra = (c._surgeExtra || 0) + 1;
    logCombat(c.name + ' gets another action from the DM', 'round');
  var m = document.getElementById('dm-act-modal');
  if (m) { m.remove(); dmOpenActMenu(combatantId); }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

function dmResetEconomy(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  c.turnUsed = { actions: 0, bonus: false, movedFt: 0 }; var stood = (mapState.tokens || {})[c.id]; if (stood && c.type !== 'ally') c.turnUsed.from = { x: stood.x, y: stood.y };
  c.reactionUsed = false;
  c._surgeExtra = 0; // "as if their turn just started" — granted extras reset too
  var m = document.getElementById('dm-act-modal');
  if (m) { m.remove(); dmOpenActMenu(combatantId); }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}
