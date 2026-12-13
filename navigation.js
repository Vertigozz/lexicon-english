import {icon,btn,esc} from './ui.js?v=1';
import {statusText} from './account-panel.js?v=53';
import {speakingConfig} from './speaking-config.js';

export function createNavigation({render,onFavorites,onCloseLookup,authRedirect}) {
  const $ = selector => document.querySelector(selector);
  const dictionaryRoutes=['vocabulary','dictionary','favorites'];
  function pageRoute(){
    if(location.hash==='#say-it')history.replaceState(null,'','#dashboard');
    return location.hash.slice(1)||'dashboard';
  }

  let route = authRedirect ? 'dashboard' : pageRoute();

  function redirect(next) {
    route = next;
    location.hash = next;
  }

  function replace(next) {
    route = next;
    history.replaceState(null,'',location.pathname+'#'+next);
  }

  function navigate(next) {
    redirect(next);
    const mounted = render();
    window.scrollTo({top:0,behavior:'instant'});
    return mounted;
  }

  function sidebar(accountUser,q){const nav=[['dashboard','grid','Обзор'],['today','calendar','Сегодня'],['vocabulary','book','Словарь'],['roadmap','map','Карта'],['statistics','chart','Статистика']];nav.push(['pairs','pairs','Найти пары']);
    if (speakingConfig.enabled) nav.push(['speaking','sound','Разговорная практика']);
    return `<aside class="sidebar"><a href="#dashboard" class="brand" aria-label="Lexicon, главная"><span class="brand-mark">${icon('book')}</span>lexicon<span class="brand-dot">.</span></a><div class="sidebar-label">ТВОЁ УЧЕБНОЕ ПРОСТРАНСТВО</div><nav aria-label="Главная навигация">${nav.map(([r,i,t])=>`<a href="#${r}" ${r==='pairs'?`aria-label="${t}"`:''} class="nav-item ${r==='speaking'?'speaking-nav':''} ${(route===r||r==='vocabulary'&&dictionaryRoutes.includes(route))?'active':''}" ${(route===r||r==='vocabulary'&&dictionaryRoutes.includes(route))?'aria-current="page"':''}>${icon(i)}<span>${r==='pairs'?'<span class="pair-nav-full">Найти пары</span><span class="pair-nav-short" aria-hidden="true">Пары</span>':t}</span>${r==='today'&&q?`<span class="nav-count">${q}</span>`:''}</a>`).join('')}</nav><div class="sidebar-bottom"><a href="#settings" class="nav-item" data-action="deck-settings">${icon('book')}<span>Лексические наборы</span></a><a href="#settings" class="nav-item ${route==='settings'?'active':''}">${icon('settings')}<span>Настройки</span></a><button class="nav-item help-btn" data-action="help">${icon('help')}<span>Как это работает</span></button><div class="local-status"><span></span> ${accountUser?'Прогресс привязан к аккаунту':'Без аккаунта · только этот браузер'}</div></div></aside>`;
  }
  function headerProfile(accountUser){
    const label=accountUser?'Профиль':'Войти в аккаунт';
    const href=accountUser?'#profile':'#auth';
    return `<a href="${href}" class="icon-btn header-profile${accountUser?' is-signed-in':''}" aria-label="${label}" title="${label}"${accountUser&&route==='profile'?' aria-current="page"':''}>${icon('cat','profile-cat')}${accountUser?'<span class="profile-status" aria-hidden="true">'+icon('check')+'</span>':''}</a>`;
  }
  const titles={dashboard:'Обзор',today:'Сегодня',vocabulary:'Словарь',dictionary:'Найти перевод',favorites:'Избранное',roadmap:'Карта',statistics:'Статистика',profile:'Профиль',settings:'Настройки',study:'Тренировка',pairs:'Найти пары',speaking:'Разговорная практика'};
  function shell({user:accountUser,state,status:cloudStatus},count) {
    return `${sidebar(accountUser,count)}<div class="workspace"><header class="topbar"><div class="breadcrumb"><span class="breadcrumb-prefix">Моё пространство</span> ${icon('chevron')} <span>${titles[route]||'Обзор'}</span></div><div class="top-actions"><button id="quick-lookup" type="button" class="icon-btn" data-action="quick-lookup" aria-label="Найти перевод" aria-haspopup="dialog" title="Найти перевод">${icon('search')}</button><button class="icon-btn" data-action="theme" aria-label="${state.settings.theme==='dark'?'Светлая':'Тёмная'} тема">${icon(state.settings.theme==='dark'?'sun':'moon')}</button><button class="icon-btn" data-action="notifications" aria-label="Очередь повторений">${icon('bell')}${count?'<i class="notification-dot"></i>':''}</button><a href="#settings" class="icon-btn" aria-label="Настройки" title="Настройки"${route==='settings'?' aria-current="page"':''}>${icon('settings')}</a>${headerProfile(accountUser)}</div></header><main id="content" tabindex="-1"></main><footer><span>Lexicon · Пространство для роста</span><span>${icon('check')} <span id="save-state">${esc(statusText(cloudStatus,accountUser))}</span></span></footer></div>`;
  }

  function syncTheme(app,dark) {
    const button = app.querySelector('.topbar [data-action="theme"]');
    if (!button) return;
    theme = dark;
    button.setAttribute('aria-label',dark?'Светлая тема':'Тёмная тема');
    button.innerHTML = icon(dark?'sun':'moon');
  }

  let main, owner, currentRoute, reviewCount, theme, frame;
  function mount(app,page,store,count) {
    const {user,storageError,state} = store;
    const dark = state.settings.theme === 'dark';
    if (!main?.isConnected || owner !== user?.id) {
      app.innerHTML = shell(store,count);
      main = app.querySelector('#content');
      owner = user?.id;
      currentRoute = route;
      reviewCount = count;
      theme = dark;
      frame = null;
    }
    if (currentRoute !== route) {
      currentRoute = route;
      app.querySelector('.breadcrumb > span:last-child').textContent = titles[route] || 'Обзор';
      const selected = dictionaryRoutes.includes(route) ? 'vocabulary' : route;
      for (const link of app.querySelectorAll('.sidebar nav a,.topbar a')) {
        const active = link.hash === '#'+selected;
        if (link.classList.contains('nav-item')) link.classList.toggle('active',active);
        if (active) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      }
      app.querySelector('.sidebar-bottom a:not([data-action])').classList.toggle('active',route==='settings');
    }
    if (reviewCount !== count) {
      reviewCount = count;
      const today = app.querySelector('a[href="#today"]');
      today.querySelector('.nav-count')?.remove();
      if (count) today.insertAdjacentHTML('beforeend',`<span class="nav-count">${count}</span>`);
      const bell = app.querySelector('[data-action="notifications"]');
      bell.querySelector('.notification-dot')?.remove();
      if (count) bell.insertAdjacentHTML('beforeend','<i class="notification-dot"></i>');
    }
    if (dark !== theme) syncTheme(app,dark);
    theme = dark;
    // A running call owns the content node, including its media elements.
    if (page === null) return;
    const notices = `${storageError?`<div class="notice error">${icon('info')}${esc(storageError)} ${btn('Скачать копию','backup','small')}</div>`:''}${!navigator.onLine?'<div class="notice">Ты офлайн. Слова и прогресс доступны на этом устройстве.</div>':''}`;
    const prefix = notices + (page.header || '');
    // Preserve the lesson heading and exit button while advancing within a phase.
    if (page.header && frame?.prefix === prefix && frame.container.isConnected) {
      frame.container.innerHTML = page.body;
    } else if (page.header) {
      main.innerHTML = prefix + '<div class="study-container">' + page.body + '</div>';
      frame = {prefix,container:main.querySelector('.study-container')};
    } else {
      frame = null;
      main.innerHTML = notices + page;
    }
  }

  let modalOpener;
  function showModal(title,body,wide=false,opener){
    const root=$('#modal-root');
    if(!root.firstElementChild)modalOpener=opener || document.activeElement;
    $('#app').inert=true;
    $('.skip-link').inert=true;
    root.innerHTML=`<div class="modal-backdrop"><section class="modal neo ${wide?'wide':''}" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><h2 id="modal-title">${title}</h2><button class="icon-btn" data-action="close" aria-label="Закрыть">${icon('close')}</button></div>${body}</section></div>`;root.querySelector('button, input, select, a')?.focus();
  }
  function closeModal(){
    const root=$('#modal-root');
    if(!root.firstElementChild)return;
    if(root.querySelector('.dictionary-overlay')){
      onCloseLookup();
    }
    root.innerHTML='';
    $('#app').inert=false;
    $('.skip-link').inert=false;
    const target=modalOpener?.isConnected?modalOpener:
      document.getElementById(modalOpener?.id||'')||$('#content');
    modalOpener=null;
    target?.focus();
  }

  async function deckSettings() {
      await navigate('settings');
      if (route !== 'settings') return;
      const panel=$('#deck-settings');
      if(!panel)return;
      const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
      panel.classList.add('deck-settings-highlight');
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'nearest',behavior:reduce?'instant':'smooth'});

  }
  function help() {
    return showModal('Десять слов. Пять повторений.',`
      <div class="help-steps">
        <section><h3>Познакомься</h3><p>10 слов, транскрипции, переводы и живые примеры.</p></section>
        <section><h3>Вспомни самостоятельно</h3><p>Переведи с русского на английский и заполни пропуски. Нужны 80% отдельно в каждом упражнении. «Уже знаю» исключает слово из урока и SRS; новые слова взамен не добавляются.</p></section>
        <section><h3>Возвращайся к знакомому</h3><p>R — от английского repeat, «повторять». R1–R5 — пять последовательных повторений. После успешного изучения R1 назначается через 1 день. Затем R2, R3, R4 и R5 — через 2, 4, 7 и 16 дней после предыдущего успешно пройденного этапа. Если пропустишь день, повторение останется в плане, а следующий срок отсчитается от фактической даты успешного занятия. Если упражнение не зачтено, попробуй снова на следующий день. Слова с ошибками попадут в «Сложные слова» для дополнительной практики.</p></section>
      </div>
      <div class="notice">Без аккаунта прогресс хранится в этом браузере. Войди через иконку профиля, чтобы продолжать занятия на других устройствах. Резервную копию можно скачать в любое время.</div>`);

  }
  window.addEventListener('hashchange',()=>{
    const next=pageRoute();
    if(next===route)return;
    closeModal();
    route=next;
    render();
    window.scrollTo({top:0,behavior:'instant'});
    if(route!=='study')$('#content')?.focus({preventScroll:true});
    if(route==='favorites')onFavorites();
  });

  return {
    get route() { return route; },
    navigate,redirect,replace,mount,syncTheme,showModal,closeModal,
    actions:{'deck-settings':deckSettings,close:closeModal,help,notifications:() => {closeModal();navigate('today');}}
  };
}
