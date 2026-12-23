import {authLink,createAuthSession} from './auth-session.js?v=1';
import {createLearningPlan} from './learning-plan.js?v=2';
import {icon,deckLabel,esc,pageHeading} from './ui.js?v=1';
import {isPhraseDeck} from './core.js?v=63';
import {configured} from './cloud.js?v=65';
import {accountPanel} from './account-panel.js?v=53';
import {createNavigation} from './navigation.js?v=3';
import {createProgressSync} from './progress-sync.js?v=4';
import {AuthScreen} from './auth-screen.js?v=36';
import {cloudConfig} from './cloud-config.js';
import {speakingConfig} from './speaking-config.js';

let features, toastTimer;
let callActive = false;
let allowLearning;
const tutorFirst = new Promise(resolve => { allowLearning = resolve; });
let speakingView, unmountSpeaking, speakingAccount;
const $ = selector => document.querySelector(selector);
const {emailLinkError,emailConfirmed,recoveryLink} = authLink(location);
const authSession = createAuthSession(window);
let authReady = false;
let authStartupFailed = false;

const nav = createNavigation({
  render,authRedirect:emailConfirmed || emailLinkError || recoveryLink,
  onFavorites:() => { if (store.user) features?.dictionary.refreshFavorites(); },
  onCloseLookup:() => features?.dictionary.cancelLookup()
});
const store = createProgressSync({
  nav,authSession,render,toast,onRecovery:beginRecovery,
  beforeAccountChange(user) {
    if (user?.id !== store.user?.id) features?.materials.setAccount(null);
    if (speakingView && speakingAccount !== user?.id) clearSpeaking();
    // Supabase has resolved the account. Voice practice requires no course data.
    if (!authReady && !store.storageError && user && nav.route === 'speaking' && speakingConfig.enabled &&
        !authSession.recoveryUser && !recoveryLink && !speakingView) {
      const app = $('#app');
      app.dataset.route = 'speaking';
      const settings = {theme:document.documentElement.dataset.theme || 'light'};
      nav.mount(app,speakingPage(user),{user,state:{settings},status:store.status},0);
      app.querySelectorAll('[data-action]').forEach(el => { el.inert=true; });
      mountSpeakingPage(user).finally(allowLearning);
    } else allowLearning();
  },
  onAccount(user,client) {
    features?.dictionary.setAccount(user,client);
    features?.materials.setAccount(client);
    nav.closeModal();
    render();
    if (user) features.materials.refreshDecks();
  }
});
const plan = createLearningPlan(() => store.state);
const {deck,plannedReviews,stats,today} = plan;
const phrases = () => isPhraseDeck(deck());
const heading = (...args) => pageHeading(store.state.settings.timeZone,...args);

function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3800);}
function beginRecovery(user) {
  authSession.setRecoveryUser(user.id);
  if(store.user?.id===user.id)render();
}
const authScreen = new AuthScreen({
  client: () => store.cloud?.client && !authStartupFailed ? store.cloud : null,
  emailsEnabled: cloudConfig.emailsConfigured,
  refresh: render,
  async continueAsGuest() {
    authScreen.notify('Готовим твоё учебное пространство…');
    await store.whenReady();
    if (store.user || authSession.guest && nav.route !== 'auth' && nav.route !== 'profile') return;
    authScreen.notify('');
    authSession.setGuest(true);
    nav.navigate(nav.route === 'auth' || nav.route === 'profile' ? 'dashboard' : nav.route);
    $('#content')?.focus({preventScroll:true});
    if(nav.route==='study' && !store.state.session?.feedback) requestAnimationFrame(() => $('#answer')?.focus());
  },
  async toggleTheme() { await store.whenReady(); return toggleTheme(); },
  passwordUpdated() {
    authSession.setRecoveryUser('');
    nav.replace('dashboard');
    render();
    toast('Пароль обновлён.');
  }
});

function ready(connected) {
  allowLearning();
  if (speakingView) {
    $('#app').querySelectorAll('[data-action]').forEach(el => { el.inert=false; });
    if (!connected || speakingAccount !== store.user?.id) clearSpeaking();
  }
  authStartupFailed = !connected;
  authReady = true;
  if(!authStartupFailed&&(emailConfirmed||emailLinkError||recoveryLink)){
    nav.replace(store.user ? nav.route : 'auth');
    if(emailLinkError || (recoveryLink && authSession.recoveryUser!==store.user?.id)){
      const message='Ссылка недействительна или устарела. Запроси новую.';
      if(store.user)toast(message);
      else authScreen.message=message;
    }else if(emailConfirmed){
      if(store.user)toast('Почта подтверждена.');
      else authScreen.message='Войди с почтой и паролем от своего аккаунта.';
    }
  }
  render();
}

async function savePreference(action) {
  const ok = await store.save();
  const app = $('#app');
  if (!ok || app.dataset.route === 'auth' || app.querySelector('#content > .notice.error')) return render();
  const {settings} = store.state;
  const dark = settings.theme === 'dark';
  if (action === 'theme') nav.syncTheme(app,dark);
  const control = app.querySelector('.switch[data-action="'+action+'"]');
  if (control) {
    const on = action === 'theme' ? dark : action === 'sound' ? settings.sound : settings.autoSpeakPhrase === true;
    control.classList.toggle('on',on);
    control.setAttribute('aria-checked',String(on));
  }
}

async function toggleTheme() {
  const {settings} = store.state;
  settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
  applyTheme(settings.theme);
  await savePreference('theme');
}

// Start the exercise and page modules alongside the catalogs, without blocking sign-in.
async function loadFeatures() {
  if (nav.route === 'speaking') {
    // A stalled optional module must never block account or storage recovery.
    const timeout = setTimeout(allowLearning,1500);
    await tutorFirst;
    clearTimeout(timeout);
  }
  const [
    {createOverview},{createStudy},{createDictionary},{createMaterials},{createSpeech},
    {actionRegistry,bindEvents}
  ] = await Promise.all([
    nav.route === 'speaking' ? {} : import('./overview.js?v=2'),
    import('./study-controller.js?v=2'),
    import('./dictionary-controller.js?v=2'),
    import('./materials.js?v=3'),
    import('./speech.js?v=2'),
    import('./events.js?v=1')
  ]);

  const context = {store,nav,plan,render,heading,phrases,toast};
  const overview = createOverview?.(context);
  if (!overview) {
    const loadOverview = async () => {
      const module = await import('./overview.js?v=2');
      features.overview = module.createOverview(context);
      for (const route of ['dashboard','today','roadmap']) routes.delete(route);
    };
    for (const route of ['dashboard','today','roadmap']) routes.set(route,loadOverview);
  }
  const dictionary = createDictionary(context);
  const materials = createMaterials({...context,dictionary});
  const speech = createSpeech({
    store,deck,phrases,toast,
    canRecord:() => nav.route === 'study' && !study.moving && !store.state.session?.feedback
  });
  const study = createStudy({...context,dictionary,materials,speech});
  materials.setCallActive(callActive);
  features = {overview,study,dictionary,materials,speech};
  const cloudAction = (element,name) => store.cloudAction(name,element);
  const actions = actionRegistry(nav.actions,study.actions,dictionary.actions,materials.actions,speech.actions,{
    'cloud-sync':cloudAction, 'cloud-logout':cloudAction,
    'cloud-password':cloudAction, 'cloud-import-guest':cloudAction,
    theme:toggleTheme,
    async sound() {
      const {settings} = store.state;
      settings.sound = !settings.sound;
      await savePreference('sound');
    },
    async 'auto-speak-phrase'() {
      const {settings} = store.state;
      settings.autoSpeakPhrase = settings.autoSpeakPhrase !== true;
      await savePreference('auto-speak-phrase');
    }
  });
  bindEvents({nav,store,study,dictionary,materials,speech,toast,actions});
}

// Insert route styles before the theme so its overrides keep their precedence.
function routeStyle(href) {
  return new Promise((resolve,reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = resolve;
    link.onerror = () => { link.remove(); reject(new Error(href)); };
    document.querySelector('link[href^="./cadence.css"]').before(link);
  });
}

const routes = new Map([
  ['settings',async () => {
    const {settingsPage} = await import('./settings.js?v=2');
    features.settingsPage = settingsPage;
  }],
  ['statistics',async () => {
    const [{statisticsPage},{mountActivity}] = await Promise.all([
      import('./statistics.js?v=2'),import('./activity.js?v=1'),routeStyle('./activity.css?v=1')
    ]);
    features.mountActivity = mountActivity;
    features.statisticsPage = statisticsPage;
  }],
  ['pairs',async () => {
    const [{PairsQuiz}] = await Promise.all([import('./pairs.js?v=64'),routeStyle('./pairs.css?v=2')]);
    features.pairsQuiz = new PairsQuiz(store,features.speech,word => features.dictionary.speechButton(word.word,
      {id:word.id,className:'pair-speech',hint:false}));
  }]
]);
const pendingRoutes = new Map();
function loadRoute(app,route) {
  nav.mount(app,'<p role="status">Загружаем раздел…</p>',store,plannedReviews().length);
  if (pendingRoutes.has(route)) return pendingRoutes.get(route);
  const current = () => nav.route === route && app.dataset.route === route;
  pendingRoutes.set(route,routes.get(route)().then(() => {
    routes.delete(route);
    if (current()) render();
  },() => {
    if (current()) nav.mount(app,'<p role="alert">Не удалось загрузить раздел. Обнови страницу.</p>',store,plannedReviews().length);
  }).finally(() => pendingRoutes.delete(route)));
  return pendingRoutes.get(route);
}

let tutorStyles;
function speakingPage(user=store.user){
  const title=pageHeading(store.state?.settings.timeZone || 'Europe/Moscow','Разговорная практика','');
  if(!speakingConfig.enabled)return title+'<p>Раздел пока недоступен.</p>';
  if(!user)return title+'<p><a class="btn primary" href="#auth">Войти в Lexicon</a></p>';
  return title+'<div id="speaking-root"><p role="status">Загружаем голосовой раздел…</p></div>';
}
function clearSpeaking(){
  const closing=unmountSpeaking?.();
  unmountSpeaking=undefined;
  speakingView=undefined;
  speakingAccount=undefined;
  return closing;
}
async function mountSpeakingPage(user=store.user){
  const root=$('#speaking-root');
  if(!root)return;
  speakingView=root;
  speakingAccount=user.id;
  if (!document.querySelector('link[data-tutor-connection]')) {
    const preload = document.createElement('link');
    preload.rel = 'modulepreload';
    preload.href = './vendor/livekit.js';
    preload.dataset.tutorConnection = '';
    document.head.append(preload);
  }
  tutorStyles ??= routeStyle('./speaking.css?v=1').catch(error => { tutorStyles = null; throw error; });
  return Promise.all([import('./speaking.js?v=18'),tutorStyles]).then(([{mountSpeaking}])=>{
    if(speakingView!==root||nav.route!=='speaking')return;
    unmountSpeaking=mountSpeaking(root,{
      endpoint:speakingConfig.endpoint||new URL('/functions/v1/tutor',cloudConfig.url).href,
      publishableKey:cloudConfig.publishableKey,
      onCallChange(active) {
        callActive = active;
        features?.materials.setCallActive(active);
      },
      getAccessToken:async()=>{
        const {data}=await store.cloud.client.auth.getSession();
        return data.session?.user.id===user.id && speakingView===root?data.session.access_token:null;
      },
    });
  }).catch(()=>{if(speakingView===root)root.textContent='Не удалось загрузить голосовой раздел. Обнови страницу.';});
}
function profilePage(){
  return heading('Профиль','Управляй аккаунтом и облачным сохранением.')+
    accountPanel({configured,user:store.user,status:store.status,guestAvailable:store.guestAvailable});
}
function pairsPage(){
  return `${heading('Найти пары','Соедини английские '+(phrases()?'фразы':'слова')+' с их переводами.')}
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
  if(!authReady){
    if (nav.route !== 'speaking' && speakingView) {
      clearSpeaking();
      allowLearning();
      $('#app').innerHTML='<div class="boot">Загружаем раздел…</div>';
    }
    return;
  }

  const {route} = nav;
  features?.pairsQuiz?.detach();
  const {state,user:accountUser,cloud,scope} = store;
  features?.speech.detach();
  if (route !== 'study' || state?.session?.phase !== 'study') features?.study.resetReveal();
  const theme=state?.settings.theme || document.documentElement.dataset.theme || 'light';
  applyTheme(theme);
  const app=$('#app');
  const recovering=Boolean(accountUser && authSession.recoveryUser===accountUser.id);
  if(recovering || (!accountUser && (!authSession.guest || route==='auth' || route==='profile'))){
    if(speakingView)clearSpeaking();
    app.dataset.route='auth';
    authScreen.mount(app,theme==='dark',{ready:Boolean(cloud?.client)&&!authStartupFailed,unavailable:authStartupFailed||!configured,recovery:recovering});
    return;
  }
  if(route==='speaking'&&speakingView&&speakingAccount===accountUser?.id){
    nav.mount(app,null,store,plannedReviews().length);
    store.paintCloudStatus();
    return;
  }
  if(speakingView)clearSpeaking();

  if (!features) return;
  app.dataset.route = route;
  if (routes.has(route)) return loadRoute(app,route);
  const {overview,study,dictionary,materials,speech} = features;
  const pages = {
    ...overview,profile:profilePage,
    dictionary:dictionary.externalDictionaryPage,favorites:dictionary.favoritesPage,
    vocabulary:() => dictionary.vocabularyPage(materials.access.admin),
    statistics:() => features.statisticsPage({summary:stats(),deck:deck(),events:state.events,currentDate:today(),heading}),
    settings:() => features.settingsPage({state,heading,speakingEnabled:speakingConfig.enabled,access:materials.access}),
    study:() => study.studyPage(options),speaking:speakingPage,pairs:pairsPage
  };
  if (!Object.hasOwn(pages,route)) {
    nav.replace('dashboard');
    return render();
  }
  let page = pages[route]();
  if (route === 'study') {
    const label = `<p class="study-deck">${esc(deckLabel(deck()))}</p>`;
    page = typeof page === 'string' ? label + page : {...page,header:label+page.header};
  }
  nav.mount(app,page,store,plannedReviews().length);
  store.paintCloudStatus();
  const answerMic=$('#answer-mic');
  if(answerMic)speech.mountAnswerVoice(answerMic);
  if(route==='statistics')features.mountActivity($('#activity'),state.events,state.activeDeckId,today());
  if(route==='settings')speech.updateVoiceSelector();
  if(route==='pairs')features.pairsQuiz.mount($('#pairs-quiz'),{deck:deck(),scope});
  if(route==='study')study.fitStudyWord();
  if(route==='speaking')mountSpeakingPage();
  if(options.focusAnswer!==false&&route==='study'&&state.session?.phase!=='study'&&!state.session?.feedback)requestAnimationFrame(()=>{if(!study.moving&&!app.inert)$('#answer')?.focus();});
}

store.start(loadFeatures,ready).then(started => {
  if (!started) { clearSpeaking(); return; }
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden) features.materials.resumeCatalog();
  });
  setInterval(()=>{if(!document.hidden&&store.user)features.materials.refreshDecks();},60000);
}).catch(err=>{clearSpeaking();console.error(err);$('#app').innerHTML='<div class="boot">Не удалось запустить приложение<span>Попробуй перезагрузить страницу. Твои данные не удалены.</span></div>';});
