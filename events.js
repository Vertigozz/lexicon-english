// A single delegated listener per event, independent of how often the screen renders.
export function actionRegistry(...groups) {
  const handlers = new Map();
  for (const group of groups) {
    for (const [name,handler] of Object.entries(group)) {
      if (handlers.has(name)) throw new Error('Duplicate action: '+name);
      if (typeof handler !== 'function') throw new TypeError('Expected a handler for '+name);
      handlers.set(name,handler);
    }
  }
  return async (name,element) => handlers.get(name)?.(element,name);
}

export function bindEvents({nav,store,study,dictionary,materials,speech,toast,actions}) {
  const $ = selector => document.querySelector(selector);

  const {closeModal} = nav;
  const {turnStudyCard,flipStudyCard,nextQuestion,checkCurrent,captureContextSelection} = study;
  document.addEventListener('selectionchange',captureContextSelection);
  document.addEventListener('pointerdown',event=>{
    if(event.target.closest('#translate-context'))captureContextSelection();
  });
  const studyInteractive='button,a,input,select,textarea,label,summary,[contenteditable]';
  let swipedStudyCard;
  document.addEventListener('click',e=>{
    const card=e.target.closest('[data-flip-key]');
    if(card&&!study.moving&&!(swipedStudyCard===card&&e.detail>0)&&
        (e.target.closest('[data-study-flip]')||(!e.target.closest(studyInteractive)&&window.getSelection()?.isCollapsed))){
      flipStudyCard(card);
      return;
    }
    const el=e.target.closest('[data-action]');
    if(el&&!el.disabled){e.preventDefault();actions(el.dataset.action,el).catch(err=>{console.error(err);toast('Не удалось выполнить действие. '+err.message);});}
    if(e.target.classList.contains('modal-backdrop'))closeModal();
  });

  document.addEventListener('submit',async event => {
    const form = event.target;
    if (form.id === 'dictionary-search-form' || form.id === 'dictionary-overlay-form') {
      event.preventDefault();
      return dictionary.search(form.id,form.elements.query.value);
    }
    if (form.id === 'new-password-form') {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      try { await store.updatePassword($('#new-password').value); }
      finally { button.disabled = false; }
    }
    if (form.id === 'answer-form') {
      event.preventDefault();
      if (store.state.session?.feedback) nextQuestion();
      else checkCurrent();
    }
  });

  document.addEventListener('input',event => {
    const {id,value} = event.target;
    if (id === 'answer') return store.editAnswer(value);
    dictionary.updateQuery(id,value);
  });

  document.addEventListener('change',async event => {
    const el = event.target;
    try {
      switch (el.id) {
        case 'speech-voice': return speech.setVoicePreference(el.value);
        case 'import-file': return await materials.previewImport(el.files[0]);
        case 'restore-file': return await materials.previewRestore(el.files[0]);
        case 'module-filter': return dictionary.filter('module',el.value);
        case 'status-filter': return dictionary.filter('status',el.value);
        case 'deck-select': return await materials.selectDeck(el.value);
      }
    } catch (error) { toast(error.message); }
  });

  document.addEventListener('keydown',e => {
    const modal = $('[role="dialog"]');
    if (modal) {
      if (e.key === 'Escape') closeModal();
      if (e.key === 'Tab') {
        const els = [...modal.querySelectorAll('button:not(:disabled),a[href],input,select,summary,[tabindex="0"]')]
          .filter(x => x.getClientRects().length);
        const first = els[0], last = els.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
      return;
    }
    if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&e.target.closest('[data-study-card]')&&
      !e.target.closest('input,textarea,select,[contenteditable]')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
      e.preventDefault();
      turnStudyCard(e.key==='ArrowRight'?1:-1);
      return;
    }
    if(e.key==='Enter'&&nav.route==='study'&&$('#app').dataset.route==='study'&&store.state.session?.feedback&&!e.target.closest('button,[role="search"]')){e.preventDefault();nextQuestion();}});
  $('.skip-link').addEventListener('click',e=>{
    const main=$('#content');
    if(!main)return;
    e.preventDefault();
    main.focus();
    main.scrollIntoView({block:'start'});
  });
  let studySwipe;
  document.addEventListener('pointerdown',event=>{
    swipedStudyCard=null;
    const card=event.target.closest('[data-study-card]');
    if(event.isPrimary&&event.pointerType==='touch'&&card&&
        (!event.target.closest(studyInteractive)||event.target.closest('.study-flip-front'))){
      studySwipe={id:event.pointerId,card,x:event.clientX,y:event.clientY};
    }
  });
  document.addEventListener('pointercancel',event=>{if(studySwipe?.id===event.pointerId)studySwipe=null;});
  document.addEventListener('pointerup',event=>{
    if(studySwipe?.id!==event.pointerId)return;
    const {card,x,y}=studySwipe,dx=event.clientX-x,dy=event.clientY-y;
    studySwipe=null;
    if(card.isConnected&&Math.abs(dx)>=45&&Math.abs(dx)>Math.abs(dy)*1.4){
      swipedStudyCard=card;
      turnStudyCard(dx<0?1:-1);
    }
  });
}
