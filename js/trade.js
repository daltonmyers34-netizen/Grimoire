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
  'healer\'s kit': 5, 'thieves\' tools': 25, 'spyglass': 1000, 'holy water': 25, 'antitoxin': 50, 'alchemist\'s fire': 50, 'acid': 25, 'oil': 1,
  'spellbook': 50, 'arcane focus': 10, 'component pouch': 25, 'holy symbol': 5, 'druidic focus': 5, 'lute': 35, 'signet ring': 5, 'silvered dagger': 102, 'pelt': 2, 'waterskin': 1, 'shovel': 2, 'crowbar': 2, 'grappling hook': 2, 'chalk': 1, 'backpack': 2, 'blanket': 1, 'ale': 1, 'hot meal': 1, 'bottle of wine': 10, 'bed for the night': 1, 'room for the night': 2, 'news from the road': 1,
  'someone else\'s boot': 1, 'crude knife': 1, 'shiny button': 1, 'rusted key': 1, 'burial coin': 1, 'scrap of a shroud': 1, 'venom gland': 10, 'spider silk': 10, 'dragon tooth': 10, 'dragon scale': 50, 'perfect hide': 25,
  'arrows': 1, 'crossbow bolts': 1, 'sling bullets': 1, 'blowgun needles': 1
};
var RARITY_VALUE = { common: 75, uncommon: 400, rare: 4000, 'very rare': 40000, legendary: 100000 };

function itemValue(item) {
  if (!item) return 0;
  if (typeof item.price === 'number' && item.price > 0) return item.price;
  var name = String(item.name || '').toLowerCase().trim();
  // exact mundane price (wins even over rarity cues, e.g. "potion of healing")
  if (ITEM_PRICE_DB[name] !== undefined) return ITEM_PRICE_DB[name];
  if (/^silvered /.test(name)) return itemValue({ name: name.slice(9), slot: item.slot }) + (item.slot === 'ammo' ? 200 : 100); // silvering costs 100 gold for a weapon or ten arrows
  if (/^adamantine /.test(name) && item.slot === 'weapon') return itemValue({ name: name.slice(11), slot: 'weapon' }) + 500;
  // One from the library is worth more the rarer it is
  var known = item.slot !== 'potion' && item.slot !== 'ammo' && ITEM_LIBRARY.find(function(t) { return t.name.toLowerCase() === name && t.slot !== 'potion' && t.slot !== 'ammo'; });
  if (known) return RARITY_VALUE[['', 'uncommon', 'rare', 'very rare', 'legendary'][cvItemTier(known)]];
  var worth = name.match(/worth (\d+) gold/); if (worth) return parseInt(worth[1]);
  // magic-item estimate by rarity cues — checked BEFORE the mundane substring
  // fallback so "+1 Longsword" isn't priced as a plain longsword. (5e: +1 = uncommon,
  // +2 = rare, +3 = very rare.)
  var rarity = null;
  if (/legendary|artifact|vorpal|holy avenger/i.test(name)) rarity = 'legendary';
  else if (/\+3\b|very rare/i.test(name)) rarity = 'very rare';
  else if (/\+2\b|\brare\b|flame ?tongue|frost brand|dragon slayer/i.test(name)) rarity = 'rare';
  else if (/\+1\b|uncommon|^(wand|rod|staff|bag|robe|helm|eyes|gem|stone|horn|pearl|decanter|dust|oil|scroll|instrument|figurine|ioun)\b.* of |bag of holding|cloak of|boots of|gauntlets of|amulet of|ring of/i.test(name) || / of /.test(name) && item.slot && item.slot !== 'gear') rarity = 'uncommon'; // "Scrap of a shroud" is just a scrap
  if (rarity) {
    var v = RARITY_VALUE[rarity];
    if (item.slot === 'potion' || /potion|scroll|oil|dust|elixir/i.test(name)) v = Math.round(v / 2); // consumables ~half
    return v;
  }
  // mundane substring match (only after ruling out magic cues)
  for (var key in ITEM_PRICE_DB) { if ((' ' + name.replace(/[^a-z']+/g, ' ') + ' ').replace(/(ch)es /g, '$1 ').indexOf(' ' + key + ' ') >= 0) return ITEM_PRICE_DB[key]; } // whole words: dragon scale isn't ale
  // plain unknown → by category (mundane defaults)
  return { weapon: 10, armor: 50, shield: 10, wearable: 25, potion: 50, light: 2, ammo: 1, gear: 5 }[item.slot] || 5;
}

// A whole pile: five torches, or arrows by the twenty
function pileValue(it) { var n = Math.max(1, parseInt(it.qty) || 1); return itemValue(it) * (it.slot === 'ammo' ? Math.ceil(n / 20) : n); }

// ─── Shop CRUD (DM) ──────────────────────────────────────────
// What a new shop has on its shelves. The magic shop picks a few at random each time
var SHOP_KINDS = {
  'General store': ['Rope*5', 'Torch*20', 'Rations*20', 'Lantern*3', 'Oil*10', 'Bedroll*4', 'Tent*2', 'Waterskin*6', 'Grappling hook*2', 'Crowbar*2', 'Shovel*2', 'Healer\'s kit*2', 'Alchemist\'s fire*2', 'Acid*2'],
  'Blacksmith': ['Dagger*5', 'Silvered dagger', 'Handaxe*4', 'Mace*2', 'Shortsword*3', 'Longsword*3', 'Rapier', 'Warhammer*2', 'Battleaxe*2', 'Greatsword', 'Shield*3', 'Chain shirt*2', 'Scale mail', 'Chain mail'],
  'Bows and leather': ['Shortbow*2', 'Longbow*2', 'Light crossbow*2', 'Arrows*10', 'Silvered arrows', 'Crossbow bolts*10', 'Quarterstaff*3', 'Spear*4', 'Leather armor*3', 'Studded leather*2'],
  'Healer': ['Potion of Healing*6', 'Potion of Greater Healing*2', 'Healer\'s kit*4', 'Antitoxin*3', 'Holy water*3'],
  'Tavern': ['Ale*50', 'Hot meal*30', 'Bottle of wine*8', 'Bed for the night*10', 'Room for the night*4', 'Rations*10'],
  'Magic shop': ['Potion of Healing*4', 'Potion of Greater Healing*2']
};
var MAGIC_SHELF = ['+1 Dagger', '+1 Longsword', '+1 Longbow', '+1 Shield', 'Cloak of Protection', 'Cloak of Elvenkind', 'Ring of Swimming', 'Ring of Jumping', 'Ring of Warmth', 'Brooch of Shielding', 'Amulet of Proof against Detection', 'Necklace of Adaptation', 'Periapt of Health', 'Dagger of Venom', 'Javelin of Lightning'];
function shopShelf(kind) {
  var list = SHOP_KINDS[kind] || []; if (kind === 'Magic shop') list = list.concat(MAGIC_SHELF.slice().sort(function() { return Math.random() - 0.5; }).slice(0, 6));
  return list.map(function(n) { var q = n.split('*'), it = newItem(q[0], 1); it.id = uniqueId(); it.per = it.slot === 'ammo' ? 20 : 1; it.qty = parseInt(q[1]) || 1; it.price = itemValue({ name: it.name, slot: it.slot }); return it; });
}
function createShop() {
  var name = (document.getElementById('shop-new-name') || {}).value || '';
  var kind = document.getElementById('shop-new-kind').value;
  name = name.trim() || kind; if (!name) { fillIn(document.getElementById('shop-new-name'), 'The shop needs a name'); return; }
  var npcSel = document.getElementById('shop-new-npc');
  shops.push({ id: uniqueId(), name: name, npcName: (npcSel && npcSel.value) || '', open: true, quick: true, buyback: 0.5, items: shopShelf(kind) });
  var ne = document.getElementById('shop-new-name'); if (ne) ne.value = '';
  renderShopsPanel();
  if (window.cloudSave) window.cloudSave();
}
function deleteShop(id) {
  var s = shops.filter(function(x) { return x.id === id; })[0]; if (!s || !isSure('Delete ' + (s.name || 'this shop') + ' and everything it sells?', 'Delete', function() { deleteShop(id); })) return;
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
function setShopQuick(id, on) { var s = shops.find(function(x) { return x.id === id; }); if (s) { s.quick = on; if (window.cloudSave) window.cloudSave(); } }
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
  if (!name) { fillIn(nameEl, 'What do they sell? Type it'); return; }
  var slot = (typeof inferItemSlot === 'function') ? inferItemSlot(name) : 'gear';
  var item = { id: uniqueId(), name: name, slot: slot, price: parseInt(priceEl && priceEl.value) || itemValue({ name: name, slot: slot }), qty: Math.max(1, parseInt(qtyEl && qtyEl.value) || 1) };
  var preset = (typeof itemPresetFor === 'function') ? itemPresetFor(name) : null;
  if (preset) for (var k in preset) { if (k !== 'slot') item[k] = preset[k]; }
  else if (slot === 'weapon' && typeof inferDamageType === 'function') { item.dice = '1d6'; item.range = /bow|crossbow|sling/i.test(name) ? 80 : 5; item.damageType = inferDamageType(name) || 'bludgeoning'; }
  s.items.push(item); _shelfOpen[id] = true;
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

var _shelfOpen = {};
function renderShopsPanel() {
  var wrap = document.getElementById('shops-list'); if (!wrap) return;
  var sel = document.getElementById('shop-new-npc'), was = sel.value;
  sel.innerHTML = '<option value="">Run by nobody yet</option>' + npcs.map(function(n) { return '<option value="' + esc(n.name) + '">' + esc(n.name) + '</option>'; }).join(''); sel.value = was;
  var kinds = document.getElementById('shop-new-kind'); if (kinds.options.length < 2) kinds.innerHTML += Object.keys(SHOP_KINDS).map(function(k) { return '<option>' + esc(k) + '</option>'; }).join('');
  wrap.innerHTML = shops.map(function(s) {
    return '<div class="quest"><div class="fold-row" style="align-items:center;"><div class="grow"><h2>' + esc(s.name) + '</h2><div class="dim">' + (s.npcName ? 'Run by ' + esc(s.npcName) + '. ' : '') + (s.open ? 'Open, players can see it' : 'Closed') + '</div></div>' +
      '<button class="btn btn-ghost btn-sm" onclick="toggleShopOpen(' + s.id + ')">' + (s.open ? 'Close it' : 'Open it') + '</button><button class="btn btn-ghost btn-sm" onclick="deleteShop(' + s.id + ')">Delete</button></div>' +
      '<details' + (_shelfOpen[s.id] || s.items.length < 6 ? ' open' : '') + ' ontoggle="_shelfOpen[' + s.id + ']=this.open"><summary>' + (s.items.length ? s.items.length + ' thing' + (s.items.length > 1 ? 's' : '') + ' on the shelf' : 'Nothing on the shelf') + '</summary>' + s.items.map(function(it) { return '<div class="item-row"><span class="grow">' + esc(it.name) + (it.qty > 1 ? '<span class="dim">, ' + it.qty + ' left</span>' : '') + '</span><span class="val">' + it.price + ' gold' + (it.per > 1 ? ' for ' + it.per : '') + '</span><button class="x" aria-label="Take ' + esc(it.name) + ' off the shelf" onclick="removeShopItem(' + s.id + ',' + it.id + ')">✕</button></div>'; }).join('') +
      '</details><div class="fold-row mt-2"><input style="flex:3 1 160px;" id="shop-item-name-' + s.id + '" list="all-items-datalist" autocomplete="off" aria-label="Item to sell" placeholder="Put something on the shelf" onkeydown="if(event.key===\'Enter\')addShopItem(' + s.id + ')">' +
        '<input style="flex:0 1 96px;" id="shop-item-price-' + s.id + '" type="number" aria-label="Price in gold" placeholder="Price"><input style="flex:0 1 112px;" id="shop-item-qty-' + s.id + '" type="number" aria-label="How many" placeholder="How many"><button class="btn btn-ghost" onclick="addShopItem(' + s.id + ')">Add</button></div>' +
      '<label class="st-check note" style="margin-top:10px;"><input type="checkbox"' + (s.quick ? ' checked' : '') + ' onchange="setShopQuick(' + s.id + ',this.checked)">Trade at the asking price without checking with me. If they hand in more than 100 gold worth, you still decide.</label>' +
      '<label class="note" style="display:flex;gap:8px;align-items:center;margin-top:8px;">Pays <input type="number" min="0" max="100" value="' + Math.round((s.buyback || 0) * 100) + '" onchange="setShopBuyback(' + s.id + ',this.value)" style="width:72px;"> % of what an item is worth. Leave a price empty and the book price is used.</label></div>';
  }).join('') || '<div class="note">Open a shop and players can browse it, buy, and trade things in from their phones. You decide on anything below the asking price.</div>';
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
  if (!name) { fillIn(document.getElementById('offer-item-name'), 'What do you offer? Type it'); return; }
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
  wrap.innerHTML = cart.map(function(it, i) { return '<div class="item-row"><span class="grow">' + esc(it.name) + '</span><span class="val">' + it.price + ' gold</span><button class="x" aria-label="Remove ' + esc(it.name) + '" onclick="window.__offerCart.splice(' + i + ',1);renderOfferCart()">✕</button></div>'; }).join('') +
    (cart.length > 1 ? '<div class="item-row"><b class="grow">Together</b><b class="val">' + total + ' gold</b></div>' : '');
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

// ─── Some of a pile ──────────────────────────────────────────
// What a phone picked: [{ id, qty }] (or a bare id for the whole pile), checked against the bag
function pickedFrom(pc, list) {
  var seen = {};
  return (list || []).map(function(x) {
    var id = x && typeof x === 'object' ? x.id : x, it = (pc.inventory || []).find(function(i) { return i.id === id; }); if (!it || seen[id]) return null;
    seen[id] = true; var have = Math.max(1, parseInt(it.qty) || 1), n = parseInt(x && x.qty) || have;
    return { id: it.id, name: it.name, qty: Math.max(1, Math.min(have, n)) };
  }).filter(Boolean);
}
function hasAll(pc, picks) { return (picks || []).every(function(x) { var it = (pc.inventory || []).find(function(i) { return i.id === x.id; }); return it && (parseInt(it.qty) || 1) >= (x.qty || 1); }); }
function takeOut(pc, picks) {
  return (picks || []).map(function(x) {
    var it = pc.inventory.find(function(i) { return i.id === x.id; }), have = parseInt(it.qty) || 1, n = x.qty || have;
    if (n < have) it.qty = have - n; else pc.inventory = pc.inventory.filter(function(i) { return i !== it; });
    return Object.assign({}, it, { qty: n, equipped: false });
  });
}

// ─── The transfer ────────────────────────────────────────────
function executeTrade(t) {
  var pc = party.find(function(p) { return p.id === t.pcId; });
  if (!pc) return { ok: false, reason: 'player gone' };
  var cost = t.payGold || 0;
  if ((pc.gold || 0) < cost) return { ok: false, reason: pc.name + ' can\'t afford it (' + (pc.gold || 0) + '/' + cost + ' gold)' };
  if (!hasAll(pc, t.payItems)) return { ok: false, reason: 'a trade-in item is missing' };
  // Still on the shelf? (two players can ask for the last one)
  var shelf = t.shopId ? shops.find(function(s) { return s.id === t.shopId; }) : null;
  if (shelf && (t.get || []).some(function(g) { var si = shelf.items.find(function(x) { return x.id === g.id; }); return !si || (si.qty || 1) < (g.qty || 1); })) return { ok: false, reason: 'the shop has sold out of that' };
  // Take payment
  pc.gold = (pc.gold || 0) - cost;
  var shop = t.shopId ? shops.find(function(s) { return s.id === t.shopId; }) : null;
  var handed = takeOut(pc, t.payItems);
  if (shop) handed.forEach(function(it) { // onto the shelf, with others of its kind
    var per = it.slot === 'ammo' ? 20 : 1, n = Math.max(1, Math.floor((parseInt(it.qty) || 1) / per)), same = !it.charges && shop.items.find(function(x) { return x.name === it.name && !x.charges && (x.per || 1) === per; });
    if (same) same.qty = (same.qty || 1) + n; else shop.items.push(Object.assign({}, it, { id: uniqueId(), equipped: false, per: per, qty: n, price: itemValue(it) }));
  });
  // Deliver goods
  (t.get || []).forEach(function(g) {
    var qty = g.qty || 1; bagIt(pc, g, qty * (g.per || 1));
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
  if (!hasAll(a, t.aItems) || !hasAll(b, t.bItems)) return { ok: false, reason: 'a traded item is missing' };
  a.gold = (a.gold || 0) - (t.aGold || 0) + (t.bGold || 0);
  b.gold = (b.gold || 0) - (t.bGold || 0) + (t.aGold || 0);
  var fromA = takeOut(a, t.aItems), fromB = takeOut(b, t.bItems);
  fromA.forEach(function(it) { bagIt(b, it); });
  fromB.forEach(function(it) { bagIt(a, it); });
  if (typeof recomputePcCombat === 'function') { recomputePcCombat(a); recomputePcCombat(b); }
  if (typeof savePartyStorage === 'function') savePartyStorage();
  if (typeof renderParty === 'function') renderParty();
  return { ok: true };
}

function processTradeProposeP2P(req) {
  var a = party.find(function(p) { return p.id === req.fromPcId; });
  var b = party.find(function(p) { return p.id === req.toPcId; });
  if (!a || !b || a.id === b.id) return;
  var aItems = pickedFrom(a, req.giveItems), bItems = pickedFrom(b, req.wantItems);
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
  var payItems = pickedFrom(pc, req.payItems);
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
    var got = (t.get || []).map(function(g) { return g.name; }), gave = (t.payItems || []).map(function(x) { return x.name + (x.qty > 1 ? ' (' + x.qty + ')' : ''); }), paid = t.payGold || 0;
    var line = t.pcName + (got.length ? ' bought ' + sayNames(got) + (gave.length ? ' for ' + sayNames(gave.concat(paid > 0 ? [paid + ' gold'] : [])) + (paid < 0 ? ' and got ' + -paid + ' gold back' : '') : ' for ' + paid + ' gold') : ' sold ' + sayNames(gave) + ' for ' + -paid + ' gold');
    showToast(line, 'success'); logCombat(line, 'info');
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
  var list = function(items, gold) { var out = (items || []).map(function(x) { return esc(x.name) + (x.qty > 1 ? ' (' + x.qty + ')' : ''); }).concat(gold ? [gold + ' gold'] : []); return out.join(', ') || 'nothing'; };
  wrap.innerHTML = waiting.slice().reverse().map(function(t) {
    var body = t.kind === 'p2p' ? '<b>' + esc(t.aName) + '</b> gives ' + list(t.aItems, t.aGold) + '. <b>' + esc(t.bName) + '</b> gives ' + list(t.bItems, t.bGold) + '.'
      : '<b>' + esc(t.pcName) + '</b> ' + (t.payGold < 0 ? 'offers ' + list(t.payItems) + ' for ' + list(t.get, -t.payGold) : (t.origin === 'dm' ? 'can have ' : 'wants ') + list(t.get) + ' for ' + list(t.payItems, t.payGold)) + (t.shopName && t.origin !== 'dm' ? ', from ' + esc(t.shopName) : '') + '.';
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
  var payItems = pickedFrom(pc, req.payItems);
  if (!get.length && !payItems.length) return;
  // What the shop gives for the things handed in. More than the goods cost? Then the shop pays the rest
  var asked = get.reduce(function(n, g) { return n + (g.price || 0) * g.qty; }, 0), credit = payItems.reduce(function(n, x) { return n + Math.round(pileValue(Object.assign({}, pc.inventory.find(function(i) { return i.id === x.id; }), { qty: x.qty })) * (shop.buyback || 0)); }, 0);
  var t = { id: uniqueId(), origin: 'player', status: 'pending', pcId: pc.id, pcName: pc.name,
    shopId: shop.id, shopName: shop.name, get: get, payGold: Math.max(Math.min(0, asked - credit), parseInt(req.payGold) || 0), payItems: payItems, ts: Date.now() };
  trades.push(t);
  // The asking price at an open shop: no need to bother the DM
  if (shop.quick && credit <= 100 && t.payGold >= asked - credit) { // handing in something precious is the DM's call
    acceptTrade(t.id); if (t.status === 'accepted') return; }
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
