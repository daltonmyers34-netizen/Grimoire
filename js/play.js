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
  if (name === 'add') {
    // Once everyone is in, the same button is only for rolling again
    var b = document.getElementById('add-party-btn'), all = party.length && hereHeroes().every(function(p) { return combatants.some(function(c) { return c.pcId === p.id || c.name === p.name; }); });
    b.className = 'btn ' + (all ? 'btn-ghost' : 'btn-gold'); b.textContent = all ? 'Roll initiative again' : 'Add the party';
    var who = document.getElementById('quick-who'); if (!who.options.length) who.innerHTML = delveOptions(true, ''); document.getElementById('quick-said').innerHTML = '';
    renderPresets(); renderOdds(); document.getElementById('new-name').focus(); }
}
function lootWaiting() {
  return battlefieldLoot.reduce(function(n, e) {
    return n + e.items.filter(function(it, i) { return !(e.given || {})[i]; }).length + (e.gp && !e.gpGiven ? 1 : 0);
  }, 0) + (xpWaiting() ? 1 : 0);
}
function cvUpdateHeader() { var b = document.getElementById('cv-loot-badge'); if (b) b.textContent = lootWaiting() || ''; }

// ─── Drop loot: what an enemy's pockets hold ─────────────────
// Among the monsters without weapons, the ones who own things all the same
var CV_OWNS_THINGS = /hag\b|cubus|rakshasa|doppelganger|flayer|merrow|yuan-ti|slaad|nothic|beholder|tyrant|spectator|sphinx|naga|devil|demon|glabrezu|nalfeshnee|sibriex|ghost|revenant|banshee|flameskull|aboleth|ki-rin|couatl/i;
var CV_LOOT_THEMES = [
  { match: /wizard|mage|sorcer|warlock|necromancer|lich|apprentice|enchanter|conjurer/i,
    items: ['Arcane focus', 'Component pouch', 'Ink and quill', 'Half-burned spellbook', 'Letter in a code nobody knows'],
    rare: ['Wand of Magic Missiles', 'Potion of Greater Healing'] },
  { match: /priest|cleric|acolyte|cult|fanatic|prophet/i,
    items: ['Holy symbol', 'Prayer beads', 'Healer\'s kit', 'Holy water', 'Black candle'],
    rare: ['Potion of Greater Healing', 'Amulet of Health'] },
  { match: /bandit|thug|guard|soldier|mercenary|captain|knight|veteran|gladiator|scout/i,
    items: ['Whetstone', 'Loaded dice', 'Rations', 'Rope', 'Stolen locket', 'Wanted poster'],
    rare: ['Potion of Greater Healing', '+1 Shield'] },
  // Whatever the last people who met it had on them
  { match: /purple worm|behir|remorhaz|roper|otyugh|mimic|tarrasque|kraken|gibbering|chuul|bulette|umber hulk/i, items: ['Half-digested boot', 'Swallowed ring', 'Bent helmet', 'A lantern, somehow whole'], rare: ['Garnet worth 100 gold'], noPockets: true },
  // These four carry nothing: what you get is what they're made of, or what they were buried with
  { match: /spider|ettercap/i, items: ['Spider silk', 'Venom gland'], rare: ['Venom gland'], noCoins: true },
  { match: /dragon(?!born)|drake|wyvern/i, items: ['Dragon scale', 'Dragon tooth'], rare: ['Garnet worth 100 gold'], noPockets: true },
  { match: /skeleton|zombie|ghoul|ghast|wight|mummy|wraith|vampire|ghost|revenant|banshee/i, items: ['Burial coin', 'Tarnished ring', 'Scrap of a shroud', 'Rusted key'], rare: ['Garnet worth 100 gold'], noPockets: true },
  { match: /goblin|kobold|orc|gnoll|bugbear|ogre|troll|giant/i,
    items: ['Shiny button', 'Crude knife', 'Teeth on a string', 'Half-eaten rations', 'Someone else\'s boot', 'Map with no names on it'],
    rare: ['Stolen silver ring', '+1 Dagger'] },
  { match: /wolf|bear|boar|lion|tiger|panther|deer|elk/i,
    items: ['Pelt', 'Fangs', 'Claws'], rare: ['Perfect hide'], noCoins: true },
  { match: /noble|aristocrat|merchant|spy/i,
    items: ['Signet ring', 'Perfumed letter', 'Fine cloak', 'Silvered dagger'],
    rare: ['Garnet worth 100 gold'] }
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

// How rare a library item is: 1 uncommon, 2 rare, 3 very rare, 4 legendary. Drops go by it,
// so there is no Vorpal Sword on a goblin.
var RARE_ITEMS = [
  [4, /vorpal|luck blade|holy avenger|thunderbolts|invulnerability|scarab|(cloud|storm) giant|\+3 .*(armor|mail|plate|leather)/i],
  [3, /dragon scale|dwarven (plate|thrower)|demon armor|spellguard|regeneration|frost brand|nine lives|of speed$|sharpness|brilliance|hatchet of death|staff of|(stone|frost|fire) giant str|\+2 .*(armor|mail|plate|leather)|\+3 /i],
  [2, /resistance|elven chain|glamoured|ring of (protection|free|feather|the ram)|displacement|the bat|mantle|proof against poison|dwarvenkind|bracers of defense|flame tongue|sun blade|life stealing|wounding|mace of|slayer|berserker|venom|amulet of health|hill giant|fireballs|lightning bolts|paralysis|wand of fear|\+1 .*(armor|mail|plate|leather)|\+2/i]
];
function cvItemTier(t) { var n = t.name || '', hit = /^boots of speed/i.test(n) ? [2] : RARE_ITEMS.find(function(r) { return r[1].test(n); }); return hit ? hit[0] : 1; }
// One nobody in the party has yet, if there is one
function cvMagicItem(low, high) {
  var pool = ITEM_LIBRARY.filter(function(t) { var r = cvItemTier(t); return t.slot !== 'potion' && r >= low && r <= high; });
  var fresh = pool.filter(function(t) { return !party.some(function(p) { return (p.inventory || []).some(function(i) { return i.name === t.name; }); }); });
  if (fresh.length) pool = fresh; return pool.length ? pool[Math.floor(Math.random() * pool.length)].name : null;
}
// An ordinary foe very rarely has one, by how dangerous it was
function cvMaybeMagicDrop(cr) {
  if (Math.random() > 0.015 + cr * 0.006) return null; // about 1.5% at CR 0, 7.5% at CR 10
  return cvMagicItem(1, cr < 2 ? 1 : cr < 8 ? 2 : cr < 16 ? 3 : 4);
}
// Ordinary gear a defeated foe might have been carrying (non-magical).
var CV_MUNDANE_DROPS = ['Dagger','Shortsword','Longsword','Handaxe','Mace','Spear','Shortbow','Light Crossbow',
  'Leather Armor','Studded Leather','Shield','Torch','Rope','Rations','Grappling hook',
  'Thieves\' tools', 'Healer\'s kit', 'Crowbar', 'Whetstone', 'Bedroll', 'Waterskin'];

function weaponOf(c) { return ((statsFor(c) || {}).actions || []).concat(c.actions || []).find(function(a) { return a.kind !== 'heal' && a.dice && !CV_NATURAL_WEAPON.test(a.name || '') && (itemPresetFor(a.name) || {}).slot === 'weapon'; }); }
function generateDropLoot(c) {
  var cr = cvCrNum(c), theme = CV_LOOT_THEMES.find(function(t) { return t.match.test(c.base || c.name || ''); });
  var pick = function(arr) { return arr[Math.floor(Math.random() * arr.length)]; }, items = [], kind = c.creatureType || (statsFor(c) || {}).type || inferCreatureType(c.name) || '';
  if (theme && !theme.noCoins && /beast|swarm/i.test(kind)) theme = null; // a giant rat is no giant
  // Animals, slimes and walking statues have no pockets
  var bare = theme ? !!theme.noCoins : /beast|ooze|plant|elemental|construct|swarm/i.test(kind) || /swarm/i.test(c.name) || !weaponOf(c) && !!statsFor(c) && /monstrosity|aberration|undead|fiend|celestial|fey/i.test(kind) && !CV_OWNS_THINGS.test(c.base || c.name);
  // Their weapon, but only one you could pick up: a bite isn't an item
  var weapon = weaponOf(c);
  if (weapon && !bare && Math.random() < 0.4) items.push(weapon.name);
  if (theme && Math.random() < 0.6) items.push(pick(theme.items));
  if (theme && cr >= 4 && Math.random() < 0.35 + cr * 0.04) items.push(pick(theme.rare));
  if (/specter|will-?o|shadow\b|poltergeist|allip/i.test(c.base || c.name || '')) bare = true; // nothing to put a coin in
  var pockets = !bare && !(theme && theme.noPockets);
  if (pockets && Math.random() < Math.min(0.5, 0.12 + cr * 0.04)) items.push('Potion of Healing');
  if (!bare && cr >= 3 && Math.random() < 0.25) items.push('Gem worth 10 gold');
  if (pockets && Math.random() < 0.12) items.push(pick(CV_MUNDANE_DROPS));
  items = items.filter(function(n, i) { return items.indexOf(n) === i; });
  // Very rarely a real magic item, scaled to how dangerous this foe was
  var magic = bare ? null : cvMaybeMagicDrop(cr); if (magic) items.unshift(magic);
  var gp = bare ? 0 : Math.round((Math.random() * 6 + 2) * (cr * 2.5 + 1));
  // A boss is worth beating: one real treasure, a good potion and a pile of gold
  if (isBoss(c) || c.leads) {
    var tier = cr < 4 ? 1 : cr < 11 ? 2 : cr < 17 ? 3 : 4, prize = cvMagicItem(tier, tier);
    items = items.filter(function(n) { return n !== magic && n !== 'Potion of Healing'; }); items.unshift(cr < 4 ? 'Potion of Healing' : cr < 11 ? 'Potion of Greater Healing' : 'Potion of Superior Healing'); if (prize) items.unshift(prize);
    gp = Math.round((Math.random() * 20 + 30) * (cr + 1));
  }
  return { items: items.slice(0, 5), gp: gp };
}
// Whatever dies drops something by itself, unless the DM switched that off or packed its pockets already
var autoLoot = true; try { autoLoot = localStorage.getItem('dm_auto_loot') !== '0'; } catch (e) {}
function setAutoLoot(on) { autoLoot = on; try { localStorage.setItem('dm_auto_loot', on ? '1' : '0'); } catch (e) {} renderCvLoot(); }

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
    if (c.type === 'enemy' && c.hp > 0 && !c.half && !(c.loot && c.loot.length)) { var l = generateDropLoot(c); c.loot = l.items; c.lootGp = l.gp; n++; }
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
    if (autoLoot && !c.half && c.loot === undefined && !c.lootGp) { var l = generateDropLoot(c); c.loot = l.items; c.lootGp = l.gp; }
    bankMonsterXP(c); setTimeout(function() { lastBreath(c); }, 0);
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
    battlefieldLoot.push(veilAll(entry));
    var summary = entry.items.concat(entry.gp ? [entry.gp + ' gold'] : []).join(', ');
    if (typeof logCombat === 'function') logCombat(c.name + ' dropped ' + summary, 'info');
    showToast(c.name + ' dropped ' + summary, 'info');
  });
}

// ─── The Loot panel ──────────────────────────────────────────
function renderCvLoot() {
  var slot = document.getElementById('cv-slot-loot'); if (!slot) return;
  var who = party.map(function(p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join(''), html = '';
  if (xpWaiting()) {
    var xp = pendingXPTotal();
    html += '<h3>' + xp.toLocaleString() + ' XP earned</h3><div class="note">' + pendingXP.map(function(e) { return esc(e.creature) + ', ' + e.xp; }).join('. ') + '</div>' +
      '<div class="chips" style="margin:8px 0;">' + xpButtons(xp, ' btn-sm') + '<button class="btn btn-ghost btn-sm" onclick="clearPendingXP()">Throw it away</button></div>';
  }
  var open = battlefieldLoot.slice().reverse(), waiting = open.filter(function(e) { return (e.gp && !e.gpGiven) || e.items.some(function(it, i) { return !(e.given || {})[i]; }); });
  html += '<h3>On the ground</h3>' + (open.length ? '' : '<div class="note">When an enemy dies, whatever it carried lands here and in everyone\'s Bag on their phones.</div>') +
    (lootLeft() > 1 ? '<button class="btn btn-ghost btn-sm" style="margin-top:8px;" onclick="gatherLoot()">Gather it all</button><div class="note" style="margin-top:4px;">Splits the gold and puts the rest in the shared bag.</div>' : '') +
    '<label class="st-check" style="margin-top:10px;"><input type="checkbox"' + (autoLoot ? ' checked' : '') + ' onchange="setAutoLoot(this.checked)">Fallen enemies drop something by themselves</label>' +
    '<label class="st-check"><input type="checkbox"' + (veilLoot ? ' checked' : '') + ' onchange="setVeilLoot(this.checked)">Magic things are a mystery until someone studies them</label>';
  waiting.concat(open.filter(function(e) { return waiting.indexOf(e) < 0; }).slice(0, 4)).forEach(function(e) {
    html += '<div class="loot-card"><b class="foe">' + esc(e.from) + '</b>';
    e.items.forEach(function(it, i) {
      var g = (e.given || {})[i];
      var odd = !g && ((e.veil || {})[i] || worthHiding(it)); html += '<div class="loot-line' + (odd ? ' odd' : '') + '"><span' + (g ? ' class="done"' : '') + '>' + esc(it) + ((e.veil || {})[i] ? '<small class="dim" style="display:block;">Really ' + esc(e.veil[i]) + '</small>' : '') + '</span>' + (g ? '<span class="note">' + esc(g) + '</span>' : (odd ? '<button class="btn btn-ghost btn-sm" onclick="toggleVeil(\'' + e.id + '\',' + i + ')">' + ((e.veil || {})[i] ? 'Tell them' : 'Keep secret') + '</button>' : '') + '<select aria-label="Who gets the ' + esc(it) + '" id="cv-give-' + e.id + '-' + i + '">' + who + '</select><button class="btn btn-ghost btn-sm" onclick="cvGiveItem(\'' + e.id + '\',' + i + ')">Give</button>') + '</div>';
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
  var item = lootItem(e, idx);
  bagIt(pc, item);
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  e.given[idx] = pc.name;
  if (typeof logCombat === 'function') logCombat(pc.name + ' got ' + name, 'info');
  showToast(pc.name + ' has ' + name, 'success');
  renderCvLoot();
  cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
}

function shareGold() {
  var pot = battlefieldLoot.filter(function(x) { return x.gp && !x.gpGiven; }), sum = pot.reduce(function(n, x) { return n + x.gp; }, 0), who = hereHeroes(), each = Math.floor(sum / (who.length || 1));
  if (!sum || !who.length) return 0;
  who.forEach(function(p, i) { p.gold = (p.gold || 0) + each + (i < sum % who.length ? 1 : 0); });
  pot.forEach(function(x) { x.gpGiven = 'everyone'; }); return sum;
}
function lootLeft() { return battlefieldLoot.reduce(function(n, e) { return n + (e.gp && !e.gpGiven ? 1 : 0) + e.items.filter(function(it, i) { return !(e.given || {})[i]; }).length; }, 0); }
// Everything on the ground at once: the gold split, the rest in the shared bag
function gatherLoot(who) {
  if (!lootLeft() || !party.length) return; snapshotBeforeAction('gathering the loot'); var got = [], sum = shareGold();
  battlefieldLoot.forEach(function(e) { e.items.forEach(function(n, i) { if ((e.given || {})[i]) return; stashIt(lootItem(e, i)); (e.given = e.given || {})[i] = 'Shared bag'; got.push(n); }); });
  logCombat((who || 'The party') + ' gathered up everything on the ground', 'info', got.concat(sum ? [sum + ' gold, split'] : []).join(', '));
  showToast((who ? who + ' gathered it all up. ' : '') + (sum ? 'The gold is split' + (got.length ? ', the rest is in the shared bag' : '') : 'It\'s in the shared bag'), 'success');
  savePartyStorage(); savePartyInventory(); renderParty(); renderPartyInventory(); renderCvLoot(); cvUpdateHeader(); if (window.cloudSaveNow) window.cloudSaveNow();
}

// A player tapped a corpse on the map and grabbed an item (or its gold).
function processPickupLoot(req) {
  if (req.idx === 'gather') { var by = party.find(function(p) { return p.id === req.pcId; }); if (by) gatherLoot(by.name); return; }
  // "Share out the gold": everything on the ground, split evenly, odd coins to the first in line
  if (req.idx === 'share') {
    var sum = shareGold(); if (!sum) return;
    logCombat('The party shared out ' + sum + ' gold', 'info'); showToast('The party shared out ' + sum + ' gold', 'success');
    savePartyStorage(); renderParty(); renderCvLoot(); cvUpdateHeader(); if (window.cloudSaveNow) cloudSaveNow(); return;
  }
  var e = battlefieldLoot.find(function(x) { return String(x.id) === String(req.lootId); });
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!e || !pc) return;
  // Take everything in one go
  if (req.idx === 'all') {
    pc.inventory = pc.inventory || [];
    var got = 0;
    (e.items || []).forEach(function(name, i) {
      if ((e.given || {})[i]) return;
      var it = lootItem(e, i);
      bagIt(pc, it);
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
    var item = lootItem(e, idx);
    bagIt(pc, item);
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
    var living = hereHeroes();
    if (!living.length) return;
    var share = Math.floor(e.gp / living.length);
    living.forEach(function(p, i) { p.gold = (p.gold || 0) + share + (i < e.gp % living.length ? 1 : 0); });
    e.gpGiven = 'everyone, ' + share + ' each';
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
    wakeSeen(); tidyMasks(); tidyBodyThieves(); tidyGrips(); tidyBodies(); tidyCharms(); tidyBellies(); tidyClings(); tidyCalled(); tidyPets(); tidyAway(); tidySplits(); tidyFrenzy(); tidyPaths(); tidyHeld(); showDeathBar();
    draw.apply(this, arguments);
    cvCheckEnemyXP();
    cvCheckEnemyDrops();
    checkBossPhases();
    if (typeof watchStory === 'function') watchStory();
    cvUpdateHeader(); renderOdds();
    var a = document.activeElement;
    if (sideShown === 'loot' && !(a && a.tagName === 'INPUT' && a.closest('#cv-slot-loot'))) renderCvLoot();
  };
})();
