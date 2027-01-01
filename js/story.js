// ============================================================
// STORY — "Last time", written from what really happened.
// The app remembers the moments people will talk about (fights, who fell and who
// got them up, the killing blow, the good loot, quests, levels), turns them into
// a few plain sentences, and the DM edits them before the players see a word.
// ============================================================
var story = defaultStory();
var telling = null;      // on the TV right now. Not saved
var _seen = null;        // the campaign as we last looked at it
function defaultStory() { return { beats: [], draft: '', draftAt: 0, recap: null, old: [] }; }

// ── Noticing ─────────────────────────────────────────────────
// One look at the whole campaign, compared with the look before. No matter which
// button or phone caused a change, it is noticed here once.
function lookAround() {
  var L = { heroes: {}, foes: {}, quests: {}, items: {}, active: combatActive };
  party.forEach(function(p) { L.heroes[p.id] = { name: p.name, level: parseInt(p.level) || 1 }; (p.inventory || []).forEach(function(i) { L.items[i.id] = 1; }); });
  (partyInventory || []).forEach(function(i) { L.items[i.id] = 1; });
  combatants.forEach(function(c) { L.foes[c.id] = { hp: c.hp, dead: !!c.isDead }; });
  quests.forEach(function(q) { L.quests[q.id] = q.status; });
  return L;
}
function storyBaseline() { _seen = lookAround(); }
function remember(k, fields) {
  var b = Object.assign({ id: uniqueId(), t: Date.now(), k: k }, fields);
  story.beats.push(b); if (story.beats.length > 120) story.beats.shift();
  if (document.body.dataset.tab === 'story') renderStory();
  return b;
}
function openFight() { for (var i = story.beats.length - 1; i >= 0; i--) if (story.beats[i].k === 'fight') return story.beats[i].over ? null : story.beats[i]; return null; }
// "goblin" for a creature out of the book, "Strahd" for somebody with a name
function foeName(c) { var n = baseCreatureName(c.name).trim(); return statsFor(c) && statsName(c) === n.toLowerCase() || knownMonster(n) ? low(n) : n; }
// Who did that? The last result on the table, if it is fresh and names them
function whoDid(name) {
  var r = window.lastActionResult; if (!r || Date.now() - new Date(r.ts).getTime() > 9000) return null;
  var hit = r.target === name || (r.targets || []).some(function(t) { return t.name === name; });
  return hit ? { who: r.attacker || r.caster || '', crit: !!r.crit, how: r.actionName || r.spellName || '', spell: !!(r.spell || r.kind === 'spell') } : null;
}
function isHero(name) { return party.some(function(p) { return p.name === name; }); }
function fineThing(i) { return i.rarity && !/common/i.test(i.rarity) || /uncommon/i.test(i.rarity || '') || i.magicBonus || i.charges || (i.riderDamage || []).length || i.statSet || i.acBonus && i.slot !== 'armor' && i.slot !== 'shield' || itemValue(i) >= 200; }

function watchStory() {
  if (!_seen) { storyBaseline(); return; }
  var was = _seen, now = _seen = lookAround(), fight = combatActive ? openFight() : null, changed = 0, add = function(k, f) { changed++; return remember(k, f); };
  // Fights
  if (combatActive && !fight) {
    var s = liveScene(); fight = add('fight', { foes: {}, dead: {}, place: s && s.template !== 'board' ? s.name : sceneSign() });
  }
  if (fight) combatants.forEach(function(c) {
    if (c.type !== 'enemy' || c.hidden) return;
    if (!fight.foes[c.id]) { fight.foes[c.id] = foeName(c); changed++; }
    if (c.hp <= 0 && !fight.dead[c.id]) {
      fight.dead[c.id] = 1; changed++; var d = whoDid(c.name); if (!d || !isHero(d.who)) return;
      // One killing blow per fight: the boss's, or else the last
      var had = story.beats.filter(function(b) { return b.k === 'kill' && b.fight === fight.id; })[0], boss = isBoss(c);
      if (had && had.boss && !boss) return; if (had && !had.boss) story.beats.splice(story.beats.indexOf(had), 1);
      add('kill', { fight: fight.id, who: d.who, foe: fight.foes[c.id], id2: c.id, boss: boss, crit: d.crit, how: d.spell ? d.how : '' });
    }
  });
  if (!combatActive && was.active) { var f = openFight(); if (f) { f.over = true; f.lost = combatants.some(isAllyHero) && combatants.filter(isAllyHero).every(function(c) { return c.hp <= 0; }); changed++; if (!Object.keys(f.foes).length) story.beats.splice(story.beats.indexOf(f), 1); } }
  // Heroes going down, and who got them up
  combatants.forEach(function(c) {
    var o = was.foes[c.id]; if (!o || !isAllyHero(c)) return;
    if (c.isDead && !o.dead) { add('died', { who: c.name, by: c.hurtLast || '' }); return; }
    if (o.hp > 0 && c.hp <= 0) add('down', { who: c.name });
    if (o.hp <= 0 && c.hp > 0) for (var i = story.beats.length - 1; i >= 0; i--) { var b = story.beats[i]; if (b.k === 'down' && b.who === c.name) { if (!b.up) { var by = whoDid(c.name); b.up = by && isHero(by.who) ? by.who : 'someone'; changed++; } break; } }
  });
  quests.forEach(function(q) {
    var o = was.quests[q.id];
    if (!o && q.status === 'active') add('quest', { what: q.title, by: q.giver || '' });
    else if (o && o !== q.status && q.status !== 'active') add(q.status === 'resolved' ? 'done' : 'gaveup', { what: q.title });
  });
  party.forEach(function(p) {
    var o = was.heroes[p.id]; if (!o) { add('joined', { who: p.name }); return; }
    if ((parseInt(p.level) || 1) > o.level) add('level', { who: p.name, level: parseInt(p.level) });
    (p.inventory || []).forEach(function(i) { if (!was.items[i.id] && fineThing(i)) add('got', { who: p.name, what: i.name }); });
  });
  if (changed && window.cloudSave) window.cloudSave();
}
function isAllyHero(c) { return c.type === 'ally' && isHero(c.name); }
setInterval(watchStory, 2000);

// ── Writing ──────────────────────────────────────────────────
var COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function manyOf(n) {
  var of = n.match(/^(\S+)( of .*)$/); if (of) return manyOf(of[1]) + of[2];
  if (/(duergar|drow|kuo-toa|sheep|deer|fish|undead)$/i.test(n)) return n;
  return /man$/.test(n) ? n.replace(/man$/, 'men') : /[^o]f$/.test(n) ? n.replace(/f$/, 'ves') : /[^aeiou]y$/.test(n) ? n.replace(/y$/, 'ies') : /(s|x|ch|sh)$/.test(n) ? n + 'es' : n + 's';
}
// Creatures in one breath: "four mummies and Lord Vask". `fresh`: nobody has met them yet, so "a minotaur skeleton"
function sayWho(list, fresh) {
  var n = {}; list.forEach(function(c) { var k = c.type === 'ally' ? c.name : c.name.replace(/ \d+$/, ''); (n[k] = n[k] || []).push(c); });
  return sayNames(Object.keys(n).map(function(k) { var l = n[k].length; return l > 1 ? (COUNT[l] || l) + ' ' + low(manyOf(k)) : fresh && n[k][0].type !== 'ally' && foeName(n[k][0]) === low(k) ? (/^[aeiou]/i.test(k) ? 'an ' : 'a ') + low(k) : n[k][0].name; }));
}
function theFoe(n) { return n === low(n) ? 'the ' + n : n; }
function theItem(n) { return /^(the|an?) /i.test(n) ? n : 'the ' + n; }
function sayFoes(f) {
  var n = {}; Object.keys(f.foes).forEach(function(id) { n[f.foes[id]] = (n[f.foes[id]] || 0) + 1; });
  return sayNames(Object.keys(n).map(function(k) { return n[k] > 1 ? (COUNT[n[k]] || n[k]) + ' ' + manyOf(k) : k !== low(k) ? k : (/^[aeiou]/.test(k) ? 'an ' : 'a ') + k; }));
}
// "at the rope bridge", but names people chose keep their capitals
function atPlace(p) { return !p ? '' : /^the /i.test(p) ? ' at the ' + (/sea$/i.test(p) ? 'open sea' : low(p.slice(4))) : ' at ' + p; }
function sayBeat(b) {
  var q = function(s) { return '“' + String(s).replace(/[.\s]+$/, '') + '”'; };
  switch (b.k) {
    case 'fight': return 'You ' + (b.lost ? 'lost a fight with ' : 'fought ') + sayFoes(b) + atPlace(b.place).replace('at the open sea', 'on the open sea') + (b.over && !b.lost && Object.keys(b.foes).every(function(id) { return b.dead[id]; }) ? ' and won' : '') + '.';
    case 'kill': return b.who + ' killed ' + theFoe(b.foe) + (b.crit ? ' with a critical hit' : b.how ? ' with ' + b.how : '') + '.';
    case 'down': return b.who + ' went down' + (!b.up ? '' : b.up === b.who ? ' and got back up alone' : b.up === 'someone' ? ' but got back up' : ', and ' + b.up + ' got them back up') + '.';
    case 'died': return b.who + ' died' + (b.by ? ', killed by ' + b.by : '') + '.';
    case 'met': return 'You met ' + sayMet(b) + '.';
    case 'joined': return b.who + ' joined the party.';
    case 'level': return b.who + ' reached level ' + b.level + '.';
    case 'got': return b.who + ' got ' + theItem(b.what) + '.';
    case 'quest': return 'You took on ' + q(b.what) + (b.by ? ' for ' + tableName(b.by) : '') + '.';
    case 'done': return 'You finished ' + q(b.what) + '.';
    case 'gaveup': return 'You gave up on ' + q(b.what) + '.';
    default: return b.text.replace(/([^.!?”])$/, '$1.');
  }
}
// Things of a kind go in one sentence; a fight, and what follows it, get their own paragraph
function writeRecap(beats) {
  // A quest begun and finished in one evening is told once
  beats = beats.filter(function(b) { return b.k !== 'quest' || !beats.some(function(o) { return o.k === 'done' && o.what === b.what; }); });
  // Two levels in one evening are told once, at the higher one
  beats = beats.filter(function(b, i) { return b.k !== 'level' || !beats.some(function(o, j) { return j > i && o.k === 'level' && o.who === b.who && storyDay(o.t) === storyDay(b.t); }); });
  var out = '', i = 0, inFight = false, take = function(k, same) { var l = []; while (beats[i] && beats[i].k === k && (!l.length || !same || same(l[0], beats[i]))) l.push(beats[i++]); return l; };
  while (i < beats.length) {
    var b = beats[i], line, fightish = ['kill', 'down', 'died', 'scene'].indexOf(b.k) >= 0, gap = b.k === 'fight' || (inFight && !fightish);
    if (b.k === 'level') { var l = take('level', function(a, c) { return a.level === c.level; }); line = (l.length > 2 && l.length >= party.length ? 'Everyone' : sayNames(l.map(function(x) { return x.who; }))) + ' reached level ' + b.level + '.'; }
    else if (b.k === 'joined') line = sayNames(take('joined').map(function(x) { return x.who; })) + ' joined the party.';
    else if (b.k === 'met') { var m = take('met'); line = 'You met ' + (m.length > 1 ? sayNames(m.map(function(x) { return x.who; })) : sayMet(m[0])) + '.'; }
    else if (b.k === 'got') { var by = {}; take('got').forEach(function(x) { (by[x.who] = by[x.who] || []).push(theItem(x.what)); }); line = sayNames(Object.keys(by).map(function(w) { return w + ' got ' + sayNames(by[w]); })) + '.'; }
    else { line = sayBeat(b); i++; }
    if (b.k === 'fight') inFight = true; else if (!fightish) inFight = false;
    out += (out ? (gap ? '\n\n' : ' ') : '') + line;
  }
  return out;
}

// ── The page ─────────────────────────────────────────────────
// Once the DM has changed the words, only what happens after that is added to them
function recapText() {
  if (!story.draft) return writeRecap(story.beats);
  var more = writeRecap(story.beats.filter(function(b) { return b.t > story.draftAt; }));
  return story.draft + (more ? '\n\n' + more : '');
}
function setDraft(t) { story.draft = t; story.draftAt = Date.now(); storySaved(); }
function storyDay(t) { return new Date(t).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }); }
function renderStory() {
  var box = document.getElementById('story-page'); if (!box) return;
  var a = document.activeElement; if (a && box.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName)) return; // not under the DM's hands
  var r = story.recap, day = '', html = '<div class="story-cols"><div>';
  html += '<div class="panel"><div class="panel-title">For next time</div>' + (recapText() ?
    '<textarea id="recap-draft" class="notes-area" aria-label="The recap" oninput="setDraft(this.value)">' + esc(recapText()) + '</textarea>' +
    '<div class="chips mt-3"><button class="btn btn-gold" onclick="showRecap()">Show the players</button>' +
      (window.ANTHROPIC_KEY ? '<button class="btn btn-ghost" id="recap-ai" onclick="polishRecap()">Rewrite it with AI</button>' : '') +
      (story.draft ? '<button class="btn btn-ghost" onclick="story.draft=\'\';storySaved();renderStory()">Start again from the list</button>' : '') + (gameAhead(nextGame) ? '' : '<button class="btn btn-ghost" onclick="switchTab(\'next\')">Find the next evening</button>') + '</div>'
    : '<p class="empty-state">Play, and it writes itself: fights, who went down, good loot, quests and levels. Change anything you like, then show it to the players when you sit down again.</p>') + '</div>';
  if (r) html += '<div class="panel"><div class="panel-title">On the players\' phones</div><textarea class="notes-area" aria-label="The recap players see" oninput="story.recap.text=this.value;storySaved()">' + esc(r.text) + '</textarea>' +
    '<div class="chips mt-3"><button class="btn ' + (telling && !telling.hand && !telling.who ? 'btn-gold' : 'btn-ghost') + '" onclick="tellOnTV()">' + (telling && !telling.hand && !telling.who ? 'Clear it off the TV' : 'Show it on the TV') + '</button><button class="btn btn-ghost" onclick="hideRecap()">Take it off their phones</button></div></div>';
  html += '</div><div><div class="panel"><div class="panel-title">What happened</div>' + story.beats.map(function(b) {
    var d = storyDay(b.t), h = d === day ? '' : '<h3 class="story-day">' + d + '</h3>'; day = d;
    return h + '<div class="story-beat"><span>' + esc(sayBeat(b)) + '</span><button class="btn btn-ghost btn-sm" onclick="forgetBeat(' + b.id + ')">Leave out</button></div>';
  }).join('') + '<form class="story-add" onsubmit="addBeat(event)"><input id="beat-text" aria-label="Something else that happened" placeholder="Something else that happened" autocomplete="off"><button class="btn btn-ghost">Add</button></form></div>' +
  (story.old.length ? '<details class="panel"><summary>Earlier</summary>' + story.old.map(function(o) { return '<h3 class="story-day">' + storyDay(o.at) + '</h3><p class="story-old">' + esc(o.text) + '</p>'; }).join('') + '</details>' : '') + '</div></div>';
  box.innerHTML = html;
}
function storySaved() { if (window.cloudSave) window.cloudSave(); }
function forgetBeat(id) { story.beats = story.beats.filter(function(b) { return b.id !== id; }); storySaved(); renderStory(); }
function addBeat(e) {
  e.preventDefault(); var i = document.getElementById('beat-text'), t = i.value.trim(); if (!t) { fillIn(i, 'What happened? Type it'); return; }
  i.blur(); remember('note', { text: t }); storySaved(); renderStory(); document.getElementById('beat-text').focus();
}
function showRecap() {
  var text = recapText().trim(); if (!text) return;
  if (story.recap) story.old = [story.recap].concat(story.old).slice(0, 30);
  var open = combatActive ? openFight() : null; // a fight still going belongs to next time too
  story.recap = { id: uniqueId(), text: text, at: Date.now() }; story.beats = open ? [open] : []; story.draft = '';
  if (window.cloudSaveNow) window.cloudSaveNow(); renderStory(); showToast('It\'s on their phones', 'success');
}
function hideRecap() { if (!story.recap) return; story.old = [story.recap].concat(story.old).slice(0, 30); story.recap = null; telling = null; if (window.cloudSaveNow) window.cloudSaveNow(); renderStory(); }
function tellOnTV() { telling = telling && !telling.hand && !telling.who ? null : { id: uniqueId() }; storySaved(); renderStory(); if (telling && !tvConnected()) showToast('It shows when the 3D table is open', 'info'); }
async function polishRecap() {
  var b = document.getElementById('recap-ai'), was = recapText(); b.disabled = true; b.textContent = 'Writing';
  try {
    var t = await askClaude('A Dungeon Master will read this out at the start of a game night, so the players remember last time. Rewrite it so it sounds like one person telling friends what happened. Keep every fact and every name. Add nothing that is not here. Plain words, past tense, short sentences, under 150 words, no title, no lists, no dashes.\n\n' + was, null, 500);
    if (recapText() === was) setDraft(String(t).trim());
  } catch (e) { showToast(e.message, 'danger'); }
  if (document.activeElement) document.activeElement.blur(); renderStory();
}
