// Keeps a copy of the app in the browser, for an evening without internet.
// The network always goes first, so a new version shows up right away. The copy is only used when there is no answer.
const KEEP = 'grimoire-1', WAIT = 6000;
const stored = new Set(); // tabs whose page came from the copy: their files do too, so two versions never mix
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('grimoire-') && k !== KEEP).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.headers.has('range') || !(u.origin === location.origin || u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/'))) return;
  e.respondWith(answer(e, r, u.origin + u.pathname));
});
async function answer(e, r, key) {
  const box = await caches.open(KEEP), old = await box.match(key), page = r.mode === 'navigate';
  if (old && !page && stored.has(e.clientId)) return old;
  const net = fetch(r).then(res => { if (res.ok) { const copy = res.clone(); e.waitUntil(box.put(key, copy).catch(() => {})); } return res.status >= 500 && old ? useOld() : res; });
  const useOld = () => { if (page && e.resultingClientId) stored.add(e.resultingClientId); return old; };
  if (!old) return net;
  const safe = net.catch(useOld);
  return page ? Promise.race([safe, new Promise(go => setTimeout(go, WAIT)).then(useOld)]) : safe;
}
