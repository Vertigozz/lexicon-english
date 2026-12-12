import {isPhraseDeck} from './core.js?v=63';
import {badge,btn,esc,fmt,formatCount,icon,phaseLabel} from './ui.js?v=1';

const journeyStages=['Изучение','R1','R2','R3','R4','R5'];
function wordJourney(a,learning,active,phraseDeck){
  if(!a.wordIds.some(id=>learning.wordProgress[id]))return '';
  const stage=active.length?Math.min(...active.map(([,word])=>word.stage)):-1;
  const completion=learning.sessions.find(session=>session.sessionId===a.id);
  const justPassed=completion?.success&&['initial','review'].includes(a.kind)&&stage===a.stage&&
    active.every(([,word])=>word.stage>stage||word.lastSuccessDate===completion.date)?stage:-1;
  return `<section class="neo word-journey" aria-labelledby="word-journey-title">
    <h2 id="word-journey-title">${phraseDeck?'Путь фраз занятия':'Путь слов занятия'}</h2>
    <ol class="journey-steps" aria-label="${phraseDeck?'Общий путь фраз занятия':'Общий путь слов занятия'}">
      ${journeyStages.map((label,index)=>{
        const done=index<=stage,passed=index===justPassed;
        return `<li class="${done?'is-done':''} ${passed?'just-passed journey-animate':''}" ${index===stage?'aria-current="step"':''}>
          <span class="journey-marker" aria-hidden="true">${done?icon('check'):'<span></span>'}</span>
          <span>${label}</span><span class="sr-only"> — ${passed?'пройдено в этом занятии':done?'пройдено':'впереди'}</span>
        </li>`;
      }).join('')}
    </ol>
  </section>`;
}
function resultSchedule(active,difficult,phraseDeck,currentDate){
  const scheduled=active.map(([,word])=>word).filter(word=>word.stage>=0&&word.stage<5&&word.nextDate);
  const reviewDate=scheduled.map(word=>word.nextDate).sort()[0];
  const practiceDate=active.map(([id])=>difficult[id]?.date).filter(Boolean).sort()[0];
  const practiceFirst=practiceDate&&(!reviewDate||practiceDate<reviewDate);
  const date=practiceFirst?practiceDate:reviewDate;
  if(!date){
    const cycleComplete=active.length&&active.every(([,word])=>word.stage===5);
    return {label:'Следующее повторение',value:cycleComplete?'Цикл R5 завершён':'Не назначено'};
  }
  const stages=new Set(scheduled.filter(word=>word.nextDate===date).map(word=>word.stage+1));
  const stage=!practiceFirst&&stages.size===1?'R'+[...stages][0]:'';
  const label=practiceFirst?(phraseDeck?'Практика сложных фраз':'Практика сложных слов'):'Следующее повторение';
  const overdue=date<currentDate?'просрочено':'';
  return {label,value:`<time datetime="${esc(date)}">${esc(fmt(date,true))}</time>
    ${[stage,overdue].filter(Boolean).map(detail=>`<span class="result-due-detail"> · ${detail}</span>`).join('')}`};
}
export function resultPage({session:a,deck:sessionDeck,progress:p,currentDate,animateBookmark,localError,saveStatus}){
  const r = a.result;
  const phraseDeck=isPhraseDeck(sessionDeck),count=a.wordIds.length;
  const counts=r.counts||{recall:a.kind==='final'?50:count,gaps:a.kind==='final'?20:count,enru:100};
  const missed=r.missed.filter(id=>!p.known.has(id));
  const active=a.wordIds.filter(id=>p.wordProgress[id]&&!p.known.has(id)).map(id=>[id,p.wordProgress[id]]);
  const next=resultSchedule(active,p.difficult,phraseDeck,currentDate);
  const practiced=new Set(a.answers.map(answer=>answer.wordId)).size;
  const units=phraseDeck?{one:'фразу',few:'фразы',many:'фраз'}:{one:'слово',few:'слова',many:'слов'};
  const unit=units[new Intl.PluralRules('ru').select(practiced)]||units.many;
  const scores=a.kind==='final'?['enru','recall','gaps']:['recall','gaps'];
  const headingText=r.success?'Занятие завершено':'Закрепим ещё немного';

  return `<div class="result-container">
    <section class="neo result-summary" aria-labelledby="result-title">
      <h1 id="result-title">${headingText}</h1>
      <dl class="result-facts">
        <div><dt>Практика за занятие</dt><dd class="result-practiced">${formatCount(practiced)} ${unit}</dd></div>
        <div><dt>${next.label}</dt><dd class="result-due">${next.value}</dd></div>
      </dl>
      <div class="result-book${animateBookmark?' bookmark-appears':''}" aria-hidden="true">
        <span class="result-book-page"></span><span class="result-book-page right"></span><span class="result-bookmark"></span>
      </div>
    </section>
    ${!r.success?`<p class="result-note">Для зачёта нужно минимум ${Math.ceil(counts.recall*.8)} из ${counts.recall} в Active Recall и ${Math.ceil(counts.gaps*.8)} из ${counts.gaps} в Fill in the Gaps.</p>`:''}
    ${localError?'<p class="result-note">Не удалось сохранить результат. Скачай резервную копию в настройках.</p>':''}
    <p id="result-save-state" class="result-note" role="status">${esc(saveStatus)}</p>
    <div class="result-scores">${scores.map(type=>{
      const passed=r.scores[type]>=Math.ceil(counts[type]*.8);
      return `<section class="neo"><span>${phaseLabel(type)}</span><strong>${r.scores[type]}<em> из ${counts[type]}</em></strong>
        ${type==='enru'?'':badge(passed?'Порог достигнут':'Нужна практика',passed?'success':'warning')}</section>`;
    }).join('')}</div>
    ${wordJourney(a,p,active,phraseDeck)}
    ${missed.length?`<section class="neo result-errors"><h2>${phraseDeck?'Фразы':'Слова'} для закрепления: ${missed.length}</h2>
      ${a.answers.filter(x=>!x.correct&&!p.known.has(x.wordId)).map(e=>{
        const w=sessionDeck.words.find(w=>w.id===e.wordId),c=w.clozeItems.find(c=>c.id===e.exerciseId);
        return `<div class="error-review"><div><strong>${esc(w.word)}</strong>${badge(e.typo?'Опечатка':phaseLabel(e.exerciseType),'muted')}</div>
          <p><s>${esc(e.answer)}</s> ${icon('arrow')} <strong>${esc(c?.acceptedAnswers[0]||w.word)}</strong></p>
          <p lang="en">${esc(c?c.en.replace('{{gap}}',c.acceptedAnswers[0]):w.examples[0].en)}</p>
          <span>${esc(c?.ru||w.examples[0].ru||w.translations.join('; '))}</span></div>`;
      }).join('')}</section>`:''}
    <div class="button-row result-actions">
      ${btn(r.success?'К плану на сегодня '+icon('arrow'):'Попробовать ещё раз '+icon('repeat'),'after-result','primary')}
      ${btn('Вернуться к обзору','finish','subtle')}
    </div>
  </div>`;
}
