const SHELL = 'shell-v1'
const PICS = 'pics-v1'
const TILES = 'tiles-v1'
const trim = async (name, max) => {
  const c = await caches.open(name)
  const k = await c.keys()
  await Promise.all(k.slice(0, Math.max(0, k.length - max)).map((r) => c.delete(r)))
}
const keep = async (name, req, max) => {
  const c = await caches.open(name)
  const hit = await c.match(req)
  if (hit) return hit
  const r = await fetch(req)
  if (r.ok || r.type === 'opaque') { await c.put(req, r.clone()); if (max && Math.random() < 0.05) void trim(name, max) }
  return r
}
const fresh = async (req) => {
  const c = await caches.open(SHELL)
  try {
    const r = await fetch(req, { signal: AbortSignal.timeout(6000) })
    if (r.ok) await c.put(req.mode === 'navigate' ? './' : req, r.clone())
    return r
  } catch (e) {
    const hit = await c.match(req.mode === 'navigate' ? './' : req)
    if (hit) return hit
    throw e
  }
}
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET') return
  if (u.origin === location.origin) {
    if (u.pathname.includes('/why/')) return
    return e.respondWith(/\/assets\//.test(u.pathname) ? keep(SHELL, e.request, 80) : fresh(e.request))
  }
  if (/wikimedia\.org$/.test(u.hostname)) return e.respondWith(keep(PICS, new Request(e.request.url, { mode: 'cors', credentials: 'omit' }), 400).catch(() => fetch(e.request)))
  if (u.hostname === 'tiles.openfreemap.org') e.respondWith(keep(TILES, e.request, 1500))
})
