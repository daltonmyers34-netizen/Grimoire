// ============================================================
// PARTY / PLAYER CHARACTERS
// ============================================================

// party array is initialized in app.js

// ══════════════════════════════════════════════════════════════
// SKILLS DATA & HELPERS
// ══════════════════════════════════════════════════════════════
var SKILL_LIST = [
  { key: 'acrobatics',      label: 'Acrobatics',      ability: 'dex' },
  { key: 'animal_handling',  label: 'Animal Handling',  ability: 'wis' },
  { key: 'arcana',          label: 'Arcana',           ability: 'int' },
  { key: 'athletics',       label: 'Athletics',        ability: 'str' },
  { key: 'deception',       label: 'Deception',        ability: 'cha' },
  { key: 'history',         label: 'History',          ability: 'int' },
  { key: 'insight',         label: 'Insight',          ability: 'wis' },
  { key: 'intimidation',    label: 'Intimidation',     ability: 'cha' },
  { key: 'investigation',   label: 'Investigation',    ability: 'int' },
  { key: 'medicine',        label: 'Medicine',         ability: 'wis' },
  { key: 'nature',          label: 'Nature',           ability: 'int' },
  { key: 'perception',      label: 'Perception',       ability: 'wis' },
  { key: 'performance',     label: 'Performance',      ability: 'cha' },
  { key: 'persuasion',      label: 'Persuasion',       ability: 'cha' },
  { key: 'religion',        label: 'Religion',         ability: 'int' },
  { key: 'sleight_of_hand', label: 'Sleight of Hand',  ability: 'dex' },
  { key: 'stealth',         label: 'Stealth',          ability: 'dex' },
  { key: 'survival',        label: 'Survival',         ability: 'wis' }
];

// The boxes on the character sheet for powers the rules act on
var PC_FEATS = { 'pc-feat-rage': 'Rage', 'pc-feat-reckless': 'Reckless Attack', 'pc-feat-surge': 'Action Surge', 'pc-feat-secondwind': 'Second Wind', 'pc-feat-sneak': 'Sneak Attack', 'pc-feat-uncanny': 'Uncanny Dodge', 'pc-feat-smite': 'Divine Smite', 'pc-feat-bardic': 'Bardic Inspiration', 'pc-feat-extraattack': 'Extra Attack' };
var _skillValues = {};

function buildSkillsGrid() {
  var grid = document.getElementById('pc-skills-grid');
  if (!grid) return;
  grid.innerHTML = SKILL_LIST.map(function(sk) {
    var v = _skillValues[sk.key] || 0;
    return '<button type="button" class="skill-pick' + (v ? ' on' : '') + '" onclick="cycleSkill(\'' + sk.key + '\')"><span>' + sk.label + '</span><b>' + ['', 'Trained', 'Expert'][v] + '</b></button>';
  }).join('');
}

function cycleSkill(key) {
  var cur = _skillValues[key] || 0;
  _skillValues[key] = (cur + 1) % 3;
  buildSkillsGrid();
}

function resetAllSkills() {
  _skillValues = {};
  buildSkillsGrid();
}

function collectSkillsFromGrid() {
  var skills = {};
  var hasAny = false;
  SKILL_LIST.forEach(function(sk) {
    var val = _skillValues[sk.key] || 0;
    skills[sk.key] = val;
    if (val > 0) hasAny = true;
  });
  return hasAny ? skills : {};
}

function populateSkillsGrid(skills) {
  _skillValues = {};
  if (skills) {
    SKILL_LIST.forEach(function(sk) {
      _skillValues[sk.key] = skills[sk.key] || 0;
    });
  }
  buildSkillsGrid();
}


function getProfBonus(level) {
  if (level >= 17) return 6;
  if (level >= 13) return 5;
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
}

// "Athletics +6, Perception +4": what they're trained in, best first
function skillLine(pc) {
  var extra = equipmentMods(pc).skills || {}, prof = getProfBonus(pc.level || 1);
  return SKILL_LIST.map(function(s) {
    var rank = skillRank(pc, s.key), item = (extra[s.key] || 0) + (extra.all || 0);
    return rank || item ? { n: s.label, b: Math.floor((effectiveAbility(pc, s.ability) - 10) / 2) + prof * rank + item } : null;
  }).filter(Boolean).sort(function(a, b) { return b.b - a.b; }).map(function(s) { return '<span style="white-space:nowrap;">' + s.n + ' <b>' + (s.b >= 0 ? '+' : '−') + Math.abs(s.b) + '</b></span>'; }).join(', ');
}

function savePartyStorage() {
  localStorage.setItem('dm_party', JSON.stringify(party));
  if (window.cloudSave) window.cloudSave();
}

function useSpellSlot(pcId, slotIdx) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc || !pc.spellSlots || !pc.spellSlots[slotIdx]) return;
  var slot = pc.spellSlots[slotIdx];
  if (slot.used >= slot.max) return;
  slot.used++;
  savePartyStorage();
  renderParty();
}

function restoreSpellSlot(pcId, slotIdx) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc || !pc.spellSlots || !pc.spellSlots[slotIdx]) return;
  var slot = pc.spellSlots[slotIdx];
  if (slot.used <= 0) return;
  slot.used--;
  savePartyStorage();
  renderParty();
}

function restoreAllSlots(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc || !pc.spellSlots) return;
  pc.spellSlots.forEach(function(s) { s.used = 0; });
  savePartyStorage();
  renderParty();
  showToast(pc.name + ' has all their spell slots back', 'success');
}

function autoFillSpellSlots() {
  var cls = document.getElementById('pc-class').value, level = parseInt(document.getElementById('pc-level').value) || 1, also = readSecond(), them = { cls: cls, level: level, also: also };
  halves(them).reduce(function(l, h) { return l.concat(engineFeatures(h.cls, h.level)); }, []).forEach(function(f) { Object.keys(PC_FEATS).forEach(function(id) { if (PC_FEATS[id] === f) document.getElementById(id).checked = true; }); });
  var slots = heroSlots(them);
  for (var i = 1; i <= 9; i++) {
    var el = document.getElementById('pc-ss-' + i);
    if (!el) continue;
    var slot = slots ? slots[i - 1] : null;
    el.value = slot && slot.max ? slot.max : '';
  }
}

// The second class on the sheet: how many of the levels above are in it
function readSecond() {
  var v = function(k) { return document.getElementById('pc-also' + k).value; }, lv = Math.min(parseInt(v('-lv'), 10) || 0, (parseInt(document.getElementById('pc-level').value, 10) || 1) - 1);
  return v('') && v('') !== document.getElementById('pc-class').value && lv > 0 ? { cls: v(''), lv: lv, sub: v('-sub').trim() } : null;
}
// The paths of the class picked on the sheet, to choose from while typing
function pathOptions(cls) { return pathChoices(cls).map(function(p) { return '<option value="' + esc(p.name) + '">' + esc(p.say) + '</option>'; }).join(''); }
function listPaths() { document.getElementById('pc-paths').innerHTML = pathOptions(document.getElementById('pc-class').value); document.getElementById('pc-also-paths').innerHTML = pathOptions(document.getElementById('pc-also').value); }
function showSecond(a) { a = a || {}; document.getElementById('pc-also').value = a.cls || ''; document.getElementById('pc-also-lv').value = a.lv || 1; document.getElementById('pc-also-sub').value = a.sub || ''; document.getElementById('pc-second').open = !!a.cls; }

function togglePartyInspiration(id) {
  var pc = party.find(function(p) { return p.id === id; });
  if (!pc) return;
  pc.inspiration = (parseInt(pc.inspiration) || 0) + 1;
  var c = (typeof combatants !== 'undefined') && combatants.find(function(x) { return x.name === pc.name && x.type === 'ally'; });
  if (c) { c.inspiration = pc.inspiration; if (typeof renderCombatants === 'function') renderCombatants(); if (typeof syncCombatState === 'function') syncCombatState(); }
  savePartyStorage();
  renderParty();
  showToast(pc.name + ' has Inspiration' + (pc.inspiration > 1 ? ' (' + pc.inspiration + ')' : ''), 'success');
}

// ══════════════════════════════════════════════════════════════
// PLAYER VIEW
// ══════════════════════════════════════════════════════════════
function openPlayerView() {
  if (!window.__fbUid) { showToast('Sign in first', 'warn'); return; }
  var link = location.origin + location.pathname.replace(/\/[^\/]*$/, '/') + 'player-view.html?dm=' + window.__fbUid;
  popup('pv-link-modal', 470, 2500, '<h3>Invite players</h3><div id="pv-qr" role="img" aria-label="Code to scan with a phone"></div><p style="text-align:center;">Point a phone camera at this, or send the link.</p>' + (hereHeroes().length ? '<p class="note" id="here-says" role="status" style="text-align:center;">' + esc(hereSays()) + '</p>' + cantLine() : '') +
    '<div class="fold-row mt-3"><input id="pv-link-input" readonly aria-label="The link" value="' + esc(link) + '" onclick="this.select()"><button class="btn btn-gold" onclick="copyInvite(this)">Copy</button></div>' +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="window.open(document.getElementById(\'pv-link-input\').value)">See what they see</button>' +
    '<button class="btn btn-ghost" title="For one shared tablet: it follows whoever\'s turn it is" onclick="window.open(document.getElementById(\'pv-link-input\').value+\'&table=1\')">One shared tablet</button><span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'pv-link-modal\')">Close</button></div>');
  var draw = function() { var box = document.getElementById('pv-qr'); if (!box) return; var q = qrcode(0, 'M'); q.addData(link); q.make(); box.innerHTML = q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }); };
  if (window.qrcode) return draw();
  var sc = document.createElement('script'); sc.src = 'vendor/qrcode.js'; sc.onload = draw; sc.onerror = function() { var b = document.getElementById('pv-qr'); if (b) b.remove(); }; document.head.appendChild(sc);
}
function copyInvite(btn) {
  var el = document.getElementById('pv-link-input'), done = function() { btn.textContent = 'Copied'; };
  if (navigator.clipboard) navigator.clipboard.writeText(el.value).then(done, function() { el.select(); }); else { el.select(); document.execCommand('copy'); done(); }
}


function sendPlayerMessage(pcId, fresh) { // `fresh`: an answer, so it starts empty
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc) return;
  if (!window.pvMessages) window.pvMessages = {};
  askText('Message to ' + pc.name, { long: true, ok: 'Send', value: fresh ? '' : window.pvMessages[pcId] || '', note: 'Only they see it. Send it empty to take the last one back.' }, function(msg) {
    window.pvMessages[pcId] = msg && msg === window.pvMessages[pcId] ? msg + '\u200b' : msg; if (fresh === true || msg) whisperSeen(pcId);
    if (window.cloudSaveNow) window.cloudSaveNow();
    showToast(msg ? 'Sent to ' + pc.name : 'Message taken back', 'success');
  });
}

function sendPartyMessage() {
  askText('Message to everyone', { long: true, ok: 'Send', value: window.pvPartyMessage || '', note: 'Send it empty to take the last one back.' }, function(msg) {
    window.pvPartyMessage = msg;
    if (window.cloudSaveNow) window.cloudSaveNow();
    showToast(msg ? 'Sent to everyone' : 'Message taken back', 'success');
  });
}

// Rage, Ki, Hit Dice…: what a hero has left, and the DM can tap one back
function heroPips(pc) {
  var list = limitedPowers(pc).filter(function(p) { return p.max < 99; }); if (!list.length) return '';
  return '<div class="pc-sec">' + list.map(function(p) {
    var go = function(n) { return ' onclick="tapPower(' + pc.id + ',\'' + p.key + '\',' + n + ')"'; };
    return '<div class="slot-row"><span class="grow">' + esc(p.name) + '</span>' + (p.max > 6 ? '<span>' + p.left + ' of ' + p.max + '</span><button class="btn btn-ghost btn-sm" aria-label="Use one ' + esc(p.name) + '"' + go(1) + '>−</button><button class="btn btn-ghost btn-sm" aria-label="Give one ' + esc(p.name) + ' back"' + go(-1) + '>+</button>' :
      Array.from({ length: p.max }, function(_, k) { var used = k >= p.left; return '<button class="slot-pip' + (used ? ' used' : '') + '" aria-label="' + (used ? 'Give back' : 'Use') + ' ' + esc(p.name) + '"' + go(used ? -1 : 1) + '></button>'; }).join('')) + '</div>';
  }).join('') + '</div>';
}
function tapPower(id, key, n) {
  var pc = party.find(function(p) { return p.id === id; }); if (!pc) return;
  spendUse(pc, key, n); savePartyStorage(); renderParty(); if (window.cloudSave) window.cloudSave();
}
function renderParty() {
  if (!combatants.length && document.getElementById('combatant-list')) renderCombatants(); // the empty Play screen offers the next step
  heroFaces();
  var grid = document.getElementById('party-grid'); if (!grid) return;
  if (!party.length) {
    grid.innerHTML = '<div class="party-empty">No heroes yet. Add one here, or invite the players and let them make their own on their phones.<div class="chips" style="justify-content:center;margin-top:16px;"><button class="btn btn-gold" onclick="addCharacter()">Add a character</button><button class="btn btn-ghost" onclick="openPlayerView()">Invite players</button></div></div>';
    return;
  }
  var fmt = function(n) { return n >= 0 ? '+' + n : '−' + Math.abs(n); }, nth = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'];
  grid.innerHTML = party.map(function(pc) {
    var cardBtn = function(b) { return '<button class="btn btn-ghost btn-sm" onclick="' + b[0] + '(' + pc.id + ')">' + b[1] + '</button>'; }, n = heroNumbers(pc);
    var face = pc.portrait || pc.avatarFace, insp = parseInt(pc.inspiration) || 0, id = pc.id, skills = skillLine(pc);
    var hp = typeof pc.currentHp === 'number' ? pc.currentHp : pc.maxhp, moves = (pc.moves || '').split('\n').filter(Boolean), slots = pc.spellSlots || [];
    return '<div class="party-card">' +
      '<div class="pc-head"><div class="pc-face"' + (face ? ' style="background-image:url(\'' + esc(face) + '\')"' : '') + '>' + (face ? '' : esc((pc.name || '?').charAt(0))) + '</div><div><div class="party-card-name">' + esc(pc.name) + '</div><div class="party-card-class">Level ' + esc(pc.level) + ' ' + esc([pc.race, classSays(pc)].filter(Boolean).join(' ')) + (pc.player ? ', ' + esc(pc.player) : '') + '</div></div></div>' +
      (pc.dead ? '<div class="pc-sec" style="color:var(--foe);display:flex;align-items:center;gap:12px;"><span class="grow"><b>Dead.</b> ' + (pc.dead.by ? 'Killed by ' + esc(pc.dead.by) : '') + '</span><button class="btn btn-ghost btn-sm" onclick="askBack(' + id + ')">What now?</button></div>' : '') +
      (pc.missing && !pc.dead ? '<div class="pc-sec" style="display:flex;align-items:center;gap:12px;"><span class="grow">Not here tonight</span><button class="btn btn-ghost btn-sm" onclick="heroMissing(' + id + ')">Here now</button></div>' : '') +
      '<div class="pc-vitals"><span><b>' + hp + '</b>of ' + pc.maxhp + ' HP</span>' + (pc.shape ? '<span><b>' + pc.shape.hp + '</b>HP as ' + esc(anA(pc.shape.name)) + '</span>' : '') + '<span>AC <b>' + effectiveAC(pc) + '</b></span>' + (n.spellDC ? '<span>Spell save <b>' + n.spellDC + '</b></span>' : '') + '<span><b>' + (pc.gold || 0) + '</b>gold</span>' + (insp ? '<span><b>' + insp + '</b>inspiration</span>' : '') + '</div>' +
      '<div class="party-stats-row">' + ['str', 'dex', 'con', 'int', 'wis', 'cha'].map(function(k) { return '<div class="party-stat"><div class="party-stat-val">' + fmt(Math.floor((effectiveAbility(pc, k) - 10) / 2)) + '</div><div class="party-stat-lbl">' + k.toUpperCase() + '</div></div>'; }).join('') + '</div>' +
      '<div class="pc-sec">Passive Perception <b>' + (10 + n.check.perception) + '</b>' + (skills ? '<br>' + skills : '') + '</div>' +
      (moves.length ? '<details class="pc-sec"><summary>' + moves.length + (moves.length === 1 ? ' ability' : ' abilities') + '</summary>' + moves.map(function(m) { var i = m.indexOf('—'); return '<div style="margin-top:4px;">' + (i > 0 ? '<b>' + esc(m.slice(0, i).trim()) + '.</b> ' + esc(m.slice(i + 1).trim()) : esc(m)) + '</div>'; }).join('') + '</details>' : '') +
      (slots.length ? '<div class="pc-sec"><div style="display:flex;justify-content:space-between;align-items:center;"><b>Spell slots</b><button class="link" onclick="restoreAllSlots(' + id + ')">Refill</button></div>' + slots.map(function(s, i) { if (!s.max) return '';
        var left = s.max - s.used;
        return s.max ? '<div class="slot-row"><span>' + nth[i] + '</span>' + Array.from({ length: s.max }, function(_, k) { var used = k >= left; return '<button class="slot-pip' + (used ? ' used' : '') + '" aria-label="' + (used ? 'Give back' : 'Use') + ' a ' + nth[i] + ' level slot" onclick="' + (used ? 'restoreSpellSlot' : 'useSpellSlot') + '(' + id + ',' + i + ')"></button>'; }).join('') + '</div>' : '';
      }).join('') + '</div>' : '') +
      heroPips(pc) +
      '<div class="pc-btns">' + (canLevelUp(pc) ? '<button class="btn btn-gold btn-sm" onclick="levelUp(' + id + ')">Level up</button>' : '') +
        [['editPlayer', 'Sheet'], ['openInventoryModal', 'Bag'], ['sendPlayerMessage', 'Message'], ['togglePartyInspiration', 'Inspire']].map(cardBtn).join('') +
        '<button class="btn btn-ghost btn-sm" onclick="this.hidden=true;this.nextSibling.hidden=false">More</button><span class="pc-more" hidden>' +
        [['openGifts', 'Feats and gifts'], ['openPets', 'Companions'], ['designHero', '3D look'], pc.dead || pc.missing ? 0 : ['sitOut', 'Not here tonight'], canLevelUp(pc) ? 0 : ['levelUp', 'Level up'], combatants.some(function(c) { return c.type === 'ally' && c.name === pc.name; }) || pc.missing ? 0 : ['addPCToInitiative', 'Add to the fight'], ['deletePlayer', 'Remove']].filter(Boolean).map(cardBtn).join('') + '</span>' +
      '</div></div>';
  }).join('');
}

function sitOut(id) { heroMissing(id, true); }
// Players design their own look on their phones; the DM can change anyone's from here
function designHero(id) {
  var pc = party.find(function(p) { return p.id === id; }); if (!pc) return;
  import('./world3d/creator.js').then(function(m) {
    return m.openCreator({ pc: Object.assign({}, pc, { heldWeapon: typeof heldWeapon === 'function' ? heldWeapon(pc) : '' }), onSave: function(av, face) { var now = party.find(function(p) { return p.id === id; }); if (now) setHeroLook(now, av, face); } });
  }).catch(function(e) { console.error(e); showToast("Couldn't open the 3D look editor. Check your connection.", 'warn'); });
}

function setPcPortrait(file) {
  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      var size = 128;
      var cv = document.createElement('canvas');
      cv.width = size; cv.height = size;
      var ctx = cv.getContext('2d');
      // center-crop to square
      var m = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
      window._pendingPortrait = cv.toDataURL('image/jpeg', 0.82);
      var prev = document.getElementById('pc-portrait-preview');
      if (prev) { prev.src = window._pendingPortrait; prev.style.display = 'block'; }
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// Character modal is tabbed (Basics / Combat / Skills) — fields stay in the
// DOM either way, so save/populate never care which tab is showing.
function pmSwitchTab(name) {
  ['basics', 'combat', 'skills'].forEach(function(t) {
    var pane = document.getElementById('pm-tab-' + t);
    if (pane) pane.style.display = t === name ? '' : 'none';
    var btn = document.getElementById('pm-tabbtn-' + t);
    if (btn) btn.classList.toggle('active', t === name);
  });
}

// The quick way in: the same step by step maker the players get
function addCharacter() {
  var lv = party.length ? Math.round(party.reduce(function(n, p) { return n + (parseInt(p.level) || 1); }, 0) / party.length) : 1;
  openHeroMaker({ dm: true, level: lv, names: party.map(function(p) { return p.name; }), onSheet: openAddPlayerModal, onDone: function(ch) {
    var pc = buildHero(ch); party.push(pc); savePartyStorage(); renderParty(); renderCombatants(); showToast(pc.name + ' is in the party', 'success'); if (window.cloudSaveNow) window.cloudSaveNow();
  } });
}
function openAddPlayerModal() {
  document.getElementById('pc-gifts-row').hidden = true; pmSwitchTab('basics');
  document.getElementById('player-modal-title').textContent = 'New character';
  document.getElementById('edit-player-id').value = '';
  ['name','player','race','moves'].forEach(function(f) { document.getElementById('pc-' + f).value = ''; });
  for (var i = 1; i <= 9; i++) { var el = document.getElementById('pc-ss-' + i); if (el) el.value = ''; }
  document.getElementById('pc-class').value = 'Fighter';
  document.getElementById('pc-level').value = 1;
  document.getElementById('pc-maxhp').value = '';
  document.getElementById('pc-acauto').checked = true; document.getElementById('pc-ac').value = ''; document.getElementById('pc-sub').value = ''; showSecond(null); acAutoChanged();
  document.getElementById('pc-init-bonus').value = 0;
  var spReset = document.getElementById('pc-speed'); if (spReset) spReset.value = 30;
  ['str','dex','con','int','wis','cha'].forEach(function(s) { document.getElementById('pc-' + s).value = 10; });
  populateSkillsGrid({});
  populateActionRows([]);
  populateSpellRows([]);
  window._pendingPortrait = undefined;
  var pp0 = document.getElementById('pc-portrait-preview'); if (pp0) pp0.style.display = 'none';
  Object.keys(PC_FEATS).forEach(function(id) {
    var el = document.getElementById(id); if (el) el.checked = false;
  });
  document.getElementById('player-modal').classList.add('show');
}

// ─── Structured combat actions ───────────────────────────────
var ACTION_DMG_TYPES = ['slashing','piercing','bludgeoning','fire','cold','lightning','thunder','poison','acid','necrotic','radiant','force','psychic'];
var ACTION_CONDITIONS = ['Prone','Poisoned','Blinded','Restrained','Grappled','Paralyzed','Stunned','Frightened','Incapacitated'];

function rowOpts(list, sel, none) {
  return (none !== undefined ? '<option value="">' + none + '</option>' : '') + list.map(function(o) { o = Array.isArray(o) ? o : [o, o.charAt(0).toUpperCase() + o.slice(1)]; return '<option value="' + o[0] + '"' + (String(sel) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
}
function abilOpts() { return Object.keys(ABILITY).map(function(k) { return [k, ABILITY[k]]; }); }
function rowField(label, html, grow) { return '<label class="rf" style="flex:' + (grow || 1) + ' 1 ' + (grow > 1 ? 150 : 92) + 'px;"><span>' + label + '</span>' + html + '</label>'; }
function addActionRow(a) {
  a = a || {};
  var list = document.getElementById('pc-actions-list'), v = function(x) { return x === undefined || x === null ? '' : esc(String(x)); };
  if (!list) return;
  var row = document.createElement('div');
  row.className = 'pc-action-row sheet-row';
  row.innerHTML = '<div class="fold-row">' + rowField('Name', '<input class="pa-name" value="' + v(a.name) + '" oninput="autoInferActionType(this)">', 2) +
      rowField('To hit', '<input class="pa-bonus" type="number" value="' + v(a.bonus) + '">') + rowField('Dice', '<input class="pa-dice" placeholder="1d8+4" value="' + v(a.dice) + '">') +
      rowField('Damage', '<select class="pa-dmgtype">' + rowOpts(ACTION_DMG_TYPES, a.damageType, 'Any') + '</select>') + rowField('Reach, ft', '<input class="pa-range" type="number" value="' + v(a.range || 5) + '">') +
      '<button type="button" class="x" aria-label="Remove this attack" onclick="this.closest(\'.pc-action-row\').remove()">✕</button></div>' +
    '<details' + (a.kind === 'heal' || a.cost === 'bonus' || a.applyCondition ? ' open' : '') + '><summary>More</summary><div class="fold-row">' +
      rowField('It', '<select class="pa-kind">' + rowOpts([['attack', 'Attacks'], ['heal', 'Heals']], a.kind || 'attack') + '</select>') + rowField('Costs', '<select class="pa-cost">' + rowOpts([['action', 'An action'], ['bonus', 'A bonus action']], a.cost || 'action') + '</select>') +
      rowField('On a hit, causes', '<select class="pa-condition">' + rowOpts(ACTION_CONDITIONS, a.applyCondition, 'Nothing') + '</select>') + rowField('Unless they save', '<select class="pa-saveability">' + rowOpts(abilOpts(), a.saveAbility, 'No save') + '</select>') + rowField('DC', '<input class="pa-savedc" type="number" value="' + v(a.saveDC) + '">') + '</div></details>';
  list.appendChild(row);
  if (!a.name) row.querySelector('input').focus();
}

function populateActionRows(actions) {
  var list = document.getElementById('pc-actions-list');
  if (!list) return;
  list.innerHTML = '';
  (actions || []).forEach(function(a) { addActionRow(a); });
}


function autoInferActionType(nameInput) {
  var row = nameInput.closest('.pc-action-row');
  if (!row) return;
  var sel = row.querySelector('.pa-dmgtype');
  if (!sel || sel.value) return; // don't override an explicit choice
  if (typeof inferDamageType !== 'function') return;
  var t = inferDamageType(nameInput.value);
  if (t) sel.value = t;
}

function collectActions() {
  var out = [];
  document.querySelectorAll('#pc-actions-list .pc-action-row').forEach(function(row) {
    var name = row.querySelector('.pa-name').value.trim();
    if (!name) return;
    var a = {
      name: name,
      kind: row.querySelector('.pa-kind').value,
      range: parseInt(row.querySelector('.pa-range').value) || 5,
      bonus: parseInt(row.querySelector('.pa-bonus').value) || 0,
      dice: row.querySelector('.pa-dice').value.trim() || '1d6'
    };
    var dt = row.querySelector('.pa-dmgtype');
    if (dt && dt.value) a.damageType = dt.value;
    else if (a.kind === 'attack' && typeof inferDamageType === 'function') {
      var inferred = inferDamageType(name);
      if (inferred) a.damageType = inferred;
    }
    var cond = row.querySelector('.pa-condition'); if (cond && cond.value) a.applyCondition = cond.value;
    var sa = row.querySelector('.pa-saveability'); if (sa && sa.value) a.saveAbility = sa.value;
    var dc = row.querySelector('.pa-savedc'); if (dc && dc.value) a.saveDC = parseInt(dc.value) || 0;
    var pcost = row.querySelector('.pa-cost'); if (pcost && pcost.value === 'bonus') a.cost = 'bonus';
    out.push(a);
  });
  return out;
}

var HIT_DIE = { Barbarian: 12, Fighter: 10, Paladin: 10, Ranger: 10, Sorcerer: 6, Wizard: 6 };
function levelUp(id, cls) {
  var pc = party.find(function(p) { return p.id === id; }); if (!pc) return;
  var old = document.getElementById('levelup-modal'); if (old) old.remove();
  var a = levelAsks(pc, cls), lv = a.level, die = HIT_DIE[a.cls] || 8, more = pc.also && pc.also.cls ? [pc.also.cls] : CLASSES[pc.cls] ? Object.keys(CLASSES).filter(function(c) { return c !== pc.cls; }) : [], con = Math.floor(((pc.con || 10) - 10) / 2), m = document.createElement('div');
  m.id = 'levelup-modal'; m.className = 'modal-overlay show'; m.style.zIndex = '2500';
  m.innerHTML = '<div class="modal" style="width:420px;"><h3>' + esc(pc.name) + ', level ' + lv + '</h3>' +
    (more.length ? '<div class="field-group"><label for="lu-cls">In which class?</label><select id="lu-cls" onchange="levelUp(' + id + ',this.value)">' + [pc.cls].concat(more).map(function(c) { var n = classLv(pc, c); return '<option value="' + c + '"' + (c === a.cls ? ' selected' : '') + '>' + c + (n ? ', now ' + n : ', as a second class' + (canLearn(pc, c) ? '' : ' (their scores are too low by the book)')) + '</option>'; }).join('') + '</select></div>' : '') +
    '<div class="field-group mt-3"><label for="lu-hproll">' + (pc.player ? esc(pc.player) + ' rolls' : 'Roll') + ' a d' + die + ' for HP. Constitution (' + (con >= 0 ? '+' : '−') + Math.abs(con) + ') is added for you.</label>' +
    '<div class="fold-row"><input id="lu-hproll" type="number" min="1" max="' + die + '" inputmode="numeric" style="font-size:22px;text-align:center;"><button class="btn btn-ghost" onclick="document.getElementById(\'lu-hproll\').value=' + (die / 2 + 1) + '">Take the average, ' + (die / 2 + 1) + '</button></div></div>' +
    (a.sub ? '<div class="field-group mt-3"><label for="lu-sub">' + esc(a.sub) + '</label><input id="lu-sub" maxlength="40" list="lu-subs" autocomplete="off" placeholder="' + esc(a.known) + ', or any other"><datalist id="lu-subs">' + pathOptions(a.cls) + '</datalist></div>' : '') +
    (a.styles.length ? luPick('style', 'Fighting style', a.styles, function(k) { return k + ': ' + low(FIGHT_STYLES[k].charAt(0)) + FIGHT_STYLES[k].slice(1); }) : '') + (a.skill.length ? luPick('skill', 'A new skill', a.skill, function(k) { return cap(k.replace(/_/g, ' ')); }) : '') +
    '<details class="mt-3"' + (a.raise ? ' open' : '') + '><summary>Raise an ability score</summary><div class="grid-3 mt-2" style="gap:8px;">' +
    ['str', 'dex', 'con', 'int', 'wis', 'cha'].map(function(k) { return '<div class="field-group"><label for="lu-' + k + '">' + ABILITY[k] + '</label><input id="lu-' + k + '" type="number" min="1" max="30" value="' + (pc[k] || 10) + '"></div>'; }).join('') + '</div></details>' +
    '<label class="st-check mt-3"><input type="checkbox" id="lu-feat"> Give them a feat after this</label>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="commitLevelUp(' + id + ')">Level up</button><button class="btn btn-ghost" onclick="document.getElementById(\'levelup-modal\').remove()">Not yet</button></div></div>';
  document.body.appendChild(m); document.getElementById('lu-hproll').focus();
}

function luPick(id, name, list, say) { return '<div class="field-group mt-3"><label for="lu-' + id + '">' + name + '</label><select id="lu-' + id + '"><option value="">Later</option>' + list.map(function(k) { return '<option value="' + esc(k) + '">' + esc(say(k)) + '</option>'; }).join('') + '</select></div>'; }
function commitLevelUp(id) {
  var pc = party.find(function(p) { return p.id === id; }), el = document.getElementById('lu-hproll'); if (!pc || !el) return;
  var cls = (document.getElementById('lu-cls') || {}).value || pc.cls, die = HIT_DIE[cls] || 8, roll = parseInt(el.value), set = {};
  if (!(roll >= 1 && roll <= die)) { el.focus(); showToast('Type the d' + die + ' first, or take the average', 'info'); return; }
  ['str', 'dex', 'con', 'int', 'wis', 'cha'].forEach(function(k) { var v = parseInt(document.getElementById('lu-' + k).value); if (v > 0) set[k] = v; });
  var val = function(k) { return ((document.getElementById('lu-' + k) || {}).value || '').trim(); }, feat = document.getElementById('lu-feat').checked, sub = val('sub'), style = val('style'), skill = val('skill'); shut('levelup-modal'); applyLevel(pc, { roll: roll, set: set, cls: cls, sub: sub, style: style, skill: skill }); if (feat) openGifts(id);
}
// One more level, by whoever filled it in. o: { cls, roll, set: {str: 16}, sub, style, skill, twice: [skill] }
function applyLevel(pc, o) {
  snapshotBeforeAction(pc.name + '\'s new level');
  var mod = function(v) { return Math.floor(((v || 10) - 10) / 2); }, was = mod(pc.con), lv = (parseInt(pc.level) || 1) + 1;
  Object.assign(pc, o.set || {});
  pc.features = pc.features || []; if (o.style && pc.features.indexOf(o.style) < 0) pc.features.push(o.style);
  pc.skills = pc.skills || {}; (o.twice || []).forEach(function(k) { pc.skills[k] = 2; }); if (o.skill) pc.skills[o.skill] = 1;
  // A better Constitution counts for every level already gained
  var gain = Math.max(1, o.roll + mod(pc.con)) + (knows(pc, 'Dwarven Toughness') ? 1 : 0) + (knows(pc, 'Draconic Resilience') ? 1 : 0) + giftSum(pc, 'hpEach') + (mod(pc.con) - was) * (lv - 1);
  var cls = o.cls || pc.cls, next = grown(pc, cls), at = classLv(next, cls), second = cls !== pc.cls; if (o.sub) { if (second) next.also.sub = o.sub; else pc.sub = next.sub = o.sub; }
  var news = heroPowers(next).filter(function(p) { return !heroPowers(pc).some(function(q) { return q.name === p.name; }); }).map(function(p) { return p.name; });
  engineFeatures(cls, at).forEach(function(f) { if (engineFeatures(cls, at - 1).indexOf(f) < 0 && pc.features.indexOf(f) < 0) pc.features.push(f); });
  if (cls === 'Barbarian' && at === 5 || cls === 'Monk' && at === 2) pc.speed = (parseInt(pc.speed) || 30) + 10; if (cls === 'Monk' && at > 2 && at % 4 === 2) pc.speed = (parseInt(pc.speed) || 30) + 5;
  pc.level = lv; if (second) pc.also = next.also; pc.xp = heroXP(pc);
  pc.maxhp = (parseInt(pc.maxhp) || 10) + gain;
  if (typeof pc.currentHp === 'number' && pc.currentHp > 0) pc.currentHp += gain;
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; });
  if (c) { c.maxHp += gain; if (c.hp > 0) c.hp += gain; }
  if (o.feat) giveGift(pc, makeFeat(pc, o.feat));
  // New spell slots by the book; anything the DM set higher stays
  var pact = pc.also ? classLv(pc, 'Warlock') : pc.cls === 'Warlock', book = heroSlots(pc) || [], slots = ''; if (!(pc.spellSlots || []).length) { if (!book.some(function(s) { return s.max > 0; }) || !pc.acAuto) book = null; pc.spellSlots = pc.spellSlots || []; }
  if (book && !pact) book.forEach(function(s, i) {
    var have = pc.spellSlots[i];
    if (!have) { pc.spellSlots[i] = s; slots = ' and new spell slots'; } else if (s.max > have.max) { have.max = s.max; slots = ' and new spell slots'; }
  });
  else if (book && pc.also) { pc.spellSlots = book.map(function(s, i) { return { max: s.max, used: Math.min(s.max, (pc.spellSlots[i] || {}).used || 0) }; }); }
  else if (book) { var used = pc.spellSlots.reduce(function(n, s) { return n + (s.used || 0); }, 0); pc.spellSlots = book; var top = book[book.length - 1]; top.used = Math.min(top.max, used); }
  recomputePcCombat(pc); savePartyStorage(); renderParty(); renderXP(); renderCombatants();
  logCombat(pc.name + ' reached level ' + lv, 'round');
  showToast(pc.name + ' is level ' + lv + ', with ' + gain + ' more HP' + slots + (news.length ? '. New: ' + news.join(', ') : ''), 'success');
  if (window.cloudSaveNow) window.cloudSaveNow();
}
// The player did it on their phone. Everything is checked again here
function processPlayerLevelUp(req) {
  var pc = party.find(function(p) { return p.id === req.pcId; }); if (!pc || !canLevelUp(pc)) return;
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; });
  if (combatActive && c) { rejectPlayer(c, 'Level up after the fight'); return; }
  var into = String(req.cls || pc.cls), a = levelAsks(pc, into === pc.cls || secondClasses(pc).indexOf(into) >= 0 ? into : pc.cls), set = {}, left = 2;
  if (a.raise) Object.keys(ABILITY).forEach(function(k) { var n = Math.max(0, Math.min(left, parseInt((req.raise || {})[k]) || 0)), v = parseInt(pc[k]) || 10; n = Math.min(n, Math.max(0, 20 - v)); if (n) { set[k] = v + n; left -= n; } });
  var fr = req.feat && typeof req.feat === 'object' && a.raise ? req.feat : null, list = function(v) { return (Array.isArray(v) ? v : []).map(String).slice(0, 4); };
  var feat = fr && featName(fr.name) && !giftsOf(pc).some(function(g) { return g.name === featName(fr.name); }) ? { name: featName(fr.name), ab: String(fr.ab || ''), type: String(fr.type || ''), twice: String(fr.twice || ''), skills: list(fr.skills), spells: list(fr.spells) } : null; if (feat) set = {};
  applyLevel(pc, { cls: a.cls, skill: a.skill.indexOf(req.skill) >= 0 ? req.skill : '', feat: feat, roll: Math.max(1, Math.min(a.die, parseInt(req.roll) || 1)), set: set, sub: a.sub ? cleanText(String(req.sub || '').trim(), 40) : '', style: a.styles.indexOf(req.style) >= 0 ? req.style : '',
    twice: (Array.isArray(req.twice) ? req.twice : []).filter(function(k, i, z) { return (pc.skills || {})[k] === 1 && z.indexOf(k) === i; }).slice(0, a.twice) });
}

function editPlayer(id) {
  var pc = party.find(function(p) { return p.id === id; });
  if (!pc) return;
  document.getElementById('pc-gifts-row').hidden = false; document.getElementById('pc-gifts-now').textContent = giftsOf(pc).map(function(g) { return g.name; }).join(', ') || 'None yet. Blessings and curses go here too.';
  pmSwitchTab('basics');
  document.getElementById('player-modal-title').textContent = pc.name;
  document.getElementById('edit-player-id').value = id;
  document.getElementById('pc-name').value = pc.name || '';
  document.getElementById('pc-player').value = pc.player || '';
  document.getElementById('pc-class').value = pc.cls || 'Fighter';
  document.getElementById('pc-race').value = pc.race || '';
  document.getElementById('pc-level').value = pc.level || 1;
  document.getElementById('pc-maxhp').value = pc.maxhp || '';
  document.getElementById('pc-acauto').checked = !!pc.acAuto; document.getElementById('pc-ac').value = pc.ac || ''; document.getElementById('pc-sub').value = pc.sub || ''; showSecond(pc.also); acAutoChanged();
  document.getElementById('pc-init-bonus').value = pc.initBonus || 0;
  var spEl = document.getElementById('pc-speed'); if (spEl) spEl.value = pc.speed || 30;
  document.getElementById('pc-str').value = pc.str || 10;
  document.getElementById('pc-dex').value = pc.dex || 10;
  document.getElementById('pc-con').value = pc.con || 10;
  document.getElementById('pc-int').value = pc.int || 10;
  document.getElementById('pc-wis').value = pc.wis || 10;
  document.getElementById('pc-cha').value = pc.cha || 10;
  document.getElementById('pc-moves').value = pc.moves || '';
  populateActionRows(pc.actions || []);
  populateSpellRows(pc.spells || []);
  window._pendingPortrait = undefined;
  var pp = document.getElementById('pc-portrait-preview');
  if (pp) { if (pc.portrait) { pp.src = pc.portrait; pp.style.display = 'block'; } else pp.style.display = 'none'; }
  (function() {
    var FEAT_IDS = PC_FEATS;
    Object.keys(FEAT_IDS).forEach(function(id) {
      var el = document.getElementById(id);
      if (el) el.checked = (pc.features || []).indexOf(FEAT_IDS[id]) >= 0;
    });
  })();
  var existingSlots = pc.spellSlots || heroSlots(pc) || [];
  for (var i = 1; i <= 9; i++) {
    var el = document.getElementById('pc-ss-' + i);
    if (!el) continue;
    var slot = existingSlots[i - 1];
    el.value = slot && slot.max ? slot.max : '';
  }
  populateSkillsGrid(pc.skills || {});
  document.getElementById('player-modal').classList.add('show');
}

// BUG FIX: Preserve dynamic fields (inspiration, exhaustion, lastRest) when editing
function acAutoChanged() { var a = document.getElementById('pc-ac'), on = document.getElementById('pc-acauto').checked; a.disabled = on; a.placeholder = on ? 'Worked out' : '10'; }
function savePlayer() {
  var editId = document.getElementById('edit-player-id').value;
  var existingPC = editId ? party.find(function(p) { return p.id === parseInt(editId); }) : null;

  var pc = {
    id: editId ? parseInt(editId) : uniqueId(),
    name: document.getElementById('pc-name').value.trim() || 'Unnamed',
    player: document.getElementById('pc-player').value.trim(),
    cls: document.getElementById('pc-class').value,
    race: document.getElementById('pc-race').value.trim(),
    level: parseInt(document.getElementById('pc-level').value) || 1,
    maxhp: parseInt(document.getElementById('pc-maxhp').value) || 10,
    ac: parseInt(document.getElementById('pc-ac').value) || 10, acAuto: document.getElementById('pc-acauto').checked, sub: document.getElementById('pc-sub').value.trim(), also: readSecond(),
    initBonus: parseInt(document.getElementById('pc-init-bonus').value) || 0,
    speed: parseInt(document.getElementById('pc-speed').value) || 30,
    avatar: existingPC && existingPC.avatar, avatarFace: existingPC && existingPC.avatarFace, faceKey: existingPC && existingPC.faceKey, about: existingPC && existingPC.about,
    portrait: window._pendingPortrait !== undefined ? (window._pendingPortrait || undefined) : (existingPC && existingPC.portrait),
    str: parseInt(document.getElementById('pc-str').value) || 10,
    dex: parseInt(document.getElementById('pc-dex').value) || 10,
    con: parseInt(document.getElementById('pc-con').value) || 10,
    int: parseInt(document.getElementById('pc-int').value) || 10,
    wis: parseInt(document.getElementById('pc-wis').value) || 10,
    cha: parseInt(document.getElementById('pc-cha').value) || 10,
    moves: document.getElementById('pc-moves').value,
    actions: collectActions(),
    spells: (function() {
      var sp = collectSpells();
      var added = 0;
      sp.forEach(function(s) { if (typeof upsertHomebrewSpell === 'function' && upsertHomebrewSpell(s)) added++; });
      if (added) showToast(added > 1 ? added + ' new spells saved to your spellbook' : 'New spell saved to your spellbook', 'success');
      return sp;
    })(),
    features: (function() {
      var f = [];
      var FEAT_IDS = PC_FEATS; // anything without a box here (a fighting style) is kept
      f = ((existingPC && existingPC.features) || []).filter(function(x) { return !Object.keys(FEAT_IDS).some(function(id) { return FEAT_IDS[id] === x; }); });
      Object.keys(FEAT_IDS).forEach(function(id) {
        var el = document.getElementById(id);
        if (el && el.checked) f.push(FEAT_IDS[id]);
      });
      return f;
    })(),
    resist: (window._importedDefenses && window._importedDefenses.resist) || (existingPC && existingPC.resist) || [],
    immune: (window._importedDefenses && window._importedDefenses.immune) || (existingPC && existingPC.immune) || [],
    vuln: (window._importedDefenses && window._importedDefenses.vuln) || (existingPC && existingPC.vuln) || [],
    skills: collectSkillsFromGrid(),
    spellSlots: (function() {
      var cls = document.getElementById('pc-class').value;
      var level = parseInt(document.getElementById('pc-level').value) || 1;
      var customSlots = [];
      var hasCustom = false;
      for (var i = 1; i <= 9; i++) {
        var el = document.getElementById('pc-ss-' + i);
        if (el && el.value !== '') {
          hasCustom = true;
          customSlots.push({ max: parseInt(el.value) || 0, used: 0 });
        } else customSlots.push({ max: 0, used: 0 });
      }
      while (customSlots.length && !customSlots[customSlots.length - 1].max) customSlots.pop();
      if (hasCustom) return customSlots;
      var existingId = document.getElementById('edit-player-id').value;
      if (existingId) {
        var existing = party.find(function(p) { return p.id === parseInt(existingId); });
        if (existing && existing.spellSlots) return existing.spellSlots;
      }
      return heroSlots({ cls: cls, level: level, also: readSecond() });
    })()
  };

  // Start from the existing character, so anything this form doesn't edit
  // (inventory, gold, journal, item charges, current HP...) is always kept.
  if (existingPC) {
    if (!Object.keys(pc.skills || {}).length && existingPC.skills) pc.skills = existingPC.skills;
    (pc.spellSlots || []).forEach(function(sl, i) {
      var had = (existingPC.spellSlots || [])[i];
      if (had) sl.used = Math.min(sl.max, had.used || 0);
    });
    if (existingPC.name !== pc.name) {
      combatants.forEach(function(c) {
        if (c.type === 'ally' && c.name === existingPC.name) c.name = pc.name;
        if (c.owner === existingPC.name) c.owner = pc.name;
      });
    }
    if (typeof existingPC.currentHp === 'number' && existingPC.maxhp !== pc.maxhp) {
      pc.currentHp = Math.max(0, Math.min(pc.maxhp, existingPC.currentHp + pc.maxhp - existingPC.maxhp));
    }
    var live = combatants.find(function(c) { return c.type === 'ally' && c.name === pc.name; });
    if (live && existingPC.maxhp !== pc.maxhp) {
      live.hp = Math.max(0, Math.min(pc.maxhp, live.hp + pc.maxhp - existingPC.maxhp));
      live.maxHp = Math.max(1, pc.maxhp - (live.hpCut || 0));
    }
    pc.spells.forEach(function(s) { var had = (existingPC.spells || []).find(function(x) { return low(x.name) === low(s.name); }); if (had && had.of) s.of = had.of; });
    pc = Object.assign({}, existingPC, pc);
  }

  if (editId) {
    var idx = party.findIndex(function(p) { return p.id === parseInt(editId); });
    if (idx >= 0) party[idx] = pc;
  } else {
    party.push(pc);
  }
  window._importedDefenses = null;
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  savePartyStorage();
  renderParty();
  renderCombatants();
  closePlayerModal();
}

function deletePlayer(id) {
  var pc = party.find(function(p) { return p.id === id; }); if (!pc || !isSure('Remove ' + pc.name + ' for good, with everything in their bag?', 'Remove', function() { deletePlayer(id); })) return;
  party = party.filter(function(p) { return p.id !== id; });
  savePartyStorage();
  renderParty();
}

function closePlayerModal() {
  document.getElementById('player-modal').classList.remove('show');
}

function addPCToInitiative(id) {
  var pc = party.find(function(p) { return p.id === id; });
  if (!pc) return;
  var bonus = heroInitBonus(pc);
  askText('What did ' + pc.name + ' roll for initiative?', { number: true, ok: 'Add them', note: 'Just the d20. ' + signed(bonus) + ' is added for you. Leave it empty and the app rolls.' }, function(roll) {
    var init = Math.max(1, (parseInt(roll) || Math.floor(Math.random() * 20) + 1) + bonus);
    addHero(pc, init);
    finishRosterChange();
    switchTab('initiative');
    showToast(pc.name + ' added with initiative ' + init, 'success');
  });
}

// `start`: the fight begins as soon as everyone has rolled
function addPartyToInitiative(start) {
  start = start === true; var there = party.filter(function(p) { return combatants.some(function(c) { return c.type === 'ally' && c.name === p.name; }); }), who = (start && there.length ? there : hereHeroes()).filter(function(p) { return !p.dead; });
  if (!party.length) { showToast('Add the heroes on the Party page first', 'info'); return; }
  window.initAsk = { id: uniqueId(), start: start, heroes: who.map(function(pc) { var e = edgeOn({ name: pc.name, conditions: [] }, 'initiative'); return { pcId: pc.id, bonus: heroInitBonus(pc), adv: e.n, why: e.why }; }), got: {} }; if (window.cloudSaveNow) cloudSaveNow(); // every phone says "Roll initiative"
  popup('init-roll-modal', 470, 2500, '<h3>Roll for initiative</h3><p class="note" style="margin-bottom:8px;">Every phone is asking for a roll now. You can also type what a d20 shows here. Bonuses are added for you.' + (start ? ' The fight starts when the last roll is in.' : '') + '</p>' + aliveHeroes().map(function(pc) {
    return '<div class="item-row"><input type="checkbox" id="ichk-' + pc.id + '"' + (who.indexOf(pc) >= 0 ? ' checked' : '') + ' aria-label="' + esc(pc.name) + ' is in this fight" style="width:22px;height:22px;"><div class="grow"><b>' + esc(pc.name) + '</b><small id="inote-' + pc.id + '">' + signed(heroInitBonus(pc)) + (noPhone(pc.id) ? ', not on a phone' : '') + '</small></div>' +
      '<input type="number" id="ival-' + pc.id + '" class="dm-roll-input" placeholder="d20" aria-label="d20 for ' + esc(pc.name) + '" min="1" max="20" inputmode="numeric" onchange="gotInit(' + pc.id + ')" onkeydown="if(event.key===\'Enter\')commitInitRolls()"><button class="btn btn-ghost btn-sm" onclick="rollPartyInit(' + pc.id + ')">Roll</button></div>';
  }).join('') + '<div class="modal-btns"><button class="btn btn-gold" onclick="commitInitRolls()">' + (start ? 'Start the fight' : 'Add them') + '</button><button class="btn btn-ghost" onclick="rollAllPartyInit()">Roll the empty ones</button><span class="grow"></span><button class="btn btn-ghost" onclick="doneAskingInit()">Cancel</button></div>', function() {});
  document.querySelector('#init-roll-modal input[type=number]').focus();
}

// The boxes hold the RAW d20. Bonuses are added once, when you confirm.
function heroInitBonus(pc) { return Math.floor((effectiveAbility(pc, 'dex') - 10) / 2) + (parseInt(pc.initBonus, 10) || 0) + halfProf(pc, 'dex') + giftSum(pc, 'init') + pathInit(pc); }
function rollPartyInit(id) {
  var el = document.getElementById('ival-' + id);
  if (el) { el.value = Math.floor(Math.random() * 20) + 1; gotInit(id); }
}
// A number is in for this hero: their phone stops asking, and the TV shows what it came to
function gotInit(id) {
  var pc = window.initAsk && party.find(function(p) { return p.id === id; }), raw = pc && parseInt(document.getElementById('ival-' + id).value);
  if (!raw) return; window.initAsk.got[id] = Math.max(1, raw + heroInitBonus(pc)); if (window.cloudSaveNow) cloudSaveNow();
}
function rollAllPartyInit() {
  party.forEach(function(pc) {
    var el = document.getElementById('ival-' + pc.id);
    if (el && !el.value) rollPartyInit(pc.id); // leave real rolls alone
  });
}

function doneAskingInit() { window.initAsk = null; shut('init-roll-modal'); if (window.cloudSaveNow) cloudSaveNow(); }
// A player rolled on their phone: it lands in the box, and the last one in starts things off
function processInitiativeRoll(req) {
  var pc = window.initAsk && party.find(function(p) { return p.id === req.pcId; }), el = pc && document.getElementById('ival-' + pc.id); if (!el || !req.roll) return;
  el.value = req.roll; gotInit(pc.id); document.getElementById('inote-' + pc.id).textContent = signed(heroInitBonus(pc)) + ', rolled on their phone';
  var ask = window.initAsk.id, all = party.every(function(p) { var c = document.getElementById('ichk-' + p.id), v = document.getElementById('ival-' + p.id); return !c || !c.checked || v.value; });
  if (all) setTimeout(function() { if (window.initAsk && window.initAsk.id === ask && document.getElementById('init-roll-modal')) commitInitRolls(); }, 900);
}

function commitInitRolls() {
  var added = 0, updated = 0;
  party.forEach(function(pc) {
    var chk = document.getElementById('ichk-' + pc.id);
    if (!chk || !chk.checked) return;
    var el = document.getElementById('ival-' + pc.id);
    var raw = parseInt(el ? el.value : '');
    if (isNaN(raw)) raw = Math.floor(Math.random() * 20) + 1;
    if (addHero(pc, Math.max(1, raw + heroInitBonus(pc))).added) added++; else updated++;
  });
  var start = window.initAsk && window.initAsk.start;
  finishRosterChange(); doneAskingInit(); if (start) { startCombat(); return; }
  showToast('' + (added ? added + (added === 1 ? ' hero joins' : ' heroes join') + ' the fight' : '') + (added && updated ? ', ' : '') + (updated ? updated + ' initiative updated' : ''), 'success');
}

// ══════════════════════════════════════════════════════════════
// INVENTORY & EQUIPMENT (DM manager)
// ══════════════════════════════════════════════════════════════
function openInventoryModal(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc) return;
  popup('inv-modal', 560, 2600, '');
  renderInventoryModal(pcId);
}
var ITEM_KINDS = [['weapon', 'Weapon'], ['armor', 'Armor'], ['shield', 'Shield'], ['wearable', 'Worn'], ['potion', 'Potion'], ['light', 'Light'], ['ammo', 'Ammunition'], ['gear', 'Gear']];
// "+1, 1d8 slashing, +2d6 fire, crits on 19"
function itemLine(it) {
  if (it.truly) { var known = Object.assign({}, it); delete known.truly; return [itemLine(known), 'there\'s magic in it'].filter(Boolean).join(', '); } if (it.asleep) return ['not attuned', cap(itemLine(trueForm(it)))].filter(Boolean).join('. ');
  var out = [], g = gearSays(it); if (g) return g;
  if (it.magicBonus) out.push('+' + it.magicBonus);
  if (it.dice && !isWand(it)) out.push(it.dice + (it.damageType ? ' ' + it.damageType : ''));
  (it.riderDamage || []).forEach(function(r) { out.push('+' + r.dice + (r.type ? ' ' + r.type : '')); });
  if (it.onHitSave && it.onHitSave.condition) out.push((ABILITY[it.onHitSave.ability] || '') + ' save ' + it.onHitSave.dc + ' or ' + it.onHitSave.condition.toLowerCase());
  if (it.critRange && it.critRange < 20) out.push('crits on ' + it.critRange);
  if (it.range > 5 && it.slot === 'weapon') out.push(rangeSays(it, it.range));
  if (it.acBonus) out.push('+' + it.acBonus + ' AC'); if (it.rust) out.push((madeOf(it) === 'metal' ? 'rusted, ' : 'eaten away, ') + it.rust + ' less ' + (it.slot === 'weapon' ? 'damage' : 'AC'));
  if (it.saveBonus) out.push('+' + it.saveBonus + ' to saves');
  if (it.allAttackBonus) out.push('+' + it.allAttackBonus + ' to every attack');
  if (it.spellBonus) out.push('+' + it.spellBonus + ' to your spells');
  if (it.edge) out.push('advantage on ' + (it.edge === 'magic' ? 'saves against magic' : cap(it.edge)));
  if (it.grantSpell && itemSpell(it)) out.push('casts ' + itemSpell(it).name);
  Object.keys(it.statBonuses || {}).forEach(function(k) { if (it.statBonuses[k]) out.push('+' + it.statBonuses[k] + ' ' + ABILITY[k]); });
  Object.keys(it.statSet || {}).forEach(function(k) { if (it.statSet[k]) out.push(ABILITY[k] + ' ' + it.statSet[k]); });
  if ((it.grantResist || []).length) out.push('resists ' + it.grantResist.join(', '));
  if ((it.grantImmune || []).length) out.push('immune to ' + it.grantImmune.join(', '));
  if (it.healDice) out.push('heals ' + it.healDice);
  if (it.fly) out.push('you can fly' + (it.fly > 30 ? ', ' + it.fly + ' ft a turn' : '')); if (it.swim) out.push('water doesn\'t slow you'); if (it.sure) out.push('slow ground doesn\'t slow you');
  if (it.lightFt) out.push('lights ' + it.lightFt + ' ft');
  if (it.charges) out.push((typeof it.charges.left === 'number' ? it.charges.left : it.charges.max) + ' of ' + it.charges.max + ' charges');
  return out.join(', ');
}

function renderInventoryModal(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }), ov = document.getElementById('inv-modal');
  if (!pc || !ov) return;
  var box = ov.querySelector('.modal'), top = box.scrollTop, worn = function(i) { return i.equipped ? 0 : 1; };
  box.innerHTML = '<h3>' + esc(pc.name) + '\'s bag</h3>' +
    '<div class="fold-row" style="align-items:center;margin-bottom:12px;"><label for="inv-gold">Gold</label><input id="inv-gold" type="number" min="0" value="' + (pc.gold || 0) + '" onchange="setPcGold(' + pcId + ',this.value)" style="flex:0 0 110px;"><span class="grow"></span><span class="dim">AC ' + effectiveAC(pc) + ' with what they\'re wearing</span></div>' +
    '<div class="fold-row"><input id="inv-new-name" list="all-items-datalist" autocomplete="off" aria-label="Add an item" placeholder="Add an item" style="flex:3 1 200px;" onkeydown="if(event.key===\'Enter\')addInventoryItem(' + pcId + ')"><input id="inv-new-qty" type="number" min="1" value="1" aria-label="How many" style="flex:0 0 70px;">' +
      '<button class="btn btn-gold" onclick="addInventoryItem(' + pcId + ')">Add</button><button class="btn btn-ghost" onclick="openItemLibrary(' + pcId + ',0)">Browse magic items</button></div>' +
    '<div class="mt-3">' + (pc.inventory || []).slice().sort(function(a, b) { return worn(a) - worn(b); }).map(function(it) {
      var line = it.truly ? 'Really ' + it.truly.name + (itemLine(trueForm(it)) ? '. ' + cap(itemLine(trueForm(it))) : '') : cap(itemLine(it)), wear = ['weapon', 'armor', 'shield', 'wearable', 'light'].indexOf(it.slot) >= 0, args = pcId + ',' + it.id;
      return '<div class="item-row"><div class="grow"><b>' + esc(it.name) + '</b>' + (it.qty > 1 ? ' (' + it.qty + ')' : '') + (line ? '<small>' + esc(line) + '</small>' : it.desc ? '<small>' + esc(it.desc) + '</small>' : '') + '</div>' +
        (wear ? '<button class="btn btn-sm ' + (it.equipped ? 'btn-on' : 'btn-ghost') + '" aria-pressed="' + !!it.equipped + '" onclick="dmToggleEquip(' + args + ')">' + (it.equipped ? (it.slot === 'weapon' || it.slot === 'light' ? 'Held' : 'Worn') : (it.slot === 'weapon' || it.slot === 'light' ? 'Hold' : 'Wear')) + '</button>' : '') +
        (it.truly ? '<button class="btn btn-ghost btn-sm" onclick="dmReveal(' + args + ')">Tell them</button>' : it.attune && !noAttune ? '<button class="btn btn-sm ' + (it.attuned ? 'btn-on' : 'btn-ghost') + '" aria-pressed="' + !!it.attuned + '" onclick="dmAttune(' + args + ')">' + (it.attuned ? 'Attuned' : 'Attune') + '</button>' : '') +
        (it.rust ? '<button class="btn btn-ghost btn-sm" onclick="cleanRust(' + args + ')">Mend</button>' : '') +
        '<button class="btn btn-ghost btn-sm" onclick="editItemEffects(' + args + ')">Change</button><button class="x" aria-label="Remove ' + esc(it.name) + '" onclick="deleteInventoryItem(' + args + ')">✕</button></div>';
    }).join('') + '</div>' + ((pc.inventory || []).length ? '' : '<div class="note mt-2">Nothing in here yet.</div>') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="shut(\'inv-modal\')">Done</button><span class="grow"></span>' + ((pc.inventory || []).some(function(i) { return i.equipped; }) ? '<button class="btn btn-ghost" onclick="destroyEquipped(' + pcId + ')">Destroy what they\'re wearing</button>' : '') + '</div>';
  box.scrollTop = top;
}


function addInventoryItem(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }), el = document.getElementById('inv-new-name'), name = el.value.trim();
  if (!pc) return;
  if (!name) { fillIn(el, 'What is it? Type a name'); return; }
  var item = newItem(name, document.getElementById('inv-new-qty').value);
  (pc.inventory = pc.inventory || []).push(item);
  recomputePcCombat(pc); savePartyStorage(); renderParty(); renderInventoryModal(pcId);
  document.getElementById('inv-new-name').focus();
}
// Any item from just its name: library items come whole, plain ones get sensible numbers
function newItem(name, qty) {
  var item = resolveItemFromName(name); item.qty = Math.max(1, parseInt(qty) || 1);
  if (item.slot === 'ammo' && item.qty === 1) item.qty = 20;
  if (item.slot === 'shield' && !item.acBonus) item.acBonus = 2;
  if (item.slot === 'light' && !item.lightFt) item.lightFt = 20;
  return item;
}

// Put something in a hero's bag. Things you carry several of go on one pile
function bagIt(pc, item, qty) {
  qty = Math.max(1, parseInt(qty || item.qty) || 1); pc.inventory = pc.inventory || [];
  var it = Object.assign({}, item, { id: uniqueId(), qty: qty, equipped: false }); delete it.price; delete it.per; letGoOfItem(it);
  var piles = ['potion', 'light', 'ammo', 'gear'].indexOf(it.slot || 'gear') >= 0 && !it.charges;
  var pile = piles && pc.inventory.find(function(x) { return x.name.toLowerCase() === it.name.toLowerCase() && (x.slot || 'gear') === (it.slot || 'gear') && !x.charges && stableJson(x.truly) === stableJson(it.truly); });
  if (pile) { pile.qty = (parseInt(pile.qty) || 1) + qty; return pile; }
  if (piles || qty === 1) { pc.inventory.push(it); return it; }
  it.qty = 1; pc.inventory.push(it); for (var n = 1; n < qty; n++) pc.inventory.push(Object.assign({}, it, { id: uniqueId() })); // two swords, one for each hand
  return it;
}

function dmToggleEquip(pcId, itemId) {
  var pc = party.find(function(p) { return p.id === pcId; });
  var it = pc && (pc.inventory || []).find(function(i) { return i.id === itemId; });
  if (!it) return;
  it.equipped = !it.equipped;
  if (typeof enforceSlotLimits === 'function') {
    var swapped = enforceSlotLimits(pc, it);
    if (swapped.length) showToast(pc.name + ' put away ' + swapped.join(', '), 'info');
  }
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  savePartyStorage();
  renderParty();
  renderCombatants();
  renderInventoryModal(pcId);
}

// DM fixes an item's category in a player's bag
function dmSetItemSlot(pcId, itemId, slot) {
  var pc = party.find(function(p) { return p.id === pcId; });
  var it = pc && (pc.inventory || []).find(function(i) { return i.id === itemId; });
  if (!it) return;
  it.slot = slot;
  if (['weapon', 'armor', 'shield', 'wearable', 'light'].indexOf(slot) < 0) it.equipped = false;
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  savePartyStorage();
  renderParty();
  renderInventoryModal(pcId);
  showToast(it.name + ' → ' + slot, 'info');
}

function deleteInventoryItem(pcId, itemId) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc) return;
  pc.inventory = (pc.inventory || []).filter(function(i) { return i.id !== itemId; });
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  savePartyStorage();
  renderParty();
  renderInventoryModal(pcId);
}

function setPcGold(pcId, val) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc) return;
  pc.gold = Math.max(0, parseInt(val) || 0);
  savePartyStorage();
}

function destroyEquipped(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc) return;
  var equipped = (pc.inventory || []).filter(function(i) { return i.equipped; });
  if (!equipped.length) { showToast('They aren\'t wearing anything', 'info'); return; }
  if (!isSure('Destroy ' + pc.name + '\'s equipped items (' + equipped.map(function(i){return i.name;}).join(', ') + ')?', 'Destroy them', function() { destroyEquipped(pcId); })) return;
  snapshotBeforeAction('destroying ' + pc.name + '\'s gear');
  pc.inventory = pc.inventory.filter(function(i) { return !i.equipped; });
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  savePartyStorage();
  renderParty();
  renderCombatants();
  renderInventoryModal(pcId);
  if (typeof logCombat === 'function') logCombat(pc.name + ' lost ' + equipped.map(function(i){return i.name;}).join(', '), 'damage');
}

// ══════════════════════════════════════════════════════════════
// SPELL ROWS (character modal)
// ══════════════════════════════════════════════════════════════
function ensureSpellDatalist() {
  if (document.getElementById('spell-db-names')) return;
  if (typeof SPELL_DB === 'undefined') return;
  var dl = document.createElement('datalist');
  dl.id = 'spell-db-names';
  var all = SPELL_DB.concat(typeof homebrewSpells !== 'undefined' ? homebrewSpells : []);
  dl.innerHTML = all.map(function(s) {
    return '<option value="' + s.name.replace(/"/g, '&quot;') + '">' + (s.level === 0 ? 'Cantrip' : 'Level ' + s.level) + (SPELL_DB.indexOf(s) < 0 ? ', homebrew' : '') + '</option>';
  }).join('');
  document.body.appendChild(dl);
}

function addSpellRow(s) {
  s = s || {};
  ensureSpellDatalist();
  var list = document.getElementById('pc-spells-list'), v = function(x) { return x === undefined || x === null ? '' : esc(String(x)); };
  if (!list) return;
  var row = document.createElement('div'), lv = [[0, 'Cantrip']]; for (var L = 1; L <= 9; L++) lv.push([L, 'Level ' + L]);
  row.className = 'pc-spell-row sheet-row'; if (s.applyCondition) row.dataset.applyCondition = s.applyCondition;
  row.innerHTML = '<div class="fold-row">' + rowField('Name', '<input class="ps-name" list="spell-db-names" autocomplete="off" value="' + v(s.name) + '" oninput="autoInferSpellType(this)">', 2) +
      rowField('Level', '<select class="ps-level">' + rowOpts(lv, s.level || 0) + '</select>') + rowField('Dice', '<input class="ps-dice" value="' + v(s.dice) + '">') +
      '<button type="button" class="x" aria-label="Remove this spell" onclick="this.closest(\'.pc-spell-row\').remove()">✕</button></div>' +
    '<details><summary>More</summary><div class="fold-row">' +
      rowField('Works by', '<select class="ps-kind">' + rowOpts([['save', 'A saving throw'], ['attack', 'An attack roll'], ['heal', 'Healing'], ['buff', 'Helping someone'], ['utility', 'Just happening']], s.kind || 'save') + '</select>', 2) + rowField('Save', '<select class="ps-save">' + rowOpts(abilOpts(), s.saveAbility || 'dex') + '</select>') + rowField('Damage', '<select class="ps-dmgtype">' + rowOpts(ACTION_DMG_TYPES, s.damageType, 'Any') + '</select>') +
      rowField('Range, ft', '<input class="ps-range" type="number" value="' + v(s.range) + '">') + rowField('Radius, ft', '<input class="ps-aoe" type="number" placeholder="One target" value="' + v(s.aoeFt || '') + '">') + rowField('Each higher slot', '<input class="ps-upcast" placeholder="+1d6" value="' + v(s.upcastDice) + '">') +
      '<label class="st-check" style="flex:1 1 100%;"><input type="checkbox" class="ps-conc"' + (s.concentration ? ' checked' : '') + '> Needs concentration</label></div></details>';
  list.appendChild(row);
  if (!s.name) row.querySelector('input').focus();
}

function autoInferSpellType(nameInput) {
  var row = nameInput.closest('.pc-spell-row');
  if (!row) return;
  // Known spell? Auto-fill EVERYTHING from the 86-spell SRD database
  if (typeof findSpell === 'function') {
    var known = findSpell(nameInput.value);
    if (known) {
      var set = function(cls, val) { var el = row.querySelector(cls); if (el && val !== undefined && val !== null) el.value = val; };
      set('.ps-level', known.level || 0);
      set('.ps-kind', known.kind);
      set('.ps-dice', known.dice || '');
      set('.ps-range', known.range || 60);
      set('.ps-aoe', known.aoeFt || '');
      set('.ps-upcast', known.upcastDice || '');
      if (known.saveAbility) set('.ps-save', known.saveAbility);
      if (known.damageType) set('.ps-dmgtype', known.damageType);
      var conc = row.querySelector('.ps-conc'); if (conc) conc.checked = !!known.concentration;
      row.dataset.applyCondition = known.applyCondition || '';
      return;
    }
  }
  var sel = row.querySelector('.ps-dmgtype');
  if (!sel || sel.value) return;
  if (typeof inferDamageType !== 'function') return;
  var t = inferDamageType(nameInput.value);
  if (t) sel.value = t;
}

function populateSpellRows(spells) {
  var list = document.getElementById('pc-spells-list');
  if (!list) return;
  list.innerHTML = '';
  (spells || []).forEach(function(s) { addSpellRow(s); });
}

function collectSpells() {
  var out = [];
  document.querySelectorAll('#pc-spells-list .pc-spell-row').forEach(function(row) {
    var name = row.querySelector('.ps-name').value.trim();
    if (!name) return;
    var s = {
      name: name,
      level: parseInt(row.querySelector('.ps-level').value) || 0,
      kind: row.querySelector('.ps-kind').value,
      dice: row.querySelector('.ps-dice').value.trim(),
      range: parseInt(row.querySelector('.ps-range').value) || 60
    };
    // Known spell? Backfill anything left blank straight from the database.
    if (typeof findSpell === 'function') {
      var kn = findSpell(name);
      if (kn) {
        if (!s.dice) s.dice = kn.dice || '';
        if (!s.damageType && kn.damageType) s.damageType = kn.damageType;
        if (kn.saveAbility && s.kind === 'save') s.saveAbility = s.saveAbility || kn.saveAbility;
        if (kn.aoeFt && !parseInt(row.querySelector('.ps-aoe').value)) s.aoeFt = kn.aoeFt;
        if (kn.aoeShape) s.aoeShape = kn.aoeShape;
        if (kn.upcastDice && !s.upcastDice) s.upcastDice = kn.upcastDice;
        if (kn.concentration) s.concentration = true;
        if (kn.applyCondition) s.applyCondition = kn.applyCondition;
        if (kn.kind === 'buff') s.kind = 'buff';
      }
    }
    if (!s.dice && /^(save|attack|heal)$/.test(s.kind) && !row.dataset.applyCondition) s.dice = '1d6';
    if (row.dataset.applyCondition && !s.applyCondition) s.applyCondition = row.dataset.applyCondition;
    var dt = row.querySelector('.ps-dmgtype'); if (dt && dt.value) s.damageType = dt.value;
    else if (s.kind !== 'heal' && typeof inferDamageType === 'function') { var inf = inferDamageType(name); if (inf) s.damageType = inf; }
    if (s.kind === 'save') s.saveAbility = row.querySelector('.ps-save').value;
    var aoe = parseInt(row.querySelector('.ps-aoe').value); if (aoe > 0) s.aoeFt = aoe;
    var up = row.querySelector('.ps-upcast').value.trim(); if (up) s.upcastDice = up;
    if (row.querySelector('.ps-conc').checked) s.concentration = true;
    out.push(s);
  });
  return out;
}

// ══════════════════════════════════════════════════════════════
// ITEM EFFECTS EDITOR — make any item magical
// ══════════════════════════════════════════════════════════════
// Fields the library stamps onto an item (everything except bookkeeping)
var ITEM_EFFECT_FIELDS = ['slot','attune','desc','statSet','skillBonus','dice','damageType','magicBonus','toHitBonus','damageBonus','critRange','riderDamage','vsType','onHitSave',
  'acBonus','speedBonus','fly','swim','sure','lightFt','allAttackBonus','allDamageBonus','saveBonus','spellBonus','edge','grantsExtraAttack','statBonuses','skillBonus',
  'grantResist','grantImmune','grantVuln','conditionImmune','grantAction','grantSpell','charges','healDice','range'];

// Deep-ish clone so a library template never shares array/object refs with an item
function cloneItemFields(src) {
  var out = {};
  ITEM_EFFECT_FIELDS.forEach(function(k) {
    if (src[k] === undefined) return;
    out[k] = (src[k] && typeof src[k] === 'object') ? JSON.parse(JSON.stringify(src[k])) : src[k];
  });
  return out;
}

// Stamp a library template onto an item (id 0 = create a brand-new item on the pc)
function applyLibraryItem(pcId, itemId, libIndex) {
  var pc = party.find(function(p) { return p.id === pcId; });
  if (!pc) return;
  var tpl = (typeof ITEM_LIBRARY !== 'undefined') ? ITEM_LIBRARY[libIndex] : null;
  if (!tpl) return;
  var fields = cloneItemFields(tpl);
  var it;
  if (itemId) {
    it = (pc.inventory || []).find(function(i) { return i.id === itemId; });
    if (!it) return; delete it.asleep; delete it.truly; delete it.attune;
    Object.keys(fields).forEach(function(k) { it[k] = fields[k]; });
    it.name = tpl.name;
  } else {
    it = Object.assign({ id: typeof uniqueId === 'function' ? uniqueId() : Date.now(), name: tpl.name, qty: 1, equipped: false }, fields);
    pc.inventory = pc.inventory || [];
    pc.inventory.push(it);
  }
  if (typeof hydrateWeaponStats === 'function' && it.slot === 'weapon') hydrateWeaponStats(it);
  settleMagic(it);
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  savePartyStorage();
  var lm = document.getElementById('item-lib-modal'); if (lm) lm.remove();
  var fm = document.getElementById('item-fx-modal'); if (fm) fm.remove();
  renderParty(); renderCombatants(); renderInventoryModal(pcId);
  showToast(pc.name + ' has the ' + tpl.name, 'success');
}

// Library browser — grid of prebuilt items with their effect summary
var _libCtx = { pcId: 0, itemId: 0, q: '', cat: '' };
var LIB_CATS = [
  { key: '', label: 'All' }, { key: 'weapon', label: 'Weapons' }, { key: 'armor', label: 'Armor and shields' },
  { key: 'wearable', label: 'Worn' }, { key: 'wand', label: 'Wands and staffs' }, { key: 'potion', label: 'Potions' }
];
function libItemCategory(t) {
  var n = String(t.name || '').toLowerCase();
  if (/wand|staff|\brod\b/.test(n)) return 'wand';
  if (t.slot === 'armor' || t.slot === 'shield') return 'armor';
  if (t.slot === 'weapon') return 'weapon';
  if (t.slot === 'potion') return 'potion';
  if (t.slot === 'wearable') return 'wearable';
  return 'other';
}
function openItemLibrary(pcId, itemId) {
  _libCtx = { pcId: pcId, itemId: itemId || 0, q: '', cat: '' };
  popup('item-lib-modal', 560, 2720, '<h3>' + (itemId ? 'Turn it into…' : 'Magic items') + '</h3><input type="search" id="lib-search" oninput="libSearch(this.value)" autocomplete="off" aria-label="Search magic items" placeholder="A name, or what it does">' +
    '<div id="lib-cats" class="chips mt-2">' + LIB_CATS.map(function(c) { return '<button class="btn btn-sm ' + (c.key ? 'btn-ghost' : 'btn-on') + '" data-cat="' + c.key + '" onclick="libSetCat(\'' + c.key + '\')">' + c.label + '</button>'; }).join('') + '</div>' +
    '<div id="lib-list" class="mt-3" style="height:52vh;overflow-y:auto;"></div><div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'item-lib-modal\')">Close</button></div>');
  renderLibList(); document.getElementById('lib-search').focus();
}
function libSearch(v) { _libCtx.q = String(v || '').toLowerCase(); renderLibList(); }
function libSetCat(c) {
  _libCtx.cat = c;
  document.querySelectorAll('#lib-cats [data-cat]').forEach(function(el) { el.className = 'btn btn-sm ' + (el.dataset.cat === c ? 'btn-on' : 'btn-ghost'); });
  renderLibList();
}
function renderLibList() {
  var list = document.getElementById('lib-list'); if (!list) return;
  var q = _libCtx.q, cat = _libCtx.cat;
  list.innerHTML = ITEM_LIBRARY.map(function(t, i) {
    if (cat && libItemCategory(t) !== cat) return '';
    if (q && (t.name + ' ' + (t.desc || '') + ' ' + t.slot).toLowerCase().indexOf(q) < 0) return '';
    return '<button class="pick-row" onclick="applyLibraryItem(' + _libCtx.pcId + ',' + _libCtx.itemId + ',' + i + ')"><b>' + esc(t.name) + '</b><span>' + esc(t.desc || '') + '</span></button>';
  }).join('') || '<div class="note">Nothing like that. Try fewer words.</div>';
}

// Damage types + conditions used by the item builder dropdowns
var ITEM_DMG_TYPES = ['slashing','piercing','bludgeoning','fire','cold','lightning','thunder','poison','acid','necrotic','radiant','force','psychic'];
function itemConditionList() {
  // The conditions worth granting immunity to (skip stances/DM bookkeeping ones)
  var common = ['Poisoned','Prone','Frightened','Restrained','Stunned','Blinded','Deafened','Grappled','Charmed','Paralyzed','Petrified','Incapacitated','Unconscious','Exhaustion'];
  if (typeof CONDITION_EFFECTS !== 'undefined') {
    var keys = Object.keys(CONDITION_EFFECTS);
    common.forEach(function(c) { if (keys.indexOf(c) < 0) keys.push(c); });
    return common.filter(function(c) { return keys.indexOf(c) >= 0; });
  }
  return common;
}
function fxChips(group, options, selected) {
  return '<div class="chips">' + options.map(function(o) {
    var on = (selected || []).indexOf(o) >= 0;
    return '<button type="button" class="fx-chip btn btn-sm ' + (on ? 'btn-on' : 'btn-ghost') + '" data-group="' + group + '" data-val="' + o + '" data-on="' + (on ? 1 : 0) + '" onclick="fxToggleChip(this)">' + o.charAt(0).toUpperCase() + o.slice(1) + '</button>';
  }).join('') + '</div>';
}
function fxToggleChip(el) {
  var on = el.dataset.on !== '1';
  el.dataset.on = on ? '1' : '0'; el.className = 'fx-chip btn btn-sm ' + (on ? 'btn-on' : 'btn-ghost');
}
function fxReadChips(group) {
  var out = [];
  document.querySelectorAll('.fx-chip[data-group="' + group + '"][data-on="1"]').forEach(function(el) { out.push(el.getAttribute('data-val')); });
  return out;
}

function editItemEffects(pcId, itemId) {
  var pc = party.find(function(p) { return p.id === pcId; }), gift = giftsOf(pc).find(function(g) { return g.id === itemId; }), it = gift || pc && (pc.inventory || []).find(function(i) { return i.id === itemId; });
  if (!it) return; var seen = it.truly ? it.name : ''; if (!gift) it = trueForm(it);
  var st = it.statBonuses || {}, set = it.statSet || {}, ga = it.grantAction || {}, oh = it.onHitSave || {}, ch = it.charges || {}, sk = it.skillBonus || {}, sks = Object.keys(sk), riders = (it.riderDamage || []).slice(), i;
  while (riders.length < 3) riders.push({});
  var n = function(label, id, v) { return rowField(label, '<input id="' + id + '" type="number" value="' + (v || '') + '">'); }, t = function(label, id, v, ph) { return rowField(label, '<input id="' + id + '" value="' + esc(v || '') + '" placeholder="' + (ph || '') + '">'); };
  var types = function(id, v) { return '<select id="' + id + '">' + rowOpts(ITEM_DMG_TYPES, v, 'Any') + '</select>'; }, row = function(x) { return '<div class="fold-row mt-2">' + x + '</div>'; };
  var sec = function(title, open, body) { return '<details class="fx-sec"' + (open ? ' open' : '') + '><summary>' + title + '</summary>' + body + '</details>'; };
  popup('item-fx-modal', 580, 2700, '<h3>' + esc(it.name) + '</h3>' +
    (gift ? row(rowField('Name', '<input id="fx-name" maxlength="60" value="' + esc(it.name) + '">')) + row(rowField('What it does, in your words', '<input id="fx-line" maxlength="200" placeholder="The moon watches over you." value="' + esc(it.line || '') + '">')) + '<div class="note mt-2" style="margin-bottom:6px;">Fill in what the app should count. The rest can stay empty.</div>' :
    row(rowField('Name', '<input id="fx-name" value="' + esc(it.name) + '">', 2) + rowField('Kind', '<select id="fx-slot">' + rowOpts(ITEM_KINDS, it.slot || 'gear') + '</select>') + rowField('How many', '<input id="fx-qty" type="number" min="1" value="' + (it.qty || 1) + '">')) +
    row(rowField('What they think it is, if that\'s a secret', '<input id="fx-seen" maxlength="60" autocomplete="off" placeholder="' + esc(strangeName(it)) + '" value="' + esc(seen) + '">', 2) + '<label class="st-check" style="flex:1 1 180px;align-self:end;"><input id="fx-attune" type="checkbox"' + (it.attune ? ' checked' : '') + '> Needs attuning</label>') +
    '<div class="note mt-2" style="margin-bottom:6px;">All of this works by itself while they have it on. <button class="linkish" onclick="openItemLibrary(' + pcId + ',' + itemId + ')">Copy a known magic item</button></div>' + sec('As a weapon', it.slot === 'weapon', row(t('Dice', 'fx-dice', it.dice, '1d8') + rowField('Damage', types('fx-dtype', it.damageType)) + n('Magic bonus', 'fx-magic', it.magicBonus) + rowField('Crits on', '<select id="fx-crit">' + rowOpts([[20, '20'], [19, '19 or 20'], [18, '18 to 20']], it.critRange || 20) + '</select>')) +
      row(n('Extra to hit', 'fx-tohit', it.toHitBonus) + n('Extra damage', 'fx-dmgbonus', it.damageBonus)) +
      riders.map(function(r, k) { return row(t(k ? 'And also' : 'More dice on every hit', 'fx-rd-dice-' + k, r.dice, '2d6') + rowField('Of', types('fx-rd-type-' + k, r.type)) + '<label class="st-check" style="flex:1 1 90px;"><input id="fx-rd-crit-' + k + '" type="checkbox"' + (r.onCrit ? ' checked' : '') + '> Crits only</label>'); }).join('') +
      row(rowField('Each hit forces a save', '<select id="fx-oh-ability">' + rowOpts(abilOpts(), oh.ability, 'No') + '</select>', 2) + n('DC', 'fx-oh-dc', oh.dc) + rowField('Or they are', '<select id="fx-oh-cond">' + rowOpts(itemConditionList(), oh.condition, 'Nothing') + '</select>') + n('For rounds', 'fx-oh-dur', oh.duration))) ) +
    sec('Makes them better', it.slot !== 'weapon', row(n('AC', 'fx-ac', it.acBonus) + n('All saves', 'fx-savebonus', it.saveBonus) + n('Speed, ft', 'fx-speed', it.speedBonus) + n('Flies, ft', 'fx-fly', it.fly) + (gift ? n('Initiative', 'fx-init', it.init) : n('Light, ft', 'fx-light', it.lightFt))) +
      row(n('Every attack', 'fx-allatk', it.allAttackBonus) + n('All damage', 'fx-alldmg', it.allDamageBonus) + (gift ? n('HP a level', 'fx-hpeach', it.hpEach) + n('Rerolls a day', 'fx-luck', it.luck) : t('Heals when used', 'fx-heal', it.healDice, '2d4+2'))) +
      '<div class="note mt-3">Added to an ability</div><div class="six">' + Object.keys(ABILITY).map(function(k) { return rowField(k.toUpperCase(), '<input id="fx-' + k + '" type="number" value="' + (st[k] || '') + '">'); }).join('') + '</div>' +
      '<div class="note mt-3">Or raised to, if theirs is lower</div><div class="six">' + Object.keys(ABILITY).map(function(k) { return rowField(k.toUpperCase(), '<input id="fx-set-' + k + '" type="number" value="' + (set[k] || '') + '">'); }).join('') + '</div>' +
      [0, 1, 2].map(function(k) { return row(rowField(k ? 'And' : 'A skill', '<select id="fx-skill-key-' + k + '">' + rowOpts(SKILL_LIST.map(function(s) { return [s.key, s.label]; }).concat([['all', 'Every skill']]), sks[k], 'None') + '</select>', 2) + n('Bonus', 'fx-skill-val-' + k, sk[sks[k]])); }).join('') +
      '<label class="st-check mt-3"><input id="fx-extraatk" type="checkbox"' + (it.grantsExtraAttack ? ' checked' : '') + '> Two attacks an action</label>') +
    sec('Protects them', (it.grantResist || it.grantImmune || it.grantVuln || it.conditionImmune), '<div class="note mt-2">Half damage from</div>' + fxChips('resist', ITEM_DMG_TYPES, it.grantResist) + '<div class="note mt-2">No damage from</div>' + fxChips('immune', ITEM_DMG_TYPES, it.grantImmune) + '<div class="note mt-2">Double damage from, for cursed things</div>' + fxChips('vuln', ITEM_DMG_TYPES, it.grantVuln) + '<div class="note mt-2">Can\'t be</div>' + fxChips('condimmune', itemConditionList(), it.conditionImmune)) +
    sec('Has a power they can use', it.grantAction || it.grantSpell || it.charges, row(rowField('Casts a spell', '<input id="fx-spell" list="fx-spells" autocomplete="off" placeholder="Fireball" value="' + esc(itemSpell(it) ? itemSpell(it).name : '') + '"><datalist id="fx-spells">' + SPELL_DB.map(function(s) { return '<option>' + esc(s.name) + '</option>'; }).join('') + '</datalist>', 2) + n('Save DC', 'fx-spelldc', (it.grantSpell || {}).saveDC)) +
      row(t('Power', 'fx-aname', ga.name, 'Fire Bolt').replace('flex:1 1 92px', 'flex:2 1 150px') + t('Dice', 'fx-adice', ga.dice, '2d6') + rowField('Damage', types('fx-atype', ga.damageType)) + n('To hit', 'fx-abonus', ga.bonus) + n('Range, ft', 'fx-arange', ga.range)) +
      row(n('Charges', 'fx-charges', ch.max) + rowField('They come back', '<select id="fx-recharge">' + rowOpts([['short', 'After a short rest'], ['long', 'After a long rest'], ['dawn', 'At dawn']], ch.per, 'Never') + '</select>', 2))) +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="saveItemEffects(' + pcId + ',' + itemId + ')">Save</button><button class="btn btn-ghost" onclick="shut(\'item-fx-modal\')">Cancel</button></div>', function() {});
}

function saveItemEffects(pcId, itemId) {
  var pc = party.find(function(p) { return p.id === pcId; });
  var gift = giftsOf(pc).find(function(g) { return g.id === itemId; }), it = gift || pc && (pc.inventory || []).find(function(i) { return i.id === itemId; });
  if (!it) return; snapshotBeforeAction('changing ' + it.name); if (!gift) { if (it.asleep) { delete it.acBonus; Object.assign(it, it.asleep); delete it.asleep; } if (it.truly) { delete it.acBonus; Object.assign(it, it.truly); delete it.truly; } }
  var num = function(id) { var el = document.getElementById(id); return el ? (parseInt(el.value) || 0) : 0; };
  var val = function(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
  var chk = function(id) { var el = document.getElementById(id); return !!(el && el.checked); };

  // set the key to a truthy value, or DELETE it — never leave `undefined` behind
  // (a single undefined value makes Firestore reject the whole cloud save).
  var setDel = function(key, v) { if (v) it[key] = v; else delete it[key]; };

  it.name = val('fx-name') || it.name; if (gift) { setDel('line', val('fx-line')); setDel('init', num('fx-init')); setDel('luck', Math.max(0, num('fx-luck'))); var was = Number(it.hpEach) || 0; setDel('hpEach', num('fx-hpeach')); giftHP(pc, ((Number(it.hpEach) || 0) - was) * (parseInt(pc.level, 10) || 1)); }
  else { it.slot = val('fx-slot'); it.qty = Math.max(1, num('fx-qty')); }
  if (!gift && ['weapon','armor','shield','wearable','light'].indexOf(it.slot) < 0) it.equipped = false;
  setDel('dice', val('fx-dice')); setDel('damageType', val('fx-dtype')); setDel('healDice', val('fx-heal'));
  setDel('magicBonus', num('fx-magic'));
  setDel('toHitBonus', num('fx-tohit'));
  setDel('damageBonus', num('fx-dmgbonus'));
  var cr = parseInt(val('fx-crit')) || 20; setDel('critRange', cr < 20 ? cr : 0);
  var riders = [];
  for (var i = 0; i < 3; i++) {
    var rdd = val('fx-rd-dice-' + i);
    if (rdd) { var rd = { dice: rdd, type: val('fx-rd-type-' + i) || '' }; if (chk('fx-rd-crit-' + i)) rd.onCrit = true; riders.push(rd); }
  }
  setDel('riderDamage', riders.length ? riders : null);
  var ohAb = val('fx-oh-ability'), ohDc = num('fx-oh-dc'), ohCond = val('fx-oh-cond');
  setDel('onHitSave', (ohAb && ohDc && ohCond) ? { ability: ohAb, dc: ohDc, condition: ohCond, duration: num('fx-oh-dur') || 0 } : null);

  // Passive
  setDel('acBonus', num('fx-ac'));
  setDel('speedBonus', num('fx-speed')); setDel('fly', num('fx-fly'));
  setDel('lightFt', num('fx-light'));
  setDel('allAttackBonus', num('fx-allatk'));
  setDel('allDamageBonus', num('fx-alldmg'));
  setDel('saveBonus', num('fx-savebonus'));
  setDel('grantsExtraAttack', chk('fx-extraatk'));
  // Skill bonuses — from the skill dropdowns
  var sk = {}, skAny = false;
  for (var si = 0; si < 3; si++) {
    var kk = val('fx-skill-key-' + si), vv = num('fx-skill-val-' + si);
    if (kk && vv) { sk[kk] = vv; skAny = true; }
  }
  setDel('skillBonus', skAny ? sk : null);
  var stats = {}, any = false;
  ['str','dex','con','int','wis','cha'].forEach(function(s) { var v = num('fx-' + s); if (v) { stats[s] = v; any = true; } });
  setDel('statBonuses', any ? stats : null);
  var raised = {}; Object.keys(ABILITY).forEach(function(k) { var v = num('fx-set-' + k); if (v) raised[k] = v; });
  setDel('statSet', Object.keys(raised).length ? raised : null);

  // Defenses — from the toggle chips
  it.grantResist = fxReadChips('resist'); if (!it.grantResist.length) delete it.grantResist;
  it.grantImmune = fxReadChips('immune'); if (!it.grantImmune.length) delete it.grantImmune;
  it.grantVuln = fxReadChips('vuln'); if (!it.grantVuln.length) delete it.grantVuln;
  it.conditionImmune = fxReadChips('condimmune'); if (!it.conditionImmune.length) delete it.conditionImmune;

  // Granted action + charges
  var an = val('fx-aname');
  setDel('grantAction', an ? {
    name: an, kind: 'attack', range: num('fx-arange') || 5, bonus: num('fx-abonus') || 0,
    dice: val('fx-adice') || '1d6',
    damageType: val('fx-atype') || (typeof inferDamageType === 'function' ? inferDamageType(an) : '')
  } : null);
  // A spell we know. One we don't is left as it was, so older items keep what they had
  var sp = findSpell(val('fx-spell')), had = itemSpell(it); if (sp) setDel('grantSpell', Object.assign(had && had.name === sp.name ? Object.assign({}, it.grantSpell) : {}, { name: sp.name, saveDC: num('fx-spelldc') || 15 })); else if (had) delete it.grantSpell;
  var chMax = num('fx-charges'), chPer = val('fx-recharge');
  setDel('charges', chMax ? { max: chMax, left: (it.charges && typeof it.charges.left === 'number' && it.charges.max === chMax) ? it.charges.left : chMax, per: chPer || '' } : null);

  if (!gift) { it.attune = chk('fx-attune'); if (!it.attune) { delete it.attuned; delete it.attuning; } settleMagic(it); if (val('fx-seen')) veil(it, val('fx-seen')); }
  if (typeof recomputePcCombat === 'function') recomputePcCombat(pc);
  savePartyStorage();
  renderParty();
  renderCombatants();
  var m = document.getElementById('item-fx-modal');
  if (m) m.remove();
  if (gift) { giftsChanged(pc); openGifts(pcId); } else renderInventoryModal(pcId);
}
