// ============================================================
// TRADING — merchant shops + trade offers (DM ⇄ players)
// ============================================================
// Shops are merchant inventories the DM stocks and toggles "open". Players
// browse open shops on their phones, build a cart, and offer gold and/or
// trade-in items. Offers land in the DM inbox for Accept/Decline. The DM can
// also push a ready-made sale to a player, which they accept or decline.

// ─── Item gp value (PHB prices + DMG magic-item rarity) ──────
// Real 5e book prices for mundane gear; magic items estimate by rarity.
var ITEM_PRICE_DB = {
  // weapons (PHB)
  'club': 1, 'dagger': 2, 'greatclub': 1, 'handaxe': 5, 'javelin': 1, 'light hammer': 2, 'mace': 5, 'quarterstaff': 1,
  'sickle': 1, 'spear': 1, 'light crossbow': 25, 'dart': 1, 'shortbow': 25, 'sling': 1, 'battleaxe': 10, 'flail': 10,
  'glaive': 20, 'greataxe': 30, 'greatsword': 50, 'halberd': 20, 'lance': 10, 'longsword': 15, 'maul': 10, 'morningstar': 15,
  'pike': 5, 'rapier': 25, 'scimitar': 25, 'shortsword': 10, 'trident': 5, 'war pick': 5, 'warhammer': 15, 'whip': 2,
  'blowgun': 10, 'hand crossbow': 75, 'heavy crossbow': 50, 'longbow': 50, 'net': 1,
  // armor (PHB)
  'padded armor': 5, 'leather armor': 10, 'studded leather': 45, 'hide armor': 10, 'chain shirt': 50, 'scale mail': 50,
  'breastplate': 400, 'half plate': 750, 'ring mail': 30, 'chain mail': 75, 'splint armor': 200, 'plate armor': 1500,
  'shield': 10,
  // gear / consumables
  'potion of healing': 50, 'potion of greater healing': 150, 'potion of superior healing': 450, 'potion of supreme healing': 1350,
  'torch': 1, 'lantern': 5, 'hooded lantern': 5, 'candle': 1, 'rope': 1, 'rations': 1, 'bedroll': 1, 'tent': 2,
  'healer\'s kit': 5, 'thieves\' tools': 25, 'spyglass': 1000, 'holy water': 25, 'antitoxin': 50, 'oil': 1,
  'arrows': 1, 'crossbow bolts': 1, 'sling bullets': 1, 'blowgun needles': 1
};
var RARITY_VALUE = { common: 75, uncommon: 400, rare: 4000, 'very rare': 40000, legendary: 100000 };

function itemValue(item) {
  if (!item) return 0;
  if (typeof item.price === 'number' && item.price > 0) return item.price;
  var name = String(item.name || '').toLowerCase().trim();
  // exact mundane price (wins even over rarity cues, e.g. "potion of healing")
  if (ITEM_PRICE_DB[name] !== undefined) return ITEM_PRICE_DB[name];
  // magic-item estimate by rarity cues — checked BEFORE the mundane substring
  // fallback so "+1 Longsword" isn't priced as a plain longsword. (5e: +1 = uncommon,
  // +2 = rare, +3 = very rare.)
  var rarity = null;
  if (/legendary|artifact|vorpal|holy avenger/i.test(name)) rarity = 'legendary';
  else if (/\+3\b|very rare/i.test(name)) rarity = 'very rare';
  else if (/\+2\b|\brare\b|flame ?tongue|frost brand|dragon slayer/i.test(name)) rarity = 'rare';
  else if (/\+1\b|\bof \b|uncommon|bag of holding|cloak of|boots of|gauntlets of|amulet of|ring of/i.test(name)) rarity = 'uncommon';
  if (rarity) {
    var v = RARITY_VALUE[rarity];
    if (item.slot === 'potion' || /potion|scroll|oil|dust|elixir/i.test(name)) v = Math.round(v / 2); // consumables ~half
    return v;
  }
  // mundane substring match (only after ruling out magic cues)
  for (var key in ITEM_PRICE_DB) { if (name.indexOf(key) >= 0) return ITEM_PRICE_DB[key]; }
  // plain unknown → by category (mundane defaults)
  return { weapon: 10, armor: 50, shield: 10, wearable: 25, potion: 50, light: 2, ammo: 1, gear: 5 }[item.slot] || 5;
}

// ─── Shop CRUD (DM) ──────────────────────────────────────────
function createShop() {
  var name = (document.getElementById('shop-new-name') || {}).value || '';
  name = name.trim(); if (!name) { document.getElementById('shop-new-name').focus(); return; }
  var npcSel = document.getElementById('shop-new-npc');
  shops.push({ id: uniqueId(), name: name, npcName: (npcSel && npcSel.value) || '', open: true, buyback: 0.5, items: [] });
  var ne = document.getElementById('shop-new-name'); if (ne) ne.value = '';
  renderShopsPanel();
  if (window.cloudSave) window.cloudSave();
}
function deleteShop(id) {
  var s = shops.filter(function(x) { return x.id === id; })[0]; if (!s || !confirm('Delete ' + (s.name || 'this shop') + ' and everything it sells?')) return;
  shops = shops.filter(function(s) { return s.id !== id; });
  renderShopsPanel();
  if (window.cloudSaveNow) window.cloudSaveNow();
}
function toggleShopOpen(id) {
  var s = shops.find(function(x) { return x.id === id; });
  if (!s) return;
  s.open = !s.open;
  renderShopsPanel();
  showToast(s.name + (s.open ? ' is open. Players can see it on their phones.' : ' is closed'), 'info');
  if (window.cloudSaveNow) window.cloudSaveNow();
}
function setShopBuyback(id, pct) {
  var s = shops.find(function(x) { return x.id === id; });
  if (!s) return;
  s.buyback = Math.max(0, Math.min(1, (parseInt(pct) || 0) / 100));
  if (window.cloudSave) window.cloudSave();
}
function addShopItem(id) {
  var s = shops.find(function(x) { return x.id === id; });
  if (!s) return;
  var nameEl = document.getElementById('shop-item-name-' + id);
  var priceEl = document.getElementById('shop-item-price-' + id);
  var qtyEl = document.getElementById('shop-item-qty-' + id);
  var name = nameEl ? nameEl.value.trim() : '';
  if (!name) { nameEl.focus(); return; }
  var slot = (typeof inferItemSlot === 'function') ? inferItemSlot(name) : 'gear';
  var item = { id: uniqueId(), name: name, slot: slot, price: parseInt(priceEl && priceEl.value) || itemValue({ name: name, slot: slot }), qty: Math.max(1, parseInt(qtyEl && qtyEl.value) || 1) };
  var preset = (typeof itemPresetFor === 'function') ? itemPresetFor(name) : null;
  if (preset) for (var k in preset) { if (k !== 'slot') item[k] = preset[k]; }
  else if (slot === 'weapon' && typeof inferDamageType === 'function') { item.dice = '1d6'; item.range = /bow|crossbow|sling/i.test(name) ? 80 : 5; item.damageType = inferDamageType(name) || 'bludgeoning'; }
  s.items.push(item);
  if (nameEl) nameEl.value = ''; if (priceEl) priceEl.value = ''; if (qtyEl) qtyEl.value = '';
  renderShopsPanel();
  document.getElementById('shop-item-name-' + id).focus();
  if (window.cloudSave) window.cloudSave();
}
function removeShopItem(shopId, itemId) {
  var s = shops.find(function(x) { return x.id === shopId; });
  if (!s) return;
  s.items = s.items.filter(function(i) { return i.id !== itemId; });
  renderShopsPanel();
  if (window.cloudSave) window.cloudSave();
}

function renderShopsPanel() {
  var wrap = document.getElementById('shops-list'); if (!wrap) return;
  var sel = document.getElementById('shop-new-npc'), was = sel.value;
  sel.innerHTML = '<option value="">Run by nobody yet</option>' + npcs.map(function(n) { return '<option value="' + esc(n.name) + '">' + esc(n.name) + '</option>'; }).join(''); sel.value = was;
  wrap.innerHTML = shops.map(function(s) {
    return '<div class="quest"><div class="fold-row" style="align-items:center;"><div class="grow"><h2>' + esc(s.name) + '</h2><div class="dim">' + (s.npcName ? 'Run by ' + esc(s.npcName) + '. ' : '') + (s.open ? 'Open, players can see it' : 'Closed') + '</div></div>' +
      '<button class="btn btn-ghost btn-sm" onclick="toggleShopOpen(' + s.id + ')">' + (s.open ? 'Close it' : 'Open it') + '</button><button class="btn btn-ghost btn-sm" onclick="deleteShop(' + s.id + ')">Delete</button></div>' +
      s.items.map(function(it) { return '<div class="item-row"><span class="grow">' + esc(it.name) + (it.qty > 1 ? ' ×' + it.qty : '') + '</span><span class="val">' + it.price + ' gp</span><button class="x" aria-label="Take ' + esc(it.name) + ' off the shelf" onclick="removeShopItem(' + s.id + ',' + it.id + ')">✕</button></div>'; }).join('') +
      '<div class="fold-row mt-2"><input style="flex:3 1 160px;" id="shop-item-name-' + s.id + '" list="all-items-datalist" autocomplete="off" aria-label="Item to sell" placeholder="Put something on the shelf" onkeydown="if(event.key===\'Enter\')addShopItem(' + s.id + ')">' +
        '<input style="flex:0 1 96px;" id="shop-item-price-' + s.id + '" type="number" aria-label="Price in gold" placeholder="Price"><input style="flex:0 1 84px;" id="shop-item-qty-' + s.id + '" type="number" aria-label="How many" placeholder="How many"><button class="btn btn-ghost" onclick="addShopItem(' + s.id + ')">Add</button></div>' +
      '<label class="note" style="display:flex;gap:8px;align-items:center;margin-top:8px;">Pays <input type="number" min="0" max="100" value="' + Math.round((s.buyback || 0) * 100) + '" onchange="setShopBuyback(' + s.id + ',this.value)" style="width:72px;"> % of what an item is worth. Leave a price empty and the book price is used.</label></div>';
  }).join('') || '<div class="note">Open a shop and players can browse it, buy, and trade things in from their phones. You approve each deal.</div>';
}

// ─── DM push a sale to a player ──────────────────────────────
function dmOpenOffer() {
  if (typeof party === 'undefined' || !party.length) { showToast('Add the heroes on the Party page first', 'info'); return; }
  window.__offerCart = [];
  var ov = document.createElement('div');
  ov.id = 'dm-offer-modal';
  ov.className = 'modal-overlay show';
  ov.style.zIndex = '2600';
  ov.innerHTML = '<div class="modal" style="width:460px;"><h3>Offer someone a sale</h3><p class="note">It pops up on their phone. They can take it, refuse, or name another price.</p>' +
    '<div class="field-group mt-3"><label for="offer-pc">To</label><select id="offer-pc">' + party.map(function(p) { return '<option value="' + p.id + '">' + esc(p.name) + ', ' + (p.gold || 0) + ' gold</option>'; }).join('') + '</select></div>' +
    '<div class="fold-row mt-3"><input style="flex:3 1 160px;" id="offer-item-name" list="all-items-datalist" autocomplete="off" aria-label="Item" placeholder="Item" onkeydown="if(event.key===\'Enter\')offerAddItem()"><input style="flex:0 1 96px;" id="offer-item-price" type="number" aria-label="Price in gold" placeholder="Price" onkeydown="if(event.key===\'Enter\')offerAddItem()"><button class="btn btn-ghost" onclick="offerAddItem()">Add</button></div>' +
    '<div id="offer-cart" class="mt-2"></div>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="dmPushOffer()">Send it</button><button class="btn btn-ghost" onclick="document.getElementById(\'dm-offer-modal\').remove()">Cancel</button></div></div>';
  document.body.appendChild(ov);
  renderOfferCart();
}
function offerAddItem() {
  var name = (document.getElementById('offer-item-name') || {}).value.trim();
  if (!name) return;
  var slot = (typeof inferItemSlot === 'function') ? inferItemSlot(name) : 'gear';
  var price = parseInt((document.getElementById('offer-item-price') || {}).value) || itemValue({ name: name, slot: slot });
  var item = { id: uniqueId(), name: name, slot: slot, price: price, qty: 1 };
  var preset = (typeof itemPresetFor === 'function') ? itemPresetFor(name) : null;
  if (preset) for (var k in preset) { if (k !== 'slot') item[k] = preset[k]; }
  window.__offerCart.push(item);
  document.getElementById('offer-item-name').value = '';
  document.getElementById('offer-item-price').value = '';
  renderOfferCart();
}
function renderOfferCart() {
  var wrap = document.getElementById('offer-cart'); if (!wrap) return;
  var cart = window.__offerCart || [], total = cart.reduce(function(n, i) { return n + i.price; }, 0);
  wrap.innerHTML = cart.map(function(it, i) { return '<div class="item-row"><span class="grow">' + esc(it.name) + '</span><span class="val">' + it.price + ' gp</span><button class="x" aria-label="Remove ' + esc(it.name) + '" onclick="window.__offerCart.splice(' + i + ',1);renderOfferCart()">✕</button></div>'; }).join('') +
    (cart.length > 1 ? '<div class="item-row"><b class="grow">Together</b><b class="val">' + total + ' gp</b></div>' : '');
}
function dmPushOffer() {
  var cart = window.__offerCart || [];
  if (!cart.length) { showToast('Add at least one item', 'info'); return; }
  var pcId = parseInt((document.getElementById('offer-pc') || {}).value);
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc) return;
  var total = cart.reduce(function(n, i) { return n + i.price; }, 0);
  trades.push({ id: uniqueId(), origin: 'dm', status: 'awaiting-player', pcId: pc.id, pcName: pc.name,
    shopName: 'the DM', get: cart.slice(), payGold: total, payItems: [], ts: Date.now() });
  var m = document.getElementById('dm-offer-modal'); if (m) m.remove();
  showToast('Offer sent to ' + pc.name, 'success');
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// ─── The transfer ────────────────────────────────────────────
function executeTrade(t) {
  var pc = party.find(function(p) { return p.id === t.pcId; });
  if (!pc) return { ok: false, reason: 'player gone' };
  var cost = t.payGold || 0;
  if ((pc.gold || 0) < cost) return { ok: false, reason: pc.name + ' can\'t afford it (' + (pc.gold || 0) + '/' + cost + ' gp)' };
  // Verify the payment items still exist
  var payIds = (t.payItems || []).map(function(x) { return x.id; });
  var payItemObjs = (pc.inventory || []).filter(function(i) { return payIds.indexOf(i.id) >= 0; });
  if (payItemObjs.length !== payIds.length) return { ok: false, reason: 'a trade-in item is missing' };
  // Still on the shelf? (two players can ask for the last one)
  var shelf = t.shopId ? shops.find(function(s) { return s.id === t.shopId; }) : null;
  if (shelf && (t.get || []).some(function(g) { var si = shelf.items.find(function(x) { return x.id === g.id; }); return !si || (si.qty || 1) < (g.qty || 1); })) return { ok: false, reason: 'the shop has sold out of that' };
  // Take payment
  pc.gold = (pc.gold || 0) - cost;
  var shop = t.shopId ? shops.find(function(s) { return s.id === t.shopId; }) : null;
  pc.inventory = (pc.inventory || []).filter(function(i) { return payIds.indexOf(i.id) < 0; });
  if (shop) payItemObjs.forEach(function(it) { shop.items.push(Object.assign({}, it, { id: uniqueId(), qty: 1, price: itemValue(it) })); });
  // Deliver goods
  (t.get || []).forEach(function(g) {
    var qty = g.qty || 1;
    for (var n = 0; n < qty; n++) {
      var copy = Object.assign({}, g); delete copy.qty; delete copy.price;
      copy.id = uniqueId(); copy.equipped = false;
      pc.inventory.push(copy);
    }
    if (shop) { var si = shop.items.find(function(x) { return x.id === g.id; }); if (si) { si.qty = (si.qty || 1) - qty; if (si.qty <= 0) shop.items = shop.items.filter(function(x) { return x.id !== si.id; }); } }
  });
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  return { ok: true };
}

// ─── Player ⇄ player swap ────────────────────────────────────
function executeP2P(t) {
  var a = party.find(function(p) { return p.id === t.aPcId; });
  var b = party.find(function(p) { return p.id === t.bPcId; });
  if (!a || !b) return { ok: false, reason: 'a trader is gone' };
  if ((a.gold || 0) < (t.aGold || 0)) return { ok: false, reason: a.name + ' lacks the gold' };
  if ((b.gold || 0) < (t.bGold || 0)) return { ok: false, reason: b.name + ' lacks the gold' };
  var aIds = (t.aItems || []).map(function(x) { return x.id; });
  var bIds = (t.bItems || []).map(function(x) { return x.id; });
  var aObjs = (a.inventory || []).filter(function(i) { return aIds.indexOf(i.id) >= 0; });
  var bObjs = (b.inventory || []).filter(function(i) { return bIds.indexOf(i.id) >= 0; });
  if (aObjs.length !== aIds.length || bObjs.length !== bIds.length) return { ok: false, reason: 'a traded item is missing' };
  a.gold = (a.gold || 0) - (t.aGold || 0) + (t.bGold || 0);
  b.gold = (b.gold || 0) - (t.bGold || 0) + (t.aGold || 0);
  a.inventory = (a.inventory || []).filter(function(i) { return aIds.indexOf(i.id) < 0; });
  b.inventory = (b.inventory || []).filter(function(i) { return bIds.indexOf(i.id) < 0; });
  aObjs.forEach(function(it) { b.inventory.push(Object.assign({}, it, { id: uniqueId(), equipped: false })); });
  bObjs.forEach(function(it) { a.inventory.push(Object.assign({}, it, { id: uniqueId(), equipped: false })); });
  if (typeof recomputePcCombat === 'function') { recomputePcCombat(a); recomputePcCombat(b); }
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  return { ok: true };
}

function processTradeProposeP2P(req) {
  var a = party.find(function(p) { return p.id === req.fromPcId; });
  var b = party.find(function(p) { return p.id === req.toPcId; });
  if (!a || !b || a.id === b.id) return;
  var pick = function(pc, ids) { return (ids || []).map(function(iid) { var it = (pc.inventory || []).find(function(i) { return i.id === iid; }); return it ? { id: it.id, name: it.name } : null; }).filter(Boolean); };
  var aItems = pick(a, req.giveItems), bItems = pick(b, req.wantItems);
  if (!aItems.length && !bItems.length && !req.giveGold && !req.wantGold) return;
  trades.push({ id: uniqueId(), kind: 'p2p', origin: 'player', status: 'pending',
    aPcId: a.id, aName: a.name, bPcId: b.id, bName: b.name,
    aItems: aItems, aGold: Math.max(0, parseInt(req.giveGold) || 0),
    bItems: bItems, bGold: Math.max(0, parseInt(req.wantGold) || 0), ts: Date.now() });
  showToast(a.name + ' wants to swap with ' + b.name, 'info');
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// Player counters a DM-pushed offer with different payment → back to DM inbox
function processTradeCounter(req) {
  var orig = trades.find(function(x) { return x.id === req.tradeId && x.status === 'awaiting-player'; });
  if (!orig || orig.pcId !== req.pcId) return;
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  orig.status = 'countered';
  var payItems = (req.payItems || []).map(function(iid) { var it = (pc.inventory || []).find(function(i) { return i.id === iid; }); return it ? { id: it.id, name: it.name } : null; }).filter(Boolean);
  trades.push({ id: uniqueId(), origin: 'player', status: 'pending', pcId: pc.id, pcName: pc.name,
    shopId: orig.shopId, shopName: orig.shopName, get: orig.get, payGold: Math.max(0, parseInt(req.payGold) || 0), payItems: payItems, ts: Date.now() });
  showToast(pc.name + ' asked for a different deal', 'info');
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// DM counters a player's offer: re-push the same goods at a new price
function dmCounterTrade(id) {
  var t = trades.find(function(x) { return x.id === id; });
  if (!t || t.kind === 'p2p') return;
  askText('Your price in gold', { number: true, ok: 'Send', value: t.payGold || 0, note: 'For ' + sayNames((t.get || []).map(function(g) { return g.name; })) }, function(v) { counterTrade(t, v); });
}
function counterTrade(t, suggested) {
  t.status = 'countered';
  trades.push({ id: uniqueId(), origin: 'dm', status: 'awaiting-player', pcId: t.pcId, pcName: t.pcName,
    shopName: t.shopName || 'the DM', get: t.get, payGold: Math.max(0, parseInt(suggested) || 0), payItems: [], ts: Date.now() });
  showToast('Sent to ' + t.pcName, 'info');
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}

// ─── DM inbox: accept / decline player offers ────────────────
function acceptTrade(id) {
  var t = trades.find(function(x) { return x.id === id; });
  if (!t) return;
  var res = t.kind === 'p2p' ? executeP2P(t) : executeTrade(t);
  if (!res.ok) { showToast('' + res.reason, 'warn'); return; }
  t.status = 'accepted';
  if (t.kind === 'p2p') {
    showToast(t.aName + ' and ' + t.bName + ' swapped', 'success');
    if (typeof logCombat === 'function') logCombat(t.aName + ' and ' + t.bName + ' swapped things', 'info');
  } else {
    var names = (t.get || []).map(function(g) { return g.name; }).join(', ');
    showToast(t.pcName + ' bought ' + names, 'success');
    if (typeof logCombat === 'function') logCombat(t.pcName + ' bought ' + names + ' for ' + (t.payGold || 0) + ' gold' + ((t.payItems || []).length ? ' and ' + t.payItems.map(function(x) { return x.name; }).join(', ') : ''), 'info');
  }
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}
function declineTrade(id) {
  var t = trades.find(function(x) { return x.id === id; });
  if (!t) return;
  t.status = 'declined';
  
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}

function renderTradeInbox() {
  var wrap = document.getElementById('trade-inbox'), nav = document.getElementById('nav-count-loot'); if (!wrap) return;
  var waiting = trades.filter(function(t) { return t.status === 'pending' || t.status === 'awaiting-player'; });
  if (nav) nav.textContent = trades.filter(function(t) { return t.status === 'pending'; }).length || '';
  document.getElementById('trade-panel').hidden = !waiting.length;
  var list = function(items, gold) { var out = (items || []).map(function(x) { return esc(x.name) + (x.qty > 1 ? ' ×' + x.qty : ''); }).concat(gold ? [gold + ' gold'] : []); return out.join(', ') || 'nothing'; };
  wrap.innerHTML = waiting.slice().reverse().map(function(t) {
    var body = t.kind === 'p2p' ? '<b>' + esc(t.aName) + '</b> gives ' + list(t.aItems, t.aGold) + '. <b>' + esc(t.bName) + '</b> gives ' + list(t.bItems, t.bGold) + '.'
      : '<b>' + esc(t.pcName) + '</b> ' + (t.origin === 'dm' ? 'can have ' : 'wants ') + list(t.get) + ' for ' + list(t.payItems, t.payGold) + (t.shopName && t.origin !== 'dm' ? ', from ' + esc(t.shopName) : '') + '.';
    return '<div class="quest"><div>' + body + '</div><div class="chips mt-2">' + (t.status === 'pending' ? '<button class="btn btn-gold btn-sm" onclick="acceptTrade(' + t.id + ')">Accept</button>' + (t.kind !== 'p2p' ? '<button class="btn btn-ghost btn-sm" onclick="dmCounterTrade(' + t.id + ')">Name another price</button>' : '') + '<button class="btn btn-ghost btn-sm" onclick="declineTrade(' + t.id + ')">Refuse</button>'
      : '<span class="note">Waiting for ' + esc(t.pcName) + '</span><button class="btn btn-ghost btn-sm" onclick="declineTrade(' + t.id + ')">Take it back</button>') + '</div></div>';
  }).join('');
}

// ─── Player requests ─────────────────────────────────────────
function processTradeOffer(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; });
  if (!pc) return;
  var shop = shops.find(function(s) { return s.id === req.shopId && s.open; });
  if (!shop) { rejectPlayer && rejectPlayer({ name: pc.name }, 'That shop just closed.'); return; }
  var get = (req.get || []).map(function(g) {
    var si = shop.items.find(function(x) { return x.id === g.id; });
    return si ? Object.assign({}, si, { qty: Math.max(1, Math.min(si.qty || 1, parseInt(g.qty) || 1)) }) : null;
  }).filter(Boolean);
  if (!get.length) return;
  var payItems = (req.payItems || []).map(function(iid) {
    var it = (pc.inventory || []).find(function(i) { return i.id === iid; });
    return it ? { id: it.id, name: it.name } : null;
  }).filter(Boolean);
  trades.push({ id: uniqueId(), origin: 'player', status: 'pending', pcId: pc.id, pcName: pc.name,
    shopId: shop.id, shopName: shop.name, get: get, payGold: Math.max(0, parseInt(req.payGold) || 0), payItems: payItems, ts: Date.now() });
  showToast(pc.name + ' sent a trade offer', 'info');
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}
// A player accepts an offer aimed at them:
//  • DM-pushed sale (awaiting-player) → auto-execute
//  • player-to-player swap → the RECIPIENT accepting executes it (both consent)
function processTradeAccept(req) {
  var t = trades.find(function(x) { return x.id === req.tradeId; });
  if (!t) return;
  if (t.kind === 'p2p') {
    if (t.status !== 'pending' || t.bPcId !== req.pcId) return; // only the recipient
    var r = executeP2P(t);
    if (!r.ok) { showToast('That swap didn\'t work: ' + r.reason, 'warn'); renderTradeInbox(); if (window.cloudSaveNow) window.cloudSaveNow(); return; }
    t.status = 'accepted';
    showToast(t.bName + ' accepted ' + t.aName + '\'s swap', 'success');
    if (typeof logCombat === 'function') logCombat(t.aName + ' and ' + t.bName + ' swapped things', 'info');
    renderTradeInbox(); if (window.cloudSaveNow) window.cloudSaveNow();
    return;
  }
  if (t.status !== 'awaiting-player' || t.pcId !== req.pcId) return;
  var res = executeTrade(t);
  if (!res.ok) { t.status = 'pending'; showToast(t.pcName + '\'s purchase didn\'t go through: ' + res.reason, 'warn'); renderTradeInbox(); if (window.cloudSaveNow) window.cloudSaveNow(); return; }
  t.status = 'accepted';
  showToast(t.pcName + ' accepted the offer', 'success');
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}
function processTradeDecline(req) {
  var t = trades.find(function(x) { return x.id === req.tradeId; });
  if (!t) return;
  // Either party in a p2p swap can cancel; otherwise only the offer's player
  if (t.kind === 'p2p') { if (t.aPcId !== req.pcId && t.bPcId !== req.pcId) return; }
  else if (t.pcId !== req.pcId) return;
  t.status = 'declined';
  showToast('' + (t.kind === 'p2p' ? 'Swap cancelled' : t.pcName + ' declined the offer'), 'info');
  renderTradeInbox();
  if (window.cloudSaveNow) window.cloudSaveNow();
}
