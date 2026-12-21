import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';
// B1114 makes the new design the default. These pilots cover the classic
// replacement screens, which stay one switch away.
const classicScreens=async page=>{await page.evaluateOnNewDocument(()=>{try{localStorage.setItem('pi:ui-next','0');}catch{}});return page;};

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
    // Verify the real incumbent Settings navigation, queued-save boundary,
    // refusal of live workout data, and return from the exclusive route.
    // Use a separate context: the later replacement-only coverage fixture
    // must never execute the incumbent RootApp.
    if(verifyStartup){
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            const origin='http://127.0.0.1:'+server.address().port;
            await page.goto(origin+'/',{waitUntil:'load'});
            const sourceId=await page.evaluate(async()=>{
                const api=await import('/modules/engine-api.js');
                const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
                const p=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                    config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                    makeId:ids('incumbent-transfer-navigation')}).program;
                localStorage.setItem('wpb:v1',JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[p],cycles:[],history:[],
                    drafts:{},custom:[],pinnedId:p.id,unit:'lb',unitChosen:true,experience:'advanced',seenIntro:999,seenWhatsNew:999}));
                return p.id;
            });
            await page.goto(origin+'/startup/index.html',{waitUntil:'load'});
            const visible=selector=>page.waitForSelector(selector,{visible:true,timeout:20000});
            const clickText=async(label,scope='button')=>{
                await page.waitForFunction((label,scope)=>[...document.querySelectorAll(scope)].some(b=>b.textContent.trim()===label&&!b.disabled),{timeout:20000},label,scope);
                await page.evaluate((label,scope)=>[...document.querySelectorAll(scope)].find(b=>b.textContent.trim()===label&&!b.disabled).click(),label,scope);
            };
            await visible('[data-tab="profile"]');
            await page.click('[data-tab="profile"]');
            await page.waitForFunction(()=>[...document.querySelectorAll('.wpb-you-settings-row')].some(b=>b.textContent.includes('Training engine')),{timeout:20000});
            await page.evaluate(()=>[...document.querySelectorAll('.wpb-you-settings-row')].find(b=>b.textContent.includes('Training engine')).click());
            await visible('[data-settings-page="engine"]');
            await visible('[data-engine-compatibility-boundary]');
            assert.ok(await page.evaluate(()=>document.querySelector('[data-engine-compatibility-boundary]').textContent.includes('Legacy compatibility mode')&&
                document.querySelector('[data-engine-compatibility-boundary]').textContent.includes('peak-week taper')),'incumbent compatibility and known limitation disclosed');
            // Inject a saved live-workout marker without changing the
            // current component state. The exact storage boundary must
            // still refuse navigation, and must not clear the marker.
            const unfinished='{"workoutId":"boundary-fixture"}';
            await page.evaluate(raw=>localStorage.setItem('wpb:live',raw),unfinished);
            await clickText('Review engine upgrade');
            await page.waitForFunction(()=>document.querySelector('[data-engine-transfer-inventory] [role="alert"]')?.textContent.includes('unfinished workout'),{timeout:20000});
            assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:live')),unfinished);
            assert.equal(new URL(page.url()).hash,'');
            await page.evaluate(()=>localStorage.removeItem('wpb:live'));
            const before=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
            await new Promise(r=>setTimeout(r,50));
            await clickText('Review engine upgrade');
            await visible('[data-exclusive-transfer-review]');
            await visible('[data-engine-compatibility-boundary]');
            assert.ok(await page.evaluate(()=>document.querySelector('[data-engine-compatibility-boundary]').textContent.includes('Transfer review — training paused')));
            const during=await page.evaluate(()=>({raw:JSON.parse(localStorage.getItem('wpb:v1')),live:localStorage.getItem('wpb:live')}));
            assert.ok(during.raw.savedAt>before.savedAt,'latest save committed before review navigation');
            assert.deepEqual(during.raw.saved,before.saved,'saved programs preserved');
            assert.deepEqual(during.raw.history,before.history,'history preserved');
            assert.equal(during.raw.pinnedId,sourceId);
            assert.equal(during.live,null);
            assert.equal(await page.evaluate(()=>!!document.querySelector('[data-view-frame]')),false);
            await clickText('Review saved training');
            await page.waitForFunction(()=>document.body.textContent.includes('1 saved training sources · 0 history records'),{timeout:20000});
            const hints=await page.evaluate(()=>{
                const active=document.querySelector('[data-transfer-active-source]');
                const field=[...document.querySelectorAll('fieldset')].find(f=>f.querySelector('legend')?.textContent.includes('Active'));
                const get=(name)=>[...field.querySelectorAll('label')].find(l=>l.textContent.startsWith(name))?.querySelector('select')?.value;
                return {active:active?.textContent,disposition:get('Source disposition'),week:get('Current week'),rir:get('Engine effort ranges'),warmup:get('Warm-up checklist')};
            });
            assert.ok(hints.active?.includes('Next: Week 1'),JSON.stringify(hints));
            assert.equal(hints.disposition,'migrate_suffix');assert.equal(hints.week,'include_unstarted');
            assert.equal(hints.rir,'');assert.equal(hints.warmup,typeof during.raw.warmupCard==='boolean'?(during.raw.warmupCard?'yes':'no'):'');
            console.log('TRANSFER_ACTIVE_CURSOR_HINTS',JSON.stringify(hints));
            const beforeShared=await page.evaluate(()=>localStorage.getItem('wpb:v1'));
            await page.select('[data-shared-transfer-effort] select','upper');
            await page.waitForFunction(()=>{
                const field=[...document.querySelectorAll('fieldset')].find(f=>f.querySelector('legend')?.textContent.includes('Active'));
                return [...field.querySelectorAll('label')].find(l=>l.textContent.startsWith('Engine effort ranges'))?.querySelector('select')?.value==='upper';
            },{timeout:20000});
            assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:v1')),beforeShared);
            console.log('TRANSFER_SHARED_EFFORT',JSON.stringify({prefilled:true,sourceUnchanged:true}));
            await clickText('Review recommended upgrade');
            await page.waitForFunction(()=>document.querySelector('[data-transfer-continuity-review]')?.textContent.includes('Next workout continuity verified'),{timeout:30000});
            await visible('[data-initial-transfer-settings]');
            assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:v1')),beforeShared);
            console.log('RECOMMENDED_UPGRADE_BROWSER',JSON.stringify({programming:true,calendar:true,settings:true,sourceUnchanged:true}));
            for(const [width,height] of [[393,852],[360,640],[320,568]]){
                await page.setViewport({width,height,deviceScaleFactor:2,isMobile:true,hasTouch:true});
                const measured=await page.evaluate(()=>{
                    const root=document.querySelector('[data-exclusive-transfer-review]'),sc=root.querySelector('.wpb-transfer-content');
                    const exit=[...root.querySelectorAll('button')].find(b=>b.textContent==='Return to current training');
                    sc.scrollTop=0;const top=sc.scrollTop;sc.scrollTop=sc.scrollHeight;
                    const button=[...root.querySelectorAll('button')].find(b=>b.textContent==='Review again');
                    return {width:root.clientWidth,overflow:root.scrollWidth>root.clientWidth+1,contentOverflow:sc.scrollWidth>sc.clientWidth+1,
                        scrolled:sc.scrollTop>top,scrollable:sc.scrollHeight>sc.clientHeight,scrollStyle:getComputedStyle(sc).overflowY,
                        exitVisible:exit.getBoundingClientRect().bottom<=innerHeight+1&&exit.getBoundingClientRect().top>=0,
                        exitHeight:exit.getBoundingClientRect().height,reviewHeight:button.getBoundingClientRect().height,
                        theme:getComputedStyle(root).getPropertyValue('--wpb-theme-text').trim(),color:getComputedStyle(root).color};
                });
                assert.equal(measured.overflow,false,JSON.stringify(measured));
                assert.equal(measured.contentOverflow,false,JSON.stringify(measured));
                assert.equal(measured.scrollStyle,'auto');
                assert.ok(!measured.scrollable||measured.scrolled,JSON.stringify(measured));
                assert.ok(measured.exitVisible&&measured.exitHeight>=47.9&&measured.reviewHeight>=47.9&&measured.theme,JSON.stringify(measured));
                if(width===320)assert.ok(measured.scrollable&&measured.scrolled,JSON.stringify(measured));
                console.log('TRANSFER_MOBILE_LAYOUT',JSON.stringify(measured));
            }
            await clickText('Return to current training');
            await visible('[data-tab="home"]');
            assert.equal(new URL(page.url()).hash,'');
            const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('wpb:v1')));
            assert.deepEqual(after.saved,during.raw.saved);
            assert.deepEqual(after.history,during.raw.history);
            assert.equal(after.pinnedId,sourceId);
            console.log('REWRITE_INCUMBENT_TRANSFER_ENTRY',JSON.stringify({queuedSave:true,liveRefusal:true,exclusiveReview:true,returnToTraining:true}));
        }finally{await context.close();}
    }
    // Render the actual replacement Program editor in an isolated origin
    // using IndexedDB and the normal revision-bound screen adapter.
    {
        const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
        try{
            await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
            await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
            const result=await page.evaluate(async()=>{
                const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
                const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
                const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
                const {RewriteTrainingScreen}=await import('/rewrite-engine/browser-training-view.mjs');
                const {construction,preferences}=await import('/rewrite-engine/volume-experiment-pilot.mjs');
                const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
                const check=(v,m)=>{if(!v)throw Error(m);};
                const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
                const store=await openBrowserWorkspaceStore({indexedDB,ownership:owner});
                await store.initializeEmpty({accepted:true});
                const controller=createBrowserTrainingController(store),raw=construction();
                raw.input.allowSupersets=true;
                const created=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:0,
                    targetPolicyVersion:'rewrite-v1',newPlanId:'pair-ui',preferences,construction:raw,calendar:{},recordConstructionRecipe:true});
                check(created.status==='operation_review',JSON.stringify(created));
                const committed=await controller.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'pair-ui-create');
                check(committed.status==='transaction_committed',JSON.stringify(committed));
                const baseline=await store.read(),slots=baseline.plans[0].weeks[0].sessions[0].exercises.map(e=>e.slotId);
                let seq=0;const ui=createTrainingScreenSession(controller,{today:()=> '2026-12-01',
                    clock:()=>({timebaseId:'pair-ui',wallMs:Date.parse('2026-12-01T12:00Z'),elapsedMs:0}),newId:()=> 'pair-ui-'+(++seq)});
                await ui.select('pair-ui');
                const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
                const wait=async(fn,m)=>{const until=performance.now()+20000;while(performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,30));}throw Error(m+' '+host.textContent);};
                const button=t=>[...host.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled);
                const editor=()=>host.querySelector('[data-exercise-pair-editor]');
                const field=t=>[...editor().querySelectorAll('label')].find(l=>l.firstChild?.textContent===t)?.querySelector('select,input');
                const change=(el,v)=>{const proto=el instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,String(v));el.dispatchEvent(new Event(el instanceof HTMLSelectElement?'change':'input',{bubbles:true}));};
                const open=async()=>{const e=await wait(editor,'pair editor');if(!e.open)e.querySelector('summary').click();return e;};
                const review=async(t)=>{(await wait(()=>button(t),t)).click();await wait(()=>host.querySelector('[data-pair-edit-review]'),'pair review');};
                const apply=async(undoLabel='Undo last settings change')=>{(await wait(()=>button('Apply reviewed settings'),'apply')).click();await wait(()=>!host.querySelector('[data-settings-review]')&&button(undoLabel),'pair commit');return store.read();};
                try{
                    root.render(createElement(RewriteTrainingScreen,{session:ui}));
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');await open();
                    change(field('First exercise'),slots[0]);change(field('Second exercise'),slots[1]);
                    await review('Review pair change');
                    check(JSON.stringify(await store.read())===JSON.stringify(baseline),'preview must be read only');
                    let w=await apply(),g=w.plans[0].weeks[0].sessions[0].executionGroups[0];
                    check(g.kind==='ordered_sequence'&&w.plans[0].weeks.every(x=>x.sessions[0].executionGroups?.length===1),'create block group');
                    const pairedSnapshot=JSON.stringify(w.plans[0].weeks.map(x=>x.sessions[0].exercises));
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Home');
                    await review('Unpair exercises');
                    check(JSON.stringify(await store.read())===JSON.stringify(w),'direct workout preview read only');
                    (await wait(()=>button('Cancel review'),'cancel direct removal')).click();
                    check(JSON.stringify(await store.read())===JSON.stringify(w),'direct cancellation unchanged');
                    await review('Unpair exercises');
                    w=await apply('Undo last plan change');
                    check(!w.plans[0].weeks[0].sessions[0].executionGroups?.length&&w.plans[0].weeks[1].sessions[0].executionGroups?.length===1,'direct removal only current workout');
                    check(JSON.stringify(w.plans[0].weeks.map(x=>x.sessions[0].exercises))===pairedSnapshot,'direct removal exact prescriptions');
                    (await wait(()=>button('Undo last plan change'),'undo direct removal')).click();
                    await wait(()=>!button('Undo last plan change'),'direct undo complete');
                    w=await store.read();
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Plan');
                    // Wait for the actual Plan screen before clicking an action
                    // with the same label on the previously rendered Home.
                    await wait(()=>host.querySelector('[data-plan-session] [data-unpair-workout]:not([disabled])'),'Plan pair mounted');
                    await review('Unpair exercises');w=await apply('Undo last plan change');
                    check(!w.plans[0].weeks[0].sessions[0].executionGroups?.length&&w.plans[0].weeks[1].sessions[0].executionGroups?.length===1,'Plan removal only selected workout');
                    (await wait(()=>button('Undo last plan change'),'undo Plan removal')).click();
                    await wait(()=>!button('Undo last plan change'),'Plan undo complete');
                    w=await store.read();
                    await (await import('/rewrite-engine/browser-ui-navigation-pilot.mjs')).navigateTrainingPage(document,'Program');
                    await open();change(field('Pair'),g.id);
                    await wait(()=>field('First exercise')?.value===slots[0],'loaded pair');
                    change(field('First exercise'),slots[1]);change(field('Second exercise'),slots[0]);
                    await review('Review pair change');w=await apply();
                    check(JSON.stringify(w.plans[0].weeks[0].sessions[0].executionGroups[0].optionIds)===JSON.stringify([...slots].reverse()),'reverse');
                    await open();change(field('Pair'),g.id);await wait(()=>field('First exercise')?.value===slots[1],'loaded reversed pair');
                    change(field('Execution'),'superset');await review('Review pair change');w=await apply();
                    check(w.plans[0].weeks[0].sessions[0].executionGroups[0].kind==='superset','convert');
                    await open();change(field('Pair'),g.id);change(field('Scope'),'week');await review('Review unpair');w=await apply();
                    check(w.plans[0].weeks.filter(x=>x.sessions[0].executionGroups?.length).length===1,'one week only');
                    (await wait(()=>button('Undo last settings change'),'undo')).click();
                    await wait(()=>!button('Undo last settings change'),'undo complete');
                    w=await store.read();check(w.plans[0].weeks.every(x=>x.sessions[0].executionGroups[0].kind==='superset'),'undo restores group');
                    check(w.plans[0].weeks.every(x=>x.audit.workingSets===8),'unchanged working sets');
                    return {created:true,reversed:true,converted:true,weekOnly:true,directHomeUnpair:true,directPlanUnpair:true,cancelUnchanged:true,exactPrescriptions:true,undo:true,sets:w.plans[0].weeks.map(x=>x.audit.workingSets)};
                }finally{root.unmount();host.remove();store.close();await owner.release();}
            });
            console.log('MANUAL_PAIR_EDITOR_BROWSER',JSON.stringify(result));
        }finally{await context.close();}
    }
}finally{await browser?.close();await new Promise(r=>server.close(r));}
