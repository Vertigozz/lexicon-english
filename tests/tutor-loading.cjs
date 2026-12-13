// Cold signed-in deep link. Local assets, real LiveKit import, no call or credentials.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const auth = `
export function createClient() {
  const db = {
    select(){return this},eq(){return this},maybeSingle(){return this},
    order(){return {data:[]}},abortSignal(){return {data:null}}
  };
  return {
    auth:{getSession:async()=>({data:{session:{user:{id:'fixture'}}}}),
      onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
    from:()=>db, rpc:()=>({abortSignal(){window.saved=true;return {data:[{revision:1}]}}})
  };
}`;

async function trial(browser,width,root,baseline) {
  const page = await browser.newPage({viewport:{width,height:900},isMobile:width<768,
    hasTouch:width<768,serviceWorkers:'block'});
  const errors = [], files = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6500);
  let courseSent = false;
  await page.route('**/*',async route=>{
    const url = new URL(route.request().url());
    const file = url.pathname.slice(1)||'index.html';
    if (url.origin!=='https://localhost' || !/^[a-zA-Z0-9._/-]+$/.test(file) || file.includes('..')) return route.abort();
    files.push(file);
    if (file==='vendor/supabase.js') return route.fulfill({contentType:'text/javascript',body:auth});
    if (file==='data/english-b1b2-1000.json') {
      await new Promise(resolve=>setTimeout(resolve,1200));
      courseSent=true;
    }
    return route.fulfill({path:path.resolve(root,file)});
  });
  await page.addInitScript(()=>{
    new MutationObserver(()=>{
      const button = document.querySelector('.speaking-start');
      if (!button) return;
      window.formAt ??= performance.now();
      if (!button.disabled) window.readyAt ??= performance.now();
    }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']});
  });
  try {
    await page.goto('https://localhost/#speaking');
    await page.waitForFunction(()=>window.readyAt);
    const times = await page.evaluate(()=>[Math.round(formAt),Math.round(readyAt)]);
    if (!baseline) {
      assert.ok(!courseSent,'Voice practice blocked on the learning catalog');
      assert.ok(times[1]<1800 && files.includes('vendor/livekit.js'));
      assert.ok(!files.includes('settings.js') && !files.includes('overview.js'));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    }
    await page.selectOption('#speaking-mediaMode','voice');
    await page.waitForFunction(()=>window.saved);
    assert.equal(await page.inputValue('#speaking-mediaMode'),'voice');
    await page.evaluate(()=>location.hash='dashboard');
    await page.locator('#app[data-route=dashboard] h1').waitFor();
    assert.deepEqual(errors,[]);
    return times;
  } finally { await page.close(); }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for(const width of [390,1440,320]){
      for(const root of process.argv[2]?[process.argv[2],'.']:['.']){
        const samples=[];
        for(let i=0;i<3;i++) samples.push(await trial(browser,width,root,root!=='.'));
        console.log(width,root==='.'?'current':'base','form/ready median ms',
          [0,1].map(k=>samples.map(s=>s[k]).sort((a,b)=>a-b)[1]));
      }
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1});
