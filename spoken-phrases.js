const speechErrors = {
  'not-allowed': 'Разреши доступ к микрофону или введи ответ.',
  'service-not-allowed': 'Распознавание недоступно. Можно ввести ответ.',
  'audio-capture': 'Микрофон недоступен. Можно ввести ответ.',
  'no-speech': 'Речь не услышана. Попробуй ещё раз или введи ответ.',
  aborted: 'Запись прервалась. Попробуй ещё раз или введи ответ.',
  network: 'Не удалось подключиться к распознаванию. Попробуй ещё раз или введи ответ.'
};

const START_TIMEOUT = 10000;
const LISTEN_TIMEOUT = 15000;
const END_TIMEOUT = 3000;
const NO_TRANSCRIPT = 'Речь не распознана. Попробуй ещё раз или введи ответ.';
const EDIT_TRANSCRIPT = 'Текст можно поправить.';

export function createVoiceInput({onTranscript, onStatus}) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let session = null;

  function start() {
    let recognizer;
    try {
      recognizer = new Recognition();
    } catch {
      onStatus('Не удалось запустить микрофон. Можно ввести ответ.');
      return;
    }
    const active = {phase: 'starting'};
    session = active;
    recognizer.lang = 'en-US';
    recognizer.continuous = false;
    recognizer.interimResults = false;

    const isCurrent = () => session === active;
    const setDeadline = (callback, delay) => {
      clearTimeout(active.timer);
      active.timer = setTimeout(() => { if (isCurrent()) callback(); }, delay);
    };
    const finish = () => {
      if (!isCurrent()) return;
      clearTimeout(active.timer);
      session = null;
      onStatus(active.outcome ?? NO_TRANSCRIPT);
    };
    const abort = () => {
      try { recognizer.abort(); } catch { finish(); }
    };
    const finishSoon = message => {
      if (active.phase === 'finishing' || active.phase === 'canceling') return;
      active.phase = 'finishing';
      onStatus(message, 'finishing');
      setDeadline(() => {
        active.outcome ??= 'Распознавание зависло. Попробуй ещё раз или введи ответ.';
        finish();
        abort();
      }, END_TIMEOUT);
    };
    active.cancel = (outcome = 'Запись остановлена.') => {
      if (active.phase === 'canceling') return;
      active.outcome = outcome;
      active.phase = 'canceling';
      onStatus('Завершаю запись…', 'finishing');
      setDeadline(finish, END_TIMEOUT);
      abort();
    };
    active.stop = () => {
      finishSoon('Обрабатываю запись…');
      try { recognizer.stop(); } catch { active.cancel('Запись прервалась. Попробуй ещё раз.'); }
    };
    const audioReady = () => {
      if (!isCurrent() || active.phase !== 'starting') return;
      active.phase = 'listening';
      onStatus('Слушаю…', 'listening');
      setDeadline(active.stop, LISTEN_TIMEOUT);
    };

    recognizer.onaudiostart = audioReady;
    recognizer.onspeechstart = audioReady;
    recognizer.onresult = event => {
      if (!isCurrent() || active.phase === 'canceling' || active.outcome !== undefined) return;
      const transcript = event.results[event.resultIndex]?.[0]?.transcript?.trim();
      if (!transcript) return;
      active.outcome = EDIT_TRANSCRIPT;
      onTranscript(transcript);
      finishSoon('Завершаю запись… Текст уже можно поправить.');
    };
    recognizer.onerror = event => {
      if (!isCurrent() || active.phase === 'canceling' || active.outcome !== undefined) return;
      active.outcome = speechErrors[event.error] || 'Не удалось разобрать ответ. Попробуй ещё раз.';
      finishSoon(active.outcome);
    };
    recognizer.onend = finish;

    try {
      const speech = window.speechSynthesis;
      if (speech?.speaking || speech?.pending) speech.cancel();
      onStatus('Включаю микрофон…', 'starting');
      setDeadline(() => active.cancel('Микрофон не запустился. Попробуй ещё раз или введи ответ.'), START_TIMEOUT);
      recognizer.start();
    } catch {
      active.outcome = 'Не удалось запустить микрофон. Можно ввести ответ.';
      finish();
    }
  }

  return {
    cancel: ({silent = false} = {}) => session?.cancel(silent ? '' : undefined),
    toggle: () => {
      if (!Recognition) {
        onStatus('Этот браузер не поддерживает распознавание. Можно ввести ответ.');
      } else if (!session) {
        start();
      } else if (session.phase === 'listening') {
        session.stop();
      } else if (session.phase === 'canceling') {
        onStatus('Завершаю предыдущую запись…', 'finishing');
      }
    }
  };
}
