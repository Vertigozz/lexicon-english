import {setWordKnown} from './known.js?v=1';
import {rememberPracticeDraft,selectPracticeTask,nextUnansweredTask} from './study-navigation.js?v=40';
import {phaseLabel,btn,day,badge,esc,icon,fmt} from './ui.js?v=1';
import {statusText} from './account-panel.js?v=53';
import {copy,contextSources} from './credits.js?v=64';
import {appendEvent,makeEvent,shuffle,normalize,normalizeAnswer,derive} from './core.js?v=63';
import {searchWord} from './wiktionary.js?v=14';
import {finishPendingCatalogActivation} from './catalog.js?v=64';
import {createSession,studyPosition,recordAnswer,finishSession} from './study-session.js?v=1';
import {resultPage} from './study-result.js?v=1';

export function createStudy({store,nav,plan,render,heading,phrases,toast,dictionary,speech,materials}) {
  const $ = selector => document.querySelector(selector);
  const {navigate,showModal,closeModal} = nav;

  const {save} = store;
  const {deck,today,progress,wordsOf,plannedModule,plannedReviews,newModuleWords,requiredHard} = plan;
  const {entryAction,speechButton,studyCardActions,canBookmarkAnsweredTask,openDictionaryOverlay} = dictionary;
  const {pronounceWord} = speech;
  const {showImport} = materials;
  const difficultLabel=()=>phrases()?'Сложные фразы':'Сложные слова';
  function log(type,data){appendEvent(store.state,makeEvent(store.state,type,data));}
  function showWord(id){const w=deck().words.find(w=>w.id===id);if(!w)return;const isKnown=progress().known.has(id);const mistakes=store.state.events.filter(e=>e.deckId===store.state.activeDeckId&&e.type==='attempt'&&e.wordId===id&&!e.correct);showModal(`${day(w.module)} · Словарь`,`<div class="word-detail"><div class="word-head"><h3 lang="en">${esc(w.word)}</h3>${speechButton(w.word,{id:w.id})}</div><div class="ipa">${esc(w.ipa)}</div><p class="word-translation">${esc(w.translations.join('; '))}</p><div class="word-examples">${w.examples.map(e=>`<div><p lang="en">${esc(e.en)}</p>${e.ru?`<span>${esc(e.ru)}</span>`:''}</div>`).join('')}</div>${w.collocations?.length?`<h4>Полезные сочетания</h4><div class="tags">${w.collocations.map(c=>badge(esc(c),'muted')).join('')}</div>`:''}${contextSources(w,{phrases:phrases()})}<div class="known-word-action">${badge(isKnown?'Уже знаю · без SRS':'Можно исключить из SRS',isKnown?'success':'muted')}${btn(isKnown?'Вернуть в обучение':'Уже знаю',isKnown?'relearn-word':'known-word',isKnown?'subtle':'primary',`data-id="${esc(w.id)}"`)}<small>${isKnown?'Вернётся в первичное изучение, остальные слова сохранят свой этап.':'Засчитывается в изученное, без упражнений и интервальных повторений.'}</small></div><h4>История ошибок</h4>${mistakes.length?mistakes.slice(-5).reverse().map(e=>`<div class="mistake-item"><span>${fmt(e.date)} · ${e.exerciseType==='recall'?'Active Recall':'Fill in the Gaps'}</span><s>${esc(e.answer||'Без ответа')}</s></div>`).join(''):'<p class="muted">Ошибок пока нет.</p>'}</div>`);}
  function showModule(n){const m=progress().modules[n],words=wordsOf(n),q=plannedReviews(),hard=Object.values(progress().difficult).some(h=>h.date<=today()),next=plannedModule();showModal(day(n),`<div class="module-detail"><div class="tags">${badge(m?.knownOnly?'Все слова уже известны':m?.stage===5?'Цикл SRS завершён':m?.stage>=0?'Следующий этап R'+(m.stage+1):m?.viewed?'Материал просмотрен':'Не начат',m?.stage>=0?'success':'muted')}${badge(words.length+' слов · уже знаю: '+(m?.knownCount||0),'muted')}</div><div class="module-word-list">${words.map(w=>`<button data-action="word" data-id="${esc(w.id)}"><strong>${esc(w.word)}</strong><span>${esc(w.translations[0])}</span></button>`).join('')||'<p>Слова для этого модуля ещё не загружены. Добавь JSON-пакет с соответствующим номером модуля.</p>'}</div>${words.length===10&&!m?.knownOnly&&m?.stage!==5&&!q.some(x=>x.module===n)&&(n!==next||q.length||hard)?`<p class="muted">${n!==next?'Этот модуль можно просмотреть. Начни со следующего модуля в плане.':'Сначала заверши обязательные повторения.'}</p>`:''}<dl class="module-meta"><div><dt>Первичное изучение D₀</dt><dd>${fmt(m?.d0,true)}</dd></div><div><dt>Последний первичный тест</dt><dd>${m?.initialScores?m.initialScores.recall+'/'+m.initialCount+' · '+m.initialScores.gaps+'/'+m.initialCount:'—'}</dd></div><div><dt>Последний этап SRS</dt><dd>${m?.stage>0?'R'+m.stage:'—'}</dd></div><div><dt>Следующее повторение</dt><dd>${fmt(m?.nextDate,true)}</dd></div></dl><h4>История попыток</h4>${m?.attempts.length?m.attempts.map(e=>`<div class="attempt-row"><span>${fmt(e.date)} · ${e.stage?'R'+e.stage:'Изучение'}</span><span>${e.scores.recall}/${e.count||10} · ${e.scores.gaps}/${e.count||10}</span>${badge(e.success?'Пройдено':'Повторить',e.success?'success':'warning')}</div>`).join(''):'<p class="muted">Тестирование ещё не проводилось.</p>'}<div class="button-row">${words.length!==10?btn(icon('upload')+' Импорт слов','import','primary'):m?.stage>=0?(q.some(x=>x.module===n)?btn('Повторить '+icon('arrow'),'review','primary',`data-module="${n}"`):btn('Посмотреть слова','preview','subtle',`data-module="${n}"`)):btn((n===next&&!q.length&&!hard?'Изучать':'Посмотреть слова')+' '+icon('arrow'),'preview','primary',`data-module="${n}"`)}</div></div>`,true);}
  function hasPendingSession(){if(store.state.session&&store.state.session.phase!=='result'){closeModal();showModal('У тебя есть незавершённое занятие','<p>Все ответы сохранены. Продолжи его перед началом новой тренировки.</p>'+btn('Продолжить занятие '+icon('arrow'),'resume','primary full'));return true;}return false;}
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
    store.state.session = createSession({deckId:store.state.activeDeckId,module:n,kind,stage,words,used:p.used});
    log('session_started',{sessionId:store.state.session.id,module:n,kind,stage});if(kind==='initial')log('module_viewed',{module:n});await save();navigate('study');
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
      if(nav.route!=='study')return;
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
    const a=store.state.session;
    if(studyMoving||nav.route!=='study'||!a||!$('[data-study-card]')||(direction!==1&&direction!==-1))return;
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
  function studyPage({animateAnswer,animateResult}={}){const a=store.state.session;if(!a)return `${heading('Время для английского','Небольшой шаг к свободному владению языком.')}<div class="empty-state neo"><h2>${phrases()?'Начнём с десяти фраз?':'Начнём с десяти слов?'}</h2><p>Сначала познакомимся, затем проверим, что запомнилось.</p>${btn('Начать тренировку '+icon('arrow'),'train','primary')}</div>`;
    if (a.phase === 'result') return resultPage({
      session:a, deck:store.state.decks.find(d => d.deck.id === a.deckId),
      progress:a.deckId === store.state.activeDeckId ? progress() : derive(store.state,a.deckId),
      currentDate:today(), animateBookmark:animateResult === a.id,
      localError:store.status.localError, saveStatus:statusText(store.status,store.user)
    });
    if(a.exhausted)return `${heading('Все оставшиеся задания выполнены','Посмотри результат занятия.')}<div class="empty-state neo">${btn('Посмотреть результат','complete-session','primary')}</div>`;
    const words=a.wordIds.map(id=>deck().words.find(w=>w.id===id));
    if(a.phase==='study')return studyIntro(a,words);
    const t=a.tasks[a.index],w=deck().words.find(w=>w.id===t.wordId),c=t.type==='gaps'?w.clozeItems.find(c=>c.id===t.exerciseId):null;
    const {index:ix,total}=studyPosition(a);
    if(c&&!store.state.events.some(e=>e.type==='context_shown'&&e.sessionId===a.id&&e.exerciseId===c.id)){log('context_shown',{sessionId:a.id,exerciseId:c.id,wordId:w.id});save();}
    const allowsPronunciation = a.kind === 'initial' || a.kind === 'review' || a.kind === 'difficult';
    const showBookmark=canBookmarkAnsweredTask(a,t);
    const revealAnswer=Boolean(animateAnswer&&animateAnswer===t.attemptId);
    const isReview=a.kind==='review'||a.kind==='difficult';
    const compactRecall=t.type==='recall'&&isReview;
    const showVoiceMic=(t.type==='recall'||t.type==='gaps')&&!a.feedback;
    return `<div class="study-top"><button class="text-btn" data-action="pause">${icon('chevron','back-icon')} Сохранить и выйти</button><span>${a.kind==='difficult'?difficultLabel():a.kind==='final'?'Итоговая проверка':day(a.module)} · ${phaseLabel(t.type)}</span>${badge(a.kind==='initial'?(t.type==='recall'?'Шаг 2 из 3':'Шаг 3 из 3'):a.kind==='review'?'Повторение R'+a.stage:'Дополнительная практика','muted')}</div><div class="study-container">${exerciseProgress(ix+1,total,'Вопрос')}<section class="neo exercise-card ${allowsPronunciation||showBookmark||showVoiceMic?'with-speech':''} ${showVoiceMic?'voice-answer-card':''} ${showBookmark&&store.user?'with-bookmark':''}" data-study-card tabindex="-1">${showVoiceMic?`<div class="exercise-card-actions">${entryAction(`<button class="btn icon-btn" id="answer-mic" type="button" aria-label="Ответить голосом" aria-pressed="false">${icon('microphone')}</button>`,'Ответить голосом')}</div>`:''}${a.feedback&&(allowsPronunciation||showBookmark)?`<div class="exercise-card-actions">${studyCardActions(w,{speech:allowsPronunciation,bookmark:showBookmark})}</div>`:''}<div class="exercise-kicker">${t.type==='gaps'?(phrases()?'ВОССТАНОВИ ФРАЗУ В КОНТЕКСТЕ':'ВОССТАНОВИ СЛОВО В КОНТЕКСТЕ'):t.type==='enru'?'ВСПОМНИ РУССКОЕ ЗНАЧЕНИЕ':(phrases()?'ВСПОМНИ АНГЛИЙСКУЮ ФРАЗУ':'ВСПОМНИ АНГЛИЙСКОЕ СЛОВО')}</div><h1 class="exercise-question ${t.type==='gaps'?'cloze-question':''}" lang="${t.type==='recall'?'ru':'en'}">${c?gapSentence(c,a,revealAnswer):esc(t.type==='enru'?w.word:w.recallPrompt||w.translations.join('; '))}${t.type==='recall'&&a.feedback?` <span class="recall-solution">— <span lang="en" class="gap-answer${revealAnswer?' gap-reveal':''}">${esc(recallAnswer(a,w))}</span></span>`:''}</h1>${c?`<p class="exercise-translation">${esc(c.ru)}</p>`:t.type==='enru'?'<p class="exercise-translation">Введи одно из русских значений</p>':''}${c&&a.feedback?contextPhraseActions():''}<form id="answer-form" aria-label="Ответ на вопрос ${ix+1}"><label for="answer" class="sr-only">${t.type==='enru'?'Русский перевод':(phrases()?'Английская фраза':'Английское слово')}</label><div class="study-answer-row">${studyCardPager(ix,total)}<input id="answer" data-session-id="${esc(a.id)}" data-task-index="${a.index}" data-task-id="${esc(t.attemptId)}" data-phase="${esc(a.phase)}" class="neo-input answer-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" lang="${t.type==='enru'?'ru':'en'}" placeholder="${t.type==='enru'?'Введи перевод…':(phrases()?'Введи английскую фразу…':'Введи английское слово…')}" value="${esc(a.input)}" ${a.feedback?'disabled':''} ${compactRecall?'':'aria-describedby="answer-help"'}></div>${compactRecall?'':`<div id="answer-help" class="input-hint">${a.feedback?'':t.type==='gaps'?(phrases()?'Введи пропущенную фразу':'Введи только пропущенное слово'):(phrases()?'Регистр, лишние пробелы и знак в конце не учитываются':'Регистр и пробелы по краям не учитываются')}</div>`}${showVoiceMic?'<p id="answer-voice-status" class="answer-voice-status" role="status"></p>':''}${a.feedback?feedbackHTML(a,w,c,t.type,revealAnswer):btn('Проверить '+icon('arrow'),'check','primary full','type="submit"')}</form>${a.kind!=='final'&&!a.feedback?`<div class="known-word-action">${btn(phrases()?'Уже знаю эту фразу':'Уже знаю это слово','known-word','text-btn',`data-id="${esc(w.id)}" type="button"`)}</div>`:''}</section>${isReview?'':`<div class="exercise-foot">${icon('lock')} Ответ сохраняется автоматически <span>Enter — ${a.feedback?(nextUnansweredTask(a)<0?'посмотреть результат':'продолжить'):'проверить'}</span></div>`}</div>`;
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
    const a=store.state.session;
    if(studyMoving||!a||a.feedback||a.phase==='result'||a.phase==='study')return;
    const answer=$('#answer')?.value??a.input;
    if(!normalize(answer)){toast('Введи ответ или «—», если пока не помнишь слово.');$('#answer')?.focus();return;}
    speech.detach();
    const {task:t,word:w,result} = recordAnswer(store.state,answer);
    studyMoving=true;
    try{
      vibrateAnswer(result.correct);
      if(t.type==='gaps'&&store.state.settings.autoSpeakPhrase===true&&store.state.settings.sound&&'speechSynthesis' in window){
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
    const a=store.state.session;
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
  async function completeSession(){
    const session = finishSession(store.state);
    if (!session) return;
    try { localStorage.removeItem('lexicon-draft'); } catch {}
    await save();
    render({animateResult:session.id});
    window.scrollTo({top:0,behavior:'instant'});
  }
  async function startFinal() {
    const p = progress();
    const words = deck().words;
    const modules = new Set(words.map(word => word.module));
    if (words.length < 1000 || modules.size < 100 ||
        words.some(w => !p.known.has(w.id) && p.wordProgress[w.id]?.stage !== 5) ||
        Object.keys(p.difficult).length) {
      toast('Итоговая проверка откроется после загрузки 1000 слов, R5 или отметки «Уже знаю» для каждого слова и закрытия сложных слов.');
      return;
    }
    if (hasPendingSession()) return;
    store.state.session = createSession({
      deckId:store.state.activeDeckId,module:null,kind:'final',stage:5,words,used:p.used
    });
    log('session_started',{sessionId:store.state.session.id,kind:'final'});
    await save();
    navigate('study');
  }
  const mobileWordCard=matchMedia('(max-width: 767px)');
  function fitStudyWord(){
    if(!store.state||phrases())return;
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

  const handleKnownWord = async (el,action) => {
      if(studyMoving)return;
      const known=action==='known-word';setWordKnown(store.state,el.dataset.id,known);try{localStorage.removeItem('lexicon-draft');}catch{}
      if(!await save())return;closeModal();if(nav.route==='study'&&!store.state.session)navigate('dashboard');else render();
      return toast(known?'Слово уже знакомо. Оно исключено из урока и SRS.':'Слово возвращено в первичное изучение.');
    };
  const actions = {
    'translate-context':(el) => {
      if(nav.route!=='study'||store.state.session?.phase!=='gaps'||!store.state.session.feedback)return;
      captureContextSelection();
      const selected=contextSelections.get($('.cloze-question'));
      if(!selected)return toast('Сначала выдели слово или выражение в английской фразе.');
      let query;
      try{query=searchWord(selected.replace(/^\p{P}+|\p{P}+$/gu,'').trim());}
      catch(error){return toast(error.message);}
      openDictionaryOverlay(query,el);
      return;
    },
    'turn-study-card':(el) => { return turnStudyCard(Number(el.dataset.direction)); },
    'complete-session':() => { return completeSession(); },
    'known-word':handleKnownWord,
    'relearn-word':handleKnownWord,
    'train':() => { return train(); },
    'reviews':() => { return train(true); },
    'new':() => { return startNew(); },
    'review':(el) => { return startSession(Number(el.dataset.module),'review',el.dataset.stage===undefined?undefined:Number(el.dataset.stage)); },
    'difficult':() => {if(hasPendingSession())return;return startSession(null,'difficult');},
    'word':(el) => { return showWord(el.dataset.id); },
    'module':(el) => { return showModule(Number(el.dataset.module)); },
    'preview':(el) => { return previewStudy(Number(el.dataset.module)); },
    'resume':async () => {closeModal();if(store.state.session)store.state.activeDeckId=store.state.session.deckId;await save();return navigate('study');},
    'pause':async () => {await save();navigate('dashboard');return;},
    'next-word':() => {
      const a=store.state.session;
      if(studyMoving||a?.phase!=='study')return;
      if(a.studyIndex<a.wordIds.length-1)return turnStudyCard(1,'next-word');
      selectPracticeTask(a,0,deck().words);
      return showTurnedStudyCard(1,'answer');
    },
    'check':() => { return checkCurrent(); },
    'next-question':() => { return nextQuestion(); },
    'finish':async () => {store.state.session=null;finishPendingCatalogActivation(store.state);await save();navigate('dashboard');return;},
    'after-result':async () => {const a=store.state.session,success=a.result.success;store.state.session=null;finishPendingCatalogActivation(store.state);await save();if(a.deckId!==store.state.activeDeckId){navigate('dashboard');toast(copy.ready);return;}if(success)return navigate('today');if(a.kind==='final')return startFinal();if(a.kind==='review'||a.kind==='difficult'){navigate('today');toast('Следующая попытка назначена на завтра.');return;}return startSession(a.module,a.kind);},
    'final':() => { return startFinal(); },
    'speak-phrase':() => {
      const session=store.state.session;
      const task=session?.tasks?.[session.index];
      if(nav.route==='study'&&session?.phase==='gaps'&&session.feedback&&task?.type==='gaps'){
        const word=deck().words.find(word=>word.id===task.wordId);
        const context=word?.clozeItems.find(item=>item.id===task.exerciseId);
        if(context)pronounceGapPhrase(context,session.input);
      }
      return;
    }
  };

  return {
    actions,studyPage,fitStudyWord,turnStudyCard,flipStudyCard,nextQuestion,checkCurrent,captureContextSelection,
    get moving() { return studyMoving; },
    resetReveal() { revealedStudyCard = null; }
  };
}
