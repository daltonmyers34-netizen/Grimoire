// ============================================================
// AI INTEGRATION (Claude, with an Anthropic or an OpenRouter key)
// ============================================================
// lastGeneratedNPC, lastEncounterData, lastGeneratedLocation declared in app.js

function isOpenRouterKey(key) { return key.indexOf('sk-or-') === 0; }

// Anthropic refuses calls from a web page unless the last header is spelled exactly like this
function anthropicHeaders(key) {
  return {
    'Content-Type': 'application/json',
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true'
  };
}

// Turns a failed reply into something the DM can act on
function aiErrorMessage(who, status, body) {
  var msg = '';
  try { msg = JSON.parse(body).error.message || ''; } catch(e) { msg = String(body || '').slice(0, 200); }
  if (/credit balance/i.test(msg)) return 'Your ' + who + ' account is out of credit. Add some on their billing page, then try again.';
  if (status === 401 && !/cors/i.test(msg)) return who + ' did not accept this key. Copy it again and paste it in with the button.';
  if (status === 402) return 'Your ' + who + ' account is out of credit. Add some, then try again.';
  if (status === 429) return who + ' says too many requests. Wait a minute and try again.';
  if (status >= 500) return who + ' is busy right now. Try again in a minute.';
  return who + ' error ' + status + (msg ? ': ' + msg : '');
}

// The one place that talks to the AI. imageDataUrl is optional.
async function askClaude(prompt, imageDataUrl, maxTokens) {
  var key = window.ANTHROPIC_KEY;
  if (!key) throw new Error('No API key yet. Tap the button in the top bar.');
  var viaOpenRouter = isOpenRouterKey(key);
  var who = viaOpenRouter ? 'OpenRouter' : 'Anthropic';
  var url, headers, model, content = prompt;

  if (viaOpenRouter) {
    url = 'https://openrouter.ai/api/v1/chat/completions';
    headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key };
    model = 'anthropic/claude-haiku-4-5';
    if (imageDataUrl) content = [
      { type: 'text', text: prompt },
      { type: 'image_url', image_url: { url: imageDataUrl } }
    ];
  } else {
    url = 'https://api.anthropic.com/v1/messages';
    headers = anthropicHeaders(key);
    model = 'claude-haiku-4-5-20251001';
    if (imageDataUrl) content = [
      { type: 'image', source: {
        type: 'base64',
        media_type: (imageDataUrl.match(/^data:([^;]+);/) || [])[1] || 'image/jpeg',
        data: imageDataUrl.split(',')[1]
      } },
      { type: 'text', text: prompt }
    ];
  }

  var resp;
  try {
    resp = await fetch(url, {
      method: 'POST', headers: headers, mode: 'cors', credentials: 'omit',
      body: JSON.stringify({ model: model, max_tokens: maxTokens, messages: [{ role: 'user', content: content }] })
    });
  } catch(e) {
    throw new Error('Could not reach ' + who + '. Check your internet, or turn off any ad blocker for this page.');
  }
  var body = await resp.text().catch(function() { return ''; });
  if (!resp.ok) throw new Error(aiErrorMessage(who, resp.status, body));

  var data;
  try { data = JSON.parse(body); } catch(e) { throw new Error('Bad response from ' + who); }
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));

  var choice = (data.choices && data.choices[0]) || {};
  var cutOff = viaOpenRouter ? choice.finish_reason === 'length' : data.stop_reason === 'max_tokens';
  if (cutOff) throw new Error('The AI reply was too long and got cut off. Try again.');
  var text = viaOpenRouter
    ? ((choice.message && choice.message.content) || '')
    : (data.content || []).map(function(b) { return b.text || ''; }).join('');
  if (!text) throw new Error('The AI sent back an empty reply. Try again.');
  return text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
}

function callClaudeAPI(prompt, maxTokens) {
  return askClaude(prompt, null, maxTokens === undefined ? 1500 : maxTokens);
}

// Free check (lists models, runs nothing), so a bad key shows up when it is saved
async function checkAnthropicKey(key) {
  var resp;
  try {
    resp = await fetch('https://api.anthropic.com/v1/models?limit=1', { headers: anthropicHeaders(key), mode: 'cors', credentials: 'omit' });
  } catch(e) { throw new Error('Key saved, but Anthropic could not be reached to check it.'); }
  if (!resp.ok) throw new Error(aiErrorMessage('Anthropic', resp.status, await resp.text().catch(function() { return ''; })));
}

async function generateNPC() {
  const align   = document.getElementById('npc-gen-align').value;
  const race    = document.getElementById('npc-gen-race').value;
  const role    = document.getElementById('npc-gen-role').value;
  const context = document.getElementById('npc-gen-context').value.trim();
  const btn     = document.getElementById('npc-gen-btn');
  const resultDiv = document.getElementById('npc-gen-result');

  btn.disabled = true;
  btn.textContent = 'Writing…';
  resultDiv.style.display = 'block';
  document.getElementById('npc-gen-card').innerHTML = '';

  const alignLabel = {good:'Good/Heroic', neutral:'Neutral/Ambiguous', evil:'Evil/Villainous', any:'Any alignment (surprise me)'}[align] || align;
  const raceLabel  = race === 'any' ? 'any race' : race;
  const roleLabel  = role === 'any' ? 'any role' : role;

  const prompt = `You are a D&D 5e NPC designer. Create a memorable, richly characterized NPC.

Parameters:
- Alignment tendency: ${alignLabel}
- Race: ${raceLabel}
- Role/occupation: ${roleLabel}
- Story context: ${context || 'none — make them broadly useful in a fantasy setting'}

Respond ONLY with a valid JSON object, no markdown fences, no extra text:
{
  "name": "Full NPC Name",
  "race": "Race",
  "role": "Job/Title",
  "alignment": "Full alignment (e.g. Chaotic Neutral)",
  "appearance": "2-3 vivid sentences describing physical appearance, mannerisms, and distinctive features",
  "personality": "2-3 sentences on personality, motivations, and secrets or flaws",
  "hook": "1-2 sentences on how they connect to adventurers or the story",
  "hp": 22,
  "ac": 12,
  "cr": "1/2",
  "stats": {"str":10,"dex":12,"con":11,"int":14,"wis":13,"cha":16},
  "traits": [
    {"name":"Trait Name","text":"What it does mechanically or narratively."}
  ]
}`;

  try {
    const clean = await callClaudeAPI(prompt, 2000);
    const npc = extractJSON(clean);
    lastGeneratedNPC = npc;
    renderGeneratedNPC(npc);
  } catch(e) {
    console.error('NPC generation error:', e);
    document.getElementById('npc-gen-card').innerHTML = `<p class="foe">${esc(e.message)}</p><div class="chips"><button class="btn btn-ghost btn-sm" onclick="generateNPC()">Try again</button><button class="btn btn-ghost btn-sm" onclick="promptAPIKey()">Check the key</button></div>`;
  }

  btn.disabled = false;
  btn.textContent = 'Write another';
}

function renderGeneratedNPC(n) {
  document.getElementById('npc-gen-card').innerHTML = `<div class="written">
    <h2>${esc(n.name)}</h2><div class="dim">${esc([n.race, n.role, n.alignment].filter(Boolean).join(', '))}. ${esc(n.hp)} HP, AC ${esc(n.ac)}, CR ${esc(n.cr)}</div>
    <p>${esc(n.appearance)}</p><p>${esc(n.personality)}</p>${n.hook ? `<p><b>How they come in.</b> ${esc(n.hook)}</p>` : ''}
    ${(n.traits || []).map(t => `<p><b>${esc(t.name)}.</b> ${esc(t.text)}</p>`).join('')}
    <button class="btn btn-gold" onclick="saveGeneratedNPC()">Keep them</button></div>`;
}

function saveGeneratedNPC() {
  const n = lastGeneratedNPC;
  if (!n) return;
  npcs.unshift({ id: uniqueId(), name: n.name, role: n.role, race: n.race, alignment: n.alignment, tags: [], desc: n.appearance,
    personality: [n.personality, n.hook].filter(Boolean).join(' '), hp: parseInt(n.hp) || 10, ac: parseInt(n.ac) || 10, cr: n.cr, traits: n.traits || [], stats: n.stats });
  lastGeneratedNPC = null; toggleFold('npc-gen', false); document.getElementById('npc-gen-result').style.display = 'none';
  renderNPCs(); showToast(n.name + ' is saved', 'success');
  if (window.cloudSave) window.cloudSave();
}

// ============================================================
// CHARACTER SHEET IMPORT (photo or pasted text → filled form)
// ============================================================
function callClaudeVisionAPI(prompt, imageDataUrl, maxTokens) {
  return askClaude(prompt, imageDataUrl, maxTokens === undefined ? 1500 : maxTokens);
}

var SHEET_PARSE_PROMPT =
  'Extract this D&D 5e character sheet into JSON. Reply with ONLY valid JSON, no other text:\n' +
  '{"name":"", "player":"", "cls":"one of Barbarian/Bard/Cleric/Druid/Fighter/Monk/Paladin/Ranger/Rogue/Sorcerer/Warlock/Wizard/Other",' +
  ' "race":"", "level":1, "maxhp":10, "ac":10, "initBonus":0,' +
  ' "str":10,"dex":10,"con":10,"int":10,"wis":10,"cha":10,' +
  ' "skills":{"acrobatics":0,"animal_handling":0,"arcana":0,"athletics":0,"deception":0,"history":0,"insight":0,"intimidation":0,"investigation":0,"medicine":0,"nature":0,"perception":0,"performance":0,"persuasion":0,"religion":0,"sleight_of_hand":0,"stealth":0,"survival":0},' +
  ' "moves":"notable class features, one per line, format: Name — short description",' +
  ' "actions":[{"name":"Longsword","kind":"attack or heal","range":5,"bonus":6,"dice":"1d8+4","damageType":"slashing"}],' +
  ' "speed":30, "resist":[], "immune":[], "vuln":[],' +
  ' "spells":[{"name":"Fireball","level":3,"kind":"save","saveAbility":"dex","dice":"8d6","upcastDice":"1d6","damageType":"fire","range":150,"aoeFt":20,"concentration":false}],' +
  ' "spellSlots":[4,3,0,0,0,0,0,0,0]}\n' +
  'Rules: skills values are 0=untrained, 1=proficient, 2=expertise. spellSlots is max slots per level 1-9 (empty array if not a caster). ' +
  'For actions, extract weapon attacks and healing/damage spells with to-hit bonus, range in feet, damage dice, and damageType (slashing/piercing/bludgeoning/fire/cold/lightning/thunder/poison/acid/necrotic/radiant/force/psychic). ' +
  'A condition-inflicting action may add "applyCondition" (Prone/Poisoned/Restrained/Grappled/Frightened/Paralyzed/Stunned/Blinded), "saveAbility" (str/dex/con/int/wis/cha), "saveDC". ' +
  'resist/immune/vuln: damage types from racial traits or features (e.g. tiefling → resist fire). speed in feet. ' +
  'For spells: kind is save/attack/heal, level 0 = cantrip, aoeFt is blast radius in feet (omit for single-target), upcastDice = extra dice per slot level above base. ' +
  'Omit fields you cannot find rather than guessing wildly.';

// Models sometimes wrap JSON in prose — dig the object out
function extractJSON(raw) {
  try { return JSON.parse(raw); } catch(e) {}
  var start = raw.indexOf('{');
  var end = raw.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(raw.slice(start, end + 1)); } catch(e2) {}
  }
  throw new Error('The AI reply came back garbled. Try again (for a sheet photo, try a clearer one)');
}

function importSheetImage(file) {
  var status = document.getElementById('sheet-import-status');
  if (status) { status.textContent = 'Reading the photo'; }
  var reader = new FileReader();
  reader.onload = function(e) {
    // Downscale big photos so the request stays fast and cheap
    var img = new Image();
    img.onload = async function() {
      var maxDim = 1600;
      var scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      var canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      var dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      try {
        if (status) status.textContent = 'Reading the sheet. This takes about 20 seconds.';
        var raw = await callClaudeVisionAPI(SHEET_PARSE_PROMPT, dataUrl, 3000);
        var parsed = extractJSON(raw);
        prefillCharacterForm(parsed);
        if (status) { status.textContent = 'Filled in. Look it over, then save.'; }
      } catch(err) {
        console.error('Sheet import failed:', err);
        if (status) { status.textContent = err.message; }
      }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

async function importSheetText() {
  var ta = document.getElementById('sheet-import-text');
  var status = document.getElementById('sheet-import-status');
  var text = ta ? ta.value.trim() : '';
  if (!text) { if (status) status.textContent = 'Paste the sheet first'; return; }
  try {
    if (status) { status.textContent = 'Reading the sheet. This takes about 20 seconds.'; }
    var raw = await callClaudeAPI(SHEET_PARSE_PROMPT + '\n\nSHEET TEXT:\n' + text.slice(0, 8000), 3000);
    var parsed = extractJSON(raw);
    prefillCharacterForm(parsed);
    if (status) { status.textContent = 'Filled in. Look it over, then save.'; }
  } catch(err) {
    if (status) { status.textContent = err.message; }
  }
}

function prefillCharacterForm(d) {
  function setVal(id, v) { var el = document.getElementById(id); if (el && v !== undefined && v !== null && v !== '') el.value = v; }
  setVal('pc-name', d.name);
  setVal('pc-player', d.player);
  if (d.cls) setVal('pc-class', d.cls);
  setVal('pc-race', d.race);
  setVal('pc-level', d.level);
  setVal('pc-maxhp', d.maxhp);
  setVal('pc-ac', d.ac);
  setVal('pc-init-bonus', d.initBonus);
  ['str','dex','con','int','wis','cha'].forEach(function(s) { setVal('pc-' + s, d[s]); });
  setVal('pc-speed', d.speed);
  setVal('pc-moves', d.moves);
  // Defenses stash — savePlayer picks these up via window._importedDefenses
  window._importedDefenses = (d.resist || d.immune || d.vuln)
    ? { resist: d.resist || [], immune: d.immune || [], vuln: d.vuln || [] } : null;
  if (d.skills && typeof populateSkillsGrid === 'function') populateSkillsGrid(d.skills);
  if (Array.isArray(d.actions) && typeof populateActionRows === 'function') populateActionRows(d.actions);
  if (Array.isArray(d.spells) && typeof populateSpellRows === 'function') populateSpellRows(d.spells);
  if (Array.isArray(d.spellSlots)) {
    for (var i = 1; i <= 9; i++) {
      var el = document.getElementById('pc-ss-' + i);
      if (el) el.value = d.spellSlots[i - 1] > 0 ? d.spellSlots[i - 1] : '';
    }
  }
}

// ============================================================
// RANDOM ENCOUNTER GENERATOR
// ============================================================
function openEncounterModal() {
  document.getElementById('encounter-modal').classList.add('show');
  ['enc-result', 'enc-load-btn', 'enc-save-btn'].forEach(id => { document.getElementById(id).style.display = 'none'; });
  document.getElementById('enc-generate-btn').textContent = 'Make it';
  document.getElementById('enc-generate-btn').disabled = false;
  if (party.length) {
    document.getElementById('enc-partysize').value = Math.min(8, party.length);
    document.getElementById('enc-level').value = Math.round(party.reduce((n, p) => n + (parseInt(p.level) || 1), 0) / party.length);
  }
  lastEncounterData = null;
}

function closeEncounterModal() {
  document.getElementById('encounter-modal').classList.remove('show');
}

async function generateEncounter() {
  const env       = document.getElementById('enc-environment').value;
  const diff      = document.getElementById('enc-difficulty').value;
  const party     = document.getElementById('enc-partysize').value;
  const level     = document.getElementById('enc-level').value;
  const context   = document.getElementById('enc-context').value.trim();
  const resultEl  = document.getElementById('enc-result');
  const genBtn    = document.getElementById('enc-generate-btn');
  const loadBtn   = document.getElementById('enc-load-btn');

  genBtn.textContent = 'Writing…';
  genBtn.disabled = true;
  loadBtn.style.display = 'none';
  resultEl.style.display = 'block';
  resultEl.innerHTML = '';

  const envLabels = {dungeon:'Dungeon/Cave',forest:'Forest/Wilderness',tavern:'Tavern/Town',road:'Road/Plains',mountain:'Mountain/Hills',swamp:'Swamp/Marsh',underdark:'Underdark',sea:'Sea/Coast',ruins:'Ancient Ruins',castle:'Castle/Keep'};
  const diffLabels = {easy:'Easy',medium:'Medium',hard:'Hard',deadly:'Deadly'};

  const prompt = `You are a D&D 5e encounter designer. Generate a random encounter with the following parameters:
- Environment: ${envLabels[env]}
- Difficulty: ${diffLabels[diff]}
- Party: ${party} players at average level ${level}
- Extra context: ${context || 'none'}

Respond ONLY with a JSON object, no markdown, no explanation. Format:
{
  "title": "Short dramatic encounter title",
  "description": "2-3 sentence scene description for the DM to read",
  "enemies": [
    {"name": "Creature Name", "count": 2, "hp": 15, "ac": 13, "initiative_bonus": 2, "notes": "brief tactic note",
     "resist": ["fire"], "immune": [], "vuln": [],
     "actions": [{"name": "Scimitar", "kind": "attack", "range": 5, "bonus": 4, "dice": "1d6+2", "damageType": "slashing"}]
    }
  ]
}

Rules:
- HP, AC, and initiative_bonus should be D&D 5e appropriate for the level and difficulty
- initiative_bonus is just the modifier (e.g. 2 for +2 Dex), not the rolled result
- count should be a number (how many of this creature)
- Keep it to 1-4 distinct enemy types
- Fit the environment and difficulty appropriately
- notes should be a very short tactic hint (e.g. "focuses on weakest PC", "uses hit and run")
- resist/immune/vuln: damage types per official 5e stat blocks (empty arrays if none). Valid types: slashing, piercing, bludgeoning, fire, cold, lightning, thunder, poison, acid, necrotic, radiant, force, psychic
- actions: the creature's 1-2 main attacks with 5e-accurate to-hit bonus, range in feet, damage dice, and damageType. A condition-inflicting attack may add "applyCondition" (Prone/Poisoned/Restrained/Grappled/Frightened/Paralyzed/Stunned/Blinded), "saveAbility" (str/dex/con/int/wis/cha) and "saveDC"`;

  try {
    const raw = await callClaudeAPI(prompt, 3000);
    const enc = extractJSON(raw);
    lastEncounterData = enc;

    resultEl.innerHTML = `<div class="written"><h2>${esc(enc.title)}</h2><p>${esc(enc.description)}</p>${(enc.enemies || []).map(e => `<p><b>${e.count > 1 ? e.count + ' ' + esc(manyOf(e.name)) : esc(e.name)}.</b> ${e.hp} HP, AC ${e.ac}. ${esc(e.notes || '')}</p>`).join('')}</div>`;
    loadBtn.style.display = 'inline-block';
    var saveEncBtn = document.getElementById('enc-save-btn');
    if (saveEncBtn) saveEncBtn.style.display = 'inline-block';
  } catch(err) {
    resultEl.innerHTML = `<p class="foe mt-3">${esc(err.message)}</p>`;
  }

  genBtn.textContent = lastEncounterData ? 'Make a different one' : 'Try again';
  genBtn.disabled = false;
}

function bringInEncounter(enc) {
  snapshotBeforeAction('bringing in ' + (enc.title || 'that fight'));
  (enc.enemies || []).forEach(e => {
    for (let i = 0; i < (parseInt(e.count) || 1); i++) {
      addCreature({ name: e.name, init: kinInit(e.name, e.initiative_bonus), hp: parseInt(e.hp) || 10, maxHp: parseInt(e.hp) || 10,
        ac: parseInt(e.ac) || 10, type: 'enemy', resist: e.resist || [], immune: e.immune || [], vuln: e.vuln || [], actions: e.actions || [] }, { batch: true });
    }
  });
  finishRosterChange(); playSide('order');
}
function loadEncounterToInitiative() {
  if (!lastEncounterData) return;
  bringInEncounter(lastEncounterData); closeEncounterModal();
}

// ============================================================
// SAVED ENCOUNTERS
// ============================================================
function saveEncounter() {
  if (!lastEncounterData) return;
  savedEncounters.push(Object.assign({}, lastEncounterData, { id: uniqueId(), savedAt: new Date().toISOString() }));
  renderSavedEncounters(); renderPresets(); closeEncounterModal();
  showToast('Saved. It\'s under Add when you want it.', 'success');
  if (window.cloudSave) window.cloudSave();
}

function renderSavedEncounters() {
  var grid = document.getElementById('saved-encounters-grid'); if (!grid) return;
  grid.innerHTML = (savedEncounters || []).map(function(enc, i) {
    return '<div class="preset-card" style="cursor:default;"><div class="preset-card-name">' + esc(enc.title || 'A fight') + '</div><div class="preset-card-meta">' + esc((enc.enemies || []).map(function(e) { return (e.count > 1 ? e.count + ' ' + manyOf(e.name) : e.name); }).join(', ')) + '</div>' +
      '<div class="chips" style="margin-top:8px;"><button class="btn btn-ghost btn-sm" onclick="loadSavedEncounter(' + i + ')">Bring it in</button><button class="btn btn-ghost btn-sm" onclick="deleteSavedEncounter(' + i + ')">Delete</button></div></div>';
  }).join('');
}

function loadSavedEncounter(idx) { if (savedEncounters[idx]) bringInEncounter(savedEncounters[idx]); }

function deleteSavedEncounter(idx) {
  var e = savedEncounters[idx]; if (!e || !isSure('Delete "' + (e.name || e.title || 'this fight') + '"?', 'Delete', function() { deleteSavedEncounter(idx); })) return;
  savedEncounters.splice(idx, 1);
  renderSavedEncounters();
  if (window.cloudSave) window.cloudSave();
}

// ============================================================
// LOCATION GENERATOR
// ============================================================
async function generateLocation() {
  const locType    = document.getElementById('loc-gen-type').value;
  const locMood    = document.getElementById('loc-gen-mood').value;
  const locContext = document.getElementById('loc-gen-context').value.trim();
  const btn        = document.getElementById('loc-gen-btn');
  const resultDiv  = document.getElementById('loc-gen-result');
  const card       = document.getElementById('loc-gen-card');

  btn.disabled = true;
  btn.textContent = 'Writing…';
  resultDiv.style.display = 'block';
  card.innerHTML = '';

  const prompt = `You are a D&D 5e location designer. Create a vivid, memorable location for the DM.

Parameters:
- Type: ${locType}
- Mood/Tone: ${locMood}
- Context: ${locContext || 'general fantasy setting'}

Respond ONLY with valid JSON, no markdown:
{
  "name": "Evocative location name",
  "type": "${locType}",
  "mood": "${locMood}",
  "description": "3-4 sentence atmospheric description the DM can read aloud or paraphrase",
  "details": ["Specific sensory detail 1","Specific sensory detail 2","Specific sensory detail 3"],
  "secret": "One hidden detail, secret, or twist the players might discover",
  "encounter_hook": "One sentence plot or encounter hook tied to this place",
  "npcs": ["Brief NPC who might be here 1", "Brief NPC who might be here 2"]
}`;

  try {
    const clean = await callClaudeAPI(prompt, 2000);
    const loc = extractJSON(clean);
    lastGeneratedLocation = loc;
    renderGeneratedLocation(loc);
  } catch(e) {
    card.innerHTML = `<p class="foe">${esc(e.message)}</p><div class="chips"><button class="btn btn-ghost btn-sm" onclick="generateLocation()">Try again</button><button class="btn btn-ghost btn-sm" onclick="promptAPIKey()">Check the key</button></div>`;
  }
  btn.disabled = false;
  btn.textContent = 'Write another';
}

function renderGeneratedLocation(l) {
  document.getElementById('loc-gen-card').innerHTML = `<div class="written">
    <h2>${esc(l.name)}</h2><p>${esc(l.description)}</p>
    ${(l.details || []).map(d => `<p>${esc(d)}</p>`).join('')}
    ${l.secret ? `<p><b>Secret.</b> ${esc(l.secret)}</p>` : ''}${l.encounter_hook ? `<p><b>Hook.</b> ${esc(l.encounter_hook)}</p>` : ''}
    ${(l.npcs || []).length ? `<p><b>Who's there.</b> ${l.npcs.map(esc).join('. ')}</p>` : ''}
    <button class="btn btn-gold" onclick="saveGeneratedLocation()">Keep it</button></div>`;
}

function saveGeneratedLocation() {
  const l = lastGeneratedLocation;
  if (!l) return;
  locations.unshift({ id: uniqueId(), name: l.name, type: l.type, desc: l.description,
    notes: [(l.details || []).join('\n'), l.secret && 'Secret: ' + l.secret, l.encounter_hook && 'Hook: ' + l.encounter_hook, (l.npcs || []).length && 'Who\'s there: ' + l.npcs.join('. ')].filter(Boolean).join('\n') });
  lastGeneratedLocation = null; toggleFold('loc-gen', false); document.getElementById('loc-gen-result').style.display = 'none';
  renderLocations(); showToast(l.name + ' is saved', 'success');
  if (window.cloudSave) window.cloudSave();
}
