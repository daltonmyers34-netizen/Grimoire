// ============================================================
// WHAT THE FAMOUS ONES ARE FAMOUS FOR: a beholder's middle eye, the tarrasque's shell, a rakshasa no spell can touch,
// a hydra snapping with every head. Read from the trait names in monster-stats, like nature.js.
// ============================================================

// ── The middle eye ───────────────────────────────────────────
// A cone on the map that stays where the DM turned it and goes along when the creature moves (carryZones).
// A beholder's switches off magic in it, a death tyrant's healing
var EYE_FT = 150;
function eyeOf(c) { return natural(c, 'Antimagic Eye') ? 'Antimagic Eye' : natural(c, 'Dead Eye') ? 'Dead Eye' : ''; }
function eyeCone(c) { return (mapState.props || []).find(function(p) { return p.eye === c.id; }); }
function inCone(from, aim, ft, p) {
  var vx = p.x - from.x, vy = p.y - from.y, dx = aim.x - from.x, dy = aim.y - from.y, far = Math.hypot(vx, vy), d = Math.hypot(dx, dy);
  return far > 0 && d > 0 && far * 5 <= ft && (vx * dx + vy * dy) / (far * d) >= 0.883 && !wallIn(from, p);
}
function eyeOn(p, name) { return p && (mapState.props || []).find(function(z) { return z.eye && z.spell === name && inCone(z, { x: z.tx, y: z.ty }, z.r * 5, p); }); }
function deadEyed(c) { return !!eyeOn((mapState.tokens || {})[c.id], 'Dead Eye'); }
function eyeCatches(c, aim) {
  var me = mapState.tokens[c.id]; return combatants.filter(function(t) { var p = mapState.tokens[t.id]; return t !== c && p && t.hp > 0 && !t.hidden && !outOfPlay(t) && inCone(me, aim, EYE_FT, p); });
}
function eyeStrip(c) {
  var name = eyeOf(c), me = name && mapState.tokens[c.id]; if (!me || !combatActive || c.hidden || c.hp <= 0) return ''; var on = eyeCone(c), seen = {};
  var ways = combatants.filter(function(t) { return t.type !== c.type && t.type !== 'neutral' && t.hp > 0 && !t.hidden && mapState.tokens[t.id] && !outOfPlay(t); }).map(function(t) { return { t: t, who: eyeCatches(c, mapState.tokens[t.id]) }; })
    .filter(function(w) { var k = w.who.map(function(t) { return t.id; }).sort().join(); return w.who.length && !seen[k] && (seen[k] = true); });
  var caught = on ? eyeCatches(c, { x: on.tx, y: on.ty }) : [], dead = name === 'Dead Eye';
  return '<div class="act-box eye-box"><div><b>The middle eye</b><small>' + esc(!on ? 'Shut. ' + (dead ? 'Nobody it looks at can heal.' : 'Where it looks, magic stops working. Its own rays too.') : (dead ? 'Nobody can heal in front of it' : 'No magic works in front of it') + (caught.length ? ': ' + sayNames(caught.map(function(t) { return t.name; })) : '') + '.') + '</small></div><div class="chips">' +
    ways.map(function(w) { return '<button class="btn btn-ghost btn-sm" onclick="turnEye(' + c.id + ',' + w.t.id + ')">Look at ' + esc(sayNames(w.who.filter(function(t) { return t.type !== c.type; }).map(function(t) { return t.name; }))) + '</button>'; }).join('') +
    (on ? '<button class="btn btn-ghost btn-sm" onclick="turnEye(' + c.id + ')">Shut it</button>' : '') + '</div></div>';
}
function turnEye(id, at) {
  var c = byId(id), me = c && mapState.tokens[id], aim = mapState.tokens[at], name = c && eyeOf(c); if (!me || !name) return;
  snapshotBeforeAction(c.name + (aim ? ' turning its eye' : ' shutting its eye'));
  mapState.props = (mapState.props || []).filter(function(p) { return p.eye !== id; });
  if (aim) { var p = markBlast('cone', me, aim, EYE_FT, '', null); delete p.brief; p.color = name === 'Dead Eye' ? '127,174,106' : '184,166,255'; p.spell = name; p.eye = p.rides = id; }
  var who = aim ? eyeCatches(c, aim).filter(function(t) { return t.type !== c.type; }).map(function(t) { return t.name; }) : [];
  logCombat(!aim ? c.name + ' shut its middle eye' : c.name + ' turned its middle eye on ' + sayNames(who), 'info');
  renderMap(); syncMapState(); renderCombatants(); if (window.cloudSave) window.cloudSave(); dmOpenActMenu(id);
}
// It closes when the creature dies, hides or leaves (before every redraw of the map)
function tidyEyes() {
  if (!(mapState.props || []).some(function(p) { return p.eye; })) return;
  mapState.props = mapState.props.filter(function(p) { var c = p.eye && byId(p.eye); return !p.eye || c && c.hp > 0 && !c.hidden && mapState.tokens[c.id] && !outOfPlay(c); });
}

// ── Spells that do nothing to it ─────────────────────────────
function shrugs(c, name, level, t) {
  if (!c || !t || c === t || c.type === t.type) return '';
  if (natural(t, 'Limited Magic Immunity') && level <= 6) return name + ' slides right off ' + t.name + '.';
  if (natural(t, 'Reflective Carapace') && offShell(name)) return name + ' bounces off ' + t.name + '\'s shell.';
  return '';
}
function offShell(name) { var S = findSpell(name) || {}; return /^magic missile$/i.test(name) || S.aoeShape === 'line' || !!S.attackRoll && (S.range || 0) > 5 || S.kind === 'attack' && !S.forcesSave && !S.aoeFt && (S.range || 0) > 5; }
// A 6 on a d6 sends it back where it came from
function shellAnswers(c, name, list) {
  var t = list.find(function(x) { return natural(x, 'Reflective Carapace') && offShell(name); }); if (!t) return;
  askText('Does it fly back at ' + c.name + '?', { number: true, value: rollDiceExpr('1d6').total, ok: 'Use this', note: name + ' did nothing to ' + t.name + '. Roll a d6, or keep the number the app rolled: on a 6 the shell sends it back.' }, function(v) {
    var me = byId(c.id); if (parseInt(v) !== 6 || !me) return; logCombat(name + ' came flying back at ' + me.name, 'damage'); showToast('Roll ' + name + ' against ' + me.name + ', then put the damage in here', 'info', 8000); openHPModal(me.id);
  });
}

// ── A hydra's heads ──────────────────────────────────────────
// Every head beyond the first has its own reaction, only for opportunity attacks. True: one of those was spent
function headSnaps(c) { if (!natural(c, 'Reactive Heads') || (c.snaps || 0) >= 4) return false; c.snaps = (c.snaps || 0) + 1; return true; }

// ── Traits with a button ─────────────────────────────────────
// Something the stat block calls a trait, but that somebody decides to do (added to its actions by learnStats, done by OWN_WAYS)
var TRAIT_ACTS = {
  'Second Breath': { cost: 'bonus', perDay: 1 }, 'Divine Eminence': { cost: 'bonus', slot: 1 }, 'Consume Life': { cost: 'bonus' }
};
function traitActions(s) {
  return (s.traits || []).filter(function(t) { return TRAIT_ACTS[t.name]; }).map(function(t) { return Object.assign({ name: t.name, kind: 'other', text: t.text }, TRAIT_ACTS[t.name]); });
}
Object.assign(OWN_WAYS, {
  'Second Breath': function(c) { return c.name + ' gets ' + healCreature(c, 20) + ' HP back'; },
  'Divine Eminence': function(c) { giveEffect(c, 'Divine Eminence', 1, { extraDamageOnHit: '3d6', extraDamageType: 'radiant', weapon: true }); return 'Its weapon does 3d6 more radiant until the end of this turn'; },
  'Consume Life': { who: 'dying', ft: 5, does: function(c, t) { promptSave(t, 'con', 10, { source: c.name + '\'s ' + 'light', magic: true, leave: { kind: 'die', feeds: c.id }, prompt: 'It wants the last of your life. Roll a d20.' }); return t.name + ' has to hold on, or die'; } }
});

// ── Failing isn't the end: a champion rolls again ────────────
function againLeft(c) { var t = c && natural(c, 'Won\'t Go Down'); return t ? Math.max(0, (/^Three/.test(t.text) ? 3 : 2) - (c.again || 0)) : 0; }
// Asked in the roll box under a save that came up short, like a legendary resistance (resistWaits in boss.js)
function againWaits(row, save, v) {
  var c = byId(save.id), n = againLeft(c), box = row.nextElementSibling; if (!n) return false; if (box && box.className === 'resist-ask') return true;
  box = document.createElement('div'); box.className = 'resist-ask'; box.innerHTML = '<span class="grow">' + (v + save.bonus) + ' fails. It may roll again, ' + (n > 1 ? n + ' times' : 'once') + ' today.</span><button class="btn btn-gold btn-sm">Roll again</button><button class="btn btn-ghost btn-sm">Let it fail</button>';
  var freeze = function(on) { row.querySelectorAll('input, button').forEach(function(x) { x.disabled = on; }); };
  box.querySelectorAll('button').forEach(function(b, k) { b.onclick = function() {
    box.remove(); if (k) { row.dataset.resist = 'no'; return dmRollApply(); }
    c.again = (c.again || 0) + 1; logCombat(c.name + ' won\'t go down and rolls again', 'info'); freeze(false); var i = row.querySelector('input'); i.value = ''; i.focus();
  }; });
  freeze(true); row.after(box); return true;
}
// A necromancer gets something out of every death its spells cause, once a turn
function feedsOnDeath(c, t, name, level) {
  if (!c || !t || t.hp > 0 || !natural(c, 'Feeds on Death') || !living(t) || c.fedAt === turnStamp()) return;
  var S = findSpell(name.replace(/^.*'s /, '')) || {}, l = level || S.level || 0; if (!l) return; var got = healCreature(c, l * (low(S.damageType || '') === 'necrotic' ? 3 : 2)); c.fedAt = turnStamp();
  if (got) logCombat(c.name + ' drew strength from the death', 'heal', '+' + got + ' HP');
}
// Holding on to a barbed devil hurts
function barbs(c) {
  if (c.hp <= 0 || !natural(c, 'Barbed Hide')) return; var g = gripOn(c), who = g && byId(g.by); if (!who || who.hp <= 0) return;
  hurtLine.push({ title: who.name + ' is holding ' + c.name, note: 'Its hide is all barbs. 1d10 piercing.', dice: '1d10', type: 'piercing', ids: [who.id], say: 'was cut by the barbs' });
}

// ── Somebody else in there ───────────────────────────────────
// An intellect devourer climbs into a head that's empty or helpless. The body stays where it is with `Taken over` on it,
// the devourer is Away inside (condMeta.Away.in), and the DM moves the body until it drops or the thing is driven out
function emptyHeads(c) { return combatants.filter(function(t) { return t !== c && t.type !== c.type && t.hp > 0 && !outOfPlay(t) && !hasCond(t, 'Taken over') && (heroOf(t) || /humanoid/i.test(kindOf(t))) && (noMind(t) || !combatantCanAct(t).ok) && within(c, t, 5); }); }
function takenOver(c) { return hasCond(c, 'Taken over'); }
function stealBody(c, t) {
  ['Stunned', 'Incapacitated', 'Unconscious', 'Asleep', 'Paralyzed', 'Entranced'].forEach(function(k) { if (hasCond(t, k)) dropCond(t, k); });
  t.conditions = (t.conditions || []).concat('Taken over'); t.condMeta = Object.assign({}, t.condMeta); t.condMeta['Taken over'] = { by: c.id };
  sufferCondition(c, 'Away', { keep: true }); c.condMeta.Away = { in: t.id };
  logCombat(c.name + ' climbed into ' + t.name + '\'s head', 'damage'); showToast('You run ' + t.name + ' now. It knows everything they knew', 'info', 7000);
}
// Before every redraw: it comes out when the body drops, or when either mark is taken off
function tidyBodyThieves() {
  combatants.slice().forEach(function(c) {
    var A = (c.condMeta || {}).Away, t = hasCond(c, 'Away') && A && A.in && byId(A.in); if (!(hasCond(c, 'Away') && A && A.in)) return;
    if (t && takenOver(t) && t.hp > 0 && !t.isDead) return;
    dropCond(c, 'Away'); var at = t && mapState.tokens[t.id], q = at && freeNear(at, c); if (q) mapState.tokens[c.id] = q; c.hp = c.maxHp;
    logCombat(c.name + ' came out of ' + (t ? t.name + '\'s head' : 'hiding'), 'damage'); if (!t || t.isDead) return; dropCond(t, 'Taken over');
    setTimeout(function() { askSure('Does ' + t.name + ' die? By the rules an empty head means death, unless a Wish brings the brain back right away. It\'s your story, so it\'s your call.', t.name + ' dies', function() { var x = byId(t.id); if (!x) return; snapshotBeforeAction(x.name + '\'s death'); dieNow(x); logCombat(x.name + ' died', 'damage'); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); }); }, 0);
  });
  combatants.forEach(function(t) { if (takenOver(t) && !combatants.some(function(c) { var A = (c.condMeta || {}).Away; return hasCond(c, 'Away') && A && A.in === t.id; })) dropCond(t, 'Taken over'); });
}
OWN_WAYS['Body Thief'] = { who: 'empty', ft: 5, does: function(c, t) {
  var b = checkBonusFor(c, 'int'); requestRolls(c.name + ' goes for ' + t.name + '\'s mind', [{ id: 'r', label: c.name, sub: 'Intelligence, ' + signed(b) }], function(r) {
    var n = (parseInt(r.r, 10) || 1) + b, me = byId(c.id), x = byId(t.id); if (!me || !x) return;
    promptCheck(x, 'int', n, { label: 'Intelligence', source: c.name + '\'s body theft', open: 'Something is trying to get into your head. Keep it out.', contest: { by: me.id, on: x.id, what: 'body', total: n } }); renderCombatants();
  }); return 'Both roll Intelligence';
} };
OWN_WAYS.Detect = function(c) { return peerAbout(c); };
Object.keys(MONSTER_STATS).forEach(function(k) { var s = MONSTER_STATS[k], add = traitActions(s); if (add.length) s.actions = (s.actions || []).concat(add); });
