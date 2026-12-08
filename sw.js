const CACHE = 'brodyaga-shell-v70';
const SHELL = [
  './js/remix-social-metrics.js?v=3', './js/remix-platform.js?v=1', './js/remix-social.js?v=5', './css/remix-social.css?v=4', './js/remixes.js?v=54', './js/remix-candidates.js?v=4',
  './audio.html', './remixes.html', './js/remix-catalog.js?v=2', './js/remix-studies.js?v=5', './css/remix-studies.css?v=5', './js/remix-sources.js?v=1', './js/remix-events.js?v=15', './css/remix-events.css?v=7', './js/remix-metrics.js?v=6', './js/remix-analysis.js?v=8', './js/remix-ux.js?v=1', './js/remix-sample.js?v=1', './js/remix-classify.js?v=9', './js/remix-journal.js?v=2', './css/remix-journal.css?v=2', './js/remix-analysis-layout.js?v=2', './css/remix-analysis-layout.css?v=1', './Data/remixes/journal.json', './Data/remixes/classification-samples.json', './Data/social/classifications/tiktok.json', './css/remixes.css?v=14', './manifest.webmanifest', './site-settings.js',
  './css/site-fonts.css?v=2', './css/site-themes.css', './css/site-common.css?v=12', './css/brodyaga-shell.css?v=3',
  './css/audio-player.css?v=14', './css/site-video-player.css?v=1',
  './js/site-video-player.js?v=1', './js/audio-player.js?v=18', './js/site-live-player.js?v=1', './js/app-install.js?v=1', './js/analytics.js?v=5',
  './icon-brodyaga-192.png', './icon-brodyaga-512.png', './icon-brodyaga-180.png', './icon-brodyaga-maskable.png',
  './fonts/cormorant-normal-cyrillic.woff2', './fonts/cormorant-normal-latin.woff2',
  './fonts/manrope-normal-cyrillic.woff2', './fonts/manrope-normal-latin.woff2'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('brodyaga-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(event.request, response.clone());
      }
      return response;
    } catch (error) {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      if (event.request.mode === 'navigate') return caches.match('./audio.html');
      return Response.error();
    }
  })());
});
