// Optional smoke test and timing comparison. Requires Playwright and Chromium.
// node tests/browser.cjs http://localhost:8000/ [http://localhost:8001/]
// Serve both revisions with the same compression and cache headers.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function trial(browser, url, width) {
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
    const interactions = await page.evaluate(async () => {
      async function time(action) {
        const content = document.querySelector('#content');
        const start = performance.now();
        await new Promise((resolve,reject) => {
          const timer = setTimeout(() => reject(new Error('Navigation timed out')),10000);
          const observer = new MutationObserver(() => {
            if (content.isConnected) return;
            observer.disconnect();
            clearTimeout(timer);
            resolve();
          });
          observer.observe(document.querySelector('#app'),{childList:true});
          action();
        });
        return performance.now() - start;
      }
      const map = await time(() => location.hash = 'roadmap');
      await time(() => location.hash = 'dashboard');
      const start = await time(() => document.querySelector('[data-action=new]').click());
      const cards = [];
      for (let i=0; i<5; i++) {
        document.querySelector('.study-flip-front [data-study-flip]').click();
        cards.push(await time(() => document.querySelector('[data-action=next-word]').click()));
      }
      return {map,start,card:cards.sort((a,b) => a-b)[2]};
    });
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
        for (const [url,results] of samples) results.push(await trial(browser,url,width));
      }
      for (const [url,results] of samples) {
        const ms = {};
        for (const key of Object.keys(results[0])) {
          ms[key] = Math.round(results.map(result => result[key]).sort((a,b) => a-b)[1]);
        }
        console.log({url,width,medianMs:ms});
      }
    }
  } finally {
    await browser.close();
  }
}
run(process.argv.slice(2)).catch(error => {console.error(error);process.exitCode=1;});
