// ============================================================
// FAIR PLAY — the DM's creatures are held to the same rules as the players.
// Actions, bonus actions, movement, reactions, recharge and turn order are counted, and
// anything the rules don't allow asks first. A yes always goes through: the DM decides.
// ============================================================
var dmHolds = 0; // whose move waits for the DM's answer: their phone says so
function holdOnFor(id) { dmHolds = id; if (window.cloudSaveNow) window.cloudSaveNow(); }
var _fairFree = ''; // "Don't ask again this turn", for one creature
// What it had ready comes now, on somebody else's turn: one action, already paid for
function letsGo(c) { return !!c.now && c.now === fairNow(c); }
function fairNow(c) { return round + ':' + ((combatants[currentTurn] || {}).id || 0) + ':' + c.id; }
function toggleStrictCombat() {
  strictCombat = !strictCombat; try { localStorage.setItem('dm_fair', strictCombat ? '1' : '0'); } catch (e) {}
  refreshStrictBtn(); renderCombatants();
  showToast(strictCombat ? 'The app asks before you do something the rules don\'t allow.' : 'The app won\'t ask any more. It still keeps count.', 'info');
}
function toggleCover() {
  coverRule = !coverRule; try { localStorage.setItem('dm_cover', coverRule ? '1' : '0'); } catch (e) {}
  refreshStrictBtn(); showToast(coverRule ? 'Trees, tables, corners and other creatures give cover again.' : 'Cover doesn\'t count now. You can still set it by hand under Conditions.', 'info'); if (window.cloudSave) window.cloudSave();
}
// The cover t has from c's shot: { n, why } or null. What the DM set by hand isn't added twice
function coverOf(c, t, a) {
  if (!coverRule || !c || !t || a && (a.sure || (parseInt(a.thrown || a.range, 10) || 5) <= 5)) return null; if (c.type === 'ally' && hasGift(heroOf(c), a && a.spell ? 'farSpell' : 'clear')) return null;
  var tok = mapState.tokens || {}, cov = coverFrom(mapState, tok[c.id], tok[t.id], c, t, combatants), on = t.conditions || [], n = cov ? cov.n - (on.indexOf('3/4 Cover') >= 0 ? 5 : on.indexOf('Half Cover') >= 0 ? 2 : 0) : 0;
  return n > 0 ? { n: n, why: cov.why } : null;
}
function refreshStrictBtn() {
  var u = document.getElementById('attune-btn'); if (u) u.innerHTML = 'Magic items need attuning: ' + (noAttune ? 'off' : 'on') + '<small>Three for each hero, and it takes a rest</small>';
  var g = document.getElementById('slow-btn'); if (g) g.innerHTML = 'Slow ground: ' + (slowRule ? 'on' : 'off') + '<small>Walking through water, bushes, rubble, webs and spells like Entangle costs double</small>';
  var k = document.getElementById('cover-btn'); if (k) k.innerHTML = 'Cover counts by itself: ' + (coverRule ? 'on' : 'off') + '<small>+2 AC against shots from behind a tree, a table or somebody else, and on Dexterity saves</small>';
  var b = document.getElementById('strict-combat-btn');
  if (b) b.innerHTML = 'Ask before breaking a rule: ' + (strictCombat ? 'on' : 'off') + '<small>Turns, actions, speed and range. You can always say yes</small>';
}

// Their turn, or the turn of whoever they obey
function tookLegendary(c) { return !!c.legendary && !!c.legendary.at && c.legendary.at === turnStamp() && c.legendary.used > 0; } // one after each turn, no more
function theirTurn(c) { var up = combatants[currentTurn]; return !!up && (up === c || !!c.owner && up.name === c.owner); }

// ── What its multiattack is made of ──────────────────────────
// "one with its bite and two with its claws" → {bite: 1, claw: 2}. null when the text leaves
// a choice, or when the DM changed the number: then only the number of attacks counts.
function plainName(s) { return low(String(s).trim()).replace(/s$/, ''); }
// Creatures with a choice in their multiattack: every set of swings one action buys. `2 longsword` is two of them
var WAYS = {
  'sahuagin': 'bite, claw / bite, spear', 'merrow': 'bite, claw / bite, harpoon', 'wight': '2 longsword / longsword, life drain / 2 longbow', 'medusa': 'snake hair, 2 shortsword / 2 longbow',
  'manticore': 'bite, 2 claw / 3 tail spike', 'chimera': 'bite, horn, claw', 'wyvern': 'bite, stinger / claw, stinger / bite, claw', 'tarrasque': 'bite, 2 claw, horn, tail', 'grick': 'tentacle, beak', 'werewolf': 'bite, claw',
  'werebear': '2 claw / 2 greataxe', 'weretiger': '2 scimitar / 2 longbow / 2 claw', 'dragon turtle': 'bite, 2 claw / bite, tail', 'roper': '4 tendril, bite', 'nalfeshnee': 'bite, 2 claw',
  'horned devil': '2 fork, tail / 2 fork, hurl flame / fork, tail, hurl flame / fork, 2 hurl flame / tail, 2 hurl flame / 3 hurl flame', 'efreeti': '2 scimitar / 2 hurl flame', 'bandit captain': '2 scimitar, dagger / 2 dagger',
  'veteran': '2 longsword, shortsword', 'half-red dragon veteran': '2 longsword, shortsword', 'centaur': 'pike, hoove / 2 longbow', 'drider': '3 longsword / 3 longbow / bite, 2 longsword / bite, 2 longbow',
  'lamia': 'claw, dagger / claw, intoxicating touch', 'oni': '2 claw (oni form only) / 2 glaive', 'scout': '2 shortsword / 2 longbow'
};
function waysOf(s) {
  var name = Object.keys(MONSTER_STATS).find(function(k) { return MONSTER_STATS[k] === s; }), w = WAYS[low(name || '')];
  return w && w.split(' / ').map(function(t) { var o = {}; t.split(', ').forEach(function(x) { var m = /^(\d) (.+)$/.exec(x); o[m ? m[2] : x] = m ? +m[1] : 1; }); return o; });
}
function waySize(w) { return Object.keys(w).reduce(function(n, k) { return n + w[k]; }, 0); }
// The sets that still go with what it has done this turn, and with this one more
function waysLeft(M, did, name) { return M.ways.filter(function(w) { var d = Object.assign({}, did); if (name) d[name] = (d[name] || 0) + 1; return Object.keys(d).every(function(k) { return d[k] <= (w[k] || 0); }); }); }
function sayWay(w) { return sayNames(Object.keys(w).map(function(k) { var n = k.replace(/ \(.*/, ''); return w[k] > 1 ? ['', '', 'two ', 'three ', 'four '][w[k]] + n + 's' : /^[aeiou]/.test(n) ? 'an ' + n : 'a ' + n; })); }
function multiOf(c) {
  var s = c.type === 'ally' && heroOf(c) || shapeOf(c) ? null : statsFor(c), t = s && low(s.multiText || ''), out = {}, m;
  if (!t || (c.multiattack || 1) !== s.multi) return null;
  var W = waysOf(s), has = W && (c.actions || []).map(function(a) { return plainName(a.name); });
  if (W && W.every(function(w) { return Object.keys(w).every(function(k) { return has.indexOf(k) >= 0; }); })) { W.forEach(function(w) { Object.keys(w).forEach(function(k) { out[k] = Math.max(out[k] || 0, w[k]); }); }); return { most: out, only: true, ways: W }; }
  if ((m = /only one of which can be (?:an? |with its )(\w+)/.exec(t))) { out[plainName(m[1])] = 1; return { most: out }; }
  if (/makes \w+ melee attacks\.?$/.test(t)) return { most: {}, melee: true }; // a knight's crossbow isn't part of it
  t = t.replace(/^.*?(frightful presence|horror nimbus if it can)\. /, '').replace(/ it can't make both attacks.*$/, '');
  // "Or the captain makes two ranged attacks with its daggers": a second way to spend the same action
  var ways = t.split(/\. (?:or|alternatively,?) /).map(readSwings); if (ways.some(function(w) { return !w; })) return null;
  var names = Object.keys(ways[0]), have = (c.actions || []).map(function(a) { return plainName(a.name); }), other = ways[1] && Object.keys(ways[1]) || [];
  if (!names.length || !names.concat(other).every(function(n) { return have.indexOf(n) >= 0; })) return null;
  names.concat(other).forEach(function(n) { out[n] = Math.max(ways[0][n] || 0, ways[1] && ways[1][n] || 0); });
  return { most: out, only: true };
}
function readSwings(t) {
  var N = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }, out = {}, m, re = /(one|two|three|four|five|six) (?:ranged attacks |attacks |attack )?with its ([a-z ]+?)(?=,| and |\.|$)|(one) to (\w+)/g;
  if (/ or |place|instead|form|while|replace|can also|if |casts|uses/.test(t)) return null;
  if ((m = /makes (\w+) ([a-z ]+) attacks?\.?$/.exec(t)) && N[m[1]] && !/melee|ranged/.test(m[2])) out[plainName(m[2])] = N[m[1]];
  else while ((m = re.exec(t))) out[plainName(m[2] || m[4])] = N[m[1] || m[3]];
  return out;
}
// How many swings this attack shares its action with
function swingsWith(c, a) {
  var per = attacksPerActionFor(c), M = per > 1 ? multiOf(c) : null, fit = M && M.ways && waysLeft(M, (c.turnUsed || {}).swung || {}, plainName(a.name));
  if (fit && fit.length) return Math.max.apply(null, fit.map(waySize));
  return M && a.name !== 'Grapple' && (M.only && !M.most[plainName(a.name)] || M.melee && !a.melee && (parseInt(a.range, 10) || 5) > 15) ? 1 : per;
}

// ── What the rules say about it ──────────────────────────────
function brokenRules(c, a) {
  var out = [], why = spentWhy(c, a), can = combatantCanAct(c), up = combatants[currentTurn], cost = a.cost || 'action', tu = c.turnUsed || {};
  if (why) out.push(cap(a.name) + (/^used/.test(why) ? ' is ' : ': ') + why + '.');
  if (!combatActive || !up) return out;
  if (!can.ok && !(ethereal(c) && /^Ethereal/.test(a.name))) out.push(c.name + ' is ' + low(can.reason) + ' and can\'t act.');
  if (letsGo(c) && cost === 'action') return out;
  if (cost === 'legendary') { if (up === c) out.push('Legendary actions come at the end of somebody else\'s turn.'); else if (tookLegendary(c)) out.push(c.name + ' took a legendary action just now. The next can come after ' + up.name + '\'s turn.'); return out; }
  if (cost === 'reaction') { if (c.reactionUsed) out.push(c.name + ' has used its reaction. It comes back on its turn.'); return out; }
  if (!theirTurn(c)) { out.push('It\'s ' + up.name + '\'s turn, not ' + c.name + '\'s.'); return out; }
  if (fx(c, 'order') && cost !== 'reaction') out.push(c.name + ' was told to ' + low(ORDERS[fx(c, 'order').effects.order].name) + ' and has to do just that.');
  if (a.spell && !a.again && castingTime(a.name)) out.push(a.name + ' takes ' + castingTime(a.name) + ' to cast.');
  if (a.spell && !a.again && twoSpells(c, a.level || 0, cost)) out.push(twoSpells(c, a.level || 0, cost));
  if (a.withAttacks && (tu.along || {})[a.name]) out.push(c.name + ' has used ' + a.name + ' this turn already.');
  else if (a.withAttacks && !tu.multi && !actionAvailable(c, 'action')) out.push(a.name + ' comes with ' + c.name + '\'s attacks, and the action went to something else.');
  if (cost === 'free' || a.withAttacks || a.flurry && tu.flurry > 0) return out;
  if (cost === 'bonus') { if (tu.bonus) out.push(c.name + ' has used its bonus action.'); return out; }
  var swing = a.kind === 'attack' && !a.forcesSave && !a.spell, per = swing ? swingsWith(c, a) : 1, M = per > 1 && multiOf(c), most = M && M.most[plainName(a.name)], did = (tu.swung || {})[plainName(a.name)] || 0;
  if (per > 1 && tu.attacksMade && M && M.ways && M.ways.length > 1) { if (!waysLeft(M, tu.swung || {}, plainName(a.name)).length) out.push('That isn\'t one multiattack. It\'s ' + M.ways.map(sayWay).join(', or ') + '.'); }
  else if (per > 1 && tu.attacksMade) { if (most && did >= most) out.push('Its multiattack has only ' + (['', 'one', 'two', 'three', 'four', 'five', 'six'][most]) + ' ' + low(a.name) + (most > 1 && !/s$/.test(a.name) ? 's' : '') + '.'); }
  else if (!actionAvailable(c, 'action')) out.push(tu.attacksMade ? c.name + ' has started its multiattack. ' + a.name + ' isn\'t part of it.' : c.name + ' has used its action.');
  return out;
}
// A spell with your bonus action leaves only a cantrip for your action, and the other way round
function twoSpells(c, level, cost) {
  var tu = c.turnUsed || {}; if (!combatActive || cost !== 'action' && cost !== 'bonus') return '';
  if (cost === 'action' && level > 0 && tu.quickSpell) return c.name + ' cast ' + tu.quickSpell + ' as a bonus action. After that only a cantrip fits this turn.';
  if (cost === 'bonus' && tu.bigSpell) return c.name + ' cast ' + tu.bigSpell + ' this turn. A bonus action spell only goes with a cantrip.';
  return '';
}
function noteSpell(c, name, level, cost) { var tu = ensureTurnUsed(c); slayersNear(c, name); if (cost === 'bonus') tu.quickSpell = name; else if (cost === 'action' && level > 0) tu.bigSpell = name; }
// Runs `go` right away when it's all by the book, or after a yes
// `player`: a player asked for it, so the DM allows it or not
function askFair(c, broken, go, no, player) {
  if (!strictCombat || !broken.length || _fairFree === fairNow(c)) return go();
  var done = function(f) { shut('fair-modal'); if (player) dmHolds = 0; if (f) f(); }; if (player) holdOnFor(c.id);
  popup('fair-modal', 420, 3200, '<h3>' + (player ? 'Allow it?' : 'Are you sure?') + '</h3>' + broken.map(function(t) { return '<p class="mt-2">' + esc(t) + '</p>'; }).join('') +
    '<div class="modal-btns"><button class="btn btn-gold" id="fair-yes">' + (player ? 'Allow it' : 'Do it anyway') + '</button><button class="btn btn-ghost" id="fair-no">' + (player ? 'Not this time' : 'Cancel') + '</button>' +
    (combatActive && !player ? '<button class="btn btn-ghost" style="flex:1 0 100%;" id="fair-all">Yes to everything ' + esc(c.name) + ' does this turn</button>' : '') + '</div>', function() { done(no); });
  document.getElementById('fair-yes').onclick = function() { done(go); };
  document.getElementById('fair-no').onclick = function() { done(no); };
  var all = document.getElementById('fair-all'); if (all) all.onclick = function() { _fairFree = fairNow(c); done(go); };
  document.getElementById('fair-yes').focus();
}

// ── What's left this turn, to see and to change ──────────────
// Beside the turn order they open things, like on the phones. In the Act window (`mark`) a tap changes the count.
function turnChips(c, mark) {
  var run = mark ? '' : runStrip(c); if (!combatantCanAct(c).ok) return run || '<div class="c-left">' + esc(turnLeft(c)) + '</div>';
  var tu = c.turnUsed || {}, left = Math.max(0, maxActionsFor(c) - (tu.actions || 0)), per = attacksPerActionFor(c), ft = feetLeft(c);
  var chip = function(k, name, small, on) { return '<button class="t-chip' + (on ? '' : ' spent') + '" onclick="' + (mark ? 'flipUse(' + c.id + ',\'' + k + '\')' : k === 'move' ? 'showReach(' + c.id + ')' : 'dmOpenActMenu(' + c.id + ')') + '"' + (mark ? ' title="' + (on ? 'Mark it as used' : 'Give it back') + '"' : '') + '><b>' + name + '</b><small>' + small + '</small></button>'; };
  return run + '<div class="t-chips">' + chip('action', 'Action', tu.rays && tu.rays.left > 0 ? tu.rays.left + ' more ray' + (tu.rays.left > 1 ? 's' : '') : tu.attacksMade && left ? per - tu.attacksMade + (per - tu.attacksMade === 1 ? ' attack' : ' attacks') : left > 1 ? left + ' left' : left ? 'ready' : 'used', left || tu.rays && tu.rays.left > 0) +
    chip('bonus', 'Bonus', tu.flurry > 0 ? tu.flurry + (tu.flurry > 1 ? ' strikes' : ' strike') : tu.bonus ? 'used' : 'ready', !tu.bonus || tu.flurry > 0) + chip('move', 'Move', ft >= 5 ? ft + ' ft' : 'used', ft >= 5) + chip('reaction', 'Reaction', c.reactionUsed ? 'used' : 'ready', !c.reactionUsed) + '</div>';
}
// Light up where it can still get to, for a few seconds
var reachShown = null;
function showReach(id) {
  var at = mapState.tokens[id]; if (!at) return; if (reachShown) clearTimeout(reachShown.t);
  reachShown = { ways: dragReach(id, at), t: setTimeout(function() { reachShown = null; renderMap(); }, 5000) }; renderMap();
  showToast(feetLeft(byId(id)) >= 5 ? 'Drag ' + byId(id).name + ' on the map' : byId(id).name + ' has no movement left', 'info');
}
function feetLeft(c) { return Math.max(0, Math.floor((combatantSpeedFt(c, heroBaseSpeed(c)) * dashFactor(c) - ((c.turnUsed || {}).movedFt || 0)) / 5) * 5); }
// A tap on a chip: something happened at the table that the app didn't see
function flipUse(id, k) {
  var c = byId(id); if (!c) return; var tu = ensureTurnUsed(c); snapshotBeforeAction('changing what ' + c.name + ' has left');
  if (k === 'action') { if (tu.actions < maxActionsFor(c)) tu.actions++; else tu.actions = Math.max(0, maxActionsFor(c) - 1); tu.attacksMade = 0; delete tu.swung; }
  else if (k === 'bonus') tu.bonus = !tu.bonus;
  else if (k === 'reaction') c.reactionUsed = !c.reactionUsed;
  else tu.movedFt = feetLeft(c) >= 5 ? combatantSpeedFt(c, heroBaseSpeed(c)) * dashFactor(c) : 0;
  renderCombatants(); syncCombatState(); if (document.getElementById('dm-act-modal')) dmOpenActMenu(id);
}

// ── Dragging somebody across the map ─────────────────────────
// Creatures that go together may all walk before the first one's turn is over
function walksNow(c) { return theirTurn(c) || packOf(combatants[currentTurn]).indexOf(c) > 0; }
function earlyFeet(c) { return c.early && c.early.r === round ? c.early.ft : 0; }
function dragFeet(c) { return combatants[currentTurn] === c || c.owner ? feetLeft(c) : Math.max(0, combatantSpeedFt(c, heroBaseSpeed(c)) - earlyFeet(c)); }
// Squares it can still get to, shown while it's being dragged
function dragReach(id, from) { var c = byId(id); if (c && combatActive && slipNow(c)) return walkFrom(mapState, from, slipNow(c), whoWalks(c), combatants); return combatActive && c && c.hp > 0 && !c.willBlink && walksNow(c) ? walkFrom(mapState, from, dragFeet(c), whoWalks(c), combatants) : null; }
function fairDrag(c, from, to, go, back) {
  if (!combatActive || !combatants[currentTurn] || c.hp <= 0 || c.willBlink || ethereal(c)) return go();
  if (slipNow(c)) { if (walkFrom(mapState, from, slipNow(c), whoWalks(c), combatants)[to.x + ',' + to.y] !== undefined) { c.slip.used = true; return go(); } }
  var slip = slipNow(c), mine = walksNow(c), left = dragFeet(c), ways = walkFrom(mapState, from, 1e9, whoWalks(c), combatants), ft = ways[to.x + ',' + to.y], shutOff = ft === undefined; if (shutOff) ft = dmDistFt(from, to);
  var broken = slip ? ['That\'s further than the ' + slip + ' ft ' + c.name + ' may go now.'] : !mine ? ['It\'s ' + combatants[currentTurn].name + '\'s turn, not ' + c.name + '\'s.'] : combatantSpeedFt(c, heroBaseSpeed(c)) <= 0 ? [c.name + ' can\'t move right now.'] : shutOff ? ['There\'s no way for ' + c.name + ' to walk there.'] : ft > left ? ['That\'s ' + ft + ' ft' + (slowOnWay(mapState, from, to, whoWalks(c), combatants) ? ' with the slow ground' : '') + ' and ' + c.name + ' has ' + left + ' ft left.'] : [];
  if (tooScared(c, from, to)) broken.push(tooScared(c, from, to));
  askFair(c, broken, function() {
    if (mine && !(combatants[currentTurn] === c || c.owner)) c.early = { r: round, ft: earlyFeet(c) + ft }; else if (mine) { var tu = ensureTurnUsed(c); tu.movedFt = (tu.movedFt || 0) + ft; }
    renderCombatants(); go();
  }, back);
}
