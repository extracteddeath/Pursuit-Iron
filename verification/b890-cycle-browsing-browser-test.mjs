import assert from 'node:assert/strict';
import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import puppeteer from 'puppeteer-core';
import { EXERCISES, mergeStandaloneIntoGeneratedCycle, exerciseAt, computeCell } from '../modules/engine-api.js';

import { generateNextCycleForShell, describeRegionalWorkingWeekChange } from '../modules/next-engine/cycle-runtime-adapter.js';
import { currentProgram } from './m215-cycle-duration-fixture.mjs';
import { config as lifecycleConfig, completedHistory, ids } from './m265-generation-fixture.mjs';
const root=path.resolve(new URL('../',import.meta.url).pathname);
const cfg=JSON.parse(fs.readFileSync(path.join(root,'verification/m205-generation-parity-results.json'))).rows[3].config;
let n=0;
const generated=generateNextCycleForShell({templateId:'powerbuilding',config:cfg,legacyExercises:EXERCISES,seed:890,makeId:()=>`b890-${++n}`,adaptBetweenBlocks:true});
const merged=mergeStandaloneIntoGeneratedCycle({...currentProgram,name:'SekuFit',config:{...currentProgram.config}},generated);
const cycle={...merged.cycle,name:'SekuFit Cycle'},saved=merged.allBlocks;
const savedWorkingSets=(block,week)=>block.days.reduce((total,day)=>total+day.exercises.reduce((n,_,slot)=>{
 const id=exerciseAt(block,day,slot,week),cell=computeCell(block,day,id,slot,week);
 return n+(cell?.missing?0:Math.max(0,Number(cell?.sets)||0));
},0),0);
const store={v:13,savedAt:1,saved,cycles:[cycle],history:[],perf:{},drafts:{},tombs:{},seenIntro:999,seenWhatsNew:999,pinnedId:saved[0].id,
 theme:'amethyst',unit:'lb',unitChosen:true,experience:'intermediate',bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};

async function verifyCycleText(page,selector,width){
  await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  await page.waitForFunction(selector=>{
    const label=document.querySelector(selector+' .wpb-cycle-block-title');
    return label&&parseFloat(getComputedStyle(label).fontSize)>=30;
  },{},selector);
  const look=await page.$eval(selector,root=>{
    const fits=el=>{const box=el.getBoundingClientRect(),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        const text=walker.currentNode;if(!text.textContent.trim()||text.parentElement.closest('svg'))continue;
        const range=document.createRange();range.selectNodeContents(text);
        if([...range.getClientRects()].some(r=>r.width>1&&r.height>1&&(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1)))return false;
      }return true;};
    const rows=[...root.querySelectorAll('.wpb-cycle-block-row')];
    return {overflow:root.scrollWidth>root.clientWidth+1,heading:fits(root.querySelector('h1')),
      rows:rows.map(row=>({height:row.offsetHeight,text:fits(row),badge:fits(row.querySelector('.wpb-cycle-block-number')),opacity:getComputedStyle(row).opacity}))};
  });
  assert.ok(!look.overflow&&look.heading&&look.rows.length===3&&look.rows.every(r=>r.height>=64&&r.text&&r.badge&&r.opacity==='1'),
    'Cycle text stays whole at 200%: '+JSON.stringify({selector,width,look}));
  if(width===320||width===1280)await page.screenshot({path:`/tmp/cohesion14-${selector.slice(1)}-${width}-200.png`});
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  await page.waitForFunction(selector=>parseFloat(getComputedStyle(document.querySelector(selector+' .wpb-cycle-block-title')).fontSize)<20,{},selector);
}

const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'};

// The all-cycles empty fallback is also exported; mount the real component to
// exercise empty/completed/missing-block states without inventing a new route.
const importMap=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const cycleFixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css">${importMap}</head><body><div id="root"></div><script type="module">
import React from '/vendor/react.js';import {createRoot} from '/vendor/react-dom-client.js';
import RootApp,{CyclesView,StyleTag} from '/modules/App.js';import {installAppMotion} from '/modules/ui-motion.js';
const owner=createRoot(document.getElementById('root'));owner.render(React.createElement(RootApp));installAppMotion(document.getElementById('root'));
window.renderCyclesFixture=(theme,props)=>{window.fixtureCreations=0;window.fixtureOpens=[];owner.render(React.createElement('div',{className:'wpb',style:{height:'100%',display:'flex',flexDirection:'column'}},React.createElement(StyleTag,{theme}),React.createElement(CyclesView,{...props,onBack:()=>{},onNew:()=>window.fixtureCreations++,onOpenBlock:(c,i)=>window.fixtureOpens.push(i)})));};
</script></body></html>`;

const server=http.createServer((req,res)=>{if(new URL(req.url,'http://localhost').pathname==='/cycles-fixture.html'){res.setHeader('Content-Type','text/html');res.end(cycleFixture);return;}const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
await new Promise(resolve=>server.listen(8790,'127.0.0.1',resolve));let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const errors=[];
 for(const width of [320,390,393,834,900,1280]){
  const page=await browser.newPage();page.on('pageerror',e=>errors.push(e.message));await page.setViewport({width,height:844,isMobile:width<600,hasTouch:width<600});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.evaluateOnNewDocument(store=>{if(!sessionStorage.getItem('b890-seeded')){localStorage.setItem('wpb:v1',JSON.stringify(store));sessionStorage.setItem('b890-seeded','1');}},{...store,theme:width>=900?'rosewater':'amethyst'});
  await page.goto('http://127.0.0.1:8790/index.html',{waitUntil:'networkidle0'});await page.waitForSelector('.wpb-home');
  const click=async text=>{assert.ok(await page.evaluate(t=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t);b?.click();return !!b;},text),text);};
  await page.click('.wpb-tabbar [aria-label="Plan"]');await page.waitForSelector('.wpb-plan-block-nav');
  assert.equal(await page.$$eval('.wpb-plan-block-choice',ns=>ns.length),3); // B1091: one segment per block
  await page.evaluate(()=>{document.documentElement.style.fontSize='32px';return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  // Measure only after the requested text size has reached the real controls.
  // A frame count alone does not establish that style recalculation completed.
  await page.waitForFunction(()=>[...document.querySelectorAll('.wpb-plan-block-nav .wpb-plan-block-choice')]
    .every(b=>parseFloat(getComputedStyle(b.querySelector('.wpb-ui-choice-label,.wpb-plan-block-label')).fontSize)>=26),{timeout:5000});
  const controls=await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',buttons=>buttons.map(b=>{
    const box=b.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(b);
    return {height:b.offsetHeight,label:parseFloat(getComputedStyle(b.querySelector('.wpb-ui-choice-label,.wpb-plan-block-label')).fontSize),
      clipped:[...range.getClientRects()].some(r=>r.width>1&&r.height>1&&(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1))};
  }));
  assert.ok(controls.every(b=>b.height>=51&&b.label>=26&&!b.clipped),'Cycle block labels stay whole at 200% text: '+JSON.stringify({width,controls}));
  await page.evaluate(()=>document.documentElement.style.fontSize='');

  await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',ns=>ns[1].click());await page.waitForSelector('.wpb-plan-preview-notice');
  assert.equal(await page.$('.wpb-plan-up-next'),null);
  assert.match(await page.$eval('.wpb-plan-phase-guidance',n=>n.textContent),/lower-rep work.*priority lifts/);
  assert.equal(await page.$$eval('.wpb-plan-week-chip',ns=>ns.length),saved[1].config.weeks+(saved[1].config.deload?1:0));
  await page.click('.wpb-plan-session-link');await page.waitForSelector('.wpb-cycle-block-preview');
  assert.match(await page.$eval('.wpb-cycle-block-preview',n=>n.innerText),/sets · .* reps · .* RIR/);
  const exerciseFirst=await page.$eval('.wpb-cycle-block-preview',root=>{
    const q=s=>root.querySelector(s),before=(a,b)=>!!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);
    const note=q('.wpb-cycle-preview-note'),week=q('.wpb-cycle-preview-week'),facts=q('.wpb-cycle-preview-facts'),
      workouts=q('.wpb-cycle-preview-workouts'),day=q('.wpb-cycle-preview-day'),
      firstExercise=q('.wpb-cycle-preview-exercise'),analysis=q('.wpb-cycle-preview-analysis'),
      firstSummary=q('.wpb-cycle-preview-day>summary');
    const bounds=root.getBoundingClientRect(),exercise=firstExercise?.getBoundingClientRect();
    return {order:!!(note&&week&&facts&&workouts&&day&&firstExercise&&analysis)&&
      before(note,week)&&before(week,facts)&&before(facts,workouts)&&before(workouts,analysis),
      firstOpen:day?.open,analysisClosed:!analysis?.open,firstName:firstExercise?.querySelector('.wpb-cycle-preview-name')?.textContent,
      viewportVisible:!!exercise&&exercise.top<Math.min(bounds.bottom,innerHeight),
      fullTitle:q('.wpb-session-dialog-heading h2')?.textContent,dayTarget:firstSummary?.getBoundingClientRect().height,
      overflow:root.scrollWidth>root.clientWidth+1};
  });
  assert.ok(exerciseFirst.order&&exerciseFirst.firstOpen&&exerciseFirst.analysisClosed&&exerciseFirst.firstName,
    'Cycle preview begins with an open, executable day before optional analysis: '+JSON.stringify(exerciseFirst));
  assert.ok(!exerciseFirst.overflow&&exerciseFirst.dayTarget>=44,'Cycle preview first-day navigation fits and remains reachable');
  assert.equal(exerciseFirst.fullTitle,saved[1].blockLabel||saved[1].name,'Preview retains the selected block identity');
  if(width===393)assert.equal(exerciseFirst.viewportVisible,true,'First saved exercise appears within the initial normal-text phone viewport');
  if([320,393,1280].includes(width))await page.screenshot({path:`verification/m354-exercises-first-${width}-phone.png`});

  assert.ok(await page.$eval('.wpb-cycle-preview-facts',(n,days)=>n.textContent.includes(`${days} training days per week`),saved[1].days.length),'preview exposes the actual upcoming weekly structure');
  const originalPreviewDose=saved[1].nextEngine?.cycleTemplate?.splitDecision?.workingWeekVolumeChange ?? null;
  const livePreviewDose=originalPreviewDose
    ? describeRegionalWorkingWeekChange(saved[0],saved[1],EXERCISES) : null;
  const displayedPreviewDose=livePreviewDose || originalPreviewDose;
  const doseCaptions=await page.$$eval('.wpb-cycle-block-preview .wpb-cycle-dose-detail',nodes=>
    nodes.map(n=>n.querySelector('.wpb-cycle-dose-caption')?.textContent||''));
  assert.equal(doseCaptions.length,displayedPreviewDose?1:0,
    'Preview shows live saved dose where measurable or explicitly attributed historical fallback');
  if(displayedPreviewDose){
    assert.ok(doseCaptions[0].includes(livePreviewDose?'Saved prescriptions':'Original generation snapshot'),
      'Preview labels live versus historical dose instead of implying stale counts are current');
    assert.ok(doseCaptions[0].includes(`${displayedPreviewDose.previousWeeklySets} → ${displayedPreviewDose.currentWeeklySets}`),
      'Preview displays exactly the selected dose source without silently recomputing it');
  }
  const savedQuality=saved[1].nextEngine?.cycleTemplate?.splitDecision?.realizedQuality;
  if(savedQuality?.weeks?.length){
    const first=savedQuality.weeks[0];
    const outlook=await page.$eval('.wpb-cycle-week-outlook',node=>({
      title:node.querySelector('.wpb-cycle-week-outlook-head')?.textContent,
      week:node.dataset.week,
      facts:[...node.querySelectorAll('.wpb-cycle-week-outlook-stats dd')].map(n=>n.textContent.trim()),
      width:node.scrollWidth,clientWidth:node.clientWidth,
      summaryHeight:node.querySelector('summary')?.offsetHeight??0
    }));
    assert.equal(outlook.week,'1');
    assert.deepEqual(outlook.facts,[String(savedWorkingSets(saved[1],1)),first.muscleTargetCoveragePercent+'%']);
    assert.ok(outlook.width<=outlook.clientWidth+1);
    await page.click('.wpb-cycle-preview-analysis>summary');
    assert.equal(await page.$eval('.wpb-cycle-preview-analysis',n=>n.open),true,'Expanded analysis reveals original quality evidence');
    await page.click('.wpb-cycle-week-outlook-detail summary');
    assert.ok(await page.$eval('.wpb-cycle-week-outlook-detail',n=>n.open));
    assert.match(await page.$eval('.wpb-cycle-week-outlook-note',n=>n.textContent),/not the percentage of the previous block retained/i);
    assert.equal(outlook.summaryHeight>=44,true,'lift-practice disclosure has a 44px target');
    assert.equal(await page.$eval('.wpb-cycle-block-preview',n=>n.innerText.includes('Modeled muscle-target coverage:')),false,
      'Preview must not repeat stale base-generation coverage');
    if([320,393,1280].includes(width))await page.screenshot({path:`verification/m322-cycle-outlook-${width}-phone.png`});
  }
  assert.equal(await page.$$eval('.wpb-cycle-block-preview button',ns=>ns.some(n=>/start/i.test(n.textContent))),false);
  await page.click('.wpb-cycle-preview-analysis>summary');
  assert.equal(await page.$eval('.wpb-cycle-preview-analysis',n=>n.open),false,'Analysis collapses without changing workouts');
  await page.focus('.wpb-cycle-preview-analysis>summary');
  await page.keyboard.press('Enter');
  assert.equal(await page.$eval('.wpb-cycle-preview-analysis',n=>n.open),true,'Analysis is keyboard-operable');
  await page.keyboard.press('Enter');
  assert.equal(await page.$eval('.wpb-cycle-preview-analysis',n=>n.open),false,'Keyboard can close analysis again');
  await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.wpb-cycle-preview-name')).fontSize)>=28);
  if([320,393,1280].includes(width))await page.screenshot({path:`verification/m322-cycle-outlook-${width}-enlarged-phone.png`});
  const previewZoom=await page.$eval('.wpb-cycle-block-preview',root=>({overflow:root.scrollWidth>root.clientWidth+1,
    select:root.querySelector('select').offsetHeight,summary:root.querySelector('.wpb-cycle-preview-day summary').offsetHeight,
    analysisSummary:root.querySelector('.wpb-cycle-preview-analysis>summary').offsetHeight,
    firstOpen:root.querySelector('.wpb-cycle-preview-day').open,
    analysisClosed:!root.querySelector('.wpb-cycle-preview-analysis').open}));
  assert.ok(previewZoom.firstOpen&&previewZoom.analysisClosed&&previewZoom.analysisSummary>=48,
    'Large-text preview prioritizes saved exercises and keeps analysis accessible');
  assert.ok(!previewZoom.overflow&&previewZoom.select>=48&&previewZoom.summary>=44,'Readable read-only preview: '+JSON.stringify({width,previewZoom}));
  await page.evaluate(()=>document.documentElement.style.fontSize='');
  await page.select('[aria-label="Preview week"]',String(saved[1].config.weeks));
  assert.equal(await page.$eval('[aria-label="Preview week"]',n=>n.value),String(saved[1].config.weeks));
  if(savedQuality?.weeks?.length){
    const last=savedQuality.weeks.at(-1);
    await page.waitForFunction(expected=>document.querySelector('.wpb-cycle-week-outlook')?.dataset.week===String(expected),{},last.week);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.wpb-cycle-week-outlook-stats dd')].map(n=>n.textContent.trim())),
      [String(savedWorkingSets(saved[1],last.week)),last.muscleTargetCoveragePercent+'%'],
      'Switching weeks must update the canonical executable coverage, not just the exercise list');
  }
  await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.wpb-cycle-block-preview'));
  await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',ns=>ns[2].click());await page.waitForFunction(()=>document.querySelector('.wpb-plan-title')?.textContent.includes('Peak'));
  await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',ns=>ns[0].click());await page.waitForFunction(()=>!document.querySelector('.wpb-plan-preview-notice'));
  // B1030: the current block's selected week marks the next session (Plan no longer repeats Home's Up next).
  assert.ok(await page.$('.wpb-plan-selected-week .wpb-plan-session-link[data-next="true"]'));
  assert.equal(await page.$('.wpb-plan-view .wpb-progression'),null,'Detailed progression belongs to Program');
  for(const index of [1,2,0]){
    await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',(ns,index)=>ns[index].click(),index);
    await page.waitForFunction(index=>document.querySelectorAll('.wpb-plan-block-nav .wpb-plan-block-choice')[index]?.getAttribute('aria-pressed')==='true',{},index);
    assert.equal(Boolean(await page.$('.wpb-plan-open-program')),index===0,
      'Only the active block exposes the Plan edit-program action');
    assert.equal(Boolean(await page.$('.wpb-plan-preview-notice')),index!==0,
      'Browsing future blocks remains explicitly read-only');
    const browsed=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
    assert.equal(browsed.pinnedId,saved[0].id);
    assert.equal(browsed.cycles[0].activeBlock,0);
    assert.deepEqual(browsed.saved,saved,'Block switching does not rewrite prescriptions');
    assert.deepEqual(browsed.history,[]);
  }
  // B1029: cycles are managed with programs in Plan.
  await page.click('.wpb-tabbar [data-tab="home"]');await page.waitForSelector('.wpb-home');
  assert.equal(await page.$('[aria-label="Open cycle SekuFit Cycle"]'),null,'Home does not list cycles');
  await page.click('[data-tab="plan"]');await page.waitForSelector('.wpb-plan-programs [aria-label="Open cycle SekuFit Cycle"]');
  await page.click('.wpb-plan-programs [aria-label="Open cycle SekuFit Cycle"]');await page.waitForSelector('.wpb-cycle-detail');
  await verifyCycleText(page,'.wpb-cycle-detail',width);
  if(width===393){
    const beforeSwitch=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
    const selectionModel=await page.evaluate(async()=>{
      const {switchableTrainingRows}=await import('/modules/routine-picker.js');
      const state=JSON.parse(localStorage.getItem('wpb:v1')),base=state.cycles[0];
      const duplicate=(id,activeBlock,done=false)=>{
        const blockIds=base.blockIds.map(old=>id+'-'+old);
        const cycle={...base,id,name:id,blockIds,activeBlock,done,blockMeta:base.blockMeta.map((m,i)=>({...m,id:blockIds[i]}))};
        return {cycle,blocks:base.blockIds.map((old,i)=>({...state.saved.find(p=>p.id===old),id:blockIds[i],cycleId:id,cycleIndex:i}))};
      };
      const second=duplicate('Second cycle',1),finished=duplicate('Finished cycle',2,true);
      const standalone={...state.saved[0],id:'solo',name:'Standalone',cycleId:null,cycleIndex:null};
      const orphan={...standalone,id:'orphan',cycleId:'missing'},routine={...standalone,id:'routine',quick:true};
      const rows=switchableTrainingRows([...state.saved,...second.blocks,...finished.blocks,standalone,orphan,routine],
        [...state.cycles,second.cycle,finished.cycle],state.history,state.pinnedId);
      return rows.map(({id,name,cycleId,index,active})=>({id,name,cycleId,index,active}));
    });
    assert.equal(selectionModel.length,3,'Three usable training destinations despite eleven saved phase/program records');
    assert.equal(selectionModel.filter(r=>r.active).length,1);
    assert.equal(selectionModel.find(r=>r.cycleId==='Second cycle').index,1);
    assert.equal(selectionModel.find(r=>r.cycleId==='Second cycle').id,'Second cycle-'+cycle.blockIds[1]);
    assert.ok(selectionModel.some(r=>r.id==='solo'&&r.cycleId===null));
    assert.ok(!selectionModel.some(r=>r.cycleId==='Finished cycle'||r.id==='orphan'||r.id==='routine'));
    await page.click('.wpb-cycle-detail [aria-label="Switch program"]');
    await page.waitForSelector('.wpb-switcher-sheet');
    const destinations=await page.$$eval('.wpb-switcher-row',nodes=>nodes.map(n=>({
      name:n.querySelector('.wpb-switcher-name').textContent,cycle:n.dataset.switchCycle,program:n.dataset.switchProgram,active:n.dataset.state
    })));
    assert.deepEqual(destinations,[{name:cycle.name,cycle:cycle.id,program:cycle.blockIds[cycle.activeBlock??0],active:'active'}],
      'One training cycle occupies one switcher row, never three phase rows');
    await page.$$eval('.wpb-switcher-sheet button',buttons=>buttons.find(b=>b.textContent.includes('Browse training cycles')).click());
    await page.waitForSelector('.wpb-cycles');
    const afterBrowse=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
    assert.equal(afterBrowse.pinnedId,beforeSwitch.pinnedId);
    assert.deepEqual(afterBrowse.cycles,beforeSwitch.cycles);
    await page.click('.wpb-cycles [aria-label="Back"]');await page.waitForSelector('.wpb-cycle-detail');
    assert.equal(await page.$$eval('.wpb-cycle-detail .wpb-cycle-block-row',nodes=>nodes.length),3);
  }
  // Browse through the actual all-cycles route and return through its title action.
  await page.click('.wpb-cycle-detail .wpb-cycle-header [aria-label="Back"]');await page.waitForSelector('.wpb-plan-programs .wpb-home-cycles');
  await page.click('.wpb-home-cycles');
  await page.waitForSelector('.wpb-cycles .wpb-cycle-list-summary');
  assert.match(await page.$eval('.wpb-cycle-list-summary',n=>n.textContent),
    /Training blocks · 3/, 'Cycle list retains a compact heading before the full block sequence');
  await page.click('.wpb-cycle-list-summary');await page.waitForSelector('.wpb-cycle-list-disclosure[open]');
  await verifyCycleText(page,'.wpb-cycles',width);
  await page.click('.wpb-cycle-open');await page.waitForSelector('.wpb-cycle-detail');
  const rows=await page.$$eval('.wpb-cycle-detail .wpb-cycle-block-row' ,ns=>ns.map(n=>({disabled:n.disabled,opacity:getComputedStyle(n).opacity,h:n.getBoundingClientRect().height,text:n.innerText})));
  assert.equal(rows.length,3);assert.ok(rows.every(r=>!r.disabled&&r.opacity==='1'&&r.h>=44));
  // B908: visual hierarchy is state-specific, and local-only motion is reversible.
  const cycleLook=await page.evaluate(()=>{
    const root=document.querySelector('.wpb-cycle-detail');
    const blocks=[...root.querySelectorAll('.wpb-cycle-block-row')];
    const active=getComputedStyle(blocks[0]),planned=getComputedStyle(blocks[2]);
    const next=root.querySelector('.wpb-cycle-change-preview');
    const schedule=root.querySelector('.wpb-cycle-schedule');
    return {activeShadow:active.boxShadow,activeBg:active.backgroundColor,plannedBg:planned.backgroundColor,
      activeTransition:active.transitionDuration,plannedOpacity:planned.opacity,
      nextBorder:next?getComputedStyle(next).borderColor:null,
      scheduleBg:getComputedStyle(schedule).backgroundColor,
      overviewPadding:parseFloat(getComputedStyle(root.querySelector('.wpb-cycle-overview')).paddingTop),
      overviewMargin:parseFloat(getComputedStyle(root.querySelector('.wpb-cycle-overview')).marginBottom),
      blockPadding:parseFloat(getComputedStyle(blocks[0]).paddingTop),
      noOverflow:root.scrollWidth<=root.clientWidth+1};
  });
  assert.ok(cycleLook.activeShadow.includes('inset'),'current block keeps visible accent rail');
  assert.notEqual(cycleLook.activeBg,cycleLook.plannedBg,'current block is visually distinct from planned');
  assert.equal(cycleLook.plannedOpacity,'1','future blocks stay readable');
  assert.ok(cycleLook.noOverflow,'cycle hierarchy must not overflow');
  assert.ok(cycleLook.nextBorder&&cycleLook.scheduleBg,'cycle facts remain present');
  assert.ok(cycleLook.overviewPadding<=16.1&&cycleLook.overviewMargin<=16.1&&cycleLook.blockPadding<=16.1,
    'Cycle summary and full-size block targets use compact shared spacing: '+JSON.stringify(cycleLook));
  assert.equal(cycleLook.activeTransition,'0s','reduced motion must suppress state transitions');
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
  assert.notEqual(await page.$eval('.wpb-cycle-block-row[data-state="active"]',n=>getComputedStyle(n).transitionDuration),'0s','non-reduced motion uses local transitions');
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  assert.ok(rows[2].text.includes('Peak'));assert.equal(await page.$$eval('.wpb-cycle-actions button',ns=>ns.length),1);
  assert.doesNotMatch(await page.$eval('.wpb-cycle-detail',n=>n.innerText),/kept exactly|Available after/);
  assert.equal(await page.$eval('.wpb-cycle-detail',n=>n.scrollWidth<=n.clientWidth+1),true);
  const originalDetailDose=saved[1].nextEngine?.cycleTemplate?.splitDecision?.workingWeekVolumeChange ?? null;
  const liveDetailDose=originalDetailDose
    ? describeRegionalWorkingWeekChange(saved[0],saved[1],EXERCISES) : null;
  const expectedDose=liveDetailDose || originalDetailDose;
  const transitionSelector='[aria-label="Next block changes"] details:not(.wpb-cycle-dose-detail)';
  assert.equal(await page.$$eval(transitionSelector,ns=>ns.length),1,'One compact transition disclosure');
  assert.match(await page.$eval('[aria-label="Next block changes"]',n=>n.innerText),/Training split:/,'Split proposal remains visible before disclosure');
  assert.equal(await page.$eval(transitionSelector,n=>n.open),false);
  await page.click(transitionSelector+' summary');
  assert.equal(await page.$eval(transitionSelector,n=>n.open),true);
  const transition=await page.$eval(transitionSelector,n=>n.innerText);
  assert.match(transition,/exercise identities retained/);
  if(transition.includes('Weekly working sets')){
    assert.match(transition,/last work week.*next week 1/);
    assert.match(transition,/Overall planned rep range/);
    assert.ok(transition.includes('→ '+savedWorkingSets(saved[1],1)),'Next-week total matches saved prescriptions');
  }else assert.match(transition,/Complete comparable saved prescriptions are not available/);
  await page.click(transitionSelector+' summary');
  const disclosures=await page.$$eval('.wpb-cycle-detail details',ns=>ns.map(n=>({dose:n.classList.contains('wpb-cycle-dose-detail'),open:n.open})).filter(n=>n.dose));
  assert.ok(disclosures.every(n=>!n.open),'Regional dose remains opt-in independently of transition details');
  if(expectedDose){
    assert.equal(disclosures.length,1,'Up next shows one compact dose detail');
    await page.click('.wpb-cycle-detail .wpb-cycle-dose-summary');
    const visible=await page.$eval('.wpb-cycle-detail .wpb-cycle-dose-detail',n=>({
      open:n.open,regions:n.querySelectorAll('.wpb-cycle-dose-row').length,
      text:n.innerText,overflow:n.scrollWidth>n.clientWidth+1
    }));
    assert.ok(visible.open&&visible.regions===expectedDose.regions.length&&!visible.overflow,
      'live regional breakdown is accessible and fits narrow screens');
    assert.ok(visible.text.includes(String(expectedDose.previousWeeklySets))&&visible.text.includes(String(expectedDose.currentWeeklySets)));
    assert.ok(visible.text.includes(liveDetailDose ? 'Saved prescriptions' : 'Original generation snapshot'),
      'Cycle Detail must identify live dose or explicitly disclose its historical fallback');
    await page.click('.wpb-cycle-detail .wpb-cycle-dose-summary');
  } else assert.equal(disclosures.length,0,'Older saved cycles do not invent missing regional data');
  await page.waitForSelector('[aria-label="Next block changes"]');await page.waitForSelector('[aria-label="Cycle schedule"]');
  assert.equal(await page.$eval('.wpb-cycle-overview',n=>parseFloat(getComputedStyle(n).borderRadius)>=18),true);
  await page.screenshot({path:`/tmp/b890-cycle-detail-${width}.png`});
  await page.$eval('.wpb-cycle-schedule',n=>n.scrollIntoView({block:'end'}));
  await page.screenshot({path:`/tmp/b903-cycle-facts-${width}.png`});
  if(width===393){
    const cdp=await page.createCDPSession();
    await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'forced-colors',value:'active'},{name:'prefers-reduced-motion',value:'reduce'}]});
    await page.keyboard.press('Tab');
    await page.$eval('.wpb-cycle-block-row[data-state="active"]',b=>b.focus());
    const forced=await page.$$eval('.wpb-cycle-block-row',rows=>rows.map(r=>({border:getComputedStyle(r).borderColor,outline:parseFloat(getComputedStyle(r).outlineWidth)})));
    assert.notEqual(forced[0].border,forced[2].border,'Forced colors retain the current-block edge');
    assert.ok(forced[0].outline>=2,'Forced colors retain keyboard focus');
    await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  }
  await page.$$eval('.wpb-cycle-detail .wpb-cycle-block-row',ns=>ns[2].focus());await page.keyboard.press('Enter');
  await page.waitForSelector('.wpb-plan-preview-notice');
  assert.match(await page.$eval('.wpb-plan-title',n=>n.textContent),/Peak/);
  assert.equal(await page.$('.wpb-cycle-block-preview'),null,'Cycle block opens the full Plan schedule');
  await click('Compare blocks');
  await page.waitForSelector('.wpb-cycle-comparison');
  const phaseHeaders=await page.$$eval('.wpb-cycle-comparison thead th:not(:first-child)',headers=>headers.map(h=>{
    const range=document.createRange();range.selectNode(h.firstChild);
    return {label:h.firstChild.textContent,lines:range.getClientRects().length,nowrap:getComputedStyle(h).whiteSpace};
  }));
  assert.ok(phaseHeaders.length>=3&&phaseHeaders.every(h=>h.lines===1&&h.nowrap==='nowrap'),'Full phase names must not break at phone widths: '+JSON.stringify(phaseHeaders));
  assert.deepEqual(await page.$$eval('.wpb-cycle-comparison tbody tr:first-child td',cells=>cells.map(c=>Number(c.textContent))),
    saved.map(p=>savedWorkingSets(p,1)),'Comparison reads Week 1 sets from each saved prescription');
  await page.select('.wpb-cycle-comparison select','2');
  await page.waitForFunction(()=>document.querySelector('.wpb-cycle-comparison thead small').textContent==='Week 2');
  assert.deepEqual(await page.$$eval('.wpb-cycle-comparison tbody tr:first-child td',cells=>cells.map(c=>Number(c.textContent))),
    saved.map(p=>savedWorkingSets(p,Math.min(2,p.config.weeks))),'Matched comparison week updates each block');
  assert.ok(await page.$eval('.wpb-cycle-comparison',n=>n.scrollWidth<=n.clientWidth+1),'Comparison stays inside the phone viewport');
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
  assert.equal(stored.pinnedId,saved[0].id);assert.equal(stored.cycles[0].activeBlock,0);assert.deepEqual(stored.history,[]);
  assert.deepEqual(stored.saved,saved,'browsing never edits saved blocks');
  if(width===320){
    await page.evaluate(missing=>{const store=JSON.parse(localStorage.getItem('wpb:v1'));store.saved=store.saved.filter(p=>p.id!==missing);localStorage.setItem('wpb:v1',JSON.stringify(store));},saved[2].id);
    await page.reload({waitUntil:'networkidle0'});await page.waitForSelector('[data-tab="plan"]');await page.click('[data-tab="plan"]');await page.waitForSelector('.wpb-plan-block-nav');
    assert.equal(await page.$eval('.wpb-plan-block-nav .wpb-plan-block-choice:last-child',b=>b.disabled),true,'Missing planned block remains disabled');
    await page.$eval('.wpb-plan-block-nav .wpb-plan-block-choice:last-child',b=>b.click());
    assert.equal(await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice[aria-pressed="true"]',bs=>bs.length),1,'Disabled choice cannot change selection');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')).cycles[0].activeBlock),0,'Missing-block browsing cannot advance the cycle');
  }
  await page.close();
 }

 // M353: editing a saved future exercise must change the read-only count,
 // not rewrite or blindly repeat the generation-time coverage estimate.
 {
  const edited=structuredClone(saved[1]);
  const day=edited.days.find(d=>d.exercises.length>1&&
    Number(computeCell(edited,d,exerciseAt(edited,d,d.exercises.length-1,1),d.exercises.length-1,1)?.sets)>0);
  assert.ok(day,'Fixture must contain a removable working exercise');
  day.exercises.pop();
  const original=savedWorkingSets(saved[1],1),actual=savedWorkingSets(edited,1);
  assert.ok(actual<original,'Removing a saved exercise changes executable working sets');
  const seeded={...store,saved:store.saved.map(p=>p.id===edited.id?edited:p)};
  const context=await browser.createBrowserContext(),page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.setBypassServiceWorker(true);
  await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(s=>localStorage.setItem('wpb:v1',JSON.stringify(s)),seeded);
  await page.goto('http://127.0.0.1:8790/index.html',{waitUntil:'networkidle0'});
  await page.waitForSelector('.wpb-home');
  await page.click('.wpb-tabbar [aria-label="Plan"]');
  await page.waitForSelector('.wpb-plan-block-nav');
  await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',ns=>ns[1].click());
  await page.waitForSelector('.wpb-plan-session-link');
  await page.click('.wpb-plan-session-link');
  await page.waitForSelector('.wpb-cycle-week-outlook');
  await page.click('.wpb-cycle-preview-analysis>summary');
  const shown=await page.$eval('.wpb-cycle-week-outlook',n=>({
    sets:Number(n.querySelector('.wpb-cycle-week-outlook-stats dd')?.textContent),
    copy:n.innerText}));
  assert.equal(shown.sets,actual,'Cycle Preview must count its edited saved exercise cells');
  assert.ok(shown.copy.includes('Original target coverage')&&shown.copy.includes('original generated outlook'),
    'Generator estimate is attributed and discrepancy is explained');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')).saved),seeded.saved,
    'Browsing an edited future block does not write or change the saved cycle');
  await context.close();
 }

 // M356: a saved/custom cycle can lack the original generation-quality report.
 // The selected week and recovery-week prescription counts must still be truthful.
 {
  const metadataLight=structuredClone(saved[1]);
  metadataLight.config.deload=true;
  if(metadataLight.nextEngine?.cycleTemplate) metadataLight.nextEngine.cycleTemplate.splitDecision=null;
  if(metadataLight.nextEngine?.request?.goal) metadataLight.nextEngine.request.goal.liftFrequency={};
  const fixture={...store,saved:store.saved.map(p=>p.id===metadataLight.id?metadataLight:p)};
  const context=await browser.createBrowserContext(),page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));await page.setBypassServiceWorker(true);
  await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(seed=>localStorage.setItem('wpb:v1',JSON.stringify(seed)),fixture);
  await page.goto('http://127.0.0.1:8790/index.html',{waitUntil:'networkidle0'});
  await page.waitForSelector('.wpb-home');
  await page.click('.wpb-tabbar [aria-label="Plan"]');
  await page.waitForSelector('.wpb-plan-block-nav');
  await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',ns=>ns[1].click());
  await page.waitForSelector('.wpb-plan-session-link');
  await page.click('.wpb-plan-session-link');
  await page.waitForSelector('.wpb-cycle-preview-analysis');
  assert.equal(await page.$eval('.wpb-cycle-preview-analysis',n=>n.open),false,
    'Optional dose panel still begins closed beneath the exercises');
  await page.click('.wpb-cycle-preview-analysis>summary');
  const read=()=>page.$eval('.wpb-cycle-week-outlook',n=>({
    week:Number(n.dataset.week),sets:Number(n.querySelector('.wpb-cycle-week-outlook-stats dd')?.textContent),
    copy:n.innerText}));
  const normal=await read();
  assert.equal(normal.week,1);
  assert.equal(normal.sets,savedWorkingSets(metadataLight,1),
    'Metadata-light saved week must show its executable working sets');
  assert.match(normal.copy,/No original training-quality estimate is available/);
  assert.ok(!normal.copy.includes('Original target coverage')&&!normal.copy.includes('Original strength practice'),
    'Missing generation-quality evidence is not fabricated');
  const recoveryWeek=metadataLight.config.weeks+1;
  await page.select('.wpb-cycle-preview-select',String(recoveryWeek));
  await page.waitForFunction(week=>Number(document.querySelector('.wpb-cycle-week-outlook')?.dataset.week)===week,{},recoveryWeek);
  const recovery=await read();
  assert.equal(recovery.sets,savedWorkingSets(metadataLight,recoveryWeek),
    'Recovery week dose must follow displayed saved prescriptions, not absent quality estimates');
  assert.match(recovery.copy,/Recovery week/);
  assert.ok(!recovery.copy.includes('Original target coverage'),
    'Recovery week does not borrow training-week quality percentages');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')).saved),fixture.saved,
    'Metadata-light and recovery browsing must not mutate saved training');
  await context.close();
 }


 // M357: a later saved exercise edit changes the executable boundary dose,
 // while the original generated diagnostic remains only historical metadata.
 {
  let n=0;
  const made=generateNextCycleForShell({
   templateId:'custom',config:{...cfg,name:'M357 saved dose',goal:'hypertrophy'},
   blocks:[{phase:'hypertrophy_accumulation',weeks:5},{phase:'strength_accumulation',weeks:5}],
   legacyExercises:EXERCISES,seed:30453,makeId:()=>`m357-${++n}`,
   adaptTrainingSplit:true,adaptBetweenBlocks:true
  });
  const first=made.blocks[0],second=structuredClone(made.blocks[1]);
  const original=second.nextEngine?.cycleTemplate?.splitDecision?.workingWeekVolumeChange;
  assert.ok(original,'M357 fixture has a historical executable-dose snapshot');
  const editable=second.days.find(day=>day.exercises.length>1);
  assert.ok(editable,'M357 fixture contains an editable saved exercise');
  editable.exercises.pop();
  const live=describeRegionalWorkingWeekChange(first,second,EXERCISES);
  assert.ok(live && live.currentWeeklySets<original.currentWeeklySets,
    'M357 future-block edit changes live dose independently of the original diagnosis');
  // This case verifies an authored saved boundary; do not regenerate its intentionally
  // edited future block during navigation (adaptive refresh has its own test owner).
  const stableCycle={...made.cycle,adaptExercises:false};
  const fresh={...store,saved:[first,second],cycles:[stableCycle],pinnedId:first.id};
  const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
  page.on('pageerror',error=>errors.push(error.message));await page.setBypassServiceWorker(true);
  await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(seed=>localStorage.setItem('wpb:v1',JSON.stringify(seed)),fresh);
  await page.goto('http://127.0.0.1:8790/index.html',{waitUntil:'networkidle0'});
  await page.waitForSelector('.wpb-home');
  await page.click('.wpb-tabbar [aria-label="Plan"]');
  await page.waitForSelector('.wpb-plan-block-nav');
  await page.$$eval('.wpb-plan-block-nav .wpb-plan-block-choice',ns=>ns[1].click());
  await page.waitForSelector('.wpb-plan-preview-notice');
  await page.waitForSelector('.wpb-plan-session-link');
  await page.click('.wpb-plan-session-link');
  await page.waitForSelector('.wpb-cycle-preview-analysis');
  await page.click('.wpb-cycle-preview-analysis>summary');
  await page.waitForSelector('.wpb-cycle-dose-detail>summary');
  await page.click('.wpb-cycle-dose-detail>summary');
  const shown=await page.$eval('.wpb-cycle-dose-detail',root=>({
   heading:root.querySelector('summary')?.innerText,
   caption:root.querySelector('.wpb-cycle-dose-caption')?.innerText,
   rows:[...root.querySelectorAll('.wpb-cycle-dose-row')].map(x=>x.innerText)
  }));
  assert.ok(shown.caption?.includes(`${live.previousWeeklySets} → ${live.currentWeeklySets}`),
    'Cycle Preview must show the actual edited saved transition: '+JSON.stringify({shown,live}));
  assert.ok(shown.caption?.startsWith('Saved prescriptions:'),
    'A displayed boundary change declares saved-executable provenance');
  assert.ok(shown.rows.length>0,'Live regional dose breakdown remains available');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')).saved),fresh.saved,
    'Reading an edited cycle transition must never change saved workouts');
  await ctx.close();
 }

 // M298: exercise the actual app confirmation, worker, persisted transition and repeat.
 {
  const live=generateNextCycleForShell({templateId:'custom',config:{...lifecycleConfig,name:'Lifecycle browser'},
   blocks:[{phase:'mixed_accumulation',weeks:1},{phase:'strength_accumulation',weeks:1,split:'upper_lower',days:4,priorityLift:'bench_press',frequency:2}],
   legacyExercises:EXERCISES,seed:298,makeId:ids('b890-live'),adaptTrainingSplit:true,adaptBetweenBlocks:false});
  const liveCycle={...live.cycle,onComplete:'loop'},firstHistory=completedHistory(live.blocks[0]);
  const context=await browser.createBrowserContext(),page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));await page.setBypassServiceWorker(true);
  await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.evaluateOnNewDocument(seed=>{if(!sessionStorage.getItem('b890-lifecycle')){
   localStorage.setItem('wpb:v1',JSON.stringify(seed));sessionStorage.setItem('b890-lifecycle','1');
  }},{...store,saved:live.blocks,cycles:[liveCycle],pinnedId:live.blocks[0].id,history:firstHistory});
  await page.goto('http://127.0.0.1:8790/index.html',{waitUntil:'networkidle0'});
  const complete=async(final=false)=>{
   await page.waitForSelector('.wpb-tabbar [data-tab="plan"]');await page.click('[data-tab="plan"]');
   await page.waitForSelector('[aria-label="Open cycle Lifecycle browser"]',{visible:true});
   const openerBefore=await page.$eval('[aria-label="Open cycle Lifecycle browser"]',el=>({
     html:el.outerHTML.slice(0,450),visible:!!el.getClientRects().length,
     text:el.innerText.slice(0,150)
   }));
   // The six responsive UI cases above already validate real pointer taps
   // into Cycle Detail. This repeated lifecycle/worker continuation uses the
   // native keyboard activation path so a transient moving Home hit target
   // cannot discard the action before the cycle-completion assertion begins.
   // Enter still dispatches the actual React button handler and must open
   // Cycle options; no fallback route or swallowed failure is permitted.
   await page.focus('[aria-label="Open cycle Lifecycle browser"]');
   await page.keyboard.press('Enter');
   try{
     await page.waitForSelector('[aria-label="Cycle options"]',{timeout:10000});
   }catch(error){
     const diagnostic=await page.evaluate(()=>{
       const saved=JSON.parse(localStorage.getItem('wpb:v1')||'{}');
       return {home:!!document.querySelector('.wpb-home'),cycleDetail:!!document.querySelector('.wpb-cycle-detail'),
         allCycles:!!document.querySelector('.wpb-cycles'),popup:!!document.querySelector('.wpb-pop,.wpb-session-dialog'),
         cycleIds:(saved.cycles||[]).map(c=>c.id),pinnedId:saved.pinnedId,
         openerCount:document.querySelectorAll('[aria-label="Open cycle Lifecycle browser"]').length,
         screenText:document.body.innerText.slice(0,850)};
     });
     throw new Error('B890 cycle navigation did not reach Cycle options: '+JSON.stringify({
       openerBefore,diagnostic,pageErrors:errors.slice(-5)}),{cause:error});
   }
   await page.click('[aria-label="Cycle options"]');
   await page.waitForSelector('.wpb-cycle-option-actions');
   const geometry=await page.$eval('.wpb-cycle-option-actions',root=>{
     const outer=root.getBoundingClientRect();
     return [...root.querySelectorAll(':scope > button, .wpb-cycle-split-options > button')].map(button=>{
       const r=button.getBoundingClientRect();
       return {text:button.textContent.trim(),width:r.width,height:r.height,offset:r.left-outer.left,expected:outer.width};
     });
   });
   assert.ok(geometry.length>=2&&geometry.every(r=>Math.abs(r.width-r.expected)<=2&&Math.abs(r.offset)<=2&&r.height>=48),
     'Cycle option controls have consistent full-width alignment: '+JSON.stringify(geometry));
   await page.$$eval('.wpb-cycle-option-actions button',bs=>bs.find(b=>b.textContent.startsWith('Complete')).click());
   await page.waitForSelector('.wpb-advance-dialog');
   await page.$$eval('.wpb-advance-dialog button',(bs,final)=>bs.find(b=>b.textContent.trim()===(final?'Roll new cycle':'Complete block')).click(),final);
  };
  await complete();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).cycles[0].activeBlock===1,{timeout:60000});
  const entered=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('wpb:v1'));return {cycle:s.cycles[0],program:s.saved.find(p=>p.id===s.pinnedId),saved:s.saved};});
  assert.equal(entered.program.id,live.blocks[1].id,'the real app activates its reserved next block');
  assert.deepEqual(entered.saved.find(p=>p.id===live.blocks[0].id),live.blocks[0],'completed blocks stay intact');
  assert.equal(entered.program.nextEngine.request.goal.liftFrequency.bench_press,2);
  // Advancement intentionally opens the new Program detail, which does
  // not have primary tabs. Use its real Back action before opening Plan.
  await page.waitForSelector('.wpb-program-header [data-wpb-system-back]',{visible:true});
  await page.click('.wpb-program-header [data-wpb-system-back]');
  await page.waitForSelector('.wpb-tabbar [data-tab="plan"]',{visible:true});
  // Browse the completed predecessor without presenting it as the active training week.
  await page.click('.wpb-tabbar [data-tab="plan"]');
  await page.waitForSelector('.wpb-plan-block-nav');
  await page.$eval('.wpb-plan-block-choice',button=>button.click());
  await page.waitForSelector('.wpb-plan-preview-notice');
  const historicalWeek=await page.$eval('.wpb-plan-week-card',card=>({
    status:card.dataset.weekStatus,current:card.dataset.currentWeek,
    complete:card.querySelector('.wpb-plan-week-count')?.dataset.complete,
    next:!!card.querySelector('[data-upnext="true"]')
  }));
  assert.deepEqual(historicalWeek,{status:'past',current:'false',complete:'true',next:false},
    'Completed predecessor retains actual completion without claiming current or next training');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')).pinnedId),entered.program.id,
    'Historical navigation cannot reactivate completed training');

  const finalHistory=[...firstHistory,...completedHistory(entered.program)];
  await page.evaluate(history=>{const s=JSON.parse(localStorage.getItem('wpb:v1'));s.history=history;localStorage.setItem('wpb:v1',JSON.stringify(s));},finalHistory);
  await page.reload({waitUntil:'networkidle0'});await complete(true);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('wpb:v1')).cycles.length===2,{timeout:60000});
  const rolled=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1'))),next=rolled.cycles.find(c=>c.id!==liveCycle.id);
  assert.equal(rolled.cycles.find(c=>c.id===liveCycle.id).done,true);
  assert.equal(next.continuedFrom,liveCycle.id);assert.equal(next.onComplete,'loop');
  assert.equal(next.adaptTrainingSplit,true);assert.equal(next.adaptExercises,false);
  assert.deepEqual(next.nextEngineCycle.plannedBlocks,liveCycle.nextEngineCycle.plannedBlocks,'the real worker repeats authored custom block order, duration and frequency');
  assert.equal(rolled.saved.length,4,'repeat retains the completed blocks and adds distinct programs');
  const records=rows=>rows.map(({updatedAt,...record})=>record);
  assert.deepEqual(records(rolled.history),records(finalHistory),'complete and repeat preserve all training records');
  await page.reload({waitUntil:'networkidle0'});
  await page.waitForSelector('.wpb-home');
  const reloaded=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
  assert.equal(reloaded.pinnedId,next.blockIds[0],'new custom cycle remains active after reload');
  assert.equal(reloaded.cycles.length,2);await context.close();
 }

 for(const [theme,width] of [['amethyst',320],['rosewater',1280]]){
  const context=await browser.createBrowserContext(),page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));await page.setBypassServiceWorker(true);
  await page.setViewport({width,height:1000,isMobile:width<600,hasTouch:width<600});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.evaluateOnNewDocument(seed=>localStorage.setItem('wpb:v1',JSON.stringify(seed)),{...store,saved:[],cycles:[],pinnedId:null,theme});
  await page.goto('http://127.0.0.1:8790/cycles-fixture.html',{waitUntil:'networkidle0'});await page.waitForSelector('.wpb-home');
  await page.evaluate(theme=>window.renderCyclesFixture(theme,{cycles:[],saved:[]}),theme);await page.waitForSelector('.wpb-cycle-empty');
  await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.wpb-cycle-empty .wpb-ui-action')).fontSize)>=28);
  const empty=await page.$eval('.wpb-cycles',root=>{
    const actions=[...root.querySelectorAll('button')].filter(b=>/Create a cycle|\+ New/.test(b.textContent));
    const b=actions[0],range=document.createRange();range.selectNodeContents(b);const box=b.getBoundingClientRect();
    return {count:actions.length,overflow:root.scrollWidth>root.clientWidth+1,height:box.height,
      textFits:[...range.getClientRects()].every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1)};
  });
  assert.ok(empty.count===1&&!empty.overflow&&empty.height>=48&&empty.textFits,'One accessible empty creation action: '+JSON.stringify({theme,width,empty}));
  await page.$eval('.wpb-cycle-empty .wpb-ui-action',b=>b.focus());await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>window.fixtureCreations),1,'Empty creation callback fires exactly once');
  await page.evaluate((theme,cycle,saved)=>window.renderCyclesFixture(theme,{cycles:[{...cycle,done:true}],saved}),theme,cycle,saved);
  await page.waitForSelector('.wpb-cycle-list-summary');await page.click('.wpb-cycle-list-summary');
  assert.equal(await page.$$eval('.wpb-cycle-block-row[data-state="done"]',rows=>rows.length),3,'Completed cycle retains its full block path');
  await verifyCycleText(page,'.wpb-cycles',width);
  await page.evaluate((theme,cycle,saved)=>window.renderCyclesFixture(theme,{cycles:[cycle],saved:saved.slice(0,2)}),theme,cycle,saved);
  await page.waitForFunction(()=>document.querySelector('.wpb-cycle-block-row:last-child')?.disabled);
  await page.$eval('.wpb-cycle-block-row:last-child',b=>b.click());
  assert.deepEqual(await page.evaluate(()=>window.fixtureOpens),[],'Missing-block row cannot open a preview');
  await context.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS B890 browser: real converted cycle, all blocks and weeks in Plan, read-only exercise previews, return to current and unchanged active state at 320/390/393/834/900/1280px, including 200% Cycle list/detail/preview text, keyboard and forced colors.');
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
