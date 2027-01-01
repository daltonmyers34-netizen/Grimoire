// ============================================================
// WHEN DO WE PLAY NEXT (Story, Next time). The DM suggests a few evenings, every player taps the ones they can make on
// their own phone, the DM picks one. Answers wait in the cloud until the DM opens the app, so they can come in all week.
// nextGame = { opts: [{ id, at }], pick: the id of the evening it will be, answers: { heroId: { optId: 'y' or 'n' } } }
// The first part is shared with the phones.
// ============================================================
var EVENING_LASTS = 6 * 3600000; // after that it's over and the question is open again
function whenLang() { var l = navigator.language || ''; return /^en/.test(l) ? l : 'en-GB'; }
function sayDay(at) { return new Date(at).toLocaleDateString(whenLang(), { weekday: 'long', day: 'numeric', month: 'long' }); }
function sayWhen(at) { return sayDay(at) + ', ' + new Date(at).toLocaleTimeString(whenLang(), { hour: 'numeric', minute: '2-digit' }); }
// What still lies ahead: { opts, pick (the evening itself, or null), answers }, or null when there's nothing to say
function gameAhead(g) {
  var opts = ((g || {}).opts || []).filter(function(o) { return o.at + EVENING_LASTS > Date.now(); }).sort(function(a, b) { return a.at - b.at; }); if (!opts.length) return null;
  var pick = opts.find(function(o) { return o.id === g.pick; }) || null; if (g.pick && !pick) return null; // that evening has been
  return { opts: opts, pick: pick, answers: g.answers || {} };
}
// A file every calendar can open
function calendarFile(at, name) {
  var t = function(d) { return new Date(d).toISOString().replace(/[-:]|\.\d+/g, ''); };
  var text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Grimoire//EN', 'BEGIN:VEVENT', 'UID:grimoire-' + at, 'DTSTAMP:' + t(Date.now()), 'DTSTART:' + t(at), 'DTEND:' + t(at + 4 * 3600000), 'SUMMARY:' + String(name || 'D&D').replace(/([,;\\])/g, '\\$1'), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); a.download = 'game-night.ics'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function() { URL.revokeObjectURL(a.href); }, 9000);
}

// ── The DM's side ────────────────────────────────────────────
var nextGame = null;
function asking() { return party.filter(function(p) { return !p.dead || party.every(function(x) { return x.dead; }); }); } // whoever still has a character to play
function answersFor(o) {
  var A = (nextGame || {}).answers || {}, out = { y: [], n: [], none: [] };
  asking().forEach(function(p) { out[(A[p.id] || {})[o.id] || 'none'].push(p.name); }); return out;
}
function saysAnswers(o) {
  var a = answersFor(o), n = asking().length, part = [];
  if (a.y.length === n && n) return n > 1 ? 'Everybody can' : a.y[0] + ' can';
  if (a.y.length) part.push(sayNames(a.y) + ' can'); if (a.n.length) part.push(sayNames(a.n) + ' can\'t'); if (a.none.length) part.push(a.none.length === n ? 'Nobody has answered yet' : 'no word from ' + sayNames(a.none));
  return cap(part.join(', '));
}
function renderNext() {
  var box = document.getElementById('next-page'); if (!box) return; var f = document.activeElement, list = document.getElementById('next-list'), typing = f && box.contains(f) && f.tagName === 'INPUT';
  var g = gameAhead(nextGame), pick = g && g.pick, best = g ? Math.max.apply(null, g.opts.map(function(o) { return answersFor(o).y.length; })) : 0;
  var rows = !g || pick ? '' : g.opts.map(function(o) { var y = answersFor(o).y.length; return '<div class="item-row next-row"><div class="grow"><b>' + esc(sayWhen(o.at)) + '</b><small>' + esc(saysAnswers(o)) + '</small></div><button class="btn ' + (best && y === best ? 'btn-gold' : 'btn-ghost') + ' btn-sm" onclick="pickEvening(' + o.id + ')">This one</button><button class="btn btn-ghost btn-sm" onclick="dropEvening(' + o.id + ')">Remove</button></div>'; }).join('');
  if (typing && list && rows) { list.innerHTML = rows; return; } // an answer comes in while the DM is picking a date
  var last = g ? Math.max(Date.now(), g.opts[g.opts.length - 1].at) + 86400000 : Date.now() + 7 * 86400000, day = function(at) { var d = new Date(at); return [d.getFullYear(), ('0' + (d.getMonth() + 1)).slice(-2), ('0' + d.getDate()).slice(-2)].join('-'); }, time = localStorage.getItem('dm_play_time') || '19:00';
  var html = pick ? '<div class="panel"><div class="panel-title">You play</div><p class="next-when">' + esc(sayWhen(pick.at)) + '</p><p class="note">' + esc(saysAnswers(pick)) + '.</p><div class="chips mt-3"><button class="btn btn-gold" onclick="copyNext(this)">Copy a message</button><button class="btn btn-ghost" onclick="nextToCalendar()">Add to my calendar</button><button class="btn btn-ghost" onclick="pickEvening(0)">Choose again</button><button class="btn btn-ghost" onclick="dropNext()">Call it off</button></div></div>'
    : '<div class="panel"><div class="panel-title">' + (g ? 'Which evening?' : 'Find an evening') + '</div>' + (g ? '' : '<p class="note" style="margin-bottom:12px;">Suggest a few. Your players tap the ones they can make, on the same page they play on. They can answer all week, and you see it when you open the Grimoire.</p>') +
      '<div id="next-list">' + rows + '</div>' +
      (!g || g.opts.length < 6 ? '<form class="next-add" onsubmit="addEvening(event)"><input type="date" id="next-day" aria-label="Day" min="' + day(Date.now()) + '" value="' + day(last) + '"><input type="time" id="next-time" aria-label="Time" value="' + esc(time) + '"><button class="btn ' + (g ? 'btn-ghost' : 'btn-gold') + '">' + (g ? 'Add another' : 'Suggest this one') + '</button></form>' : '') +
      (g ? '<div class="chips mt-3"><button class="btn ' + (best ? 'btn-ghost' : 'btn-gold') + '" onclick="copyNext(this)">Copy a message for the group</button></div>' : '') + '</div>';
  if (!party.length) html = '<p class="empty-state">Once there are heroes in your party, their players can say here which evenings they can make.</p>';
  box.innerHTML = html;
}
function nextSaved() { if (window.cloudSaveNow) window.cloudSaveNow(); renderNext(); }
function addEvening(e) {
  e.preventDefault(); var d = document.getElementById('next-day'), t = document.getElementById('next-time'), at = new Date(d.value + 'T' + (t.value || '19:00')).getTime();
  if (!d.value || isNaN(at)) return fillIn(d, 'Which day?'); if (at < Date.now()) return fillIn(d, 'That\'s already over');
  if (!gameAhead(nextGame)) nextGame = { opts: [], pick: 0, answers: {} };
  if (nextGame.opts.some(function(o) { return o.at === at; })) return fillIn(d, 'That one is already in the list');
  nextGame.opts.push({ id: uniqueId(), at: at }); try { localStorage.setItem('dm_play_time', t.value); } catch (x) {} if (document.activeElement) document.activeElement.blur(); nextSaved();
}
function dropEvening(id) { nextGame.opts = nextGame.opts.filter(function(o) { return o.id !== id; }); if (!nextGame.opts.length) nextGame = null; nextSaved(); }
function pickEvening(id) { nextGame.pick = id; nextSaved(); if (id) showToast('It\'s on their phones', 'success'); }
function dropNext() { if (!isSure('Call this evening off?', 'Call it off', dropNext)) return; nextGame = null; nextSaved(); }
function copyNext(b) {
  var g = gameAhead(nextGame), link = location.origin + location.pathname.replace(/\/[^\/]*$/, '/') + 'player-view.html?dm=' + window.__fbUid; if (!g) return;
  var text = g.pick ? 'We play ' + sayWhen(g.pick.at) + '. Your character is here: ' + link : 'When can you play?\n' + g.opts.map(function(o) { return sayWhen(o.at); }).join('\n') + '\nTap the ones you can make: ' + link;
  var done = function() { b.textContent = 'Copied. Paste it in your group chat'; };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, function() { askText('Copy this', { value: text, long: true, ok: 'Done' }, function() {}); }); else askText('Copy this', { value: text, long: true, ok: 'Done' }, function() {});
}
function nextToCalendar() { var g = gameAhead(nextGame); if (g && g.pick) calendarFile(g.pick.at, 'D&D' + (campaign && campaign.name ? ': ' + campaign.name : '')); }
// A player's answer (request `canPlay`: pcIds, opt, can)
function processCanPlay(req) {
  var o = nextGame && nextGame.opts.find(function(x) { return String(x.id) === String(req.opt); }), can = req.can === 'n' ? 'n' : 'y'; if (!o) return;
  var who = party.filter(function(p) { return (Array.isArray(req.pcIds) ? req.pcIds : []).map(String).indexOf(String(p.id)) >= 0; }); if (!who.length) return;
  who.forEach(function(p) { nextGame.answers[p.id] = Object.assign({}, nextGame.answers[p.id]); nextGame.answers[p.id][o.id] = can; });
  showToast(sayNames(who.map(function(p) { return p.name; })) + (can === 'y' ? ' can play ' : ' can\'t play ') + sayDay(o.at), can === 'y' ? 'success' : 'info'); nextSaved();
}
// What the phones get: names instead of ids, so a player sees who else is coming
function publicNext() {
  var g = gameAhead(nextGame); if (!g) return null;
  return { pick: g.pick ? g.pick.id : 0, name: campaign && campaign.name || '', answers: g.answers, opts: g.opts.map(function(o) { var a = answersFor(o); return { id: o.id, at: o.at, y: a.y, n: a.n }; }) };
}
// On the evening itself the invite window says who told us they can't come
function cantTonight() {
  var g = gameAhead(nextGame), o = g && g.pick; if (!o || new Date(o.at).toDateString() !== new Date().toDateString()) return [];
  return party.filter(function(p) { return !p.dead && !p.missing && (g.answers[p.id] || {})[o.id] === 'n'; });
}
function leaveOutTonight() { cantTonight().forEach(function(p) { heroMissing(p.id, true); }); var b = document.getElementById('cant-tonight'); if (b) b.remove(); renderHere(); }
function cantLine() {
  var l = cantTonight(); return l.length ? '<div class="fold-row" id="cant-tonight" style="align-items:center;justify-content:center;margin-bottom:10px;"><span class="note">' + esc(sayNames(l.map(function(p) { return p.name; }))) + ' can\'t make it tonight.</span><button class="btn btn-ghost btn-sm" onclick="leaveOutTonight()">Leave ' + (l.length > 1 ? 'them' : esc(l[0].name)) + ' out</button></div>' : '';
}
