// Run against a local checkout, never a signed-in profile.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for (const width of [390,320,1440]) {
      const page = await browser.newPage({viewport:{width,height:width===1440?1000:844},
        isMobile:width<768,hasTouch:width<768,reducedMotion:'reduce'});
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>{
        localStorage.setItem('lexicon-speech-voice','test');
        window.calls=[];
        window.cancelled=0;
        Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}});
        Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
          addEventListener(){},getVoices:()=>[{voiceURI:'test',lang:'en-US',name:'test'}],
          cancel(){window.cancelled++},speak(u){window.calls.push(u)}
        }});
      });
      const $ = sel=>page.locator(sel);
      const click = sel=>$(sel).first().click();
      const shot = async name=>{
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        if(process.env.SHOTS) await $('#pairs-quiz').screenshot({path:process.env.SHOTS+'/'+name+width+'.png'});
      };
      await page.goto(process.argv[2]+'#dashboard');
      await click('[data-auth=guest]');
      await $('#app[data-route=dashboard] h1').waitFor();
      const route = async name=>page.evaluate(n=>location.hash=n,name);
      await route('pairs');
      await $('[data-pair-card]').first().waitFor();
      const play = async (errors,audio=false)=>page.evaluate(async ({errors,audio})=>{
        const choice=(side,id)=>document.querySelector('[data-pair-side='+side+'][data-pair-id="'+id+'"] [data-pair-card]');
        for(let i=0;i<6;i++) {
          const en=choice('en',i);
          en.click();
          if(audio) window.calls.at(-1).onend();
          if(i<errors) choice('ru',i+1).click();
          choice('ru',i).click();
        }
        for(let i=0;i<100 && !document.querySelector('[data-pair-summary]');i++)
          await new Promise(resolve=>setTimeout(resolve,10));
        return document.querySelector('[data-pair-summary]').textContent;
      },{errors,audio});
      await click('[data-pair-side=ru][data-pair-id="1"] [data-pair-card]');
      await click('[data-pair-side=en][data-pair-id="0"] [data-pair-card]');
      await click('[data-pair-side=ru][data-pair-id="1"] [data-pair-card]');
      assert.ok((await play(0)).endsWith('★★☆'));
      assert.equal(await page.evaluate(()=>document.querySelector('[data-pair-side=en][data-pair-id="0"] [data-pair-card]').disabled),true);
      await click('[data-set="2"]');
      assert.ok((await play(3)).endsWith('☆☆☆'));
      for(const [wrong,rating] of [[2,'★☆☆'],[1,'★★☆'],[2,'★☆☆']]) {
        await click('[data-set="0"]');
        assert.ok((await play(wrong)).endsWith(rating));
      }
      await click('[data-set="-1"]');
      assert.ok(!(await play(0)).includes('★'));
      await click('[data-set="1"]');
      await play(1);
      await click('[data-mode=audio]');
      assert.match(await $('.pair-gate h2').innerText(),/2 звезды/);
      await shot('locked');
      await click('.pair-gate button');
      await play(1);
      assert.match(await $('.pair-results').innerText(),/Пары на слух открыты/);
      await page.reload();
      await click('[data-mode=audio]');
      const speakers = $('[aria-label^="Прослушать карточку"]');
      assert.equal(await speakers.count(),6);
      assert.equal(await speakers.first().innerText(),'');
      await speakers.first().focus();
      await page.keyboard.press('Enter');
      assert.ok(await speakers.first().evaluate(b=>b.matches(':focus-visible') && getComputedStyle(b).outlineStyle!=='none'));
      await speakers.nth(1).click();
      await page.evaluate(()=>{calls[0].onend();calls[1].onerror({error:'voice-unavailable'})});
      assert.equal(await $('[data-pair-side=ru] button:enabled').count(),0);
      await click('[data-retry]');
      assert.ok(await page.evaluate(()=>calls[2].voice.voiceURI==='test' && calls[2].text===calls[1].text && cancelled>=3));
      await page.evaluate(()=>calls.at(-1).onend());
      const result = await play(1,true);
      assert.equal(result,'Все 6 пар найдены · 5 с первой попытки');
      assert.equal(await $('.pair-review').count(),1);
      await shot('result');
      await click('[data-replay]');
      await click('[data-pair-results] [data-pair-start]');
      await speakers.first().click();
      const before = await page.evaluate(()=>cancelled);
      await route('settings');
      await $('#deck-select').waitFor();
      assert.ok(await page.evaluate(()=>cancelled)>before);
      await $('#deck-select').selectOption('english-b1b2-spoken-phrases-500');
      await page.waitForFunction(()=>document.querySelector('#deck-select option:checked')?.defaultSelected &&
        document.querySelector('#deck-select').value.endsWith('-500'));
      await route('pairs');
      await click('[data-mode=audio]');
      assert.match(await $('.pair-gate h2').innerText(),/6 звёзд/);
      await click('[data-set="0"]');
      await shot('phrases');
      await click('.topbar [data-action=theme]');
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
      await play(0);
      await click('[data-set="1"]');
      await play(0);
      await click('[data-mode=audio]');
      await shot('audioDark');
      await page.evaluate(()=>Object.defineProperty(window,'speechSynthesis',{value:null}));
      await speakers.first().click();
      await click('[data-play-error] [data-mode=text]');
      assert.match(await $('.pair-hint').innerText(),/Пары на слух открыты/);
      const small = await page.evaluate(async () => {
        const {PairsQuiz} = await import('./pairs.js?v=64');
        const root = document.querySelector('#pairs-quiz');
        const quiz = new PairsQuiz({state:{settings:{}}},{},()=> '');
        const words = Array.from({length:12},(_,i)=>({id:String(i),word:'test'+i,translations:['пример'+i]}));
        const results=[];
        for (const n of [5,6,12]) {
          const host = document.createElement('section');
          root.replaceChildren(host);
          quiz.mount(host,{deck:{deck:{id:'short'},words:words.slice(0,n)},scope:'guest'});
          host.querySelector('[data-mode=audio]').click();
          results.push(host.querySelectorAll('[data-pair-card]').length);
        }
        return results;
      });
      assert.deepEqual(small,[0,12,12]);
      assert.deepEqual(errors,[]);
      console.log(width,'passed');
      await page.close();
    }
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
