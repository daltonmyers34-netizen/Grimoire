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
// The roll box asks: a row with `save: {id, dc, bonus}` that comes up short for a creature with
// some left waits for "Spend one" or "Let it fail" (resistWaits). Whoever settles the save then
// calls maybeLegendaryResist, which spends what was chosen and says if the save counts as passed.
var _resist = {};
function resistLeft(id) { var c = combatants.find(function(x) { return x.id === id; }); return c && c.type !== 'ally' && c.legendaryResist ? c.legendaryResist.left || 0 : 0; }
function resistWaits(row, save, v) {
  if (!save || row.dataset.resist || v + save.bonus >= save.dc) return false; if (!resistLeft(save.id)) return againWaits(row, save, v);
  var box = row.nextElementSibling; if (box && box.className === 'resist-ask') return true;
  box = document.createElement('div'); box.className = 'resist-ask'; box.innerHTML = '<span class="grow">' + (v + save.bonus) + ' fails. ' + resistLeft(save.id) + ' legendary ' + (resistLeft(save.id) === 1 ? 'resistance' : 'resistances') + ' left.</span><button class="btn btn-gold btn-sm">Spend one</button><button class="btn btn-ghost btn-sm">Let it fail</button>';
  box.querySelectorAll('button').forEach(function(b, n) { b.onclick = function() { row.dataset.resist = n ? 'no' : 'yes'; _resist[save.id] = !n; box.remove(); dmRollApply(); }; });
  row.querySelectorAll('input, button').forEach(function(x) { x.disabled = true; }); row.after(box); return true;
}
function maybeLegendaryResist(c) {
  var yes = c && _resist[c.id]; if (c) delete _resist[c.id];
  if (!yes || !resistLeft(c.id)) return false;
  c.legendaryResist.left--;
  logCombat(c.name + ' shrugged it off', 'round', 'legendary resistance, ' + c.legendaryResist.left + ' left');
  return true;
}

// ─── Legendary actions: the moment for one is right after somebody else's turn ──
// `legMoment` says whose turn just ended; the strip above the next one in line goes away once they do something
var legMoment = null;
function legendaryStrip() {
  var up = combatants[currentTurn], m = legMoment; if (!combatActive || !up || !m || m.turn !== round + ':' + up.id) return '';
  var tu = up.turnUsed || {}; if (tu.actions || tu.bonus || tu.movedFt || tu.attacksMade) return '';
  var who = combatants.filter(function(c) { return c.type === 'enemy' && c.id !== m.id && c !== up && c.hp > 0 && !c.hidden && !lurks(c) && c.legendary && !tookLegendary(c) && c.legendary.max > (c.legendary.used || 0) && (c.actions || []).some(function(a) { return a.cost === 'legendary'; }) && combatantCanAct(c).ok; });
  return who.map(function(c) { var n = c.legendary.max - (c.legendary.used || 0); return '<li class="leg-ask"><span class="grow">Before that, <b class="foe">' + esc(c.name) + '</b> may act: ' + n + ' legendary ' + (n === 1 ? 'action' : 'actions') + ' left</span><button class="btn btn-ghost btn-sm" onclick="dmOpenActMenu(' + c.id + ')">Use one</button><button class="btn btn-ghost btn-sm" onclick="legMoment=null;renderCombatants()">No</button></li>'; }).join('');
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
