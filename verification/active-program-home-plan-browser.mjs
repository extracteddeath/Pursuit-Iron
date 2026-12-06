import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';

const root=resolve('.');
const verifyStartup=true;
let startupNetworkBlocked=false;
const server=createServer(async(req,res)=>{
    try{
        const url=new URL(req.url,'http://127.0.0.1'),pathname=url.pathname;
        if(verifyStartup&&req.method==='POST'&&pathname==='/__startup-network'){
            startupNetworkBlocked=url.searchParams.get('blocked')==='1';
            res.writeHead(204,{'Cache-Control':'no-store'});res.end();return;
        }
        // Scope the real installed shell to a subdirectory. The fixture
        // document shares origin storage but is outside the worker scope,
        // so registration cannot accidentally replace its test entry.
        const startup=verifyStartup&&pathname.startsWith('/startup/');
        if(startup&&startupNetworkBlocked){
            res.writeHead(503,{'Cache-Control':'no-store'});res.end('Startup network disabled for cold-cache verification');return;
        }
        const path=startup?pathname.slice('/startup'.length):pathname;
        if(path==='/'){
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
            res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Isolated migration browser acceptance</title><script type="importmap">{"imports":{"react":"/vendor/react.js","react/jsx-runtime":"/vendor/react-jsx-runtime.js","react-dom/client":"/vendor/react-dom-client.js","lucide-react":"/vendor/lucide-react.js"}}</script>');
            return;
        }
        const file=resolve(root,'.'+decodeURIComponent(path));
        if(!file.startsWith(root+sep))throw Error('path');
        const body=await readFile(file);
        const types={'.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
            '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png',
            '.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
        res.writeHead(200,{'Content-Type':types[extname(file)]??'application/json','Cache-Control':'no-store'});
        res.end(body);
    }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
        headless:true,protocolTimeout:600000,args:['--no-sandbox','--disable-dev-shm-usage']});
    const context=await browser.createBrowserContext(),page=await context.newPage();
    try{
      await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
      const origin='http://127.0.0.1:'+server.address().port;
      await page.goto(origin+'/',{waitUntil:'load'});
      const ids=await page.evaluate(async()=>{
        const api=await import('/modules/engine-api.js');
        const {generateNextCycleForShell}=await import('/modules/next-engine/cycle-runtime-adapter.js');
        const f=await import('/verification/m265-generation-fixture.mjs');
        const a=generateNextCycleForShell({templateId:'powerbuilding',config:{...f.config,name:'SekuFit'},legacyExercises:api.EXERCISES,seed:890,makeId:f.ids('switch-a'),adaptBetweenBlocks:true});
        const b=generateNextCycleForShell({templateId:'powerbuilding',config:{...f.config,name:'Test new engine'},legacyExercises:api.EXERCISES,seed:891,makeId:f.ids('switch-b'),adaptBetweenBlocks:true});
        const ca={...a.cycle,name:'SekuFit Cycle'},cb={...b.cycle,name:'Test new engine'};
        const pa=a.blocks??a.programs,pb=b.blocks??b.programs;
        if(!Array.isArray(pa)||!Array.isArray(pb))throw Error('cycle fixture structure '+Object.keys(a));
        localStorage.setItem('wpb:v1',JSON.stringify({v:13,savedAt:Date.now(),saved:[...pa,...pb],cycles:[ca,cb],history:[],drafts:{},custom:[],pinnedId:pa[0].id,unit:'lb',unitChosen:true,experience:'advanced',seenIntro:999,seenWhatsNew:999,installDismissedAt:Date.now(),lastBackup:Date.now()}));
        return {a:pa[0].id,b:pb[0].id,future:pa[1].id};
      });
      const wait=selector=>page.waitForSelector(selector,{visible:true,timeout:30000});
      const tab=async name=>{await page.click('[data-tab="'+name+'"]');};
      const plan=async(id,preview=false)=>page.waitForFunction((id,preview)=>document.querySelector('.wpb-plan[data-displayed-program-id]')?.dataset.displayedProgramId===id&&document.querySelector('.wpb-plan[data-displayed-program-id]')?.dataset.programPreview===String(preview),{timeout:20000},id,preview);
      const home=async id=>page.waitForFunction(id=>document.querySelector('.wpb-home-hero')?.dataset.activeProgramId===id,{timeout:20000},id);
      const choose=async id=>{await wait('[data-switch-program="'+id+'"]');await page.click('[data-switch-program="'+id+'"]');};
      await page.goto(origin+'/startup/index.html',{waitUntil:'load'});
      await home(ids.a);
      await page.waitForFunction(()=>{const h=document.querySelector('.wpb-home-hero');return h?.querySelector('.wpb-home-session-summary')?.firstElementChild?.matches('.wpb-home-workout-title')&&h.querySelector('.wpb-primary-action')?.textContent.includes('Start workout');});
      await page.click('.wpb-home-hero .wpb-primary-action');await wait('.wpb-workout');
      const minimize=async()=>{await page.$eval('[aria-label="Workout options"]',e=>e.click());try{await wait('.wpb-workout-options-sheet');}catch(error){console.log('TODAY_MINIMIZE_DIAGNOSTIC',await page.evaluate(()=>({view:document.querySelector('[data-view-frame]')?.dataset.viewFrame,body:document.body.innerText.slice(-4000),buttons:[...document.querySelectorAll('button,[role="button"]')].filter(e=>e.getBoundingClientRect().width>0).map(e=>[e.getAttribute('aria-label'),e.textContent.slice(0,100)]).slice(-50)})));throw error;}await page.waitForFunction(()=>[...document.querySelectorAll('.wpb-workout-options-sheet button,.wpb-workout-options-sheet [role="button"]')].some(b=>b.textContent.includes('Minimize workout')));await page.evaluate(()=>[...document.querySelectorAll('.wpb-workout-options-sheet button,.wpb-workout-options-sheet [role="button"]')].find(b=>b.textContent.includes('Minimize workout')).click());};
      // Log a real working set, rather than relying on an injected snapshot.
      await page.waitForFunction(()=>document.querySelector('.wpb-set-complete[aria-label="Mark set done"]'));
      await page.evaluate(()=>{const buttons=[...document.querySelectorAll('.wpb-set-complete[aria-label="Mark set done"]')];const target=buttons.at(-1);if(!target)throw Error('working set control missing');target.click();});
      await page.waitForFunction(()=>Number(document.querySelector('[aria-label="Workout completion"]')?.getAttribute('aria-valuenow'))>0);
      const loggedCount=await page.$eval('[aria-label="Workout completion"]',e=>Number(e.getAttribute('aria-valuenow')));
      await minimize();await wait('[data-home-active-workout]');
      const live=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')));
      assert.ok(live?.sessionId,'actual minimized snapshot');
      const actualRows=s=>s.data.flatMap(e=>e.sets.filter(x=>x.done&&!x.warm).map(x=>({exercise:e.id,set:x})));
      assert.ok(actualRows(live).length>=1,'real working set logged');
      const active=async()=>page.waitForFunction(()=>{const h=document.querySelector('[data-home-active-workout]');return h?.querySelector('.wpb-primary-action')?.textContent.includes('Resume workout')&&!h.textContent.includes('Start workout')&&!h.textContent.includes('Preview & adjust')&&!h.textContent.includes('Up next');});
      await active();
      const mobileLayout=[];
      for(const width of [393,360,320]){
        await page.setViewport({width,height:852,isMobile:true,hasTouch:true});
        const layout=await page.evaluate(()=>{const h=document.querySelector('[data-home-active-workout]'),title=h.querySelector('h2'),cta=h.querySelector('.wpb-primary-action');return {width:innerWidth,overflow:h.scrollWidth>h.clientWidth+2,titleFirst:title===h.firstElementChild,titleTop:title.getBoundingClientRect().top-h.getBoundingClientRect().top,ctaHeight:cta.getBoundingClientRect().height,dock:!!document.querySelector('.wpb-live-dock'),text:h.textContent};});
        assert.ok(!layout.overflow&&layout.titleFirst&&layout.ctaHeight>=44&&!layout.dock,JSON.stringify(layout));
        mobileLayout.push(layout);
      }
      await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
      await page.reload({waitUntil:'load'});await active();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')).sessionId),live.sessionId);
      await page.click('[data-home-active-workout] .wpb-primary-action');await wait('.wpb-workout');
      await page.waitForFunction(count=>Number(document.querySelector('[aria-label="Workout completion"]')?.getAttribute('aria-valuenow'))===count,{},loggedCount);
      await minimize();await active();
      assert.deepEqual(actualRows(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')))),actualRows(live),'exact logged working sets preserved');
      await tab('plan');await plan(ids.a);await wait('.wpb-live-dock');
      await tab('home');await active();assert.equal(await page.$('.wpb-live-dock'),null);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')).sessionId),live.sessionId);
      console.log('TODAY_ACTIVE_WORKOUT_CARD',JSON.stringify({titleFirst:true,resumeOnly:true,coldReopen:true,sameSession:true,loggedCount,exactActuals:true,mobileLayout,dockOnlyOtherTabs:true}));
      await page.click('[aria-label="Discard in-progress workout"]');
      await wait('[aria-label="Confirm discard workout"]');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:live')).sessionId),live.sessionId,'first discard tap read-only');
      await page.click('[aria-label="Confirm discard workout"]');
      await home(ids.a);await page.waitForFunction(()=>!document.querySelector('[data-home-active-workout]'));
      await tab('plan');await plan(ids.a);
      await page.$$eval('.wpb-plan-block-choice',ns=>ns[1].click());await plan(ids.future,true);
      await tab('home');await home(ids.a);
      await tab('plan');await plan(ids.a);
      await page.$$eval('.wpb-plan-block-choice',ns=>ns[1].click());await plan(ids.future,true);
      await page.click('.wpb-plan-program-switch');await choose(ids.a);await plan(ids.a);
      await page.click('.wpb-plan-program-switch');await choose(ids.b);await plan(ids.b);
      await tab('home');await home(ids.b);
      await page.waitForFunction(id=>JSON.parse(localStorage.getItem('wpb:v1')).pinnedId===id,{timeout:30000},ids.b);
      await page.reload({waitUntil:'load'});await home(ids.b);await tab('plan');await plan(ids.b);
      await tab('home');await page.click('.wpb-home-switch-action');await choose(ids.a);await home(ids.a);await tab('plan');await plan(ids.a);
      console.log('ACTIVE_PROGRAM_HOME_PLAN',JSON.stringify({home:true,plan:true,previewReset:true,reselectActive:true,coldReopen:true}));
    }finally{await context.close();}
}finally{await browser?.close();await new Promise(r=>server.close(r));}
