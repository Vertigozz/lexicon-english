import {openStorage,readState,writeState} from './storage.js?v=3';
import {starter} from './data/seed.js';
import {stampState,mergeStates,snapshotState,freezeDeck} from './sync-state.js?v=3';
import {mergeSavedState} from './session-draft.js?v=3';
import {reconcileKnownSession} from './known.js?v=1';
import {CloudSync,configured} from './cloud.js?v=65';
import {statusText,cloudTimeText} from './account-panel.js?v=53';
import {CATALOG_ID,PHRASE_CATALOG_ID,SPOKEN_CATALOG_ID,CATALOG_URL,PHRASE_CATALOG_URL,SPOKEN_CATALOG_URL,installSpokenCatalog,installCatalog,installPhraseCatalog} from './catalog.js?v=64';
import {copy} from './credits.js?v=64';

// A save belongs to the account that started it, even if the UI switches while it is in flight.
export function createProgressSync({
  nav, authSession, render, toast, beforeAccountChange, onAccount, onRecovery,
  read = readState, write = writeState, connect = options => new CloudSync(options)
}) {
  const $ = selector => document.querySelector(selector);
  let bundledCatalog,bundledPhrases,bundledSpoken,cloud,accountUser=null,scope='guest',lastSaved=null,guestAvailable=false;
  const cloudStatus={mode:'guest',at:null,error:'',saving:false,localError:false};
  let deviceId;try{deviceId=localStorage.getItem('lexicon-device-id')||crypto.randomUUID();localStorage.setItem('lexicon-device-id',deviceId);}catch{deviceId=crypto.randomUUID();}

  let state, saveTimer, guestReady, storageError = '';
  let accountRequest = 0;
  let pendingWrites = 0;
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

  async function save(schedule=true) {
    clearTimeout(saveTimer);
    saveTimer = null;
    const targetScope = scope;
    pendingWrites++;
    cloudStatus.saving = true;
    paintCloudStatus();
    state.decks.forEach(freezeDeck);
    const previousSync = state.sync;
    stampState(state,lastSaved,deviceId);
    const changed = previousSync !== state.sync || cloudStatus.localError;
    lastSaved = snapshotState(state);
    try {
      const saved = await write(state,targetScope);
      if (scope !== targetScope) return true;
      applySaved(saved);
      cloudStatus.localError = false;
      storageError = '';
      if (schedule && changed) cloud?.schedule();
      return true;
    } catch {
      if (scope === targetScope) {
        cloudStatus.localError = true;
        storageError = 'Не удалось сохранить данные. Экспортируй резервную копию и освободи место в браузере.';
        toast(storageError);
      }
      return false;
    } finally {
      pendingWrites--;
      cloudStatus.saving = pendingWrites > 0;
      paintCloudStatus();
    }
  }

  function editAnswer(value) {
    const session = state.session;
    if (!session) return;
    session.input = value;
    const {id:sessionId,index,phase,input} = session;
    const taskId = session.tasks[index]?.attemptId;
    try { localStorage.setItem('lexicon-draft',JSON.stringify({sessionId,index,phase,input,taskId})); } catch {}
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save,250);
  }

  async function restore(snapshot) {
    const owner = scope;
    const previous = state;
    state = structuredClone(snapshot);
    delete state.sync;
    if (await save()) return owner === scope;
    if (owner === scope) state = previous;
    return false;
  }

  function applyIncoming(saved,fromCloud) {
    const before = JSON.stringify(state.session);
    applySaved(saved);
    if (fromCloud) lastSaved = snapshotState(saved);
    if (nav.route !== 'study' || before !== JSON.stringify(state.session)) render();
  }

  async function account(user) {
    // Auth events may overlap while storage or the original course is loading.
    const request = ++accountRequest;
    const nextScope = user?.id || 'guest';
    beforeAccountChange(user);
    if (nextScope !== scope) {
      await guestReady;
      if (request !== accountRequest) return;
      if (!await save(false)) throw new Error('Сначала сохрани локальные результаты в резервную копию.');
      const next = await read(nextScope);
      if (request !== accountRequest) return;
      if (user) await loadCourses(next,true);
      if (request !== accountRequest) return;
      scope = nextScope;
      state = next || initialState(bundledCatalog || starter);
      lastSaved = state.sync ? snapshotState(state) : null;
      addBundledPhrases();
      await save(false);
      if (request !== accountRequest) return;
      if (nav.route === 'study') nav.redirect('dashboard');
      try { localStorage.removeItem('lexicon-draft'); } catch {}
    }
    accountUser = user;
    if (authSession.recoveryUser && authSession.recoveryUser !== user?.id) authSession.setRecoveryUser('');
    if (user) {
      authSession.setGuest(false);
      if (nav.route === 'auth') nav.replace('dashboard');
    }
    cloudStatus.at = cloudStatus.checkedAt = null;
    cloudStatus.error = '';
    const guest = user ? await read('guest') : state;
    if (request !== accountRequest) return;
    guestAvailable = Boolean(guest?.events.some(e => ['attempt','session_completed'].includes(e.type)) || guest?.session);
    onAccount(user,cloud.client);
  }

  async function startCloud() {
    cloud = connect({
      catalog:() => bundledCatalog, read, write, recovery:onRecovery, account,
      status(mode,at,error) {
        Object.assign(cloudStatus,{mode,at:at || cloudStatus.at,error:error || ''});
        paintCloudStatus();
      },
      changed(saved) {
        if (scope === cloud.user?.id) applyIncoming(saved,true);
      }
    });
    try {
      await cloud.start();
      return true;
    } catch {
      cloudStatus.mode = 'error';
      cloudStatus.error = 'Не удалось подключить аккаунт. Локальные результаты сохранены.';
      console.warn('Lexicon: authorization initialization failed');
      paintCloudStatus();
      return false;
    }
  }

  function showPasswordReset(){if($('#new-password-form'))return;nav.showModal('Новый пароль','<form id="new-password-form"><label class="field-label" for="new-password">Новый пароль · минимум 8 символов</label><input id="new-password" class="neo-input full" type="password" autocomplete="new-password" minlength="8" required><button class="btn primary" type="submit">Сохранить пароль</button><p id="auth-message" role="status"></p></form>');}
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
        const owner = accountUser?.id;
        const guest = await read('guest');
        if (!guest || !owner || owner !== accountUser?.id || owner !== scope) return;
        state=mergeStates(state,guest);if(!await save())return;
        if (scope !== owner) return;
        await cloud.sync(true);
        if (scope !== owner) return;
        guestAvailable=false;render();toast('Локальный и облачный прогресс объединены.');
      }
    }catch(error){
      const messages={'Invalid login credentials':'Проверь почту и пароль.','Email not confirmed':'Подтверди адрес по ссылке из письма.','User already registered':'Такой аккаунт уже есть. Нажми «Войти».','Email rate limit exceeded':'Слишком много писем. Попробуй позже.'};
      authMessage(messages[error.message]||'Не удалось подключиться. '+error.message);
    }finally{if(button?.isConnected)button.disabled=false;}
  }

  async function updatePassword(value) {
    try {
      await cloud.updatePassword(value);
      nav.closeModal();
      toast('Пароль обновлён.');
    } catch (error) {
      authMessage(error.message);
    }
  }

  async function refreshLocal() {
    if (!guestReady) return;
    await guestReady;
    if (!state) return;
    const owner = scope;
    const saved = await read(owner);
    if (saved && owner === scope) applyIncoming(saved,false);
    cloud?.sync();
  }

  function bindLifecycle() {
    window.addEventListener('online',() => { render(); cloud?.sync(); });
    window.addEventListener('offline',() => {
      if (accountUser) cloudStatus.mode = 'offline';
      render();
    });
    window.addEventListener('storage',event => {
      if (event.key !== 'lexicon-storage-changed') return;
      try {
        if (JSON.parse(event.newValue)?.scope === scope) refreshLocal().catch(console.warn);
      } catch { /* Ignore incomplete notifications. */ }
    });
    document.addEventListener('visibilitychange',() => {
      if (!state) return;
      if (!document.hidden) refreshLocal().catch(console.warn);
      else if (saveTimer) save();
    });
  }

  function initialState(course) {
    return {
      version:1,activeDeckId:course.deck.id,decks:[structuredClone(course)],events:[],
      settings:{timeZone:'Europe/Moscow',reminder:'19:00',theme:'light',sound:true},session:null
    };
  }

  async function originalCatalog() {
    if (!bundledCatalog) {
      const response = await fetch(CATALOG_URL);
      if (!response.ok) throw new Error('Course unavailable');
      bundledCatalog = await response.json();
    }
    return bundledCatalog;
  }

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
      state = initialState(starter);
      installed=true;
    }
    if(addBundledPhrases()||installed)await save(false);
    if(!idb)storageError='IndexedDB недоступна. Используется резервное хранилище браузера; регулярно скачивай копию.';
    reconcileKnownSession(state);
    try{const draft=JSON.parse(localStorage.getItem('lexicon-draft')),a=state.session;if(a&&draft?.sessionId===a.id&&draft.index===a.index&&draft.taskId===a.tasks[a.index]?.attemptId&&draft.phase===a.phase&&!a.feedback)a.input=draft.input;}catch{}
    if(!state.sync)await save(false);
  }

  async function start(loadFeatures,ready) {
    bindLifecycle();
    let idb;
    try {
      idb = await openStorage(() => {
        $('#app').innerHTML = '<div class="boot">Обновляем хранилище<span>Закрой остальные вкладки Lexicon. Обновление продолжится автоматически.</span></div>';
      });
      state = await read();
      if (state?.sync) lastSaved = snapshotState(state);
    } catch {
      storageError='Не удалось открыть сохранённые данные. Перезагрузи страницу, данные не перезаписаны.';
      $('#app').innerHTML='<div class="boot">Не удалось открыть базу данных<span>Перезагрузи страницу. Существующие данные не перезаписаны.</span></div>';
      return;
    }
    guestReady = Promise.all([prepareGuest(idb), loadFeatures()]);

    await Promise.all([guestReady, startCloud().then(async connected => {
      if (authSession.guest) await guestReady;
      ready(connected);
    })]);
    return true;
  }

  return {
    start, save, restore, editAnswer, originalCatalog, updatePassword, paintCloudStatus, cloudAction,
    whenReady:() => guestReady,
    get state() { return state; },
    get scope() { return scope; },
    get user() { return accountUser; },
    get cloud() { return cloud; },
    get guestAvailable() { return guestAvailable; },
    get storageError() { return storageError; },
    status:cloudStatus
  };
}
