// ============================================================
// SPELLS THAT STAY: a Moonbeam, a Web, a Wall of Fire. They sit on the map as `aoe` marks with `hold`, and whoever
// starts or ends a turn in one, or walks or is thrown into one, gets asked right then. Walls are lines of squares
// (`squares`, wallSquares in walls.js); the ones with `solid` are walls like any other while they last.
// Comes after magic.js and adds to its lists.
// ============================================================
// at      when it bites: 'start' or 'end' of a turn, or 'walk' (every 5 ft in it)
// sure    no save against it later on
// rounds  how long it lasts without concentration
// mine    it goes where the caster goes
// calm    casting it hurts nobody yet
// ft/hot  how far around it, or on the hot side of the wall, it reaches as well
var STAYS = {
  'moonbeam': { at: 'start' }, 'spirit guardians': { at: 'start', mine: true, spare: true }, 'cloudkill': { at: 'start' }, 'web': { at: 'start' }, 'sleet storm': { at: 'start' }, 'black tentacles': { at: 'start', held: true },
  'stinking cloud': { at: 'start' }, 'gust of wind': { at: 'start' }, 'blade barrier': { at: 'start' }, 'insect plague': { at: 'end' }, 'incendiary cloud': { at: 'end' }, 'flaming sphere': { at: 'end' },
  'grease': { at: 'end', rounds: 10 }, 'wall of thorns': { at: 'end' }, 'wall of fire': { at: 'end', sure: true }, 'spike growth': { at: 'walk', sure: true, calm: true }
};
[['wall of fire', { shape: 'wall', hot: 10 }], ['wall of thorns', { shape: 'wall' }], ['blade barrier', { shape: 'wall' }], ['wind wall', { shape: 'wall' }], ['prismatic wall', { shape: 'wall' }],
  ['wall of ice', { shape: 'wall', ft: 100, solid: 'ice' }], ['wall of stone', { shape: 'wall', ft: 100, solid: 'stone' }], ['forcecage', { shape: 'ring', ft: 10, solid: 'force', rounds: 600 }],
  ['wall of force', { shape: 'wall', ft: 100, solid: 'force', choose: [{ id: 'wall', name: 'A straight wall', text: 'Up to 100 ft long' }, { id: 'dome', name: 'A dome', text: '10 ft around a spot, with everyone in it shut in', as: { aoeShape: 'ring', aoeFt: 10 } }] }],
  ['daylight', { place: true, rounds: 600 }], ['darkness', { place: true }], ['fog cloud', { place: true }], ['silence', { place: true }], ['spike growth', { calm: true }]
].forEach(function(x) { SPELL_WORK[x[0]] = Object.assign({}, SPELL_WORK[x[0]], x[1]); });
Object.assign(SPELL_GIVES, {
  'light': function(t) { giveEffect(t, 'Light', 600, { sight: 20, glow: 'white' }); return 'carrying a light'; },
  'continual flame': function(t) { giveEffect(t, 'Continual Flame', A_LONG_TIME, { sight: 20, glow: 'fire' }); return 'carrying a flame that never goes out'; },
  'dancing lights': function(t, o) { giveEffect(o.caster, 'Dancing Lights', 10, { sight: 20, glow: 'white' }, o.link); return 'lit by floating lights'; }
});
SPELL_WORK['dancing lights'] = { own: true };

function moreDice(dice, up, n) { // 5d8 with two levels of 1d8 is 7d8
  var a = String(dice || '').match(/^(\d+)d(\d+)$/), b = String(up || '').match(/^(\d+)d(\d+)$/); return a && b && n > 0 && a[2] === b[2] ? (+a[1] + b[1] * n) + 'd' + a[2] : dice || '';
}
// Right after it lands: remember what it does, and who has already felt it. o: { name, dc, ab, dice, type, half, cond, push }
function settleZone(p, c, o, hit) {
  var S = STAYS[low(o.name)], W = workOf(o.name), n = W.rounds || S && S.rounds; if (!p) return;
  if (n) { delete p.brief; p.hold = c.name + '|' + o.name; p.spell = o.name; p.left = n; }
  if (S) { p.z = { by: c.id, dc: o.dc, ab: low(o.ab || 'dex'), dice: o.dice || '', type: low(o.type || ''), half: !!o.half, cond: o.cond || '', push: o.push || 0, had: {}, now: {} }; (hit || []).forEach(function(t) { p.z.now[t.id] = turnMark(); if (S.at === 'start') p.z.had[t.id] = 1; }); }
  if (p.solid) stepAside(p, c);
  if (low(o.name) === 'daylight') (mapState.props || []).filter(function(q) { return q.kind === 'aoe' && low(q.spell || '') === 'darkness' && Math.hypot(q.x - p.x, q.y - p.y) < p.r + q.r; }).forEach(function(q) {
    var who = String(q.hold).split('|')[0], d = combatants.find(function(x) { return x.name === who; }); if (d) d.concentrating = ''; dropLinkedConditions(who, q.spell); clearBlasts(q.hold); logCombat('The Daylight burned away the Darkness', 'info');
  });
}
function turnMark() { return round + '.' + currentTurn; }
// Nobody can stand inside a stone wall: they end up beside it, friends of the caster on their side of it
function stepAside(p, c) {
  var home = mapState.tokens[c.id];
  combatants.forEach(function(t) {
    var at = mapState.tokens[t.id]; if (!at || p.squares.indexOf(at.x + ',' + at.y) < 0) return;
    if (t.hp <= 0 && t.type !== 'ally') return; var best = null;
    for (var dx = -3; dx <= 3; dx++) for (var dy = -3; dy <= 3; dy++) {
      var q = { x: at.x + dx, y: at.y + dy }; if (!openSquare(q.x, q.y, t) || gorgeAt(mapState, q.x) && !gorgeOnBridge(mapState, q.x, q.y)) continue;
      var near = home ? !wallIn(home, q) : true, d = Math.hypot(dx, dy) + ((t.type === c.type) === near ? 0 : 1.5); if (!best || d < best.d) best = { x: q.x, y: q.y, d: d };
    }
    if (best) mapState.tokens[t.id] = { x: best.x, y: best.y };
  });
}

// ── Who is in it ─────────────────────────────────────────────
function inZone(p, c, at) {
  if (!at || outOfPlay(c)) return false;
  if (p.squares) return p.squares.indexOf(at.x + ',' + at.y) >= 0;
  if (p.shape) return aoeTargetsFor({ aoeFt: p.r * 5, aoeShape: p.shape }, { x: p.x, y: p.y }, { x: p.tx, y: p.ty }, [c]).length > 0;
  return dmDistFt(p, at) <= p.r * 5 && !wallIn(p, at);
}
function zonesHere() { return (mapState.props || []).filter(function(p) { return p.kind === 'aoe' && p.z && STAYS[low(p.spell || '')]; }); }
function bites(p, c) { // would it touch them at all?
  var S = STAYS[low(p.spell)], by = byId(p.z.by); if (c.isDead || c.hp <= 0 && (c.type !== 'ally' || !heroOf(c))) return false;
  return !(S.spare && by && by.type === c.type) && !(c === by && p.shape === 'line');
}
// Called at both ends of everybody's turn
function zoneTurn(c, when) {
  if (!combatActive) return; var at = mapState.tokens[c.id];
  zonesHere().forEach(function(p) {
    var S = STAYS[low(p.spell)], had = p.z.had[c.id]; if (S.at === when) delete p.z.had[c.id];
    if (S.at !== when || had || p.z.now[c.id] === turnMark() || !bites(p, c)) return;
    if (inZone(p, c, at)) zoneBite(p, c, when === 'start' ? 'starts the turn in' : 'ends the turn in'); else if (when === 'end' && hotSide(p, at)) zoneBite(p, c, 'ends the turn too close to');
  });
}
// They walked, or were thrown. `way`: every square they went through. Somebody walking ahead of their own turn (a pack
// does) pays for it now, and not once more when that turn comes round
function zoneWalk(c, from, way) {
  if (!combatActive || !from) return; var ahead = !!c.early && c.early.r === round && combatants[currentTurn] !== c;
  zonesHere().forEach(function(p) {
    var S = STAYS[low(p.spell)], n = way.filter(function(q) { return inZone(p, c, q); }).length;
    if (ahead && S.at === 'start' && !p.z.had[c.id] && bites(p, c) && inZone(p, c, from) && !inZone(p, c, way[way.length - 1])) { zoneBite(p, c, 'starts the turn in'); return; }
    if (!n || !bites(p, c)) return;
    if (S.at === 'walk') return zoneBite(p, c, 'walks through', n);
    if (inZone(p, c, from) || p.z.now[c.id] === turnMark()) return; zoneBite(p, c, 'steps into'); if (ahead) p.z.had[c.id] = 1;
  });
}
function zoneBite(p, c, how, times) {
  var S = STAYS[low(p.spell)], z = p.z, by = byId(z.by), owner = String(p.hold || '').split('|')[0], hero = heroOf(c), dice = times > 1 ? moreDice(z.dice, z.dice, times - 1) : z.dice, link = by && low(by.concentrating || '') === low(p.spell) ? { caster: owner, spell: p.spell } : null, the = 'the ' + p.spell;
  z.now[c.id] = turnMark(); if (z.cond && !z.dice && hasCond(c, z.cond)) return;
  if (z.cond && !z.dice && (c.conditionImmune || []).indexOf(z.cond) >= 0) return;
  if (/^(grease|spike growth)$/i.test(p.spell) && fliesNow(c)) return;
  var meta = { source: p.spell, condition: z.cond, magic: true, link: link, push: z.push && by ? { by: by.id, ft: z.push } : null, prompt: (hero ? 'You\'re in ' : c.name + ' is in ') + the + '. Roll a d20.' };
  if (!dice) return promptSave(c, z.ab, z.dc, meta);
  var sure = S.sure || S.held && hasCond(c, z.cond), rest = dice + (z.type ? ' ' + z.type : '');
  if (sure) hurtLine.push({ title: c.name + ' ' + how + ' ' + the, note: rest + '. ' + (S.sure ? 'No save.' : 'It already holds them, so no save.'), dice: dice, type: z.type, ids: [c.id], say: 'was hurt by ' + the });
  else hurtLine.push({ title: c.name + ' ' + how + ' ' + the, dice: dice, type: z.type, ids: [c.id], zone: { ab: z.ab, dc: z.dc, half: z.half, by: owner, meta: meta }, ask: !hero && !resistLeft(c.id) && !lostSave(c, z.ab, z.dc),
    note: ABILITY[z.ab] + ' save, DC ' + z.dc + '. ' + rest + (z.half ? ', half on a good save.' : ' on a bad save.') + (hero ? ' ' + c.name + '\'s phone asks for the save.' : '') });
  nextHurt();
}
function fxName(c, name) { return (c.buffs || []).some(function(b) { return b.name === name; }); }
// The window's button, for the ones with a save (hurtNow in afflict.js)
function zoneNow(h, amount, roll) {
  var c = byId(h.ids[0]); if (!c) return; h.zone.meta.half = { amount: amount, type: h.type, onSave: h.zone.half ? 'half' : 'none', caster: h.zone.by, after: true };
  if (!h.ask) return promptSave(c, h.zone.ab, h.zone.dc, h.zone.meta);
  resolveSaveOutcome(c, h.zone.ab, h.zone.dc, roll || rollD20WithAdvState(saveAdvFor(c, true, h.zone.ab, { condition: h.zone.meta.condition, type: h.type })), h.zone.meta);
}

// ── Keeping them tidy ────────────────────────────────────────
// Before every redraw of the map: what surrounds somebody goes where they go
function carryZones() {
  (mapState.props || []).forEach(function(p) { if (p.kind !== 'aoe' || !p.z || !STAYS[low(p.spell || '')] || !STAYS[low(p.spell)].mine) return; var at = mapState.tokens[p.z.by]; if (at && (at.x !== p.x || at.y !== p.y)) { p.x = at.x; p.y = at.y; } });
}
// The caster's turn begins: the ones without concentration run down
function tickZones(c) {
  (mapState.props || []).slice().forEach(function(p) { if (p.kind !== 'aoe' || !p.left || String(p.hold).split('|')[0] !== c.name) return; if (--p.left <= 0) { clearBlasts(p.hold); logCombat('The ' + p.spell + ' is gone', 'info'); renderMap(); syncMapState(); } });
}
function endShortZones() { mapState.props = (mapState.props || []).filter(function(p) { return !(p.kind === 'aoe' && (p.brief || p.left && p.left <= 100)); }); }
// The Erase tool: one square out of a wall that stands in the way, or the whole of anything else
function eraseZone(p, pt) {
  if (p.solid && p.squares) { p.squares = p.squares.filter(function(k) { return k !== pt.x + ',' + pt.y; }); if (p.squares.length) return; }
  mapState.props = mapState.props.filter(function(q) { return q !== p; });
}
