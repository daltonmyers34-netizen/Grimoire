// ============================================================
// HIDING: a Stealth roll against what the other side notices. The one who hides rolls it (heroes on their phone,
// creatures in the roll box), the number to beat is the best passive Perception among whoever is looking.
// Nobody hides from someone who can see them plainly, unless the DM says so.
// ============================================================
function noticeOf(c) {
  var n = c.type === 'ally' && heroOf(c) && !shapeOf(c) ? 10 + checkBonusFor(c, 'perception') : 0;
  if (!n) { var m = /passive Perception (\d+)/i.exec((statsFor(c) || {}).senses || ''); n = m ? +m[1] : 10 + monsterCheck(c, 'perception'); }
  return n + 5 * edgeOn(c, 'perception').n;
}
// Everybody on the other side who is awake and could notice
function lookersFor(c) {
  return combatants.filter(function(e) { return e.type !== c.type && e.type !== 'neutral' && e.hp > 0 && !e.hidden && !lurks(e) && !outOfPlay(e) && !hasCond(e, 'Asleep') && !hasCond(e, 'Unconscious') && !hasCond(e, 'Petrified') && !noMind(e); });
}
function seesPlain(e, c) {
  var tok = mapState.tokens || {}, a = tok[e.id], b = tok[c.id]; if (!a || !b || hasCond(e, 'Blinded') || hasCond(c, 'Invisible') || wallIn(a, b) || !canSee(e, c)) return false;
  return !coverFrom(mapState, a, b, e, c, knows(heroOf(c), 'Naturally Stealthy') ? combatants : []);
}
// Goblins, spies and shadows do some things as a bonus action
function quickFor(c, key) {
  if (combatActive && !actionAvailable(c, 'bonus')) return false;
  return !!(natural(c, 'Cunning Action') && /^(Dash|Disengage|Hide)$/.test(key) || natural(c, 'Nimble Escape') && /^(Disengage|Hide)$/.test(key) || natural(c, 'Shadow Stealth') && key === 'Hide' || natural(c, 'Aggressive') && key === 'Dash' || natural(c, 'Light on the Feet') && /^(Dash|Disengage)$/.test(key));
}
function tryHide(c, cost, sure) {
  var who = lookersFor(c), plain = who.filter(function(e) { return seesPlain(e, c); }), hero = c.type === 'ally' && !!heroOf(c), names = sayWho(plain);
  if (plain.length && !sure) return askFair(c, [c.name + ' wants to hide, but ' + names + ' can see them plainly.'], function() { tryHide(c, cost, true); }, function() { if (hero) rejectPlayer(c, cap(names) + ' can see you plainly. Get behind something first'); }, hero);
  snapshotBeforeAction(c.name + ' hiding'); if (combatActive) spendActionFor(c, cost);
  if (!who.length) { hideAnswered(c, 99); return; }
  promptCheck(c, 'stealth', Math.max.apply(null, who.map(noticeOf)), { label: 'Stealth to hide', source: 'Hide', open: 'The better you roll, the fewer of them notice.', contest: { hide: c.id } }); renderCombatants();
}
function hideAnswered(c, total) {
  var saw = lookersFor(c).filter(function(e) { return noticeOf(e) > total; }), line = saw.length ? c.name + ' tried to hide, but ' + sayWho(saw) + ' noticed' : c.name + ' slipped out of sight';
  if (!saw.length && !hasCond(c, 'Hidden')) c.conditions = (c.conditions || []).concat('Hidden');
  if (!saw.length) { c.condMeta = Object.assign({}, c.condMeta); c.condMeta.Hidden = { n: total }; } // somebody who looks for them has to beat this
  logCombat(line, 'info', total < 99 ? total + ' against passive Perception ' + Math.max.apply(null, lookersFor(c).map(noticeOf)) : ''); showToast(line, saw.length ? 'warn' : 'success');
  if (saw.length && c.type === 'ally') rejectPlayer(c, cap(sayWho(saw)) + ' noticed you', 'Not hidden');
  renderCombatants(); if (window.cloudSave) window.cloudSave();
}

// ── Looking for whoever hid ──────────────────────────────────
function hidingFrom(c) { return combatants.filter(function(t) { return t.type !== c.type && t.type !== 'neutral' && t.hp > 0 && hasCond(t, 'Hidden') && !outOfPlay(t) && !t.hidden; }); }
// `total` on Perception against the Stealth roll each of them made (or what they'd get on average). Whoever it reaches is found
function findHiders(c, total) {
  var tok = mapState.tokens || {}, all = hidingFrom(c).filter(function(t) { return !tok[c.id] || !tok[t.id] || !wallIn(tok[c.id], tok[t.id]); }); if (!all.length) return [];
  var got = all.filter(function(t) { var h = (t.condMeta || {}).Hidden; return total >= (h && h.n ? h.n : 10 + checkBonusFor(t, 'stealth')); });
  got.forEach(function(t) { dropCond(t, 'Hidden'); if (t.type === 'ally' && heroOf(t)) rejectPlayer(t, c.name + ' spotted you', 'Not hidden any more'); });
  if (got.length) logCombat(c.name + ' spotted ' + sayWho(got), 'info', total + ' on Perception'); else logCombat(c.name + ' looked around and found nobody', 'info', total + ' on Perception');
  showToast(got.length ? c.name + ' spots ' + sayWho(got) : c.name + ' looks around and finds nobody', 'info'); return got;
}
function peerAbout(c) {
  var b = checkBonusFor(c, 'perception'), n = hidingFrom(c).length;
  requestRolls(c.name + ' looks around', [{ id: 'r', label: 'Perception', sub: signed(b), adv: edgeOn(c, 'perception').n }], function(r) { var me = byId(c.id), t = (parseInt(r.r, 10) || 1) + b; if (!me) return; if (n) findHiders(me, t); else showToast(me.name + ' got ' + t + ' on Perception', 'info', 6000); renderCombatants(); renderMap(); if (window.cloudSaveNow) window.cloudSaveNow(); });
  return n ? 'Somebody is hiding from it' : 'Nobody is hiding from it';
}
// "Search" in the Act window: an action
function dmSearch(id) {
  var c = byId(id); if (!c) return; askFair(c, brokenRules(c, { name: 'Search', kind: 'other' }), function() { snapshotBeforeAction(c.name + ' searching'); if (combatActive) spendActionFor(c, 'action'); shut('dm-act-modal'); peerAbout(c); renderCombatants(); });
}
