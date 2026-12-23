const CACHE='lexicon-shell-v120-activity';
const AUTH_SDK='./vendor/supabase.js?v=34';
const ASSETS = [
  './','./images/resume-london.webp?v=2','./images/review-watch.webp?v=2',
  './images/stat-studied.webp?v=2','./images/stat-review.webp?v=2','./images/stat-modules.webp?v=2',
  './styles.css?v=84','./cadence.css?v=19','./fonts/fraunces-latin-ext.woff2',
  './fonts/fraunces-latin.woff2','./fonts/lora-cyrillic-ext.woff2','./fonts/lora-cyrillic.woff2',
  './fonts/lora-latin-ext.woff2','./fonts/lora-latin.woff2','./app.js?v=111',
  './overview.js?v=2','./study-controller.js?v=2','./dictionary-controller.js?v=2',
  './materials.js?v=3','./speech.js?v=2','./events.js?v=1',
  './navigation.js?v=3','./progress-sync.js?v=4','./auth-session.js?v=1',
  './learning-plan.js?v=2','./study-session.js?v=1','./study-result.js?v=1',
  './statistics.js?v=2','./activity.js?v=1','./activity.css?v=1','./settings.js?v=2','./vocabulary.js?v=2',
  './ui.js?v=1','./phrase-answer-variants.js?v=2','./spoken-phrases.js?v=4',
  './pairs.js?v=64','./pairs.css?v=2','./optional-decks.js?v=1',
  './wiktionary.js?v=14','./favorites.js?v=38','./core.js?v=63',
  './known.js?v=1','./study-navigation.js?v=40','./shared-decks.js?v=64',
  './storage.js?v=3','./sync-state.js?v=3','./session-draft.js?v=3',
  './cloud.js?v=65','./cloud-config.js','./speaking-config.js',
  './account-panel.js?v=53','./auth-screen.js?v=36','./auth-screen.css?v=76',
  AUTH_SDK,'./data/seed.js','./icon.svg?v=2',
  './manifest.webmanifest?v=2','./catalog.js?v=64','./credits.js?v=64',
  './data/english-b1b2-1000.json','./data/import.schema.json','./data/sources.md'
];
// The root and index.html serve the same document. Keep one navigation fallback.
self.addEventListener('install',event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  const previous = (await caches.keys()).filter(key => key.startsWith('lexicon-shell-') && key !== CACHE);
  const reuse = previous.length ? await caches.open(previous.at(-1)) : null;
  await Promise.all(ASSETS.map(async path => {
    const url = new URL(path,self.location.href).href;
    const cached = reuse && immutable.has(url) && await reuse.match(url);
    if (cached) await cache.put(url,cached);
    else await cache.add(new Request(url,{cache:path === './' ? 'reload' : 'no-cache'}));
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lexicon-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Only exact, versioned URLs from this release are immutable. Navigation
// stays network-first so an installed app can discover the next release.
const root = new URL('./',self.location.href);
const assets = new Set(ASSETS.map(path => new URL(path,root).href));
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
  // Selected courses persist in IndexedDB. Do not retain duplicate downloads,
  // query strings or unrelated same-origin responses in the application cache.
  const navigation = request.mode === 'navigate' &&
    (url.pathname === root.pathname || url.pathname === root.pathname+'index.html');
  if (!navigation && !assets.has(url.href)) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && !response.redirected && !navigation) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request,copy)));
    }
    return response;
  }).catch(async () => {
    const cache = await caches.open(CACHE);
    return await cache.match(navigation ? './' : request) || Response.error();
  }));
});
