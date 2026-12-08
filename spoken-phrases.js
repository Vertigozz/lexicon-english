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
  return {cancel, toggle};
}
