const CACHE='lexicon-shell-v86-dashboard-art';
const AUTH_SDK='./vendor/supabase.js?v=34';
const ASSETS=['./','./index.html','./images/resume-london.webp','./images/review-watch.webp','./images/stat-studied.webp','./images/stat-review.webp','./images/stat-modules.webp','./styles.css?v=81','./cadence.css?v=5','./fonts/fraunces-latin-ext.woff2','./fonts/fraunces-latin.woff2','./fonts/lora-cyrillic-ext.woff2','./fonts/lora-cyrillic.woff2','./fonts/lora-latin-ext.woff2','./fonts/lora-latin.woff2','./app.js?v=80','./pairs.js?v=62','./wiktionary.js?v=13','./favorites.js?v=37','./core.js?v=62','./core.js','./known.js','./study-navigation.js?v=40','./shared-decks.js?v=62','./storage.js','./sync-state.js','./session-draft.js','./cloud.js?v=62','./cloud-config.js','./speaking-config.js','./account-panel.js?v=52','./auth-screen.js?v=35','./auth-screen.css?v=76',AUTH_SDK,'./data/seed.js','./icon.svg?v=2','./manifest.webmanifest?v=2','./data/starter.json','./data/import.schema.json','./catalog.js?v=62','./credits.js?v=63','./data/english-b1b2-1000.json','./data/course-manifest.json','./data/english-b1b2-phrases-200.json','./data/phrase-sources.md','./data/sources.md'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lexicon-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||u.pathname.includes('/auth/')||u.pathname.includes('/api/'))return;
  if(u.href===new URL(AUTH_SDK,self.location.href).href){
    e.respondWith(caches.open(CACHE).then(cache=>cache.match(e.request)).then(cached=>cached||fetch(e.request)));
    return;
  }
  e.respondWith(fetch(e.request).then(r=>{if(r.ok&&r.type!=='opaque'){const clone=r.clone();caches.open(CACHE).then(c=>c.put(e.request,clone));}return r;}).catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
