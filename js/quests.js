// ============================================================
// QUESTS — players see open and finished ones on their phones,
// and the notes too unless the DM keeps them private.
// ============================================================
var editingQuest = null; // id of the quest whose form is open; 0 = a new one

function questForm(q) {
  return '<div class="panel" id="quest-form">' +
    '<div class="grid-2"><div class="field-group"><label for="quest-title-input">What needs doing</label><input id="quest-title-input" value="' + esc(q.title || '') + '"></div>' +
    '<div class="field-group"><label for="quest-giver-input">Who asked</label><input id="quest-giver-input" list="npc-names-datalist" autocomplete="off" value="' + esc(q.giver || '') + '"></div></div>' +
    '<div class="field-group mt-2"><label for="quest-notes-input">Details, reward, leads</label><textarea id="quest-notes-input">' + esc(q.notes || '') + '</textarea></div>' +
    '<label class="st-check mt-2"><input type="checkbox" id="quest-private"' + (q.notesHidden ? ' checked' : '') + '> Keep the details to myself</label>' +
    '<div class="chips mt-3"><button class="btn btn-gold" onclick="saveQuest()">Save</button><button class="btn btn-ghost" onclick="editQuest(null)">Cancel</button>' +
    (q.id ? '<span class="grow"></span><button class="btn btn-ghost" onclick="deleteQuest(' + q.id + ')">Delete</button>' : '') + '</div></div>';
}
function questRow(q) {
  if (editingQuest === q.id) return questForm(q);
  var open = q.status === 'active';
  return '<div class="quest' + (open ? '' : ' done') + '"><h2>' + esc(q.title) + '</h2>' +
    (q.giver ? '<div class="dim">For ' + esc(q.giver) + '</div>' : '') +
    (q.notes ? '<p>' + esc(q.notes) + '</p>' : '<p></p>') +
    '<div class="chips">' + (open ? '<button class="btn btn-ghost btn-sm" onclick="setQuestStatus(' + q.id + ',\'resolved\')">Done</button><button class="btn btn-ghost btn-sm" onclick="setQuestStatus(' + q.id + ',\'abandoned\')">Gave up</button>'
      : '<button class="btn btn-ghost btn-sm" onclick="setQuestStatus(' + q.id + ',\'active\')">Open it again</button>') +
    '<button class="btn btn-ghost btn-sm" onclick="editQuest(' + q.id + ')">Edit</button>' +
    (q.notes && q.notesHidden ? '<span class="note" style="align-self:center;">Players only see the title</span>' : '') + '</div></div>';
}
function renderQuests() {
  var list = document.getElementById('quests-list'); if (!list) return;
  var html = editingQuest === 0 ? questForm({}) : '';
  [['active', ''], ['resolved', 'Done'], ['abandoned', 'Given up']].forEach(function(g) {
    var items = quests.filter(function(q) { return q.status === g[0]; });
    if (items.length) html += (g[1] ? '<h3 style="margin-top:28px;">' + g[1] + '</h3>' : '') + items.map(questRow).join('');
  });
  list.innerHTML = html || '<div class="empty-state">No quests yet. Players see the ones you add here on their phones.</div>';
}
function editQuest(id) {
  editingQuest = id; renderQuests();
  var t = document.getElementById('quest-title-input'); if (t) { t.focus(); t.scrollIntoView({ block: 'center' }); }
}
function saveQuest() {
  var v = function(id) { return document.getElementById(id).value.trim(); }, title = v('quest-title-input');
  if (!title) { fillIn(document.getElementById('quest-title-input'), 'Say what needs doing first'); return; }
  var q = quests.find(function(x) { return x.id === editingQuest; });
  if (!q) { q = { id: uniqueId(), status: 'active', createdAt: new Date().toISOString() }; quests.unshift(q); }
  Object.assign(q, { title: title, giver: v('quest-giver-input'), notes: v('quest-notes-input'), notesHidden: document.getElementById('quest-private').checked });
  editQuest(null); questsChanged();
}
function setQuestStatus(id, status) {
  var q = quests.find(function(x) { return x.id === id; }); if (!q) return;
  q.status = status; q.changedAt = new Date().toISOString();
  renderQuests(); questsChanged();
}
function deleteQuest(id) {
  var q = quests.filter(function(x) { return x.id === id; })[0]; if (!q || !isSure('Delete "' + q.title + '"?', 'Delete', function() { deleteQuest(id); })) return;
  quests = quests.filter(function(x) { return x.id !== id; });
  editQuest(null); questsChanged();
}
function questsChanged() { if (window.cloudSave) window.cloudSave(); }
