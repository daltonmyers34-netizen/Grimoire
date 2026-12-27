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
    cloudReady = false;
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
  if (!confirm('Sign out?')) return;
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
  let snap;
  try {
    snap = await getDoc(stateRef(uid));
  } catch(e) {
    // Never fall through to "start saving": that is how a campaign gets wiped.
    console.error('Load error', e);
    showCloudBanner('Your campaign hasn\'t loaded from the cloud yet, so nothing is being saved to it. Retrying…');
    setTimeout(() => { if (currentUid === uid && !cloudReady) loadCloudState(uid, attempt + 1); }, Math.min(30000, 1500 * 2 ** attempt));
    return;
  }
  if (currentUid !== uid || cloudReady) return;
  if (snap.exists() && snap.data().state) {
    const state = snap.data().state;
    await keepBackups(uid, state);
    if (editedBeforeLoad) saveLocalCopy('dm_grimoire_before_cloud_load');
    applyState(JSON.parse(JSON.stringify(state)));
    rememberBase(state); // what the CLOUD has: anything only this page knows gets sent up
    showToast('\u2601 Campaign loaded from cloud', 'success');
  } else {
    baseState = null; baseParts = {};
    showToast('\u2601 New cloud save \u2014 data will sync automatically', 'info');
  }
  cloudReady = true;
  hideCloudBanner();
  watchOtherDevices(uid);
  listenForPlayerActions(uid);
  window.cloudSave();
}

// Live listener: merge in what another device saved, keep what this one changed
// (Compared by content, not by author: two devices' saves can arrive as one update.)
let remoteWaiting = null;
function watchOtherDevices(uid) {
  if (unsubSnapshot) unsubSnapshot();
  unsubSnapshot = onSnapshot(stateRef(uid), snap => {
    if (snap.metadata.hasPendingWrites) return;
    const data = snap.data();
    if (!data || !data.state) return;
    remoteWaiting = data.state;
    if (!stBusy) takeRemote();
  }, err => {
    console.warn('state listener:', err.message);
    setTimeout(() => { if (currentUid === uid) watchOtherDevices(uid); }, 5000);
  });
}
function takeRemote() {
  const remote = remoteWaiting; remoteWaiting = null;
  if (!remote || !cloudReady) return;
  if (!changedParts(baseParts, campaignParts(remote)).length) return;
  const merged = mergeCampaign(baseParts, collectState(), remote);
  applyState(JSON.parse(JSON.stringify(merged.state)));
  rememberBase(remote);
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
  try { localStorage.setItem(key, JSON.stringify(collectState())); }
  catch(e) { console.warn('local copy:', e.message); }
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
  const pub = projectForPlayers(state);
  return {
    party: (state.party || []).map(publicCharacter),
    combatants: pub.combatants,
    currentRound: state.currentRound || 0,
    currentTurn: pub.currentTurn,
    combatActive: state.combatActive || false,
    partyInventory: state.partyInventory || [],
    partyNotes: state.partyNotes || '',
    quests: (state.quests || []).filter(q => q.status !== 'abandoned')
      .map(q => ({ id: q.id, title: q.title, giver: q.giver || '', status: q.status, notes: q.notesHidden ? '' : (q.notes || '') })),
    pvMessages: state.pvMessages || {},
    pvPartyMessage: state.pvPartyMessage || '',
    mapState: pub.mapState,
    worldMap: (state.worldMap && state.worldMap.image) ? state.worldMap : null,
    actionFeed: publicFeed(window.lastActionResult),
    pendingReaction: window.pendingReaction || null,
    pendingSmite: window.pendingSmite || null,
    pendingSave: window.pendingSave || null,
    pendingSaves: (window.saveQueue || []).slice(),
    pendingCheck: window.pendingCheck || null,
    pendingDamage: window.pendingDamage || null,
    battlefieldLoot: (state.battlefieldLoot || []).map(e => ({ id: e.id, from: e.from, items: (e.items || []).slice(), gp: e.gp || 0, given: e.given || {}, gpGiven: !!e.gpGiven })),
    shops: (state.shops || []).filter(s => s.open).map(s => ({ id: s.id, name: s.name, npcName: s.npcName, buyback: s.buyback, items: s.items })),
    trades: (state.trades || []).filter(t => t.status === 'pending' || t.status === 'awaiting-player' || (Date.now() - (t.ts || 0) < 60000)),
    lastRejection: window.lastRejection || null,
    recentLog: publicLog(),
    stage: typeof stageForPlayers === 'function' ? stageForPlayers() : null
  };
}
// The result card says "vs AC 15" only once the party has earned that number
function publicFeed(r) {
  if (!r) return null;
  const target = combatants.find(c => c.name === r.target);
  if (target && target.type !== 'ally' && !target.acKnown && !target.allKnown) {
    const copy = Object.assign({}, r); delete copy.targetAC; return copy;
  }
  return r;
}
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
    const json = JSON.stringify(snap);
    if (json !== pvLast) {
      await setDoc(doc(db, 'playerView', currentUid), Object.assign(JSON.parse(json), { updatedAt: new Date().toISOString() }));
      pvLast = json;
    }
  } catch(e) { saveFailed('Player screens did not update', e); }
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
  if (!dirty.length) return;
  stBusy = true;
  try {
    // Only the parts that changed are sent: two devices stop trampling each
    // other, and an HP change no longer re-uploads the battle map.
    const part = {};
    dirty.forEach(k => { part[k] = JSON.parse(now[k]); });
    part.version = state.version; part.savedAt = state.savedAt;
    await setDoc(stateRef(currentUid), { state: part, writer: TAB_ID, updatedAt: state.savedAt },
      { mergeFields: Object.keys(part).map(k => 'state.' + k).concat(['writer', 'updatedAt']) });
    dirty.forEach(k => { baseParts[k] = now[k]; });
    baseState = Object.assign({}, baseState, part);
    window.__campaignReset = false;
    showSyncIndicator();
  } catch(e) { saveFailed('Cloud save failed', e); }
  stBusy = false;
  takeRemote();
  if (stAgain) { stAgain = false; return writeState(); }
}
let lastFailToast = 0;
function saveFailed(what, e) {
  console.error(what, e);
  if (Date.now() - lastFailToast < 15000) return;
  lastFailToast = Date.now();
  const tooBig = /exceeds the maximum|too big|longer than/i.test((e && e.message) || '');
  showToast('⚠ ' + what + ': ' + (tooBig ? 'the campaign is over the 1 MB limit. Remove an uploaded map picture or some saved maps.' : ((e && e.message) || 'unknown').slice(0, 90)), 'warn');
}
async function flushWrites() { await Promise.all([writePlayerView(), writeState()]); }

function backupLocally() {
  if (currentUid && !cloudReady) { editedBeforeLoad = true; return; } // don't replace a good local copy with a half-loaded page
  saveLocalCopy('dm_grimoire_session');
}
window.cloudSaveNow = () => { backupLocally(); return flushWrites(); };
window.cloudSave = () => {
  if (!currentUid) { backupLocally(); return; }
  if (!cloudReady) { editedBeforeLoad = true; return; }
  if (!pvTimer) pvTimer = setTimeout(writePlayerView, PLAYER_DELAY); // throttle: rapid edits can't postpone it
  if (!stFirstDirty) stFirstDirty = Date.now();
  clearTimeout(stTimer);
  stTimer = setTimeout(() => { backupLocally(); writeState(); }, Math.max(0, Math.min(STATE_DELAY, stFirstDirty + STATE_MAX_WAIT - Date.now())));
};
// Closing the laptop mid-debounce must not lose the last edit
document.addEventListener('visibilitychange', () => { if (document.hidden && cloudReady) { backupLocally(); flushWrites(); } });

// -- UI helpers --------------------------------------------------------
function showUserBadge(user) {
  const loginScreen = document.getElementById('login-screen');
  if (loginScreen) loginScreen.remove();
  const badge = document.getElementById('user-badge');
  if (badge) {
    badge.innerHTML = `
      <img src="${user.photoURL||''}" style="width:24px;height:24px;border-radius:50%;margin-right:6px;vertical-align:middle;" onerror="this.style.display='none'">
      <span style="font-size:12px;color:var(--parchment);vertical-align:middle;">${esc(user.displayName?.split(' ')[0]||'DM')}</span>
      <button onclick="signOutUser()" style="margin-left:8px;padding:2px 8px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.2);border-radius:3px;color:var(--text-dim);font-size:10px;cursor:pointer;">Sign out</button>
    `;
    badge.style.display = 'flex';
    badge.style.alignItems = 'center';
  }
}

function showLoginScreen() {
  // Remove existing if any
  const existing = document.getElementById('login-screen');
  if (existing) existing.remove();
  const screen = document.createElement('div');
  screen.id = 'login-screen';
  screen.style.cssText = `
    position:fixed;inset:0;z-index:99999;
    background:radial-gradient(ellipse at center, #2a1505 0%, #0d0602 100%);
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    font-family:'Cinzel',serif;
  `;
  screen.innerHTML = `
    <div style="text-align:center;max-width:380px;padding:40px 24px;">
      <div style="font-size:64px;margin-bottom:16px;">📖</div>
      <div style="font-size:28px;font-weight:700;color:var(--gold);letter-spacing:0.1em;margin-bottom:6px;">DM Grimoire</div>
      <div style="font-size:13px;color:var(--text-dim);margin-bottom:40px;font-family:'Crimson Text',serif;font-style:italic;">
        Your campaign, anywhere you are
      </div>
      <button onclick="signInWithGoogle()" style="
        display:flex;align-items:center;gap:12px;margin:0 auto;
        padding:14px 28px;border-radius:8px;cursor:pointer;font-size:15px;
        background:white;border:none;color:#1a1a1a;font-family:'Cinzel',serif;
        font-weight:600;letter-spacing:0.05em;box-shadow:0 4px 20px rgba(0,0,0,0.5);
        transition:transform 0.15s;
      " onmouseover="this.style.transform='scale(1.03)'" onmouseout="this.style.transform='scale(1)'">
        <svg width="20" height="20" viewBox="0 0 48 48">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.2l6.7-6.7C35.7 2.5 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.4 13 17.8 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 6.9-10.1 7.1-17z"/>
          <path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.8-6z"/>
          <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.5-5.8c-2 1.4-4.7 2.2-7.7 2.2-6.2 0-11.5-4.2-13.4-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z"/>
        </svg>
        Continue with Google
      </button>
      <div style="margin-top:28px;font-size:11px;color:var(--text-dim);line-height:1.6;font-family:'Crimson Text',serif;">
        Your campaign data syncs securely across all your devices.<br>No subscription required.
      </div>
    </div>
  `;
  document.body.appendChild(screen);
}

function showSyncIndicator() {
  const ind = document.getElementById('sync-indicator');
  if (!ind) return;
  ind.textContent = '\u2601 Saved';
  ind.style.opacity = '1';
  ind.style.color = '#8fd050';
  setTimeout(() => { ind.style.opacity = '0'; }, 2500);
}
