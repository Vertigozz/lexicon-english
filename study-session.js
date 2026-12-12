import {appendEvent, checkAnswer, isPhraseDeck, localDate, makeEvent, selectContext, shuffle, uid} from './core.js?v=63';
import {phraseAnswerVariants} from './phrase-answer-variants.js?v=2';
import {practiceAnswers} from './study-navigation.js?v=40';
import {sessionScores} from './known.js?v=1';

function gapTask(word, used) {
  const context = selectContext(word, used);
  return {type:'gaps', wordId:word.id, exerciseId:context.id, reused:used.has(context.id)};
}

// Keep the stored session shape, including the independent study and exercise cursors.
export function createSession({deckId, module, kind, stage, words, used}) {
  const final = kind === 'final';
  const tasks = [];
  if (final) {
    for (const word of shuffle(words).slice(0,100)) tasks.push({type:'enru',wordId:word.id});
  }
  for (const word of shuffle(words).slice(0,final ? 50 : words.length)) {
    tasks.push({type:'recall',wordId:word.id});
  }
  for (const word of shuffle(words).slice(0,final ? 20 : words.length)) {
    tasks.push(gapTask(word,used));
  }
  return {
    id:uid(), deckId, module, kind, stage, startedAt:new Date().toISOString(),
    wordIds:final ? [...new Set(tasks.map(task => task.wordId))] : words.map(word => word.id),
    tasks, phase:kind === 'initial' ? 'study' : tasks[0].type,
    index:0, ...(final ? {} : {studyIndex:0}), answers:[], input:'', feedback:null
  };
}

export function studyPosition(session) {
  if (session.phase === 'study') {
    return {type:'study',index:session.studyIndex,total:session.wordIds.length};
  }
  const type = session.tasks[session.index]?.type ?? session.phase;
  const index = session.tasks.slice(0,session.index).filter(task => task.type === type).length;
  return {type,index,total:session.tasks.filter(task => task.type === type).length};
}

// Only these transitions mutate the current answer and the learning log.
// Navigation, audio, persistence and DOM updates stay with the caller.
export function recordAnswer(state, answer) {
  const session = state.session;
  if (!session || session.feedback || ['study','result'].includes(session.phase)) return;
  const deck = state.decks.find(item => item.deck.id === state.activeDeckId);
  const task = session.tasks[session.index];
  const word = deck.words.find(item => item.id === task.wordId);
  const accepted = practiceAnswers(task,word);
  const variants = phraseAnswerVariants(task,word,accepted,session.deckId);
  const result = checkAnswer(answer,[...accepted,...variants],isPhraseDeck(deck) && task.type !== 'enru');
  const attempt = {
    id:task.attemptId, type:'attempt', at:new Date().toISOString(), date:localDate(state.settings.timeZone),
    deckId:state.activeDeckId, sessionId:session.id, wordId:word.id,
    exerciseId:task.exerciseId || word.id+':'+task.type, exerciseType:task.type, answer, ...result
  };
  appendEvent(state,attempt);
  session.answers.push(attempt);
  session.input = answer;
  session.feedback = {...result,accepted};
  if (session.cardDrafts) delete session.cardDrafts[task.attemptId];
  return {task,word,result};
}

export function finishSession(state) {
  const session = state.session;
  if (!session || session.phase === 'result') return;
  const result = sessionScores(session);
  const {id,module,stage,kind,wordIds} = session;
  appendEvent(state,{
    ...makeEvent(state,'session_completed'), id:id+':completed', sessionId:id,
    module, stage, kind, scores:result.scores, counts:result.counts, success:result.success,
    missed:result.missed, wordIds:[...wordIds], count:wordIds.length
  });
  session.result = result;
  session.phase = 'result';
  session.feedback = null;
  delete session.exhausted;
  delete session.cardDrafts;
  return session;
}
