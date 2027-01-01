// ============================================================
// WHEN A HERO DIES. pc.dead stays with the hero until somebody brings them back, fight or no fight:
// { id, at: the clock, round, by: who did it, brain: true when there is no brain left }
// ============================================================
// Whose player is at the table tonight. `pc.missing` is set from the hero's card, and nothing waits for them
function hereHeroes() { var l = aliveHeroes().filter(function(p) { return !p.missing; }); return l.length ? l : aliveHeroes(); }
function heroMissing(id, gone) {
  var pc = party.find(function(p) { return p.id === id; }), c = pc && combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); if (!pc) return;
  var playing = combatants.some(function(x) { return x.type === 'ally' && x !== c; });
  if (gone && c) removeCombatant(c.id); else snapshotBeforeAction(pc.name + (gone ? ' sitting out' : ' joining in'));
  if (gone) pc.missing = true; else delete pc.missing;
  savePartyStorage(); renderParty(); renderXP(); renderCombatants(); if (window.cloudSaveNow) cloudSaveNow();
  if (!gone && playing && !c && !pc.dead) return addPCToInitiative(id);
  showToast(pc.name + (gone ? ' sits this one out. Nothing waits for them, and they rest along with the others' : ' is back'), 'success');
}
function aliveHeroes() { return party.filter(function(p) { return !p.dead; }); }
// Whatever killed them, it's written down here. While a player may still answer the hit (Shield), nobody is dead yet
function tidyDead() {
  combatants.forEach(function(c) {
    var pc = heroOf(c); if (!pc || window.pendingReaction && pendingReaction.targetId === c.id) return;
    if (c.isDead && !pc.dead) {
      pc.dead = { id: uniqueId(), at: worldTotalHours, round: combatActive ? round : 0, by: c.hurtLast || '' }; if (c.noBrain) pc.dead.brain = true;
      c.hp = 0; c.tempHp = 0; c.conditions = []; c.condMeta = {}; c.deathFail = 0; c.deathSuccess = 0; delete c.readied; delete c.noBrain;
    } else if (!c.isDead && pc.dead) delete pc.dead;
  });
}
function killerName(n) { var b = baseCreatureName(n); return knownMonster(b) ? anA(low(b)) : n; } // "a mind flayer", but "Lord Vask"
var DEAD_SPELLS = [['Revivify', 1 / 60, 'a minute'], ['Raise Dead', 240, 'ten days'], ['Reincarnate', 240, 'ten days'], ['Resurrection', 876000, 'a hundred years'], ['True Resurrection', 1752000, 'two hundred years']];
// Why this spell comes too late, or can't mend what's missing. '' = it works
function pastSaving(pc, name) {
  var D = pc && pc.dead, s = DEAD_SPELLS.find(function(x) { return low(x[0]) === low(name); }); if (!D || !s) return '';
  if (D.brain && /^(revivify|raise dead)$/i.test(name)) return pc.name + '\'s brain is gone. That takes Resurrection';
  var late = worldTotalHours - D.at > s[1] + 0.001 || s[1] < 1 && combatActive && D.round && round - D.round > 10;
  return late ? 'Too late. ' + s[0] + ' works within ' + s[2] : '';
}
function raise(t, hp, name, weak) {
  if (!t.isDead && !(t.type !== 'ally' && t.hp <= 0)) return { no: t.name + ' isn\'t dead' };
  var no = pastSaving(heroOf(t), name || ''); if (no) return { no: no };
  comeBack(t, hp, weak); return 'alive again';
}
function comeBack(t, hp, weak) {
  t.isDead = false; t.hp = 0; t.deathFail = 0; t.deathSuccess = 0; healCreature(t, hp); if (weak) giveEffect(t, 'Back from the dead', 900000, { attack: -4, save: -4, check: -4 });
  if (heroOf(t)) remember('scene', { text: t.name + ' came back from the dead' });
}
// Each long rest takes the edge off
function lessPale(list) {
  return (list || []).filter(function(b) { var e = b.effects || {}; if (!e.check) return true; e.check++; e.attack = e.save = e.check; return e.check < 0; });
}

// ── For the player ───────────────────────────────────────────
// What can still be done, and which friend can do it
function deadForPlayers(pc) {
  var D = pc.dead, open = DEAD_SPELLS.filter(function(s) { return !pastSaving(pc, s[0]); }).map(function(s) { return s[0]; }), can = null;
  aliveHeroes().forEach(function(p) { heroSpells(p).forEach(function(s) { if (!can && open.indexOf(s.name) >= 0) can = p.name + ' knows ' + s.name + '.'; }); });
  var says = open[0] === 'Revivify' ? 'Revivify can bring you back, but only within a minute. After that it takes Raise Dead, within ten days.' :
    D.brain && open.length ? 'Your brain is gone, so it takes ' + (open[0] === 'Reincarnate' ? 'Reincarnate or ' : '') + 'Resurrection to bring you back.' :
    open[0] === 'Raise Dead' ? 'Raise Dead can bring you back, for another ' + nOf(Math.max(1, Math.ceil((240 - worldTotalHours + D.at) / 24)), 'day') + '.' : 'It takes Resurrection to bring you back now.';
  return { id: D.id, by: D.by || '', says: says + (can ? ' ' + can : '') };
}
function nOf(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
// The dead write and trade, but they don't act
var DEAD_CANT = /^(move|action|castSpell|endTurn|deathSave|toggleFeature|useItem|usePower|standUp|help|ready|wrestle|steady|douse|door|thing|swing|counter|reaction|smite|inspire|changeBack|initiative|study|attune|pickupLoot|levelUp)$/;
function deadAsks(req) {
  if (!DEAD_CANT.test(req.type)) return false; var c = combatants.find(function(x) { return x.id === req.combatantId; }), pc = c ? heroOf(c) : party.find(function(p) { return String(p.id) === String(req.pcId) || 'pc:' + p.id === req.combatantId; });
  return !!(pc && pc.dead && (!c || c.isDead));
}

// ── For the DM ───────────────────────────────────────────────
function askBack(id) {
  var pc = party.find(function(p) { return p.id === id; }); if (!pc || !pc.dead) return;
  var way = function(go, name, small) { return '<div class="item-row"><div class="grow"><b>' + name + '</b><div class="dim">' + small + '</div></div><button class="btn btn-ghost btn-sm" onclick="' + go + '">Do it</button></div>'; }, things = (pc.inventory || []).length || pc.gold;
  popup('back-modal', 480, 2500, '<h3>' + esc(pc.name) + ' is dead</h3><p class="note">Killed' + (pc.dead.by ? ' by ' + esc(pc.dead.by) : '') + ' on day ' + (Math.floor(pc.dead.at / 24) + 1) + '. A spell cast on a phone brings them back by itself. Here you decide.</p>' +
    way('bringBack(' + id + ',1)', 'Back with 1 HP', 'Like Revivify') +
    way('bringBack(' + id + ',1,1)', 'Back with 1 HP, but weak', 'Like Raise Dead: 4 less on attacks, saves and checks. Every long rest takes one off') +
    way('bringBack(' + id + ',999)', 'Back with all their HP', 'Like Reincarnate, a bargain with a god, or because you say so') +
    (things ? way('leaveThings(' + id + ')', 'Hand their things to the party', 'Everything goes in the shared bag' + (pc.gold ? ', and the gold is split' : '')) : '') +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'back-modal\')">Close</button></div>');
}
function bringBack(id, hp, weak) {
  var pc = party.find(function(p) { return p.id === id; }); shut('back-modal'); if (!pc || !pc.dead) return;
  snapshotBeforeAction('bringing ' + pc.name + ' back', true);
  var c = combatants.find(function(x) { return heroOf(x) === pc; }), run = function() { c = combatants.find(function(x) { return heroOf(x) === pc; }); if (c) comeBack(c, hp, weak); };
  if (c) run(); else if (!combatActive) withHeroes(run); else { delete pc.dead; pc.currentHp = Math.min(hp, pc.maxhp); remember('scene', { text: pc.name + ' came back from the dead' }); }
  tidyDead(); logCombat(pc.name + ' is alive again', 'heal'); savePartyStorage(); renderCombatants(); renderParty(); renderMap(); syncCombatState(); showToast(pc.name + ' is alive again', 'success');
}
function leaveThings(id) {
  var pc = party.find(function(p) { return p.id === id; }), heirs = aliveHeroes(); if (!pc || !isSure('Put everything ' + pc.name + ' carried in the shared bag?', 'Hand it over', function() { leaveThings(id); })) return;
  snapshotBeforeAction('handing out ' + pc.name + '\'s things'); (pc.inventory || []).forEach(stashIt); pc.inventory = [];
  var gold = parseInt(pc.gold, 10) || 0, each = heirs.length ? Math.floor(gold / heirs.length) : 0; if (each) { heirs.forEach(function(p, i) { p.gold = (parseInt(p.gold, 10) || 0) + each + (i < gold % heirs.length ? 1 : 0); }); pc.gold = 0; }
  shut('back-modal'); recomputePcCombat(pc); savePartyStorage(); savePartyInventory(); renderParty(); renderPartyInventory(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); showToast('It\'s all in the shared bag' + (each ? ', and the gold is split' : ''), 'success');
}

// ── Nobody left standing ─────────────────────────────────────
// The hardest moment there is for a DM, so here are three ways the story can go on
function partyDown() {
  var us = combatants.filter(function(c) { return c.type === 'ally'; });
  return combatActive && us.some(heroOf) && us.every(function(c) { return c.hp <= 0; }) && combatants.some(function(c) { return c.type === 'enemy' && c.hp > 0 && !lurks(c); });
}
function askWipe() {
  var some = combatants.some(function(c) { return heroOf(c) && !c.isDead; }), way = function(k, name, small) { return '<div class="item-row"><div class="grow"><b>' + name + '</b><div class="dim">' + small + '</div></div><button class="btn btn-ghost btn-sm" onclick="wipeEnd(\'' + k + '\')">Do it</button></div>'; };
  popup('wipe-modal', 500, 2500, some ? '<h3>Nobody is left standing</h3><p class="note">Next turn goes on with the death saves. Or the fight ends here, and everyone who isn\'t dead wakes up with 1 HP a few hours later.</p>' +
    way('taken', 'They wake up as prisoners', 'Tied up, and the enemy wants something from them') + way('left', 'They\'re left for dead', 'Same spot, hours later. The enemy got what it came for') + way('found', 'Somebody found them', 'A stranger dragged them out. You get to say who') +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'wipe-modal\')">Play on</button></div>' :
    '<h3>Everyone is dead</h3><p class="note">If this isn\'t how it ends, any hero can be brought back from their card on the Party page.</p><div class="modal-btns"><button class="btn btn-gold" onclick="shut(\'wipe-modal\');endCombat()">End the fight</button><button class="btn btn-ghost" onclick="shut(\'wipe-modal\')">Not yet</button></div>');
}
function wipeEnd(k) {
  shut('wipe-modal'); if (!partyDown()) return; snapshotBeforeAction('how the fight ended', true);
  var foes = combatants.filter(function(c) { return c.type === 'enemy' && c.hp > 0 && !lurks(c); }), who = sayWho(foes, true), hours = 1 + Math.floor(Math.random() * 4), gone = combatants.filter(function(c) { return c.type === 'enemy' && !lurks(c); });
  forgetAsking(gone); closeFight(); renderCombatants(); // the recap has to see that this one was lost
  combatants = combatants.filter(function(c) { return gone.indexOf(c) < 0; });
  combatants.forEach(function(c) {
    if (c.type !== 'ally' || c.isDead) return; c.conditions = c.conditions.filter(function(x) { return LASTING.indexOf(x) >= 0 || x === 'Stunned' && noMind(c); }); c.deathFail = 0; c.deathSuccess = 0; c.hp = 1;
  });
  passTime(hours * 60, { inside: true, hush: true, why: 'The party lay there for ' + nOf(hours, 'hour') });
  remember('scene', { text: k === 'taken' ? 'You woke up as prisoners of ' + who : k === 'left' ? 'You woke up hours later where you fell. The enemy was gone' : 'You woke up hours later. Somebody had found you' });
  logCombat('Everyone woke up ' + nOf(hours, 'hour') + ' later', 'info'); savePartyStorage(); renderCombatants(); renderParty(); renderMap(); syncCombatState(); if (window.cloudSaveNow) window.cloudSaveNow();
  if (k === 'found') openSomebody('healer'); else showToast('It\'s ' + nOf(hours, 'hour') + ' later. Everyone who lived has 1 HP.' + (k === 'taken' ? ' Change map when you know where they\'re kept.' : ''), 'info', 9000);
}
