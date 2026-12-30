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
  // Class-feature stances (toggled, not afflictions)
  'Raging':       { resistPhysical: true, bonusMeleeDamage: 2 },
  'Reckless':     { selfAdv: true, attackersAdv: true },
  'Dodging':      { attackersDis: true },
  'Hastened':     { extraAction: 1, acMod: 2, speedFactor: 2 },
  'Slowed':       { acMod: -2, halfSpeed: true },
  'Shielded':     { acMod: 5 }, // Shield spell — until the start of their next turn
  'Blessed':      { attackMod: 2, saveMod: 2 },   // Bless (≈ +1d4)
  'Baned':        { attackMod: -2, saveMod: -2 }, // Bane (≈ -1d4)
  'Bardic Die':   {},                             // spend it at the table, DM removes
  'Half Cover':   { acMod: 2, dexSaveMod: 2 },
  '3/4 Cover':    { acMod: 5, dexSaveMod: 5 },
  'Disengaged':   {},
  'Hidden':       { selfAdv: true, attackersDis: true }, // unseen: adv to attack, attackers have dis (revealed on attack)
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
function hasCunningAction(pc) { return !!pc && /rogue/i.test(pc.cls || '') && (parseInt(pc.level, 10) || 1) >= 2; }
var CUNNING = { Dash: 1, Disengage: 1, Hide: 1 };
// Spells the rules cast as a bonus action
var BONUS_SPELLS = /^(mass )?healing word$|^misty step$|^spiritual weapon$|^shield of faith$|^hex$|^hunter.s mark$|^sanctuary$|^divine favor$|^expeditious retreat$|^magic weapon$|^flame blade$|^shillelagh$|^(branding|searing|thunderous|wrathful|blinding|staggering|banishing) smite$|^ensnaring strike$|^hail of thorns$|^zephyr strike$|^holy weapon$|^compelled duel$|^kinetic jaunt$|^dragon.s breath$/i;
function spellCost(s) { return s.cost === 'bonus' || (s.cost === undefined && BONUS_SPELLS.test(String(s.name || '').trim())) ? 'bonus' : 'action'; }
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
  if (pc && (pc.features || []).indexOf('Extra Attack') >= 0) return 2;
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
  return tu.actions < maxActionsFor(c);
}

function spendActionFor(c, cost) {
  var tu = ensureTurnUsed(c);
  if (cost === 'bonus') tu.bonus = true;
  else tu.actions++;
}

// Effective AC including condition modifiers (Haste +2, Slow -2)
function conditionACMod(c) {
  var m = 0;
  (c.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn];
    if (eff && eff.acMod) m += eff.acMod;
  });
  return m + buffMods(c).ac;
}

// ─── Timed buffs ─────────────────────────────────────────────
// A buff is a named, self-expiring effect (Haste, Bless, Heroism, a potion, a
// spell) stored on the combatant as { name, rounds, effects }. Buffs feed the same
// combat math as items/conditions and tick down in endTurnProcessing. Works for
// players AND monsters (a hasted enemy is just as real).
var BUFF_LIBRARY = {
  'Hasted':        { rounds: 10, effects: { ac: 2, extraAction: 1, dexSaveAdv: true },       icon: '💨', desc: '+2 AC, an extra action, advantage on Dex saves' },
  'Blessed':       { rounds: 10, effects: { attack: 2, save: 2 },                            icon: '✨', desc: '+1d4 (≈+2) to attacks and saves' },
  'Baned':         { rounds: 10, effects: { attack: -2, save: -2 },                          icon: '💀', desc: '−1d4 (≈−2) to attacks and saves' },
  'Heroic':        { rounds: 10, effects: { tempHp: 10, conditionImmune: ['Frightened'] },   icon: '🦁', desc: '10 temp HP, immune to Frightened (Heroism)' },
  'Giant Might':   { rounds: 10, effects: { attack: 2, damage: 4, advStrength: true },        icon: '🪓', desc: 'Giant Strength — bigger hits, mighty Str' },
  'Raging':        { rounds: 10, effects: { damage: 2, resist: ['slashing','piercing','bludgeoning'] }, icon: '😡', desc: '+2 melee damage, resist physical' },
  'Shielded':      { rounds: 1,  effects: { ac: 5 },                                          icon: '🛡', desc: '+5 AC until your next turn (Shield spell)' },
  'Hexed':         { rounds: 10, effects: { extraDamageOnHit: '1d6' },                        icon: '🔮', desc: '+1d6 necrotic on your hits (Hex)' },
  'Hunter’s Mark': { rounds: 10, effects: { extraDamageOnHit: '1d6' },                        icon: '🎯', desc: '+1d6 on your hits' },
  'Fire Warded':   { rounds: 10, effects: { resist: ['fire'] },                              icon: '🔥', desc: 'Resistance to fire' },
  'Cold Warded':   { rounds: 10, effects: { resist: ['cold'] },                              icon: '❄', desc: 'Resistance to cold' },
  'Mage Armor':    { rounds: 80, effects: { ac: 3 },                                          icon: '🌀', desc: '+3 AC (base 13+Dex, modeled as +3)' },
  'Hasted (Speed)':{ rounds: 10, effects: { ac: 2, extraAction: 1, speed: 30 },               icon: '⚡', desc: 'Potion of Speed — Haste + fast' },
  'Invisible':     { rounds: 10, effects: { advAttack: true },                               icon: '👻', desc: 'Unseen — advantage on attacks (until you attack/cast)' },
  'Flying':        { rounds: 10, effects: { speed: 20 },                                      icon: '🕊', desc: 'Flight (adds speed)' },
  'Protected':     { rounds: 10, effects: { ac: 1, save: 1 },                                 icon: '🕊', desc: '+1 AC and saves (Shield of Faith / Protection)' }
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
function buffOnHitDice(c) {
  var riders = [];
  (c && c.buffs || []).forEach(function(b) {
    if (b.effects && b.effects.extraDamageOnHit) riders.push({ dice: b.effects.extraDamageOnHit, type: b.effects.extraDamageType || 'necrotic', label: b.name });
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
  c.buffs.push({ id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()), name: name, rounds: r, icon: preset.icon || '✨', effects: preset.effects || {} });
  if (preset.effects && preset.effects.tempHp) grantTempHp(c, preset.effects.tempHp);
  if (typeof logCombat === 'function') logCombat('✨ ' + c.name + ' gains ' + name + ' (' + r + ' rounds)', 'heal');
  if (typeof showToast === 'function') showToast('✨ ' + c.name + ' — ' + name + '!', 'success');
  if (typeof renderCombatants === 'function') renderCombatants();
  if (window.cloudSave) window.cloudSave();
}
function removeBuff(c, name) {
  if (!c || !c.buffs) return;
  c.buffs = c.buffs.filter(function(b) { return b.name !== name; });
  if (typeof renderCombatants === 'function') renderCombatants();
  if (window.cloudSave) window.cloudSave();
}
// Tick every buff on a combatant down one round; drop the expired ones.
function tickBuffs(c) {
  if (!c || !c.buffs || !c.buffs.length) return;
  c.buffs = c.buffs.filter(function(b) {
    b.rounds = (b.rounds || 0) - 1;
    if (b.rounds <= 0) {
      if (typeof logCombat === 'function') logCombat('⏳ ' + b.name + ' fades from ' + c.name, 'info');
      if (typeof showToast === 'function') showToast('⏳ ' + c.name + ' — ' + b.name + ' wore off', 'info');
      return false;
    }
    return true;
  });
}

// Called when a combatant's turn STARTS: fresh economy, stances that
// last "until the start of your next turn" fall off.
function startTurnFor(c) {
  if (!c) return;
  c.turnUsed = { actions: 0, bonus: false, movedFt: 0 };
  c._surgeExtra = 0;
  c.reactionUsed = false;
  if (c.legendary) c.legendary.used = 0; // legendary pool refreshes on its own turn
  // Summons/minions share their owner's turn — fresh economy for them too
  combatants.forEach(function(u) {
    if (u.owner && u.owner === c.name) { u.turnUsed = { actions: 0, bonus: false, movedFt: 0 }; u.reactionUsed = false; }
  });
  var expiring = ['Reckless', 'Dodging', 'Disengaged', 'Shielded'];
  if (c.conditions && c.conditions.some(function(x) { return expiring.indexOf(x) >= 0; })) {
    c.conditions = c.conditions.filter(function(x) { return expiring.indexOf(x) < 0; });
  }
  // An unused readied action is lost at the start of your next turn
  if (c.readied) { logCombat('⏳ ' + c.name + '\'s readied action expires unused', 'info'); c.readied = null; }
}

// Called when a combatant's turn ENDS: repeat saves + durations (all auto)
function endTurnProcessing(c) {
  if (!c) return;
  tickBuffs(c); // timed buffs count down and expire on your turn's end
  if (!c.conditions || !c.conditions.length) return;
  var meta = c.condMeta || {};
  var saveEntries = [];
  c.conditions.slice().forEach(function(cond) {
    var m = meta[cond];
    if (!m) return;
    if (m.saveAbility && m.saveDC) {
      var bonus = saveBonusFor(c, m.saveAbility);
      saveEntries.push({ id: cond, label: c.name + ' — ' + m.saveAbility.toUpperCase() + ' save vs ' + cond, sub: 'DC ' + m.saveDC + ' · bonus ' + (bonus >= 0 ? '+' : '') + bonus, adv: 0, _dc: m.saveDC, _bonus: bonus });
    } else if (m.rounds !== undefined && m.rounds !== null) {
      m.rounds--;
      if (m.rounds <= 0) {
        c.conditions = c.conditions.filter(function(x) { return x !== cond; });
        delete meta[cond];
        logCombat('⏳ ' + cond + ' expired on ' + c.name, 'info');
        showToast('⏳ ' + c.name + ' — ' + cond + ' wore off', 'info');
      }
    }
  });
  if (saveEntries.length) {
    requestRolls('⏳ End of ' + c.name + '\'s turn — condition saves', saveEntries, function(results) {
      saveEntries.forEach(function(en) {
        var total = (results[en.id] || 10) + en._bonus;
        if (total >= en._dc) {
          c.conditions = (c.conditions || []).filter(function(x) { return x !== en.id; });
          delete (c.condMeta || {})[en.id];
          logCombat('✓ ' + c.name + ' shook off ' + en.id + ' (' + total + ' vs DC ' + en._dc + ')', 'heal');
          showToast('✓ ' + c.name + ' is no longer ' + en.id, 'success');
        } else {
          logCombat('✗ ' + c.name + ' still ' + en.id + ' (' + total + ' vs DC ' + en._dc + ')', 'info');
        }
      });
      renderCombatants();
      if (window.cloudSave) window.cloudSave();
    });
  }
}

// ─── Dice ────────────────────────────────────────────────────
function rollDiceExpr(str) {
  var m = String(str || '').trim().match(/^(\d*)d(\d+)\s*([+-]\s*\d+)?$/i);
  if (!m) return { total: 0, rolls: [], mod: 0, text: str };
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
function avgDiceExpr(str) {
  var m = String(str || '').trim().match(/^(\d*)d(\d+)\s*([+-]\s*\d+)?$/i);
  if (!m) return 0;
  var count = parseInt(m[1]) || 1, sides = parseInt(m[2]);
  var mod = m[3] ? parseInt(m[3].replace(/\s/g, '')) : 0;
  return count * (sides + 1) / 2 + mod;
}

function rollD20WithAdvState(advState) {
  var a = Math.floor(Math.random() * 20) + 1;
  if (advState === 0) return a;
  var b = Math.floor(Math.random() * 20) + 1;
  return advState > 0 ? Math.max(a, b) : Math.min(a, b);
}

// ─── Defenses: resistance / immunity / vulnerability ─────────
// Returns {taken, notes[]} applying 5e order: immune → resist → vulnerable.
function applyDamageWithDefenses(target, amount, dmgType) {
  var notes = [];
  var taken = amount;
  var conds = target.conditions || [];
  var resistAll = conds.some(function(c) { return (CONDITION_EFFECTS[c] || {}).resistAll; });
  var buffResist = buffMods(target).resist; // timed buffs (Fire Warded, Rage...)
  if (dmgType && DAMAGE_TYPES.indexOf(dmgType) >= 0) {
    if ((target.immune || []).indexOf(dmgType) >= 0) {
      notes.push('immune to ' + dmgType + ' — no damage');
      return { taken: 0, notes: notes };
    }
    var physRes = ['slashing','piercing','bludgeoning'].indexOf(dmgType) >= 0 &&
      conds.some(function(c) { return (CONDITION_EFFECTS[c] || {}).resistPhysical; });
    if ((target.resist || []).indexOf(dmgType) >= 0 || buffResist.indexOf(dmgType) >= 0 || resistAll || physRes) {
      taken = Math.floor(taken / 2);
      notes.push('halved to ' + taken + ' (' + (resistAll ? 'petrified' : physRes ? 'raging — resists physical' : 'resistant to ' + dmgType) + ')');
    }
    if ((target.vuln || []).indexOf(dmgType) >= 0) {
      taken = taken * 2;
      notes.push('doubled to ' + taken + ' (vulnerable to ' + dmgType + ')');
    }
  } else if (resistAll) {
    taken = Math.floor(taken / 2);
    notes.push('halved to ' + taken + ' (petrified)');
  }
  return { taken: taken, notes: notes };
}

// Central HP-loss application: temp HP soaks first, then real HP, with 5e's
// downed-target (auto death-save failures) and massive-damage instant-death
// rules. `taken` is post-resistance damage. Returns {realTaken, absorbed, notes}.
// opts: { crit } two failures instead of one on a downed target;
//        { riderDamage } same-hit add-on (Smite) — skip the separate auto-fail.
function applyHpDamage(target, taken, opts) {
  opts = opts || {};
  var notes = [];
  taken = Math.max(0, Math.round(taken));
  var dyingAlly = target.hp <= 0 && target.type === 'ally' && !target.isDead &&
                  (target.conditions || []).indexOf('Stable') < 0;

  // Temp HP soaks first (doesn't stack with real HP; separate pool)
  var absorbed = 0;
  if ((target.tempHp || 0) > 0 && taken > 0) {
    absorbed = Math.min(target.tempHp, taken);
    target.tempHp = Math.max(0, target.tempHp - absorbed);
    taken -= absorbed;
    notes.push('🛡 ' + absorbed + ' soaked by temp HP' + (target.tempHp > 0 ? ' (' + target.tempHp + ' left)' : ' (gone)'));
  }

  // Damage to a creature already at 0 HP → death-save failures / instant death
  if (dyingAlly && taken > 0 && !opts.riderDamage) {
    if (taken >= (target.maxHp || 1)) {
      target.isDead = true;
      notes.push('☠ ' + taken + ' ≥ max HP — INSTANT DEATH');
      return { realTaken: 0, absorbed: absorbed, notes: notes, instantDeath: true };
    }
    var fails = opts.crit ? 2 : 1;
    target.deathFail = (target.deathFail || 0) + fails;
    notes.push('💀 struck while down — ' + fails + ' death-save failure' + (fails > 1 ? 's' : ''));
    if (target.deathFail >= 3) { target.isDead = true; notes.push('☠ ' + target.name + ' dies'); }
    return { realTaken: 0, absorbed: absorbed, notes: notes, autoFail: fails };
  }

  var prevHp = target.hp;
  var overkill = taken - prevHp; // damage that spills past 0
  if (taken > 0 && overkill >= (target.maxHp || 1) && prevHp > 0) {
    target.hp = 0;
    if (target.type === 'ally') target.isDead = true;
    notes.push('☠ MASSIVE DAMAGE (' + overkill + ' past 0 ≥ max HP) — instant death!');
    return { realTaken: prevHp, absorbed: absorbed, notes: notes, instantDeath: true };
  }
  target.hp = Math.max(0, prevHp - taken);
  if (prevHp > 0 && target.hp === 0) notes.push(target.name + ' drops to 0 HP!');
  return { realTaken: prevHp - target.hp, absorbed: absorbed, notes: notes };
}

// Apply a list of rider-damage entries ({dice, type, label?, onCrit?}) to a target
// that was just hit. Each entry is typed and passes through the target's defenses
// independently, then applied as riderDamage (won't itself trigger downed auto-fails).
// Weapon dice double on a crit; a trailing flat "+N" is not doubled.
function applyRiderDamage(target, riders, result) {
  if (!riders || !riders.length || typeof rollDiceExpr !== 'function') return;
  riders.forEach(function(rd) {
    if (!rd || !rd.dice) return;
    if (rd.onCrit && !result.crit) return;
    var rt = rollDiceExpr(rd.dice).total;
    if (result.crit) rt += rollDiceExpr(String(rd.dice).replace(/[+-]\s*\d+$/, '')).total;
    var rtype = rd.type || '';
    var rdef = applyDamageWithDefenses(target, rt, rtype);
    var prev = target.hp;
    var rdd = applyHpDamage(target, rdef.taken, { riderDamage: true, crit: result.crit });
    if (typeof checkConcentration === 'function' && rdef.taken > 0) checkConcentration(target, rdef.taken);
    result.riderTotal = (result.riderTotal || 0) + rdef.taken;
    result.notes.push('☠ +' + rdef.taken + (rtype ? ' ' + rtype : '') + (rd.label ? ' (' + rd.label + ')' : '') + ' rider' + (prev !== target.hp ? '' : ''));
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
  var speed = baseFt || 30;
  // Boots of Speed, winged boots, etc. add to base before conditions scale it.
  var spc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === c.name; });
  if (spc && typeof equipmentMods === 'function') speed += equipmentMods(spc).speed || 0;
  speed += buffMods(c).speed || 0; // Haste/Fly/Boots buffs
  var conds = c.conditions || [];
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
var THROWN_WEAPON = /dagger|handaxe|hand axe|spear|javelin|trident|light hammer|hatchet|dart/i;
function isMeleeAttack(attacker, target, action) {
  var range = parseInt(action.range) || 5;
  if (range <= 5) return true;
  if (!(action.melee || range <= 10 || (THROWN_WEAPON.test(action.name || '') && !/^darts?$/i.test(action.name || '')))) return false;
  var ap = (mapState.tokens || {})[attacker.id], tp = (mapState.tokens || {})[target.id];
  return !ap || !tp || dmDistFt(ap, tp) <= (range <= 10 ? range : 5);
}
function computeAttackContext(attacker, target, action) {
  var isMelee = isMeleeAttack(attacker, target, action);
  var adv = false, dis = false, autoCrit = false;
  var notes = [];
  // Firing a bow with a sword in your face: disadvantage
  if (!isMelee && typeof mapState !== 'undefined' && mapState.tokens) {
    var aPos = mapState.tokens[attacker.id];
    if (aPos) {
      var crowded = combatants.some(function(en) {
        if (en.id === attacker.id || en.hp <= 0 || en.type === attacker.type) return false;
        var ep = mapState.tokens[en.id];
        return ep && dmDistFt(aPos, ep) <= 5;
      });
      if (crowded) { dis = true; notes.push('enemy within melee reach — ranged attack (disadvantage)'); }
    }
  }
  (attacker.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn]; if (!eff) return;
    if (eff.selfDis) { dis = true; notes.push('you are ' + cn.toLowerCase() + ' (disadvantage)'); }
    if (eff.selfAdv) { adv = true; notes.push('you are ' + cn.toLowerCase() + ' (advantage)'); }
  });
  if (buffMods(attacker).advAttack) { adv = true; notes.push('buffed (advantage)'); }
  if (exhaustionLevel(attacker) >= 3) { dis = true; notes.push('exhaustion ' + exhaustionLevel(attacker) + ' (disadvantage)'); }
  (target.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn]; if (!eff) return;
    if (eff.attackersAdv) { adv = true; notes.push('target is ' + cn.toLowerCase() + ' (advantage)'); }
    if (eff.attackersDis) { dis = true; notes.push('target is ' + cn.toLowerCase() + ' (disadvantage)'); }
    if (eff.meleeAttackersAdv && isMelee) { adv = true; notes.push('target is ' + cn.toLowerCase() + ', melee (advantage)'); }
    if (eff.rangedAttackersDis && !isMelee) { dis = true; notes.push('target is ' + cn.toLowerCase() + ', ranged (disadvantage)'); }
    if (eff.autoCritMelee && isMelee) { autoCrit = true; notes.push('target is ' + cn.toLowerCase() + ' — melee hits are CRITICAL'); }
  });
  var net = (adv && dis) ? 0 : adv ? 1 : dis ? -1 : 0;
  if (adv && dis) notes.push('advantage and disadvantage cancel — roll normally');
  return { net: net, autoCrit: autoCrit, isMelee: isMelee, notes: notes };
}

// Class saving-throw proficiencies (PHB) — every plus that should apply, applies
var SAVE_PROFICIENCIES = {
  Barbarian: ['str','con'], Bard: ['dex','cha'], Cleric: ['wis','cha'], Druid: ['int','wis'],
  Fighter: ['str','con'], Monk: ['str','dex'], Paladin: ['wis','cha'], Ranger: ['str','dex'],
  Rogue: ['dex','int'], Sorcerer: ['con','cha'], Warlock: ['wis','cha'], Wizard: ['int','wis']
};

// Ability mod for saves: PCs use their sheet + save proficiency; monsters estimate +1
function saveBonusFor(combatant, ability) {
  var bonus = 1;
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === combatant.name; });
  if (pc && pc[ability]) {
    var score = typeof effectiveAbility === 'function' ? effectiveAbility(pc, ability) : pc[ability];
    bonus = Math.floor((score - 10) / 2);
    var profs = SAVE_PROFICIENCIES[pc.cls] || [];
    if (profs.indexOf(ability) >= 0) {
      bonus += typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
    }
  }
  if (pc && typeof equipmentMods === 'function') bonus += equipmentMods(pc).save || 0; // Cloak/Ring of Protection etc.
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
function saveAdvFor(combatant) {
  return exhaustionLevel(combatant) >= 3 ? -1 : 0;
}

// ─── Saving throws — routed to the player who has to make them ───
// A player-controlled ally gets the prompt on THEIR phone (they roll their
// own d20); monsters roll at the DM's table via the roll modal.
function resolveSaveOutcome(c, ability, dc, roll, meta) {
  meta = meta || {};
  var sb = saveBonusFor(c, ability);
  var total = (parseInt(roll) || 10) + sb;
  var passed = total >= dc;
  if (!passed && typeof maybeLegendaryResist === 'function' && maybeLegendaryResist(c, ability)) passed = true;
  var kind = meta.kind || 'apply';
  if (kind === 'shake') {
    // Re-save to throw off an ongoing condition (success removes it)
    if (passed) {
      c.conditions = (c.conditions || []).filter(function(x) { return x !== meta.condition; });
      if (c.condMeta) delete c.condMeta[meta.condition];
      logCombat('✓ ' + c.name + ' shakes off ' + meta.condition + ' (' + total + ' vs DC ' + dc + ')', 'heal');
      showToast('✓ ' + c.name + ' is no longer ' + meta.condition, 'success');
    } else {
      logCombat('✗ ' + c.name + ' still ' + meta.condition + ' (' + total + ' vs DC ' + dc + ')', 'info');
    }
  } else if (meta.half) {
    // Damage with a save: full on a failure, half (or none) on a success
    var dmg = passed ? (meta.half.onSave === 'none' ? 0 : Math.floor(meta.half.amount / 2)) : meta.half.amount;
    var hd = applyDamageWithDefenses(c, dmg, meta.half.type);
    var hdd = applyHpDamage(c, hd.taken, {});
    if (hd.taken > 0) checkConcentration(c, hd.taken);
    logCombat('✨ ' + (meta.source || 'Effect') + ' → ' + c.name + ': ' + (passed ? 'SAVED' : 'FAILED') + ' (' + total + ' vs DC ' + dc + '), ' + hd.taken + ' ' + (meta.half.type || '') + ' dmg' + (hdd.notes.length ? ' · ' + hdd.notes.join(' · ') : ''), passed ? 'info' : 'damage');
    showToast((passed ? '✓ ' : '✗ ') + c.name + (passed ? ' saves: ' : ' fails: ') + hd.taken + ' damage', passed ? 'info' : 'warn');
    window.lastActionResult = { id: uniqueId(), kind: 'spell', caster: meta.half.caster || meta.source, spellName: meta.source, slotLevel: 0, damageType: meta.half.type,
      targets: [{ name: c.name, type: c.type, save: { ability: ability.toUpperCase(), dc: dc, total: total, saved: passed }, taken: hd.taken, defNotes: hd.notes.concat(hdd.notes) }], notes: [], ts: new Date().toISOString() };
    if (!passed && meta.condition) { c.conditions = c.conditions || []; if (c.conditions.indexOf(meta.condition) < 0) c.conditions.push(meta.condition); }
  } else {
    // Save-or-suffer (apply the condition on a failure)
    if (passed) {
      logCombat('✓ ' + c.name + ' saves' + (meta.condition ? ' vs ' + meta.condition : '') + ' (' + total + ' vs DC ' + dc + ')', 'info');
      showToast('✓ ' + c.name + ' saves!', 'info');
    } else if (meta.condition && ((c.conditionImmune || []).indexOf(meta.condition) >= 0 || buffMods(c).conditionImmune.indexOf(meta.condition) >= 0)) {
      // Item/monster/buff grants immunity to this very condition — the save failure is moot
      logCombat('🛡 ' + c.name + ' fails but is immune to ' + meta.condition + ' — no effect', 'info');
      showToast('🛡 ' + c.name + ' is immune to ' + meta.condition, 'info');
    } else if (meta.condition) {
      c.conditions = c.conditions || [];
      if (c.conditions.indexOf(meta.condition) < 0) c.conditions.push(meta.condition);
      c.condMeta = c.condMeta || {};
      c.condMeta[meta.condition] = { saveAbility: ability, saveDC: dc };
      if (meta.duration) c.condMeta[meta.condition].rounds = parseInt(meta.duration) || 0; // ticks down in endTurnProcessing
      logCombat('⚡ ' + c.name + ' FAILS (' + total + ' vs DC ' + dc + ') — now ' + meta.condition + (meta.duration ? ' (' + meta.duration + 'r)' : ''), 'damage');
      showToast('⚡ ' + c.name + ' is ' + meta.condition + '!', 'danger');
    } else {
      logCombat('✗ ' + c.name + ' fails the save (' + total + ' vs DC ' + dc + ')', 'damage');
    }
  }
  if (meta.tag && typeof stageSaveOutcome === 'function') stageSaveOutcome(meta.tag, c, passed);
  renderCombatants();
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
    // Monster estimate: half its CR-ish (fall back to a modest +2) plus a proficiency guess
    return 2;
  }
  var score = typeof effectiveAbility === 'function' ? effectiveAbility(pc, ability) : (pc[ability] || 10);
  var bonus = Math.floor((score - 10) / 2);
  if (isSkill) {
    var rank = (pc.skills && pc.skills[checkKey]) || 0;
    bonus += (typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2) * rank;
    var mods = typeof equipmentMods === 'function' ? equipmentMods(pc) : { skills: {} };
    bonus += (mods.skills && (mods.skills[checkKey] || 0)) + (mods.skills && mods.skills.all || 0);
  }
  return bonus;
}
function resolveCheckOutcome(c, checkKey, dc, roll, meta) {
  meta = meta || {};
  var b = checkBonusFor(c, checkKey);
  var total = (parseInt(roll) || 10) + b;
  var passed = total >= dc;
  var label = meta.label || checkLabel(checkKey);
  if (passed) {
    logCombat('✓ ' + c.name + ' succeeds on ' + label + ' (' + total + ' vs DC ' + dc + ')', 'heal');
    showToast('✓ ' + c.name + ' passes the ' + label + ' (' + total + ' vs DC ' + dc + ')', 'success');
  } else {
    logCombat('✗ ' + c.name + ' fails ' + label + ' (' + total + ' vs DC ' + dc + ')', 'info');
    showToast('✗ ' + c.name + ' fails the ' + label + ' (' + total + ' vs DC ' + dc + ')', 'warn');
  }
  if (window.cloudSave) window.cloudSave();
  return passed;
}
function promptCheck(target, checkKey, dc, meta) {
  meta = meta || {};
  if (!target) return;
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === target.name; });
  var b = checkBonusFor(target, checkKey);
  var label = meta.label || checkLabel(checkKey);
  if (pc && target.type === 'ally') {
    window.pendingCheck = {
      id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()),
      combatantId: target.id, pcName: target.name, check: checkKey, label: label,
      dc: dc, bonus: b, source: meta.source || ''
    };
    logCombat('🎲 ' + target.name + ' — ' + label + ' check (DC ' + dc + ') prompted on their phone', 'info');
    showCheckWaitBar();
    if (window.cloudSaveNow) window.cloudSaveNow(); else if (window.cloudSave) window.cloudSave();
  } else {
    requestRolls('🎲 ' + label + ' — ' + target.name,
      [{ id: 'r', label: target.name + ' — ' + label, sub: 'DC ' + dc + ' · bonus ' + (b >= 0 ? '+' : '') + b }],
      function(results) { resolveCheckOutcome(target, checkKey, dc, results.r, meta); });
  }
}
function showCheckWaitBar() {
  var old = document.getElementById('check-wait-bar'); if (old) old.remove();
  var p = window.pendingCheck; if (!p) return;
  var bar = document.createElement('div');
  bar.id = 'check-wait-bar'; bar.className = 'wait-bar';
  bar.innerHTML = '<div class="wait-row"><span>Waiting for <strong>' + esc(p.pcName) + '</strong>: ' + esc(p.label) + ' DC ' + p.dc + '</span>' +
    '<button class="btn btn-gold btn-sm" onclick="dmRollPendingCheck()">Roll for them</button>' +
    '<button class="btn btn-ghost btn-sm" aria-label="Cancel this check" onclick="window.pendingCheck=null;showCheckWaitBar();cloudSaveNow&&cloudSaveNow()">✕</button></div>';
  document.body.appendChild(bar);
}
function dmRollPendingCheck() {
  var p = window.pendingCheck; if (!p) return;
  var c = combatants.find(function(x) { return x.id === p.combatantId; });
  requestRolls('🎲 ' + p.label, [{ id: 'r', label: p.pcName + ' — ' + p.label, sub: 'DC ' + p.dc + ' · bonus ' + (p.bonus >= 0 ? '+' : '') + p.bonus }], function(res) {
    if (window.pendingCheck !== p) return;
    window.pendingCheck = null; showCheckWaitBar();
    if (c) resolveCheckOutcome(c, p.check, p.dc, res.r, { label: p.label, source: p.source });
  });
}
function processPlayerSkillCheck(req) {
  var pending = window.pendingCheck;
  if (!pending || String(pending.id) !== String(req.checkId)) return;
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  window.pendingCheck = null; showCheckWaitBar();
  if (c) resolveCheckOutcome(c, pending.check, pending.dc, req.roll, { label: pending.label, source: pending.source });
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// DM: ask a creature for an ability/skill check. Player allies roll on their phone;
// monsters roll in the DM modal. Opens a small picker for the skill + DC.
function dmRequestCheck(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var existing = document.getElementById('dm-check-modal'); if (existing) existing.remove();
  var ov = document.createElement('div');
  ov.id = 'dm-check-modal';
  ov.className = 'modal-overlay show';
  ov.style.zIndex = '2700';
  var skillOpts = Object.keys(SKILL_ABILITY).map(function(k) {
    return '<option value="' + k + '">' + checkLabel(k) + ' (' + SKILL_ABILITY[k].toUpperCase() + ')</option>';
  }).join('');
  var abilOpts = ['str','dex','con','int','wis','cha'].map(function(a) {
    return '<option value="' + a + '">' + a.toUpperCase() + ' (raw ability)</option>';
  }).join('');
  ov.innerHTML = '<div class="modal" style="max-width:420px;width:94%;">' +
    '<h3 style="font-family:Cinzel,serif;color:var(--gold);margin-bottom:8px;">🎲 ' + esc(c.name) + ' — check or save</h3>' +
    '<div class="field-group"><label>Check</label><select id="dmck-skill" style="width:100%;">' +
      '<optgroup label="Saving throws">' + ['str','dex','con','int','wis','cha'].map(function(a) { return '<option value="save:' + a + '">' + a.toUpperCase() + ' save</option>'; }).join('') + '</optgroup><optgroup label="Skills">' + skillOpts + '</optgroup><optgroup label="Raw ability">' + abilOpts + '</optgroup></select></div>' +
    '<div class="field-group"><label>DC</label><input id="dmck-dc" type="number" value="15" style="width:90px;text-align:center;"></div>' +
    '<div style="font-size:11px;color:var(--text-dim);margin-bottom:10px;">' + (c.type === 'ally' ? 'Prompts ' + c.name + ' to roll on their phone.' : 'You roll for ' + c.name + ' in the roll modal.') + '</div>' +
    '<div class="modal-btns">' +
      '<button class="btn btn-gold" onclick="dmFireCheck(' + combatantId + ')">🎲 Ask for the roll</button>' +
      '<button class="btn btn-ghost" onclick="document.getElementById(\'dm-check-modal\').remove()">Cancel</button>' +
    '</div></div>';
  ov.addEventListener('click', function(e) { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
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

function promptSave(target, ability, dc, meta) {
  meta = meta || {};
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === target.name; });
  var sb = saveBonusFor(target, ability);
  var adv = saveAdvFor(target);
  if (pc && target.type === 'ally') {
    // A queue: two heroes can be saving at once and neither prompt is lost
    window.saveQueue = (window.saveQueue || []).filter(function(q) { return !(q.combatantId === target.id && q.source === (meta.source || '')); });
    window.saveQueue.push({
      id: uniqueId(), combatantId: target.id, pcName: target.name, ability: ability, dc: dc,
      bonus: sb, adv: adv, kind: meta.kind || 'apply', condition: meta.condition || '',
      duration: meta.duration || 0, half: meta.half || null, tag: meta.tag || '',
      source: meta.source || '', prompt: meta.prompt || ''
    });
    logCombat('🎲 ' + target.name + ' must make a DC ' + dc + ' ' + ability.toUpperCase() + ' save — prompted on their phone', 'info');
    saveQueueChanged();
  } else {
    requestRolls('⚡ ' + (meta.source || 'Save') + ' — ' + target.name + ' saves' + (meta.condition ? ' vs ' + meta.condition : ''),
      [{ id: 'r', label: target.name + ' — ' + ability.toUpperCase() + ' save', sub: 'DC ' + dc + ' · bonus ' + (sb >= 0 ? '+' : '') + sb + (adv < 0 ? ' · disadvantage' : ''), adv: adv }],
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
  bar.innerHTML = '<div class="wait-title">Waiting for saves</div>' + q.map(function(s) {
    return '<div class="wait-row"><span><strong>' + esc(s.pcName) + '</strong> DC ' + s.dc + ' ' + esc(String(s.ability).toUpperCase()) + (s.source ? ' · ' + esc(s.source) : '') + '</span>' +
      '<button class="btn btn-gold btn-sm" onclick="dmRollPendingSave(' + s.id + ')">Roll for them</button>' +
      '<button class="btn btn-ghost btn-sm" aria-label="Cancel this save" onclick="cancelSave(' + s.id + ')">✕</button></div>';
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
  requestRolls('⚡ ' + c.name + ' saves', [{ id: 'r', label: c.name + ' — ' + String(ps.ability).toUpperCase() + ' save', sub: 'DC ' + ps.dc + ' · bonus ' + (ps.bonus >= 0 ? '+' : '') + ps.bonus, adv: ps.adv }],
    function(results) {
      if (!takeSave(function(s) { return s.id === ps.id; })) return; // the player beat you to it
      finishSave(ps, c, results.r);
    });
}

// The player rolled their save on their phone
function processPlayerSaveRoll(req) {
  var ps = takeSave(function(s) { return s.combatantId === req.combatantId && (!req.saveId || String(s.id) === String(req.saveId)); });
  if (!ps) return;
  finishSave(ps, combatants.find(function(x) { return x.id === req.combatantId; }), req.roll);
}

// Attack roll modifier from conditions (Bless +2, Bane -2) and timed buffs
function conditionAttackMod(c) {
  var m = 0;
  (c.conditions || []).forEach(function(cn) {
    var eff = CONDITION_EFFECTS[cn];
    if (eff && eff.attackMod) m += eff.attackMod;
  });
  return m + buffMods(c).attack;
}

// A player's request got refused — tell THEIR screen, not just the DM's
function rejectPlayer(c, msg) {
  window.lastRejection = { id: Date.now(), combatantId: (c && c.id) || c, msg: msg, ts: new Date().toISOString() };
  if (window.cloudSaveNow) window.cloudSaveNow();
}

function pvLogTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function logCombat(text, type) {
  combatLog.unshift({ round: currentRound || 0, text: text, type: type || 'info', time: pvLogTime() });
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
      loot: battlefieldLoot, pendingXP: pendingXP, stage: typeof stage !== 'undefined' ? stage : null, map: withMap ? mapState : null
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
    btn.textContent = '↶ Undo' + (top && btn.dataset.undo !== 'short' ? ' ' + top.label : '');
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
  combatants = s.combatants; round = s.round; currentTurn = s.currentTurn; combatActive = s.combatActive;
  if (s.map) mapState = s.map; else { mapState.tokens = s.tokens; mapState.props = s.props; }
  // Journals may have been written since: keep the newer text
  s.party.forEach(function(p) { var now = party.find(function(x) { return x.id === p.id; }); if (now) { p.journal = now.journal; p.avatar = now.avatar; p.avatarFace = now.avatarFace; } });
  party = s.party; battlefieldLoot = s.loot; pendingXP = s.pendingXP;
  if (typeof stage !== 'undefined' && s.stage) { stage = s.stage; if (typeof renderDirector === 'function') renderDirector(); }
  ['lastActionResult', 'pendingSave', 'pendingCheck', 'pendingDamage', 'pendingReaction', 'pendingSmite'].forEach(function(k) { window[k] = null; });
  window.saveQueue = []; if (typeof _stageFoes !== 'undefined') _stageFoes = {};
  ['save-wait-bar', 'damage-wait-bar', 'check-wait-bar', 'dm-roll-modal'].forEach(function(id) { var el = document.getElementById(id); if (el) el.remove(); });
  _rollGroups = {};
  if (typeof savePartyStorage === 'function') savePartyStorage();
  renderParty();
  updateRoundDisplay();
  renderCombatants(); renderMap(); renderUndo();
  if (typeof renderXP === 'function') renderXP();
  logCombat('↶ DM undid ' + step.label, 'round');
  showToast('↶ Undid ' + step.label, 'success');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// Healing, done one way everywhere: getting up clears death saves and "Stable".
function healCreature(c, amount) {
  if (c.isDead) return 0;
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
  if (!can.ok) {
    showToast('🚫 ' + attacker.name + ' can\'t act — ' + can.reason, 'warn');
    if (opts.source === 'player') rejectPlayer(attacker, "You can't act — you're " + can.reason);
    return null;
  }
  if (window.pendingReaction && window.pendingReaction.targetId !== attacker.id) clearPendingReaction();
  if (window.pendingSmite && window.pendingSmite.attackerId !== attacker.id) window.pendingSmite = null;

  snapshotBeforeAction(attacker.name + "'s " + a.name); // before anything is spent

  // Action economy: attacks/heals cost your Action (or Bonus if flagged).
  // Extra Attack / multiattack: N weapon swings per Action.
  var cost = a.cost === 'bonus' ? 'bonus' : 'action';
  var multiNote = '';
  if (combatActive && a.cost !== 'legendary' && a.cost !== 'reaction') {
    var per = (a.kind !== 'heal' && cost === 'action') ? attacksPerActionFor(attacker) : 1;
    var tuE = ensureTurnUsed(attacker);
    var midSwing = per > 1 && (tuE.attacksMade || 0) > 0;
    if (!midSwing && !actionAvailable(attacker, cost) && opts.source === 'player') {
      showToast('🚫 ' + attacker.name + ' already used their ' + cost + ' this turn', 'warn');
      rejectPlayer(attacker, 'Already used your ' + cost + ' this turn');
      dropSnapshot();
      return null;
    }
    if (per > 1) {
      tuE.attacksMade = (tuE.attacksMade || 0) + 1;
      multiNote = '⚔ attack ' + tuE.attacksMade + ' of ' + per;
      if (tuE.attacksMade >= per) { spendActionFor(attacker, cost); tuE.attacksMade = 0; }
    } else {
      spendActionFor(attacker, cost); // spent whether it hits or not — DM act-as is never blocked
    }
  }
  if (a.cost === 'legendary' && attacker.legendary) {
    if (attacker.legendary.used >= attacker.legendary.max) {
      showToast('🚫 ' + attacker.name + ' has no legendary actions left this round', 'warn');
      dropSnapshot();
      return null;
    }
    attacker.legendary.used++;
  }

  // Item-granted actions with limited charges (wands, staves): spend one, or block.
  if (a.sourceItemId && a.chargesMax !== undefined) {
    if (!spendItemCharge(attacker, a)) {
      showToast('🔋 ' + a.name + ' has no charges left', 'warn');
      if (opts.source === 'player') rejectPlayer(attacker, a.name + ' is out of charges (recharges on a rest)');
      undoLastSilently();
      return null;
    }
  }

  var result = {
    id: Date.now(),
    kind: a.kind === 'heal' ? 'heal' : 'attack',
    attacker: attacker.name,
    target: target.name,
    actionName: a.name,
    notes: multiNote ? [multiNote] : [],
    ts: new Date().toISOString()
  };

  if (a.forcesSave) return resolveForcedSave(attacker, target, a, opts);

  if (result.kind === 'attack') {
    var ctx = computeAttackContext(attacker, target, a);
    result.advState = ctx.net;
    result.advNotes = ctx.notes;
    var hr = attackHitResult(attacker, target, a, opts.roll !== null && opts.roll !== undefined ? opts.roll : rollD20WithAdvState(ctx.net));
    var roll = hr.roll, bonus = hr.bonus, total = hr.total, effAC = hr.effAC, crit = hr.crit, hit = hr.hit;
    if (hr.condMod) result.notes.push((hr.condMod > 0 ? '+' : '') + hr.condMod + ' ' + ((attacker.conditions || []).indexOf('Blessed') >= 0 ? 'blessed' : (attacker.conditions || []).indexOf('Baned') >= 0 ? 'baned' : 'buff'));
    if (hr.critBlocked) result.notes.push(target.name + '\'s armor turns the crit into a normal hit'); // Adamantine
    result.roll = roll; result.bonus = bonus; result.total = total;
    result.targetAC = effAC; result.hit = hit; result.crit = hit && crit;
    learnFromAttack(target);
    if (attacker.type === 'ally') consumeAmmoFor(attacker, a);
    // Attacking reveals a hidden creature and spends a Help advantage
    if ((attacker.conditions || []).indexOf('Hidden') >= 0) {
      attacker.conditions = attacker.conditions.filter(function(x) { return x !== 'Hidden'; });
      result.notes.push('revealed by attacking');
    }
    if ((attacker.conditions || []).indexOf('Helped') >= 0) {
      attacker.conditions = attacker.conditions.filter(function(x) { return x !== 'Helped'; });
      if (attacker.condMeta) delete attacker.condMeta['Helped'];
      result.notes.push('used the Help (advantage)');
    }

    if (hit) {
      var amount;
      if (opts.damageRoll !== null && opts.damageRoll !== undefined) {
        // Damage entered/animated at the table already includes the crit dice
        amount = Math.max(0, parseInt(opts.damageRoll) || 0);
      } else {
        var dmg = rollDiceExpr(a.dice);
        amount = dmg.total;
        if (result.crit) amount += rollDiceExpr(String(a.dice).replace(/[+-]\s*\d+$/, '')).total;
      }
      if (ctx.isMelee) {
        (attacker.conditions || []).forEach(function(cn) {
          var bmd = (CONDITION_EFFECTS[cn] || {}).bonusMeleeDamage;
          if (bmd) { amount += bmd; result.notes.push('+' + bmd + ' rage damage'); }
        });
      }
      // Timed-buff flat damage (Giant Strength, Rage buff, etc.)
      var bDmg = buffMods(attacker).damage;
      if (bDmg) { amount += bDmg; result.notes.push('+' + bDmg + ' buff damage'); }
      // Sneak Attack: rogues with advantage, automatically, once per turn
      var sneakPc = party.find(function(p) { return p.name === attacker.name && (p.features || []).indexOf('Sneak Attack') >= 0; });
      if (sneakPc && ctx.net > 0 && !ensureTurnUsed(attacker).sneakUsed) {
        var sneakDice = Math.ceil((sneakPc.level || 1) / 2);
        var sneak = rollDiceExpr(sneakDice + 'd6');
        amount += sneak.total;
        ensureTurnUsed(attacker).sneakUsed = true;
        result.notes.push('🗡 +' + sneak.total + ' SNEAK ATTACK (' + sneakDice + 'd6)');
      }
      var dmgType = a.damageType || inferDamageType(a.name);
      var def = applyDamageWithDefenses(target, amount, dmgType);
      result.rawAmount = amount;
      result.amount = def.taken;
      learnDefense(target, dmgType, def.notes);
      result.damageType = dmgType || '';
      result.notes = result.notes.concat(def.notes);
      var prevHp = target.hp, prevTemp = target.tempHp || 0, prevFails = target.deathFail || 0;
      var dd = applyHpDamage(target, def.taken, { crit: result.crit, attack: true });
      result.hpBefore = prevHp; result.tempBefore = prevTemp; result.failsBefore = prevFails;
      result.notes = result.notes.concat(dd.notes);
      if (typeof checkConcentration === 'function' && def.taken > 0) checkConcentration(target, def.taken);

      // Rider damage: extra dice of another type on every hit (e.g. a Flame Tongue's
      // 2d6 fire, the poison hatchet's 2d10 poison). Each rider is typed separately so
      // the target's own resistances/immunities apply per type. Weapon dice double on
      // a crit (5e RAW); the flat part does not. A rider flagged onCrit only lands on crits.
      applyRiderDamage(target, a.riderDamage, result);
      applyRiderDamage(target, buffOnHitDice(attacker), result); // Hex / Hunter's Mark
      // Vs-type bonus (e.g. +2d6 vs undead) — needs the target tagged with a creatureType.
      if (a.vsType && target.creatureType) {
        var vk = String(target.creatureType).toLowerCase();
        var vExpr = a.vsType[vk] || a.vsType[vk + 's'] || a.vsType.all;
        if (vExpr) applyRiderDamage(target, [{ dice: vExpr, type: (a.damageType || 'slashing'), label: 'vs ' + vk }], result);
      }

      // Condition rider: on-hit save-or-suffer
      if (a.applyCondition && CONDITION_EFFECTS[a.applyCondition] !== undefined) {
        if (a.saveAbility && a.saveDC) {
          // Player targets roll on their own phone; monsters roll at the table
          result.notes.push(target.name + ' must make a DC ' + a.saveDC + ' ' + a.saveAbility.toUpperCase() + ' save or be ' + a.applyCondition);
          promptSave(target, a.saveAbility, a.saveDC, { kind: 'apply', condition: a.applyCondition, source: a.name, duration: a.saveDuration });
        } else if ((target.conditionImmune || []).indexOf(a.applyCondition) >= 0) {
          result.notes.push(target.name + ' is immune to ' + a.applyCondition);
        } else {
          target.conditions = target.conditions || [];
          if (target.conditions.indexOf(a.applyCondition) < 0) target.conditions.push(a.applyCondition);
          if (a.saveDuration) { target.condMeta = target.condMeta || {}; target.condMeta[a.applyCondition] = Object.assign({}, target.condMeta && target.condMeta[a.applyCondition], { rounds: parseInt(a.saveDuration) || 0 }); }
          result.appliedCondition = a.applyCondition;
          result.notes.push(target.name + ' is now ' + a.applyCondition + '!');
        }
      }

      logCombat('⚔ ' + attacker.name + (result.crit ? ' CRIT ' : ' hit ') + target.name + ' with ' + a.name + ' (' + roll + '+' + bonus + '=' + total + ' vs AC ' + result.targetAC + ') — ' + def.taken + (a.damageType ? ' ' + a.damageType : '') + ' dmg (' + prevHp + '→' + target.hp + ' HP)' + (result.notes.length ? ' · ' + result.notes.join(' · ') : ''), 'damage');
      showToast((result.crit ? '💥 CRIT! ' : '⚔ ') + attacker.name + ' hit ' + target.name + ' for ' + def.taken, 'success');
    } else {
      result.amount = 0;
      logCombat('⚔ ' + attacker.name + ' missed ' + target.name + ' with ' + a.name + ' (' + roll + '+' + bonus + '=' + total + ' vs AC ' + result.targetAC + ')', 'info');
      showToast('🛡 ' + attacker.name + ' missed ' + target.name, 'info');
    }
  } else {
    var heal = rollDiceExpr(a.dice);
    var prev = target.hp;
    healCreature(target, heal.total);
    result.amount = target.hp - prev;
    result.hit = true;
    // Healing wakes the unconscious
    if (prev === 0 && target.hp > 0) {
      result.notes.push(target.name + ' regains consciousness!');
    }
    logCombat('❤ ' + attacker.name + ' healed ' + target.name + ' with ' + a.name + ' for ' + result.amount + ' (' + prev + '→' + target.hp + ' HP)' + (result.notes.length ? ' · ' + result.notes.join(' · ') : ''), 'heal');
    showToast('❤ ' + attacker.name + ' healed ' + target.name + ' for ' + result.amount, 'success');
  }

  window.lastActionResult = result;
  if (result.kind === 'attack' && target.type === 'ally') offerReaction(target, result, attacker);
  // Divine Smite: a paladin just connected in melee — offer to burn a slot
  if (result.kind === 'attack' && result.hit && ctx.isMelee && opts.source === 'player') {
    var smitePc = party.find(function(p) { return p.name === attacker.name && (p.features || []).indexOf('Divine Smite') >= 0; });
    if (smitePc && (smitePc.spellSlots || []).some(function(sl) { return sl.max > 0 && sl.used < sl.max; })) {
      window.pendingSmite = { id: Date.now(), attackerId: attacker.id, attackerName: attacker.name, targetId: target.id, targetName: target.name,
        slots: (smitePc.spellSlots || []).map(function(sl, i) { return { level: i + 1, free: sl.max - sl.used, max: sl.max }; }).filter(function(o) { return o.max > 0; }),
        crit: !!result.crit, ts: new Date().toISOString() };
    }
  } else if (window.pendingSmite && opts.source === 'player') {
    window.pendingSmite = null;
  }
  renderCombatants();
  if (typeof renderMap === 'function') renderMap();
  if (window.cloudSave) window.cloudSave();
  return result;
}

// Wand of Fireballs, Wand of Paralysis…: no attack roll, the target saves instead.
function resolveForcedSave(attacker, target, a, opts) {
  var meta = { source: a.name.replace(/\s*\(.*\)$/, ''), condition: a.applyCondition || '', duration: a.saveDuration };
  if (a.dice) {
    var amount = opts.damageRoll !== null && opts.damageRoll !== undefined ? Math.max(0, parseInt(opts.damageRoll) || 0) : rollDiceExpr(a.dice).total;
    meta.half = { amount: amount, type: a.damageType || '', onSave: a.saveHalf ? 'half' : 'none', caster: attacker.name };
  }
  logCombat('✨ ' + attacker.name + ' uses ' + a.name + ' on ' + target.name, 'info');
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

function clearPendingReaction() { window.pendingReaction = null; }

function offerReaction(target, result, attacker) {
  if (!combatActive || target.reactionUsed) return;
  var pc = party.find(function(p) { return p.name === target.name; });
  if (!pc) return;
  var offers = [];
  (pc.spells || []).forEach(function(s) {
    var trig = REACTION_SPELLS[s.name];
    if (!trig) return;
    var lvl = Math.max(1, s.level || 1);
    var slotOk = (pc.spellSlots || []).some(function(sl, i) { return i + 1 >= lvl && sl.max > 0 && sl.used < sl.max; });
    if (!slotOk) return;
    if (s.name === 'Shield' && result.hit && result.roll !== 20 && result.total < result.targetAC + 5) {
      offers.push({ spell: 'Shield', desc: '+5 AC — turns that ' + result.total + ' into a MISS (' + result.amount + ' damage undone) and shields you this round' });
    }
    if (s.name === 'Hellish Rebuke' && result.hit && result.amount > 0) {
      offers.push({ spell: 'Hellish Rebuke', desc: 'hellfire engulfs ' + attacker.name + ' — DEX save or 2d10 fire' });
    }
  });
  // Uncanny Dodge (rogue feature): halve the damage — no slot needed
  if ((pc.features || []).indexOf('Uncanny Dodge') >= 0 && result.hit && result.amount > 1) {
    offers.push({ spell: 'Uncanny Dodge', desc: 'roll with the blow — take ' + Math.floor(result.amount / 2) + ' instead of ' + result.amount });
  }
  if (!offers.length) return;
  window.pendingReaction = {
    id: Date.now(), targetId: target.id, targetName: target.name,
    attackerId: attacker.id, attackerName: attacker.name,
    amount: result.amount || 0, offers: offers,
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
function restoreAfterReaction(target, pending, undone) {
  var before = typeof pending.hpBefore === 'number' ? pending.hpBefore : target.maxHp;
  var left = Math.max(0, pending.amount - undone);
  var temp = pending.tempBefore || 0;
  target.tempHp = Math.max(0, temp - left);
  target.hp = Math.max(target.hp, before - Math.max(0, left - temp));
  target.deathFail = pending.failsBefore || 0;
  if (target.hp > 0) { target.isDead = false; target.conditions = (target.conditions || []).filter(function(x) { return x !== 'Unconscious'; }); }
}

function processPlayerReaction(req) {
  var pending = window.pendingReaction;
  if (!pending || pending.id !== req.reactionId || pending.targetId !== req.combatantId) {
    if (req.accept) showToast('⏳ Too late — the moment passed', 'info');
    clearPendingReaction();
    if (window.cloudSave) window.cloudSave();
    return;
  }
  clearPendingReaction();
  if (!req.accept) { if (window.cloudSave) window.cloudSave(); return; }
  var target = combatants.find(function(x) { return x.id === pending.targetId; });
  var attacker = combatants.find(function(x) { return x.id === pending.attackerId; });
  var pc = party.find(function(p) { return target && p.name === target.name; });
  if (!target || !pc || target.reactionUsed) return;
  snapshotBeforeAction(target.name + "'s reaction");
  target.reactionUsed = true;

  if (req.spell === 'Shield') {
    burnLowestSlot(pc, 1);
    restoreAfterReaction(target, pending, pending.amount);
    target.conditions = target.conditions || [];
    if (target.conditions.indexOf('Shielded') < 0) target.conditions.push('Shielded');
    logCombat('🛡✨ ' + target.name + ' casts SHIELD — the blow glances off! ' + pending.amount + ' damage undone, +5 AC until their next turn', 'heal');
    showToast('🛡✨ ' + target.name + ' — SHIELD!', 'success');
    window.lastActionResult = { id: Date.now(), kind: 'spell', caster: target.name, spellName: 'Shield', slotLevel: 1,
      targets: [], notes: ['⚡ Reaction! The blow glances off — ' + pending.amount + ' damage undone', '+5 AC until their next turn'], ts: new Date().toISOString() };
  } else if (req.spell === 'Uncanny Dodge') {
    var back = pending.amount - Math.floor(pending.amount / 2);
    restoreAfterReaction(target, pending, back);
    logCombat('🌀 ' + target.name + ' UNCANNY DODGE — rolls with the blow, ' + back + ' damage shrugged off', 'heal');
    showToast('🌀 ' + target.name + ' — Uncanny Dodge!', 'success');
    window.lastActionResult = { id: Date.now(), kind: 'spell', caster: target.name, spellName: 'Uncanny Dodge', slotLevel: 0,
      targets: [], notes: ['⚡ Reaction! Damage halved — ' + back + ' shrugged off'], ts: new Date().toISOString() };
  } else if (req.spell === 'Hellish Rebuke') {
    burnLowestSlot(pc, 1);
    var dc = spellSaveDC(pc, { level: 1 });
    var sb = saveBonusFor(attacker, 'dex');
    logCombat('🔥 ' + target.name + ' casts HELLISH REBUKE at ' + attacker.name + '!', 'damage');
    requestRolls('🔥 Hellish Rebuke — ' + attacker.name + ' saves', [{ id: 'r', label: attacker.name + ' — DEX save', sub: 'DC ' + dc + ' · bonus ' + (sb >= 0 ? '+' : '') + sb, adv: 0 }], function(results) {
      var total = (results.r || 10) + sb;
      var saved = total >= dc;
      var dmg = rollDiceExpr('2d10').total;
      var amt = saved ? Math.floor(dmg / 2) : dmg;
      var def = applyDamageWithDefenses(attacker, amt, 'fire');
      var ddHR = applyHpDamage(attacker, def.taken, {});
      logCombat('🔥 Hellish Rebuke: ' + attacker.name + ' ' + (saved ? 'saves (' + total + '), ' : 'FAILS (' + total + '), ') + def.taken + ' fire' + (def.notes.concat(ddHR.notes).length ? ' · ' + def.notes.concat(ddHR.notes).join(', ') : ''), 'damage');
      window.lastActionResult = { id: Date.now(), kind: 'spell', caster: target.name, spellName: 'Hellish Rebuke', slotLevel: 1,
        targets: [{ name: attacker.name, type: attacker.type, save: { ability: 'DEX', dc: dc, roll: results.r || 10, bonus: sb, total: total, saved: saved }, taken: def.taken, defNotes: def.notes }],
        notes: ['⚡ Reaction!'], ts: new Date().toISOString() };
      renderCombatants();
      if (window.cloudSave) window.cloudSave();
    });
  }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Player request pipeline ─────────────────────────────────
function processPlayerAction(req) {
  if (!req || !req.type) return;
  try {
    if (req.type === 'move') processPlayerMove(req);
    else if (req.type === 'action') processPlayerCombatAction(req);
    else if (req.type === 'endTurn') processPlayerEndTurn(req);
    else if (req.type === 'addCharacter') processPlayerAddCharacter(req);
    else if (req.type === 'deathSave') processPlayerDeathSave(req);
    else if (req.type === 'toggleFeature') processToggleFeature(req);
    else if (req.type === 'equipItem') processEquipItem(req);
    else if (req.type === 'journal') processJournal(req);
    else if (req.type === 'setLook') processSetLook(req);
    else if (req.type === 'castSpell') processCastSpell(req);
    else if (req.type === 'useItem') processUseItem(req);
    else if (req.type === 'reaction') processPlayerReaction(req);
    else if (req.type === 'smite') processPlayerSmite(req);
    else if (req.type === 'inspire') processPlayerInspire(req);
    else if (req.type === 'useInspiration') processUseInspiration(req);
    else if (req.type === 'standUp') processPlayerStandUp(req);
    else if (req.type === 'help') processPlayerHelp(req);
    else if (req.type === 'ready') processPlayerReady(req);
    else if (req.type === 'saveRoll') processPlayerSaveRoll(req);
    else if (req.type === 'skillCheck') processPlayerSkillCheck(req);
    else if (req.type === 'pickupLoot') processPickupLoot(req);
    else if (req.type === 'partyNote') processPartyNote(req);
    else if (req.type === 'stashTake') processStashTake(req);
    else if (req.type === 'stashContribute') processStashContribute(req);
    else if (req.type === 'damageRoll') processPlayerDamageRoll(req);
    else if (req.type === 'recategorize') processRecategorizeItem(req);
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
  showToast('🚫 ' + c.name + ' tried to act out of turn', 'warn');
  rejectPlayer(c, "Not your turn yet!");
  return false;
}

function heroBaseSpeed(c) {
  var pc = party.find(function(p) { return p.name === c.name; });
  return parseInt((pc && pc.speed) || c.speed, 10) || 30;
}
function processPlayerMove(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || c.type !== 'ally') return;
  if (!requireTurn(c)) return;
  var can = combatantCanAct(c);
  var speed = combatantSpeedFt(c, heroBaseSpeed(c)) * dashFactor(c);
  if (speed === 0 || !can.ok) {
    showToast('🚫 ' + c.name + ' can\'t move (' + ((c.conditions || []).join(', ') || can.reason) + ')', 'warn');
    rejectPlayer(c, "You can't move — " + ((c.conditions || []).join(', ') || can.reason));
    return;
  }
  if (typeof mapState === 'undefined') return;
  var x = Math.max(0, Math.min(mapState.cols - 1, parseInt(req.x) || 0));
  var y = Math.max(0, Math.min(mapState.rows - 1, parseInt(req.y) || 0));
  var drop = gorgeBlocks(mapState, typeof stageCuts === 'function' ? stageCuts() : [], mapState.tokens[c.id], x, y);
  if (drop) { showToast('🚫 ' + c.name + ' tried to walk where there is no ground', 'warn'); rejectPlayer(c, drop); return; }
  // No two creatures in the same square
  var occupied = combatants.some(function(o) {
    if (o.id === c.id || o.hp <= 0) return false;
    var op = mapState.tokens[o.id];
    return op && op.x === x && op.y === y;
  });
  var bumped = occupied && combatants.find(function(o) { var op = mapState.tokens[o.id]; return o.id !== c.id && o.hp > 0 && op && op.x === x && op.y === y; });
  if (bumped && isSecret(bumped, mapState)) {
    // Don't give the ambush away: the phone hears nothing odd, the DM does
    showToast('👁 ' + c.name + ' is about to walk into ' + bumped.name + ' (unseen). Your call.', 'warn');
    rejectPlayer(c, 'Hold on. Your DM is thinking about that move…');
    return;
  }
  if (occupied) {
    showToast('🚫 That square is occupied', 'warn');
    rejectPlayer(c, 'That square is occupied');
    return;
  }
  // Movement budget: distance walked accumulates across the whole turn
  var from = mapState.tokens[c.id];
  var dist = from ? dmDistFt(from, { x: x, y: y }) : 0;
  if (combatActive) {
    var tu = ensureTurnUsed(c);
    if (tu.movedFt + dist > speed) {
      showToast('🚫 ' + c.name + ' only has ' + Math.max(0, speed - tu.movedFt) + ' ft of movement left', 'warn');
      rejectPlayer(c, 'Only ' + Math.max(0, speed - tu.movedFt) + ' ft of movement left');
      return;
    }
  }
  snapshotBeforeAction(c.name + "'s move");
  if (combatActive) ensureTurnUsed(c).movedFt += dist;
  mapState.tokens[c.id] = { x: x, y: y };
  if (from) checkOpportunityAttacks(c, from, { x: x, y: y });
  carveFogAroundParty();
  if (typeof renderMap === 'function') renderMap();
  logCombat('🥾 ' + c.name + ' moved', 'info');
  showToast('🥾 ' + c.name + ' moved', 'info');
  if (window.cloudSave) window.cloudSave();
}

function trustedAction(c, name) {
  if (!name) return null;
  var pc = party.find(function(p) { return p.name === c.name; });
  var list = pc ? effectiveActions(pc).concat(c.actions || []) : (c.actions || []);
  var want = String(name).toLowerCase();
  // the request was cleaned on arrival, so compare against cleaned names too
  return list.find(function(x) { return x.name.toLowerCase() === want || cleanText(x.name, 400).toLowerCase() === want; }) || null;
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
  if (!requireTurn(attacker)) return;
  // Never trust the numbers a phone sends: use the DM's own copy of that attack
  var a = trustedAction(attacker, (req.action || {}).name);
  if (!a) { rejectPlayer(attacker, "That isn't on your character sheet any more"); return; }
  // Attacks: confirm the hit automatically, then the PLAYER rolls their own
  // damage on their phone. Heals and misses resolve straight away.
  if (a.kind !== 'heal' && !a.forcesSave && target) {
    // Economy pre-check so a blocked attack doesn't leave a dangling prompt —
    // if they can't attack, let resolveCombatAction reject + notify the player.
    var cost = a.cost === 'bonus' ? 'bonus' : 'action';
    var per = attacksPerActionFor(attacker);
    var tuE = ensureTurnUsed(attacker);
    var midSwing = per > 1 && (tuE.attacksMade || 0) > 0;
    if (combatActive && a.cost !== 'legendary' && a.cost !== 'reaction' && !midSwing && !actionAvailable(attacker, cost)) {
      resolveCombatAction(req.combatantId, req.targetId, a, { roll: req.roll, source: 'player' });
      return;
    }
    var hr = attackHitResult(attacker, target, a, req.roll);
    if (hr.hit) {
      window.pendingDamage = {
        id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()),
        combatantId: attacker.id, targetId: target.id, pcName: attacker.name, targetName: target.name,
        action: a, roll: hr.roll, crit: hr.crit,
        dice: critDiceExpr(a.dice, hr.crit), damageType: a.damageType || ''
      };
      logCombat('⚔ ' + attacker.name + (hr.crit ? ' CRITS ' : ' hits ') + target.name + ' with ' + a.name + ' (' + hr.total + ' vs AC ' + hr.effAC + ') — waiting for their damage roll', 'info');
      if (window.cloudSaveNow) window.cloudSaveNow(); else if (window.cloudSave) window.cloudSave();
      showDamageWaitBar(attacker, target, hr.crit);
      return;
    }
  }
  resolveCombatAction(req.combatantId, req.targetId, a, { roll: req.roll, source: 'player' });
}

// Player rolled their damage on their phone
function processPlayerDamageRoll(req) {
  var pd = window.pendingDamage;
  if (!pd || pd.combatantId !== req.combatantId || (req.damageId && String(req.damageId) !== String(pd.id))) return;
  var bar = document.getElementById('damage-wait-bar'); if (bar) bar.remove();
  var amount = Math.max(0, Math.min(diceMax(pd.dice), parseInt(req.damage) || 0)); // can't beat the dice
  window.pendingDamage = null;
  resolveCombatAction(pd.combatantId, pd.targetId, pd.action, { roll: pd.roll, source: 'player', damageRoll: amount });
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// DM fallback bar while a player rolls their damage
function showDamageWaitBar(attacker, target, crit) {
  var old = document.getElementById('damage-wait-bar'); if (old) old.remove();
  var bar = document.createElement('div');
  bar.id = 'damage-wait-bar';
  bar.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:5000;display:flex;gap:10px;align-items:center;background:linear-gradient(135deg,rgba(60,20,15,0.97),rgba(40,12,8,0.97));border:1px solid rgba(224,80,80,0.5);border-radius:10px;padding:12px 18px;box-shadow:0 8px 30px rgba(0,0,0,0.7);';
  bar.innerHTML = '<span style="font-family:Cinzel,serif;font-size:13px;color:#ffb0a0;">' + (crit ? '💥 CRIT — ' : '⚔ Hit — ') + esc(attacker.name) + ' is rolling damage on ' + esc(target.name) + '…</span>' +
    '<button class="btn btn-gold btn-sm" onclick="dmRollPendingDamage()">🎲 Roll for them</button>' +
    '<button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'damage-wait-bar\').remove()">Dismiss</button>';
  document.body.appendChild(bar);
}

function dmRollPendingDamage() {
  var pd = window.pendingDamage; if (!pd) return;
  var bar = document.getElementById('damage-wait-bar'); if (bar) bar.remove();
  var amount = rollDiceExpr(pd.dice).total;
  window.pendingDamage = null;
  resolveCombatAction(pd.combatantId, pd.targetId, pd.action, { roll: pd.roll, source: 'player', damageRoll: amount });
  if (window.cloudSaveNow) window.cloudSaveNow();
}

function processPlayerEndTurn(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || c.type !== 'ally' || !requireTurn(c)) return;
  if (!combatActive) return;
  logCombat('⏭ ' + c.name + ' ended their turn', 'round');
  if (typeof nextTurn === 'function') nextTurn();
  if (window.cloudSave) window.cloudSave();
}

// ─── DM act-as: run any combatant's actions through the engine ─
function dmOpenActMenu(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === c.name; });
  var actions = (c.actions && c.actions.length) ? c.actions : (pc ? effectiveActions(pc) : []);
  if (!actions.length) { dmEditActions(combatantId); return; }

  var existing = document.getElementById('dm-act-modal');
  if (existing) existing.remove();
  var ov = document.createElement('div');
  ov.id = 'dm-act-modal';
  ov.className = 'modal-overlay show';
  ov.style.zIndex = '2600';
  var legInfo = c.legendary ? ' · ⭐ ' + (c.legendary.max - (c.legendary.used || 0)) + '/' + c.legendary.max + ' legendary left' : '';
  var tuA = c.turnUsed || {};
  var econInfo = combatActive ? '⏱ ' + Math.max(0, maxActionsFor(c) - (tuA.actions || 0)) + '/' + maxActionsFor(c) + ' actions · bonus ' + (tuA.bonus ? 'spent' : 'free') : '';
  var inner = '<div class="modal" style="max-width:420px;width:95%;">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">' +
      '<h3 style="font-family:Cinzel,serif;color:var(--gold);margin:0;flex:1;">⚔ ' + esc(c.name) + ' acts</h3>' +
      (c.type === 'enemy' ? '<button class="btn btn-ghost btn-sm" style="border-color:rgba(150,110,230,0.4);color:#c8a8ff;" onclick="dmSuggestTactics(' + combatantId + ')" title="Suggest a sensible action and target">🧠 Suggest</button>' : '') +
      '<button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'dm-act-modal\').remove();dmEditActions(' + combatantId + ')">✎ Edit</button>' +
    '</div>' +
    '<div style="font-size:12px;color:var(--text-dim);margin-bottom:6px;">Pick an action, then a target. You enter the rolls (or auto)' + legInfo + '.</div>' +
    (econInfo ? '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;font-size:11px;color:var(--text-dim);">' + econInfo +
      '<button class="btn btn-ghost btn-sm" onclick="dmGrantAction(' + combatantId + ')" title="House-rule an extra action for this turn">+1 action</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="dmResetEconomy(' + combatantId + ')" title="Fresh action/bonus/movement — as if their turn just started">↺ Refresh turn</button>' +
    '</div>' : '') +
    '<div id="dm-tactics-box" style="margin-bottom:10px;"></div>';
  actions.forEach(function(a, i) {
    inner += '<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px;background:rgba(0,0,0,0.25);">' +
      '<span>' + (a.kind === 'heal' ? '❤' : '⚔') + '</span>' +
      '<div style="flex:1;">' +
        '<div style="font-size:14px;color:var(--parchment);">' + esc(a.name) + '</div>' +
        '<div style="font-size:11px;color:var(--text-dim);">' + (a.cost === 'legendary' ? '⭐ legendary · ' : a.cost === 'bonus' ? 'bonus · ' : '') + (a.range || 5) + ' ft · ' + (a.dice || '') + (a.kind !== 'heal' ? ' · +' + (a.bonus || 0) + (a.damageType ? ' · ' + a.damageType : '') : '') + '</div>' +
      '</div>' +
      '<button class="btn btn-gold btn-sm" onclick="dmPickTarget(' + combatantId + ',' + i + ')">Use</button>' +
    '</div>';
  });
  // Universal actions any creature can take (like the player action bar)
  if (combatActive) {
    var uni = c.readied
      ? '<button class="btn btn-ghost btn-sm" onclick="clearReadied(' + combatantId + ');document.getElementById(\'dm-act-modal\').remove();" style="border-color:rgba(150,110,230,0.5);color:#c8a8ff;">⚡ Trigger readied: ' + esc(c.readied.action) + '</button>'
      : ['Dodge', 'Dash', 'Disengage', 'Ready'].map(function(k) {
          return '<button class="btn btn-ghost btn-sm" onclick="dmMonsterAction(' + combatantId + ',\'' + k + '\')" title="' + ({ Dodge: 'Attackers roll at disadvantage until your next turn (Action)', Dash: 'Double your movement this turn (Action)', Disengage: 'No opportunity attacks until your next turn (Action)', Ready: 'Prepare an action with a trigger (Action)' })[k] + '">' + k + '</button>';
        }).join('');
    inner += '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 6px;">' + uni + '</div>';
  }
  inner += '<div class="modal-btns"><button class="btn btn-ghost" onclick="document.getElementById(\'dm-act-modal\').remove()">Cancel</button></div></div>';
  ov.innerHTML = inner;
  ov.addEventListener('click', function(e) { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
  window.__dmActActions = actions;
}

// Universal combat actions for any creature the DM runs (Dodge/Dash/Disengage/Ready).
function dmMonsterAction(combatantId, key) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var spend = function(cost) {
    if (!combatActive || cost === 'free') return true;
    if (!actionAvailable(c, cost)) { showToast('🚫 ' + c.name + ' has no ' + cost + ' left', 'warn'); return false; }
    spendActionFor(c, cost); return true;
  };
  var addCond = function(cond) { c.conditions = c.conditions || []; if (c.conditions.indexOf(cond) < 0) c.conditions.push(cond); };
  if (key === 'Dodge') {
    if (!spend('action')) return; addCond('Dodging');
    logCombat('🛡 ' + c.name + ' Dodges — attackers have disadvantage', 'info'); showToast('🛡 ' + c.name + ' is Dodging', 'info');
  } else if (key === 'Disengage') {
    if (!spend('action')) return; addCond('Disengaged');
    logCombat('🏃 ' + c.name + ' Disengages — no opportunity attacks', 'info'); showToast('🏃 ' + c.name + ' Disengaged', 'info');
  } else if (key === 'Dash') {
    if (!spend('action')) return; var tu = ensureTurnUsed(c); tu.dashed = (Number(tu.dashed) || 0) + 1;
    logCombat('💨 ' + c.name + ' Dashes — movement doubled this turn', 'info'); showToast('💨 ' + c.name + ' is Dashing', 'info');
  } else if (key === 'Ready') {
    var act = window.prompt('Ready what action? (e.g. "Bite the first creature that comes close")', '');
    if (!act) return;
    var trig = window.prompt('Triggered when?', '') || '';
    if (!spend('action')) return;
    c.readied = { action: act, trigger: trig };
    logCombat('⏳ ' + c.name + ' readies: ' + act + (trig ? ' (when ' + trig + ')' : ''), 'info'); showToast('⏳ ' + c.name + ' readied an action', 'info');
  }
  renderCombatants();
  if (typeof syncCombatState === 'function') syncCombatState();
  var m = document.getElementById('dm-act-modal'); if (m) m.remove();
}

function dmPickTarget(attackerId, actionIdx) {
  var a = (window.__dmActActions || [])[actionIdx];
  var attacker = combatants.find(function(x) { return x.id === attackerId; });
  if (!a || !attacker) return;
  var modal = document.getElementById('dm-act-modal');
  var targets = combatants.filter(function(c) {
    if (a.kind === 'heal') return c.type === 'ally';
    return c.id !== attackerId && c.hp > 0;
  });
  var inner = '<div class="modal" style="max-width:420px;width:95%;">' +
    '<h3 style="font-family:Cinzel,serif;color:var(--gold);margin-bottom:12px;">' + a.name + ' → target?</h3>';
  var aPos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[attackerId] : null;
  targets.forEach(function(t) {
    var tPos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[t.id] : null;
    var distLbl = '';
    if (aPos && tPos) {
      var ft = dmDistFt(aPos, tPos);
      var far = ft > (a.range || 5);
      distLbl = ' · <span style="color:' + (far ? '#e05050' : '#8fd050') + ';">' + ft + ' ft' + (far ? ' ⚠ out of range' : '') + '</span>';
    }
    inner += '<button style="display:flex;width:100%;align-items:center;gap:8px;padding:9px 12px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px;background:rgba(0,0,0,0.25);color:var(--parchment);cursor:pointer;font-size:14px;" ' +
      'onclick="dmExecuteAction(' + attackerId + ',' + t.id + ',' + actionIdx + ')">' +
      '<span style="color:' + (t.type === 'ally' ? '#90c8ff' : '#ff9090') + ';">' + t.name + '</span>' +
      '<span style="margin-left:auto;font-size:12px;color:var(--text-dim);">' + t.hp + '/' + t.maxHp + ' HP · AC ' + t.ac + distLbl + '</span>' +
    '</button>';
  });
  inner += '<div class="modal-btns"><button class="btn btn-ghost" onclick="document.getElementById(\'dm-act-modal\').remove()">Cancel</button></div></div>';
  modal.innerHTML = inner;
}

// A soft rules warning the DM can wave through. onAllow proceeds; onCancel aborts.
function dmOverrule(message, onAllow, onCancel) {
  var existing = document.getElementById('dm-overrule-modal'); if (existing) existing.remove();
  var ov = document.createElement('div');
  ov.id = 'dm-overrule-modal';
  ov.className = 'modal-overlay show';
  ov.style.zIndex = '3200';
  ov.innerHTML = '<div class="modal" style="max-width:420px;width:92%;text-align:center;">' +
    '<div style="font-size:34px;margin-bottom:6px;">⚠</div>' +
    '<div style="font-size:14px;color:var(--parchment);margin-bottom:16px;line-height:1.5;">' + message + '</div>' +
    '<div style="display:flex;gap:10px;justify-content:center;">' +
      '<button class="btn btn-gold" id="dm-overrule-yes">✔ Overrule — allow it</button>' +
      '<button class="btn btn-ghost" id="dm-overrule-no">Cancel</button>' +
    '</div></div>';
  document.body.appendChild(ov);
  var done = function(fn) { ov.remove(); if (typeof fn === 'function') fn(); };
  document.getElementById('dm-overrule-yes').onclick = function() { done(onAllow); };
  document.getElementById('dm-overrule-no').onclick = function() { done(onCancel); };
  ov.addEventListener('click', function(e) { if (e.target === ov) done(onCancel); });
}

function dmExecuteAction(attackerId, targetId, actionIdx) {
  var a = (window.__dmActActions || [])[actionIdx];
  var modal = document.getElementById('dm-act-modal');
  if (modal) modal.remove();
  if (!a) return;
  var proceed = function() { dmDoAction(attackerId, targetId, a, actionIdx); };
  // Rules Assist: advise (don't block) when a creature acts off its turn or out of
  // range — the DM can Overrule with one click.
  if (typeof strictCombat !== 'undefined' && strictCombat && combatActive) {
    var sAtk = combatants.find(function(x) { return x.id === attackerId; });
    var sTgt = combatants.find(function(x) { return x.id === targetId; });
    var sCur = combatants[currentTurn];
    var sTurn = sCur && sAtk && (sCur.id === sAtk.id || (sAtk.owner && sCur.name === sAtk.owner));
    if (a.cost !== 'legendary' && a.cost !== 'reaction' && !sTurn) {
      dmOverrule('It\'s <strong>' + (sCur ? esc(sCur.name) : '?') + '</strong>\'s turn, not ' + (sAtk ? esc(sAtk.name) : 'theirs') + '\'s. Act anyway?', proceed);
      return;
    }
    if (sAtk && sTgt && typeof mapState !== 'undefined' && mapState.tokens) {
      var sap = mapState.tokens[sAtk.id], stp = mapState.tokens[sTgt.id];
      if (sap && stp && typeof dmDistFt === 'function') {
        var sd = dmDistFt(sap, stp);
        var reach = parseInt(a.range) || 5;
        if (sd > reach) {
          dmOverrule('<strong>' + esc(sTgt.name) + '</strong> is ' + sd + ' ft away — ' + esc(a.name) + ' reaches ' + reach + ' ft. Attack anyway?', proceed);
          return;
        }
      }
    }
  }
  proceed();
}

// The actual attack/heal kickoff (after any Rules Assist overrule).
function dmDoAction(attackerId, targetId, a, actionIdx) {
  if (a.kind === 'heal' || a.forcesSave) {
    resolveCombatAction(attackerId, targetId, a, { roll: null, source: 'dm' });
    return;
  }
  var attacker = combatants.find(function(x) { return x.id === attackerId; });
  var target = combatants.find(function(x) { return x.id === targetId; });
  var ctx = (attacker && target) ? computeAttackContext(attacker, target, a) : { net: 0, notes: [] };
  requestRolls('⚔ ' + (attacker ? attacker.name : '?') + ' — ' + a.name + ' vs ' + (target ? target.name : '?'),
    [{ id: 'r', label: 'Attack roll', sub: '+' + (a.bonus || 0) + ' to hit' + (ctx.notes.length ? ' · ' + ctx.notes.join(', ') : ''), adv: ctx.net }],
    function(results) {
      dmShowHitReveal(attackerId, targetId, actionIdx, results.r);
    });
}

// Shared hit math (no side effects) — used by the DM reveal and player damage routing
function attackHitResult(attacker, target, a, roll) {
  var ctx = computeAttackContext(attacker, target, a);
  roll = Math.max(1, Math.min(20, parseInt(roll) || 1));
  var condMod = conditionAttackMod(attacker);
  var bonus = (parseInt(a.bonus) || 0) + condMod;
  var total = roll + bonus;
  var effAC = (target.ac || 10) + conditionACMod(target);
  var hit = roll === 20 ? true : roll === 1 ? false : total >= effAC;
  var wouldCrit = hit && (roll >= (parseInt(a.critRange) || 20) || ctx.autoCrit);
  return { ctx: ctx, roll: roll, bonus: bonus, condMod: condMod, total: total, effAC: effAC, hit: hit,
    crit: wouldCrit && !target.critImmune, critBlocked: wouldCrit && !!target.critImmune };
}
function critDiceExpr(dice, crit) {
  if (!crit) return dice || '1d6';
  var m = String(dice || '1d6').match(/^(\d*)d(\d+)(.*)$/i);
  return m ? (((parseInt(m[1]) || 1) * 2) + 'd' + m[2] + (m[3] || '')) : (dice || '1d6');
}

// Two-step attack: reveal HIT/MISS (neutral until it lands), then roll damage.
function dmShowHitReveal(attackerId, targetId, actionIdx, roll) {
  var a = (window.__dmActActions || [])[actionIdx];
  var attacker = combatants.find(function(x) { return x.id === attackerId; });
  var target = combatants.find(function(x) { return x.id === targetId; });
  if (!a || !attacker || !target) return;
  var hr = attackHitResult(attacker, target, a, roll);
  var ctx = hr.ctx, bonus = hr.bonus, total = hr.total, effAC = hr.effAC, crit = hr.crit, hit = hr.hit;
  roll = hr.roll;

  var ov = document.createElement('div');
  ov.id = 'dm-hit-modal';
  ov.className = 'modal-overlay show';
  ov.style.zIndex = '2700';
  ov.innerHTML = '<div class="modal" style="max-width:400px;width:94%;text-align:center;">' +
    '<div style="font-family:Cinzel,serif;font-size:15px;color:var(--gold);margin-bottom:4px;">' + esc(attacker.name) + ' → ' + esc(target.name) + '</div>' +
    '<div style="font-size:12px;color:var(--text-dim);margin-bottom:12px;">' + esc(a.name) + ' · ' + roll + (bonus >= 0 ? '+' : '') + bonus + ' = <strong>' + total + '</strong> vs AC ' + effAC + '</div>' +
    '<div id="dm-hit-verdict" style="font-family:Cinzel,serif;font-size:30px;letter-spacing:0.15em;color:var(--text-dim);min-height:40px;">…</div>' +
    '<div id="dm-hit-body" style="margin-top:10px;"></div>' +
  '</div>';
  document.body.appendChild(ov);

  // Neutral for a beat, then reveal
  setTimeout(function() {
    var v = document.getElementById('dm-hit-verdict');
    if (!v) return;
    if (hit) {
      v.textContent = crit ? '💥 CRITICAL HIT!' : '⚔ HIT!';
      v.style.color = crit ? '#ffd700' : '#8fd050';
      dmShowDamageStep(attackerId, targetId, actionIdx, roll, crit);
    } else {
      v.textContent = '🛡 MISS';
      v.style.color = '#ff8080';
      var body = document.getElementById('dm-hit-body');
      if (body) body.innerHTML = '<button class="btn btn-ghost" onclick="document.getElementById(\'dm-hit-modal\').remove()">OK</button>';
      resolveCombatAction(attackerId, targetId, a, { roll: roll, source: 'dm' });
    }
  }, 450);
}

// The damage-roll step: enter it, or animated auto-roll for suspense.
function dmShowDamageStep(attackerId, targetId, actionIdx, roll, crit) {
  var a = (window.__dmActActions || [])[actionIdx];
  if (!a) return;
  // Crit doubles the dice count for the roll the DM makes
  var dice = a.dice || '1d6';
  var critDice = dice;
  if (crit) {
    var m = String(dice).match(/^(\d*)d(\d+)(.*)$/i);
    if (m) critDice = ((parseInt(m[1]) || 1) * 2) + 'd' + m[2] + (m[3] || '');
  }
  var body = document.getElementById('dm-hit-body');
  if (!body) return;
  body.innerHTML =
    '<div style="font-size:12px;color:var(--text-dim);margin-bottom:6px;">Roll damage: <strong style="color:var(--parchment);">' + esc(critDice) + '</strong>' + (crit ? ' <span style="color:#ffd700;">(crit — dice doubled)</span>' : '') + '</div>' +
    '<div id="dm-dmg-face" style="font-size:38px;font-family:Cinzel,serif;color:var(--blood-light);min-height:46px;line-height:46px;transition:transform 0.08s;">—</div>' +
    '<div style="display:flex;gap:8px;justify-content:center;align-items:center;margin-top:6px;">' +
      '<input id="dm-dmg-input" type="number" min="0" placeholder="dmg" style="width:80px;font-size:20px;text-align:center;padding:6px;background:rgba(0,0,0,0.4);border:2px solid rgba(224,80,80,0.45);border-radius:8px;color:var(--parchment);">' +
      '<button class="btn btn-ghost btn-sm" onclick="dmDamageAuto(\'' + critDice.replace(/'/g, "") + '\')">🎲 Auto-roll</button>' +
    '</div>' +
    '<button class="btn btn-blood" style="margin-top:12px;" onclick="dmDamageApply(' + attackerId + ',' + targetId + ',' + actionIdx + ',' + roll + ')">💥 Apply Damage</button>';
  var inp = document.getElementById('dm-dmg-input');
  if (inp) { inp.focus(); inp.addEventListener('keydown', function(e) { if (e.key === 'Enter') dmDamageApply(attackerId, targetId, actionIdx, roll); }); }
}

function dmDamageAuto(diceExpr) {
  var face = document.getElementById('dm-dmg-face');
  var input = document.getElementById('dm-dmg-input');
  var total = rollDiceExpr(diceExpr).total;
  // slot-machine: flicker high, slow, settle
  var ticks = 0, max = 18;
  var spin = function() {
    ticks++;
    var done = ticks >= max;
    if (face) {
      face.textContent = done ? total : Math.max(1, Math.floor(Math.random() * (total + 6)));
      face.style.transform = 'scale(' + (1 + Math.min(0.5, ticks / max * 0.5)) + ')';
      if (done) { face.style.transform = 'scale(1.3)'; setTimeout(function() { if (face) face.style.transform = 'scale(1)'; }, 150); }
    }
    if (done) { if (input) input.value = total; return; }
    setTimeout(spin, Math.min(35 + ticks * ticks * 0.8, 260));
  };
  spin();
}

function dmDamageApply(attackerId, targetId, actionIdx, roll) {
  var a = (window.__dmActActions || [])[actionIdx];
  var input = document.getElementById('dm-dmg-input');
  var dmgVal = input ? parseInt(input.value) : NaN;
  var m = document.getElementById('dm-hit-modal');
  if (m) m.remove();
  if (!a) return;
  var opts = { roll: roll, source: 'dm' };
  if (!isNaN(dmgVal)) opts.damageRoll = dmgVal; // else resolveCombatAction rolls it
  resolveCombatAction(attackerId, targetId, a, opts);
}

// ─── Monster tactics hint ────────────────────────────────────
// Picks a sensible action + target for the enemy so a DM running six
// goblins isn't paralyzed: focus-fire the lowest-HP PC in reach, finish
// off anyone in kill range, stay ranged when they're being kited, and
// fall back to healing a badly hurt ally. The DM still confirms the roll.
function dmSuggestTactics(combatantId) {
  var attacker = combatants.find(function(x) { return x.id === combatantId; });
  var box = document.getElementById('dm-tactics-box');
  if (!attacker || !box) return;
  var actions = window.__dmActActions || [];
  var mult = Math.max(1, attacker.multiattack || 1);
  var aPos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[combatantId] : null;
  var foes = combatants.filter(function(c) { return c.type === 'ally' && c.hp > 0 && !c.hidden; });

  var best = null;
  actions.forEach(function(a, idx) {
    if (a.kind === 'heal' || !a.dice) return;
    var range = a.range || 5;
    var isMelee = range <= 5;
    var exp = avgDiceExpr(a.dice) * (isMelee ? mult : 1); // multiattack matters most in melee
    foes.forEach(function(t) {
      var tPos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[t.id] : null;
      var haveDist = !!(aPos && tPos);
      var dist = haveDist ? dmDistFt(aPos, tPos) : 0;
      var inRange = !haveDist || dist <= range;
      var ctx = (typeof computeAttackContext === 'function') ? computeAttackContext(attacker, t, a) : { net: 0, notes: [] };
      var score = 0;
      if (inRange) score += 1000; else score -= (dist - range); // out of range: closer is better
      score += (t.maxHp - t.hp) * 0.5;   // focus the wounded
      score -= t.hp * 0.4;               // finish the low
      if (t.hp <= exp) score += 500;     // likely a kill
      score += exp;                      // bigger hits
      score += (ctx.net || 0) * 25;      // reward advantage, dodge disadvantage
      if (score > (best ? best.score : -Infinity)) {
        best = { score: score, idx: idx, action: a, target: t, dist: haveDist ? dist : null, inRange: inRange, exp: exp, ctx: ctx, isMelee: isMelee };
      }
    });
  });

  // No attack landed? Maybe patch up a badly hurt ally.
  var healAct = null, healTgt = null;
  actions.forEach(function(a, idx) {
    if (a.kind !== 'heal') return;
    var hurt = combatants.filter(function(c) { return c.type === attacker.type && c.hp > 0 && c.hp < c.maxHp * 0.5; })
      .sort(function(a2, b2) { return (a2.hp / a2.maxHp) - (b2.hp / b2.maxHp); })[0];
    if (hurt && (!healTgt)) { healAct = { a: a, idx: idx }; healTgt = hurt; }
  });

  if (!best && !healTgt) {
    box.innerHTML = '<div style="padding:8px 10px;border:1px dashed rgba(255,255,255,0.15);border-radius:6px;font-size:12px;color:var(--text-dim);">🧠 No obvious play — no living targets in sight.</div>';
    return;
  }

  // Prefer a strong attack; only default to healing when there's no attack option at all.
  var useHeal = !best && healTgt;
  if (useHeal) {
    box.innerHTML = tacticsCard('❤ Heal ' + esc(healTgt.name), '<span style="color:#8fd050;">' + esc(healTgt.name) + '</span> is badly hurt (' + healTgt.hp + '/' + healTgt.maxHp + ') — patch them up with ' + esc(healAct.a.name) + '.', combatantId, healTgt.id, healAct.idx);
    return;
  }

  // Build the reasoning for the chosen attack
  var t = best.target;
  var reasons = [];
  var inRangeFoes = foes.filter(function(f) {
    var fp = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[f.id] : null;
    return !(aPos && fp) || dmDistFt(aPos, fp) <= (best.action.range || 5);
  });
  var lowestInReach = inRangeFoes.slice().sort(function(a2, b2) { return a2.hp - b2.hp; })[0];
  if (best.inRange) {
    reasons.push(lowestInReach && lowestInReach.id === t.id ? 'lowest HP in reach' : 'best target in reach');
  } else {
    reasons.push('nearest foe — close the distance first');
  }
  if (t.hp <= best.exp) reasons.push('likely a kill (≈' + Math.round(best.exp) + ' dmg vs ' + t.hp + ' HP)');
  if ((best.ctx.net || 0) > 0) reasons.push('you have advantage');
  else if ((best.ctx.net || 0) < 0) reasons.push('at disadvantage, but still your best shot');
  if (!best.isMelee) {
    var meleeExists = actions.some(function(a) { return a.kind !== 'heal' && (a.range || 5) <= 5; });
    var meleeReaches = meleeExists && aPos && foes.some(function(f) { var fp = mapState.tokens[f.id]; return fp && dmDistFt(aPos, fp) <= 5; });
    if (meleeExists && !meleeReaches) reasons.push('staying ranged — they\'re kiting you');
  }
  var distNote = best.dist != null ? ' · ' + best.dist + ' ft' + (best.inRange ? '' : ' ⚠ out of range') : '';
  box.innerHTML = tacticsCard(
    '⚔ ' + esc(best.action.name) + ' → ' + esc(t.name),
    '<span style="color:#ff9090;">' + esc(t.name) + '</span> (' + t.hp + '/' + t.maxHp + ' HP · AC ' + t.ac + distNote + ') — ' + reasons.join(' · ') + '.',
    combatantId, t.id, best.idx);
}

function tacticsCard(title, body, attackerId, targetId, actionIdx) {
  return '<div style="padding:10px 12px;border:1px solid rgba(150,110,230,0.5);border-radius:6px;background:rgba(120,90,200,0.1);margin-bottom:4px;">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">' +
      '<span style="font-family:Cinzel,serif;font-size:13px;color:#c8a8ff;flex:1;">🧠 ' + title + '</span>' +
      '<button class="btn btn-gold btn-sm" onclick="dmExecuteAction(' + attackerId + ',' + targetId + ',' + actionIdx + ')">Do it</button>' +
    '</div>' +
    '<div style="font-size:11px;color:var(--text-dim);line-height:1.5;">' + body + '</div>' +
  '</div>';
}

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
function processPlayerAddCharacter(req) {
  var ch = req.character || {};
  var name = String(ch.name || '').trim().slice(0, 40);
  if (!name) return;
  if (party.some(function(p) { return p.name.toLowerCase() === name.toLowerCase(); })) {
    showToast('🧝 "' + name + '" already exists — player asked to join with a duplicate name', 'warn');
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
  party.push(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  showToast('🧝 New character joined the party: ' + name + (pc.player ? ' (' + pc.player + ')' : ''), 'success');
  logCombat('🧝 ' + name + ' joined the party (added from Player View)', 'info');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// ─── DM-side 5-10-5 distance (same math as the player view) ──
function dmDistFt(a, b) {
  var dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  var diag = Math.min(dx, dy), straight = Math.max(dx, dy) - diag;
  return straight * 5 + diag * 5 + Math.floor(diag / 2) * 5;
}

// ─── Player-entered death saves (private: that player + DM) ──
function applyDeathSaveRoll(c, roll) {
  if (roll === 20) {
    c.hp = 1;
    c.deathSuccess = 0; c.deathFail = 0;
    c.conditions = (c.conditions || []).filter(function(x) { return x !== 'Unconscious'; });
    logCombat('🎉 ' + c.name + ' rolled a natural 20 on a death save — back up with 1 HP!', 'heal');
    showToast('🎉 ' + c.name + ' nat 20 death save — regains 1 HP!', 'success');
  } else if (roll === 1) {
    c.deathFail = (c.deathFail || 0) + 2;
    logCombat('💀 ' + c.name + ' rolled a natural 1 on a death save — two failures', 'damage');
  } else if (roll >= 10) {
    c.deathSuccess = (c.deathSuccess || 0) + 1;
    logCombat(c.name + ' death save success (' + roll + ')', 'info');
  } else {
    c.deathFail = (c.deathFail || 0) + 1;
    logCombat(c.name + ' death save failure (' + roll + ')', 'damage');
  }
  if (c.deathSuccess >= 3) {
    c.conditions = (c.conditions || []).filter(function(x) { return x !== 'Unconscious'; });
    if (c.conditions.indexOf('Stable') < 0) c.conditions.push('Stable');
    c.deathSuccess = 0; c.deathFail = 0;
    logCombat('⚕ ' + c.name + ' stabilized!', 'heal');
    showToast('⚕ ' + c.name + ' stabilized!', 'success');
  } else if (c.deathFail >= 3) {
    c.isDead = true;
    logCombat('💀 ' + c.name + ' has died', 'damage');
    showToast('💀 ' + c.name + ' has died', 'danger');
  }
}

function processPlayerDeathSave(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || c.type !== 'ally' || c.hp > 0) return;
  var roll = Math.max(1, Math.min(20, parseInt(req.roll) || 1));
  snapshotBeforeAction(c.name + "'s death save");
  applyDeathSaveRoll(c, roll);
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Toggleable class features (Rage / Reckless / Dodge) ────
function featureCost(c, req) {
  return req.asBonus && CUNNING[req.feature] && hasCunningAction(party.find(function(p) { return p.name === c.name; })) ? 'bonus' : FEATURE_TOGGLES[req.feature].cost;
}
function processToggleFeature(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  var ft = FEATURE_TOGGLES[req.feature];
  if (!c || c.type !== 'ally' || !ft || !Object.prototype.hasOwnProperty.call(FEATURE_TOGGLES, req.feature)) return;
  if (ft.instant === 'secondWind') {
    if (!requireTurn(c)) return;
    if (c.secondWindUsed) { showToast('🚫 ' + c.name + ' already used Second Wind (recharges on a rest)', 'warn'); rejectPlayer(c, 'Second Wind already spent — recharges on a rest'); return; }
    if (combatActive && !actionAvailable(c, 'bonus')) { showToast('🚫 bonus action spent', 'warn'); rejectPlayer(c, 'Already used your bonus action'); return; }
    var swPc = party.find(function(p) { return p.name === c.name; });
    var heal = rollDiceExpr('1d10').total + ((swPc && swPc.level) || 1);
    var prevSW = c.hp;
    c.hp = Math.min(c.maxHp, c.hp + heal);
    c.secondWindUsed = true;
    if (combatActive) spendActionFor(c, 'bonus');
    logCombat('💨 ' + c.name + ' SECOND WIND — heals ' + (c.hp - prevSW) + ' (' + prevSW + '→' + c.hp + ' HP)', 'heal');
    showToast('💨 ' + c.name + ' — Second Wind! +' + (c.hp - prevSW), 'success');
    window.lastActionResult = { id: Date.now(), kind: 'heal', attacker: c.name, target: c.name, actionName: 'Second Wind', amount: c.hp - prevSW, hit: true, notes: [], ts: new Date().toISOString() };
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
    return;
  }
  if (ft.instant === 'dash') {
    if (!requireTurn(c)) return;
    var canDash = combatantCanAct(c); if (!canDash.ok) { rejectPlayer(c, "You can't Dash: " + canDash.reason); return; }
    var dashCost = featureCost(c, req);
    if (combatActive && !actionAvailable(c, dashCost)) { rejectPlayer(c, 'Already used your ' + dashCost + ' this turn'); return; }
    snapshotBeforeAction(c.name + "'s Dash");
    if (combatActive) spendActionFor(c, dashCost);
    ensureTurnUsed(c).dashed = (Number(ensureTurnUsed(c).dashed) || 0) + 1;
    logCombat('💨 ' + c.name + ' Dashes: ' + (combatantSpeedFt(c, heroBaseSpeed(c)) * dashFactor(c)) + ' ft this turn', 'info');
    showToast('💨 ' + c.name + ' is Dashing', 'info');
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
    return;
  }
  // Instant features (Action Surge): grant now, no stance
  if (ft.instant === 'extraAction') {
    if (!requireTurn(c)) return;
    if (c.actionSurgeUsed) { showToast('🚫 ' + c.name + ' already used Action Surge (recharges on a rest)', 'warn'); rejectPlayer(c, 'Action Surge already spent — recharges on a rest'); return; }
    c.actionSurgeUsed = true;
    c._surgeExtra = (c._surgeExtra || 0) + 1;
    logCombat('⚡⚡ ' + c.name + ' ACTION SURGES — an extra action this turn!', 'round');
    showToast('⚡⚡ ' + c.name + ' — ACTION SURGE!', 'success');
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
    return;
  }
  c.conditions = c.conditions || [];
  var active = c.conditions.indexOf(ft.condition) >= 0;

  if (active) {
    // Turning off is always free
    c.conditions = c.conditions.filter(function(x) { return x !== ft.condition; });
    logCombat('◦ ' + c.name + ' ends ' + req.feature, 'info');
    showToast(c.name + ' — ' + req.feature + ' ended', 'info');
  } else {
    if (!requireTurn(c)) return;
    var can = combatantCanAct(c);
    if (!can.ok) { showToast('🚫 ' + c.name + ' can\'t use ' + req.feature + ' — ' + can.reason, 'warn'); return; }
    var cost = featureCost(c, req);
    if (combatActive && cost !== 'free') {
      if (!actionAvailable(c, cost)) {
        showToast('🚫 ' + c.name + ' already used their ' + cost + ' this turn', 'warn');
        rejectPlayer(c, 'Already used your ' + cost + ' this turn');
        return;
      }
      spendActionFor(c, cost);
    }
    c.conditions.push(ft.condition);
    logCombat('⚡ ' + c.name + ' uses ' + req.feature + '!', 'info');
    showToast('⚡ ' + c.name + ' — ' + req.feature + '!', 'success');
  }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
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
  'healing potion':             { slot: 'potion', healDice: '2d4+2' },
  'arrows':         { slot: 'ammo' },
  'arrow':          { slot: 'ammo' },
  'bolts':          { slot: 'ammo' },
  'crossbow bolts': { slot: 'ammo' },
  'sling bullets':  { slot: 'ammo' },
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
function hydrateWeaponStats(item, aggressive) {
  if (!item || item.slot !== 'weapon') return item;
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
  return (pc.ac || 10) + (typeof equipmentMods === 'function' ? equipmentMods(pc).ac : 0);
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
    (pc.inventory || []).forEach(function(it) { if (it && it.slot === 'weapon') hydrateWeaponStats(it, true); });
    if (typeof recomputePcCombat === 'function') try { recomputePcCombat(pc); } catch(e) {}
  });
}

// An equipped weapon becomes an attack action automatically:
// to-hit = ability mod + proficiency + magic + weapon/equip bonuses
// damage = dice + ability mod + magic + weapon/equip flat bonuses
// plus rider damage, on-hit saves, crit range, and vs-type bonuses passed through.
function weaponToAction(pc, item, offHand) {
  hydrateWeaponStats(item); // ensure a "+1 Longsword" carries 1d8 + its magic bonus
  var strMod = Math.floor((effectiveAbility(pc, 'str') - 10) / 2);
  var dexMod = Math.floor((effectiveAbility(pc, 'dex') - 10) / 2);
  var isRanged = (item.range || 5) > 20;
  var abilityMod = isRanged ? dexMod : Math.max(strMod, dexMod); // melee uses best (finesse-friendly)
  var prof = typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
  var magic = weaponMagicBonus(item); // +X adds to attack AND damage
  var equip = typeof equipmentMods === 'function' ? equipmentMods(pc) : { attack: 0, damage: 0, critRange: 20 };
  // Two-weapon fighting: the off-hand attack is a bonus action and adds NO
  // ability modifier to its damage unless you have the Two-Weapon Fighting style.
  var dmgMod = abilityMod;
  if (offHand && (pc.features || []).indexOf('Two-Weapon Fighting') < 0 && dmgMod > 0) dmgMod = 0;
  // Flat damage = ability + magic + this weapon's own +damage + any all-weapon bonus.
  var flat = dmgMod + magic + (parseInt(item.damageBonus) || 0) + (equip.damage || 0);
  var toHit = abilityMod + prof + magic + (parseInt(item.toHitBonus) || 0) + (equip.attack || 0);
  var critRange = Math.min(item.critRange || 20, equip.critRange || 20);
  var act = {
    name: item.name + (offHand ? ' (off-hand)' : ''),
    kind: 'attack',
    range: item.range || 5,
    bonus: toHit,
    dice: (item.dice || '1d6') + (flat !== 0 ? (flat > 0 ? '+' : '') + flat : ''),
    damageType: item.damageType || inferDamageType(item.name),
    cost: offHand ? 'bonus' : undefined,
    fromItem: true
  };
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

// Full action list: manual sheet actions + equipped weapons
function effectiveActions(pc) {
  var acts = (pc.actions || []).slice();
  // Two-weapon fighting: a second equipped melee weapon becomes an off-hand
  // bonus-action attack. Find equipped melee weapons to know which is off-hand.
  var meleeWeapons = (pc.inventory || []).filter(function(it) {
    return it.equipped && it.slot === 'weapon' && it.dice && (it.range || 5) <= 5;
  });
  var offHandId = meleeWeapons.length >= 2 ? meleeWeapons[1].id : null;
  (pc.inventory || []).forEach(function(it) {
    if (!it.equipped) return;
    if (it.slot === 'weapon' && it.dice) {
      var isOff = it.id === offHandId;
      if (!acts.some(function(a) { return a.name.toLowerCase() === (it.name + (isOff ? ' (off-hand)' : '')).toLowerCase(); })) {
        acts.push(weaponToAction(pc, it, isOff));
      }
    }
    itemGrantedActions(it).forEach(function(ga) {
      if (!acts.some(function(a) { return a.name.toLowerCase() === ga.name.toLowerCase(); })) acts.push(ga);
    });
  });
  return acts;
}

// Build the usable action(s) an item grants (grantAction + grantSpell), tagged with
// the source item + charge state so use decrements charges (spendItemCharge).
function itemGrantedActions(it) {
  var out = [];
  var chargeInfo = it.charges ? { sourceItemId: it.id, chargesLeft: (typeof it.charges.left === 'number' ? it.charges.left : it.charges.max), chargesMax: it.charges.max } : { sourceItemId: it.id };
  if (it.grantAction && it.grantAction.name) out.push(Object.assign({ fromItem: true }, it.grantAction, chargeInfo));
  if (it.grantSpell && it.grantSpell.name) {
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
  if (swapped.length) showToast('🎒 ' + pc.name + ' swapped out: ' + swapped.join(', '), 'info');
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc); else recomputePcAC(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  showToast((item.equipped ? '🎒 ' : '📦 ') + pc.name + (item.equipped ? ' equipped ' : ' unequipped ') + item.name, 'info');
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
  showToast('🎒 ' + pc.name + ' moved ' + item.name + ' → ' + req.slot, 'info');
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
  showToast('🗑 ' + pc.name + ' dropped ' + item.name, 'info');
  if (window.cloudSaveNow) window.cloudSaveNow(); // flush so the player's bag updates now
}

// A player designed how their hero looks in 3D
function processSetLook(req) { var pc = party.find(function(p) { return p.id === req.pcId; }); if (pc) setHeroLook(pc, req.avatar, req.face); }
function setHeroLook(pc, avatar, face) {
  var a = cleanAvatar(avatar); if (!a) return;
  pc.avatar = a; pc.avatarFace = cleanFace(face) || undefined;
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  if (typeof renderMap === 'function') renderMap();
  showToast('🎨 ' + pc.name + ' has a new look', 'success');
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
  var item = entry.item ? Object.assign({}, entry.item, { id: uniqueId(), equipped: false }) : (typeof resolveItemFromName === 'function') ? resolveItemFromName(entry.name)
    : { id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()), name: entry.name, qty: 1, slot: 'gear', equipped: false };
  pc.inventory = pc.inventory || [];
  pc.inventory.push(item);
  partyInventory = partyInventory.filter(function(e) { return String(e.id) !== String(req.stashId); });
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderPartyInventory === 'function') try { renderPartyInventory(); } catch (e) {}
  if (typeof renderParty === 'function') renderParty();
  showToast('🎒 ' + pc.name + ' took ' + entry.name + ' from the party stash', 'info');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// A player contributes an item from their bag to the shared party stash.
function processStashContribute(req) {
  if (typeof partyInventory === 'undefined') return;
  var pc = party.find(function(p) { return p.id === req.pcId; });
  var item = pc && (pc.inventory || []).find(function(i) { return i.id === req.itemId; });
  if (!pc || !item) return;
  partyInventory.push({ id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()), icon: '🎒', name: item.name + ((item.qty || 1) > 1 ? ' ×' + item.qty : ''), desc: item.desc || '', value: item.value || '', date: '', item: JSON.parse(JSON.stringify(item)) });
  pc.inventory = pc.inventory.filter(function(i) { return i.id !== req.itemId; });
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderPartyInventory === 'function') try { renderPartyInventory(); } catch (e) {}
  if (typeof renderParty === 'function') renderParty();
  showToast('📦 ' + pc.name + ' added ' + item.name + ' to the party stash', 'info');
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// ============================================================
// SPELLCASTING — slots burn, AoE auto-targets, saves auto-roll
// ============================================================
var CASTING_ABILITY = { Wizard: 'int', Cleric: 'wis', Druid: 'wis', Ranger: 'wis', Bard: 'cha', Sorcerer: 'cha', Warlock: 'cha', Paladin: 'cha' };

function spellSaveDC(pc, spell) {
  if (spell.saveDC) return spell.saveDC;
  var ability = CASTING_ABILITY[pc.cls] || 'int';
  var mod = Math.floor((effectiveAbility(pc, ability) - 10) / 2);
  var prof = typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
  return 8 + prof + mod;
}

function spellAttackBonus(pc) {
  var ability = CASTING_ABILITY[pc.cls] || 'int';
  var mod = Math.floor((effectiveAbility(pc, ability) - 10) / 2);
  var prof = typeof getProfBonus === 'function' ? getProfBonus(pc.level || 1) : 2;
  return prof + mod;
}

function processCastSpell(req) {
  var caster = combatants.find(function(x) { return x.id === req.combatantId; });
  var pc = party.find(function(p) { return p.id === req.pcId; });
  var spell = req.spell || {};
  if (!caster || caster.type !== 'ally' || !pc || pc.name !== caster.name || !spell.name) return;
  // Only the NAME is taken from the phone. Dice, DC and level come from the
  // character sheet, with blanks filled from the spell database.
  var wantSpell = String(spell.name).toLowerCase();
  var onSheet = (pc.spells || []).find(function(x) { return x.name && (x.name.toLowerCase() === wantSpell || cleanText(x.name, 400).toLowerCase() === wantSpell); });
  if (!onSheet) { rejectPlayer(caster, "That spell isn't on your character sheet"); return; }
  var known = typeof findSpell === 'function' ? findSpell(onSheet.name) : null;
  spell = Object.assign({}, known || {});
  Object.keys(onSheet).forEach(function(k) {
    if (onSheet[k] !== undefined && onSheet[k] !== null && onSheet[k] !== '') spell[k] = onSheet[k];
  });
  if (!requireTurn(caster)) return;
  var can = combatantCanAct(caster);
  if (!can.ok) { showToast('🚫 ' + caster.name + ' can\'t cast — ' + can.reason, 'warn'); rejectPlayer(caster, "You can't cast — you're " + can.reason); return; }

  // Validate the slot BEFORE mutating anything (so we can snapshot cleanly)
  var slotLevel = (spell.level || 0) > 0 ? Math.max(spell.level, Math.min(9, parseInt(req.slotLevel) || spell.level)) : 0;
  var slot = null;
  if ((spell.level || 0) > 0) {
    slot = (pc.spellSlots || [])[slotLevel - 1];
    if (!slot || slot.used >= slot.max) {
      showToast('🚫 ' + pc.name + ' has no level ' + slotLevel + ' slots left', 'warn');
      rejectPlayer(caster, 'No level ' + slotLevel + ' slots left');
      return;
    }
  }
  var castCost = spellCost(spell);
  if (combatActive && !actionAvailable(caster, castCost)) {
    showToast('🚫 ' + caster.name + ' already used their ' + castCost, 'warn');
    rejectPlayer(caster, 'Already used your ' + castCost + ' this turn');
    return;
  }

  // Snapshot the pre-cast world, THEN spend resources
  snapshotBeforeAction(caster.name + "'s " + spell.name);
  if (combatActive) spendActionFor(caster, castCost);
  if (slot) {
    slot.used++;
    if (typeof savePartyStorage === 'function') savePartyStorage();
    if (typeof renderParty === 'function') renderParty();
  }

  // Concentration: casting a new concentration spell drops the old one
  if (spell.concentration) {
    if (caster.concentrating && typeof dropLinkedConditions === 'function') dropLinkedConditions(caster.name, caster.concentrating);
    if (caster.concentrating) logCombat('💫 ' + caster.name + ' drops "' + caster.concentrating + '" to cast ' + spell.name, 'info');
    caster.concentrating = spell.name;
  }

  // Resolve targets
  var targets = [];
  if (spell.aoeFt && req.center) {
    var casterPos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[caster.id] : null;
    targets = aoeTargetsFor(spell, casterPos, req.center);
    // Drop the visible blast shape on the map for the table
    if (typeof mapState !== 'undefined') {
      var rCells = Math.max(1, Math.round(spell.aoeFt / 5));
      var shape = spell.aoeShape || 'sphere';
      if (shape === 'sphere' || !casterPos) {
        mapState.props.push({ id: Date.now(), kind: 'aoe', x: req.center.x, y: req.center.y, r: rCells, color: '255,120,30' });
      } else {
        mapState.props.push({ id: Date.now(), kind: 'aoe', shape: shape, x: casterPos.x, y: casterPos.y, tx: req.center.x, ty: req.center.y, r: rCells, color: shape === 'line' ? '120,180,255' : '255,120,30' });
      }
      if (typeof renderMap === 'function') renderMap();
    }
  } else if (req.targetId) {
    var t = combatants.find(function(x) { return x.id === req.targetId; });
    if (t) targets.push(t);
  }
  if (!targets.length) { showToast('✨ ' + spell.name + ' hits nothing — no targets in the area', 'info'); }

  // Upcast: +upcastDice per level above base
  var dice = spell.dice || '';
  var extraLevels = Math.max(0, slotLevel - (spell.level || 0));

  var feed = {
    id: Date.now(), kind: 'spell', attacker: caster.name, caster: caster.name,
    spellName: spell.name, actionName: spell.name, slotLevel: slotLevel,
    aoeFt: spell.aoeFt || 0, damageType: spell.damageType || '',
    targets: [], notes: [], ts: new Date().toISOString()
  };

  var dc = spell.kind === 'save' ? spellSaveDC(pc, spell) : null;
  var savePending = [];

  targets.forEach(function(t) {
    var entry = { name: t.name, type: t.type };
    var baseDamage = req.damageRoll ? Math.max(0, parseInt(req.damageRoll) || 0) : rollDiceExpr(dice).total;
    if (extraLevels > 0 && spell.upcastDice && !req.damageRoll) {
      for (var u = 0; u < extraLevels; u++) baseDamage += rollDiceExpr(spell.upcastDice).total;
    }

    if (spell.kind === 'buff') {
      if (spell.applyCondition && CONDITION_EFFECTS[spell.applyCondition] !== undefined) {
        t.conditions = t.conditions || [];
        if (t.conditions.indexOf(spell.applyCondition) < 0) t.conditions.push(spell.applyCondition);
        if (spell.concentration) {
          t.condMeta = t.condMeta || {};
          t.condMeta[spell.applyCondition] = { linkedCaster: caster.name, linkedSpell: spell.name };
        }
        entry.buffed = spell.applyCondition;
        logCombat('✨ ' + caster.name + ' — ' + spell.name + ': ' + t.name + ' is ' + spell.applyCondition + '!', 'heal');
      } else {
        logCombat('✨ ' + caster.name + ' casts ' + spell.name + ' on ' + t.name, 'info');
      }
    } else if (spell.kind === 'heal') {
      var prev = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + baseDamage);
      entry.healed = t.hp - prev;
      if (prev === 0 && t.hp > 0) {
        t.conditions = (t.conditions || []).filter(function(x) { return x !== 'Unconscious'; });
        feed.notes.push(t.name + ' regains consciousness!');
      }
      logCombat('✨ ' + caster.name + ' — ' + spell.name + ' heals ' + t.name + ' for ' + entry.healed, 'heal');
    } else if (spell.kind === 'attack') {
      var roll = req.roll ? Math.max(1, Math.min(20, parseInt(req.roll))) : rollD20WithAdvState(0);
      var bonus = spell.bonus !== undefined ? spell.bonus : spellAttackBonus(pc);
      var total = roll + bonus;
      var hit = roll === 20 ? true : roll === 1 ? false : total >= (t.ac || 10);
      entry.roll = roll; entry.bonus = bonus; entry.total = total; entry.ac = t.ac || 10; entry.hit = hit;
      if (hit) {
        var amt = roll === 20 ? baseDamage + rollDiceExpr(dice.replace(/[+-]\s*\d+$/, '')).total : baseDamage;
        var def = applyDamageWithDefenses(t, amt, spell.damageType);
        var ddSA = applyHpDamage(t, def.taken, { crit: roll === 20, attack: true });
        entry.taken = def.taken;
        entry.defNotes = def.notes.concat(ddSA.notes);
        if (def.taken > 0 && typeof checkConcentration === 'function') checkConcentration(t, def.taken);
        logCombat('✨ ' + caster.name + ' — ' + spell.name + ' hits ' + t.name + ' (' + total + ' vs AC ' + entry.ac + ') for ' + def.taken + (def.notes.length ? ' · ' + def.notes.join(' · ') : ''), 'damage');
      } else {
        logCombat('✨ ' + caster.name + ' — ' + spell.name + ' misses ' + t.name + ' (' + total + ' vs AC ' + entry.ac + ')', 'info');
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
    showToast('✨ ' + caster.name + ' casts ' + spell.name + (slotLevel > (spell.level||0) ? ' (level ' + slotLevel + ')' : '') + ' — ' + targets.length + ' target' + (targets.length !== 1 ? 's' : ''), 'success');
    renderCombatants();
    if (window.cloudSave) window.cloudSave();
  }

  if (savePending.length) {
    var ability = (spell.saveAbility || 'dex').toUpperCase();
    var rollEntries = savePending.map(function(sp) {
      var sb = saveBonusFor(sp.t, spell.saveAbility || 'dex');
      var sAdv = saveAdvFor(sp.t);
      return { id: String(sp.t.id), label: sp.t.name + ' — ' + ability + ' save', sub: 'DC ' + dc + ' · their bonus ' + (sb >= 0 ? '+' : '') + sb + ' (added automatically)' + (sAdv < 0 ? ' · exhausted: disadvantage' : ''), adv: sAdv };
    });
    requestRolls('✨ ' + spell.name + ' (' + caster.name + ') — ' + ability + ' saves, DC ' + dc, rollEntries, function(results) {
      savePending.forEach(function(sp) {
        var t = sp.t, entry = sp.entry;
        var sb = saveBonusFor(t, spell.saveAbility || 'dex');
        var sRoll = results[String(t.id)] || 10;
        var sTotal = sRoll + sb;
        var saved = sTotal >= dc;
        if (!saved && typeof maybeLegendaryResist === 'function' && maybeLegendaryResist(t, ability)) saved = true;
        entry.save = { ability: ability, dc: dc, roll: sRoll, bonus: sb, total: sTotal, saved: saved };
        var amt2 = saved && spell.halfOnSave !== false ? Math.floor(sp.baseDamage / 2) : (saved ? 0 : sp.baseDamage);
        var def2 = applyDamageWithDefenses(t, amt2, spell.damageType);
        var dd2 = applyHpDamage(t, def2.taken, {});
        entry.taken = def2.taken;
        entry.defNotes = def2.notes.concat(dd2.notes);
        learnDefense(t, spell.damageType, def2.notes);
        if (spell.applyCondition && !saved && CONDITION_EFFECTS[spell.applyCondition] !== undefined) {
          t.conditions = t.conditions || [];
          if (t.conditions.indexOf(spell.applyCondition) < 0) t.conditions.push(spell.applyCondition);
          entry.appliedCondition = spell.applyCondition;
        }
        if (def2.taken > 0 && typeof checkConcentration === 'function') checkConcentration(t, def2.taken);
        logCombat('✨ ' + spell.name + ' → ' + t.name + ': ' + ability + ' save ' + sTotal + ' vs DC ' + dc + ' — ' + (saved ? 'SAVED, ' : 'FAILED, ') + def2.taken + ' dmg' + (def2.notes.length ? ' · ' + def2.notes.join(' · ') : ''), saved ? 'info' : 'damage');
        feed.targets.push(entry);
      });
      finalizeSpell();
    });
  } else {
    finalizeSpell();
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
    showToast('👁 The party has learned ' + target.name + '\'s AC (' + target.ac + ')', 'info');
  }
}

function learnDefense(target, dmgType, notes) {
  if (target.type === 'ally' || !dmgType || !notes || !notes.length) return;
  target.knownDefs = target.knownDefs || [];
  if (target.knownDefs.indexOf(dmgType) < 0) {
    target.knownDefs.push(dmgType);
    showToast('👁 The party learned how ' + target.name + ' handles ' + dmgType, 'info');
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
  showToast('👁 ' + c.name + ': ' + key.replace('Known', ' now ') + (c[key] ? ' visible to players' : ' hidden again'), 'info');
}

// ============================================================
// LIGHT-DRIVEN FOG REVEAL — party light sources melt the fog
// ============================================================
function partyLightFor(c) {
  var pc = (typeof party !== 'undefined' ? party : []).find(function(p) { return p.name === c.name; });
  var best = 10; // everyone senses their immediate surroundings
  if (pc) (pc.inventory || []).forEach(function(it) {
    if (it.equipped && it.lightFt && it.lightFt > best) best = it.lightFt;
  });
  return best;
}

function carveFogAroundParty() {
  if (typeof mapState === 'undefined' || !mapState.autoReveal || !mapState.fog || !mapState.fog.length) return false;
  var carved = false;
  combatants.forEach(function(c) {
    if (c.type !== 'ally' || c.hp <= 0) return;
    var pos = (mapState.tokens || {})[c.id];
    if (!pos) return;
    var ft = partyLightFor(c);
    mapState.fog = mapState.fog.filter(function(key) {
      var p = key.split(',');
      var keep = dmDistFt(pos, { x: parseInt(p[0]), y: parseInt(p[1]) }) > ft;
      if (!keep) carved = true;
      return keep;
    });
  });
  return carved;
}

function toggleAutoReveal() {
  if (typeof mapState === 'undefined') return;
  mapState.autoReveal = !mapState.autoReveal;
  var btn = document.getElementById('auto-reveal-btn');
  if (btn) {
    btn.style.borderColor = mapState.autoReveal ? 'var(--gold)' : '';
    btn.style.color = mapState.autoReveal ? 'var(--gold)' : '';
  }
  if (mapState.autoReveal) {
    carveFogAroundParty();
    showToast('💡 Auto-reveal ON — party light sources melt the fog as they move', 'success');
  } else {
    showToast('💡 Auto-reveal off', 'info');
  }
  if (typeof renderMap === 'function') renderMap();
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
  var gid = 'g' + (++_rollGroupSeq);
  _rollGroups[gid] = { entries: entries, onDone: onDone, results: {} };

  var modal = document.getElementById('dm-roll-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'dm-roll-modal';
    modal.className = 'modal-overlay show';
    modal.style.zIndex = '2700';
    modal.innerHTML = '<div class="modal" style="max-width:480px;width:95%;max-height:85vh;overflow-y:auto;">' +
      '<h3 style="font-family:Cinzel,serif;color:var(--gold);margin-bottom:4px;">🎲 Rolls needed</h3>' +
      '<div style="font-size:12px;color:var(--text-dim);margin-bottom:12px;">Enter the raw d20s rolled at the table — or hit auto. Empty rows auto-roll on Apply.</div>' +
      '<div id="dm-roll-rows"></div>' +
      '<div class="modal-btns" style="margin-top:12px;">' +
        '<button class="btn btn-ghost" onclick="dmRollAutoAll()">🎲 Auto-roll all</button>' +
        '<button class="btn btn-gold" onclick="dmRollApply()">✓ Apply</button>' +
      '</div></div>';
    document.body.appendChild(modal);
  }
  var rows = document.getElementById('dm-roll-rows');
  var titleRow = document.createElement('div');
  titleRow.style.cssText = 'font-family:Cinzel,serif;font-size:12px;color:var(--gold-light);margin:8px 0 6px;letter-spacing:0.05em;';
  titleRow.textContent = title;
  rows.appendChild(titleRow);
  entries.forEach(function(en) {
    var row = document.createElement('div');
    row.className = 'dm-roll-row';
    row.dataset.gid = gid;
    row.dataset.eid = en.id;
    row.dataset.adv = en.adv || 0;
    var advNote = en.adv > 0 ? ' <span style="color:#6fdc75;font-size:10px;">ADV: roll 2, higher</span>'
                : en.adv < 0 ? ' <span style="color:#ff8080;font-size:10px;">DIS: roll 2, lower</span>' : '';
    row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid rgba(255,255,255,0.1);border-radius:5px;margin-bottom:5px;background:rgba(0,0,0,0.25);';
    row.innerHTML =
      '<div style="flex:1;min-width:0;">' +
        '<div style="font-size:13px;color:var(--parchment);">' + esc(en.label) + advNote + '</div>' +
        (en.sub ? '<div style="font-size:11px;color:var(--text-dim);">' + esc(en.sub) + '</div>' : '') +
      '</div>' +
      '<input type="number" min="1" max="20" placeholder="d20" class="dm-roll-input" style="width:62px;font-size:16px;text-align:center;padding:5px;background:rgba(0,0,0,0.4);border:1px solid rgba(212,175,55,0.35);border-radius:5px;color:var(--parchment);">' +
      '<button class="btn btn-ghost btn-sm" onclick="dmRollAutoRow(this)">🎲</button>' +
      (en.skippable ? '<button class="btn btn-ghost btn-sm" title="Skip — no roll happens" onclick="this.closest(\'.dm-roll-row\').dataset.skipped=\'1\';this.closest(\'.dm-roll-row\').style.opacity=\'0.35\'">✕</button>' : '');
    rows.appendChild(row);
  });
  if (!modal._enter) { modal._enter = true; modal.addEventListener('keydown', function(e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); dmRollApply(); } }); }
  var firstInput = Array.from(rows.querySelectorAll('.dm-roll-row input')).find(function(i) { return !i.value; });
  if (firstInput) firstInput.focus();
}

function dmRollAutoRow(btn) {
  var row = btn.closest('.dm-roll-row');
  var inp = row.querySelector('input');
  inp.value = rollD20WithAdvState(parseInt(row.dataset.adv) || 0);
  inp.style.borderColor = '#8fd050';
}

function dmRollAutoAll() {
  document.querySelectorAll('#dm-roll-rows .dm-roll-row').forEach(function(row) {
    var inp = row.querySelector('input');
    if (!inp.value) {
      inp.value = rollD20WithAdvState(parseInt(row.dataset.adv) || 0);
      inp.style.borderColor = '#8fd050';
    }
  });
  dmRollApply();
}

function dmRollApply() {
  var rows = document.querySelectorAll('#dm-roll-rows .dm-roll-row');
  rows.forEach(function(row) {
    var gid = row.dataset.gid, eid = row.dataset.eid;
    if (row.dataset.skipped === '1') return; // deliberately skipped — caller sees no result
    var inp = row.querySelector('input');
    var v = parseInt(inp.value);
    if (!v || v < 1 || v > 20) v = rollD20WithAdvState(parseInt(row.dataset.adv) || 0); // empty/invalid → auto
    if (_rollGroups[gid]) _rollGroups[gid].results[eid] = v;
  });
  var modal = document.getElementById('dm-roll-modal');
  if (modal) modal.remove();
  Object.keys(_rollGroups).forEach(function(gid) {
    var g = _rollGroups[gid];
    delete _rollGroups[gid];
    try { g.onDone(g.results); } catch(e) { console.error('roll group', e); }
  });
}

// ============================================================
// CUSTOM ITEM EFFECTS — anything you invent pulls into the stats
// ============================================================
function equipmentMods(pc) {
  var out = {
    ac: 0, speed: 0, stats: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
    statSet: {}, // Gauntlets of Ogre Power etc. SET a score (highest wins), not add
    resist: [], immune: [], vuln: [], conditionImmune: [], actions: [],
    // combat-wide bonuses (apply to ALL attacks/saves, e.g. a Ring of Protection)
    attack: 0, damage: 0, save: 0, skills: {}, critRange: 20, extraAttack: false, critImmune: false
  };
  (pc.inventory || []).forEach(function(it) {
    if (!it.equipped) return;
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
  var base = pc[ability] || 10;
  var mods = equipmentMods(pc);
  var set = mods.statSet[ability] || 0;
  return Math.max(base, set) + (mods.stats[ability] || 0);
}

// Push every equipment effect onto the live combatant
function recomputePcCombat(pc) {
  // Keep every weapon's combat stats (base dice + magic +X) current so the
  // player-view snapshot carries them — runs after any equip/category change.
  (pc.inventory || []).forEach(function(it) { if (it.slot === 'weapon') hydrateWeaponStats(it); });
  var c = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (!c) return;
  var mods = equipmentMods(pc);
  c.ac = (pc.ac || 10) + mods.ac;
  var merge = function(base, extra) {
    var outArr = (base || []).slice();
    (extra || []).forEach(function(t) { if (outArr.indexOf(t) < 0) outArr.push(t); });
    return outArr;
  };
  c.resist = merge(pc.resist, mods.resist);
  c.immune = merge(pc.immune, mods.immune);
  c.vuln = merge(pc.vuln, mods.vuln);
  c.conditionImmune = merge(pc.conditionImmune, mods.conditionImmune);
  if (mods.critImmune || pc.critImmune) c.critImmune = true; else delete c.critImmune; // Adamantine armor
}

// ============================================================
// MONSTER ACTION EDITOR + LEGENDARY ACTIONS
// ============================================================
function dmEditActions(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  ['dm-act-modal', 'dm-actedit-modal'].forEach(function(id) { var el = document.getElementById(id); if (el) el.remove(); });
  var ov = document.createElement('div');
  ov.id = 'dm-actedit-modal';
  ov.className = 'modal-overlay show';
  ov.style.zIndex = '2650';
  var actions = (c.actions || []).slice();
  var rowsHtml = function() {
    return actions.map(function(a, i) {
      return '<div class="ae-row" data-i="' + i + '" style="display:grid;grid-template-columns:2fr 72px 52px 52px 1fr 1fr 82px 24px;gap:4px;margin-bottom:4px;align-items:center;">' +
        '<input class="ae-name" value="' + (a.name || '').replace(/"/g, '&quot;') + '" placeholder="Bite" style="font-size:12px;padding:4px;">' +
        '<select class="ae-kind" style="font-size:11px;padding:4px;"><option value="attack"' + (a.kind !== 'heal' ? ' selected' : '') + '>⚔ Atk</option><option value="heal"' + (a.kind === 'heal' ? ' selected' : '') + '>❤ Heal</option></select>' +
        '<input class="ae-range" type="number" value="' + (a.range || 5) + '" title="Range ft" style="font-size:12px;padding:4px;text-align:center;">' +
        '<input class="ae-bonus" type="number" value="' + (a.bonus || 0) + '" title="To-hit" style="font-size:12px;padding:4px;text-align:center;">' +
        '<input class="ae-dice" value="' + (a.dice || '').replace(/"/g, '&quot;') + '" placeholder="2d6+3" style="font-size:12px;padding:4px;">' +
        '<select class="ae-type" style="font-size:11px;padding:4px;"><option value="">type</option>' + DAMAGE_TYPES.map(function(t) { return '<option value="' + t + '"' + (a.damageType === t ? ' selected' : '') + '>' + t.slice(0, 6) + '</option>'; }).join('') + '</select>' +
        '<select class="ae-cost" style="font-size:11px;padding:4px;"><option value="action"' + (!a.cost || a.cost === 'action' ? ' selected' : '') + '>Action</option><option value="bonus"' + (a.cost === 'bonus' ? ' selected' : '') + '>Bonus</option><option value="legendary"' + (a.cost === 'legendary' ? ' selected' : '') + '>⭐ Leg.</option></select>' +
        '<button onclick="this.closest(\'.ae-row\').remove()" style="background:none;border:1px solid var(--border);color:var(--blood-light);border-radius:3px;cursor:pointer;height:22px;font-size:11px;">✕</button>' +
      '</div>';
    }).join('');
  };
  ov.innerHTML = '<div class="modal" style="max-width:640px;width:96%;max-height:85vh;overflow-y:auto;">' +
    '<h3 style="font-family:Cinzel,serif;color:var(--gold);margin-bottom:4px;">✎ ' + esc(c.name) + ' — actions</h3>' +
    '<div style="font-size:11px;color:var(--text-dim);margin-bottom:10px;">⭐ Legendary actions can be used at the END of other creatures\' turns and draw from the legendary pool below.</div>' +
    '<div id="ae-rows">' + rowsHtml() + '</div>' +
    '<button class="btn btn-ghost btn-sm" onclick="dmAddActionRow()" style="margin:6px 0 12px;">+ Add action</button>' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">' +
      '<span style="font-size:12px;color:var(--text-dim);">⚔⚔ Attacks per Action (multiattack):</span>' +
      '<input id="ae-multi" type="number" min="1" max="6" value="' + (c.multiattack || 1) + '" style="width:56px;font-size:14px;padding:4px;text-align:center;">' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">' +
      '<span style="font-size:12px;color:var(--text-dim);">🐲 Creature type:</span>' +
      '<select id="ae-creaturetype" style="font-size:13px;padding:4px;">' +
        ['', 'aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead'].map(function(t) {
          return '<option value="' + t + '"' + ((c.creatureType || '') === t ? ' selected' : '') + '>' + (t ? t.charAt(0).toUpperCase() + t.slice(1) : '— none —') + '</option>';
        }).join('') +
      '</select>' +
      '<span style="font-size:10px;color:#555;">slayer weapons (vs dragons/giants/undead…) key off this</span>' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">' +
      '<label for="ae-look" style="font-size:12px;color:var(--text-dim);">🎬 Looks like, on the 3D table:</label>' +
      '<input id="ae-look" list="ae-looks" value="' + esc(c.look || '') + '" placeholder="' + esc(baseCreatureName(c.name)) + '" style="flex:1;min-width:150px;font-size:14px;padding:4px 8px;">' +
      '<datalist id="ae-looks">' + MONSTER_DB.map(function(m) { return '<option value="' + esc(m.name) + '">'; }).join('') + '</datalist>' +
      '<span style="font-size:10px;color:#777;">for homebrew or a disguise. Players see this shape.</span>' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">' +
      '<span style="font-size:12px;color:var(--text-dim);">⭐ Legendary actions per round:</span>' +
      '<input id="ae-legmax" type="number" min="0" max="5" value="' + ((c.legendary && c.legendary.max) || 0) + '" style="width:56px;font-size:14px;padding:4px;text-align:center;">' +
      '<span style="font-size:10px;color:#555;">(0 = none)</span>' +
    '</div>' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">' +
      '<span style="font-size:12px;color:var(--text-dim);">🧝 Controlled by (summons/minions):</span>' +
      '<input id="ae-owner" value="' + (c.owner || '').replace(/"/g, '&quot;') + '" placeholder="character name" style="width:150px;font-size:13px;padding:4px;">' +
      '<span style="font-size:10px;color:#555;">that player moves & runs it on their turn</span>' +
    '</div>' +
    // ── Boss mechanics ─────────────────────────────────────
    '<details style="border:1px solid rgba(200,150,255,0.25);border-radius:6px;padding:8px 10px;margin-bottom:12px;">' +
      '<summary style="cursor:pointer;font-family:Cinzel,serif;font-size:13px;color:#c896ff;">🐉 Boss Mechanics</summary>' +
      '<div style="display:flex;align-items:center;gap:8px;margin:10px 0 8px;">' +
        '<span style="font-size:12px;color:var(--text-dim);">🛡 Legendary Resistances / day:</span>' +
        '<input id="ae-legres" type="number" min="0" max="9" value="' + ((c.legendaryResist && c.legendaryResist.max) || 0) + '" style="width:56px;font-size:14px;padding:4px;text-align:center;">' +
        '<span style="font-size:10px;color:#555;">spend to turn a failed save into a success</span>' +
      '</div>' +
      '<div style="margin-bottom:8px;">' +
        '<div style="font-size:12px;color:var(--text-dim);margin-bottom:3px;">🌋 Lair Actions <span style="color:#555;">(one per line — offered on initiative 20)</span></div>' +
        '<textarea id="ae-lair" placeholder="Grasping roots: each creature within 15 ft makes a DC 15 STR save or is restrained&#10;A wall of fire erupts along a chosen line" style="width:100%;height:52px;font-size:12px;">' + esc((c.lairActions || []).join('\n')) + '</textarea>' +
      '</div>' +
      '<div>' +
        '<div style="font-size:12px;color:var(--text-dim);margin-bottom:3px;">🔥 Phase Triggers <span style="color:#555;">(HP% : what happens — fires when it drops past)</span></div>' +
        '<textarea id="ae-phases" placeholder="50: The dragon takes flight and breathes fire&#10;25: Enraged — all attacks at advantage" style="width:100%;height:52px;font-size:12px;">' + esc((c.phases || []).map(function(p) { return p.pct + ': ' + p.note; }).join('\n')) + '</textarea>' +
      '</div>' +
    '</details>' +
    '<div class="modal-btns">' +
      '<button class="btn btn-gold" onclick="dmSaveActions(' + combatantId + ')">💾 Save</button>' +
      '<button class="btn btn-ghost" onclick="document.getElementById(\'dm-actedit-modal\').remove()">Cancel</button>' +
    '</div></div>';
  ov.addEventListener('click', function(e) { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
}

function dmAddActionRow() {
  var rows = document.getElementById('ae-rows');
  if (!rows) return;
  var div = document.createElement('div');
  div.innerHTML = '<div class="ae-row" style="display:grid;grid-template-columns:2fr 72px 52px 52px 1fr 1fr 82px 24px;gap:4px;margin-bottom:4px;align-items:center;">' +
    '<input class="ae-name" placeholder="Tail Swipe" style="font-size:12px;padding:4px;">' +
    '<select class="ae-kind" style="font-size:11px;padding:4px;"><option value="attack">⚔ Atk</option><option value="heal">❤ Heal</option></select>' +
    '<input class="ae-range" type="number" value="5" style="font-size:12px;padding:4px;text-align:center;">' +
    '<input class="ae-bonus" type="number" value="4" style="font-size:12px;padding:4px;text-align:center;">' +
    '<input class="ae-dice" placeholder="2d6+3" style="font-size:12px;padding:4px;">' +
    '<select class="ae-type" style="font-size:11px;padding:4px;"><option value="">type</option>' + DAMAGE_TYPES.map(function(t) { return '<option value="' + t + '">' + t.slice(0, 6) + '</option>'; }).join('') + '</select>' +
    '<select class="ae-cost" style="font-size:11px;padding:4px;"><option value="action">Action</option><option value="bonus">Bonus</option><option value="legendary">⭐ Leg.</option></select>' +
    '<button onclick="this.closest(\'.ae-row\').remove()" style="background:none;border:1px solid var(--border);color:var(--blood-light);border-radius:3px;cursor:pointer;height:22px;font-size:11px;">✕</button>' +
  '</div>';
  rows.appendChild(div.firstChild);
}

function dmSaveActions(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var acts = [];
  document.querySelectorAll('#ae-rows .ae-row').forEach(function(row) {
    var name = row.querySelector('.ae-name').value.trim();
    if (!name) return;
    var a = {
      name: name,
      kind: row.querySelector('.ae-kind').value,
      range: parseInt(row.querySelector('.ae-range').value) || 5,
      bonus: parseInt(row.querySelector('.ae-bonus').value) || 0,
      dice: row.querySelector('.ae-dice').value.trim() || '1d6'
    };
    var t = row.querySelector('.ae-type').value; if (t) a.damageType = t;
    else { var inf = inferDamageType(name); if (inf) a.damageType = inf; }
    var cost = row.querySelector('.ae-cost').value; if (cost !== 'action') a.cost = cost;
    acts.push(a);
  });
  c.actions = acts;
  var legMax = parseInt(document.getElementById('ae-legmax').value) || 0;
  c.legendary = legMax > 0 ? { max: legMax, used: (c.legendary && c.legendary.used) || 0 } : undefined;
  var ownerEl = document.getElementById('ae-owner');
  var ownerVal = (ownerEl && ownerEl.value.trim()); if (ownerVal) c.owner = ownerVal; else delete c.owner;
  var ctEl = document.getElementById('ae-creaturetype');
  var ctVal = (ctEl && ctEl.value); if (ctVal) c.creatureType = ctVal; else delete c.creatureType;
  var lookEl = document.getElementById('ae-look'), lookVal = lookEl && lookEl.value.trim(); if (lookVal) c.look = lookVal; else delete c.look;
  var multiEl = document.getElementById('ae-multi');
  var multi = multiEl ? parseInt(multiEl.value) || 1 : 1;
  c.multiattack = multi > 1 ? multi : undefined;
  // Boss mechanics
  var legResMax = parseInt((document.getElementById('ae-legres') || {}).value) || 0;
  c.legendaryResist = legResMax > 0
    ? { max: legResMax, left: (c.legendaryResist && c.legendaryResist.max === legResMax) ? c.legendaryResist.left : legResMax }
    : undefined;
  var lairEl = document.getElementById('ae-lair');
  var lair = (lairEl && typeof parseLairActions === 'function') ? parseLairActions(lairEl.value) : [];
  c.lairActions = lair.length ? lair : undefined;
  var phasesEl = document.getElementById('ae-phases');
  var phases = (phasesEl && typeof parsePhases === 'function') ? parsePhases(phasesEl.value) : [];
  // Preserve already-fired flags for unchanged thresholds so re-editing mid-fight doesn't refire
  if (phases.length && c.phases) {
    phases.forEach(function(p) {
      var prev = c.phases.find(function(o) { return o.pct === p.pct; });
      if (prev && prev.fired) p.fired = true;
    });
  }
  c.phases = phases.length ? phases : undefined;
  var m = document.getElementById('dm-actedit-modal');
  if (m) m.remove();
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
  showToast('💾 ' + c.name + ': ' + acts.length + ' action' + (acts.length !== 1 ? 's' : '') + (legMax ? ' · ' + legMax + ' legendary/round' : ''), 'success');
}

// ============================================================
// AOE SHAPES — spheres, cones, and lines
// ============================================================
// origin: caster cell (cones/lines) · aim: tapped cell (sphere center, or direction)
function aoeTargetsFor(spell, origin, aim, allCombatants) {
  var lenFt = spell.aoeFt || 0;
  var shape = spell.aoeShape || 'sphere';
  var hits = [];
  (allCombatants || combatants).forEach(function(c) {
    if (c.hp <= 0 && c.type === 'enemy') return;
    var pos = (typeof mapState !== 'undefined' && mapState.tokens) ? mapState.tokens[c.id] : null;
    if (!pos) return;
    if (shape === 'sphere') {
      if (dmDistFt(pos, aim) <= lenFt) hits.push(c);
      return;
    }
    if (!origin) return;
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
function checkOpportunityAttacks(mover, fromPos, toPos) {
  if (!combatActive || !fromPos || !toPos) return;
  if ((mover.conditions || []).indexOf('Disengaged') >= 0) return;
  var threats = combatants.filter(function(c) {
    if (c.id === mover.id || c.hp <= 0 || c.hidden) return false;
    if (c.type === mover.type) return false;
    if (c.type !== 'enemy' && c.type !== 'ally') return false;
    if (c.reactionUsed) return false;
    var pos = mapState.tokens[c.id];
    if (!pos) return false;
    return dmDistFt(pos, fromPos) <= 5 && dmDistFt(pos, toPos) > 5;
  });
  if (!threats.length) return;

  var existing = document.getElementById('oa-modal');
  if (existing) existing.remove();
  var ov = document.createElement('div');
  ov.id = 'oa-modal';
  ov.className = 'modal-overlay show';
  ov.style.zIndex = '2680';
  var inner = '<div class="modal" style="max-width:420px;width:95%;">' +
    '<h3 style="font-family:Cinzel,serif;color:var(--gold);margin-bottom:4px;">⚡ Opportunity Attacks!</h3>' +
    '<div style="font-size:12px;color:var(--text-dim);margin-bottom:12px;">' + mover.name + ' left melee reach. Each attacker spends their reaction.</div>';
  threats.forEach(function(t) {
    inner += '<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:6px;margin-bottom:6px;background:rgba(0,0,0,0.25);" id="oa-row-' + t.id + '">' +
      '<span style="flex:1;font-size:14px;color:' + (t.type === 'ally' ? '#90c8ff' : '#ff9090') + ';">' + t.name + '</span>' +
      '<button class="btn btn-blood btn-sm" onclick="takeOpportunityAttack(' + t.id + ',' + mover.id + ')">⚔ Attack</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'oa-row-' + t.id + '\').remove()">Skip</button>' +
    '</div>';
  });
  inner += '<div class="modal-btns"><button class="btn btn-ghost" onclick="document.getElementById(\'oa-modal\').remove()">Done</button></div></div>';
  ov.innerHTML = inner;
  ov.addEventListener('click', function(e) { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov);
}

function takeOpportunityAttack(attackerId, targetId) {
  var attacker = combatants.find(function(x) { return x.id === attackerId; });
  var target = combatants.find(function(x) { return x.id === targetId; });
  if (!attacker || !target) return;
  var row = document.getElementById('oa-row-' + attackerId);
  if (row) row.remove();
  var acts = (attacker.actions && attacker.actions.length) ? attacker.actions
    : (function() { var pc = party.find(function(p) { return p.name === attacker.name; }); return pc ? effectiveActions(pc) : []; })();
  var melee = acts.find(function(a) { return a.kind !== 'heal' && (parseInt(a.range) || 5) <= 5; }) || improvisedAttackFor(attacker.name, '1/2');
  attacker.reactionUsed = true;
  var oaAction = Object.assign({}, melee, { cost: 'reaction' });
  var ctx = computeAttackContext(attacker, target, oaAction);
  requestRolls('⚡ Opportunity attack: ' + attacker.name + ' → ' + target.name,
    [{ id: 'r', label: melee.name + ' (+' + (melee.bonus || 0) + ')', sub: ctx.notes.join(', '), adv: ctx.net }],
    function(results) { resolveCombatAction(attackerId, targetId, oaAction, { roll: results.r, source: 'dm' }); });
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
      if (myPos2 && tPos2 && dmDistFt(myPos2, tPos2) > 5) { rejectPlayer(c, 'Too far — get within 5 ft to feed them the potion'); return; }
      drinker = tgt;
      feeding = true;
    }
    if (combatActive && c) {
      if (!requireTurn(c)) return;
      var potCost = feeding ? 'action' : 'bonus';
      if (!actionAvailable(c, potCost)) { showToast('🚫 ' + pc.name + ' already used their ' + potCost, 'warn'); rejectPlayer(c, 'Already used your ' + potCost); return; }
      spendActionFor(c, potCost);
    }
    var healExpr = item.healDice || (item.buff ? null : '2d4+2'); // buff-only potions don't heal
    var heal = healExpr ? rollDiceExpr(healExpr) : { total: 0 };
    if (drinker && heal.total) {
      var prev = drinker.hp;
      healCreature(drinker, heal.total);
      logCombat('🧪 ' + pc.name + (feeding ? ' pours ' + item.name + ' into ' + drinker.name : ' drinks ' + item.name) + ' — heals ' + (drinker.hp - prev) + ' (' + prev + '→' + drinker.hp + ' HP)', 'heal');
      window.lastActionResult = { id: Date.now(), kind: 'heal', attacker: pc.name, target: drinker.name, actionName: item.name, amount: drinker.hp - prev, hit: true, notes: feeding && prev === 0 ? [drinker.name + ' sputters back to consciousness!'] : [], ts: new Date().toISOString() };
    }
    // Buff potions (Haste, Heroism, Giant Strength, Fire Resistance…)
    if (item.buff && drinker && typeof applyBuff === 'function') {
      applyBuff(drinker, item.buff);
      logCombat('🧪 ' + drinker.name + ' quaffs ' + item.name + ' — ' + item.buff, 'heal');
    }
    showToast('🧪 ' + (feeding ? drinker.name + ' fed ' : pc.name + ' drinks ') + item.name + (heal.total ? ' — +' + heal.total : (item.buff ? ' — ' + item.buff : '')), 'success');
  } else {
    showToast('🎒 ' + pc.name + ' uses ' + item.name, 'info');
    logCombat('🎒 ' + pc.name + ' uses ' + item.name, 'info');
  }

  item.qty = (item.qty || 1) - 1;
  if (item.qty <= 0) pc.inventory = pc.inventory.filter(function(i) { return i.id !== item.id; });
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// Ranged weapon shots consume equipped ammo
function consumeAmmoFor(attacker, action) {
  if (!action.fromItem || (parseInt(action.range) || 5) <= 20) return;
  var pc = party.find(function(p) { return p.name === attacker.name; });
  if (!pc) return;
  var ammo = (pc.inventory || []).find(function(i) { return i.slot === 'ammo' && (i.qty || 0) > 0 && i.equipped; }) ||
             (pc.inventory || []).find(function(i) { return i.slot === 'ammo' && (i.qty || 0) > 0; });
  if (!ammo) { showToast('🏹 ' + pc.name + ' has no ammo tracked — add arrows to their inventory', 'warn'); return; }
  ammo.qty--;
  if (ammo.qty <= 0) {
    pc.inventory = pc.inventory.filter(function(i) { return i.id !== ammo.id; });
    showToast('🏹 ' + pc.name + ' fires their LAST ' + ammo.name.replace(/s$/, '') + '!', 'warn');
  } else if (ammo.qty <= 5) {
    showToast('🏹 ' + pc.name + ': ' + ammo.qty + ' ' + ammo.name + ' left', 'info');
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
    if (req.accept !== false) showToast('⏳ Too late for the smite — the moment passed', 'info');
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
  var diceCount = Math.min(5, 1 + lvl) * (pending.crit ? 2 : 1); // 2d8 at L1, +1d8/level, doubled on crit
  var dmg = rollDiceExpr(diceCount + 'd8');
  var def = applyDamageWithDefenses(target, dmg.total, 'radiant');
  applyHpDamage(target, def.taken, { crit: pending.crit, riderDamage: true });
  logCombat('✨⚔ ' + attacker.name + ' DIVINE SMITE (L' + lvl + (pending.crit ? ', CRIT' : '') + ') — +' + def.taken + ' radiant to ' + target.name + (def.notes.length ? ' · ' + def.notes.join(', ') : ''), 'damage');
  showToast('✨⚔ DIVINE SMITE — ' + def.taken + ' radiant!', 'success');
  window.lastActionResult = { id: Date.now(), kind: 'spell', caster: attacker.name, spellName: 'Divine Smite', slotLevel: lvl,
    targets: [{ name: target.name, type: target.type, hit: true, taken: def.taken, defNotes: def.notes }],
    notes: [diceCount + 'd8 radiant' + (pending.crit ? ' (crit doubled!)' : '')], ts: new Date().toISOString() };
  if (typeof renderParty === 'function') renderParty();
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Bardic Inspiration: hand an ally the die ────────────────
function processPlayerInspire(req) {
  var bard = combatants.find(function(x) { return x.id === req.combatantId; });
  var target = combatants.find(function(x) { return x.id === req.targetId; });
  if (!bard || !target || !requireTurn(bard)) return;
  if (bard.bardicUsed) { rejectPlayer(bard, 'Bardic Inspiration already given — recharges on a rest'); return; }
  if (combatActive && !actionAvailable(bard, 'bonus')) { rejectPlayer(bard, 'Already used your bonus action'); return; }
  if (combatActive) spendActionFor(bard, 'bonus');
  bard.bardicUsed = true;
  target.conditions = target.conditions || [];
  if (target.conditions.indexOf('Bardic Die') < 0) target.conditions.push('Bardic Die');
  logCombat('🎵 ' + bard.name + ' inspires ' + target.name + ' — they hold a Bardic Inspiration die (add it to any roll, then the DM clears the tag)', 'heal');
  showToast('🎵 ' + target.name + ' is INSPIRED!', 'success');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Player spends an Inspiration point (DM-granted) ─────────
function processUseInspiration(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  var n = parseInt(pc.inspiration) || 0;
  if (n <= 0) { showToast('✨ ' + (pc.name || 'A player') + ' tried to use Inspiration but has none', 'warn'); return; }
  pc.inspiration = n - 1;
  var c = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (c) c.inspiration = pc.inspiration;
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof logCombat === 'function') logCombat('✨ ' + pc.name + ' spends Inspiration — roll with advantage! (' + pc.inspiration + ' left)', 'heal');
  showToast('✨ ' + pc.name + ' used Inspiration — advantage on their roll! (' + pc.inspiration + ' left)', 'success');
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
  var cost = Math.floor(base / 2); base *= dashFactor(c);
  if (combatActive) {
    var tu = ensureTurnUsed(c);
    if (tu.movedFt + cost > base) { rejectPlayer(c, 'Not enough movement left to stand (needs ' + cost + ' ft)'); return; }
    tu.movedFt += cost;
  }
  c.conditions = c.conditions.filter(function(x) { return x !== 'Prone'; });
  logCombat('🧍 ' + c.name + ' stands up (' + cost + ' ft of movement)', 'info');
  showToast('🧍 ' + c.name + ' is back on their feet', 'info');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Help: give an ally advantage on their next attack ───────
function processPlayerHelp(req) {
  var helper = combatants.find(function(x) { return x.id === req.combatantId; });
  var ally = combatants.find(function(x) { return x.id === req.targetId; });
  if (!helper || !ally || !requireTurn(helper)) return;
  if (ally.id === helper.id) { rejectPlayer(helper, 'Help an ally, not yourself'); return; }
  if (combatActive && !actionAvailable(helper, 'action')) { rejectPlayer(helper, 'Already used your action this turn'); return; }
  var can = combatantCanAct(helper);
  if (!can.ok) { rejectPlayer(helper, "You can't Help — you're " + can.reason); return; }
  if (combatActive) spendActionFor(helper, 'action');
  ally.conditions = ally.conditions || [];
  if (ally.conditions.indexOf('Helped') < 0) ally.conditions.push('Helped');
  ally.condMeta = ally.condMeta || {};
  ally.condMeta['Helped'] = { by: helper.name, rounds: 1 }; // wears off if unused by their next turn
  logCombat('🤝 ' + helper.name + ' Helps ' + ally.name + ' — advantage on their next attack', 'info');
  showToast('🤝 ' + helper.name + ' Helps ' + ally.name, 'success');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Ready: declare a held action + trigger (DM resolves it) ─
function processPlayerReady(req) {
  var c = combatants.find(function(x) { return x.id === req.combatantId; });
  if (!c || !requireTurn(c)) return;
  if (combatActive && !actionAvailable(c, 'action')) { rejectPlayer(c, 'Already used your action this turn'); return; }
  if (combatActive) spendActionFor(c, 'action');
  c.readied = { action: String(req.action || 'an action').slice(0, 60), trigger: String(req.trigger || '').slice(0, 120) };
  logCombat('⏳ ' + c.name + ' READIES ' + c.readied.action + (c.readied.trigger ? ' — trigger: ' + c.readied.trigger : ''), 'info');
  showToast('⏳ ' + c.name + ' readies an action', 'info');
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// DM (or trigger) resolves / clears a readied action
function clearReadied(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c || !c.readied) return;
  logCombat('⏳ ' + c.name + '\'s readied action (' + c.readied.action + ') resolves/clears', 'info');
  c.readied = null;
  c.reactionUsed = true; // a readied action uses your reaction
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

// ─── Concentration links: buff dies when the caster's focus breaks ──
function dropLinkedConditions(casterName, spellName) {
  var dropped = [];
  combatants.forEach(function(c) {
    var meta = c.condMeta || {};
    (c.conditions || []).slice().forEach(function(cond) {
      var m = meta[cond];
      if (m && m.linkedCaster === casterName && m.linkedSpell === spellName) {
        c.conditions = c.conditions.filter(function(x) { return x !== cond; });
        delete meta[cond];
        dropped.push(c.name + ' loses ' + cond);
      }
    });
  });
  if (dropped.length) {
    logCombat('💫 Concentration broken — ' + dropped.join(', '), 'info');
    renderCombatants();
  }
}

// ─── DM economy overrides: you're the boss ───────────────────
function dmGrantAction(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  c._surgeExtra = (c._surgeExtra || 0) + 1;
  showToast('⚡ ' + c.name + ' granted an extra action this turn', 'success');
  logCombat('⚡ DM grants ' + c.name + ' an extra action', 'round');
  var m = document.getElementById('dm-act-modal');
  if (m) { m.remove(); dmOpenActMenu(combatantId); }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}

function dmResetEconomy(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  c.turnUsed = { actions: 0, bonus: false, movedFt: 0 };
  c.reactionUsed = false;
  c._surgeExtra = 0; // "as if their turn just started" — granted extras reset too
  showToast('↺ ' + c.name + ' — fresh action, bonus, movement, and reaction', 'success');
  var m = document.getElementById('dm-act-modal');
  if (m) { m.remove(); dmOpenActMenu(combatantId); }
  renderCombatants();
  if (window.cloudSave) window.cloudSave();
}
