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
    const r = await fetch(req.url, { signal: AbortSignal.timeout(6000) })
    if (r.ok) await c.put(req.mode === 'navigate' ? './' : req, r.clone())
    return r
  } catch (e) {
    const hit = await c.match(req.mode === 'navigate' ? './' : req)
    if (hit) return hit
    throw e
  }
}
const warm = async () => {
  const c = await caches.open(SHELL)
  const list = await fetch('./files.json', { cache: 'no-cache' }).then((r) => r.json())
  const have = new Set((await c.keys()).map((r) => r.url))
  const want = new Set(list.map((f) => new URL(f, self.registration.scope).href))
  await Promise.all([...want].filter((u) => !have.has(u) || !u.includes('/assets/')).map(async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await c.put(u, r) }))
  await Promise.all([...have].filter((u) => u.includes('/assets/') && !want.has(u)).map((u) => c.delete(u)))
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(warm().catch(() => undefined)) })
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('message', (e) => e.data === 'warm' && e.waitUntil(warm().catch(() => undefined)))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET') return
  if (u.origin === location.origin) {
    if (/\/(why|j)\/|sw\.js$|files\.json$/.test(u.pathname)) return
    return e.respondWith(/\/assets\//.test(u.pathname) ? keep(SHELL, e.request) : fresh(e.request))
  }
  if (/wikimedia\.org$/.test(u.hostname)) return e.respondWith(keep(PICS, new Request(e.request.url, { mode: 'cors', credentials: 'omit' }), 400).catch(() => fetch(e.request)))
  if (u.hostname === 'tiles.openfreemap.org') e.respondWith(keep(TILES, e.request, 1500))
})
