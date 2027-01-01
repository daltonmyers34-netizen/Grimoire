// ============================================================
// FIND — one search over everything: monsters, spells, items, conditions,
// rules, and the DM's own people, places and quests. Ctrl+K anywhere, or the
// Look up page.
// ============================================================
var RULES = [
  { name: 'How hard is it?', rows: [['Very easy', 'DC 5'], ['Easy', 'DC 10'], ['Medium', 'DC 15'], ['Hard', 'DC 20'], ['Very hard', 'DC 25'], ['Nearly impossible', 'DC 30']] },
  { name: 'Cover', rows: [['Half', '+2 to AC and Dexterity saves'], ['Three-quarters', '+5 to AC and Dexterity saves'], ['Total', "Can't be targeted"]] },
  { name: 'Range', rows: [['Up to the first number', 'A normal shot, 150 ft for a longbow (150/600)'], ['Up to the second', 'Disadvantage'], ['Past that', 'Out of reach'], ['An enemy within 5 ft', 'Disadvantage on any shot']] },
  { name: 'Concentration', text: 'Constitution save when hurt: DC 10, or half the damage if that is higher. One spell at a time.' },
  { name: 'Death saves', text: 'At 0 HP, roll a d20 each turn. 10 or more is a success. Three of either ends it. A 20 puts you back up with 1 HP, a 1 counts as two failures. Damage while down is a failure, a critical hit is two.' },
  { name: 'Falling', text: '1d6 bludgeoning for every 10 feet, up to 20d6. You land prone.' },
  { name: 'Grapple or shove', text: "Athletics against the target's Athletics or Acrobatics, in place of one attack. Up to one size bigger than you. A shove knocks prone or pushes 5 feet." },
  { name: 'Opportunity attack', text: "Leave an enemy's reach and it can use its reaction for one melee attack. Disengage, teleporting and being pushed don't set it off." },
  { name: 'On your turn', rows: [['Move', 'Up to your speed, split how you like'], ['Action', 'Attack, cast, dash, disengage, dodge, help, hide, ready, search, use something'], ['Bonus action', 'Only if something gives you one'], ['Free', 'Talk, draw a weapon, open a door']] },
  { name: 'Light', rows: [['Dim light', 'Disadvantage on sight-based Perception'], ['Darkness', 'Blinded when looking into it'], ['Torch', 'Bright 20 ft, dim 20 ft more, 1 hour'], ['Lantern', 'Bright 30 ft, dim 30 ft more, 6 hours']] },
  { name: 'Weapons without magic', text: 'Ghosts, wights, werewolves, demons and golems take half damage from them, or none. Magic weapons and arrows get through, and so do spells. Against some, silver or adamantine works too: put it in the weapon\'s name, like Silvered dagger. A smith asks 100 gold to silver a weapon.' },
  { name: 'Slow ground', text: 'Difficult terrain: water, undergrowth, webs, rubble. Every 5 feet costs 10. Crawling costs the same, and both together cost 15. In the air it doesn\'t count.' },
  { name: 'Resting', rows: [['Short rest', '1 hour. Spend Hit Dice to heal.'], ['Long rest', '8 hours. All HP, half your Hit Dice, spell slots, one level of exhaustion.']] },
  { name: 'Travel in a day', rows: [['Fast', '30 miles, −5 to passive Perception'], ['Normal', '24 miles'], ['Slow', '18 miles, and you can sneak']] },
  { name: 'Jumping', text: 'Long jump: your Strength score in feet with a 10-foot run-up, half that standing. High jump: 3 feet plus your Strength modifier, half standing.' },
  { name: 'Damage on the fly', rows: [['A nuisance', '1d10 at levels 1 to 4, 2d10 at 5 to 10'], ['Dangerous', '2d10, then 4d10'], ['Deadly', '4d10, then 10d10']] },
  { name: 'Suffocating', text: 'Hold your breath for 1 minute plus your Constitution modifier. After that, that many rounds (at least 1), then you drop to 0 HP.' },
  { name: 'Two-weapon fighting', text: 'Attack with a light weapon and use a bonus action to attack with another light one. No ability modifier to the second one\'s damage.' },
  { name: 'Surprise', text: "Hidden attackers roll Stealth against everyone's passive Perception. Anyone who notices nothing can't move or act on their first turn, and gets reactions only once that turn ends." }
];

var _findAll = null;
function findIndex() {
  // The library never changes while the page is open; the DM's own things do.
  if (!_findAll) {
    _findAll = MONSTER_DB.map(function(m) { return { k: 'Monster', name: m.name, sub: 'CR ' + m.cr, o: m }; })
      .concat(SPELL_DB.map(function(s) { return { k: 'Spell', name: s.name, sub: s.level ? 'Level ' + s.level : 'Cantrip', o: s }; }))
      .concat(ITEM_LIBRARY.map(function(i) { return { k: 'Item', name: i.name, sub: '', o: i }; }))
      .concat(Object.keys(CONDITION_INFO).map(function(c) { return { k: 'Condition', name: c, sub: '', o: CONDITION_INFO[c] }; }))
      .concat(powerIndex())
      .concat(RULES.map(function(r) { return { k: 'Rule', name: r.name, sub: '', o: r }; }))
      .concat(HOWTO_ALL.map(function(h) { return { k: 'How', name: h.name, sub: '', o: h }; }));
  }
  return party.map(function(p) { return { k: 'Hero', name: p.name, sub: 'Level ' + p.level + ' ' + classSays(p), o: p }; })
    .concat(npcs.map(function(n) { return { k: 'Person', name: n.name, sub: n.role || '', o: n }; }))
    .concat(locations.map(function(l) { return { k: 'Place', name: l.name, sub: l.type || '', o: l }; }))
    .concat(quests.map(function(q) { return { k: 'Quest', name: q.title, sub: q.status === 'active' ? '' : 'Finished', o: q }; }))
    .concat(tonight.list.map(function(s) { return { k: 'Scene', name: sceneTitle(s), sub: '', o: s }; }))
    .concat(handouts.map(function(h) { return { k: 'Handout', name: h.title, sub: '', o: h }; }))
    .concat((homebrewSpells || []).map(function(s) { return { k: 'Spell', name: s.name, sub: 'Yours', o: s }; }))
    .concat(_findAll);
}
// Everything a class or a race can do. The same name in several classes is one line
function powerIndex() {
  var all = {}, put = function(name, who, key) { name = name.replace(/ \([^)]*\)$/, ''); var e = all[name] = all[name] || { k: 'Power', name: name, who: [], o: [] }; if (e.who.indexOf(who) < 0) e.who.push(who); if (e.o.indexOf(key + name) < 0) e.o.push(key + name); };
  Object.keys(CLASSES).forEach(function(c) { (CLASSES[c].gets || []).concat(CLASSES[c].subGets || []).forEach(function(g) { put(g[1], c, c + '/'); }); });
  Object.keys(HERO_RACES).forEach(function(r) { (HERO_RACES[r].traits || []).forEach(function(t) { put(t, r, 'Race/'); }); });
  return Object.keys(all).map(function(n) { var e = all[n]; e.sub = e.who.length > 4 ? e.who.slice(0, 3).join(', ') + ' and more' : sayNames(e.who); return e; });
}
function findIn(q) {
  q = q.trim().toLowerCase(); if (!q) return [];
  var words = q.split(/\s+/);
  return findIndex().map(function(e) {
    if (e.k === 'How') { var f = howtoFits(e.o, words); return f < 0 ? null : { e: e, s: f }; }
    var n = String(e.name || '').toLowerCase(), all = n + ' ' + e.k.toLowerCase() + ' ' + String(e.sub).toLowerCase();
    var s = n === q ? 0 : n.indexOf(q) === 0 ? 1 : n.indexOf(' ' + q) >= 0 ? 2 : n.indexOf(q) >= 0 ? 3 : words.every(function(w) { return all.indexOf(w) >= 0; }) ? 4 : -1;
    // Nothing in the name? A rule or a condition may still talk about it.
    if (s < 0 && q.length > 3 && (e.k === 'Rule' || e.k === 'Condition') && JSON.stringify(e.o).toLowerCase().indexOf(q) >= 0) s = 5;
    return s < 0 ? null : { e: e, s: s };
  }).filter(Boolean).sort(function(a, b) { return a.s - b.s || a.e.name.length - b.e.name.length; }).slice(0, 12).map(function(x) { return x.e; });
}

var _found = {};
function findShow(q, outId) {
  var list = _found[outId] = findIn(q), out = document.getElementById(outId);
  var rules = document.getElementById('rules-grid'); if (outId === 'find-page-out' && rules) rules.hidden = !!q.trim();
  out.innerHTML = (jobFor(q) ? '<button class="find-row" onclick="closeModal(\'find-modal\');openSomebody(\'' + jobFor(q) + '\')"><b>Make up ' + anA(jobFor(q)) + '</b><span>With a want and a secret</span></button>' : '') + list.map(function(e, i) {
    return '<button class="find-row" aria-expanded="false" onclick="findOpen(\'' + outId + '\',' + i + ')"><b>' + esc(e.name) + '</b><span>' + (e.k === 'How' ? 'How to' : e.k) + (e.sub ? ', ' + esc(e.sub) : '') + '</span></button><div class="find-body" id="' + outId + '-' + i + '" hidden></div>';
  }).join('') || (q.trim() && !jobFor(q) ? '<div class="empty-state">Nothing called that.</div>' : '');
  if (list.length === 1 && !jobFor(q)) findOpen(outId, 0);
}
function findOpen(outId, i, stay) {
  var e = _found[outId][i], body = document.getElementById(outId + '-' + i), show = stay || body.hidden;
  document.querySelectorAll('#' + outId + ' .find-body').forEach(function(b) { b.hidden = true; });
  document.querySelectorAll('#' + outId + ' .find-row[aria-expanded]').forEach(function(b, n) { b.classList.toggle('on', show && n === i); b.setAttribute('aria-expanded', show && n === i); });
  body.innerHTML = findBody(e); body.hidden = !show;
}

function para(t) { return t ? '<p>' + esc(t) + '</p>' : ''; }
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function ruleHTML(r) { return r.rows ? '<table class="ref-table">' + r.rows.map(function(x) { return '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td></tr>'; }).join('') + '</table>' : para(r.text); }
var ABILITY = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
function spellText(s) {
  var dmg = s.dice ? s.dice + ' ' + (s.damageType || (s.kind === 'heal' ? 'healing' : '')) : '', mix = workOf(s.name).mix; if (mix && dmg) dmg += ' and ' + mix.dice + ' ' + mix.type;
  var how = s.kind === 'save' ? cap(ABILITY[s.saveAbility] || s.saveAbility) + ' save' : s.kind === 'attack' ? 'Spell attack' : '';
  return [how, dmg.trim(), s.range ? 'range ' + s.range + ' ft' : '', s.aoeFt ? (workOf(s.name).ft || s.aoeFt) + ' ft ' + (workOf(s.name).shape === 'wall' ? 'wall' : s.aoeShape || 'radius') : '', s.applyCondition ? 'causes ' + s.applyCondition : '', s.upcastDice ? '+' + s.upcastDice + ' for each higher slot' : '', s.concentration ? 'concentration' : ''].filter(Boolean).join(', ');
}
function findBody(e) {
  var o = e.o, go = function(label, js) { return '<button class="btn btn-ghost btn-sm" onclick="' + js + '">' + label + '</button>'; }, shut = "closeModal('find-modal');";
  if (e.k === 'How') return howtoHTML(o);
  if (e.k === 'Rule') return ruleHTML(o);
  if (e.k === 'Condition') return para(o);
  if (e.k === 'Power') {
    Promise.all(o.map(readPower)).then(function(t) {
      var b = document.getElementById('find-power'); if (!b) return;
      var same = t.every(function(x) { return x === t[0]; }) || o.length === 1;
      b.innerHTML = same ? powerHTML(t[0]) : t.map(function(x, i) { return x ? '<p><b>' + esc(o[i].split('/')[0]) + '</b></p>' + powerHTML(x) : ''; }).join('') || para('No text for this one.');
    });
    return '<div id="find-power"></div>';
  }
  if (e.k === 'Monster') return para(o.hp + ' HP, AC ' + o.ac + ', CR ' + o.cr + (o.creatureType ? ', ' + o.creatureType : '')) + statBlock(o.name) +
    '<div class="chips mt-2">' + go('Add to the fight', shut + 'findAddMonster(\'' + esc(o.name.replace(/'/g, "\\'")) + '\')') + '</div>';
  if (e.k === 'Spell') {
    readSpell(o.name).then(function(t) { var b = document.getElementById('find-spell'); if (t && b) b.innerHTML = spellTextHTML(t); });
    return para(cap(spellText(o))) + '<div id="find-spell">' + para(o.desc) + '</div>';
  }
  if (e.k === 'Item') return para(o.desc) + (party.length ? '<div class="chips mt-2">' + party.map(function(p) { return go('Give to ' + esc(p.name), 'findGiveItem(this,\'' + esc(o.name.replace(/'/g, "\\'")) + '\',' + p.id + ')'); }).join('') + '</div>' : '');
  if (e.k === 'Hero') return '<div class="chips mt-2">' + go('Sheet', shut + 'editPlayer(' + o.id + ')') + go('Bag', shut + 'openInventoryModal(' + o.id + ')') + '</div>';
  if (e.k === 'Person') return para(o.desc) + para(o.personality) + '<div class="chips mt-2">' + go('Open', shut + 'showNPCDetail(' + o.id + ')') + (o.met ? '' : go('They meet ' + firstName(o), shut + 'askMeet(' + o.id + ')')) + '</div>';
  if (e.k === 'Place') return para(o.desc) + para(locationSecrets(o)) + '<div class="chips mt-2">' + go('Edit', shut + "switchTab('locations');editLocation(" + o.id + ')') + '</div>';
  if (e.k === 'Scene') return '<p>' + sceneLine(o) + '</p>' + para(o.say) + para(o.notes) + '<div class="chips mt-2">' + (o.id === tonight.at ? '' : go(o.map === 'stay' ? 'Bring them in' : 'Go there', shut + 'sceneGo(' + o.id + ')')) + go('Edit', shut + "switchTab('tonight');sceneEdit(" + o.id + ')') + '</div>';
  if (e.k === 'Handout') return para(o.text) + para(handWho(o)) + '<div class="chips mt-2">' + go('Hand it out', shut + 'askHand(' + o.id + ')') + go('Edit', shut + 'editHandout(' + o.id + ')') + '</div>';
  return para(o.notes) + '<div class="chips mt-2">' + go('Open', shut + "switchTab('quests');editQuest(" + o.id + ')') + '</div>';
}
function findAddMonster(name) {
  var m = knownMonster(name); if (!m) return;
  var init = kinInit(m.name, m.init);
  addCreature({ name: m.name, hp: m.hp, maxHp: m.hp, ac: m.ac, init: init, type: 'enemy' });
  playSide('order'); showToast(m.name + ' is in the turn order at ' + init, 'success');
}
function findGiveItem(btn, name, pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }), it = ITEM_LIBRARY.find(function(i) { return i.name === name; }); if (!pc || !it) return;
  (pc.inventory = pc.inventory || []).push(newItem(it.name));
  recomputePcCombat(pc); savePartyStorage(); renderParty(); if (window.cloudSave) window.cloudSave();
  btn.textContent = pc.name + ' has it'; btn.disabled = true;
}

function openFind() {
  openModal('find-modal'); var i = document.getElementById('find-input'); i.value = ''; findShow('', 'find-out'); i.focus();
}
document.addEventListener('keydown', function(e) {
  if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') { e.preventDefault(); if (!document.getElementById('login-screen')) openFind(); return; }
  var t = e.target, out = t.id === 'find-input' ? 'find-out' : t.id === 'find-page' ? 'find-page-out' : '';
  if (e.key === 'Escape') closeModal('find-modal');
  if (out && e.key === 'Enter' && _found[out] && _found[out].length) findOpen(out, 0, true);
  if (out && e.key === 'ArrowDown') { var b = document.querySelector('#' + out + ' .find-row'); if (b) { e.preventDefault(); b.focus(); } }
  if (t.classList && t.classList.contains('find-row') && /^Arrow(Up|Down)$/.test(e.key)) {
    var rows = [].slice.call(t.parentNode.querySelectorAll('.find-row')), n = rows[rows.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1)]; e.preventDefault(); if (n) n.focus();
  }
});
document.addEventListener('DOMContentLoaded', function() {
  document.getElementById('rules-grid').innerHTML = RULES.map(function(r) { return '<div class="ref-card"><div class="ref-card-title">' + esc(r.name) + '</div>' + ruleHTML(r) + '</div>'; }).join('') +
    '<div class="ref-card"><div class="ref-card-title">Conditions</div>' + Object.keys(CONDITION_INFO).map(function(c) { return '<p style="margin:6px 0;"><b>' + esc(c) + '.</b> <span class="dim">' + esc(CONDITION_INFO[c]) + '</span></p>'; }).join('') + '</div>';
});
