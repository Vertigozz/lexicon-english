import test from 'node:test';
import assert from 'node:assert/strict';
import {starter} from '../data/seed.js';
import {createMaterials} from '../materials.js';
import {SharedDecks,installSharedDecks} from '../shared-decks.js';

function setup(t) {
  const values = new Map(), downloads = [], fields = [];
  for (const [name,value] of Object.entries({
    document:{querySelector:()=>null},localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>before ? Object.defineProperty(globalThis,name,before) : delete globalThis[name]);
  }
  const rows = ['one','two'].map(id=>({id,revision:1,package:{...starter,deck:{...starter.deck,id}}}));
  const client = {
    from(table) {
      return {select(columns) {
        if (table==='lexicon_admins') return {eq:()=>({maybeSingle:()=>({data:client.admin})})};
        fields.push(columns);
        return {
          order:async()=>({data:rows.map(({id,revision})=>({id,revision}))}),
          in:async(_,ids)=>{
            downloads.push(ids);
            await client.pending;
            return {data:rows.filter(r=>ids.includes(r.id))};
          }
        };
      }};
    }
  };
  const writes=[], renders=[];
  const store = {user:{id:'alice'},state:{decks:[],sync:{decks:{}},session:{input:'draft'}},
    async save(schedule) {
      writes.push(schedule);
      for(const pkg of store.state.decks) store.state.sync.decks[pkg.deck.id] ??= 'stamp';
      return true;
    }};
  const materials = createMaterials({store,nav:{},plan:{invalidatePlan(){}},render:()=>renders.push(true)});
  materials.setAccount(client);
  return {store,client,rows,downloads,fields,writes,renders,materials};
}

test('unchanged catalog skips packages, saves and redraws across reloads',async t=>{
  const {store,client,rows,downloads,fields,writes,renders,materials}=setup(t);
  await materials.refreshDecks();
  const first = store.state.decks[0];
  materials.setAccount(client);
  await materials.refreshDecks();
  assert.deepEqual(fields,['id,revision','id,revision,package','id,revision']);
  assert.deepEqual(writes,[true]);
  assert.equal(renders.length,1);
  rows[1].revision++;
  rows[1].package.deck.title='Updated';
  await materials.refreshDecks();
  assert.deepEqual(downloads,[['one','two'],['two']]);
  assert.equal(store.state.decks[0],first);
  assert.equal(store.state.decks[1].deck.title,'Updated');
  assert.equal(store.state.session.input,'draft');
  store.state.sync.decks.one='new-local-stamp';
  await materials.refreshDecks();
  assert.deepEqual(downloads.at(-1),['one']);
  assert.equal(writes.length,2);
  client.admin=true;
  await materials.refreshDecks();
  assert.ok(materials.access.admin);
  assert.equal(renders.length,3);
});

test('call defers in-flight and periodic installs, then refreshes once', async t=>{
  const {materials,client,fields,writes}=setup(t);
  const gate=Promise.withResolvers();
  client.pending=gate.promise;
  const running=materials.refreshDecks();
  await new Promise(resolve=>setImmediate(resolve));
  materials.setCallActive(true);
  gate.resolve();
  await running;
  await materials.refreshDecks();
  await materials.refreshDecks();
  assert.equal(fields.length,2);
  assert.equal(writes.length,0);
  materials.setCallActive(false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(writes.length,1);
});

test('late catalog cannot modify another account or grant access',async t=>{
  const {materials,client,store,writes}=setup(t);
  client.admin=true;
  const gate=Promise.withResolvers();
  client.pending=gate.promise;
  const running=materials.refreshDecks();
  await new Promise(resolve=>setImmediate(resolve));
  store.user={id:'bob'};
  materials.setAccount(client);
  gate.resolve();
  await running;
  assert.equal(materials.access.admin,false);
  assert.equal(writes.length,0);
});

test('mismatched and corrupt batches are never installed',async t=>{
  const {materials,client,rows,store,writes}=setup(t);
  const gate=Promise.withResolvers();
  client.pending=gate.promise;
  const running=materials.refreshDecks();
  await new Promise(resolve=>setImmediate(resolve));
  rows[0].revision++;
  gate.resolve();
  await running;
  assert.equal(writes.length,0);
  assert.match(materials.access.catalogError,/изменился/);
  rows[1].package.deck.id='wrong';
  assert.throws(()=>installSharedDecks(store.state,rows));
  assert.deepEqual(store.state.decks,[]);
});

test('rename preserves original shared data and optimistic concurrency',async t=>{
  const {client,rows,store}=setup(t);
  client.admin=true;
  const catalog=new SharedDecks(client,store.user.id);
  await catalog.refresh(store.user,()=>store.state,()=>false);
  client.rpc=async(name,{new_package,expected_revision})=>{
    assert.equal(name,'lexicon_publish_deck');
    assert.equal(expected_revision,1);
    assert.deepEqual(new_package.words,starter.words);
    assert.equal(new_package.deck.title,'New');
    return {data:[{id:'one',revision:2,package:new_package}]};
  };
  await catalog.publish({deck:{id:'one'}},'New');
  rows[0].revision=3;
  await assert.rejects(catalog.publish(rows[0].package),/другом окне/);
});
