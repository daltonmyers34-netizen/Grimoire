// ============================================================
// CAMPAIGNS: more than one, each by name (Menu, Campaigns).
// The one being played lives where it always has (users/{uid}/data/state) and carries `campaign = {id, name}`.
// The others lie in documents of their own, data/camp-<id>, with a short list of them all in data/campaigns.
// Opening another one first puts this one away and waits until the cloud has it. If that fails, nothing changes.
// ============================================================
var campaign = null;      // { id, name } of the one on the table; null until it has been given a name
var _campBusy = false, _campList = [];

function campSays(s) {
  var p = (s.party || []), lv = p.length ? Math.round(p.reduce(function(n, x) { return n + (parseInt(x.level) || 1); }, 0) / p.length) : 0;
  return { heroes: p.map(function(x) { return String(x.name || '').slice(0, 40); }).slice(0, 8), level: lv };
}
function campAbout(m) { return m.heroes && m.heroes.length ? sayNames(m.heroes) + ', level ' + m.level : 'No heroes yet'; }
// A campaign nobody named still needs a name in the list
function campGuess() { return (campaign && campaign.name) || (worldMap && worldMap.name) || (party.length ? sayNames(party.slice(0, 3).map(function(p) { return p.name; })) : 'My first campaign'); }
function campEmpty() { return !party.length && !npcs.length && !quests.length && !combatants.length && !(tonight.list || []).length && !(worldMap && (worldMap.image || worldMap.seed)); }

function openCampaigns() {
  document.querySelectorAll('header .pop').forEach(function(p) { p.hidden = true; });
  popup('camp-modal', 540, 2600, '', function() { if (!_campBusy) shut('camp-modal'); }); _campList = null; drawCampaigns();
  if (!window.campStore) return;
  window.campStore.list().then(function(l) { _campList = l; drawCampaigns(); }, function() { _campList = 'no'; drawCampaigns(); });
}
function drawCampaigns() {
  var box = document.querySelector('#camp-modal .modal'); if (!box) return; var typed = (document.getElementById('camp-new') || {}).value || '';
  var rest = Array.isArray(_campList) ? _campList.filter(function(m) { return !campaign || m.id !== campaign.id; }).sort(function(a, b) { return String(b.savedAt).localeCompare(String(a.savedAt)); }) : [];
  box.innerHTML = '<h3>Campaigns</h3>' +
    '<div class="item-row"><div class="grow"><b>' + esc(campGuess()) + '</b><small>Open now. ' + esc(campAbout(campSays({ party: party }))) + '</small></div><button class="btn btn-ghost btn-sm" onclick="campRename()">Rename</button></div>' +
    rest.map(function(m) { return '<div class="item-row"><div class="grow"><b>' + esc(m.name) + '</b><small>' + esc(campAbout(m)) + '. Last open ' + esc(new Date(m.savedAt).toLocaleDateString([], Object.assign({ day: 'numeric', month: 'long' }, new Date(m.savedAt).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }))) + '</small></div>' +
      '<button class="btn btn-ghost btn-sm" data-camp="' + esc(m.id) + '" onclick="campOpen(this.dataset.camp)">Open</button><button class="btn btn-ghost btn-sm" data-camp="' + esc(m.id) + '" onclick="campDelete(this.dataset.camp)">Delete</button></div>'; }).join('') +
    (_campList === null ? '<p class="note mt-2">Looking for the others…</p>' : _campList === 'no' ? '<p class="note mt-2">The others can\'t be reached right now. Check the connection and open this again.</p>' : '') +
    '<div class="act-head mt-3">Start a new one</div><div class="fold-row"><input id="camp-new" class="grow" maxlength="60" aria-label="Name of the new campaign" placeholder="What\'s it called?" onkeydown="if(event.key===\'Enter\')campStart()"><button class="btn btn-gold" onclick="campStart()">Start</button></div>' +
    '<div class="item-row mt-2"><div class="grow"><b>Nothing prepared?</b><small>Take a ready-made evening, with the scenes, the people and four heroes.</small></div><button class="btn btn-ghost btn-sm" onclick="openEvening()">Look at them</button></div>' +
    '<p class="note mt-2">The one you have open is put away first, just as it is. Your saved maps, saved fights and homebrew spells come along. The players keep the same link: their phones follow whichever campaign is open.</p>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'camp-modal\')">Close</button><span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'camp-modal\');openSessionsModal()">Saves and backups</button></div>';
  document.getElementById('camp-new').value = typed;
}
function campRename() {
  askText('What\'s this campaign called?', { value: campGuess(), ok: 'Save' }, function(v) {
    v = String(v || '').trim().slice(0, 60); if (!v) return; campaign = { id: campaign ? campaign.id : String(uniqueId()), name: v }; if (window.cloudSaveNow) window.cloudSaveNow(); drawCampaigns();
  });
}

// ── Swapping ─────────────────────────────────────────────────
// What's on the table goes to its own document. Rejects when the cloud doesn't answer
async function campPutAway() {
  if (campEmpty()) return; if (!campaign) campaign = { id: String(uniqueId()), name: campGuess().slice(0, 60) };
  var s = collectState(); await window.campStore.put(Object.assign({ id: campaign.id, name: campaign.name, savedAt: s.savedAt }, campSays(s)), s);
}
// `next`: gives the campaign to open, or null for an empty table. Everything before the swap can fail without harm
async function campSwap(next, name, done) {
  if (_campBusy) return; if (!window.campStore || !window.campStore.ready()) { showToast('Wait until this campaign has loaded from the cloud.', 'warn'); return; }
  _campBusy = true; document.querySelectorAll('#camp-modal button').forEach(function(b) { b.disabled = true; }); showToast('One moment…', 'info');
  try {
    var state = await next(); await campPutAway();
    window.__campaignReset = true; clearTable(); // tells the save guard this emptiness is deliberate
    if (state) applyState(JSON.parse(JSON.stringify(state)));
    campaign = { id: name.id, name: name.name }; if (typeof storyBaseline === 'function') storyBaseline();
    if (window.cloudSaveNow) window.cloudSaveNow(); shut('camp-modal'); closeSessionsModal(); done();
  } catch (e) { console.warn('campaigns:', e); showToast('That didn\'t work, so nothing has changed. Check the connection and try again.', 'warn', 9000); }
  _campBusy = false; document.querySelectorAll('#camp-modal button').forEach(function(b) { b.disabled = false; });
}
function campStart() {
  var el = document.getElementById('camp-new'), v = el ? el.value.trim().slice(0, 60) : ''; if (!v) { fillIn(el, 'Give the campaign a name first'); return; }
  campSwap(async function() { return null; }, { id: String(uniqueId()), name: v }, function() { switchTab('party'); showToast(v + ' is ready. Start by adding the heroes, or send the players their link.', 'success', 8000); });
}
function campOpen(id) {
  var m = (_campList || []).find(function(x) { return x.id === id; }); if (!m) return;
  campSwap(async function() { var s = await window.campStore.get(id); if (!s) throw new Error('not there'); return s; }, m, function() { switchTab('initiative'); showToast(m.name + ' is open, right where you left it', 'success'); });
}
function campDelete(id) {
  var m = (_campList || []).find(function(x) { return x.id === id; }); if (!m || !isSure('Delete ' + m.name + '?\n\nHeroes, story, maps and all. It can\'t be brought back.', 'Delete it', function() { campDelete(id); })) return;
  window.campStore.drop(id).then(function(l) { _campList = l; drawCampaigns(); showToast(m.name + ' is deleted', 'info'); }, function() { showToast('It couldn\'t be deleted. Check the connection and try again.', 'warn'); });
}
// Is this save an earlier moment of what's open now? Older saves don't say, so then it goes by the heroes
function sameCampaign(s) {
  if (s.campaign && campaign) return s.campaign.id === campaign.id; if (campEmpty()) return !s.campaign;
  return (s.party || []).some(function(a) { return party.some(function(b) { return a.id === b.id && a.name === b.name; }); });
}
// An older moment of this campaign takes its place; any other campaign opens beside it
function putBack(s, name, done) {
  if (!sameCampaign(s)) { campFrom(s, name, done); return; }
  var me = campaign; window.__campaignReset = true; clearTable(); applyState(JSON.parse(JSON.stringify(s))); if (me) campaign = me; if (window.cloudSaveNow) window.cloudSaveNow(); closeSessionsModal(); done();
}
function campFrom(state, name, done) {
  var other = state.campaign && state.campaign.id, me = other && campaign && other === campaign.id ? campaign : { id: other || String(uniqueId()), name: ((state.campaign || {}).name || name || 'Opened from a file').slice(0, 60) };
  campSwap(async function() { return state; }, me, done);
}
