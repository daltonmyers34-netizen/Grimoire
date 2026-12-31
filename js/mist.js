// ============================================================
// VAMPIRES AND THEIR OTHER SHAPES. At 0 HP a vampire doesn't die: it turns to mist (`c.mist.dying`) and drifts to its
// coffin, and nothing hurts it on the way. It can also become mist or a bat with its action (`c.mist`, `c.bat`), and
// back again. The TV draws `c.look`. In the sun none of this works, so there it dies like anybody else.
// ============================================================
CONDITION_EFFECTS['Mist'] = { cantAct: true };
function mistOf(c) { return hasCond(c, 'Mist') ? c.mist || {} : null; }
function turnToMist(c, dying) {
  if (c.bat) ownShape(c); c.mist = { was: c.look || '', dying: !!dying }; c.look = 'Vampire Mist';
  if (c.concentrating) { dropLinkedConditions(c.name, c.concentrating); c.concentrating = null; }
  c.conditions = (c.conditions || []).filter(function(x) { return !/^(Grappled|Restrained|Prone|Turned|Frightened|Paralyzed|Stunned|Burning|Bleeding)$/.test(x); }).concat('Mist');
  if (dying) { c.tempHp = 0; showToast(c.name + ' turns to mist instead of dying. It has two hours to reach its coffin.', 'warn', 8000); }
}
function ownShape(c) {
  var was = (c.mist || c.bat || {}).was; if (was) c.look = was; else delete c.look; delete c.mist; delete c.bat; dropCond(c, 'Mist'); return c.name + ' is itself again';
}
// From staysUp: is this how it ends?
function driftsOff(c, notes) {
  if (!natural(c, 'Misty Escape') || sunHurts(c) || shapeOf(c)) return false; if (!(mistOf(c) || {}).dying) { turnToMist(c, true); notes.push(c.name + ' falls apart into mist'); } return true;
}
// '' or why nothing happens to it. On its way out nothing does; mist by choice only shrugs off what isn't magic
function mistSoaks(c, type, swing) { var m = mistOf(c); return m && !(low(type) === 'radiant' && sunHurts(c)) && (m.dying || swing && !magicSwing(swing.by, swing.a)) ? 'it goes right through the mist' : ''; }
function shapeFeet(c) { return mistOf(c) ? 20 : c.bat ? 30 : 0; }
Object.assign(OWN_WAYS, {
  'Turn to Mist': function(c) { if (sunHurts(c)) return 'Not in the sun'; turnToMist(c); return c.name + ' is a cloud of mist. It can only drift, 20 ft a turn, and only magic hurts it'; },
  'Turn into a Bat': function(c) { if (sunHurts(c)) return 'Not in the sun'; c.bat = { was: c.look || '' }; c.look = 'Bat'; return c.name + ' is a bat and flies 30 ft'; }
});
// The line in the turn order
function mistStrip(c) {
  var m = mistOf(c), b = function(t, f, gold) { return '<button class="btn ' + (gold ? 'btn-gold' : 'btn-ghost') + ' btn-sm" onclick="event.stopPropagation();' + f + '(' + c.id + ')">' + t + '</button>'; }; if (!m && !c.bat) return '';
  var p = m && m.dying && runSpot(c, runFeet(c));
  return '<div class="c-left">' + esc(!m ? 'In the shape of a bat' : m.dying ? 'Nothing but mist, on its way to its coffin. Nothing hurts it' : 'A cloud of mist. All it can do is drift') + '</div><div class="c-btns" style="margin-bottom:8px;">' +
    (m && m.dying ? (p ? b('Drift ' + p.ft + ' ft', 'runAway', true) : '') + b('It gets away', 'mistGone', !p) + b('It\'s destroyed', 'mistEnds') : b('Back to its own shape', 'ownAgain')) + '</div>';
}
function ownAgain(id) { var c = byId(id); if (!c) return; askFair(c, actionAvailable(c, 'action') ? [] : [c.name + ' has used its action.'], function() { snapshotBeforeAction(c.name + ' changing back'); ensureTurnUsed(c).actions = (c.turnUsed.actions || 0) + 1; logCombat(ownShape(c), 'info'); mistDone(); }); }
function mistDone() { renderCombatants(); renderMap(); if (window.cloudSaveNow) window.cloudSaveNow(); }
// Beaten, so it counts, but the players know it's still out there
var mistLeft = false; // the last enemy may be gone without a body
function mistGone(id) {
  var c = byId(id); if (!c) return; removeCombatant(id); mistLeft = true; logCombat(c.name + ' drifted away as mist', 'info'); remember('scene', { text: cap(theFoe(foeName(c))) + ' turned to mist and got away.' });
  if (c.type === 'enemy' && !c._xpBanked && !c.half) bankMonsterXP(c); mistDone(); showToast('In its coffin it lies helpless for an hour. That\'s their chance.', 'info', 8000);
}
function mistEnds(id) { var c = byId(id); if (!c) return; snapshotBeforeAction('the end of ' + c.name); ownShape(c); c.hp = 0; logCombat(c.name + ' is destroyed for good', 'death'); mistDone(); }
