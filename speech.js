import {createVoiceInput} from './spoken-phrases.js?v=4';
import {icon} from './ui.js?v=1';

export function createSpeech({store,deck,phrases,canRecord,toast}) {
  const $ = selector => document.querySelector(selector);
  const voicePreferenceKey='lexicon-speech-voice';
  let preferredVoiceURI='';
  try{preferredVoiceURI=localStorage.getItem(voicePreferenceKey)||'';}catch{}

  function englishVoices(){
    return (window.speechSynthesis?.getVoices()||[]).filter(voice=>/^en(?:[-_]|$)/i.test(voice.lang));
  }
  function updateVoiceSelector(){
    const select=$('#speech-voice'),status=$('#speech-voice-status');
    if(!select)return;
    const voices=englishVoices();
    select.replaceChildren(new Option('Автоматически', ''));
    for(const voice of voices)select.add(new Option(`${voice.name} · ${voice.lang}`,voice.voiceURI));
    const missing=preferredVoiceURI&&!voices.some(voice=>voice.voiceURI===preferredVoiceURI);
    if(missing){
      const option=new Option('Сохранённый голос недоступен',preferredVoiceURI);
      option.disabled=true;
      select.add(option);
    }
    select.value=preferredVoiceURI;
    select.disabled=!window.speechSynthesis||(!voices.length&&!missing);
    $('#preview-speech-voice').disabled=!window.speechSynthesis;
    status.textContent=!window.speechSynthesis?'В этом браузере озвучка недоступна.':
      missing?'Пока используется автоматический голос.':
      voices.length?'':'Браузер пока не предоставил список английских голосов.';
  }
  function setVoicePreference(uri){
    preferredVoiceURI=uri;
    try{
      if(uri)localStorage.setItem(voicePreferenceKey,uri);
      else localStorage.removeItem(voicePreferenceKey);
    }catch{}
    updateVoiceSelector();
  }
  window.speechSynthesis?.addEventListener('voiceschanged',updateVoiceSelector);

  function pronounceWord(word,language='en-GB',{preview=false,ended,failed}={}){
    if(!preview&&!store.state.settings.sound) {
      failed?.();
      return toast('Включи произношение в настройках.');
    }
    if(!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      if(failed)return failed();
      return toast('Этот браузер не поддерживает озвучку.');
    }
    answerVoice.cancel();
    speechSynthesis.cancel();
    const voice=preferredVoiceURI?englishVoices().find(option=>option.voiceURI===preferredVoiceURI):null;
    const utterance=new SpeechSynthesisUtterance(word);
    if(voice)utterance.voice=voice;
    utterance.lang=voice?.lang||language;
    utterance.rate=.85;
    if(ended) utterance.onend=ended;
    utterance.onerror=event=>{
      if(failed)return failed();
      if(event.error!=='canceled'&&event.error!=='interrupted')toast('Английский голос недоступен. Проверь настройки устройства.');
    };
    speechSynthesis.speak(utterance);
  }
  let answerVoiceTarget;
  const answerVoice=createVoiceInput({
    onTranscript: transcript=>answerVoiceTarget?.onTranscript(transcript),
    onStatus: (message,phase)=>answerVoiceTarget?.onStatus(message,phase)
  });
  function mountAnswerVoice(mic){
    const input=$('#answer'),status=$('#answer-voice-status');
    const current=()=>mic.isConnected&&canRecord();
    answerVoiceTarget={
      onTranscript: transcript=>{
        if(!current())return;
        input.value=phrases()?transcript:transcript.replace(/[.!?…]+$/u,'').trimEnd()||transcript;
        input.dispatchEvent(new Event('input',{bubbles:true}));
      },
      onStatus: (message,phase)=>{
        if(!current())return;
        const listening=phase==='listening';
        mic.innerHTML=icon(listening?'stopRecording':'microphone');
        mic.setAttribute('aria-label',listening?'Остановить запись':'Ответить голосом');
        mic.setAttribute('aria-pressed',String(listening));
        mic.setAttribute('aria-disabled',String(phase==='starting'||phase==='finishing'));
        status.textContent=message;
      }
    };
    mic.addEventListener('click',()=>{if(current())answerVoice.toggle();});
  }


  function detach() {
    answerVoiceTarget = null;
    answerVoice.cancel({silent:true});
  }

  window.addEventListener('pagehide',() => answerVoice.cancel());
  return {
    pronounceWord, mountAnswerVoice, updateVoiceSelector, setVoicePreference, detach,
    actions:{
      'preview-speech-voice':() => pronounceWord('Hello! What are you up to today?',deck().deck.pronunciation||'en-GB',{preview:true}),
      'dictionary-speak':el => pronounceWord(el.dataset.word),
      speak(el) {
        const word = deck().words.find(w => w.id === el.dataset.id);
        if (word) pronounceWord(word.word,deck().deck.pronunciation||'en-GB');
      }
    }
  };
}
