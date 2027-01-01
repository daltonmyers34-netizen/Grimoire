// ============================================================
// CONFUSED: Confusion, a pixie's dust, a spectator's ray, an umber hulk's eyes. A die at the start of every turn
// says what they do: `condMeta.Confused.now` is 'still', 'wander', 'lash' or 'free' until the turn ends (muddled()
// in walls.js, for the phone too). `how`: '' the spell (d10), 'gaze' (d8), 'ray' (no die, always lashes out).
// ============================================================
function confusedHow(c) { return ((c.condMeta || {}).Confused || {}).how || ''; }
function confusedTurn(c) {
  if (!hasCond(c, 'Confused') || c.hp <= 0) return; c.condMeta = c.condMeta || {}; c.condMeta.Confused = c.condMeta.Confused || {}; delete c.condMeta.Confused.now;
  if (confusedHow(c) === 'ray') return muddleDo(c, 7); askMuddle(c.id);
}
function askMuddle(id) {
  var c = byId(id), gaze = c && confusedHow(c) === 'gaze', die = gaze ? 8 : 10; if (!c) return;
  askText(c.name + ' is confused', { number: true, value: heroOf(c) ? '' : rollDiceExpr('1d' + die).total, ok: 'That\'s it',
    note: (heroOf(c) ? c.name + ' rolls a d' + die + '. Type what it shows, or leave it empty and the app rolls. ' : 'Roll a d' + die + ', or keep this one. ') + (gaze ? '1 to 4: stands there. 5 or 6: staggers off. 7 or 8: hits whoever is nearest.' : '1: staggers off. 2 to 6: stands there. 7 or 8: hits whoever is nearest. 9 or 10: a clear moment.') },
    function(v) { var n = parseInt(v, 10); c = byId(id); if (c && hasCond(c, 'Confused')) { snapshotBeforeAction(c.name + '\'s confusion'); muddleDo(c, n > 0 ? Math.min(n, die) : rollDiceExpr('1d' + die).total); } });
}
function muddleDo(c, n) {
  var M = c.condMeta.Confused, gaze = confusedHow(c) === 'gaze', now = gaze ? (n < 5 ? 'still' : n < 7 ? 'wander' : 'lash') : n < 2 ? 'wander' : n < 7 ? 'still' : n < 9 ? 'lash' : 'free', says = '';
  if (now === 'wander') says = c.name + ' staggers off' + stagger(c) + ' and does nothing else';
  else if (now === 'lash') { var l = combatants.filter(function(t) { return t !== c && t.hp > 0 && !t.hidden && !outOfPlay(t) && within(c, t, 5); }), t = l[Math.floor(Math.random() * l.length)]; if (t) { M.at = t.id; says = c.name + ' turns on ' + t.name; } else { now = 'still'; says = c.name + ' looks for someone to hit, and finds nobody'; } }
  else says = now === 'free' ? c.name + ' has a clear moment' : c.name + ' stands there, confused';
  M.now = now; M.says = says; logCombat(says, 'info', confusedHow(c) === 'ray' ? '' : n + ' on the d' + (gaze ? 8 : 10)); showToast(says, 'info', 6000);
  if (heroOf(c)) rejectPlayer(c, { still: 'You stand there and can\'t think straight. This turn is gone.', wander: 'Your legs walk you off. This turn is gone.', lash: 'Everyone looks like an enemy. Your action is a melee attack on ' + ((byId(M.at) || {}).name || 'whoever is nearest') + '.', free: 'Your head is clear for a moment. Do what you like.' }[now], 'You\'re confused');
  renderCombatants(); renderMap(); syncMapState(); if (window.cloudSaveNow) window.cloudSaveNow();
}
// Their whole speed in one direction, until something is in the way
function stagger(c) {
  var tok = mapState.tokens || {}, at = tok[c.id], ways = [['north', 0, -1], ['north-east', 1, -1], ['east', 1, 0], ['south-east', 1, 1], ['south', 0, 1], ['south-west', -1, 1], ['west', -1, 0], ['north-west', -1, -1]], w = ways[Math.floor(Math.random() * 8)], from = at && { x: at.x, y: at.y };
  if (!at) return ''; var hero = heroOf(c), M = c.condMeta.Confused, was = M.now; M.now = 'free'; var left = Math.floor(combatantSpeedFt(c, hero ? heroBaseSpeed(c) : parseInt(c.speed, 10) || 30) / 5); M.now = was;
  for (; left > 0; left--) { var q = { x: at.x + w[1], y: at.y + w[2] }; if (!openSquare(q.x, q.y, c) || wallIn(at, q) || gorgeAt(mapState, q.x) && !gorgeOnBridge(mapState, q.x, q.y)) break; at = q; }
  if (at.x === from.x && at.y === from.y) return ' into the nearest wall'; tok[c.id] = { x: at.x, y: at.y }; checkOpportunityAttacks(c, from, at); return ' to the ' + w[0];
}
function muddleStrip(c) {
  if (!hasCond(c, 'Confused')) return ''; var M = (c.condMeta || {}).Confused || {}; if (combatants[currentTurn] !== c || M.now === 'free') return '';
  return '<div class="c-left">' + (M.now ? esc(M.says || '') : '<button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();askMuddle(' + c.id + ')">Roll for the confusion</button>') + '</div>';
}
