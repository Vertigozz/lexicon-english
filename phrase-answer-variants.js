import {normalizeAnswer} from './core.js?v=63';
import {PHRASE_CATALOG_ID,SPOKEN_CATALOG_ID} from './catalog.js?v=64';

// Reviewed for the 500-phrase deck. Keys are complete utterances, so forms
// such as “I'd” and “it's” are expanded according to their particular meaning.
const variants = new Map([
  ["how's it going", ["how is it going"]],
  ["i should have checked", ["i should've checked"]],
  ["i think it's wrong", ["i think it is wrong"]],
  ["i'd love to", ["i would love to"]],
  ["i'd rather not", ["i would rather not"]],
  ["it'll be okay", ["it will be okay"]],
  ["it's getting late", ["it is getting late"]],
  ["it's nice to see you", ["it is nice to see you"]],
  ["it's not for me", ["it is not for me", "it isn't for me"]],
  ["it's okay", ["it is okay"]],
  ["it's possible", ["it is possible"]],
  ["it's ready", ["it is ready"]],
  ["it's right over there", ["it is right over there"]],
  ["it's time to go", ["it is time to go"]],
  ["it's too late now", ["it is too late now"]],
  ["it's up to you", ["it is up to you"]],
  ["it's worth a shot", ["it is worth a shot"]],
  ["it's worth a try", ["it is worth a try"]],
  ["it's worth it", ["it is worth it"]],
  ["no, it isn't", ["no, it's not", "no it isn't", "no it's not", "no it is not"]],
  ["that would be good", ["that'd be good"]],
  ["that would be great", ["that'd be great"]],
  ["that would be nice", ["that'd be nice"]],
  ["that'll be nice", ["that will be nice"]],
  ["that's a good idea", ["that is a good idea"]],
  ["that's a lot of money", ["that is a lot of money"]],
  ["that's all", ["that is all"]],
  ["that's an option", ["that is an option"]],
  ["that's better", ["that is better"]],
  ["that's enough", ["that is enough"]],
  ["that's fantastic", ["that is fantastic"]],
  ["that's for sure", ["that is for sure"]],
  ["that's good", ["that is good"]],
  ["that's great", ["that is great"]],
  ["that's it", ["that is it"]],
  ["that's lovely", ["that is lovely"]],
  ["that's more like it", ["that is more like it"]],
  ["that's not fair", ["that is not fair", "that isn't fair"]],
  ["that's not the point", ["that is not the point", "that isn't the point"]],
  ["that's not true", ["that is not true", "that isn't true"]],
  ["that's not what i mean", ["that is not what i mean", "that isn't what i mean"]],
  ["that's okay", ["that is okay"]],
  ["that's pretty good", ["that is pretty good"]],
  ["that's right", ["that is right"]],
  ["that's the one", ["that is the one"]],
  ["that's too bad", ["that is too bad"]],
  ["that's true", ["that is true"]],
  ["that's very kind of you", ["that is very kind of you"]],
  ["that's what i mean", ["that is what i mean"]],
  ["that's what i said", ["that is what i said"]],
  ["that's wonderful", ["that is wonderful"]],
  ["the door's open", ["the door is open"]],
  ["there's still time", ["there is still time"]],
  ["what have you done", ["what've you done"]],
  ["what is it", ["what's it"]],
  ["what's it called", ["what is it called"]],
  ["what's new", ["what is new"]],
  ["what's that for", ["what is that for"]],
  ["what's the matter", ["what is the matter"]],
  ["what's the problem", ["what is the problem"]],
  ["what's up", ["what is up"]],
  ["what's your name", ["what is your name"]],
  ["where is it", ["where's it"]],
  ["where's that", ["where is that"]],
  ["where's the bathroom", ["where is the bathroom"]],
  ["you're not alone", ["you aren't alone"]],
  ["you've got this", ["you have got this"]],
]);

// Only answer spans in the 200-phrase deck are paired. Subjects and verbs
// outside the blank stay in place, and the negative question keeps inversion.
const constructionForms = [
  ["i don't know if", "i do not know if"],
  ["i don't think", "i do not think"],
  ["i'm not sure", "i am not sure"],
  ["why don't we", "why do we not"],
  ["i'm going to", "i am going to"],
  ["that's right", "that is right"],
  ["i'm afraid", "i am afraid"],
  ["i'm looking forward to", "i am looking forward to"],
  ["i'm used to", "i am used to"],
  ["isn't it", "is it not"],
  ["you don't have to", "you do not have to"],
  ["can't afford to", "cannot afford to"],
  ["couldn't afford to", "could not afford to"],
];

export function phraseAnswerVariants(task, word, accepted, deckId) {
  if (task.type !== 'recall' && task.type !== 'gaps') return [];
  if (deckId === PHRASE_CATALOG_ID) {
    const normalized = new Set(accepted.map(answer => normalizeAnswer(answer, true)));
    return constructionForms.flatMap(([short, full]) => {
      if (normalized.has(short) && !normalized.has(full)) return [full];
      if (normalized.has(full) && !normalized.has(short)) return [short];
      return [];
    });
  }
  if (deckId !== SPOKEN_CATALOG_ID) return [];
  const canonical = normalizeAnswer(word.word, true);
  if (!accepted.some(answer => normalizeAnswer(answer, true) === canonical)) return [];
  if (task.type === 'gaps') {
    // The audited contexts quote the full reply as a standalone utterance.
    const context = word.clozeItems.find(item => item.id === task.exerciseId);
    if (!context?.en.endsWith('“{{gap}}”')) return [];
  }
  return variants.get(canonical) ?? [];
}
