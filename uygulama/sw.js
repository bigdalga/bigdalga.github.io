// The offline shell, and the notifications. Only files of the app itself are kept here: answers of the
// server never pass through this cache.
const VERSION = 'd96a5e51db77', SHELL = 'duvia-shell-' + VERSION, ART = 'duvia-art-0a3be78999'
const FILES = [...["parts/chunk-KX6SV7H4.js","parts/chunk-TTCIK3P2.js","parts/media-B62ALO4G.js","parts/stickerart-VPFBKWSG.js"], './', 'app.css?v=' + VERSION, 'app.js?v=' + VERSION, 'manifest.webmanifest']
self.addEventListener('install', (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())) })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => /^duvia-(shell|art)/.test(k) && k !== SHELL && k !== ART).map((k) => caches.delete(k)))).then(() => self.clients.claim())) })
const scope = new URL(self.registration.scope)
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  const path = url.pathname.slice(scope.pathname.length)
  if (path.startsWith('music/')) return // asked for in pieces, and never kept
  // Before the page itself: the 3D games and the map are pages too, in a frame, and must also open without a connection.
  if (/^(character|games|pages|stickers|icons|play|sounds|map)\//.test(path)) return e.respondWith(caches.open(ART).then(async (c) => {
    const kept = await c.match(e.request)
    const fresh = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r })
    if (kept) { fresh.catch(() => undefined); return kept }
    return fresh
  }))
  // The page itself: the newest when there is a connection, so that a new version reaches everybody at once.
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(() => caches.match('./', { cacheName: SHELL })))
  e.respondWith(caches.match(e.request, { cacheName: SHELL }).then((r) => r || fetch(e.request)))
})
// ---------- Notifications ----------
// Nothing says who it is from or what it is: that stays inside the app.
// News of one page does not push those of another away; feelings share one place.
const PLACE = { message: 'chat', game: 'game', game_over: 'game', moment: 'moment', jar: 'jar', daily: 'daily', capsule: 'capsule', capsule_open: 'capsule_open', event: 'event', song: 'song', memory: 'memory', journal: 'journal', special: 'special', bond: 'bond', bond_yes: 'bond' }
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json() } catch { /* an empty one still has to be shown */ }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((pages) => {
    pages.forEach((p) => p.postMessage({ came: true }))
    // Apple takes the permission away from an app that is told something and shows nothing, even while it is open.
    const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent)
    if (!apple && pages.some((p) => p.visibilityState === 'visible')) return
    const beats = String(m.beats ?? '').split(',').map(Number).filter((n) => n > 0).slice(0, 49).map((n) => Math.max(40, Math.min(2500, n))), rhythm = []
    for (const gap of beats) { const long = Math.min(80, Math.floor(gap * 0.55)); rhythm.push(long, gap - long) }
    rhythm.push(80)
    // A browser takes 99 steps at most: fifty beats.
    const silent = m.quiet === '1'
    return self.registration.showNotification('Duvia', { body: 'Yeni mesaj', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: m.invite === '1' ? 'game' : PLACE[m.kind] ?? 'partner', renotify: !silent, silent, ...(silent ? {} : { vibrate: rhythm }), data: { open: m.invite === '1' ? 'game' : String(m.kind ?? ''), game: String(m.game ?? '') } })
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const { open = '', game = '' } = e.notification.data ?? {}
  const wish = caches.open('duvia-wish').then((c) => c.put('wish', new Response(JSON.stringify({ open, game, at: Date.now() })))).catch(() => undefined)
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (pages) => {
    await wish
    const page = pages.find((p) => new URL(p.url).pathname.startsWith(scope.pathname))
    if (page) { page.postMessage({ open, game }); return page.focus().catch(() => undefined) }
    return self.clients.openWindow(`./?open=${encodeURIComponent(open)}&game=${encodeURIComponent(game)}`)
  }))
})
