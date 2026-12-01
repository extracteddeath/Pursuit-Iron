import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
/* B1080 feature map: five destinations by moment of use — Today, Plan, Progress, Exercises, You.
   Settings is not a tab; it is a screen inside You, entered from You's rows, and Back returns to
   You. The exercise library is a root destination with no Back. */
const root=path.resolve(new URL('../',import.meta.url).pathname);
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 for(const [width,height] of [[360,780],[393,852],[1280,850]]){
  const context=await browser.createBrowserContext();
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width,height,isMobile:width<600,hasTouch:width<600});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.setBypassServiceWorker(true);
  const state={v:13,savedAt:1,saved:[],cycles:[],history:[],perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,theme:'rose',unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};
  await page.evaluateOnNewDocument(s=>localStorage.setItem('wpb:v1',JSON.stringify(s)),state);
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle0'});
  await page.waitForSelector('[data-tab="home"]');
  const tabs=await page.$$eval('[data-tab]',els=>els.map(e=>[e.dataset.tab,e.textContent.trim()]));
  assert.deepEqual(tabs,[['home','Today'],['plan','Plan'],['progress','Progress'],['library','Exercises'],['profile','You']],'Five destinations in feature-map order');
  const current=()=>page.$eval('[data-tab][aria-current="page"]',e=>e.dataset.tab);
  await page.click('[data-tab="library"]');
  await page.waitForSelector('.wpb-library');
  assert.equal(await current(),'library');
  assert.equal(await page.$('.wpb-library-back'),null,'Exercises is a root destination with no Back');
  assert.ok(await page.$('.wpb-library-calc'),'Exercises owns the calculators');
  await page.click('[data-tab="profile"]');
  await page.waitForSelector('.wpb-you-settings');
  assert.equal(await page.$eval('.wpb-profile h1',e=>e.textContent),'You');
  const rows=await page.$$eval('.wpb-you-settings-row .wpb-ui-list-headline',els=>els.map(e=>e.textContent));
  for(const name of ['Gyms & equipment','Training preferences','During a workout','Injuries','Training reminders','Appearance','Data & backup','About Pursuit Iron','All settings'])
   assert.ok(rows.includes(name),'You lists '+name);
  // A row opens Settings at its own section, You stays the selected tab, and Back returns to You.
  await page.$eval('.wpb-you-settings-row:nth-child(2)',e=>e.scrollIntoView());
  await page.click('.wpb-you-settings-row:nth-child(2)');
  await page.waitForSelector('.wpb-settings');
  assert.equal(await current(),'profile','You stays selected inside Settings');
  assert.ok(await page.$('.wpb-settings .wpb-root-back'),'Settings has Back');
  await page.click('.wpb-settings .wpb-root-back');
  await page.waitForSelector('.wpb-you-settings');
  assert.equal(await page.$('.wpb-settings'),null,'Back from Settings lands on You');
  assert.deepEqual(errors,[],'No page errors');
  await context.close();
 }
 console.log('PASS B1080 feature-map navigation: five destinations, Settings inside You, Exercises as a root tab.');
}finally{await browser?.close();server.close();}
