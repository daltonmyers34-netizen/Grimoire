// ============================================================
// MYSTERY — magic items that keep their secret, and attunement.
//   it.truly    what a strange item really is. The item itself is then an ordinary one with a made-up name, so nothing
//               else in the app has to know. Studying it over a rest, Identify, a taste (potions) or the DM brings it out
//   it.attune   it only works for somebody attuned to it (three things at most). it.attuned: they are
//   it.asleep   the powers of one nobody is attuned to, put away until then
//   it.studying, it.attuning   happens with the next rest
// Neither `truly` nor `asleep` reaches the phones (doCloudWrite leaves them out). They notice by themselves when a secret comes out (itemNews).
// ============================================================
var veilLoot = false; try { veilLoot = localStorage.getItem('dm_veil') === '1'; } catch (e) {}
var MAGIC_KEYS = ['magicBonus', 'toHitBonus', 'damageBonus', 'critRange', 'riderDamage', 'onHitSave', 'vsType', 'acBonus', 'speedBonus', 'statBonuses', 'statSet', 'saveBonus', 'allAttackBonus', 'allDamageBonus', 'skillBonus', 'grantsExtraAttack', 'grantResist', 'grantImmune', 'grantVuln', 'conditionImmune', 'grantAction', 'grantSpell', 'charges', 'edge', 'spellBonus', 'lightFt', 'fly', 'swim', 'sure', 'healDice', 'buff'];
var PLAIN_THINGS = /^(ammunition|amulet|anklet|apparatus|arrows?|bag|ball|band|bead|beads|belt|boat|bolts?|book|boots|bottle|bowl|box|bracelet|bracers|brazier|brooch|broom|candle|cap|cape|carpet|chain|charm|chest|chime|circlet|claw|cloak|coin|collar|crown|crystal|cube|cup|decanter|deck|diadem|drum|dust|earring|elixir|eyes?|fan|feather|figurine|flask|flute|gauntlets?|gem|girdle|glass|gloves?|goblet|goggles|harp|hat|haversack|headband|helm|helmet|hood|horn|horseshoes|idol|instrument|iron|jug|key|lamp|lantern|lenses|locket|lute|lyre|mantle|manual|mask|medallion|mirror|necklace|oil|ointment|orb|pearl|pendant|periapt|philter|pin|pipes?|pouch|potion|quiver|relic|ring|robes?|rod|rope|sandals|sash|scarab|scepter|scroll|shield|shoes|skull|slippers|spellbook|sphere|staff|statuette|stone|talisman|tiara|token|tome|torc|totem|vest|vial|wand|whistle|wings)$/i;
var PLAIN_ARMS = /greatsword|longsword|short ?sword|scimitar|rapier|dagger|greataxe|handaxe|battleaxe|hatchet|(light |heavy |hand )?crossbow|longbow|shortbow|warhammer|light hammer|maul|mace|morningstar|flail|halberd|glaive|pike|lance|trident|javelin|spear|whip|quarterstaff|greatclub|club|sickle|sling|sword|blade|axe|bow|hammer|staff|wand/i;

var _library; function inLibrary(name) { if (!_library) { _library = {}; ITEM_LIBRARY.forEach(function(t) { _library[low(t.name)] = t; }); } return _library[low(name)]; }
function isMagicName(n) { return !/^dragon scale$/i.test(n) && (!!inLibrary(n) || cvItemTier({ name: n }) > 1 || /\+[1-3]\b/.test(n)); }
function isMagicItem(it) { return !!(it.truly || it.asleep || it.attune || isMagicName(it.name)) || MAGIC_KEYS.some(function(k) { return it[k] && ['acBonus', 'lightFt', 'healDice', 'buff'].indexOf(k) < 0; }); }
// "Flame Tongue Longsword" is a strange longsword to anyone who doesn't know it
function strangeName(it) {
  var n = low(it.name).replace(/\([^)]*\)|[+-]\s*\d+/g, ' ').replace(/\s+/g, ' ').trim(), kind = '';
  if (it.slot === 'armor') { kind = Object.keys(ARMOR_AC).filter(function(k) { return low(it.name).indexOf(k) >= 0; })[0] || 'armor'; if (/^plate$|leather|hide|padded/.test(kind)) kind += ' armor'; }
  else if (/\b(tongue|brand|avenger|defender|stealer|slayer|thrower)$/.test(n)) kind = /thrower$/.test(n) ? 'hammer' : 'sword'; // magic weapons that don't say what they are
  else if (it.slot === 'weapon') kind = (n.match(PLAIN_ARMS) || ['weapon'])[0];
  else { kind = n.split(/ of | against /)[0].split(' ').pop(); if (!PLAIN_THINGS.test(kind)) kind = (n.match(PLAIN_ARMS) || ['thing'])[0]; } if (kind === 'eyes') kind = 'lenses';
  return 'Strange ' + kind;
}
function armorBase(name, had) { var k = Object.keys(ARMOR_AC).filter(function(a) { return low(name).indexOf(a) >= 0; })[0]; return k ? ARMOR_AC[k][0] - 10 : had || 0; }
// The item as it is once everything about it is known and awake. A copy: for reading
function trueForm(it) { var x = Object.assign({}, it, it.truly || {}); if (x.asleep) Object.assign(x, x.asleep); delete x.truly; delete x.asleep; return x; }

// Puts the powers of an item to sleep or wakes them, whichever it should be now
function settleMagic(it) {
  if (it.asleep) { var s = it.asleep; delete it.asleep; delete it.acBonus; Object.assign(it, s); }
  if (it.attune === undefined && !it.truly) { var t = inLibrary(it.name); if (t && t.attune) it.attune = true; }
  if (!it.attune || it.attuned || noAttune || it.truly) return it;
  var put = {}; MAGIC_KEYS.forEach(function(k) { if (it[k] !== undefined) { put[k] = it[k]; delete it[k]; } });
  if (it.slot === 'shield') it.acBonus = 2; else if (it.slot === 'armor' && armorBase(it.name, put.acBonus)) it.acBonus = armorBase(it.name, put.acBonus);
  it.asleep = put; return it;
}
// Hides what an item is behind an ordinary one
function veil(it, seen) {
  if (it.truly) { it.name = seen || it.name; return it; }
  if (it.asleep) { Object.assign(it, it.asleep); delete it.asleep; }
  var real = {}, plain; Object.keys(it).forEach(function(k) { if (['id', 'qty', 'equipped', 'price', 'per', 'attuned', 'attuning', 'studying'].indexOf(k) < 0) { real[k] = it[k]; delete it[k]; } }); delete it.attuned; delete it.attuning;
  it.name = String(seen || strangeName(real)).slice(0, 60); it.slot = real.slot === 'weapon' && isWand(real) ? 'gear' : real.slot;
  if (it.slot === 'weapon') { plain = baseWeaponPreset(real.name) || {}; it.dice = plain.dice || real.dice; it.damageType = plain.damageType || real.damageType || 'slashing'; it.range = real.range || plain.range || 5; }
  if (it.slot === 'shield') it.acBonus = 2; if (it.slot === 'armor') it.acBonus = armorBase(real.name, real.acBonus); if (it.slot === 'gear') it.equipped = false;
  it.truly = real; return it;
}
function unveil(it) {
  if (!it.truly) return it; var real = it.truly; ['truly', 'studying', 'dice', 'damageType', 'range', 'acBonus'].forEach(function(k) { delete it[k]; });
  Object.assign(it, real); return settleMagic(it);
}
// What an item is called when it changes hands: nobody new is attuned to it
function letGoOfItem(it) { delete it.attuned; delete it.attuning; delete it.studying; return settleMagic(it); }
function attunedTo(pc) { return (pc.inventory || []).filter(function(i) { return i.attuned; }); }

function knowsIt(pc, it, how) {
  var was = it.name; unveil(it); logCombat((pc ? pc.name + ' found out about the ' + low(was) : 'No more secrets about the ' + low(was)) + '. ' + itIs(it.name) + (how ? ' (' + how + ')' : ''), 'info'); return it.name;
}
function plenty(n) { return /^(bracers|(winged )?boots|slippers|gloves|gauntlets|goggles|eyes)\b/i.test(n); }
function itIs(n) { return (plenty(n) ? 'They\'re ' : /^(armor|\+\d.*(armor|mail|leather|plate))/i.test(n) ? 'It\'s ' : /^[aeiou]/i.test(n) ? 'It\'s an ' : 'It\'s a ') + n; }
// The end of a rest: what they spent it on
function getToKnow() {
  var told = [];
  party.forEach(function(pc) {
    var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }), news = [];
    (pc.inventory || []).forEach(function(it) {
      if (it.studying && it.truly) { news.push(itIs(knowsIt(pc, it))); }
      else if (it.attuning) { delete it.attuning; if (attunedTo(pc).length < 3) { it.attuned = true; settleMagic(it); news.push('You\'re attuned to ' + it.name); logCombat(pc.name + ' is attuned to ' + it.name + ' now', 'info'); } }
    });
    if (news.length) { recomputePcCombat(pc); told.push(pc.name + ': ' + news.join('. ')); }
  });
  if (told.length) showToast(told.join('. '), 'success', 8000);
}

// ── From the phones ──────────────────────────────────────────
function processKnowItem(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; }), it = pc && (pc.inventory || []).find(function(i) { return i.id === req.itemId; }); if (!it) return;
  if (req.type === 'study') {
    if (!it.truly) return;
    if (it.slot === 'potion') { var n = knowsIt(pc, it, 'a taste'); recomputePcCombat(pc); showToast(pc.name + ' tasted it: ' + n, 'info'); }
    else if (it.studying) delete it.studying; else { it.studying = true; showToast(pc.name + ' will study the ' + low(it.name) + ' during the next rest', 'info'); }
  } else {
    if (!it.attune || it.truly) return;
    if (it.attuned) { delete it.attuned; settleMagic(it); recomputePcCombat(pc); logCombat(pc.name + ' let go of ' + it.name, 'info'); showToast(pc.name + ' isn\'t attuned to ' + it.name + ' any more', 'info'); }
    else if (it.attuning) delete it.attuning;
    else if (attunedTo(pc).length + pc.inventory.filter(function(i) { return i.attuning; }).length >= 3) { rejectPlayer({ name: pc.name }, 'Three is the most. Let go of ' + sayNames(pc.inventory.filter(function(i) { return i.attuned || i.attuning; }).map(function(i) { return i.name; })).replace(/ and ([^,]*)$/, ' or $1') + ' first.', 'You can\'t attune to more'); return; }
    else { it.attuning = true; showToast(pc.name + ' will attune to ' + it.name + ' during the next rest', 'info'); }
  }
  savePartyStorage(); renderParty(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
}

// ── The DM's side ────────────────────────────────────────────
function dmReveal(pcId, itemId) {
  var pc = party.find(function(p) { return p.id === pcId; }), it = pc && pc.inventory.find(function(i) { return i.id === itemId; }); if (!it) return;
  snapshotBeforeAction('revealing ' + it.name); knowsIt(pc, it); afterItem(pc);
}
function dmAttune(pcId, itemId) {
  var pc = party.find(function(p) { return p.id === pcId; }), it = pc && pc.inventory.find(function(i) { return i.id === itemId; }); if (!it) return;
  if (!it.attuned && attunedTo(pc).length >= 3 && !isSure(pc.name + ' is attuned to three things already. Make it four?', 'Yes, four', function() { dmAttune(pcId, itemId); })) return;
  snapshotBeforeAction(it.name + ' and ' + pc.name); if (it.attuned) delete it.attuned; else it.attuned = true; delete it.attuning; settleMagic(it); afterItem(pc);
}
function afterItem(pc) { recomputePcCombat(pc); savePartyStorage(); renderParty(); renderCombatants(); renderInventoryModal(pc.id); if (window.cloudSaveNow) window.cloudSaveNow(); }
function toggleAttune() {
  noAttune = !noAttune; party.forEach(function(pc) { (pc.inventory || []).forEach(settleMagic); recomputePcCombat(pc); });
  refreshStrictBtn(); savePartyStorage(); renderParty(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
  showToast(noAttune ? 'Every magic item works for whoever wears it.' : 'Some magic items need attuning again, three for each hero.', 'info');
}
// Identify: one thing somebody carries, or that lies on the ground
function askIdentify(c) {
  var list = []; party.forEach(function(pc) { (pc.inventory || []).forEach(function(it) { if (it.truly) list.push({ pc: pc, it: it, where: pc.name + ' has it' }); }); });
  partyInventory.forEach(function(e) { if (e.item && e.item.truly) list.push({ e: e, it: e.item, where: 'In the shared bag' }); });
  battlefieldLoot.forEach(function(l) { Object.keys(l.veil || {}).forEach(function(k) { if (!(l.given || {})[k]) list.push({ l: l, k: k, it: { name: l.items[k], truly: { name: l.veil[k] } }, where: 'On the ground, from ' + l.from }); }); });
  if (!list.length) return; window._toKnow = list; if (list.length === 1) { identifyThis(0); return; }
  popup('know-modal', 420, 2700, '<h3>What does ' + esc(c.name) + ' identify?</h3>' + list.map(function(x, i) { return '<button class="pick-row" onclick="identifyThis(' + i + ')"><b>' + esc(x.it.name) + '</b><span>' + esc(x.where + '. Really ' + x.it.truly.name) + '</span></button>'; }).join('') + '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'know-modal\')">None of these</button></div>');
}
function identifyThis(i) {
  var x = (window._toKnow || [])[i], n; if (!x) return; shut('know-modal');
  if (x.l) { n = x.l.veil[x.k]; logCombat('The ' + low(x.it.name) + ': ' + itIs(n), 'info'); x.l.items[x.k] = n; delete x.l.veil[x.k]; renderCvLoot(); }
  else { n = knowsIt(x.pc, x.it, 'Identify'); if (x.e) { x.e.name = n; renderPartyInventory(); savePartyInventory(); } else recomputePcCombat(x.pc); }
  showToast(itIs(n), 'success'); savePartyStorage(); renderParty(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
}

// ── On the ground ────────────────────────────────────────────
// Loot is a list of names. l.veil = { 0: the real name } where players see another one
function worthHiding(n) { return isMagicName(n) && !/^potion of (greater |superior |supreme )?healing$/i.test(n); } // everybody knows a healing potion
function veilAll(l) { if (veilLoot) l.items.forEach(function(n, i) { if (worthHiding(n)) veilOne(l, i); }); return l; }
function veilOne(l, i) { l.veil = l.veil || {}; if (l.veil[i]) { l.items[i] = l.veil[i]; delete l.veil[i]; } else { l.veil[i] = l.items[i]; l.items[i] = strangeName(resolveItemFromName(l.items[i])); } }
function lootItem(l, i) { var real = (l.veil || {})[i], it = resolveItemFromName(real || l.items[i]); return real ? veil(it, l.items[i]) : it; }
function toggleVeil(id, i) { var l = battlefieldLoot.find(function(x) { return String(x.id) === String(id); }); if (!l) return; veilOne(l, i); renderCvLoot(); if (window.cloudSaveNow) window.cloudSaveNow(); }
function setVeilLoot(on) { veilLoot = on; try { localStorage.setItem('dm_veil', on ? '1' : '0'); } catch (e) {} renderCvLoot(); }
