// What a monster leaves behind: drained life, curses, wounds that keep bleeding, a stomach to cut
// your way out of, a charge that knocks you over, and what happens to those who come too close.
// Like nature.js it reads the numbers out of the texts in monster-stats.js.

// Swallowing is a bite on somebody it already holds; the damage inside comes at the start of its turns
Object.keys(MONSTER_STATS).forEach(function(k) {
  var acts = MONSTER_STATS[k].actions || [], bite = acts.find(function(a) { return a.name === 'Bite' && a.text; }) || acts.find(function(a) { return a.name === 'Bite'; });
  acts.forEach(function(a) {
    var m = String(a.text || '').match(/swallowed[\s\S]*?takes \d+ \((\d+d\d+)\) (\w+) damage at the start/); if (!m) return;
    if (a !== bite && bite) ['bonus', 'range', 'melee', 'dice', 'damageType'].forEach(function(f) { a[f] = bite[f]; });
    a.kind = 'attack'; a.swallow = { dice: m[1], type: m[2] };
  });
});
function actText(c, a) {
  var all = ((statsFor(c) || {}).actions || []).filter(function(x) { return x.name === a.name && x.text; });
  return a.text || (all[0] && all[0].text) || '';
}
function escapeDC(c, a) { return parseInt((actText(c, a).match(/escape DC (\d+)/) || [])[1], 10) || 0; }
function hasCond(c, k) { return (c.conditions || []).indexOf(k) >= 0; }
function dropCond(c, k) { c.conditions = (c.conditions || []).filter(function(x) { return x !== k; }); if (c.condMeta) delete c.condMeta[k]; }
function living(c) { return !/undead|construct/i.test(c.creatureType || (statsFor(c) || {}).type || ''); }

// ── After a hit ──────────────────────────────────────────────
// What the hit itself says: burned fingers, swallowed
function hitExtras(c, t, a, result) {
  burnsToTouch(c, t, a, result); flamesBite(c, t, a, result);
  var inside = c.condMeta && c.condMeta.Swallowed; if (inside && String(inside.by) === String(t.id)) inside.dealt = (inside.dealt || 0) + result.amount;
  if (a.swallow && t.hp > 0) swallow(c, t, a, result);
  hangsOn(c, t, a, result); bothHit(c, t, result);
  if (/takes hold of anyone/.test(actText(c, a)) && t.hp > 0 && !hasCond(t, 'Grappled') && sizeRank(t) <= sizeRank(c) && sufferCondition(t, 'Grappled')) { holdOn(c, t, escapeDC(c, a)); result.notes.push(t.name + ' is in its grip'); }
  if (a.name === 'Extract Brain' && t.hp <= 0 && !t.isDead) { t.noBrain = true; dieNow(t); result.notes.push('their brain is gone'); }
}
function leavesBehind(c, t, a, result) {
  if (a.spell || c.type === 'ally' && heroOf(c) && !shapeOf(c)) return;
  if (t.hp > 0) knocksDown(c, t, a); armorRusts(c, t, a);
  var text = actText(c, a); if (t.hp <= 0 && !a.onHitSave && /is stable but poisoned/.test(text)) return paralysed(t);
  var save = text.match(/DC (\d+) (\w+) saving throw/), o = null;
  var dark = low(a.damageType) === 'necrotic' ? result.hitFor : (result.byType || {}).necrotic || 0;
  if (/hit point maximum (is )?reduced by an amount/.test(text)) { o = { kind: 'drain', n: dark || (/necrotic/.test(text) ? 0 : result.hitFor), feeds: /regains hit points equal/.test(text) ? c.id : 0 }; if (!o.n) return; }
  else if (t.hp <= 0) return;
  else if (/mummy rot/.test(text)) o = { kind: 'rot' };
  else if (/gains no benefit from finishing a short or long rest/.test(text)) { if (hasCond(t, 'Cursed')) return; o = { kind: 'curse', why: 'nightmares, and no rest does them any good' }; }
  else if (/disadvantage on Wisdom saving throws and all ability checks/.test(text)) { giveEffect(t, 'Intoxicated', 600, { worse: 'wis', dizzy: true }); logCombat(t.name + ' is drunk on its touch', 'damage'); return; }
  else if (/lycanthropy/.test(text)) { if (t.type !== 'ally' && !/humanoid/i.test(t.creatureType || '')) return; o = { kind: 'curse', why: (text.match(/with (\w+ lycanthropy)/) || [])[1] }; }
  else if (/become diseased/.test(text)) o = { kind: 'disease' };
  else if (/infernal wound/.test(text)) { if (!living(t)) return; o = { kind: 'bleed', dice: (text.match(/lose \d+ \((\d+d\d+)\)/) || [])[1] || '1d10' }; }
  else if (/hit points or fewer[\s\S]*or die/.test(text)) { if (t.hp > (parseInt((text.match(/has (\d+) hit points or fewer/) || [])[1], 10) || 0)) return; o = { kind: 'die' }; }
  else if (/Strength score is reduced by 1d4/.test(text)) o = { kind: 'weak', n: rollDiceExpr('1d4').total };
  else if (/succeed on a DC \d+ \w+ saving throw or be swallowed/.test(text)) { var gl = text.match(/takes \d+ \((\d+d\d+)\) (\w+) damage at the start/); if (hasCond(t, 'Swallowed') || sizeRank(t) > 3 || !gl) return; o = { kind: 'gulp', who: c.id, dice: gl[1], type: gl[2] }; }
  else if (/be pulled up to/.test(text)) o = { kind: 'pull', by: c.id, ft: parseInt((text.match(/pulled up to (\d+)/) || [])[1], 10) || 25 };
  if (!o) return;
  if (!save) return leave(t, o);
  promptSave(t, low(save[2]).slice(0, 3), parseInt(save[1], 10), { source: c.name + '\'s ' + low(a.name), leave: o, prompt: { drain: 'It drinks your life.', rot: 'Something foul creeps into the wound.', curse: 'The bite burns.', disease: 'Slime gets into your skin.', bleed: 'The wound won\'t close.', die: 'The arrow looks for your heart.', pull: 'It drags you in.' }[o.kind] + ' Roll a d20.' });
}
// Drow bolts, pseudodragon stings: poisoned, and out cold when the save goes badly wrong
function sleepsToo(c, a) {
  var text = actText(c, a), ven = /[Ww]hile poisoned in this way, the target can't regain hit points(?:, and it takes \d+ \((\d+d\d+)\) poison damage at the start)?/.exec(text); if (ven) return { kind: 'venom', dice: ven[1] || true };
  var m = /by (\d+) or more[^.]*unconscious/.exec(text), n = /result is (\d+) or lower[^.]*unconscious/.exec(text);
  return !/unconscious/.test(text) ? null : { kind: 'sleep', by: m ? +m[1] : 0, under: n ? +n[1] : 0, rounds: a.saveDuration || 0 };
}
// The save is in (from resolveSaveOutcome)
function leaveAfter(c, o, passed, total, dc, taken) {
  if (o.kind === 'dawn') { if (passed && hasCond(c, 'Frightened')) { dropCond(c, 'Frightened'); logCombat(c.name + ' saw through the nightmare', 'info'); } return; }
  if (o.kind === 'tremor') return tremorEnds(c, o, passed);
  if (o.kind === 'calm') { if (passed) { c.calm = c.calm || []; c.calm.push(o.id); } return; }
  if (o.kind === 'spit') { var who = byId(o.id); if (!passed && who) letOut(who, c.name + ' spits ' + who.name + ' out'); return; }
  if (o.kind === 'stone') { if (!passed && hasCond(c, 'Restrained')) { c.condMeta = c.condMeta || {}; if (o.deep && total <= dc - 5) turnToStone(c); else c.condMeta.Restrained = { saveAbility: o.ab || 'con', saveDC: dc, stone: true, wait: 1 }; } return; }
  if (o.kind === 'sleep') { if (!passed && hasCond(c, 'Poisoned') && c.hp > 0 && (o.under ? total <= o.under : total <= dc - o.by) && sufferCondition(c, 'Asleep', { duration: o.rounds })) { logCombat(c.name + ' is out cold', 'damage'); showToast(c.name + ' is out cold until something hurts or wakes them', 'warn'); } return; }
  if (o.kind === 'mind') { if (!passed && c.hp > 0) mindEaten(c); return; }
  if (o.kind === 'kiss') { if (taken > 0 && !c.isDead) leave(c, { kind: 'drain', n: taken }); return; }
  if (!passed) leave(c, o);
}
// 3d6 against their Intelligence: as much or more, and there's nobody home until magic brings them back
function mindEaten(c) {
  var pc = heroOf(c), wits = pc ? effectiveAbility(pc, 'int') : ((statsFor(c) || {}).ab || [])[3] || 10;
  askText('Does ' + c.name + ' keep their mind?', { number: true, value: rollDiceExpr('3d6').total, ok: 'Use this', note: 'Roll 3d6, or keep the number the app rolled. At ' + wits + ' or more, ' + c.name + '\'s Intelligence is gone and they stay stunned until Greater Restoration.' }, function(v) {
    var t = byId(c.id), n = parseInt(v); if (!t || !(n > 0)) return; if (n < wits) { logCombat(t.name + ' kept their mind', 'info', n + ' against ' + wits); showToast(t.name + ' kept their mind', 'info'); return; }
    if (sufferCondition(t, 'Stunned')) { t.condMeta = t.condMeta || {}; t.condMeta.Stunned = { mind: true }; logCombat(t.name + '\'s mind is gone', 'damage', n + ' against ' + wits); showToast(t.name + '\'s mind is gone until Greater Restoration', 'danger'); renderCombatants(); }
  });
}
function leave(t, o) {
  var say = function(text, detail) { logCombat(text, 'damage', detail); showToast(text, 'danger'); };
  if (o.kind === 'drain') {
    var n = Math.min(o.n, t.maxHp); t.maxHp -= n; t.hpCut = (t.hpCut || 0) + n; t.hp = Math.min(t.hp, t.maxHp);
    var fed = o.feeds && byId(o.feeds), got = fed && fed.hp > 0 ? healCreature(fed, n) : 0;
    if (t.maxHp <= 0) { t.maxHp = 1; t.hpCut--; dieNow(t); return say(t.name + ' was drained of all life'); }
    say(t.name + ' was drained: ' + t.maxHp + ' HP at most, until a long rest' + (got ? '. ' + fed.name + ' feeds on it' : ''), n + ' less' + (got ? ', ' + fed.name + ' +' + got : ''));
  } else if (o.kind === 'effect') { giveEffect(t, o.name, o.rounds, o.effects); say(t.name + ' ' + o.says);
  } else if (o.kind === 'rot') { if (sufferCondition(t, 'Rotting')) say(t.name + ' has mummy rot and can\'t heal until the curse is lifted'); }
  else if (o.kind === 'curse') { if (sufferCondition(t, 'Cursed')) { t.condMeta.Cursed = { why: o.why || '' }; say(t.name + ' is cursed' + (o.why ? ' with ' + o.why : '')); } }
  else if (o.kind === 'disease') { if (sufferCondition(t, 'Diseased')) say(t.name + ' caught something'); }
  else if (o.kind === 'bleed') {
    var was = hasCond(t, 'Bleeding') && t.condMeta && t.condMeta.Bleeding, d = o.dice.match(/(\d+)d(\d+)/), m = was && String(was.dice).match(/(\d+)d(\d+)/);
    if (sufferCondition(t, 'Bleeding')) { t.condMeta.Bleeding = { dice: (+d[1] + (m && m[2] === d[2] ? +m[1] : 0)) + 'd' + d[2] }; say(t.name + ' is bleeding badly', t.condMeta.Bleeding.dice + ' at the start of each turn'); }
  } else if (o.kind === 'die') { dieNow(t); say(t.name + ' was struck dead'); var eats = o.feeds && byId(o.feeds), ate = eats ? healCreature(eats, rollDiceExpr('3d6').total) : 0; if (ate) say(eats.name + ' got ' + ate + ' HP back from it'); }
  else if (o.kind === 'rust') feelers(t, byId(o.who));
  else if (o.kind === 'stuck') { giveEffect(t, 'Stuck', 1, { rooted: true }); say(t.name + ' is stuck in the ground'); }
  else if (o.kind === 'weak') strengthGone(t, o.n, say);
  else if (o.kind === 'gulp') { var in_ = byId(o.who); if (gulp(in_, t, o)) say(t.name + ' is inside ' + in_.name); }
  else if (o.kind === 'hold') { var hd = byId(o.who); if (hd && t.hp > 0 && !gripOn(t) && sufferCondition(t, 'Grappled')) { holdOn(hd, t, o.dc); if (hasCond(t, 'Restrained')) t.condMeta.Grappled.tight = true; say(t.name + ' is held by ' + hd.name); } }
  else if (o.kind === 'venom') { if (hasCond(t, 'Poisoned')) { t.condMeta = t.condMeta || {}; t.condMeta.Poisoned = Object.assign({}, t.condMeta.Poisoned, { venom: o.dice }); } }
  else if (o.kind === 'muddled') { if (hasCond(t, 'Confused')) { t.condMeta = t.condMeta || {}; t.condMeta.Confused = Object.assign({}, t.condMeta.Confused, { how: o.how }); if (o.now) confusedTurn(t); } }
  else if (o.kind === 'pull') { var by = byId(o.by); if (by && dragIn(by, t, o.ft)) say(t.name + ' was pulled towards ' + by.name); }
}
function dieNow(t) { t.hp = 0; t.tempHp = 0; if (t.type === 'ally') { t.isDead = true; t.conditions = t.conditions.filter(function(x) { return x !== 'Unconscious' && x !== 'Stable'; }); } }
function dragIn(c, t, ft) {
  var A = mapState.tokens[c.id], B = mapState.tokens[t.id]; if (!A || !B) return false; var moved = false;
  for (var i = 0; i < Math.round(ft / 5); i++) {
    if (gapFt(A, B) <= 5) break; var sx = Math.sign(A.x - B.x), sy = Math.sign(A.y - B.y), now = Math.hypot(A.x - B.x, A.y - B.y);
    // Straight in, or past whoever is in the way
    var step = [[sx, sy], [sx, 0], [0, sy], [sx || 1, sy || 1], [sx || -1, sy || -1]].map(function(s) { return { x: B.x + s[0], y: B.y + s[1] }; }).find(function(s) { return Math.hypot(A.x - s.x, A.y - s.y) < now && openSquare(s.x, s.y, t) && !wallIn(B, s); }); if (!step) break;
    B = mapState.tokens[t.id] = step; moved = true;
  }
  if (moved) { t.flung = (t.flung || 0) + 1; renderMap(); syncMapState(); }
  return moved;
}

// ── A run-up ─────────────────────────────────────────────────
// Charge, Pounce, Trampling Charge: straight at them this turn, then the right attack
// What a charge needs and gives, when this attack is the one that goes with it
function chargeText(c, a) {
  var tr = natural(c, 'Charge') || natural(c, 'Pounce') || natural(c, 'Trampling Charge'), m = tr && !a.spell && tr.text.match(/at least (\d+) (?:ft|feet)[\s\S]*?hits it with (?:an? |its )?(\w+)/); if (!m || low(a.name).indexOf(low(m[2]).replace(/s$/, '')) < 0) return null;
  var d = tr.text.match(/extra[^.]*?(\d+d\d+)/); return { leap: tr.name === 'Pounce', ft: +m[1], dice: d ? d[1] : '', save: /DC \d+ Strength/.test(tr.text) };
}
function chargeOf(c, t, a) {
  var tr = natural(c, 'Charge') || natural(c, 'Pounce') || natural(c, 'Trampling Charge'), from = c.turnUsed && c.turnUsed.from, tok = mapState.tokens || {}, A = tok[c.id], B = tok[t.id];
  if (!tr || !from || !A || !B || a.spell) return null;
  var m = tr.text.match(/at least (\d+) (?:ft|feet)[\s\S]*?hits it with (?:an? |its )?(\w+)/); if (!m || low(a.name).indexOf(low(m[2]).replace(/s$/, '')) < 0) return null;
  return gapFt(from, B) - gapFt(A, B) >= +m[1] - 5 && gapFt(from, A) >= +m[1] ? tr : null;
}
// Whoever it knocked over gets one more, as a bonus action: a tiger's bite, an elephant's foot
function whileDown(c) {
  var tu = c.turnUsed || {}, t = tu.bowled && byId(tu.bowled), tr = natural(c, 'Pounce') || natural(c, 'Trampling Charge'); if (!tr || !t || t.hp <= 0 || !hasCond(t, 'Prone')) return [];
  var m = tr.text.match(/can make (?:one|another) (?:(\w+) attack|attack with its (\w+)) against it as a bonus/), a = m && (c.actions || []).find(function(x) { return plainName(x.name) === plainName(m[1] || m[2]); });
  return a ? [Object.assign({}, a, { cost: 'bonus', only: t.id })] : [];
}
function knocksDown(c, t, a) {
  var tr = chargeOf(c, t, a), m = tr && tr.text.match(/DC (\d+) Strength/), tu = c.turnUsed; if (!m || tu.bowled) return; tu.bowled = t.id;
  if (hasCond(t, 'Prone')) return;
  promptSave(t, 'str', +m[1], { source: c.name + '\'s charge', condition: 'Prone', push: /pushed up to \d+/.test(tr.text) ? { by: c.id, ft: +tr.text.match(/pushed up to (\d+)/)[1] } : null, prompt: 'It slams into you. Roll a d20.' });
}

// ── Too hot to touch ─────────────────────────────────────────
function burnsToTouch(c, t, a, result) {
  var tr = natural(t, 'Heated Body') || natural(t, 'Fire Aura') || natural(t, 'Corrosive Form'), A = (mapState.tokens || {})[c.id], B = (mapState.tokens || {})[t.id];
  if (!tr || !isMeleeAttack(c, t, a) || A && B && gapFt(A, B) > 5 || c.hp <= 0) return;
  var m = tr.text.match(/touches[\s\S]*?takes \d+ \((\d+d\d+)\) (\w+) damage/); if (!m) return;
  var n = applyDamageWithDefenses(c, rollDiceExpr(m[1]).total, m[2]).taken; if (!n) return;
  var fell = applyHpDamage(c, n, {}).notes; checkConcentration(c, n); result.notes.push(c.name + ' takes ' + n + ' ' + m[2] + ' from touching it'); result.notes = result.notes.concat(fell);
}
// Golems that drink lightning, or fire
function drinksIn(c, amount, type) {
  var tr = type && natural(c, cap(low(type)) + ' Absorption'); if (!tr || amount <= 0) return null;
  var got = c.hp > 0 ? healCreature(c, amount) : 0; return { taken: 0, notes: [c.name + ' drinks it in' + (got ? ' and heals' : '')] };
}

// ── Swallowed ────────────────────────────────────────────────
function swallow(c, t, a, result) {
  if (hasCond(t, 'Swallowed')) return;
  var size = (actText(c, a).match(/(Small|Medium|Large) or smaller/) || [])[1], g = gripOn(t);
  if (!(g && String(g.by) === String(c.id)) && !hasCond(t, 'Restrained')) { if (a.name === 'Swallow') result.notes.push(t.name + ' isn\'t in its grip, so it only bites'); return; }
  if (size && sizeRank(t) > SIZE_ORDER.indexOf(size)) { result.notes.push(t.name + ' is too big to swallow'); return; }
  letGo(t); dropCond(t, 'Restrained'); if (!sufferCondition(t, 'Swallowed')) return;
  t.condMeta.Swallowed = { by: c.id, dice: a.swallow.dice, type: a.swallow.type }; result.notes.push(t.name + ' is swallowed whole');
}
function letOut(t, line) {
  var w = t.condMeta && t.condMeta.Swallowed, at = (w && mapState.tokens[w.by]) || mapState.tokens[t.id]; dropCond(t, 'Swallowed'); if (!at) return;
  for (var r = 1, spot = null; r < 5 && !spot; r++) for (var dx = -r; dx <= r && !spot; dx++) for (var dy = -r; dy <= r && !spot; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && openSquare(at.x + dx, at.y + dy, t)) spot = { x: at.x + dx, y: at.y + dy };
  if (spot) mapState.tokens[t.id] = spot;
  if (t.hp > 0) sufferCondition(t, 'Prone'); if (line) { logCombat(line, 'round'); showToast(line, 'info'); }
}
// Before every redraw: whoever is inside goes where the monster goes, and falls out when it dies
function tidyBellies() {
  combatants.forEach(function(t) {
    if (!hasCond(t, 'Swallowed')) return; var w = t.condMeta && t.condMeta.Swallowed, c = w && byId(w.by);
    if (!w) return; if (!c || c.hp <= 0) return letOut(t, t.name + ' crawls out');
    var at = mapState.tokens[c.id]; if (at) mapState.tokens[t.id] = { x: at.x, y: at.y };
  });
}
// ── Damage that comes with a turn ────────────────────────────
// Asked one after the other. The DM types what the dice say, or lets them roll.
var hurtLine = [];
function turnHurts(c) {
  var b = hasCond(c, 'Bleeding') && c.condMeta && c.condMeta.Bleeding; if (b && c.hp > 0) hurtLine.push({ title: c.name + ' is bleeding', note: b.dice + ' at the start of their turn. Any healing closes the wound.', dice: b.dice, type: '', ids: [c.id], say: 'lost blood', stop: 'Bleeding', stopSays: 'It has stopped' });
  if (c.hp > 0 && sunHurts(c) && natural(c, 'Vampire Weaknesses')) hurtLine.push({ title: c.name + ' stands in the sun', note: '20 radiant at the start of every turn in the light.', dice: '20', type: 'radiant', ids: [c.id], say: 'burned in the sunlight' });
  nightTerror(c); clingHurts(c); barbs(c);
  var held = c.hp > 0 ? combatants.filter(function(t) { var w = hasCond(t, 'Swallowed') && t.condMeta && t.condMeta.Swallowed; return w && String(w.by) === String(c.id) && !t.isDead; }) : [];
  if (held.length) { var w = held[0].condMeta.Swallowed; hurtLine.push({ title: 'Inside ' + c.name, note: held.map(function(t) { return t.name; }).join(' and ') + ': ' + w.dice + ' ' + w.type + '.' + (w.save ? ' ' + w.save : ''), dice: w.dice, type: w.type, ids: held.map(function(t) { return t.id; }), say: (w.type === 'acid' ? 'was burned by the acid' : 'was crushed') + ' inside ' + c.name }); }
  var hot = c.hp > 0 && natural(c, 'Fire Aura'), at = (mapState.tokens || {})[c.id];
  var near = hot && at ? combatants.filter(function(t) { var p = mapState.tokens[t.id]; return t !== c && t.type !== c.type && t.hp > 0 && p && gapFt(at, p) <= 5; }) : [];
  if (near.length) { var d = (hot.text.match(/\((\d+d\d+)\)/) || [])[1] || '3d6'; hurtLine.push({ title: c.name + '\'s flames', note: 'Too close: ' + near.map(function(t) { return t.name; }).join(', ') + '. ' + d + ' fire.', dice: d, type: 'fire', ids: near.map(function(t) { return t.id; }), say: 'was burned by the flames around ' + c.name }); }
  nextHurt();
}
function nextHurt() {
  var h = hurtLine[0]; if (!h || document.getElementById('hurt-modal')) return;
  var c0 = h.ask && byId(h.ids[0]), sv = c0 ? saveAdvFor(c0, true, h.zone.ab, { condition: h.zone.meta.condition, type: h.type }) : 0;
  popup('hurt-modal', 400, 2640, '<h3>' + esc(h.title) + '</h3><p>' + esc(h.note) + '</p>' + (c0 ? '<div class="fold-row mt-3" style="align-items:center;"><input id="hurt-save" type="number" min="1" max="20" inputmode="numeric" aria-label="Its save" placeholder="d20" style="flex:0 0 92px;font-size:22px;text-align:center;"><button class="btn btn-ghost" onclick="document.getElementById(\'hurt-save\').value=rollD20WithAdvState(' + sv + ')">Roll</button><span class="grow note">Its save, ' + signed(saveBonusFor(c0, h.zone.ab)) + (sv > 0 ? ', advantage' : sv < 0 ? ', disadvantage' : '') + '</span></div>' : '') + '<div class="fold-row mt-3" style="align-items:center;"><input id="hurt-dmg" type="number" min="0" inputmode="numeric" aria-label="Damage" placeholder="' + h.dice + '" style="flex:0 0 92px;font-size:22px;text-align:center;">' +
    '<button class="btn btn-ghost" onclick="document.getElementById(\'hurt-dmg\').value=rollDiceExpr(\'' + h.dice + '\').total">Roll</button><span class="grow"></span><button class="btn btn-gold" onclick="hurtNow()">Deal it</button></div>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="hurtSkip()">' + (h.stopSays || 'Not this time') + '</button></div>', function() {});
  document.getElementById(c0 ? 'hurt-save' : 'hurt-dmg').focus();
}
function hurtNow() {
  var h = hurtLine.shift(), v = document.getElementById('hurt-dmg').value, n = Math.floor((v === '' ? rollDiceExpr(h.dice).total : Math.max(0, parseInt(v, 10) || 0)) / (h.half ? 2 : 1)), sr = document.getElementById('hurt-save'), roll = sr ? Math.min(20, parseInt(sr.value, 10) || 0) : 0; shut('hurt-modal');
  snapshotBeforeAction(h.title);
  if (h.zone) { zoneNow(h, n, roll); if (window.cloudSaveNow) window.cloudSaveNow(); return nextHurt(); }
  h.ids.forEach(function(id) {
    var c = byId(id); if (!c) return; var def = applyDamageWithDefenses(c, n, h.type), was = c.hp, r = applyHpDamage(c, def.taken, {});
    logCombat(c.name + ' ' + h.say + also(r.notes), 'damage', def.taken + (h.type ? ' ' + h.type : '') + ', ' + was + ' to ' + c.hp + ' HP'); if (def.taken) checkConcentration(c, def.taken);
  });
  if (h.then) h.then(n); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); nextHurt();
}
function hurtSkip() {
  var h = hurtLine.shift(); shut('hurt-modal'); if (h.skip) { h.skip(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); } if (h.stop) { var c = byId(h.ids[0]); if (c) { dropCond(c, h.stop); logCombat(c.name + ' is no longer ' + low(h.stop), 'info'); renderCombatants(); if (window.cloudSave) window.cloudSave(); } }
  nextHurt();
}

// ── Starting a turn too close ────────────────────────────────
function tooClose(c) {
  var tok = mapState.tokens || {}, me = tok[c.id]; if (!me || c.hp <= 0 || outOfPlay(c)) return;
  combatants.forEach(function(x) {
    var at = tok[x.id]; if (x === c || x.type === c.type || x.type === 'neutral' || c.type === 'neutral' || x.hp <= 0 || x.hidden || !at || lurks(x)) return;
    var able = combatantCanAct(x).ok, calm = (c.calm || []).indexOf(x.id) >= 0, ft = gapFt(at, me), near = function(tr) { return ft <= parseInt((tr.text.match(/within (\d+)/) || [])[1], 10); }, dc = function(tr) { return parseInt((tr.text.match(/DC (\d+)/) || [])[1], 10); };
    var no = function(k) { return (c.conditionImmune || []).indexOf(k) >= 0 || shrugsOff(c, k); };
    var smell = natural(x, 'Stench'), fear = natural(x, 'Fear Aura'), gaze = natural(x, 'Petrifying Gaze'), daze = natural(x, 'Confusing Gaze');
    if (smell && !calm && near(smell) && !no('Poisoned')) promptSave(c, 'con', dc(smell), { source: x.name + '\'s stench', condition: 'Poisoned', duration: 1, leave: { kind: 'calm', id: x.id }, prompt: 'The smell is unbearable. Roll a d20.' });
    if (fear && !calm && able && near(fear) && !no('Frightened')) promptSave(c, 'wis', dc(fear), { source: x.name, by: x.id, condition: 'Frightened', duration: 1, leave: { kind: 'calm', id: x.id }, prompt: 'Terror rolls off it. Roll a d20.' });
    if (gaze && able && near(gaze) && !wallIn(at, me) && !hasCond(c, 'Blinded') && !hasCond(c, 'Petrified') && !hasCond(x, 'Blinded') && !(c.condMeta && c.condMeta.Restrained && c.condMeta.Restrained.stone))
      promptSave(c, 'con', dc(gaze), { source: x.name + '\'s gaze', condition: 'Restrained', away: true, leave: { kind: 'stone', deep: /by 5 or more/.test(gaze.text) }, prompt: 'Your eyes meet, and your skin goes hard. Roll a d20.' });
    if (daze && able && near(daze) && !wallIn(at, me) && !hasCond(c, 'Blinded') && !hasCond(x, 'Blinded') && !no('Confused')) promptSave(c, 'cha', dc(daze), { source: x.name + '\'s gaze', condition: 'Confused', duration: 1, leave: { kind: 'muddled', how: 'gaze', now: true }, away: true, prompt: 'Too many eyes, and none of them make sense. Roll a d20.' });
    tooNear(c, x, near, dc, no, able, calm);
  });
}
// A spider's venom doesn't kill: at 0 HP they are stable, and can't move a finger for an hour
function paralysed(c) {
  if (c.hp > 0 || c.isDead) return; c.conditions = c.conditions || []; if (c.type === 'ally' && !hasCond(c, 'Stable')) c.conditions.push('Stable'); c.deathFail = 0; c.deathSuccess = 0;
  sufferCondition(c, 'Poisoned', { duration: 600 }); sufferCondition(c, 'Paralyzed', { duration: 600 });
  logCombat(c.name + ' isn\'t dying, but the venom keeps them stiff as a board for an hour', 'damage'); showToast(c.name + ' is stable, and paralyzed for an hour', 'info', 5000);
}
// A rakshasa's claw: no rest does them any good
function sleepsBadly(pc) {
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }), why = c ? hasCond(c, 'Cursed') && ((c.condMeta || {}).Cursed || {}).why : (pc.marks || {}).why;
  return /nightmares/.test(why || '');
}
function tossAndTurn() { var l = aliveHeroes().filter(sleepsBadly); if (!l.length) return; var t = sayNames(l.map(function(p) { return p.name; })) + (l.length > 1 ? ' have' : ' has') + ' nightmares and gets nothing out of the rest'; if (l.length > 1) t = t.replace('gets', 'get'); logCombat(t, 'damage'); showToast(t, 'danger', 7000); }
// The rest of an Acid Arrow, at the end of their turn
function stillBurns(c) {
  var b = fx(c, 'burns'); if (!b || c.hp <= 0) return; var e = b.effects.burns; endEffect(c, b);
  hurtLine.push({ title: 'The ' + e.type + ' eats into ' + c.name, note: e.dice + ' more at the end of their turn.', dice: e.dice, type: e.type, ids: [c.id], say: 'burned on' }); nextHurt();
}
function splashes(t, name, dice, type) { hurtLine.push({ title: 'The ' + name + ' splashes ' + t.name, note: 'A miss still does half of ' + dice + '. Type what the dice show, the app halves it.', dice: dice, type: type, half: true, ids: [t.id], say: 'was splashed' }); nextHurt(); }
function turnToStone(c) { dropCond(c, 'Restrained'); if (sufferCondition(c, 'Petrified')) { logCombat(c.name + ' turned to stone', 'death'); showToast(c.name + ' turned to stone', 'danger'); } }
// Not looking at it: no save, but it's hard to fight something you can't see
function lookAway(c, ps) { sufferCondition(c, 'Looking away'); logCombat(c.name + ' looks away', 'info', ps.source); renderCombatants(); if (window.cloudSave) window.cloudSave(); }
function eyesShut(c, t) { // 1: easier to hit, -1: harder
  var stares = function(x) { return natural(x, 'Petrifying Gaze') || natural(x, 'Confusing Gaze'); };
  return hasCond(c, 'Looking away') && stares(t) ? -1 : hasCond(t, 'Looking away') && stares(c) ? 1 : 0;
}

// ── What a hero carries home ─────────────────────────────────
var LASTING = ['Cursed', 'Rotting', 'Diseased', 'Petrified'];
function noMind(c) { return hasCond(c, 'Stunned') && !!((c.condMeta || {}).Stunned || {}).mind; }
function keepMarks(pc, c) {
  var l = LASTING.filter(function(k) { return hasCond(c, k); }); if (noMind(c)) l.push('Stunned');
  var long = (c.buffs || []).filter(function(b) { return b.rounds > 100 && !b.link; }); // Mage Armor and the like
  if (!c.hpCut && !l.length && !long.length) { delete pc.marks; return; }
  pc.marks = { cut: c.hpCut || 0, conds: l, why: (c.condMeta && c.condMeta.Cursed && c.condMeta.Cursed.why) || '' }; if (long.length) pc.marks.buffs = JSON.parse(JSON.stringify(long));
}
function wearMarks(pc, c) {
  var m = pc.marks; if (!m) return;
  if (m.cut) { c.hpCut = m.cut; c.maxHp = Math.max(1, c.maxHp - m.cut); c.hp = Math.min(c.hp, c.maxHp); }
  c.conditions = c.conditions.concat(m.conds || []); if (m.why) c.condMeta = Object.assign({}, c.condMeta, { Cursed: { why: m.why } }); if ((m.conds || []).indexOf('Stunned') >= 0) c.condMeta = Object.assign({}, c.condMeta, { Stunned: { mind: true } });
  if (m.buffs) { c.buffs = JSON.parse(JSON.stringify(m.buffs)); c.buffs.forEach(function(b) { if (b.effects && b.effects.maxHp) { c.maxHp += b.effects.maxHp; c.hp = Math.min(c.maxHp, Math.max(c.hp, pc.currentHp || 0)); } }); }
}
// A long night: drained life comes back, mummy rot eats on
function sleepItOff() {
  strengthBack();
  combatants.forEach(function(c) { if (c.type !== 'ally') return; c.calm = []; dropCond(c, 'Bleeding'); if (c.hpCut && !hasCond(c, 'Rotting')) { c.maxHp += c.hpCut; delete c.hpCut; } });
  party.forEach(function(pc) { var m = pc.marks; if (!m) return; m.buffs = lessPale((m.buffs || []).filter(function(b) { return (b.effects || {}).check; })); if (!m.buffs.length) delete m.buffs; if (m.conds.indexOf('Rotting') < 0) m.cut = 0; if (!m.cut && !m.conds.length && !m.buffs) delete pc.marks; });
  combatants.forEach(function(c) { if (c.type === 'ally' && hasCond(c, 'Rotting') && !c.isDead) { leave(c, { kind: 'drain', n: rollDiceExpr('3d6').total }); if (c.hpCut) logCombat('Mummy rot eats away at ' + c.name, 'damage'); } });
}
// End of a turn: somebody inside may have hurt it enough to be spat out
function digest(c) {
  var w = hasCond(c, 'Swallowed') && c.condMeta && c.condMeta.Swallowed, by = w && byId(w.by), got = w && w.dealt || 0; if (!w) return; w.dealt = 0; if (!by || by.hp <= 0) return;
  var t = ((statsFor(by) || {}).actions || []).map(function(a) { return String(a.text || '').match(/takes (\d+) damage or more[\s\S]*?DC (\d+) Constitution/); }).filter(Boolean)[0];
  if (t && got >= +t[1]) promptSave(by, 'con', +t[2], { source: 'Hurt from the inside', leave: { kind: 'spit', id: c.id } });
}
