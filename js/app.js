// ============================================================
// CORE STATE
// ============================================================
let combatants = [];
let currentTurn = -1;
let round = 0;
let combatActive = false;
let hpTargetId = null;
let condTargetId = null;
let partySidebarOpen = false;
let hoverCardTimeout = null;
let npcs = [];
let shops = [];   // merchant inventories (trading)
let trades = [];  // trade offers in flight (DM inbox + player-facing)
let locations = [];
let party = JSON.parse(localStorage.getItem('dm_party') || '[]');
// Strict Rules mode: when on, the DM runs monsters like a player — only the
// current-turn creature acts, map moves are limited to its speed, and attacks
// enforce range. Off by default (god-mode DM tools stay unchanged).
let strictCombat = localStorage.getItem('dm_strict_combat') === '1';
// Shared group notepad — players and the DM all read/write it (last write wins).
let partyNotes = '';

// Canonical lists for autocomplete datalists (single source of truth).
const RACES = ['Human','Elf','Half-Elf','Dwarf','Halfling','Gnome','Half-Orc','Tiefling','Dragonborn','Aasimar','Goliath','Tabaxi','Firbolg','Kenku','Lizardfolk','Tortle','Genasi','Orc','Goblin','Kobold','Hobgoblin','Bugbear','Warforged','Changeling','Kalashtar','Yuan-ti','Triton','Satyr','Fairy','Owlin','Centaur','Minotaur','Loxodon','Vedalken','Gith','Bullywug','Merfolk','Undead','Construct','Fiend','Celestial','Fey','Beast'];
const NPC_ROLES = ['Innkeeper','Merchant','Blacksmith','Guard Captain','Noble','Priest','Assassin','Thief','Information Broker','Bartender','Sage','Wizard','Alchemist','Bounty Hunter','Mercenary','Cultist','Bandit Leader','Spy','Healer','Farmer','Sailor','Fence','Crime Boss','Knight','Ranger','Druid','Bard','Cult Leader','Warlord','Diplomat','Scholar','Hermit','Witch','Necromancer','Pirate','Smuggler','Guild Master'];

// Fill the shared <datalist>s from the databases + saved NPCs. Cheap; call on load
// and whenever the relevant data changes (new NPC, etc.).
function populateGlobalDatalists() {
  var fill = function(id, values) {
    var dl = document.getElementById(id);
    if (!dl) return;
    dl.innerHTML = values.filter(Boolean).map(function(v) {
      return '<option value="' + String(v).replace(/"/g, '&quot;') + '">';
    }).join('');
  };
  var items = (typeof itemNameOptions === 'function') ? itemNameOptions() : [];
  fill('all-items-datalist', items);
  fill('all-monsters-datalist', (typeof MONSTER_DB !== 'undefined' ? MONSTER_DB : []).map(function(m) { return m.name; }));
  fill('npc-names-datalist', (typeof npcs !== 'undefined' ? npcs : []).map(function(n) { return n.name; }));
  fill('races-datalist', RACES);
  // roles = canonical list + any custom roles already used on saved NPCs
  var roles = NPC_ROLES.slice();
  (typeof npcs !== 'undefined' ? npcs : []).forEach(function(n) { if (n.role && roles.indexOf(n.role) < 0) roles.push(n.role); });
  fill('roles-datalist', roles);
}

// Auto-fill the XP amount when a known monster is named in the XP tracker.
// Monster CRs are strings ("1/4"); the XP table is keyed by number (0.25).
function xpAutofillFromCreature(name) {
  if (!name) return;
  var m = (typeof MONSTER_DB !== 'undefined' ? MONSTER_DB : []).find(function(x) { return x.name.toLowerCase() === String(name).toLowerCase(); });
  var amtEl = document.getElementById('xp-amount');
  if (!m || !m.cr || !amtEl || typeof XP_BY_CR === 'undefined') return;
  var cr = String(m.cr).trim();
  var crNum = cr.indexOf('/') >= 0 ? (parseFloat(cr.split('/')[0]) / parseFloat(cr.split('/')[1])) : parseFloat(cr);
  var xp = XP_BY_CR[crNum];
  if (xp != null) amtEl.value = xp;
}
let battlePresets = JSON.parse(localStorage.getItem('dm_presets') || '[]');
let combatLog = [];
let diceHistory = [];
let diceAdvMode = 'normal';
let lootSessionLog = [];
let pendingLootEntries = [];
let partyInventory = JSON.parse(localStorage.getItem('dm-party-inventory') || '[]');
let timerInterval = null, timerSeconds = 0, timerRunning = false;
let xpLog = [], totalXP = 0;
let pendingXP = []; // XP from slain enemies, banked on death, awarded to the party in one click
let lastGeneratedNPC = null;
let lastEncounterData = null;
let savedEncounters = [];
let savedMaps = [];
let quests = [];
let homebrewSpells = JSON.parse(localStorage.getItem('dm_homebrew_spells') || '[]');
let worldMap = { image: null, name: '' };
let diceOverlayExpanded = true;
let worldTotalHours = 6;
let worldSeason = 0;
let lastGeneratedLocation = null;
let turnTimerActive = false;
let turnTimerSecs = 0;
let turnTimerInt = null;
let aoeSelected = new Set();
let widgetDieSides = 20;
let acSelectedIdx = -1;

// ============================================================
// UTILITY: Unique ID generator (fixes Date.now() collision bug)
// ============================================================
let _idCounter = 0;
function uniqueId() {
  return Date.now() * 1000 + (++_idCounter % 1000);
}

// ============================================================
// UTILITY: XSS sanitizer (was only used in Player View before)
// ============================================================
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ============================================================
// TABS - BUG FIX: Accept explicit tabName, use it to set active tab
// Original bug: used implicit `event` global which fails in Firefox
// ============================================================
function switchTab(name) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
  const section = document.getElementById('tab-' + name);
  if (section) section.classList.add('active');
  // Find and activate the matching nav tab (match the quoted name so 'world' doesn't hit 'worldmap')
  const tab = document.querySelector(".nav-tab[onclick*=\"switchTab('" + name + "')\"]");
  if (tab) tab.classList.add('active');
  if (name === 'map' && typeof initMapTab === 'function') initMapTab();
  if (name === 'worldmap' && typeof renderWorldMapTab === 'function') renderWorldMapTab();
  if (name === 'sounds' && typeof renderAmbientToggle === 'function') renderAmbientToggle();
  if (name === 'loot') { if (typeof renderShopsPanel === 'function') renderShopsPanel(); if (typeof renderTradeInbox === 'function') renderTradeInbox(); }
}

// ============================================================
// MODAL - BUG FIX: Accept modal ID parameter
// Original bug: openModal/closeModal ignored parameter, always targeted hp-modal
// This broke AoE damage feature entirely
// ============================================================
function openModal(modalId) {
  const el = document.getElementById(modalId);
  if (el) el.classList.add('show');
}

function closeModal(modalId) {
  if (modalId) {
    const el = document.getElementById(modalId);
    if (el) el.classList.remove('show');
  } else {
    // Fallback: close hp-modal for backward compatibility
    const el = document.getElementById('hp-modal');
    if (el) el.classList.remove('show');
  }
  // Clear target IDs when closing modals
  if (!modalId || modalId === 'hp-modal') hpTargetId = null;
}

// ============================================================
// TOAST NOTIFICATIONS
// ============================================================
function showToast(msg, type) {
  if (!type) type = 'info';
  const existing = document.getElementById('dm-toast');
  if (existing) existing.remove();
  const toast = document.createElement('div');
  toast.id = 'dm-toast';
  const bg = type === 'success' ? 'rgba(46,204,113,0.18)' : type === 'danger' ? 'rgba(224,80,80,0.18)' : 'rgba(212,175,55,0.15)';
  const border = type === 'success' ? '#2ecc71' : type === 'danger' ? '#e05050' : 'var(--gold)';
  toast.style.cssText = 'position:fixed;top:80px;left:50%;transform:translateX(-50%);z-index:9999;' +
    'background:' + bg + ';border:1px solid ' + border + ';border-radius:8px;padding:10px 18px;' +
    'font-family:Cinzel,serif;font-size:13px;color:#f0e6cc;text-align:center;' +
    'backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);' +
    'box-shadow:0 4px 20px rgba(0,0,0,0.6);width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;' +
    'animation:traySlideIn 0.25s ease-out;';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(function() { if (toast.parentNode) toast.style.opacity = '0'; }, 2700);
  setTimeout(function() { if (toast.parentNode) toast.remove(); }, 3000);
}

// ============================================================
// SYNC INDICATOR
// ============================================================
function showSyncIndicator() {
  const el = document.getElementById('sync-indicator');
  if (el) {
    el.style.display = 'inline-block';
    setTimeout(function() { el.style.display = 'none'; }, 2000);
  }
}

// ============================================================
// API KEY MANAGEMENT - BUG FIX: Allow clearing the key
// ============================================================
window.ANTHROPIC_KEY = localStorage.getItem('dm_api_key') || '';

function promptAPIKey() {
  const existing = document.getElementById('api-key-panel');
  if (existing) { existing.style.display = 'block'; apiKeyStatus('', ''); return; }
  const panel = document.createElement('div');
  panel.id = 'api-key-panel';
  panel.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
    'z-index:9999;background:linear-gradient(135deg,#1a0f06,#2a1a0a);border:1px solid var(--gold);' +
    'border-radius:12px;padding:24px;width:min(360px,90vw);box-shadow:0 8px 40px rgba(0,0,0,0.9);';
  panel.innerHTML =
    '<div style="font-family:Cinzel,serif;font-size:15px;color:var(--gold);margin-bottom:8px;">🔑 AI API Key</div>' +
    '<div style="font-size:12px;color:var(--text-dim);margin-bottom:12px;line-height:1.5;">' +
    'For the AI helpers: NPCs, encounters, locations, building names and character sheet import.<br>' +
    'Paste an <strong style="color:#ffe066;">Anthropic</strong> key (<code style="color:#90c8ff;">sk-ant-</code>) from ' +
    '<a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener" style="color:#90c8ff;">the Claude Console</a>, ' +
    'or an <strong style="color:#ffe066;">OpenRouter</strong> key (<code style="color:#90c8ff;">sk-or-</code>) from ' +
    '<a href="https://openrouter.ai/keys" target="_blank" rel="noopener" style="color:#90c8ff;">openrouter.ai/keys</a>.<br>' +
    'It stays in this browser only. It is never saved with your campaign or sent to players.</div>' +
    '<input id="api-key-input" type="password" autocomplete="off" placeholder="sk-ant-... or sk-or-..." ' +
    'style="width:100%;padding:10px;background:rgba(0,0,0,0.4);border:1px solid rgba(212,175,55,0.3);' +
    'border-radius:6px;color:#f0e6cc;font-size:13px;margin-bottom:12px;" ' +
    'value="' + esc(window.ANTHROPIC_KEY) + '">' +
    '<div id="api-key-status" role="status" style="font-size:13px;line-height:1.5;margin-bottom:12px;display:none;"></div>' +
    '<div style="display:flex;gap:8px;">' +
    '<button onclick="saveAPIKey()" style="flex:1;padding:10px;background:var(--gold);color:#1a0f06;' +
    'border:none;border-radius:6px;font-family:Cinzel,serif;font-size:12px;cursor:pointer;font-weight:bold;">Save Key</button>' +
    '<button onclick="document.getElementById(\'api-key-panel\').style.display=\'none\'" ' +
    'style="padding:10px 14px;background:transparent;border:1px solid rgba(255,255,255,0.15);' +
    'border-radius:6px;color:var(--text-dim);cursor:pointer;font-size:12px;">Cancel</button></div>';
  document.body.appendChild(panel);
}

function apiKeyStatus(msg, color) {
  const el = document.getElementById('api-key-status');
  if (!el) return;
  el.textContent = msg;
  el.style.color = color;
  el.style.display = msg ? 'block' : 'none';
}

async function saveAPIKey() {
  const val = document.getElementById('api-key-input').value.replace(/\s+/g, '');
  const bad = '#ff9090';
  if (val.indexOf('sk-ant-admin') === 0) {
    apiKeyStatus('That is an admin key, which cannot run the AI. Make a normal API key in the Claude Console.', bad);
    return;
  }
  if (val && val.indexOf('sk-ant-') !== 0 && val.indexOf('sk-or-') !== 0) {
    apiKeyStatus('That does not look like a key. It should start with sk-ant- or sk-or-', bad);
    return;
  }
  window.ANTHROPIC_KEY = val;
  localStorage.setItem('dm_api_key', val);
  let done = val ? 'API key saved!' : 'API key cleared';
  if (val.indexOf('sk-ant-') === 0) {
    apiKeyStatus('Checking your key with Anthropic...', 'var(--text-dim)');
    try {
      await checkAnthropicKey(val);
      done = 'Your Anthropic key works!';
    } catch(e) {
      apiKeyStatus(e.message, bad);
      return;
    }
  }
  document.getElementById('api-key-panel').style.display = 'none';
  showToast(done, 'success');
}

// ============================================================
// APP INITIALIZATION
// ============================================================
document.addEventListener('DOMContentLoaded', function() {
  // Auto-restore from localStorage before anything else so NPCs/state survive page refreshes
  try {
    var savedSession = localStorage.getItem('dm_grimoire_session');
    if (savedSession) {
      var s = JSON.parse(savedSession);
      if (s && s.version) applyState(s);
    }
  } catch(e) { console.warn('Auto-restore:', e); }
  // One-time weapon migration: fixes base dice + magic +X on weapons saved before
  // magic-weapon support (covers the localStorage-only boot path, not just cloud/session load).
  try { if (typeof migratePartyWeapons === 'function') migratePartyWeapons(); } catch(e) { console.warn('migratePartyWeapons:', e); }
  try { initNPCs(); } catch(e) { console.warn('initNPCs:', e); }
  try { populateGlobalDatalists(); } catch(e) { console.warn('datalists:', e); }
  try { if (typeof refreshStrictBtn === 'function') refreshStrictBtn(); } catch(e) {}
  try { renderParty(); } catch(e) { console.warn('renderParty:', e); }
  try { renderPresets(); } catch(e) { console.warn('renderPresets:', e); }
  try { renderPartyInventory(); } catch(e) { console.warn('renderPartyInventory:', e); }
  try { renderSavedEncounters(); } catch(e) { console.warn('renderSavedEncounters:', e); }
  try { renderQuests(); } catch(e) { console.warn('renderQuests:', e); }
  try { refreshNamePanel(); } catch(e) { console.warn('refreshNamePanel:', e); }
  try { rollOneName(); } catch(e) { console.warn('rollOneName:', e); }
  try { initSidebarDrag(); } catch(e) { console.warn('initSidebarDrag:', e); }
  var mini = document.getElementById('dice-overlay-mini');
  if (mini) mini.classList.add('dice-hidden');

  // Paste a character-sheet screenshot anywhere while the Add Character modal is open
  document.addEventListener('paste', function(e) {
    var modal = document.getElementById('player-modal');
    if (!modal || !modal.classList.contains('show')) return;
    var items = (e.clipboardData || {}).items || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.indexOf('image/') === 0) {
        var file = items[i].getAsFile();
        if (file && typeof importSheetImage === 'function') {
          e.preventDefault();
          importSheetImage(file);
        }
        return;
      }
    }
  });
});
