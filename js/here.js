// ============================================================
// WHO'S IN: which heroes somebody is playing on a phone tonight. A phone says so when its
// player picks a hero or opens the page (request `here`, with a random name for the phone).
// The DM reads it in the invite window, and a phone that's still choosing sees who is taken.
// Kept in this browser only: it's about tonight, not about the campaign.
// ============================================================
var HERE_FOR = 6 * 3600000; // after six hours it's another evening
var phoneOf = {}; try { phoneOf = JSON.parse(localStorage.getItem('dm_grimoire_phones') || '{}') || {}; } catch (e) {}

function isHere(id) { var h = phoneOf[id]; return !!h && Date.now() - h.at < HERE_FOR; }
function noPhone(id) { return !isHere(id) && party.some(function(p) { return isHere(p.id); }); } // only worth saying when the others are
function phoneNote(name) { var pc = party.find(function(p) { return p.name === name; }); return pc && noPhone(pc.id) ? '<small class="no-phone">Not on a phone, so this one is yours</small>' : ''; }
function processHere(req) {
  var ids = (Array.isArray(req.ids) ? req.ids : []).map(String).filter(function(id) { return party.some(function(p) { return String(p.id) === id; }); }), phone = String(req.phone || '').slice(0, 12), fresh = [];
  if (!phone) return;
  Object.keys(phoneOf).forEach(function(id) { if (!isHere(id) || phoneOf[id].phone === phone && ids.indexOf(id) < 0) delete phoneOf[id]; }); // they picked somebody else
  ids.forEach(function(id) { if (!isHere(id)) fresh.push(party.find(function(p) { return String(p.id) === id; }).name); phoneOf[id] = { at: Math.min(Date.now(), +req.ts || Date.now()), phone: phone }; });
  try { localStorage.setItem('dm_grimoire_phones', JSON.stringify(phoneOf)); } catch (e) {}
  if (fresh.length) showToast(sayNames(fresh) + (fresh.length > 1 ? ' are' : ' is') + ' in', 'success');
  renderHere();
}
// For the phones: hero id -> the phone that plays them
function phonesOut() { var out = {}; party.forEach(function(p) { if (isHere(p.id)) out[p.id] = phoneOf[p.id].phone; }); return out; }

function hereSays() {
  var all = hereHeroes(), name = function(p) { return p.name; }, yes = all.filter(function(p) { return isHere(p.id); }).map(name), no = all.filter(function(p) { return !isHere(p.id); }).map(name);
  if (!all.length) return '';
  return !yes.length ? 'Nobody is in yet.' : !no.length ? 'Everyone is in.' : sayNames(yes) + (yes.length > 1 ? ' are' : ' is') + ' in. Waiting for ' + sayNames(no) + '.';
}
function renderHere() { var b = document.getElementById('here-says'); if (b) b.textContent = hereSays(); }
