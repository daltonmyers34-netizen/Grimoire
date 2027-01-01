// Eye rays: a beholder and its kin fire several different ones with one action, each at somebody else if they like.
// How many comes from `rays` in the stat block; `chance` means the dice say which. The DM can change every pick.
function raysOf(c) {
  var s = c && c.type !== 'ally' && !shapeOf(c) ? statsFor(c) : null; if (!s || !s.rays) return null;
  var known = s.actions || [], seen = {}, list = (c.actions || []).filter(function(a) { return / Ray$/.test(a.name) && a.cost !== 'legendary' && !seen[a.name] && (seen[a.name] = true); });
  return list.length > 1 ? { n: s.rays.n, chance: s.rays.chance, list: list.map(function(a) { var k = known.find(function(x) { return x.name === a.name; }); return Object.assign({}, k, a, { text: k && k.text }); }) } : null;
}
// The one line for all of them in the Act window, paid for like any other action
function rayAction(c) { var R = raysOf(c); return R ? { name: 'Eye rays', kind: 'other', rays: R.n, says: numberWord(R.n) + ' different rays, ' + (R.chance ? 'by chance' : 'your pick') } : null; }
function numberWord(n) { return COUNT[n] || String(n); }
// Everyone it could look at, nearest first
function rayTargets(c, ft) {
  var tok = mapState.tokens || {}, from = tok[c.id];
  return combatants.filter(function(t) { return t.type !== c.type && t.type !== 'neutral' && t.hp > 0 && !t.hidden && !outOfPlay(t); }).map(function(t) { return { t: t, ft: from && tok[t.id] ? gapFt(from, tok[t.id]) : 0, wall: !!(from && tok[t.id] && wallIn(from, tok[t.id])) }; })
    .filter(function(x) { return x.ft <= ft && !x.wall && !inField(tok[x.t.id]) && !bellyBetween(c, x.t, combatants); }).sort(function(x, y) { return x.ft - y.ft; }).map(function(x) { return x.t; });
}
var _eyes = null;
function openRays(id, leg) {
  var c = byId(id), R = raysOf(c); if (!R) return; var ft = Math.max.apply(null, R.list.map(function(a) { return a.range || 60; })), who = rayTargets(c, ft);
  if (!who.length) { showToast(eyeCone(c) ? 'Everybody it could hit stands in front of its middle eye. Turn it or shut it first' : 'Nobody is in sight within ' + ft + ' ft', 'info'); return; }
  _eyes = { id: id, leg: !!leg, R: R, n: leg ? 1 : R.n, ft: ft, who: who, rows: [] }; pickRays();
}
function pickRays() {
  var E = _eyes, left = E.R.list.map(function(a, i) { return i; }); E.rows = [];
  for (var k = 0; k < E.n; k++) {
    var i = left.splice(Math.floor(Math.random() * left.length), 1)[0], a = E.R.list[i];
    var fit = E.who.filter(function(t) { return a.dice || !hasCond(t, a.applyCondition); }), pool = fit.length ? fit : E.who; // nobody needs to be frightened twice
    var fresh = pool.filter(function(t) { return !E.rows.some(function(r) { return r.t === t.id; }); });
    E.rows.push({ i: i, t: (fresh[0] || pool[0]).id, dmg: '' });
  }
  drawRays();
}
function rayRow(k, field, v) { var r = _eyes.rows[k]; r[field] = field === 'dmg' ? v : +v; if (field === 'i') { r.dmg = ''; drawRays(); } }
function drawRays() {
  var E = _eyes, c = byId(E.id); if (!c) return;
  popup('dm-act-modal', 500, 2600, '<h3>' + (E.n > 1 ? 'Eye rays' : 'Eye ray') + '</h3><p class="note" style="margin-bottom:12px;">' + (E.R.chance ? 'Picked by chance. If you\'d rather roll a d' + E.R.list.length + ' yourself, set the numbers it shows.' : cap(numberWord(E.n)) + ' different ones, whichever you like.') + '</p>' +
    E.rows.map(function(r, k) {
      var a = E.R.list[r.i];
      return '<div class="act-box ray-row"><div class="fold-row"><select aria-label="Which ray" onchange="rayRow(' + k + ',\'i\',this.value)">' + E.R.list.map(function(x, i) { return '<option value="' + i + '"' + (i === r.i ? ' selected' : '') + (i !== r.i && E.rows.some(function(o) { return o.i === i; }) ? ' disabled' : '') + '>' + (i + 1) + '. ' + esc(x.name) + '</option>'; }).join('') + '</select>' +
        '<select aria-label="At whom" onchange="rayRow(' + k + ',\'t\',this.value)">' + E.who.map(function(t) { return '<option value="' + t.id + '"' + (t.id === r.t ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select></div>' +
        '<p class="note">' + esc(cap(actionLine(Object.assign({}, a, { range: 0 })).replace(/, 5 ft$/, ''))) + '.' + (a.text ? ' ' + esc(a.text) : '') + '</p>' +
        (a.dice ? '<div class="fold-row" style="align-items:center;"><label class="grow" for="ray-' + k + '">Damage, <b>' + esc(a.dice) + '</b></label><input id="ray-' + k + '" type="number" min="0" value="' + esc(r.dmg) + '" oninput="rayRow(' + k + ',\'dmg\',this.value)" style="flex:0 0 84px;text-align:center;"><button class="btn btn-ghost btn-sm" onclick="rayRow(' + k + ',\'dmg\',document.getElementById(\'ray-' + k + '\').value=rollDiceExpr(\'' + esc(a.dice) + '\').total)">Roll for me</button></div>' : '') + '</div>';
    }).join('') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="fireRays()">Fire ' + (E.n > 1 ? 'them' : 'it') + '</button><button class="btn btn-ghost" onclick="pickRays()">Pick again</button><button class="btn btn-ghost" onclick="dmOpenActMenu(' + c.id + ')">Back</button></div>');
}
// One look costs one action, however many rays. They go a moment apart so the TV can show each of them
function fireRays() {
  var E = _eyes, c = byId(E.id); if (!c) return;
  snapshotBeforeAction(c.name + '\'s eye rays');
  if (payFor(c, E.leg ? { name: 'Eye ray', kind: 'other', cost: 'legendary' } : { name: 'Eye rays', kind: 'other' }, 'dm') === false) return;
  shut('dm-act-modal'); renderCombatants();
  var base = undoStack[undoStack.length - 1];
  E.rows.forEach(function(r, k) {
    var go = function() {
      var me = byId(E.id), t = byId(r.t), a = E.R.list[r.i]; if (undoStack.indexOf(base) < 0 || !me || me.hp <= 0 || !t || t.hp <= 0) return;
      letLoose(me, a, [t], !a.dice ? 0 : r.dmg !== '' ? Math.max(0, parseInt(r.dmg, 10) || 0) : rollDiceExpr(a.dice).total, null);
    };
    if (k) setTimeout(go, k * 1500); else go();
  });
}
