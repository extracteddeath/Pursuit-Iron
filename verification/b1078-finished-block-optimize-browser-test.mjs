// Build 1078: once every work week of the current Auto Coach block is trained,
// Optimize still upgrades the forecasts (previously the whole cycle refused with
// 'The workout calendar cannot be verified') and the Optimize chip then clears.
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url)), out=null;
const {EXERCISES,STORE_VERSION,generateNextCycleForShell}=await import(root+'modules/engine-api.js');
const {ENGINE_VERSION}=await import(root+'modules/next-engine/config.js');
const {config,ids,completedHistory}=await import(root+'verification/m265-generation-fixture.mjs');
const name='Finished block cycle';
const built=generateNextCycleForShell({templateId:'auto_coach',config:{...config,name,goal:'both',days:5,split:'auto',session:'s90'},seed:7010,legacyExercises:EXERCISES,makeId:ids('fin')});
const old=p=>({...p,engineSourceVersion:'0.65.5',nextEngine:{...p.nextEngine,program:{...p.nextEngine.program,engineVersion:'0.65.5'}}});
const blocks=built.blocks.map(old);
const hist=completedHistory(built.blocks[0]);
const seed={v:STORE_VERSION,savedAt:Date.now(),saved:blocks,cycles:[{...built.cycle,name}],history:hist,perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,pinnedId:blocks[0].id,theme:'amethyst',unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:Date.now()};
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const f=path.resolve(root,'.'+new URL(req.url,'http://x').pathname);if(!f.startsWith(root)||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage();const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await page.setBypassServiceWorker(true);
 await page.evaluateOnNewDocument(s=>{if(!sessionStorage.getItem('seeded')){localStorage.setItem('wpb:v1',JSON.stringify(s));sessionStorage.setItem('seeded','1');}},seed);
 await page.goto(`http://127.0.0.1:${server.address().port}/index.html`,{waitUntil:'networkidle0'});
 await page.waitForSelector('[data-tab="plan"]',{visible:true});await page.click('[data-tab="plan"]');
 const opener=`[aria-label="Open cycle ${name}"]`;await page.waitForSelector(opener,{visible:true});await page.focus(opener);await page.keyboard.press('Enter');
 await page.waitForSelector('[data-auto-coach-dashboard] [data-testid="optimize-programming"]',{visible:true});
 await page.click('[data-auto-coach-dashboard] [data-testid="optimize-programming"]');
 const clickText=async t=>{await page.waitForFunction(t=>[...document.querySelectorAll('[role="dialog"] button')].some(b=>b.textContent.trim()===t&&!b.disabled),{timeout:300000},t);await page.evaluate(t=>[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent.trim()===t&&!b.disabled).click(),t);};
 await clickText('Review available upgrades');
 await page.waitForFunction(()=>/Apply reviewed upgrades/.test(document.querySelector('[role="dialog"]').innerText),{timeout:300000});
  const txt=await page.$eval('[role="dialog"]',e=>e.innerText);assert.match(txt,/Finished · kept as trained/);assert.match(txt,/2 ready/);assert.doesNotMatch(txt,/Cycle blocked/);
 await clickText('Apply reviewed upgrades');
 await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'),{timeout:120000});
 const store=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
 const vers=store.saved.map(p=>p.programmingRefresh?.targetVersion??p.engineSourceVersion);console.log('versions after apply',vers.join(','),'engine',ENGINE_VERSION);
 assert.ok(vers.every(v=>v===ENGINE_VERSION));
 assert.equal(await page.$('[data-auto-coach-dashboard] [data-testid="optimize-programming"]'),null,'Optimize chip disappears');
 await page.reload({waitUntil:'networkidle0'});
 // Re-open the dashboard so the absence check reads the real surface, not a blank page.
 if(!await page.$('[data-auto-coach-dashboard]')){await page.waitForSelector('[data-tab="plan"]',{visible:true});await page.click('[data-tab="plan"]');await page.waitForSelector(opener,{visible:true});await page.focus(opener);await page.keyboard.press('Enter');}
 await page.waitForSelector('[data-auto-coach-dashboard]',{visible:true});
 assert.deepEqual(errs,[]);assert.equal(await page.$('[data-auto-coach-dashboard] [data-testid="optimize-programming"]'),null,'Optimize stays cleared after reload');console.log('PASS finished current block no longer blocks the cycle, and Optimize clears');
}finally{await browser.close();server.close();}
