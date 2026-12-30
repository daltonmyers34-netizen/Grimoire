// ============================================================
// NPCs
// ============================================================
const PRELOADED_NPCS = [
  {
    id: 1, name: "Aldric Thornwood", role: "Innkeeper", race: "Human", alignment: "Lawful Good",
    tags: ["friendly", "quest-giver", "town"],
    desc: "A barrel-chested man in his late fifties with a snow-white beard and laugh lines carved deep into his ruddy face. He smells perpetually of pipe smoke and roasted boar. Moves with a slight limp from an old battle wound he never speaks of.",
    personality: "Warm and welcoming to travelers, but fiercely protective of his regulars. Despises thieves and dishonesty above all else. Secretly a retired soldier who misses the camaraderie of his unit.",
    hp: 22, ac: 10, cr: "1/8",
    traits: [
      { name: "Homebrewed Wisdom", text: "Aldric always has an old soldier's proverb for every situation." },
      { name: "The Back Room", text: "He keeps a locked room for guild members — for a price." }
    ],
    stats: { str: 14, dex: 9, con: 15, int: 11, wis: 14, cha: 13 }
  },
  {
    id: 2, name: "Vex Silvertongue", role: "Information Broker / Fence", race: "Half-Elf", alignment: "Chaotic Neutral",
    tags: ["shady", "merchant", "city", "criminal"],
    desc: "Slight and androgynous, with silver-streaked hair cut asymmetrically above one ear. Dresses in layers of dark fabric adorned with hidden pockets. Eyes the color of wet slate that seem to catalog everything in a room within seconds of entering.",
    personality: "Everything has a price. Deals in information as much as goods. Never lies outright — but says only what is advantageous. Has a soft spot for street orphans, anonymously funding a local shelter.",
    hp: 18, ac: 13, cr: "1/4",
    traits: [
      { name: "Silver Tongue", text: "Advantage on Deception and Persuasion checks in mercantile contexts." },
      { name: "Dead Drop Network", text: "Can get a message anywhere in the city within 2 hours for 5gp." }
    ],
    stats: { str: 8, dex: 16, con: 10, int: 15, wis: 12, cha: 18 }
  },
  {
    id: 3, name: "Sister Morvaine", role: "Cleric of the Death God", race: "Tiefling", alignment: "Lawful Neutral",
    tags: ["temple", "religious", "mysterious", "potential-ally"],
    desc: "Tall and willowy with obsidian skin and bone-white hair pulled into tight braids wound with silver thread. Her eyes are solid silver — unsettling, but serene. Speaks in measured tones, as if each word is selected from a limited supply.",
    personality: "Believes death is sacred and not to be feared. Has no patience for necromancy or undeath, which she views as blasphemy. Will heal the dying without question, but demands honesty in exchange. Knows dark secrets of the city's ruling families.",
    hp: 38, ac: 15, cr: "2",
    traits: [
      { name: "Last Rites", text: "Can cast Speak with Dead once per day without components." },
      { name: "Death's Favour", text: "Immune to the frightened condition. Undead suffer disadv. attacking her." }
    ],
    stats: { str: 11, dex: 13, con: 14, int: 16, wis: 18, cha: 14 }
  },
  {
    id: 4, name: "Captain Bram Dunn", role: "City Guard Captain", race: "Human", alignment: "Lawful Neutral",
    tags: ["guard", "authority", "town", "antagonist"],
    desc: "Heavyset and imposing, with a shaved head and a thick black mustache going grey at the tips. Wears his dented armor like a second skin. A scar bisects his left eyebrow from a street fight twenty years ago.",
    personality: "Tired. Has seen too much. Believes in order above all — the law is the law, even when the law is wrong. Can be bribed, but only if convinced it serves the city's greater order. Secretly investigating his own superior for corruption.",
    hp: 52, ac: 16, cr: "3",
    traits: [
      { name: "Tactical Command", text: "Allies within 30ft gain +1 to attack rolls while Bram is conscious." },
      { name: "City Authority", text: "Can call 1d6+2 guards as reinforcements with 10 minutes notice." }
    ],
    stats: { str: 17, dex: 12, con: 16, int: 11, wis: 13, cha: 11 }
  },
  {
    id: 5, name: "The Pale Scholar", role: "Arcane Researcher (Unknown Allegiance)", race: "Unknown", alignment: "Unknown",
    tags: ["mysterious", "arcane", "potential-villain", "quest-giver"],
    desc: "Always seen in a voluminous grey robe with the hood raised. No one has seen their face. Hands appear skeletal — either from age, illness, or something else. They smell faintly of ozone and old books. Appear and disappear without explanation.",
    personality: "Communicates in questions, never direct answers. Is obsessed with a specific arcane theory involving the boundary between life and death. Has approached multiple scholars and adventurers with cryptic tasks. Motivations entirely unclear.",
    hp: 45, ac: 12, cr: "5",
    traits: [
      { name: "Inscrutable", text: "Immune to Detect Thoughts and similar divination magic." },
      { name: "Arcane Scholarship", text: "Advantage on all Arcana checks. Can identify magic items on touch." }
    ],
    stats: { str: 8, dex: 12, con: 11, int: 20, wis: 17, cha: 14 }
  },
  {
    id: 6, name: "Grunda Ironveil", role: "Blacksmith", race: "Dwarf", alignment: "Neutral Good",
    tags: ["merchant", "craftsperson", "town", "friendly"],
    desc: "A stout dwarven woman whose powerful arms are covered in old forge scars. Iron-grey hair in twin braids bound with copper rings. Laughs loudly and often. Chews on an unlit pipe.",
    personality: "Takes immense pride in her craft. Will not sell weapons to anyone she suspects of harming innocents. Offers fair prices but won't bargain down. Has a running bet with the local fletcher she will never admit she's losing.",
    hp: 35, ac: 13, cr: "1/2",
    traits: [
      { name: "Master Smith", text: "Weapons she crafts deal +1 damage for 1 week before wearing off." },
      { name: "Appraiser's Eye", text: "Can identify the quality and origin of any metalwork at a glance." }
    ],
    stats: { str: 18, dex: 9, con: 17, int: 13, wis: 12, cha: 11 }
  }
];

const PRELOADED_LOCATIONS = [
  {
    id: 1, name: "The Ember & Ash Inn", type: "Tavern / Inn",
    desc: "A low-beamed tavern built into the remains of a burned-out temple, its crumbling stone walls patched with mismatched timber. Smoke-stained murals of forgotten gods still cling to the walls above the fireplace. The smell is: roasting meat, sawdust, and too many people. A one-eyed cat named Scar rules the hearth.",
    notes: "Run by Aldric Thornwood. Three rooms upstairs (2gp/night). Back room reserved for guild use. Rumours board above the bar — roll a d6 for a random hook. Kitchen does a famous black-pepper mutton stew."
  },
  {
    id: 2, name: "Ashford", type: "Town / Village",
    desc: "A walled market town of roughly 2,000 souls perched at the crossroads of two trade routes. Stone-cobbled main street with cramped timber-framed buildings leaning toward each other overhead. The town takes its name from the grey ash trees lining the river road — though locals whisper the name came first from a great fire, not the trees.",
    notes: "Mayor Orvyn Grelt (corrupt, in debt to a thieves' guild). Notable locations: The Ember & Ash Inn, Grunda's Forge, The Temple of the Silver Flame, the Old Gatehouse (abandoned). Weekly market on Thursdays. Thieves' guild presence moderate."
  },
  {
    id: 3, name: "The Hollow Warrens", type: "Dungeon",
    desc: "A network of collapsed tunnels beneath the old city quarter, now inhabited by a goblin clan and worse. The air is wet and cold, smelling of mold and old death. Makeshift bridges of rope and plank cross flooded chambers. Bioluminescent fungi provide dim blue light in deeper sections, casting everything in unsettling shadows.",
    notes: "Three levels. Level 1: Goblin scouts and traps. Level 2: The clan's den, led by Skrix the Shrewd (smarter than he looks). Level 3: Something older and darker that even the goblins avoid. Rumoured to connect to the city sewers."
  },
  {
    id: 4, name: "The Thornwood", type: "Forest",
    desc: "An ancient and reputedly cursed forest east of the trade road. The trees grow unnaturally close, their roots erupting from the soil in gnarled knots that make travel treacherous. Birdsong is absent. Travellers report a persistent feeling of being watched from the moment they cross the treeline.",
    notes: "Home to a reclusive druid circle (potentially hostile, potentially allied). A ruined watchtower at its centre marked on old maps as 'the Shepherd's Eye'. Wolves here are unusual — some appear to understand human speech."
  }
];

function initNPCs() {
  // Only set preloaded defaults if npcs array is empty (cloud state may have already loaded)
  if (!npcs || npcs.length === 0) {
    npcs = [...PRELOADED_NPCS];
  }
  if (!locations || locations.length === 0) {
    locations = [...PRELOADED_LOCATIONS];
  }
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
      <div class="npc-name">${esc(n.name)}</div>
      <div class="npc-role">${esc([n.race, n.role].filter(x => x && x !== 'Unknown').join(', '))}</div>
      <div class="npc-desc">${esc(n.desc || '')}</div>
    </div>`).join('') || '<div class="empty-state" style="grid-column:1/-1;">' + (filter ? 'Nobody matches that.' : 'Nobody here yet.') + '</div>';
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
    <div class="npc-detail-name">${esc(n.name)}</div>
    <div class="dim">${esc([n.race, n.role, n.alignment].filter(x => x && x !== 'Unknown').join(', '))}</div>
    ${n.desc ? `<div class="npc-section-title">What the players see</div><p>${esc(n.desc)}</p>` : ''}
    ${n.personality ? `<div class="npc-section-title">What they want, and what they hide</div><p>${esc(n.personality)}</p>` : ''}
    ${(n.traits || []).length ? `<div class="npc-section-title">Special</div>${n.traits.map(t => `<div class="trait"><span class="trait-name">${esc(t.name)}.</span> ${esc(t.text)}</div>`).join('')}` : ''}
    <div class="npc-section-title">In a fight</div>
    <p>${n.hp || 10} HP, AC ${n.ac || 10}${n.cr && n.cr !== '—' ? ', CR ' + esc(n.cr) : ''}</p>
    ${flat ? '' : `<div class="party-stats-row mt-2">${['str', 'dex', 'con', 'int', 'wis', 'cha'].map(k => `<div class="party-stat"><div class="party-stat-val">${mod(st[k] || 10)}</div><div class="party-stat-lbl">${k.toUpperCase()}</div></div>`).join('')}</div>`}
    ${(n.tags || []).length ? `<div class="mt-2">${n.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
    <div class="modal-btns">
      <button class="btn btn-gold" onclick="closeNPCDetailBtn()">Close</button>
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
  addCreature({ name: n.name, init, hp: n.hp || 10, maxHp: n.hp || 10, ac: n.ac || 10, cr: n.cr, type: side || 'enemy' });
  closeNPCDetailBtn();
  showToast(n.name + ' is in the turn order at ' + init, 'success');
}

function deleteNPC(id) {
  const n = npcs.find(x => x.id === id); if (!n || !confirm('Delete ' + (n.name || 'this person') + '?')) return;
  npcs = npcs.filter(x => x.id !== id);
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
  if (!name) { document.getElementById('anpc-name').focus(); return; }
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
    </div>`).join('') || '<div class="empty-state">' + (filter ? 'No place matches that.' : 'No places yet.') + '</div>';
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
  if (!name) { document.getElementById('aloc-name').focus(); return; }
  let l = locations.find(x => x.id === editingPlace);
  if (!l) { l = { id: uniqueId() }; locations.unshift(l); }
  Object.assign(l, { name, type: v('aloc-type'), desc: v('aloc-desc'), notes: v('aloc-notes') });
  delete l.details; delete l.secret; delete l.hook; // folded into the notes above
  hideAddLocation(); renderLocations();
  if (window.cloudSave) window.cloudSave();
}

function deleteLocation(id) {
  const l = locations.find(x => x.id === id); if (!l || !confirm('Delete ' + (l.name || 'this place') + ' and your notes on it?')) return;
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
