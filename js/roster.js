// ============================================================
// ROSTER — the one place combatants are added, sorted and removed,
// so "whose turn is it" always follows the creature, not a list index.
// ============================================================

// Re-sort by initiative while keeping the turn on the same creature.
function sortInitiative() {
  var cur = combatActive ? combatants[currentTurn] : null;
  combatants.sort(function(a, b) { return b.init - a.init; });
  if (cur) currentTurn = combatants.indexOf(cur);
}

// Two goblins become "Goblin 1" and "Goblin 2" the moment the second one arrives.
function baseCreatureName(name) { return String(name || '').replace(/\s+\d+$/, ''); }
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

// "Greatclub: +6 to hit, reach 5 ft. Hit: 13 (2d8+4) bludgeoning." → a usable attack
function parseMonsterActions(data) {
  if (!data || !data.actions) return [];
  return data.actions.map(function(a) {
    var t = String(a.text || '');
    var hit = t.match(/([+-]\d+)(?:\s*to hit)?/), dice = t.match(/\d+d\d+(?:\s*[+-]\s*\d+)?/);
    if (!hit || !dice) return null;
    var rangeM = t.match(/(?:range\s*)?(\d+)\s*\/\s*\d+/), reach = t.match(/reach\s*(\d+)/i);
    var type = (t.match(/slashing|piercing|bludgeoning|fire|cold|lightning|thunder|poison|acid|necrotic|radiant|force|psychic/i) || [])[0];
    return { name: a.name, kind: 'attack', bonus: parseInt(hit[1], 10), dice: dice[0].replace(/\s/g, ''),
      range: reach ? parseInt(reach[1], 10) : rangeM ? parseInt(rangeM[1], 10) : 5,
      melee: !!reach || !rangeM, damageType: type ? type.toLowerCase() : inferDamageType(a.name) || undefined };
  }).filter(Boolean);
}
function knownMonster(name) {
  var base = baseCreatureName(name).toLowerCase();
  return MONSTER_DB.find(function(m) { return m.name.toLowerCase() === base; }) || null;
}
function monsterActionData(name) {
  var n = baseCreatureName(name).toLowerCase(), best = null;
  Object.keys(MONSTER_ACTIONS).forEach(function(k) {
    var kl = k.toLowerCase();
    if (n === kl) best = k;
    else if ((!best || (best.toLowerCase() !== n && k.length > best.length)) && n.indexOf(kl) >= 0) best = k;
  });
  return best ? MONSTER_ACTIONS[best] : null;
}

// Every creature the DM adds goes through here: unique id, readable name, real attacks.
function addCreature(c, opts) {
  opts = opts || {};
  c = Object.assign({ conditions: [] }, c, { id: uniqueId() });
  if (c.type !== 'ally') c.name = numberedName(c.name);
  if (c.type === 'enemy') {
    var db = knownMonster(c.name);
    if (!c.creatureType && typeof inferCreatureType === 'function') c.creatureType = inferCreatureType(c.name);
    if (!c.actions || !c.actions.length || c.actions.every(function(a) { return a.improvised; })) {
      var parsed = parseMonsterActions(monsterActionData(c.name));
      if (parsed.length) c.actions = parsed;
      else if (!c.actions || !c.actions.length) c.actions = [improvisedAttackFor(c.name, (db && db.cr) || c.cr)];
    }
    if (!c.cr && db) c.cr = db.cr;
  }
  if (!opts.batch) snapshotBeforeAction('adding ' + c.name);
  combatants.push(c);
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
  var existing = combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (existing) { existing.init = init; existing.pcId = pc.id; return { hero: existing, added: false }; }
  var max = pc.maxhp || 20;
  var hp = typeof pc.currentHp === 'number' ? Math.max(0, Math.min(max, pc.currentHp)) : max;
  var hero = { id: uniqueId(), pcId: pc.id, name: pc.name, init: init, hp: hp, maxHp: max, ac: effectiveAC(pc),
    type: 'ally', conditions: [], exhaustion: pc.exhaustion || 0,
    resist: (pc.resist || []).slice(), immune: (pc.immune || []).slice(), vuln: (pc.vuln || []).slice() };
  combatants.push(hero);
  recomputePcCombat(pc);
  return { hero: hero, added: true };
}
// HP lives on the combatant during a fight; copy it home so it isn't forgotten.
function rememberHeroHp() {
  combatants.forEach(function(c) {
    if (c.type !== 'ally') return;
    var pc = party.find(function(p) { return p.name === c.name; });
    if (pc) pc.currentHp = c.hp;
  });
}

function removeCombatant(id) {
  var idx = combatants.findIndex(function(x) { return x.id === id; });
  if (idx < 0) return;
  var gone = combatants[idx];
  snapshotBeforeAction('removing ' + gone.name);
  rememberHeroHp();
  combatants.splice(idx, 1);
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
