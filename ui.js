import {isPhraseDeck} from './core.js?v=63';

export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shapes={
  microphone:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6"/>',
  stopRecording:'<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>',
  cat:'<path d="M4.6 10V4.2l5 3.2a9 9 0 0 1 4.8 0l5-3.2V10c1.1 1.4 1.6 2.8 1.6 4.5 0 3.9-3.6 6.3-9 6.3s-9-2.4-9-6.3c0-1.7.5-3.1 1.6-4.5Z"/><path d="M7.1 12.9q1.2-1.5 2.4 0m5 0q1.2-1.5 2.4 0M11 15l1 1 1-1m-1 1q-1 2-2.5.8m2.5-.8q1 2 2.5.8M4.6 14.5l1.5.4m12 .1 1.4-.5"/>',
  pairs:'<rect x="3" y="5" width="7" height="14" rx="2"/><rect x="14" y="5" width="7" height="14" rx="2"/><path d="M10 12h4"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  book:'<path d="M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18m-13 4h1m6 0h1"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  chart:'<path d="M4 3v17h17M8 15v-4m5 4V7m5 8V4"/>',
  settings:'<path d="M10.19 4.72L10.66 2.49L13.34 2.49L13.81 4.72L15.86 5.57L17.78 4.33L19.67 6.22L18.43 8.14L19.28 10.19L21.51 10.66L21.51 13.34L19.28 13.81L18.43 15.86L19.67 17.78L17.78 19.67L15.86 18.43L13.81 19.28L13.34 21.51L10.66 21.51L10.19 19.28L8.14 18.43L6.22 19.67L4.33 17.78L5.57 15.86L4.72 13.81L2.49 13.34L2.49 10.66L4.72 10.19L5.57 8.14L4.33 6.22L6.22 4.33L8.14 5.57Z"/><circle cx="12" cy="12" r="3"/>',
  user:'<circle cx="12" cy="8" r="3.25"/><path d="M5 20v-1a7 7 0 0 1 14 0v1"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  repeat:'<path d="M20 7H6l3-3M4 17h14l-3 3M20 7v5M4 17v-5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  download:'<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  sound:'<path d="m11 4-6 5H2v6h3l6 5V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  moon:'<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',
  bell:'<path d="M5 16V9a7 7 0 0 1 14 0v7l2 2H3l2-2Zm4 5h6"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  flag:'<path d="M5 22V3c5-4 9 4 15 0v11c-6 4-10-4-15 0"/>',
  spark:'<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>',
  leaf:'<path d="M20 3C7 1 2 8 5 15c5 9 17 2 15-12ZM4 21 16 9"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
  flame:'<path d="M12 2c1 6 7 7 7 13a7 7 0 0 1-14 0c0-3 1-5 3-7 0 4 2 4 2 4 2-3 3-6 2-10Z"/>'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]||shapes.book}</svg>`;
const day=n=>`Day ${String(n).padStart(3,'0')}`;
const btn=(label,action,cls='',extra='')=>`<button class="btn ${cls}" data-action="${action}" ${extra}>${label}</button>`;
const badge=(text,type='')=>`<span class="badge ${type}">${text}</span>`;
const fmt=(d,long=false)=>d?new Intl.DateTimeFormat('ru',{day:'numeric',month:long?'long':'short',timeZone:'UTC'}).format(new Date(`${d}T12:00:00Z`)):'—';
const formatCount=value=>new Intl.NumberFormat('ru-RU').format(value);
function deckLabel(d){
  const count=formatCount(d.words.length);
  const title=d.deck.title.replace(/\s*·\s*[\d\s]+\s+слов$/u,'');
  return `${title} · ${count} ${isPhraseDeck(d)?'фраз':'слов'}`;
}
function pageHeading(timeZone,title,sub,action=''){return `<div class="page-heading"><div><div class="eyebrow">${esc(new Intl.DateTimeFormat('ru',{weekday:'long',day:'numeric',month:'long',timeZone}).format(new Date()))}</div><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}</div>${action}</div>`;}
function phaseLabel(type){return {recall:'Active Recall',gaps:'Fill in the Gaps',enru:'English → Русский'}[type]||'Знакомство со словами';}

export {icon,day,btn,badge,fmt,formatCount,deckLabel,pageHeading,phaseLabel};
