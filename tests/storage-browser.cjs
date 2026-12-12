// Run from the repository root with Playwright and a local Chromium browser.
// All routes are fulfilled from this checkout. Only a new browser context is used.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const context = await browser.newContext();
    const origin = 'http://localhost/';
    await context.route('**/*',async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:'<!doctype html>'});
      if (!/^\/[a-z-]+\.js$/.test(url.pathname)) return route.abort();
      await route.fulfill({contentType:'text/javascript',body:await fs.readFile('.'+url.pathname)});
    });
    const first = await context.newPage();
    await first.goto(origin);
    await first.evaluate(async decks => {
      window.storage = await import('./storage.js');
      window.sync = await import('./sync-state.js');
      window.request = r => new Promise((resolve,reject) => {
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const open = indexedDB.open('lexicon',1);
      open.onupgradeneeded = () => open.result.createObjectStore('app');
      const legacy = await request(open);
      const deckId = decks[0].deck.id;
      const wordId = decks[0].words[0].id;
      window.original = sync.stampState({
        version:1,decks,activeDeckId:deckId,settings:{theme:'dark',timeZone:'Europe/Moscow'},
        events:[{id:'one',type:'module_viewed',module:1,deckId,at:'2026-01-01T10:00:00Z',date:'2026-01-01'}],
        session:{id:'s',phase:'recall',kind:'initial',deckId,index:0,input:'draft',wordIds:[wordId],
          tasks:[{type:'recall',wordId,attemptId:'one'}],answers:[]}
      },null,'device');
      const app = legacy.transaction('app','readwrite').objectStore('app');
      app.put(original,'state');
      app.put({...original,session:null},'state:user');
      window.blocked = false;
      await storage.openStorage(() => { window.blocked = true; legacy.close(); });
      window.writes = [];
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(value,key) {
        writes.push(this.name);
        if (window.fail && this.name === 'events') throw new Error('injected write failure');
        return put.call(this,value,key);
      };
    },await Promise.all(['1000','phrases-200','spoken-phrases-500'].map(async name =>
      JSON.parse(await fs.readFile('data/english-b1b2-'+name+'.json','utf8')))));
    assert.ok(await first.evaluate(() => blocked));
    const migrated = await first.evaluate(async () => {
      window.fail = true;
      let failed = false;
      try { await storage.readState(); } catch { failed = true; }
      const db = await request(indexedDB.open('lexicon'));
      const old = await request(db.transaction('app').objectStore('app').get('state'));
      const count = await request(db.transaction('decks').objectStore('decks').count());
      window.fail = false;
      const state = await storage.readState();
      const other = await storage.readState('user');
      const header = await request(db.transaction('app').objectStore('app').get('state'));
      db.close();
      return failed && count === 0 && sync.sameState(old,original) && sync.sameState(state,original)
        && !other.session && !header.decks && !header.events && header.packages.length === 3;
    });
    assert.ok(migrated,'migration rolls back all stores on error and can be retried');
    const operations = await first.evaluate(async () => {
      let state = await storage.readState();
      const save = async edit => {
        writes.length = 0;
        const before = sync.snapshotState(state);
        edit(state);
        sync.stampState(state,before,'first');
        state = await storage.writeState(state);
        return writes.slice();
      };
      return [
        await save(() => {}),
        await save(s => s.session.input = 'corrected'),
        await save(s => s.events.push({...s.events[0],id:'two',at:'2026-02-01T10:00:00Z'})),
        await save(s => {
          s.decks[0] = structuredClone(s.decks[0]);
          s.decks[0].deck.title = 'Local edit';
        })
      ];
    });
    assert.deepEqual(operations,[[],['app'],['events','app'],['decks','app']]);

    const second = await context.newPage();
    await second.goto(origin);
    await second.evaluate(async () => {
      window.storage = await import('./storage.js');
      window.sync = await import('./sync-state.js');
      await storage.openStorage();
      window.stale = await storage.readState();
    });
    await first.evaluate(async () => {
      const state = await storage.readState();
      const before = sync.snapshotState(state);
      state.events = [];
      state.session = null;
      state.decks = state.decks.slice(0,2);
      sync.stampState(state,before,'first');
      await storage.writeState(state);
    });
    await second.evaluate(async () => {
      const before = sync.snapshotState(stale);
      stale.settings.theme = 'light';
      sync.stampState(stale,before,'second');
      await storage.writeState(stale);
    });
    const result = await first.evaluate(async () => {
      const state = await storage.readState();
      const user = await storage.readState('user');
      return [state.decks.length,state.events.length,state.session,state.settings.theme,state.decks[0].deck.title,
        user.decks.length,user.events.length,user.settings.theme];
    });
    assert.deepEqual(result,[2,0,null,'light','Local edit',3,1,'dark']);
    console.log('Passed migration, rollback, scoped writes, stale tab, reset and deletion checks.');
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
