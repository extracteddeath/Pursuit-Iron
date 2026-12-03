import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';

const root=resolve('.');
const server=createServer(async(req,res)=>{
    try{
        const path=new URL(req.url,'http://127.0.0.1').pathname;
        if(path==='/'){
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
            res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Isolated migration browser acceptance</title>');
            return;
        }
        const file=resolve(root,'.'+decodeURIComponent(path));
        if(!file.startsWith(root+sep))throw Error('path');
        const body=await readFile(file);
        res.writeHead(200,{'Content-Type':['.js','.mjs'].includes(extname(file))?'text/javascript; charset=utf-8':'application/json','Cache-Control':'no-store'});
        res.end(body);
    }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
        headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const page=await browser.newPage();
    await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
    const initial=await page.evaluate(async()=>{
        const api=await import('/modules/engine-api.js');
        const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
        const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
        const {captureLegacyAppSource}=await import('/rewrite-engine/legacy-app-source.mjs');
        const {deriveLegacyMigrationContract}=await import('/rewrite-engine/legacy-migration-contract.mjs');
        const {reviewLegacyStage,commitLegacyStage}=await import('/rewrite-engine/legacy-migration-staging.mjs');
        const {openLegacyBrowserStagingStore,LEGACY_STAGE_KEY}=await import('/rewrite-engine/legacy-browser-staging.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const check=(v,m)=>{if(!v)throw Error(m);};
        const owner=createAppStorageOwnership(navigator.locks);
        await owner.acquire();
        try{
            const generated=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                makeId:ids('browser-legacy')});
            const p=generated.program,raw=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[p],
                cycles:[],history:[],custom:[],drafts:{},pinnedId:p.id,unit:'lb',warmupCard:false});
            localStorage.setItem('wpb:v1',raw);
            const sourceReview=await captureLegacyAppSource(localStorage,{sourceId:p.id,kind:'program',baseCatalog:api.EXERCISES});
            check(sourceReview.status==='legacy_app_source_ready',JSON.stringify(sourceReview.detail));
            const {capture,source,cursor}=sourceReview.packet;
            const derived=await deriveLegacyMigrationContract(capture,source.input,{currentWeekIndex:cursor.weekIndex,
                newPlanId:'browser-migrated',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
                preferences:{includeWarmups:false,split:p.config.split}});
            check(derived.status==='legacy_contract_ready',JSON.stringify(derived.detail));
            const args={storage:localStorage,locks:navigator.locks,ownership:owner,sourceReview};
            const a=await openLegacyBrowserStagingStore(args),b=await openLegacyBrowserStagingStore(args);
            const request={expectedWorkspaceRevision:0,sourceId:p.id,stageId:'mobile-stage',candidate:derived.contract};
            const r=await reviewLegacyStage(await a.read(),request);
            check(r.status==='legacy_stage_review',JSON.stringify(r));
            const approve={accepted:true,fingerprint:r.approvalFingerprint};
            const race=await Promise.all([commitLegacyStage(a,request,r,approve,'mobile-a'),commitLegacyStage(b,request,r,approve,'mobile-b')]);
            check(race.filter(x=>x.status==='legacy_stage_committed').length===1,JSON.stringify(race.map(x=>[x.status,x.reason])));
            const reopened=await a.read(),stage=reopened.legacyMigrationStaging[0];
            check(reopened.revision===1&&reopened.legacyMigrationStaging.length===1&&reopened.plans.length===0,'stage scope');
            check(localStorage.getItem('wpb:v1')===raw&&!localStorage.getItem('wpb:live'),'original store changed');
            const persisted=localStorage.getItem(LEGACY_STAGE_KEY);
            // Simulate the legacy app saving a newer snapshot: the
            // staging adapter must refuse, not overwrite or reset.
            localStorage.setItem('wpb:v1',JSON.stringify({...JSON.parse(raw),savedAt:1001}));
            let stale=false;try{await a.read();}catch(e){stale=e.code==='LEGACY_APP_SOURCE_STALE';}
            check(stale&&localStorage.getItem(LEGACY_STAGE_KEY)===persisted,'stale source not protected');
            localStorage.setItem('wpb:v1',raw);
            return {sourceId:p.id,raw,stageFingerprint:await fingerprint(stage),stageBytes:persisted.length,
                workingSets:stage.candidate.plan.weeks[0].audit.workingSets,race:race.map(x=>x.status)};
        }finally{owner.release();}
    });
    await page.reload({waitUntil:'load'});
    const reopened=await page.evaluate(async(initial)=>{
        const api=await import('/modules/engine-api.js');
        const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
        const {captureLegacyAppSource}=await import('/rewrite-engine/legacy-app-source.mjs');
        const {discardLegacyStage}=await import('/rewrite-engine/legacy-migration-staging.mjs');
        const {openLegacyBrowserStagingStore,LEGACY_STAGE_KEY}=await import('/rewrite-engine/legacy-browser-staging.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
        try{
            const sourceReview=await captureLegacyAppSource(localStorage,{sourceId:initial.sourceId,kind:'program',baseCatalog:api.EXERCISES});
            const store=await openLegacyBrowserStagingStore({storage:localStorage,locks:navigator.locks,ownership:owner,sourceReview});
            const w=await store.read(),stage=w.legacyMigrationStaging[0];
            if(w.revision!==1||await fingerprint(stage)!==initial.stageFingerprint)throw Error('cold reload mismatch');
            const discard=await discardLegacyStage(store,{accepted:true,stageId:stage.id,operationId:'mobile-discard',
                expectedWorkspaceRevision:w.revision,stageFingerprint:initial.stageFingerprint});
            if(discard.status!=='legacy_stage_discarded')throw Error(JSON.stringify(discard));
            const after=await store.read();
            if(localStorage.getItem('wpb:v1')!==initial.raw||after.plans.length||after.legacyMigrationStaging.length)throw Error('discard changed original');
            return {revision:after.revision,journal:after.legacyMigrationJournal.length,stageCount:after.legacyMigrationStaging.length,
                originalUnchanged:true,stageBytes:localStorage.getItem(LEGACY_STAGE_KEY).length};
        }finally{owner.release();}
    },initial);
    assert.equal(initial.workingSets,71);
    assert.equal(reopened.revision,2);
    assert.equal(reopened.journal,2);
    assert.equal(reopened.originalUnchanged,true);
    console.log('LEGACY_MOBILE_STAGING',JSON.stringify({...initial,raw:undefined,...reopened}));
}finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
}
