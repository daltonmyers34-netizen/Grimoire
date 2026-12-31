// ============================================================
// HANDOUTS — a letter, a wanted poster, a map somebody drew. The DM gets them
// ready, then hands them out: to everyone, to one hero, or up on the TV.
// A picture lives in its own cloud document (the campaign and the phones' snapshot
// each have to stay under 1 MB), and only travels while the players have it.
// ============================================================
var handouts = [];      // [{ id, title, text, pic: '' | link | 'own', thumb, to: 'all' | [pc ids], at }]
var handPics = {};      // id -> picture, for the ones kept in the cloud
var HAND_ROOM = 200000; // letters of picture the phones' snapshot can spare

function handById(id) { return handouts.find(function(h) { return h.id === id; }); }
function handGiven(h) { return h.to === 'all' || (h.to || []).length > 0; }
function handSaved() { if (window.cloudSaveNow) window.cloudSaveNow(); renderHandouts(); }

// ── What the players get ─────────────────────────────────────
// Newest first. When there's no room left for old pictures, their words stay
function publicHandouts() {
  var room = HAND_ROOM, up = telling && telling.hand;
  return handouts.filter(function(h) { return handGiven(h) || h.id === up; })
    .sort(function(a, b) { return (b.id === up) - (a.id === up) || (b.at || 0) - (a.at || 0); })
    .map(function(h) {
      var pic = h.pic === 'own' ? fetchHandPic(h) : h.pic || '';
      if (pic.slice(0, 5) === 'data:') { if (pic.length > room) pic = ''; else room -= pic.length; }
      return { id: h.id, title: h.title, text: h.text || '', pic: pic, to: h.to || [], at: h.at || 0 };
    });
}
function fetchHandPic(h) {
  if (handPics[h.id] !== undefined) return handPics[h.id] || '';
  if (!window.loadPicture) return '';
  handPics[h.id] = '';
  window.loadPicture('hand-' + h.id).then(function(p) { handPics[h.id] = p || ''; if (p && window.cloudSave) window.cloudSave(); if (p) renderHandouts(); })
    .catch(function() { delete handPics[h.id]; });
  return '';
}

// ── The page ─────────────────────────────────────────────────
function handWho(h) {
  if (h.to === 'all') return 'Everyone has it';
  var names = (h.to || []).map(function(id) { var p = party.find(function(x) { return x.id === id; }); return p && p.name; }).filter(Boolean);
  return names.length ? sayNames(names) + (names.length > 1 ? ' have it' : ' has it') : 'Only you can see it';
}
function renderHandouts() {
  var box = document.getElementById('handouts-page'); if (!box) return;
  box.innerHTML = handouts.length ? '<div class="hand-list">' + handouts.map(function(h) {
    var up = telling && telling.hand === h.id;
    return '<div class="panel hand">' + (h.thumb ? '<img alt="" src="' + esc(h.thumb) + '">' : '') + '<div class="grow"><h3 class="name">' + esc(h.title) + '</h3>' +
      (h.text ? '<p class="hand-text">' + esc(h.text) + '</p>' : '') + '<p class="note' + (handGiven(h) ? ' ally' : '') + '">' + esc(handWho(h)) + '</p>' +
      '<div class="chips"><button class="btn ' + (handGiven(h) ? 'btn-ghost' : 'btn-gold') + ' btn-sm" onclick="askHand(' + h.id + ')">' + (handGiven(h) ? 'Who has it' : 'Hand it out') + '</button>' +
      '<button class="btn ' + (up ? 'btn-gold' : 'btn-ghost') + ' btn-sm" onclick="handOnTV(' + h.id + ')">' + (up ? 'Clear it off the TV' : 'Show it on the TV') + '</button>' +
      '<button class="btn btn-ghost btn-sm" onclick="editHandout(' + h.id + ')">Edit</button></div></div></div>';
  }).join('') + '</div>' : '<p class="empty-state">A letter they find, a wanted poster, a riddle on a door, a map somebody drew. Get it ready here, and put it on their phones when the moment comes.</p>';
}

// ── Writing one ──────────────────────────────────────────────
var _handPic = null; // the picture picked in the open editor. '' = taken off
function editHandout(id) {
  var h = handById(id) || {}; _handPic = null;
  popup('hand-modal', 520, 2500, '<h3>' + (id ? 'Edit the handout' : 'New handout') + '</h3>' +
    '<div class="field-group"><label for="hand-title">What is it?</label><input id="hand-title" maxlength="80" autocomplete="off" placeholder="A letter from Gundren" value="' + esc(h.title || '') + '"></div>' +
    '<div class="field-group"><label for="hand-text">What it says</label><textarea id="hand-text" rows="8" maxlength="6000">' + esc(h.text || '') + '</textarea></div>' +
    '<div class="hand-pic"><img id="hand-thumb" alt="" src="' + esc(h.thumb || '') + '"' + (h.thumb ? '' : ' hidden') + '><label class="btn btn-ghost">Add a picture<input type="file" accept="image/*" hidden onchange="if(this.files[0])pickHandPic(this.files[0]);this.value=\'\';"></label>' +
    '<button class="btn btn-ghost" id="hand-nopic" onclick="dropHandPic()"' + (h.thumb ? '' : ' hidden') + '>Take it off</button></div>' +
    '<div class="modal-btns"><button class="btn btn-gold" id="hand-save" onclick="saveHandout(' + (id || 0) + ')">Save</button>' + (id ? '<button class="btn btn-danger" onclick="deleteHandout(' + id + ')">Delete</button>' : '') +
    '<span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'hand-modal\')">Cancel</button></div>');
  document.getElementById('hand-title').focus();
}
function pickHandPic(file) {
  shrinkPicture(file, 1100, 150000, function(url) {
    shrinkPicture(file, 220, 14000, function(small) {
      _handPic = { url: url, thumb: small };
      var i = document.getElementById('hand-thumb'); if (!i) return; i.src = small; i.hidden = false; document.getElementById('hand-nopic').hidden = false;
    });
  });
}
function dropHandPic() { _handPic = ''; document.getElementById('hand-thumb').hidden = true; document.getElementById('hand-nopic').hidden = true; }
async function saveHandout(id) {
  var title = document.getElementById('hand-title').value.trim(), text = document.getElementById('hand-text').value.trim(), pick = _handPic, b = document.getElementById('hand-save');
  if (!title) { showToast('Give it a name first', 'info'); document.getElementById('hand-title').focus(); return; }
  if (!text && !(pick || (pick === null && (handById(id) || {}).pic))) { showToast('Write something or add a picture', 'info'); return; }
  var h = handById(id) || { id: uniqueId(), to: [], pic: '', thumb: '' };
  if (pick) {
    b.disabled = true; b.textContent = 'Saving';
    try {
      var link = window.uploadToStorage ? await window.uploadToStorage(pick.url, 'handouts/' + h.id + '.jpg') : null;
      if (!link) { if (!window.storePicture) throw new Error('Sign in first'); await window.storePicture('hand-' + h.id, pick.url); handPics[h.id] = pick.url; }
      h.pic = link || 'own'; h.thumb = pick.thumb;
    } catch (e) { b.disabled = false; b.textContent = 'Save'; showToast('The picture didn\'t save: ' + e.message, 'warn'); return; }
  } else if (pick === '') { h.pic = ''; h.thumb = ''; }
  h.title = title; h.text = text;
  if (!handById(h.id)) handouts.unshift(h);
  shut('hand-modal'); handSaved();
}
function deleteHandout(id) {
  var h = handById(id); if (!h || !isSure('Delete ' + h.title + '?' + (handGiven(h) ? ' The players will lose it too.' : ''), 'Delete', function() { deleteHandout(id); })) return;
  if (h.pic === 'own' && window.dropPicture) window.dropPicture('hand-' + id);
  if (telling && telling.hand === id) telling = null;
  handouts = handouts.filter(function(x) { return x !== h; }); shut('hand-modal'); handSaved();
}

// ── Handing it out ───────────────────────────────────────────
function askHand(id) {
  var h = handById(id), all = h.to === 'all';
  var row = function(on, name, click) { return '<button class="pick-row" aria-pressed="' + on + '" onclick="' + click + '"><span class="grow">' + esc(name) + '</span>' + (on ? '<span class="ally">Has it</span>' : '') + '</button>'; };
  popup('hand-who', 400, 2500, '<h3>' + esc(h.title) + '</h3><p class="note" style="margin-bottom:12px;">It opens on their phone, and stays there under Party.</p>' +
    row(all, 'Everyone', 'giveHand(' + id + ',\'all\')') + party.map(function(p) { return row(all || (h.to || []).indexOf(p.id) >= 0, p.name, 'giveHand(' + id + ',' + p.id + ')'); }).join('') +
    '<div class="modal-btns">' + (handGiven(h) ? '<button class="btn btn-ghost" onclick="giveHand(' + id + ',0)">Take it back</button>' : '') + '<span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'hand-who\')">Done</button></div>');
}
function giveHand(id, who) {
  var h = handById(id), list = h.to === 'all' ? party.map(function(p) { return p.id; }) : (h.to || []).slice(), i = list.indexOf(who);
  if (who === 'all') h.to = h.to === 'all' ? [] : 'all';
  else if (!who) h.to = [];
  else { if (i >= 0) list.splice(i, 1); else list.push(who); h.to = list; }
  if (handGiven(h) && !(h.to !== 'all' && i >= 0)) h.at = Date.now();
  handSaved(); if (who) askHand(id); else shut('hand-who');
}
function handOnTV(id) {
  telling = telling && telling.hand === id ? null : { id: uniqueId(), hand: id };
  handSaved(); if (telling && !tvConnected()) showToast('It shows when the 3D table is open', 'info');
}
