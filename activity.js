import {addDays,isDate} from './core.js?v=63';
import {icon} from './ui.js?v=1';

const months = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const weekdays = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];
const modes = {year:'Год',month:'Месяц',range:'Период'};
const titles = new Map([['initial','Изучение'],['review','Повторение'],['difficult','Сложные слова'],['final','Проверка']]);
const thresholds = [1,10,20,40,60];
const level = count => thresholds.filter(n => n <= count).length;
const weekday = date => (new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
const plural = new Intl.PluralRules('ru');
const formatCount = new Intl.NumberFormat('ru-RU').format;
const formatDay = new Intl.DateTimeFormat('ru',{day:'numeric',month:'long',timeZone:'UTC'}).format;
const answers = n => formatCount(n)+' '+({one:'ответ',few:'ответа'}[plural.select(n)] || 'ответов');
const streak = n => n+' '+({one:'день',few:'дня'}[plural.select(n)] || 'дней');

// Event dates already reflect the learner's timezone. Count each submitted
// answer on its own day, including retries and unfinished sessions.
export function dailyActivity(events,deckId,today) {
  const kinds = new Map(), days = new Map();
  for (const e of events) {
    if (e.deckId === deckId && (e.type === 'session_started' || e.type === 'session_completed') && e.sessionId) {
      kinds.set(e.sessionId,e.kind);
    }
  }
  for (const e of events) {
    if (e.deckId !== deckId || e.type !== 'attempt' || e.date > today) continue;
    if (!days.has(e.date)) {
      if (!isDate(e.date)) continue;
      days.set(e.date,{count:0,kinds:new Map()});
    }
    const day = days.get(e.date), kind = kinds.get(e.sessionId);
    day.count++;
    if (titles.has(kind)) day.kinds.set(kind,(day.kinds.get(kind)||0)+1);
  }
  return days;
}

export function activityPeriod(mode,anchor,offset=0) {
  const date = new Date(anchor+'T12:00:00Z');
  const step = mode === 'year' ? 12 : 1;
  date.setUTCMonth((step === 12 ? 0 : date.getUTCMonth()) + offset*step,1);
  const start = date.toISOString().slice(0,10);
  const label = (step === 1 ? months[date.getUTCMonth()]+' ' : '') + date.getUTCFullYear();
  date.setUTCMonth(date.getUTCMonth()+step,0);
  return {start,end:date.toISOString().slice(0,10),label};
}

export function activitySummary(days,start,end) {
  let total=0, active=0, run=0, best=0;
  const counts = new Map();
  for (let date=start; date<=end; date=addDays(date,1)) {
    const day = days.get(date);
    if (!day) { run=0; continue; }
    total+=day.count;
    active++;
    best=Math.max(best,++run);
    for (const [kind,n] of day.kinds) counts.set(kind,(counts.get(kind)||0)+n);
  }
  const max = Math.max(0,...counts.values());
  const top = [...counts].filter(([,n])=>n===max).map(([kind])=>titles.get(kind));
  return {total,active,best,top:top.join(' · ') || '—'};
}

const dayLabel = (date,count) => formatDay(new Date(date+'T12:00:00Z'))+' '+date.slice(0,4)+' · '+answers(count);
function calendar(days,{start,end},today,monthly,selected) {
  const offset = weekday(start);
  const labels = [], cells = [];
  let lastLabel = -4;
  for (let date=start,i=offset; date<=end; date=addDays(date,1),i++) {
    const week = Math.floor(i/7), count = days.get(date)?.count || 0;
    if (!monthly && (date===start || date.endsWith('-01')) && week-lastLabel>=3 && addDays(date,10)<=end) {
      labels.push(`<span style="grid-column:${week+1}">${months[Number(date.slice(5,7))-1].slice(0,3)}</span>`);
      lastLabel=week;
    }
    const number = monthly ? Number(date.slice(8)) : '';
    cells.push(date>today ? `<span class="activity-future">${number}</span>` :
      `<button type="button" class="heat-${level(count)}" data-date="${date}" aria-label="${dayLabel(date,count)}"
        aria-pressed="${date===selected}" tabindex="${date===selected?0:-1}" ${date===today?'aria-current="date"':''}>${number}</button>`);
  }
  const weeks = Math.ceil((cells.length+offset)/7);
  const headers = weekdays.map(d=>`<span>${d}</span>`).join('');
  return `<div class="activity-map ${monthly?'by-month':'by-week'}" style="--weeks:${weeks};--first:${offset+1}">
    <div class="activity-weekdays" aria-hidden="true">${headers}</div>
    <div class="activity-viewport" tabindex="-1"><div class="activity-grid">
      ${monthly?'':`<div class="activity-months" aria-hidden="true">${labels.join('')}</div>`}
      <div class="activity-days" role="group" aria-label="Ответы по дням">${cells.join('')}</div>
    </div></div>
  </div>`;
}

function controls(mode,period,today) {
  const {start,end,label} = period;
  const switcher = Object.entries(modes).map(([key,title])=>
    `<button type="button" data-mode="${key}" aria-pressed="${key===mode}">${title}</button>`).join('');
  const dates = mode==='range' ? `<form class="activity-range">
    <label>С<input type="date" name="from" min="0001-01-01" max="${today}" value="${start}" required></label>
    <label>По<input type="date" name="to" min="0001-01-01" max="${today}" value="${end}" required></label>
    <button class="btn subtle">Показать</button>
    <span role="alert"></span></form>` :
    `<div class="activity-shift">
      <button type="button" data-move="-1" aria-label="Назад на ${modes[mode].toLowerCase()}" ${start==='0001-01-01'?'disabled':''}>${icon('chevron')}</button>
      <strong aria-live="polite">${label}</strong>
      <button type="button" data-move="1" aria-label="Вперёд на ${modes[mode].toLowerCase()}" ${end>=today?'disabled':''}>${icon('chevron')}</button>
    </div>`;
  return `<div class="activity-head"><h2 id="activity-title">Активность</h2>
    <div class="activity-modes" role="group" aria-label="Период активности">${switcher}</div>${dates}</div>`;
}

function totals({total,active,best,top}) {
  return `<dl class="activity-totals">
    <div><dt>Всего ответов</dt><dd>${formatCount(total)}</dd></div>
    <div><dt>Дней занятий</dt><dd>${formatCount(active)}</dd></div>
    <div><dt>Лучшая серия</dt><dd>${streak(best)}</dd></div>
    <div><dt>Чаще всего</dt><dd>${top}</dd></div>
  </dl>`;
}

export function mountActivity(root,events,deckId,today) {
  const days = dailyActivity(events,deckId,today);
  let mode='year', period=activityPeriod(mode,today), selected=today;

  function reveal(button) {
    const viewport = root.querySelector('.activity-viewport');
    const box = viewport.getBoundingClientRect(), cell = button.getBoundingClientRect();
    if (cell.left<box.left+5 || cell.right>box.right-5) {
      viewport.scrollLeft+=cell.left-box.left-box.width/2;
    }
  }

  function render(focus) {
    const {start,end} = period;
    const summary = activitySummary(days,start,end);
    root.innerHTML = controls(mode,period,today)+calendar(days,period,today,mode==='month',selected)+
      `<div class="activity-caption">
        <span role="status">${dayLabel(selected,days.get(selected)?.count||0)}</span>
        <div class="activity-scale"><b>Ответов за день</b>${[0,...thresholds].map((n,i)=>
          `<span><i class="heat-${i}"></i>${n}${n?'+':''}</span>`).join('')}</div>
      </div>`+totals(summary)+
      (summary.total?'':'<p class="activity-empty">За этот период в колоде пока нет ответов.</p>');
    const viewport = root.querySelector('.activity-viewport');
    if (viewport.scrollWidth>viewport.clientWidth+1) {
      root.querySelector('.activity-map').insertAdjacentHTML('afterend',
        '<p class="activity-scroll">Листай календарь влево и вправо</p>');
    }
    reveal(root.querySelector('[data-date][aria-pressed=true]'));
    if (focus) (root.querySelector(focus+':enabled') || root.querySelector('[data-mode][aria-pressed=true]')).focus({preventScroll:true});
  }

  function select(button) {
    const prev = root.querySelector('[data-date][aria-pressed=true]');
    prev.tabIndex=-1;
    prev.setAttribute('aria-pressed','false');
    selected=button.dataset.date;
    button.tabIndex=0;
    button.setAttribute('aria-pressed','true');
    root.querySelector('[role=status]').textContent=button.getAttribute('aria-label');
    reveal(button);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {date,mode:next,move} = button.dataset;
    if (date) return select(button);
    if (next && mode!==next) {
      mode=next;
      period=mode==='range' ? {start:addDays(selected,-29),end:selected} : activityPeriod(mode,selected);
      render(`[data-mode="${mode}"]`);
    } else if (move) {
      period=activityPeriod(mode,period.start,Number(move));
      selected=period.end<today?period.end:today;
      render(`[data-move="${move}"]`);
    }
  });
  root.addEventListener('submit', event => {
    event.preventDefault();
    const form=event.target, start=form.elements.from.value, end=form.elements.to.value;
    if (end<start || end>addDays(start,365)) {
      form.querySelector('[role=alert]').textContent=end<start?'Дата начала должна быть не позже даты окончания.':'Выбери период до 366 дней.';
      return;
    }
    period={start,end};
    selected=end;
    render('.activity-range button');
  });
  const status = () => root.querySelector('[role=status]');
  root.addEventListener('pointerover', event => {
    if (event.pointerType==='mouse' && event.target.dataset.date) {
      status().textContent=event.target.getAttribute('aria-label');
    }
  });
  root.addEventListener('pointerout', event => {
    if (event.pointerType==='mouse' && event.target.dataset.date) {
      status().textContent=dayLabel(selected,days.get(selected)?.count||0);
    }
  });
  root.addEventListener('keydown', event => {
    if (!event.target.dataset.date || event.altKey || event.ctrlKey || event.metaKey) return;
    const [x,y]=mode==='month'?[1,7]:[7,1];
    const delta={ArrowLeft:-x,ArrowRight:x,ArrowUp:-y,ArrowDown:y}[event.key];
    if (!delta) return;
    event.preventDefault();
    const next=root.querySelector(`[data-date="${addDays(event.target.dataset.date,delta)}"]`);
    if (next) { select(next); next.focus(); }
  });
  render();
}
