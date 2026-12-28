// ZY Clothes — Service Worker
// Strategi "jaringan dulu": selalu ambil versi terbaru; cache hanya dipakai saat offline.
const CACHE_NAME = 'zy-clothes-v2'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  // 'no-store' = pemeriksaan versi baru (src/app/selfUpdate.ts): jangan menimpa salinan offline dengan halaman yang berkasnya belum diunduh
  if (req.method !== 'GET' || req.cache === 'no-store') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic' && !url.pathname.endsWith('mockups-db.json')) {
          const copy = res.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy))
        }
        return res
      })
      // Tanpa salinan: hanya halaman yang diganti halaman depan. Berkas lain dibiarkan gagal, supaya tidak terisi HTML dan bisa dicoba lagi
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match(new URL('./', self.registration.scope).href) : Response.error()))),
  )
})
