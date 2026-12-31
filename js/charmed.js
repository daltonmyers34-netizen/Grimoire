// ============================================================
// CHARMED: `condMeta.Charmed.by` is who did it. Nobody hurts the one who charmed them (charmedBy, asked for heroes
// and creatures alike), and what being hurt does depends on where it came from (charmRule): a new save, or it's over.
// ============================================================
// { stir: 'save' or 'end', by: 'any' or 'side' (only the charmer and their friends) }
function charmRule(source, who) {
  var n = low(source || ''); if (/^dominate/.test(n)) return { stir: 'save', by: 'any' };
  if (/^(charm person|animal friendship|suggestion|mass suggestion)$/.test(n)) return { stir: 'end', by: 'side' };
  var a = who && ((statsFor(who) || {}).actions || []).find(function(x) { return low(x.name) === n; }), text = a && a.text || '';
  return /suffers any harm|takes any damage|takes damage/.test(text) ? { stir: 'save', by: 'any' } : /anything harmful/.test(text) ? { stir: 'save', by: 'side' } : /hurts them/.test(text) ? { stir: 'end', by: 'side' } : null;
}
// From sufferCondition, which made `m`
function charmMeta(m, o) {
  var who = o.by && byId(o.by) || o.link && combatants.find(function(x) { return x.name === o.link.caster; }), r = charmRule(o.spell, who); if (who) { m.by = who.id; m.side = who.type; }
  if (r) { m.stir = r.stir; m.from = r.by; if (o.dc) { m.hurtSave = o.ability || o.was; m.hurtDC = o.dc; } delete m.saveAbility; delete m.saveDC; }
}
function charmedBy(c, t) { var m = c && t && hasCond(c, 'Charmed') && (c.condMeta || {}).Charmed; return !!m && String(m.by) === String(t.id); }
// Somebody charmed got hurt (from applyHpDamage). `by`: who did it, when that's known
function charmStirs(c, by, notes) {
  var m = hasCond(c, 'Charmed') && (c.condMeta || {}).Charmed; if (!m || !m.stir || c.hp <= 0) return;
  if (m.from === 'side' && !(by && by.type === m.side)) return;
  if (m.stir === 'end') { dropCond(c, 'Charmed'); notes.push(c.name + ' sees clearly again'); return; }
  var o = { kind: 'shake', condition: 'Charmed', source: 'Charmed', prompt: 'The pain cuts through the charm. Roll a d20.' }, id = c.id, ab = low(m.hurtSave || 'wis'), dc = m.hurtDC || 13;
  setTimeout(function() { var now = byId(id); if (now && hasCond(now, 'Charmed') && now.hp > 0) promptSave(now, ab, dc, o); }, 0); // after the hit itself is settled
}
// The one who did it is dead: so is the charm
function tidyCharms() {
  combatants.forEach(function(c) { var m = hasCond(c, 'Charmed') && (c.condMeta || {}).Charmed, who = m && m.by && byId(m.by); if (m && m.by && (!who || who.type !== 'ally' && who.hp <= 0)) { dropCond(c, 'Charmed'); logCombat(c.name + ' isn\'t charmed any more', 'heal'); } });
}
