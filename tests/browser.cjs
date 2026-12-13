// Optional smoke test and timing comparison. Requires Playwright and Chromium.
// node tests/browser.cjs http://localhost:8000/ [http://localhost:8001/]
// Serve both revisions with the same compression and cache headers.
// Pass the old URL first. DOM retention is required on the last (or only) URL.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function trial(browser, url, width, checkUI) {
  const page = await browser.newPage({
    viewport:{width,height:932}, isMobile:width < 768, hasTouch:width < 768, reducedMotion:'reduce'
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline:false, latency:80, downloadThroughput:1250000, uploadThroughput:500000
    });
    await page.addInitScript(() => {
      const timing = window.timings = {};
      const observer = new MutationObserver(() => {
        if (!timing.login && document.querySelector('[data-auth=guest]')) timing.login = performance.now();
        if (document.querySelector('#app[data-route=dashboard] h1')) {
          timing.dashboard = performance.now();
          observer.disconnect();
        }
      });
      observer.observe(document,{subtree:true,childList:true});
    });
    const dashboard = page.locator('#app[data-route=dashboard] h1');
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('[data-auth=guest]').click();
    await dashboard.waitFor();
    const cold = await page.evaluate(() => window.timings);
    // The registration can exist while the first offline cache is still empty.
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated',
      null, {timeout:60000});
    await page.reload({waitUntil:'domcontentloaded'});
    await dashboard.waitFor();
    const warm = await page.evaluate(() => window.timings.dashboard);
    await page.waitForLoadState('networkidle');
    const interactions = await page.evaluate(async checkUI => {
      async function time(action) {
        const outgoing = document.querySelector('[data-study-card]') || document.querySelector('#content').firstElementChild;
        const start = performance.now();
        await new Promise((resolve,reject) => {
          const timer = setTimeout(() => reject(new Error('Navigation timed out')),10000);
          const observer = new MutationObserver(() => {
            if (outgoing.isConnected) return;
            observer.disconnect();
            clearTimeout(timer);
            resolve();
          });
          observer.observe(document.querySelector('#app'),{childList:true,subtree:true});
          action();
        });
        return performance.now() - start;
      }
      const shell = ['.sidebar','.topbar','#content','footer'].map(selector=>document.querySelector(selector));
      await time(() => location.hash = 'vocabulary');
      const search = document.querySelector('#word-search');
      const apply = term => {
        search.value = term;
        search.dispatchEvent(new Event('input',{bubbles:true}));
      };
      // Exercise narrowing, widening and a query with no matching words.
      const timings = [];
      const row = document.querySelector('.word-row');
      const term = row.querySelector('strong').textContent.toLowerCase();
      for (let i=0; i<3; i++) {
        const start = performance.now();
        for (const value of [term[0],term.slice(0,2),term,term[0],'']) apply(value);
        timings.push((performance.now()-start)/5);
      }
      const searchMs = timings.sort((a,b)=>a-b)[1];
      const retained = row.isConnected;
      apply('zzzzzzzzzzzz');
      if (!document.querySelector('#word-list .empty-state')) throw new Error('Empty search');
      document.querySelector('[data-action=reset-filters]').click();
      if (document.querySelectorAll('.word-row').length !== 150) throw new Error('Filters');
      const map = await time(() => location.hash = 'roadmap');
      await time(() => location.hash = 'dashboard');
      const start = await time(() => document.querySelector('[data-action=new]').click());
      const top = document.querySelector('.study-top');
      const cards = [];
      for (let i=0; i<9; i++) {
        document.querySelector('.study-flip-front [data-study-flip]').click();
        cards.push(await time(() => document.querySelector('[data-action=next-word]').click()));
      }
      if (checkUI &&
          (!retained || !top.isConnected || shell.some(node=>!node.isConnected))) {
        throw new Error('Unexpected shell, study header or row replacement');
      }
      return {map,start,searchMs,card:cards.sort((a,b) => a-b)[4]};
    },checkUI);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors,[]);
    return {...cold,warm,...interactions};
  } finally {
    await page.close();
  }
}

async function run(urls) {
  assert.ok(urls.length,'Provide a served site URL');
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    for (const width of [1440,430]) {
      const samples = new Map(urls.map(url => [url,[]]));
      for (let i=0; i<3; i++) {
        for (const [url,results] of samples) results.push(await trial(browser,url,width,url===urls.at(-1)));
      }
      for (const [url,results] of samples) {
        const ms = {};
        for (const key of Object.keys(results[0])) {
          ms[key] = Number(results.map(result => result[key]).sort((a,b) => a-b)[1].toFixed(2));
        }
        console.log({url,width,medianMs:ms});
        // Only enforce on the controlled local CI server, never on a remote site.
        if (process.env.LEXICON_BUDGETS === '1' && url === urls.at(-1)) {
          for (const [key,limit] of Object.entries({dashboard:5500,warm:600,card:16,searchMs:8})) {
            assert.ok(ms[key]>0 && ms[key]<=limit,`${key}: ${ms[key]} ms exceeds budget ${limit} ms`);
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
}
run(process.argv.slice(2)).catch(error => {console.error(error);process.exitCode=1;});
