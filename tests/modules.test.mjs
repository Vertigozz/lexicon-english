import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {authLink,createAuthSession} from '../auth-session.js';
import {createOverview} from '../overview.js';
import {createLearningPlan} from '../learning-plan.js';
import {createSession,finishSession,recordAnswer,studyPosition} from '../study-session.js';
import {resultPage} from '../study-result.js';
import {settingsPage} from '../settings.js';
import {wordList} from '../vocabulary.js';
import {reconcileKnownSession} from '../known.js';
import {practiceAnswers,selectPracticeTask} from '../study-navigation.js';
import {addDays,derive} from '../core.js';

const read = name => JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const words = read('english-b1b2-1000');
const phrases = read('english-b1b2-spoken-phrases-500');
const fixture = deck => ({
  decks:[words,phrases], activeDeckId:deck.deck.id, events:[], session:null,
  settings:{theme:'light',sound:true,timeZone:'Europe/Moscow'}
});

test('plan follows the active deck, appended events, replacement state and catalog refresh', () => {
  let state = fixture(words);
  const plan = createLearningPlan(() => state);
  const first = plan.wordsOf(1)[0].id;
  assert.equal(plan.progress(),plan.progress());
  state.events.push({deckId:words.deck.id,type:'word_known',wordId:first,known:true});
  assert.equal(plan.newModuleWords(1).length,9);
  state.activeDeckId = phrases.deck.id;
  assert.equal(plan.newModuleWords(1).length,10);
  assert.equal(plan.stats().knownWords,0);
  state = structuredClone(fixture(words));
  assert.equal(plan.newModuleWords(1).length,10);
  state.decks[0].words = state.decks[0].words.filter(w => w.id !== first);
  plan.invalidatePlan();
  assert.equal(plan.wordsOf(1).length,9);
  assert.equal(plan.plannedModule(),2);
});

test('card saves reuse the plan but same-length history edits invalidate it', () => {
  const state = fixture(words);
  const plan = createLearningPlan(() => state);
  state.events.push({deckId:words.deck.id,type:'word_known',wordId:words.words[0].id,known:true});
  const reviews = plan.plannedReviews('2026-01-02');
  state.events = structuredClone(state.events);
  assert.equal(plan.plannedReviews('2026-01-02'),reviews);
  state.events = [{...state.events[0],known:false}];
  assert.notEqual(plan.plannedReviews('2026-01-02'),reviews);
  assert.equal(plan.progress().known.size,0);
});

for (const deck of [words,phrases]) {
  test(deck.deck.id+' completes both exercise types once and schedules R1', () => {
    const state = fixture(deck);
    const plan = createLearningPlan(() => state);
    const items = plan.newModuleWords(1);
    const session = state.session = createSession({
      deckId:deck.deck.id, module:1, kind:'initial', stage:0, words:items, used:new Set()
    });
    reconcileKnownSession(state);
    assert.deepEqual(studyPosition(session),{type:'study',index:0,total:10});
    assert.equal(session.tasks.length,20);
    assert.equal(recordAnswer(state,'premature'),undefined);
    for (const [index,task] of session.tasks.entries()) {
      selectPracticeTask(session,index,items);
      assert.deepEqual(studyPosition(session),{type:index<10?'recall':'gaps',index:index%10,total:10});
      const word = items.find(w => w.id === task.wordId);
      const answer = practiceAnswers(task,word)[0];
      assert.ok(recordAnswer(state,answer).result.correct);
      assert.equal(recordAnswer(state,'duplicate'),undefined);
    }
    finishSession(state);
    finishSession(state);
    assert.equal(state.events.length,21);
    assert.deepEqual(session.result.scores,{recall:10,gaps:10});
    const date = state.events.at(-1).date;
    assert.equal(plan.plannedReviews(date).length,0);
    assert.equal(plan.plannedReviews(addDays(date,1))[0].wordIds.length,10);
    const html = resultPage({session,deck,progress:plan.progress(),currentDate:date,saveStatus:'OK'});
    assert.match(html,/Занятие завершено/);
    assert.match(html,/R1/);
    assert.ok(html.includes('datetime="'+addDays(date,1)+'"'));
  });
}

test('failed review keeps the missed word and escapes user input on the results screen', () => {
  const state = fixture(words);
  const item = words.words[0];
  const session = state.session = createSession({
    deckId:words.deck.id, module:1, kind:'review', stage:1, words:[item], used:new Set()
  });
  reconcileKnownSession(state);
  recordAnswer(state,'<wrong>');
  selectPracticeTask(session,1,[item]);
  recordAnswer(state,practiceAnswers(session.tasks[1],item)[0]);
  finishSession(state);
  assert.equal(session.result.success,false);
  assert.deepEqual(session.result.missed,[item.id]);
  const html = resultPage({session,deck:words,progress:derive(state),currentDate:state.events.at(-1).date});
  assert.match(html,/&lt;wrong&gt;/);
  assert.match(html,/Закрепим ещё немного/);
});

test('final assessment retains its separate exercise sizes and distinct word list', () => {
  const session = createSession({
    deckId:words.deck.id, module:null, kind:'final', stage:5, words:words.words, used:new Set()
  });
  assert.equal(session.phase,'enru');
  assert.deepEqual(['enru','recall','gaps'].map(type => session.tasks.filter(t => t.type === type).length),[100,50,20]);
  assert.deepEqual(session.wordIds,[...new Set(session.tasks.map(t => t.wordId))]);
});

test('dictionary filters errors by active deck and excludes known words', () => {
  const state = fixture(words);
  for (const [i,deck] of [words,words,phrases].entries()) {
    state.events.push({type:'attempt',deckId:deck.deck.id,wordId:words.words[i].id,correct:false});
  }
  state.events.push({type:'word_known',deckId:words.deck.id,wordId:words.words[0].id,known:true});
  const html = wordList({deck:words,events:state.events,progress:derive(state),
    filters:{search:'',module:'1',status:'hard'}});
  assert.match(html,/Найдено 1 из 1000/);
  assert.ok(html.includes('data-id="'+words.words[1].id+'"'));
});

test('settings preserve the active lesson lock and admin-only materials', () => {
  const state = fixture(words);
  state.session = {phase:'recall'};
  const render = (signedIn,admin) => settingsPage({state,access:{signedIn,admin},heading:() => ''});
  assert.match(render(false,false),/id="deck-select"[^>]+disabled/);
  assert.doesNotMatch(render(false,true),/Справка и файлы/);
  assert.doesNotMatch(render(true,false),/Справка и файлы/);
  assert.match(render(true,true),/Справка и файлы/);
});

test('auth flags survive reload and tab state works even when storage is denied', () => {
  const values = new Map();
  const tab = {sessionStorage:{getItem:k => values.get(k),setItem:(k,v) => values.set(k,v),removeItem:k => values.delete(k)}};
  const session = createAuthSession(tab);
  session.setGuest(true);
  session.setRecoveryUser('test');
  const reloaded = createAuthSession(tab);
  assert.ok(reloaded.guest);
  assert.equal(reloaded.recoveryUser,'test');
  reloaded.setGuest(false);
  reloaded.setRecoveryUser('');
  assert.equal(values.size,0);
  const privateTab = createAuthSession({get sessionStorage(){throw new Error('denied');}});
  privateTab.setGuest(true);
  assert.ok(privateTab.guest);
  assert.ok(authLink({hash:'#type=signup&access_token=example',search:''}).emailConfirmed);
  assert.ok(authLink({hash:'',search:'?reset-password'}).recoveryLink);
  assert.ok(authLink({hash:'#error_code=expired',search:''}).emailLinkError);
});

test('dashboard uses London for new lessons, the watch for reviews and the ring only at completion',()=>{
  const state=fixture(words);
  const plan=createLearningPlan(()=>state);
  const hero=(module,q=[])=>createOverview({
    store:{state},heading:()=>'',phrases:()=>false,
    plan:{...plan,plannedModule:()=>module,stats:()=>({...plan.stats(),learnedWords:200,q})}
  }).dashboard().split('</section>')[0];
  const next=hero(21);
  assert.match(next,/resume-london[.]webp/);
  assert.match(next,/Day 021/);
  assert.match(next,/data-action="new"/);
  assert.doesNotMatch(next,/progress-ring/);
  assert.match(hero(21,[{module:1,stage:0,count:10}]),/review-watch[.]webp/);
  assert.match(hero(null),/progress-ring/);
});
