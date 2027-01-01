// ============================================================
// STAGE — the DM's side of the Living Table.
// Turns a typed scene into a place, tells the TV window what to show, and
// keeps every place the way the party left it. Rules stay with the DM:
// nothing here changes hit points unless the DM presses the button.
// ============================================================

var stage = defaultStage();
var stageDraft = '';              // text in the scene box, survives redraws
var stageOverride = {};           // chips the DM flipped by hand
var _tv = { chan: null, seen: 0, last: '', win: null };

function defaultStage() { return { v: 1, liveId: '', camera: 'auto', scenes: {}, prevMap: null }; }
function migrateStage(s) {
  var d = defaultStage();
  if (!s || typeof s !== 'object') return d;
  d.liveId = s.liveId || ''; d.camera = s.camera || 'auto'; d.prevMap = s.prevMap || null;
  Object.keys(s.scenes || {}).forEach(function(id) {
    var c = s.scenes[id]; if (!c || !c.template) return;
    d.scenes[id] = Object.assign({ id: id, name: 'A place', text: '', fog: 0.4, time: 'dusk', weather: '', lurker: false, stirs: 0, torches: true, fates: {}, step: 0 }, c);
    if (c.template !== 'rope-bridge' && c.template !== 'board' && !PLACES[c.template]) d.scenes[id].template = 'board';
    d.scenes[id].bridge = { cuts: ((c.bridge && c.bridge.cuts) || []).filter(function(k) { return ['nw', 'sw', 'ne', 'se'].indexOf(k) >= 0; }).slice(0, 4) };
  });
  if (!d.scenes[d.liveId]) d.liveId = '';
  return d;
}
function liveScene() { return stage.liveId ? stage.scenes[stage.liveId] || null : null; }
function stageCuts() { var s = liveScene(); return s && s.bridge ? s.bridge.cuts : []; }

// What the TV and phones may know about the place (never the DM's own text)
function stageForPlayers() {
  var s = liveScene();
  var e = entrance && combatants.find(function(c) { return c.id === entrance.id; });
  return { camera: stage.camera, trip: voyage && !combatActive ? voyage : null, place: sceneSign(), day: dayForPlayers(), enter: e && !e.hidden ? Object.assign({}, entrance) : null, tell: telling && telling.who ? { id: telling.id, who: telling.who } : telling && telling.hand ? { id: telling.id, hand: telling.hand } : telling && story.recap && !combatActive ? { id: telling.id, text: story.recap.text } : null, scene: s ? {
    id: s.id, template: s.template, name: s.name === 'This Place' ? '' : s.name, fog: s.fog, time: s.time, weather: s.weather,
    lurker: !!s.lurker, stirs: s.stirs || 0, torches: s.torches !== false, bridge: { cuts: s.bridge.cuts.slice() }, fates: Object.assign({}, s.fates),
    step: s.step || 0, settled: !s.fallen || !!s.fallen.done
  } : null };
}

// ── Reading a typed scene ────────────────────────────────────
var STAGE_WORDS = [
  ['bridge', /\b(bridge|gorge|chasm|ravine|canyon|crevasse)\b/i], ['lurker', /something (moving|moves|stirs?|stirring|swims?|lurks?|lurking|waits|waiting)|underneath|(moving|lurking|waiting|swimming) (below|beneath)|serpent|eyes in the/i],
  ['torches', /torch|brazier|lantern|firelight/i]
];
var STAGE_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12, pair: 2, couple: 2 };
var PLACE_ORDER = ['lair', 'ship', 'tavern', 'crypt', 'swamp', 'town', 'forest'];
function placeLabel(k) { return k === 'rope-bridge' ? 'Rope bridge' : PLACES[k] ? PLACES[k].label : ''; }
function readScene(text) {
  var t = String(text || ''), out = { template: '', step: 0, fog: 0.25, time: 'dusk', weather: '', lurker: false, torches: true, foes: [], heroes: true, name: '' };
  if (STAGE_WORDS[0][1].test(t)) out.template = 'rope-bridge';
  else { PLACE_ORDER.some(function(k) { if (PLACES[k].re.test(t.replace(/\bin ruins\b/i, ''))) { out.template = k; return true; } return false; }); }
  var P = PLACES[out.template]; if (P) { out.fog = P.fog; out.time = P.time; if (/burn(ed|t)( down| out)?\b|in ruins|ruined|collapsed|destroyed/i.test(t)) out.step = P.steps.length; else if (/burning|on fire|ablaze|in flames/i.test(t) && P.steps[0].type === 'fire') out.step = 1; }
  out.lurker = STAGE_WORDS[1][1].test(t);
  if (/no (torch|light|fire)|unlit|pitch.?black/i.test(t)) out.torches = false;
  if (/no (fog|mist)|clear (sky|day|night|air)/i.test(t)) out.fog = 0; else if (/(heavy|thick|dense|deep|choking) (\w+ )?(fog|mist)/i.test(t)) out.fog = 0.85; else if (/(light|thin|faint) (fog|mist)|haze/i.test(t)) out.fog = 0.35; else if (/fog|mist/i.test(t)) out.fog = 0.6;
  if (/night|midnight|moon|dark/i.test(t)) out.time = 'night'; else if (/\bday|noon|morning|sunny|midday/i.test(t)) out.time = 'day'; else if (/dusk|sunset|dawn|evening|twilight/i.test(t)) out.time = 'dusk';
  if (/storm|thunder|lightning/i.test(t)) out.weather = 'storm'; else if (/snow|blizzard|ice|icy|winter/i.test(t)) out.weather = 'snow'; else if (/rain|drizzl|downpour/i.test(t)) out.weather = 'rain';
  // Creatures the monster list knows, longest names first so "goblin boss" isn't "goblin"
  var rest = ' ' + sansMasks(t).toLowerCase().replace(/[^a-z0-9' ]/g, ' ') + ' ';
  MONSTER_DB.slice().sort(function(a, b) { return b.name.length - a.name.length; }).forEach(function(m) {
    var n = m.name.toLowerCase(), re = new RegExp("\\b(?:(\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|pair of|couple of)\\s+)?(?:\\w+\\s)?(" + n.replace(/[^a-z' ]/g, '.').replace(/(l|r)f$/, '$1(?:f|ve)') + ")(e?s)?\\b");
    var hit = rest.match(re); if (!hit) return;
    if (m.extra && !hit[3] && !(hit[1] && hit[0].trim() === hit[1].trim() + ' ' + hit[2])) return; // "a cat" yes, "the Red Lion" no
    var w = (hit[1] || '').split(' ')[0], count = parseInt(w, 10) || STAGE_NUM[w] || (hit[3] ? 2 : 1);
    var mask = maskIn(t, m.name); out.foes.push(Object.assign({ name: m.name, count: Math.min(12, count) }, mask ? { mask: mask } : {})); rest = rest.replace(hit[0], ' ');
  });
  // "a red dragon" or just "a dragon": pick a grown one
  var hue = rest.match(/\b(ancient|adult|young)?\s*(red|blue|green|black|white|brass|copper|gold|silver)\s+dragons?\b/) || (/\bdragons?\b/.test(rest) ? ['', '', 'red'] : null);
  if (hue && !out.foes.some(function(f) { return /dragon/i.test(f.name); })) { var cap = function(w) { return w.charAt(0).toUpperCase() + w.slice(1); }, dn = [hue[1] || 'adult', 'adult', 'young', 'ancient'].map(function(a) { return cap(a) + ' ' + cap(hue[2]) + ' Dragon'; }).find(function(n) { return MONSTER_DB.some(function(m) { return m.name === n; }); }); if (dn) out.foes.push({ name: dn, count: 1 }); }
  // Players see a place's name on the TV, so it is only ever what stands before a colon: "Old mill: forest at night"
  var named = t.match(/^\s*([^:,.;]{2,40}):\s*\S/); out.name = named ? named[1].trim() : '';
  return out;
}
function sceneDraft() { return Object.assign(readScene(stageDraft), { clear: !combatActive }, stageOverride); }

// ── Building a place ─────────────────────────────────────────
function gorgeMap() {
  return Object.assign(defaultMapState(), { cols: 24, rows: 12, ground: 'grass', seed: 11, hiddenFromPlayers: false,
    gorge: { x0: 8, x1: 15, y0: 5, y1: 6, cols: 24, rows: 12, seed: 11 } });
}
var STAGE_SPOTS = { ally: [[7, 5], [6, 6], [5, 5], [4, 6], [5, 4], [4, 7], [3, 5], [3, 6]], foe: [[16, 6], [18, 5], [18, 7], [17, 4], [19, 6], [17, 8], [20, 5], [20, 7]] };
function placeOnBanks(all) {
  var P = placeOf(mapState), SP = P ? Object.assign({}, PLACE_SPOTS, P.spots) : STAGE_SPOTS;
  var used = {}, a = 0, f = 0;
  if (all) mapState.tokens = {};
  Object.keys(mapState.tokens).forEach(function(id) { var p = mapState.tokens[id]; used[p.x + ',' + p.y] = 1; });
  combatants.forEach(function(c) {
    if (mapState.tokens[c.id]) return;
    var list = c.type === 'ally' ? SP.ally : SP.foe, i = c.type === 'ally' ? a : f, spot = null;
    while (i < list.length && (used[list[i].join(',')] || placeSolid(mapState, list[i][0], list[i][1]))) i++;
    if (i < list.length) { spot = list[i]; if (c.type === 'ally') a = i + 1; else f = i + 1; }
    else for (var y = 0; y < mapState.rows && !spot; y++) for (var x = 0; x < (P ? 11 : 6) && !spot; x++) { var px = c.type === 'ally' ? x : mapState.cols - 1 - x; if (!used[px + ',' + y] && !placeSolid(mapState, px, y)) spot = [px, y]; }
    if (spot) { used[spot.join(',')] = 1; mapState.tokens[c.id] = { x: spot[0], y: spot[1] }; }
  });
}
// Is this one of the Living Table's own maps, not one the DM drew?
function onStage(m) { return !!(m && (m.gorge || m.place)); }
function freshStageMap(k) { return k === 'rope-bridge' ? gorgeMap() : Object.assign(defaultMapState(), placeMap(k)); }
// The map being left is put away so nothing the DM drew is lost
function putMapAway() {
  var s = liveScene();
  if (s && s.template !== 'board' && onStage(mapState)) s.map = JSON.parse(JSON.stringify(mapState));
  else if (!onStage(mapState)) stage.prevMap = JSON.parse(JSON.stringify(mapState));
}
// Enemies left over from the last place. During a fight they stay unless you say so.
function oldFoes(d) { return combatants.filter(function(c) { return c.type === 'enemy' && !d.foes.some(function(f) { return f.name.toLowerCase() === baseCreatureName(c.name).toLowerCase(); }); }); }
// A new place for the world to remember, and it is the one on stage
function stageRecord(d, text) {
  var s = { id: 's' + uniqueId(), template: d.template || 'board', name: d.name || '', text: text, fog: d.fog, time: d.time, weather: d.weather,
    lurker: !!d.lurker, stirs: 0, torches: d.torches, bridge: { cuts: [] }, fates: {}, step: d.step || 0, made: Date.now() };
  stage.scenes[s.id] = s; stage.liveId = s.id; stage.camera = 'auto'; return s;
}
function stageBuild() {
  var d = sceneDraft();
  if (!stageDraft.trim() && !d.template) { showToast('Type a scene first, like "rope bridge over a gorge, heavy fog"', 'info'); return; }
  snapshotBeforeAction('setting the scene', true); if (d.template && sceneById(mapState.sceneId)) sceneStow(); putMapAway();
  if (!d.template && onStage(mapState)) restorePrevMap();
  var s = stageRecord(Object.assign({}, d, { name: d.name || (PLACES[d.template] ? PLACES[d.template].name : d.template ? 'The Rope Bridge' : 'This Place') }), stageDraft);
  var old = oldFoes(d); if (d.clear) { combatants = combatants.filter(function(c) { return old.indexOf(c) < 0; }); old.forEach(function(c) { if (mapState.tokens) delete mapState.tokens[c.id]; if (stage.prevMap && stage.prevMap.tokens) delete stage.prevMap.tokens[c.id]; }); }
  if (d.heroes) hereHeroes().forEach(function(pc) { if (!combatants.some(function(c) { return c.name === pc.name && c.type === 'ally'; })) addHero(pc, 0); });
  d.foes.forEach(function(f) {
    var have = combatants.filter(function(c) { return c.hp > 0 && (c.mask ? trueName(c) : c.type === 'enemy' ? baseCreatureName(c.name) : '').toLowerCase() === f.name.toLowerCase(); }).length, m = knownMonster(f.name);
    for (var i = have; i < f.count; i++) addCreature({ name: f.name, type: 'enemy', hp: m.hp, maxHp: m.hp, ac: m.ac, init: kinInit(f.name, m.init), cr: m.cr }, { batch: true }), f.mask && putMask(combatants[combatants.length - 1], f.mask, false);
  });
  if (s.template !== 'board') { mapState = freshStageMap(s.template); placeOnBanks(true); }
  stageDraft = ''; stageOverride = {};
  stageRefresh(); finishRosterChange();
  logCombat('' + s.name, 'round');
  showToast(s.name + ' is on the table', 'success');
}
function restorePrevMap() {
  if (!onStage(mapState)) return;
  mapState = stage.prevMap || defaultMapState(); stage.prevMap = null;
  mapState.tokens = mapState.tokens || {};
}
function stageGo(id) {
  var s = stage.scenes[id]; if (!s || stage.liveId === id) return;
  var planned = tonight.list.find(function(p) { return p.stageId === id && p.kept; }); if (planned) return sceneGo(planned.id); // whoever was there is there too
  snapshotBeforeAction('going to ' + s.name, true); if (sceneById(mapState.sceneId)) sceneStow(); putMapAway();
  if (s.template !== 'board') { mapState = s.map ? JSON.parse(JSON.stringify(s.map)) : freshStageMap(s.template); mapState.hiddenFromPlayers = false; keepLiveTokens(); placeOnBanks(false); }
  else restorePrevMap();
  stage.liveId = id; stageRefresh();
  showToast('Back to ' + s.name + (gorgeBroken(s.bridge.cuts) ? '. The bridge is still down.' : s.step && PLACES[s.template] ? '. ' + PLACES[s.template].steps[s.step - 1].now + '.' : ''), 'success');
}
function keepLiveTokens() { Object.keys(mapState.tokens).forEach(function(id) { if (!combatants.some(function(c) { return String(c.id) === id; })) delete mapState.tokens[id]; }); }
function stageLeave(quiet) {
  if (!liveScene()) return; if (quiet !== true) snapshotBeforeAction('leaving ' + liveScene().name, true);
  putMapAway(); restorePrevMap(); stage.liveId = ''; stageRefresh();
  showToast('Your own battle map is back', 'info');
}
function stageForget(id) {
  var s = stage.scenes[id]; if (!s || !isSure('Forget "' + s.name + '" and everything that happened there?', 'Forget it', function() { stageForget(id); })) return;
  snapshotBeforeAction('forgetting ' + s.name, true); if (stage.liveId === id) stageLeave(true);
  delete stage.scenes[id]; stageRefresh();
}
// A new, loaded or generated map replaced the gorge: the place is simply no longer on stage
function stageCheckMap() {
  var pl = mapState && mapState.place; if (pl) { var ls = liveScene(); if (ls && ls.template === pl.k && pl.cols === mapState.cols && pl.rows === mapState.rows && pl.seed === mapState.seed && !mapState.bgImage) return; delete mapState.place; if (ls && ls.template !== 'board') { stage.liveId = ''; stage.prevMap = null; } renderDirector(); return; }
  var g = mapState && mapState.gorge; if (!g) { var s = liveScene(); if (s && s.template !== 'board') { stage.liveId = ''; renderDirector(); } return; }
  if (g.cols === mapState.cols && g.rows === mapState.rows && g.seed === mapState.seed && !mapState.bgImage) return;
  delete mapState.gorge; stage.liveId = ''; stage.prevMap = null; renderDirector();
}

// ── The bridge ───────────────────────────────────────────────
function onTheBridge() { return combatants.filter(function(c) { var p = mapState.tokens && mapState.tokens[c.id]; return p && gorgeOnBridge(mapState, p.x, p.y); }); }
var ROPE_NAMES = { nw: 'the far left rope', sw: 'the near left rope', ne: 'the far right rope', se: 'the near right rope' };
// Winged things start as "stayed up". It is only the default: the ruling is still the DM's.
function canFly(c) { return fliesNow(c) || !c.mask && c.hp > 0 && !(c.conditions || []).some(function(x) { return /prone|unconscious|paralyzed|stunned|restrained|petrified|incapacitated/i.test(x); }) && /\b(dragon|wyvern|drake|griffon|gryphon|hippogriff|pegasus|harpy|gargoyle|bat|raven|eagle|hawk|owl|vulture|roc|couatl|chimera|manticore|beholder|spectator|gazer|death tyrant|ghost|specter|spectre|wraith|will-o'-wisp|imp|quasit|sprite|pixie|stirge|vrock|balor|pit fiend|erinyes|succubus|incubus|deva|planetar|solar|air elemental|invisible stalker|nightmare|peryton|cockatrice|flameskull|flying sword|mephit|djinni|efreeti|demilich|cloaker|darkmantle)\b/i.test(c.look || c.name) && !/turtle|dragonborn/i.test(c.look || c.name); }
function stageCutRope(k) {
  var s = liveScene(); if (!s || s.template !== 'rope-bridge' || s.bridge.cuts.indexOf(k) >= 0 || gorgeBroken(s.bridge.cuts)) return;
  snapshotBeforeAction('cutting ' + ROPE_NAMES[k]);
  s.bridge.cuts.push(k);
  if (gorgeBroken(s.bridge.cuts)) {
    var who = onTheBridge();
    var late = who.filter(function(c) { return c.hp > 0 && !canFly(c) && !s.fates[c.id] && !savePending('bridge', c.id); });
    s.fallen = { ids: who.map(function(c) { return c.id; }), done: !who.length, dmg: {} };
    who.forEach(function(c) { if (!s.fates[c.id]) s.fates[c.id] = canFly(c) ? 'hover' : 'floor'; });
    var fell = who.filter(function(c) { return s.fates[c.id] === 'floor'; }).map(function(c) { return c.name; });
    remember('scene', { text: 'The bridge came down' + (fell.length ? ', and ' + sayNames(fell) + ' fell into the gorge' : '') });
    logCombat('The bridge comes down' + (fell.length ? '. ' + fell.join(', ') + (fell.length > 1 ? ' fall' : ' falls') + ' into the gorge' : ''), 'damage');
    stageRefresh(); if (late.length) stageAskSaves(late, 'dex', s.dc || 12, 'bridge', 'The bridge is going', 'Grab a rope!');
    return;
  }
  s.fates = keepFallen(s); logCombat('A rope is cut. The bridge lurches, and holds.', 'round'); stageRefresh();
  stageCallSaves(true);
}
// Everyone in danger rolls: heroes on their own phones, the rest in the DM's roll box
function savePending(tag, id) { return (window.saveQueue || []).some(function(q) { return q.tag === tag && (id === undefined || q.combatantId === id); }) || !!_stageFoes[tag + ':' + id]; }
var _stageFoes = {}; // monsters whose roll box is still open
function dropStageSaves(tag) {
  window.saveQueue = (window.saveQueue || []).filter(function(q) { return q.tag !== tag; }); saveQueueChanged();
  Object.keys(_stageFoes).forEach(function(k) { if (k.indexOf(tag + ':') === 0) delete _stageFoes[k]; });
}
function stageAskSaves(who, ability, dc, tag, title, shout) {
  var foes = [], heroes = [];
  who.forEach(function(c) { if (c.type === 'ally' && party.some(function(p) { return p.name === c.name; })) heroes.push(c); else foes.push(c); });
  heroes.forEach(function(c) { promptSave(c, ability, dc, { tag: tag, source: title, prompt: shout + ' Roll a d20.' }); });
  if (foes.length) {
    var s = liveScene(), step = s && s.step; foes.forEach(function(c) { _stageFoes[tag + ':' + c.id] = 1; });
    requestRolls(title, foes.map(function(c) { var b = saveBonusFor(c, ability); return { id: String(c.id), label: c.name + ', ' + ABILITY[ability] + ' save', sub: 'DC ' + dc + ', ' + signed(b), fails: lostSave(c, ability, dc), save: { id: c.id, dc: dc, bonus: b }, adv: saveAdvFor(c, false, ability) }; }),
      function(r) { foes.forEach(function(f) { delete _stageFoes[tag + ':' + f.id]; }); var now = liveScene(); if (!now || !s || now.id !== s.id || now.step !== step) return;
        foes.forEach(function(f) { var c = combatants.find(function(x) { return x.id === f.id; }); if (c && r[String(c.id)] !== undefined) resolveSaveOutcome(c, ability, dc, r[String(c.id)], { tag: tag, source: title }); }); stageRefresh(); });
  }
  if (heroes.length) showToast(heroes.map(function(c) { return c.name; }).join(', ') + (heroes.length === 1 ? ' has' : ' have') + ' to make ' + aRoll(ability) + ' save. Their phones are asking.', 'info');
  stageRefresh();
}
function stageMendBridge() {
  var s = liveScene(); if (!s || !s.bridge.cuts.length || !isSure('Put the bridge back as if it was never cut?', 'Mend it', function() { stageMendBridge(); })) return;
  snapshotBeforeAction('mending the bridge'); s.bridge.cuts = []; s.fates = keepFallen(s); s.fallen = null; stageRefresh();
}
// The held breath: everyone on the bridge gets one chance to grab a rope
function stageCallSaves(auto) {
  var box = document.getElementById('stage-dc'), dc = Math.max(1, Math.min(30, parseInt(box && box.value, 10) || 12)), who = onTheBridge().filter(function(c) { return c.hp > 0 && !(auto === true && canFly(c)); });
  if (!who.length) { if (auto !== true) showToast('Nobody is on the bridge', 'info'); return; }
  var s = liveScene(); s.dc = dc; dropStageSaves('bridge'); stageAskSaves(who, 'dex', dc, 'bridge', 'The bridge is going', 'Grab a rope!');
}
function stageSaveOutcome(tag, c, passed) { var s = liveScene(); if (!s) return; if (tag === 'place' && s.hit && !s.hit.done) { s.fates[c.id] = passed ? 'saved' : 'hit'; stageRefresh(); if (s.hit.ids.every(function(id) { return !savePending('place', id); })) showToast('All the saves are in. Roll the damage and press Apply on the 3D table page.', 'success'); return; } if (tag !== 'bridge' || (s.fallen && s.fallen.done)) return; s.fates[c.id] = passed ? 'cling' : 'floor'; stageRefresh(); }
function stageFate(id, f) { var s = liveScene(); if (!s) return; s.fates[id] = f; stageRefresh(); if (document.getElementById('dm-fall')) askAboutTheFall(); }
// Off the cliff while the bridge still stands: shoved, dragged there by the DM, or thrown
function inTheDrop(c) { var p = mapState.tokens && mapState.tokens[c.id]; return !!p && gorgeAt(mapState, p.x) && !gorgeOnBridge(mapState, p.x, p.y); }
function keepFallen(s) { var out = {}; Object.keys(s.over || {}).forEach(function(id) { if (s.fates[id]) out[id] = s.fates[id]; }); return out; }
function overTheEdge(by) {
  var s = liveScene(); if (!s || !mapState.gorge || !s.bridge || gorgeBroken(s.bridge.cuts)) return;
  s.over = s.over || {};
  Object.keys(s.over).forEach(function(id) { var c = combatants.find(function(x) { return String(x.id) === id; }); if (!c || !inTheDrop(c) || s.over[id] === 2 && !canFly(c)) { delete s.over[id]; delete s.fates[id]; } }); // climbed out
  var gone = combatants.filter(function(c) { return inTheDrop(c) && !s.over[c.id]; }); if (!gone.length) return;
  gone.forEach(function(c) { s.over[c.id] = canFly(c) ? 2 : 1; s.fates[c.id] = canFly(c) ? 'hover' : 'floor'; }); // 2: held up by wings or magic, for as long as that lasts
  var fell = gone.filter(function(c) { return s.fates[c.id] === 'floor' && !c.hidden && c.hp > 0; }); if (!fell.length) return;
  var names = sayNames(fell.map(function(c) { return c.name; })), line = by ? by.name + ' shoved ' + names + ' into the gorge' : names + ' fell into the gorge';
  s.fallen = { ids: (s.fallen && s.fallen.edge && !s.fallen.done ? s.fallen.ids : []).concat(fell.map(function(c) { return c.id; })), done: false, dmg: {}, edge: true };
  logCombat(line, 'damage'); remember('scene', { text: line }); askAboutTheFall();
}
function askAboutTheFall() {
  var s = liveScene(); if (!s || !s.fallen || s.fallen.done) return; var old = document.getElementById('stage-fall-dmg'), typed = old ? old.value : '';
  shut('dm-fall'); popup('dm-fall', 440, 2700, '<div id="dm-fall-body"></div>'); document.getElementById('dm-fall-body').innerHTML = rulingHTML(s, true);
  if (typed) { document.querySelectorAll('#dm-fall input:not([data-soft])').forEach(function(i) { i.value = typed; }); }
}
function stageRollFall() {
  var r = rollDiceExpr('4d6'), i = document.getElementById('stage-fall-dmg'); if (i) i.value = r.total;
  document.querySelectorAll('[data-fall]:not([data-soft])').forEach(function(x) { x.value = r.total; });
}
function stageApplyFall() {
  var s = liveScene(); if (!s || !s.fallen || s.fallen.done) return;
  var rows = []; document.querySelectorAll('[data-fall]').forEach(function(i) { rows.push([i.dataset.fall, i.value]); });
  if (rows.some(function(r) { return r[1] === ''; })) { showToast('Roll 4d6 and type it in, or press Roll for me', 'warn'); return; }
  snapshotBeforeAction('the fall');
  rows.forEach(function(r) {
    var c = combatants.find(function(x) { return String(x.id) === r[0]; }), n = Math.max(0, parseInt(r[1], 10) || 0); if (!c) return;
    if (n && knows(heroOf(c), 'Slow Fall') && !c.reactionUsed && combatantCanAct(c).ok) { n = Math.max(0, n - 5 * heroLv(heroOf(c), 'Monk')); c.reactionUsed = true; logCombat(c.name + ' slows the fall', 'info'); }
    var def = applyDamageWithDefenses(c, n, 'bludgeoning'), res = applyHpDamage(c, def.taken, {});
    if (def.taken > 0) checkConcentration(c, def.taken);
    if (n > 0) { c.conditions = c.conditions || []; if (c.conditions.indexOf('Prone') < 0) c.conditions.push('Prone'); }
    if (!n && fxName(c, 'Feather Fall')) return logCombat(c.name + ' floats down and lands softly', 'info');
    logCombat(c.name + ' hit the rocks for ' + def.taken + also(def.notes.concat(res.notes)), 'damage');
  });
  s.fallen.done = true; shut('dm-fall'); renderCombatants(); stageRefresh();
}
function stageSkipFall() { var s = liveScene(); shut('dm-fall'); if (s && s.fallen) { s.fallen.done = true; stageRefresh(); } }

// ── The big moment of a ready-made place ─────────────────────
function inTheArea(step) { var P = placeOf(mapState); return P ? combatants.filter(function(c) { var p = mapState.tokens && mapState.tokens[c.id]; return p && !c.isDead && P.area(p.x, p.y, step); }) : []; }
function stageStep() {
  var s = liveScene(), P = s && PLACES[s.template], st = P && P.steps[s.step || 0]; if (!st) return;
  snapshotBeforeAction(st.go.toLowerCase());
  s.step = (s.step || 0) + 1; var who = inTheArea(s.step);
  dropStageSaves('place');
  s.fates = {}; s.hit = { ids: who.map(function(c) { return c.id; }), done: !who.length };
  logCombat(st.log, 'damage'); remember('scene', { text: st.past }); stageRefresh();
  if (who.length) stageHitSaves(); else showToast('Nobody was in the way. If someone should be, add them on the 3D table page.', 'info');
}
// The DM says someone else was caught in it too
function stageCatch(id) {
  var s = liveScene(), P = s && PLACES[s.template], c = combatants.find(function(x) { return x.id === id; }); if (!P || !s.step || !c) return; var st = P.steps[s.step - 1];
  if (!s.hit || s.hit.done) s.hit = { ids: [], done: false, dc: s.hit && s.hit.dc }; if (s.hit.ids.indexOf(id) >= 0) return; s.hit.ids.push(id); delete s.fates[id];
  stageRefresh(); if (c.hp > 0) stageAskSaves([c], st.save, s.hit.dc || st.dc, 'place', st.title, st.title + '!');
}
function stageStepBack() {
  var s = liveScene(), P = s && PLACES[s.template]; if (!P || !s.step || !isSure('Put ' + s.name + ' back as if it never happened?', 'Put it back', function() { stageStepBack(); })) return;
  snapshotBeforeAction('putting it back'); s.step = 0; s.hit = null; s.fates = {}; stageRefresh();
}
function stageHitSaves() {
  var s = liveScene(), P = s && PLACES[s.template]; if (!P || !s.hit || s.hit.done) return; var st = P.steps[s.step - 1], el = document.getElementById('stage-hit-dc'), dc = Math.max(1, Math.min(30, parseInt(el && el.value, 10) || st.dc)); s.hit.dc = dc; dropStageSaves('place'); s.hit.ids.forEach(function(id) { if (s.fates[id] !== 'safe') delete s.fates[id]; });
  stageAskSaves(s.hit.ids.map(function(id) { return combatants.find(function(c) { return c.id === id; }); }).filter(function(c) { return c && c.hp > 0 && s.fates[c.id] !== 'safe'; }), st.save, dc, 'place', st.title, st.title + '!');
}
function stageRollHit() { var s = liveScene(), P = s && PLACES[s.template]; if (!P || !s.step) return; var i = document.getElementById('stage-hit-dmg'); if (i) i.value = rollDiceExpr(P.steps[s.step - 1].dice).total; }
function stageApplyHit(none) {
  var s = liveScene(), P = s && PLACES[s.template]; if (!P || !s.hit || s.hit.done) return; var st = P.steps[s.step - 1], n = parseInt((document.getElementById('stage-hit-dmg') || {}).value, 10);
  if (!none && !(n >= 0)) { showToast('Roll ' + st.dice + ' and type it in, or press Roll for me', 'warn'); return; }
  var owe = s.hit.ids.filter(function(id) { return savePending('place', id); }).map(function(id) { return (combatants.find(function(c) { return c.id === id; }) || {}).name; });
  if (!none && owe.length && !isSure('Apply it now? ' + sayNames(owe) + (owe.length === 1 ? ' hasn\'t' : ' haven\'t') + ' rolled a save yet and will count as hit.', 'Apply it', function() { stageApplyHit(none); })) return;
  dropStageSaves('place');
  if (!none) { snapshotBeforeAction(st.title.toLowerCase()); s.hit.ids.forEach(function(id) {
    var c = combatants.find(function(x) { return x.id === id; }), f = s.fates[id] || 'hit'; if (!c || f === 'safe' || (f === 'saved' && !st.half)) return;
    var def = applyDamageWithDefenses(c, f === 'saved' ? Math.floor(n / 2) : n, st.type), res = applyHpDamage(c, def.taken, {}); if (def.taken > 0) checkConcentration(c, def.taken);
    var notes = def.notes.concat(res.notes); logCombat(c.name + ' took ' + (def.taken || 'no') + ' ' + st.type + (f === 'saved' ? ', after a good save' : '') + also(notes), 'damage'); }); }
  s.hit.done = true; renderCombatants(); stageRefresh();
}
function momentHTML(s) {
  var P = PLACES[s.template]; if (!P) return ''; var n = s.step || 0, next = P.steps[n], cur = n && P.steps[n - 1], h = s.hit, out = '<div class="st-moment">' + (cur ? '<p class="st-say"><strong>' + cur.now + '.</strong> It stays that way until you say otherwise.</p>' : '');
  if (next) { var c = inTheArea(n + 1).length; out += '<div class="st-row"><button class="btn btn-blood" onclick="stageStep()">' + next.go + '</button><span class="st-hint">' + (c ? c + ' in the way right now.' : 'Nobody is in the way right now.') + '</span></div>'; }
  if (cur && h && !h.done) {
    var who = h.ids.map(function(id) { return combatants.find(function(x) { return x.id === id; }); }).filter(Boolean), fates = [['hit', 'Hit'], ['saved', cur.half ? 'Saved: half' : 'Saved'], ['safe', 'Out of it']];
    if (who.length) out += '<div class="st-ruling"><h3>Your ruling</h3><p class="st-hint">' + cur.hint + ' Nobody has lost any HP yet.</p><div class="st-row"><label for="stage-hit-dc">' + cur.save.toUpperCase() + ' save, DC</label><input id="stage-hit-dc" type="number" min="1" max="30" value="' + (h.dc || cur.dc) + '"><button class="btn btn-ghost btn-sm" onclick="stageHitSaves()">Ask again</button></div>' +
      '<div class="st-row"><label for="stage-hit-dmg">' + cur.dice + ' ' + cur.type + '</label><input id="stage-hit-dmg" data-step="' + n + '" type="number" min="0" inputmode="numeric" placeholder="' + cur.dice + '"><button class="btn btn-ghost btn-sm" onclick="stageRollHit()">Roll for me</button></div>' +
      who.map(function(x) { var wait = savePending('place', x.id), ft = s.fates[x.id] || (wait ? '' : 'hit'); return '<div class="st-row who"><strong>' + esc(x.name) + (wait ? ' <span class="st-wait">rolling…</span>' : '') + '</strong><div class="st-pick" role="group" aria-label="What happened to ' + esc(x.name) + '">' + fates.map(function(o) { return '<button type="button" aria-pressed="' + (o[0] === ft) + '" onclick="stageFate(' + x.id + ',\'' + o[0] + '\')">' + o[1] + '</button>'; }).join('') + '</div></div>'; }).join('') +
      '<div class="st-row"><button class="btn btn-gold" onclick="stageApplyHit()">Apply damage</button><button class="btn btn-ghost btn-sm" onclick="stageApplyHit(true)">No damage</button></div></div>';
  }
  if (cur) { var also = combatants.filter(function(c) { return !c.isDead && !(h && h.ids.indexOf(c.id) >= 0); }); if (also.length && !(h && h.done && h.ids.length)) out += '<div class="st-row"><span class="st-hint">Anyone else caught in it?</span>' + also.map(function(c) { return '<button class="btn btn-ghost btn-sm" onclick="stageCatch(' + c.id + ')">+ ' + esc(c.name) + '</button>'; }).join('') + '</div>'; }
  return out + (n ? '<div class="st-row"><button class="btn btn-ghost btn-sm" onclick="stageStepBack()">Put it back how it was</button></div>' : '') + '</div>';
}
function draftPlace(k) {
  if (!stageDraft.trim()) { stageDraft = k === 'rope-bridge' ? 'Rope bridge over a gorge, heavy fog, something moving underneath, an ogre' : PLACES[k].example; stageOverride = {}; var t = document.getElementById('stage-text'); if (t) t.value = stageDraft; renderDraft(); return; }
  var on = sceneDraft().template === k; stageOverride.template = on ? '' : k; stageOverride.step = 0; if (!on && PLACES[k]) { stageOverride.fog = PLACES[k].fog; stageOverride.time = PLACES[k].time; } renderDraft();
}

function stageSet(key, val) { var s = liveScene(); if (!s) return; s[key] = val; stageRefresh(key === 'fog'); }
function stageStir() { var s = liveScene(); if (!s) return; s.stirs = (s.stirs || 0) + 1; stageRefresh(); }
function stageCamera(m) { stage.camera = m; stageRefresh(); }
function stageRefresh(quiet) {
  if (typeof renderMap === 'function') renderMap();
  if (!quiet) renderDirector();
  tvPush(); if (window.cloudSave) window.cloudSave();
}

// ── The TV window ────────────────────────────────────────────
function tvConnected() { return Date.now() - _tv.seen < 7000; }
function tvView() {
  var p = projectForPlayers({ mapState: mapState, combatants: combatants, currentTurn: currentTurn });
  var feed = publicFeed(window.lastActionResult); if (feed) { feed = Object.assign({}, feed); delete feed.targetAC; delete feed.reaction; }
  return { combatants: p.combatants, currentTurn: p.currentTurn, mapState: p.mapState, currentRound: round, combatActive: combatActive, actionFeed: feed, stage: stageForPlayers(), worldMap: voyage || !worldMap.image ? publicWorld(worldMap) : null, pendingInit: window.initAsk || null, pendingCall: publicCall(),
    handouts: telling && telling.hand ? publicHandouts().filter(function(h) { return h.id === telling.hand; }) : [], people: telling && telling.who ? publicPeople(true).filter(function(p) { return p.id === telling.who; }) : [],
    party: party.map(function(x) { return { dead: x.dead ? { by: x.dead.by } : null, id: x.id, name: x.name, cls: x.cls, race: x.race, portrait: x.portrait || '', avatar: x.avatar || null, actions: (x.actions || []).slice(0, 1).map(function(a) { return { name: a.name }; }), weapon: heldWeapon(x) }; }) };
}
function heldWeapon(pc) {
  var w = (pc.inventory || []).filter(function(i) { return i.equipped && (i.type === 'weapon' || i.damage || i.dice); })[0];
  return w ? w.name : ((pc.actions || [])[0] || {}).name || '';
}
function tvPush(force) {
  if (!_tv.chan || (!force && !tvConnected())) return;
  try { var json = JSON.stringify(tvView()); if (!force && json === _tv.last) return; _tv.last = json; _tv.chan.postMessage({ type: 'view', view: json }); } catch (e) { console.warn('TV update', e); }
}
function tvStart() {
  if (_tv.chan || typeof BroadcastChannel === 'undefined') return;
  _tv.chan = new BroadcastChannel('grimoire-table');
  _tv.chan.onmessage = function(e) {
    var m = e.data || {}, was = tvConnected();
    if (m.type === 'hello' || m.type === 'here') { _tv.seen = Date.now(); if (m.type === 'hello') tvPush(true); if (!was) renderDirector(); }
    if (m.type === 'cut' && ROPE_NAMES[m.rope]) stageCutRope(m.rope);
    if (m.type === 'bye') { _tv.seen = 0; renderDirector(); }
  };
  _tv.chan.postMessage({ type: 'dm-here' });
  var on = false; setInterval(function() { tvPush(); if (on !== tvConnected()) { on = tvConnected(); renderDirector(); } }, 150);
}
async function openTV() {
  var url = 'world.html' + (window.grimoireUid ? '?dm=' + encodeURIComponent(window.grimoireUid) : ''), spot = 'popup,width=1280,height=720';
  try { if (window.getScreenDetails && screen.isExtended) { var d = await window.getScreenDetails(), o = d.screens.find(function(s) { return s !== d.currentScreen; }); if (o) spot = 'popup,left=' + o.availLeft + ',top=' + o.availTop + ',width=' + o.availWidth + ',height=' + o.availHeight; } } catch (e) {}
  _tv.win = window.open(url, 'grimoire-tv', spot);
  if (!_tv.win) showToast('Your browser blocked the window. Allow pop-ups for this page and press it again.', 'warn');
  else _tv.win.focus();
}

// ── The director's panel ─────────────────────────────────────
var STAGE_CAMS = [['auto', 'Everyone in view'], ['close', 'Close-ups'], ['wide', 'Whole map'], ['low', 'Down low'], ['top', 'From above'], ['hold', 'Hold still']];
var STAGE_TIMES = [['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], STAGE_SKY = [['', 'Dry'], ['rain', 'Rain'], ['storm', 'Storm'], ['snow', 'Snow']];
function stagePick(list, cur, fn) { return '<div class="st-pick" role="group">' + list.map(function(o) { return '<button type="button" aria-pressed="' + (o[0] === cur) + '" onclick="' + fn + '(\'' + o[0] + '\')">' + o[1] + '</button>'; }).join('') + '</div>'; }
function stageTime(v) { stageSet('time', v); } function stageSky(v) { stageSet('weather', v); }
function draftFlip(k, v) { stageOverride[k] = v; renderDraft(); }
function draftFoe(i) { var f = sceneDraft().foes.slice(); f.splice(i, 1); draftFlip('foes', f); }
function draftType(v) { stageDraft = v; renderDraft(); }
function renderDraft() {
  var box = document.getElementById('stage-draft'); if (!box) return;
  var go = document.getElementById('stage-go'); if (go) go.disabled = !stageDraft.trim();
  var cur = stageDraft.trim() ? sceneDraft().template : '', places = '<div class="st-pick st-places" role="group" aria-label="Ready-made places">' + ['rope-bridge'].concat(Object.keys(PLACES)).map(function(k) { return '<button type="button" aria-pressed="' + (cur === k) + '" onclick="draftPlace(\'' + k + '\')">' + placeLabel(k) + '</button>'; }).join('') + '<button type="button" onclick="askDelve()">A whole dungeon</button></div>';
  if (!stageDraft.trim()) { box.innerHTML = places + '<p class="st-hint">Pick a place, or describe one in your own words.</p>'; return; }
  var d = sceneDraft(), chip = function(on, label, fn) { return '<button type="button" class="st-chip" aria-pressed="' + !!on + '" onclick="' + fn + '">' + label + '</button>'; };
  var fogs = [[0, 'No fog'], [0.35, 'Light fog'], [0.6, 'Fog'], [0.85, 'Heavy fog']], fi = 0; fogs.forEach(function(f, i) { if (Math.abs(f[0] - d.fog) < Math.abs(fogs[fi][0] - d.fog)) fi = i; });
  var next = function(l, cur) { var i = l.findIndex(function(o) { return o[0] === cur; }); return l[(i + 1) % l.length][0]; };
  var newHeroes = party.filter(function(p) { return !combatants.some(function(c) { return c.name === p.name && c.type === 'ally'; }); }).length;
  var under = PLACES[d.template] && PLACES[d.template].under, PD = PLACES[d.template];
  box.innerHTML = places + '<div class="st-chips">' +
    (PD ? chip(d.step, d.step ? PD.steps[d.step - 1].now : 'Untouched', "draftFlip('step'," + (d.step + 1) % (PD.steps.length + 1) + ')') : '') +
    chip(d.fog > 0, fogs[fi][1], "draftFlip('fog'," + fogs[(fi + 1) % 4][0] + ')') +
    (under ? '' : chip(true, STAGE_TIMES.find(function(o) { return o[0] === d.time; })[1], "draftFlip('time','" + next(STAGE_TIMES, d.time) + "')") +
    chip(d.weather, STAGE_SKY.find(function(o) { return o[0] === d.weather; })[1], "draftFlip('weather','" + next(STAGE_SKY, d.weather) + "')")) +
    (d.template === 'rope-bridge' ? chip(d.lurker, 'Something below', "draftFlip('lurker'," + !d.lurker + ')') + chip(d.torches, 'Torches', "draftFlip('torches'," + !d.torches + ')') : '') +
    d.foes.map(function(f, i) { return chip(true, 'Add ' + f.count + ' ' + esc(f.name), 'draftFoe(' + i + ')'); }).join('') +
    (oldFoes(d).length && d.template ? chip(d.clear, d.clear ? 'Old enemies removed (' + oldFoes(d).length + ')' : 'Old enemies come along (' + oldFoes(d).length + ')', "draftFlip('clear'," + !d.clear + ')') : '') +
    (newHeroes ? chip(d.heroes, 'Bring the party (' + newHeroes + ')', "draftFlip('heroes'," + !d.heroes + ')') : '') + '</div>' +
    '<p class="st-hint">' + (d.template ? 'Tap anything to change it. Your current battle map is put away and comes back when you leave.' : 'No ready-made place in that, so this puts the weather and light over your current battle map. Pick a place above to build one.') + (d.name ? ' Players see its name on the TV: ' + esc(d.name) + '.' : ' To name it for the players, start with the name and a colon.') + '</p>';
}
function bridgeSVG(s) {
  var cuts = s.bridge.cuts, down = gorgeBroken(cuts), g = mapState.gorge, P = { nw: [92, 34], sw: [92, 106], ne: [508, 34], se: [508, 106] };
  var X = function(x) { return 100 + (x - g.x0 + 0.5) / (g.x1 - g.x0 + 1) * 400; }, planks = '', i;
  if (!down) for (i = 0; i < 26; i++) { var t = (i + 0.5) / 26, a = 0, b = 0; if (cuts.length) { var e = cuts[0][1] === 'w' ? 1 - t : t; if (cuts[0][0] === 'n') a = e * e * 24; else b = e * e * 24; } planks += '<rect x="' + (100 + t * 400 - 6) + '" y="' + (38 + a) + '" width="12" height="' + (64 - a - b) + '" rx="1"/>'; }
  var who = (down ? combatants.filter(function(c) { return s.fallen && s.fallen.ids.indexOf(c.id) >= 0; }) : onTheBridge());
  return '<svg class="st-bridge' + (down ? ' down' : '') + '" viewBox="0 0 600 140" role="group" aria-label="The bridge">' +
    '<rect class="bank" x="0" y="0" width="100" height="140"/><rect class="bank" x="500" y="0" width="100" height="140"/><g class="planks">' + planks + '</g>' +
    (down ? '<text x="300" y="30" class="gone">The bridge is down</text>' : '<path class="rope" d="M92 34 Q300 ' + (cuts[0] && cuts[0][0] === 'n' ? 62 : 34) + ' 508 34 M92 106 Q300 ' + (cuts[0] && cuts[0][0] === 's' ? 78 : 106) + ' 508 106"/>') +
    who.map(function(c) { var p = mapState.tokens[c.id]; if (!p || !gorgeAt(mapState, p.x)) return ''; var y = p.y <= g.y0 ? 55 : 85; return '<g class="who ' + (c.type === 'enemy' ? 'foe' : '') + (s.fates[c.id] === 'cling' ? ' cling' : '') + '"><circle cx="' + X(p.x) + '" cy="' + y + '" r="14"/><text x="' + X(p.x) + '" y="' + (y + 5) + '">' + esc(c.name.slice(0, 2)) + '</text></g>'; }).join('') +
    Object.keys(P).map(function(k) { var cut = cuts.indexOf(k) >= 0, off = cut || down; return '<g class="post' + (cut ? ' cut' : '') + (off ? ' off' : '') + '"' + (off ? '' : ' tabindex="0" role="button" aria-label="Cut ' + ROPE_NAMES[k] + '" onclick="stageCutRope(\'' + k + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();stageCutRope(\'' + k + '\')}"') + '><rect x="' + (P[k][0] - (k[1] === 'w' ? 74 : 8)) + '" y="' + (P[k][1] - 26) + '" width="82" height="52" fill="transparent"/><circle cx="' + P[k][0] + '" cy="' + P[k][1] + '" r="11"/><text x="' + (P[k][0] + (k[1] === 'w' ? -20 : 20)) + '" y="' + (P[k][1] + 5) + '" text-anchor="' + (k[1] === 'w' ? 'end' : 'start') + '">' + (cut ? 'Severed' : down ? '' : 'Cut') + '</text></g>'; }).join('') + '</svg>';
}
function rulingHTML(s, pop) {
  var f = s.fallen; if (!f || !(f.edge || gorgeBroken(s.bridge.cuts)) || (!pop && document.getElementById('dm-fall'))) return '';
  var who = f.ids.map(function(id) { return combatants.find(function(c) { return c.id === id; }); }).filter(Boolean);
  if (!who.length) return '';
  var fates = [['floor', 'Fell'], ['cling', 'Caught a rope'], ['hover', 'Stayed up']].filter(function(x) { return !f.edge || x[0] !== 'cling'; });
  return '<div class="' + (pop ? '' : 'st-ruling') + '"><h3>' + (pop ? 'Over the edge' : f.done ? 'Where they ended up' : 'Your ruling') + '</h3>' + (f.done ? '' : '<p class="st-hint">Nobody has lost any HP yet. A 40 ft fall is 4d6. Type the roll, change anyone who should differ, then apply.</p>' +
    '<div class="st-row"><label for="stage-fall-dmg">Fall damage</label><input id="stage-fall-dmg" type="number" min="0" inputmode="numeric" placeholder="4d6" oninput="document.querySelectorAll(\'[data-fall]:not([data-soft])\').forEach(i=>i.value=this.value)"><button class="btn btn-ghost btn-sm" onclick="stageRollFall()">Roll for me</button></div>') +
    who.map(function(c) { var ft = s.fates[c.id] || 'floor'; return '<div class="st-row who"><strong>' + esc(c.name) + (savePending('bridge', c.id) ? ' <span class="st-wait">rolling…</span>' : '') + '</strong>' + '<div class="st-pick" role="group" aria-label="What happened to ' + esc(c.name) + '">' + fates.map(function(o) { return '<button type="button" aria-pressed="' + (o[0] === ft) + '" onclick="stageFate(' + c.id + ',\'' + o[0] + '\')">' + o[1] + '</button>'; }).join('') + '</div>' + (!f.done && ft === 'floor' ? (fxName(c, 'Feather Fall') ? '<span class="st-hint">Floats down</span><input type="hidden" data-soft="1" data-fall="' : '<input type="number" min="0" data-fall="') + c.id + '" aria-label="Damage for ' + esc(c.name) + '" value="' + esc(fxName(c, 'Feather Fall') ? '0' : String(f.dmg[c.id] === undefined ? '' : f.dmg[c.id])) + '">' : '') + '</div>'; }).join('') +
    (f.done ? '' : '<div class="st-row"><button class="btn btn-gold" onclick="stageApplyFall()">Apply damage and knock prone</button><button class="btn btn-ghost btn-sm" onclick="stageSkipFall()">No damage</button></div>') +
    '<p class="st-hint">To climb out, drag them onto a bank on the map.</p></div>';
}
function renderDirector() {
  var el = document.getElementById('stage-panel'); if (!el) return;
  // Keep half-typed fall damage while the panel redraws
  var s = liveScene(), keep = {}, act = document.activeElement, actId = act && el.contains(act) ? (act.id || (act.dataset.fall && '[data-fall="' + act.dataset.fall + '"]')) : '', shared = (document.getElementById('stage-fall-dmg') || {}).value || '', dc = (document.getElementById('stage-dc') || {}).value, hitEl = document.getElementById('stage-hit-dmg'), hitDmg = hitEl && hitEl.value, hitStep = hitEl && hitEl.dataset.step;
  if (s && s.fallen) el.querySelectorAll('[data-fall]').forEach(function(i) { if (i.value !== '') keep[i.dataset.fall] = i.value; });
  if (actId === 'stage-text') { renderDraft(); return; }
  var on = tvConnected(), others = Object.keys(stage.scenes).map(function(k) { return stage.scenes[k]; }).filter(function(x) { return x.id !== stage.liveId; }).sort(function(a, b) { return (b.made || 0) - (a.made || 0); });
  var bridge = s && s.template === 'rope-bridge' && mapState.gorge, cuts = stageCuts(), onIt = bridge ? onTheBridge() : [];
  var html = '<div class="panel st-top"><div class="st-tv ' + (on ? 'on' : '') + '"><span class="dot"></span>' + (on ? 'The TV is showing the table' : 'The 3D table is not open') + '</div><button class="btn ' + (on ? 'btn-ghost' : 'btn-gold') + '" onclick="openTV()">' + (on ? 'Find the TV window' : 'Open the 3D table') + '</button>' +
    (on ? '' : '<p class="st-hint">Set the TV as a second screen (not a copy), drag the window over, press F to fill it.</p>') + '<div class="st-cam"><span>Camera</span>' + stagePick(STAGE_CAMS, stage.camera, 'stageCamera') + '</div></div>';
  if (s) {
    html += '<div class="panel st-live"><div class="st-head"><h2>' + esc(s.name) + '</h2><button class="btn btn-ghost btn-sm" data-undo="long" onclick="undoLastAction()">Undo</button><button class="btn btn-ghost btn-sm" onclick="stageLeave()">Leave this place</button></div>';
    if (bridge) {
      html += bridgeSVG(s);
      html += '<p class="st-say">' + (!cuts.length ? (onIt.length ? onIt.length + ' on the bridge. Tap a rope to cut it. The first makes it lurch, the second brings it down.' : 'Nobody is on the bridge yet. Tap a rope to cut it: the first makes it lurch, the second brings it down.') : cuts.length === 1 ? '<strong>It\'s holding by one strand.</strong> Let them sweat. The next rope drops it.' : '') + '</p>';
      if (cuts.length === 1 && onIt.length) html += '<div class="st-row"><label for="stage-dc">DEX save to grab a rope, DC</label><input id="stage-dc" type="number" min="1" max="30" value="' + esc(String(dc || s.dc || 12)) + '"><button class="btn btn-gold btn-sm" onclick="stageCallSaves()">Ask again</button></div>' +
        onIt.map(function(c) { var ft = s.fates[c.id]; return '<div class="st-row who"><strong>' + esc(c.name) + (savePending('bridge', c.id) ? ' <span class="st-wait">rolling…</span>' : '') + '</strong><div class="st-pick" role="group" aria-label="If it falls, ' + esc(c.name) + '"><button type="button" aria-pressed="' + (ft !== 'cling' && ft !== 'hover') + '" onclick="stageFate(' + c.id + ',\'floor\')">Will fall</button><button type="button" aria-pressed="' + (ft === 'cling') + '" onclick="stageFate(' + c.id + ',\'cling\')">Will hang on</button></div></div>'; }).join('');
      html += rulingHTML(s);
    }
    if (mapState.place) html += momentHTML(s);
    html += '<div class="st-mood"><div><label for="stage-fog">Fog</label><input id="stage-fog" type="range" min="0" max="1" step="0.05" value="' + s.fog + '" oninput="stageSet(\'fog\',+this.value)"></div>' + (PLACES[s.template] && PLACES[s.template].under ? '' : '<div><span>Light</span>' + stagePick(STAGE_TIMES, s.time, 'stageTime') + '</div><div><span>Sky</span>' + stagePick(STAGE_SKY, s.weather, 'stageSky') + '</div>') + '</div>' +
      (bridge ? '<div class="st-row"><button class="btn btn-blood" onclick="stageStir()">Something moves below</button><label class="st-check"><input type="checkbox" ' + (s.lurker ? 'checked' : '') + ' onchange="stageSet(\'lurker\',this.checked)"> Eyes in the fog</label>' + (cuts.length ? '<button class="btn btn-ghost btn-sm" onclick="stageMendBridge()">Mend the bridge</button>' : '') + '</div>' : '') + '</div>';
  }
  html += '<div class="panel st-new"><div class="panel-title">' + (s ? 'Go somewhere else' : 'Set a scene') + '</div><label class="st-sr" for="stage-text">Describe the scene</label><textarea id="stage-text" rows="2" placeholder="Describe the place" oninput="draftType(this.value)">' + esc(stageDraft) + '</textarea><div id="stage-draft"></div><button class="btn btn-gold" id="stage-go" onclick="stageBuild()">Build it</button></div>';
  if (others.length) html += '<div class="panel"><div class="panel-title">Places the world remembers</div>' + others.map(function(x) { return '<div class="st-place"><div><strong>' + esc(x.name) + '</strong><span>' + (PLACES[x.template] ? (x.step ? PLACES[x.template].steps[x.step - 1].now : 'As you left it') : x.template !== 'rope-bridge' ? 'Mood for your battle map' : gorgeBroken(x.bridge.cuts) ? 'The bridge is down' : x.bridge.cuts.length ? 'One rope is cut' : 'The bridge stands') + '</span></div><button class="btn btn-ghost btn-sm" onclick="stageGo(\'' + x.id + '\')">Go back there</button><button class="btn btn-ghost btn-sm" aria-label="Forget ' + esc(x.name) + '" onclick="stageForget(\'' + x.id + '\')">✕</button></div>'; }).join('') + '</div>';
  el.innerHTML = html; renderDraft(); renderUndo();
  Object.keys(keep).forEach(function(k) { var i = el.querySelector('[data-fall="' + k + '"]'); if (i) i.value = keep[k]; });
  var hd = document.getElementById('stage-hit-dmg'); if (hd && hitDmg && hd.dataset.step === hitStep) hd.value = hitDmg;
  var sh = document.getElementById('stage-fall-dmg'); if (sh) sh.value = shared;
  if (actId) { var a2 = actId[0] === '[' ? el.querySelector(actId) : document.getElementById(actId); if (a2) a2.focus(); }
}

// Tapping a rope post on the DM's own map cuts it too
function mapHitRope(e) {
  if (!mapState.gorge || !liveScene() || gorgeBroken(stageCuts())) return null;
  var cv = document.getElementById('battle-map-canvas'), r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * mapState.cols, y = (e.clientY - r.top) / r.height * mapState.rows, P = gorgePosts(mapState), hit = null;
  Object.keys(P).forEach(function(k) { if (stageCuts().indexOf(k) < 0 && Math.hypot(P[k].x - x, P[k].y - y) < 0.36) hit = k; });
  return hit;
}
// Everything that changes the fight already redraws the list or the map: follow along
(function() {
  var rc = renderCombatants, rm = renderMap;
  renderCombatants = function() { var r = rc.apply(this, arguments); if (liveScene()) { var t = document.activeElement; if (!(t && t.id === 'stage-fog')) renderDirector(); } tvPush(); return r; };
  renderMap = function() { stageCheckMap(); overTheEdge(); tidyEyes(); carryZones(); var r = rm.apply(this, arguments); tvPush(); return r; };
  tvStart(); renderDirector();
})();
