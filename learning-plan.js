import {derive, learningTotals, localDate, nextModule, reviewQueue} from './core.js?v=63';

// Read through the getter because saving, importing and changing accounts replace state.
export function createLearningPlan(readState) {
  let cache;
  const deck = () => {
    const state = readState();
    return state.decks.find(item => item.deck.id === state.activeDeckId);
  };
  const today = () => localDate(readState().settings.timeZone);

  function plan() {
    const state = readState();
    const active = deck();
    // A card turn saves a new session and returns a fresh copy of the log.
    // Compare contents on replacement: another tab may have changed an event
    // without changing the number of records.
    if (cache && cache.deck === active && cache.length === state.events.length &&
        cache.length === cache.events.length &&
        (cache.events === state.events || JSON.stringify(cache.events) === JSON.stringify(state.events))) {
      cache.events = state.events;
      return cache;
    }

    const modules = new Map();
    for (const word of active.words) {
      if (!modules.has(word.module)) modules.set(word.module, []);
      modules.get(word.module).push(word);
    }
    for (const words of modules.values()) words.sort((a,b) => a.position - b.position);
    cache = {
      deck:active, events:state.events, length:state.events.length, modules,
      value:derive(state), reviews:new Map()
    };
    return cache;
  }

  const progress = () => plan().value;
  const wordsOf = module => plan().modules.get(module) ?? [];

  function plannedModule() {
    const current = plan();
    if (current.next === undefined) current.next = nextModule(readState());
    return current.next;
  }

  function plannedReviews(date = today()) {
    const {reviews} = plan();
    if (!reviews.has(date)) reviews.set(date, reviewQueue(readState(),date));
    return reviews.get(date);
  }

  function newModuleWords(module, learning = progress()) {
    return wordsOf(module).filter(word =>
      !learning.known.has(word.id) && learning.wordProgress[word.id].stage < 0);
  }

  function requiredHard() {
    const date = today();
    return Object.values(progress().difficult).filter(item => item.date <= date);
  }

  function stats() {
    const p = progress();
    const ms = Object.values(p.modules);
    const date = today();
    const q = plannedReviews(date);
    return {
      p, ms, q, learned:ms.filter(m => m.covered).length,
      ...learningTotals(readState(),p),
      mastered:ms.filter(m => m.stage === 5).length,
      hard:Object.values(p.difficult),
      due:q.filter(m => m.nextDate === date).length,
      overdue:q.filter(m => m.nextDate < date).length
    };
  }

  // The shared catalog may update the active deck in place.
  function invalidatePlan() { cache = undefined; }

  return {invalidatePlan,deck,today,progress,wordsOf,plannedModule,plannedReviews,newModuleWords,requiredHard,stats};
}
