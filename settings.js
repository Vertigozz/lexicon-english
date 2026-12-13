import {optionalDecks} from './optional-decks.js?v=1';
import {PHRASE_CATALOG_URL} from './catalog.js?v=64';
import {copy} from './credits.js?v=64';
import {btn,deckLabel,esc,icon} from './ui.js?v=1';

function deckOptions(state){
  const installed = state.decks.map(d=>`<option value="${esc(d.deck.id)}" ${d.deck.id===state.activeDeckId?'selected':''}>${esc(deckLabel(d))}</option>`).join('');
  return installed + optionalDecks
    .filter(course => !state.decks.some(d => d.deck.id === course.id))
    .map(course => `<option value="${course.id}">${esc(course.title)}</option>`).join('');
}
function deckCatalogControls({signedIn,admin,catalogError}){
  return `<div class="button-row">${signedIn?
    btn('Обновить каталог','refresh-decks','subtle')+(admin?btn('Переименовать колоду','rename-deck','subtle'):''):
    '<a class="btn subtle" href="#auth">Войти в общий каталог</a>'}</div>
    <small id="catalog-status" role="status" ${catalogError?'':'hidden'}>${esc(catalogError)}</small>
  `;
}
function studySettingsPanels(state,access){
  const isAdmin=access.signedIn && access.admin;
  const sessionInProgress=state.session&&state.session.phase!=='result';
  return `<section id="deck-settings" class="neo settings-panel" tabindex="-1" aria-labelledby="deck-settings-title">
    <h2 id="deck-settings-title">${icon('book')} Учебные материалы</h2>
    <label class="field-label" for="deck-select">Активная колода</label>
    <select id="deck-select" class="neo-select full" ${sessionInProgress?'disabled':''}>${deckOptions(state)}</select>
    ${sessionInProgress?'<p class="tiny">Чтобы сменить колоду, заверши текущую тренировку.</p>':''}
    <p>Прогресс каждой колоды сохраняется отдельно.</p>
    ${isAdmin?`<div class="button-row">${btn(icon('upload')+' Загрузить JSON-колоду','import','primary')}</div>`:''}
    ${deckCatalogControls(access)}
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

function comfortPanel(settings) {
  return `<section class="neo settings-panel"><h2>${icon('sun')} Комфорт</h2>
    <div class="setting-row"><div><strong>Тёмная тема</strong><small>Мягкие поверхности в вечерних оттенках</small></div>
      <button class="switch ${settings.theme==='dark'?'on':''}" role="switch" aria-checked="${settings.theme==='dark'}" aria-label="Тёмная тема" data-action="theme"><span></span></button></div>
    <div class="setting-row"><div><strong>Произношение</strong><small>Озвучка английских слов и фраз</small></div>
      <button class="switch ${settings.sound?'on':''}" role="switch" aria-checked="${settings.sound}" aria-label="Произношение" data-action="sound"><span></span></button></div>
    ${voiceSettings()}
    <div class="setting-row"><div><strong>Автоозвучка фразы</strong><small>После проверки ответа в Fill the Gaps, если включено произношение</small></div>
      <button class="switch ${settings.autoSpeakPhrase===true?'on':''}" type="button" role="switch" aria-checked="${settings.autoSpeakPhrase===true}" aria-label="Автоозвучка фразы" data-action="auto-speak-phrase"><span></span></button></div>
  </section>`;
}

function backupPanel() {
  return `<section class="neo settings-panel"><h2>${icon('download')} Резервная копия</h2>
    <p>Сохрани колоды, журнал ответов, очередь SRS и настройки в одном файле. Файл также позволяет перенести прежние результаты с другого адреса сайта.</p>
    <div class="button-row">${btn(icon('download')+' Скачать копию','backup','primary')}${btn(icon('upload')+' Восстановить','restore','subtle')}</div>
    <p class="tiny">Восстановление и импорт словаря — разные операции. Перед заменой данных будет предварительный отчёт.</p>${btn('Отчёт в Markdown','markdown','text-btn')}
  </section>`;
}

function resetPanel() {
  return `<section class="neo settings-panel danger-zone"><h2>Управление прогрессом</h2>
    <p>Начать заново можно в любой момент. Сброс затрагивает только активную колоду; слова остаются.</p>
    <div class="button-row">${btn('Обнулить прогресс','reset','subtle danger-text')}</div>
  </section>`;
}

export function settingsPage({state,access,speakingEnabled,heading}) {
  return `${heading('Всё по-твоему','Твой темп, твои данные, твоё пространство.',speakingEnabled?'<a class="btn subtle mobile-speaking-link" href="#speaking">'+icon('sound')+' Разговорная практика</a>':'')}<div class="settings-grid">${studySettingsPanels(state,access)}
  ${comfortPanel(state.settings)}
  ${backupPanel()}
  ${resetPanel()}</div>`;
}
