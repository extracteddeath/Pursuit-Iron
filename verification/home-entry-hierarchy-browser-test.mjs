import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

// Test the *visible* Home entry hierarchy, not only source string patterns.
const root=path.resolve(new URL('../',import.meta.url).pathname);
const program={id:'home-entry',name:'My Program',custom:true,weeks:4,
 config:{unit:'lb',goal:'both',experience:'intermediate',progression:'double',weeks:4,session:'s60',deload:false},
 days:[{id:'upper',label:'Upper',primaryIndex:0,exercises:['bb-bench','inc-curl']}],
 // B1030: Home's game plan carries only lifts with something to act on, so the curl's myo-reps
 // finisher gives this fixture real news to show.
 overrides:{'upper:0':{sets:3,reps:'6-8',rir:'2'},'upper:1':{techOverride:'myo'}}};
const baseline={v:13,savedAt:1,saved:[],cycles:[],history:[],perf:{},drafts:{},tombs:{},
 seenIntro:999,seenWhatsNew:999,unit:'lb',unitChosen:true,experience:'intermediate',
 bodyweight:185,installDismissedAt:Date.now(),lastBackup:Date.now()};
// One real recent session makes the weekly card observable in the rendered hierarchy.
const recentSession={id:'home-entry-recent',programId:program.id,programName:program.name,
 dayId:'upper',dayLabel:'Upper',weekIndex:1,date:Date.now()-60*60*1000,
 unit:'lb',duration:1800,totalSets:2,setsDone:2,tonnage:1470,
 perf:{'bb-bench':{weight:185,reps:6,sets:[{w:185,r:6,done:true,rir:2,rirReported:true}]},
 'inc-curl':{weight:30,reps:12,sets:[{w:30,r:12,done:true,rir:2,rirReported:true}]}}};
const mime={'.js':'text/javascript', '.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json',
 '.webmanifest':'application/manifest+json','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname;
 const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
   res.writeHead(404);res.end();return;
 }
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 res.end(fs.readFileSync(file));
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
let browser;
try{
 browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
  headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 // Production must also work with genuinely empty browser storage. The
 // seeded profile cases below would otherwise hide accidental rewrite startup.
 for(const width of [393,834]){
  const fresh=await browser.createBrowserContext();
  try{
   const page=await fresh.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.setViewport({width,height:852,isMobile:width<600,hasTouch:width<600});
   await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'networkidle0'});
   await page.waitForFunction(()=>window.__pursuitMounted===true);
   await page.waitForSelector('.wpb-home, .wpb-onboarding-feature');
   const observed=await page.evaluate(()=>({
    fence:localStorage.getItem('wpb:engine-authority-v1'),
    experimental:!!document.querySelector('.wpb-rewrite-nav')
   }));
   assert.equal(observed.fence,null,'Clean production startup must not grant rewrite authority');
   assert.equal(observed.experimental,false,'Clean production startup must render the original UI');
   assert.deepEqual(errors,[],'Fresh original app must mount without page errors');
   await page.reload({waitUntil:'networkidle0'});
   await page.waitForSelector('.wpb-home, .wpb-onboarding-feature');
   assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
  }finally{await fresh.close();}
 }
 console.log('PASS fresh production startup at phone and tablet widths, including reload, without implicit rewrite authority.');
 for(const {width,theme,populated} of [
  {width:320,theme:'amethyst',populated:false},
  {width:393,theme:'rosewater',populated:false},
  {width:834,theme:'amethyst',populated:false},
  {width:393,theme:'amethyst',populated:true}
 ]){
  const ctx=await browser.createBrowserContext(),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width,height:width<600?840:1024,isMobile:width<600,hasTouch:width<600});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.evaluateOnNewDocument(state=>localStorage.setItem('wpb:v1',JSON.stringify(state)),
    {...baseline,theme,saved:populated?[program]:[],pinnedId:populated?program.id:null,
     history:populated?[recentSession]:[]});
  await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'networkidle0'});
  // B1029: with a program, Home is today only; creation and the program list live in Plan.
  await page.waitForSelector(populated?'.wpb-home .wpb-home-hero':'.wpb-home .wpb-action-tile');
  // Text-only enlargement does not dispatch window.resize. Natural content
  // flow must remain complete without a clipped or stale measured height.
  for(const enlarged of [true,false]){
   await page.evaluate(large=>{
    document.querySelector('.wpb-home .wpb-page-scroll').scrollTop=0;
    document.documentElement.style.fontSize=large?'200%':'';
   },enlarged);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const greeting=await page.$eval('.wpb-home-context',node=>{
    const box=node.getBoundingClientRect(),walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),rects=[];
    while(walker.nextNode()){
     if(!walker.currentNode.textContent.trim())continue;
     const range=document.createRange();range.selectNodeContents(walker.currentNode);rects.push(...range.getClientRects());
    }
    return {height:box.height,contentHeight:node.scrollHeight,complete:rects.length>0&&rects.every(r=>
     r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1)};
   });
   assert.ok(greeting.complete&&Math.abs(greeting.height-greeting.contentHeight)<=1,
    'Home greeting remains complete when text grows and returns: '+JSON.stringify({width,theme,populated,enlarged,greeting}));
  }
  if(!populated){
   const observed=await page.evaluate(()=>{
    const home=document.querySelector('.wpb-home');
    const create=[...home.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Create Program');
    const style=e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height};};
    const links=[...home.querySelectorAll('.wpb-action-tile')].map(b=>({
      text:b.textContent.trim(),size:style(b),hasLabel:!!b.querySelector('.wpb-action-tile-label'),
      flex:getComputedStyle(b).display,
      iconColor:getComputedStyle(b.querySelector('.wpb-action-tile-icon')).color
    }));
    return {create:create.length,createSize:create[0]&&style(create[0]),
      oldCards:!!home.querySelector('.wpb-empty-state'),intro:home.textContent.includes('Build my program'),
      tiles:links,overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   assert.equal(observed.create,1,'One primary empty-state create action: '+JSON.stringify(observed));
   assert.ok(observed.createSize.width>=48&&observed.createSize.height>=48,
    'Persistent create dock must have a usable hit target');
   assert.equal(observed.oldCards,false,'Do not render duplicate empty-state action card');
   assert.equal(observed.intro,false,'Do not render another large clickable first-run CTA');
   assert.ok(observed.tiles.length>=2&&observed.tiles.every(t=>t.size.height>=48&&t.flex==='flex'&&t.hasLabel),
    'Discovery routes use one CSS-owned reusable tile surface');
   assert.equal(observed.overflow,false,'Home fits '+width+'px with no horizontal overflow');
   await page.locator('.wpb-home-templates').click();
   await page.waitForFunction(()=>[...document.querySelectorAll('*')].some(n=>
     n.textContent?.trim()==='Program templates' && n.children.length===0));
   await page.locator('button[aria-label="Close"]').click();
   await page.locator('.wpb-home-create').click();
   await page.waitForSelector('.wpb-wizard-step');
  }else{
   assert.ok(await page.$('.wpb-home-hero'), 'Existing program retains Next Workout hero');
   const priority=await page.evaluate(()=>{
     const home=document.querySelector('.wpb-home'),hero=home.querySelector('.wpb-home-hero');
     const game=home.querySelector('.wpb-home-game-plan');
     // B1026: the weekly card is the prototype's rolling recap; the week strip leads Home above the hero.
     const weekly=[...(hero?.parentElement?.children||[])].find(el=>
       el!==hero && el.matches('.wpb-home-week') && el.textContent.includes('Last 7 days') && el.textContent.includes('sets'));
     const strip=home.querySelector('.wpb-home-strip');
     return {hasWeekly:!!weekly,hasGame:!!game,
       heroTop:hero?.getBoundingClientRect().top,
       weeklyTop:weekly?.getBoundingClientRect().top,
       gameTop:game?.getBoundingClientRect().top,
       weeklyCount:/\d+ (of \d+ )?sessions?/.test(weekly?.textContent||''),
       stripFirst:!!strip&&strip.getBoundingClientRect().top<hero.getBoundingClientRect().top,
       recapOnce:home.textContent.split('Last 7 days').length===2};
   });
   assert.ok(priority.hasWeekly&&priority.hasGame&&priority.weeklyCount&&
     priority.heroTop<priority.weeklyTop&&priority.weeklyTop<priority.gameTop,
     'Rendered Home priority must be workout, This week, then Game Plan: '+JSON.stringify(priority));
   assert.ok(priority.stripFirst,'The week strip leads Home');
   assert.ok(priority.recapOnce,'Home shows one 7-day recap');
   assert.ok(await page.$('.wpb-home-session-preview'), 'Current session outline remains visible');
   const outline=await page.$('.wpb-home-outline-toggle');
   assert.ok(outline,'Populated Home retains the expand/collapse session outline');
   // The shipped Home intentionally defaults to expanded. Do not toggle an open
   // list closed and then wait for its rows; only expand when it is collapsed.
   const initiallyExpanded=await page.$eval('.wpb-home-outline-toggle',
     el=>el.getAttribute('aria-expanded')==='true');
   if(!initiallyExpanded) await page.click('.wpb-home-outline-toggle');
   await page.waitForFunction(()=>{
     const toggle=document.querySelector('.wpb-home-outline-toggle');
     const first=document.querySelector('.wpb-home-outline-list>li');
     return toggle?.getAttribute('aria-expanded')==='true' &&
       !!first && first.getBoundingClientRect().height>0;
   });
   const gap=await page.evaluate(()=>{
    const preview=document.querySelector('.wpb-home-session-preview'),
      section=document.querySelector('.wpb-home-session-outline'),
      toggle=section.querySelector('.wpb-home-outline-toggle'),
      first=section.querySelector('.wpb-home-outline-list>li');
    return {outerInset:toggle.getBoundingClientRect().top-preview.getBoundingClientRect().top,
      // B1080: "Not today? Skip" is the last hero action above the outline when present.
      previewGap:preview.getBoundingClientRect().top-(document.querySelector('.wpb-home-skip-action')||document.querySelector('.wpb-home-preview-action')).getBoundingClientRect().bottom,
      margin:parseFloat(getComputedStyle(section).marginTop),
      padding:parseFloat(getComputedStyle(section).paddingTop),
      listGap:first.getBoundingClientRect().top-toggle.getBoundingClientRect().bottom,
      overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   assert.ok(gap.outerInset===0&&gap.previewGap<=8&&gap.margin===0&&gap.padding===0&&gap.listGap<=6,
    'No oversized gap above Home exercise list: '+JSON.stringify(gap));
   assert.equal(gap.overflow,false,'Expanded session outline never overflows phone width');

   const selector='.wpb-home-game-plan details.wpb-game-plan-highlight-copy';
   assert.ok(await page.$(selector),'Populated Home provides Game Plan coaching disclosures');
   const compact=await page.$eval(selector,el=>{
     const summary=el.querySelector('summary'),preview=el.querySelector('.wpb-game-plan-highlight-preview');
     return {open:el.open,height:summary.getBoundingClientRect().height,
       previewVisible:preview.getClientRects().length>0,fullVisible:el.querySelector('p').getClientRects().length>0,
       named:summary.querySelector('strong')?.textContent?.trim().length>0};
   });
   assert.ok(!compact.open&&compact.height>=44&&compact.previewVisible&&!compact.fullVisible&&compact.named,
     'Collapsed Game Plan is concise, tappable and hides its full explanation: '+JSON.stringify(compact));
   await page.click(selector+' summary');
   const expanded=await page.$eval(selector,el=>{
     const full=el.querySelector('p'),preview=el.querySelector('.wpb-game-plan-highlight-preview');
     return {open:el.open,visible:full.getClientRects().length>0,
       fullText:full.textContent.trim(),previewVisible:preview.getClientRects().length>0,
       overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   assert.ok(expanded.open&&expanded.visible&&expanded.fullText.length>0&&!expanded.previewVisible&&!expanded.overflow,
     'Expanded Game Plan reveals complete guidance without duplicated preview or horizontal overflow: '+JSON.stringify(expanded));
   await page.focus(selector+' summary');
   await page.keyboard.press('Enter');
   assert.equal(await page.$eval(selector,el=>el.open),false,
     'Game Plan can be collapsed using the keyboard without changing coaching state');
   await page.click(selector+' summary');
   await page.screenshot({path:path.join(root,'verification/m269-game-plan-phone.png')});
   assert.ok(await page.$('.wpb-home-game-plan') || await page.$('.wpb-home-health'),
    'Supporting Home sections remain reachable without cloning the hero');
   assert.equal(await page.$('[data-view-frame="home"] .wpb-home-programs, [data-view-frame="home"] .wpb-action-grid'),null,
    'Home is today: the program list and creation routes are not repeated there');
   await page.click('[data-tab="plan"]');
   await page.waitForSelector('.wpb-plan-programs .wpb-home-programs');
   assert.ok(await page.$('.wpb-plan-programs .wpb-program-create-list .wpb-home-templates'),'Plan owns program creation routes, as one grouped list');
  }
  assert.deepEqual(errors,[], 'No Home route/runtime errors '+width+' '+theme);
  await ctx.close();
 }
 console.log('PASS Home visible hierarchy: one creation CTA, usable discovery actions, onboarding and populated session paths at 320/393/834.');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
