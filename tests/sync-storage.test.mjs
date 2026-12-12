import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudSync} from '../cloud.js';
import {starter} from '../data/seed.js';
import {freezeDeck,mergeStates,packState,sameState,snapshotState,stampState} from '../sync-state.js';

function fixture() {
  return stampState({
    version:1,activeDeckId:starter.deck.id,decks:[structuredClone(starter)],
    events:[],settings:{timeZone:'Europe/Moscow',theme:'light'},session:null
  },null,'device');
}

test('only immutable packages are shared across saves, mutable fields remain independent',() => {
  const state = fixture();
  const copy = snapshotState(state);
  assert.notEqual(copy.decks[0],state.decks[0]);
  const pkg = freezeDeck(state.decks[0]);
  const saved = snapshotState(state);
  assert.equal(saved.decks[0],pkg);
  assert.throws(() => { saved.decks[0].words[0].translations[0] = 'edit'; },TypeError);
  const merged = mergeStates(state,saved);
  assert.equal(merged.decks[0],pkg);
  merged.settings.theme = 'dark';
  assert.equal(state.settings.theme,'light');
  assert.equal(sameState(saved,merged),false);
  const previous = snapshotState(saved);
  saved.decks[0] = copy.decks[0];
  saved.decks[0].deck.title = 'New';
  stampState(saved,previous,'device');
  assert.notEqual(saved.sync.decks[starter.deck.id],previous.sync.decks[starter.deck.id]);
  assert.equal(packState(saved,starter).state.decks[0].deck.title,'New');
});

test('idle sync checks the revision, local and remote edits still converge, manual sync reads fully',async t => {
  const online = Object.getOwnPropertyDescriptor(navigator,'onLine');
  Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
  t.after(() => online ? Object.defineProperty(navigator,'onLine',online) : delete navigator.onLine);
  let local = fixture(), row = null, concurrentEdit;
  const queries = [];
  const cloud = new CloudSync({
    catalog:() => starter,
    read:async () => snapshotState(local),
    write:async value => local = mergeStates(local,value),
    changed() {},status() {}
  });
  cloud.user = {id:'test'};
  cloud.client = {
    from() {
      return {
        select(fields) { this.fields = fields; queries.push(fields); return this; },
        eq() { return this; },maybeSingle() { return this; },
        abortSignal() {
          return {data:row && (this.fields.includes('document') ? structuredClone(row) : {revision:row.revision})};
        }
      };
    },
    rpc(name,{expected_revision,new_document}) {
      assert.equal(name,'lexicon_save_progress');
      assert.equal(expected_revision,row?.revision || 0);
      if (concurrentEdit) {
        row = {revision:expected_revision+1,document:packState(concurrentEdit,starter)};
        concurrentEdit = null;
        return {abortSignal:() => ({data:[]})};
      }
      row = {revision:expected_revision+1,document:structuredClone(new_document)};
      return {abortSignal:() => ({data:[{revision:row.revision}]})};
    }
  };
  assert.equal(await cloud.sync(true),true);
  assert.equal(row.revision,1);
  const full = 'document,revision,updated_at', probe = 'revision,updated_at';
  await cloud.sync();
  assert.deepEqual(queries.splice(0),[full,probe]);

  // A second tab wrote locally without scheduling a sync in this tab.
  const before = snapshotState(local);
  local.settings.theme = 'dark';
  stampState(local,before,'other');
  await cloud.sync();
  assert.deepEqual(queries.splice(0),[probe]);
  assert.equal(row.document.state.settings.theme,'dark');
  assert.equal(row.revision,2);

  const remote = snapshotState(local);
  remote.settings.sound = false;
  stampState(remote,local,'remote');
  row = {revision:3,document:packState(remote,starter)};
  await cloud.sync();
  assert.deepEqual(queries.splice(0),[probe,full]);
  assert.equal(local.settings.sound,false);
  assert.equal(row.revision,3);
  assert.equal(await cloud.sync(true),true);
  assert.deepEqual(queries.splice(0),[full]);

  // A second device commits between the revision probe and our RPC.
  const baseline = snapshotState(local);
  concurrentEdit = snapshotState(local);
  concurrentEdit.settings.sound = true;
  stampState(concurrentEdit,baseline,'phone');
  local.settings.theme = 'light';
  stampState(local,baseline,'desktop');
  cloud.dirty = true;
  assert.equal(await cloud.sync(),true);
  assert.deepEqual(queries,[probe,full]);
  assert.equal(row.revision,5);
  assert.equal(row.document.state.settings.theme,'light');
  assert.equal(local.settings.sound,true);
});
