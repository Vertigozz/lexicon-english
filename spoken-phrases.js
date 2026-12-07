import {addDays, checkAnswer, normalizeAnswer} from './core.js?v=63';

const prefix = 'spokenPhrase:';
const intervals = [1, 3, 7, 14, 30];
const record = (settings, word) => settings[prefix + word.id];

export function spokenQueue(words, settings, date) {
  const tried = words.filter(word => record(settings, word));
  const due = tried.filter(word => record(settings, word).nextDate <= date);
  due.sort((a,b) => record(settings,a).nextDate.localeCompare(record(settings,b).nextDate));
  return [...due, ...words.filter(word => !record(settings, word))];
}

export function recordSpokenAnswer(settings, word, date, correct) {
  const step = correct ? Math.min((record(settings, word)?.step ?? -1) + 1, intervals.length - 1) : -1;
  settings[prefix + word.id] = {step, nextDate: addDays(date, intervals[step] ?? 1)};
}

const speechErrors = {
  'not-allowed': 'Разреши доступ к микрофону или введи ответ.',
  'service-not-allowed': 'Распознавание недоступно. Можно ввести ответ.',
  'audio-capture': 'Микрофон недоступен. Можно ввести ответ.',
  network: 'Не удалось подключиться к распознаванию. Попробуй ещё раз или введи ответ.'
};

export function createVoiceInput({onTranscript, onStatus}) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  const cancel = () => {
    const active = recognition;
    recognition = null;
    active?.abort();
  };
  const toggle = () => {
    if (!Recognition) {
      onStatus('Этот браузер не поддерживает распознавание. Можно ввести ответ.');
      return;
    }
    if (recognition) {
      recognition.stop();
      return;
    }
    const active = new Recognition();
    recognition = active;
    active.lang = 'en-US';
    active.interimResults = false;
    let recognized = false;
    const finish = message => {
      if (recognition !== active) return;
      recognition = null;
      onStatus(message);
    };
    active.onresult = event => {
      if (recognition !== active) return;
      const transcript = event.results[event.resultIndex]?.[0]?.transcript?.trim();
      if (transcript) {
        recognized = true;
        onTranscript(transcript);
        onStatus('Текст можно поправить.');
      }
    };
    active.onerror = event => finish(speechErrors[event.error] || 'Не удалось разобрать ответ. Попробуй ещё раз.');
    active.onend = () => finish(recognized ? 'Текст можно поправить.' :
      'Речь не распознана. Попробуй ещё раз или введи ответ.');
    try {
      active.start();
      onStatus('Слушаю…', true);
    } catch {
      finish('Не удалось запустить микрофон. Можно ввести ответ.');
    }
  };
  return {supported:Boolean(Recognition), cancel, toggle};
}

export function mountSpokenPhrase(root, {words, getSettings, today, save, pronounce}) {
  let word, disposed = false;
  const form = root.querySelector('form');
  const prompt = root.querySelector('h2');
  const input = form.elements.answer;
  const mic = root.querySelector('[data-mic]');
  const check = form.querySelector('[type=submit]');
  const status = root.querySelector('[role=status]');
  const result = root.querySelector('[data-result]');
  const next = root.querySelector('[data-next]');
  const listen = root.querySelector('[data-listen]');
  const reference = root.querySelector('[data-reference]');
  const voice = createVoiceInput({
    onTranscript: value => {input.value = value;},
    onStatus: (message, listening) => {
      mic.textContent = listening ? 'Остановить запись' : 'Говорить';
      status.textContent = message;
    }
  });
  const reset = () => {
    voice.cancel();
    word = spokenQueue(words, getSettings(), today())[0];
    form.hidden = !word;
    result.hidden = true;
    input.disabled = check.disabled = false;
    input.value = '';
    mic.disabled = !voice.supported;
    mic.textContent = 'Говорить';
    status.textContent = word && !voice.supported ? 'Этот браузер не поддерживает распознавание. Можно ввести ответ.' : '';
    prompt.textContent = word ? (word.recallPrompt || word.translations[0]) : 'На сегодня всё';
    if (!word) {
      const firstDate = words.map(item => record(getSettings(), item)?.nextDate).filter(Boolean).sort()[0];
      if (firstDate) status.textContent = 'Следующие фразы появятся ' + new Intl.DateTimeFormat('ru', {
        day:'numeric', month:'long', timeZone:'UTC'
      }).format(new Date(firstDate + 'T12:00:00Z')) + '.';
    }
  };

  mic.addEventListener('click', () => {
    if (word && !check.disabled) voice.toggle();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const answer = input.value.trim();
    if (!word || check.disabled || !answer) return;
    voice.cancel();
    input.disabled = mic.disabled = check.disabled = true;
    const clean = value => normalizeAnswer(value, true).replace(/[,;:]/g, '').replace(/\s+/g, ' ');
    const accepted = [word.word, ...(word.acceptedAnswers || [])].map(clean);
    const correct = checkAnswer(clean(answer), accepted, true).correct;
    recordSpokenAnswer(getSettings(), word, today(), correct);
    const saved = await save();
    if (disposed) return;
    form.hidden = true;
    status.textContent = !saved ? 'Не удалось сохранить результат. Проверь сообщение о сохранении.' :
      correct ? 'Верно!' : 'Фраза вернётся завтра.';
    reference.textContent = word.word;
    result.hidden = false;
    next.focus();
  });
  next.addEventListener('click', () => {reset(); prompt.focus();});
  listen.addEventListener('click', () => pronounce(word.word, 'en-US'));
  reset();
  return () => {disposed = true; voice.cancel();};
}
