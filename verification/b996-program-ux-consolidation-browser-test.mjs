// Real Chromium regression for the B996 consolidated Program modal and disclosure owners.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import puppeteer from 'puppeteer-core';
const root=path.resolve(new URL('../',import.meta.url).pathname);
const importMap=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const fixture=[
"import React from '/vendor/react.js';",
"import {createRoot} from '/vendor/react-dom-client.js';",
"import {Info} from 'lucide-react';",
"import {ProgramSaveReview,ProgramRevisionReview} from '/modules/program-review-surfaces.js';",
"import {ProgramExerciseOptions} from '/modules/program-exercise-options.js';",
"import {HistoryEditSheet} from '/modules/history-editor.js';",
"import {ProgramReferenceSheet,ProgressionChoiceSheet,ProgressionCard} from '/modules/program-reference-surfaces.js';",
"import {InfoCard} from '/modules/ui-disclosure.js';",
"const sampleProgram={id:'spec-test',custom:true,weeks:3,config:{unit:'lb',weeks:3,progression:'manual',goal:'both',experience:'intermediate',deload:true},days:[{id:'lower',label:'Lower',primaryIndex:0,exercises:['seated-calf']}],overrides:{'lower:0':{sets:3,reps:'12-20',rir:'2',progressionStyle:'double'}}};",
"function Demo(){const [sheet,setSheet]=React.useState('');const [expanded,setExpanded]=React.useState(false);",
"return React.createElement('main',{className:'wpb'},",
"React.createElement('button',{id:'open-review',onClick:()=>setSheet('review')},'Review changes'),",
"React.createElement('button',{id:'open-refresh',onClick:()=>setSheet('refresh')},'Refresh programming'),",
"React.createElement('button',{id:'open-refresh-readonly',onClick:()=>setSheet('refresh-readonly')},'Preview roster change'),",
"React.createElement('button',{id:'open-exercise',onClick:()=>setSheet('exercise')},'Exercise options'),",
"React.createElement('button',{id:'open-history',onClick:()=>setSheet('history')},'Edit history'),",
"React.createElement('button',{id:'open-reference',onClick:()=>setSheet('reference')},'Program reference'),",
"React.createElement('button',{id:'open-progression',onClick:()=>setSheet('progression')},'Progression method'),",
"React.createElement(InfoCard,{icon:Info,title:'Details',subtitle:'Show and hide',open:expanded,onToggle:()=>setExpanded(x=>!x)},",
"React.createElement('button',{id:'inside-reveal'},'Inside')),",
"React.createElement(ProgressionCard,{program:sampleProgram,open:true,onToggle:()=>{}}),",
"sheet==='review'&&React.createElement(ProgramSaveReview,{program:{name:'Test',cycleId:null},changes:[],scope:'program',onScope:()=>{},",
"conflicts:[],onConfirm:()=>{},onClose:()=>setSheet('')}),",
"['refresh','refresh-readonly'].includes(sheet)&&React.createElement(ProgramRevisionReview,{review:{title:'Refresh remaining programming',message:'Manual prescriptions protected',readOnly:sheet==='refresh-readonly',readOnlyReason:'Roster change needs historical routing',remainingRefresh:{firstWeek:3,weeks:[{before:{week:3,sets:3,sessions:[]},after:{week:3,sets:4,sessions:[]},changes:[{kind:'changed',before:{name:'Bench Press',sets:3,reps:[8,10],rir:[2,2],restSeconds:120},after:{name:'Bench Press',sets:4,reps:[6,8],rir:[2,2],restSeconds:150}}]}]}},onClose:()=>setSheet(''),onApply:()=>{window.refreshApplied=true;setSheet('')}}),",
"sheet==='exercise'&&React.createElement(ProgramExerciseOptions,{exercise:{name:'Bench Press',part:'chest',type:'compound'},primary:true,",
"canRemove:true,canLink:false,linked:false,note:'',setup:null,onNote:()=>{},onSuperset:()=>{},onWhy:()=>{},onInfo:()=>{},",
"onBan:()=>{},onRemove:()=>{},onClose:()=>setSheet('')}),",
"sheet==='history'&&React.createElement(HistoryEditSheet,{entry:{id:'h1',date:Date.now(),",
"programId:'p1',dayId:'d1',dayLabel:'Upper',durationMin:45,unit:'lb',",
"perf:{'back-squat':{weight:200,reps:5,sets:[{w:200,r:5,rir:2}]}},volume:1000,setsDone:1},",
"unit:'lb',onClose:()=>setSheet(''),onSave:()=>setSheet(''),",
"selectNumericInput:e=>e.currentTarget.select()}),",
"sheet==='reference'&&React.createElement(ProgramReferenceSheet,{onClose:()=>setSheet('')},",
"React.createElement('p',null,'Reference content')),",
"sheet==='progression'&&React.createElement(ProgressionChoiceSheet,{exerciseName:'Bench Press',",
"selected:'double',automaticLabel:'Double progression',linearIncrement:5,unit:'lb',",
"onChoose:()=>setSheet(''),onClose:()=>setSheet('')}));}",
"createRoot(document.getElementById('root')).render(React.createElement(Demo));"
].join('\n');
const html='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css">'
  +importMap+'</head><body><div id="root"></div><script type="module">'+fixture+'</script></body></html>';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html'};
const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://localhost').pathname;
  if(name==='/b996.html'){res.setHeader('Content-Type','text/html');res.end(html);return;}
  const file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
    res.writeHead(404);res.end();return;
  }
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  res.end(fs.readFileSync(file));
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let browser;
try {
  browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
    headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:393,height:740,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.goto('http://127.0.0.1:'+server.address().port+'/b996.html',{waitUntil:'networkidle0'});
  await page.click('#open-review');
  await page.waitForSelector('.wpb-save-review-panel');
  assert.equal(await page.$eval('.wpb-save-review-panel',el=>el===document.activeElement),true,
    'shared dialog owner receives initial focus');
  await page.keyboard.down('Shift');await page.keyboard.press('Tab');await page.keyboard.up('Shift');
  assert.equal(await page.$eval('.wpb-save-review-cancel',el=>el===document.activeElement),true,
    'Shift+Tab wraps past disabled save and closed disclosures');
  await page.keyboard.press('Tab');
  assert.equal(await page.$eval('.wpb-save-review-close',el=>el===document.activeElement),true,
    'forward Tab wraps to first active control');
  await page.evaluate(()=>{window.escapeBubbled=0;document.addEventListener('keydown',e=>{if(e.key==='Escape')window.escapeBubbled++})});
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.wpb-save-review-panel'));
  assert.equal(await page.evaluate(()=>window.escapeBubbled),0,'background shortcuts cannot consume modal Escape');
  assert.equal(await page.$eval('#open-review',el=>el===document.activeElement),true,
    'review close restores trigger focus');
  await page.click('#open-refresh-readonly');await page.waitForSelector('[data-program-review]');
  assert.match(await page.$eval('[data-program-review]',el=>el.innerText),/Week 3/);
  assert.match(await page.$eval('[data-program-review]',el=>el.innerText),/Roster change needs historical routing/);
  assert.equal(await page.$('[data-apply-program-review]'),null);
  await page.keyboard.press('Escape');await page.waitForSelector('[data-program-review]',{hidden:true});
  await page.click('#open-refresh');await page.waitForSelector('[data-program-review]');
  assert.match(await page.$eval('[data-program-review]',el=>el.innerText),/Bench Press/);
  assert.match(await page.$eval('[data-program-review]',el=>el.innerText),/150s rest/);
  assert.equal(await page.evaluate(()=>!!window.refreshApplied),false);
  await page.click('[data-apply-program-review]');await page.waitForSelector('[data-program-review]',{hidden:true});
  assert.equal(await page.evaluate(()=>!!window.refreshApplied),true);
  await page.click('#open-exercise');await page.waitForSelector('.wpb-exercise-options-sheet');
  await page.click('[data-exercise-action="remove"]');
  await page.waitForSelector('.wpb-exercise-options-confirm');
  await page.$eval('.wpb-exercise-options-backdrop',el=>el.click());
  await page.waitForFunction(()=>!document.querySelector('.wpb-exercise-options-confirm'));
  assert.ok(await page.$('.wpb-exercise-options-sheet'),'backdrop first cancels a destructive confirmation');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('data-exercise-action')==='remove');
  await page.click('[data-exercise-action="remove"]');
  await page.waitForSelector('.wpb-exercise-options-confirm');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('.wpb-exercise-options-confirm'));
  assert.ok(await page.$('.wpb-exercise-options-sheet'),'first Escape cancels confirmation, not entire sheet');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('data-exercise-action')==='remove');
  assert.equal(await page.$eval('[data-exercise-action="remove"]',el=>el===document.activeElement),true,
    'cancelling removal returns focus to its own action');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('.wpb-exercise-options-sheet'));
  assert.equal(await page.$eval('#open-exercise',el=>el===document.activeElement),true,
    'second Escape closes the sheet and restores trigger focus');
  await page.click('#open-history');
  await page.waitForSelector('.wpb-history-editor-sheet');
  assert.equal(await page.$eval('.wpb-history-editor-sheet',el=>el===document.activeElement),true,
    'History correction receives consistent initial focus');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('.wpb-history-editor-sheet'));
  assert.equal(await page.$eval('#open-history',el=>el===document.activeElement),true,
    'history Escape restores the edit launcher without leaving a stale overlay');
  await page.evaluate(()=>{window.ResizeObserver=undefined;});
  await page.click('.wpb-info-card-toggle');
  await page.waitForSelector('#inside-reveal');
  assert.equal(await page.$eval('.wpb-info-card-toggle',el=>el.getAttribute('aria-expanded')), 'true');
  await page.click('.wpb-info-card-toggle');
  await page.waitForFunction(()=>document.querySelector('.wpb-info-card-toggle')?.getAttribute('aria-expanded')==='false');
  await page.setViewport({width:320,height:550,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  await page.click('#open-review');
  const bounds=await page.$eval('.wpb-save-review-panel',el=>{
    const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:innerHeight};
  });
  assert.ok(bounds.left>=-1&&bounds.right<=321&&bounds.top>=-1&&bounds.bottom<=bounds.height+1,
    '320px/200% save review must fit viewport: '+JSON.stringify(bounds));
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.querySelector('.wpb-save-review-panel'));
  for(const [trigger,selector] of [['#open-reference','.wpb-program-reference-panel'],
                                    ['#open-progression','.wpb-progression-choice-panel']]){
    await page.click(trigger);await page.waitForSelector(selector);
    const result=await page.$eval(selector,el=>{
      const r=el.getBoundingClientRect();
      return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:innerHeight,
        focus:el===document.activeElement};
    });
    assert.ok(result.left>=-1&&result.right<=321&&result.top>=-1&&result.bottom<=result.height+1,
      selector+' must fit 320px scaled viewport '+JSON.stringify(result));
    assert.equal(result.focus,true,selector+' shares accessible initial focus');
    await page.keyboard.press('Escape');
    await page.waitForFunction(selector=>!document.querySelector(selector),{},selector);
    assert.equal(await page.$eval(trigger,el=>el===document.activeElement),true,
      selector+' restores its trigger after Escape');
  }
  // Design spec §§6,7.2,9.3,10: 320px/200%-type no-match recovery.
  await page.waitForSelector('.wpb-progression-search');
  const initialSearch=await page.$eval('.wpb-progression-search-clear',el=>({
    disabled:el.disabled,width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,
    visible:getComputedStyle(el).visibility
  }));
  assert.ok(initialSearch.disabled&&initialSearch.visible==='hidden',
    'Empty lift search does not display a useless icon');
  assert.ok(initialSearch.width>=47&&initialSearch.height>=47,'Clear action reserves a 48px target without shifting the field');
  const filterHeight=await page.$eval('.wpb-progression-filter',el=>el.getBoundingClientRect().height);
  assert.ok(filterHeight>=48,'All filter targets satisfy the 48px Pursuit Iron rule');
  await page.type('.wpb-progression-search','no-such-lift');
  await page.waitForFunction(()=>document.querySelector('.wpb-progression-result-count')?.textContent?.startsWith('0 of 1'));
  assert.ok(await page.$('.wpb-progression-reset'),'No results includes an actionable recovery');
  await page.click('.wpb-progression-reset');
  assert.equal(await page.$eval('.wpb-progression-search',el=>el.value),'','Recovery clears only the UI query');
  assert.equal(await page.$eval('.wpb-progression-filter',el=>el.getAttribute('aria-pressed')),'true');
  assert.match(await page.$eval('.wpb-progression-result-count',el=>el.textContent),/1 of 1/);
  await page.type('.wpb-progression-search','calf');
  assert.equal(await page.$eval('.wpb-progression-search-clear',el=>el.disabled),false);
  await page.click('.wpb-progression-search-clear');
  assert.equal(await page.$eval('.wpb-progression-search',el=>el.value),'','Clear is explicit and does not change the plan');
  await page.click('button[aria-label="Later weeks"]');
  assert.match(await page.$eval('.wpb-progression-page-label',el=>el.textContent),/Weeks 2–3 of 4/);
  await page.click('button[aria-label="Later weeks"]');
  assert.match(await page.$eval('.wpb-progression-page-label',el=>el.textContent),/Weeks 3–4 of 4/);
  assert.equal(await page.$eval('button[aria-label="Later weeks"]',el=>el.disabled),true);
  assert.ok(await page.$eval('button[aria-label="Earlier weeks"]',el=>el.getBoundingClientRect().width>=48));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
    'Search/filter/pager cannot introduce document overflow at 320px and 200% text');
  assert.deepEqual(errors,[],'no runtime errors from shared Program focus or motion fallback');
  console.log('PASS B996 browser: Program review focus/geometry, destructive Escape, focus restore and resilient disclosure.');
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
