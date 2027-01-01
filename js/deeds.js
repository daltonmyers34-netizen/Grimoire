// ============================================================
// CLASS POWERS OF THEIR OWN: a monk's open hand, a hunter's tricks, a warlock's arcanum, a bard's song.
// deedPowers adds them to limitedPowers (powers.js), doDeed carries them out, deedPick keeps a choice.
// The ones nobody presses are at the bottom, each asked for by the engine at its own moment.
// ============================================================
var GUARDS = {
  escape: { name: 'Escape the Horde', line: 'Whoever swings at you as you walk away has disadvantage.' },
  multi: { name: 'Multiattack Defense', line: 'Once something hits you, +4 AC against the rest of its attacks that turn.' },
  steel: { name: 'Steel Will', line: 'Advantage on saves against being frightened.' }
};
var SWEEPS = { volley: { name: 'Volley', line: 'One shot at everybody within 10 ft of a spot.' }, whirl: { name: 'Whirlwind Attack', line: 'One swing at everybody next to you.' } };
var LAST_GUARDS = {
  evasion: { name: 'Evasion', line: 'Nothing on a good Dexterity save, half on a bad one.' },
  tide: { name: 'Stand Against the Tide', line: 'When something misses you up close, it can hit another. Tell your DM.' },
  dodge: { name: 'Uncanny Dodge', line: 'Your reaction halves one hit.' }
};
var BODY_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
function heroOut(pc) { return combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); }

// Spells they picked once and can cast without a slot: { key, lv, name, per }
function chosenSpells(pc) {
  var lv = classLv(pc, 'Warlock'), wiz = classLv(pc, 'Wizard'), out = [];
  [[11, 6], [13, 7], [15, 8], [17, 9]].forEach(function(x) { if (lv >= x[0]) out.push({ key: 'arc' + x[1], lv: x[1], name: 'Level ' + x[1] + ' arcanum', per: 'long' }); });
  if (wiz >= 18) out.push({ key: 'mast1', lv: 1, name: 'Level 1 spell you\'ve mastered', per: 'free' }, { key: 'mast2', lv: 2, name: 'Level 2 spell you\'ve mastered', per: 'free' });
  if (wiz >= 20) out.push({ key: 'sig1', lv: 3, name: 'Signature spell', per: 'short' }, { key: 'sig2', lv: 3, name: 'Second signature spell', per: 'short' });
  return out;
}
function spellPicks(pc, c) { // a warlock takes any from the list, a wizard one they know
  var names = /^arc/.test(c.key) ? Object.keys(SPELL_LISTS).filter(function(n) { return SPELL_LISTS[n].charAt(0) === String(c.lv) && SPELL_LISTS[n].indexOf('L') > 0; }) : (pc.spells || []).filter(function(s) { return s.level === c.lv; }).map(function(s) { return s.name; });
  var taken = chosenSpells(pc).filter(function(x) { return x.key !== c.key; }).map(function(x) { return (pc.chosen || {})[x.key]; }), o = {};
  names.filter(function(n) { return taken.indexOf(n) < 0; }).sort().forEach(function(n) { o[n] = { name: n, line: SPELL_SAYS[n] || '' }; }); return o;
}

function deedPowers(pc, add) {
  var k = function(n) { return knows(pc, n); }, lv = heroLv(pc), c = heroOut(pc), always = function(key, name, ways, line) { add(key, name, 99, 'long', ways, line); };
  var choice = function(id, list, name, now, again, ask) { return Object.assign(pickWay(id, list, 1, now && list[now] ? [now] : [], now && list[now] ? again : ask, name), { deed: true }); };
  var palms = c && c.turnUsed && c.turnUsed.palms || {}, struck = combatants.filter(function(x) { return palms[x.id] > 0 && x.hp > 0; }).map(function(x) { return x.id; }), palm = { only: struck, why: struck.length ? '' : 'Right after a punch from Flurry of Blows hits' };
  if (k('Open Hand Technique')) always('open', 'Open Hand', [
    { id: 'trip', deed: true, cost: 'free', ask: 'foe', name: 'Knock them over', text: 'They make a Dexterity save.' }, { id: 'shove', deed: true, cost: 'free', ask: 'foe', ft: 15, name: 'Push them 15 ft', text: 'They make a Strength save.' },
    { id: 'daze', deed: true, cost: 'free', ask: 'foe', name: 'Take their reactions', text: 'None until the end of your next turn. No save.' }].map(function(w) { return Object.assign(w, palm); }), 'Once for every hit from Flurry of Blows');
  if (k('Frenzy') && c && hasCond(c, 'Raging')) always('frenzy', 'Frenzy', c.frenzy ? [] : [{ id: 'frenzy', deed: true, cost: 'free', name: 'Go into a frenzy', text: 'One more swing every turn, as your bonus action, for as long as you rage. After that you\'re one level exhausted.' }], c.frenzy ? 'One more swing as your bonus action' : 'Only while you rage');
  if (k('Countercharm')) always('calm', 'Countercharm', [{ id: 'calm', deed: true, cost: 'action', name: 'Play against fear and charm', text: 'You and friends within 30 ft have advantage on those saves until the end of your next turn.' }]);
  if (k('Cleansing Touch')) add('cleanse', 'Cleansing Touch', Math.max(1, hMod(effectiveAbility(pc, 'cha'))), 'long', [{ id: 'cleanse', deed: true, cost: 'action', ask: 'friend', name: 'End a spell with a touch', text: 'On you or a friend next to you.', why: combatActive && !combatants.some(function(x) { return x.type === 'ally' && spellsOn(x).length; }) ? 'Nobody has a spell on them' : '' }]);
  if (k('Wholeness of Body')) add('whole', 'Wholeness of Body', 1, 'long', [{ id: 'whole', deed: true, cost: 'action', name: 'Heal yourself', text: heroLv(pc, 'Monk') * 3 + ' HP.' }]);
  if (k('Stillness of Mind') && c && (hasCond(c, 'Charmed') || hasCond(c, 'Frightened'))) always('still', 'Stillness of Mind', [{ id: 'still', deed: true, cost: 'action', name: 'Clear your head', text: 'You stop being charmed or frightened.' }]);
  if (k('Intimidating Presence')) always('scare', 'Intimidating Presence', [{ id: 'scare', deed: true, cost: 'action', ask: 'foe', ft: 30, name: 'Scare someone', text: 'Within 30 ft. A Wisdom save, or they\'re frightened of you for a turn.' }]);
  if (k('Additional Fighting Style')) {
    var has = (pc.features || []).filter(function(f) { return FIGHT_STYLES[f]; }), left = {}; Object.keys(FIGHT_STYLES).forEach(function(s) { if (has.indexOf(s) < 0) left[s] = { name: s, line: FIGHT_STYLES[s] }; });
    if (has.length < 2) always('style2', 'Fighting style', [choice('style2', left, 'Something new to be good at.', '', '', has.length ? 'Pick a second fighting style' : 'Pick a fighting style')], 'Not picked yet');
  }
  if (k('Divine Intervention')) add('plea', 'Divine Intervention', 1, 'long', [heroLv(pc, 'Cleric') >= 20 ? { id: 'plea', deed: true, cost: 'action', name: 'Ask your god for help', text: 'They answer. Your DM says how.' } : { id: 'plea', deed: true, cost: 'action', ask: 'roll', die: '1d100', go: 'Pray', name: 'Ask your god for help', text: 'Roll percentile dice. ' + heroLv(pc, 'Cleric') + ' or less and they answer.' }]);
  if (k('Natural Recovery')) add('recovery', 'Natural Recovery', 1, 'long', [{ id: 'recover', cost: 'free', peace: true, name: 'Get spell slots back', text: 'After a short rest, up to ' + Math.ceil(heroLv(pc, 'Druid') / 2) + ' level' + (heroLv(pc, 'Druid') > 2 ? 's' : '') + ' of slots.' }]);
  if (k('Dark One\'s Own Luck')) add('luck', 'Dark One\'s Own Luck', 1, 'short', []);
  if (k('Fiendish Resilience')) { var types = {}; BODY_TYPES.forEach(function(t) { types[t] = { name: cap(t), line: 'Half damage from it.' }; }); always('tough', 'Fiendish Resilience', [choice('tough', types, 'You can change it after a rest.', pc.tough, 'Change what you shrug off', 'Pick what you shrug off')], pc.tough ? 'Half damage from ' + pc.tough : 'Not picked yet'); }
  [['guard', 'Defensive Tactics', GUARDS], ['sweep', 'Multiattack', SWEEPS], ['last', 'Superior Hunter\'s Defense', LAST_GUARDS]].forEach(function(x) {
    if (!classLv(pc, 'Ranger') || !k(x[1])) return; var mine = x[2][pc[x[0]]], ways = [choice(x[0], x[2], 'What you learned about fighting.', pc[x[0]], 'Pick another', 'Pick your ' + x[1])];
    if (x[0] === 'sweep' && mine) ways.unshift(pc.sweep === 'volley' ? { id: 'volley', deed: true, cost: 'action', ask: 'foe', ft: 150, who: 'Who\'s in the middle of it?', name: 'Volley', text: 'Then one shot at everybody within 10 ft of them.' } : { id: 'whirl', deed: true, cost: 'action', name: 'Whirlwind Attack', text: 'Then one swing at everybody next to you.' });
    always(x[0], mine ? mine.name : x[1], ways, mine ? mine.line.replace(/\.$/, '') : 'Not picked yet');
  });
  chosenSpells(pc).forEach(function(x) {
    var list = spellPicks(pc, x), now = (pc.chosen || {})[x.key]; if (!Object.keys(list).length) return;
    var way = choice(x.key, list, 'You cast it without a slot' + (x.per === 'free' ? ', as often as you like.' : ', once until you rest.'), now, 'Pick another', 'Pick your ' + low(x.name));
    if (x.per === 'free' || !now) always(x.key, x.name, [way], now || 'Not picked yet'); else add(x.key, now, 1, x.per, [way]);
  });
  mightyPowers(pc, add); pathPowers(pc, add);
}
function deedPick(pc, id, v) {
  if (id === 'style2') { pc.features = (pc.features || []).concat(v); recomputePcCombat(pc); return; }
  if (chosenSpells(pc).some(function(x) { return x.key === id; })) { pc.chosen = Object.assign({}, pc.chosen); pc.chosen[id] = v; } else pc[id] = v;
}

// `say(text, detail)` tells everybody, `no(text)` gives it back to the player. false = nothing was spent
function doDeed(pc, c, w, foe, req, say, no) {
  var tu = c ? ensureTurnUsed(c) : {}, dc = function(ab) { return 8 + getProfBonus(heroLv(pc)) + hMod(effectiveAbility(pc, ab)); }, quit = function(t) { undoLastSilently(); no(t); return false; };
  var big = mightyDeed(pc, c, w, foe, say, no); if (big !== undefined) return big; big = pathDeed(pc, c, w, foe, req, say, no); if (big !== undefined) return big;
  if (w.id === 'trip' || w.id === 'shove' || w.id === 'daze') {
    var left = tu.palms || {}; if (!(left[foe.id] > 0)) return quit('Only right after a punch from Flurry of Blows hits them'); left[foe.id]--;
    if (w.id === 'trip') promptSave(foe, 'dex', dc('wis'), { condition: 'Prone', source: pc.name + '\'s open hand' });
    else if (w.id === 'shove') promptSave(foe, 'str', dc('wis'), { kind: 'thrown', push: { by: c.id, ft: 15 }, source: pc.name + '\'s open hand' });
    else { foe.reactionUsed = true; foe.dazedBy = { id: c.id, turns: 2 }; say(foe.name + ' is too rattled to react'); }
  } else if (w.id === 'lucky') logCombat(pc.name + ' pushed their luck', 'info');
  else if (w.id === 'mend') {
    var them = party.find(function(x) { return x.id === req.target; }), kit = medKit(pc); if (!them || !kit) return quit('You don\'t have a healer\'s kit any more'); if (them.tended) return quit(them.name + ' has been patched up already. Once per rest');
    var n = Math.max(1, Math.min(6, parseInt(req.roll, 10) || 1)) + 4 + heroLv(them), up = healHero(them, n); if (!up) return quit(them.name + ' isn\'t hurt');
    them.tended = true; useKit(pc, kit); say(pc.name + ' patched up ' + (them === pc ? 'their own wounds' : them.name) + ' and healed ' + up);
  }
  else if (w.id === 'speech') { var hp = heroLv(pc) + Math.max(0, hMod(effectiveAbility(pc, 'cha'))); withHeroes(function() { combatants.forEach(function(x) { if (x.type === 'ally' && heroOf(x) && !x.isDead) grantTempHp(x, hp); }); }); say(pc.name + ' found the right words. Everyone has ' + hp + ' temporary HP'); }
  else if (w.id === 'frenzy') { c.frenzy = true; logCombat(pc.name + ' went into a frenzy', 'info'); }
  else if (w.id === 'sense') { if (!c) return quit('Your DM needs a map up for that'); feelFor(c, 'divine').forEach(function(x) { say(pc.name + ': ' + x); }); }
  else if (w.id === 'calm') {
    if (!c) return quit('Only when there\'s something to fear'); var here = mapState.tokens[c.id];
    combatants.forEach(function(x) { var p = mapState.tokens[x.id]; if (x.type === 'ally' && x.hp > 0 && (x === c || !here || !p || gapFt(here, p) <= 30)) giveEffect(x, 'Countercharm', 2, { calm: pc.name }); }); say(pc.name + ' plays, and fear loosens its grip');
  } else if (w.id === 'cleanse') { if (!foe) return quit('There\'s no spell on them'); var un = unravel(foe, { up: 99, caster: c || foe }); if (un && un.no) return quit(un.no); say(pc.name + ' ended the magic on ' + (foe === c ? 'themselves' : foe.name)); }
  else if (w.id === 'empty') { if (!c) return quit('Only in a fight'); sufferCondition(c, 'Invisible', { duration: 10 }); giveEffect(c, 'Empty Body', 10, { resist: BODY_TYPES.filter(function(t) { return t !== 'force'; }) }); say(pc.name + ' fades from sight'); }
  else if (w.id === 'whole') { var got = healHero(pc, heroLv(pc, 'Monk') * 3); if (!got) return quit('You\'re not hurt'); say(pc.name + ' healed ' + got + ' with Wholeness of Body'); }
  else if (w.id === 'still') { ['Charmed', 'Frightened'].forEach(function(x) { dropCond(c, x); }); say(pc.name + ' cleared their head'); }
  else if (w.id === 'scare') { logCombat(pc.name + ' stared down ' + foe.name, 'info'); promptSave(foe, 'wis', dc('cha'), { condition: 'Frightened', duration: 1, source: pc.name + '\'s stare' }); }
  else if (w.id === 'plea') { var r = parseInt(req.roll, 10) || 100, yes = !w.ask || r <= heroLv(pc, 'Cleric'); say(pc.name + ' called on their god. ' + (yes ? 'Something answers' : 'Nothing happens'), w.ask ? r + ', needed ' + heroLv(pc, 'Cleric') + ' or less' : ''); }
  else if (w.id === 'volley' || w.id === 'whirl') {
    var at = mapState.tokens[w.id === 'whirl' ? c.id : foe.id], ids = combatants.filter(function(x) { var p = mapState.tokens[x.id]; return x.type === 'enemy' && x.hp > 0 && !x.hidden && p && at && gapFt(at, p) <= (w.id === 'whirl' ? 5 : 10); }).map(function(x) { return x.id; });
    if (!ids.length) return quit(at ? 'Nobody\'s next to you' : 'That needs a map'); tu.extra = { ids: ids, bow: w.id === 'volley', name: SWEEPS[w.id].name }; say(pc.name + ' used ' + tu.extra.name + ' on ' + ids.length + (ids.length > 1 ? ' targets' : ' target'));
  }
  return true;
}

// ── Attacks that cost nothing more ───────────────────────────
// turnUsed.extra = { ids still to go, name, bow, once: one of them only }
function freeSwing(c, t, a) {
  var x = (c.turnUsed || {}).extra; if (!combatActive || !x || !t || !a.fromItem || a.cost === 'reaction' || !x.any && !!a.melee === !!x.bow || x.ids.indexOf(t.id) < 0) return '';
  if (x.once && (c.turnUsed.attacksMade > 0 || actionAvailable(c, 'action'))) return ''; // the ordinary attacks go first
  return x.name;
}
function tookFree(c, t, name) { var x = (c.turnUsed || {}).extra; if (!x || name && x.name !== name) return; x.ids = x.once || x.one ? [] : x.ids.filter(function(i) { return i !== t.id; }); if (!x.ids.length) delete c.turnUsed.extra; if (x.once) c.turnUsed.horde = true; }
// After every attack somebody made, hit or not
function afterSwing(c, t, a, hit, crit, r) {
  if (!combatActive) return; var tu = ensureTurnUsed(c), pc = heroOf(c);
  if (hit && natural(t, 'Displacement') && !t.gaveAway) { t.gaveAway = true; showToast('Now they see where ' + t.name + ' really is', 'info'); }
  if (hit && t.type === 'ally') t.hitBy = { id: c.id, at: round + '/' + currentTurn };
  if (!pc) return; if (hit) { weaponRusts(c, t, a); noteLanded(c, t, a); } if (hit && isMeleeAttack(c, t, a)) tu.struck = t.id; giftSwung(c, pc, t, a, hit, crit); pathSwing(c, pc, t, a, hit, crit, r);
  if (hit && a.flurry && knows(pc, 'Open Hand Technique')) { tu.palms = tu.palms || {}; tu.palms[t.id] = (tu.palms[t.id] || 0) + 1; }
  if (pc.prey === 'horde' && a.fromItem && a.cost !== 'reaction' && !tu.horde && !tu.extra) {
    var at = mapState.tokens[t.id], ids = combatants.filter(function(x) { var p = mapState.tokens[x.id]; return x !== t && x.type === 'enemy' && x.hp > 0 && !x.hidden && p && at && gapFt(at, p) <= 5; }).map(function(x) { return x.id; });
    if (ids.length) tu.extra = { ids: ids, bow: !a.melee, once: true, name: 'Horde Breaker' };
  }
}

// ── Swinging back when something hurts you ───────────────────
function backOffer(t, pc, r, by) {
  var p = mapState.tokens[t.id], q = mapState.tokens[by.id]; if (p && q && gapFt(p, q) > 5 || !swingsAt(t, 5).length) return [];
  if (r.hit && r.amount > 0 && knows(pc, 'Retaliation')) return [{ spell: 'Retaliation', desc: 'Swing back at ' + by.name }];
  return pc.prey === 'giant' && knows(pc, 'Hunter\'s Prey') && sizeRank(by) >= 3 ? [{ spell: 'Giant Killer', desc: 'Swing back at ' + by.name }] : [];
}
function swingBack(me, by) { me.reactionUsed = false; leaving = { id: uniqueId(), moverId: by.id, mover: by.name, back: true, heroes: [{ id: me.id, name: me.name }] }; }

// ── Always on ────────────────────────────────────────────────
// Multiattack Defense
function guardAC(c, t) { var pc = t.type === 'ally' && t.hitBy && t.hitBy.id === c.id && t.hitBy.at === round + '/' + currentTurn && heroOf(t); return pc && pc.guard === 'multi' && knows(pc, 'Defensive Tactics') ? 4 : 0; }
// Elusive: nobody ever has the better of a rogue who can still move
function slippery(t) { return t.type === 'ally' && knows(heroOf(t), 'Elusive') && combatantCanAct(t).ok; }
// Start of a hero's turn
function freshTurn(c) {
  combatants.forEach(function(x) { if (x.dazedBy && x.dazedBy.id === c.id && --x.dazedBy.turns <= 0) delete x.dazedBy; }); if (c.dazedBy) c.reactionUsed = true;
  var pc = heroOf(c); if (!pc || c.hp <= 0 || c.hp > c.maxHp / 2 || !knows(pc, 'Survivor')) return;
  var got = healCreature(c, 5 + Math.max(0, hMod(effectiveAbility(pc, 'con')))); if (got) logCombat(c.name + ' keeps going and gets ' + got + ' HP back', 'heal');
}
// A fight starts and they had nothing left
function freshFight() {
  party.forEach(function(pc) {
    if (!heroOut(pc)) return; [['Perfect Self', 'ki', 4], ['Superior Inspiration', 'bardic', 1]].forEach(function(x) { if (knows(pc, x[0]) && !usesLeft(pc, x[1])) spendUse(pc, x[1], -x[2]); });
  }); pathFight();
}
// Relentless Rage: 1 HP while they roll for it. Harder every time until they rest
function gritsTeeth(c, notes) {
  var pc = heroOf(c); if (!pc || pc.shape || !hasCond(c, 'Raging') || !knows(pc, 'Relentless Rage')) return;
  var open = (window.saveQueue || []).some(function(q) { return q.combatantId === c.id && q.kind === 'grit'; }); if (open || c.gritting) { window.saveQueue = saveQueue.filter(function(q) { return !(q.combatantId === c.id && q.kind === 'grit'); }); delete c.gritting; return; } // hit again before they could
  pc.spent = pc.spent || {}; var dc = 10 + 5 * (pc.spent.grit || 0); pc.spent.grit = (pc.spent.grit || 0) + 1; c.hp = 1; c.gritting = true; notes.push(c.name + ' is too angry to fall');
  setTimeout(function() { c = byId(c.id); if (c && c.gritting && c.hp > 0) promptSave(c, 'con', dc, { kind: 'grit', source: 'Relentless Rage', prompt: 'That should have dropped you. Can you stay up?' }); }, 0);
}
function gritSettled(c, passed, total, dc) {
  delete c.gritting; if (!passed) { applyHpDamage(c, c.hp + (c.tempHp || 0), { sure: true }); checkConcentration(c, 1); }
  logCombat(c.name + (passed ? ' stays up out of pure rage' : ' goes down after all'), passed ? 'heal' : 'damage', total + ' against DC ' + dc);
}
// The rage is over, and so is the frenzy. Runs before every draw of the turn order
function tidyFrenzy() {
  combatants.forEach(function(c) {
    if (!c.frenzy || hasCond(c, 'Raging')) return; delete c.frenzy; var pc = heroOf(c); if (c.isDead || !pc) return;
    c.exhaustion = pc.exhaustion = Math.min(6, exhaustionLevel(c) + 1); logCombat(c.name + ' is worn out after that frenzy', 'info', 'exhaustion ' + c.exhaustion);
  });
}
// The extra swing: whatever they hold, as a bonus action
function frenzySwing(pc, acts) {
  var c = heroOut(pc), a = c && c.frenzy && hasCond(c, 'Raging') && acts.find(function(x) { return x.fromItem && x.melee && x.cost !== 'bonus' && x.dice; });
  return a ? [Object.assign({}, a, { name: a.name + ' (frenzy)', cost: 'bonus' })] : [];
}
// Indomitable: a failed save comes back as a new question, roll again or leave it. True: it's waiting
function askAgain(c, ps, roll) {
  var pc = heroOf(c), fury = isRaging(c) && knows(pc, 'Fanatical Focus') && !c.focused; if (ps.again || ps.kind === 'blink' || !fury && !usesLeft(pc, 'indomitable')) return false;
  var had = (parseInt(roll, 10) || 1) + saveBonusFor(c, ps.ability, ps.from) + (ps.rolled || 0); if (had >= ps.dc) return false;
  saveQueue.push(Object.assign({}, ps, { id: uniqueId(), rolled: 0, again: { by: fury ? 'Fanatical Focus' : 'Indomitable', roll: roll, rolled: ps.rolled || 0, had: had } })); saveQueueChanged(); return true;
}
// Song of Rest: one extra die for everybody who rolls Hit Dice, once a rest. { die, by } or null
function songFor(pc) {
  var ask = window.restAsk; if (!ask || pc.sang === ask.id) return null;
  var b = party.find(function(p) { return knows(p, 'Song of Rest') && p.currentHp !== 0; }), lv = b && heroLv(b, 'Bard'); return b ? { die: lv >= 17 ? 12 : lv >= 13 ? 10 : lv >= 9 ? 8 : 6, by: b.name } : null;
}
// Dice of their own a hero can add to a d20 (tableDice in player-actions.js)
function ownDice(c) {
  var pc = heroOf(c), out = []; if (!pc || !classLv(pc, 'Warlock') && !classLv(pc, 'Bard')) return out;
  if (usesLeft(pc, 'luck')) out.push({ key: 'luck', on: ['save', 'check'], name: 'Your patron\'s luck', die: 10, once: true, spend: 'luck' });
  if (knows(pc, 'Peerless Skill') && usesLeft(pc, 'bardic')) out.push({ key: 'peerless', on: ['check'], name: 'Your own inspiration', die: bardDie(pc), once: true, spend: 'bardic' });
  return out;
}
