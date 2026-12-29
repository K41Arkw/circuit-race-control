const CACHE_NAME = 'circuit-pa-audio-v4';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        await cache.addAll(['./pa.html', './pa-app.js?v=1.3', './pa-manifest.json', './pa-audio/manifest.json']);
      } catch (e) {}
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // GAS通信はキャッシュしない
  if (url.hostname.includes('script.google.com') || url.hostname.includes('googleusercontent.com')) return;
  // MP3音声ファイルはキャッシュ優先（オフライン完全再生）
  if (url.pathname.includes('/pa-audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match(event.request).then(hit => hit || fetch(event.request).then(res => {
          if (res && res.ok) cache.put(event.request, res.clone());
          return res;
        }))
      )
    );
  }
});
