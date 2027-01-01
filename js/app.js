// ============================================================
// CORE STATE
// ============================================================
let combatants = [];
let currentTurn = -1;
let round = 0;
let combatActive = false;
let hpTargetId = null;
let condTargetId = null;
let npcs = [];
let shops = [];   // merchant inventories (trading)
let trades = [];  // trade offers in flight (DM inbox + player-facing)
let locations = [];
let party = JSON.parse(localStorage.getItem('dm_party') || '[]');
// Strict Rules mode: when on, the DM runs monsters like a player — only the
// current-turn creature acts, map moves are limited to its speed, and attacks
// enforce range. Off by default (god-mode DM tools stay unchanged).
let noXP = false; // this table levels up when the story says so (world.js)
let noAttune = false; // magic items work for anybody (mystery.js)
let slowRule = localStorage.getItem('dm_slow') !== '0'; // water, bushes and webs cost double (walls.js)
let coverRule = localStorage.getItem('dm_cover') !== '0'; // cover counts by itself (walls.js)
let strictCombat = localStorage.getItem('dm_fair') !== '0'; // fair.js: ask before breaking a rule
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
let pendingLootEntries = [];
let partyInventory = JSON.parse(localStorage.getItem('dm-party-inventory') || '[]');
let xpLog = [], totalXP = 0;
let pendingXP = []; // XP from slain enemies, banked on death, awarded to the party in one click
let lastGeneratedNPC = null;
let lastEncounterData = null;
let savedEncounters = [];
let savedMaps = [];
let quests = [];
let homebrewSpells = JSON.parse(localStorage.getItem('dm_homebrew_spells') || '[]');
let worldMap = { image: null, name: '' };
let worldTotalHours = 6;
let weatherNow = null;
let worldSeason = 0;
let lastGeneratedLocation = null;
let turnTimerActive = false;
let turnTimerSecs = 0;
let turnTimerInt = null;
let aoeSelected = new Set();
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
// FINDING YOUR WAY AROUND
// Six areas in the top bar; an area with more than one page gets a second row.
// switchTab('npcs') works from anywhere: it opens the right area by itself.
// ============================================================
const AREAS = {
  play:   { label: 'Play',    tabs: { initiative: 'Fight', map: 'Map', stage: '3D table' } },
  party:  { label: 'Party',   tabs: { party: 'Party' } },
  world:  { label: 'World',   tabs: { npcs: 'People', locations: 'Places', worldmap: 'Map', world: 'Time and weather' } },
  story:  { label: 'Story',   tabs: { tonight: 'Tonight', quests: 'Quests', story: 'Last time', next: 'Next time', handouts: 'Handouts', notes: 'Notes' } },
  loot:   { label: 'Loot',    tabs: { loot: 'Loot and shops', xp: 'Experience' } },
  lookup: { label: 'Look up', tabs: { reference: 'Rules', howto: 'How do I' } }
};
const lastTabIn = {};
function areaOf(tab) { return Object.keys(AREAS).find(function(k) { return AREAS[k].tabs[tab]; }) || 'play'; }
function openArea(area) { switchTab(lastTabIn[area] || Object.keys(AREAS[area].tabs)[0]); }

function switchTab(name) {
  if (name === 'dice') { togglePop('dice-pop', true); return; }
  if (!document.getElementById('tab-' + name)) name = 'initiative';
  const area = areaOf(name), fight = name === 'initiative' || name === 'map';
  lastTabIn[area] = name;
  try { sessionStorage.setItem('dm_tab', name); } catch (e) {}
  document.body.dataset.area = area; document.body.dataset.tab = name;
  document.querySelectorAll('.section').forEach(function(s) {
    s.classList.toggle('active', s.id === 'tab-' + name || (fight && (s.id === 'tab-initiative' || s.id === 'tab-map')));
  });
  document.getElementById('play').classList.toggle('on', fight);
  document.querySelectorAll('.nav-tab').forEach(function(t) {
    const on = t.dataset.area === area; t.classList.toggle('active', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  const tabs = AREAS[area].tabs, keys = Object.keys(tabs);
  document.getElementById('sub-bar').hidden = keys.length < 2;
  document.querySelector('.sub-tabs').innerHTML = keys.length < 2 ? '' : keys.map(function(k) {
    return '<button class="sub-tab' + (k === name || (fight && k === 'initiative' && name === 'map' && (window.innerWidth > 960 || window.innerWidth >= 700 && window.innerHeight >= 900)) ? ' active' : '') + (k === 'map' ? ' only-narrow' : '') + '" onclick="switchTab(\'' + k + '\')">' + tabs[k] + '</button>';
  }).join('');
  closePops();
  if (!fight) window.scrollTo(0, 0);
  if (fight && typeof initMapTab === 'function') initMapTab();
  if (name === 'story') renderStory();
  if (name === 'next') renderNext();
  if (name === 'handouts') renderHandouts();
  if (name === 'tonight') { renderTonight(); scenePeek(); }
  if (name === 'worldmap' && typeof renderWorldMapTab === 'function') renderWorldMapTab();
  if (name === 'loot') { if (typeof renderShopsPanel === 'function') renderShopsPanel(); if (typeof renderTradeInbox === 'function') renderTradeInbox(); }
}
function buildNav() {
  document.querySelector('.nav-tabs').innerHTML = Object.keys(AREAS).map(function(k) {
    return '<button class="nav-tab" data-area="' + k + '" onclick="openArea(\'' + k + '\')">' + AREAS[k].label + '<span class="count" id="nav-count-' + k + '"></span></button>';
  }).join('');
}

// Little menus that hang off a button. One open at a time; a click elsewhere or Escape closes it.
function togglePop(id, open) {
  const el = document.getElementById(id), show = open === undefined ? el.hidden : open;
  closePops();
  if (id === 'menu-pop') document.getElementById('camp-now').textContent = campaign ? 'Now open: ' + campaign.name : 'Start a new one, or open another';
  el.hidden = !show;
  const btn = document.querySelector('[onclick*="' + id + '"]'); if (btn) btn.setAttribute('aria-expanded', show);
}
function closePops() {
  document.querySelectorAll('.pop').forEach(function(p) { p.hidden = true; });
  document.querySelectorAll('[aria-expanded][onclick*="-pop"]').forEach(function(b) { b.setAttribute('aria-expanded', 'false'); });
}
document.addEventListener('click', function(e) {
  if (e.target.closest('[onclick*="togglePop"], #clock-btn, #dice-pop')) return;
  closePops();
});
document.addEventListener('keydown', function(e) {
  if (e.key !== 'Escape') return;
  closePops();
  ['hp-modal', 'cond-modal', 'modal-aoe', 'sessions-modal', 'encounter-modal'].forEach(function(id) { closeModal(id); });
  // Menus and pickers close too. Not the ones with work in them: a roll, a sheet, the creature editor.
  ['sure-modal', 'ask-modal', 'dm-act-modal', 'dm-check-modal', 'lair-action-modal', 'boss-phase-modal', 'dm-offer-modal', 'npc-detail-overlay'].forEach(function(id) { var el = document.getElementById(id); if (!el) return; if (id === 'npc-detail-overlay') el.classList.remove('show'); else el.remove(); });
});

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
let _toastTimer = null;
// Something that has to be filled in first: the cursor goes there, the box turns red, and a line says what's missing
function fillIn(el, say) { if (!el) return; el.focus(); el.classList.add('missing'); el.addEventListener('input', function() { el.classList.remove('missing'); }, { once: true }); showToast(say || 'Give it a name first', 'info'); }
function showToast(msg, type, ms) {
  let t = document.getElementById('dm-toast');
  if (!t) { t = document.createElement('div'); t.id = 'dm-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.className = type || 'info'; t.textContent = msg; t.style.opacity = '1';
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(function() { t.style.opacity = '0'; _toastTimer = setTimeout(function() { t.remove(); }, 350); }, ms || Math.max(3000, String(msg).length * 55));
}

// ============================================================
// API KEY MANAGEMENT - BUG FIX: Allow clearing the key
// ============================================================
window.ANTHROPIC_KEY = localStorage.getItem('dm_api_key') || '';

function promptAPIKey() {
  closeAPIKey();
  const el = document.createElement('div');
  el.id = 'api-key-panel'; el.className = 'modal-overlay show'; el.style.zIndex = '2800';
  el.innerHTML = '<div class="modal" style="width:460px;"><h3>AI key</h3>' +
    '<p>Only needed for the helpers that write NPCs, encounters and places, and read character sheets.</p>' +
    '<p class="note" style="margin:8px 0;">Paste an Anthropic key (sk-ant-) from <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener">the Claude Console</a>, or an OpenRouter key (sk-or-) from <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">openrouter.ai</a>. It stays in this browser: it is never saved with the campaign or sent to players.</p>' +
    '<input id="api-key-input" type="password" autocomplete="off" aria-label="API key" placeholder="sk-ant-... or sk-or-..." value="' + esc(window.ANTHROPIC_KEY) + '">' +
    '<div id="api-key-status" role="status" style="margin-top:10px;display:none;"></div>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="saveAPIKey()">Save key</button><button class="btn btn-ghost" onclick="closeAPIKey()">Cancel</button></div></div>';
  document.body.appendChild(el);
  document.getElementById('api-key-input').focus();
}
function closeAPIKey() { const el = document.getElementById('api-key-panel'); if (el) el.remove(); }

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
  let done = val ? 'Key saved' : 'Key removed';
  if (val.indexOf('sk-ant-') === 0) {
    apiKeyStatus('Checking your key with Anthropic...', 'var(--text-dim)');
    try {
      await checkAnthropicKey(val);
      done = 'Your Anthropic key works';
    } catch(e) {
      apiKeyStatus(e.message, bad);
      return;
    }
  }
  closeAPIKey();
  showToast(done, 'success');
}

// ============================================================
// APP INITIALIZATION
// ============================================================
document.addEventListener('DOMContentLoaded', function() {
  buildNav();
  // Auto-restore from localStorage before anything else so NPCs/state survive page refreshes
  try {
    var savedSession = localStorage.getItem('dm_grimoire_session');
    if (savedSession) {
      var s = JSON.parse(savedSession);
      if (s && s.version) applyState(s);
    }
  } catch(e) { console.warn('Auto-restore:', e); }
  try { resumeAsking(); } catch(e) { console.warn('resumeAsking:', e); }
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
  try { renderCombatants(); renderCombatLog(); } catch(e) { console.warn('renderCombatants:', e); }
  var was = ''; try { was = sessionStorage.getItem('dm_tab') || ''; } catch(e) {}
  switchTab(was || 'initiative');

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

// A copy of the app for an evening without internet (sw.js). The long texts are fetched once, so they're in it too
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw\b/.test(location.search))) window.addEventListener('load', function() {
  var first = !navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(function() {});
  navigator.serviceWorker.ready.then(function() {
    setTimeout(function() {
      var files = ['js/data/spell-text.json', 'js/data/class-text.json']; if (first) files = files.concat(location.pathname, performance.getEntriesByType('resource').map(function(x) { return x.name; }).filter(function(n) { return n.indexOf(location.origin) === 0 || /gstatic\.com\/firebasejs/.test(n); }));
      files.forEach(function(f) { fetch(f).catch(function() {}); });
    }, 8000);
  });
});

// Panels that open under a page's header, one at a time
function toggleFold(id, open) {
  var el = document.getElementById(id), show = open === undefined ? el.hidden : open;
  el.parentNode.querySelectorAll('.fold').forEach(function(f) { f.hidden = true; });
  el.hidden = !show;
  if (show && id === 'npc-names' && !document.getElementById('namegen-result-name').textContent) rollOneName();
}

// Every pop-up made on the fly looks and closes the same way
function popup(id, width, z, html, onOutside) {
  shut(id);
  var ov = document.createElement('div');
  ov.id = id; ov.className = 'modal-overlay show'; ov.style.zIndex = z;
  ov.innerHTML = '<div class="modal" role="dialog" style="width:' + width + 'px;max-width:min(94vw,' + width + 'px);">' + html + '</div>';
  ov.addEventListener('mousedown', function(e) { if (e.target === ov) { if (onOutside) onOutside(); else ov.remove(); } });
  document.body.appendChild(ov);
  return ov;
}
// "Are you sure?" in our own window. `text`: the question, then anything worth knowing.
var _sureGo = null, _sureYes = false;
function askSure(text, yes, go) {
  var m = String(text).match(/^([\s\S]*?\?)\s*([\s\S]*)$/) || [0, text, '']; _sureGo = go;
  popup('sure-modal', 420, 2950, '<h3 style="text-transform:none;">' + esc(m[1]) + '</h3>' + m[2].split(/\n+/).filter(Boolean).map(function(t) { return '<p class="mt-2">' + esc(t) + '</p>'; }).join('') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="var f=_sureGo;_sureGo=null;shut(\'sure-modal\');if(f)f()">' + esc(yes) + '</button><button class="btn btn-ghost" onclick="shut(\'sure-modal\')">Cancel</button></div>');
  document.querySelector('#sure-modal .btn-gold').focus();
}
// For the top of a function: `if (!isSure('Delete it?', 'Delete', function() { me(id); })) return;` asks, and runs it again after a yes
function isSure(text, yes, again) {
  if (_sureYes) { _sureYes = false; return true; }
  askSure(text, yes, function() { _sureYes = true; try { again(); } finally { _sureYes = false; } }); return false;
}
// Ask for one thing in words. o: { value, note, ok, long (a text box), picks (things to tap instead), number }
var _askDone = null;
function askText(title, o, done) {
  _askDone = done;
  popup('ask-modal', 440, 2900, '<h3>' + esc(title) + '</h3><form onsubmit="event.preventDefault();askAnswer(document.getElementById(\'ask-text\').value)">' +
    ((o.picks || []).length ? '<div class="chips" style="margin-bottom:12px;">' + o.picks.map(function(p) { return '<button type="button" class="btn btn-ghost btn-sm" onclick="askAnswer(this.textContent)">' + esc(p) + '</button>'; }).join('') + '</div>' : '') +
    (o.long ? '<textarea id="ask-text" rows="4" aria-label="' + esc(title) + '">' + esc(o.value || '') + '</textarea>' : '<input id="ask-text" autocomplete="off" aria-label="' + esc(title) + '"' + (o.number ? ' type="number" inputmode="numeric" min="0"' : '') + ' value="' + esc(o.value == null ? '' : o.value) + '">') +
    (o.note ? '<p class="note mt-2">' + esc(o.note) + '</p>' : '') +
    '<div class="modal-btns"><button class="btn btn-gold grow">' + esc(o.ok || 'Save') + '</button><button type="button" class="btn btn-ghost" onclick="shut(\'ask-modal\')">Cancel</button></div></form>');
  var i = document.getElementById('ask-text'); i.focus(); if (i.select && !o.long) i.select();
}
function askAnswer(v) { var f = _askDone; _askDone = null; shut('ask-modal'); if (f) f(String(v).trim()); }
function shut(id) { var el = document.getElementById(id); if (el) el.remove(); }
function signed(n) { n = parseInt(n) || 0; return (n < 0 ? '−' : '+') + Math.abs(n); }
