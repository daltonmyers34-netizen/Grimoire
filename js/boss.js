// ============================================================
// BOSS MECHANICS — legendary resistances, lair actions, phases
// ============================================================
// Config lives on the enemy combatant (set in the monster action editor):
//   c.legendaryResist = { max, left }   — spend to turn a failed save into a success
//   c.lairActions      = [ "text", ... ] — offered on initiative 20 (round start)
//   c.phases           = [ { pct, note, fired } ] — fire when HP crosses the threshold
// All boss state resets at startCombat (fresh encounter = fresh pools).

// ─── The entrance ────────────────────────────────────────────
// What the 3D table shows once: a creature steps out (or, with `roar`, a boss
// takes a turn for the worse). Not saved: it is a moment, not a fact.
var entrance = null;
function isBoss(c) { return !!c && c.type === 'enemy' && !!((c.legendary && c.legendary.max) || (c.legendaryResist && c.legendaryResist.max) || (c.lairActions || []).length || (c.phases || []).length); }
function makeEntrance(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c || c.hp <= 0) return;
  if (c.hidden) { snapshotBeforeAction('bringing in ' + c.name); c.hidden = false; logCombat(c.name + ' appears', 'round'); }
  entrance = { id: c.id, n: uniqueId() };
  renderCombatants();
  syncCombatState();
}

// ─── Legendary Resistance ────────────────────────────────────
// Call right after a save is resolved as FAILED for an enemy. Returns true
// if the DM spends a resistance (caller should then treat the save as passed).
function maybeLegendaryResist(c, ability) {
  if (!c || c.type === 'ally') return false;
  var lr = c.legendaryResist;
  if (!lr || (lr.left || 0) <= 0) return false;
  if (!confirm(c.name + ' failed the ' + (ABILITY[ability] || ability || '') + ' save. Spend a legendary resistance to pass it? ' + lr.left + ' left.')) return false;
  lr.left--;
  logCombat(c.name + ' shrugs it off with a legendary resistance, ' + lr.left + ' left', 'round');
  return true;
}

// ─── Reset on a fresh encounter ──────────────────────────────
function resetBossState() {
  freshMonsters();
  combatants.forEach(function(c) {
    if (c.legendaryResist && c.legendaryResist.max) c.legendaryResist.left = c.legendaryResist.max;
    (c.phases || []).forEach(function(p) { p.fired = false; });
  });
}

// ─── Lair Actions (initiative 20, once per round) ────────────
function checkLairActions() {
  if (!combatActive) return;
  var bosses = combatants.filter(function(c) {
    return c.hp > 0 && !c.hidden && !lurks(c) && c.lairActions && c.lairActions.length;
  });
  if (!bosses.length) return;
  popup('lair-action-modal', 520, 2680, '<h3>Lair actions, round ' + round + '</h3>' + bosses.map(function(b) {
    return (bosses.length > 1 ? '<div class="foe mt-2">' + esc(b.name) + '</div>' : '') + b.lairActions.map(function(la, i) { return '<button class="pick-row" onclick="triggerLairAction(' + b.id + ',' + i + ')">' + esc(la) + '</button>'; }).join('');
  }).join('') + '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'lair-action-modal\')">Not this round</button></div>');
}

function triggerLairAction(combatantId, i) {
  var c = combatants.find(function(x) { return x.id === combatantId; }); if (!c) return;
  logCombat('The lair acts: ' + c.lairActions[i], 'round');
  shut('lair-action-modal');
  if (window.cloudSave) window.cloudSave();
}

// ─── HP-threshold phase prompts ──────────────────────────────
// Fires when a boss's HP crosses at/below a phase threshold. Called from
// the renderCombatants wrapper, so it catches every HP change.
function checkBossPhases() {
  if (!combatActive) return;
  var fired = [];
  combatants.forEach(function(c) {
    if (c.type === 'ally' || c.hp <= 0 || !c.phases || !c.phases.length) return;
    var pct = (c.hp / (c.maxHp || 1)) * 100;
    c.phases.forEach(function(p) {
      if (!p.fired && pct <= p.pct) {
        p.fired = true;
        fired.push({ id: c.id, name: c.name, pct: p.pct, note: p.note });
        if (typeof logCombat === 'function') logCombat(c.name + ', at ' + p.pct + '% HP: ' + p.note, 'round');
      }
    });
  });
  if (fired.length) {
    entrance = { id: fired[0].id, n: uniqueId(), roar: true };
    showPhaseBanner(fired);
  }
}

function showPhaseBanner(fired) {
  popup('boss-phase-modal', 460, 2690, fired.map(function(f) { return '<h3 class="foe">' + esc(f.name) + ' is down to ' + f.pct + '%</h3><p style="font-size:19px;margin-bottom:14px;">' + esc(f.note) + '</p>'; }).join('') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="shut(\'boss-phase-modal\')">Got it</button></div>');
}

// ─── Parse config from the editor's textareas ────────────────
function parseLairActions(text) {
  return String(text || '').split('\n').map(function(s) { return s.trim(); }).filter(Boolean);
}
function parsePhases(text) {
  return String(text || '').split('\n').map(function(line) {
    var m = line.match(/^\s*(\d+)\s*%?\s*[:\-]?\s*(.+?)\s*$/);
    if (!m) return null;
    return { pct: Math.max(1, Math.min(100, parseInt(m[1], 10))), note: m[2], fired: false };
  }).filter(Boolean);
}
