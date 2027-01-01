// Loot: rolling treasure, handing it out, and the bag the party shares

// Fisher-Yates shuffle (unbiased)
function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateLoot() {
  const tier = parseInt(document.getElementById('loot-cr').value);
  const type = document.getElementById('loot-type').value;

  // Coin tables by tier
  const coins = [
    { cp:[0,100], sp:[0,50],  gp:[0,10],   ep:0, pp:0 },
    { cp:[0,200], sp:[0,100], gp:[0,50],   ep:0, pp:0 },
    { cp:0,       sp:[0,500], gp:[0,300],  ep:0, pp:[0,10] },
    { cp:0,       sp:0,       gp:[0,1000], ep:0, pp:[0,100] },
    { cp:0,       sp:0,       gp:[0,5000], ep:0, pp:[0,1000] },
  ][tier];

  function rng(min, max) { return Math.floor(Math.random()*(max-min+1))+min; }
  function rollRange(r) { return Array.isArray(r) ? rng(r[0],r[1]) : r; }

  const cp = rollRange(coins.cp), sp = rollRange(coins.sp);
  const gp = type==='hoard' ? rollRange(coins.gp)*5 : rollRange(coins.gp);
  const pp = rollRange(coins.pp);

  let items = [];

  // Magic items -- proper per-tier rarity weights
  // Rows = tier 0-4, Cols = [common, uncommon, rare, very_rare, legendary]
  const MAGIC_WEIGHTS = {
    individual: [[0.40,0.05,0.00,0.00,0.00],[0.50,0.15,0.02,0.00,0.00],[0.40,0.30,0.08,0.01,0.00],[0.30,0.30,0.15,0.04,0.00],[0.20,0.25,0.20,0.08,0.01]],
    hoard:      [[0.60,0.20,0.03,0.00,0.00],[0.60,0.35,0.10,0.01,0.00],[0.50,0.40,0.20,0.04,0.00],[0.35,0.40,0.30,0.10,0.02],[0.25,0.35,0.35,0.20,0.06]],
    magic:      [[0.80,0.40,0.08,0.01,0.00],[0.80,0.55,0.20,0.03,0.00],[0.65,0.55,0.30,0.07,0.01],[0.50,0.50,0.40,0.15,0.03],[0.35,0.45,0.45,0.28,0.08]],
  };
  const weights = (MAGIC_WEIGHTS[type]||MAGIC_WEIGHTS.individual)[Math.min(tier,4)];
  const rarityGoldValue = {common:50, uncommon:500, rare:5000, very_rare:50000, legendary:0};
  const rarities = ['common','uncommon','rare','very_rare','legendary'];
  rarities.forEach((r,i) => {
    if (Math.random() < weights[i]) {
      const pool = MAGIC_ITEMS[r];
      if (pool&&pool.length) items.push({ ...pool[Math.floor(Math.random()*pool.length)], rarity: r });
    }
  });

  // Gems/art by tier
  const gemTables = [
    [
      {name:"Copper pieces (handful)",value:1},
      {name:"Tarnished silver coin",value:2},
      {name:"Polished river stone",value:3},
    ],
    [
      {name:"Malachite (green banding)",value:10},
      {name:"Blue quartz",value:10},
      {name:"Obsidian shard",value:10},
      {name:"Lapis lazuli",value:10},
      {name:"Azurite (deep blue-green)",value:10},
      {name:"Tiger eye (golden bands)",value:10},
      {name:"Turquoise (sky blue)",value:10},
      {name:"Silver earring (plain)",value:20},
    ],
    [
      {name:"Bloodstone (dark with red flecks)",value:50},
      {name:"Carnelian (orange-red)",value:50},
      {name:"Moonstone (pale blue sheen)",value:50},
      {name:"Onyx (pure black bands)",value:50},
      {name:"Jasper (striated reds)",value:50},
      {name:"Star rose quartz",value:50},
      {name:"Carved ivory statuette",value:25},
      {name:"Gold ring (plain band)",value:75},
    ],
    [
      {name:"Amber (insect trapped inside)",value:100},
      {name:"Amethyst (deep purple)",value:100},
      {name:"Chrysoberyl (green-yellow)",value:100},
      {name:"Coral (deep red)",value:100},
      {name:"Garnet (red-brown)",value:100},
      {name:"Jade (green or white)",value:100},
      {name:"Jet (pure black stone)",value:100},
      {name:"Pearl (freshwater)",value:100},
      {name:"Tourmaline (various colors)",value:100},
      {name:"Gold art object (small)",value:250},
    ],
    [
      {name:"Alexandrite (changes color in light)",value:500},
      {name:"Aquamarine (pale blue-green)",value:500},
      {name:"Black pearl (deep lustre)",value:500},
      {name:"Peridot (olive green)",value:500},
      {name:"Topaz (golden yellow)",value:500},
      {name:"Platinum ring (engraved sigil)",value:400},
      {name:"Painted silk tapestry",value:250},
    ],
    [
      {name:"Black opal (dark with color play)",value:1000},
      {name:"Blue sapphire (deep blue)",value:1000},
      {name:"Emerald (pure brilliant green)",value:1000},
      {name:"Fire opal (bright orange)",value:1000},
      {name:"Star ruby (six-rayed asterism)",value:1000},
      {name:"Yellow sapphire (canary)",value:1000},
      {name:"Noble gold signet ring",value:800},
    ],
    [
      {name:"Black sapphire (near flawless)",value:5000},
      {name:"Diamond (clear, 1 carat)",value:5000},
      {name:"Jacinth (deep fiery orange)",value:5000},
      {name:"Ruby (deep red)",value:5000},
      {name:"Bejeweled crown (minor)",value:6000},
    ],
    [
      {name:"Diamond (flawless, 5+ carat)",value:50000},
      {name:"Ruby (exceptional, pigeon blood)",value:25000},
      {name:"Legendary artifact (sealed chest)",value:0},
    ],
  ];
  const gemCount = rng(tier === 0 ? 0 : 1, tier + 1);
  const gemPool = gemTables[tier];
  for (let i=0; i<gemCount; i++) {
    const g = gemPool[Math.floor(Math.random()*gemPool.length)];
    items.push({ name:g.name, desc:`Worth ${g.value.toLocaleString()} gp`, rarity:'gem', value: g.value > 0 ? g.value.toLocaleString()+' gp' : 'Invaluable' });
  }

  // Add mundane goods (using Fisher-Yates shuffle instead of biased sort)
  if (typeof MUNDANE_LOOT !== "undefined" && MUNDANE_LOOT.length) {
    const mCount = type === "hoard" ? Math.floor(Math.random()*3)+2 : (Math.random() < 0.65 ? 1 : 0);
    const mShuf = shuffleArray([...MUNDANE_LOOT]);
    for (let mi = 0; mi < mCount && mi < mShuf.length; mi++) items.push({...mShuf[mi], rarity:"mundane"});
  }
  // Coins first: they land in a purse as whole gold
  pendingLootEntries = [];
  const coinGold = Math.round(cp / 100 + sp / 10 + gp + pp * 10);
  if (coinGold) pendingLootEntries.push({ name: 'Coin', desc: [pp && pp + ' platinum', gp && gp.toLocaleString() + ' gold', sp && sp + ' silver', cp && cp + ' copper'].filter(Boolean).join(', '), rarity: '', gold: coinGold, value: coinGold + ' gp' });
  items.forEach(it => pendingLootEntries.push({ ...it, mktVal: it.rarity !== 'gem' ? rarityGoldValue[it.rarity] : null }));
  renderRolledLoot();
}

// What was just rolled, each with a "who gets it"
function renderRolledLoot() {
  const who = '<option value="">Shared bag</option>' + party.map(p => '<option value="' + p.id + '">' + esc(p.name) + '</option>').join('');
  document.getElementById('loot-result').innerHTML = pendingLootEntries.map((e, i) => {
    const rar = e.rarity && e.rarity !== 'gem' && e.rarity !== 'mundane' ? e.rarity : '';
    const worth = e.mktVal ? 'about ' + e.mktVal.toLocaleString() + ' gp' : e.rarity === 'mundane' && e.value ? String(e.value) : '';
    return `<div class="item-row"><div class="grow"><span class="${rar ? 'loot-rarity-' + rar.replace('_', '-') : ''}">${esc(e.name === 'Coin' ? e.gold.toLocaleString() + ' gold' : e.name)}</span><small>${esc([rar && rar.replace('_', ' ').replace(/^./, c => c.toUpperCase()), e.name === 'Coin' ? (/platinum|silver|copper/.test(e.desc) ? e.desc : '') : e.desc, worth].filter(Boolean).map(x => String(x).replace(/\.$/, '')).join('. '))}</small></div>` +
      (e.given ? `<span class="note">${esc(e.given)}</span>` : `<select id="roll-to-${i}" aria-label="Who gets it" style="width:120px;">${who}</select><button class="btn btn-ghost btn-sm" onclick="giveRolledLoot(${i})">Give</button>`) + '</div>';
  }).join('') + (pendingLootEntries.some(e => !e.given) ? '<button class="btn btn-ghost mt-3" onclick="giveRolledLoot()">Put the rest in the shared bag</button>' : '');
}
function giveRolledLoot(only) {
  pendingLootEntries.forEach((e, i) => {
    if (e.given || (only !== undefined && i !== only)) return;
    const sel = document.getElementById('roll-to-' + i), pc = only !== undefined && sel && party.find(p => p.id === parseInt(sel.value));
    if (pc) {
      if (e.name === 'Coin') pc.gold = (pc.gold || 0) + e.gold;
      else (pc.inventory = pc.inventory || []).push(settleMagic(readyItem(e.name, e.desc)));
    } else partyInventory.push({ id: uniqueId(), name: e.name === 'Coin' ? e.gold + ' gold' : e.name, desc: e.name === 'Coin' ? '' : e.desc || '', value: e.value || '', date: new Date().toLocaleDateString() });
    e.given = pc ? pc.name : 'Shared bag';
  });
  savePartyStorage(); savePartyInventory(); renderParty(); renderPartyInventory(); renderRolledLoot();
}
// A named item with its combat numbers filled in, ready to equip
function readyItem(name, desc) { const it = newItem(name); if (desc && !it.desc) it.desc = desc; return it; }


// ─── Grant / create any item straight into a player's inventory ──
function openGrantItemModal() {
  if (!party.length) { showToast('Add the heroes on the Party page first', 'info'); return; }
  popup('grant-item-modal', 420, 2600, '<h3>Give someone an item</h3><div class="field-group"><label for="gi-name">What</label><input id="gi-name" list="all-items-datalist" autocomplete="off" placeholder="Flame Tongue Longsword" onkeydown="if(event.key===\'Enter\')grantItemConfirm()"></div>' +
    '<div class="fold-row mt-2"><div class="field-group" style="flex:3;"><label for="gi-player">Who gets it</label><select id="gi-player">' + party.map(function(p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join('') + '</select></div><div class="field-group" style="flex:0 0 90px;"><label for="gi-qty">How many</label><input id="gi-qty" type="number" min="1" value="1"></div></div>' +
    '<div class="note">It turns up in their bag. Nobody is told.</div><div class="modal-btns"><button class="btn btn-gold" onclick="grantItemConfirm()">Give it</button><button class="btn btn-ghost" onclick="grantItemConfirm(true)">Give it and set its powers</button></div>');
  document.getElementById('gi-name').focus();
}


// ─── Gold: a reward, a room for the night, a bribe ──
var _goldSplit = false;
function openGold() {
  if (!party.length) { showToast('Add the heroes on the Party page first', 'info'); return; }
  _goldSplit = false; var here = hereHeroes();
  popup('gold-modal', 440, 2600, '<h3>Gold</h3><div class="fold-row"><div class="field-group" style="flex:0 0 120px;"><label for="gold-n">How much</label><input id="gold-n" type="number" min="1" inputmode="numeric" placeholder="10"></div><div class="field-group" style="flex:1;"><label for="gold-why">What for (if you like)</label><input id="gold-why" maxlength="80" placeholder="A room at the inn"></div></div>' +
    '<div class="chips mt-2" id="gold-how"><button class="chip" aria-pressed="true" onclick="goldHow(false)">For each of them</button><button class="chip" aria-pressed="false" onclick="goldHow(true)">Shared between them</button></div>' +
    '<div class="mt-2">' + party.filter(function(p) { return !p.dead; }).map(function(p) { return '<label class="item-row call-who"><input type="checkbox" id="gold-' + p.id + '"' + (here.indexOf(p) >= 0 ? ' checked' : '') + '><span class="grow"><b>' + esc(p.name) + '</b></span><span class="note">has ' + (p.gold || 0).toLocaleString() + '</span></label>'; }).join('') + '</div>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="goldGo(1)">They get it</button><button class="btn btn-ghost" onclick="goldGo(-1)">They pay it</button><button class="btn btn-ghost" onclick="shut(\'gold-modal\')">Cancel</button></div>');
  document.getElementById('gold-n').focus();
}
function goldHow(split) { _goldSplit = split; document.querySelectorAll('#gold-how .chip').forEach(function(b, i) { b.setAttribute('aria-pressed', !!i === split); }); }
function goldGo(way) {
  var el = document.getElementById('gold-n'), n = Math.max(0, parseInt(el.value, 10) || 0), why = document.getElementById('gold-why').value.trim().replace(/[.\s]+$/, ''), who = party.filter(function(p) { var b = document.getElementById('gold-' + p.id); return b && b.checked; });
  if (!n) { fillIn(el, 'How much gold?'); return; }
  if (!who.length) { showToast('Tick who it\'s for', 'info'); return; }
  var due = who.map(function(p, i) { return _goldSplit ? Math.floor(n / who.length) + (i < n % who.length ? 1 : 0) : n; }), has = who.map(function(p) { return p.gold || 0; }), sum = function(l) { return l.reduce(function(a, b) { return a + b; }, 0); };
  if (way < 0) {
    if (_goldSplit) for (var short = 0, i = 0; i < 40; i++) { // whoever has more pays for who can't
      short = 0; due = due.map(function(d, k) { var pays = Math.min(d, has[k]); short += d - pays; return pays; });
      var rich = due.map(function(d, k) { return k; }).filter(function(k) { return has[k] > due[k]; }); if (!short || !rich.length) break;
      rich.forEach(function(k, j) { due[k] += Math.floor(short / rich.length) + (j < short % rich.length ? 1 : 0); });
    }
    var poor = _goldSplit ? (sum(has) < n ? who : []) : who.filter(function(p, k) { return has[k] < due[k]; });
    if (poor.length) { showToast(_goldSplit ? 'They only have ' + sum(has).toLocaleString() + ' gold between them' : sayNames(poor.map(function(p) { return p.name; })) + (poor.length > 1 ? ' don\'t' : ' doesn\'t') + ' have that much', 'warn'); return; }
  }
  snapshotBeforeAction(way > 0 ? 'giving gold' : 'taking gold');
  who.forEach(function(p, k) { p.gold = (p.gold || 0) + way * due[k]; });
  var all = who.length === hereHeroes().length && who.length > 1 ? 'Everyone' : sayNames(who.map(function(p) { return p.name; })), many = all !== 'Everyone' && who.length > 1, each = _goldSplit ? n.toLocaleString() + ' gold between them' : n.toLocaleString() + ' gold' + (who.length > 1 ? ' each' : '');
  if (who.length === 1) each = n.toLocaleString() + ' gold';
  logCombat(all + (way > 0 ? ' got ' : ' paid ') + each + (why ? (way > 0 ? ': ' : ' for ') + why.charAt(0).toLowerCase() + why.slice(1) : ''), 'info');
  shut('gold-modal'); goldDone(); showToast(all + (way > 0 ? (many ? ' get ' : ' gets ') : (many ? ' pay ' : ' pays ')) + each, 'success');
}
function goldDone() { savePartyStorage(); renderParty(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); }
// A player pays for something themselves (request `pay`)
function processPay(req) {
  var pc = party.find(function(p) { return String(p.id) === String(req.pcId); }), n = Math.max(0, parseInt(req.gold, 10) || 0), why = String(req.why || '').trim().slice(0, 80).replace(/[.\s]+$/, ''); if (!pc || !n) return;
  if ((pc.gold || 0) < n) return rejectPlayer(pc, 'You only have ' + (pc.gold || 0).toLocaleString() + ' gold');
  snapshotBeforeAction(pc.name + ' paying ' + n + ' gold'); pc.gold -= n; var t = pc.name + ' paid ' + n.toLocaleString() + ' gold' + (why ? ' for ' + why.charAt(0).toLowerCase() + why.slice(1) : '');
  logCombat(t, 'info'); goldDone(); showToast(t, 'info');
}


function grantItemConfirm(edit) {
  var el = document.getElementById('gi-name'), name = el.value.trim(), pc = party.find(function(p) { return p.id === parseInt(document.getElementById('gi-player').value); });
  if (!name) { fillIn(el, 'What do they get? Type it'); return; }
  var item = newItem(name, document.getElementById('gi-qty').value);
  (pc.inventory = pc.inventory || []).push(item);
  recomputePcCombat(pc); savePartyStorage(); renderParty();
  if (window.cloudSave) window.cloudSave();
  shut('grant-item-modal'); showToast(pc.name + ' has the ' + item.name, 'success');
  if (edit) editItemEffects(pc.id, item.id);
}


function addManualLoot() {
  const input = document.getElementById('loot-manual-input'), name = input.value.trim();
  if (!name) { fillIn(input, 'What is it? Type a name'); return; }
  partyInventory.push({ id: uniqueId(), name, desc: '', value: '', date: new Date().toLocaleDateString() });
  savePartyInventory(); renderPartyInventory(); input.value = ''; input.focus();
}

function savePartyInventory() {
  localStorage.setItem('dm-party-inventory', JSON.stringify(partyInventory));
  if (window.cloudSave) window.cloudSave();
}


// Put something in the shared bag. Two of exactly the same thing share a line
function stashIt(item) {
  const it = Object.assign({}, item, { equipped: false, qty: Math.max(1, parseInt(item.qty) || 1) }), like = i => stableJson(Object.assign({}, i, { id: 0, qty: 0, equipped: false, price: 0, per: 0 }));
  let e = partyInventory.find(x => x.item && like(x.item) === like(it));
  if (e) e.item.qty = (parseInt(e.item.qty) || 1) + it.qty; else partyInventory.push(e = { id: uniqueId(), desc: it.desc || '', value: it.value || '', date: '', item: it });
  e.name = it.name + (e.item.qty > 1 ? ' (' + e.item.qty + ')' : '');
}
// Take it out again: one of a pile, unless they want all of it. Arrows always come as a bundle
function unstash(e, all) {
  const it = e.item && Object.assign({}, e.item), some = it && !all && it.qty > 1 && it.slot !== 'ammo';
  if (!it) { partyInventory = partyInventory.filter(i => i !== e); return resolveItemFromName(String(e.name).replace(/ \((common|uncommon|rare|very rare|legendary)\)$/, '')); }
  if (some) { e.item.qty--; it.qty = 1; e.name = it.name + (e.item.qty > 1 ? ' (' + e.item.qty + ')' : ''); } else partyInventory = partyInventory.filter(i => i !== e);
  return it;
}
// Hand something from the shared bag to one hero, or cross it off
function moveSharedItem(id, to) {
  const it = partyInventory.find(i => i.id === id), pc = party.find(p => p.id === parseInt(to));
  if (!it || (!pc && !isSure('Take "' + it.name + '" out of the bag for good?', 'Take it out', function() { moveSharedItem(id, to); }))) return renderPartyInventory();
  const gold = String(it.name).match(/^([\d,]+)\s*(gp|gold)$/i);
  if (pc && it.item) { it.said = bagIt(pc, unstash(it)).name; recomputePcCombat(pc); }
  else if (pc && gold) pc.gold = (pc.gold || 0) + parseInt(gold[1].replace(/,/g, ''));
  else if (pc) (pc.inventory = pc.inventory || []).push(readyItem(String(it.name).replace(/ \((common|uncommon|rare|very rare|legendary)\)$/, ''), it.desc));
  const said = it.said || it.name; delete it.said; if (!it.item || !pc) partyInventory = partyInventory.filter(i => i.id !== id);
  if (pc) { savePartyStorage(); renderParty(); showToast(pc.name + ' has the ' + said, 'success'); }
  savePartyInventory(); renderPartyInventory();
}

function renderPartyInventory() {
  const list = document.getElementById('party-inventory-list');
  if (!list) return;
  const who = '<option value="">Give to…</option>' + party.map(p => '<option value="' + p.id + '">' + esc(p.name) + '</option>').join('') + '<option value="0">Nobody, remove it</option>';
  list.innerHTML = partyInventory.slice().reverse().map(it => `<div class="item-row"><div class="grow">${esc(it.name)}${it.desc ? `<small>${esc(it.desc)}</small>` : ''}</div>
    <select style="width:130px;" aria-label="Give ${esc(it.name)} to" onchange="moveSharedItem(${it.id},this.value)">${who}</select></div>`).join('') || '<div class="note">Things the party owns together go here. Players can see it.</div>';
}


