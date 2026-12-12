import {lookupWord,sourceURL,WIKI_LICENSE} from './wiktionary.js?v=14';
import {Favorites,deckFavoriteEntry} from './favorites.js?v=38';
import {icon,btn,esc} from './ui.js?v=1';
import * as vocabulary from './vocabulary.js?v=1';

export function createDictionary({store,nav,plan,render,heading,toast}) {
  const $ = selector => document.querySelector(selector);
  const {showModal} = nav;

  const {deck,progress} = plan;
  const emptyFilters = () => ({search:'',module:'',status:'all'});
  let filters = emptyFilters();
  let favorites=new Favorites(null,null);
  const newDictionarySearch=()=>({query:'',status:'idle',results:[],error:'',request:null});
  const dictionary=newDictionarySearch(),overlayDictionary=newDictionarySearch();
  function sourceCredit(entry){
    if(entry.source_revision===null)return `<p class="dictionary-source">Учебная колода · ${esc(entry.source_title)}</p>`;
    return `<p class="dictionary-source">Источник <a href="${esc(sourceURL(entry))}" target="_blank" rel="noopener noreferrer">Викисловарь · ${esc(entry.source_title)}</a> · <a href="${WIKI_LICENSE}" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></p>`;
  }
  function pronunciationHTML(entry){
    const variants=Array.isArray(entry.pronunciations)?entry.pronunciations.filter(v=>v&&typeof v.ipa==='string'&&v.ipa.length<=120).slice(0,4):[];
    return `<div class="dictionary-pronunciation">
      ${variants.length?variants.map(v=>`<p class="dictionary-ipa" lang="en">[${esc(v.ipa)}]</p>`).join(''):`<p class="tiny">${entry.source_revision===null?'Транскрипция недоступна.':entry.pronunciations===null||entry.pronunciations===undefined?'Транскрипция ещё не загружена.':'В статье нет транскрипции.'}</p>`}
    </div>`;
  }
  function resultIdentity(entry){
    return JSON.stringify([entry.word.normalize('NFKC').toLowerCase().trim(),entry.translation.normalize('NFKC').trim()]);
  }
  function savedTranslation(entry){
    const identity=resultIdentity(entry);
    return favorites.rows.find(row=>resultIdentity(row)===identity);
  }
  function entryAction(button,hint,className=''){
    return `<span class="entry-action ${className}">${button}${hint?`<span class="entry-hint" aria-hidden="true">${hint}</span>`:''}</span>`;
  }
  function speechButton(word,{id,className,hint=true}={}){
    const fromDeck=id!==undefined;
    const action=fromDeck?'speak':'dictionary-speak';
    const target=fromDeck?`data-id="${esc(id)}"`:`data-word="${esc(word)}"`;
    const button=btn(icon('sound'),action,'icon-btn',`type="button" ${target} aria-label="Озвучить ${esc(word)}"`);
    return entryAction(button,hint?'Озвучить':'',className);
  }
  function bookmarkButton(entry,{saved,action,target,pending=false}){
    if(!store.user)return '';
    const hint=saved?'Удалить из избранного':'Добавить в избранное';
    const bookmarkIcon=`<svg class="icon" viewBox="0 0 24 24" fill="${saved?'currentColor':'none'}" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/></svg>`;
    const label=`${hint}: ${entry.word} — ${entry.translation}`;
    return entryAction(btn(bookmarkIcon,action,`icon-btn${saved?' favorite-bookmark':''}`,
      `type="button" ${target} aria-label="${esc(label)}" ${pending?'aria-disabled="true"':''}`),hint);
  }
  function dictionaryEntryHeader(entry,{saved,index,pending=false}={}){
    const target=index===undefined?`data-key="${esc(saved?.entry_key||'')}"`:`data-index="${index}"`;
    return `<div class="favorite-entry-header">
      <h2 lang="en" tabindex="-1">${esc(entry.word)}</h2>
      <div class="favorite-entry-actions">
        ${speechButton(entry.word)}
        ${bookmarkButton(entry,{saved,action:index===undefined?'favorite-remove':'favorite-toggle',target,pending})}
      </div>
    </div>`;
  }
  function dictionaryResults(dictionary){
    if(dictionary.status==='loading')return '<p role="status">Ищем в Викисловаре…</p>';
    if(dictionary.status==='error')return `<p role="status">${esc(dictionary.error)}</p>`;
    if(dictionary.status==='empty')return '<p role="status">В английском разделе Викисловаря не найдено подходящих русских значений. Попробуй начальную форму слова или другое написание.</p>';
    if(dictionary.status==='idle')return '<p>Введи английское слово или выражение, чтобы найти русские значения.</p>';
    return `<p role="status">Найдено значений: ${dictionary.results.length}. Выбери нужное.</p>
      ${dictionary.results.map((entry,index)=>{
        const saved=savedTranslation(entry);
        const pending=favorites.pending.has(resultIdentity(entry))||(saved&&favorites.pending.has(saved.entry_key));
        return `<article class="dictionary-entry" data-result="${index}">${dictionaryEntryHeader(entry,{saved,index,pending})}${pronunciationHTML(entry)}<p>${esc(entry.translation)}</p>
          ${sourceCredit(entry)}
          ${store.user?'':'<a href="#auth">Войди, чтобы сохранить это значение</a>'}
        </article>`;
      }).join('')}`;
  }
  function dictionarySearchForm(id,query){
    return `<form id="${id}" role="search" aria-label="Поиск в Викисловаре">
      <label class="field-label" for="${id}-query">Английское слово или выражение</label>
      <div class="dictionary-search"><input id="${id}-query" name="query" class="neo-input" type="search" lang="en" maxlength="80" required autocomplete="off" spellcheck="false" value="${esc(query)}" placeholder="Например, bank"><button class="btn primary" type="submit">Найти перевод</button></div>
      <p class="tiny">Текст запроса отправляется в Викисловарь. Каждое значение можно сохранить отдельно.</p>
    </form>`;
  }
  function dictionaryPanel(id,search){
    return dictionarySearchForm(id,search.query)+`<div class="dictionary-results" data-dictionary-results="${id}" aria-busy="${search.status==='loading'}">${dictionaryResults(search)}</div>`;
  }
  function externalDictionaryPage(){
    return `${heading('Найти перевод','Английские слова и выражения из Викисловаря.')}${vocabulary.dictionaryNavigation(nav.route)}
      <section class="neo dictionary-panel">${dictionaryPanel('dictionary-search-form',dictionary)}</section>`;
  }
  function openDictionaryOverlay(query,opener){
    overlayDictionary.request?.abort();
    Object.assign(overlayDictionary,newDictionarySearch(),{query});
    showModal('Найти перевод',`<div class="dictionary-panel dictionary-overlay">${dictionaryPanel('dictionary-overlay-form',overlayDictionary)}</div>`,true,opener);
    $('#dictionary-overlay-form-query').focus({preventScroll:true});
    if(query)searchDictionary(overlayDictionary,query);
  }
  function favoritesPage(){
    return `${heading('Избранное','Личная коллекция слов и выбранных переводов.')}${vocabulary.dictionaryNavigation(nav.route)}
      <section class="neo dictionary-panel"><p class="favorites-note">Эта коллекция хранится отдельно от учебных колод. Сохранённые слова доступны в твоём аккаунте на других устройствах.</p>
      ${!store.user?'<p><a class="btn primary" href="#auth">Войти в аккаунт</a></p>':
        `<div class="favorites-toolbar"><span>${favorites.loaded?'Сохранено значений: '+favorites.rows.length:'Личное избранное'}</span>${btn(favorites.loading?'Загружаем…':'Обновить','favorites-refresh','subtle',favorites.loading?'disabled':'')}</div>
        ${favorites.error?`<p role="status">${esc(favorites.error)}</p>`:''}
        ${favorites.rows.map(entry=>`<article class="dictionary-entry">
        ${dictionaryEntryHeader(entry,{saved:entry,pending:favorites.pending.has(entry.entry_key)})}
        ${pronunciationHTML(entry)}<p>${esc(entry.translation)}</p>${sourceCredit(entry)}
        ${entry.pronunciations===null||entry.pronunciations===undefined?btn(favorites.pending.has(entry.entry_key)?'Загружаем…':'Загрузить транскрипцию','favorite-pronunciation','subtle',`data-key="${esc(entry.entry_key)}" ${favorites.pending.has(entry.entry_key)?'disabled':''}`):''}</article>`).join('')}
        ${favorites.loaded&&!favorites.rows.length?'<div class="empty-state"><h2>Здесь будут сохранённые слова</h2><p>Добавляй слова из поиска или карточек тренировки.</p><a class="btn primary" href="#dictionary">Найти перевод</a></div>':''}
        ${!favorites.loaded&&!favorites.error?'<p role="status">Загружаем избранное…</p>':''}`}
      </section>`;
  }
  function paintDictionaryResults(){
    for(const panel of document.querySelectorAll('[data-dictionary-results]')){
      const search=panel.closest('.dictionary-overlay')?overlayDictionary:dictionary;
      const active=document.activeElement;
      const focused=panel.contains(active)?active.closest('.dictionary-entry')?.dataset.result:undefined;
      const control=active?.matches('[data-action="favorite-toggle"]')?'[data-action="favorite-toggle"]':
        active?.matches('[data-action="dictionary-speak"]')?'[data-action="dictionary-speak"]':'h2';
      panel.innerHTML=dictionaryResults(search);panel.setAttribute('aria-busy',String(search.status==='loading'));
      if(focused!==undefined)panel.querySelector(`[data-result="${focused}"] ${control}`)?.focus({preventScroll:true});
    }
  }
  async function searchDictionary(dictionary,query){
    dictionary.request?.abort();
    const controller=new AbortController();dictionary.request=controller;
    dictionary.query=query;
    dictionary.status='loading';dictionary.results=[];dictionary.error='';
    paintDictionaryResults();
    const timer=setTimeout(()=>controller.abort(),30000);
    try{
      const entries=await lookupWord(dictionary.query,{signal:controller.signal});
      if(dictionary.request!==controller)return;
      dictionary.results=entries;dictionary.status=entries.length?'found':'empty';
    }catch(error){
      if(dictionary.request!==controller)return;
      dictionary.error=controller.signal.aborted?'Викисловарь долго не отвечает. Повтори поиск.':error instanceof TypeError?'Не удалось подключиться к Викисловарю. Проверь интернет и повтори поиск.':error.message;
      dictionary.status='error';
    }finally{
      clearTimeout(timer);
      if(dictionary.request===controller){dictionary.request=null;paintDictionaryResults();}
    }
  }
  async function refreshFavorites(){
    const target=favorites,pending=target.refresh();
    if(nav.route==='favorites')render();
    await pending;
    if(target!==favorites)return;
    if(nav.route==='favorites')render();
    paintDictionaryResults();paintStudyBookmark();
  }
  function canBookmarkAnsweredTask(session,task){
    return Boolean(session.feedback&&(task?.type==='recall'||task?.type==='gaps'));
  }
  function currentBookmarkWord(){
    const session=store.state?.session;
    if(!session||session.exhausted||nav.route!=='study')return null;
    const task=session.tasks[session.index];
    const id=session.phase==='study'?session.wordIds[session.studyIndex]:
      canBookmarkAnsweredTask(session,task)?task.wordId:null;
    return id?deck().words.find(word=>word.id===id):null;
  }
  function studyBookmark(word){
    if(!store.user)return '';
    const entry=deckFavoriteEntry(word,deck().deck.title),saved=savedTranslation(entry);
    const pending=favorites.pending.has(saved?.entry_key||resultIdentity(entry));
    return bookmarkButton(entry,{saved,pending,action:'study-favorite-toggle',target:`data-id="${esc(word.id)}"`});
  }
  function paintStudyBookmark(){
    const slot=$('[data-study-bookmark]'),word=currentBookmarkWord();
    if(!slot||!word)return;
    const focused=slot.contains(document.activeElement);
    slot.innerHTML=studyBookmark(word);
    if(focused)slot.querySelector('button')?.focus({preventScroll:true});
  }
  function studyCardActions(word,{speech=true,bookmark=false}={}){
    return `<div class="favorite-entry-actions">${speech?speechButton(word.word,{id:word.id}):''}${bookmark&&store.user?`<span data-study-bookmark>${studyBookmark(word)}</span>`:''}</div>`;
  }
  function vocabularyData(){
    return {deck:deck(),events:store.state.events,filters,progress:progress()};
  }

  const handleFavoriteToggle = async (el,action) => {
      const word=action==='study-favorite-toggle'?currentBookmarkWord():null;
      const search=el.closest('.dictionary-overlay')?overlayDictionary:dictionary;
      const entry=action==='favorite-toggle'?search.results[Number(el.dataset.index)]:
        word?.id===el.dataset.id?deckFavoriteEntry(word,deck().deck.title):null;
      if(!entry||!store.user)return;
      const target=favorites,saved=savedTranslation(entry),key=saved?.entry_key||resultIdentity(entry);
      if(target.pending.has(key))return;
      target.pending.add(key);
      el.setAttribute('aria-disabled','true');
      try{
        if(saved)await target.remove(saved.entry_key);
        else await target.add(entry);
        if(target===favorites)toast(saved?'Удалено из избранного':'Добавлено в избранное');
      }finally{
        target.pending.delete(key);
        if(target===favorites&&nav.route==='favorites')render();
        if(target===favorites){paintDictionaryResults();paintStudyBookmark();}
      }
      return;
    };
  const handleClearSearch = (el,action) => {
      filters.search='';
      if(action==='reset-filters'){
        filters.module='';filters.status='all';
        $('#module-filter').value='';$('#status-filter').value='all';
      }
      $('#word-search').value='';
      $('#word-list').innerHTML=vocabulary.wordList(vocabularyData());
      $('#word-search').focus();
      return;
    };
  const actions = {
    'quick-lookup':(el) => { return openDictionaryOverlay('',el); },
    'favorite-pronunciation':async (el) => {
      const target=favorites,row=target.rows.find(r=>r.entry_key===el.dataset.key);
      if(!row||!store.user||target.pending.has(row.entry_key))return;
      target.pending.add(row.entry_key);render();
      try{
        const entries=await lookupWord(row.word,{revision:row.source_revision,signal:AbortSignal.timeout(20000)});
        const original=entries.find(e=>e.translation===row.translation);
        if(!original)throw new Error('Не удалось найти сохранённое значение в исходной статье.');
        await target.addPronunciations(row,original.pronunciations);
        if(target===favorites)toast(original.pronunciations.length?'Произношение сохранено.':'В исходной статье нет транскрипции. Доступна кнопка «Озвучить».');
      }finally{
        target.pending.delete(row.entry_key);
        if(target===favorites&&nav.route==='favorites'){
          render();
          $('#content')?.focus({preventScroll:true});
        }
      }
      return;
    },
    'favorites-refresh':() => { return refreshFavorites(); },
    'favorite-remove':async (el) => {
      const target=favorites,key=el.dataset.key;
      const index=target.rows.findIndex(row=>row.entry_key===key);
      if(index<0||!store.user||target.pending.has(key))return;
      target.pending.add(key);
      el.disabled=true;
      let removed=false;
      try{
        await target.remove(key);
        removed=true;
        if(target===favorites)toast('Удалено из избранного');
      }finally{
        target.pending.delete(key);
        if(target===favorites&&nav.route==='favorites'){
          const shouldRestoreFocus=document.activeElement===el||document.activeElement===document.body;
          render();
          if(shouldRestoreFocus){
            const entries=document.querySelectorAll('.favorite-entry-header');
            const next=entries[Math.min(index,entries.length-1)];
            const focusTarget=removed?next?.querySelector('h2'):next?.querySelector('[data-action="favorite-remove"]');
            (focusTarget||$('[data-action="favorites-refresh"]'))?.focus({preventScroll:true});
          }
        }else if(target===favorites)paintDictionaryResults();
      }
      return;
    },
    'favorite-toggle':handleFavoriteToggle,
    'study-favorite-toggle':handleFavoriteToggle,
    'clear-search':handleClearSearch,
    'reset-filters':handleClearSearch
  };

  function filter(key,value) {
    filters[key] = value;
    $('#word-list').innerHTML = vocabulary.wordList(vocabularyData());
  }
  return {
    actions,entryAction,speechButton,studyCardActions,canBookmarkAnsweredTask,openDictionaryOverlay,
    refreshFavorites,externalDictionaryPage,favoritesPage,
    vocabularyPage:admin => vocabulary.vocabularyPage({data:vocabularyData(),admin,heading}),
    setAccount(user,client) {
      if (favorites.user?.id === user?.id && favorites.client === client) return;
      favorites = new Favorites(client,user);
      if (user) refreshFavorites();
    },
    cancelLookup() {
      overlayDictionary.request?.abort();
      overlayDictionary.request = null;
    },
    search:(formId,value) => searchDictionary(formId==='dictionary-overlay-form'?overlayDictionary:dictionary,value),
    resetFilters() { filters = emptyFilters(); },
    filter,
    updateQuery(id,value) {
      if (id === 'dictionary-search-form-query') dictionary.query = value;
      if (id === 'dictionary-overlay-form-query') overlayDictionary.query = value;
      if (id === 'word-search') filter('search',value);
    }
  };
}
