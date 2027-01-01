// ============================================================
// ROSTER — the one place combatants are added, sorted and removed,
// so "whose turn is it" always follows the creature, not a list index.
// ============================================================

// Re-sort by initiative while keeping the turn on the same creature.
function sortInitiative() {
  var cur = combatActive ? combatants[currentTurn] : null;
  combatants.sort(function(a, b) { return (a.type === 'neutral') - (b.type === 'neutral') || b.init - a.init; }); // whoever only watches stands at the bottom
  if (cur) currentTurn = combatants.indexOf(cur);
}

// Two goblins become "Goblin 1" and "Goblin 2" the moment the second one arrives.
function baseCreatureName(name) { // older saves say "Mephit (Ice) 2"
  return String(name || '').replace(/\s+\d+$/, '').replace(/^(Mephit|Dragon Wyrmling|Slaad) \((\w+)\)$/i, '$2 $1').replace(/^Modron \((\w+)\)$/i, '$1').replace(/^Faerie Dragon \(Young\)$/i, 'Faerie Dragon');
}
function numberedName(name) {
  var base = baseCreatureName(name), max = 0, plain = null;
  combatants.forEach(function(c) {
    if (c.type === 'ally' && party.some(function(p) { return p.name === c.name; })) return;
    if (baseCreatureName(c.name).toLowerCase() !== base.toLowerCase()) return;
    var m = String(c.name).match(/\s(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10)); else plain = c;
  });
  if (plain) { plain.name = base + ' 1'; max = Math.max(max, 1); }
  return max ? base + ' ' + (max + 1) : name;
}

function knownMonster(name) {
  var base = baseCreatureName(name).toLowerCase();
  return MONSTER_DB.find(function(m) { return m.name.toLowerCase() === base; }) || null;
}

// "3 wolves" in the name box means three of them. Gives { n, name }
function countedName(raw) {
  var m = String(raw).trim().match(/^(\d{1,2})\s+(\S.*)$/); if (!m) return { n: 0, name: String(raw).trim() };
  var w = m[2], one = [w, w.replace(/men$/i, 'man'), w.replace(/ves$/i, 'f'), w.replace(/ies$/i, 'y'), w.replace(/es$/i, ''), w.replace(/s$/i, '')].filter(knownMonster)[0];
  return { n: Math.min(12, Math.max(1, parseInt(m[1], 10))), name: one ? knownMonster(one).name : w };
}

// Every creature the DM adds goes through here: unique id, readable name, real attacks.
function addCreature(c, opts) {
  opts = opts || {};
  c = Object.assign({ conditions: [] }, c, { id: uniqueId() });
  if (c.type !== 'ally') c.name = numberedName(c.name);
  var db = c.type === 'enemy' ? knownMonster(c.name) : null;
  if (c.type === 'enemy') {
    if (!c.creatureType && typeof inferCreatureType === 'function') c.creatureType = inferCreatureType(c.name);
    if (!learnStats(c) && (!c.actions || !c.actions.length)) c.actions = [improvisedAttackFor(c.name, c.cr)];
    if (!c.cr && db) c.cr = db.cr;
  }
  if (!(c.maxHp > 0)) { c.maxHp = c.hp || (db && db.hp) || 10; c.hp = c.hp || c.maxHp; } if (!c.ac) c.ac = (db && db.ac) || 10; if (c.init === undefined) c.init = 10;
  if (!opts.batch) snapshotBeforeAction('adding ' + c.name);
  combatants.push(c);
  if (combatActive && isBoss(c) && !c.hidden) entrance = { id: c.id, n: uniqueId() };
  if (!opts.batch) finishRosterChange();
  return c;
}
function finishRosterChange() {
  sortInitiative();
  renderCombatants();
  refreshMapRoster();
  syncCombatState();
}

// A hero enters with their worn gear counted and the HP they actually have left.
function addHero(pc, init) {
  delete pc.missing; // in the turn order is at the table
  var existing = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (existing) { existing.init = init; existing.pcId = pc.id; return { hero: existing, added: false }; }
  var max = pc.maxhp || 20;
  var hp = typeof pc.currentHp === 'number' ? Math.max(0, Math.min(max, pc.currentHp)) : max;
  var hero = { id: uniqueId(), pcId: pc.id, name: pc.name, init: init, hp: hp, maxHp: max, ac: effectiveAC(pc), size: pc.shape ? pc.shape.size : undefined,
    type: 'ally', conditions: [], exhaustion: pc.exhaustion || 0,
    resist: (pc.resist || []).slice(), immune: (pc.immune || []).slice(), vuln: (pc.vuln || []).slice() };
  wearMarks(pc, hero); if (pc.dead) { hero.isDead = true; hero.hp = 0; } combatants.push(hero);
  recomputePcCombat(pc);
  return { hero: hero, added: true };
}
// HP lives on the combatant during a fight; copy it home so it isn't forgotten.
function rememberHeroHp() {
  tidyDead();
  combatants.forEach(function(c) {
    if (c.type !== 'ally') return;
    var pc = party.find(function(p) { return p.name === c.name; });
    if (pc) { pc.currentHp = c.hp; keepMarks(pc, c); }
  });
}

function removeCombatant(id) {
  var idx = combatants.findIndex(function(x) { return x.id === id; });
  if (idx < 0) return;
  var gone = combatants[idx];
  snapshotBeforeAction('removing ' + gone.name);
  rememberHeroHp(); if (gone.pet && petOf(gone)) petOf(gone).p.home = true; // it waits until they bring it along again
  combatants.splice(idx, 1); forgetAsking([gone]);
  if (mapState.tokens) delete mapState.tokens[id];
  if (combatActive) {
    if (!combatants.length) currentTurn = -1;
    else if (idx < currentTurn) currentTurn--;
    else if (idx === currentTurn) {
      // It was their turn: the next creature in line is up
      if (currentTurn >= combatants.length) { currentTurn = 0; round++; }
      startTurnFor(combatants[currentTurn]);
    }
    updateRoundDisplay();
  }
  renderCombatants();
  refreshMapRoster();
  syncCombatState();
}
