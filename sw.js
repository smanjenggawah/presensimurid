const CACHE_SHELL = 'presensi-smanj-shell-v2';
const CACHE_AI = 'presensi-smanj-ai-v0222';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png'
];

const AI_MODEL_BASE = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@0.22.2/weights/';
const AI_ASSETS = [
  'https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js',
  AI_MODEL_BASE + 'tiny_face_detector_model-weights_manifest.json',
  AI_MODEL_BASE + 'tiny_face_detector_model-shard1',
  AI_MODEL_BASE + 'face_landmark_68_model-weights_manifest.json',
  AI_MODEL_BASE + 'face_landmark_68_model-shard1',
  AI_MODEL_BASE + 'face_recognition_model-weights_manifest.json',
  AI_MODEL_BASE + 'face_recognition_model-shard1',
  AI_MODEL_BASE + 'face_recognition_model-shard2'
];

// Simpan permanen aset utama & pre-cache model AI saat pertama kali dibuka
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const shellCache = await caches.open(CACHE_SHELL);
    await shellCache.addAll(SHELL_ASSETS);

    const aiCache = await caches.open(CACHE_AI);
    await Promise.allSettled(
      AI_ASSETS.map(url => aiCache.add(new Request(url, { mode: 'cors' })))
    );
    await self.skipWaiting();
  })());
});

// Hapus otomatis cache versi lama setiap kali sw.js diperbarui
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key !== CACHE_SHELL && key !== CACHE_AI)
        .map(key => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // 1. Cache-First permanen untuk icon.png, manifest.json, dan berkas model AI
  const isAiAsset = url.hostname === 'cdn.jsdelivr.net' &&
    (url.pathname.includes('face-api') || url.pathname.includes('/weights/'));
  const isStaticAsset = url.origin === self.location.origin &&
    (url.pathname.endsWith('/icon.png') || url.pathname.endsWith('/manifest.json'));

  if (isAiAsset || isStaticAsset) {
    event.respondWith((async () => {
      const targetCacheName = isAiAsset ? CACHE_AI : CACHE_SHELL;
      const cached = await caches.match(event.request);
      if (cached) return cached;

      const response = await fetch(event.request);
      if (response && response.ok) {
        const cache = await caches.open(targetCacheName);
        cache.put(event.request, response.clone());
      }
      return response;
    })());
    return;
  }

  // 2. Network-First untuk index.html agar perubahan link/gerbang tetap masuk
  if (url.origin === self.location.origin &&
      (event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/'))) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(event.request);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE_SHELL);
          cache.put(event.request, fresh.clone());
        }
        return fresh;
      } catch (e) {
        return (await caches.match(event.request)) || (await caches.match('./index.html'));
      }
    })());
  }
});
