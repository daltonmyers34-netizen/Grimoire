// Where the TV gets its news. The DM's own window is fastest (same laptop, no
// internet). Without it, the shared player snapshot in Firestore is used.
const tellOf = (d, t) => { if (!t) return null; if (t.who) { const p = (d.people || []).find(x => x.id === t.who); return p ? { id: t.id, who: true, name: p.name, as: p.as || '', text: p.look || '', avatar: p.avatar || null, pic: p.avatar ? '' : p.pic } : null; } if (!t.hand) return t; const h = (d.handouts || []).find(x => x.id === t.hand); return h ? { id: t.id, paper: true, title: h.title, text: h.text, pic: h.pic } : null; };
export function snapFromView(d) {
  const st = d.stage || {}, party = d.party || [], cur = (d.combatants || [])[d.currentTurn];
  const creatures = (d.combatants || []).map(c => {
    const pc = c.type === 'ally' ? party.find(p => p.name === c.name) : null, w = pc && (pc.weapon || ((pc.inventory || []).find(i => i.equipped && (i.type === 'weapon' || i.damage || i.dice)) || {}).name || ((pc.actions || [])[0] || {}).name);
    return { id: c.id, name: String(c.name), type: c.type, hero: !!pc, hp: +c.hp || 0, maxHp: +c.maxHp || 1, tempHp: c.tempHp || 0, conditions: (c.conditions || []).map(String), concentrating: !!c.concentrating, isDead: pc ? !!pc.dead : !!c.isDead, slain: pc && pc.dead ? pc.dead.by || '' : '', deathSuccess: c.deathSuccess || 0, deathFail: c.deathFail || 0, creatureType: c.creatureType || '', look: c.look || '', flung: c.flung || 0, blinked: c.blinked || 0, seen: c.seen || {}, cls: pc ? pc.cls || pc.class || '' : '', race: pc ? pc.race || '' : '', weapon: w || '', portrait: pc ? pc.portrait || '' : '', avatar: (pc ? pc.avatar : c.avatar) || null };
  });
  const call = d.pendingCall && d.pendingCall.tv ? d.pendingCall : null, ask = d.pendingInit && !d.combatActive ? d.pendingInit : call, rolls = ask ? (ask.heroes || []).map(h => { const pc = party.find(p => p.id === h.pcId), c = pc && creatures.find(x => x.name === pc.name); return pc && { id: c ? c.id : '', name: pc.name, portrait: pc.portrait || '', total: h.pcId in (ask.got || {}) ? ask.got[h.pcId] : null, made: ask.out ? ask.out[h.pcId] : null, of: ask.name || '' }; }).filter(Boolean) : null;
  return { rolls, scene: st.scene || null, place: st.place || '', day: st.day || null, camera: st.camera || 'auto', enter: st.enter || null, tell: tellOf(d, st.tell), trip: st.trip || null, world: d.worldMap || null, map: d.mapState || null, creatures, active: !!d.combatActive, round: d.currentRound || 1, turnId: cur ? cur.id : null, feed: d.actionFeed || null };
}
export function listen({ uid, onView, onState }) {
  let local = 0, chan = null, cloud = false;
  if (typeof BroadcastChannel !== 'undefined') {
    chan = new BroadcastChannel('grimoire-table');
    chan.onmessage = e => { const m = e.data || {}; if (m.type === 'view') { local = Date.now(); onState('live'); onView(snapFromView(JSON.parse(m.view))); } if (m.type === 'dm-here') chan.postMessage({ type: 'hello' }); };
    chan.postMessage({ type: 'hello' }); setInterval(() => chan.postMessage({ type: local ? 'here' : 'hello' }), 2000); addEventListener('pagehide', () => chan.postMessage({ type: 'bye' }));
  }
  const goCloud = async () => {
    if (local || cloud) return; if (!uid) { onState('waiting'); return; } cloud = true;
    try {
      const V = 'https://www.gstatic.com/firebasejs/10.12.2/', [{ initializeApp }, fs, { firebaseConfig }] = await Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-firestore.js'), import('./config.js')]);
      const db = fs.getFirestore(initializeApp(firebaseConfig, 'tv'));
      fs.onSnapshot(fs.doc(db, 'playerView', uid), s => { if (Date.now() - local < 10000) return; if (!s.exists()) { onState('waiting'); return; } onState(s.metadata.fromCache ? 'offline' : 'cloud'); onView(snapFromView(s.data())); }, () => onState('offline'));
    } catch (e) { cloud = false; onState('offline'); setTimeout(goCloud, 5000); }
  };
  setTimeout(goCloud, 2500);
  return { cut: k => chan && local && chan.postMessage({ type: 'cut', rope: k }), isLocal: () => !!local };
}
