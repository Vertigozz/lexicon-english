import {optionalDecks,downloadDeck} from './optional-decks.js?v=1';
import {SharedDecks,installSharedDecks} from './shared-decks.js?v=64';
import {starter} from './data/seed.js';
import {derive,isPhraseDeck,learningTotals,validateBackup,validatePackage,mergePackage} from './core.js?v=63';
import {copy,courseSourcesHTML,phraseSourcesHTML} from './credits.js?v=64';
import {day,btn,icon,esc} from './ui.js?v=1';

export function createMaterials({store,nav,plan,render,toast,dictionary}) {
  const $ = selector => document.querySelector(selector);
  const {navigate,showModal,closeModal} = nav;

  const {deck,progress,today,invalidatePlan} = plan;
  const {save} = store;
  let pendingImport = null;
  let sharedDecks, catalogError='', refreshing, deferred=false, inCall=false;

  async function applyRows(catalog,rows,publish=false) {
    if (!rows.length) return false;
    const changed = installSharedDecks(store.state,rows);
    if (changed) invalidatePlan();
    if (changed || store.status?.localError) {
      // save stamps synchronously. A concurrent cloud merge may replace a deck
      // before the write completes, so only remember the stamps we installed.
      const writing = save(publish || Boolean(store.state.session));
      const installed = store.state;
      if (!await writing) throw new Error('Не удалось сохранить обновление.');
      catalog.remember(rows,installed);
    } else catalog.remember(rows,store.state);
    return changed;
  }

  async function refreshDecks(redraw=true) {
    const catalog = sharedDecks, user = store.user;
    if (!catalog || !user || refreshing === catalog) return;
    if (inCall) { deferred=true; return; }
    deferred=false;
    refreshing = catalog;
    const current = () => catalog === sharedDecks && user.id === store.user?.id;
    const status = $('#catalog-status');
    if (redraw && status) { status.hidden=false; status.textContent='Обновляем каталог…'; }
    const admin = catalog.admin, error = catalogError;
    let changed = false;
    try {
      const rows = await catalog.refresh(user,()=>store.state,()=>!current() || inCall);
      if (!current()) return;
      if (inCall) { deferred=true; return; }
      if (!rows) return;
      changed = await applyRows(catalog,rows);
      if (current()) catalogError='';
    } catch (e) {
      if (current()) catalogError='Каталог недоступен. Сохранённые колоды доступны офлайн. '+e.message;
    } finally {
      if (refreshing === catalog) refreshing=undefined;
      if (current() && redraw && !inCall) {
        if (changed || admin!==catalog.admin || error!==catalogError) render();
        const message=$('#catalog-status');
        if (message) { message.hidden=false; message.textContent=catalogError||'Каталог обновлён.'; }
      }
    }
  }

  function setCallActive(active) {
    inCall = active;
    resumeCatalog();
  }

  function resumeCatalog() {
    if (!inCall && deferred && !document.hidden) {
      deferred=false;
      void refreshDecks();
    }
  }

  async function publishDeck(pkg,title) {
    const catalog = sharedDecks;
    const row = await catalog.publish(pkg,title);
    if (catalog !== sharedDecks) return false;
    await applyRows(catalog,[row],true);
    return catalog === sharedDecks;
  }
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
    const existing=store.state.decks.find(d=>d.deck.id===pkg.deck.id);const merged=mergePackage(existing,pkg);const oldIds=new Set(existing?.words.map(w=>w.id)||[]);const updated=pkg.words.filter(w=>oldIds.has(w.id)).length;const p=derive(store.state,pkg.deck.id);const changed=pkg.words.filter(w=>{const old=existing?.words.find(x=>x.id===w.id);return old&&p.modules[old.module]?.stage>=0&&JSON.stringify(old)!==JSON.stringify(w);});
    if(store.state.session?.deckId===pkg.deck.id&&store.state.session.phase!=='result')throw new Error('В этой колоде есть незавершённая тренировка. Заверши её перед обновлением материалов.');
    const importingPhrases=isPhraseDeck(merged);
    pendingImport={pkg,merged};$('#import-report').innerHTML=`<div class="import-report"><h3>${esc(pkg.deck.title)}</h3><div class="import-numbers"><span><strong>${pkg.words.length-updated}</strong>${importingPhrases?'новых фраз':'новых слов'}</span><span><strong>${updated}</strong>обновлений</span><span><strong>${new Set(merged.words.map(w=>w.module)).size}</strong>модулей</span></div>${changed.length?`<div class="notice warning">Обновлённых изученных карточек: ${changed.length}. История и SRS сохранятся, но их прежние результаты относятся к старым текстам.</div>`:''}${report.warnings.length?`<details open><summary>Обрати внимание (${report.warnings.length})</summary><ul>${report.warnings.slice(0,15).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:'<p class="success-text">Структура проверена. Все модули и контексты готовы.</p>'}${btn('Подтвердить импорт '+icon('check'),'confirm-import','primary full')}</div>`;
  }catch(e){$('#import-report').innerHTML=`<div class="notice error">${esc(e.message)}</div>`;}}
  async function confirmImport(){if(!pendingImport)return;if(!sharedDecks?.admin)throw new Error('Требуются права администратора.');const {pkg}=pendingImport;if(!await publishDeck(pkg))return;pendingImport=null;closeModal();navigate('vocabulary');toast('Колода опубликована для всех пользователей. Выбери её в списке колод.');}
  function download(value,name,type='application/json'){const blob=new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
  function backup(){download({format:'lexicon-backup',version:1,exportedAt:new Date().toISOString(),state:store.state},`lexicon-backup-${today()}.json`);toast('Резервная копия подготовлена.');}
  function restoreModal(){pendingImport=null;showModal('Восстановить резервную копию',`<p>Выбери полный файл резервной копии Lexicon. Сначала проверим его содержимое, затем попросим подтвердить замену.</p><label class="dropzone" for="restore-file">${icon('upload')}<strong>Выбрать резервную копию</strong><span>JSON · до 30 МБ</span><input id="restore-file" type="file" accept=".json,application/json"></label><div id="restore-report"></div>`);}
  async function previewRestore(file){try{const value=await readJSON(file),errors=validateBackup(value);if(errors.length)throw new Error(errors.join('\n'));pendingImport={backup:value};$('#restore-report').innerHTML=`<div class="import-report"><h3>Копия от ${esc(new Date(value.exportedAt||Date.now()).toLocaleString('ru'))}</h3><p>${value.state.decks.length} колод · ${value.state.decks.reduce((a,d)=>a+d.words.length,0)} слов · ${value.state.events.length} событий</p><div class="notice warning">Текущие данные будут заменены целиком. Скачай их копию перед восстановлением.</div>${btn('1. Скачать текущие данные','backup-before-restore','subtle full')}${btn('2. Заменить данные и восстановить','confirm-restore','primary full','disabled id="restore-confirm"')}</div>`;}catch(e){$('#restore-report').innerHTML=`<div class="notice error">${esc(e.message)}</div>`;}}
  function markdown(){const p=progress();const rows=Object.values(p.modules).sort((a,b)=>a.module-b.module);download(`# Lexicon — ${deck().deck.title}\n\nДата отчёта: ${today()} (${store.state.settings.timeZone})\n\nЗагружено слов: ${deck().words.length}\nИзучено слов: ${learningTotals(store.state,p).learnedWords}\nУже знаю без SRS: ${learningTotals(store.state,p).knownWords}\nПолный цикл R5: ${rows.filter(m=>m.stage===5).length} модулей\nТрудных слов: ${Object.keys(p.difficult).length}\n\n| Модуль | D₀ | Этап | Следующее повторение | Первичный тест |\n|---|---|---|---|---|\n${rows.map(m=>`| ${day(m.module)} | ${m.d0||'—'} | ${m.knownOnly?'Уже знаю':m.stage<0?'Не изучен':m.stage?'R'+m.stage:'Изучен'} | ${m.nextDate||'—'} | ${m.initialScores?m.initialScores.recall+'/'+m.initialCount+'; '+m.initialScores.gaps+'/'+m.initialCount:'—'} |`).join('\n')}\n\n## Учебные сессии\n${p.sessions.map(e=>`- ${e.date}: ${e.kind==='difficult'?'Сложные слова':e.kind==='final'?'Итоговый тест':day(e.module)}, ${e.success?'успешно':'повторить'}, Recall ${e.scores.recall}/${e.count||10}, Gaps ${e.scores.gaps}/${e.count||10}`).join('\n')}\n\nПервичное изучение не является доказательством долговременного запоминания.\n`,`lexicon-report-${today()}.md`,'text/markdown;charset=utf-8');}

  const handleReset = (el,action) => {if(action==='delete-deck'&&store.state.decks.length===1)return toast('Сначала добавь другую колоду. Единственную колоду можно только обнулить.');showModal(action==='reset'?'Начать с чистого листа?':'Удалить эту колоду?',`<p>${action==='reset'?'Все результаты, ответы и расписание повторений активной колоды будут удалены. Слова останутся.':'Колода и вся её история будут удалены с этого устройства.'}</p><p>Сначала сохрани резервную копию. Затем станет доступно подтверждение.</p>${btn('Скачать резервную копию','backup-before-reset','subtle full')}${btn(action==='reset'?'Обнулить прогресс':'Удалить колоду','confirm-reset','danger full',`data-mode="${action}" disabled id="reset-confirm"`)}`);return;};
  const actions = {
    'refresh-decks':() => { return refreshDecks(); },
    'rename-deck':() => {if(!sharedDecks?.admin)throw new Error('Требуются права администратора.');return showModal('Переименовать колоду',`<label for="deck-title">Название для всех пользователей</label><input id="deck-title" class="neo-input full" maxlength="200" value="${esc(deck().deck.title)}">${btn('Сохранить название','save-deck-title','primary full')}`);},
    'save-deck-title':async () => {const title=$('#deck-title').value.trim();if(!await publishDeck(deck(),title))return;closeModal();render();return toast('Название колоды обновлено для всех пользователей.');},
    'import':() => { return showImport(); },
    'schema':() => { return showSchema(); },
    'import-instructions':() => { return showImportInstructions(); },
    'phrase-sources':() => { return showModal('Отбор фраз и источники',phraseSourcesHTML(),true); },
    'sample':() => { return download(starter,'lexicon-starter-20-words.json'); },
    'download-course':async () => { return download(await store.originalCatalog(),'lexicon-b1-b2-1000-full-srs.json'); },
    'sources':() => { return showModal(copy.courseTitle,courseSourcesHTML(),true); },
    'download-sources':async () => {const r=await fetch('./data/sources.md');if(!r.ok)throw new Error('Source file unavailable');return download(await r.text(),'lexicon-course-sources.md','text/markdown;charset=utf-8');},
    'download-schema':async () => {const res=await fetch('./data/import.schema.json');return download(await res.json(),'lexicon-import.schema.json');},
    'confirm-import':() => { return confirmImport(); },
    'backup':() => { return backup(); },
    'restore':() => { return restoreModal(); },
    'backup-before-restore':() => {backup();$('#restore-confirm').disabled=false;return;},
    'confirm-restore':async () => {
      if (!pendingImport?.backup || !await store.restore(pendingImport.backup.state)) return;
      try { localStorage.removeItem('lexicon-draft'); } catch {}
      closeModal();
      navigate('dashboard');
      toast('Резервная копия восстановлена.');
    },
    'markdown':() => { return markdown(); },
    'reset':handleReset,
    'delete-deck':handleReset,
    'backup-before-reset':() => {backup();$('#reset-confirm').disabled=false;return;},
    'confirm-reset':async (el) => {store.state.events=store.state.events.filter(e=>e.deckId!==store.state.activeDeckId);if(store.state.session?.deckId===store.state.activeDeckId)store.state.session=null;if(el.dataset.mode==='delete-deck'){store.state.decks=store.state.decks.filter(d=>d.deck.id!==store.state.activeDeckId);store.state.activeDeckId=store.state.decks[0].deck.id;}try{localStorage.removeItem('lexicon-draft');}catch{}await save();closeModal();navigate('dashboard');return toast('Готово. Можно начать заново.');}
  };

  let selection = 0;
  async function selectDeck(value) {
    const request = ++selection;
    const {state} = store;
    if (state.session && state.session.phase !== 'result') {
      render();
      toast('Сначала заверши текущую тренировку.');
      return;
    }
    const course = optionalDecks.find(item => item.id === value);
    if (course && !state.decks.some(item => item.deck.id === value)) {
      const picker = $('#deck-select');
      const option = picker?.selectedOptions[0];
      const label = option?.textContent;
      if (picker) {
        picker.disabled = true;
        picker.setAttribute('aria-busy','true');
        if (option) option.textContent = 'Загружаем колоду…';
      }
      try {
        const pkg = await downloadDeck(course);
        // A logout, incoming sync or new lesson can supersede this selection.
        if (request !== selection || store.state !== state || (picker && !picker.isConnected) ||
            (state.session && state.session.phase !== 'result')) return;
        course.install(state,pkg);
      } catch {
        if (request === selection && store.state === state) {
          render();
          toast('Не удалось загрузить колоду. Проверь подключение и попробуй снова.');
        }
        return;
      } finally {
        if (picker?.isConnected && request === selection) {
          if (option) option.textContent = label;
          picker.removeAttribute('aria-busy');
          picker.value = store.state.activeDeckId;
          picker.disabled = Boolean(store.state.session && store.state.session.phase !== 'result');
        }
      }
    }
    state.session = null;
    state.activeDeckId = value;
    dictionary.resetFilters();
    await save();
    render();
  }
  return {
    actions,showImport,refreshDecks,previewImport,previewRestore,selectDeck,
    setCallActive,resumeCatalog,
    setAccount(client) {
      pendingImport=null;
      deferred=false;
      catalogError='';
      sharedDecks = client && store.user ? new SharedDecks(client,store.user.id) : null;
    },
    get access() { return {signedIn:Boolean(store.user),admin:sharedDecks?.admin,catalogError}; }
  };
}
