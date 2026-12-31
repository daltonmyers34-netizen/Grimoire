// ============================================================
// ORDINARY WEAPONS: a wight, a ghost or a demon takes half or nothing from a plain sword. Magic gets through, and for
// some of them silver or adamantine does too. Read from the `note` in monster-stats; the DM can change it per creature
// (Conditions window, `c.hide`). Players find out by hitting it.
// ============================================================
var WEAPON_KINDS = ['bludgeoning', 'piercing', 'slashing'];
// { cut: 'half' or 'none', but: 'silver', 'adamantine' or '', kinds } or null
function hideOf(c) {
  if (c.hide) return c.hide.cut ? c.hide : null;
  if (heroOf(c) || shapeOf(c)) return null;
  var m = /^(Half|No) damage from (.*?) from nonmagical \w+(?: that aren't (\w+))?/.exec((statsFor(c) || {}).note || ''); if (!m) return null;
  return { cut: m[1] === 'No' ? 'none' : 'half', but: /silver/.test(m[3] || '') ? 'silver' : /adamant/.test(m[3] || '') ? 'adamantine' : '', kinds: WEAPON_KINDS.filter(function(k) { return m[2].indexOf(k) >= 0; }) };
}
function metalOf(name) { return /silver/i.test(name || '') ? 'silver' : /adamant/i.test(name || '') ? 'adamantine' : ''; }
// Is there magic in this swing?
function magicSwing(c, a) {
  if (a.magical || a.spell || isMagicName(a.name || '')) return true;
  if ((c.buffs || []).some(function(b) { var e = b.effects || {}; return e.enchants && (a.fromItem || !/unarmed/i.test(a.name)) || e.blade && e.blade.name === a.name; })) return true;
  var pc = heroOf(c); if (!pc) return ['Magic Weapons', 'Angelic Weapons', 'Hellish Weapons'].some(function(n) { return !!traitOf(c, n); });
  if (shapeOf(c)) return heroLv(pc, 'Druid') >= 6 && /moon/i.test(subOf(pc, 'Druid') || '');
  return /unarmed/i.test(a.name) && classLv(pc, 'Monk') > 0 && heroLv(pc, 'Monk') >= 6;
}
function traitOf(c, name) { return ((statsFor(c) || {}).traits || []).find(function(t) { return t.name.indexOf(name) === 0; }); } // a summoned friend has them too
// What's left of a weapon's damage: '' (all of it), 'half' or 'none'
function hideCuts(t, kind, c, a) {
  if (WEAPON_KINDS.indexOf(kind) < 0 || !c || !a || a.kind === 'heal' || magicSwing(c, a)) return '';
  var h = hideOf(t); if (h && (h.kinds || WEAPON_KINDS).indexOf(kind) >= 0 && !(h.but && a.metal === h.but)) return h.cut;
  return fx(t, 'hide') ? 'half' : ''; // Stoneskin
}
function hideSays(h) { return (h.cut === 'none' ? 'No' : 'Half') + ' damage from ordinary weapons' + (h.but ? ', unless they\'re ' + (h.but === 'silver' ? 'silvered' : h.but) : ''); }
// Which heroes have nothing that gets through to it, said while the DM is adding it
function noAnswer(foe) {
  var h = hideOf(foe); if (!h) return '';
  var without = party.filter(function(pc) {
    var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }) || { name: pc.name, type: 'ally', buffs: [] };
    if ((heroSpells(pc) || []).some(function(s) { return s.dice && s.kind !== 'heal'; })) return false;
    return !effectiveActions(pc).some(function(a) { return a.kind === 'attack' && !hideCutsBy(h, c, a); });
  }).map(function(pc) { return pc.name; });
  return hideSays(h) + '.' + (without.length ? ' ' + sayNames(without) + (without.length > 1 ? ' have' : ' has') + ' nothing that gets through.' : '');
}
function hideCutsBy(h, c, a) { var k = low(a.damageType || inferDamageType(a.name)); return (h.kinds || WEAPON_KINDS).indexOf(k) >= 0 && !magicSwing(c, a) && !(h.but && a.metal === h.but); }
// The DM's button for it: all of it, half, nothing
function cycleHide() {
  var c = combatants.find(function(x) { return x.id === condTargetId; }); if (!c) return; snapshotBeforeAction('what weapons do to ' + c.name);
  var h = hideOf(c), next = { '': 'half', half: 'none', none: '' }[h ? h.cut : '']; c.hide = { cut: next, but: h && h.but || c.hide && c.hide.but || '' };
  renderDefenseChips(); renderCombatants(); syncCombatState();
}
