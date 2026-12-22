import {badge,btn,day,esc,fmt,formatCount,icon} from './ui.js?v=1';
import {copy} from './credits.js?v=64';
import {isPhraseDeck} from './core.js?v=63';
import {CATALOG_ID} from './catalog.js?v=64';
import {studyPosition} from './study-session.js?v=1';

export function createOverview({store,plan,heading,phrases}) {
  const {deck,today,progress,wordsOf,plannedModule,plannedReviews,stats} = plan;
  const deckUnit=()=>phrases()?'фраз':'слов';
  const learnedLabel=()=>phrases()?'Изучено фраз':'Изучено слов';
  const difficultLabel=()=>phrases()?'Сложные фразы':'Сложные слова';
  function progressRing(value,label,sub){return `<div class="progress-ring" role="progressbar" aria-label="${esc(sub)}" aria-valuenow="${Math.round(value)}" aria-valuetext="${esc(label)}" style="--progress:${Math.max(0,Math.min(100,value))*3.6}deg"><div class="ring-center" aria-hidden="true"><strong>${label}</strong><span>${sub}</span></div></div>`;}
  function miniModule(n,next){const m=progress().modules[n],loaded=wordsOf(n).length===10,status=m?.knownOnly?'Уже известно':m?.stage===5?'Завершён':m?.stage>=0?`R${m.stage+1} · ${fmt(m.nextDate)}`:m?.viewed?'В процессе':loaded?(next===n?'Следующий модуль':'Доступен предпросмотр'):'Ожидает слов';return `<button class="module-mini ${m?.stage>=0||m?.knownOnly?'done':''} ${next===n?'next':''}" data-action="module" data-module="${n}"><span>${String(n).padStart(2,'0')}</span>${m?.stage>=0||m?.knownOnly?icon('check'):next===n?icon('book'):icon('lock')}<small>${status}</small></button>`;}
  const londonArt='<img class="resume-art" src="./images/resume-london.webp?v=2" alt="">';
  function resumeCard(session){
    const phraseDeck=isPhraseDeck(store.state.decks.find(d=>d.deck.id===session.deckId));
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
      ${londonArt}
      ${hasPosition?`<progress class="resume-progress" aria-label="Позиция в текущем этапе" max="${total}" value="${index+1}"></progress>`:''}
      <div class="hero-actions">${btn('Продолжить тренировку '+icon('arrow'),'resume','primary')}</div>
    </section>`;
  }
  function nextLessonCard(module) {
    const p=progress();
    const count=wordsOf(module).filter(w=>!p.known.has(w.id)&&p.wordProgress[w.id].stage<0).length;
    return `<section class="neo hero resume-hero next-hero" aria-labelledby="next-lesson-title">
      <h2 id="next-lesson-title">Следующее занятие</h2>
      <div class="resume-position"><p>${day(module)} · новых ${deckUnit()}: ${count}.</p></div>
      ${londonArt}
      <div class="hero-actions">${btn('Начать тренировку '+icon('arrow'),'new','primary')}</div>
    </section>`;
  }
  function dashboard(){const s=stats(),n=plannedModule(),ratio=deck().words.length?s.learnedWords/deck().words.length*100:0,ready=s.q.length>0,hardDue=s.hard.filter(x=>x.date<=today()).length,next=s.q[0];
    const pending=store.state.session&&store.state.session.phase!=='result',reviewCount=s.q.length+hardDue;
    const hero=pending?resumeCard(store.state.session):reviewCount?`<section class="neo hero review-hero">
      <div class="hero-copy"><h2>Время повторить</h2>
        <p>Задач на сегодня: ${formatCount(reviewCount)}.</p>
        <div class="hero-actions">${btn('Начать повторение '+icon('arrow'),'reviews','primary')}</div>
      </div>
      <img class="review-hero-art" src="./images/review-watch.webp?v=2" alt="">
    </section>`:n?nextLessonCard(n):`<section class="neo hero">
      <div class="hero-copy"><h2>${phrases()?'Все новые фразы изучены':'Все новые слова изучены'}</h2>
        <p>Даты следующих повторений есть в плане.</p>
        <div class="hero-actions"><a class="btn primary" href="#today">Открыть план</a></div>
      </div>
      ${progressRing(ratio,`${formatCount(s.learnedWords)} из ${formatCount(deck().words.length)}`,learnedLabel())}
    </section>`;
    return `${heading(esc(deck().deck.title))}
    <div class="dashboard-layout"><div class="dashboard-main">${hero}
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
  function roadmapPage(){const s=stats(),nextNumber=plannedModule(),count=Math.max(1,...deck().words.map(w=>w.module));return `${heading('Маленькие шаги. Большой путь.','Номер модуля — твой шаг, а не дата в календаре.',badge(s.learned+' / '+count+' модулей','muted'))}<section class="neo roadmap-explainer"><span class="tile-icon lavender">${icon('map')}</span><div><h2>Знание остаётся с повторением</h2><p>R — от английского repeat, «повторять». R1–R5 обозначают первое, второе и последующие повторения.</p><p>Изучение → R1 через 1 день → R2 через 2 дня → R3 через 4 дня → R4 через 7 дней → R5 через 16 дней. Каждый интервал отсчитывается от предыдущего успешно пройденного этапа.</p></div></section><div class="roadmap-groups">${Array.from({length:Math.ceil(count/10)},(_,g)=>`<section><div class="section-title"><h2>Глава ${String(g+1).padStart(2,'0')}</h2><span>Модули ${g*10+1}–${Math.min(g*10+10,count)}</span></div><div class="roadmap-grid">${Array.from({length:Math.min(10,count-g*10)},(_,i)=>{const n=g*10+i+1,m=s.p.modules[n],words=wordsOf(n),next=nextNumber===n;return `<button class="neo module-card ${next?'current':''}" data-action="module" data-module="${n}"><div><strong>${day(n)}</strong>${icon(m?.knownOnly||m?.stage===5?'check':m?.stage>=0?'repeat':next?'book':'lock')}</div><span>${m?.knownOnly?'Все слова уже известны':m?.stage===5?'Цикл завершён':m?.stage>=0?(m.nextDate<today()?'Просрочено · ':m.nextDate===today()?'Сегодня · ':'Запланировано · ')+'R'+(m.stage+1):m?.viewed?'Материал просмотрен':words.length===10?(next?'Следующий модуль':'Доступен предпросмотр'):'Ожидает импорта'}</span><div class="module-dots" aria-label="${m?.stage>=0?'Пройдено этапов: '+(m.stage+1):'Не начат'}">${Array.from({length:6},(_,j)=>`<i class="${j<=(m?.stage??-1)?'filled':''}"></i>`).join('')}</div><small>${m?.knownOnly?'Без упражнений и SRS':m?.nextDate?'Следующее: '+fmt(m.nextDate):words.length+' / 10 слов'}</small></button>`;}).join('')}</div></section>`).join('')}</div>`;}

  return {dashboard,today:todayPage,roadmap:roadmapPage};
}
