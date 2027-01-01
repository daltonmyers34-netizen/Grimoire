import { initializeApp }        from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
                                from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, initializeFirestore, doc, setDoc, getDoc, onSnapshot, collection, deleteDoc }
                                from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage, ref as storageRef, uploadString, getDownloadURL }
                                from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const firebaseConfig = {
  apiKey:            "AIzaSyAHeoD6eKkxm7ezwvBcEt5W6S7nVqZYknY",
  authDomain:        "dm-grimoire-20df0.firebaseapp.com",
  projectId:         "dm-grimoire-20df0",
  storageBucket:     "dm-grimoire-20df0.firebasestorage.app",
  messagingSenderId: "367207131975",
  appId:             "1:367207131975:web:8c57ea84808fd868273a62",
  measurementId:     "G-LDXLSEHM4F"
};

const app  = initializeApp(firebaseConfig);
const auth = getAuth(app);
// ignoreUndefinedProperties: Firestore otherwise REJECTS the whole write if any
// field anywhere is `undefined` (our item editor sets e.g. magicBonus = x || undefined).
// One undefined = the entire cloudSave fails and nothing reaches players. Skip them instead.
let db;
try {
  db = initializeFirestore(app, { ignoreUndefinedProperties: true });
} catch (e) {
  db = getFirestore(app); // already initialized elsewhere — fall back
}
const storage = getStorage(app);

// Upload an image to Firebase Storage → tiny URL in the sync instead of
// a fat base64 blob. Returns null if Storage isn't enabled (Blaze plan);
// callers fall back to the compressed data URL.
window.uploadToStorage = async (dataUrl, path) => {
  if (!currentUid) return null;
  try {
    const r = storageRef(storage, 'users/' + currentUid + '/' + path);
    await uploadString(r, dataUrl, 'data_url');
    return await getDownloadURL(r);
  } catch(e) {
    console.warn('Storage upload unavailable (' + e.code + ') — using inline image', e.message);
    return null;
  }
};
// Pictures too big for the campaign itself, one document each. Only the DM can read them
const picRef = id => doc(db, 'users', currentUid, 'data', 'pic-' + id);
window.storePicture = async (id, url) => { if (!currentUid) throw new Error('Sign in first'); await setDoc(picRef(id), { url }); };
window.loadPicture = async id => { if (!currentUid) throw new Error('Not signed in'); const s = await getDoc(picRef(id)); return s.exists() ? s.data().url : ''; };
window.dropPicture = id => { if (currentUid && !manyCampaigns) deleteDoc(picRef(id)).catch(() => {}); };
// The campaigns that aren't on the table (campaigns.js). Without an answer in 12 seconds it counts as failed
let manyCampaigns = false; // a saved map can be in two campaigns, so then its picture is kept
const campRef = id => doc(db, 'users', currentUid, 'data', id ? 'camp-' + id : 'campaigns');
const answered = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('no answer')), 12000))]);
const campIndex = async () => { const s = await answered(getDoc(campRef(''))), l = s.exists() && Array.isArray(s.data().list) ? s.data().list : []; if (l.length) manyCampaigns = true; return l; };
window.campStore = {
  ready: () => !!currentUid && cloudReady,
  list: campIndex,
  get: async id => { const s = await answered(getDoc(campRef(id))); return s.exists() ? s.data().state : null; },
  put: async (m, state) => { const l = await campIndex(); await answered(setDoc(campRef(m.id), { state, name: m.name, savedAt: m.savedAt })); await answered(setDoc(campRef(''), { list: [m, ...l.filter(x => x.id !== m.id)] })); manyCampaigns = true; },
  drop: async id => { const l = (await campIndex()).filter(x => x.id !== id); await answered(setDoc(campRef(''), { list: l })); deleteDoc(campRef(id)).catch(() => {}); return l; },
};
window.__db = db; window.__doc = doc; window.__onSnapshot = onSnapshot;

let currentUid    = null;
let unsubSnapshot = null;
let unsubActions  = null;

// Every tab has its own id. Saves are stamped with it, so a tab can tell its own
// echo from a real change made on another device (no more "ignore 5 seconds").
const TAB_ID = Math.random().toString(36).slice(2) + Date.now().toString(36);
let cloudReady = false;   // nothing is written to the cloud until it has been READ
let baseParts  = {};      // the campaign as last synced, one JSON string per part
let baseState  = null;
let editedBeforeLoad = false;

const stateRef = uid => doc(db, 'users', uid, 'data', 'state');

// Listen for action requests sent by players from the Player View.
// Starts only after the campaign has loaded, so a queued request can never be
// played against an empty table.
function listenForPlayerActions(uid) {
  if (unsubActions) unsubActions();
  const seen = new Set();
  unsubActions = onSnapshot(collection(db, 'playerActions', uid, 'requests'), snap => {
    let handled = 0;
    snap.docChanges().forEach(change => {
      if (change.type !== 'added' || seen.has(change.doc.id)) return;
      seen.add(change.doc.id);
      // Delete FIRST: a request that breaks something must not come back on reload
      deleteDoc(change.doc.ref).catch(() => {});
      try {
        const req = sanitizeRequest(change.doc.data());
        if (req && typeof processPlayerAction === 'function') { processPlayerAction(req); handled++; }
      } catch(e) { console.error('player action', e); }
    });
    // Players are staring at their phones waiting — skip the wait
    if (handled) window.cloudSaveNow && window.cloudSaveNow();
  }, err => {
    console.warn('playerActions listener:', err.message);
    setTimeout(() => { if (currentUid === uid) listenForPlayerActions(uid); }, 5000);
  });
}

// -- Auth state --------------------------------------------------------
onAuthStateChanged(auth, user => {
  if (user) {
    currentUid = user.uid; window.grimoireUid = user.uid;
    window.__fbUid = user.uid;
    showUserBadge(user);
    cloudReady = false; startParts = campaignParts(collectState());
    loadCloudState(user.uid);
    loadHomebrew(user.uid);
  } else {
    currentUid = null; window.grimoireUid = '';
    cloudReady = false;
    window.__fbUid = null;
    showLoginScreen();
  }
});

// -- Sign in / out -----------------------------------------------------
window.signInWithGoogle = async () => {
  try {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  } catch(e) {
    console.error('Sign-in error', e);
    alert('Sign-in failed: ' + e.message);
  }
};

window.signOutUser = async () => {
  if (!isSure('Sign out?', 'Sign out', window.signOutUser)) return;
  await flushWrites();
  if (unsubSnapshot) { unsubSnapshot(); unsubSnapshot = null; }
  if (unsubActions) { unsubActions(); unsubActions = null; }
  await signOut(auth);
};

// -- Load from Firestore -----------------------------------------------
function rememberBase(state) {
  baseState = JSON.parse(JSON.stringify(state || {}));
  baseParts = campaignParts(baseState);
}

async function loadCloudState(uid, attempt = 0) {
  let snap, mine = null;
  try {
    snap = await getDoc(stateRef(uid));
  } catch(e) {
    // Never fall through to "start saving": that is how a campaign gets wiped.
    console.error('Load error', e);
    if (!alone && ownCopy().uid === uid && localStorage.getItem('dm_grimoire_session')) {
      alone = true; backupLocally(); failing.save = 'waiting'; showSyncIndicator();
      showToast('No internet, but you can play on. Everything stays on this computer and goes up by itself later. Phones have to wait until then', 'info', 12000);
    }
    if (!alone) showCloudBanner('Your campaign hasn\'t loaded from the cloud yet, so nothing is being saved to it. Retrying…');
    setTimeout(() => { if (currentUid === uid && !cloudReady) loadCloudState(uid, attempt + 1); }, Math.min(30000, 1500 * 2 ** attempt));
    return;
  }
  if (currentUid !== uid || cloudReady) return;
  if (snap.exists() && snap.data().state) {
    const state = snap.data().state;
    if (alone) { backupLocally(); alone = false; }
    const own = ownCopy(), sameCloud = own.uid === uid && !!own.at && own.at === snap.data().updatedAt; // nobody else has touched it since
    mine = takeUnsent(uid, snap.data());
    await keepBackups(uid, state);
    if (editedBeforeLoad) saveLocalCopy('dm_grimoire_before_cloud_load');
    if (mine && sameCloud && !looksWiped(state, mine)) { // what was done offline simply goes on from there
      applyState(JSON.parse(JSON.stringify(mine))); localStorage.removeItem('dm_grimoire_kept'); mine = null; unsent(true);
      showToast('Back online. What you did without internet is saved now', 'success');
    } else applyState(JSON.parse(JSON.stringify(state)));
    rememberBase(state); // what the CLOUD has: anything only this page knows gets sent up
    if (!mine) { copyOk = saveLocalCopy('dm_grimoire_session'); seenCloud(snap.data().updatedAt); }
  } else {
    baseState = null; baseParts = {};
    showToast('Everything you do here saves by itself', 'info');
  }
  if (typeof resumeAsking === 'function') resumeAsking();
  cloudReady = true;
  hideCloudBanner();
  watchOtherDevices(uid);
  listenForPlayerActions(uid);
  window.cloudSave();
  if (mine) askUnsent(mine, snap.data().updatedAt);
}

// Live listener: merge in what another device saved, keep what this one changed
// (Compared by content, not by author: two devices' saves can arrive as one update.)
let remoteWaiting = null, lastSent = '';
function watchOtherDevices(uid) {
  if (unsubSnapshot) unsubSnapshot();
  unsubSnapshot = onSnapshot(stateRef(uid), snap => {
    if (snap.metadata.hasPendingWrites) return;
    const data = snap.data();
    if (!data || !data.state) return;
    remoteWaiting = data;
    if (!stBusy) takeRemote();
  }, err => {
    console.warn('state listener:', err.message);
    setTimeout(() => { if (currentUid === uid) watchOtherDevices(uid); }, 5000);
  });
}
function takeRemote() {
  const got = remoteWaiting; remoteWaiting = null;
  if (!got || !cloudReady) return;
  if (got.writer === TAB_ID && (got.updatedAt || '') < lastSent) return; // our own older save coming back; the newer one follows
  const remote = got.state;
  if (campaign && remote.campaign && remote.campaign.id !== campaign.id) { // another device opened another campaign
    clearTable(); applyState(JSON.parse(JSON.stringify(remote))); rememberBase(remote); writePlayerView(); showToast((remote.campaign.name || 'Another campaign') + ' was opened on your other device', 'info', 8000); return;
  }
  if (!changedParts(baseParts, campaignParts(remote)).length) return;
  const merged = mergeCampaign(baseParts, collectState(), remote);
  applyState(JSON.parse(JSON.stringify(merged.state)));
  rememberBase(remote); backupLocally(); seenCloud(got.updatedAt);
  if (merged.keptLocal.length) window.cloudSave();
  else writePlayerView();
}

// -- Backups: one frozen before this version ever saved, plus one a day -
async function keepBackups(uid, state) {
  const stamp = new Date().toISOString();
  const put = (id, extra) => setDoc(doc(db, 'users', uid, 'backups', id), Object.assign({ state, savedAt: stamp }, extra));
  try {
    const frozen = await getDoc(doc(db, 'users', uid, 'backups', 'before-living-table'));
    if (!frozen.exists()) await put('before-living-table', { label: 'Before the Living Table update' });
    const day = 'day-' + new Date().getDay();
    const today = await getDoc(doc(db, 'users', uid, 'backups', day));
    if (!today.exists() || (today.data().savedAt || '').slice(0, 10) !== stamp.slice(0, 10)) {
      await put(day, { label: 'Daily backup' });
    }
  } catch(e) {
    console.warn('cloud backup:', e.message);
    showToast('Could not make today\'s cloud backup: ' + e.message.slice(0, 80), 'warn');
  }
}
window.listCloudBackups = async () => {
  if (!currentUid) return [];
  const ids = ['before-living-table', 'day-0', 'day-1', 'day-2', 'day-3', 'day-4', 'day-5', 'day-6'];
  const snaps = await Promise.all(ids.map(id => getDoc(doc(db, 'users', currentUid, 'backups', id)).catch(() => null)));
  return snaps.map((s, i) => s && s.exists() ? Object.assign({ id: ids[i] }, s.data()) : null).filter(Boolean)
    .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
};

function saveLocalCopy(key) {
  try { localStorage.setItem(key, JSON.stringify(collectState())); return true; }
  catch(e) { console.warn('local copy:', e.message); return false; }
}
function showCloudBanner(text) {
  let b = document.getElementById('cloud-banner');
  if (!b) {
    b = document.createElement('div'); b.id = 'cloud-banner'; b.className = 'cloud-banner'; b.setAttribute('role', 'alert');
    document.body.appendChild(b);
  }
  b.textContent = text;
}
function hideCloudBanner() { const b = document.getElementById('cloud-banner'); if (b) b.remove(); }

// -- Homebrew spellbook: account-level, survives New Campaign ----------
async function loadHomebrew(uid) {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'data', 'homebrew'));
    if (snap.exists() && Array.isArray(snap.data().spells)) {
      const cloud = snap.data().spells;
      // merge: cloud wins by name, keep local-only extras
      const names = new Set(cloud.map(s => s.name.toLowerCase()));
      (typeof homebrewSpells !== 'undefined' ? homebrewSpells : []).forEach(s => {
        if (!names.has(s.name.toLowerCase())) cloud.push(s);
      });
      homebrewSpells = cloud;
      try { localStorage.setItem('dm_homebrew_spells', JSON.stringify(homebrewSpells)); } catch(e) {}
      const dl = document.getElementById('spell-db-names');
      if (dl) dl.remove();
    }
  } catch(e) { console.warn('homebrew load:', e.message); }
}

window.cloudSaveHomebrew = async () => {
  if (!currentUid) return;
  try {
    await setDoc(doc(db, 'users', currentUid, 'data', 'homebrew'), {
      spells: typeof homebrewSpells !== 'undefined' ? homebrewSpells : [],
      updatedAt: new Date().toISOString()
    });
  } catch(e) { console.warn('homebrew save:', e.message); }
};

// -- Saving ------------------------------------------------------------
// Two independent lanes. Players come first: their snapshot goes out within
// ~90ms and never waits for the full campaign save. Each lane keeps one write
// in flight at a time and only sends what actually changed.
const PLAYER_DELAY = 90, STATE_DELAY = 900, STATE_MAX_WAIT = 4000;
let pvTimer = null, pvBusy = false, pvAgain = false, pvLast = '';
let stTimer = null, stBusy = false, stAgain = false, stFirstDirty = 0;

function buildPlayerView(state) {
  if (typeof keepAsking === 'function') keepAsking();
  const pub = projectForPlayers(state);
  return {
    party: (state.party || []).map(publicCharacter),
    combatants: pub.combatants,
    currentRound: state.currentRound || 0,
    currentTurn: pub.currentTurn,
    combatActive: state.combatActive || false,
    partyInventory: state.partyInventory || [],
    partyNotes: state.partyNotes || '',
    recap: (state.story && state.story.recap) || null,
    quests: (state.quests || []).filter(q => q.status !== 'abandoned')
      .map(q => ({ id: q.id, title: q.title, giver: tableName(q.giver || ''), status: q.status, notes: q.notesHidden ? '' : (q.notes || '') })),
    handouts: publicHandouts(), people: publicPeople(), nextGame: publicNext(),
    pvMessages: state.pvMessages || {},
    pvPartyMessage: state.pvPartyMessage || '',
    mapState: pub.mapState,
    worldMap: publicWorld(state.worldMap),
    noCover: coverRule ? undefined : true, noAttune: noAttune || undefined,
    actionFeed: publicFeed(window.lastActionResult),
    pendingReaction: window.pendingReaction || null,
    pendingSmite: window.pendingSmite || null,
    pendingSave: window.pendingSave || null,
    pendingSaves: (window.saveQueue || []).slice(),
    pendingCheck: window.pendingCheck && window.pendingCheck.open ? Object.assign({}, window.pendingCheck, { dc: 0 }) : window.pendingCheck || null, // a roll against something they can't know
    pendingInit: window.initAsk || null, pendingCall: publicCall(), taken: phonesOut(),
    pendingCounter: publicCounter(), dmHolds: dmHolds,
    pendingLeave: leaving,
    pendingRest: window.restAsk || null,
    pendingDamage: window.pendingDamage || null,
    battlefieldLoot: (state.battlefieldLoot || []).map(e => ({ id: e.id, from: e.from, items: (e.items || []).slice(), gp: e.gp || 0, given: e.given || {}, gpGiven: !!e.gpGiven })),
    shops: (state.shops || []).filter(s => s.open).map(s => ({ id: s.id, name: s.name, npcName: tableName(s.npcName || ''), buyback: s.buyback, quick: !!s.quick, items: s.items })),
    trades: (state.trades || []).filter(t => t.status === 'pending' || t.status === 'awaiting-player' || (Date.now() - (t.ts || 0) < 60000)),
    lastRejection: window.lastRejection || null,
    recentLog: publicLog(),
    stage: typeof stageForPlayers === 'function' ? stageForPlayers() : null
  };
}
// The result card says "vs AC 15" only once the party has earned that number
function publicLog() {
  const secret = combatants.filter(c => isSecret(c, mapState)).map(c => c.name);
  return combatLog.filter(l => !secret.some(n => l.text.includes(n))).slice(0, 25)
    .map(l => ({ text: l.text.replace(/ \(\d+→\d+ HP\)/g, '').replace(/ vs AC \d+/g, ''), time: l.time, type: l.type, round: l.round }));
}

async function writePlayerView() {
  clearTimeout(pvTimer); pvTimer = null;
  if (!currentUid || !cloudReady) return;
  if (pvBusy) { pvAgain = true; return; }
  pvBusy = true;
  try {
    const snap = buildPlayerView(collectState());
    const json = JSON.stringify(snap, (k, v) => k === 'truly' || k === 'asleep' ? undefined : v); // what a strange item really is stays here
    if (json !== pvLast) {
      await noticed(setDoc(doc(db, 'playerView', currentUid), Object.assign(noNesting(JSON.parse(json)), { updatedAt: new Date().toISOString() })), 'phones');
      pvLast = json;
    }
    saveWorks('phones');
  } catch(e) { saveFailed('Player screens did not update', e, 'phones'); }
  pvBusy = false;
  if (pvAgain) { pvAgain = false; return writePlayerView(); }
}

async function writeState() {
  clearTimeout(stTimer); stTimer = null; stFirstDirty = 0;
  if (!currentUid || !cloudReady) return;
  if (stBusy) { stAgain = true; return; }
  const state = collectState();
  if (looksWiped(baseState, state) && !window.__campaignReset) {
    showCloudBanner('This page looks empty but your cloud campaign isn\'t, so it was not overwritten. Reload the page to get your campaign back.');
    return;
  }
  const now = campaignParts(state);
  const dirty = changedParts(baseParts, now);
  if (!dirty.length) { saveWorks('save'); return; }
  stBusy = true; lastSent = state.savedAt;
  try {
    // Only the parts that changed are sent: two devices stop trampling each
    // other, and an HP change no longer re-uploads the battle map.
    const part = {};
    dirty.forEach(k => { part[k] = JSON.parse(now[k]); });
    part.version = state.version; part.savedAt = state.savedAt;
    await noticed(setDoc(stateRef(currentUid), { state: part, writer: TAB_ID, updatedAt: state.savedAt },
      { mergeFields: Object.keys(part).map(k => 'state.' + k).concat(['writer', 'updatedAt']) }), 'save');
    dirty.forEach(k => { baseParts[k] = now[k]; });
    baseState = Object.assign({}, baseState, part); seenCloud(state.savedAt);
    window.__campaignReset = false;
    saveWorks('save'); showSyncIndicator();
  } catch(e) { saveFailed('Cloud save failed', e, 'save'); }
  stBusy = false;
  takeRemote();
  if (stAgain) { stAgain = false; return writeState(); }
}
let lastFailToast = 0;
// The cloud refuses a list inside a list, and one of those would leave every phone frozen
function noNesting(x, inList) {
  if (Array.isArray(x)) { const l = x.map(v => noNesting(v, true)); return inList ? Object.assign({}, l) : l; }
  if (x && typeof x === 'object') Object.keys(x).forEach(k => { x[k] = noNesting(x[k]); });
  return x;
}
// What isn't getting through right now. It stays in the top bar until it works again
const failing = {}; let retryTimer = null;
function saveWorks(lane) { if (lane === 'save') unsent(false); if (failing[lane]) { delete failing[lane]; showSyncIndicator(); } }
// Without a connection a write neither fails nor finishes: it waits. After a few seconds the DM should know
function noticed(write, lane) {
  const t = setTimeout(() => { failing[lane] = 'waiting'; if (lane === 'save') unsent(true); showSyncIndicator(); }, SLOW_MS);
  return write.finally(() => clearTimeout(t));
}
const SLOW_MS = 6000;
// Work that never reached the cloud is still in this browser. The mark survives closing the laptop, and the next visit asks about it
function unsent(on) { try { if (on) localStorage.setItem('dm_grimoire_unsent', currentUid); else localStorage.removeItem('dm_grimoire_unsent'); } catch(e) {} }
// An evening without internet: the copy on this computer is all there is, so it's kept up to date.
// Beside it stands whose it is and which version of the cloud it grew from
let alone = false, startParts = {}, copyOk = true; // startParts: how the page looked when it opened, to tell real changes from none
function ownCopy() { try { return JSON.parse(localStorage.getItem('dm_grimoire_own')) || {}; } catch(e) { return {}; } }
function seenCloud(at) { try { localStorage.setItem('dm_grimoire_own', JSON.stringify({ uid: currentUid, at: copyOk && at || '' })); } catch(e) {} }
function takeUnsent(uid, cloud) {
  try {
    if (localStorage.getItem('dm_grimoire_unsent') === uid) {
      const text = localStorage.getItem('dm_grimoire_session'), mine = text && JSON.parse(text);
      if (mine && (mine.savedAt || '') > (cloud.updatedAt || '') && changedParts(campaignParts(cloud.state), campaignParts(mine)).length) localStorage.setItem('dm_grimoire_kept', JSON.stringify({ uid, state: mine }));
      unsent(false);
    }
    const kept = JSON.parse(localStorage.getItem('dm_grimoire_kept') || 'null');
    return kept && kept.uid === uid ? kept.state : null;
  } catch(e) { return null; }
}
function askUnsent(mine, at) {
  const when = new Date(mine.savedAt).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' });
  popup('kept-modal', 440, 2950, '<h3>Bring back what you did offline?</h3><p class="mt-2">Last time the connection dropped, and your changes up to ' + esc(when) + ' stayed on this computer.</p><p class="mt-2">What you see behind this is what the cloud has, maybe from your other device. Only one of the two can stay.</p><div class="modal-btns"><button class="btn btn-gold" id="kept-yes">Bring it back</button><button class="btn btn-ghost" id="kept-no">Keep what the cloud has</button></div>', () => {});
  const done = () => { localStorage.removeItem('dm_grimoire_kept'); shut('kept-modal'); };
  document.getElementById('kept-yes').onclick = () => { done(); putBack(mine, '', () => showToast('It\'s all back', 'success')); };
  document.getElementById('kept-no').onclick = () => { done(); copyOk = saveLocalCopy('dm_grimoire_session'); seenCloud(at); };
}
function saveFailed(what, e, lane) {
  console.error(what, e); failing[lane] = true; if (lane === 'save') unsent(true); showSyncIndicator();
  clearTimeout(retryTimer); retryTimer = setTimeout(flushWrites, 15000);
  if (Date.now() - lastFailToast < 15000) return;
  lastFailToast = Date.now();
  const tooBig = /exceeds the maximum|too big|longer than/i.test((e && e.message) || '');
  showToast(what + ': ' + (tooBig ? 'the campaign is over the 1 MB limit. Remove an uploaded map picture or some saved maps.' : ((e && e.message) || 'unknown').slice(0, 90)), 'warn');
}
async function flushWrites() { await Promise.all([writePlayerView(), writeState()]); }

function backupLocally() {
  if (currentUid && !cloudReady && !alone) { editedBeforeLoad = true; return; } // don't replace a good local copy with a half-loaded page
  copyOk = saveLocalCopy('dm_grimoire_session'); if (alone && changedParts(startParts, campaignParts(collectState())).length) unsent(true);
}
window.cloudSaveNow = () => { backupLocally(); return flushWrites(); };
window.cloudSave = () => {
  if (!currentUid) { backupLocally(); return; }
  if (!cloudReady) { editedBeforeLoad = true; if (alone) { clearTimeout(stTimer); stTimer = setTimeout(backupLocally, STATE_DELAY); } return; }
  if (!pvTimer) pvTimer = setTimeout(writePlayerView, PLAYER_DELAY); // throttle: rapid edits can't postpone it
  if (!stFirstDirty) stFirstDirty = Date.now();
  clearTimeout(stTimer);
  stTimer = setTimeout(() => { backupLocally(); writeState(); }, Math.max(0, Math.min(STATE_DELAY, stFirstDirty + STATE_MAX_WAIT - Date.now())));
};
// Closing the laptop mid-debounce must not lose the last edit
document.addEventListener('visibilitychange', () => { if (document.hidden && (cloudReady || alone)) { backupLocally(); flushWrites(); } });

// -- UI helpers --------------------------------------------------------
function showUserBadge(user) {
  const loginScreen = document.getElementById('login-screen');
  if (loginScreen) loginScreen.remove();
  const badge = document.getElementById('user-badge');
  if (!badge) return;
  badge.hidden = false;
  badge.innerHTML = 'Signed in as ' + esc(user.displayName || user.email || 'DM') + ' <button class="link" onclick="signOutUser()">Sign out</button>';
}

function showLoginScreen() {
  const existing = document.getElementById('login-screen');
  if (existing) existing.remove();
  const screen = document.createElement('div');
  screen.id = 'login-screen';
  screen.innerHTML = `
    <div>
      <h1>Grimoire</h1>
      <p>Sign in to open your campaign.</p>
      <button onclick="signInWithGoogle()">
        <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.2l6.7-6.7C35.7 2.5 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.4 13 17.8 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 6.9-10.1 7.1-17z"/>
          <path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.8-6z"/>
          <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.7 2.2-7.7 2.2-6.2 0-11.5-4.2-13.4-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/>
        </svg>
        Continue with Google
      </button>
      <p class="note">Your campaign is saved to your account, so any laptop you sign in on has it.</p>
    </div>`;
  document.body.appendChild(screen);
}

function showSyncIndicator() {
  const ind = document.getElementById('sync-indicator');
  if (!ind) return;
  const bad = failing.save === 'waiting' || failing.phones === 'waiting' ? 'No connection' : failing.save ? 'Not saving' : failing.phones ? 'Phones aren\'t updating' : '';
  ind.title = bad === 'No connection' ? 'Keep playing. Everything stays on this computer and goes out when the connection is back.' : '';
  ind.textContent = bad || 'Saved'; ind.classList.toggle('bad', !!bad);
  ind.style.opacity = '1'; if (bad) return;
  setTimeout(() => { if (!failing.save && !failing.phones) ind.style.opacity = '0'; }, 2500);
}
