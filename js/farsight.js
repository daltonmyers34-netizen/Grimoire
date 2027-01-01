// Spells that look into the dark part of the map or change it (Clairvoyance, Arcane Eye, Passwall, Arcane Lock),
// ones that feel for something (Find Traps, Detect Magic), and ones that take somebody out of reach for a while
// (Banishment, Maze, Blink, Levitate). Adds to the lists in spellwork.js and magic.js. New keys in SPELL_WORK:
//   spot   with `go` (feet): the player taps a square, and it means 'eye', 'fly', 'wall' or 'door'
//   feel   what the caster learns: 'traps', 'magic' or 'evil'
//   lasts  the ones it catches don't get another save every turn.  brief: over at the end of their next turn
Object.assign(SPELL_WORK, {
  'clairvoyance': { go: 5280, spot: 'eye' }, 'arcane eye': { go: 5280, spot: 'fly' }, 'passwall': { go: 30, spot: 'wall' }, 'arcane lock': { go: 10, spot: 'door' },
  'find traps': { feel: 'traps' }, 'detect magic': { feel: 'magic' }, 'detect evil and good': { feel: 'evil' }, 'detect poison and disease': { feel: 'poison' },
  'time stop': { own: true }, 'blink': { own: true }, 'feather fall': { friends: 60 }, 'divine word': { many: 12 }, 'water walk': { many: 10 }, 'water breathing': { many: 10 },
  'calm emotions': { choose: [{ id: 'calm', name: 'Take fear and charm away', text: 'For your side, within 20 ft of a spot', as: { kind: 'buff', spare: 'foes' } }, { id: 'foes', name: 'Stop them wanting to fight', text: 'Charisma save. It ends when someone hurts them', as: { kind: 'save' } }] },
  'levitate': { choose: [{ id: 'up', name: 'Lift a friend', text: '20 ft up, out of reach of swords', as: { kind: 'buff', foe: false } }, { id: 'foe', name: 'Lift an enemy', text: 'Constitution save, or it hangs in the air', as: { kind: 'save', saveAbility: 'con', foe: true } }] },
  'stinking cloud': { brief: true }, 'sunbeam': Object.assign({ brief: true }, SPELL_WORK.sunbeam)
});
'banishment,animal friendship,charm person,suggestion,mass suggestion,hypnotic pattern,resilient sphere,dominate beast,dominate person,dominate monster,geas'.split(',').forEach(function(n) { SPELL_WORK[n] = Object.assign({ lasts: true }, SPELL_WORK[n]); });

Object.assign(CONDITION_EFFECTS, {
  'Away':     { cantAct: true, speedZero: true }, // on another plane: nobody can reach them (outOfPlay in walls.js)
  'Lifted':   { speedZero: true },                // 20 ft up, see tidyAway
  'Weakened': {},                                 // Ray of Enfeeblement: half damage with Strength
  'Calmed':   {},                                 // until someone hurts them
  'Mist':     { cantAct: true, attackersDis: false }
});

// ── What it leaves on people ─────────────────────────────────
var PLAIN_GIFTS = { // nothing for the app to work out, but everyone should see that it's there
  'spider climb': [600, 'able to walk on walls'], 'jump': [10, 'able to jump three times as far'], 'water walk': [600, 'able to walk on water'], 'water breathing': [A_LONG_TIME, 'able to breathe underwater'],
  'tongues': [600, 'able to speak every language'], 'nondetection': [A_LONG_TIME, 'hidden from magic eyes']
};
Object.keys(PLAIN_GIFTS).forEach(function(n) { SPELL_GIVES[n] = function(t, o) { giveEffect(t, o.spell && o.spell.name || cap(n), PLAIN_GIFTS[n][0], {}, o.link); return PLAIN_GIFTS[n][1]; }; });
Object.assign(SPELL_GIVES, {
  'mind blank': function(t) { giveEffect(t, 'Mind Blank', A_LONG_TIME, { conditionImmune: ['Charmed'], immune: ['psychic'] }); return 'closed to every other mind'; },
  'gaseous form': function(t, o) { sufferCondition(t, 'Mist', { link: o.link, keep: true }); giveEffect(t, 'Gaseous Form', 600, { resist: ['bludgeoning', 'piercing', 'slashing'], saveEdge: 'str,dex,con', drift: 10 }, o.link); return 'a cloud of mist'; },
  'glibness': function(t) { giveEffect(t, 'Glibness', 600, { glib: 1 }); return 'able to talk anyone into anything'; },
  'levitate': function(t, o) { if (o.choice === 'foe') return; sufferCondition(t, 'Lifted', { link: o.link }); return 'hanging 20 ft in the air'; },
  'calm emotions': function(t, o) { if (o.choice === 'foes') return; var had = ['Charmed', 'Frightened'].filter(function(k) { return hasCond(t, k); }); had.forEach(function(k) { dropCond(t, k); }); return had.length ? 'no longer ' + had.map(low).join(' or ') : 'calm'; },
  'time stop': function(t, o) { giveEffect(o.caster, 'Time Stop', 10, { turns: Math.max(1, Math.min(5, o.amount || 3)) }); return 'alone in time. More turns are coming'; },
  'blink': function(t, o) { giveEffect(o.caster, 'Blink', 10, { blink: true }); return 'flickering'; },
  'feather fall': function(t) { giveEffect(t, 'Feather Fall', 10, { soft: true }); return 'light as a feather'; },
  'maze': function(t, o) { if (!sufferCondition(t, 'Away', { ability: 'int', dc: 20, link: o.link })) return { no: t.name + ' can\'t be sent away' }; return 'lost in a maze. Intelligence, DC 20, to get out'; }
});
Object.assign(SPELL_FAILS, {
  'levitate': function(t, o) { sufferCondition(t, 'Lifted', { link: o.link }); return 'hanging 20 ft in the air'; },
  'calm emotions': function(t, o) { sufferCondition(t, 'Calmed', { link: o.link }); return 'calm'; },
  'ray of enfeeblement': function(t, o) { sufferCondition(t, 'Weakened', { ability: 'con', dc: o.dc, link: o.link }); return 'weak. Strength hits do half'; },
  'hideous laughter': fallLaughing, 'tasha\'s hideous laughter': fallLaughing,
  'divine word': function(t) {
    var hp = t.hp; if (hp <= 20) { dieNow(t); return 'dead'; }
    var got = hp <= 30 ? ['Deafened', 'Blinded', 'Stunned'] : hp <= 40 ? ['Deafened', 'Blinded'] : hp <= 50 ? ['Deafened'] : []; got.forEach(function(k) { sufferCondition(t, k, { duration: k === 'Stunned' ? 600 : 100 }); });
    return got.length ? got.map(low).join(', ') : 'too strong for it';
  }
});
function fallLaughing(t) { sufferCondition(t, 'Prone'); return 'laughing on the ground'; }

// ── Away and back ────────────────────────────────────────────
// Before every redraw: whoever is back stands where they stood, or next to it. Whoever floats is out of arm's reach
function tidyAway() {
  combatants.forEach(function(c) {
    var at = mapState.tokens[c.id], up = hasCond(c, 'Lifted');
    if (at) { if (up) at.up = 20; else delete at.up; }
    if (hasCond(c, 'Away')) { if (!c.gone) { c.gone = true; if (gripOn(c)) letGo(c); heldBy(c).forEach(function(t) { letGo(t); }); } return; }
    if (!c.gone) return; delete c.gone; logCombat(c.name + ' is back', 'info');
    if (at && !openSquare(at.x, at.y, c)) { var q = freeNear(at, c); if (q) mapState.tokens[c.id] = q; }
  });
}
// The end of a turn with Blink running: 11 or more and they're gone until their next one
function askBlink(c) { if (fx(c, 'blink') && c.hp > 0) promptSave(c, 'luck', 11, { kind: 'blink', source: 'Blink', prompt: 'On 11 or more you\'re gone until your next turn. Roll a d20.' }); }
function blinkAway(c, gone) { if (!gone) return logCombat(c.name + ' stays where they are', 'info'); sufferCondition(c, 'Away', { keep: true }); c.condMeta.Away = { back: true }; logCombat(c.name + ' blinked out of sight', 'info'); }
function blinkBack(c) { var m = c.condMeta && c.condMeta.Away; if (m && m.back) dropCond(c, 'Away'); }
// Time Stop: the same creature goes again
function goesAgain(c) {
  var b = c && c.hp > 0 && fx(c, 'turns'); if (!b) return false; var n = --b.effects.turns; logCombat(c.name + ' takes another turn while time stands still' + (n ? '' : '. It\'s the last one'), 'info');
  if (n <= 0) endEffect(c, b); return true;
}

// ── A spot on the map ────────────────────────────────────────
function cantSpot(c, spell, p) {
  var at = mapState.tokens[c.id]; if (!at || !p) return ''; p.x = parseInt(p.x, 10); p.y = parseInt(p.y, 10); var k = p.x + ',' + p.y, solid = (mapState.walls || []).indexOf(k) >= 0;
  if (!(p.x >= 0 && p.y >= 0 && p.x < mapState.cols && p.y < mapState.rows)) return 'That\'s off the map';
  if (dmDistFt(at, p) > spell.go) return 'That\'s further than ' + spell.go + ' ft';
  if (spell.spot === 'wall') return solid ? '' : 'There\'s no wall there';
  if (spell.spot === 'door') { var d = lockable(p); return d && !d.secret ? '' : 'There\'s nothing to lock there'; }
  if (solid) return 'That\'s solid rock';
  return spell.spot === 'fly' && walkFrom(mapState, at, 1e9)[k] === undefined ? 'The eye can\'t get there from here' : '';
}
function lockable(p) { return (mapState.props || []).find(function(o) { return o.x === p.x && o.y === p.y && /^(door|chest)$/.test(thingKind(o)) && !o.opened; }); }
function useSpot(c, spell, p) {
  var at = mapState.tokens[c.id];
  if (!p) { // the DM cast it for them
    showToast(spell.spot === 'wall' ? 'Erase the wall on the map where it opens' : spell.spot === 'door' ? 'Click the door on the map to lock it' : 'Use Reveal on the map to show what they see', 'info', 6000); return [];
  }
  if (spell.spot === 'door') { var d = lockable(p); if (thingKind(d) === 'door') d.shut = true; d.locked = (d.locked || 10) + 10; d.ours = true; mapMoved(); return ['Locked. Only your side can open it']; }
  if (spell.spot === 'wall') {
    var dx = p.x - at.x, dy = p.y - at.y, sx = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0, sy = sx ? 0 : Math.sign(dy), n = 0, q = { x: p.x, y: p.y };
    while (n < 4 && mapState.walls.indexOf(q.x + ',' + q.y) >= 0) { mapState.walls.splice(mapState.walls.indexOf(q.x + ',' + q.y), 1); q.x += sx; q.y += sy; n++; }
    mapMoved(); return [mapState.walls.indexOf(q.x + ',' + q.y) >= 0 ? 'The wall is thicker than 20 ft here' : 'A passage opens for an hour'];
  }
  var way = spell.spot === 'fly' ? [at].concat(walkSteps(mapState, at, p) || []) : [p], met = lookFrom(way, spell.spot === 'fly' ? 30 : 60); mapMoved();
  return [met.length ? 'You see ' + sayWho(met, true) : 'You see nobody there'];
}
function mapMoved() { carveFogAroundParty(); renderMap(); syncMapState(); }
// Lifts the fog off everything that can be seen from these squares. Returns who was hiding there
function lookFrom(way, ft) {
  var seen = {}, before = combatants.filter(function(c) { return c.type !== 'ally' && c.hp > 0 && !c.hidden && fogHides(mapState, c.id); });
  way.forEach(function(p) { Object.assign(seen, seenFrom(mapState, p, ft)); }); mapState.fog = (mapState.fog || []).filter(function(k) { return !seen[k]; });
  return combatants.filter(function(c) { var p = mapState.tokens[c.id]; return c.type !== 'ally' && c.hp > 0 && !c.hidden && (before.indexOf(c) >= 0 ? !fogHides(mapState, c.id) : p && seen[p.x + ',' + p.y]); });
}

// ── Feeling for something ────────────────────────────────────
function wayTo(a, b) { var x = b.x - a.x, y = b.y - a.y, ns = Math.abs(y) * 2 >= Math.abs(x) ? y < 0 ? 'north' : 'south' : '', ew = Math.abs(x) * 2 >= Math.abs(y) ? x < 0 ? 'west' : 'east' : ''; return x || y ? ns + ew : ''; }
function feelFor(c, what) {
  var at = mapState.tokens[c.id], near = function(ft) { return (mapState.props || []).filter(function(p) { return at && dmDistFt(at, p) <= ft && !wallIn(at, p); }); }, magic = function(n) { return cvItemTier({ name: n }) > 1 || /\+[1-3]\b/.test(n) || ITEM_LIBRARY.some(function(i) { return low(i.name) === low(n); }); };
  if (what === 'traps') { var t = near(120).filter(function(p) { return thingKind(p) === 'trap' && !p.done; }); return [!t.length ? 'There\'s no trap in sight' : t.length === 1 ? 'There\'s a trap in sight: ' + low(TRAPS[t[0].kind].name) : 'There are ' + t.length + ' traps in sight: ' + sayNames(t.map(function(p) { return low(TRAPS[p.kind].name); }))]; }
  if (what === 'poison') {
    var got = near(30).filter(function(p) { return thingKind(p) === 'trap' && !p.done && /poison/i.test(JSON.stringify(TRAPS[p.kind])); }).map(function(p) { return 'Poison, ' + dmDistFt(at, p) + ' ft ' + wayTo(at, p); });
    combatants.forEach(function(x) {
      var p = mapState.tokens[x.id]; if (x === c || x.hp <= 0 || !at || !p || dmDistFt(at, p) > 30) return; var ill = (x.conditions || []).filter(function(k) { return /^(Poisoned|Diseased|Rotting)$/.test(k); })[0];
      if (ill) got.push(x.name + ' is ' + (ill === 'Poisoned' ? 'poisoned' : 'sick')); else if (x.type !== 'ally' && /poison|disease/i.test(JSON.stringify(statsFor(x).actions || []))) got.push('Something poisonous, ' + dmDistFt(at, p) + ' ft ' + wayTo(at, p));
    });
    return got.length ? got : ['No poison or disease within 30 ft'];
  }
  if (what === 'evil' || what === 'divine') {
    var ft = what === 'evil' ? 30 : 60, kinds = what === 'evil' ? EVIL.split(' ') : ['celestial', 'fiend', 'undead'];
    var them = combatants.filter(function(x) { var p = mapState.tokens[x.id]; return x !== c && x.hp > 0 && at && p && dmDistFt(at, p) <= ft && kinds.indexOf(kindOf(x)) >= 0; });
    return them.length ? them.map(function(x) { var p = mapState.tokens[x.id], k = kindOf(x); return cap(k === 'undead' ? 'something undead' : k === 'fey' ? 'something fey' : anA(k)) + ', ' + dmDistFt(at, p) + ' ft ' + wayTo(at, p); }) : ['Nothing of the kind within ' + ft + ' ft'];
  }
  var out = near(30).filter(function(p) { return thingKind(p) === 'chest' && !p.opened && (p.loot || []).some(magic); }).map(function(p) { return 'Something magic in the chest ' + dmDistFt(at, p) + ' ft ' + wayTo(at, p); });
  near(30).forEach(function(p) { if (p.ours) out.push('A magic lock on the ' + thingKind(p)); });
  battlefieldLoot.forEach(function(e) { (e.items || []).forEach(function(n, k) { if (!(e.given || {})[k] && magic((e.veil || {})[k] || n)) out.push('The ' + (/^strange /i.test(n) ? low(n) : n) + ' on the ground is magic'); }); });
  return out.length ? out : ['No magic within 30 ft'];
}
