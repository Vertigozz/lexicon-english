const CACHE='lexicon-shell-v106-construction-variants';
const AUTH_SDK='./vendor/supabase.js?v=34';
const ASSETS=['./','./index.html','./images/resume-london.webp?v=2','./images/review-watch.webp?v=2','./images/stat-studied.webp?v=2','./images/stat-review.webp?v=2','./images/stat-modules.webp?v=2','./styles.css?v=83','./cadence.css?v=17','./fonts/fraunces-latin-ext.woff2','./fonts/fraunces-latin.woff2','./fonts/lora-cyrillic-ext.woff2','./fonts/lora-cyrillic.woff2','./fonts/lora-latin-ext.woff2','./fonts/lora-latin.woff2','./app.js?v=97','./phrase-answer-variants.js?v=2','./spoken-phrases.js?v=3','./pairs.js?v=63','./wiktionary.js?v=14','./favorites.js?v=38','./core.js?v=63','./known.js?v=1','./study-navigation.js?v=40','./shared-decks.js?v=63','./storage.js?v=1','./sync-state.js?v=1','./session-draft.js?v=1','./cloud.js?v=63','./cloud-config.js','./speaking-config.js','./account-panel.js?v=53','./auth-screen.js?v=36','./auth-screen.css?v=76',AUTH_SDK,'./data/seed.js','./icon.svg?v=2','./manifest.webmanifest?v=2','./data/starter.json','./data/import.schema.json','./catalog.js?v=64','./credits.js?v=64','./data/english-b1b2-1000.json','./data/course-manifest.json','./data/english-b1b2-phrases-200.json','./data/english-b1b2-spoken-phrases-500.json','./data/phrase-sources.md','./data/sources.md'];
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
