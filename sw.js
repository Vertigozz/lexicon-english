const CACHE='lexicon-shell-v111-modules';
const AUTH_SDK='./vendor/supabase.js?v=34';
const ASSETS=['./','./index.html','./images/resume-london.webp?v=2','./images/review-watch.webp?v=2','./images/stat-studied.webp?v=2','./images/stat-review.webp?v=2','./images/stat-modules.webp?v=2','./styles.css?v=83','./cadence.css?v=18','./fonts/fraunces-latin-ext.woff2','./fonts/fraunces-latin.woff2','./fonts/lora-cyrillic-ext.woff2','./fonts/lora-cyrillic.woff2','./fonts/lora-latin-ext.woff2','./fonts/lora-latin.woff2','./app.js?v=102','./overview.js?v=1','./study-controller.js?v=1','./dictionary-controller.js?v=1','./materials.js?v=1','./speech.js?v=1','./events.js?v=1','./navigation.js?v=1','./progress-sync.js?v=1','./auth-session.js?v=1','./learning-plan.js?v=1','./study-session.js?v=1','./study-result.js?v=1','./statistics.js?v=1','./settings.js?v=1','./vocabulary.js?v=1','./ui.js?v=1','./phrase-answer-variants.js?v=2','./spoken-phrases.js?v=4','./pairs.js?v=63','./wiktionary.js?v=14','./favorites.js?v=38','./core.js?v=63','./known.js?v=1','./study-navigation.js?v=40','./shared-decks.js?v=63','./storage.js?v=2','./sync-state.js?v=2','./session-draft.js?v=2','./cloud.js?v=64','./cloud-config.js','./speaking-config.js','./account-panel.js?v=53','./auth-screen.js?v=36','./auth-screen.css?v=76',AUTH_SDK,'./data/seed.js','./icon.svg?v=2','./manifest.webmanifest?v=2','./data/starter.json','./data/import.schema.json','./catalog.js?v=64','./credits.js?v=64','./data/english-b1b2-1000.json','./data/course-manifest.json','./data/english-b1b2-phrases-200.json','./data/english-b1b2-spoken-phrases-500.json','./data/phrase-sources.md','./data/sources.md'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lexicon-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Only exact, versioned URLs from this release are immutable. Navigation
// stays network-first so an installed app can discover the next release.
const immutable = new Set(ASSETS.filter(path => path.includes('?v='))
  .map(path => new URL(path,self.location.href).href));

self.addEventListener('fetch',event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      url.pathname.includes('/auth/') || url.pathname.includes('/api/')) return;
  if (immutable.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(async cache => {
      const cached = await cache.match(request);
      return cached || fetch(request);
    }));
    return;
  }
  event.respondWith(fetch(request).then(response => {
    if (response.ok && response.type !== 'opaque') {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request,copy)));
    }
    return response;
  }).catch(async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    return request.mode === 'navigate' ? caches.match('./index.html') : Response.error();
  }));
});
