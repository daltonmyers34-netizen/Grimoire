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
    presets: JSON.parse(localStorage.getItem('dm_presets') || '[]'),
    worldTotalHours: worldTotalHours,
    worldSeason: worldSeason,
    totalXP: totalXP,
    xpLog: xpLog,
    pendingXP: (typeof pendingXP !== 'undefined') ? pendingXP : [],
    timerSeconds: timerSeconds,
    currentRound: round,
    currentTurn: currentTurn,
    combatActive: combatActive,
    savedEncounters: savedEncounters || [],
    mapState: (typeof mapState !== 'undefined' && mapState) ? mapState : null,
    savedMaps: (typeof savedMaps !== 'undefined' && savedMaps) ? savedMaps : [],
    worldMap: (typeof worldMap !== 'undefined' && worldMap) ? worldMap : null,
    battlefieldLoot: (typeof battlefieldLoot !== 'undefined') ? battlefieldLoot : [],
    shops: (typeof shops !== 'undefined') ? shops : [],
    trades: (typeof trades !== 'undefined') ? trades : [],
    quests: (typeof quests !== 'undefined' && quests) ? quests : [],
    partyNotes: (typeof partyNotes !== 'undefined') ? partyNotes : '',
    partyInventory: partyInventory || [],
    stage: (typeof stage !== 'undefined') ? stage : null,
    pvMessages: window.pvMessages || {},
    pvPartyMessage: window.pvPartyMessage || '',
    notes: {
      session: document.getElementById('session-notes') ? document.getElementById('session-notes').value : '',
      plot:    document.getElementById('plot-notes') ? document.getElementById('plot-notes').value : '',
    }
  };
}

function applyState(s) {
  if (s.combatants)  { combatants = s.combatants; renderCombatants(); }
  if (s.npcs)        { npcs = s.npcs; renderNPCs(); }
  if (s.locations && s.locations.length) { locations = s.locations; if(typeof renderLocations==='function') renderLocations(); }
  if (s.party)       { party = s.party; if (typeof migratePartyWeapons === 'function') try { migratePartyWeapons(); } catch(e){}; try { localStorage.setItem('dm_party', JSON.stringify(party)); } catch(e){}; renderParty(); }
  if (s.presets)     { localStorage.setItem('dm_presets', JSON.stringify(s.presets)); }
  if (s.worldTotalHours !== undefined) { worldTotalHours = s.worldTotalHours; worldSeason = s.worldSeason||0; var ws = document.getElementById('world-season'); if (ws) ws.value = worldSeason; updateWorldDisplay(); syncTopBar(); }
  if (s.totalXP !== undefined) { totalXP = s.totalXP; xpLog = s.xpLog||[]; }
  if (typeof pendingXP !== 'undefined') pendingXP = s.pendingXP || [];
  if (s.totalXP !== undefined || (s.pendingXP && s.pendingXP.length)) renderXP();
  if (s.timerSeconds !== undefined) timerSeconds = s.timerSeconds;
  if (s.currentRound !== undefined) {
    round = s.currentRound;
    var re = document.getElementById('round-display'); if(re) re.textContent = s.currentRound;
  }
  if (s.currentTurn !== undefined) { currentTurn = s.currentTurn; }
  if (s.combatActive !== undefined) { combatActive = s.combatActive; }
  if (s.savedEncounters) { savedEncounters = s.savedEncounters; if(typeof renderSavedEncounters==='function') renderSavedEncounters(); }
  if (s.mapState && typeof mapState !== 'undefined') { mapState = s.mapState; if(typeof renderMap==='function') renderMap(); }
  if (s.savedMaps && typeof savedMaps !== 'undefined') { savedMaps = s.savedMaps; if(typeof renderSavedMaps==='function') renderSavedMaps(); }
  if (s.worldMap && typeof worldMap !== 'undefined') { worldMap = s.worldMap; }
  if (s.battlefieldLoot && typeof battlefieldLoot !== 'undefined') { battlefieldLoot = s.battlefieldLoot; }
  if (typeof shops !== 'undefined') { shops = s.shops || []; if (typeof renderShopsPanel === 'function') renderShopsPanel(); }
  if (typeof trades !== 'undefined') { trades = s.trades || []; if (typeof renderTradeInbox === 'function') renderTradeInbox(); }
  if (s.quests && typeof quests !== 'undefined') { quests = s.quests; if (typeof renderQuests === 'function') renderQuests(); }
  if (s.partyNotes !== undefined && typeof partyNotes !== 'undefined') { partyNotes = s.partyNotes; var gn = document.getElementById('party-notes'); if (gn && document.activeElement !== gn) gn.value = s.partyNotes; }
  if (s.pvMessages) { window.pvMessages = s.pvMessages; }
  if (s.pvPartyMessage !== undefined) { window.pvPartyMessage = s.pvPartyMessage; }
  if (typeof stage !== 'undefined') { stage = migrateStage(s.stage); if (typeof renderMap === 'function') renderMap(); if (typeof renderDirector === 'function') renderDirector(); }
  if (s.partyInventory) { partyInventory = s.partyInventory; try { localStorage.setItem('dm-party-inventory', JSON.stringify(s.partyInventory)); } catch(e){}; if (typeof renderPartyInventory==='function') try { renderPartyInventory(); } catch(e){} }
  if (s.notes) {
    var sn = document.getElementById('session-notes'); if(sn) sn.value = s.notes.session||'';
    var pn = document.getElementById('plot-notes');   if(pn) pn.value = s.notes.plot||'';
  }
}

function saveSession() {
  try {
    var state = collectState();
    localStorage.setItem(SESSION_KEY, JSON.stringify(state));
    if (window.cloudSave) window.cloudSave();
    showToast('Session saved!', 'success');
  } catch(e) { showToast('Save failed: ' + e.message, 'danger'); }
}

function loadSession() {
  try {
    var raw = localStorage.getItem(SESSION_KEY);
    if (!raw) { showToast('No saved session found', 'info'); return; }
    applyState(JSON.parse(raw));
    showToast('Session restored!', 'success');
  } catch(e) { showToast('Load failed: ' + e.message, 'danger'); }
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
    showToast('Saved as "' + name + '"', 'success');
    closeSessionsModal();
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
    showToast('Session exported!', 'success');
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
      showToast('Session imported: "' + (s.name||'unnamed') + '"', 'success');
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

function renderSessionsList() {
  var list = document.getElementById('sessions-list');
  if (!list) return;
  var sessions = getSessions();
  if (!sessions.length) {
    list.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-dim);font-style:italic;">No saved sessions yet.<br>Enter a name above and click Save.</div>';
    return;
  }
  list.innerHTML = sessions.map(function(s) {
    var dt = new Date(s.savedAt);
    var dateStr = dt.toLocaleDateString() + ' ' + dt.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
    var combatantCount = (s.combatants||[]).length;
    var npcCount = (s.npcs||[]).length;
    var partyCount = (s.party||[]).length;
    return '<div style="background:rgba(0,0,0,0.3);border:1px solid var(--border);border-radius:6px;padding:14px;margin-bottom:10px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">' +
        '<div>' +
          '<div style="font-family:Cinzel,serif;font-size:15px;color:var(--gold);">' + esc(s.name||'Unnamed') + '</div>' +
          '<div style="font-size:11px;color:var(--text-dim);margin-top:2px;">' + dateStr + '</div>' +
        '</div>' +
        '<button onclick="deleteNamedSession(\'' + esc(String(s.name||'')).replace(/&#39;/g,"\\&#39;") + '\')" style="background:rgba(139,26,26,0.2);border:1px solid rgba(139,26,26,0.4);color:#e08080;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:11px;">&#128465;</button>' +
      '</div>' +
      '<div style="display:flex;gap:8px;font-size:11px;color:var(--text-dim);margin-bottom:10px;">' +
        '<span>&#9876; ' + combatantCount + ' combatants</span>' +
        '<span>&#129497; ' + npcCount + ' NPCs</span>' +
        '<span>&#128101; ' + partyCount + ' party</span>' +
      '</div>' +
      '<button onclick="loadNamedSession(\'' + esc(String(s.name||'')).replace(/&#39;/g,"\\&#39;") + '\')" style="width:100%;padding:8px;background:linear-gradient(135deg,var(--gold-dim),var(--gold));color:var(--ink);border:none;border-radius:4px;font-family:Cinzel,serif;font-size:11px;font-weight:bold;cursor:pointer;letter-spacing:0.08em;">&#9654; LOAD SESSION</button>' +
    '</div>';
  }).join('');
}

function clearSession() {
  if (!confirm('Clear all session data? This cannot be undone.')) return;
  localStorage.removeItem(SESSION_KEY);
  showToast('Session cleared', 'info');
}

// ============================================================
// NEW CAMPAIGN — wipe the slate, keep library assets
// ============================================================
function newCampaign() {
  if (!confirm('Start a NEW campaign?\n\nThis clears: party, initiative, NPCs, locations, XP, notes, DM messages, world time, party inventory, saved encounters, and the battle map.\n\nKept: saved sessions, battle presets, and saved maps.\n\nTip: use "Save Current Session As" first if you want to come back to this campaign.')) return;

  window.__campaignReset = true; // tells the save guard this emptiness is deliberate

  // Combat
  combatants = []; currentTurn = -1; round = 0; combatActive = false;
  if (typeof stopTurnTimer === 'function') try { stopTurnTimer(); } catch(e) {}
  var rn = document.getElementById('round-num'); if (rn) rn.textContent = '0';
  var rd = document.querySelector('.round-display span'); if (rd) rd.textContent = 'Combat Not Started';
  var ti = document.getElementById('turn-indicator'); if (ti) ti.textContent = '';

  // Party + inventory
  party = []; localStorage.setItem('dm_party', '[]');
  partyInventory = []; localStorage.setItem('dm-party-inventory', '[]');

  // NPCs + locations back to the preloaded defaults
  if (typeof PRELOADED_NPCS !== 'undefined') npcs = [].concat(PRELOADED_NPCS);
  if (typeof PRELOADED_LOCATIONS !== 'undefined') locations = [].concat(PRELOADED_LOCATIONS);

  // XP, world clock, encounters, messages, map
  totalXP = 0; xpLog = [];
  if (typeof pendingXP !== 'undefined') pendingXP = [];
  if (typeof shops !== 'undefined') shops = [];
  if (typeof trades !== 'undefined') trades = [];
  worldTotalHours = 6; worldSeason = 0;
  savedEncounters = [];
  quests = [];
  battlefieldLoot = []; combatLog = []; partyNotes = ''; timerSeconds = 0;
  worldMap = { image: null, name: '' };
  if (typeof stage !== 'undefined') stage = defaultStage();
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
  ['renderCombatants','renderParty','renderNPCs','renderLocations','renderXP','updateWorldDisplay','syncTopBar','renderSavedEncounters','renderPartyInventory','renderMap','renderSavedMaps','renderQuests','renderCombatLog','renderDirector','renderSidebar'].forEach(function(fn) {
    try { if (typeof window[fn] === 'function') window[fn](); } catch(e) {}
  });

  // Persist the fresh slate locally and to the cloud IMMEDIATELY —
  // the debounced save can be lost if the page is refreshed right away
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(collectState())); } catch(e) {}
  if (window.cloudSaveNow) window.cloudSaveNow();
  else if (window.cloudSave) window.cloudSave();
  closeSessionsModal();
  showToast('✦ New campaign started — fresh slate!', 'success');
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
      esc(new Date(b.savedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })) + ' · ' +
      (st.party || []).length + ' heroes · ' + (st.quests || []).length + ' quests</span></div>' +
      '<button class="btn btn-ghost btn-sm" onclick="restoreCloudBackup(' + i + ')">Restore</button></div>';
  }).join('');
}
function restoreCloudBackup(i) {
  var b = (window.__cloudBackups || [])[i];
  if (!b || !b.state) return;
  if (!confirm('Replace the current campaign with this backup?\n\nThe current one is saved first as "Before restore" in your sessions.')) return;
  saveNamedSession('Before restore ' + new Date().toLocaleString());
  applyState(b.state);
  if (window.cloudSaveNow) window.cloudSaveNow();
  showToast('Backup restored', 'success');
}
