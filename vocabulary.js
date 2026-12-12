import {isPhraseDeck,normalize} from './core.js?v=63';
import {badge,btn,day,esc,icon} from './ui.js?v=1';

export function dictionaryNavigation(route){
  return `<nav class="dictionary-navigation" aria-label="Разделы словаря">${[['vocabulary','Поиск по колоде'],['dictionary','Найти перевод'],['favorites','Избранное']].map(([path,title])=>`<a href="#${path}"${route===path?' aria-current="page"':''}>${title}</a>`).join('')}</nav>`;
}

export function vocabularyPage({data,admin,heading}){
  const {deck,filters} = data;
  const phrases = isPhraseDeck(deck);
  return `${heading('Твой словарь',phrases?'Фразы, к которым всегда можно вернуться.':'Слова, к которым всегда можно вернуться.',admin?btn(icon('upload')+' Загрузить колоду','import','subtle'):'')}${dictionaryNavigation('vocabulary')}
  <section class="neo vocabulary-panel">
    <div class="vocabulary-toolbar">
      <label class="search-field">${icon('search')}<input id="word-search" type="search" placeholder="${phrases?'Фраза или перевод…':'Слово или перевод…'}" value="${esc(filters.search)}" aria-label="Поиск по колоде"></label>${btn('Очистить поиск','clear-search','text-btn')}
      <select id="module-filter" class="neo-select" aria-label="Фильтр по модулю">
        <option value="">Все модули</option>${[...new Set(deck.words.map(w=>w.module))].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${String(n)===filters.module?'selected':''}>${day(n)}</option>`).join('')}
      </select>
      <select id="status-filter" class="neo-select" aria-label="Статус изучения">${[['all',phrases?'Все фразы':'Все слова'],['new','Не изучены'],['learned','Изучены'],['known','Уже знаю'],['hard','С ошибками']].map(([v,t])=>`<option value="${v}" ${v===filters.status?'selected':''}>${t}</option>`).join('')}
      </select></div>
    <div class="table-head"><span>${phrases?'ФРАЗА':'СЛОВО'}</span><span>ПЕРЕВОД</span><span>МОДУЛЬ</span><span>СТАТУС</span></div>
    <div id="word-list">${wordList(data)}</div>
  </section>`;
}


function wordRow(word,progress) {
  const {id} = word;
  const known = progress.known.has(id);
  const stage = progress.wordProgress[id].stage;
  const hard = progress.difficult[id];
  const label = known ? 'Уже знаю' : hard ? 'Требует внимания' :
    stage === 5 ? 'Цикл завершён' : stage >= 0 ? 'На повторении' : 'Новое';
  const tone = known || stage >= 0 ? 'success' : hard ? 'warning' : 'muted';
  return `<button class="word-row" data-action="word" data-id="${esc(id)}">
    <span><strong>${esc(word.word)}</strong><small>${esc(word.ipa)}</small></span>
    <span>${esc(word.translations.join('; '))}</span>
    <span class="word-module">${day(word.module)}</span>
    <span>${badge(label,tone)}</span>
  </button>`;
}

export function wordList({deck,events,filters,progress:p}){
  const term = normalize(filters.search);
  const errorIds = new Set(events
    .filter(e => e.deckId === deck.deck.id && e.type === 'attempt' && !e.correct)
    .map(e => e.wordId));
  const words = deck.words.filter(word => {
    if (term && !normalize(word.word+' '+word.translations.join(' ')).includes(term)) return false;
    if (filters.module && String(word.module) !== filters.module) return false;
    const known = p.known.has(word.id);
    switch (filters.status) {
      case 'all': return true;
      case 'new': return !known && p.wordProgress[word.id].stage < 0;
      case 'learned': return known || p.wordProgress[word.id].stage >= 0;
      case 'known': return known;
      case 'hard': return !known && errorIds.has(word.id);
      default: return false;
    }
  });
  return `<div class="list-count">Найдено ${words.length} из ${deck.words.length} ${isPhraseDeck(deck)?'фраз':'слов'}${words.length>150?' · показаны первые 150, уточни поиск':''}</div>${words.slice(0,150).map(word => wordRow(word,p)).join('')||'<div class="empty-state"><h3>Таких слов пока нет</h3><p>Попробуй другой запрос или измени фильтры.</p><button class="btn subtle" data-action="reset-filters">Сбросить фильтры</button></div>'}`;
}
