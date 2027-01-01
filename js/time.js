// ============================================================
// THE DAY — the clock between fights, and everything that listens to it: spells that last
// hours run out, rests move it, the sky on the TV follows, the phones say what time it is.
// worldTotalHours is the one clock (hours since midnight before day 1, with minutes as a
// fraction). Always move it with passTime(minutes) or untilHour(h), never by hand.
// ============================================================
function dayNow() { return Math.floor(worldTotalHours / 24) + 1; }
function hourNow() { return worldTotalHours % 24; }
function partOfDay(h) { return h < 5 ? 'night' : h < 7 ? 'dawn' : h < 12 ? 'morning' : h < 14 ? 'midday' : h < 18 ? 'afternoon' : h < 21 ? 'evening' : 'night'; }
function skyAt(h) { return h < 5 || h >= 21 ? 'night' : h < 7 || h >= 18 ? 'dusk' : 'day'; }
function clockText(h) {
  var all = Math.round((h % 24) * 60) % 1440, m = all % 60, t = Math.floor(all / 60); return all === 720 ? 'noon' : all === 0 ? 'midnight' : (t % 12 || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (t < 12 ? ' am' : ' pm');
}
function clockSays() { return 'Day ' + dayNow() + ', ' + clockText(hourNow()); }
// Nobody has touched the clock or the weather: then the players don't hear about it either
function clockUsed() { return worldTotalHours !== 6 || !!weatherNow; }
function dayForPlayers() { return clockUsed() ? { n: dayNow(), part: partOfDay(hourNow()), says: clockSays(), weather: weatherNow ? weatherNow.desc : '' } : null; }

// ── Time goes by ─────────────────────────────────────────────
// o.why: what the log says happened. o.inside: part of something bigger that already has its Undo
function passTime(mins, o) {
  o = o || {}; mins = Math.round(mins); if (!mins) return;
  if (combatActive && !o.inside && !isSure('A fight is still going. Let time pass anyway?', 'Let it pass', function() { passTime(mins, o); })) return;
  if (!o.inside) snapshotBeforeAction(mins < 0 ? 'turning the clock back' : 'letting time pass');
  var day = dayNow(); worldTotalHours = Math.max(0, Math.round((worldTotalHours || 0) * 60 + mins) / 60);
  var over = mins > 0 ? wearOff(mins * 10) : []; if (weatherNow && dayNow() > day) rollWeather();
  followSky(); updateWorldDisplay();
  var says = clockSays() + (over.length ? '. ' + over.join('. ') : '');
  logCombat((o.why ? o.why + '. ' : '') + 'It\'s ' + says, 'round'); if (!o.hush) showToast(says, 'info');
  savePartyStorage(); renderParty(); renderCombatants(); renderMap(); if (window.cloudSaveNow) window.cloudSaveNow();
}
function minutesUntil(h) { var d = Math.round((h - hourNow()) * 60); return d > 0 ? d : d + 1440; }
function untilHour(h, o) { passTime(minutesUntil(h), o); }

// Everything on a count of rounds. Returns what ended, as sentences
// How long a spell can be kept up, in minutes. The rest is one minute
var KEEPS = [[1440, 'find the path,project image,animal shapes'], [480, 'suggestion,control weather'], [120, 'move earth'],
  [60, 'antilife shell,antimagic field,arcane eye,alter self,barkskin,conjure animals,conjure celestial,conjure elemental,conjure fey,conjure minor elementals,conjure woodland beings,dominate monster,enhance ability,fog cloud,gaseous form,hex,hunter\'s mark,invisibility,locate creature,magic weapon,mislead,pass without trace,polymorph,protection from energy,shapechange,spider climb,stoneskin,true polymorph,web'],
  [10, 'blade barrier,call lightning,clairvoyance,cloudkill,control water,darkness,detect evil and good,detect magic,detect poison and disease,expeditious retreat,flame blade,fly,giant insect,insect plague,levitate,locate object,major image,maze,protection from evil and good,scrying,shield of faith,silence,silent image,spike growth,spirit guardians,telekinesis,wall of force,wall of ice,wall of stone,wall of thorns']];
function keepsFor(spell) { var k = KEEPS.find(function(x) { return x[1].split(',').indexOf(low(spell)) >= 0; }); return (k ? k[0] : 1) * 10; } // rounds

function wearOff(rounds) {
  var ended = {}, say = function(what, who) { (ended[what] = ended[what] || []).push(who); };
  combatants.forEach(function(c) {
    var linked = c.concentrating && combatants.some(function(x) { return (x.buffs || []).some(function(b) { return b.link && b.link.caster === c.name; }); });
    c._held = linked;
  });
  combatants.forEach(function(c) {
    (c.buffs || []).slice().forEach(function(b) { if (typeof b.rounds === 'number' && (b.rounds -= rounds) <= 0) { endEffect(c, b); if (c.hp > 0 || c.type === 'ally') say(b.name, c.name); } });
    Object.keys(c.condMeta || {}).forEach(function(k) { var m = c.condMeta[k]; if (m && m.rounds > 0 && hasCond(c, k) && (m.rounds -= rounds) <= 0) { dropCond(c, k); delete c.condMeta[k]; if (c.hp > 0 || c.type === 'ally') say(k, c.name); } });
  });
  // Heroes who aren't in the turn order carry theirs with them
  party.forEach(function(pc) {
    if (!pc.marks || !pc.marks.buffs || combatants.some(function(c) { return c.type === 'ally' && c.name === pc.name; })) return;
    pc.marks.buffs = pc.marks.buffs.filter(function(b) { if ((b.rounds -= rounds) > 0) return true; say(b.name, pc.name); return false; });
  });
  (mapState.props || []).filter(function(p) { return p.kind === 'aoe' && p.left; }).forEach(function(p) { if ((p.left -= rounds) <= 0) { clearBlasts(p.hold); if (p.spell) say(p.spell, ''); } });
  // Nothing left to concentrate on, or they've kept it up as long as the spell goes
  combatants.forEach(function(c) {
    var had = c._held; delete c._held; if (!c.concentrating) { delete c.kept; return; }
    if (!c.kept || c.kept.spell !== c.concentrating) c.kept = { spell: c.concentrating, rounds: 0 }; c.kept.rounds += rounds;
    var still = combatants.some(function(x) { return (x.buffs || []).some(function(b) { return b.link && b.link.caster === c.name; }); }), zone = (mapState.props || []).some(function(p) { return p.kind === 'aoe' && String(p.hold).split('|')[0] === c.name; });
    if (still || c.kept.rounds < keepsFor(c.concentrating) && !(had && !zone)) return;
    var s = c.concentrating; c.concentrating = null; delete c.kept; dropLinkedConditions(c.name, s); if (!Object.keys(ended).some(function(k) { return low(k).indexOf(low(s)) >= 0; })) say(s, '');
  });
  rememberHeroHp();
  return Object.keys(ended).map(function(k) { var who = ended[k].filter(function(n, i, a) { return n && a.indexOf(n) === i; }); return k + (who.length ? ' wore off ' + sayNames(who) : ' is over'); });
}
// What is still running, for the clock's window
function stillRunning() {
  var out = []; combatants.forEach(function(c) { if (c.type === 'ally') (c.buffs || []).forEach(function(b) { if (b.rounds > 60) out.push(b.name + ' on ' + c.name + ', ' + aboutLong(b.rounds)); }); });
  party.forEach(function(pc) { if (pc.marks && pc.marks.buffs && !combatants.some(function(c) { return c.type === 'ally' && c.name === pc.name; })) pc.marks.buffs.forEach(function(b) { out.push(b.name + ' on ' + pc.name + ', ' + aboutLong(b.rounds)); }); });
  return out;
}
function aboutLong(rounds) { var m = Math.round(rounds / 10), h = Math.round(m / 60); return m < 60 ? m + ' minutes left' : h + (h === 1 ? ' hour left' : ' hours left'); }

// ── The sky over the table ───────────────────────────────────
function openSky() { var s = liveScene(), P = s && PLACES[s.template]; return P ? !P.under && P.time !== undefined && s.template !== 'tavern' : !/^(stone|cave)$/.test(mapState.ground || 'stone'); }
function followSky() {
  if (!openSky()) return; var s = liveScene(), time = skyAt(hourNow()), wet = weatherNow ? weatherNow.sky || '' : null;
  if (!s && (time !== 'day' || wet)) s = stageRecord({ template: 'board', name: '', fog: 0, time: time, weather: wet || '', torches: true }, '');
  if (!s) return; s.time = time; if (wet !== null) s.weather = wet; stageRefresh(true);
}

// ── The clock in the bar above the map ───────────────────────
function renderClock() {
  var b = document.getElementById('clock-btn'); if (!b) return; b.hidden = combatActive || !party.length; b.textContent = clockSays();
}
function openClock() {
  var h = hourNow(), next = [[7, 'morning'], [12, 'midday'], [18, 'evening'], [21, 'night']].sort(function(a, b) { return minutesUntil(a[0]) - minutesUntil(b[0]); }).slice(0, 3), s = liveScene(), run = stillRunning();
  var item = function(js, t, small) { return '<button class="item" onclick="closePops();' + js + '">' + t + (small ? '<small>' + small + '</small>' : '') + '</button>'; };
  document.getElementById('clock-pop').innerHTML =
    (s && s.time === 'night' && skyAt(h) !== 'night' && openSky() ? item('untilHour(21)', 'Make it night', 'It already is on the map') : '') +
    item('passTime(10)', '10 minutes later') + item('passTime(60)', 'An hour later') + next.map(function(n) { return item('untilHour(' + n[0] + ')', 'Until ' + n[1], clockText(n[0])); }).join('') +
    '<hr>' + item('shortRest()', 'Short rest', 'An hour. Hurt heroes roll Hit Dice') + item('longRest()', 'Long rest', 'Until the next morning') +
    '<hr>' + item('newWeather()', 'New weather', weatherNow ? esc(weatherNow.desc) + ', ' + weatherNow.tempF + '°F now' : 'Players see it on their phones') + (combatActive ? '' : item('openRoad()', 'Something happens', 'A chance meeting on the road')) +
    (run.length ? '<hr><div class="pop-note">Still running<br>' + run.map(esc).join('<br>') + '</div>' : '');
  togglePop('clock-pop');
}
// A long rest ends in the morning, and never before they've slept eight hours
function toMorning() { var h = hourNow(), d = minutesUntil(7); return h < 5 || h >= 20 ? Math.max(480, d) : d < 480 ? d + 1440 : d; }

// ── On the road ──────────────────────────────────────────────
function askTrip(name) {
  if (combatActive || !party.length) return;
  popup('trip-modal', 420, 2500, '<h3>' + esc(name) + '</h3><p class="note">How long did it take to get there?</p><div class="chips mt-3">' +
    [['An hour', 60], ['Half a day', 360], ['A day', 1440], ['3 days', 4320], ['A week', 10080]].map(function(t) { return '<button class="btn btn-ghost" onclick="trip(' + t[1] + ',\'' + esc(String(name).replace(/\\/g, '').replace(/'/g, '\\\'')) + '\')">' + t[0] + '</button>'; }).join('') +
    '</div><p class="note mt-3">A day or more counts as sleeping on the way, so everyone arrives rested.</p><label class="st-check mt-2"><input type="checkbox"' + (roadOn ? ' checked' : '') + ' onchange="setRoad(this.checked)">Something happens on the way</label><div class="modal-btns"><button class="btn btn-ghost" onclick="shut(\'trip-modal\');setOff(\'' + esc(String(name).replace(/\\/g, '').replace(/'/g, '\\\'')) + '\')">No time at all</button></div>', function() { shut('trip-modal'); setOff(name); });
}
function trip(mins, name) {
  shut('trip-modal'); var met = roadOn && mins >= 360; setOff(name, mins, met); snapshotBeforeAction('the trip to ' + name); for (var night = 0; night < Math.min(7, Math.floor(mins / 1440)); night++) restUp();
  passTime(mins, { inside: true, why: 'The party travelled to ' + name }); if (met) openRoad(name);
}

// ── Weather ──────────────────────────────────────────────────
// weatherNow = { climate, desc, sky, say, rule, tempF }, saved with the campaign
function rollWeather() {
  var pick = document.getElementById('weather-climate').value, all = WEATHER_TABLES[pick], old = weatherNow && weatherNow.desc;
  var list = all.filter(function(w) { return !w.not || w.not.indexOf(worldSeason) < 0; }).filter(function(w, i, l) { return l.length < 2 || w.desc !== old; }), w = list[Math.floor(Math.random() * list.length)];
  weatherNow = { climate: pick, desc: w.desc, sky: w.sky || '', say: w.say, rule: w.rule || '', tempF: w.temp[0] + Math.floor(Math.random() * (w.temp[1] - w.temp[0] + 1)) };
  renderWeather();
}
function newWeather() { rollWeather(); followSky(); showToast(weatherNow.desc + ', ' + weatherNow.tempF + '°F', 'info'); if (window.cloudSave) window.cloudSave(); }
function renderWeather() {
  var w = weatherNow, put = function(id, t) { document.getElementById(id).textContent = t; };
  put('weather-desc', w ? w.desc : 'No weather yet');
  put('weather-temp', w ? w.tempF + '°F, ' + Math.round((w.tempF - 32) * 5 / 9) + '°C' : 'Pick where they are and roll some. After that it changes by itself every day.');
  put('weather-effects', w ? [w.say || w.visibility, w.rule || w.effects].filter(Boolean).join(' ') : '');
  if (w) document.getElementById('weather-climate').value = w.climate;
}

// ── The page under World ─────────────────────────────────────
function updateWorldDisplay() {
  var s = document.getElementById('world-season'); if (document.activeElement === s) { worldSeason = parseInt(s.value, 10); if (window.cloudSave) window.cloudSave(); } else s.value = worldSeason;
  document.getElementById('world-time-display').textContent = cap(partOfDay(hourNow())) + ', ' + clockText(hourNow());
  document.getElementById('world-date-display').textContent = 'Day ' + dayNow() + ', ' + low(SEASONS[worldSeason]) + '. ' + MOON_NAMES[Math.floor(((dayNow() - 1) % 30) / (30 / 8)) % 8] + ' tonight.';
  renderClock();
}
function resetWorldTime() {
  if (!isSure('Go back to the morning of day 1?', 'Go back', function() { resetWorldTime(); })) return;
  worldTotalHours = 6; worldSeason = 0; document.getElementById('world-season').value = 0; updateWorldDisplay(); if (window.cloudSave) window.cloudSave();
}

updateWorldDisplay(); renderWeather();
