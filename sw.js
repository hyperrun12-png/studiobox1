const CACHE_PREFIX = 'StudioBox-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}v20`;
const PRECACHE_URLS = [
  './',
  './index.html',
  './contact.html',
  './disclaimer.html',
  './manifest.json',
  './sw.js',
  './pwa-icon-192.png',
  './pwa-icon-512.png',
  './tool-pages.css',
  './tool-seo-content.js',
  './guides.html',
  './tools/index.html',
  './tools/invoice-generator.html',
  './tools/ssc-photo-signature-resizer.html',
  './tools/json-to-csv.html',
  './tools/markdown-html-converter.html',
  './tools/csv-excel-html-table.html',
  './tools/html-beautifier-minifier.html',
  './tools/html-to-pdf-image.html',
  './tools/screen-webcam-recorder.html',
  './tools/youtube-description-chapters.html',
  './tools/reels-shorts-safe-zone.html',
  './tools/youtube-money-engagement-calculator.html',
  './web-tools.js',
  './ai-exam-tools.js',
  './creator-studio.js',
  './studio-membership.js',
  './widgets/age-calculator.html',
  './widgets/qr-code-generator.html',
  './auth-pages.css',
  './site-config.js',
  './firebase-auth.js',
  './auth.js',
  './ads.js',
  './seo.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(PRECACHE_URLS.map(async url => {
      try {
        await cache.add(url);
      } catch (error) {
        console.warn(`StudioBox could not precache ${url}.`, error);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'GET_OFFLINE_TOOL_COUNT' || !event.ports?.[0]) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      const keys = await cache.keys();
      const count = keys.filter(request => {
        const url = new URL(request.url);
        return url.origin === self.location.origin
          && url.pathname.includes('/tools/')
          && /\.html$/i.test(url.pathname);
      }).length;
      event.ports[0].postMessage({ type: 'OFFLINE_TOOL_COUNT', count });
    } catch (error) {
      console.error('StudioBox could not read the offline tool cache.', error);
      event.ports[0].postMessage({ type: 'OFFLINE_TOOL_COUNT', error: 'Could not read the offline cache.' });
    }
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  const sameOrigin = requestUrl.origin === self.location.origin;
  const cacheableExternalAsset = !sameOrigin
    && ['script', 'style', 'font', 'worker'].includes(request.destination)
    && !/(adsbygoogle|supabase|google-analytics|doubleclick)/i.test(requestUrl.hostname);
  if (!sameOrigin && !cacheableExternalAsset) return;
  const cacheableSameOriginAsset = sameOrigin
    && ['script', 'style', 'image', 'font', 'manifest', 'worker'].includes(request.destination);
  if (sameOrigin && request.mode !== 'navigate' && !cacheableSameOriginAsset) return;

  if (request.mode === 'navigate' && sameOrigin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cacheUrl = new URL(request.url);
      cacheUrl.search = '';
      cacheUrl.hash = '';
      const cacheKey = new Request(cacheUrl.href);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(cacheKey, response.clone());
        return response;
      } catch (error) {
        return await cache.match(cacheKey)
          || await cache.match(new URL('./index.html', self.registration.scope).href)
          || new Response('StudioBox is offline and this page is not cached yet.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') await cache.put(request, response.clone());
      return response;
    } catch (error) {
      return cached || Response.error();
    }
  })());
});
