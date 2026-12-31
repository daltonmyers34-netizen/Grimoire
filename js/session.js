// ============================================================
// FULL SESSION PERSISTENCE
// ============================================================
var SESSION_KEY  = 'dm_grimoire_session';
var SESSIONS_KEY = 'dm_grimoire_sessions';

function collectState() {
  return {
    version: 3,
    savedAt: new Date().toISOString(),
    combatants: combatants,
    npcs: npcs,
    locations: (typeof locations !== 'undefined' && locations) ? locations : [],
    party: party,
    presets: battlePresets,
    worldTotalHours: worldTotalHours,
    worldSeason: worldSeason,
    weatherNow: weatherNow, noAttune: noAttune,
    totalXP: totalXP,
    xpLog: xpLog,
    pendingXP: (typeof pendingXP !== 'undefined') ? pendingXP : [],
    currentRound: round,
    currentTurn: currentTurn,
    combatActive: combatActive,
    savedEncounters: savedEncounters || [],
    mapState: (typeof mapState !== 'undefined' && mapState) ? mapState : null,
    savedMaps: (typeof savedMaps !== 'undefined' && savedMaps) ? savedMaps : [],
    worldMap: (typeof worldMap !== 'undefined' && worldMap) ? worldMap : null,
    battlefieldLoot: (typeof battlefieldLoot !== 'undefined') ? battlefieldLoot : [],
    combatLog: combatLog.slice(0, 60),
    shops: (typeof shops !== 'undefined') ? shops : [],
    trades: (typeof trades !== 'undefined') ? trades : [],
    quests: (typeof quests !== 'undefined' && quests) ? quests : [],
    partyNotes: (typeof partyNotes !== 'undefined') ? partyNotes : '',
    partyInventory: partyInventory || [],
    stage: (typeof stage !== 'undefined') ? stage : null,
    story: (typeof story !== 'undefined') ? story : null,
    handouts: handouts,
    tonight: tonight,
    pvMessages: window.pvMessages || {},
    pvPartyMessage: window.pvPartyMessage || '',
    notes: {
      session: document.getElementById('session-notes') ? document.getElementById('session-notes').value : '',
      plot:    document.getElementById('plot-notes') ? document.getElementById('plot-notes').value : '',
    }
  };
}

function applyState(s) {
  // The table first, all of it: drawing the map before the stage is known would throw the place away
  if (s.combatants)  combatants = s.combatants;
  if (s.mapState) mapState = s.mapState;
  stage = migrateStage(s.stage);
  if (s.npcs)        { npcs = s.npcs; renderNPCs(); }
  if (s.locations) { locations = s.locations; if(typeof renderLocations==='function') renderLocations(); }
  noAttune = !!s.noAttune; refreshStrictBtn();
  if (s.party)       { party = s.party; if (typeof migratePartyWeapons === 'function') try { migratePartyWeapons(); party.forEach(fixWarlockSlots); } catch(e){}; try { localStorage.setItem('dm_party', JSON.stringify(party)); } catch(e){}; renderParty(); }
  if (s.presets)     { battlePresets = s.presets; localStorage.setItem('dm_presets', JSON.stringify(s.presets)); renderPresets(); }
  if (s.worldTotalHours !== undefined) { worldTotalHours = s.worldTotalHours; worldSeason = s.worldSeason||0; var ws = document.getElementById('world-season'); if (ws) ws.value = worldSeason; updateWorldDisplay(); }
  weatherNow = s.weatherNow || null; renderWeather();
  if (s.totalXP !== undefined) { totalXP = s.totalXP; xpLog = s.xpLog||[]; }
  if (typeof pendingXP !== 'undefined') pendingXP = s.pendingXP || [];
  renderXP();
  if (s.currentRound !== undefined) {
    round = s.currentRound;
  }
  if (s.currentTurn !== undefined) { currentTurn = s.currentTurn; }
  if (s.combatActive !== undefined) { combatActive = s.combatActive; }
  if (s.combatants) renderCombatants(); // whose turn it is only makes sense once the three lines above ran
  if (s.savedEncounters) { savedEncounters = s.savedEncounters; if(typeof renderSavedEncounters==='function') renderSavedEncounters(); }
  if (s.mapState) renderMap();
  if (s.savedMaps && typeof savedMaps !== 'undefined') { savedMaps = s.savedMaps; if(typeof renderSavedMaps==='function') renderSavedMaps(); }
  if (s.worldMap && typeof worldMap !== 'undefined') { worldMap = s.worldMap; if (typeof renderWorldMapTab === 'function' && document.body.dataset.tab === 'worldmap') renderWorldMapTab(); }
  if (s.battlefieldLoot && typeof battlefieldLoot !== 'undefined') { battlefieldLoot = s.battlefieldLoot; }
  if (Array.isArray(s.combatLog)) { combatLog = s.combatLog; renderCombatLog(); }
  if (typeof shops !== 'undefined') { shops = s.shops || []; if (typeof renderShopsPanel === 'function') renderShopsPanel(); }
  if (typeof trades !== 'undefined') { trades = s.trades || []; if (typeof renderTradeInbox === 'function') renderTradeInbox(); }
  if (s.quests && typeof quests !== 'undefined') { quests = s.quests; if (typeof renderQuests === 'function') renderQuests(); }
  if (s.partyNotes !== undefined && typeof partyNotes !== 'undefined') { partyNotes = s.partyNotes; var gn = document.getElementById('party-notes'); if (gn && document.activeElement !== gn) gn.value = s.partyNotes; }
  handouts = s.handouts || []; renderHandouts();
  tonight = s.tonight && Array.isArray(s.tonight.list) ? s.tonight : { at: 0, list: [] };
  if (s.pvMessages) { window.pvMessages = s.pvMessages; }
  if (s.pvPartyMessage !== undefined) { window.pvPartyMessage = s.pvPartyMessage; }
  renderMap(); renderDirector();
  if (typeof story !== 'undefined') { story = Object.assign(defaultStory(), s.story); renderStory(); }
  if (s.partyInventory) { partyInventory = s.partyInventory; try { localStorage.setItem('dm-party-inventory', JSON.stringify(s.partyInventory)); } catch(e){}; if (typeof renderPartyInventory==='function') try { renderPartyInventory(); } catch(e){} }
  if (s.notes) {
    var sn = document.getElementById('session-notes'); if(sn) sn.value = s.notes.session||'';
    var pn = document.getElementById('plot-notes');   if(pn) pn.value = s.notes.plot||'';
  }
  renderTonight(); renderSceneBar(); // after the map and the creatures: a scene is described by who is there
  if (typeof storyBaseline === 'function') storyBaseline(); // what came with the save is not news
}


function getSessions() {
  try { return JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]'); }
  catch(e) { return []; }
}

function saveNamedSession(name) {
  try {
    var sessions = getSessions();
    var state = collectState();
    state.name = name;
    var idx = sessions.findIndex(function(s) { return s.name === name; });
    if (idx >= 0) sessions[idx] = state;
    else sessions.unshift(state);
    if (sessions.length > 20) sessions.splice(20);
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    localStorage.setItem(SESSION_KEY, JSON.stringify(state));
    renderSessionsList();
  } catch(e) { showToast('Save failed: ' + e.message, 'danger'); }
}

function loadNamedSession(name) {
  var sessions = getSessions();
  var s = sessions.find(function(s) { return s.name === name; });
  if (!s) { showToast('Session not found', 'danger'); return; }
  applyState(s);
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  if (window.cloudSaveNow) window.cloudSaveNow();
  showToast('Loaded "' + name + '"', 'success');
  closeSessionsModal();
}

function deleteNamedSession(name) {
  var sessions = getSessions().filter(function(s) { return s.name !== name; });
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  openSessionsModal();
}

function exportSession() {
  try {
    var state = collectState();
    state.name = state.name || 'grimoire-export';
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var url  = URL.createObjectURL(blob);
    var a    = document.createElement('a');
    a.href = url;
    a.download = (state.name||'session') + '-' + new Date().toISOString().slice(0,10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Saved to your downloads', 'success');
  } catch(e) { showToast('Export failed: ' + e.message, 'danger'); }
}

function importSession(file) {
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var s = JSON.parse(e.target.result);
      if (!s.version) throw new Error('Not a valid session file');
      applyState(s);
      if (s.name) {
        var sessions = getSessions();
        var idx = sessions.findIndex(function(x) { return x.name === s.name; });
        if (idx >= 0) sessions[idx] = s; else sessions.unshift(s);
        localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
      }
      localStorage.setItem(SESSION_KEY, JSON.stringify(s));
      if (window.cloudSaveNow) window.cloudSaveNow();
      showToast('Opened ' + (s.name || 'the file'), 'success');
      closeSessionsModal();
    } catch(err) { showToast('Import failed: ' + err.message, 'danger'); }
  };
  reader.readAsText(file);
}

function openSessionsModal() {
  var modal = document.getElementById('sessions-modal');
  if (!modal) return;
  modal.classList.add('show');
  renderSessionsList();
  renderCloudBackups();
}

function closeSessionsModal() {
  var modal = document.getElementById('sessions-modal');
  if (modal) modal.classList.remove('show');
}

function saveCopy() {
  var el = document.getElementById('session-name-input'), v = el.value.trim();
  if (v) { saveNamedSession(v); el.value = ''; } else el.focus();
}
function renderSessionsList() {
  var list = document.getElementById('sessions-list'); if (!list) return;
  list.innerHTML = getSessions().map(function(s, i) {
    var d = new Date(s.savedAt), n = (s.party || []).length;
    return '<div class="item-row"><div class="grow">' + esc(s.name || 'No name') + '<small>' + d.toLocaleDateString() + ' at ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ', ' + n + (n === 1 ? ' hero' : ' heroes') + '</small></div>' +
      '<button class="btn btn-ghost btn-sm" onclick="loadCopy(' + i + ')">Open</button><button class="btn btn-ghost btn-sm" onclick="deleteCopy(' + i + ')">Delete</button></div>';
  }).join('');
}
function loadCopy(i) { var s = getSessions()[i]; if (s && isSure('Open "' + s.name + '"? It replaces what\'s on screen now.', 'Open it', function() { loadCopy(i); })) loadNamedSession(s.name); }
function deleteCopy(i) { var s = getSessions()[i]; if (s && isSure('Delete the copy "' + s.name + '"?', 'Delete', function() { deleteCopy(i); })) deleteNamedSession(s.name); }


// ============================================================
// NEW CAMPAIGN — wipe the slate, keep library assets
// ============================================================
function newCampaign() {
  if (!isSure('Start a new campaign?\n\nIt clears the party, the fight, people, places, quests, loot, XP, notes and the map.\n\nSaved copies, saved fights and saved maps stay. To come back to this campaign later, cancel and keep a copy first (Menu, Saves).', 'Start a new one', function() { newCampaign(); })) return;

  window.__campaignReset = true; // tells the save guard this emptiness is deliberate

  // Combat
  combatants = []; currentTurn = -1; round = 0; combatActive = false;
  if (typeof stopTurnTimer === 'function') try { stopTurnTimer(); } catch(e) {}

  // Party + inventory
  party = []; localStorage.setItem('dm_party', '[]');
  partyInventory = []; localStorage.setItem('dm-party-inventory', '[]');

  npcs = []; locations = [];

  // XP, world clock, encounters, messages, map
  totalXP = 0; xpLog = [];
  if (typeof pendingXP !== 'undefined') pendingXP = [];
  if (typeof shops !== 'undefined') shops = [];
  if (typeof trades !== 'undefined') trades = [];
  worldTotalHours = 6; worldSeason = 0;
  savedEncounters = [];
  quests = [];
  handouts = []; handPics = {}; renderHandouts();
  tonight = { at: 0, list: [] };
  battlefieldLoot = []; combatLog = []; partyNotes = ''; weatherNow = null; noAttune = false; refreshStrictBtn();
  worldMap = { image: null, name: '' };
  if (typeof stage !== 'undefined') stage = defaultStage();
  if (typeof story !== 'undefined') { story = defaultStory(); telling = null; voyage = _onward = null; storyBaseline(); renderStory(); }
  window.saveQueue = [];
  ['pendingSave','pendingCheck','pendingDamage','pendingReaction','pendingSmite','lastActionResult','lastRejection'].forEach(function(k) { window[k] = null; });
  var gn = document.getElementById('party-notes'); if (gn) gn.value = '';
  window.pvMessages = {}; window.pvPartyMessage = '';
  if (typeof mapState !== 'undefined' && typeof defaultMapState === 'function') mapState = defaultMapState();

  // Notes
  var sn = document.getElementById('session-notes'); if (sn) sn.value = '';
  var pn = document.getElementById('plot-notes'); if (pn) pn.value = '';
  localStorage.removeItem('dm-session-notes');
  localStorage.removeItem('dm-plot-notes');

  // Re-render everything
  renderTonight(); renderSceneBar();
  ['renderCombatants','renderParty','renderNPCs','renderLocations','renderXP','updateWorldDisplay','renderWeather','renderSavedEncounters','renderPartyInventory','renderMap','renderSavedMaps','renderQuests','renderCombatLog','renderDirector'].forEach(function(fn) {
    try { if (typeof window[fn] === 'function') window[fn](); } catch(e) {}
  });

  // Persist the fresh slate locally and to the cloud IMMEDIATELY —
  // the debounced save can be lost if the page is refreshed right away
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(collectState())); } catch(e) {}
  if (window.cloudSaveNow) window.cloudSaveNow();
  else if (window.cloudSave) window.cloudSave();
  closeSessionsModal();
  showToast('New campaign started', 'success');
}

// Auto-save every 60 seconds (silent — no toast)
setInterval(function() {
  try {
    if (window.cloudSave) window.cloudSave();
    else localStorage.setItem(SESSION_KEY, JSON.stringify(collectState()));
  } catch(e) {}
}, 60000);

// ── Cloud backups (Sessions menu) ────────────────────────────
async function renderCloudBackups() {
  var box = document.getElementById('cloud-backups');
  if (!box || !window.listCloudBackups) return;
  box.innerHTML = '<div class="backup-empty">Checking the cloud…</div>';
  var list = [];
  try { list = await window.listCloudBackups(); } catch(e) { box.innerHTML = '<div class="backup-empty">Could not reach the cloud. Try again in a moment.</div>'; return; }
  if (!list.length) { box.innerHTML = '<div class="backup-empty">No cloud backups yet. One is made each day you open the app.</div>'; return; }
  window.__cloudBackups = list;
  box.innerHTML = list.map(function(b, i) {
    var st = b.state || {};
    return '<div class="backup-row"><div><strong>' + esc(b.label || 'Backup') + '</strong><span>' +
      esc(new Date(b.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) + '. ' +
      (st.party || []).length + ' heroes, ' + (st.quests || []).length + ' quests</span></div>' +
      '<button class="btn btn-ghost btn-sm" onclick="restoreCloudBackup(' + i + ')">Restore</button></div>';
  }).join('');
}
function restoreCloudBackup(i) {
  var b = (window.__cloudBackups || [])[i];
  if (!b || !b.state) return;
  if (!isSure('Replace the current campaign with this backup?\n\nThe current one is saved first as "Before restore" in your sessions.', 'Replace it', function() { restoreCloudBackup(i); })) return;
  saveNamedSession('Before restore ' + new Date().toLocaleString());
  applyState(b.state);
  if (window.cloudSaveNow) window.cloudSaveNow();
  showToast('Backup restored', 'success');
}
