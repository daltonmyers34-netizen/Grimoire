// ============================================================
// FRIGHTENED, AND RUNNING AWAY. `condMeta.Frightened.by` (or `Turned.by`, or the giver of a Command) is what they're
// scared of. While they can see it: disadvantage, and no step closer (tooScared). Some have to run (mustRun): turned
// undead, the Fear spell, Command: flee. runAway() does it in one press, as far as their legs and a Dash go.
// ============================================================
function scaredOf(c) { var m = hasCond(c, 'Frightened') && (c.condMeta || {}).Frightened; return m && m.by && byId(m.by) || null; }
// Is it in sight? Nobody known: the DM knows, so yes
function seesFear(c) {
  var m = (c.condMeta || {}).Frightened, x = scaredOf(c), p = mapState.tokens[c.id], q = x && mapState.tokens[x.id]; if (!m || !m.by) return true;
  return !!x && x.hp > 0 && !outOfPlay(x) && (!p || !q || !wallIn(p, q) && canSee(c, x));
}
// { from, why } when all their turn is good for is getting away
function mustRun(c) {
  var T = hasCond(c, 'Turned') && ((c.condMeta || {}).Turned || {}), o = fx(c, 'order'), m = hasCond(c, 'Frightened') && (c.condMeta || {}).Frightened;
  if (T) return { from: byId(T.by), why: 'Turned' }; if (o && o.effects.order === 'flee') return { from: byId(o.effects.by), why: 'Told to flee' };
  if ((mistOf(c) || {}).dying) return { from: null, why: 'Nothing but mist' };
  return m && m.run ? { from: byId(m.by), why: 'Frightened' } : null;
}
// '' or why not: from where they stand to there is a step closer to what scares them
function tooScared(c, from, to) {
  var x = scaredOf(c), q = x && mapState.tokens[x.id]; return q && from && seesFear(c) && gapFt(to, q) < gapFt(from, q) ? c.name + ' is too frightened of ' + x.name + ' to go closer.' : '';
}
// Where they'd run to: as far off as they get, behind something if there is anything
function runSpot(c, ft) {
  var R = mustRun(c), at = mapState.tokens[c.id], q = R && R.from && mapState.tokens[R.from.id]; if (!at || ft < 5) return null;
  var foes = combatants.filter(function(x) { return x.type !== c.type && x.hp > 0 && mapState.tokens[x.id]; }), W = walkFrom(mapState, at, ft, whoWalks(c), combatants);
  var worth = function(p) { return q ? gapFt(p, q) + (wallIn(p, q) ? 20 : 0) : Math.min.apply(null, foes.map(function(x) { return gapFt(p, mapState.tokens[x.id]); }).concat(999)); }, now = worth(at);
  return Object.keys(W).map(function(k) { var z = k.split(','), p = { x: +z[0], y: +z[1], ft: W[k] }; p.w = worth(p); return p; }).filter(function(p) { return p.w > now && openSquare(p.x, p.y, c) && !trapAt(p); }).sort(function(a, b) { return b.w - a.w || a.ft - b.ft; })[0] || null;
}
function runFeet(c) { var dash = !mistOf(c) && actionAvailable(c, 'action') && !(c.turnUsed || {}).attacksMade ? 1 : 0; return Math.floor(Math.max(0, combatantSpeedFt(c, heroBaseSpeed(c)) * (dashFactor(c) + dash) - ((c.turnUsed || {}).movedFt || 0)) / 5) * 5; }
// The line in the turn order, with the button
function runStrip(c) {
  if (combatActive && combatants[currentTurn] === c && mistStrip(c)) return mistStrip(c);
  if (combatActive && muddleStrip(c)) return muddleStrip(c);
  var R = combatActive && combatants[currentTurn] === c && mustRun(c); if (!R) return ''; var p = runSpot(c, runFeet(c)), who = R.from ? ' from ' + R.from.name : '';
  if ((c.turnUsed || {}).movedFt > 0 && (!p || p.ft < 10 || !actionAvailable(c, 'action'))) return '<div class="c-left">' + esc(R.why + ', and running' + who + '. Press Next turn') + '</div>';
  return '<div class="fold-row" style="align-items:center;margin:4px 0 8px;"><span class="grow">' + esc(R.why + (p ? ': all it can do is run' + who : ', and it can\'t get any further away' + who)) + '</span>' + (p ? '<button class="btn btn-gold btn-sm" onclick="event.stopPropagation();runAway(' + c.id + ')">Run ' + p.ft + ' ft</button>' : '') + '</div>';
}
function runAway(id) {
  var c = byId(id), at = c && mapState.tokens[id], p = c && runSpot(c, runFeet(c)); if (!p) return; shut('dm-act-modal');
  snapshotBeforeAction(c.name + ' running'); var tu = ensureTurnUsed(c), one = combatantSpeedFt(c, heroBaseSpeed(c)) * dashFactor(c);
  if ((tu.movedFt || 0) + p.ft > one) { tu.actions = (tu.actions || 0) + 1; tu.dashed = (Number(tu.dashed) || 0) + 1; } tu.movedFt = (tu.movedFt || 0) + p.ft;
  mapState.tokens[id] = { x: p.x, y: p.y }; dragAlong(c, at); logCombat(c.name + (mistOf(c) ? ' drifted away' : ' ran for it'), 'info', p.ft + ' ft'); mapNeedsSync = true; renderCombatants(); renderMap();
  mapFinalizeTokenDrop({ id: id, fromX: at.x, fromY: at.y });
}
// Phantasmal Killer and Weird: no save to shake it off, but one at the start of every turn. Fail and it hurts, make it and it's over
function nightmare(m, o) {
  var s = o.link && low(o.link.spell); if (s !== 'phantasmal killer' && s !== 'weird') return;
  m.night = moreDice('4d10', '1d10', s === 'weird' ? 0 : o.link.up || 0); m.nightDC = o.dc || 15; delete m.saveAbility; delete m.saveDC;
}
function nightTerror(c) {
  var m = hasCond(c, 'Frightened') && (c.condMeta || {}).Frightened; if (!m || !m.night || c.hp <= 0) return; var hero = heroOf(c);
  hurtLine.push({ title: c.name + '\'s worst fear', dice: m.night, type: 'psychic', ids: [c.id], ask: !hero && !resistLeft(c.id) && !lostSave(c, 'wis', m.nightDC),
    zone: { ab: 'wis', dc: m.nightDC, half: false, by: m.linkedCaster, meta: { source: m.linkedSpell, magic: true, leave: { kind: 'dawn' }, prompt: 'Your worst fear comes for you. Roll a d20.' } },
    note: 'Wisdom save, DC ' + m.nightDC + '. ' + m.night + ' psychic on a bad save, and it\'s over on a good one.' + (hero ? ' ' + c.name + '\'s phone asks for the save.' : '') });
}
// "Fails by 5 or more: also paralyzed" (a mummy's glare)
function worseStill(c, by, source, total, dc) {
  var a = by && ((statsFor(by) || {}).actions || []).find(function(x) { return x.name === source; }), m = a && /by 5 or more[^.]*?(paralyzed|unconscious|stunned)/i.exec(a.text || ''); if (!m || total > dc - 5 || c.hp <= 0) return;
  var k = cap(low(m[1])); if (sufferCondition(c, k, { duration: 1 })) logCombat(c.name + ' is ' + low(k), 'damage');
}
