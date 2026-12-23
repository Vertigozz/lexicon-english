// Run from the repository root with Playwright and Chromium. No production data.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const types = {'.md':'text/plain','.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json',
  '.woff2':'font/woff2','.webp':'image/webp','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const requests = [];
let upgrade = false;
const server = http.createServer(async (req,res) => {
  const name = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
  const type = types[path.extname(name)];
  if (!type || name.includes('..') || name.startsWith('/')) return res.writeHead(404).end();
  try {
    let body = await fs.readFile(name);
    if (upgrade && name === 'sw.js') {
      body = body.toString().replace("const CACHE='lexicon-shell-", "const CACHE='lexicon-shell-upgrade-");
    }
    requests.push(name);
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end(body);
  } catch { res.writeHead(404).end(); }
});

async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror',err => errors.push(err.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    await page.locator('[data-auth=guest]').click();
    await page.locator('#app[data-route=dashboard] h1').waitFor();
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    const report = await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys()).find(key => key.startsWith('lexicon-shell-')));
      const bytes = await Promise.all((await cache.keys()).map(async key =>
        (await (await cache.match(key)).arrayBuffer()).byteLength));
      const resources = performance.getEntriesByType('resource').filter(entry =>
        new URL(entry.name).origin === location.origin);
      return {
        offlineBytes:bytes.reduce((a,b)=>a+b,0),
        cssBytes:resources.filter(e=>e.initiatorType==='link' && e.name.includes('.css?'))
          .reduce((n,e)=>n+e.decodedBodySize,0),
        initial:resources.map(e => new URL(e.name).pathname.slice(1))
      };
    });
    console.log('Offline and initial CSS bytes:',report.offlineBytes,report.cssBytes);
    assert.ok(report.offlineBytes > 0 && report.offlineBytes <= 3500000);
    assert.ok(report.cssBytes > 0 && report.cssBytes <= 118000);
    for (const name of ['settings.js','pairs.js','statistics.js','activity.js','activity.css','pairs.css','speaking.css','speaking.js','vendor/livekit.js']) {
      assert.ok(!report.initial.includes(name),'Premature load: '+name);
    }
    const ids = ['english-b1b2-spoken-phrases-500','english-b1b2-phrases-200'];
    const count = id => requests.filter(name=>name==='data/'+id+'.json').length;
    const picker = page.locator('#deck-select');
    const route = async name => {
      await page.evaluate(name => location.hash=name,name);
      await page.locator('#app[data-route='+name+'] #content h1').waitFor();
    };
    const select = async id => {
      const old = await picker.elementHandle();
      await picker.selectOption(id);
      await page.waitForFunction(el=>!el.isConnected,old);
    };
    await page.locator('[data-action=deck-settings]').evaluate(el=>el.click());
    await page.locator('#deck-settings.deck-settings-highlight').waitFor();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'deck-settings');
    assert.deepEqual(ids.map(count),[0,0]);
    await select(ids[0]);
    assert.equal(await picker.inputValue(),ids[0]);
    assert.deepEqual(ids.map(count),[1,0]);
    await page.context().setOffline(true);
    await page.reload();
    await picker.waitFor();
    assert.equal(await picker.inputValue(),ids[0]);
    await select(ids[1]);
    assert.equal(await picker.inputValue(),ids[0]);
    assert.ok(await picker.isEnabled());
    await route('statistics');
    await page.locator('#activity [data-date]').first().waitFor();
    await route('pairs');
    await page.locator('#pairs-quiz > *').first().waitFor();
    await route('settings');
    await select('english-b1b2-1000');
    await select(ids[0]);
    assert.equal(await picker.inputValue(),ids[0]);
    await page.context().setOffline(false);
    await select(ids[1]);
    assert.equal(await picker.inputValue(),ids[1]);
    assert.deepEqual(ids.map(count),[1,1]);
    // Simulate a new release reusing exact versioned URLs from the old cache.
    upgrade = true;
    const start = requests.length;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      window.previousWorker = navigator.serviceWorker.controller;
      await registration.update();
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== window.previousWorker
      && navigator.serviceWorker.controller?.state === 'activated');
    const keys = await page.evaluate(() => caches.keys());
    assert.equal(keys.length,1);
    assert.match(keys[0],/^lexicon-shell-upgrade-/);
    assert.ok(!requests.slice(start).includes('pairs.js'));
    await page.context().setOffline(true);
    await page.reload();
    await picker.waitFor();
    assert.equal(await picker.inputValue(),ids[1]);
    await route('pairs');
    await page.locator('#pairs-quiz > *').first().waitFor();
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
