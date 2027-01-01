// Spells that do more than numbers: step through the air, call something to your side, or change the rules for
// a while. Comes after spellwork.js and adds to its lists. New keys in SPELL_WORK:
//   go       the caster appears on a square up to this many feet away ('see': not through walls)
//   summon   it brings creatures; `choose` says which
//   choose   what the caster picks first: [{ id, name, text, by, as }]. `by` = text per slot level, `as` changes the spell
//   friends  everyone on their side within so many feet, nobody to pick
//   prop     works on a thing on the map (Knock)
function kindOf(c) { return low(c.creatureType || (statsFor(c) || {}).type || ''); }
// Spells that only work on one kind of creature, and ones that do nothing to some
var ONLY_ON = { 'hold person': 'humanoid', 'charm person': 'humanoid', 'dominate person': 'humanoid', 'crown of madness': 'humanoid', 'animal friendship': 'beast', 'dominate beast': 'beast' };
var NOT_ON = { 'hold monster': 'undead', 'command': 'undead' }, NO_FLESH = ['cure wounds', 'healing word', 'mass healing word', 'mass cure wounds', 'prayer of healing', 'heal', 'mass heal', 'power word heal', 'spare the dying', 'blight', 'harm'];
// In words why this spell is wasted on them, or ''. A hero is a person unless they've turned into something
function wontWork(name, t) {
  if (/^(polymorph|true polymorph|flesh to stone|reduce|enlarge\/reduce)$/i.test(name) && natural(t, 'Immutable Form')) return t.name + ' can\'t be turned into anything else.';
  if (/^telekinesis$/i.test(name) && t && sizeRank(t) > 4) return t.name + ' is too big to lift.';
  var n = low(name), want = ONLY_ON[n], sh = t && shapeOf(t), is = t && (sh ? (MONSTER_STATS[sh.name] || {}).type || 'beast' : heroOf(t) ? 'humanoid' : kindOf(t)); if (!is) return ''; is = is.split(/[ (]/)[0];
  if (want) return is === want ? '' : name + ' only works on ' + want + 's, and ' + t.name + ' is ' + (is === 'undead' ? 'undead' : anA(is)) + '.';
  var not = NOT_ON[n] || (NO_FLESH.indexOf(n) >= 0 ? 'undead construct' : ''); return not.split(' ').indexOf(is) >= 0 ? name + ' does nothing to ' + (is === 'undead' ? 'the undead' : 'constructs') + ', and ' + t.name + ' is ' + (is === 'undead' ? 'undead' : 'one') + '.' : '';
}
// The first buff on somebody that does `key`. fx(c, key).effects[key] is how much
function fx(c, key) { return (c && c.buffs || []).find(function(b) { return b.effects && b.effects[key]; }) || null; }

// ── Who can be called ────────────────────────────────────────
var CALLS = {
  'conjure animals': { times: { 3: 1, 5: 2, 7: 3, 9: 4 }, who: { 'Dire Wolf': 2, 'Brown Bear': 2, 'Giant Eagle': 2, 'Tiger': 2, 'Giant Spider': 2, 'Polar Bear': 1, 'Saber-Toothed Tiger': 1, 'Giant Constrictor Snake': 1, 'Giant Elk': 1, 'Black Bear': 4, 'Ape': 4, 'Crocodile': 4, 'Wolf': 8, 'Panther': 8, 'Giant Owl': 8, 'Boar': 8 } },
  'conjure minor elementals': { times: { 4: 1, 6: 2, 8: 3 }, who: { 'Azer': 1, 'Gargoyle': 1, 'Magmin': 4, 'Ice Mephit': 4, 'Dust Mephit': 4, 'Steam Mephit': 8 } },
  'conjure woodland beings': { times: { 4: 1, 6: 2, 8: 3 }, who: { 'Dryad': 2, 'Satyr': 4, 'Blink Dog': 8, 'Sprite': 8 } },
  'conjure elemental': { times: { 5: 1 }, who: { 'Air Elemental': 1, 'Earth Elemental': 1, 'Fire Elemental': 1, 'Water Elemental': 1 } },
  'conjure celestial': { times: { 7: 1 }, who: { 'Couatl': 1, 'Unicorn': 1, 'Pegasus': 1 } },
  'giant insect': { times: { 4: 1 }, who: { 'Giant Centipede': 10, 'Giant Spider': 3, 'Giant Wasp': 5, 'Giant Scorpion': 1 } },
  'animate dead': { each: 3, more: 2, stays: true, who: { 'Skeleton': 1, 'Zombie': 1 } },
  'create undead': { times: { 6: 1 }, stays: true, who: { 'Ghoul': 3 } },
  'find familiar': { times: { 1: 1 }, stays: true, one: true, meek: true, who: { 'Owl': 1, 'Cat': 1, 'Raven': 1, 'Bat': 1, 'Hawk': 1, 'Rat': 1, 'Weasel': 1, 'Frog': 1, 'Spider': 1, 'Lizard': 1, 'Poisonous Snake': 1, 'Crab': 1 } },
  'find steed': { times: { 2: 1 }, stays: true, one: true, who: { 'Warhorse': 1, 'Pony': 1, 'Camel': 1, 'Elk': 1, 'Mastiff': 1 } },
  'phantom steed': { times: { 3: 1 }, stays: true, one: true, brief: true, who: { 'Riding Horse': 1 } },
  'conjure fey': { times: { 6: 1 }, who: { 'Green Hag': 1, 'Mammoth': 1, 'Triceratops': 1, 'Giant Crocodile': 1 } },
  'arcane hand': { times: { 5: 1 }, one: true, own: true, things: { 'A giant hand': ['Arcane Hand', 1, 'Large', 60, 20, 8, '4d8', 'force'] } },
  'animate objects': { times: { 5: 1 }, things: { 'Small things, like daggers': ['Flying Thing', 10, 'Tiny', 20, 18, 8, '1d4+4'], 'Chairs': ['Walking Chair', 5, 'Medium', 40, 13, 5, '2d6+1'], 'Tables': ['Walking Table', 2, 'Large', 50, 10, 6, '2d10+2'], 'A statue': ['Walking Statue', 1, 'Huge', 80, 10, 8, '2d12+4'] } }
};
var HOW_MANY = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
function callCount(k, n, slot) { // how many come with this slot
  if (k.each) return n + k.more * Math.max(0, slot - k.each);
  return n * Object.keys(k.times).reduce(function(t, l) { return slot >= +l ? k.times[l] : t; }, 1);
}
function callChoices(name) {
  var k = CALLS[name]; if (!k) return null;
  return Object.keys(k.who || k.things).map(function(w) {
    var s = MONSTER_STATS[w], n = k.who ? k.who[w] : k.things[w][1], by = {}; for (var l = 1; l < 10; l++) { var c = callCount(k, n, l); if (c > 1) by[l] = (HOW_MANY[c] || c) + ' of them'; }
    var t = !s ? k.things[w] : null, hit = s && (s.actions || []).find(function(a) { return a.dice; });
    return { id: w, name: w, by: by, text: (s ? s.hp : t[3]) + ' HP, AC ' + (s ? s.ac : t[4]) + (k.meek ? ', ' + low(s.speed) : hit ? ', hits for ' + hit.dice : t ? ', hits for ' + t[6] : '') };
  }).sort(function(a, b) { return (k.who ? k.who[a.id] - k.who[b.id] : 0); });
}
Object.keys(CALLS).forEach(function(n) { SPELL_WORK[n] = Object.assign({}, SPELL_WORK[n], { summon: true, choose: callChoices(n) }); });

function callThem(c, pc, spell, slot, pick) {
  var name = low(spell.name), k = CALLS[name], from = k.who || k.things; if (!Object.prototype.hasOwnProperty.call(from, pick)) pick = Object.keys(from)[0];
  if (k.one) sendHome(combatants.filter(function(x) { return x.summoned && x.summoned.by === c.name && low(x.summoned.spell) === name; }));
  var n = callCount(k, k.who ? k.who[pick] : k.things[pick][1], slot), out = [], cur = combatActive ? combatants[currentTurn] : null, at = combatants.indexOf(c), here = mapState.tokens[c.id];
  for (var i = 0; i < n; i++) {
    var m = { id: uniqueId(), type: pc ? 'ally' : c.type, owner: pc ? pc.name : undefined, half: !pc || undefined, hidden: !pc && c.hidden || undefined, init: c.init, conditions: [], summoned: { by: c.name, spell: spell.name, stays: !!k.stays } }, t = k.things && k.things[pick];
    if (t) Object.assign(m, { name: numberedName(t[0]), size: t[2], hp: t[3], maxHp: t[3], ac: t[4], speed: 30, creatureType: 'construct', actions: [{ name: 'Slam', kind: 'attack', bonus: t[5], range: 5, melee: true, dice: t[6], damageType: t[7] || 'bludgeoning' }] });
    else { var s = MONSTER_STATS[pick]; Object.assign(m, { name: numberedName(name === 'phantom steed' ? 'Phantom Steed' : pick), base: pick, hp: s.hp, maxHp: s.hp, ac: s.ac, creatureType: s.type }); learnStats(m); if (name === 'phantom steed') m.speed = 100; if (k.meek || name === 'phantom steed') m.actions = (m.actions || []).filter(function(a) { return !a.dice; }); }
    combatants.splice(at + 1 + i, 0, m); out.push(m);
    if (here) { var spot = freeNear(here, m, c); if (spot) mapState.tokens[m.id] = spot; }
  }
  if (pc && k.stays && k.one && !k.brief) out.forEach(function(m) { bond(pc, m, { spell: spell.name }); });
  if (pc && knows(pc, 'Durable Summons')) out.forEach(function(m) { grantTempHp(m, 30); });
  if (cur) currentTurn = combatants.indexOf(cur);
  if (k.fit) out.forEach(function(m) { k.fit(m, c, pc, slot, pick); if (pc && knows(pc, 'Durable Summons')) grantTempHp(m, 30); });
  logCombat((c.name + ' called ' + (k.fit ? anA(low(out[0].name.replace(/ \d+$/, ''))) : n > 1 ? low(HOW_MANY[n] || n) + ' ' + low(pick.replace(/, like.*/, '')) + (/s$|, like/.test(pick) ? '' : 's') : anA(low(pick.replace(/^A /, '')))) + ' to their side').replace(/wolfs/, 'wolves'), 'heal');
  return out;
}
// The nearest free square to a spot, on the same side of the walls
function freeNear(p, who, by) {
  // Big ones need elbow room, or their token covers its neighbours
  var wide = /Large|Huge|Gargantuan/.test(who.size || ''), clear = function(q) { return !wide || !combatants.some(function(o) { var t = o !== who && mapState.tokens[o.id]; return t && Math.max(Math.abs(t.x - q.x), Math.abs(t.y - q.y)) < 2; }); };
  for (var pass = wide ? 0 : 1; pass < 2; pass++) for (var r = 1; r < 7; r++) for (var dx = -r; dx <= r; dx++) for (var dy = -r; dy <= r; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; var q = { x: p.x + dx, y: p.y + dy };
    if (openSquare(q.x, q.y, who) && (pass || clear(q)) && !wallIn(p, q) && !(gorgeAt(mapState, q.x) && !gorgeOnBridge(mapState, q.x, q.y))) return q;
  }
  return null;
}
function sendHome(list, line, back) { // `back`: only out of the turn order, still with their hero
  if (!list.length) return; if (!back) list.forEach(unbond); var cur = combatActive ? combatants[currentTurn] : null;
  combatants = combatants.filter(function(x) { return list.indexOf(x) < 0; }); list.forEach(function(x) { delete mapState.tokens[x.id]; }); forgetAsking(list);
  if (cur) { var i = combatants.indexOf(cur); if (i >= 0) currentTurn = i; else currentTurn = Math.min(currentTurn, combatants.length - 1); }
  if (line) logCombat(line, 'info');
}
// Before every redraw: whoever was called goes when the spell ends, or when they fall
function tidyCalled() {
  var gone = combatants.filter(function(x) { if (!x.summoned) return false; // the caster may just be out of the turn order for now
    if (x.hp <= 0) return true; if (x.summoned.stays) return false; var c = combatants.find(function(y) { return y.name === x.summoned.by && y.type === x.type; }); return !!c && (c.hp <= 0 || low(c.concentrating || '') !== low(x.summoned.spell)); });
  if (!gone.length) return; var names = gone.map(function(x) { return x.name; }); sendHome(gone, sayNames(names) + (names.length > 1 ? ' vanish' : ' vanishes'));
}

// ── Stepping through the air ─────────────────────────────────
Object.assign(SPELL_WORK, { 'misty step': { go: 30, see: true }, 'dimension door': { go: 500 } });
function cantLand(c, spell, p) {
  var at = mapState.tokens[c.id]; if (!at || !p) return ''; p.x = parseInt(p.x, 10); p.y = parseInt(p.y, 10);
  return dmDistFt(at, p) > spell.go ? 'That\'s further than ' + spell.go + ' ft' : !openSquare(p.x, p.y, c) || gorgeAt(mapState, p.x) && !gorgeOnBridge(mapState, p.x, p.y) ? 'You can\'t land there' : spell.see && (wallIn(at, p) || (mapState.fog || []).indexOf(p.x + ',' + p.y) >= 0) ? 'You can\'t see that spot' : '';
}
function landAt(c, p, pal) {
  var was = mapState.tokens[c.id], q = pal && pal !== c && mapState.tokens[pal.id]; pal = q && dmDistFt(was, q) <= 5 ? pal : null;
  var held = gripOn(c); if (held) letGo(c, c.name + ' slips out of the grip'); if (hasCond(c, 'Swallowed')) dropCond(c, 'Swallowed');
  heldBy(c).forEach(function(t) { letGo(t); });
  mapState.tokens[c.id] = { x: p.x, y: p.y }; c.blinked = (c.blinked || 0) + 1;
  if (pal) { var by = freeNear(p, pal); if (by) { mapState.tokens[pal.id] = by; pal.blinked = (pal.blinked || 0) + 1; } }
  renderMap(); syncMapState(); logCombat(c.name + (pal ? ' and ' + pal.name : '') + ' vanished and appeared somewhere else', 'info');
}
// Knock: the nearest locked thing
function knockOpen(c) {
  var at = mapState.tokens[c.id], p = (mapState.props || []).filter(function(x) { return x.locked && !x.secret && at && dmDistFt(at, x) <= 60; }).sort(function(a, b) { return dmDistFt(at, a) - dmDistFt(at, b); })[0];
  if (!p) return logCombat('A loud knock, but nothing here was locked', 'info'); delete p.locked; delete p.tried; logCombat('A loud knock, and the ' + (thingKind(p) === 'chest' ? 'chest' : 'door') + ' is no longer locked', 'info'); renderMap(); syncMapState();
}

// Standing in a Silence: no spells that are spoken, which is nearly all of them
// Nothing magic happens inside an Antimagic Field. A Globe of Invulnerability keeps out weaker spells from outside
function inField(p) { return !!p && (mapState.props || []).some(function(z) { return z.kind === 'aoe' && /^antimagic field$/i.test(z.spell || '') && dmDistFt(z, p) <= z.r * 5; }) || !!eyeOn(p, 'Antimagic Eye'); }
function fieldSays(p) { var z = eyeOn(p, 'Antimagic Eye'), c = z && byId(z.eye); return z ? 'in front of ' + (c ? c.name + '\'s' : 'the') + ' middle eye' : 'in an Antimagic Field'; }
function whyMute(c) { return fx(c, 'dumb') ? 'You can\'t make sense of the words' : inField(mapState.tokens[c.id]) ? 'Nothing happens. Magic doesn\'t work ' + fieldSays(mapState.tokens[c.id]) : 'Not a sound comes out. Step out of the Silence first'; }
function keptOut(c, name, level, t) {
  var p = mapState.tokens[t.id], from = mapState.tokens[c.id]; if (!p || t === c) return '';
  if (inField(p)) return t.name + ' stands ' + fieldSays(p) + ', where magic does nothing.'; if (shrugs(c, name, level, t)) return shrugs(c, name, level, t);
  var globe = (mapState.props || []).find(function(z) { return z.kind === 'aoe' && /^globe of/i.test(z.spell || '') && dmDistFt(z, p) <= z.r * 5 && (!from || dmDistFt(z, from) > z.r * 5) && level <= (z.keeps || 5); });
  return globe ? t.name + ' is safe inside a Globe of Invulnerability.' : '';
}
function silenced(c) {
  if (fx(c, 'dumb')) return true;
  var p = mapState.tokens[c.id]; return inField(p) || !!p && (mapState.props || []).some(function(z) { return z.kind === 'aoe' && low(z.spell || '') === 'silence' && dmDistFt(z, p) <= z.r * 5; });
}

// ── Choices ──────────────────────────────────────────────────
var ELEMENTS = ['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder'], EVIL = 'aberration celestial elemental fey fiend undead';
Object.assign(SPELL_WORK, {
  'protection from energy': { choose: ELEMENTS.map(function(e) { return { id: low(e), name: e, text: 'Half damage from ' + low(e) }; }) },
  'enhance ability': { more: 1, choose: [['con', 'Bear\'s Endurance', 'Constitution checks, and 2d6 temporary HP'], ['str', 'Bull\'s Strength', 'Strength checks'], ['dex', 'Cat\'s Grace', 'Dexterity checks, Stealth too'], ['cha', 'Eagle\'s Splendor', 'Charisma checks'], ['int', 'Fox\'s Cunning', 'Intelligence checks'], ['wis', 'Owl\'s Wisdom', 'Wisdom checks, Perception too']].map(function(x) { return { id: x[0], name: x[1], text: 'Advantage on ' + x[2] }; }) },
  'enlarge/reduce': { choose: [{ id: 'big', name: 'Enlarge a friend', text: 'Weapon hits do 1d4 more, and advantage on Strength', as: { kind: 'buff', foe: false } }, { id: 'small', name: 'Shrink an enemy', text: 'Constitution save, or its weapon hits do 1d4 less', as: { kind: 'save', foe: true } }] },
  'bestow curse': { choose: [{ id: 'miss', name: 'It can\'t hit you', text: 'Disadvantage on attacks against you' }, { id: 'hurt', name: 'You hurt it more', text: '1d8 more necrotic when you hit it' }, { id: 'else', name: 'Something else', text: 'Agree on it with your DM' }] },
  'pass without trace': { friends: 30 }, 'holy aura': { friends: 30 }, 'heroes\' feast': { friends: 30 }, 'beacon of hope': { friends: 30 }, 'knock': { prop: true },
  'shillelagh': { own: true }, 'flame blade': { own: true }, 'branding smite': { own: true }, 'dispel evil and good': { own: true }, 'see invisibility': { own: true }, 'expeditious retreat': { own: true }, 'fire shield': { own: true, choose: [{ id: 'cold', name: 'Warm', text: 'Half damage from cold' }, { id: 'fire', name: 'Chill', text: 'Half damage from fire' }] }
});
// What a chosen way changes about the spell. Same on the phone
function wayOf(spell, id) { var w = (spell.choose || []).find(function(x) { return x.id === id; }); return w ? Object.assign({}, spell, w.as || {}, { choice: w.id }) : spell; }

Object.assign(SPELL_GIVES, {
  'mirror image': function(t) { giveEffect(t, 'Mirror Image', 10, { images: 3 }); return 'surrounded by three copies'; },
  'sanctuary': function(t, o) { giveEffect(t, 'Sanctuary', 10, { sanct: o.dc }); return 'under a Sanctuary'; },
  'protection from evil and good': function(t, o) { giveEffect(t, 'Protection from Evil and Good', 100, { wards: EVIL }, o.link); return 'warded against fiends, undead and their like'; },
  'dispel evil and good': function(t, o) { giveEffect(o.caster, 'Dispel Evil and Good', 10, { wards: EVIL }, o.link); return 'warded against fiends, undead and their like'; },
  'protection from energy': function(t, o) { var e = o.choice || 'fire'; giveEffect(t, 'Protection from ' + cap(e), 600, { resist: [e] }, o.link); return 'safer from ' + e; },
  'enhance ability': function(t, o) { var k = o.choice || 'str'; giveEffect(t, workOf('enhance ability').choose.find(function(x) { return x.id === k; }).name, 600, { edge: k }, o.link); if (k === 'con') grantTempHp(t, rollDiceExpr('2d6').total); return 'better with ' + ABILITY[k]; },
  'enlarge/reduce': function(t, o) { if (o.choice !== 'big') return; giveEffect(t, 'Enlarged', 10, { extraDamageOnHit: '1d4', extraDamageType: '', weapon: true, edge: 'str', saveEdge: 'str' }, o.link); return 'twice as big'; },
  'flame blade': function(t, o) { giveEffect(o.caster, 'Flame Blade', 100, { blade: { name: 'Flame Blade', dice: (3 + Math.floor(o.up / 2)) + 'd6', damageType: 'fire', range: 5, melee: true, spell: true } }, o.link); return 'holding a blade of fire. Attack with it as an action'; },
  'shillelagh': function(t, o) { giveEffect(o.caster, 'Shillelagh', 10, { blade: { name: 'Shillelagh', dice: '1d8' + (o.mod < 0 ? o.mod : '+' + o.mod), damageType: 'bludgeoning', range: 5, melee: true } }); return 'holding a stick full of magic'; },
  'death ward': function(t) { giveEffect(t, 'Death Ward', A_LONG_TIME, { ward: true }); return 'warded against death'; },
  'fire shield': function(t, o) { giveEffect(o.caster, 'Fire Shield', 100, { resist: [o.choice || 'cold'], thorns: { dice: '2d8', type: o.choice === 'fire' ? 'cold' : 'fire' } }); return 'wrapped in flames'; },
  'freedom of movement': function(t) { if (gripOn(t)) letGo(t); ['Grappled', 'Restrained', 'Paralyzed'].forEach(function(k) { dropCond(t, k); }); giveEffect(t, 'Freedom of Movement', 600, { conditionImmune: ['Grappled', 'Restrained'] }); return 'impossible to hold'; },
  'warding bond': function(t, o) { if (t === o.caster) return { no: 'You can\'t bond with yourself' }; giveEffect(t, 'Warding Bond', 600, { ac: 1, save: 1, resist: Object.keys(DMG_WORDS), bond: o.caster.id }); return 'bonded with ' + o.caster.name; },
  'beacon of hope': function(t, o) { giveEffect(t, 'Beacon of Hope', 10, { saveEdge: 'wis', maxHeal: true }, o.link); return 'full of hope'; },
  'true strike': function(t, o) { sufferCondition(o.caster, 'Helped', { duration: 2 }); return 'easier to hit for ' + o.caster.name; },
  'darkvision': function(t) { giveEffect(t, 'Darkvision', A_LONG_TIME, { sight: 60 }); return 'able to see in the dark'; },
  'see invisibility': function(t, o) { giveEffect(o.caster, 'See Invisibility', 600, { sees: true }); return 'able to see the invisible'; },
  'true seeing': function(t) { giveEffect(t, 'True Seeing', 600, { sees: true, sight: 120 }); return 'able to see everything as it is'; },
  'expeditious retreat': function(t, o) { giveEffect(o.caster, 'Expeditious Retreat', 100, { quick: true }, o.link); if (combatActive) { var u = ensureTurnUsed(o.caster); u.dashed = (Number(u.dashed) || 0) + 1; } return 'very fast. Dash is a bonus action now'; },
  'branding smite': function(t, o) { giveEffect(o.caster, 'Branding Smite', 10, { extraDamageOnHit: (2 + o.up) + 'd6', extraDamageType: 'radiant', weapon: true, once: true }, o.link); return 'ready to strike with light'; },
  'foresight': function(t) { giveEffect(t, 'Foresight', A_LONG_TIME, { advAttack: true, foesDis: true, edge: 'all', saveEdge: 'all' }); return 'a step ahead of everyone'; },
  'pass without trace': function(t, o) { giveEffect(t, 'Pass Without Trace', 600, { skill: { stealth: 10 } }, o.link); return 'hard to hear'; },
  'holy aura': function(t, o) { giveEffect(t, 'Holy Aura', 10, { foesDis: true, saveEdge: 'all' }, o.link); return 'shining'; },
  'heroes\' feast': function(t, o) { var n = o.all.feast = o.all.feast || rollDiceExpr('2d10').total; giveEffect(t, 'Heroes\' Feast', A_LONG_TIME, { maxHp: n, saveEdge: 'wis', conditionImmune: ['Poisoned', 'Frightened'], resist: ['poison'] }); return 'well fed, with ' + n + ' more HP'; },
  'irresistible dance': function(t, o) { if (!sufferCondition(t, 'Dancing', { ability: 'wis', dc: o.dc, link: o.link })) return { no: t.name + ' won\'t dance' }; return 'dancing and can\'t stop'; },
  'power word kill': function(t) { if (t.hp > 100) return { no: t.name + ' is too strong for it' }; dieNow(t); return 'dead'; },
  'power word stun': function(t, o) { if (t.hp > 150) return { no: t.name + ' is too strong for it' }; if (!sufferCondition(t, 'Stunned', { ability: 'con', dc: o.dc })) return { no: t.name + ' shrugs it off' }; return 'stunned'; },
  'dispel magic': function(t, o) { return unravel(t, o); },
  'mislead': function(t, o) { sufferCondition(o.caster, 'Invisible', { link: o.link }); return 'invisible, and a double stands where they were'; },
  'telekinesis': function(t, o) { setTimeout(function() { mindGrip(o.caster, t, o.link); }, 0); return { no: 'It\'s ' + o.caster.name + '\'s mind against ' + t.name + '\'s strength' }; }
});
// Telekinesis: first the caster rolls, then whoever it's about tries to stay put
function mindGrip(c, t, link) {
  var pc = heroOf(c), ab = pc ? low(mindOf(pc, { name: 'Telekinesis' })) : (statsFor(c).cast || {}).ability || 'int', hero = t.type === 'ally' && heroOf(t);
  var end = function(stays, detail) {
    if (stays && ((t.condMeta || {}).Restrained || {}).linkedSpell === 'Telekinesis') dropCond(t, 'Restrained'); var held = !stays && sufferCondition(t, 'Restrained', { duration: 2, link: link });
    if (!stays) t.slip = { ft: 30, at: turnStamp() };
    logCombat(stays ? t.name + ' was too strong for ' + c.name + '\'s mind' : c.name + ' lifted ' + t.name + ' off the ground' + (held ? '. ' + t.name + ' is restrained' : ''), stays ? 'info' : 'damage', detail);
    showToast(stays ? t.name + ' stays put' : 'Drag ' + t.name + ' up to 30 ft, wherever ' + c.name + ' wants', stays ? 'info' : 'success', 7000); wrestleDone();
  };
  var resist = function(total) {
    logCombat(c.name + ' takes hold of ' + t.name + ' by magic', 'info', total + ' on ' + ABILITY[ab]);
    if (hero) { _countering = function(ok, n) { end(ok, total + ' against ' + n); }; return promptCheck(t, 'str', total, { label: 'Strength to stay where you are', source: c.name + '\'s Telekinesis', contest: { counter: true } }); }
    requestRolls(c.name + ' tries to lift ' + t.name, [{ id: 'r', label: t.name, sub: 'Strength, ' + signed(checkBonusFor(t, 'str')) + ', needs ' + total }], function(r) { var n = (parseInt(r.r, 10) || 1) + checkBonusFor(t, 'str'); end(n >= total, total + ' against ' + n); });
  };
  if (pc) { _countering = function(ok, total) { resist(total); }; return promptCheck(c, ab, 0, { label: 'Telekinesis on ' + t.name, source: 'Telekinesis', open: 'The higher you roll, the harder it is to resist.', contest: { counter: true } }); }
  requestRolls(c.name + ' tries to lift ' + t.name, [{ id: 'r', label: c.name, sub: ABILITY[ab] + ', ' + signed(checkBonusFor(c, ab)) }], function(r) { resist((parseInt(r.r, 10) || 1) + checkBonusFor(c, ab)); });
}
// Save spells whose failure is more than a condition
var SPELL_FAILS = {
  'plane shift': function(t) { sufferCondition(t, 'Away', { keep: true }); return 'on another plane. Take Away off them when they find the way back'; },
  'enlarge/reduce': function(t, o) { giveEffect(t, 'Shrunk', 10, { lessOnHit: '1d4', worse: 'str' }, o.link); return 'half its size'; },
  'bestow curse': function(t, o) {
    if (o.choice === 'hurt') giveEffect(o.caster, 'Curse on ' + t.name, 10, { extraDamageOnHit: '1d8', extraDamageType: 'necrotic', onlyVs: t.id }, o.link);
    else if (o.choice === 'miss') giveEffect(t, 'Cursed by ' + o.caster.name, 10, { missVs: o.caster.id }, o.link);
    sufferCondition(t, 'Cursed', { link: o.link }); return 'cursed';
  }
};
var DMG_WORDS = { acid: 1, bludgeoning: 1, cold: 1, fire: 1, force: 1, lightning: 1, necrotic: 1, piercing: 1, poison: 1, psychic: 1, radiant: 1, slashing: 1, thunder: 1 };

// Dispel Magic: spells of the slot's level or lower end. Stronger ones need the caster's roll
function spellLevelOf(name) { var s = findSpell(name) || findSpell(String(name).replace(/ on .*$/, '')); return s ? s.level || 0 : -1; }
// The spells on somebody right now: { name: level }
function spellsUpon(t) {
  var on = {};
  (t.buffs || []).forEach(function(b) { var n = b.link ? b.link.spell : b.name, l = spellLevelOf(n); if (l >= 0) on[n] = l; });
  (t.conditions || []).forEach(function(k) { var m = t.condMeta && t.condMeta[k]; if (m && m.linkedSpell) on[m.linkedSpell] = Math.max(0, spellLevelOf(m.linkedSpell)); });
  if (t.summoned && spellLevelOf(t.summoned.spell) >= 0) on[t.summoned.spell] = spellLevelOf(t.summoned.spell);
  if (shapeOf(t) && shapeOf(t).kind === 'poly') on.Polymorph = 4;
  return on;
}
function spellsOn(t) { return Object.keys(spellsUpon(t)); }
function unravel(t, o) {
  var top = 3 + o.up, on = spellsUpon(t), names = Object.keys(on), end = function(n) {
    (t.buffs || []).slice().forEach(function(b) { if ((b.link ? b.link.spell : b.name) === n) endEffect(t, b); });
    (t.conditions || []).slice().forEach(function(k) { var m = t.condMeta && t.condMeta[k]; if (m && m.linkedSpell === n) dropCond(t, k); });
    if (n === 'Polymorph' && shapeOf(t)) dropShape(t); if (t.summoned && t.summoned.spell === n) sendHome([t], t.name + ' vanishes');
  };
  if (!names.length) return { no: 'There\'s no spell on ' + t.name };
  var easy = names.filter(function(n) { return on[n] <= top; }), hard = names.filter(function(n) { return on[n] > top; }); easy.forEach(end);
  var tried = function(n, ok) { if (ok) end(n); logCombat(o.caster.name + (ok ? ' ended ' : ' couldn\'t end ') + n + ' on ' + t.name, 'info'); renderCombatants(); if (window.cloudSave) window.cloudSave(); }, pc = heroOf(o.caster);
  // A hero rolls on their own phone, one spell after the other
  var ask = function() { var n = hard.shift(); if (!n) return; _countering = function(ok) { tried(n, ok); ask(); }; promptCheck(o.caster, low(mindOf(pc, { name: 'Dispel Magic' })), 10 + on[n], { label: 'Dispel ' + n, source: 'Dispel Magic', contest: { counter: true } }); };
  if (hard.length && pc) setTimeout(ask, 0);
  else if (hard.length) setTimeout(function() {
    requestRolls('Stronger magic on ' + t.name, hard.map(function(n) { return { id: n, label: n, sub: o.caster.name + ' rolls, ' + signed(o.mod) + ', needs ' + (10 + on[n]) }; }), function(r) {
      hard.forEach(function(n) { tried(n, (parseInt(r[n], 10) || 1) + o.mod >= 10 + on[n]); });
    });
  }, 0);
  return easy.length ? 'free of ' + sayNames(easy) : { no: 'The magic on ' + t.name + ' is strong' };
}

// ── The rules they bend (asked by the rules engine) ──────────
// How far somebody sees in magical darkness and in fog
function keenOf(c) {
  var s = c.type === 'ally' && heroOf(c) ? null : statsFor(c), pc = heroOf(c), n = function(w) { var m = s && new RegExp(w + ' (\\d+)', 'i').exec(s.senses || ''); return m ? +m[1] : 0; }, blind = n('blindsight');
  return { fog: blind, dark: Math.max(blind, n('truesight'), pc && hasPact(pc, 'devil') || natural(c, 'Devil\'s Sight') ? 120 : 0, (c.buffs || []).some(function(b) { return b.name === 'True Seeing'; }) ? 120 : 0) };
}
function canSee(a, b) { return !murkBetween(mapState, mapState.tokens[a.id], mapState.tokens[b.id], keenOf(a)); }
function magicEdges(a, t) { // [{ n, why }] for an attack
  var out = [], w = fx(t, 'wards') || t.type === 'ally' && knows(heroOf(t), 'Purity of Spirit') && { name: 'Purity of Spirit', effects: { wards: EVIL } }, m = fx(a, 'missVs');
  if (fx(t, 'foesDis')) out.push({ n: -1, why: fx(t, 'foesDis').name });
  if (blurs(t)) out.push({ n: -1, why: blurs(t) });
  if (fx(t, 'lit') && fx(t, 'lit').effects.notFor !== a.id) out.push({ n: 1, why: 'lit up by ' + fx(t, 'lit').name }); if (fx(a, 'rattled')) out.push({ n: -1, why: fx(a, 'rattled').name });
  if (w && kindOf(a) && w.effects.wards.indexOf(kindOf(a)) >= 0) out.push({ n: -1, why: w.name });
  if (m && m.effects.missVs === t.id) out.push({ n: -1, why: 'the curse' });
  return out.concat(murkEdges(mapState, mapState.tokens[a.id], mapState.tokens[t.id], keenOf(a), keenOf(t)));
}
function magicEdgeOn(c, save, ab) { // for edgeOn: why there is advantage, or a '-' in front for the opposite
  return (c && c.buffs || []).map(function(b) { var e = b.effects || {}, k = save ? e.saveEdge : e.edge; return k === 'all' || k && String(k).split(',').indexOf(ab) >= 0 ? b.name : e.worse === ab || e.dizzy && !save ? '-you\'re ' + low(b.name) : ''; }).filter(Boolean);
}
// Three copies: a hit may land on one of them instead. True: it did
function hitsAnImage(t, notes) {
  var b = fx(t, 'images'); if (!b || 1 + Math.floor(Math.random() * 20) < imageNeed(b)) return false; loseImage(t, b, notes); return true;
}
// The DM's roll box gets a second row for it, so nothing is rolled behind anyone's back
function imageRow(t) { var b = fx(t, 'images'); return b ? [{ id: 'image', label: 'Which one?', sub: imageNeed(b) + ' or more hits a copy' }] : []; }
function imageNeed(b) { return b.effects.images >= 3 ? 6 : b.effects.images === 2 ? 8 : 11; }
function imageSettles(a, t, act, r) {
  var b = r.image !== undefined && fx(t, 'images'); if (!b) return false; ensureTurnUsed(a).trueAim = t.id; if ((parseInt(r.image, 10) || 1) < imageNeed(b)) return false;
  var hr = attackHitResult(a, t, act, r.r), h = heroOf(t), ac = 10 + (h ? hMod(effectiveAbility(h, 'dex')) : 0), notes = []; delete ensureTurnUsed(a).trueAim;
  snapshotBeforeAction(a.name + "'s " + act.name); if (payFor(a, act, 'dm') === false) return true; showYourself(a); endSanctuary(a);
  if (hr.total >= ac) loseImage(t, b, notes); logCombat(a.name + (notes.length ? ' struck with ' + act.name + ', but ' + notes[0] : ' went for a copy of ' + t.name + ' and missed'), 'info', hr.total + ' against AC ' + ac);
  renderCombatants(); if (window.cloudSave) window.cloudSave(); return true;
}
function imageChecked(a, t) { var u = ensureTurnUsed(a), was = u.trueAim === t.id; delete u.trueAim; return was; }
function loseImage(t, b, notes) { var n = --b.effects.images; if (n <= 0) endEffect(t, b); notes.push('it hit a copy of ' + t.name + (n > 0 ? ', ' + n + ' left' : ', the last one')); }
function cheatsDeath(t, notes) { var b = fx(t, 'ward'); if (!b) return false; endEffect(t, b); t.hp = 1; notes.push('Death Ward keeps ' + t.name + ' at 1 HP'); return true; }
// Warding Bond: the cleric takes the same
function shareWound(t, n) {
  var b = n > 0 && fx(t, 'bond'), c = b && byId(b.effects.bond); if (!c || c === t || c.hp <= 0) return;
  endLoop(function() { var fell = applyHpDamage(c, n, {}).notes; logCombat(c.name + ' took the same through the bond' + also(fell), 'damage', n + ' damage'); checkConcentration(c, n); if (c.hp <= 0) endEffect(t, b); });
}
var _bonding = false; function endLoop(f) { if (_bonding) return; _bonding = true; try { f(); } finally { _bonding = false; } }
// Sanctuary: whoever wants to attack them has to get past a Wisdom save first. Once a turn
function sanctuaryAsks(a, t, go, no) {
  var b = a && t && a.type !== t.type && (fx(t, 'sanct') || wildFriend(a, t)); if (!b) return false; var u = ensureTurnUsed(a); if (u.dared === t.id) return false;
  requestRolls('Can ' + a.name + ' attack ' + t.name + '?', [{ id: 'r', label: a.name + ', Wisdom save', sub: (b.wild ? 'Nature\'s Sanctuary, DC ' : 'Sanctuary, DC ') + b.effects.sanct + ', ' + signed(saveBonusFor(a, 'wis')), adv: saveAdvFor(a, true, 'wis') }], function(r) {
    if ((parseInt(r.r, 10) || 1) + saveBonusFor(a, 'wis') >= b.effects.sanct) { u.dared = t.id; if (b.wild) a.calm = (a.calm || []).concat(t.id); return go(); }
    logCombat(a.name + ' couldn\'t bring itself to attack ' + t.name, 'info'); if (no) return no(); showToast('It has to pick someone else', 'info'); renderCombatants();
  });
  return true;
}
// Attacking or casting at someone ends your own Sanctuary
function endSanctuary(c) { var b = fx(c, 'sanct'); if (b) { endEffect(c, b); logCombat(c.name + ' is no longer under a Sanctuary', 'info'); } }
function flamesBite(c, t, a, result) { // Fire Shield
  var b = fx(t, 'thorns'), A = mapState.tokens[c.id], B = mapState.tokens[t.id]; if (!b || c.hp <= 0 || !isMeleeAttack(c, t, a) || A && B && gapFt(A, B) > 5) return;
  var n = applyDamageWithDefenses(c, rollDiceExpr(b.effects.thorns.dice).total, b.effects.thorns.type).taken; if (!n) return; var fell = applyHpDamage(c, n, {}).notes; checkConcentration(c, n); result.notes.push(c.name + ' takes ' + n + ' ' + b.effects.thorns.type + ' from ' + (b.name === 'Fire Shield' ? 'the ' : '') + b.name); if (b.effects.frost && !(t.tempHp > 0)) endEffect(t, b); result.notes = result.notes.concat(fell);
}
// A summon or pet acts on its owner's turn, unless they're down
function runBy(c) { return c && c.owner && combatants.find(function(x) { return x !== c && x.type === 'ally' && x.name === c.owner && x.hp > 0; }) || null; }
// Blades made of magic, for the list of attacks
function magicBlades(pc) {
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); if (!c) return [];
  return (c.buffs || []).filter(function(b) { return b.effects && b.effects.blade; }).map(function(b) { var gear = b.effects.blade.spell ? {} : equipmentMods(pc); return Object.assign({ kind: 'attack', bonus: spellAttackBonus(pc) + (gear.attack || 0) }, b.effects.blade); });
}
function usedUp(c, a, t) { shroudChills(c, t); if (!a.spell || a.name === 'Flame Blade') (c.buffs || []).filter(function(b) { return b.effects && b.effects.once && (b.effects.extraDamageOnHit || b.effects.strike) && goesWith(b, c, t, a); }).forEach(function(b) { endEffect(c, b); if (b.effects.strike) struck(c, t, a, b); }); }

// ── Counterspell ─────────────────────────────────────────────
// A spell of level 1 or more waits a moment when someone on the other side could stop it. A hero is asked on their
// phone, a monster's answer is the DM's. `counterAsk` = { id, casterId, spell, level, heroes: [{ id, name }], go, stop }
var counterAsk = null, _countering = null; // _countering: what happens after a hero's roll for it
function canCounter(x, c) {
  var p = mapState.tokens[x.id], q = mapState.tokens[c.id];
  return x.type !== c.type && x.hp > 0 && !x.hidden && !x.reactionUsed && combatantCanAct(x).ok && !shapeOf(x) && !silenced(x) && canSee(x, c) && (!p || !q || gapFt(p, q) <= 60 && !wallIn(p, q));
}
function counterSlots(pc) { return (pc.spellSlots || []).map(function(s, i) { return i > 1 && s.max > s.used ? i + 1 : 0; }).filter(Boolean); }
// True: it waits, and `go` runs when nobody stops it (or `stop` when somebody did)
function mayBeCountered(c, name, level, go, stop) {
  if (!combatActive || !(level > 0) || counterAsk) return false;
  var heroes = c.type === 'ally' ? [] : combatants.filter(function(x) { var pc = x.type === 'ally' && heroOf(x); return pc && canCounter(x, c) && counterSlots(pc).length && heroSpells(pc).some(function(s) { return low(s.name) === 'counterspell' && !s.itemId; }); });
  var foes = c.type !== 'ally' ? [] : combatants.filter(function(x) { if (x.type !== 'enemy' || !canCounter(x, c)) return false; var a = foeCounter(x); return a && !spentWhy(x, a); });
  if (!heroes.length && !foes.length) return false;
  counterAsk = { id: uniqueId(), casterId: c.id, caster: c.name, spell: name, level: level, heroes: heroes.map(function(x) { return { id: x.id, name: x.name }; }), foes: foes.map(function(x) { return x.id; }), go: go, stop: stop };
  if (foes.length) dmHolds = c.id; drawCounter(); if (window.cloudSaveNow) window.cloudSaveNow(); return true;
}
function foeCounter(x) { return monsterSpells(x).find(function(a) { return a.name === 'Counterspell'; }); }
function publicCounter() { return counterAsk && counterAsk.heroes.length ? { id: counterAsk.id, caster: counterAsk.caster, spell: counterAsk.spell, heroes: counterAsk.heroes } : null; }
function drawCounter() {
  var K = counterAsk, foe = K.foes.length > 0;
  popup('counter-modal', 420, 2750, '<h3>' + esc(K.caster) + ' casts ' + esc(K.spell) + '</h3><p class="note" style="margin-bottom:14px;">' + (foe ? 'Level ' + K.level + '. ' + esc(sayNames(K.foes.map(function(i) { return byId(i).name; }))) + ' could stop it with Counterspell.' : esc(sayNames(K.heroes.map(function(h) { return h.name; }))) + ' can stop it with Counterspell. Their phone is asking.') + '</p>' +
    (foe ? K.foes : K.heroes.map(function(h) { return h.id; })).map(function(i) { var x = byId(i), pc = heroOf(x); return (pc ? counterSlots(pc) : [3]).map(function(l) { return '<button class="pick-row" onclick="counterWith(' + i + ',' + l + ')"><b>' + esc(x.name) + ' counters it</b><span>' + (pc ? 'Level ' + l + ' slot' + (l < K.level ? ', and a roll' : '') : slotsLeft(x, 3) + ' slots left for it' + (K.level > 3 ? ', and it has to roll' : '')) + '</span></button>'; }).join(''); }).join('') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="counterPass()">' + (foe ? 'Let them cast' : 'Go on without') + '</button></div>', function() {});
}
function counterPass() { var K = counterAsk; counterAsk = null; dmHolds = 0; shut('counter-modal'); if (K) K.go(); }
function counterWith(id, slot) {
  var K = counterAsk, x = byId(id), c = K && byId(K.casterId), pc = x && heroOf(x); if (!K || !x || !c) return; counterAsk = null; dmHolds = 0; shut('counter-modal');
  snapshotBeforeAction(x.name + "'s Counterspell"); x.reactionUsed = true;
  if (pc) { slot = burnLowestSlot(pc, slot); savePartyStorage(); } else { var a = foeCounter(x); slot = 3; if (a) markUsed(x, a); }
  var mod = pc ? hMod(effectiveAbility(pc, mindOf(pc, { name: 'Counterspell' }))) : Math.floor(((statsFor(x).ab || [])[AB_KEYS.indexOf((statsFor(x).cast || {}).ability)] - 10) / 2) || 0;
  var end = function(ok, how) {
    logCombat(x.name + (ok ? ' stopped ' + c.name + '\'s ' + K.spell + ' with Counterspell' : ' tried to stop ' + c.name + '\'s ' + K.spell + ', but it was too strong'), ok ? 'heal' : 'info', how);
    window.lastActionResult = { id: uniqueId(), kind: 'spell', caster: x.name, attacker: x.name, spellName: 'Counterspell', spell: true, slotLevel: slot, shape: 'one', stopped: c.name, worked: ok, targets: [], notes: [c.name + '\'s ' + K.spell + (ok ? ' fizzles out' : ' is too strong')], ts: new Date().toISOString() };
    if (ok) K.stop(x); else setTimeout(K.go, 1500); // time to read it renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
  };
  if (slot >= K.level) return end(true);
  _countering = function(ok, total) { end(ok, total + ' against ' + (10 + K.level)); };
  if (pc) return promptCheck(x, low(mindOf(pc, { name: 'Counterspell' })), 10 + K.level, { label: 'Counterspell', source: 'Counterspell', contest: { counter: true } });
  requestRolls(x.name + ' tries to stop ' + K.spell, [{ id: 'r', label: x.name + '\'s d20', sub: signed(mod) + ', needs ' + (10 + K.level) }], function(r) { var n = (parseInt(r.r, 10) || 1) + mod; end(n >= 10 + K.level, n + ' against ' + (10 + K.level)); });
}
function processCounter(req) { // { askId, slot } from a phone. No slot: they let it happen
  var K = counterAsk; if (!K || String(K.id) !== String(req.askId) || !K.heroes.some(function(h) { return h.id === req.combatantId; })) return;
  var slot = parseInt(req.slot, 10) || 0, pc = heroOf(byId(req.combatantId)); if (slot && counterSlots(pc).indexOf(slot) >= 0) return counterWith(req.combatantId, slot);
  K.heroes = K.heroes.filter(function(h) { return h.id !== req.combatantId; }); if (K.heroes.length) { drawCounter(); if (window.cloudSaveNow) window.cloudSaveNow(); } else counterPass();
}
// For the DM's own buttons: true when the monster's spell has to wait first
var _uncountered = null;
function foeCastWaits(c, a, again) {
  if (!a.spell || _uncountered === a) { _uncountered = null; return false; }
  return !!c && mayBeCountered(c, a.name, a.from || a.level, function() { _uncountered = a; again(); }, function() { payFor(c, a, 'dm'); shut('dm-act-modal'); });
}

// What anybody at the table would see on somebody: copies, flames, wings of air, twice the size. For the TV and the maps
function plainToSee(c) {
  var out = {}, has = function(n) { return (c.buffs || []).some(function(b) { return b.name === n; }); }, im = fx(c, 'images'), fire = fx(c, 'thorns');
  if (im) out.copies = im.effects.images;
  if (has('Enlarged')) out.grown = 1; else if (has('Shrunk')) out.grown = -1;
  if (fire) out.flames = fire.effects.thorns.type || 'fire';
  if (has('Flying') || hasCond(c, 'Lifted')) out.aloft = 1;
  if (has('Shield of Faith') || has('Sanctuary') || has('Holy Aura') || has('Protection from Evil and Good')) out.shell = 1;
  var lit = fx(c, 'glow'), pc = heroOf(c); if (lit) out.glow = lit.effects.glow; else if (pc && (pc.inventory || []).some(function(i) { return i.equipped && i.lightFt; })) out.glow = 'fire';
  if (c.summoned) out.called = 1;
  return Object.keys(out).length ? out : undefined;
}
