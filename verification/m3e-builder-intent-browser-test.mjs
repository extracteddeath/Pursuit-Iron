// Exercise the real definitive Builder adapter and engine normalizer in an isolated browser.
// Rejected program types must not be silently substituted by a fixed hypertrophy plan.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('.');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
    try{
        const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
        const file=resolve(root,'.'+pathname),rel=relative(root,file);
        if(req.method!=='GET'||rel.startsWith('..')||!rel){res.writeHead(404).end();return;}
        const b=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(b);
    }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const page=await browser.newPage();await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    const origin='http://127.0.0.1:'+server.address().port;
    await page.goto(origin+'/ui-next/dev.html?empty&today=2026-12-15',{waitUntil:'load'});
    await page.waitForFunction(()=>document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx,{timeout:120000});

    const openBuilder=async()=>{
        await page.evaluate(()=>__nx.go('Builder'));
        await page.waitForSelector('[aria-label="Close builder"]');
    };
    const button=async label=>{
        await page.waitForFunction(t=>[...document.querySelectorAll('button')].some(b=>b.textContent===t),{},label);
        await page.evaluate(t=>[...document.querySelectorAll('button')].find(b=>b.textContent===t).click(),label);
    };
    const intent=()=>page.evaluate(async()=>structuredClone((await import('/ui-next/models/builder-draft.mjs')).builderDraft.state));
    const beforeDiscard=await page.evaluate(async()=>JSON.stringify(await __dev.store.read()));
    await openBuilder();
    const seed=(await intent()).selectionSeed;
    await page.evaluate(()=>__nx.go('BuilderAdvanced'));
    await button('Back to review');
    await page.waitForSelector('[aria-label="Close builder"]');
    assert.equal((await intent()).selectionSeed,seed);
    await page.click('[aria-label="Close builder"]');
    await button('Keep draft');
    await page.waitForFunction(()=>!document.querySelector('[aria-label="Close builder"]'));
    await openBuilder();
    assert.equal((await intent()).selectionSeed,seed);
    await page.evaluate(async()=>{
        const {builderDraft}=await import('/ui-next/models/builder-draft.mjs');
        builderDraft.liftSwaps=[{dayId:'d1',slotId:'d1:missing',exerciseId:'leg_press'}];
    });
    await page.click('[aria-label="Close builder"]');
    await button('Discard draft');
    await page.waitForFunction(()=>!document.querySelector('[aria-label="Close builder"]'));
    await openBuilder();
    assert.notEqual((await intent()).selectionSeed,seed);
    assert.equal((await intent()).step,0);
    assert.equal(await page.evaluate(async()=>(await import('/ui-next/models/builder-draft.mjs')).builderDraft.liftSwaps),undefined);
    assert.equal(await page.evaluate(async()=>JSON.stringify(await __dev.store.read())),beforeDiscard);
    const swapProof=await page.evaluate(async()=>{
        const {BuilderAdapter}=await import('/ui-next/adapters/Builder.js');
        const {builderDraft}=await import('/ui-next/models/builder-draft.mjs');
        const s=__dev.session, before=JSON.stringify(await __dev.store.read());
        const a=new BuilderAdapter({session:s,screen:await s.read(),refresh:()=>s.read(),go:()=>{},params:{fresh:true}});
        a.edit({kind:0,splitPicked:true,split:'upper_lower',days:4,len:90});
        await a.review();
        if(!a.state.shown)throw Error('Initial review: '+a.state.msg);
        let valid;
        for(const day of a.state.shown.weeks[0].sessions){
            for(const row of day.exercises){
                const pick={...row,dayId:day.dayId};
                await a.openLift(pick);
                const option=a.state.options?.[0];
                if(!option)continue;
                await a.swapTo(pick,option.exerciseId);
                if(!a.swapsReady())throw Error(JSON.stringify(a.state.swapResults));
                valid=builderDraft.liftSwaps[0];break;
            }
            if(valid)break;
        }
        if(!valid)throw Error('No swappable lift');
        builderDraft.liftSwaps=[valid,...['missing-a','missing-b'].map(slotId=>({...valid,slotId}))];
        await a.review();
        const flags=a.state.swapResults.map(q=>q.kept);
        await a.create();
        const blocked=JSON.stringify(await __dev.store.read())===before;
        builderDraft.liftSwaps=[valid];
        await a.review();
        const plan=a.state.shown;
        await a.create();
        const saved=(await s.read()).view?.plan;
        a.unmount();
        return {flags,blocked,agreed:!!plan&&JSON.stringify(saved)===JSON.stringify(plan),id:saved?.id};
    });
    assert.deepEqual(swapProof.flags,[true,false,false]);
    assert.equal(swapProof.blocked,true);
    assert.equal(swapProof.agreed,true);
    console.log('BUILDER_SWAP_COMMIT',JSON.stringify(swapProof));
    const report=await page.evaluate(async()=>{
        const {BuilderAdapter}=await import('/ui-next/adapters/Builder.js');
        const {builderDraft}=await import('/ui-next/models/builder-draft.mjs');
        const {normalizeBuilderChoices}=await import('/rewrite-engine/browser-builder-choices.mjs');
        const d=globalThis.__dev,s=d.session;
        const before=JSON.stringify(await d.store.read());
        const a=new BuilderAdapter({session:s,screen:await s.read(),params:{fresh:true}});
        const results=[];
        for(const [kind,operation] of [[2,'create_continuous'],[1,'create_cycle']]){
            a.edit({kind,goal:0,split:'upper_lower',days:4});
            builderDraft.adv={...builderDraft.adv,weeklyVolumeRamp:'flat'};
            const q=a.choices(),n=normalizeBuilderChoices(q);
            await a.review();
            results.push({selected:operation,actual:q.operation,phaseCount:q.phases.length,
                status:n.status,reason:n.reason,review:a.state.review,message:a.state.msg,kind:a.state.kind});
        }
        a.edit({kind:0,goal:0,split:'upper_lower',days:4});
        const fixed=a.choices(),valid=normalizeBuilderChoices(fixed);
        a.unmount();
        return {results,control:{operation:fixed.operation,status:valid.status},
            unchanged:before===JSON.stringify(await d.store.read())};
    });
    assert.equal(report.unchanged,true);
    assert.equal(report.control.operation,'create_program');
    assert.equal(report.control.status,'builder_ready');
    for(const r of report.results){
        assert.equal(r.actual,r.selected);
        assert.notEqual(r.status,'builder_ready');
        assert.equal(r.review,null);
        assert.ok(r.message);
    }
    assert.equal(report.results[1].phaseCount,2);
    console.log('M3E_BUILDER_INTENT',JSON.stringify(report));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
