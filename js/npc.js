// ============================================================
// NPCs
// ============================================================
function initNPCs() {
  renderNPCs();
  renderLocations();
  loadNotes();
}

function renderNPCs(filter = '') {
  try { populateGlobalDatalists(); } catch (e) {} // keep the name suggestions current
  const has = v => String(v || '').toLowerCase().includes(filter);
  const list = filter ? npcs.filter(n => has(n.name) || has(n.role) || has(n.race) || has(n.desc) || has((n.tags || []).join(' '))) : npcs;
  document.getElementById('npc-grid').innerHTML = list.map(n => `
    <div class="npc-card" role="button" tabindex="0" onclick="showNPCDetail(${n.id})" onkeydown="if(event.key==='Enter')showNPCDetail(${n.id})">
      <div class="npc-top">${faceHTML(n, 52)}<div class="grow"><div class="npc-name">${esc(n.name)}</div>
      <div class="npc-role">${esc([n.race, n.role].filter(x => x && x !== 'Unknown').join(', '))}</div></div>${n.met ? '<span class="ally">Met</span>' : ''}</div>
      <div class="npc-desc">${esc(n.desc || '')}</div>
    </div>`).join('') || '<div class="empty-state" style="grid-column:1/-1;">' + (filter ? 'Nobody matches that.' : 'Nobody here yet. People your players meet go here. In a hurry? "Make somebody up" gives you one with something to want and something to hide.') + '</div>';
}

function filterNPCs() {
  renderNPCs(document.getElementById('npc-search').value.toLowerCase().trim());
}

function showNPCDetail(id) {
  const n = npcs.find(x => x.id === id);
  if (!n) return;
  const mod = v => { const m = Math.floor((v - 10) / 2); return m >= 0 ? '+' + m : '−' + -m; }, st = n.stats || {};
  const flat = ['str', 'dex', 'con', 'int', 'wis', 'cha'].every(k => (st[k] || 10) === 10);
  document.getElementById('npc-detail-content').innerHTML = `
    <div class="npc-top">${faceHTML(n, 84)}<div class="grow"><div class="npc-detail-name">${esc(n.name)}</div>
    <div class="dim">${esc([n.race, n.role, n.alignment].filter(x => x && x !== 'Unknown').join(', '))}</div>
    <div class="chips mt-2">${n.met ? `<button class="btn btn-ghost btn-sm" onclick="askMeet(${n.id})">What the players know</button>${tvConnected() ? `<button class="btn btn-ghost btn-sm" onclick="closeNPCDetailBtn();personOnTV(${n.id})">Show on the TV</button>` : ''}` : `<button class="btn btn-gold btn-sm" onclick="askMeet(${n.id})">They meet ${esc(firstName(n))}</button>`}<button class="btn btn-ghost btn-sm" onclick="designFolk(${n.id})">Change their look</button></div></div></div>
    ${n.known ? `<div class="npc-section-title">What the players wrote</div><p style="white-space:pre-line;">${esc(n.known)}</p>` : ''}
    ${n.desc ? `<div class="npc-section-title">What the players see</div><p>${esc(n.desc)}</p>` : ''}
    ${n.personality ? `<div class="npc-section-title">What they want, and what they hide</div><p style="white-space:pre-line;">${esc(n.personality)}</p>` : ''}
    ${(n.traits || []).length ? `<div class="npc-section-title">Special</div>${n.traits.map(t => `<div class="trait"><span class="trait-name">${esc(t.name)}.</span> ${esc(t.text)}</div>`).join('')}` : ''}
    <div class="npc-section-title">In a fight</div>
    <p>${n.hp || 10} HP, AC ${n.ac || 10}${n.cr && n.cr !== '—' ? ', CR ' + esc(n.cr) : ''}</p>
    ${flat ? '' : `<div class="party-stats-row mt-2">${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => `<div class="party-stat"><div class="party-stat-val">${mod(st[k] || 10)}</div><div class="party-stat-lbl">${k.toUpperCase()}</div></div>`).join('')}</div>`}
    ${(n.tags || []).length ? `<div class="mt-2">${n.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
    <div class="modal-btns">
      <button class="btn btn-ghost" onclick="closeNPCDetailBtn()">Close</button>
      <button class="btn btn-ghost" onclick="editNPC(${n.id})">Edit</button>
      <button class="btn btn-ghost" onclick="addToInitiativeFromNPC(${n.id},'ally')">Join the party's side</button>
      <button class="btn btn-ghost" onclick="addToInitiativeFromNPC(${n.id},'enemy')">Fight the party</button>
      <span class="grow"></span><button class="btn btn-ghost" onclick="deleteNPC(${n.id})">Delete</button>
    </div>`;
  document.getElementById('npc-detail-overlay').classList.add('show');
}

function addToInitiativeFromNPC(id, side) {
  const n = npcs.find(x => x.id === id);
  if (!n) return;
  const init = Math.max(1, Math.floor(Math.random() * 20) + 1 + Math.floor((((n.stats || {}).dex || 10) - 10) / 2));
  const c = addCreature({ name: tableName(n.name), base: n.base, init, hp: n.hp || 10, maxHp: n.hp || 10, ac: n.ac || 10, cr: n.cr, type: side || 'enemy' });
  if (side !== 'ally') { maskPerson(c, n, true); if (c && c.mask) { renderCombatants(); syncCombatState(); } }
  closeNPCDetailBtn();
  showToast(n.name + ' is in the turn order at ' + init, 'success');
}

function deleteNPC(id) {
  const n = npcs.find(x => x.id === id); if (!n || !isSure('Delete ' + (n.name || 'this person') + '?', 'Delete', function() { deleteNPC(id); })) return;
  if (n.big === 'own' && window.dropPicture) window.dropPicture('folk-' + id);
  npcs = npcs.filter(x => x.id !== id); if (telling && telling.who === id) telling = null;
  closeNPCDetailBtn();
  renderNPCs();

  if (window.cloudSave) window.cloudSave();
}

function closeNPCDetailBtn() {
  document.getElementById('npc-detail-overlay').classList.remove('show');
}

function closeNPCDetail(e) {
  if (e.target === document.getElementById('npc-detail-overlay')) closeNPCDetailBtn();
}

const NPC_FIELDS = { name: 'name', role: 'role', race: 'race', align: 'alignment', desc: 'desc', personality: 'personality', hp: 'hp', ac: 'ac', cr: 'cr' };
function fillNPCForm(n, id) {
  window._editingNpcId = id || null;
  Object.keys(NPC_FIELDS).forEach(k => { const v = n[NPC_FIELDS[k]]; document.getElementById('anpc-' + k).value = v === undefined || v === '—' ? (k === 'align' ? 'True Neutral' : '') : v; });
  if (!document.getElementById('anpc-align').value) document.getElementById('anpc-align').value = 'True Neutral';
  document.getElementById('anpc-tags').value = (n.tags || []).join(', ');
  document.getElementById('npc-add-title').textContent = id ? n.name : 'Someone new';
  document.getElementById('npc-paste-btn').hidden = !!id; hideParse();
  toggleFold('npc-add-panel', true);
  document.getElementById('npc-add-panel').scrollIntoView({ block: 'nearest' });
  document.getElementById('anpc-name').focus();
}
function showAddNPC() { fillNPCForm({}); }
function hideAddNPC() { toggleFold('npc-add-panel', false); window._editingNpcId = null; }

function editNPC(id) {
  const n = npcs.find(x => x.id === id);
  if (!n) return;
  closeNPCDetailBtn(); switchTab('npcs'); fillNPCForm(n, id);
}

function saveNPC() {
  const name = document.getElementById('anpc-name').value.trim();
  if (!name) { fillIn(document.getElementById('anpc-name'), 'They need a name'); return; }
  const data = {
    name,
    role: document.getElementById('anpc-role').value,
    race: document.getElementById('anpc-race').value,
    alignment: document.getElementById('anpc-align').value,
    desc: document.getElementById('anpc-desc').value,
    personality: document.getElementById('anpc-personality').value,
    hp: parseInt(document.getElementById('anpc-hp').value) || 10,
    ac: parseInt(document.getElementById('anpc-ac').value) || 10,
    cr: document.getElementById('anpc-cr').value || '—',
    tags: document.getElementById('anpc-tags').value.split(',').map(t => t.trim()).filter(Boolean),
  };
  if (window._editingNpcId) {
    var existing = npcs.find(x => x.id === window._editingNpcId);
    if (existing) {
      Object.assign(existing, data);
    }
  } else {
    data.id = uniqueId();
    data.traits = [];
    data.stats = { str:10,dex:10,con:10,int:10,wis:10,cha:10 };
    npcs.unshift(data);
  }
  window._editingNpcId = null;
  hideAddNPC();
  renderNPCs();
  if (window.cloudSave) window.cloudSave();
}

function showParseNPC() { document.getElementById('npc-parse-panel').hidden = false; document.getElementById('parse-input').focus(); }
function hideParse() { document.getElementById('npc-parse-panel').hidden = true; document.getElementById('parse-input').value = ''; }

function parseNPC() {
  const text = document.getElementById('parse-input').value.trim();
  if (text) fillNPCForm(smartParseText(text)); // the DM checks it before it's saved
}

function smartParseText(text) {
  const lines = text.split(/[\n.]+/).map(l => l.trim()).filter(Boolean);
  // Extract HP
  const hpMatch = text.match(/hp[:\s]+(\d+)/i) || text.match(/(\d+)\s*hit points/i) || text.match(/hp\s*(\d+)/i);
  const acMatch = text.match(/ac[:\s]+(\d+)/i) || text.match(/armor class\s*(\d+)/i);
  const crMatch = text.match(/cr[:\s]+([\d\/]+)/i) || text.match(/challenge\s*([\d\/]+)/i);
  // Extract name (first capitalized word sequence)
  const nameMatch = text.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/);
  const name = nameMatch ? nameMatch[1] : 'Unknown';
  // Race detection
  const races = ['human','elf','dwarf','halfling','gnome','orc','tiefling','dragonborn','half-elf','half-orc','goblin','kobold'];
  const race = races.find(r => text.toLowerCase().includes(r)) || 'Unknown';
  // Role detection
  const roles = ['wizard','warrior','ranger','rogue','cleric','paladin','bard','druid','fighter','sorcerer','warlock','monk','barbarian','innkeeper','merchant','guard','assassin','thief','scholar'];
  const role = roles.find(r => text.toLowerCase().includes(r)) || 'NPC';
  // Get description (first 2 sentences)
  const desc = lines.slice(0, 2).join('. ') + (lines.length ? '.' : '');
  const personality = lines.slice(2).join('. ') + (lines.length > 2 ? '.' : '');
  return {
    name,
    role: role.charAt(0).toUpperCase() + role.slice(1),
    race: race.charAt(0).toUpperCase() + race.slice(1),
    alignment: 'True Neutral',
    desc,
    personality,
    hp: hpMatch ? parseInt(hpMatch[1]) : 20,
    ac: acMatch ? parseInt(acMatch[1]) : 12,
    cr: crMatch ? crMatch[1] : '1',
    tags: [role, race].filter(Boolean),
    traits: [],
    stats: { str:10, dex:10, con:10, int:10, wis:10, cha:10 }
  };
}

// ============================================================
// LOCATIONS
// ============================================================
function renderLocations(filter = '') {
  const has = v => String(v || '').toLowerCase().includes(filter);
  const list = filter ? locations.filter(l => has(l.name) || has(l.type) || has(l.desc) || has(l.notes)) : locations;
  document.getElementById('location-list').innerHTML = list.map(l => `
    <div class="panel">
      <div class="location-name">${esc(l.name)}</div>
      <div class="location-type">${esc(String(l.type || '').replace(' / ', ' or ').toLowerCase().replace(/^./, c => c.toUpperCase()))}</div>
      <p class="location-desc" style="max-width:80ch;">${esc(l.desc || '')}</p>
      ${locationSecrets(l) ? `<details><summary>Only you see this</summary><p class="location-desc" style="max-width:80ch;white-space:pre-wrap;">${esc(locationSecrets(l))}</p></details>` : ''}
      <div class="chips mt-2"><button class="btn btn-ghost btn-sm" onclick="editLocation(${l.id})">Edit</button><button class="btn btn-ghost btn-sm" onclick="deleteLocation(${l.id})">Delete</button></div>
    </div>`).join('') || '<div class="empty-state">' + (filter ? 'No place matches that.' : 'No places yet. Towns, inns and dungeons go here, with your own notes. Players don\'t see them.') + '</div>';
}
// Places written by the AI keep their details, secret and hook apart
function locationSecrets(l) { return [l.notes, l.details, l.secret && 'Secret: ' + l.secret, l.hook && 'Hook: ' + l.hook].filter(Boolean).join('\n'); }
let editingPlace = null;
function editLocation(id) {
  const l = locations.find(x => x.id === id) || {};
  editingPlace = l.id || null;
  document.getElementById('loc-add-title').textContent = l.name || 'A new place';
  document.getElementById('aloc-name').value = l.name || '';
  const t = document.getElementById('aloc-type'); if (l.type && ![...t.options].some(o => o.value === l.type)) t.add(new Option(l.type, l.type)); if (l.type) t.value = l.type;
  document.getElementById('aloc-desc').value = l.desc || '';
  document.getElementById('aloc-notes').value = locationSecrets(l);
  toggleFold('loc-add-panel', true);
  document.getElementById('loc-add-panel').scrollIntoView({ block: 'nearest' }); document.getElementById('aloc-name').focus();
}


function filterLocations() {
  renderLocations(document.getElementById('loc-search').value.toLowerCase());
}

function showAddLocation() { editLocation(null); }
function hideAddLocation() { toggleFold('loc-add-panel', false); editingPlace = null; }

function saveLocation() {
  const v = id => document.getElementById(id).value.trim(), name = v('aloc-name');
  if (!name) { fillIn(document.getElementById('aloc-name')); return; }
  let l = locations.find(x => x.id === editingPlace);
  if (!l) { l = { id: uniqueId() }; locations.unshift(l); }
  Object.assign(l, { name, type: v('aloc-type'), desc: v('aloc-desc'), notes: v('aloc-notes') });
  delete l.details; delete l.secret; delete l.hook; // folded into the notes above
  hideAddLocation(); renderLocations();
  if (window.cloudSave) window.cloudSave();
}

function deleteLocation(id) {
  const l = locations.find(x => x.id === id); if (!l || !isSure('Delete ' + (l.name || 'this place') + ' and your notes on it?', 'Delete', function() { deleteLocation(id); })) return;
  locations = locations.filter(x => x.id !== id);
  renderLocations();

  if (window.cloudSave) window.cloudSave();
}

// ============================================================
// NOTES (auto-save to localStorage)
// ============================================================
function loadNotes() {
  document.getElementById('session-notes').value = localStorage.getItem('dm-session-notes') || '';
  document.getElementById('plot-notes').value = localStorage.getItem('dm-plot-notes') || '';
}
document.addEventListener('input', (e) => {
  if (e.target.id === 'session-notes') { localStorage.setItem('dm-session-notes', e.target.value); if(window.cloudSave) window.cloudSave(); }
  if (e.target.id === 'plot-notes') { localStorage.setItem('dm-plot-notes', e.target.value); if(window.cloudSave) window.cloudSave(); }
});
