// ═══════════════════════════════════════════════════════════
//  COMPANIONS: a wolf, a familiar, a hired guard, a knight they freed
//  `pc.pets` keeps them with the hero: { id, name, base, hp, maxHp, c (what makes it this one), home, dead }.
//  In the turn order they're `c.pet = id` with the hero as `c.owner`, so they act on the hero's turn, from that phone
// ═══════════════════════════════════════════════════════════

var PET_PASSING = ['id', 'init', 'hp', 'name', 'type', 'owner', 'pet', 'hidden', 'conditions', 'condMeta', 'turnUsed', 'buffs', 'concentrating', 'tempHp', 'surprised', 'awake', 'early', 'now', 'readied', 'reactionUsed', 'hurtBy', 'hurtLast', 'used', 'castUsed', 'isDead', 'deathFail', 'deathSuccess', 'summoned', 'passing', 'knownDefs', 'defsKnown', 'flung', 'blinked'];
function petKeep(c) { var o = JSON.parse(JSON.stringify(c)); PET_PASSING.forEach(function(k) { delete o[k]; }); return o; }
function petOf(c) { for (var i = 0; i < party.length; i++) { var p = (party[i].pets || []).find(function(x) { return x.id === c.pet; }); if (p) return { pc: party[i], p: p }; } return null; }
function bond(pc, c, more) {
  if (c.base && !c.look && low(baseCreatureName(c.name)) !== low(c.base)) c.look = c.base; // "Fang" still has to look like a wolf on the TV
  var p = Object.assign({ id: uniqueId(), name: c.name, base: c.base || '', hp: c.hp, maxHp: c.maxHp, c: petKeep(c) }, more);
  (pc.pets = pc.pets || []).push(p); c.pet = p.id; c.owner = pc.name; c.type = 'ally'; return p;
}
function unbond(c) { var x = c.pet && petOf(c); if (x) x.pc.pets = x.pc.pets.filter(function(p) { return p !== x.p; }); delete c.pet; if (x) trainPet(x.pc, c); }

// A Beast Master's animal: it fights with their proficiency on top, and has four HP for each ranger level if that's more
function trainPet(pc, c) {
  var lv = classLv(pc, 'Ranger'), mine = lv >= 3 && /beast/i.test(subOf(pc, 'Ranger') || '') && /^beast/i.test(kindOf(c) || '') && !c.summoned && (pc.pets || []).find(function(p) { return !p.dead && !p.home && !p.spell && /^beast/i.test((p.c || {}).creatureType || ''); });
  var want = mine && mine.id === c.pet ? getProfBonus(pc.level) : 0, d = want - (c.trained || 0);
  if (d) {
    c.ac = (parseInt(c.ac) || 10) + d; c.trained = want;
    (c.actions || []).forEach(function(a) { if (a.bonus === undefined || a.forcesSave) return; a.bonus = (parseInt(a.bonus) || 0) + d; a.dice = plusDice(a.dice, d); });
  }
  if (want && c.maxHp < lv * 4) { var up = lv * 4 - c.maxHp; c.maxHp += up; if (c.hp > 0) c.hp += up; }
}
function plusDice(dice, n) { // "2d4+2" and 3 more is "2d4+5"
  var m = /^(.*?\d+d\d+)\s*([+-]\s*\d+)?$/.exec(String(dice || '').trim()); if (!m) return dice;
  var t = (parseInt((m[2] || '0').replace(/\s/g, '')) || 0) + n; return m[1] + (t > 0 ? '+' + t : t < 0 ? t : '');
}
// Before every redraw: they come along with their hero, leave with them, and their wounds are remembered
function tidyPets() {
  if (combatants.some(function(c) { return c.passing; })) return; // heroes stepping in for a moment
  var inOrder = function(pc) { return combatants.find(function(c) { return c.type === 'ally' && !c.owner && c.name === pc.name; }); };
  var cur = combatActive ? combatants[currentTurn] : null, lost = combatants.filter(function(c) { if (!c.pet) return false; var x = petOf(c); return !x || x.p.home || !inOrder(x.pc); });
  lost.forEach(function(c) { var x = petOf(c); if (x) petNote(x.p, c); }); if (lost.length) sendHome(lost, '', true);
  party.forEach(function(pc) {
    var o = (pc.pets || []).length && inOrder(pc); if (!o) return;
    pc.pets.forEach(function(p) {
      var m = combatants.find(function(c) { return c.pet === p.id; });
      if (m) petNote(p, m); else if (!p.home && !p.dead) {
        m = Object.assign({ conditions: [] }, JSON.parse(JSON.stringify(p.c || {})), { id: uniqueId(), pet: p.id, type: 'ally', owner: pc.name, name: numberedName(p.name), base: p.base, hp: p.hp, maxHp: p.maxHp, init: null });
        if (p.spell) m.summoned = { by: pc.name, spell: p.spell, stays: true };
        combatants.push(m); var at = mapState.tokens && mapState.tokens[o.id], spot = at && freeNear(at, m, o); if (spot) mapState.tokens[m.id] = spot;
      } else return;
      trainPet(pc, m); petNote(p, m);
      if (m.init === o.init || m === cur) return;
      m.init = o.init; combatants.splice(combatants.indexOf(m), 1); combatants.splice(combatants.indexOf(o) + 1, 0, m);
    });
  });
  if (cur) { var i = combatants.indexOf(cur); if (i >= 0) currentTurn = i; }
}
function petNote(p, c) { p.hp = c.hp; p.maxHp = c.maxHp; if (c.isDead) p.dead = true; else delete p.dead; }
function restPets() { party.forEach(function(pc) { (pc.pets || []).forEach(function(p) { if (!p.dead) p.hp = p.maxHp; }); }); }

// From a creature's row: whose side it's on, and who runs it when that's the heroes'
function askRuns(id) {
  var c = byId(id); if (!c) return;
  var on = function(k) { return c.type !== 'ally' ? k === c.type : k === (c.owner || 'me'); }, chip = function(k, t, go) { return '<button class="chip" aria-pressed="' + on(k) + '" onclick="' + go + '">' + esc(t) + '</button>'; };
  popup('runs-modal', 440, 2550, '<h3>Whose side is ' + esc(c.name) + ' on?</h3><div class="chips">' + chip('enemy', 'Against the heroes', 'takeSide(' + id + ',\'enemy\')') + chip('neutral', 'Nobody\'s', 'takeSide(' + id + ',\'neutral\')') + '</div>' + (c.type === 'neutral' ? '<p class="note mt-2">' + esc(c.name) + ' watches, and takes no turns in a fight.</p>' : '') +
    '<div class="act-head mt-3">With the heroes, and run by</div><div class="chips">' + chip('me', 'Me', 'takeSide(' + id + ',\'ally\')') + aliveHeroes().map(function(p) { return chip(p.name, p.name, 'runsIt(' + id + ',' + p.id + ')'); }).join('') + '</div>' +
    (c.type === 'enemy' && !noXP && !c._xpBanked && combatantXP(c) ? '<label class="eve-who mt-3"><input type="checkbox" id="runs-xp" checked><span>It counts as beaten<small>' + combatantXP(c) + ' XP, for talking it round.</small></span></label>' : '') +
    (party.length ? '<p class="note mt-2">When a hero runs it, it acts on their turn, from their phone, and stays with them after the fight.</p>' : '') + '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'runs-modal\')">Cancel</button></div>');
}
function runsIt(id, pcId) {
  var c = byId(id), pc = party.find(function(p) { return p.id === pcId; }), was = c && c.type; if (!c || !pc || pc.name === c.owner) { shut('runs-modal'); return; }
  snapshotBeforeAction(c.name + ' joining ' + pc.name); unbond(c); delete c.summoned; delete c.hidden; bond(pc, c); talkedRound(c, was); shut('runs-modal'); sortInitiative(); logCombat(c.name + ' joined ' + pc.name, 'info');
  petsDone(); showToast(pc.name + ' runs ' + c.name + ' now', 'success');
}
// An enemy that's been talked round is worth as much as one that's been beaten, once
function talkedRound(c, was) {
  var t = document.getElementById('runs-xp'); if (was !== 'enemy' || c.type === 'enemy' || !t || !t.checked || c._xpBanked) return; c._xpBanked = true; bankMonsterXP(c);
}
// Somebody is bribed, betrayed, talked round or has had enough
function takeSide(id, side) {
  var c = byId(id), was = c && c.type, had = c && c.owner; if (!c || was === side && !had) { shut('runs-modal'); return; }
  snapshotBeforeAction(c.name + ' changing sides'); unbond(c); delete c.owner; delete c.summoned; c.type = side; talkedRound(c, was); shut('runs-modal');
  var said = was === side ? '' : side === 'ally' ? c.name + ' is on your side now' : side === 'enemy' ? c.name + (was === 'ally' ? ' turned on you' : ' is against you now') : was === 'enemy' ? c.name + ' stopped fighting you' : c.name + ' left your side';
  if (said && !c.hidden) { logCombat(said, 'round'); if (isNamed(c)) remember('scene', { text: said }); }
  sortInitiative(); petsDone(); showToast(said || 'You run ' + c.name + ' again', 'success');
}
// "Corwin Hask" or "Goblin 3"? Only somebody with a name of their own is worth a line in the recap
function isNamed(c) { var n = low(baseCreatureName(c.name)); return !knownMonster(n) || !!c.base && low(c.base) !== n; }
function petsDone() { savePartyStorage(); renderCombatants(); renderParty(); refreshMapRoster(); syncCombatState(); if (window.cloudSaveNow) window.cloudSaveNow(); }

// From a hero's card
function openPets(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }); if (!pc) return; var l = pc.pets || [];
  popup('pets-modal', 480, 2500, '<h3>Who travels with ' + esc(pc.name) + '</h3>' + (l.length ? '' : '<p class="note">Nobody yet. A wolf, an owl, a hired guard: ' + esc(pc.name) + '\'s player runs them from their phone, on their own turn.</p>') +
    l.map(function(p) { return '<div class="item-row"><div class="grow"><b class="name">' + esc(p.name) + '</b><div class="note">' + (p.base && low(p.base) !== low(p.name) ? esc(p.base) + ', ' : '') + (p.dead ? '<span class="foe">dead</span>' : p.hp + ' of ' + p.maxHp + ' HP' + (p.home ? ', staying behind' : '') + ((combatants.find(function(c) { return c.pet === p.id; }) || p.c || {}).trained ? ', trained by a Beast Master' : '')) + '</div></div>' +
      (p.dead ? '<button class="btn btn-ghost btn-sm" onclick="petDo(' + pcId + ',' + p.id + ',\'back\')">Bring back</button>' : '<button class="btn btn-ghost btn-sm" onclick="petDo(' + pcId + ',' + p.id + ',\'home\')">' + (p.home ? 'Bring along' : 'Leave behind') + '</button>') +
      '<button class="btn btn-ghost btn-sm" onclick="petDo(' + pcId + ',' + p.id + ',\'gone\')">Say goodbye</button></div>'; }).join('') +
    '<div class="fold-row mt-3" style="align-items:flex-end;"><div class="field-group" style="flex:1;"><label for="pet-what">What is it</label><input id="pet-what" list="all-monsters-datalist" autocomplete="off" placeholder="Wolf"></div><div class="field-group" style="flex:1;"><label for="pet-name">Its name (if you like)</label><input id="pet-name" maxlength="40" placeholder="Fang" onkeydown="if(event.key===\'Enter\')addPet(' + pcId + ')"></div><button class="btn btn-gold" onclick="addPet(' + pcId + ')">Add</button></div>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'pets-modal\')">Close</button></div>');
}
function addPet(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }), el = document.getElementById('pet-what'), what = el.value.trim(), name = document.getElementById('pet-name').value.trim(); if (!pc) return;
  if (!what) { fillIn(el, 'What kind of creature?'); return; }
  var k = knownMonster(what), c = { name: name || (k ? k.name : what), base: k ? k.name : '', conditions: [] }; if (k) learnStats(c);
  c.hp = c.maxHp = (k && k.hp) || 10; c.ac = (k && k.ac) || 12; if (k && !c.creatureType) c.creatureType = (statsFor(c) || {}).type; if (!(c.actions || []).length) c.actions = [improvisedAttackFor(what, '1/4')];
  snapshotBeforeAction('adding ' + c.name); bond(pc, c); petsDone(); openPets(pcId);
  showToast(c.name + ' travels with ' + pc.name + ' now' + (k ? '' : '. We don\'t know that creature, so check its numbers in the turn order'), 'success');
}
function petDo(pcId, id, what) {
  var pc = party.find(function(p) { return p.id === pcId; }), p = pc && (pc.pets || []).find(function(x) { return x.id === id; }); if (!p) return;
  if (what === 'gone' && !isSure('Say goodbye to ' + p.name + '?', 'Goodbye', function() { petDo(pcId, id, 'gone'); })) return;
  snapshotBeforeAction(what === 'gone' ? 'saying goodbye to ' + p.name : 'changing who comes along');
  if (what === 'gone') pc.pets = pc.pets.filter(function(x) { return x !== p; }); else if (what === 'home') { if (p.home) delete p.home; else p.home = true; } else { delete p.dead; p.hp = Math.max(1, p.hp); var c = combatants.find(function(x) { return x.pet === id; }); if (c) { c.isDead = false; c.deathFail = c.deathSuccess = 0; c.hp = p.hp; } }
  petsDone(); openPets(pcId);
}
