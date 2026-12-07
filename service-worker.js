const CACHE_NAME = 'h5travel-cache-v1.0.2';

const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.json?v=1.0.2',
    './icon-192x192.png',
    './icon-512x512.png'
];

const EXTERNAL_ASSETS = [
    'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js?v=1.0.2'
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        // Jednotlivé ukládání zajistí, že chybějící ikona nezablokuje instalaci celého SW
        await Promise.allSettled(
            [...CORE_ASSETS, ...EXTERNAL_ASSETS].map((url) => cache.add(url))
        );
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys
                .filter((key) => key.startsWith('h5travel-cache-') && key !== CACHE_NAME)
                .map((key) => caches.delete(key))
        );
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const reqUrl = new URL(event.request.url);
    const isSameOrigin = reqUrl.origin === self.location.origin;
    const isJszip = reqUrl.href.includes('jszip.min.js');

    // Externí weby (např. vzdálený Katalog aplikací) neukládat do shell cache
    if (!isSameOrigin && !isJszip) return;

    if (isJszip) {
        // Cache First pro knihovnu JSZip
        event.respondWith((async () => {
            const cached = await caches.match(event.request, { ignoreSearch: true });
            if (cached) return cached;
            const response = await fetch(event.request);
            if (response && response.ok) {
                const cache = await caches.open(CACHE_NAME);
                cache.put(event.request, response.clone());
            }
            return response;
        })());
        return;
    }

    // Network First pro jádro H5Travel s offline zálohou (ignoruje ?v=... a ?reset=...)
    event.respondWith((async () => {
        try {
            const networkResponse = await fetch(event.request);
            if (networkResponse && networkResponse.ok) {
                const cache = await caches.open(CACHE_NAME);
                cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
        } catch (err) {
            const cached = await caches.match(event.request, { ignoreSearch: true });
            if (cached) return cached;
            if (event.request.mode === 'navigate') {
                return caches.match('./index.html', { ignoreSearch: true });
            }
            throw err;
        }
    })());
});