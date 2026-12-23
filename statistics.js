import {addDays,isPhraseDeck} from './core.js?v=63';
import {badge,btn,day,esc,fmt,formatCount,icon} from './ui.js?v=1';

function accuracyMetric(label,type,attempts){
  const answers=attempts.filter(e=>e.exerciseType===type),total=answers.length;
  const correct=answers.filter(e=>e.correct).length;
  const percent=total?Math.round(correct/total*100):null;
  return `<div class="neo metric"><span>${label}</span>
    <strong${total?'':' class="metric-empty"'}>${total?percent+'%':'Нет попыток'}</strong>
    <small>${total?`${formatCount(correct)} из ${formatCount(total)} верных ответов`:'Появится после первого ответа'}</small>
  </div>`;
}
function learningChart(sessions,current){
  const dates=Array.from({length:14},(_,i)=>addDays(current,i-13));
  const totals=new Map(dates.map(date=>[date,0]));
  for(const session of sessions){
    if(session.kind==='initial'&&session.success&&totals.has(session.date)){
      totals.set(session.date,totals.get(session.date)+(session.count??session.wordIds.length));
    }
  }
  const counts=[...totals.values()],sum=counts.reduce((a,b)=>a+b,0),max=Math.max(1,...counts);
  return `<section class="neo chart-panel" aria-labelledby="chart-title">
    <h2 id="chart-title">Первичное изучение за 14 дней</h2>
    <p class="chart-period">${fmt(dates[0],true)} — ${fmt(current,true)}</p>
    <p class="chart-summary">${sum?`Слов в успешно пройденных первых тестах: <strong>${formatCount(sum)}</strong>.`:'За этот период нет успешно пройденных первых тестов.'}</p>
    ${sum?`<div class="learning-chart" aria-hidden="true">${dates.map((date,i)=>`<div class="learning-bar">
      <div class="learning-track"><span style="--bar-height:${counts[i]/max*100}%"></span></div>
      <span>${i%2===0||i===dates.length-1?Number(date.slice(8)):''}</span>
    </div>`).join('')}</div>`:''}
    <details class="chart-details"><summary>Значения по дням</summary>
      <table><caption class="sr-only">Первичное изучение за 14 дней</caption><thead><tr><th scope="col">Дата</th><th scope="col">Слов</th></tr></thead>
        <tbody>${dates.map((date,i)=>`<tr><th scope="row"><time datetime="${date}">${fmt(date,true)}</time></th><td>${formatCount(counts[i])}</td></tr>`).join('')}</tbody>
      </table>
    </details>
  </section>`;
}

function historyPanel(sessions) {
  return `<section class="neo"><div class="panel-title"><h2>История занятий</h2>${badge(sessions.length)}</div>${sessions.length?`
    <div class="session-list">${[...sessions].reverse().slice(0,15).map(e=>`
      <div class="session-row"><span>${icon(e.success?'check':'repeat')}</span><div><strong>${e.kind==='difficult'?'Сложные слова':e.kind==='final'?'Итоговая проверка':day(e.module)+' · '+(e.stage?'R'+e.stage:'Изучение')}</strong>
        <small>${fmt(e.date,true)} · ${e.scores.recall}/${e.count||10} и ${e.scores.gaps}/${e.count||10}</small></div>${badge(e.success?'Пройдено':'Повторная попытка',e.success?'success':'warning')}</div>`).join('')}</div>`:'<div class="empty-state compact"><p>Твоя история начнётся с первого занятия.</p></div>'}
  </section>`;
}

function errorsPanel(deck,known,errors) {
  return `<section class="neo"><h2>Слова, которым нужно внимание</h2>${Object.entries(errors).filter(([id])=>!known.has(id)).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,n])=>`
    <button class="hard-row" data-action="word" data-id="${esc(id)}"><strong>${esc(deck.words.find(w=>w.id===id)?.word||id)}</strong><span>${n} ошибок</span></button>`).join('')||'<div class="gentle-empty">'+icon('leaf')+'<p>Ошибок пока нет.<br>Здесь будет твоя личная зона роста.</p></div>'}
  </section>`;
}

export function statisticsPage({summary:s,deck,events,currentDate,heading}){
  const attempts = events.filter(e => e.deckId === deck.deck.id && e.type === 'attempt');
  const last=s.p.sessions.at(-1),errors={};
  for(const a of attempts.filter(e=>!e.correct))errors[a.wordId]=(errors[a.wordId]||0)+1;
  return `${heading('Статистика','Результаты по активной колоде. Точность учитывает все ответы.',btn(icon('download')+' Скачать отчёт','markdown','subtle'))}
  <div class="stats-four">
    <div class="neo metric"><span>${isPhraseDeck(deck)?'Изучено фраз':'Изучено слов'}</span><strong>${formatCount(s.learnedWords)} <em>из ${formatCount(deck.words.length)}</em></strong><small>В том числе «Уже знаю»: ${formatCount(s.knownWords)}</small></div>
    ${accuracyMetric('Вспомнить слово','recall',attempts)}
    ${accuracyMetric('Заполнить пропуск','gaps',attempts)}
    <div class="neo metric"><span>Полный цикл R1–R5</span><strong>${formatCount(s.mastered)}</strong><small>модулей прошли все интервальные повторения</small></div>
  </div>
  <section class="neo" id="activity" aria-labelledby="activity-title"></section>
  <div class="stats-layout">${learningChart(s.p.sessions,currentDate)}<section class="neo stage-panel"><h2>Этапы модулей</h2>
    ${Array.from({length:6},(_,i)=>{const n=s.ms.filter(m=>m.stage===i).length;return `<div class="stage-row"><span>${i?'R'+i:'Изучены'}</span><div class="inset track" aria-hidden="true"><i style="width:${n/Math.max(1,s.learned)*100}%"></i></div><strong>${formatCount(n)}</strong></div>`;}).join('')}
  </section></div><div class="stats-layout">
    ${historyPanel(s.p.sessions)}
    ${errorsPanel(deck,s.p.known,errors)}
  </div><div class="notice">${icon('info')} Успешных плановых повторений: ${s.p.sessions.filter(e=>e.kind==='review'&&e.success).length}. Просроченных: ${s.overdue}. Первичный тест показывает результат занятия. Долговременное запоминание закрепляется полным циклом повторений.${last?' Последнее занятие: '+fmt(last.date,true)+'.':''}</div>`;
}
