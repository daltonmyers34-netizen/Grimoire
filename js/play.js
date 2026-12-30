// ============================================================
// PLAY — the DM's fight screen: turn order, adding creatures, loot and the
// log in one column, the map beside it. Also what enemies drop when they die.
// ============================================================

var battlefieldLoot = [];   // dropped by dead enemies, waiting for the party
var sideShown = 'order';

function playSide(name) {
  sideShown = name;
  if (document.body.dataset.area !== 'play' || document.body.dataset.tab === 'stage') switchTab('initiative');
  document.querySelectorAll('.side-tabs button').forEach(function(b) { b.classList.toggle('active', b.dataset.side === name); });
  ['order', 'add', 'loot', 'log'].forEach(function(k) { document.getElementById('side-' + k).hidden = k !== name; });
  if (name === 'loot') renderCvLoot();
  if (name === 'add') { renderPresets(); document.getElementById('new-name').focus(); }
}
function lootWaiting() {
  return battlefieldLoot.reduce(function(n, e) {
    return n + e.items.filter(function(it, i) { return !(e.given || {})[i]; }).length + (e.gp && !e.gpGiven ? 1 : 0);
  }, 0) + (pendingXP.length ? 1 : 0);
}
function cvUpdateHeader() { var b = document.getElementById('cv-loot-badge'); if (b) b.textContent = lootWaiting() || ''; }

// ─── Drop loot: what an enemy's pockets hold ─────────────────
var CV_LOOT_THEMES = [
  { match: /wizard|mage|sorcer|warlock|necromancer|lich|apprentice|enchanter|conjurer|archmage/i,
    items: ['Spell scroll', 'Arcane focus (crystal)', 'Component pouch', 'Ink & quill', 'Spellbook (partially burned)'],
    rare: ['Wand of the war mage', 'Staff (arcane, unidentified)', 'Potion of Greater Healing'] },
  { match: /priest|cleric|acolyte|cult|fanatic|prophet/i,
    items: ['Holy symbol', 'Prayer beads', 'Healer\'s kit', 'Vial of holy water', 'Ritual candle'],
    rare: ['Potion of Greater Healing', 'Scroll of Revivify'] },
  { match: /bandit|thug|guard|soldier|mercenary|captain|knight|veteran|gladiator/i,
    items: ['Whetstone', 'Dice set (loaded)', 'Rations (2 days)', 'Rope (50 ft)', 'Stolen locket'],
    rare: ['Potion of Greater Healing', 'Well-made weapon (+1 to be identified)'] },
  { match: /goblin|kobold|orc|hobgoblin|gnoll|bugbear/i,
    items: ['Shiny trinket', 'Crude knife', 'Teeth on a string', 'Half-eaten rations', 'Someone else\'s boot'],
    rare: ['Stolen silver ring'] },
  { match: /wolf|bear|boar|spider|snake|rat|bat|lion|tiger|beast|dire/i,
    items: ['Pelt (sellable)', 'Fangs ×1d4', 'Claws'], rare: ['Pristine hide (fine leather)'], noCoins: true },
  { match: /noble|aristocrat|merchant|spy/i,
    items: ['Signet ring', 'Perfumed letter', 'Fine cloak', 'Silvered dagger'],
    rare: ['Gem (100 gp garnet)'] }
];

function cvCrNum(c) {
  var cr = c.cr;
  if (cr === undefined || cr === null || cr === '?' || cr === 'PC') {
    var hp = c.maxHp || 10;
    return hp < 15 ? 0.25 : hp < 30 ? 1 : hp < 60 ? 3 : hp < 110 ? 5 : 8;
  }
  if (typeof cr === 'string' && cr.indexOf('/') >= 0) {
    var p = cr.split('/'); return (parseInt(p[0]) || 1) / (parseInt(p[1]) || 2);
  }
  return parseFloat(cr) || 1;
}

// Natural weapons / innate attacks — never drop as lootable items
var CV_NATURAL_WEAPON = /^(bite|claw|claws|fang|fangs|talon|talons|tail|tail\s|slam|gore|sting|stinger|tentacle|tentacles|hoof|hooves|horn|horns|beak|pincer|pincers|stomp|wing|wings|constrict|ram|tusk|tusks|pseudopod|fist|fists|unarmed|kick|punch|maul|rend|swallow|breath|acid|fire breath|frost breath|spit|gaze|multiattack)/i;

// Rough rarity tier of a library item (1 uncommon … 4 legendary) so drops scale
// with the monster's danger — you won't find a Vorpal Sword on a goblin.
function cvItemTier(t) {
  var blob = JSON.stringify(t).toLowerCase();
  var setMax = t.statSet ? Math.max.apply(null, Object.keys(t.statSet).map(function(k) { return t.statSet[k]; })) : 0;
  if ((t.magicBonus || 0) >= 3 || /vorpal|holy avenger|nine lives|storm giant|cloud giant/.test(blob) || setMax >= 27) return 4;
  if ((t.magicBonus || 0) >= 2 || setMax >= 23 || /8d6|8d8|10d|sharpness|life stealing/.test(blob)) return 3;
  if ((t.magicBonus || 0) >= 1 || t.riderDamage || t.grantSpell || t.grantAction || t.statSet || t.onHitSave || t.grantsExtraAttack) return 2;
  return 1;
}
// Extremely rare magic-item drop, gated by CR. Legendary gear only from deadly foes.
function cvMaybeMagicDrop(cr) {
  if (typeof ITEM_LIBRARY === 'undefined') return null;
  var chance = 0.015 + cr * 0.006; // ~1.5% at CR0, ~7.5% at CR10, ~13.5% at CR20
  if (Math.random() > chance) return null;
  var maxTier = cr < 1 ? 1 : cr < 5 ? 2 : cr < 11 ? 3 : 4;
  var pool = ITEM_LIBRARY.filter(function(t) { return t.slot !== 'potion' && cvItemTier(t) <= maxTier; });
  if (!pool.length) return null;
  return pool[Math.floor(Math.random() * pool.length)].name;
}
// Ordinary gear a defeated foe might have been carrying (non-magical).
var CV_MUNDANE_DROPS = ['Dagger','Shortsword','Longsword','Handaxe','Mace','Spear','Shortbow','Light Crossbow',
  'Leather Armor','Studded Leather','Shield','Torch','Rope (50 ft)','Rations (1 day)','Grappling Hook',
  'Thieves’ Tools', 'Healer’s Kit', 'Crowbar', 'Whetstone', 'Bedroll', 'Waterskin'];

function generateDropLoot(c) {
  var cr = cvCrNum(c);
  var theme = CV_LOOT_THEMES.find(function(t) { return t.match.test(c.name || ''); });
  var pick = function(arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  var items = [];

  // Their weapon — but only a real, lootable one. Natural weapons (a wolf's
  // Bite, a bear's Claws) aren't items you can pick up.
  var weapon = (c.actions || []).find(function(a) {
    return a.kind !== 'heal' && a.dice && !CV_NATURAL_WEAPON.test(a.name || '');
  });
  if (weapon && !(theme && theme.noCoins) && Math.random() < 0.7) items.push(weapon.name);

  if (theme) {
    items.push(pick(theme.items));
    if (cr >= 2 && Math.random() < 0.5) items.push(pick(theme.items.filter(function(i) { return items.indexOf(i) < 0; })) || pick(theme.items));
    if (cr >= 4 && theme.rare.length && Math.random() < 0.35 + cr * 0.04) items.push(pick(theme.rare));
  }
  // Anyone humanoid-ish might carry a potion; the tougher, the likelier
  if (!(theme && theme.noCoins) && Math.random() < 0.25 + cr * 0.06) items.push('Potion of Healing');
  if (cr >= 3 && Math.random() < 0.2) items.push('Gem (10 gp)');
  // A bit of ordinary gear (skip for beasts/oozes that carry nothing)
  if (!(theme && theme.noCoins) && Math.random() < 0.3) items.push(pick(CV_MUNDANE_DROPS));
  // …and, very rarely, a real magic item scaled to how dangerous this foe was
  var magic = cvMaybeMagicDrop(cr);
  if (magic) items.push(magic);

  var gp = (theme && theme.noCoins) ? 0 : Math.max(0, Math.round((Math.random() * 6 + 2) * (cr * 2.5 + 1)));
  return { items: items.filter(Boolean).slice(0, 5), gp: gp };
}

function cvRollLootFor(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  var l = generateDropLoot(c);
  c.loot = l.items;
  c.lootGp = l.gp;
  if (c.hp <= 0) renderCombatants(); // already dead: drop it on the field now
  renderCvLoot();
  if (window.cloudSave) window.cloudSave();
}

function cvRollLootAll() {
  var n = 0;
  combatants.forEach(function(c) {
    if (c.type === 'enemy' && c.hp > 0 && !(c.loot && c.loot.length)) { var l = generateDropLoot(c); c.loot = l.items; c.lootGp = l.gp; n++; }
  });
  renderCvLoot();
  if (window.cloudSave) window.cloudSave();
}

function cvAddLootItem(id) {
  var c = combatants.find(function(x) { return x.id === id; });
  var inp = document.getElementById('cv-loot-add-' + id);
  if (!c || !inp || !inp.value.trim()) return;
  c.loot = c.loot || [];
  c.loot.push(inp.value.trim());
  inp.value = '';
  renderCvLoot();
  if (window.cloudSave) window.cloudSave();
}

function cvRemoveLootItem(id, idx) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c || !c.loot) return;
  c.loot.splice(idx, 1);
  renderCvLoot();
  if (window.cloudSave) window.cloudSave();
}

function cvSetLootGp(id, val) {
  var c = combatants.find(function(x) { return x.id === id; });
  if (!c) return;
  c.lootGp = Math.max(0, parseInt(val) || 0);
  if (window.cloudSave) window.cloudSave();
}

// ─── Death → XP banks + drops hit the field ──────────────────
// XP is banked for EVERY slain enemy; loot only drops if it has any.
function cvCheckEnemyXP() {
  if (typeof bankMonsterXP !== 'function') return;
  combatants.forEach(function(c) {
    if (c.type !== 'enemy' || c.hp > 0 || c._xpBanked) return;
    c._xpBanked = true;
    bankMonsterXP(c);
  });
}

function cvCheckEnemyDrops() {
  combatants.forEach(function(c) {
    if (c.type !== 'enemy' || c.hp > 0 || c._dropped) return;
    if (!((c.loot && c.loot.length) || c.lootGp)) return;
    c._dropped = true;
    var entry = {
      id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()),
      from: c.name,
      items: (c.loot || []).slice(),
      gp: c.lootGp || 0,
      given: {}, gpGiven: false
    };
    battlefieldLoot.push(entry);
    var summary = entry.items.concat(entry.gp ? [entry.gp + ' gp'] : []).join(', ');
    if (typeof logCombat === 'function') logCombat(c.name + ' dropped ' + summary, 'info');
    showToast(c.name + ' dropped ' + summary, 'info');
  });
}

// ─── The Loot panel ──────────────────────────────────────────
function renderCvLoot() {
  var slot = document.getElementById('cv-slot-loot'); if (!slot) return;
  var who = party.map(function(p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join(''), html = '';
  if (pendingXP.length) {
    var xp = pendingXPTotal();
    html += '<h3>' + xp.toLocaleString() + ' XP earned</h3><div class="note">' + pendingXP.map(function(e) { return esc(e.creature) + ', ' + e.xp; }).join('. ') + '</div>' +
      '<div class="chips" style="margin:8px 0;"><button class="btn btn-gold btn-sm" onclick="awardPendingXP()">Give ' + (party.length ? Math.floor(xp / party.length).toLocaleString() + ' to each hero' : 'it out') + '</button><button class="btn btn-ghost btn-sm" onclick="clearPendingXP()">Throw it away</button></div>';
  }
  var open = battlefieldLoot.slice().reverse(), waiting = open.filter(function(e) { return (e.gp && !e.gpGiven) || e.items.some(function(it, i) { return !(e.given || {})[i]; }); });
  html += '<h3>On the ground</h3>' + (open.length ? '' : '<div class="note">When an enemy dies, whatever it carried lands here. Players can also pick it up from the map on their phones.</div>');
  waiting.concat(open.filter(function(e) { return waiting.indexOf(e) < 0; }).slice(0, 4)).forEach(function(e) {
    html += '<div class="loot-card"><b class="foe">' + esc(e.from) + '</b>';
    e.items.forEach(function(it, i) {
      var g = (e.given || {})[i];
      html += '<div class="loot-line"><span' + (g ? ' class="done"' : '') + '>' + esc(it) + '</span>' + (g ? '<span class="note">' + esc(g) + '</span>' : '<select aria-label="Who gets the ' + esc(it) + '" id="cv-give-' + e.id + '-' + i + '">' + who + '</select><button class="btn btn-ghost btn-sm" onclick="cvGiveItem(\'' + e.id + '\',' + i + ')">Give</button>') + '</div>';
    });
    if (e.gp) html += '<div class="loot-line"><span' + (e.gpGiven ? ' class="done"' : '') + '>' + e.gp + ' gold</span>' + (e.gpGiven ? '<span class="note">' + esc(e.gpGiven === true ? 'taken' : e.gpGiven) + '</span>' : '<select aria-label="Who gets the gold" id="cv-givegp-' + e.id + '"><option value="split">Split it</option>' + who + '</select><button class="btn btn-ghost btn-sm" onclick="cvGiveGold(\'' + e.id + '\')">Give</button>') + '</div>';
    html += '</div>';
  });
  var alive = combatants.filter(function(c) { return c.type === 'enemy' && c.hp > 0; });
  if (alive.length) {
    html += '<h3>What they\'re carrying</h3><button class="btn btn-ghost btn-sm" onclick="cvRollLootAll()">Fill empty pockets</button>';
    alive.forEach(function(c) {
      html += '<div class="loot-card"><div class="loot-line"><span><b>' + esc(c.name) + '</b></span><button class="btn btn-ghost btn-sm" onclick="cvRollLootFor(' + c.id + ')">' + (c.loot && c.loot.length ? 'Roll again' : 'Roll') + '</button></div><div class="chips">' +
        (c.loot || []).map(function(it, i) { return '<span class="cv-loot-chip">' + esc(it) + '<button class="x" aria-label="Remove ' + esc(it) + '" onclick="cvRemoveLootItem(' + c.id + ',' + i + ')">✕</button></span>'; }).join('') + '</div>' +
        '<div class="loot-line"><input class="grow" id="cv-loot-add-' + c.id + '" list="all-items-datalist" aria-label="Add an item" placeholder="Add an item" onkeydown="if(event.key===\'Enter\')cvAddLootItem(' + c.id + ')"><input type="number" min="0" aria-label="Gold" value="' + (c.lootGp || 0) + '" style="width:76px;" onchange="cvSetLootGp(' + c.id + ',this.value)"><span style="flex:none;">gold</span></div></div>';
    });
  }
  slot.innerHTML = html;
}

function cvGiveItem(lootId, idx) {
  var e = battlefieldLoot.find(function(x) { return String(x.id) === String(lootId); });
  var sel = document.getElementById('cv-give-' + lootId + '-' + idx);
  if (!e || !sel) return;
  var pc = party.find(function(p) { return p.id === parseInt(sel.value); });
  if (!pc) return;
  var name = e.items[idx];
  // Resolve against the item library first so magic drops keep their full effects.
  var item = (typeof resolveItemFromName === 'function')
    ? resolveItemFromName(name)
    : { id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()), name: name, qty: 1, slot: (typeof inferItemSlot === 'function') ? inferItemSlot(name) : 'gear', equipped: false };
  pc.inventory = pc.inventory || [];
  pc.inventory.push(item);
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  e.given[idx] = pc.name;
  if (typeof logCombat === 'function') logCombat(pc.name + ' got ' + name, 'info');
  showToast(pc.name + ' has ' + name, 'success');
  renderCvLoot();
  cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
}

// A player tapped a corpse on the map and grabbed an item (or its gold).
function processPickupLoot(req) {
  var e = battlefieldLoot.find(function(x) { return String(x.id) === String(req.lootId); });
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!e || !pc) return;
  // Take everything in one go
  if (req.idx === 'all') {
    pc.inventory = pc.inventory || [];
    var got = 0;
    (e.items || []).forEach(function(name, i) {
      if ((e.given || {})[i]) return;
      var it = (typeof resolveItemFromName === 'function') ? resolveItemFromName(name)
        : { id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()), name: name, qty: 1, slot: 'gear', equipped: false };
      pc.inventory.push(it);
      e.given = e.given || {}; e.given[i] = pc.name; got++;
    });
    if (e.gp && !e.gpGiven) { pc.gold = (pc.gold || 0) + e.gp; e.gpGiven = true; got++; }
    if (!got) return;
    if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
    if (typeof logCombat === 'function') logCombat(pc.name + ' took everything ' + e.from + ' had', 'info');
    showToast(pc.name + ' took everything ' + e.from + ' had', 'success');
    if (typeof savePartyStorage === 'function') savePartyStorage();
    if (typeof renderParty === 'function') renderParty();
    if (typeof renderCvLoot === 'function') renderCvLoot();
    if (window.cloudSaveNow) window.cloudSaveNow();
    return;
  }
  if (req.idx === 'gp') {
    if (!e.gp || e.gpGiven) return;
    pc.gold = (pc.gold || 0) + e.gp;
    e.gpGiven = true;
    if (typeof logCombat === 'function') logCombat(pc.name + ' took ' + e.gp + ' gold from ' + e.from, 'info');
    showToast(pc.name + ' took ' + e.gp + ' gold', 'success');
  } else {
    var idx = parseInt(req.idx);
    var name = (e.items || [])[idx];
    if (!name || (e.given || {})[idx]) return; // already taken
    var item = (typeof resolveItemFromName === 'function') ? resolveItemFromName(name)
      : { id: (typeof uniqueId === 'function' ? uniqueId() : Date.now()), name: name, qty: 1, slot: 'gear', equipped: false };
    pc.inventory = pc.inventory || [];
    pc.inventory.push(item);
    if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
    e.given = e.given || {}; e.given[idx] = pc.name;
    if (typeof logCombat === 'function') logCombat(pc.name + ' took ' + name + ' from ' + e.from, 'info');
    showToast(pc.name + ' took ' + name, 'success');
  }
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  if (typeof renderCvLoot === 'function') renderCvLoot();
  if (window.cloudSaveNow) window.cloudSaveNow(); else if (window.cloudSave) window.cloudSave();
}

function cvGiveGold(lootId) {
  var e = battlefieldLoot.find(function(x) { return String(x.id) === String(lootId); });
  var sel = document.getElementById('cv-givegp-' + lootId);
  if (!e || !sel || !e.gp) return;
  if (sel.value === 'split') {
    var living = party.filter(function(p) { return true; });
    if (!living.length) return;
    var share = Math.floor(e.gp / living.length);
    living.forEach(function(p, i) { p.gold = (p.gold || 0) + share + (i < e.gp % living.length ? 1 : 0); });
    e.gpGiven = 'party (' + share + ' gp each)';
    showToast('Split. That\'s ' + share + ' gold each', 'success');
  } else {
    var pc = party.find(function(p) { return p.id === parseInt(sel.value); });
    if (!pc) return;
    pc.gold = (pc.gold || 0) + e.gp;
    e.gpGiven = pc.name;
    showToast(pc.name + ' has the ' + e.gp + ' gold', 'success');
  }
  renderCvLoot();
  cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
}

// ─── Keep up with the fight ──────────────────────────────────
// renderCombatants runs after every HP change, turn and condition, so deaths,
// drops and boss phases hang off it.
(function() {
  var draw = renderCombatants;
  renderCombatants = function() {
    draw.apply(this, arguments);
    cvCheckEnemyXP();
    cvCheckEnemyDrops();
    checkBossPhases();
    if (typeof watchStory === 'function') watchStory();
    cvUpdateHeader();
    var a = document.activeElement;
    if (sideShown === 'loot' && !(a && a.tagName === 'INPUT' && a.closest('#cv-slot-loot'))) renderCvLoot();
  };
})();
