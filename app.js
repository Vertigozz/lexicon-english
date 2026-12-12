import {phraseAnswerVariants} from './phrase-answer-variants.js?v=2';
import {createVoiceInput} from './spoken-phrases.js?v=4';
import {lookupWord,searchWord,sourceURL,WIKI_LICENSE} from './wiktionary.js?v=14';
import {Favorites,deckFavoriteEntry} from './favorites.js?v=38';
import {SharedDecks,installSharedDecks} from './shared-decks.js?v=63';
import {normalize,normalizeAnswer,isPhraseDeck,uid,localDate,addDays,checkAnswer,shuffle,makeEvent,appendEvent,derive,reviewQueue,nextModule,selectContext,validatePackage,mergePackage,validateBackup,learningTotals} from './core.js?v=63';
import {openStorage,readState,writeState} from './storage.js?v=2';
import {starter} from './data/seed.js';
import {stampState,mergeStates} from './sync-state.js?v=2';
import {mergeSavedState} from './session-draft.js?v=2';
import {setWordKnown,reconcileKnownSession,sessionScores} from './known.js?v=1';
import {practiceAnswers,rememberPracticeDraft,selectPracticeTask,nextUnansweredTask} from './study-navigation.js?v=40';
import {CloudSync,configured} from './cloud.js?v=64';
import {accountPanel,statusText,cloudTimeText} from './account-panel.js?v=53';
import {AuthScreen} from './auth-screen.js?v=36';
import {CATALOG_ID,PHRASE_CATALOG_ID,SPOKEN_CATALOG_ID,CATALOG_URL,PHRASE_CATALOG_URL,SPOKEN_CATALOG_URL,installSpokenCatalog,installCatalog,installPhraseCatalog,finishPendingCatalogActivation} from './catalog.js?v=64';
import {copy,contextSources,courseSourcesHTML,phraseSourcesHTML} from './credits.js?v=64';
import {cloudConfig} from './cloud-config.js';
import {speakingConfig} from './speaking-config.js';
import {PairsQuiz} from './pairs.js?v=63';
const pairsQuiz = new PairsQuiz(word => speechButton(word.word,{id:word.id,className:'pair-speech',hint:false}));
let speakingView, unmountSpeaking, speakingAccount;
let bundledCatalog,bundledPhrases,bundledSpoken,cloud,accountUser=null,scope='guest',lastSaved=null,guestAvailable=false;
const cloudStatus={mode:'guest',at:null,error:'',saving:false,localError:false};
let deviceId;try{deviceId=localStorage.getItem('lexicon-device-id')||crypto.randomUUID();localStorage.setItem('lexicon-device-id',deviceId);}catch{deviceId=crypto.randomUUID();}

const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shapes={microphone:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6"/>',stopRecording:'<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',cat:'<path d="M4.6 10V4.2l5 3.2a9 9 0 0 1 4.8 0l5-3.2V10c1.1 1.4 1.6 2.8 1.6 4.5 0 3.9-3.6 6.3-9 6.3s-9-2.4-9-6.3c0-1.7.5-3.1 1.6-4.5Z"/><path d="M7.1 12.9q1.2-1.5 2.4 0m5 0q1.2-1.5 2.4 0M11 15l1 1 1-1m-1 1q-1 2-2.5.8m2.5-.8q1 2 2.5.8M4.6 14.5l1.5.4m12 .1 1.4-.5"/>',pairs:'<rect x="3" y="5" width="7" height="14" rx="2"/><rect x="14" y="5" width="7" height="14" rx="2"/><path d="M10 12h4"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h1m6 0h1"/>',map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',chart:'<path d="M4 3v17h17M8 15v-4m5 4V7m5 8V4"/>',settings:'<path d="M10.19 4.72L10.66 2.49L13.34 2.49L13.81 4.72L15.86 5.57L17.78 4.33L19.67 6.22L18.43 8.14L19.28 10.19L21.51 10.66L21.51 13.34L19.28 13.81L18.43 15.86L19.67 17.78L17.78 19.67L15.86 18.43L13.81 19.28L13.34 21.51L10.66 21.51L10.19 19.28L8.14 18.43L6.22 19.67L4.33 17.78L5.57 15.86L4.72 13.81L2.49 13.34L2.49 10.66L4.72 10.19L5.57 8.14L4.33 6.22L6.22 4.33L8.14 5.57Z"/><circle cx="12" cy="12" r="3"/>',user:'<circle cx="12" cy="8" r="3.25"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',chevron:'<path d="m9 5 7 7-7 7"/>',check:'<path d="m5 12 4 4L19 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',repeat:'<path d="M20 7H6l3-3M4 17h14l-3 3M20 7v5M4 17v-5"/>',plus:'<path d="M12 5v14M5 12h14"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',download:'<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',sound:'<path d="m11 4-6 5H2v6h3l6 5V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',moon:'<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',bell:'<path d="M5 16V9a7 7 0 0 1 14 0v7l2 2H3l2-2Zm4 5h6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',flag:'<path d="M5 22V3c5-4 9 4 15 0v11c-6 4-10-4-15 0"/>',spark:'<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>',leaf:'<path d="M20 3C7 1 2 8 5 15c5 9 17 2 15-12ZM4 21 16 9"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',flame:'<path d="M12 2c1 6 7 7 7 13a7 7 0 0 1-14 0c0-3 1-5 3-7 0 4 2 4 2 4 2-3 3-6 2-10Z"/>'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]||shapes.book}</svg>`;
const day=n=>`Day ${String(n).padStart(3,'0')}`;
const btn=(label,action,cls='',extra='')=>`<button class="btn ${cls}" data-action="${action}" ${extra}>${label}</button>`;
const badge=(text,type='')=>`<span class="badge ${type}">${text}</span>`;
let sharedDecks,catalogError='',catalogRefreshing=false;
let favorites=new Favorites(null,null);
const newDictionarySearch=()=>({query:'',status:'idle',results:[],error:'',request:null});
const dictionary=newDictionarySearch(),overlayDictionary=newDictionarySearch();
const dictionaryRoutes=['vocabulary','dictionary','favorites'];
function dictionaryNavigation(){
  return `<nav class="dictionary-navigation" aria-label="Разделы словаря">${[['vocabulary','Поиск по колоде'],['dictionary','Найти перевод'],['favorites','Избранное']].map(([path,title])=>`<a href="#${path}"${route===path?' aria-current="page"':''}>${title}</a>`).join('')}</nav>`;
}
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
const voicePreferenceKey='lexicon-speech-voice';
let preferredVoiceURI='';
try{preferredVoiceURI=localStorage.getItem(voicePreferenceKey)||'';}catch{}

function englishVoices(){
  return (window.speechSynthesis?.getVoices()||[]).filter(voice=>/^en(?:[-_]|$)/i.test(voice.lang));
}
function updateVoiceSelector(){
  const select=$('#speech-voice'),status=$('#speech-voice-status');
  if(!select)return;
  const voices=englishVoices();
  select.replaceChildren(new Option('Автоматически', ''));
  for(const voice of voices)select.add(new Option(`${voice.name} · ${voice.lang}`,voice.voiceURI));
  const missing=preferredVoiceURI&&!voices.some(voice=>voice.voiceURI===preferredVoiceURI);
  if(missing){
    const option=new Option('Сохранённый голос недоступен',preferredVoiceURI);
    option.disabled=true;
    select.add(option);
  }
  select.value=preferredVoiceURI;
  select.disabled=!window.speechSynthesis||(!voices.length&&!missing);
  $('#preview-speech-voice').disabled=!window.speechSynthesis;
  status.textContent=!window.speechSynthesis?'В этом браузере озвучка недоступна.':
    missing?'Пока используется автоматический голос.':
    voices.length?'':'Браузер пока не предоставил список английских голосов.';
}
function setVoicePreference(uri){
  preferredVoiceURI=uri;
  try{
    if(uri)localStorage.setItem(voicePreferenceKey,uri);
    else localStorage.removeItem(voicePreferenceKey);
  }catch{}
  updateVoiceSelector();
}
window.speechSynthesis?.addEventListener('voiceschanged',updateVoiceSelector);

function pronounceWord(word,language='en-GB',{preview=false}={}){
  if(!preview&&!state.settings.sound)return toast('Включи произношение в настройках.');
  if(!('speechSynthesis' in window))return toast('Этот браузер не поддерживает озвучку.');
  answerVoice.cancel();
  speechSynthesis.cancel();
  const voice=preferredVoiceURI?englishVoices().find(option=>option.voiceURI===preferredVoiceURI):null;
  const utterance=new SpeechSynthesisUtterance(word);
  if(voice)utterance.voice=voice;
  utterance.lang=voice?.lang||language;
  utterance.rate=.85;
  utterance.onerror=event=>{
    if(event.error!=='canceled'&&event.error!=='interrupted')toast('Английский голос недоступен. Проверь настройки устройства.');
  };
  speechSynthesis.speak(utterance);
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
  if(!accountUser)return '';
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
        ${accountUser?'':'<a href="#auth">Войди, чтобы сохранить это значение</a>'}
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
  return `${heading('Найти перевод','Английские слова и выражения из Викисловаря.')}${dictionaryNavigation()}
    <section class="neo dictionary-panel">${dictionaryPanel('dictionary-search-form',dictionary)}</section>`;
}
function openDictionaryOverlay(query,opener){
  overlayDictionary.request?.abort();
  Object.assign(overlayDictionary,newDictionarySearch(),{query});
  showModal('Найти перевод',`<div class="dictionary-panel dictionary-overlay">${dictionaryPanel('dictionary-overlay-form',overlayDictionary)}</div>`,true);
  modalOpener=opener;
  $('#dictionary-overlay-form-query').focus({preventScroll:true});
  if(query)searchDictionary(overlayDictionary,query);
}
function favoritesPage(){
  return `${heading('Избранное','Личная коллекция слов и выбранных переводов.')}${dictionaryNavigation()}
    <section class="neo dictionary-panel"><p class="favorites-note">Эта коллекция хранится отдельно от учебных колод. Сохранённые слова доступны в твоём аккаунте на других устройствах.</p>
    ${!accountUser?'<p><a class="btn primary" href="#auth">Войти в аккаунт</a></p>':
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
  if(route==='favorites')render();
  await pending;
  if(target!==favorites)return;
  if(route==='favorites')render();
  paintDictionaryResults();paintStudyBookmark();
}
function canBookmarkAnsweredTask(session,task){
  return Boolean(session.feedback&&(task?.type==='recall'||task?.type==='gaps'));
}
function currentBookmarkWord(){
  const session=state?.session;
  if(!session||session.exhausted||route!=='study')return null;
  const task=session.tasks[session.index];
  const id=session.phase==='study'?session.wordIds[session.studyIndex]:
    canBookmarkAnsweredTask(session,task)?task.wordId:null;
  return id?deck().words.find(word=>word.id===id):null;
}
function studyBookmark(word){
  if(!accountUser)return '';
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
  return `<div class="favorite-entry-actions">${speech?speechButton(word.word,{id:word.id}):''}${bookmark&&accountUser?`<span data-study-bookmark>${studyBookmark(word)}</span>`:''}</div>`;
}
const authHash=new URLSearchParams(location.hash.slice(1)),authQuery=new URLSearchParams(location.search);
const emailLinkError=authHash.has('error_code')||authQuery.has('error_code');
const emailConfirmed=authHash.get('type')==='signup'&&authHash.has('access_token');
const recoveryLink=authHash.get('type')==='recovery'||authQuery.has('reset-password');
function pageRoute(){
  if(location.hash==='#say-it')history.replaceState(null,'','#dashboard');
  return location.hash.slice(1)||'dashboard';
}
let state,route=emailConfirmed||emailLinkError||recoveryLink?'dashboard':pageRoute(),storageError='',filters={search:'',module:'',status:'all'},pendingImport=null,saveTimer,toastTimer;
const authSession = {
  read(key) { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } },
  write(key, value) { try { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); } catch {} }
};
const guestKey = 'lexicon-guest-mode';
const recoveryKey = 'lexicon-recovering-user';
let guestMode = authSession.read(guestKey) === '1';
let recoveryUser = authSession.read(recoveryKey);
let guestReady;
let authReady = false;
let authStartupFailed = false;
const authScreen = new AuthScreen({
  client: () => cloud?.client && !authStartupFailed ? cloud : null,
  emailsEnabled: cloudConfig.emailsConfigured,
  refresh: render,
  async continueAsGuest() {
    authScreen.notify('Готовим твоё учебное пространство…');
    await guestReady;
    if (accountUser || guestMode && route !== 'auth' && route !== 'profile') return;
    authScreen.notify('');
    guestMode = true;
    authSession.write(guestKey, '1');
    navigate(route === 'auth' || route === 'profile' ? 'dashboard' : route);
    $('#content')?.focus({preventScroll:true});
    if(route==='study' && !state.session?.feedback) requestAnimationFrame(() => $('#answer')?.focus());
  },
  async toggleTheme() { await guestReady; return actions('theme'); },
  passwordUpdated() {
    recoveryUser = '';
    authSession.write(recoveryKey, '');
    history.replaceState(null, '', location.pathname + '#dashboard');
    route = 'dashboard';
    render();
    toast('Пароль обновлён.');
  }
});
const deck=()=>state.decks.find(d=>d.deck.id===state.activeDeckId);
const phrases=()=>isPhraseDeck(deck());
const deckUnit=()=>phrases()?'фраз':'слов';
const learnedLabel=()=>phrases()?'Изучено фраз':'Изучено слов';
const difficultLabel=()=>phrases()?'Сложные фразы':'Сложные слова';
const today=()=>localDate(state.settings.timeZone);
let progressCache;
function learningPlan() {
  const active = deck();
  if (!progressCache || progressCache.deck !== active || progressCache.events !== state.events ||
      progressCache.length !== state.events.length) {
    const modules = new Map();
    for (const word of active.words) {
      if (!modules.has(word.module)) modules.set(word.module, []);
      modules.get(word.module).push(word);
    }
    for (const words of modules.values()) words.sort((a,b) => a.position - b.position);
    progressCache = {
      deck:active, events:state.events, length:state.events.length, modules,
      value:derive(state), reviews:new Map()
    };
  }
  return progressCache;
}
const progress = () => learningPlan().value;
function plannedModule() {
  const plan = learningPlan();
  if (plan.next === undefined) plan.next = nextModule(state);
  return plan.next;
}
function plannedReviews(date = today()) {
  const {reviews} = learningPlan();
  if (!reviews.has(date)) reviews.set(date, reviewQueue(state,date));
  return reviews.get(date);
}
const finalAvailable=()=>deck().words.length>=1000&&new Set(deck().words.map(w=>w.module)).size>=100&&deck().words.every(w=>progress().known.has(w.id)||progress().wordProgress[w.id]?.stage===5)&&!Object.keys(progress().difficult).length;
const courseComplete=()=>finalAvailable()&&progress().sessions.some(e=>e.kind==='final'&&e.success);
const fmt=(d,long=false)=>d?new Intl.DateTimeFormat('ru',{day:'numeric',month:long?'long':'short',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`)):'—';
const wordsOf = n => learningPlan().modules.get(n) ?? [];
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3800);}
function paintCloudStatus(){
  const label=statusText(cloudStatus,accountUser);if($('#save-state'))$('#save-state').textContent=label;
  if($('#result-save-state'))$('#result-save-state').textContent=label;
  document.querySelectorAll('[data-cloud-detail]').forEach(el=>el.textContent=label);
  document.querySelectorAll('[data-cloud-time]').forEach(el=>el.textContent=cloudTimeText('Облачная копия обновлена',cloudStatus.at));
  document.querySelectorAll('[data-cloud-checked]').forEach(el=>el.textContent=cloudTimeText('Последняя ручная синхронизация',cloudStatus.checkedAt));
  document.querySelectorAll('[data-cloud-error]').forEach(el=>{el.hidden=cloudStatus.mode!=='error';el.textContent=cloudStatus.error;});
}
function applySaved(saved){
  const input=$('#answer');
  const draft=input?{sessionId:input.dataset.sessionId,index:Number(input.dataset.taskIndex),phase:input.dataset.phase,taskId:input.dataset.taskId,value:input.value,enabled:!input.disabled}:null;
  state=mergeSavedState(state,saved,draft);
}
async function save(schedule=true){
  clearTimeout(saveTimer);saveTimer=null;
  const targetScope=scope;cloudStatus.saving=true;paintCloudStatus();
  stampState(state,lastSaved,deviceId);lastSaved=structuredClone(state);
  try{const saved=await writeState(state,targetScope);if(scope!==targetScope)return true;applySaved(saved);cloudStatus.localError=false;storageError='';if(schedule)cloud?.schedule();return true;}
  catch{cloudStatus.localError=true;storageError='Не удалось сохранить данные. Экспортируй резервную копию и освободи место в браузере.';toast(storageError);return false;}
  finally{cloudStatus.saving=false;paintCloudStatus();}
}
function showPasswordReset(){if($('#new-password-form'))return;showModal('Новый пароль','<form id="new-password-form"><label class="field-label" for="new-password">Новый пароль · минимум 8 символов</label><input id="new-password" class="neo-input full" type="password" autocomplete="new-password" minlength="8" required><button class="btn primary" type="submit">Сохранить пароль</button><p id="auth-message" role="status"></p></form>');}
function beginRecovery(user) {
  recoveryUser = user.id;
  authSession.write(recoveryKey, recoveryUser);
  if(accountUser?.id===user.id)render();
}
async function startCloud(){
  cloud=new CloudSync({catalog:()=>bundledCatalog,read:readState,write:writeState,recovery:beginRecovery,
    status:(mode,at,error)=>{Object.assign(cloudStatus,{mode,at:at||cloudStatus.at,error:error||''});paintCloudStatus();},
    changed:async saved=>{if(scope!==cloud.user?.id)return;const before=JSON.stringify(state.session);applySaved(saved);lastSaved=structuredClone(saved);if(route!=='study'||before!==JSON.stringify(state.session))render();},
    account:async user=>{
      const nextScope=user?.id||'guest';
      if (speakingView && speakingAccount !== user?.id) clearSpeaking();
      if(nextScope!==scope){
        await guestReady;
        if(!await save(false))throw new Error('Сначала сохрани локальные результаты в резервную копию.');
        const next=await readState(nextScope);
        // Only the original built-in course can be used to unpack cloud references.
        if(user)await loadCourses(next, true);
        scope=nextScope;state=next||{version:1,activeDeckId:(bundledCatalog||starter).deck.id,decks:[structuredClone(bundledCatalog||starter)],events:[],settings:{timeZone:'Europe/Moscow',reminder:'19:00',theme:'light',sound:true},session:null};
        lastSaved=state.sync?structuredClone(state):null;
        addBundledPhrases();
        await save(false);if(route==='study'){route='dashboard';location.hash='dashboard';}
        try{localStorage.removeItem('lexicon-draft');}catch{}
      }
      accountUser=user;
      if(recoveryUser && recoveryUser!==user?.id){
        recoveryUser='';
        authSession.write(recoveryKey,'');
      }
      if(user){
        guestMode=false;
        authSession.write(guestKey,'');
        if(route==='auth'){
          route='dashboard';
          history.replaceState(null,'',location.pathname+'#dashboard');
        }
      }
      if(favorites.user?.id!==user?.id||favorites.client!==cloud.client){
        favorites=new Favorites(cloud.client,user);
        if(user)refreshFavorites();
      }
      if(cloud?.client)sharedDecks=new SharedDecks(cloud.client);
      cloudStatus.at=null;cloudStatus.checkedAt=null;cloudStatus.error='';
      const guest=user ? await readState('guest') : state;guestAvailable=Boolean(guest?.events.some(e=>['attempt','session_completed'].includes(e.type))||guest?.session);
      closeModal();render();
      if(user)refreshDecks();
    }
  });
  try{await cloud.start();}catch{
    authStartupFailed=true;
    cloudStatus.mode='error';cloudStatus.error='Не удалось подключить аккаунт. Локальные результаты сохранены.';
    console.warn('Lexicon: authorization initialization failed');
    paintCloudStatus();
  }
  if(guestMode)await guestReady;
  authReady=true;
  if(!authStartupFailed&&(emailConfirmed||emailLinkError||recoveryLink)){
    if(!accountUser)route='auth';
    history.replaceState(null,'',location.pathname+'#'+route);
    if(emailLinkError || (recoveryLink && recoveryUser!==accountUser?.id)){
      const message='Ссылка недействительна или устарела. Запроси новую.';
      if(accountUser)toast(message);
      else authScreen.message=message;
    }else if(emailConfirmed){
      if(accountUser)toast('Почта подтверждена.');
      else authScreen.message='Войди с почтой и паролем от своего аккаунта.';
    }
  }
  render();
}
async function refreshDecks(redraw=true){
 if(!sharedDecks||catalogRefreshing)return;
 catalogRefreshing=true;
 const status=$('#catalog-status');
 if(redraw&&status){status.hidden=false;status.textContent='Обновляем каталог…';}
 const owner=accountUser?.id,before=JSON.stringify([state.decks,sharedDecks.admin,catalogError]);
 try{await sharedDecks.refresh(accountUser);if(owner!==accountUser?.id)return;installSharedDecks(state,sharedDecks.rows);progressCache=null;await save(false);catalogError='';}
 catch(e){catalogError='Каталог недоступен. Сохранённые колоды доступны офлайн. '+e.message;}
 finally{
   catalogRefreshing=false;
   if(redraw&&before!==JSON.stringify([state.decks,sharedDecks.admin,catalogError]))render();
   if(redraw&&owner===accountUser?.id){
     const message=$('#catalog-status');
     if(message){message.hidden=false;message.textContent=catalogError||'Каталог обновлён.';}
   }
 }
}
const formatCount=value=>new Intl.NumberFormat('ru-RU').format(value);
function deckLabel(d){
  const count=formatCount(d.words.length);
  const title=d.deck.title.replace(/\s*·\s*[\d\s]+\s+слов$/u,'');
  return `${title} · ${count} ${isPhraseDeck(d)?'фраз':'слов'}`;
}
function deckOptions(){
  return state.decks.map(d=>`<option value="${esc(d.deck.id)}" ${d.deck.id===state.activeDeckId?'selected':''}>${esc(deckLabel(d))}</option>`).join('');
}
function deckCatalogControls(){
  return `<div class="button-row">${accountUser?
    btn('Обновить каталог','refresh-decks','subtle')+(sharedDecks?.admin?btn('Переименовать колоду','rename-deck','subtle'):''):
    '<a class="btn subtle" href="#auth">Войти в общий каталог</a>'}</div>
    <small id="catalog-status" role="status" ${catalogError?'':'hidden'}>${esc(catalogError)}</small>
  `;
}
function authMessage(message){const el=$('#auth-message');if(el)el.textContent=message;else toast(message);}
async function cloudAction(action,button){
  if(!configured||!cloud?.client){toast('Облачное сохранение ещё не подключено.');return;}
  if(action==='cloud-password'){showPasswordReset();return;}
  if(button)button.disabled=true;
  try{
    if(action==='cloud-sync'){
      const userId=accountUser?.id;
      authMessage('');
      if(await save(false)&&accountUser?.id===userId&&await cloud.sync(true)&&accountUser?.id===userId){
        cloudStatus.checkedAt=new Date().toISOString();
        paintCloudStatus();
        authMessage('Синхронизация завершена.');
      }
    }
    if(action==='cloud-logout'){if(await save(false)){await cloud.logout();toast('Сеанс завершён. Облачный прогресс сохранён в аккаунте.');}}
    if(action==='cloud-import-guest'){
      const guest=await readState('guest');if(!guest||!accountUser)return;
      state=mergeStates(state,guest);if(!await save())return;
      await cloud.sync(true);guestAvailable=false;render();toast('Локальный и облачный прогресс объединены.');
    }
  }catch(error){
    const messages={'Invalid login credentials':'Проверь почту и пароль.','Email not confirmed':'Подтверди адрес по ссылке из письма.','User already registered':'Такой аккаунт уже есть. Нажми «Войти».','Email rate limit exceeded':'Слишком много писем. Попробуй позже.'};
    authMessage(messages[error.message]||'Не удалось подключиться. '+error.message);
  }finally{if(button?.isConnected)button.disabled=false;}
}
function log(type,data){appendEvent(state,makeEvent(state,type,data));}
function navigate(next){route=next;location.hash=next;render();window.scrollTo({top:0,behavior:'instant'});}
function stats(){const p=progress(),ms=Object.values(p.modules),q=plannedReviews(),learned=ms.filter(m=>m.covered).length;return {p,ms,q,learned,...learningTotals(state,p),mastered:ms.filter(m=>m.stage===5).length,hard:Object.values(p.difficult),due:q.filter(m=>m.nextDate===today()).length,overdue:q.filter(m=>m.nextDate<today()).length};}
function sidebar(){const nav=[['dashboard','grid','Обзор'],['today','calendar','Сегодня'],['vocabulary','book','Словарь'],['roadmap','map','Карта'],['statistics','chart','Статистика']];nav.push(['pairs','pairs','Найти пары']);const q=plannedReviews().length;
  if (speakingConfig.enabled) nav.push(['speaking','sound','Разговорная практика']);
  return `<aside class="sidebar"><a href="#dashboard" class="brand" aria-label="Lexicon, главная"><span class="brand-mark">${icon('book')}</span>lexicon<span class="brand-dot">.</span></a><div class="sidebar-label">ТВОЁ УЧЕБНОЕ ПРОСТРАНСТВО</div><nav aria-label="Главная навигация">${nav.map(([r,i,t])=>`<a href="#${r}" ${r==='pairs'?`aria-label="${t}"`:''} class="nav-item ${r==='speaking'?'speaking-nav':''} ${(route===r||r==='vocabulary'&&dictionaryRoutes.includes(route))?'active':''}" ${(route===r||r==='vocabulary'&&dictionaryRoutes.includes(route))?'aria-current="page"':''}>${icon(i)}<span>${r==='pairs'?'<span class="pair-nav-full">Найти пары</span><span class="pair-nav-short" aria-hidden="true">Пары</span>':t}</span>${r==='today'&&q?`<span class="nav-count">${q}</span>`:''}</a>`).join('')}</nav><div class="sidebar-bottom"><a href="#settings" class="nav-item" data-action="deck-settings">${icon('book')}<span>Лексические наборы</span></a><a href="#settings" class="nav-item ${route==='settings'?'active':''}">${icon('settings')}<span>Настройки</span></a><button class="nav-item help-btn" data-action="help">${icon('help')}<span>Как это работает</span></button><div class="local-status"><span></span> ${accountUser?'Прогресс привязан к аккаунту':'Без аккаунта · только этот браузер'}</div></div></aside>`;
}
function headerProfile(){
  const label=accountUser?'Профиль':'Войти в аккаунт';
  const href=accountUser?'#profile':'#auth';
  return `<a href="${href}" class="icon-btn header-profile${accountUser?' is-signed-in':''}" aria-label="${label}" title="${label}"${accountUser&&route==='profile'?' aria-current="page"':''}>${icon('cat','profile-cat')}${accountUser?'<span class="profile-status" aria-hidden="true">'+icon('check')+'</span>':''}</a>`;
}
function shell(body){const titles={dashboard:'Обзор',today:'Сегодня',vocabulary:'Словарь',dictionary:'Найти перевод',favorites:'Избранное',roadmap:'Карта',statistics:'Статистика',profile:'Профиль',settings:'Настройки',study:'Тренировка',pairs:'Найти пары',speaking:'Разговорная практика'};
  return `${sidebar()}<div class="workspace"><header class="topbar"><div class="breadcrumb"><span class="breadcrumb-prefix">Моё пространство</span> ${icon('chevron')} <span>${titles[route]||'Обзор'}</span></div><div class="top-actions"><button id="quick-lookup" type="button" class="icon-btn" data-action="quick-lookup" aria-label="Найти перевод" aria-haspopup="dialog" title="Найти перевод">${icon('search')}</button><button class="icon-btn" data-action="theme" aria-label="${state.settings.theme==='dark'?'Светлая':'Тёмная'} тема">${icon(state.settings.theme==='dark'?'sun':'moon')}</button><button class="icon-btn" data-action="notifications" aria-label="Очередь повторений">${icon('bell')}${plannedReviews().length?'<i class="notification-dot"></i>':''}</button><a href="#settings" class="icon-btn" aria-label="Настройки" title="Настройки"${route==='settings'?' aria-current="page"':''}>${icon('settings')}</a>${headerProfile()}</div></header><main id="content" tabindex="-1">${storageError?`<div class="notice error">${icon('info')}${esc(storageError)} ${btn('Скачать копию','backup','small')}</div>`:''}${!navigator.onLine?'<div class="notice">Ты офлайн. Слова и прогресс доступны на этом устройстве.</div>':''}${body}</main><footer><span>Lexicon · Пространство для роста</span><span>${icon('check')} <span id="save-state">${esc(statusText(cloudStatus,accountUser))}</span></span></footer></div>`;
}
function heading(title,sub,action=''){return `<div class="page-heading"><div><div class="eyebrow">${esc(new Intl.DateTimeFormat('ru',{weekday:'long',day:'numeric',month:'long',timeZone:state.settings.timeZone}).format(new Date()))}</div><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}</div>${action}</div>`;}
function progressRing(value,label,sub){return `<div class="progress-ring" role="progressbar" aria-label="${esc(sub)}" aria-valuenow="${Math.round(value)}" aria-valuetext="${esc(label)}" style="--progress:${Math.max(0,Math.min(100,value))*3.6}deg"><div class="ring-center" aria-hidden="true"><strong>${label}</strong><span>${sub}</span></div></div>`;}
function miniModule(n,next){const m=progress().modules[n],loaded=wordsOf(n).length===10,status=m?.knownOnly?'Уже известно':m?.stage===5?'Завершён':m?.stage>=0?`R${m.stage+1} · ${fmt(m.nextDate)}`:m?.viewed?'В процессе':loaded?(next===n?'Следующий модуль':'Доступен предпросмотр'):'Ожидает слов';return `<button class="module-mini ${m?.stage>=0||m?.knownOnly?'done':''} ${next===n?'next':''}" data-action="module" data-module="${n}"><span>${String(n).padStart(2,'0')}</span>${m?.stage>=0||m?.knownOnly?icon('check'):next===n?icon('book'):icon('lock')}<small>${status}</small></button>`;}
function resumeCard(session){
  const phraseDeck=isPhraseDeck(state.decks.find(d=>d.deck.id===session.deckId));
  const {type,index,total}=studyPosition(session);
  const stages={
    study:phraseDeck?'Знакомство с фразами':'Знакомство со словами',
    recall:phraseDeck?'Вспоминаем фразы':'Вспоминаем слова',
    gaps:phraseDeck?'Фразы в контексте':'Слова в контексте',
    enru:'Перевод на русский',
  };
  const hasPosition=!session.exhausted&&total>0;
  const label=type==='study'?(phraseDeck?'Фраза':'Слово'):'Вопрос';
  const stage=session.kind==='review'?`${stages[type]} · R${session.stage}`:stages[type];
  return `<section class="neo hero resume-hero" aria-labelledby="resume-title">
    <h2 id="resume-title">Продолжи занятие</h2>
    <div class="resume-position">
      <p class="resume-stage">${session.exhausted?'Задания выполнены':stage}</p>
      ${hasPosition?`<p class="resume-number">${label} ${index+1} из ${total}</p>`:''}
    </div>
    <img class="resume-art" src="./images/resume-london.webp?v=2" alt="">
    ${hasPosition?`<progress class="resume-progress" aria-label="Позиция в текущем этапе" max="${total}" value="${index+1}"></progress>`:''}
    <div class="hero-actions">${btn('Продолжить тренировку '+icon('arrow'),'resume','primary')}</div>
  </section>`;
}
function dashboard(){const s=stats(),n=plannedModule(),ratio=deck().words.length?s.learnedWords/deck().words.length*100:0,ready=s.q.length>0,hardDue=s.hard.filter(x=>x.date<=today()).length,next=s.q[0];
  const pending=state.session&&state.session.phase!=='result',reviewCount=s.q.length+hardDue;
  const primary=reviewCount?['Начать повторение','reviews',`Задач на сегодня: ${formatCount(reviewCount)}.`]:
    n?['Начать тренировку','new',`${day(n)} · новых ${deckUnit()}: ${wordsOf(n).filter(w=>!s.p.known.has(w.id)&&s.p.wordProgress[w.id].stage<0).length}.`]:null;
  return `${heading(esc(deck().deck.title))}
  <div class="dashboard-layout"><div class="dashboard-main">${pending?resumeCard(state.session):`<section class="neo hero${reviewCount?' review-hero':''}">
    <div class="hero-copy"><h2>${reviewCount?'Время повторить':n?'Следующее занятие':(phrases()?'Все новые фразы изучены':'Все новые слова изучены')}</h2>
      <p>${primary?.[2]||'Даты следующих повторений есть в плане.'}</p>
      <div class="hero-actions">${primary?btn(primary[0]+' '+icon('arrow'),primary[1],'primary'):'<a class="btn primary" href="#today">Открыть план</a>'}</div>
    </div>
    ${reviewCount?'<img class="review-hero-art" src="./images/review-watch.webp?v=2" alt="">':progressRing(ratio,`${formatCount(s.learnedWords)} из ${formatCount(deck().words.length)}`,learnedLabel())}
  </section>`}
  <div class="dashboard-progress">
  <div class="stat-grid">
    <div class="neo stat">
      <span class="stat-icon blue">${icon('book')}</span>
      <div><span>${learnedLabel()}</span><strong>${s.learnedWords}<small>из ${deck().words.length} · уже знаю: ${s.knownWords}</small></strong></div>
      <img class="stat-art" src="./images/stat-studied.webp?v=2" alt="">
    </div>
    <div class="neo stat">
      <span class="stat-icon violet">${icon('repeat')}</span>
      <div><span>Повторить сегодня</span><strong>${s.due}<small>${s.overdue?'ещё '+s.overdue+' просрочено':'по твоему плану'}</small></strong></div>
      <img class="stat-art" src="./images/stat-review.webp?v=2" alt="">
    </div>
    <div class="neo stat">
      <span class="stat-icon green">${icon('check')}</span>
      <div><span>Модулей пройдено</span><strong>${s.learned}<small>из ${new Set(deck().words.map(w=>w.module)).size} загруженных</small></strong></div>
      <img class="stat-art" src="./images/stat-modules.webp?v=2" alt="">
    </div>
  </div>
  <div class="section-title"><h2>Твой следующий шаг</h2><a href="#today">Весь план ${icon('arrow')}</a></div><div class="next-grid"><section class="neo task-card"><div class="task-top"><span class="tile-icon lavender">${icon('repeat')}</span>${badge(ready?(s.overdue?'Есть просроченные':'Время вспомнить'):'Всё по плану',ready?'warning':'success')}</div><h3>Повторить и закрепить</h3><p>${ready?`${day(next.module)} · R${next.stage+1}<br>${next.count} ${deckUnit()}, новые контексты.`:'Пока нет обязательных повторений.<br>После изучения они появятся здесь.'}</p><div class="task-footer"><span>${icon('clock')} ${ready?'~ 10 минут':'Интервалы 1 → 2 → 4 → 7 → 16'}</span>${ready||hardDue?'<a href="#today">К очереди</a>':''}</div></section><section class="neo task-card"><div class="task-top"><span class="tile-icon peach">${icon('spark')}</span>${badge(n?day(n):(phrases()?'Все фразы изучены':'Все слова изучены'),'muted')}</div><h3>${n?(phrases()?'Фразы для изучения':'Слова для изучения'):'Продолжай повторять'}</h3><p>${n?`${wordsOf(n).filter(w=>!s.p.known.has(w.id)&&s.p.wordProgress[w.id].stage<0).slice(0,3).map(w=>esc(w.word)).join(' · ')}…<br>${ready?'Сначала закрепим предыдущие слова.':'Небольшой шаг к большому словарю.'}`:'Первичное изучение завершено.<br>Теперь слова проходят цикл SRS.'}</p><div class="task-footer"><span>${icon('book')} ${n?'Новый модуль':'Долговременная память'}</span>${n&&!ready&&!hardDue&&!pending?'<a href="#today">Открыть план</a>':''}</div></section></div>
  <section class="neo roadmap-preview"><div class="panel-title"><div><h2>Путь к ${deck().words.length} ${phrases()?'фразам':'словам'}</h2><p>Один модуль. Десять ${deckUnit()}. Ещё немного уверенности.</p></div><a class="text-link" href="#roadmap">Вся карта ${icon('arrow')}</a></div><div class="mini-modules">${Array.from({length:10},(_,i)=>miniModule(i+1,n)).join('')}</div><div class="roadmap-caption"><span><i class="dot blue-dot"></i> Следующий модуль</span><span><i class="dot"></i> Впереди</span><span class="caption-right">${s.learned} / ${new Set(deck().words.map(w=>w.module)).size} модулей</span></div></section>
  </div>
  <div class="starter-note">${icon('info')} ${copy.courseNote(deck())} ${btn(deck().deck.id===CATALOG_ID?copy.about:copy.format,deck().deck.id===CATALOG_ID?'sources':'schema','text-btn')}</div></div>
  <aside class="dashboard-aside">${dashboardUpcoming()}${dashboardDifficult(s.hard,hardDue)}</aside></div>`;
}
function dashboardEmpty(symbol,title,description){
  return `<div class="dashboard-empty">
    <span class="dashboard-empty-icon">${icon(symbol)}</span>
    <div><p class="dashboard-empty-title">${title}</p><p class="dashboard-empty-description">${description}</p></div>
  </div>`;
}
function dashboardUpcoming(){
  const upcoming=plannedReviews('9999-12-31').slice(0,3);
  return `<section class="neo upcoming${upcoming.length?'':' dashboard-panel-empty'}">
    <div class="panel-title"><h2>Ближайшие повторения</h2>${upcoming.length?icon('clock'):''}</div>
    ${upcoming.length?`${upcoming.map(m=>{
      const [dayNumber,...month]=fmt(m.nextDate).split(' ');
      return `<button class="upcoming-row" data-action="module" data-module="${m.module}">
        <span class="date-tile"><strong>${dayNumber}</strong><small>${month.join(' ')}</small></span>
        <span><strong>${day(m.module)}</strong><small>Повторение R${m.stage+1} · ${m.count} ${deckUnit()}</small></span>${icon('chevron')}
      </button>`;
    }).join('')}<div class="panel-foot">План подстраивается под тебя</div>`:
      dashboardEmpty('calendar','Повторений пока нет','После успешного изучения Lexicon назначит повторения и покажет здесь их даты.')}
  </section>`;
}
function dashboardDifficult(difficult,due){
  const visible=difficult.slice(0,8),phraseDeck=phrases();
  return `<section class="neo difficult-panel${visible.length?'':' dashboard-panel-empty'}">
    <div class="panel-title"><h2>${difficultLabel()}</h2>${visible.length?badge(formatCount(difficult.length)):''}</div>
    ${visible.length?visible.map(({wordId})=>{
      const word=deck().words.find(item=>item.id===wordId);
      return `<button class="hard-row" data-action="word" data-id="${esc(wordId)}">
        <strong lang="en">${esc(word?.word||wordId)}</strong><span>${esc(word?.translations[0])}</span>
      </button>`;
    }).join(''):dashboardEmpty('leaf',
      phraseDeck?'Нет фраз для закрепления':'Нет слов для закрепления',
      `После занятия здесь появятся ${phraseDeck?'фразы':'слова'}, в которых были ошибки. Их можно повторить отдельно.`)}
    ${difficult.length>visible.length?`<p class="panel-foot">Показано ${visible.length} из ${formatCount(difficult.length)}</p>`:''}
    ${visible.length?btn(`Повторить ${due?'('+due+')':''} ${icon('arrow')}`,'difficult','subtle full'):''}
  </section>`;
}
function todayPage(){const s=stats(),hard=s.hard.filter(h=>h.date<=today()),n=plannedModule();return `${heading('План на сегодня','Сначала закрепляем знакомое, затем открываем новое.',s.q.length||hard.length?btn(icon('repeat')+' Только повторения','reviews','subtle'):'')}<div class="today-summary"><div class="neo summary-number"><strong>${s.overdue}</strong><span>просрочено</span></div><div class="neo summary-number"><strong>${s.due}</strong><span>повторить сегодня</span></div><div class="neo summary-number"><strong>${hard.length}</strong><span>сложных ${deckUnit()}</span></div></div><section class="neo queue-panel"><div class="panel-title"><h2>Твоя очередь</h2>${badge(s.q.length+hard.length+' задач')}</div>${s.q.map(m=>`<div class="queue-row"><span class="tile-icon lavender">${icon('repeat')}</span><div class="queue-copy"><h3>${day(m.module)} <span>Повторение R${m.stage+1}</span></h3><p>${m.count} ${deckUnit()} · Active Recall + Fill in the Gaps</p></div><div class="queue-date">${badge(m.nextDate<today()?'Просрочено':'Сегодня',m.nextDate<today()?'danger':'warning')}<small>${fmt(m.nextDate,true)}</small></div>${btn('Повторить '+icon('arrow'),'review','primary small',`data-module="${m.module}" data-stage="${m.stage}"`)}</div>`).join('')}${hard.length?`<div class="queue-row"><span class="tile-icon peach">${icon('flag')}</span><div class="queue-copy"><h3>Точечная практика</h3><p>${hard.length} сложных ${deckUnit()} · дополнительная проверка</p></div>${btn('Закрепить','difficult','small')}</div>`:''}${!s.q.length&&!hard.length?`<div class="empty-state">${icon('check')}<h3>Все обязательные повторения выполнены</h3><p>Можно познакомиться с новыми словами или отдохнуть.</p></div>`:''}${n?`<div class="queue-row new-row"><span class="tile-icon blue">${icon('book')}</span><div class="queue-copy"><h3>${day(n)} <span>Новые слова</span></h3><p>${s.q.length||hard.length?'Откроется после обязательных повторений':(wordsOf(n).filter(w=>!s.p.known.has(w.id)&&s.p.wordProgress[w.id].stage<0).length+' слов · в своём темпе')}</p></div>${s.q.length||hard.length?'':btn('Начать '+icon('arrow'),'new','primary')}</div>`:''}</section><div class="notice">${icon('info')} Пропуск не обнуляет прогресс. Следующий срок отсчитывается от дня, в который ты закончишь повторение.</div>`;}
function vocabularyPage(){return `${heading('Твой словарь',phrases()?'Фразы, к которым всегда можно вернуться.':'Слова, к которым всегда можно вернуться.',sharedDecks?.admin?btn(icon('upload')+' Загрузить колоду','import','subtle'):'')}${dictionaryNavigation()}<section class="neo vocabulary-panel"><div class="vocabulary-toolbar"><label class="search-field">${icon('search')}<input id="word-search" type="search" placeholder="${phrases()?'Фраза или перевод…':'Слово или перевод…'}" value="${esc(filters.search)}" aria-label="Поиск по колоде"></label>${btn('Очистить поиск','clear-search','text-btn')}<select id="module-filter" class="neo-select" aria-label="Фильтр по модулю"><option value="">Все модули</option>${[...new Set(deck().words.map(w=>w.module))].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${String(n)===filters.module?'selected':''}>${day(n)}</option>`).join('')}</select><select id="status-filter" class="neo-select" aria-label="Статус изучения">${[['all',phrases()?'Все фразы':'Все слова'],['new','Не изучены'],['learned','Изучены'],['known','Уже знаю'],['hard','С ошибками']].map(([v,t])=>`<option value="${v}" ${v===filters.status?'selected':''}>${t}</option>`).join('')}</select></div><div class="table-head"><span>${phrases()?'ФРАЗА':'СЛОВО'}</span><span>ПЕРЕВОД</span><span>МОДУЛЬ</span><span>СТАТУС</span></div><div id="word-list">${wordList()}</div></section>`;}
function wordList(){const p=progress(),term=normalize(filters.search),errorIds=new Set(state.events.filter(e=>e.deckId===state.activeDeckId&&e.type==='attempt'&&!e.correct).map(e=>e.wordId));
  const words=deck().words.filter(w=>(!term||normalize(w.word+' '+w.translations.join(' ')).includes(term))&&(!filters.module||String(w.module)===filters.module)&&(filters.status==='all'||filters.status==='new'&&!p.known.has(w.id)&&p.wordProgress[w.id].stage<0||filters.status==='learned'&&(p.known.has(w.id)||p.wordProgress[w.id].stage>=0)||filters.status==='known'&&p.known.has(w.id)||filters.status==='hard'&&!p.known.has(w.id)&&errorIds.has(w.id)));
  return `<div class="list-count">Найдено ${words.length} из ${deck().words.length} ${deckUnit()}${words.length>150?' · показаны первые 150, уточни поиск':''}</div>${words.slice(0,150).map(w=>`<button class="word-row" data-action="word" data-id="${esc(w.id)}"><span><strong>${esc(w.word)}</strong><small>${esc(w.ipa)}</small></span><span>${esc(w.translations.join('; '))}</span><span class="word-module">${day(w.module)}</span><span>${badge(p.known.has(w.id)?'Уже знаю':p.difficult[w.id]?'Требует внимания':p.wordProgress[w.id].stage===5?'Цикл завершён':p.wordProgress[w.id].stage>=0?'На повторении':'Новое',p.known.has(w.id)||p.wordProgress[w.id].stage>=0?'success':p.difficult[w.id]?'warning':'muted')}</span></button>`).join('')||'<div class="empty-state"><h3>Таких слов пока нет</h3><p>Попробуй другой запрос или измени фильтры.</p><button class="btn subtle" data-action="reset-filters">Сбросить фильтры</button></div>'}`;
}
function roadmapPage(){const s=stats(),nextNumber=plannedModule(),count=Math.max(1,...deck().words.map(w=>w.module));return `${heading('Маленькие шаги. Большой путь.','Номер модуля — твой шаг, а не дата в календаре.',badge(s.learned+' / '+count+' модулей','muted'))}<section class="neo roadmap-explainer"><span class="tile-icon lavender">${icon('map')}</span><div><h2>Знание остаётся с повторением</h2><p>R — от английского repeat, «повторять». R1–R5 обозначают первое, второе и последующие повторения.</p><p>Изучение → R1 через 1 день → R2 через 2 дня → R3 через 4 дня → R4 через 7 дней → R5 через 16 дней. Каждый интервал отсчитывается от предыдущего успешно пройденного этапа.</p></div></section><div class="roadmap-groups">${Array.from({length:Math.ceil(count/10)},(_,g)=>`<section><div class="section-title"><h2>Глава ${String(g+1).padStart(2,'0')}</h2><span>Модули ${g*10+1}–${Math.min(g*10+10,count)}</span></div><div class="roadmap-grid">${Array.from({length:Math.min(10,count-g*10)},(_,i)=>{const n=g*10+i+1,m=s.p.modules[n],words=wordsOf(n),next=nextNumber===n;return `<button class="neo module-card ${next?'current':''}" data-action="module" data-module="${n}"><div><strong>${day(n)}</strong>${icon(m?.knownOnly||m?.stage===5?'check':m?.stage>=0?'repeat':next?'book':'lock')}</div><span>${m?.knownOnly?'Все слова уже известны':m?.stage===5?'Цикл завершён':m?.stage>=0?(m.nextDate<today()?'Просрочено · ':m.nextDate===today()?'Сегодня · ':'Запланировано · ')+'R'+(m.stage+1):m?.viewed?'Материал просмотрен':words.length===10?(next?'Следующий модуль':'Доступен предпросмотр'):'Ожидает импорта'}</span><div class="module-dots" aria-label="${m?.stage>=0?'Пройдено этапов: '+(m.stage+1):'Не начат'}">${Array.from({length:6},(_,j)=>`<i class="${j<=(m?.stage??-1)?'filled':''}"></i>`).join('')}</div><small>${m?.knownOnly?'Без упражнений и SRS':m?.nextDate?'Следующее: '+fmt(m.nextDate):words.length+' / 10 слов'}</small></button>`;}).join('')}</div></section>`).join('')}</div>`;}
function accuracyMetric(label,type,attempts){
  const answers=attempts.filter(e=>e.exerciseType===type),total=answers.length;
  const correct=answers.filter(e=>e.correct).length;
  const percent=total?Math.round(correct/total*100):null;
  return `<div class="neo metric"><span>${label}</span>
    <strong${total?'':' class="metric-empty"'}>${total?percent+'%':'Нет попыток'}</strong>
    <small>${total?`${formatCount(correct)} из ${formatCount(total)} верных ответов`:'Появится после первого ответа'}</small>
  </div>`;
}
function learningChart(sessions){
  const current=today(),dates=Array.from({length:14},(_,i)=>addDays(current,i-13));
  const totals=new Map(dates.map(date=>[date,0]));
  for(const session of sessions){
    if(session.kind==='initial'&&session.success&&totals.has(session.date)){
      totals.set(session.date,totals.get(session.date)+(session.count??session.wordIds.length));
    }
  }
  const counts=[...totals.values()],sum=counts.reduce((a,b)=>a+b,0),max=Math.max(1,...counts);
  return `<section class="neo chart-panel" aria-labelledby="chart-title">
    <h2 id="chart-title">Первичное изучение за 14 дней</h2>
    <p class="chart-period">${fmt(dates[0],true)} — ${fmt(current,true)}</p>
    <p class="chart-summary">${sum?`Слов в успешно пройденных первых тестах: <strong>${formatCount(sum)}</strong>.`:'За этот период нет успешно пройденных первых тестов.'}</p>
    ${sum?`<div class="learning-chart" aria-hidden="true">${dates.map((date,i)=>`<div class="learning-bar">
      <div class="learning-track"><span style="--bar-height:${counts[i]/max*100}%"></span></div>
      <span>${i%2===0||i===dates.length-1?Number(date.slice(8)):''}</span>
    </div>`).join('')}</div>`:''}
    <details class="chart-details"><summary>Значения по дням</summary>
      <table><caption class="sr-only">Первичное изучение за 14 дней</caption><thead><tr><th scope="col">Дата</th><th scope="col">Слов</th></tr></thead>
        <tbody>${dates.map((date,i)=>`<tr><th scope="row"><time datetime="${date}">${fmt(date,true)}</time></th><td>${formatCount(counts[i])}</td></tr>`).join('')}</tbody>
      </table>
    </details>
  </section>`;
}
function statisticsPage(){
  const s=stats(),attempts=state.events.filter(e=>e.deckId===state.activeDeckId&&e.type==='attempt');
  const last=s.p.sessions.at(-1),errors={};
  for(const a of attempts.filter(e=>!e.correct))errors[a.wordId]=(errors[a.wordId]||0)+1;
  return `${heading('Статистика','Результаты по активной колоде. Точность учитывает все ответы.',btn(icon('download')+' Скачать отчёт','markdown','subtle'))}
  <div class="stats-four">
    <div class="neo metric"><span>${learnedLabel()}</span><strong>${formatCount(s.learnedWords)} <em>из ${formatCount(deck().words.length)}</em></strong><small>В том числе «Уже знаю»: ${formatCount(s.knownWords)}</small></div>
    ${accuracyMetric('Вспомнить слово','recall',attempts)}
    ${accuracyMetric('Заполнить пропуск','gaps',attempts)}
    <div class="neo metric"><span>Полный цикл R1–R5</span><strong>${formatCount(s.mastered)}</strong><small>модулей прошли все интервальные повторения</small></div>
  </div>
  <div class="stats-layout">${learningChart(s.p.sessions)}<section class="neo stage-panel"><h2>Этапы модулей</h2>
    ${Array.from({length:6},(_,i)=>{const n=s.ms.filter(m=>m.stage===i).length;return `<div class="stage-row"><span>${i?'R'+i:'Изучены'}</span><div class="inset track" aria-hidden="true"><i style="width:${n/Math.max(1,s.learned)*100}%"></i></div><strong>${formatCount(n)}</strong></div>`;}).join('')}
  </section></div><div class="stats-layout"><section class="neo"><div class="panel-title"><h2>История занятий</h2>${badge(s.p.sessions.length)}</div>${s.p.sessions.length?`<div class="session-list">${[...s.p.sessions].reverse().slice(0,15).map(e=>`<div class="session-row"><span>${icon(e.success?'check':'repeat')}</span><div><strong>${e.kind==='difficult'?'Сложные слова':e.kind==='final'?'Итоговая проверка':day(e.module)+' · '+(e.stage?'R'+e.stage:'Изучение')}</strong><small>${fmt(e.date,true)} · ${e.scores.recall}/${e.count||10} и ${e.scores.gaps}/${e.count||10}</small></div>${badge(e.success?'Пройдено':'Повторная попытка',e.success?'success':'warning')}</div>`).join('')}</div>`:'<div class="empty-state compact"><p>Твоя история начнётся с первого занятия.</p></div>'}</section><section class="neo"><h2>Слова, которым нужно внимание</h2>${Object.entries(errors).filter(([id])=>!s.p.known.has(id)).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,n])=>`<button class="hard-row" data-action="word" data-id="${esc(id)}"><strong>${esc(deck().words.find(w=>w.id===id)?.word||id)}</strong><span>${n} ошибок</span></button>`).join('')||'<div class="gentle-empty">'+icon('leaf')+'<p>Ошибок пока нет.<br>Здесь будет твоя личная зона роста.</p></div>'}</section></div><div class="notice">${icon('info')} Успешных плановых повторений: ${s.p.sessions.filter(e=>e.kind==='review'&&e.success).length}. Просроченных: ${s.overdue}. Первичный тест показывает результат занятия. Долговременное запоминание закрепляется полным циклом повторений.${last?' Последнее занятие: '+fmt(last.date,true)+'.':''}</div>`;
}
function studySettingsPanels(){
  const isAdmin=Boolean(accountUser&&sharedDecks?.admin);
  const sessionInProgress=state.session&&state.session.phase!=='result';
  return `<section id="deck-settings" class="neo settings-panel" tabindex="-1" aria-labelledby="deck-settings-title">
    <h2 id="deck-settings-title">${icon('book')} Учебные материалы</h2>
    <label class="field-label" for="deck-select">Активная колода</label>
    <select id="deck-select" class="neo-select full" ${sessionInProgress?'disabled':''}>${deckOptions()}</select>
    ${sessionInProgress?'<p class="tiny">Чтобы сменить колоду, заверши текущую тренировку.</p>':''}
    <p>Прогресс каждой колоды сохраняется отдельно.</p>
    ${isAdmin?`<div class="button-row">${btn(icon('upload')+' Загрузить JSON-колоду','import','primary')}</div>`:''}
    ${deckCatalogControls()}
  </section>
  ${isAdmin?`<section class="neo settings-panel settings-materials">
    <h2>${icon('help')} Справка и файлы</h2>
    <section class="settings-material-group" aria-labelledby="materials-import">
      <h3 id="materials-import">Импорт</h3>
      <div class="settings-material-actions">
        ${btn('Схема JSON','schema','subtle')}
        ${btn('Инструкция по импорту','import-instructions','subtle')}
      </div>
    </section>
    <section class="settings-material-group" aria-labelledby="materials-downloads">
      <h3 id="materials-downloads">Скачать</h3>
      <div class="settings-material-actions">
        ${btn('Пример JSON-колоды','sample','subtle')}
        ${btn('Колода «1 000 слов»','download-course','subtle')}
        <a class="btn subtle" href="${PHRASE_CATALOG_URL}" download>Колода «200 фраз»</a>
      </div>
    </section>
    <section class="settings-material-group" aria-labelledby="materials-sources">
      <h3 id="materials-sources">Источники</h3>
      <div class="settings-material-actions">
        ${btn(copy.sources,'sources','subtle')}
        ${btn('Отбор фраз и источники','phrase-sources','subtle')}
      </div>
    </section>
  </section>`:''}`;
}
function voiceSettings(){
  return `<div class="speech-voice-setting">
    <label class="field-label" for="speech-voice">Голос озвучки</label>
    <div class="speech-voice-controls">
      <select id="speech-voice" class="neo-select full" aria-describedby="speech-voice-scope speech-voice-status"><option value="">Автоматически</option></select>
      ${btn(icon('sound')+' Прослушать','preview-speech-voice','subtle','id="preview-speech-voice" type="button"')}
    </div>
    <small id="speech-voice-scope">Выбор сохраняется в этом браузере.</small>
    <small id="speech-voice-status" role="status"></small>
  </div>`;
}
function settingsPage(){return `${heading('Всё по-твоему','Твой темп, твои данные, твоё пространство.',speakingConfig.enabled?'<a class="btn subtle mobile-speaking-link" href="#speaking">'+icon('sound')+' Разговорная практика</a>':'')}<div class="settings-grid">${studySettingsPanels()}
  <section class="neo settings-panel"><h2>${icon('sun')} Комфорт</h2><div class="setting-row"><div><strong>Тёмная тема</strong><small>Мягкие поверхности в вечерних оттенках</small></div><button class="switch ${state.settings.theme==='dark'?'on':''}" role="switch" aria-checked="${state.settings.theme==='dark'}" aria-label="Тёмная тема" data-action="theme"><span></span></button></div><div class="setting-row"><div><strong>Произношение</strong><small>Озвучка английских слов и фраз</small></div><button class="switch ${state.settings.sound?'on':''}" role="switch" aria-checked="${state.settings.sound}" aria-label="Произношение" data-action="sound"><span></span></button></div>${voiceSettings()}<div class="setting-row"><div><strong>Автоозвучка фразы</strong><small>После проверки ответа в Fill the Gaps, если включено произношение</small></div><button class="switch ${state.settings.autoSpeakPhrase===true?'on':''}" type="button" role="switch" aria-checked="${state.settings.autoSpeakPhrase===true}" aria-label="Автоозвучка фразы" data-action="auto-speak-phrase"><span></span></button></div></section><section class="neo settings-panel"><h2>${icon('download')} Резервная копия</h2><p>Сохрани колоды, журнал ответов, очередь SRS и настройки в одном файле. Файл также позволяет перенести прежние результаты с другого адреса сайта.</p><div class="button-row">${btn(icon('download')+' Скачать копию','backup','primary')}${btn(icon('upload')+' Восстановить','restore','subtle')}</div><p class="tiny">Восстановление и импорт словаря — разные операции. Перед заменой данных будет предварительный отчёт.</p>${btn('Отчёт в Markdown','markdown','text-btn')}</section><section class="neo settings-panel danger-zone"><h2>Управление прогрессом</h2><p>Начать заново можно в любой момент. Сброс затрагивает только активную колоду; слова остаются.</p><div class="button-row">${btn('Обнулить прогресс','reset','subtle danger-text')}</div></section></div>`;}
let modalOpener;
function showModal(title,body,wide=false){
  const root=$('#modal-root');
  if(!root.firstElementChild)modalOpener=document.activeElement;
  $('#app').inert=true;
  $('.skip-link').inert=true;
  root.innerHTML=`<div class="modal-backdrop"><section class="modal neo ${wide?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><h2 id="modal-title">${title}</h2><button class="icon-btn" data-action="close" aria-label="Закрыть">${icon('close')}</button></div>${body}</section></div>`;root.querySelector('button, input, select, a')?.focus();
}
function closeModal(){
  const root=$('#modal-root');
  if(!root.firstElementChild)return;
  if(root.querySelector('.dictionary-overlay')){
    overlayDictionary.request?.abort();
    overlayDictionary.request=null;
  }
  root.innerHTML='';
  $('#app').inert=false;
  $('.skip-link').inert=false;
  const target=modalOpener?.isConnected?modalOpener:
    document.getElementById(modalOpener?.id||'')||$('#content');
  modalOpener=null;
  target?.focus();
}
function newModuleWords(module,learning=progress()){
  return wordsOf(module).filter(word=>!learning.known.has(word.id)&&learning.wordProgress[word.id].stage<0);
}
function showWord(id){const w=deck().words.find(w=>w.id===id);if(!w)return;const isKnown=progress().known.has(id);const mistakes=state.events.filter(e=>e.deckId===state.activeDeckId&&e.type==='attempt'&&e.wordId===id&&!e.correct);showModal(`${day(w.module)} · Словарь`,`<div class="word-detail"><div class="word-head"><h3 lang="en">${esc(w.word)}</h3>${speechButton(w.word,{id:w.id})}</div><div class="ipa">${esc(w.ipa)}</div><p class="word-translation">${esc(w.translations.join('; '))}</p><div class="word-examples">${w.examples.map(e=>`<div><p lang="en">${esc(e.en)}</p>${e.ru?`<span>${esc(e.ru)}</span>`:''}</div>`).join('')}</div>${w.collocations?.length?`<h4>Полезные сочетания</h4><div class="tags">${w.collocations.map(c=>badge(esc(c),'muted')).join('')}</div>`:''}${contextSources(w,{phrases:phrases()})}<div class="known-word-action">${badge(isKnown?'Уже знаю · без SRS':'Можно исключить из SRS',isKnown?'success':'muted')}${btn(isKnown?'Вернуть в обучение':'Уже знаю',isKnown?'relearn-word':'known-word',isKnown?'subtle':'primary',`data-id="${esc(w.id)}"`)}<small>${isKnown?'Вернётся в первичное изучение, остальные слова сохранят свой этап.':'Засчитывается в изученное, без упражнений и интервальных повторений.'}</small></div><h4>История ошибок</h4>${mistakes.length?mistakes.slice(-5).reverse().map(e=>`<div class="mistake-item"><span>${fmt(e.date)} · ${e.exerciseType==='recall'?'Active Recall':'Fill in the Gaps'}</span><s>${esc(e.answer||'Без ответа')}</s></div>`).join(''):'<p class="muted">Ошибок пока нет.</p>'}</div>`);}
function showModule(n){const m=progress().modules[n],words=wordsOf(n),q=plannedReviews(),hard=Object.values(progress().difficult).some(h=>h.date<=today()),next=plannedModule();showModal(day(n),`<div class="module-detail"><div class="tags">${badge(m?.knownOnly?'Все слова уже известны':m?.stage===5?'Цикл SRS завершён':m?.stage>=0?'Следующий этап R'+(m.stage+1):m?.viewed?'Материал просмотрен':'Не начат',m?.stage>=0?'success':'muted')}${badge(words.length+' слов · уже знаю: '+(m?.knownCount||0),'muted')}</div><div class="module-word-list">${words.map(w=>`<button data-action="word" data-id="${esc(w.id)}"><strong>${esc(w.word)}</strong><span>${esc(w.translations[0])}</span></button>`).join('')||'<p>Слова для этого модуля ещё не загружены. Добавь JSON-пакет с соответствующим номером модуля.</p>'}</div>${words.length===10&&!m?.knownOnly&&m?.stage!==5&&!q.some(x=>x.module===n)&&(n!==next||q.length||hard)?`<p class="muted">${n!==next?'Этот модуль можно просмотреть. Начни со следующего модуля в плане.':'Сначала заверши обязательные повторения.'}</p>`:''}<dl class="module-meta"><div><dt>Первичное изучение D₀</dt><dd>${fmt(m?.d0,true)}</dd></div><div><dt>Последний первичный тест</dt><dd>${m?.initialScores?m.initialScores.recall+'/'+m.initialCount+' · '+m.initialScores.gaps+'/'+m.initialCount:'—'}</dd></div><div><dt>Последний этап SRS</dt><dd>${m?.stage>0?'R'+m.stage:'—'}</dd></div><div><dt>Следующее повторение</dt><dd>${fmt(m?.nextDate,true)}</dd></div></dl><h4>История попыток</h4>${m?.attempts.length?m.attempts.map(e=>`<div class="attempt-row"><span>${fmt(e.date)} · ${e.stage?'R'+e.stage:'Изучение'}</span><span>${e.scores.recall}/${e.count||10} · ${e.scores.gaps}/${e.count||10}</span>${badge(e.success?'Пройдено':'Повторить',e.success?'success':'warning')}</div>`).join(''):'<p class="muted">Тестирование ещё не проводилось.</p>'}<div class="button-row">${words.length!==10?btn(icon('upload')+' Импорт слов','import','primary'):m?.stage>=0?(q.some(x=>x.module===n)?btn('Повторить '+icon('arrow'),'review','primary',`data-module="${n}"`):btn('Посмотреть слова','preview','subtle',`data-module="${n}"`)):btn((n===next&&!q.length&&!hard?'Изучать':'Посмотреть слова')+' '+icon('arrow'),'preview','primary',`data-module="${n}"`)}</div></div>`,true);}
function showImport(){if(!sharedDecks?.admin)return toast('Загружать колоды может только администратор. Войди в свой аккаунт.');pendingImport=null;showModal('Загрузить учебную колоду',`<p class="modal-intro">Загрузи слова или фразы из JSON. Карточки с теми же ID обновятся с сохранением результатов.</p><label class="dropzone" for="import-file"><span class="tile-icon lavender">${icon('upload')}</span><strong>Выбери JSON-файл</strong><span>До 30 МБ · до 10 000 карточек</span><input id="import-file" type="file" accept=".json,application/json"></label><div id="import-report"></div><div class="import-help">${btn('Скачать пример пакета','sample','text-btn')}${btn('Схема JSON','schema','text-btn')}${btn('Инструкция по импорту','import-instructions','text-btn')}</div>`,true);}
function showSchema(){showModal('Схема JSON',`<p>Формат: UTF-8 JSON, <code>schemaVersion: 1</code>. Каждая карточка имеет постоянный ID, модуль и позицию 1–10, IPA, переводы, два примера и банк контекстов.</p><p>Для фраз укажи <code>deck.kind: "phrases"</code> и запиши выражение целиком в <code>word</code>. Варианты для Active Recall задаются в <code>word.acceptedAnswers</code>. Каждый контекст задаёт свою форму в <code>clozeItems[].acceptedAnswers</code>.</p><pre class="code-sample">${esc(JSON.stringify({schemaVersion:1,deck:{id:'my-english',title:'Мой английский',sourceLanguage:'ru',targetLanguage:'en',version:1},words:[{id:'word-001',module:1,position:1,word:'maintain',ipa:'/meɪnˈteɪn/',translations:['поддерживать'],examples:[{en:'We maintain high standards.'},{en:'I maintain a regular routine.'}],clozeItems:[{id:'word-001-c01',en:'We {{gap}} a high level of service.',ru:'Мы поддерживаем высокий уровень обслуживания.',acceptedAnswers:['maintain']}]}]},null,2))}</pre><p>Для целого цикла нужны минимум 6 разных контекстов. В модуле должно быть ровно 10 карточек. Неполные модули сохраняются как черновики; нехватка контекстов отмечается отдельно.</p><p>Приложение проверяет структуру, ID и пропуски. Смысловую точность переводов и однозначность предложений проверяй при подготовке материалов.</p><div class="button-row">${btn('Скачать полный пример (20 слов)','sample','primary')}${btn('Скачать JSON Schema','download-schema','subtle')}</div>`,true);}
async function readJSON(file){if(!file)throw new Error('Выбери файл.');if(file.size>30*1024*1024)throw new Error('Размер файла превышает 30 МБ.');try{return JSON.parse(await file.text());}catch{throw new Error('Не удалось прочитать JSON. Проверь скобки, запятые и кодировку UTF-8.');}}
function showImportInstructions(){
  showModal('Инструкция по импорту',`<div class="material-info">
    <p>Колоду загружает администратор. После публикации она появится в списке колод пользователей.</p>
    <ol>
      <li>Скачай пример JSON из «Справка и файлы». Для колоды с фразами укажи <code>deck.kind: "phrases"</code>.</li>
      <li>Дай колоде уникальный ID. Заполни карточки и собери их в модули по десять. Для полного цикла повторений нужно шесть контекстов на карточку.</li>
      <li>В настройках нажми «Загрузить JSON-колоду», выбери файл, проверь отчёт и подтверди импорт.</li>
    </ol>
    <p>Чтобы обновить существующую колоду, используй прежние ID колоды и карточек. Сохранённые результаты будут связаны с этими ID.</p>
  </div>`,true);
}
async function previewImport(file){try{if(!sharedDecks?.admin)throw new Error('Требуются права администратора.');const pkg=await readJSON(file),report=validatePackage(pkg);if(report.errors.length){$('#import-report').innerHTML=`<div class="notice error"><div><strong>Нужно исправить файл</strong><ul>${report.errors.slice(0,20).map(e=>`<li>${esc(e)}</li>`).join('')}</ul></div></div>`;return;}
  const existing=state.decks.find(d=>d.deck.id===pkg.deck.id);const merged=mergePackage(existing,pkg);const oldIds=new Set(existing?.words.map(w=>w.id)||[]);const updated=pkg.words.filter(w=>oldIds.has(w.id)).length;const p=derive(state,pkg.deck.id);const changed=pkg.words.filter(w=>{const old=existing?.words.find(x=>x.id===w.id);return old&&p.modules[old.module]?.stage>=0&&JSON.stringify(old)!==JSON.stringify(w);});
  if(state.session?.deckId===pkg.deck.id&&state.session.phase!=='result')throw new Error('В этой колоде есть незавершённая тренировка. Заверши её перед обновлением материалов.');
  const importingPhrases=isPhraseDeck(merged);
  pendingImport={pkg,merged};$('#import-report').innerHTML=`<div class="import-report"><h3>${esc(pkg.deck.title)}</h3><div class="import-numbers"><span><strong>${pkg.words.length-updated}</strong>${importingPhrases?'новых фраз':'новых слов'}</span><span><strong>${updated}</strong>обновлений</span><span><strong>${new Set(merged.words.map(w=>w.module)).size}</strong>модулей</span></div>${changed.length?`<div class="notice warning">Обновлённых изученных карточек: ${changed.length}. История и SRS сохранятся, но их прежние результаты относятся к старым текстам.</div>`:''}${report.warnings.length?`<details open><summary>Обрати внимание (${report.warnings.length})</summary><ul>${report.warnings.slice(0,15).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:'<p class="success-text">Структура проверена. Все модули и контексты готовы.</p>'}${btn('Подтвердить импорт '+icon('check'),'confirm-import','primary full')}</div>`;
}catch(e){$('#import-report').innerHTML=`<div class="notice error">${esc(e.message)}</div>`;}}
async function confirmImport(){if(!pendingImport)return;if(!sharedDecks?.admin)throw new Error('Требуются права администратора.');const {pkg}=pendingImport;await sharedDecks.publish(pkg);installSharedDecks(state,sharedDecks.rows);progressCache=null;await save();pendingImport=null;closeModal();navigate('vocabulary');toast('Колода опубликована для всех пользователей. Выбери её в списке колод.');}
function download(value,name,type='application/json'){const blob=new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
function backup(){download({format:'lexicon-backup',version:1,exportedAt:new Date().toISOString(),state},`lexicon-backup-${today()}.json`);toast('Резервная копия подготовлена.');}
function restoreModal(){pendingImport=null;showModal('Восстановить резервную копию',`<p>Выбери полный файл резервной копии Lexicon. Сначала проверим его содержимое, затем попросим подтвердить замену.</p><label class="dropzone" for="restore-file">${icon('upload')}<strong>Выбрать резервную копию</strong><span>JSON · до 30 МБ</span><input id="restore-file" type="file" accept=".json,application/json"></label><div id="restore-report"></div>`);}
async function previewRestore(file){try{const value=await readJSON(file),errors=validateBackup(value);if(errors.length)throw new Error(errors.join('\n'));pendingImport={backup:value};$('#restore-report').innerHTML=`<div class="import-report"><h3>Копия от ${esc(new Date(value.exportedAt||Date.now()).toLocaleString('ru'))}</h3><p>${value.state.decks.length} колод · ${value.state.decks.reduce((a,d)=>a+d.words.length,0)} слов · ${value.state.events.length} событий</p><div class="notice warning">Текущие данные будут заменены целиком. Скачай их копию перед восстановлением.</div>${btn('1. Скачать текущие данные','backup-before-restore','subtle full')}${btn('2. Заменить данные и восстановить','confirm-restore','primary full','disabled id="restore-confirm"')}</div>`;}catch(e){$('#restore-report').innerHTML=`<div class="notice error">${esc(e.message)}</div>`;}}
function markdown(){const p=progress();const rows=Object.values(p.modules).sort((a,b)=>a.module-b.module);download(`# Lexicon — ${deck().deck.title}\n\nДата отчёта: ${today()} (${state.settings.timeZone})\n\nЗагружено слов: ${deck().words.length}\nИзучено слов: ${learningTotals(state,p).learnedWords}\nУже знаю без SRS: ${learningTotals(state,p).knownWords}\nПолный цикл R5: ${rows.filter(m=>m.stage===5).length} модулей\nТрудных слов: ${Object.keys(p.difficult).length}\n\n| Модуль | D₀ | Этап | Следующее повторение | Первичный тест |\n|---|---|---|---|---|\n${rows.map(m=>`| ${day(m.module)} | ${m.d0||'—'} | ${m.knownOnly?'Уже знаю':m.stage<0?'Не изучен':m.stage?'R'+m.stage:'Изучен'} | ${m.nextDate||'—'} | ${m.initialScores?m.initialScores.recall+'/'+m.initialCount+'; '+m.initialScores.gaps+'/'+m.initialCount:'—'} |`).join('\n')}\n\n## Учебные сессии\n${p.sessions.map(e=>`- ${e.date}: ${e.kind==='difficult'?'Сложные слова':e.kind==='final'?'Итоговый тест':day(e.module)}, ${e.success?'успешно':'повторить'}, Recall ${e.scores.recall}/${e.count||10}, Gaps ${e.scores.gaps}/${e.count||10}`).join('\n')}\n\nПервичное изучение не является доказательством долговременного запоминания.\n`,`lexicon-report-${today()}.md`,'text/markdown;charset=utf-8');}

function hasPendingSession(){if(state.session&&state.session.phase!=='result'){closeModal();showModal('У тебя есть незавершённое занятие','<p>Все ответы сохранены. Продолжи его перед началом новой тренировки.</p>'+btn('Продолжить занятие '+icon('arrow'),'resume','primary full'));return true;}return false;}
function requiredHard(){return Object.values(progress().difficult).filter(h=>h.date<=today());}
async function train(onlyReviews=false){if(hasPendingSession())return;const q=plannedReviews();if(q.length)return startSession(q[0].module,'review');if(requiredHard().length)return startSession(null,'difficult');if(onlyReviews){navigate('today');toast('Обязательных повторений на сегодня нет.');return;}return startNew();}
async function startNew(){if(hasPendingSession())return;if(plannedReviews().length||requiredHard().length){navigate('today');toast('Сначала заверши обязательные повторения.');return;}const n=plannedModule();if(!n){navigate('roadmap');toast('Все загруженные модули изучены. Добавь новый пакет слов.');return;}await startSession(n,'initial');}
async function previewStudy(n){closeModal();const words=wordsOf(n);if(words.length!==10)return showImport();const body=`<div class="preview-word-grid">${words.map(w=>`<button data-action="word" data-id="${esc(w.id)}"><strong>${esc(w.word)}</strong><span>${esc(w.translations[0])}</span></button>`).join('')}</div>${plannedModule()===n?btn('Перейти к изучению '+icon('arrow'),'new','primary full'):''}`;log('module_viewed',{module:n});await save();showModal(day(n)+' · 10 слов',body,true);}
async function startSession(n,kind,previousStage){if(hasPendingSession())return;closeModal();const p=progress();let words,stage=0;
  if(kind==='difficult'){const ids=requiredHard().map(h=>h.wordId);words=shuffle(deck().words.filter(w=>ids.includes(w.id)&&!p.known.has(w.id)));}
  else {
    const all=wordsOf(n);if(all.length!==10){toast('Сначала загрузи полный модуль из 10 слов.');return showImport();}
    if(kind==='review'){
      const group=plannedReviews().find(m=>m.module===n&&(previousStage===undefined||m.stage===previousStage));if(!group){toast('Срок этого повторения ещё не наступил.');return;}
      words=all.filter(w=>group.wordIds.includes(w.id));stage=group.stage+1;
    }else {
      if(plannedReviews().length||requiredHard().length){navigate('today');toast('Сначала заверши обязательные повторения.');return;}
      words=newModuleWords(n,p);
    }
  }
  if(!words.length){navigate('dashboard');toast('Все слова уже известны. Повторения не назначены.');return;}
  const tasks=[...shuffle(words).map(w=>({type:'recall',wordId:w.id})),...shuffle(words).map(w=>{const c=selectContext(w,p.used);return {type:'gaps',wordId:w.id,exerciseId:c.id,reused:p.used.has(c.id)};})];
  state.session={id:uid(),deckId:state.activeDeckId,module:n,kind,stage,startedAt:new Date().toISOString(),wordIds:words.map(w=>w.id),tasks,phase:kind==='initial'?'study':tasks[0].type,index:0,studyIndex:0,answers:[],input:'',feedback:null};
  log('session_started',{sessionId:state.session.id,module:n,kind,stage});if(kind==='initial')log('module_viewed',{module:n});await save();navigate('study');
}
function phaseLabel(type){return {recall:'Active Recall',gaps:'Fill in the Gaps',enru:'English → Русский'}[type]||'Знакомство со словами';}
function studyPosition(session){
  if(session.phase==='study')return {type:'study',index:session.studyIndex,total:session.wordIds.length};
  const type=session.tasks[session.index]?.type??session.phase;
  const index=session.tasks.slice(0,session.index).filter(task=>task.type===type).length;
  return {type,index,total:session.tasks.filter(task=>task.type===type).length};
}
function exerciseProgress(current,total,label){
  return `<div class="exercise-progress"><div class="track inset" aria-hidden="true"><i style="width:${total?current/total*100:0}%"></i></div><span>${label} ${current} из ${total}</span></div>`;
}
let studyMoving=false;
function studyCardPager(index,total){
  return `<div class="study-card-pager" role="group" aria-label="Перелистывание карточек">
    ${btn(icon('chevron','back-icon'),'turn-study-card','icon-btn',`type="button" data-direction="-1" aria-label="Предыдущая карточка" ${index===0?'disabled':''}`)}
    ${btn(icon('chevron'),'turn-study-card','icon-btn',`type="button" data-direction="1" aria-label="Следующая карточка" ${index===total-1?'disabled':''}`)}
  </div>`;
}
async function showTurnedStudyCard(direction,focus){
  studyMoving=true;
  try{
    try{localStorage.removeItem('lexicon-draft');}catch{}
    await save();
    if(route!=='study')return;
    render({focusAnswer:false});
    const card=$('[data-study-card]');
    if(!card)return;
    card.dataset.turn=direction===1?'forward':'back';
    const target=focus==='answer'?$('#answer:not(:disabled)'):
      focus==='next-word'?card.querySelector('.study-flip-front [data-study-flip]'):
      card.querySelector(`[data-direction="${direction}"]:not(:disabled)`)||
      card.querySelector('[data-direction]:not(:disabled)');
    (target?.closest('[inert]')?card.querySelector('.study-flip-front [data-study-flip]'):(target||card))?.focus({preventScroll:true});
  }finally{studyMoving=false;}
}
async function turnStudyCard(direction,focus){
  const a=state.session;
  if(studyMoving||route!=='study'||!a||!$('[data-study-card]')||(direction!==1&&direction!==-1))return;
  if(a.phase==='study'){
    const index=a.studyIndex+direction;
    if(index<0||index>=a.wordIds.length)return;
    a.studyIndex=index;
    revealedStudyCard=null;
  }else{
    const index=a.index+direction;
    if(a.tasks[index]?.type!==a.phase)return;
    rememberPracticeDraft(a);
    selectPracticeTask(a,index,deck().words);
  }
  return showTurnedStudyCard(direction,focus);
}
function completedGap(context,answer){
  return context.acceptedAnswers.find(option=>normalizeAnswer(option,phrases())===normalizeAnswer(answer,phrases()))??context.acceptedAnswers[0];
}
function completedGapSentence(context,answer){
  return context.en.split('{{gap}}').join(completedGap(context,answer));
}
function pronounceGapPhrase(context,answer){
  pronounceWord(completedGapSentence(context,answer),deck().deck.pronunciation||'en-GB');
}
function gapSentence(context,session,animate){
  const [before,after]=context.en.split('{{gap}}');
  const gap=session.feedback?`<span class="gap-answer${animate?' gap-reveal':''}">${esc(completedGap(context,session.input))}</span>`:
    '<span class="gap">_____</span>';
  return esc(before)+gap+esc(after);
}
function contextPhraseActions(){
  return `<div class="exercise-phrase-action">
    ${btn(icon('sound')+' Озвучить фразу','speak-phrase','subtle','type="button"')}
    ${btn(icon('search')+' Найти перевод','translate-context','subtle','type="button" id="translate-context" aria-describedby="context-selection-hint"')}
  </div><p class="tiny context-selection-hint" id="context-selection-hint">Выдели слово или выражение в английской фразе.</p>`;
}
const contextSelections=new WeakMap();
function captureContextSelection(){
  const sentence=$('.cloze-question'),hint=$('#context-selection-hint');
  const selection=window.getSelection();
  if(!sentence||!hint||!selection?.rangeCount||selection.isCollapsed)return;
  const inSentence=sentence.contains(selection.anchorNode)&&sentence.contains(selection.focusNode);
  const value=inSentence?selection.toString().trim():'';
  contextSelections.set(sentence,value);
  hint.textContent=value?'Выделено: '+value:'Выдели слово или выражение в английской фразе.';
}
document.addEventListener('selectionchange',captureContextSelection);
document.addEventListener('pointerdown',event=>{
  if(event.target.closest('#translate-context'))captureContextSelection();
});
function recallAnswer(session,word){
  return session.feedback.accepted.find(option=>normalizeAnswer(option,phrases())===normalizeAnswer(session.input,phrases()))??word.word;
}
let revealedStudyCard=null;
function studyIntro(a,words){
  const w=words[a.studyIndex],key=`${a.id}:${a.studyIndex}:${w.id}`;
  const revealed=revealedStudyCard===key;
  const term=esc(w.word),phraseDeck=phrases();
  return `<div class="study-top">
    <button class="text-btn" data-action="pause">${icon('chevron','back-icon')} Сохранить и выйти</button>
    <span>${day(a.module)} · ${phraseDeck?'Знакомство с фразами':'Знакомство со словами'}</span>${badge('Шаг 1 из 3','muted')}
  </div>
  <div class="study-container">
    <div class="study-intro-toolbar">
      ${exerciseProgress(a.studyIndex+1,words.length,phraseDeck?'Фраза':'Слово')}
      ${btn(a.studyIndex===words.length-1?'К проверке '+icon('arrow'):(phraseDeck?'Следующая фраза ':'Следующее слово ')+icon('arrow'),'next-word',revealed?'primary':'text-btn')}
    </div>
    <section class="study-flip" data-study-card data-flip-key="${esc(key)}" data-face="${revealed?'back':'front'}" tabindex="-1">
      <div class="study-flip-inner">
        <div class="neo word-study study-flip-face study-flip-front" ${revealed?'inert aria-hidden="true"':''}>
          <h1><button type="button" class="study-flip-label" data-study-flip aria-label="Показать перевод: ${term}"><span lang="en">${term}</span><span class="btn primary study-reveal-action" aria-hidden="true">Показать перевод</span></button></h1>
        </div>
        <section class="neo word-study study-flip-face study-flip-back" ${revealed?'':'inert aria-hidden="true"'}>
          ${studyCardPager(a.studyIndex,words.length)}
          <div class="word-label">${phraseDeck?'ФРАЗА':'СЛОВО'} ${String(a.studyIndex+1).padStart(2,'0')}</div>
          <div class="word-head">
            <h1><button type="button" class="study-flip-label" data-study-flip aria-label="Скрыть перевод: ${term}"><span lang="en">${term}</span></button></h1>
            ${studyCardActions(w,{bookmark:true})}
          </div>
          <div class="ipa">${esc(w.ipa)}</div>
          ${phraseDeck&&w.topic?`<p class="tiny">${esc(w.topic)}</p>`:''}
          <p class="word-translation">${esc(w.translations.join('; '))}</p>
          <div class="known-word-action">
            ${btn(icon('check')+' Уже знаю','known-word','subtle',`data-id="${esc(w.id)}"`)}
            <small>Исключить из упражнений и повторений</small>
          </div>
          <div class="divider"></div>
          <div class="word-examples">${w.examples.map(e=>`<div><p lang="en">${esc(e.en)}</p>${e.ru?`<span>${esc(e.ru)}</span>`:''}</div>`).join('')}</div>
          ${w.collocations?.length?`<div class="tags">${w.collocations.map(x=>badge(esc(x),'muted')).join('')}</div>`:''}
        </section>
      </div>
    </section>
  </div>`;
}

function flipStudyCard(card){
  const revealed=card.dataset.face==='front';
  const face=card.querySelector(revealed?'.study-flip-back':'.study-flip-front');
  const previous=card.querySelector(revealed?'.study-flip-front':'.study-flip-back');
  revealedStudyCard=revealed?card.dataset.flipKey:null;
  card.dataset.face=revealed?'back':'front';
  face.inert=false;
  face.removeAttribute('aria-hidden');
  face.querySelector('[data-study-flip]').focus({preventScroll:true});
  previous.inert=true;
  previous.setAttribute('aria-hidden','true');
  const next=card.previousElementSibling.querySelector('[data-action="next-word"]');
  next.classList.toggle('primary',revealed);
  next.classList.toggle('text-btn',!revealed);
}
let answerVoiceTarget;
const answerVoice=createVoiceInput({
  onTranscript: transcript=>answerVoiceTarget?.onTranscript(transcript),
  onStatus: (message,phase)=>answerVoiceTarget?.onStatus(message,phase)
});
function mountAnswerVoice(mic){
  const input=$('#answer'),status=$('#answer-voice-status');
  const current=()=>mic.isConnected&&route==='study'&&!studyMoving&&!state.session?.feedback;
  answerVoiceTarget={
    onTranscript: transcript=>{
      if(!current())return;
      input.value=phrases()?transcript:transcript.replace(/[.!?…]+$/u,'').trimEnd()||transcript;
      input.dispatchEvent(new Event('input',{bubbles:true}));
    },
    onStatus: (message,phase)=>{
      if(!current())return;
      const listening=phase==='listening';
      mic.innerHTML=icon(listening?'stopRecording':'microphone');
      mic.setAttribute('aria-label',listening?'Остановить запись':'Ответить голосом');
      mic.setAttribute('aria-pressed',String(listening));
      mic.setAttribute('aria-disabled',String(phase==='starting'||phase==='finishing'));
      status.textContent=message;
    }
  };
  mic.addEventListener('click',()=>{if(current())answerVoice.toggle();});
}

function studyPage({animateAnswer,animateResult}={}){const a=state.session;if(!a)return `${heading('Время для английского','Небольшой шаг к свободному владению языком.')}<div class="empty-state neo"><h2>${phrases()?'Начнём с десяти фраз?':'Начнём с десяти слов?'}</h2><p>Сначала познакомимся, затем проверим, что запомнилось.</p>${btn('Начать тренировку '+icon('arrow'),'train','primary')}</div>`;
  if(a.phase==='result')return resultPage(a,animateResult===a.id);
  if(a.exhausted)return `${heading('Все оставшиеся задания выполнены','Посмотри результат занятия.')}<div class="empty-state neo">${btn('Посмотреть результат','complete-session','primary')}</div>`;
  const words=a.wordIds.map(id=>deck().words.find(w=>w.id===id));
  if(a.phase==='study')return studyIntro(a,words);
  const t=a.tasks[a.index],w=deck().words.find(w=>w.id===t.wordId),c=t.type==='gaps'?w.clozeItems.find(c=>c.id===t.exerciseId):null;
  const {index:ix,total}=studyPosition(a);
  if(c&&!state.events.some(e=>e.type==='context_shown'&&e.sessionId===a.id&&e.exerciseId===c.id)){log('context_shown',{sessionId:a.id,exerciseId:c.id,wordId:w.id});save();}
  const allowsPronunciation = a.kind === 'initial' || a.kind === 'review' || a.kind === 'difficult';
  const showBookmark=canBookmarkAnsweredTask(a,t);
  const revealAnswer=Boolean(animateAnswer&&animateAnswer===t.attemptId);
  const isReview=a.kind==='review'||a.kind==='difficult';
  const compactRecall=t.type==='recall'&&isReview;
  const showVoiceMic=(t.type==='recall'||t.type==='gaps')&&!a.feedback;
  return `<div class="study-top"><button class="text-btn" data-action="pause">${icon('chevron','back-icon')} Сохранить и выйти</button><span>${a.kind==='difficult'?difficultLabel():a.kind==='final'?'Итоговая проверка':day(a.module)} · ${phaseLabel(t.type)}</span>${badge(a.kind==='initial'?(t.type==='recall'?'Шаг 2 из 3':'Шаг 3 из 3'):a.kind==='review'?'Повторение R'+a.stage:'Дополнительная практика','muted')}</div><div class="study-container">${exerciseProgress(ix+1,total,'Вопрос')}<section class="neo exercise-card ${allowsPronunciation||showBookmark||showVoiceMic?'with-speech':''} ${showVoiceMic?'voice-answer-card':''} ${showBookmark&&accountUser?'with-bookmark':''}" data-study-card tabindex="-1">${showVoiceMic?`<div class="exercise-card-actions">${entryAction(`<button class="btn icon-btn" id="answer-mic" type="button" aria-label="Ответить голосом" aria-pressed="false">${icon('microphone')}</button>`,'Ответить голосом')}</div>`:''}${a.feedback&&(allowsPronunciation||showBookmark)?`<div class="exercise-card-actions">${studyCardActions(w,{speech:allowsPronunciation,bookmark:showBookmark})}</div>`:''}<div class="exercise-kicker">${t.type==='gaps'?(phrases()?'ВОССТАНОВИ ФРАЗУ В КОНТЕКСТЕ':'ВОССТАНОВИ СЛОВО В КОНТЕКСТЕ'):t.type==='enru'?'ВСПОМНИ РУССКОЕ ЗНАЧЕНИЕ':(phrases()?'ВСПОМНИ АНГЛИЙСКУЮ ФРАЗУ':'ВСПОМНИ АНГЛИЙСКОЕ СЛОВО')}</div><h1 class="exercise-question ${t.type==='gaps'?'cloze-question':''}" lang="${t.type==='recall'?'ru':'en'}">${c?gapSentence(c,a,revealAnswer):esc(t.type==='enru'?w.word:w.recallPrompt||w.translations.join('; '))}${t.type==='recall'&&a.feedback?` <span class="recall-solution">— <span lang="en" class="gap-answer${revealAnswer?' gap-reveal':''}">${esc(recallAnswer(a,w))}</span></span>`:''}</h1>${c?`<p class="exercise-translation">${esc(c.ru)}</p>`:t.type==='enru'?'<p class="exercise-translation">Введи одно из русских значений</p>':''}${c&&a.feedback?contextPhraseActions():''}<form id="answer-form" aria-label="Ответ на вопрос ${ix+1}"><label for="answer" class="sr-only">${t.type==='enru'?'Русский перевод':(phrases()?'Английская фраза':'Английское слово')}</label><div class="study-answer-row">${studyCardPager(ix,total)}<input id="answer" data-session-id="${esc(a.id)}" data-task-index="${a.index}" data-task-id="${esc(t.attemptId)}" data-phase="${esc(a.phase)}" class="neo-input answer-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" lang="${t.type==='enru'?'ru':'en'}" placeholder="${t.type==='enru'?'Введи перевод…':(phrases()?'Введи английскую фразу…':'Введи английское слово…')}" value="${esc(a.input)}" ${a.feedback?'disabled':''} ${compactRecall?'':'aria-describedby="answer-help"'}></div>${compactRecall?'':`<div id="answer-help" class="input-hint">${a.feedback?'':t.type==='gaps'?(phrases()?'Введи пропущенную фразу':'Введи только пропущенное слово'):(phrases()?'Регистр, лишние пробелы и знак в конце не учитываются':'Регистр и пробелы по краям не учитываются')}</div>`}${showVoiceMic?'<p id="answer-voice-status" class="answer-voice-status" role="status"></p>':''}${a.feedback?feedbackHTML(a,w,c,t.type,revealAnswer):btn('Проверить '+icon('arrow'),'check','primary full','type="submit"')}</form>${a.kind!=='final'&&!a.feedback?`<div class="known-word-action">${btn(phrases()?'Уже знаю эту фразу':'Уже знаю это слово','known-word','text-btn',`data-id="${esc(w.id)}" type="button"`)}</div>`:''}</section>${isReview?'':`<div class="exercise-foot">${icon('lock')} Ответ сохраняется автоматически <span>Enter — ${a.feedback?(nextUnansweredTask(a)<0?'посмотреть результат':'продолжить'):'проверить'}</span></div>`}</div>`;
}
function feedbackHTML(a,w,c,type,animate){
  const f=a.feedback;
  const solution=c?completedGapSentence(c,a.input):
    type==='recall'?recallAnswer(a,w):'';
  const message=f.correct?'Верно!':f.typo?'Опечатка не засчитывается.':'Ответ неверный.';
  const shape=f.correct?'<path pathLength="1" d="M4.5 12.5 9.5 17.5 19.5 7"/>':
    '<path pathLength="1" d="M6 6 18 18"/><path pathLength="1" d="M18 6 6 18"/>';
  const status=`<div class="answer-status ${f.correct?'answer-success':'answer-error'}" role="status">
    <span class="sr-only">${message}</span>
    ${solution?`<span class="sr-only" lang="en">${esc(solution)}</span>`:''}
    <svg class="answer-mark ${f.correct?'answer-check':'answer-cross'}${animate?' answer-mark-reveal':''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>
    ${type==='enru'&&!f.correct?`<p class="answer-correction">Правильный ответ: <strong lang="ru">${esc(f.accepted.join(' / '))}</strong></p>`:''}
  </div>`;
  return status+btn(nextUnansweredTask(a)<0?'Посмотреть результат '+icon('arrow'):'Продолжить '+icon('arrow'),'next-question','primary full','type="button"');
}
function vibrateAnswer(correct){
  if(typeof navigator.vibrate!=='function'||!matchMedia('(any-pointer: coarse)').matches||
    !matchMedia('(prefers-reduced-motion: no-preference)').matches)return;
  try{navigator.vibrate(correct?30:[30,65,30]);}catch{}
}
async function checkCurrent(){
  const a=state.session;
  if(studyMoving||!a||a.feedback||a.phase==='result'||a.phase==='study')return;
  const answer=$('#answer')?.value??a.input;
  if(!normalize(answer)){toast('Введи ответ или «—», если пока не помнишь слово.');$('#answer')?.focus();return;}
  answerVoice.cancel({silent:true});
  const t=a.tasks[a.index],w=deck().words.find(w=>w.id===t.wordId);
  const accepted=practiceAnswers(t,w);
  const variants=phraseAnswerVariants(t,w,accepted,a.deckId);
  const result=checkAnswer(answer,[...accepted,...variants],phrases()&&t.type!=='enru');
  const attempt={id:t.attemptId,type:'attempt',at:new Date().toISOString(),date:today(),deckId:state.activeDeckId,sessionId:a.id,wordId:w.id,exerciseId:t.exerciseId||`${w.id}:${t.type}`,exerciseType:t.type,answer,...result};
  appendEvent(state,attempt);
  a.answers.push(attempt);a.input=answer;a.feedback={...result,accepted};
  if(a.cardDrafts)delete a.cardDrafts[t.attemptId];
  studyMoving=true;
  try{
    vibrateAnswer(result.correct);
    if(t.type==='gaps'&&state.settings.autoSpeakPhrase===true&&state.settings.sound&&'speechSynthesis' in window){
      const context=w.clozeItems.find(item=>item.id===t.exerciseId);
      if(context)pronounceGapPhrase(context,answer);
    }
    await save();
    render({animateAnswer:t.attemptId});
    $('[data-action="next-question"]')?.focus({preventScroll:true});
  }
  finally{studyMoving=false;}
}
async function nextQuestion(){
  const a=state.session;
  if(studyMoving||!a?.feedback)return;
  const index=nextUnansweredTask(a);
  if(index<0){
    studyMoving=true;
    try{await completeSession();}finally{studyMoving=false;}
    return;
  }
  const direction=index>a.index?1:-1;
  selectPracticeTask(a,index,deck().words);
  await showTurnedStudyCard(direction,'answer');
}
async function completeSession(){const a=state.session;if(!a||a.phase==='result')return;
  const result=sessionScores(a),{scores,counts,success,missed}=result;
  appendEvent(state,{...makeEvent(state,'session_completed'),id:`${a.id}:completed`,sessionId:a.id,module:a.module,stage:a.stage,kind:a.kind,scores,counts,success,missed,wordIds:[...a.wordIds],count:a.wordIds.length});
  a.result=result;a.phase='result';a.feedback=null;delete a.exhausted;
  delete a.cardDrafts;
  try{localStorage.removeItem('lexicon-draft');}catch{}await save();render({animateResult:a.id});window.scrollTo({top:0,behavior:'instant'});
}
const journeyStages=['Изучение','R1','R2','R3','R4','R5'];
function wordJourney(a,learning,active,phraseDeck){
  if(!a.wordIds.some(id=>learning.wordProgress[id]))return '';
  const stage=active.length?Math.min(...active.map(([,word])=>word.stage)):-1;
  const completion=learning.sessions.find(session=>session.sessionId===a.id);
  const justPassed=completion?.success&&['initial','review'].includes(a.kind)&&stage===a.stage&&
    active.every(([,word])=>word.stage>stage||word.lastSuccessDate===completion.date)?stage:-1;
  return `<section class="neo word-journey" aria-labelledby="word-journey-title">
    <h2 id="word-journey-title">${phraseDeck?'Путь фраз занятия':'Путь слов занятия'}</h2>
    <ol class="journey-steps" aria-label="${phraseDeck?'Общий путь фраз занятия':'Общий путь слов занятия'}">
      ${journeyStages.map((label,index)=>{
        const done=index<=stage,passed=index===justPassed;
        return `<li class="${done?'is-done':''} ${passed?'just-passed journey-animate':''}" ${index===stage?'aria-current="step"':''}>
          <span class="journey-marker" aria-hidden="true">${done?icon('check'):'<span></span>'}</span>
          <span>${label}</span><span class="sr-only"> — ${passed?'пройдено в этом занятии':done?'пройдено':'впереди'}</span>
        </li>`;
      }).join('')}
    </ol>
  </section>`;
}
function resultSchedule(active,difficult,phraseDeck){
  const scheduled=active.map(([,word])=>word).filter(word=>word.stage>=0&&word.stage<5&&word.nextDate);
  const reviewDate=scheduled.map(word=>word.nextDate).sort()[0];
  const practiceDate=active.map(([id])=>difficult[id]?.date).filter(Boolean).sort()[0];
  const practiceFirst=practiceDate&&(!reviewDate||practiceDate<reviewDate);
  const date=practiceFirst?practiceDate:reviewDate;
  if(!date){
    const cycleComplete=active.length&&active.every(([,word])=>word.stage===5);
    return {label:'Следующее повторение',value:cycleComplete?'Цикл R5 завершён':'Не назначено'};
  }
  const stages=new Set(scheduled.filter(word=>word.nextDate===date).map(word=>word.stage+1));
  const stage=!practiceFirst&&stages.size===1?'R'+[...stages][0]:'';
  const label=practiceFirst?(phraseDeck?'Практика сложных фраз':'Практика сложных слов'):'Следующее повторение';
  const overdue=date<today()?'просрочено':'';
  return {label,value:`<time datetime="${esc(date)}">${esc(fmt(date,true))}</time>
    ${[stage,overdue].filter(Boolean).map(detail=>`<span class="result-due-detail"> · ${detail}</span>`).join('')}`};
}
function resultPage(a,animateBookmark){
  const sessionDeck=state.decks.find(d=>d.deck.id===a.deckId);
  const r=a.result,p=a.deckId===state.activeDeckId?progress():derive(state,a.deckId);
  const phraseDeck=isPhraseDeck(sessionDeck),count=a.wordIds.length;
  const counts=r.counts||{recall:a.kind==='final'?50:count,gaps:a.kind==='final'?20:count,enru:100};
  const missed=r.missed.filter(id=>!p.known.has(id));
  const active=a.wordIds.filter(id=>p.wordProgress[id]&&!p.known.has(id)).map(id=>[id,p.wordProgress[id]]);
  const next=resultSchedule(active,p.difficult,phraseDeck);
  const practiced=new Set(a.answers.map(answer=>answer.wordId)).size;
  const units=phraseDeck?{one:'фразу',few:'фразы',many:'фраз'}:{one:'слово',few:'слова',many:'слов'};
  const unit=units[new Intl.PluralRules('ru').select(practiced)]||units.many;
  const scores=a.kind==='final'?['enru','recall','gaps']:['recall','gaps'];
  const headingText=r.success?'Занятие завершено':'Закрепим ещё немного';

  return `<div class="result-container">
    <section class="neo result-summary" aria-labelledby="result-title">
      <h1 id="result-title">${headingText}</h1>
      <dl class="result-facts">
        <div><dt>Практика за занятие</dt><dd class="result-practiced">${formatCount(practiced)} ${unit}</dd></div>
        <div><dt>${next.label}</dt><dd class="result-due">${next.value}</dd></div>
      </dl>
      <div class="result-book${animateBookmark?' bookmark-appears':''}" aria-hidden="true">
        <span class="result-book-page"></span><span class="result-book-page right"></span><span class="result-bookmark"></span>
      </div>
    </section>
    ${!r.success?`<p class="result-note">Для зачёта нужно минимум ${Math.ceil(counts.recall*.8)} из ${counts.recall} в Active Recall и ${Math.ceil(counts.gaps*.8)} из ${counts.gaps} в Fill in the Gaps.</p>`:''}
    ${cloudStatus.localError?'<p class="result-note">Не удалось сохранить результат. Скачай резервную копию в настройках.</p>':''}
    <p id="result-save-state" class="result-note" role="status">${esc(statusText(cloudStatus,accountUser))}</p>
    <div class="result-scores">${scores.map(type=>{
      const passed=r.scores[type]>=Math.ceil(counts[type]*.8);
      return `<section class="neo"><span>${phaseLabel(type)}</span><strong>${r.scores[type]}<em> из ${counts[type]}</em></strong>
        ${type==='enru'?'':badge(passed?'Порог достигнут':'Нужна практика',passed?'success':'warning')}</section>`;
    }).join('')}</div>
    ${wordJourney(a,p,active,phraseDeck)}
    ${missed.length?`<section class="neo result-errors"><h2>${phraseDeck?'Фразы':'Слова'} для закрепления: ${missed.length}</h2>
      ${a.answers.filter(x=>!x.correct&&!p.known.has(x.wordId)).map(e=>{
        const w=sessionDeck.words.find(w=>w.id===e.wordId),c=w.clozeItems.find(c=>c.id===e.exerciseId);
        return `<div class="error-review"><div><strong>${esc(w.word)}</strong>${badge(e.typo?'Опечатка':phaseLabel(e.exerciseType),'muted')}</div>
          <p><s>${esc(e.answer)}</s> ${icon('arrow')} <strong>${esc(c?.acceptedAnswers[0]||w.word)}</strong></p>
          <p lang="en">${esc(c?c.en.replace('{{gap}}',c.acceptedAnswers[0]):w.examples[0].en)}</p>
          <span>${esc(c?.ru||w.examples[0].ru||w.translations.join('; '))}</span></div>`;
      }).join('')}</section>`:''}
    <div class="button-row result-actions">
      ${btn(r.success?'К плану на сегодня '+icon('arrow'):'Попробовать ещё раз '+icon('repeat'),'after-result','primary')}
      ${btn('Вернуться к обзору','finish','subtle')}
    </div>
  </div>`;
}

async function startFinal(){const p=progress(),numbers=[...new Set(deck().words.map(w=>w.module))];if(deck().words.length<1000||numbers.length<100||deck().words.some(w=>!p.known.has(w.id)&&p.wordProgress[w.id]?.stage!==5)||Object.keys(p.difficult).length){toast('Итоговая проверка откроется после загрузки 1000 слов, R5 или отметки «Уже знаю» для каждого слова и закрытия сложных слов.');return;}if(hasPendingSession())return;const tasks=[...shuffle(deck().words).slice(0,100).map(w=>({type:'enru',wordId:w.id})),...shuffle(deck().words).slice(0,50).map(w=>({type:'recall',wordId:w.id})),...shuffle(deck().words).slice(0,20).map(w=>{const c=selectContext(w,p.used);return {type:'gaps',wordId:w.id,exerciseId:c.id,reused:p.used.has(c.id)};})];state.session={id:uid(),deckId:state.activeDeckId,module:null,kind:'final',stage:5,startedAt:new Date().toISOString(),wordIds:[...new Set(tasks.map(t=>t.wordId))],tasks,phase:'enru',index:0,answers:[],input:'',feedback:null};log('session_started',{sessionId:state.session.id,kind:'final'});await save();navigate('study');}
function speakingPage(){
  const title=heading('Разговорная практика','');
  if(!speakingConfig.enabled)return title+'<p>Раздел пока недоступен.</p>';
  if(!accountUser)return title+'<p><a class="btn primary" href="#auth">Войти в Lexicon</a></p>';
  return title+'<div id="speaking-root"><p role="status">Загружаем голосовой раздел…</p></div>';
}
function clearSpeaking(){
  const closing=unmountSpeaking?.();
  unmountSpeaking=undefined;
  speakingView=undefined;
  speakingAccount=undefined;
  return closing;
}
function mountSpeakingPage(){
  const root=$('#speaking-root');
  if(!root)return;
  speakingView=root;
  speakingAccount=accountUser.id;
  import('./speaking.js?v=15').then(({mountSpeaking})=>{
    if(speakingView!==root||route!=='speaking')return;
    unmountSpeaking=mountSpeaking(root,{
      endpoint:speakingConfig.endpoint||new URL('/functions/v1/tutor',cloudConfig.url).href,
      publishableKey:cloudConfig.publishableKey,
      getAccessToken:async()=>{
        const {data}=await cloud.client.auth.getSession();
        return data.session?.user.id===speakingAccount?data.session.access_token:null;
      },
    });
  }).catch(()=>{if(speakingView===root)root.textContent='Не удалось загрузить голосовой раздел. Обнови страницу.';});
}
function profilePage(){
  return heading('Профиль','Управляй аккаунтом и облачным сохранением.')+
    accountPanel({configured,user:accountUser,status:cloudStatus,guestAvailable});
}
const mobileWordCard=matchMedia('(max-width: 767px)');
function fitStudyWord(){
  if(!state||phrases())return;
  const heading=document.querySelector('.word-study .word-head h1');
  if(!heading)return;
  heading.style.removeProperty('font-size');
  heading.style.removeProperty('white-space');
  if(!mobileWordCard.matches||!heading.clientWidth)return;
  const width=heading.getBoundingClientRect().width;
  const size=parseFloat(getComputedStyle(heading).fontSize);
  const minimum=Math.min(size,parseFloat(getComputedStyle(document.documentElement).fontSize)*.875);
  const range=document.createRange();
  range.selectNodeContents(heading);
  heading.style.whiteSpace='nowrap';
  const fits=()=>range.getBoundingClientRect().width<=width;
  if(!fits()){
    let low=minimum,high=size;
    heading.style.fontSize=low+'px';
    if(fits()){
      while(high-low>.25){
        const candidate=(low+high)/2;
        heading.style.fontSize=candidate+'px';
        if(fits())low=candidate;else high=candidate;
      }
      heading.style.fontSize=low+'px';
      return;
    }
  }
  heading.style.removeProperty('white-space');
}
window.addEventListener('resize',fitStudyWord);
document.fonts?.addEventListener('loadingdone',fitStudyWord);
function pairsPage(){
  return `${heading('Найти пары',`Соедини английские ${phrases()?'фразы':'слова'} с их переводами. За пару с первой попытки — 2 очка, за пару после ошибки — 1.`)}
    <section class="neo pair-panel" aria-label="Квиз «Найти пары»" id="pairs-quiz"></section>`;
}
function applyTheme(theme){
  const root=document.documentElement;
  root.removeAttribute('data-theme-lookup');
  root.dataset.theme=theme;
  document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#1b221e':'#f7f5ef';
  try{if(localStorage.getItem('lexicon-theme')!==theme)localStorage.setItem('lexicon-theme',theme);}catch{}
}
function render(options={}){
  if(!authReady)return;
  answerVoiceTarget=null;
  answerVoice.cancel({silent:true});
  if(route!=='study'||state?.session?.phase!=='study')revealedStudyCard=null;
  const theme=state?.settings.theme || document.documentElement.dataset.theme || 'light';
  applyTheme(theme);
  const app=$('#app');
  const recovering=Boolean(accountUser && recoveryUser===accountUser.id);
  if(recovering || (!accountUser && (!guestMode || route==='auth' || route==='profile'))){
    if(speakingView)clearSpeaking();
    app.dataset.route='auth';
    authScreen.mount(app,theme==='dark',{ready:Boolean(cloud?.client)&&!authStartupFailed,unavailable:authStartupFailed||!configured,recovery:recovering});
    return;
  }
  if(route==='speaking'&&speakingView&&speakingAccount===accountUser?.id){
    const themeButton=app.querySelector('[data-action="theme"]');
    const dark=state.settings.theme==='dark';
    themeButton?.setAttribute('aria-label',dark?'Светлая тема':'Тёмная тема');
    if(themeButton)themeButton.innerHTML=icon(dark?'sun':'moon');
    paintCloudStatus();
    return;
  }
  if(speakingView)clearSpeaking();
  app.dataset.route=route;
  const pages={dashboard,today:todayPage,vocabulary:vocabularyPage,dictionary:externalDictionaryPage,favorites:favoritesPage,roadmap:roadmapPage,statistics:statisticsPage,profile:profilePage,settings:settingsPage,study:()=>studyPage(options),speaking:speakingPage,pairs:pairsPage};
  app.innerHTML=shell((route==='study'?`<p class="study-deck">${esc(deckLabel(deck()))}</p>`:'')+(pages[route]||dashboard)());
  const answerMic=$('#answer-mic');
  if(answerMic)mountAnswerVoice(answerMic);
  if(route==='settings')updateVoiceSelector();
  if(route==='pairs')pairsQuiz.mount($('#pairs-quiz'),{deck:deck(),scope});
  if(route==='study')fitStudyWord();
  if(route==='speaking')mountSpeakingPage();
  if(options.focusAnswer!==false&&route==='study'&&state.session?.phase!=='study'&&!state.session?.feedback)requestAnimationFrame(()=>{if(!studyMoving&&!app.inert)$('#answer')?.focus();});
}
async function actions(action,el){
  if(action==='deck-settings'){
    navigate('settings');
    const panel=$('#deck-settings');
    if(!panel)return;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.classList.add('deck-settings-highlight');
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'nearest',behavior:reduce?'instant':'smooth'});
    return;
  }
  if(action==='close')return closeModal();
  if(action==='quick-lookup')return openDictionaryOverlay('',el);
  if(action==='translate-context'){
    if(route!=='study'||state.session?.phase!=='gaps'||!state.session.feedback)return;
    captureContextSelection();
    const selected=contextSelections.get($('.cloze-question'));
    if(!selected)return toast('Сначала выдели слово или выражение в английской фразе.');
    let query;
    try{query=searchWord(selected.replace(/^\p{P}+|\p{P}+$/gu,'').trim());}
    catch(error){return toast(error.message);}
    openDictionaryOverlay(query,el);
    return;
  }
  if(action==='turn-study-card')return turnStudyCard(Number(el.dataset.direction));
  if(action==='dictionary-speak')return pronounceWord(el.dataset.word);
  if(action==='favorite-pronunciation'){
    const target=favorites,row=target.rows.find(r=>r.entry_key===el.dataset.key);
    if(!row||!accountUser||target.pending.has(row.entry_key))return;
    target.pending.add(row.entry_key);render();
    try{
      const entries=await lookupWord(row.word,{revision:row.source_revision,signal:AbortSignal.timeout(20000)});
      const original=entries.find(e=>e.translation===row.translation);
      if(!original)throw new Error('Не удалось найти сохранённое значение в исходной статье.');
      await target.addPronunciations(row,original.pronunciations);
      if(target===favorites)toast(original.pronunciations.length?'Произношение сохранено.':'В исходной статье нет транскрипции. Доступна кнопка «Озвучить».');
    }finally{
      target.pending.delete(row.entry_key);
      if(target===favorites&&route==='favorites'){
        render();
        $('#content')?.focus({preventScroll:true});
      }
    }
    return;
  }
  if(action==='favorites-refresh')return refreshFavorites();
  if(action==='favorite-remove'){
    const target=favorites,key=el.dataset.key;
    const index=target.rows.findIndex(row=>row.entry_key===key);
    if(index<0||!accountUser||target.pending.has(key))return;
    target.pending.add(key);
    el.disabled=true;
    let removed=false;
    try{
      await target.remove(key);
      removed=true;
      if(target===favorites)toast('Удалено из избранного');
    }finally{
      target.pending.delete(key);
      if(target===favorites&&route==='favorites'){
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
  }
  if(action==='favorite-toggle'||action==='study-favorite-toggle'){
    const word=action==='study-favorite-toggle'?currentBookmarkWord():null;
    const search=el.closest('.dictionary-overlay')?overlayDictionary:dictionary;
    const entry=action==='favorite-toggle'?search.results[Number(el.dataset.index)]:
      word?.id===el.dataset.id?deckFavoriteEntry(word,deck().deck.title):null;
    if(!entry||!accountUser)return;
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
      if(target===favorites&&route==='favorites')render();
      if(target===favorites){paintDictionaryResults();paintStudyBookmark();}
    }
    return;
  }
  if(action==='clear-search'||action==='reset-filters'){
    filters.search='';
    if(action==='reset-filters'){
      filters.module='';filters.status='all';
      $('#module-filter').value='';$('#status-filter').value='all';
    }
    $('#word-search').value='';
    $('#word-list').innerHTML=wordList();
    $('#word-search').focus();
    return;
  }
  if(action==='refresh-decks')return refreshDecks();
  if(action==='rename-deck'){if(!sharedDecks?.admin)throw new Error('Требуются права администратора.');return showModal('Переименовать колоду',`<label for="deck-title">Название для всех пользователей</label><input id="deck-title" class="neo-input full" maxlength="200" value="${esc(deck().deck.title)}">${btn('Сохранить название','save-deck-title','primary full')}`);}
  if(action==='save-deck-title'){const title=$('#deck-title').value.trim();const pkg=structuredClone(sharedDecks?.rows.find(r=>r.id===state.activeDeckId)?.package||deck());pkg.deck.title=title;await sharedDecks.publish(pkg);installSharedDecks(state,sharedDecks.rows);await save();closeModal();render();return toast('Название колоды обновлено для всех пользователей.');}

  if(action==='complete-session')return completeSession();
  if(action==='known-word'||action==='relearn-word'){
    if(studyMoving)return;
    const known=action==='known-word';setWordKnown(state,el.dataset.id,known);try{localStorage.removeItem('lexicon-draft');}catch{}
    if(!await save())return;closeModal();if(route==='study'&&!state.session)navigate('dashboard');else render();
    return toast(known?'Слово уже знакомо. Оно исключено из урока и SRS.':'Слово возвращено в первичное изучение.');
  }
  if(action.startsWith('cloud-'))return cloudAction(action,el);
  if(action==='theme'){state.settings.theme=state.settings.theme==='dark'?'light':'dark';applyTheme(state.settings.theme);await save();return render();}
  if(action==='notifications'){closeModal();return navigate('today');}
  if(action==='train')return train();
  if(action==='reviews')return train(true);
  if(action==='new')return startNew();
  if(action==='review')return startSession(Number(el.dataset.module),'review',el.dataset.stage===undefined?undefined:Number(el.dataset.stage));
  if(action==='difficult'){if(hasPendingSession())return;return startSession(null,'difficult');}
  if(action==='word')return showWord(el.dataset.id);
  if(action==='module')return showModule(Number(el.dataset.module));
  if(action==='preview')return previewStudy(Number(el.dataset.module));
  if(action==='import')return showImport();
  if(action==='schema')return showSchema();
  if(action==='import-instructions')return showImportInstructions();
  if(action==='phrase-sources')return showModal('Отбор фраз и источники',phraseSourcesHTML(),true);
  if(action==='sample')return download(starter,'lexicon-starter-20-words.json');
  if(action==='download-course'){if(!bundledCatalog){const r=await fetch(CATALOG_URL);if(!r.ok)throw new Error('Course unavailable');bundledCatalog=await r.json();}return download(bundledCatalog,'lexicon-b1-b2-1000-full-srs.json');}
  if(action==='sources')return showModal(copy.courseTitle,courseSourcesHTML(),true);
  if(action==='download-sources'){const r=await fetch('./data/sources.md');if(!r.ok)throw new Error('Source file unavailable');return download(await r.text(),'lexicon-course-sources.md','text/markdown;charset=utf-8');}
  if(action==='download-schema'){const res=await fetch('./data/import.schema.json');return download(await res.json(),'lexicon-import.schema.json');}
  if(action==='confirm-import')return confirmImport();
  if(action==='backup')return backup();
  if(action==='restore')return restoreModal();
  if(action==='backup-before-restore'){backup();$('#restore-confirm').disabled=false;return;}
  if(action==='confirm-restore'){if(!pendingImport?.backup)return;const previous=state;state=structuredClone(pendingImport.backup.state);delete state.sync;if(!await save()){state=previous;return;}try{localStorage.removeItem('lexicon-draft');}catch{}closeModal();navigate('dashboard');return toast('Резервная копия восстановлена.');}
  if(action==='markdown')return markdown();
  if(action==='resume'){closeModal();if(state.session)state.activeDeckId=state.session.deckId;await save();return navigate('study');}
  if(action==='pause'){await save();navigate('dashboard');return;}
  if(action==='next-word'){
    const a=state.session;
    if(studyMoving||a?.phase!=='study')return;
    if(a.studyIndex<a.wordIds.length-1)return turnStudyCard(1,'next-word');
    selectPracticeTask(a,0,deck().words);
    return showTurnedStudyCard(1,'answer');
  }
  if(action==='check')return checkCurrent();
  if(action==='next-question')return nextQuestion();
  if(action==='finish'){state.session=null;finishPendingCatalogActivation(state);await save();navigate('dashboard');return;}
  if(action==='after-result'){const a=state.session,success=a.result.success;state.session=null;finishPendingCatalogActivation(state);await save();if(a.deckId!==state.activeDeckId){navigate('dashboard');toast(copy.ready);return;}if(success)return navigate('today');if(a.kind==='final')return startFinal();if(a.kind==='review'||a.kind==='difficult'){navigate('today');toast('Следующая попытка назначена на завтра.');return;}return startSession(a.module,a.kind);}
  if(action==='final')return startFinal();
  if(action==='preview-speech-voice')return pronounceWord('Hello! What are you up to today?',deck().deck.pronunciation||'en-GB',{preview:true});
  if(action==='sound'){state.settings.sound=!state.settings.sound;await save();return render();}
  if(action==='auto-speak-phrase'){
    state.settings.autoSpeakPhrase=state.settings.autoSpeakPhrase!==true;
    await save();
    return render();
  }
  if(action==='speak-phrase'){
    const session=state.session;
    const task=session?.tasks?.[session.index];
    if(route==='study'&&session?.phase==='gaps'&&session.feedback&&task?.type==='gaps'){
      const word=deck().words.find(word=>word.id===task.wordId);
      const context=word?.clozeItems.find(item=>item.id===task.exerciseId);
      if(context)pronounceGapPhrase(context,session.input);
    }
    return;
  }
  if(action==='speak'){const w=deck().words.find(w=>w.id===el.dataset.id);if(w)pronounceWord(w.word,deck().deck.pronunciation||'en-GB');return;}
  if(action==='reset'||action==='delete-deck'){if(action==='delete-deck'&&state.decks.length===1)return toast('Сначала добавь другую колоду. Единственную колоду можно только обнулить.');showModal(action==='reset'?'Начать с чистого листа?':'Удалить эту колоду?',`<p>${action==='reset'?'Все результаты, ответы и расписание повторений активной колоды будут удалены. Слова останутся.':'Колода и вся её история будут удалены с этого устройства.'}</p><p>Сначала сохрани резервную копию. Затем станет доступно подтверждение.</p>${btn('Скачать резервную копию','backup-before-reset','subtle full')}${btn(action==='reset'?'Обнулить прогресс':'Удалить колоду','confirm-reset','danger full',`data-mode="${action}" disabled id="reset-confirm"`)}`);return;}
  if(action==='backup-before-reset'){backup();$('#reset-confirm').disabled=false;return;}
  if(action==='confirm-reset'){state.events=state.events.filter(e=>e.deckId!==state.activeDeckId);if(state.session?.deckId===state.activeDeckId)state.session=null;if(el.dataset.mode==='delete-deck'){state.decks=state.decks.filter(d=>d.deck.id!==state.activeDeckId);state.activeDeckId=state.decks[0].deck.id;}try{localStorage.removeItem('lexicon-draft');}catch{}await save();closeModal();navigate('dashboard');return toast('Готово. Можно начать заново.');}
  if(action==='help')return showModal('Десять слов. Пять повторений.',`
    <div class="help-steps">
      <section><h3>Познакомься</h3><p>10 слов, транскрипции, переводы и живые примеры.</p></section>
      <section><h3>Вспомни самостоятельно</h3><p>Переведи с русского на английский и заполни пропуски. Нужны 80% отдельно в каждом упражнении. «Уже знаю» исключает слово из урока и SRS; новые слова взамен не добавляются.</p></section>
      <section><h3>Возвращайся к знакомому</h3><p>R — от английского repeat, «повторять». R1–R5 — пять последовательных повторений. После успешного изучения R1 назначается через 1 день. Затем R2, R3, R4 и R5 — через 2, 4, 7 и 16 дней после предыдущего успешно пройденного этапа. Если пропустишь день, повторение останется в плане, а следующий срок отсчитается от фактической даты успешного занятия. Если упражнение не зачтено, попробуй снова на следующий день. Слова с ошибками попадут в «Сложные слова» для дополнительной практики.</p></section>
    </div>
    <div class="notice">Без аккаунта прогресс хранится в этом браузере. Войди через иконку профиля, чтобы продолжать занятия на других устройствах. Резервную копию можно скачать в любое время.</div>`);
}
const studyInteractive='button,a,input,select,textarea,label,summary,[contenteditable]';
let swipedStudyCard;
document.addEventListener('click',e=>{
  const card=e.target.closest('[data-flip-key]');
  if(card&&!studyMoving&&!(swipedStudyCard===card&&e.detail>0)&&
      (e.target.closest('[data-study-flip]')||(!e.target.closest(studyInteractive)&&window.getSelection()?.isCollapsed))){
    flipStudyCard(card);
    return;
  }
  const el=e.target.closest('[data-action]');
  if(el&&!el.disabled){e.preventDefault();actions(el.dataset.action,el).catch(err=>{console.error(err);toast('Не удалось выполнить действие. '+err.message);});}
  if(e.target.classList.contains('modal-backdrop'))closeModal();
});
document.addEventListener('submit',e=>{
  const form=e.target;
  if(form.id==='dictionary-search-form'||form.id==='dictionary-overlay-form'){
    e.preventDefault();
    searchDictionary(form.id==='dictionary-overlay-form'?overlayDictionary:dictionary,form.elements.query.value);
    return;
  }
  if(e.target.id==='new-password-form'){e.preventDefault();const form=e.target,button=form.querySelector('button');button.disabled=true;cloud.updatePassword($('#new-password').value).then(()=>{closeModal();toast('Пароль обновлён.');}).catch(err=>authMessage(err.message)).finally(()=>button.disabled=false);return;}if(e.target.id==='answer-form'){e.preventDefault();if(state.session?.feedback)nextQuestion();else checkCurrent();}});
document.addEventListener('input',e=>{if(e.target.id==='dictionary-search-form-query')dictionary.query=e.target.value;if(e.target.id==='dictionary-overlay-form-query')overlayDictionary.query=e.target.value;if(e.target.id==='answer'){const a=state.session;if(!a)return;a.input=e.target.value;try{localStorage.setItem('lexicon-draft',JSON.stringify({sessionId:a.id,index:a.index,taskId:a.tasks[a.index]?.attemptId,phase:a.phase,input:a.input}));}catch{}clearTimeout(saveTimer);saveTimer=setTimeout(save,250);}if(e.target.id==='word-search'){filters.search=e.target.value;$('#word-list').innerHTML=wordList();}});
document.addEventListener('change',async e=>{const el=e.target;try{if(el.id==='speech-voice')return setVoicePreference(el.value);if(el.id==='import-file')await previewImport(el.files[0]);if(el.id==='restore-file')await previewRestore(el.files[0]);if(el.id==='module-filter'){filters.module=el.value;$('#word-list').innerHTML=wordList();}if(el.id==='status-filter'){filters.status=el.value;$('#word-list').innerHTML=wordList();}if(el.id==='deck-select'){if(state.session&&state.session.phase!=='result'){render();toast('Сначала заверши текущую тренировку.');return;}state.session=null;state.activeDeckId=el.value;filters={search:'',module:'',status:'all'};await save();render();}}catch(err){toast(err.message);}});
document.addEventListener('keydown',e=>{const modal=$('[role="dialog"]');if(modal){
  if(e.key==='Escape')closeModal();if(e.key==='Tab'){const els=[...modal.querySelectorAll('button:not(:disabled),a[href],input,select,summary,[tabindex="0"]')].filter(x=>x.getClientRects().length),first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}return;}
  if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&e.target.closest('[data-study-card]')&&
    !e.target.closest('input,textarea,select,[contenteditable]')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
    e.preventDefault();
    turnStudyCard(e.key==='ArrowRight'?1:-1);
    return;
  }
  if(e.key==='Enter'&&route==='study'&&$('#app').dataset.route==='study'&&state.session?.feedback&&!e.target.closest('button,[role="search"]')){e.preventDefault();nextQuestion();}});
$('.skip-link').addEventListener('click',e=>{
  const main=$('#content');
  if(!main)return;
  e.preventDefault();
  main.focus();
  main.scrollIntoView({block:'start'});
});
let studySwipe;
document.addEventListener('pointerdown',event=>{
  swipedStudyCard=null;
  const card=event.target.closest('[data-study-card]');
  if(event.isPrimary&&event.pointerType==='touch'&&card&&
      (!event.target.closest(studyInteractive)||event.target.closest('.study-flip-front'))){
    studySwipe={id:event.pointerId,card,x:event.clientX,y:event.clientY};
  }
});
document.addEventListener('pointercancel',event=>{if(studySwipe?.id===event.pointerId)studySwipe=null;});
document.addEventListener('pointerup',event=>{
  if(studySwipe?.id!==event.pointerId)return;
  const {card,x,y}=studySwipe,dx=event.clientX-x,dy=event.clientY-y;
  studySwipe=null;
  if(card.isConnected&&Math.abs(dx)>=45&&Math.abs(dx)>Math.abs(dy)*1.4){
    swipedStudyCard=card;
    turnStudyCard(dx<0?1:-1);
  }
});
window.addEventListener('hashchange',()=>{
  const next=pageRoute();
  if(next===route)return;
  closeModal();
  route=next;
  render();
  window.scrollTo({top:0,behavior:'instant'});
  if(route!=='study')$('#content')?.focus({preventScroll:true});
  if(route==='favorites'&&accountUser)refreshFavorites();
});
window.addEventListener('pagehide',()=>answerVoice.cancel());
window.addEventListener('online',()=>{render();cloud?.sync();});window.addEventListener('offline',()=>{if(accountUser)cloudStatus.mode='offline';render();});
async function refreshLocal(){if(!guestReady)return;await guestReady;if(!state)return;const activeScope=scope;const saved=await readState(activeScope);if(saved&&activeScope===scope){const before=JSON.stringify(state.session);applySaved(saved);if(route!=='study'||before!==JSON.stringify(state.session))render();}cloud?.sync();}
window.addEventListener('storage',e=>{if(e.key==='lexicon-storage-changed'){try{if(JSON.parse(e.newValue)?.scope===scope)refreshLocal().catch(console.warn);}catch{}}});
document.addEventListener('visibilitychange',()=>{if(!state)return;if(document.hidden){if(saveTimer)save();}else refreshLocal().catch(console.warn);});
function addBundledPhrases(){
  try{
    const phrasesAdded=installPhraseCatalog(state,bundledPhrases);
    const spokenAdded=installSpokenCatalog(state,bundledSpoken);
    return phrasesAdded||spokenAdded;
  }
  catch(error){console.warn(error.message);return false;}
}
// Keep in step with the bundled course. Imported edits must never become the cloud reference.
const courseRevision = '2026-11-05.1';

async function loadCourses(saved, needReference = false) {
  const has = id => saved?.decks.some(item => item.deck.id === id);
  const current = saved?.decks.find(item => item.deck.id === CATALOG_ID);
  const fetchCourse = async url => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, {signal: controller.signal});
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  };
  const needWords = !bundledCatalog && (needReference || current?.deck.catalogRevision !== courseRevision);
  const [words, phrases, spoken] = await Promise.allSettled([
    needWords ? fetchCourse(CATALOG_URL) : null,
    !bundledPhrases && !has(PHRASE_CATALOG_ID) ? fetchCourse(PHRASE_CATALOG_URL) : null,
    !bundledSpoken && !has(SPOKEN_CATALOG_ID) ? fetchCourse(SPOKEN_CATALOG_URL) : null
  ]);
  if (phrases.status === 'fulfilled' && phrases.value) bundledPhrases = phrases.value;
  if (spoken.status === 'fulfilled' && spoken.value) bundledSpoken = spoken.value;
  if (!needWords) return false;
  try {
    if (words.status === 'rejected') throw words.reason;
    const result = installCatalog(needReference ? null : saved, words.value);
    bundledCatalog = words.value;
    if (!needReference) state = result.state;
    return result.changed;
  } catch (error) {
    console.warn('Course unavailable:',error.message);
    storageError=copy.loadingError;
    return false;
  }
}

async function prepareGuest(idb) {
  let installed = await loadCourses(state);
  if (!state) {
    state={version:1,activeDeckId:starter.deck.id,decks:[structuredClone(starter)],events:[],settings:{timeZone:'Europe/Moscow',reminder:'19:00',theme:'light',sound:true},session:null};
    installed=true;
  }
  if(addBundledPhrases()||installed)await save(false);
  if(!idb)storageError='IndexedDB недоступна. Используется резервное хранилище браузера; регулярно скачивай копию.';
  reconcileKnownSession(state);
  try{const draft=JSON.parse(localStorage.getItem('lexicon-draft')),a=state.session;if(a&&draft?.sessionId===a.id&&draft.index===a.index&&draft.taskId===a.tasks[a.index]?.attemptId&&draft.phase===a.phase&&!a.feedback)a.input=draft.input;}catch{}
  if(!state.sync)await save(false);
}

async function init() {
  const idb = await openStorage();
  try {
    state = await readState();
  } catch {
    storageError='Не удалось открыть сохранённые данные. Перезагрузи страницу, данные не перезаписаны.';
    $('#app').innerHTML='<div class="boot">Не удалось открыть базу данных<span>Перезагрузи страницу. Существующие данные не перезаписаны.</span></div>';
    return;
  }
  guestReady = prepareGuest(idb);
  await Promise.all([guestReady, startCloud()]);
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
  setInterval(()=>{if(!document.hidden&&accountUser)refreshDecks();},60000);
}
init().catch(err=>{console.error(err);$('#app').innerHTML='<div class="boot">Не удалось запустить приложение<span>Попробуй перезагрузить страницу. Твои данные не удалены.</span></div>';});
