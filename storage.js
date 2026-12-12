import {equal,freezeDeck,mergeStates,sameState,snapshotState} from './sync-state.js?v=3';

const KEY = 'lexicon-state-v1';
const stateKey = scope => scope === 'guest' ? 'state' : 'state:'+scope;
const fallbackKey = scope => scope === 'guest' ? KEY : KEY+':'+scope;
let db, cache, queue = Promise.resolve();

export async function openStorage(onBlocked = () => {}) {
  if (!globalThis.indexedDB) return false;
  db?.close();
  db = null;
  cache = null;
  // A v1 tab cannot read split records. Wait for it to close instead of
  // creating a second progress history in localStorage during the upgrade.
  let upgrading = false;
  try {
    db = await new Promise((resolve,reject) => {
      const open = indexedDB.open('lexicon',2);
      open.onblocked = onBlocked;
      open.onupgradeneeded = event => {
        upgrading = true;
        if (!event.oldVersion) open.result.createObjectStore('app');
        open.result.createObjectStore('decks');
        open.result.createObjectStore('events');
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    db.onversionchange = () => db.close();
    return true;
  } catch (error) {
    if (upgrading || error.name === 'VersionError') throw error;
    return false;
  }
}

function request(r) {
  return new Promise((resolve,reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

// Read the short header on every transaction. Tokens, not sync timestamps,
// identify the exact immutable records cached by this tab.
async function hydrate(tx,scope,header) {
  if (!header) return null;
  if (!header.storageVersion && Array.isArray(header.decks)) {
    header.decks.forEach(freezeDeck);
    return header;
  }
  if (header.storageVersion !== 2) throw new Error('Unsupported local storage version');
  const {storageVersion,packages,log,...progress} = header;
  const previous = cache?.scope === scope ? cache : null;
  const decks = tx.objectStore('decks');
  const events = tx.objectStore('events');
  const reads = packages.map(async ({id,token}) => {
    const cached = previous?.packages.get(id);
    if (cached && cached.token === token) return cached.value;
    const value = await request(decks.get([scope,id]));
    if (value?.deck?.id !== id) throw new Error('Missing deck: '+id);
    return freezeDeck(value);
  });
  const history = previous && previous.log.token === log.token
    ? previous.events
    : request(events.getAll(IDBKeyRange.bound([scope],[scope,[]],false,true)));
  const [items,records] = await Promise.all([Promise.all(reads),history]);
  if (records.length !== log.count) throw new Error('Incomplete learning history');
  return {...progress,decks:items,events:records};
}

// Only replace changed packages and event positions. Positions retain the
// original ordering of imported histories, including events with equal dates.
function persist(tx,scope,header,previous,next) {
  const decks = tx.objectStore('decks');
  const events = tx.objectStore('events');
  const refs = new Map(header?.packages?.map(ref => [ref.id,ref]));
  const old = new Map(previous?.decks.map(item => [item.deck.id,item]));
  const {decks:items,events:records,...progress} = next;
  const packages = items.map(item => {
    const id = item.deck.id;
    const ref = refs.get(id);
    refs.delete(id);
    if (ref && equal(item,old.get(id))) return ref;
    decks.put(item,[scope,id]);
    return {id,token:crypto.randomUUID()};
  });
  for (const id of refs.keys()) decks.delete([scope,id]);

  const prior = header?.log ? previous.events : [];
  let changed = !header?.log || prior.length !== records.length;
  for (let i=0; i<records.length; i++) {
    if (equal(prior[i],records[i])) continue;
    events.put(records[i],[scope,i]);
    changed = true;
  }
  for (let i=records.length; i<prior.length; i++) events.delete([scope,i]);
  const log = changed ? {count:records.length,token:crypto.randomUUID()} : header.log;
  const result = {...progress,storageVersion:2,packages,log};
  tx.objectStore('app').put(result,stateKey(scope));
  return result;
}

function readFallback(scope) {
  return JSON.parse(localStorage.getItem(fallbackKey(scope)) || 'null');
}

async function transaction(scope,snapshot) {
  const tx = db.transaction(['app','decks','events'],'readwrite');
  const done = new Promise((resolve,reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error || new Error('Запись отменена.'));
  });
  try {
    let header = await request(tx.objectStore('app').get(stateKey(scope)));
    // A v1 record stays intact until all its new records commit together.
    const previous = await hydrate(tx,scope,header) || readFallback(scope);
    const value = snapshot ? mergeStates(previous,snapshot) : previous;
    const changed = Boolean(snapshot && !sameState(previous,value));
    if (value && (changed || !header?.storageVersion)) {
      value.decks.forEach(freezeDeck);
      header = persist(tx,scope,header,previous,value);
    }
    await done;
    if (value) {
      cache = {
        scope,log:header.log,events:value.events,
        packages:new Map(header.packages.map(({id,token},i) => [id,{token,value:value.decks[i]}]))
      };
    }
    // Never let edits to the live session or event list mutate the cache.
    return {value:value && snapshotState(value),changed};
  } catch (error) {
    try { tx.abort(); } catch { /* Already aborted by IndexedDB. */ }
    await done.catch(() => {});
    throw error;
  }
}

export async function readState(scope='guest') {
  await queue.catch(() => {});
  if (!db) return readFallback(scope);
  return (await transaction(scope)).value;
}

async function fallbackWrite(scope,snapshot) {
  const commit = () => {
    const previous = readFallback(scope);
    const value = mergeStates(previous,snapshot);
    const changed = !sameState(previous,value);
    if (changed) localStorage.setItem(fallbackKey(scope),JSON.stringify(value));
    return {value,changed};
  };
  return navigator.locks ? navigator.locks.request('lexicon:'+scope,commit) : commit();
}

export function writeState(state,scope='guest') {
  const snapshot = snapshotState(state);
  queue = queue.catch(() => {}).then(async () => {
    const {value,changed} = db ? await transaction(scope,snapshot) : await fallbackWrite(scope,snapshot);
    if (changed) {
      try {
        localStorage.setItem('lexicon-storage-changed',JSON.stringify({scope,at:Date.now(),id:crypto.randomUUID()}));
      } catch { /* Tab notifications are optional. */ }
    }
    return value;
  });
  return queue;
}
