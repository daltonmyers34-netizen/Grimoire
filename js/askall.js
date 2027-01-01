// ============================================================
// EVERYBODY, ROLL — one question to the whole party, or some of it. Every
// phone asks at once, the totals land in the DM's window as they come in,
// and on the TV when the DM wants that. The DC stays with the DM.
// window.rollCall = { id, key, name, dc, tv, heroes: [{pcId, bonus, adv, why}], got: {pcId: {total, die}}, out }
// ============================================================
var CALL_OFTEN = ['perception', 'stealth', 'insight', 'investigation', 'athletics', 'acrobatics'];
var _callKey = 'perception', callOnTV = localStorage.getItem('dm_call_tv') !== 'off';
function callName(key) { return key.indexOf('save:') === 0 ? ABILITY[key.slice(5)] + ' save' : SKILL_ABILITY[key] ? checkLabel(key) : ABILITY[key] + ' check'; }
function callBonus(n, key) { return key.indexOf('save:') === 0 ? n.save[key.slice(5)] : n.check[key]; }
function callHero(id) { return party.find(function(p) { return p.id === id; }); }

// `only`: the heroes to start with, everyone who can stand otherwise. `why`: what they're trying, shown with the question
var _callWhy = '', _callAdv = 0;
function askAll(only, why) {
  if (!aliveHeroes().length) { showToast('Add the heroes on the Party page first', 'info'); return; }
  togglePop('dice-pop', false); _callWhy = why || ''; _callAdv = 0;
  var abil = Object.keys(ABILITY), opt = function(v) { return '<option value="' + v + '">' + callName(v) + '</option>'; };
  popup('call-modal', 470, 2500, '<h3>Ask for a roll</h3>' + (why ? '<p class="note" style="margin-bottom:10px;">' + esc(callHero(only[0]).name) + ' wants to: ' + esc(why) + '</p>' : '') + '<div class="chips" id="call-often">' + CALL_OFTEN.map(function(k) { return '<button class="chip" data-k="' + k + '" onclick="callPick(\'' + k + '\')">' + checkLabel(k) + '</button>'; }).join('') + '</div>' +
    '<div class="fold-row mt-3"><div class="field-group" style="flex:3;"><label for="call-key">Or something else</label><select id="call-key" onchange="callPick(this.value)"><optgroup label="Skills">' + Object.keys(SKILL_ABILITY).map(opt).join('') +
    '</optgroup><optgroup label="Saving throws">' + abil.map(function(k) { return opt('save:' + k); }).join('') + '</optgroup><optgroup label="Plain ability">' + abil.map(opt).join('') + '</optgroup></select></div>' +
    '<div class="field-group" style="flex:0 0 90px;"><label for="call-dc">DC</label><input id="call-dc" type="number" min="1" max="40" placeholder="none" onkeydown="if(event.key===\'Enter\')callGo()"></div></div>' +
    '<p class="note" style="margin:4px 0 0;">You can leave the DC empty. 10 is easy, 15 takes some doing, 20 is hard.</p>' +
    '<div class="chips mt-2" id="call-adv">' + [[0, 'Straight roll'], [1, 'Advantage'], [-1, 'Disadvantage']].map(function(x) { return '<button class="chip" data-n="' + x[0] + '" aria-pressed="' + !x[0] + '" onclick="callAdv(' + x[0] + ')">' + x[1] + '</button>'; }).join('') + '</div>' +
    '<div class="mt-2">' + aliveHeroes().map(function(pc) {
      var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }), on = only ? only.indexOf(pc.id) >= 0 : !(c && c.hp <= 0);
      return '<label class="item-row call-who"><input type="checkbox" id="cchk-' + pc.id + '"' + (on ? ' checked' : '') + '><span class="grow"><b>' + esc(pc.name) + '</b><small id="cnum-' + pc.id + '"></small></span></label>';
    }).join('') + '</div>' +
    '<label class="call-tv"><input type="checkbox" id="call-tv"' + (callOnTV ? ' checked' : '') + '>Show the totals on the TV</label>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="callGo()">Ask them</button><button class="btn btn-ghost" onclick="shut(\'call-modal\')">Cancel</button></div>');
  callPick(_callKey);
}
function callPick(key) {
  _callKey = key; document.getElementById('call-key').value = key;
  document.querySelectorAll('#call-often .chip').forEach(function(b) { b.setAttribute('aria-pressed', b.dataset.k === key); });
  aliveHeroes().forEach(function(pc) {
    var n = heroNumbers(pc), b = callBonus(n, key), e = n.edge[key], el = document.getElementById('cnum-' + pc.id); if (!el) return;
    el.textContent = signed(b) + (key.indexOf('save:') ? ', passive ' + (10 + b + (key === 'perception' ? n.seen || 0 : 0) + (e ? e.n * 5 : 0)) : '') + (e && e.n ? ', ' + (e.n > 0 ? 'advantage' : 'disadvantage') : '');
  });
}
function callAdv(n) { _callAdv = n; document.querySelectorAll('#call-adv .chip').forEach(function(b) { b.setAttribute('aria-pressed', +b.dataset.n === n); }); }
function callGo() {
  var key = _callKey, who = aliveHeroes().filter(function(pc) { return document.getElementById('cchk-' + pc.id).checked; });
  if (!who.length) { showToast('Tick who has to roll', 'info'); return; }
  callOnTV = document.getElementById('call-tv').checked; localStorage.setItem('dm_call_tv', callOnTV ? 'on' : 'off');
  window.rollCall = { id: uniqueId(), key: key, name: callName(key), dc: Math.max(0, parseInt(document.getElementById('call-dc').value, 10) || 0), tv: callOnTV, got: {}, say: _callWhy,
    heroes: who.map(function(pc) { var n = heroNumbers(pc), e = n.edge[key] || {}; var adv = Math.max(-1, Math.min(1, (e.n || 0) + _callAdv)); return { pcId: pc.id, bonus: callBonus(n, key), adv: adv, why: [e.why, _callAdv ? 'your DM says so' : ''].filter(Boolean).join(', ') }; }) };
  drawCall(); callSave();
}
function callSave() { if (window.cloudSaveNow) window.cloudSaveNow(); if (typeof tvPush === 'function') tvPush(); }

// The window while they roll. Rows stay where they are, so nothing jumps under the DM's hand
function drawCall() {
  var R = window.rollCall; if (!R) return; var left = R.heroes.filter(function(h) { return !R.got[h.pcId]; }).length, typed = {};
  document.querySelectorAll('#call-modal input.dm-roll-input').forEach(function(i) { if (i.value) typed[i.id] = i.value; });
  popup('call-modal', 470, 2500, '<h3>' + esc(R.name) + (R.dc ? ', DC ' + R.dc : '') + '</h3><p class="note" style="margin-bottom:8px;">' + (left ? 'Their phones are asking now. You can also type what a d20 shows here.' : callSums(R)) + '</p>' + R.heroes.map(function(h) {
    var pc = callHero(h.pcId), g = R.got[h.pcId]; if (!pc) return '';
    return '<div class="item-row"><div class="grow"><b>' + esc(pc.name) + '</b><small>' + (g ? g.die + ' on the die, ' + signed(g.total - g.die) : signed(h.bonus) + (h.adv ? (h.adv > 0 ? ', advantage' : ', disadvantage') + (h.why ? ': ' + esc(h.why) : '') : '')) + '</small></div>' +
      (g ? '<span class="call-total ' + (R.dc ? g.total >= R.dc ? 'good' : 'foe' : '') + '">' + g.total + '</span>' + (R.dc ? '<span class="call-how">' + (g.total >= R.dc ? 'made it' : 'didn\'t') + '</span>' : '')
        : '<input type="number" id="cval-' + pc.id + '" class="dm-roll-input" placeholder="d20" aria-label="d20 for ' + esc(pc.name) + '" min="1" max="20" inputmode="numeric" onchange="callTyped(' + pc.id + ')"><button class="btn btn-ghost btn-sm" onclick="callRoll(' + pc.id + ')">Roll</button>') + '</div>';
  }).join('') + '<div class="modal-btns">' + (left ? '<button class="btn btn-ghost" onclick="callRest()">Roll the rest for them</button><span class="grow"></span><button class="btn btn-ghost" onclick="callDone()">' + (left < R.heroes.length ? 'That\'s enough' : 'Never mind') + '</button>'
    : (R.dc && !R.out ? '<button class="btn btn-gold" onclick="callTell()">Tell them how it went</button>' : '') + (R.dc && callHurts(R).length ? '<button class="btn btn-ghost" onclick="callDamage()">Damage who didn\'t</button>' : '') + '<span class="grow"></span><button class="btn ' + (R.dc && !R.out ? 'btn-ghost' : 'btn-gold') + '" onclick="callDone()">Done</button>') + '</div>');
  Object.keys(typed).forEach(function(k) { var i = document.getElementById(k); if (i) i.value = typed[k]; });
}
function callSums(R) {
  var l = R.heroes.map(function(h) { return { n: (callHero(h.pcId) || {}).name || '', t: R.got[h.pcId].total }; }).sort(function(a, b) { return b.t - a.t; }), made = l.filter(function(x) { return x.t >= R.dc; }).length;
  if (l.length < 2) return R.dc ? l[0].n + (made ? ' made it.' : ' didn\'t make it.') : l[0].n + ' got ' + l[0].t + '.';
  if (!R.dc) return esc(l[0].n) + ' did best with ' + l[0].t + ', ' + esc(l[l.length - 1].n) + ' worst with ' + l[l.length - 1].t + '.';
  return (made === l.length ? 'Everybody made it.' : !made ? 'Nobody made it.' : made + ' of ' + l.length + ' made it.') + (made && made < l.length && R.key.indexOf('save:') ? ' If they do this as a group, half is enough, so ' + (made * 2 >= l.length ? 'they manage.' : 'they don\'t.') : '');
}
function callGot(id, die, extra) {
  var R = window.rollCall, h = R && R.heroes.find(function(x) { return x.pcId === id; }), pc = callHero(id); if (!h || R.got[id] || !(die > 0)) return false;
  var save = R.key.indexOf('save:') === 0, c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); die = Math.min(20, die); if (!save) die = reliable(pc, R.key, die);
  R.got[id] = { die: die, total: die + h.bonus + addTableDice(c, save ? 'save' : 'check', extra) };
  if (R.heroes.every(function(x) { return R.got[x.pcId]; })) callIn(R);
  drawCall(); callSave(); return true;
}
// All in: the best eyes in the party may find something, and the TV goes back to the table after a moment
function callIn(R) {
  if (R.tv) setTimeout(function() { if (window.rollCall === R && !R.out) { R.tv = false; callSave(); } }, 7000);
  if (!/^(perception|investigation)$/.test(R.key)) return;
  var best = R.heroes.slice().sort(function(a, b) { return R.got[b.pcId].total - R.got[a.pcId].total; }).map(function(h) { var pc = callHero(h.pcId); return { t: R.got[h.pcId].total, c: pc && combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name && (mapState.tokens || {})[x.id]; }) }; }).find(function(x) { return x.c; });
  if (best) setTimeout(function() { searchRound(best.c, best.t); }, 400);
}
function callTyped(id) { var v = parseInt(document.getElementById('cval-' + id).value, 10); if (v) callGot(id, v); }
function callRoll(id) { var h = window.rollCall.heroes.find(function(x) { return x.pcId === id; }); callGot(id, rollD20WithAdvState(h.adv)); }
function callRest() { var R = window.rollCall; R.heroes.forEach(function(h) { if (!R.got[h.pcId]) { var i = document.getElementById('cval-' + h.pcId), v = i && parseInt(i.value, 10); callGot(h.pcId, v || rollD20WithAdvState(h.adv)); } }); }
function callTell() {
  var R = window.rollCall; R.out = {}; R.heroes.forEach(function(h) { R.out[h.pcId] = R.got[h.pcId].total >= R.dc ? 1 : 0; }); R.tv = callOnTV; drawCall(); callSave();
  setTimeout(function() { if (window.rollCall === R) callDone(); }, 6000);
}
// A save with a DC usually means something hit them
function callHurts(R) { return R.key.indexOf('save:') ? [] : combatants.filter(function(c) { var pc = c.type === 'ally' && heroOf(c); return pc && R.got[pc.id] && R.got[pc.id].total < R.dc; }); }
function callDamage() { var l = callHurts(window.rollCall); callDone(); openAoEModal(); l.forEach(function(c) { var i = document.querySelector('#aoe-target-list input[data-id="' + c.id + '"]'); if (i) { i.checked = true; aoeToggle(c.id, true); } }); }
function callDone() {
  var R = window.rollCall; window.rollCall = null; shut('call-modal');
  if (R) { var l = R.heroes.filter(function(h) { return R.got[h.pcId] && callHero(h.pcId); }); if (l.length) logCombat(sayNames(l.map(function(h) { return callHero(h.pcId).name; })) + ' rolled ' + R.name.replace(/ check$/, ''), 'info', l.map(function(h) { return (l.length > 1 ? callHero(h.pcId).name + ' ' : '') + R.got[h.pcId].total; }).join(', ') + (R.dc ? ', against DC ' + R.dc : '')); }
  callSave();
}
// What leaves this computer: who has to roll and what came of it, never the DC
function publicCall() {
  var R = window.rollCall; if (!R) return null; var got = {}; Object.keys(R.got).forEach(function(k) { got[k] = R.got[k].total; });
  return { id: R.id, key: R.key, name: R.name, say: R.say || '', tv: !!R.tv, heroes: R.heroes, got: got, out: R.out || null };
}

// ── Anything a player can think of ───────────────────────────
// "I kick the table over": the phone sends the words, the DM says what it takes
var _trying = null;
function processTry(req) {
  var c = byId(req.combatantId), pc = c && heroOf(c), text = String(req.text || '').trim().slice(0, 200).replace(/[.\s]+$/, ''); if (!c || !pc || !text) return;
  if (dmHolds === c.id) return rejectPlayer(c, 'Your DM is still deciding on the last one');
  if (!requireTurn(c)) return;
  var can = combatantCanAct(c); if (!can.ok) return rejectPlayer(c, 'You\'re ' + low(can.reason));
  if (combatActive && !actionAvailable(c, 'action')) return rejectPlayer(c, 'You\'ve already used your action');
  var act = text.replace(/^(i(['’]m going to|['’]d like to| want to| try to| would like to)?|to|try to)\s+/i, ''); _trying = { id: c.id, text: act.charAt(0).toLowerCase() + act.slice(1) };
  holdOnFor(c.id);
  popup('try-modal', 440, 2550, '<h3>' + esc(c.name) + ' tries something</h3><p class="try-text">' + esc(text) + '</p>' + (combatActive ? '<label class="call-tv"><input type="checkbox" id="try-cost" checked>It takes their action</label>' : '') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="tryAnswer(\'roll\')">Ask for a roll</button><button class="btn btn-ghost" onclick="tryAnswer(\'works\')">It just works</button><button class="btn btn-ghost" onclick="tryAnswer(\'no\')">Not like that</button></div>', function() {});
}
function tryAnswer(how) {
  var T = _trying, c = T && byId(T.id), pays = (document.getElementById('try-cost') || {}).checked; _trying = null; dmHolds = 0; shut('try-modal'); if (!c) return;
  if (how === 'no') { rejectPlayer(c, 'Your DM says it won\'t work like that. Try something else, you still have your action', 'Not like that'); return; }
  snapshotBeforeAction(c.name + ' trying something'); if (pays && combatActive) spendActionFor(c, 'action');
  logCombat(c.name + ' tried something: ' + T.text, 'info'); renderCombatants(); syncCombatState(); callSave();
  if (how === 'roll') askAll([heroOf(c).id], T.text);
}

// ── A word with the DM ───────────────────────────────────────
// What a player writes only the DM sees. It waits in a corner instead of getting in the way
window.whispers = null;
function processWhisper(req) {
  var pc = callHero(req.pcId), text = String(req.text || '').trim().slice(0, 400); if (!pc || !text) return;
  window.whispers = (window.whispers || []).concat({ id: uniqueId(), pcId: pc.id, text: text }).slice(-6); drawWhispers(); keepAsking();
}
function whisperSeen(pcId, id) { window.whispers = (window.whispers || []).filter(function(x) { return id ? x.id !== id : x.pcId !== pcId; }); if (!window.whispers.length) window.whispers = null; drawWhispers(); keepAsking(); }
function drawWhispers() {
  var box = document.getElementById('whispers'), l = (window.whispers || []).filter(function(x) { return callHero(x.pcId); }); if (!l.length) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement('div'); box.id = 'whispers'; document.body.appendChild(box); }
  box.innerHTML = l.map(function(x) { return '<div class="whisper"><div class="note"><b class="ally name">' + esc(callHero(x.pcId).name) + '</b>, only to you</div><p>' + esc(x.text) + '</p><div class="chips"><button class="btn btn-ghost btn-sm" onclick="sendPlayerMessage(' + x.pcId + ',true)">Answer</button><button class="btn btn-ghost btn-sm" onclick="whisperSeen(' + x.pcId + ',' + x.id + ')">Seen</button></div></div>'; }).join('');
}
