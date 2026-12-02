import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { savedPrograms, staleCycle } from './m215-cycle-duration-fixture.mjs';
import { EXERCISES, STORE_VERSION, convertProgramToNextCycleForShell, generateNextProgramForShell } from '../modules/engine-api.js';
import { config, ids } from './m265-generation-fixture.mjs';

const root = path.resolve(new URL('../', import.meta.url).pathname);
const importMap = fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/<script type="importmap">[\s\S]*?<\/script>/)?.[0];
assert.ok(importMap);
const template = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css">${importMap}</head><body><div id="root"></div><script type="module">
import React from '/vendor/react.js';import {createRoot} from '/vendor/react-dom-client.js';
import {HomePrograms,CyclesView,CycleDetail,StyleTag} from '/modules/App.js';
import {ProgramSettingsSheet} from '/modules/program-settings-sheet.js';
const params=new URL(location.href).searchParams,screen=params.get('screen')||'cycles';
const stored=JSON.parse(localStorage.getItem('m215-programs')||'null')||${JSON.stringify(savedPrograms)};
const cycle=${JSON.stringify(staleCycle)};
localStorage.setItem('m215-programs',JSON.stringify(stored));
const noop=()=>{};
// This isolated cycle-duration probe renders the real feature module. App.js normally supplies
// labels/input helpers; the probe supplies no training policy or replacement UI primitives.
const settingsPresentation={
 GOALS:{strength:{label:'Strength'},both:{label:'Strength & Size'},hypertrophy:{label:'Hypertrophy'}},
 selectNumericInput:e=>e.currentTarget.select(),sheetDragRef:()=>{}
};
function Probe(){
 const n=Number(params.get('index')||0);
 const [programs,setPrograms]=React.useState(stored),[draft,setDraft]=React.useState({...stored[n].config,folder:'',description:''});
 const program=programs[n];
 const cfg=draft||{...program.config,folder:'',description:''};
 const common={cycles:[cycle],cycle,saved:programs,history:[],onBack:noop,onNew:noop,onOpenBlock:noop,onCompleteBlock:noop,onDelete:noop,onOpenCycle:noop,onReview:noop,onAdvance:noop,onNextWorkout:noop};
 const apply=()=>{const p={...program,weeks:cfg.weeks,config:{...program.config,...cfg}};const next=programs.map((v,i)=>i===n?p:v);localStorage.setItem('m215-programs',JSON.stringify(next));setPrograms(next);setDraft({...p.config,folder:'',description:''});};
 const content=screen==='home'?React.createElement(HomePrograms,{...common,activeId:programs[0].id,onOpen:noop,onOpenCycles:noop,onSetActive:noop,onCompare:noop,onOptions:noop})
 :screen==='detail'?React.createElement(CycleDetail,common)
 :screen==='settings'?React.createElement(ProgramSettingsSheet,{...settingsPresentation,program,draft:cfg,setDraft,dirty:cfg.weeks!==program.config.weeks,onApply:apply,onClose:noop})
 :React.createElement(CyclesView,common);
 return React.createElement('div',{className:'wpb',style:{height:'100%'}},React.createElement(StyleTag),content);
}
createRoot(document.getElementById('root')).render(React.createElement(Probe));
</script></body></html>`;
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/probe.html'){res.setHeader('Content-Type','text/html');res.end(template);return;}
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(8771,'127.0.0.1',resolve));
let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const open=async query=>{await page.goto('http://127.0.0.1:8771/probe.html?'+query,{waitUntil:'networkidle0'});};
 await open('screen=cycles');
 await page.waitForSelector('.wpb-cycle-block-list');
 let text=await page.evaluate(()=>document.body.innerText);
 assert.match(text,/10w/);assert.match(text,/5w/);assert.match(text,/3w/);assert.doesNotMatch(text,/6 weeks|6w/);
 assert.match(text,/of 19/,'cycle calendar includes the ten-week block plus its separate deload');
 await page.screenshot({path:path.join(root,'verification/m215-cycle-list-phone.png'),fullPage:true});
 await open('screen=detail');
 await page.waitForSelector('.wpb-cycle-stats');
 text=await page.evaluate(()=>document.body.innerText);
 assert.match(text,/10w/);assert.match(text,/5w/);assert.match(text,/3w/);assert.doesNotMatch(text,/6w/);
 await open('screen=home');
 await page.waitForSelector('.hp-card');
 assert.match(await page.evaluate(()=>document.body.innerText),/10 weeks/);
 await page.$$eval('button',nodes=>nodes.find(n=>n.textContent==='View blocks').click());
 assert.match(await page.evaluate(()=>document.body.innerText),/5 weeks/);
 assert.match(await page.evaluate(()=>document.body.innerText),/3 weeks/);
 for(const [index,weeks] of [[0,10],[1,5],[2,3]]){
  await open('screen=settings&index='+index);
  await page.waitForSelector('[data-testid="program-settings-sheet"]');
  const choiceTargets=await page.$$eval('[data-testid="program-settings-sheet"] button[aria-pressed]',nodes=>nodes.map(n=>({label:n.textContent.trim(),height:n.getBoundingClientRect().height})));
  assert.ok(choiceTargets.length>=10&&choiceTargets.every(n=>n.height>=48),
   'Every program-setting choice has a 48px target: '+JSON.stringify(choiceTargets));
  if(index>0){
   assert.match(await page.$eval('[data-testid="cycle-phase-duration"]',n=>n.innerText),new RegExp(weeks+' weeks'));
   assert.equal(await page.$('input[aria-label="Block length in weeks"]'),null,'cycle-owned phases display their length without an editable field');
   assert.equal(await page.$('button[aria-label="Increase block length"]'),null);
   assert.match(await page.evaluate(()=>document.body.innerText),/Set by this phase/);
  }else{
   assert.equal(await page.$eval('input[aria-label="Block length in weeks"]',n=>n.value),String(weeks));
  }
 }
 // Exercise the production draft control through actual keystrokes, including incomplete replacements.
 await open('screen=settings&index=0');
 const field='input[aria-label="Block length in weeks"]',save='button[aria-label="Save program settings"]';
 await page.waitForSelector(field);
 const readWeeks=()=>page.$eval(field,n=>n.value);
 const replaceWeeks=async value=>{await page.click(field);await page.keyboard.down('Control');await page.keyboard.press('KeyA');await page.keyboard.up('Control');await page.keyboard.press('Backspace');if(value)await page.type(field,value);};
 assert.equal(await page.$('button[aria-label="3 weeks"]'),null,'a single field replaces the growing preset row');
 await page.click('button[aria-label="Increase block length"]');assert.equal(await readWeeks(),'11');
 await page.click('button[aria-label="Decrease block length"]');assert.equal(await readWeeks(),'10');
 await page.focus(field);await page.keyboard.press('ArrowDown');assert.equal(await readWeeks(),'9');
 await page.keyboard.press('ArrowUp');assert.equal(await readWeeks(),'10');
 assert.equal(await page.$eval(save,n=>n.disabled),true,'returning to the saved length leaves no change');
 for(const value of ['', '0', '-1', '3.5', 'abc', '53', '1000000', '9007199254740992']){
  await replaceWeeks(value);assert.equal(await readWeeks(),value,'invalid or incomplete text stays editable');
  assert.equal(await page.$eval(save,n=>n.disabled),true,'incomplete and invalid lengths cannot be saved');
  assert.equal(await page.$eval(field,n=>n.getAttribute('aria-invalid')),'true');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('m215-programs'))[0].config.weeks),10,'typing never changes the saved program');
 }
 for(const weeks of [52,1,2,7,9,12,3]){
  await replaceWeeks(String(weeks));assert.equal(await readWeeks(),String(weeks));
  if(weeks===52){
   assert.equal(await page.$eval('button[aria-label="Increase block length"]',n=>n.disabled),true);
   await page.focus(field);await page.keyboard.press('ArrowUp');assert.equal(await readWeeks(),'52','keyboard stepping respects the same authoring boundary');
  }
  if(weeks===1){
   assert.equal(await page.$eval('button[aria-label="Decrease block length"]',n=>n.disabled),true);
   await page.keyboard.press('ArrowDown');assert.equal(await readWeeks(),'1','decrement cannot produce a zero-week program');
  }
  await page.click(save);
  await page.waitForFunction(w=>{const p=JSON.parse(localStorage.getItem('m215-programs'))[0];return p.config.weeks===w&&p.weeks===w;},{},weeks);
  await page.reload({waitUntil:'networkidle0'});assert.equal(await readWeeks(),String(weeks),'custom duration survives reload');
 }
 for(const width of [320,360,390]){
  await page.setViewport({width,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  assert.equal(await page.$eval('[data-testid="program-duration-control"]',n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;}),true,'duration field fits at '+width+'px');
  assert.equal(await page.$$eval('[data-testid="program-duration-control"] button',nodes=>nodes.length===2&&nodes.every(n=>{const r=n.getBoundingClientRect();return r.width>=44&&r.height>=44;})),true,'step buttons retain usable touch targets');
 }
 await page.screenshot({path:path.join(root,'verification/m216-compact-duration-phone.png'),fullPage:true});
 await open('screen=cycles');
 assert.doesNotMatch(await page.evaluate(()=>document.body.innerText),/10w|6w|6 weeks/);
 assert.deepEqual(errors,[]);
 console.log('PASS M215/M216 phone browser: ten-week cycle duration is consistent; cycle-owned 5/3-week phases display their length; compact stepping, typing, invalid/blank drafts and uncommon custom lengths save/reload correctly at 320–390px.');
 const program=generateNextProgramForShell({config:{...config,name:'Fixed deload test',weeks:4,deload:true},
  legacyExercises:EXERCISES,seed:265265,makeId:ids('m215-deload')}).program;
 const built=convertProgramToNextCycleForShell({program,templateId:'custom',blocks:[{phase:'strength_accumulation',weeks:3}],
  legacyExercises:EXERCISES,seed:265265,makeId:ids('m215-deload-cycle'),adaptBetweenBlocks:true});
 const seed={v:STORE_VERSION,savedAt:Date.now(),saved:built.allBlocks,cycles:[built.cycle],history:[],perf:{},drafts:{},tombs:{},
  seenIntro:999,seenWhatsNew:999,lastBackup:Date.now(),installDismissedAt:Date.now(),
  pinnedId:program.id,unit:'lb',unitChosen:true,experience:'intermediate',theme:'amethyst'};
 const app=await browser.newPage();
 app.on('pageerror',error=>errors.push(error.message));
 await app.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
 await app.setBypassServiceWorker(true);
 await app.evaluateOnNewDocument(seed=>{
  if(!sessionStorage.getItem('m215-deload-seeded')){
   localStorage.setItem('wpb:v1',JSON.stringify(seed));
   sessionStorage.setItem('m215-deload-seeded','1');
  }
 },seed);
 const state=()=>app.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
 const dialog='[role="dialog"][aria-label="Remove scheduled deload"]';
 const click=async(label,scope)=>{
  const target=await app.waitForFunction((label,scope)=>[...document.querySelectorAll(scope+' button')]
   .find(button=>!button.disabled&&button.getClientRects().length&&button.textContent.trim()===label),{},label,scope);
  await target.asElement().click();
  await target.dispose();
 };
 const removal=()=>click('Review deload removal','.wpb-cycle-detail');
 // B1091: the active cycle's card is the first thing on Plan.
 const openCycle=async()=>{await app.locator('[data-tab="plan"]').click();await app.locator('.wpb-plan-block-head').click();};
 await app.goto('http://127.0.0.1:8771/index.html',{waitUntil:'networkidle0'});
 await openCycle();
 await removal();
 assert.match(await app.$eval(dialog,el=>el.innerText),/week 5.*5 to 4 weeks/s);
 assert.match(await app.$eval(dialog,el=>el.innerText),/one week earlier/);
 const prior=await state();
 await click('Keep deload',dialog);
 assert.deepEqual((await state()).saved,prior.saved);
 await removal();
 await app.evaluate(programId=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key==='wpb:v1'&&JSON.parse(value).saved?.some(p=>p.id===programId&&p.config.deload===false)){
    Storage.prototype.setItem=write;
    throw new DOMException('Test rejected write','QuotaExceededError');
   }
   return write.call(this,key,value);
  };
 },program.id);
 await click('Remove deload',dialog);
 await app.waitForSelector(dialog+' [role="alert"]',{visible:true});
 assert.deepEqual((await state()).saved,prior.saved);
 assert.deepEqual((await state()).cycles,prior.cycles);
 await click('Remove deload',dialog);
 await app.waitForSelector(dialog,{hidden:true});
 const removed=await state();
 const current=removed.saved.find(p=>p.id===program.id);
 assert.equal(current.config.deload,false);
 assert.equal(removed.cycles[0].blockMeta[0].deload,false);
 assert.match(await app.$eval('.wpb-cycle-schedule',el=>el.innerText),/7 weeks of training/);
 assert.deepEqual(removed.history,prior.history);
 assert.deepEqual(removed.saved.filter(p=>p.id!==program.id),prior.saved.filter(p=>p.id!==program.id));
 assert.deepEqual(current.nextWeekPrescriptions,Object.fromEntries(Object.entries(program.nextWeekPrescriptions)
  .map(([key,weeks])=>[key,Object.fromEntries(Object.entries(weeks).filter(([week])=>week!=='5'))])));
 await app.reload({waitUntil:'networkidle0'});
 assert.deepEqual((await state()).saved,removed.saved);
 await openCycle();
 await app.locator('.wpb-cycle-block-row[data-state="active"]').click();
 await app.waitForSelector('.wpb-plan-view',{visible:true});
 await app.locator('.wpb-plan-open-program').click();
 await app.locator('button[title="Program details"]').click();
 await app.locator('[data-restore-program-layout="0"]').click();
 await app.locator('[data-apply-program-review]').click();
 await app.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).saved.find(p=>p.id===id)?.config.deload===true,{},program.id);
 const restored=await state();
 assert.deepEqual(restored.cycles[0],prior.cycles[0]);
 assert.deepEqual(restored.history,prior.history);
 assert.deepEqual(restored.saved.find(p=>p.id===program.id).nextWeekPrescriptions,program.nextWeekPrescriptions);
 await app.waitForSelector('[data-program-review]',{hidden:true});
 await app.locator('button[title="Program details"]').click();
 await click('Review deload removal','body');
 await click('Keep deload',dialog);
 assert.deepEqual((await state()).saved,restored.saved);
 assert.deepEqual(errors,[]);
 console.log('PASS phone browser scheduled deload cancellation, save failure/retry, reload, and protected cycle undo');
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
