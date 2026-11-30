import {checkAnswer, normalize, shuffle} from './core.js';

const roundSize = 6;
const escapeHTML = value => String(value).replace(/[&<>"']/g, char =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
const translationKeys = text => text.split(/[;,/]/u)
  .map(part => normalize(part).replace(/ё/g, 'е').replace(/\s+/g, ' '))
  .filter(Boolean);

export function selectPairs(words, progress, date) {
  const candidates = words.flatMap(word => {
    const record = progress.wordProgress[word.id];
    const difficult = progress.difficult[word.id];
    if (progress.known.has(word.id) || (!(record?.stage >= 0) && !difficult)) return [];
    const translation = word.translations.find(text => text.trim())?.trim();
    if (!translation) return [];
    return [{
      id: word.id, word: word.word, translation, ipa: word.ipa?.trim(),
      answers: [word.word, ...(word.acceptedAnswers || [])],
      meanings: new Set([...word.translations, word.recallPrompt || ''].flatMap(translationKeys)),
      stage: record?.stage ?? -1,
      priority: difficult ? 0 : record?.nextDate && record.nextDate <= date ? 1 : 2
    }];
  });
  if (candidates.length < roundSize) return [];

  for (let attempt = 0; attempt < 12; attempt++) {
    const pool = shuffle(candidates);
    const pairs = [];
    const usedStages = new Set();
    const usedMeanings = new Set();
    const usedWords = new Set();
    while (pairs.length < roundSize) {
      // Give difficult and scheduled words a share, with room for earlier lessons.
      const preferred = pairs.length < 2 ? 0 : pairs.length < 4 ? 1 : 2;
      const rank = pair => (pair.priority === preferred ? 0 : 2) + Number(usedStages.has(pair.stage));
      let best;
      for (const pair of pool) {
        if (usedWords.has(normalize(pair.word)) || [...pair.meanings].some(meaning => usedMeanings.has(meaning))) continue;
        if (!best || rank(pair) < rank(best)) best = pair;
        if (rank(best) === 0) break;
      }
      if (!best) break;
      pairs.push(best);
      usedStages.add(best.stage);
      usedWords.add(normalize(best.word));
      for (const meaning of best.meanings) usedMeanings.add(meaning);
    }
    if (pairs.length === roundSize) return pairs;
  }
  return [];
}

function createRound(pairs) {
  const english = shuffle(pairs);
  const russian = shuffle(pairs);
  if (english.every((pair, index) => pair === russian[index])) russian.push(russian.shift());
  return {
    english, russian, matched: [], mistakes: new Set(), selected: null, wrong: null,
    points: 0, firstTry: 0, message: '', followUp: 'offer', answer: ''
  };
}

export class PairsQuiz {
  constructor(speechButton) {
    this.speechButton = speechButton;
  }

  mount(root, {deck, progress, date, scope}) {
    if (this.deckId !== deck?.deck.id || this.scope !== scope) {
      this.round = null;
      this.deckId = deck?.deck.id;
      this.scope = scope;
    }
    this.root = root;
    this.getPairs = () => selectPairs(deck?.words || [], progress, date);
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      if (button.hasAttribute('data-pair-start')) this.start();
      if (button.hasAttribute('data-pair-card')) this.choose(button.closest('.pair-card'));
      if (button.hasAttribute('data-pair-follow-up')) {
        this.round.followUp = 'question';
        this.showResults();
        root.querySelector('input').focus();
      }
      if (button.hasAttribute('data-pair-skip')) {
        this.round.followUp = 'skipped';
        this.showResults();
        root.querySelector('[data-pair-start]').focus();
      }
    });
    root.addEventListener('input', event => {
      if (event.target.id === 'pair-answer') this.round.answer = event.target.value;
    });
    root.addEventListener('submit', event => {
      if (!event.target.matches('[data-pair-form]')) return;
      event.preventDefault();
      if (!this.round.answer.trim()) {
        root.querySelector('input').focus();
        return;
      }
      this.round.followUp = 'checked';
      this.showResults();
      root.querySelector('[data-pair-answer-feedback]').focus();
    });
    if (this.round) this.render();
    else this.start({focus: false});
  }

  start({focus = true} = {}) {
    const pairs = this.getPairs();
    clearTimeout(this.wrongTimer);
    this.round = pairs.length ? createRound(pairs) : null;
    this.render();
    if (focus) this.root.querySelector('[data-pair-card]')?.focus({preventScroll: true});
  }

  render() {
    const round = this.round;
    this.root.innerHTML = `
      <div class="pair-toolbar">
        <button class="btn primary" type="button" data-pair-start ${round ? '' : 'disabled'}>Новый раунд</button>
        ${round ? `<p class="pair-tally"><strong data-pair-count></strong> пар · очки <strong data-pair-points></strong></p>` : ''}
      </div>
      <p class="pair-empty" ${round ? 'hidden' : ''}>Пока не набралось шести изученных слов с разными переводами. Пройдите ещё одно занятие и попробуйте снова.</p>
      ${round ? `
        <div class="pair-grid">
          ${round.english.map((pair, index) =>
            this.card(pair, 'en') + this.card(round.russian[index], 'ru')).join('')}
        </div>
        <p class="sr-only" role="status" data-pair-status></p>
        <div data-pair-results></div>` : ''}`;
    if (!round) return;
    this.cards = {
      en: Array.from(this.root.querySelectorAll('[data-pair-side="en"]')),
      ru: Array.from(this.root.querySelectorAll('[data-pair-side="ru"]'))
    };
    this.updateBoard(false);
    this.showResults();
  }

  card(pair, side) {
    const english = side === 'en';
    const text = english ? pair.word : pair.translation;
    const ipa = english && pair.ipa?.replace(/^\/(.+)\/$|^\[(.+)\]$/u, '$1$2');
    return `<div class="pair-card" data-pair-id="${escapeHTML(pair.id)}" data-pair-side="${side}">
      <button type="button" class="pair-choice" lang="${side}" data-pair-card>
        ${escapeHTML(text)}${ipa ? ` <span class="pair-ipa">(${escapeHTML(ipa)})</span>` : ''}
      </button>
      ${english ? this.speechButton(pair) : ''}
    </div>`;
  }

  choose(card) {
    const round = this.round;
    const {pairId: id, pairSide: side} = card.dataset;
    clearTimeout(this.wrongTimer);
    round.wrong = null;
    const first = round.selected;
    if (!first || first.side === side) {
      round.selected = first?.id === id ? null : {id, side};
      this.updateBoard(false);
      return;
    }

    if (first.id !== id) {
      round.mistakes.add(first.id);
      round.wrong = {en: side === 'en' ? id : first.id, ru: side === 'ru' ? id : first.id};
      round.message = 'Эти карточки не подходят друг другу. Попробуйте ещё раз.';
      this.updateBoard(false);
      this.wrongTimer = setTimeout(() => {
        round.wrong = null;
        if (this.round === round && this.root.isConnected) this.updateBoard(false);
      }, 750);
      return;
    }

    const missed = round.mistakes.has(id);
    round.points += missed ? 1 : 2;
    round.firstTry += missed ? 0 : 1;
    round.matched.push(id);
    round.selected = null;
    round.message = `Пара найдена. ${round.matched.length} из ${roundSize}.`;
    this.updateBoard(true, id);
    if (round.matched.length === roundSize) {
      this.showResults();
      this.root.querySelector('[data-pair-summary]').focus({preventScroll: true});
    } else {
      this.root.querySelector(`[data-pair-side="${side}"] [data-pair-card]:enabled`)?.focus({preventScroll: true});
    }
  }

  updateBoard(move, matchedId) {
    const round = this.round;
    const cards = [...this.cards.en, ...this.cards.ru];
    const animate = move && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const before = animate ? cards.map(card => card.getBoundingClientRect()) : [];
    if (move) {
      for (const card of cards) {
        for (const animation of card.getAnimations()) {
          if (!('transitionProperty' in animation)) animation.cancel();
        }
      }
    }

    for (const side of ['en', 'ru']) {
      let nextRow = round.matched.length + 1;
      for (const card of this.cards[side]) {
        const id = card.dataset.pairId;
        const index = round.matched.indexOf(id);
        const selected = round.selected?.id === id && round.selected.side === side;
        card.style.gridRow = index < 0 ? nextRow++ : index + 1;
        const choice = card.querySelector('[data-pair-card]');
        choice.disabled = index >= 0;
        card.dataset.state = index >= 0 ? 'matched'
          : round.wrong?.[side] === id ? 'wrong' : selected ? 'selected' : 'idle';
        if (choice.disabled) choice.removeAttribute('aria-pressed');
        else choice.setAttribute('aria-pressed', String(selected));
      }
    }
    if (animate) {
      const after = cards.map(card => card.getBoundingClientRect());
      cards.forEach((card, index) => {
        const dy = before[index].top - after[index].top;
        const arriving = card.dataset.pairId === matchedId;
        if (!dy && !arriving) return;
        if (arriving) card.style.zIndex = '2';
        const animation = card.animate([
          {transform: `translateY(${dy}px)`},
          {transform: `translateY(${arriving && dy ? '-3px' : '0px'}) scale(${arriving ? 1.022 : 1})`, offset: .83},
          {transform: 'none'}
        ], {duration: arriving ? 510 : 425, easing: 'cubic-bezier(.22,.74,.22,1)'});
        if (arriving) animation.finished.then(
          () => card.style.removeProperty('z-index'),
          () => card.style.removeProperty('z-index')
        );
      });
    }

    const status = this.root.querySelector('[data-pair-status]');
    if (status.textContent !== round.message || round.wrong) status.textContent = round.message;
    this.root.querySelector('[data-pair-count]').textContent = `${round.matched.length}/${roundSize}`;
    this.root.querySelector('[data-pair-points]').textContent = round.points;
  }

  showResults() {
    const round = this.round;
    if (round.matched.length !== roundSize) return;
    this.root.querySelector('.pair-grid').hidden = round.followUp === 'question';
    const target = round.english.find(pair => round.mistakes.has(pair.id));
    let followUp = '';
    if (target && round.followUp === 'offer') {
      followUp = '<button class="btn subtle" type="button" data-pair-follow-up>Попробовать вспомнить слово</button>';
    } else if (target && round.followUp === 'question') {
      followUp = `<form class="pair-question" data-pair-form>
        <label for="pair-answer">Какое слово в этом раунде соответствовало переводу «${escapeHTML(target.translation)}»?</label>
        <input id="pair-answer" class="neo-input" lang="en" value="${escapeHTML(round.answer)}" autocomplete="off" autocapitalize="none" spellcheck="false" required>
        <div><button class="btn primary" type="submit">Проверить</button>
        <button class="btn subtle" type="button" data-pair-skip>Пропустить</button></div>
      </form>`;
    } else if (target && round.followUp === 'checked') {
      const correct = checkAnswer(round.answer, target.answers).correct;
      followUp = `<p tabindex="-1" data-pair-answer-feedback>${correct ? 'Верно' : 'В этой паре было'} <strong lang="en">${escapeHTML(target.word)}</strong>.</p>`;
    }
    this.root.querySelector('[data-pair-results]').innerHTML = `<section class="pair-results">
      <h2 tabindex="-1" data-pair-summary>Раунд завершён</h2>
      <p>С первой попытки <strong>${round.firstTry} из ${roundSize}</strong> · очки <strong>${round.points} из ${roundSize * 2}</strong></p>
      ${followUp}
    </section>`;
  }
}
