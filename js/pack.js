// ============================================================
// A PACK — five ghouls take their turn in one window instead of five.
// Same creatures share one initiative (kinInit), so they stand together in the turn order.
// The DM picks who goes for whom and rolls (or lets the app), every hit is settled by
// resolveCombatAction like any other, and one Undo takes the whole thing back.
// ============================================================
function kinInit(name, bonus) {
  var base = low(baseCreatureName(name)), kin = combatants.find(function(c) { return c.type === 'enemy' && c.hp > 0 && c.init && low(baseCreatureName(c.name)) === base; });
  return kin ? kin.init : Math.max(1, 1 + Math.floor(Math.random() * 20) + (parseInt(bonus) || 0));
}
// Whoever's turn it is, and the ones like it right behind
function packOf(c) {
  var at = combatants.indexOf(c), out = []; if (!combatActive || !c || c.type !== 'enemy' || at !== currentTurn || c.owner) return [];
  for (var i = at; i < combatants.length; i++) { var o = combatants[i]; if (o.hp <= 0 || o.hidden || lurks(o)) continue; if (o.type !== 'enemy' || low(baseCreatureName(o.name)) !== low(baseCreatureName(c.name)) || i > at && round === 1 && o.surprised) break; out.push(o); }
  return out;
}
var _pack = null;
function packAttacks(c) { return (c.actions || []).filter(function(a) { return a.kind === 'attack' && !a.forcesSave && !a.noDamage && ['bonus', 'legendary', 'reaction'].indexOf(a.cost) < 0 && !spentWhy(c, a); }); }
function packWho(id) { return combatants.find(function(c) { return c.id === id; }); }
// What an attack is worth against somebody ordinary: how hard, how likely, and what else it does
function packWorth(a) { return avgHit(a) * Math.max(1, 7 + (parseInt(a.bonus) || 0)) * (a.applyCondition || a.onHitSave ? 1.4 : 1); }
// The same on this very target: a bow next to somebody is no good
function packOn(c, a, t) { var n = computeAttackContext(c, t, a).net; return packWorth(a) * (n > 0 ? 1.3 : n < 0 ? 0.6 : 1); }
// The set of swings that does most from where it stands, best first
function packPlan(c) {
  var M = multiOf(c), did = c === combatants[currentTurn] && (c.turnUsed || {}).swung || {}, best = null; if (!M || !M.ways) return null;
  var worth = {}; packAttacks(c).forEach(function(a) { worth[plainName(a.name)] = Math.max.apply(null, inReach(c, a).map(function(t) { return packOn(c, a, t); }).concat(0)); });
  waysLeft(M, did).forEach(function(w) { var l = []; Object.keys(w).forEach(function(k) { for (var i = did[k] || 0; i < w[k]; i++) l.push(k); }); var v = l.reduce(function(n, k) { return n + (worth[k] || 0); }, 0); if (!best || v > best.v) best = { v: v, l: l.sort(function(a, b) { return (worth[b] || 0) - (worth[a] || 0); }) }; });
  return best && best.v ? best.l : null;
}
// Everything one of them could do from where it stands: [{ a, t }], best guess first
function packChoices(c, swing) {
  var list = packAttacks(c), multi = low((statsFor(c) || {}).multiText || ''), named = list.filter(function(a) { return multi.indexOf(low(a.name).replace(/s$/, '')) >= 0; }).sort(function(a, b) { return multi.indexOf(low(a.name).replace(/s$/, '')) - multi.indexOf(low(b.name).replace(/s$/, '')); }), plan = packPlan(c), out = [];
  var want = plan ? list.find(function(a) { return plainName(a.name) === plan[Math.min(swing, plan.length - 1)]; }) : named[Math.min(swing, named.length - 1)];
  list.forEach(function(a) { inReach(c, a).forEach(function(t, i) { out.push({ a: a, t: t, i: i, w: packOn(c, a, t) }); }); });
  var top = {}; out.forEach(function(o) { top[o.a.name] = Math.max(top[o.a.name] || 0, o.w); });
  return out.sort(function(x, y) { return (y.a === want) - (x.a === want) || top[y.a.name] - top[x.a.name] || list.indexOf(x.a) - list.indexOf(y.a) || x.i - y.i; });
}

function openPack(id) {
  var c = packWho(id), all = c ? packOf(c) : []; if (all.length < 2) return; _pack = { ids: all.map(function(o) { return o.id; }), rows: [] };
  all.forEach(function(o) {
    var used = o === c ? o.turnUsed || {} : {}, n = o === c && !actionAvailable(o, 'action') && !used.attacksMade ? 0 : attacksPerActionFor(o) - (used.attacksMade || 0), plan = packPlan(o); if (plan && n > 0) n = plan.length; if (!combatantCanAct(o).ok || drinking(o)) n = 0;
    for (var k = 0; k < n; k++) _pack.rows.push({ id: o.id, swing: k, pick: 0, roll: '' });
  });
  drawPack();
}
function drinking(c) { return clungTo(c) && clingKind(c).drinks ? clungTo(c) : null; } // a stirge that's hanging on doesn't attack
function packKind() { return manyOf(low(baseCreatureName(packWho(_pack.ids[0]).name))); }
function drawPack() {
  var far = [], html = _pack.rows.map(function(r, i) {
    var c = packWho(r.id), ch = packChoices(c, r.swing); if (!ch.length) { if (far.indexOf(c) < 0) far.push(c); return ''; }
    if (r.pick >= ch.length) r.pick = 0; var on = ch[r.pick], ctx = on && computeAttackContext(c, on.t, on.a);
    return '<div class="item-row pack-row"><div class="grow"><b>' + esc(c.name) + '</b><select aria-label="What ' + esc(c.name) + ' does" onchange="packKeep();_pack.rows[' + i + '].pick=+this.value;drawPack()">' + ch.map(function(o, n) { return '<option value="' + n + '"' + (n === r.pick ? ' selected' : '') + '>' + esc(o.a.name + ' on ' + o.t.name) + '</option>'; }).join('') + '<option value="-1"' + (r.pick < 0 ? ' selected' : '') + '>Nothing</option></select>' +
      (on ? '<small class="' + (ctx.net > 0 ? 'good' : ctx.net < 0 ? 'foe' : '') + '">' + signed(on.a.bonus) + (ctx.net > 0 ? ', advantage: roll two, type the higher' : ctx.net < 0 ? ', disadvantage: roll two, type the lower' : '') + '</small>' : '') + '</div>' +
      (on ? '<input type="number" class="dm-roll-input" data-row="' + i + '" min="1" max="20" inputmode="numeric" placeholder="d20" aria-label="d20 for ' + esc(c.name) + '" value="' + r.roll + '">' : '') + '</div>';
  }).join('');
  var busy = _pack.ids.map(packWho).filter(function(c) { return c && drinking(c); });
  popup('pack-modal', 470, 2600, '<h3>The ' + _pack.ids.length + ' ' + esc(packKind()) + '</h3>' + busy.map(function(c) { return '<p class="note">' + esc(c.name) + ' hangs on to ' + esc(drinking(c).name) + ' and drinks at the start of its turn.</p>'; }).join('') + (html ? '<p class="note">Type what the dice show, or leave a box empty and the app rolls it.</p><div class="pack-list">' + html + '</div>' : '') +
    (far.length ? '<div class="fold-row mt-2" style="align-items:center;"><span class="note grow">' + esc(sayNames(far.map(function(c) { return c.name; }))) + (far.length === 1 ? ' has' : ' have') + ' nobody in reach.</span>' + (far.some(packCanWalk) ? '<button class="btn btn-ghost btn-sm" onclick="packCloser()">Move ' + (far.length === 1 ? 'it' : 'them') + ' closer</button>' : '') + '</div>' : '') +
    '<div class="modal-btns">' + (html ? '<button class="btn btn-gold" onclick="packHits()">See who hits</button>' : '<button class="btn btn-gold" onclick="packEnd()">End their turns</button>') + '<span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'pack-modal\')">Close</button></div>', function() {});
}
function packKeep() { document.querySelectorAll('#pack-modal input[data-row]').forEach(function(i) { _pack.rows[+i.dataset.row].roll = i.value; }); }

// ── Walking up ───────────────────────────────────────────────
function packFeet(c) { var s = statsFor(c), fly = /\b(?:fly)\s+(\d+)/.exec(String((s && s.speed) || '')); return Math.max(0, combatantSpeedFt(c, Math.max(parseInt(c.speed) || parseInt(s && s.speed) || 30, fly ? +fly[1] : 0)) - (combatants[currentTurn] === c ? c.turnUsed && c.turnUsed.movedFt || 0 : earlyFeet(c))); }
function packCanWalk(c) { return mapState.tokens[c.id] && !(_pack.walked || {})[c.id] && packFeet(c) >= 5 && !!packSpot(c); }
function packSpot(c) {
  var at = mapState.tokens[c.id], heroes = combatants.filter(function(o) { return o.type === 'ally' && o.hp > 0 && mapState.tokens[o.id]; }), reach = Math.max.apply(null, [5].concat(packAttacks(c).map(function(a) { return a.thrown || parseInt(a.range) || 5; })));
  var W = walkFrom(mapState, at, packFeet(c), whoWalks(c), combatants), near = heroes.map(function(h) { return walkFrom(mapState, mapState.tokens[h.id], 1e9); });
  var spots = Object.keys(W).filter(function(k) { return k !== 'back'; }).map(function(k) { var q = k.split(','), p = { x: +q[0], y: +q[1], ft: W[k] }; p.hit = heroes.some(function(h) { var t = mapState.tokens[h.id]; return gapFt(p, t) <= reach && !wallIn(p, t); }); p.left = Math.min.apply(null, near.map(function(N) { return N[k] === undefined ? 1e9 : N[k]; }).concat(1e9)); return p; })
    .filter(function(p) { return openSquare(p.x, p.y, c) && !trapAt(p); });
  var now = Math.min.apply(null, near.map(function(N) { var d = N[at.x + ',' + at.y]; return d === undefined ? 1e9 : d; }).concat(1e9));
  return spots.filter(function(p) { return p.hit; }).sort(function(a, b) { return a.ft - b.ft; })[0] || spots.filter(function(p) { return p.left < now; }).sort(function(a, b) { return a.left - b.left || a.ft - b.ft; })[0] || null;
}
function packCloser() {
  packKeep(); snapshotBeforeAction('moving the ' + packKind()); _pack.walked = _pack.walked || {};
  _pack.ids.map(packWho).filter(function(c) { return c && mapState.tokens[c.id] && !_pack.walked[c.id] && _pack.rows.some(function(r) { return r.id === c.id; }) && !packChoices(c, 0).length; }).forEach(function(c) {
    var p = packSpot(c), was = mapState.tokens[c.id]; if (!p) return; mapState.tokens[c.id] = { x: p.x, y: p.y }; _pack.walked[c.id] = 1; if (combatants[currentTurn] === c) ensureTurnUsed(c).movedFt = (c.turnUsed.movedFt || 0) + p.ft; else c.early = { r: round, ft: earlyFeet(c) + p.ft };
    zoneWalk(c, was, walkSteps(mapState, was, p) || [p]);
  });
  renderCombatants(); renderMap(); syncMapState(); drawPack();
}

// ── Who hits, and for how much ───────────────────────────────
function packHits() {
  packKeep(); _pack.go = [];
  _pack.rows.forEach(function(r) {
    var c = packWho(r.id), ch = packChoices(c, r.swing), on = ch[r.pick]; if (!on) return; var typed = parseInt(r.roll), ok = typed >= 1 && typed <= 20, ctx = computeAttackContext(c, on.t, on.a), roll = ok ? typed : rollD20WithAdvState(ctx.net), hr = attackHitResult(c, on.t, on.a, roll);
    _pack.go.push({ id: c.id, t: on.t.id, a: on.a, roll: roll, hr: hr, dice: hr.hit ? critDiceFor(c, on.a, hr.crit) : '', auto: !ok });
  });
  if (!_pack.go.length) return packEnd();
  popup('pack-modal', 470, 2600, '<h3>The ' + esc(packKind()) + ' attack</h3><div class="pack-list">' + _pack.go.map(function(g, i) {
    var c = packWho(g.id), t = packWho(g.t);
    return '<div class="item-row pack-row"><div class="grow"><b>' + esc(c.name) + '</b> <span class="' + (g.hr.hit ? 'foe' : 'note') + '">' + (g.hr.crit ? 'crits ' : g.hr.hit ? 'hits ' : 'misses ') + esc(t.name) + '</span><small>' + esc(g.a.name) + ', ' + g.hr.total + ' against AC ' + g.hr.effAC + (g.dice ? '. Roll ' + esc(g.dice) : '') + '</small></div>' +
      (g.hr.hit ? '<input type="number" class="dm-roll-input" data-hit="' + i + '" min="0" inputmode="numeric" placeholder="Damage" aria-label="Damage from ' + esc(c.name) + '" value="' + (g.auto ? rollDiceExpr(g.dice).total : '') + '">' + (grabDC(c, g.a, t) ? '<button class="btn btn-ghost btn-sm" onclick="packGrab(' + i + ',this)">Grab instead</button>' : '') : '') + '</div>';
  }).join('') + '</div><div class="modal-btns"><button class="btn btn-gold" onclick="packRun()">' + (_pack.go.some(function(g) { return g.hr.hit; }) ? 'Deal the damage' : 'Go on') + '</button><span class="grow"></span><button class="btn btn-ghost" onclick="drawPack()">Back</button></div>', function() {});
}
function packGrab(i, b) { var g = _pack.go[i]; g.grab = !g.grab; b.classList.toggle('btn-gold', g.grab); b.classList.toggle('btn-ghost', !g.grab); var n = document.querySelector('#pack-modal input[data-hit="' + i + '"]'); if (n) n.disabled = g.grab; }
function packRun() {
  document.querySelectorAll('#pack-modal input[data-hit]').forEach(function(i) { var v = parseInt(i.value); if (v >= 0) _pack.go[+i.dataset.hit].dmg = v; });
  snapshotBeforeAction('the ' + packKind() + ' attacking'); _pack.base = undoStack[undoStack.length - 1]; _pack.n = 0; _pack.asked = 0; _pack.said = [];
  _pack.ids.map(packWho).forEach(function(c) { if (c && c !== combatants[currentTurn]) c.turnUsed = { actions: 0, bonus: false, movedFt: 0 }; });
  packStep();
}
// One after the other, so the TV can show each, and a player with a Shield spell gets asked
function packStep() {
  clearTimeout(_pack.wait); var P = _pack; if (!document.getElementById('pack-modal') || undoStack.indexOf(P.base) < 0) { shut('pack-modal'); return; }
  undoStack.length = undoStack.indexOf(P.base) + 1; renderUndo(); var g = P.go[P.n], ask = window.pendingReaction;
  if (ask) { if (P.asked !== ask.id) packSay('<div class="fold-row mt-2" style="align-items:center;"><span class="grow">' + esc(ask.targetName) + ' can answer with ' + esc(ask.offers.map(function(o) { return o.spell; }).join(' or ')) + '</span><button class="btn btn-ghost btn-sm" onclick="clearPendingReaction();if(window.cloudSaveNow)cloudSaveNow();packStep()">Don\'t wait</button></div>'); P.asked = ask.id; P.wait = setTimeout(packStep, 300); return; }
  if (!g) return packSay('done'); var c = packWho(g.id), t = packWho(g.t); if (!c || c.hp <= 0 || !combatantCanAct(c).ok) { P.n++; return packStep(); }
  if (!t || t.hp <= 0 && !g.sure) { // whoever it was meant for is down already
    var more = inReach(c, g.a); packSay('<p class="mt-2">' + esc(t ? t.name : 'They') + ' is down. ' + esc(c.name) + ' rolled ' + (g.roll + g.hr.bonus) + ' to hit. Now what?</p><div class="chips mt-2">' + more.map(function(o) { return '<button class="btn btn-ghost btn-sm" onclick="_pack.go[_pack.n].t=' + o.id + ';packStep()">Go for ' + esc(o.name) + '</button>'; }).join('') +
      '<button class="btn btn-ghost btn-sm" onclick="_pack.n++;packStep()">Hold back</button>' + (t && !t.isDead ? '<button class="btn btn-ghost btn-sm" onclick="_pack.go[_pack.n].sure=1;packStep()">Attack them anyway</button>' : '') + '</div>'); return;
  }
  if (sanctuaryAsks(c, t, packStep, function() { P.n++; packStep(); })) return;
  var was = combatLog.length && combatLog[0], o = { roll: g.roll, source: 'dm' }; if (g.dmg !== undefined) o.damageRoll = g.dmg; if (g.grab) o.damageRoll = 0; resolveCombatAction(c.id, t.id, g.grab ? grabOnly(g.a) : g.a, o); P.n++;
  var said = combatLog.slice(0, Math.max(0, combatLog.indexOf(was) < 0 ? 1 : combatLog.indexOf(was))).reverse(); P.said = P.said.concat(said.map(function(l) { return l.text; }));
  packSay(null); P.wait = setTimeout(packStep, 750);
}
function inPack(c) { return !!_pack && _pack.ids.indexOf(c.id) >= 0 && !!document.getElementById('pack-modal'); }
// Gnolls and hyenas: whoever brought somebody down runs on, half its speed, and bites again. Only ways that give nobody a free swing
function packWild() {
  return _pack.ids.map(packWho).filter(Boolean).map(function(c) {
    var a = c.hp > 0 && combatantCanAct(c).ok && bitesAgain(c)[0], tok = mapState.tokens || {}, at = tok[c.id]; if (!a || !at) return null;
    var W = walkFrom(mapState, at, Math.floor(combatantSpeedFt(c, heroBaseSpeed(c)) / 10) * 5, whoWalks(c), combatants), near = combatants.filter(function(x) { return x.type === 'ally' && x.hp > 0 && tok[x.id] && !outOfPlay(x); });
    var guard = near.filter(function(x) { return !x.reactionUsed && combatantCanAct(x).ok && gapFt(tok[x.id], at) <= 5; });
    var spots = Object.keys(W).filter(function(k) { return k !== 'back'; }).map(function(k) { var q = k.split(','); return { x: +q[0], y: +q[1], ft: W[k] }; }).concat({ x: at.x, y: at.y, ft: 0 })
      .filter(function(p) { return !p.ft || openSquare(p.x, p.y, c) && !trapAt(p) && guard.every(function(x) { return gapFt(tok[x.id], p) <= 5; }); });
    var go = near.map(function(t) { var p = spots.filter(function(s) { return gapFt(s, tok[t.id]) <= 5 && !wallIn(s, tok[t.id]); }).sort(function(x, y) { return x.ft - y.ft; })[0]; return p && { t: t, p: p }; }).filter(Boolean).sort(function(x, y) { return x.p.ft - y.p.ft; }).slice(0, 3);
    return go.length ? { c: c, a: a, go: go } : null;
  }).filter(Boolean);
}
function packBite(i, j) {
  var o = (_pack.wild || [])[i], g = o && o.go[j]; if (!g) return; var c = o.c, t = g.t, a = o.a, ctx = computeAttackContext(c, t, a);
  requestRolls(c.name + ', ' + a.name + ' on ' + t.name, [{ id: 'r', label: 'To hit', sub: [signed(a.bonus)].concat(ctx.notes).join(', '), adv: ctx.net }], function(res) {
    var roll = parseInt(res.r); if (!roll || !document.getElementById('pack-modal')) return; var at = mapState.tokens[c.id];
    ensureTurnUsed(c).bonus = true; if (g.p.ft) { mapState.tokens[c.id] = { x: g.p.x, y: g.p.y }; zoneWalk(c, at, walkSteps(mapState, at, g.p) || [g.p]); renderMap(); syncMapState(); }
    _pack.go.push({ id: c.id, t: t.id, a: Object.assign({}, a, { free: 'Rampage' }), roll: roll, hr: attackHitResult(c, t, a, roll) }); packStep();
  });
}
function packSay(more) {
  var P = _pack, done = more === 'done'; P.wild = done ? packWild() : [];
  var wild = P.wild.map(function(o, i) { return '<p class="mt-2">' + esc(o.c.name) + ' goes wild and bites again. Who?</p><div class="chips mt-2">' + o.go.map(function(g, j) { return '<button class="btn btn-ghost btn-sm" onclick="packBite(' + i + ',' + j + ')">' + esc(g.t.name) + (g.p.ft ? ', ' + g.p.ft + ' ft to walk' : '') + '</button>'; }).join('') + '</div>'; }).join('');
  popup('pack-modal', 470, 2600, '<h3>The ' + esc(packKind()) + '</h3><div class="pack-list">' + P.said.map(function(s) { return '<div class="item-row"><span>' + esc(s) + '</span></div>'; }).join('') + '</div>' + wild + (done || !more ? '' : more) +
    '<div class="modal-btns">' + (done ? '<button class="btn btn-gold" onclick="packEnd()">Next turn</button><span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'pack-modal\')">Not yet</button>' : '') + '</div>', function() {});
  var l = document.querySelector('#pack-modal .pack-list'); if (l) l.scrollTop = l.scrollHeight;
}
// All their turns are over: conditions tick and saves come up for each, like always
function packEnd() {
  var ids = _pack.ids, n = ids.length, first = null; shut('pack-modal');
  while (n-- > 0 && combatActive && combatants[currentTurn] && ids.indexOf(combatants[currentTurn].id) >= 0) { nextTurn(); if (!first) { first = undoStack[undoStack.length - 1]; first.label = 'ending the ' + packKind() + '\' turn'; } else undoStack.length = undoStack.indexOf(first) + 1; }
  renderUndo();
}
