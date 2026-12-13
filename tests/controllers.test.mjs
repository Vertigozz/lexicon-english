import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createSession} from '../study-session.js';
import {actionRegistry} from '../events.js';
import {createProgressSync} from '../progress-sync.js';
import {createAuthSession} from '../auth-session.js';
import {createMaterials} from '../materials.js';
import {createNavigation} from '../navigation.js';

test('actions dispatch once and identify aliases, duplicates fail at registration', async () => {
  const calls = [];
  const handle = (element, name) => calls.push([element, name]);
  const actions = actionRegistry({check:handle},{resume:handle});
  const button = {};
  await actions('resume',button);
  await actions('unrelated',button);
  assert.deepEqual(calls,[[button,'resume']]);
  assert.throws(() => actionRegistry({check:handle},{check:handle}),/Duplicate action/);
  assert.throws(() => actionRegistry({check:null}),TypeError);
});

function browser(t) {
  const listeners = {};
  const stubs = {
    window:{addEventListener(key,fn) { listeners[key] = fn; }, scrollTo() {}},
    document:{
      addEventListener(key,fn) { listeners[key] = fn; },
      querySelector:selector => selector === '#modal-root' ? {} : null,
      querySelectorAll:() => []
    },
    location:new URL('https://example.org/lexicon-english/#dashboard'),
    history:{replaceState(a,b,url) { location.hash = new URL(url,'https://example.org').hash; }},
    fetch:async url => ({ok:true,json:async () => JSON.parse(readFileSync(new URL('../'+url,import.meta.url)))})
  };
  for (const [key,value] of Object.entries(stubs)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key]);
  }
  return listeners;
}

test('hash changes render once and back navigation refreshes favorites', t => {
  const listeners = browser(t);
  const routes = [];
  let favorites = 0;
  const nav = createNavigation({render:() => routes.push(nav.route),onFavorites:() => favorites++});
  nav.navigate('settings');
  listeners.hashchange();
  location.hash = '#favorites';
  listeners.hashchange();
  nav.replace('dashboard');
  assert.equal(location.hash,'#dashboard');
  assert.deepEqual(routes,['settings','favorites']);
  assert.equal(favorites,1);
});

test('deck switching respects a live lesson and clears filters only on a successful switch', async () => {
  const state = {activeDeckId:'first',session:{phase:'recall'}};
  const calls = [];
  const materials = createMaterials({
    store:{state,save:() => calls.push('save')},nav:{},plan:{},
    dictionary:{resetFilters:() => calls.push('reset')},
    render:() => calls.push('render'),toast:() => calls.push('toast')
  });
  await materials.selectDeck('second');
  assert.equal(state.activeDeckId,'first');
  assert.equal(state.session.phase,'recall');
  assert.deepEqual(calls,['render','toast']);
  state.session.phase = 'result';
  await materials.selectDeck('second');
  assert.equal(state.activeDeckId,'second');
  assert.equal(state.session,null);
  assert.deepEqual(calls.slice(2),['reset','save','render']);
});

test('delayed account reads and writes cannot replace a different profile or its lesson', async t => {
  browser(t);
  const snapshots = new Map();
  const accounts = [];
  const waiting = Promise.withResolvers();
  const delayedRead = Promise.withResolvers();
  let callbacks, delayedWrite;
  const noop = () => {};
  const store = createProgressSync({
    nav:{route:'dashboard'},authSession:createAuthSession({}),render:noop,toast:noop,
    beforeAccountChange:noop,onAccount:user => accounts.push(user?.id || 'guest'),
    read:async (scope='guest') => {
      if (scope === 'slow') {
        waiting.resolve();
        return delayedRead.promise;
      }
      return structuredClone(snapshots.get(scope));
    },
    write:async (state,scope) => {
      const copy = structuredClone(state);
      snapshots.set(scope,copy);
      if (delayedWrite) {
        const delay = delayedWrite;
        delayedWrite = null;
        await delay.promise;
      }
      return copy;
    },
    connect:options => {
      callbacks = options;
      return {client:{},start:() => options.account(null),schedule:noop};
    }
  });
  await store.start(noop,connected => assert.ok(connected));
  assert.equal(store.state.decks.length,1);
  const lesson = store.state.session = createSession({
    deckId:store.state.activeDeckId,module:1,kind:'initial',stage:0,
    words:store.state.decks[0].words.slice(0,10),used:new Set()
  });
  lesson.studyIndex = 4;
  await store.save();
  const slow = callbacks.account({id:'slow'});
  await waiting.promise;
  await callbacks.account({id:'current'});
  delayedRead.resolve(undefined);
  await slow;
  assert.equal(store.scope,'current');
  assert.equal(store.state.session,null);
  assert.equal(store.guestAvailable,true);
  assert.deepEqual(accounts,['guest','current']);
  store.state.settings.theme = 'dark';
  const delay = delayedWrite = Promise.withResolvers();
  const pending = store.save();
  await callbacks.account(null);
  delay.resolve();
  await pending;
  assert.equal(store.scope,'guest');
  assert.equal(store.state.session.id,lesson.id);
  assert.equal(store.state.session.studyIndex,4);
  assert.equal(store.state.settings.theme,'light');
  assert.equal(snapshots.get('current').settings.theme,'dark');
  assert.equal(store.status.saving,false);
});

test('a late optional course cannot change the active account or replace an existing deck', async t => {
  browser(t);
  const {optionalDecks} = await import('../optional-decks.js');
  const course = optionalDecks[0];
  const pending = Promise.withResolvers();
  let requests = 0;
  globalThis.fetch = () => { requests++; return pending.promise; };
  const initial = {activeDeckId:'first',decks:[],session:null};
  const store = {state:initial,save:async () => true};
  const materials = createMaterials({
    store,nav:{},plan:{},dictionary:{resetFilters() {}},render() {},toast() {}
  });
  const result = materials.selectDeck(course.id);
  const existing = {deck:{id:course.id,title:'Local changes'}};
  store.state = {...initial,decks:[existing]};
  pending.resolve({ok:true,json:async () => JSON.parse(readFileSync(new URL('../'+course.url,import.meta.url)))});
  await result;
  assert.equal(initial.decks.length,0);
  assert.equal(store.state.activeDeckId,'first');
  await materials.selectDeck(course.id);
  assert.equal(store.state.activeDeckId,course.id);
  assert.equal(store.state.decks[0],existing);
  assert.equal(requests,1);
});

test('direct tutor link can authenticate before the guest decks, without early writes',async t=>{
  browser(t);
  const local = Promise.withResolvers();
  const authenticated = Promise.withResolvers();
  const noop=()=>{};
  const writes=[];
  const store=createProgressSync({
    nav:{route:'speaking'},authSession:createAuthSession({}),render:noop,toast:noop,
    beforeAccountChange:user=>authenticated.resolve(user.id),onAccount:noop,onRecovery:noop,
    read:async scope=>scope ? null : local.promise,
    write:async(state,scope)=>{writes.push(scope);return structuredClone(state);},
    connect:callbacks=>({client:{},start:()=>callbacks.account({id:'student'})})
  });
  const boot=store.start(noop,connected=>assert.ok(connected));
  assert.equal(await authenticated.promise,'student');
  assert.deepEqual(writes,[]);
  assert.equal(store.user,null);
  local.resolve(null);
  await boot;
  assert.equal(store.scope,'student');
  assert.equal(writes.at(-1),'student');
});
