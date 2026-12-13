import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {starSets,selectPairs,stars,record,best} from '../pairs.js';
import {stampState,mergeStates,packState,unpackState} from '../sync-state.js';
const words = Array.from({length:18},(_,i)=>({id:String(i),word:'word'+i,translations:['слово'+i]}));
test('star thresholds and small decks',()=>{
  assert.deepEqual([0,1,2,3,4,5,6].map(stars),[0,0,0,0,1,2,3]);
  for (const n of [5,6,11,12,17,18]) assert.equal(starSets(words.slice(0,n)).length,Math.floor(n/6));
  assert.equal(starSets(words.map(w=>({...w,translations:['один']}))).length,0);
  assert.equal(selectPairs(words.slice(0,6).map((w,i)=>({...w,translations:i<2?['всё!','все']:w.translations}))).length,0);
});
test('all bundled sets are reproducible, disjoint and unambiguous',()=>{
  for (const file of ['1000','phrases-200','spoken-phrases-500']) {
    const {words} = JSON.parse(readFileSync('data/english-b1b2-'+file+'.json'));
    const sets = starSets(words);
    assert.deepEqual(starSets(words.reverse()),sets);
    assert.equal(new Set(sets.flat().map(p=>p.id)).size,18);
    for(const group of sets) {
      const meanings = group.flatMap(p=>[...p.meanings]);
      assert.equal(meanings.length,new Set(meanings).size);
    }
  }
});
test('per-set best survives conflicting saves and cloud replay without learning events',()=>{
  const sets = starSets(words);
  const initial = {version:1,decks:[{deck:{id:'d'},words}],settings:{},activeDeckId:'d',session:null,events:[]};
  stampState(initial,null,'a',100);
  const a=structuredClone(initial),b=structuredClone(initial);
  record(a.settings,'d',sets[0],4);
  record(a.settings,'d',sets[0],5);
  assert.equal(record(a.settings,'d',sets[0],4),false);
  record(b.settings,'d',sets[0],4);
  record(b.settings,'d',sets[1],6);
  stampState(a,initial,'a',110);
  stampState(b,initial,'b',120);
  const remote = unpackState(packState(a));
  for (const state of [mergeStates(remote,b),mergeStates(b,remote),mergeStates(mergeStates(a,b),remote)]) {
    assert.deepEqual(sets.map(set=>best(state.settings,'d',set)),[5,6,-1]);
    assert.equal(best(state.settings,'another',sets[0]),-1);
    assert.deepEqual(state.events,[]);
    assert.equal(state.session,null);
  }
});
