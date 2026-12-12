// Run with Node 22+ from the repository root: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {derive, reviewQueue, nextModule, validateBackup, resolveOutcome} from '../core.js';
import {installCatalog, installPhraseCatalog, installSpokenCatalog} from '../catalog.js';
import {stampState, mergeStates, packState, unpackState, stateSignature} from '../sync-state.js';
import {mergeSavedState} from '../session-draft.js';

const read = name => JSON.parse(readFileSync(new URL('../data/'+name+'.json', import.meta.url)));
const words = read('english-b1b2-1000');
const phrases = read('english-b1b2-phrases-200');
const spoken = read('english-b1b2-spoken-phrases-500');
const ids = words.words.slice(0,10).map(word => word.id);

function fixture() {
  const {state} = installCatalog(null, words);
  installPhraseCatalog(state, phrases);
  installSpokenCatalog(state, spoken);
  state.events.push({
    type:'session_completed', id:'completed', sessionId:'first', deckId:words.deck.id,
    kind:'initial', module:1, wordIds:ids, stage:0, success:true, scores:{recall:9,gaps:10},
    missed:[ids[0]], date:'2026-01-01', at:'2026-01-01T10:00:00Z'
  });
  return state;
}

test('the first review, known words, thresholds and next module survive a reload', () => {
  const state = fixture();
  const deckId = state.activeDeckId;
  assert.equal(nextModule(state),2);
  assert.deepEqual(reviewQueue(state,'2026-01-01'),[]);
  assert.deepEqual(reviewQueue(state,'2026-01-02')[0].wordIds,ids);
  state.events.push({type:'word_known',deckId,wordId:ids[0],known:true});
  assert.deepEqual(reviewQueue(state,'2026-01-02')[0].wordIds,ids.slice(1));
  assert.equal(derive(state).difficult[ids[0]],undefined);
  assert.equal(nextModule(state,spoken.deck.id),1);
  let date = '2026-01-01';
  for (const [stage,day] of [2,4,8,15,31].entries()) {
    const result = resolveOutcome({stage:stage-1}, stage, {recall:8,gaps:8}, date);
    assert.equal(result.nextDate,'2026-01-'+String(day).padStart(2,'0'));
    assert.equal(resolveOutcome({stage:stage-1},stage,{recall:10,gaps:7},date).success,false);
    date = result.nextDate;
  }
});

test('backup, reinstallation and cloud round trip retain all decks, edits, and a pending lesson', () => {
  const state = fixture();
  state.activeDeckId = spoken.deck.id;
  const wordId = spoken.words[0].id;
  state.session = {id:'active',deckId:state.activeDeckId,kind:'initial',phase:'recall',
    index:0,wordIds:[wordId],tasks:[{wordId,type:'recall',attemptId:'a'}],answers:[],input:'draft'};
  state.decks[1].deck.title = 'Мой набор';
  stampState(state,null,'device');
  const backup = JSON.parse(JSON.stringify({version:1,format:'lexicon-backup',state}));
  assert.deepEqual(validateBackup(backup),[]);
  const restored = unpackState(packState(backup.state,words),words);
  assert.equal(installCatalog(restored,words).changed,false);
  assert.equal(installPhraseCatalog(restored,phrases),false);
  assert.equal(installSpokenCatalog(restored,spoken),false);
  assert.deepEqual(restored,state);
  const draft = {sessionId:'active',index:0,phase:'recall',taskId:'a',enabled:true,value:'newer'};
  assert.equal(mergeSavedState(state,restored,draft).session.input,'newer');
  assert.equal(mergeSavedState(state,restored,{...draft,taskId:'old'}).session.input,'draft');
  backup.state.session.tasks[0].wordId = 'invalid';
  assert.ok(validateBackup(backup).length);
});

test('concurrent offline changes converge and reset does not resurrect old events', () => {
  const state = stampState(fixture(),null,'initial',1);
  const a = structuredClone(state), b = structuredClone(state);
  a.settings.theme = 'dark';
  b.events.push({...b.events[0],id:'second',type:'module_viewed',module:2});
  stampState(a,state,'a',2);
  stampState(b,state,'b',2);
  const saved = mergeStates(a,b);
  assert.equal(saved.settings.theme,'dark');
  assert.equal(saved.events.length,2);
  assert.equal(stateSignature(saved),stateSignature(mergeStates(b,a)));
  const reset = structuredClone(saved);
  reset.events = [];
  stampState(reset,saved,'a',3);
  assert.deepEqual(mergeStates(b,reset).events,[]);
  saved.decks[0].deck.title = 'changed';
  assert.notEqual(saved.decks[0].deck.title,a.decks[0].deck.title);
});

test('reordered cloud keys do not create edits and simultaneous edits converge', () => {
  const local = stampState(fixture(),null,'a',1);
  const remote = structuredClone(local);
  remote.settings = Object.fromEntries(Object.entries(remote.settings).reverse());
  remote.decks[0].deck = Object.fromEntries(Object.entries(remote.decks[0].deck).reverse());
  stampState(remote,local,'b',2);
  assert.deepEqual(remote.sync,local.sync);
  assert.ok(packState(remote,words).state.decks.some(deck => deck.bundled === words.deck.id));
  remote.decks[0].deck.title = 'Edited locally';
  assert.equal(packState(remote,words).state.decks[0].deck.title,'Edited locally');
  assert.equal(stateSignature(mergeStates(local,remote)),stateSignature(mergeStates(remote,local)));
});

test('the startup revision and offline module URLs match the release', () => {
  const source = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
  assert.equal(source('progress-sync.js').match(/const courseRevision = '([^']+)'/)?.[1],words.deck.catalogRevision);
  const html = source('index.html');
  const entry = html.match(/<script type="module" src="([^"]+)"/)[1];
  assert.ok(html.includes('rel="modulepreload" href="'+entry+'"'));
  const worker = source('sw.js');
  const pending = new Set([entry]);
  for (const url of pending) {
    assert.ok(worker.includes("'"+url+"'"),url+' missing from the offline cache');
    const script = source(url.split('?')[0]);
    for (const match of script.matchAll(/\b(?:from\s*|import\(\s*)['"](\.\/[^'"]+\.js(?:\?v=\d+)?)['"]/g)) {
      // Live tutoring requires a network connection and has its own fallback.
      if (!match[1].startsWith('./speaking.js?')) pending.add(match[1]);
    }
  }
});
