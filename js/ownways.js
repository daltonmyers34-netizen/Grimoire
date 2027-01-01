// ============================================================
// WHAT MONSTERS CAN DO THAT ISN'T AN ATTACK OR A SPELL: turn invisible, teleport, heal by touch, reel people in,
// call bats. The stat blocks only describe these; ownWay() makes them happen (from dmUseOther), by the action's
// name. Anything not in here shows its text and leaves the rest to the DM.
// ============================================================
var OWN_WAYS = {
  'Invisibility': vanish, 'Superior Invisibility': vanish, 'Invisible Passage': vanish,
  'Teleport': function(c) { c.willBlink = true; return 'Drag ' + c.name + ' to where it appears'; },
  'Cantrip': function(c) { return nowCast(c, 'Pick the cantrip. It\'s paid for'); }, 'Cast a Spell': function(c) { return nowCast(c, 'Pick the spell. The action is paid for, the slot isn\'t'); },
  'Change Shape': otherFace, 'Illusory Appearance': otherFace,
  'Etherealness': slipOut, 'Ethereal Jaunt': slipOut, 'Ethereal Stride': slipOut,
  'Move': function(c) { return maySlip(c, /Tarrasque/.test(statsName(c) || c.name) ? 0.5 : 1); },
  'Whirlwind of Sand': function(c) { c.slip = { ft: 60, at: turnStamp() }; return 'Drag ' + c.name + ' up to 60 ft. Nobody gets a swing at it'; },
  'Reel': function(c) {
    var got = combatants.slice().sort(function(x, y) { return apartFt(c, x) - apartFt(c, y); }).filter(function(t) { return hasCond(t, 'Grappled') && ((t.condMeta || {}).Grappled || {}).by === c.id && dragIn(c, t, 25); });
    if (got.length) logCombat(cap(sayNames(got.map(function(t) { return t.name; }))) + (got.length > 1 ? ' were' : ' was') + ' dragged closer', 'info'); return got.length ? sayNames(got.map(function(t) { return t.name; })) + (got.length > 1 ? ' are' : ' is') + ' reeled in' : 'Nobody is in its grip who could come closer';
  },
  'Phantasms': function(c) { SPELL_GIVES['mirror image'](c, {}); return 'There are four of them now'; },
  'Haste': function(c) { giveEffect(c, 'Haste', 2, { ac: 2, saveEdge: 'dex' }); return c.name + ' speeds up. It can slam as a bonus action until the end of its next turn'; },
  'Enlarge': function(c) { giveEffect(c, 'Enlarged', 10, { extraDamageOnHit: '1d8', extraDamageType: '', weapon: true, edge: 'str', saveEdge: 'str' }); return c.name + ' is twice as big'; },
  'Leadership': function(c) {
    var near = sideNear(c, 30, true).filter(function(t) { return t !== c; }); near.forEach(function(t) { sufferCondition(t, 'Blessed', { duration: 10 }); });
    return near.length ? sayWho(near) + ' add a d4 to attacks and saves for a minute' : 'Nobody on its side is close enough to hear';
  },
  'Channel Negative Energy': function(c) { var all = combatants.filter(function(t) { return t !== c && t.hp > 0 && within(c, t, 60); }); all.forEach(function(t) { giveEffect(t, 'Negative Energy', 1, { noHeal: true }); }); return all.length ? 'Nobody within 60 ft can heal for a round' : 'Nobody is near enough'; },
  'Darkness Aura': function(c) { return cloud(c, 'Darkness', 15, true); },
  'Ink Cloud': function(c, a) { return cloud(c, 'Fog Cloud', /Giant/.test(statsName(c) || '') ? 20 : 5, false); },
  'Healing Touch': { who: 'friend', ft: 5, does: function(c, t, n) { var got = healCreature(t, n); ['Cursed', 'Diseased', 'Poisoned', 'Blinded', 'Deafened'].forEach(function(k) { if (hasCond(t, k)) dropCond(t, k); }); return t.name + ' gets ' + got + ' HP back'; } },
  'Shimmering Shield': { who: 'friend', ft: 60, does: function(c, t) { giveEffect(t, 'Shimmering Shield', 2, { ac: 2 }); return t.name + ' has +2 AC'; } },
  'Heal Self': function(c, a, n) { return c.name + ' gets ' + healCreature(c, n) + ' HP back'; },
  'Psychic Drain': { who: 'charmed', ft: 1000, does: function(c, t, n) { var d = applyDamageWithDefenses(t, n, 'psychic'), had; applyHpDamage(t, d.taken, {}); had = healCreature(c, d.taken); return t.name + ' takes ' + d.taken + ' psychic' + (had ? ', and ' + c.name + ' gets ' + had + ' HP back' : ''); } },
  'Create Specter': function(c) { return bringHelp(c, 'Specter', 1); },
  'Children of the Night': { pick: ['Bat Swarm', 'Rat Swarm', 'Wolf'], dice: { Wolf: '3d6', other: '2d4' } },
  'Animate Trees': { pick: ['Treant'], dice: { other: '2' }, as: 'Animated Tree', only: /Slam/ }
};
// A hag's illusion, a dragon or a deva walking around as somebody: a name and a look (js/disguise.js)
function otherFace(c) { if (c.mask) { dropMask(c, true); entrance = { id: c.id, n: uniqueId() }; return c.name + ' is itself again'; } setTimeout(function() { askMask(c.id); }, 0); return ''; }
function turnStamp() { return round + '|' + currentTurn; }
function within(a, b, ft) { var p = mapState.tokens[a.id], q = mapState.tokens[b.id]; return !p || !q || gapFt(p, q) <= ft; }
function sideNear(c, ft, same) { return combatants.filter(function(t) { return t.hp > 0 && !outOfPlay(t) && (t.type === c.type) === same && within(c, t, ft); }); }
function vanish(c, a) {
  var text = textOfWay(c, a), held = /concentrat/i.test(text); if (held) startConcentrating(c, 'Invisibility');
  return sufferCondition(c, 'Invisible', { link: { caster: c.name, spell: 'Invisibility' } }) ? c.name + ' is gone from sight until it attacks' : '';
}
// Into the Ethereal Plane, and out again with the same button. Nobody can reach them there, and they can walk where they like
function ethereal(c) { return hasCond(c, 'Away') && !!((c.condMeta || {}).Away || {}).ether; }
function slipOut(c) {
  if (ethereal(c)) { dropCond(c, 'Away'); return c.name + ' is back'; }
  sufferCondition(c, 'Away', { keep: true }); c.condMeta.Away = { ether: true }; return c.name + ' is in the Ethereal Plane. Nobody can touch it, and the same button brings it back';
}
// A walk outside its own turn (a vampire's or a mummy lord's), without anybody getting a swing at it
function maySlip(c, part) { var ft = Math.floor(combatantSpeedFt(c, heroBaseSpeed(c)) * part / 5) * 5; c.slip = { ft: ft, at: turnStamp() }; return 'Drag ' + c.name + ' up to ' + ft + ' ft. Nobody gets a swing at it'; }
function slipNow(c) { return c.slip && c.slip.at === turnStamp() ? c.slip.ft : 0; }
// Darkness or ink around it. `rides`: it moves along
function cloud(c, spell, ft, rides) {
  var at = mapState.tokens[c.id]; if (!at) return ''; if (rides) startConcentrating(c, spell);
  var p = markBlast('sphere', at, at, ft, '', c.name + '|' + spell); if (rides) p.rides = c.id; else p.left = 10; renderMap(); syncMapState(); return ft + ' ft around it, nobody can see a thing';
}
function textOfWay(c, a) { return a.text || (((statsFor(c) || {}).actions || []).find(function(x) { return x.name === a.name; }) || {}).text || ''; }
// Somebody joins the fight on its side, next to it. They give no XP and drop nothing: they were never part of the bargain
function bringHelp(c, who, n, as, only) {
  var s = MONSTER_STATS[who], cur = combatActive ? combatants[currentTurn] : null, at = combatants.indexOf(c), here = mapState.tokens[c.id]; if (!s) return '';
  for (var i = 0; i < n; i++) {
    var m = { id: uniqueId(), type: c.type, name: numberedName(as || who), base: who, hp: s.hp, maxHp: s.hp, ac: s.ac, creatureType: s.type, init: c.init, conditions: [], half: true, hidden: !!c.hidden }; learnStats(m); if (only) m.actions = (m.actions || []).filter(function(x) { return only.test(x.name); });
    combatants.splice(at + 1 + i, 0, m); var spot = here && freeNear(here, m, c); if (spot) mapState.tokens[m.id] = spot;
  }
  if (cur) currentTurn = combatants.indexOf(cur); renderMap();
  return (n > 1 ? n + ' ' + pluralOf(as || who) + ' come' : cap(anA(as || who)) + ' comes') + ' to its side';
}
function pluralOf(n) { n = low(n); return /wolf$/.test(n) ? n.replace(/wolf$/, 'wolves') : n + 's'; }
// From dmUseOther. false: nothing here for it. true: it's waiting for the DM to pick. A string: done, and what happened
function ownWay(c, a, o) {
  var W = !a.spell && OWN_WAYS[a.name]; if (!W || !textOfWay(c, a)) return false; o = o || {};
  var dice = (/\((\d+d\d+(?: ?\+ ?\d+)?)\)/.exec(textOfWay(c, a)) || [])[1], n = dice ? rollDiceExpr(dice.replace(/ /g, '')).total : 0;
  if (typeof W === 'function') return o.ready ? W(c, a, n) || a.name : null;
  if (W.pick) {
    if (!o.kind && W.pick.length > 1) {
      _onWhom = { c: c, a: a }; popup('dm-act-modal', 460, 2600, '<h3>' + esc(a.name) + '</h3><p class="note" style="margin-bottom:12px;">Who comes to ' + esc(c.name) + '\'s side?</p>' + W.pick.map(function(k) { var s = MONSTER_STATS[k]; return '<button class="pick-row" onclick="ownGo(_onWhom.c,_onWhom.a,{kind:\'' + k + '\'})"><b>' + esc(k) + '</b><span>' + esc(W.dice[k] || W.dice.other) + ' of them, ' + s.hp + ' HP, AC ' + s.ac + '</span></button>'; }).join('') +
        '<div class="modal-btns"><button class="btn btn-ghost" onclick="dmOpenActMenu(' + c.id + ')">Back</button></div>'); return true;
    }
    var kind = o.kind || W.pick[0], d = W.dice[kind] || W.dice.other;
    if (!o.n) { askText('How many?', { number: true, value: /d/.test(d) ? rollDiceExpr(d).total : d, ok: 'Call them', note: (/d/.test(d) ? 'The book says ' + d + '. Keep the number the app rolled, or type your own.' : 'One or two.') }, function(v) { var k = Math.min(18, parseInt(v)); if (k > 0) ownGo(c, a, { kind: kind, n: k }); }); return true; }
    return o.ready ? bringHelp(c, kind, o.n, W.as, W.only) : null;
  }
  if (!o.who) {
    var list = W.who === 'empty' ? emptyHeads(c) : W.who === 'dying' ? combatants.filter(function(t) { return t !== c && t.hp <= 0 && !t.isDead && t.type !== 'enemy' && living(t) && within(c, t, W.ft); }) : combatants.filter(function(t) { return t.hp > 0 && !outOfPlay(t) && (W.who === 'charmed' ? t.type !== c.type && hasCond(t, 'Charmed') : t.type === c.type) && within(c, t, W.ft); }).sort(function(x, y) { return x.hp / x.maxHp - y.hp / y.maxHp; });
    if (!list.length) { showToast(W.who === 'charmed' ? 'Nobody is charmed right now' : W.who === 'dying' ? 'Nobody next to it is dying' : W.who === 'empty' ? 'It needs somebody next to it whose mind is gone or who can\'t act' : 'Nobody is close enough', 'info'); return true; }
    _ownWho = { c: c.id, a: a };
    popup('dm-act-modal', 460, 2600, '<h3>' + esc(a.name) + '</h3><p class="note" style="margin-bottom:12px;">' + esc(textOfWay(c, a)) + '</p>' + list.map(function(t) { return '<button class="pick-row" onclick="ownGo(byId(_ownWho.c),_ownWho.a,{who:' + t.id + '})"><b class="' + (t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(t.name) + '</b><span>' + t.hp + ' of ' + t.maxHp + ' HP</span></button>'; }).join('') + '<div class="modal-btns"><button class="btn btn-ghost" onclick="dmOpenActMenu(' + c.id + ')">Back</button></div>');
    return true;
  }
  return o.ready ? W.does(c, byId(o.who), n) : null;
}
var _ownWho = null;
// A legendary action that is a spell: paid already, so the Act window opens again and the next thing costs nothing
function nowCast(c, say) { c.now = fairNow(c); setTimeout(function() { dmOpenActMenu(c.id); var b = document.querySelector('#dm-act-modal .act-spells'); if (b) { b.open = true; b.scrollIntoView({ block: 'nearest' }); } }, 0); return say; }
function ownGo(c, a, o) {
  if (!c) return; var w = ownWay(c, a, o); if (w !== null) return w; // still something to pick
  snapshotBeforeAction(c.name + '\'s ' + a.name); if (payFor(c, a, 'dm') === false) return; shut('dm-act-modal');
  var said = ownWay(c, a, Object.assign({ ready: true }, o));
  logCombat(c.name + ' used ' + a.name, 'info', said); showToast(said, 'info', 6000); renderCombatants(); renderMap(); syncMapState(); if (window.cloudSave) window.cloudSave(); return true;
}
