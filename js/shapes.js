// ============================================================
// NEW SHAPES — a druid's Wild Shape, Polymorph, and the DM turning anyone into anything.
// A shape sits on top of the creature: its HP goes first, and what's left over hits
// whoever is underneath. A hero's is `pc.shape` (it lasts between fights, their own
// numbers are untouched and every sum asks shapeOf first); a monster's is `c.shape`,
// which keeps what it covers in `was`.
//   { name, kind: 'wild' or 'poly', hp, maxHp, ac, speed, size, str, dex, con…, link }
// ============================================================
function shapeOf(c) { var h = heroOf(c); return (h ? h.shape : c && c.shape) || null; }
function shapeStats(s) { return (s && MONSTER_STATS[s.name]) || {}; }
function aRoll(ability) { var n = ABILITY[low(ability)] || ability; return (/^I/.test(n) ? 'an ' : 'a ') + n; }
function anA(name) { return (/^(?!uni)[aeiou]/i.test(name) ? 'an ' : 'a ') + low(name); }

// ── Which beasts ─────────────────────────────────────────────
// Swarms aren't a beast, and nobody becomes a fish on dry land by accident: the DM can still pick those
function beastList(most) {
  return Object.keys(MONSTER_STATS).filter(function(k) {
    var s = MONSTER_STATS[k]; return s.type === 'beast' && !/swarm/i.test(k) && crToNumber(s.cr) <= most.cr && (most.fly || !/fly/.test(s.speed)) && (most.swim || !/swim/.test(s.speed));
  }).sort(function(a, b) { return crToNumber(MONSTER_STATS[b].cr) - crToNumber(MONSTER_STATS[a].cr) || (a < b ? -1 : 1); });
}
function moonDruid(pc) { return /moon/i.test(subOf(pc, 'Druid')); }
function wildLimit(pc) {
  var lv = heroLv(pc, 'Druid');
  return { cr: moonDruid(pc) ? Math.max(1, Math.floor(lv / 3)) : lv >= 8 ? 1 : lv >= 4 ? 0.5 : 0.25, swim: lv >= 4, fly: lv >= 8 };
}
function beastLine(k) {
  var s = MONSTER_STATS[k], a = (s.actions || []).filter(function(x) { return x.kind === 'attack' && x.dice; })[0];
  var ways = [['climb', 'climbs'], ['swim', 'swims'], ['fly', 'flies'], ['burrow', 'digs']].filter(function(w) { return s.speed.indexOf(w[0]) >= 0; }).map(function(w) { return w[1]; }), ft = Math.max.apply(null, (s.speed.match(/\d+/g) || [0]).map(Number));
  return s.hp + ' HP, AC ' + s.ac + ', ' + ft + ' ft' + (ways.length ? ', ' + ways.join(' and ') : '') + (a ? '. ' + (s.multi > 1 ? s.multi + ' attacks: ' : '') + a.name + ' ' + signed(a.bonus) + ', ' + a.dice : '');
}

// ── Changing ─────────────────────────────────────────────────
var SHAPE_COVERS = ['actions', 'ac', 'speed', 'size', 'multiattack', 'base', 'look', 'creatureType', 'legendary', 'resist', 'immune', 'vuln', 'conditionImmune'];
function takeShape(who, k, kind, link) { // who: a hero, or a creature on the table
  var s = MONSTER_STATS[k], pc = party.indexOf(who) >= 0 ? who : heroOf(who); if (!s) return false;
  var c = pc ? combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }) : who; dropShape(pc || c);
  var o = { name: k, kind: kind, hp: s.hp, maxHp: s.hp, ac: s.ac, size: s.size, speed: Math.max.apply(null, (s.speed.match(/\d+/g) || [30]).map(Number)), link: link || null };
  AB_KEYS.forEach(function(a, i) { if (s.ab && (i < 3 || kind !== 'wild')) o[a] = s.ab[i]; }); // a druid keeps their own mind
  if (pc) { pc.shape = o; if (c) { o.was = { size: c.size || '' }; c.size = s.size; } recomputePcCombat(pc); savePartyStorage(); }
  else { o.was = {}; SHAPE_COVERS.forEach(function(f) { if (c[f] !== undefined) o.was[f] = c[f]; delete c[f]; }); c.shape = o; c.ac = s.ac; c.look = k; c.creatureType = 'beast'; c.base = k; learnStats(c); }
  return true;
}
function dropShape(who) {
  var pc = party.indexOf(who) >= 0 ? who : heroOf(who), s = pc ? pc.shape : who.shape; if (!s) return '';
  if (pc) { var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); delete pc.shape; if (c) { if (s.was && s.was.size) c.size = s.was.size; else delete c.size; } recomputePcCombat(pc); savePartyStorage(); }
  else { delete who.shape; SHAPE_COVERS.forEach(function(f) { if (s.was[f] !== undefined) who[f] = s.was[f]; else delete who[f]; }); }
  return (pc || who).name + ' changed back';
}
// Damage meets the shape first (from applyHpDamage). Gives back what it took
function shapeSoak(c, taken, notes) {
  var s = shapeOf(c); if (!s || !taken) return 0; var n = Math.min(s.hp, taken); s.hp -= n;
  if (s.hp <= 0) { dropShape(c); notes.push(c.name + ' is forced back into their own shape'); }
  return n;
}
function dropLinkedShapes(caster, spell) {
  var on = function(s) { return s && s.link && s.link.caster === caster && s.link.spell === spell; };
  party.filter(function(p) { return on(p.shape); }).concat(combatants.filter(function(c) { return on(c.shape); })).forEach(function(w) { logCombat(dropShape(w), 'info'); });
}
function shapeActions(pc) { return (shapeStats(pc.shape).actions || []).filter(function(a) { return a.kind === 'attack'; }).map(function(a) { var o = JSON.parse(JSON.stringify(a)); delete o.text; return o; }); }

// ── The druid's phone ────────────────────────────────────────
var ELEMENT_SHAPES = ['Air Elemental', 'Earth Elemental', 'Fire Elemental', 'Water Elemental'];
function shapesFor(pc) { return (knows(pc, 'Elemental Wild Shape') ? ELEMENT_SHAPES : []).concat(beastList(wildLimit(pc))); } // an elemental takes both uses
function canBecome(pc, name) { return shapesFor(pc).indexOf(name) >= 0; }
function processChangeBack(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; }), c = pc && combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); if (!pc || !pc.shape) return;
  if (pc.shape.kind !== 'wild') { if (c) rejectPlayer(c, 'That\'s someone\'s spell. It ends when they stop concentrating'); return; }
  if (combatActive && c) { if (!requireTurn(c)) return; if (!actionAvailable(c, 'bonus')) { rejectPlayer(c, 'Already used your bonus action this turn'); return; } }
  snapshotBeforeAction(pc.name + ' changing back'); if (combatActive && c) spendActionFor(c, 'bonus');
  logCombat(dropShape(pc), 'info'); shapeDone();
}
function shapeDone() { renderParty(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); }

// ── The DM picks ─────────────────────────────────────────────
var _shapePick = null;
function pickShape(title, note, list, done) {
  _shapePick = { list: list, done: done };
  popup('shape-modal', 480, 2700, '<h3>' + esc(title) + '</h3><p class="note">' + esc(note) + '</p><label class="st-sr" for="shape-find">Find a creature</label><input id="shape-find" placeholder="Find one" oninput="shapeRows(this.value)"><div id="shape-rows" class="mt-2"></div>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'shape-modal\')">Cancel</button></div>');
  shapeRows('');
}
function shapeRows(q) {
  q = low(q).trim(); document.getElementById('shape-rows').innerHTML = _shapePick.list.filter(function(k) { return low(k).indexOf(q) >= 0; }).slice(0, 60).map(function(k) {
    return '<button class="pick-row" onclick="shapePicked(' + esc(JSON.stringify(k)) + ')"><b>' + esc(k) + '</b><span>' + esc(beastLine(k)) + '</span></button>'; }).join('') || '<div class="note">Nothing called that.</div>';
}
function shapePicked(k) { var p = _shapePick; shut('shape-modal'); if (p) p.done(k); }
// By hand, from anyone's row
function dmChangeShape(id) {
  var c = byId(id); if (!c) return;
  if (shapeOf(c)) { snapshotBeforeAction(c.name + ' changing back'); logCombat(dropShape(c), 'info'); return shapeDone(); }
  pickShape('Turn ' + c.name + ' into what?', 'Its HP takes the damage first. When that runs out, ' + c.name + ' is back.', beastList({ cr: 99, fly: true, swim: true }), function(k) {
    snapshotBeforeAction('turning ' + c.name + ' into ' + anA(k)); takeShape(c, k, heroOf(c) && classLv(heroOf(c), 'Druid') ? 'wild' : 'poly'); logCombat(c.name + ' turned into ' + anA(k), 'info'); shapeDone();
  });
}
// Polymorph landed: the table says what, the DM picks it
function askPolymorph(c, link) {
  var h = heroOf(c), most = h ? parseInt(h.level, 10) || 1 : Math.max(crToNumber(c.cr || (statsFor(c) || {}).cr || '1'), 0);
  pickShape('What does ' + c.name + ' become?', 'Any beast up to CR ' + (most < 1 ? { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }[most] || most : most) + '. It lasts as long as the caster concentrates.', beastList({ cr: most, fly: true, swim: true }), function(k) {
    if (link && !combatants.some(function(x) { return x.name === link.caster && x.concentrating === link.spell; })) { showToast('The spell already ended', 'info'); return; }
    takeShape(c, k, 'poly', link); logCombat(c.name + ' turned into ' + anA(k), 'info'); shapeDone();
  });
}
