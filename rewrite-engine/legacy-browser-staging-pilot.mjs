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
    for(const percentage of [false,true]){
    const context=await browser.createBrowserContext();
    const page=await context.newPage();
    await page.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
    const initial=await page.evaluate(async(percentage)=>{
        const api=await import('/modules/engine-api.js');
        const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
        const {createAppStorageOwnership}=await import('/modules/app-storage-ownership.js');
        const {captureLegacyAppSource}=await import('/rewrite-engine/legacy-app-source.mjs');
        const {deriveLegacyMigrationContract}=await import('/rewrite-engine/legacy-migration-contract.mjs');
        const {reviewLegacyMigrationScope}=await import('/rewrite-engine/legacy-migration-scope.mjs');
        const {shellDayForWeek}=await import('/modules/next-engine/shell-projection.js');
        const {resolveLoadingMode}=await import('/modules/next-engine/loading.js');
        const {reviewLegacyStage,commitLegacyStage}=await import('/rewrite-engine/legacy-migration-staging.mjs');
        const {openLegacyBrowserStagingStore,LEGACY_STAGE_KEY}=await import('/rewrite-engine/legacy-browser-staging.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const check=(v,m)=>{if(!v)throw Error(m);};
        const owner=createAppStorageOwnership(navigator.locks);
        await owner.acquire();
        try{
            const generated=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                config:{...config,goal:percentage?'both':'hypertrophy',weeks:percentage?4:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                makeId:ids(percentage?'browser-percentage':'browser-legacy')});
            const p=generated.program;
            if(percentage){p.config.percentScheme='531';p.trainingMaxUnit='lb';
                p.trainingMax=Object.fromEntries(p.days.map(d=>[d.exercises[d.primaryIndex],200]));}
            const raw=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[p],
                cycles:[],history:[],custom:[],drafts:{},pinnedId:p.id,unit:'lb',warmupCard:false});
            localStorage.setItem('wpb:v1',raw);
            const sourceReview=await captureLegacyAppSource(localStorage,{sourceId:p.id,kind:'program',baseCatalog:api.EXERCISES});
            check(sourceReview.status==='legacy_app_source_ready',JSON.stringify(sourceReview.detail));
            const {capture,source,cursor}=sourceReview.packet;
            const scope=await reviewLegacyMigrationScope(capture,source.input,{currentWeekIndex:cursor.weekIndex});
            check(scope.status==='legacy_migration_scope_review',JSON.stringify(scope));
            const bindings=[];
            if(percentage)for(const w of scope.proposal.eligible){
                for(const s of capture.packet.weeks[w.absoluteWeek-1].sessions){
                    const day=shellDayForWeek(p,p.days.find(d=>d.id===s.dayId),w.weekIndex);
                    const row=s.exercises[day.primaryIndex],saved=p.nextEngine.request;
                    const settings=saved.schedule.days.find(d=>d.day===s.sourceDay);
                    const loadingMode=saved.equipment.loading?.exerciseOverrides?.[row.exerciseId]?.mode??
                        p.nextEngine.displayLoadingModes?.[row.exerciseId]??
                        resolveLoadingMode(row.exerciseId,settings.equipmentOverride??saved.equipment.available,saved.equipment.loading);
                    bindings.push({absoluteWeek:w.absoluteWeek,dayId:s.dayId,slotId:row.slotId,
                        equipment:{gymId:'browser-gym',machineInstanceId:'browser-'+row.exerciseId,attachmentId:'none',loadingMode},
                        inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}});
                }
            }
            const derived=await deriveLegacyMigrationContract(capture,source.input,{currentWeekIndex:cursor.weekIndex,
                newPlanId:'browser-migrated',targetPolicyVersion:'rewrite-v1',engineRirResolution:'upper',
                preferences:{includeWarmups:percentage,split:p.config.split},...(percentage?{percentageBindings:bindings}:{})});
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
            const plan=stage.candidate.plan;
            const totalSets=plan.weeks.reduce((n,w)=>n+w.audit.workingSets,0);
            const sourceSets=scope.proposal.eligible.reduce((n,w)=>n+w.workingSets,0);
            const references=plan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.filter(e=>e.prescription.legacyPercentageReference)));
            check(totalSets===sourceSets,'staged working volume mismatch');
            check(!percentage||(plan.legacyPercentageMigration?.activationBlocked===true&&references.length===bindings.length&&references.length>0),'missing inactive percentage references');
            return {percentage,sourceId:p.id,raw,stageFingerprint:await fingerprint(stage),stageBytes:persisted.length,
                workingSets:plan.weeks[0].audit.workingSets,totalSets,sourceSets,percentageReferences:references.length,race:race.map(x=>x.status)};
        }finally{owner.release();}
    },percentage);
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
    if(!percentage)assert.equal(initial.workingSets,71);
    else assert.ok(initial.percentageReferences>0);
    assert.equal(initial.totalSets,initial.sourceSets);
    assert.equal(reopened.revision,2);
    assert.equal(reopened.journal,2);
    assert.equal(reopened.originalUnchanged,true);
    console.log('LEGACY_MOBILE_STAGING',JSON.stringify({...initial,raw:undefined,...reopened}));
    await context.close();
    }
}finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
}
