import {icon,esc as escapeHTML} from './ui.js?v=1';
import {checkAnswer, isPhraseDeck, normalize, shuffle} from './core.js?v=63';

const roundSize = 6;
const translationKeys = text => text.split(/[;,/]/u)
  .map(part => normalize(part).replace(/[.!?…]+$/u,'').replace(/ё/g, 'е').replace(/\s+/g, ' '))
  .filter(Boolean);

function candidates(words) {
  return words.flatMap(word => {
    const translation = word.translations.find(text => text.trim())?.trim();
    if (!translation) return [];
    return [{
      id: word.id, word: word.word, translation, ipa: word.ipa?.trim(),
      answers: [word.word, ...(word.acceptedAnswers || [])],
      meanings: new Set([...word.translations, word.recallPrompt || ''].flatMap(translationKeys))
    }];
  });
}

function fits(group,pair) {
  return group.length < roundSize && group.every(other =>
    normalize(other.word) !== normalize(pair.word) &&
    ![...pair.meanings].some(key=>other.meanings.has(key)));
}

// Distribute repeated meanings across sets before filling free places.
// A bounded number of deterministic orderings keeps large imports responsive.
function pack(pool, count) {
  const groups = Array.from({length:count},()=>[]);
  for (const pair of pool) {
    const group = groups.filter(g=>fits(g,pair))
      .sort((a,b)=>a.length-b.length)[0];
    if (group) group.push(pair);
    if (groups.every(g=>g.length === roundSize)) return groups;
  }
  return [];
}

// Small imports with overlapping translations sometimes require moving an
// earlier choice. Bound the fallback so a pathological deck cannot freeze the UI.
function retryGroups(pool,count) {
  const groups = Array.from({length:count},()=>[]);
  let budget = 12000;
  function place(start,needed) {
    if (!needed) return true;
    for (let i=start;i<=pool.length-needed;i++) {
      if (--budget<0) return false;
      for (const group of groups) {
        if (!fits(group,pool[i])) continue;
        group.push(pool[i]);
        if (place(i+1,needed-1)) return true;
        group.pop();
        if (!group.length) break;
      }
    }
    return false;
  }
  return place(0,count*roundSize) ? groups : [];
}

export function starSets(words) {
  const pool = candidates(words).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const freq = new Map();
  for (const pair of pool) for (const key of pair.meanings) freq.set(key,(freq.get(key)||0)+1);
  const weight = pair => [...pair.meanings].reduce((n,key)=>n+freq.get(key)-1,0);
  for (let n=Math.min(3,Math.floor(pool.length/roundSize)); n; n--) {
    const sets = pack(pool,n);
    if (sets.length) return sets;
    const ranked = [...pool].sort((a,b)=>weight(b)-weight(a));
    const alternate = pack(ranked,n);
    if (alternate.length) return alternate;
    const simple = pack(ranked.reverse(),n);
    if (simple.length) return simple;
    const retried = retryGroups(ranked,n);
    if (retried.length) return retried;
  }
  return [];
}

export function selectPairs(words) {
  return pack(shuffle(candidates(words)),1)[0] || starSets(words)[0] || [];
}

export const stars = correct => Math.max(0,Math.min(3,correct-3));
const rating = n => '★'.repeat(n)+'☆'.repeat(3-n);

// Each attained score is a separate immutable flag. The existing per-setting
// merge unions different scores, so an older or lower result cannot overwrite a best.
function key(deckId,set,score) {
  return 'pairs.v1.'+JSON.stringify([deckId,set.map(p=>p.id).sort(),score]);
}
export function best(settings,deckId,set) {
  for (let n=roundSize;n>=0;n--) if (settings[key(deckId,set,n)] === true) return n;
  return -1;
}
export function record(settings,deckId,set,score) {
  if (score <= best(settings,deckId,set)) return false;
  settings[key(deckId,set,score)] = true;
  return true;
}

function createRound(pairs) {
  const english = shuffle(pairs);
  const russian = shuffle(pairs);
  if (english.every((pair,index) => pair===russian[index])) russian.push(russian.shift());
  return {
    english,russian,matched:[],mistakes:new Set(),selected:null,wrong:null,
    firstTry:0,message:'',followUp:'offer',answer:''
  };
}

export class PairsQuiz {
  constructor(store,speech,speechButton) {
    this.store = store;
    this.speech = speech;
    this.speechButton = speechButton;
    this.playback = 0;
    window.addEventListener('pagehide',()=>{ if (this.root) this.stop(); });
  }

  get scores() {
    return this.sets.map(set=>stars(best(this.store.state.settings,this.deckId,set)));
  }
  get remaining() {
    return this.sets.length<3 ? 0 : Math.max(0,6-this.scores.reduce((a,b)=>a+b,0));
  }
  get listening() { return this.mode === 'audio'; }

  stop() {
    this.playback++;
    clearTimeout(this.timeout);
    window.speechSynthesis?.cancel();
    this.root?.querySelector('[data-playing]')?.removeAttribute('data-playing');
  }
  detach() {
    if (!this.root) return;
    this.stop();
    clearTimeout(this.wrongTimer);
    this.root = null;
  }

  mount(root,{deck,scope}) {
    if (this.deck !== deck || this.scope !== scope) {
      this.deck = deck;
      this.deckId = deck.deck.id;
      this.scope = scope;
      this.sets = starSets(deck.words);
      this.round = null;
      this.mode = 'text';
      this.setIndex = this.sets.length ? 0 : -1;
    }
    this.root = root;
    this.phrases = isPhraseDeck(deck);
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const data = button.dataset;
      if (data.mode) {
        if (data.mode === this.mode) return;
        this.mode = data.mode;
        this.start();
      } else if (data.set !== undefined) {
        this.mode = 'text';
        this.setIndex = Number(data.set);
        this.start();
      } else if (data.replay !== undefined) {
        this.play(Number(data.replay),true);
      } else if (data.retry !== undefined) {
        this.play(this.retry.index,this.retry.review);
      } else if (button.hasAttribute('data-pair-start')) this.start();
      else if (button.hasAttribute('data-pair-card')) this.choose(button.closest('.pair-card'));
      if (button.hasAttribute('data-pair-follow-up')) {
        this.round.followUp = 'question';
        this.showResults();
        root.querySelector('input').focus();
      }
      if (button.hasAttribute('data-pair-skip')) {
        this.round.followUp = 'skipped';
        this.showResults();
        root.querySelector('[data-pair-results] [data-pair-start]').focus();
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

  start({focus=true}={}) {
    this.stop();
    clearTimeout(this.wrongTimer);
    const pool = this.listening && this.remaining ? this.sets[0]
      : this.listening || this.setIndex<0 ? selectPairs(this.deck.words) : this.sets[this.setIndex];
    this.round = pool?.length ? createRound(pool) : null;
    this.render();
    if (focus) {
      const target = this.root.querySelector('[data-pair-card]') || this.root.querySelector('[data-mode][aria-pressed=true]');
      target?.focus({preventScroll:true});
    }
  }

  unlock() {
    const n = this.remaining;
    if (n) return 'До «Пар на слух» ещё '+n+' '+(n===1?'звезда':n<5?'звезды':'звёзд');
    return this.sets.length<3 ? 'Пробный доступ к «Парам на слух»' : 'Пары на слух открыты';
  }

  render() {
    const round = this.round;
    const audio = this.listening;
    const locked = audio && this.remaining>0;
    const scores = this.scores;
    const tabs = `<div class="pair-modes" role="group" aria-label="Режим игры">
      <button type="button" data-mode="text" aria-pressed="${!audio}">Текст</button>
      <button type="button" data-mode="audio" aria-pressed="${audio}">${icon('sound')} На слух</button>
    </div>`;
    if (!round) {
      this.root.innerHTML = tabs+'<p class="pair-empty">В колоде недостаточно карточек с разными переводами. Для раунда нужно шесть. Выбери другую колоду в настройках.</p>';
      return;
    }
    const sets = `<div class="pair-sets" role="group" aria-label="Наборы на звёзды">
      ${scores.map((score,i)=>`<button data-set="${i}" aria-pressed="${!audio && i===this.setIndex}" aria-label="Набор ${i+1}, звёзд ${score} из 3">Набор ${i+1}<span aria-hidden="true">${rating(score)}</span></button>`).join('')}
      <button data-set="-1" aria-pressed="${!audio && this.setIndex<0}">Случайный</button>
    </div>`;
    if (locked) {
      this.root.innerHTML = tabs+`<section class="pair-gate">
        <span class="pair-symbol">${icon('sound')}</span>
        <h2>${this.unlock()}</h2>
        <p>Собери 6 звёзд в этой колоде. Учитывается лучший результат каждого набора.</p>
        <div class="pair-scale">${[4,5,6].map(n=>`<div><strong>${rating(n-3)}</strong>${n} из 6</div>`).join('')}</div>
        <p>Столько пар нужно найти с первой попытки.</p>
        <button class="btn primary" data-set="${scores.indexOf(Math.min(...scores))}">К наборам на звёзды</button>
      </section>`+sets;
      return;
    }
    this.root.innerHTML = tabs + (audio ? '' : sets) + `
      <div class="pair-toolbar">
        <span role="status" data-pair-count></span>
        <button class="btn subtle" type="button" data-pair-start>Перемешать</button>
      </div>
      <p class="pair-hint">${audio?'Выбери динамик, затем перевод. Слушать можно несколько раз.':
        (this.setIndex<0 ? 'Случайный раунд без звёзд' : this.unlock())}
        ${!audio && !this.remaining?'<button class="btn subtle" data-mode="audio">Попробовать</button>':''}</p>
      <div data-pair-results></div>
      <div role="alert" data-play-error></div>
      <div class="pair-grid">
        ${round.english.map((pair,i)=>this.card(pair,'en',i)+this.card(round.russian[i],'ru',i)).join('')}
      </div>
      <p class="sr-only" role="status" data-pair-status></p>`;
    this.cards = {
      en:[...this.root.querySelectorAll('[data-pair-side=en]')],
      ru:[...this.root.querySelectorAll('[data-pair-side=ru]')]
    };
    round.wrong = null;
    this.updateBoard(false);
    this.showResults();
  }

  card(pair,side,i) {
    const english = side==='en';
    const audio = english && this.listening;
    const ipa = english && pair.ipa?.replace(/^\/(.+)\/$|^\[(.+)\]$/u,'$1$2');
    return `<div class="pair-card" data-pair-id="${this.round.english.indexOf(pair)}" data-pair-side="${side}">
      <button type="button" class="pair-choice" data-pair-card
        ${audio?`aria-label="Прослушать карточку ${i+1}"`:`lang="${side}"`}>
        ${audio?icon('sound'):escapeHTML(english?pair.word:pair.translation)}
        ${!audio && ipa?` <span class="pair-ipa">(${escapeHTML(ipa)})</span>`:''}
      </button>
      ${english && !audio?this.speechButton(pair):''}
    </div>`;
  }

  play(index,review=false) {
    this.stop();
    const round = this.round;
    const token = this.playback;
    const error = this.root.querySelector('[data-play-error]');
    error.replaceChildren();
    const card = this.cards.en[index];
    if (!review) {
      round.selected = {id:String(index),side:'en'};
      round.ready = false;
      this.updateBoard(false);
      card.setAttribute('data-playing','');
    }
    const finish = success => {
      if (token !== this.playback) return;
      this.playback++;
      clearTimeout(this.timeout);
      card.removeAttribute('data-playing');
      if (!review) {
        round.ready = success;
        this.updateBoard(false);
      }
      if (!success) {
        this.retry = {index,review};
        error.innerHTML = 'Не удалось воспроизвести. <button class="btn subtle" data-retry>Повторить</button> <button class="btn subtle" data-mode="text">К текстовым парам</button>';
      }
    };
    this.timeout = setTimeout(()=>{
      if (token!==this.playback) return;
      finish(false);
      window.speechSynthesis?.cancel();
    },20000);
    try {
      this.speech.pronounceWord(round.english[index].word,this.deck.deck.pronunciation||'en-GB',
        {ended:()=>finish(true),failed:()=>finish(false)});
    } catch { finish(false); }
  }

  async choose(card) {
    const round = this.round;
    const {pairId: id, pairSide: side} = card.dataset;
    clearTimeout(this.wrongTimer);
    round.wrong = null;
    if (this.listening && side==='en') return this.play(Number(id));
    if (this.listening && !round.ready) return;
    const first = round.selected;
    if (!first || first.side === side) {
      round.selected = first?.id === id ? null : {id, side};
      this.updateBoard(false);
      return;
    }

    if (first.id !== id) {
      round.wrong = {en: side === 'en' ? id : first.id, ru: side === 'ru' ? id : first.id};
      round.mistakes.add(round.wrong.en);
      round.message = 'Эти карточки не подходят друг другу. Попробуй ещё раз.';
      this.updateBoard(false);
      this.wrongTimer = setTimeout(() => {
        round.wrong = null;
        if (this.round === round && this.root?.isConnected) this.updateBoard(false);
      }, 750);
      return;
    }

    const missed = round.mistakes.has(id);
    round.ready = false;
    round.firstTry += missed ? 0 : 1;
    round.matched.push(id);
    round.selected = null;
    round.message = `Пара найдена. ${round.matched.length} из ${roundSize}.`;
    this.updateBoard(true, id);
    if (round.matched.length === roundSize) {
      if (!this.listening && this.setIndex>=0 &&
          record(this.store.state.settings,this.deckId,this.sets[this.setIndex],round.firstTry)) {
        await this.store.save();
        if (!this.root || this.round !== round) return;
      }
      this.render();
      this.root.querySelector('[data-pair-summary]').focus();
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
        choice.disabled = index >= 0 || (this.listening && side==='ru' && !round.ready);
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
    this.root.querySelector('[data-pair-count]').textContent = `Найдено ${round.matched.length} из ${roundSize} пар`;
  }

  showResults() {
    const round = this.round;
    if (round.matched.length !== roundSize) return;
    this.root.querySelector('.pair-toolbar').hidden = true;
    this.root.querySelector('.pair-hint').hidden = true;
    this.root.querySelector('.pair-grid').hidden = this.listening || round.followUp === 'question';
    const target = round.english.find((_,i) => round.mistakes.has(String(i)));
    let followUp = '';
    if (target && round.followUp === 'offer') {
      followUp = '<button class="btn subtle" type="button" data-pair-follow-up>Попробовать вспомнить '+(this.phrases?'фразу':'слово')+'</button>';
    } else if (target && round.followUp === 'question') {
      followUp = `<form class="pair-question" data-pair-form>
        <label for="pair-answer">${this.phrases?'Какая фраза':'Какое слово'} в этом раунде соответствовало переводу «${escapeHTML(target.translation)}»?</label>
        <input id="pair-answer" class="neo-input" lang="en" value="${escapeHTML(round.answer)}" autocomplete="off" autocapitalize="none" spellcheck="false" required>
        <div><button class="btn primary" type="submit">Проверить</button>
        <button class="btn subtle" type="button" data-pair-skip>Пропустить</button></div>
      </form>`;
    } else if (target && round.followUp === 'checked') {
      const correct = checkAnswer(round.answer, target.answers, this.phrases).correct;
      followUp = `<p tabindex="-1" data-pair-answer-feedback>${correct ? 'Верно' : 'В этой паре было'} <strong lang="en">${escapeHTML(target.word)}</strong>.</p>`;
    }
    const ranked = !this.listening && this.setIndex>=0;
    const review = this.listening && target ? `<h3>Стоит переслушать</h3>
      ${[...round.mistakes].map(id=>{
        const pair = round.english[id];
        return `<div class="pair-review"><div><strong lang="en">${escapeHTML(pair.word)}</strong>
          <p>${escapeHTML(pair.translation)}</p></div>
          <button class="btn subtle" data-replay="${id}">${icon('sound')} Послушать</button></div>`;
      }).join('')}` : '';
    this.root.querySelector('[data-pair-results]').innerHTML = `<section class="pair-results">
      <h2 tabindex="-1" data-pair-summary>Все 6 пар найдены · ${round.firstTry} с первой попытки${ranked?' · '+rating(stars(round.firstTry)):''}</h2>
      ${!this.listening?`<p>${this.unlock()}</p>`:''}
      ${this.listening?review:followUp}
      <div class="pair-actions">
        <button class="btn primary" data-pair-start>Сыграть ещё</button>
        ${this.listening?'<button class="btn subtle" data-mode="text">К текстовым парам</button>':
          !this.remaining?'<button class="btn subtle" data-mode="audio">Попробовать</button>':''}
      </div>
    </section>`;
  }
}
