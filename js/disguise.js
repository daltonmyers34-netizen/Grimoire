// ============================================================
// SOMEBODY WHO ISN'T WHAT THEY SEEM: a hag as an old woman, a dragon in human form, a doppelganger behind the bar.
// While `c.mask` is there the creature goes by another name, stands there like anybody else, and the phones and the
// TV get nothing that gives it away (publicCombatant). Its real numbers and attacks stay (`c.base`).
// c.mask = { name, look, size, type }: what comes back with "Show what it is", or by itself when it dies.
// ============================================================
var MASKS = ['Old woman', 'Beggar', 'Traveler', 'Merchant', 'Guard', 'Priest', 'Noble'];
function trueName(c) { return statsName(c) ? cap(baseCreatureName(c.base || (c.mask || c).name)) : baseCreatureName((c.mask || c).name); }
// "the old woman" for anybody, "Marta Fell" for somebody with a name
function asSeen(name, a) { var plain = MASKS.indexOf(name) >= 0 || / [a-z]/.test(name) || !!knownMonster(name); return !plain || npcs.some(function(n) { return tableName(n.name) === name; }) ? name : a ? anA(name) : 'the ' + low(name); }
// Another name, everywhere the old one was written down
function renameCreature(c, name) {
  var was = c.name; if (was === name) return; c.name = name;
  combatants.forEach(function(x) {
    Object.keys(x.condMeta || {}).forEach(function(k) { if (x.condMeta[k].linkedCaster === was) x.condMeta[k].linkedCaster = name; });
    (x.buffs || []).forEach(function(b) { if (b.link && b.link.caster === was) b.link.caster = name; });
  });
  (mapState.props || []).forEach(function(p) { var h = String(p.hold || '').split('|'); if (h[0] === was && h.length > 1) p.hold = name + '|' + h.slice(1).join('|'); });
}
function putMask(c, name, foe) {
  name = String(name || '').trim().slice(0, 40); if (!name || !c || c.type === 'ally' && isHero(c.name)) return false;
  if (!c.mask) c.mask = { name: c.name, look: c.look || '', size: c.size || '', type: c.type }; if (statsFor(c)) c.base = c.base || cap(baseCreatureName(c.name));
  if (c.name !== name) renameCreature(c, isHero(name) || combatants.some(function(x) { return x !== c && x.name === name; }) ? numberedName(name) : name);
  delete c.look; c.size = (knownMonster(name) || {}).size || 'Medium'; c.type = foe ? 'enemy' : 'neutral'; return true;
}
// One of your own people who is a person on paper and something else in the stat block: in disguise from the start
function maskPerson(c, n, foe) {
  var s = c && statsFor(c); if (!s || !n || s.type === 'humanoid' || !/human|elf|elv|dwarf|halfling|gnome|orc|tiefling|goliath|genasi/i.test(n.race || '')) return;
  c.mask = { name: c.name, look: cap(c.base || ''), size: s.size || '', type: 'enemy' }; c.size = 'Medium'; c.type = foe ? 'enemy' : 'neutral';
}
function dropMask(c, hush) {
  var m = c && c.mask; if (!m) return; var was = c.name, real = trueName(c), own = m.name === was; if (!hush) snapshotBeforeAction('showing what ' + was + ' is');
  delete c.mask; if (!own) renameCreature(c, combatants.some(function(x) { return x !== c && x.name === m.name; }) ? numberedName(m.name) : m.name);
  if (m.look) c.look = m.look; else delete c.look; if (m.size) c.size = m.size; else delete c.size; c.type = m.calm ? 'neutral' : m.type === 'neutral' ? 'enemy' : m.type; // calm: found out, but it never meant any harm
  if (c.hidden) return; var said = cap(asSeen(baseCreatureName(was))) + ' was really ' + (own || knownMonster(baseCreatureName(c.name)) ? anA(real) : c.name);
  logCombat(said, 'round'); remember('scene', { text: said }); if (!hush || c.hp <= 0) entrance = { id: c.id, n: uniqueId(), mask: was, as: own ? real : '' };
}
function showTrue(id) { var c = byId(id); if (!c || !c.mask) return; shut('dm-act-modal'); dropMask(c); renderCombatants(); syncCombatState(); }
function tidyMasks() { combatants.forEach(function(c) { if (c.mask && c.hp <= 0) dropMask(c, true); }); }

// ── The window ───────────────────────────────────────────────
var _mask = null;
function askMask(id) {
  var c = byId(id); if (!c) return; _mask = { id: id, foe: !!(c.mask ? c.type === 'enemy' : combatActive && c.type === 'enemy' && !c.hidden) };
  var folk = npcs.filter(function(n) { return !combatants.some(function(x) { return x.name === tableName(n.name); }); }).slice(0, 8).map(function(n) { return tableName(n.name); });
  var chips = function(list) { return '<div class="chips mt-2">' + list.map(function(n) { return '<button class="btn btn-ghost btn-sm" data-n="' + esc(n) + '" onclick="maskPick(this.dataset.n)">' + esc(n) + '</button>'; }).join('') + '</div>'; };
  popup('mask-modal', 480, 2650, '<h3>' + esc(trueName(c)) + ' in disguise</h3><p class="note">The phones and the TV show somebody else until you press "Show what it is". Its attacks and numbers stay the same.</p>' +
    '<div class="field-group mt-3"><label for="mask-name">Who do the players see?</label><input id="mask-name" maxlength="40" autocomplete="off" placeholder="Old woman" value="' + esc(c.mask ? c.name : '') + '" onkeydown="if(event.key===\'Enter\')maskGo()"></div>' + chips(MASKS) +
    (folk.length ? '<p class="note mt-3">Or one of your own people</p>' + chips(folk) : '') +
    '<div class="chips mt-3">' + [[false, 'Seems harmless'], [true, 'Clearly an enemy']].map(function(o) { return '<button class="btn btn-sm mask-side ' + (o[0] === _mask.foe ? 'btn-gold' : 'btn-ghost') + '" onclick="maskSide(' + o[0] + ',this)">' + o[1] + '</button>'; }).join('') + '</div>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="maskGo()">Put it on</button><button class="btn btn-ghost" onclick="shut(\'mask-modal\')">Cancel</button></div>');
}
function maskSide(foe, el) { _mask.foe = foe; document.querySelectorAll('.mask-side').forEach(function(b) { b.classList.toggle('btn-gold', b === el); b.classList.toggle('btn-ghost', b !== el); }); }
function maskPick(n) { document.getElementById('mask-name').value = n; maskGo(); }
function maskGo() {
  var el = document.getElementById('mask-name'), c = byId(_mask.id), was = c && c.name; if (!el.value.trim()) { fillIn(el, 'Who do they look like?'); return; }
  shut('mask-modal'); if (!c) return; snapshotBeforeAction('disguising ' + was); putMask(c, el.value, _mask.foe); renderCombatants(); syncCombatState(); showToast('The players see ' + asSeen(c.name, true) + ' now', 'success');
}
// The same in a whole line: "a tavern with a green hag disguised as an old woman"
var MASK_WORDS = "\\s*,?\\s+(?:disguised|in disguise|posing) as (?:an? |the )?([a-z' -]{2,30}?)(?=[,.;:]|$| (?:at|in|on|with|and|near|behind|by|who|from|next|during)\\b)";
function maskIn(text, name) { var m = String(text).match(new RegExp(name.replace(/[^a-z' ]/gi, '.') + MASK_WORDS, 'i')); return m ? cap(m[1].trim()) : ''; }
function sansMasks(text) { return String(text).replace(new RegExp(MASK_WORDS, 'gi'), ' '); } // or "posing as a guard" puts a guard there too
// "green hag as an old woman", "green hag disguised as Marta": [who it is, what they see]
function readMask(text) {
  var m = String(text || '').trim().match(/^(.{3,40}?)\s*,?\s+(?:disguised as|in disguise as|posing as|as)\s+(?:an?\s+|the\s+)?(.{2,40})$/i); if (!m) return null;
  var who = m[1].replace(/^(an?|the)\s+/i, ''), db = knownMonster(who); return db ? [db.name, cap(m[2].trim())] : null;
}
