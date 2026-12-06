import assert from 'node:assert/strict';
import {createServer as createHttpServer} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {createHash,X509Certificate} from 'node:crypto';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';

const root=resolve('.');
const packageDir=process.env.ENGINE_REHEARSAL_DIR;
const packaged=typeof packageDir==='string'&&packageDir.length>0;
let site=root,tls,certificatePin,incumbentSite;
const incumbentRevision='3683606017934aa792079d7cbe7c39689f2fc7d5';
if(packaged){
    // Reverify before serving any executable bytes. The package digest and
    // revision arrive from the separately authenticated CI step, not site/.
    execFileSync(process.execPath,['scripts/engine-rehearsal-package.mjs','verify',packageDir,
        process.env.PACKAGE_DIGEST??'',process.env.PACKAGE_REVISION??''],{stdio:'inherit'});
    site=resolve(packageDir,'site');
    tls={key:await readFile(process.env.REHEARSAL_TLS_KEY),cert:await readFile(process.env.REHEARSAL_TLS_CERT)};
    certificatePin=createHash('sha256').update(new X509Certificate(tls.cert).publicKey.export({type:'spki',format:'der'})).digest('base64');
    if(process.env.INCUMBENT_REHEARSAL_DIR){
        incumbentSite=resolve(process.env.INCUMBENT_REHEARSAL_DIR);
        assert.equal(execFileSync('git',['-C',incumbentSite,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),incumbentRevision);
        const manifest=JSON.parse(await readFile(resolve(incumbentSite,'RELEASE_MANIFEST.json'),'utf8'));
        assert.equal(manifest.build,1098);
        for(const [file,digest] of [...Object.entries(manifest.runtimeFiles),...Object.entries(manifest.uiFiles)]){
            const actual=createHash('sha256').update(await readFile(resolve(incumbentSite,file))).digest('hex');
            assert.equal(actual,digest,'incumbent manifest: '+file);
        }
    }
}
const verifyStartup=true;
let startupNetworkBlocked=false;
const handler=async(req,res)=>{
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
        const incumbent=pathname.startsWith('/incumbent/');
        if(incumbent&&!incumbentSite)throw Error('INCUMBENT_REHEARSAL_NOT_CONFIGURED');
        const path=startup?pathname.slice('/startup'.length):incumbent?pathname.slice('/incumbent'.length):pathname;
        if(path==='/'){
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
            res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Isolated migration browser acceptance</title><script type="importmap">{"imports":{"react":"/vendor/react.js","react/jsx-runtime":"/vendor/react-jsx-runtime.js","react-dom/client":"/vendor/react-dom-client.js","lucide-react":"/vendor/lucide-react.js"}}</script>');
            return;
        }
        // In package mode all application and engine bytes are from the
        // verified archive. The single test fixture is not an app module.
        const base=incumbent?incumbentSite:path==='/verification/m265-generation-fixture.mjs'&&!startup?root:site;
        const file=resolve(base,'.'+decodeURIComponent(path));
        if(!file.startsWith(base+sep))throw Error('path');
        const body=await readFile(file);
        const types={'.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
            '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png',
            '.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
        res.writeHead(200,{'Content-Type':types[extname(file)]??'application/json','Cache-Control':'no-store'});
        res.end(body);
    }catch(error){
        if(packaged)console.error('REHEARSAL_ASSET_UNAVAILABLE',JSON.stringify({url:req.url,reason:error?.code??error?.message}));
        res.writeHead(404);res.end();
    }
};
const server=packaged?createHttpsServer(tls,handler):createHttpServer(handler);
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
// Real incumbent export/restore uses separate browser contexts. Both app
// builds are served on the same isolated HTTPS origin under distinct SW
// scopes. The restored source is never rewritten by the verification code.
async function verifyIncumbentBackupRestore(browser,origin,fixtureRaw){
    const donor=await browser.createBrowserContext(),target=await browser.createBrowserContext();
    const temp=await mkdtemp(resolve(tmpdir(),'pursuit-incumbent-restore-'));
    try{
        const source=JSON.parse(fixtureRaw),fixed=source.saved.find(p=>p.id===source.pinnedId);
        assert.ok(fixed);
        const makePage=async(context,raw)=>{
            const p=await context.newPage();
            await p.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
            await p.goto(origin+'/',{waitUntil:'load'});
            await p.evaluate(value=>localStorage.setItem('wpb:v1',JSON.stringify(value)),{
                ...raw,unitChosen:true,experience:'advanced',seenIntro:999,seenIntroV:999,seenWhatsNew:999
            });
            await p.goto(origin+'/incumbent/index.html',{waitUntil:'load'});
            await p.waitForSelector('[data-tab="profile"]',{visible:true,timeout:30000});
            return p;
        };
        const click=async(p,label)=>{
            await p.waitForFunction(label=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===label&&!b.disabled),{timeout:30000},label);
            await p.evaluate(label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label&&!b.disabled).click(),label);
        };
        const openBackup=async(p)=>{
            await p.click('[data-tab="profile"]');
            await p.waitForFunction(()=>[...document.querySelectorAll('.wpb-you-settings-row')].some(b=>b.textContent.includes('Data & backup')),{timeout:30000});
            await p.evaluate(()=>[...document.querySelectorAll('.wpb-you-settings-row')].find(b=>b.textContent.includes('Data & backup')).click());
            await p.waitForSelector('[aria-label="Backup and restore"]',{visible:true,timeout:30000});
        };
        const donorPage=await makePage(donor,source);
        const restoredPage=await makePage(target,{...source,saved:[fixed],cycles:[],history:[],pinnedId:fixed.id});
        await openBackup(donorPage);await click(donorPage,'Save backup');
        const exportField='textarea[aria-label="Backup or CSV text to copy"]';
        await donorPage.waitForSelector(exportField,{visible:true,timeout:30000});
        const backup=await donorPage.$eval(exportField,e=>e.value),original=JSON.parse(backup);
        assert.equal(original.saved.length,source.saved.length,'incumbent export retained all fixture plans');
        assert.equal(original.cycles.length,source.cycles.length,'incumbent export retained both fixture cycles');
        assert.deepEqual(original.history.map(r=>r.id),source.history.map(r=>r.id),'incumbent export retained original record IDs');
        const file=resolve(temp,'incumbent-backup.json');await writeFile(file,backup);
        await openBackup(restoredPage);await click(restoredPage,'Restore backup');
        const picker=await restoredPage.waitForSelector('input[aria-label="Choose a backup file or a Strong or Hevy CSV export"]',{timeout:30000});
        await picker.uploadFile(file);await click(restoredPage,'Confirm restore');
        await restoredPage.waitForSelector('.wpb-backup-import-status[data-ok="true"]',{visible:true,timeout:30000});
        await restoredPage.waitForFunction(ids=>{
            const s=JSON.parse(localStorage.getItem('wpb:v1'));
            return ids.saved.every(id=>s.saved.some(p=>p.id===id))&&ids.cycles.every(id=>s.cycles.some(c=>c.id===id))&&
                ids.history.every(id=>s.history.some(r=>r.id===id));
        },{timeout:30000},{saved:original.saved.map(p=>p.id),cycles:original.cycles.map(c=>c.id),history:original.history.map(r=>r.id)});
        // Wait for the actual persisted result, not just the React preview.
        const raw=await restoredPage.evaluate(()=>localStorage.getItem('wpb:v1'));
        const saved=JSON.parse(raw),ordered=xs=>xs.map(x=>x.id).sort();
        assert.deepEqual(ordered(saved.saved),ordered(original.saved));
        assert.deepEqual(ordered(saved.cycles),ordered(original.cycles));
        assert.deepEqual(ordered(saved.history),ordered(original.history));
        assert.equal(await restoredPage.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
        console.log('INCUMBENT_1098_BACKUP_RESTORED',JSON.stringify({build:1098,revision:incumbentRevision,
            saved: saved.saved.length,cycles:saved.cycles.length,history:saved.history.length,fixtureBackup:true}));
        // Open the actual candidate exclusive inventory on the restored
        // origin. No storage reseeding, authority clearing or fake restore.
        await restoredPage.goto(origin+'/startup/index.html#engine-transfer-review',{waitUntil:'load'});
        await restoredPage.waitForSelector('[data-exclusive-transfer-review]',{visible:true,timeout:30000});
        await click(restoredPage,'Review saved training');
        await restoredPage.waitForFunction(()=>document.body.textContent.includes('3 saved training sources · 1 history records'),{timeout:30000});
        const review=await restoredPage.evaluate(()=>({raw:localStorage.getItem('wpb:v1'),fence:localStorage.getItem('wpb:engine-authority-v1'),
            active:document.querySelector('[data-transfer-active-source]')?.textContent??null}));
        assert.equal(review.raw,raw,'restored source is unchanged by candidate inventory');
        assert.equal(review.fence,null);
        assert.ok(review.active,'active program is identified');
        console.log('INCUMBENT_1098_RESTORED_UPGRADE_INVENTORY',JSON.stringify({sources:3,history:1,sourceUnchanged:true,
            activeIdentified:true,authorityUnchanged:true,packageDigest:process.env.PACKAGE_DIGEST}));
    }finally{
        await donor.close();await target.close();await rm(temp,{recursive:true,force:true});
    }
}
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
        headless:true,protocolTimeout:600000,args:['--no-sandbox','--disable-dev-shm-usage',
            ...(certificatePin?['--ignore-certificate-errors-spki-list='+certificatePin]:[])]});
    const context=await browser.createBrowserContext(),page=await context.newPage();
    try{
        await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
        const origin=(packaged?'https':'http')+'://127.0.0.1:'+server.address().port;
        await page.goto(origin+'/',{waitUntil:'load'});
        if(packaged){
            const boundary=await page.evaluate(async()=>({origin:location.origin,secure:isSecureContext,
                sourceEmpty:localStorage.getItem('wpb:v1')===null,authorityEmpty:localStorage.getItem('wpb:engine-authority-v1')===null,
                databases:(await indexedDB.databases()).length}));
            assert.deepEqual(boundary,{origin,secure:true,sourceEmpty:true,authorityEmpty:true,databases:0});
            console.log('ENGINE_HTTPS_REHEARSAL_BOUNDARY',JSON.stringify({...boundary,packageDigest:process.env.PACKAGE_DIGEST,revision:process.env.PACKAGE_REVISION}));
        }
        page.on('console',m=>{if(m.text().startsWith('UNCHANGED_AUTO_COACH'))console.log(m.text());});
        const evidence=await page.evaluate(async()=>{
            const api=await import('/modules/engine-api.js');
            const {config,ids}=await import('/verification/m265-generation-fixture.mjs');
            const {reviewAutoCoachUnchangedRequest}=await import('/modules/next-engine/cycle-runtime-adapter.js');
            const {createAppStorageOwnership,inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
            const {openBrowserWorkspaceStore}=await import('/rewrite-engine/browser-workspace-store.mjs');
            const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
            const {reviewInitialLegacyTransfer,reviewInitialTransferProgramming}=await import('/rewrite-engine/legacy-app-source.mjs');
            const {reviewInitialContinuousSource}=await import('/rewrite-engine/legacy-continuous-transfer.mjs');
            const {reviewInitialTransferContinuity,reviewInitialTransferAssembly}=await import('/rewrite-engine/legacy-library-stage.mjs');
            const {resolveBrowserEngineAuthority}=await import('/rewrite-engine/browser-engine-authority.mjs');
            const {continuousPreset}=await import('/rewrite-engine/continuous-policy.mjs');
            const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
            const {calendarToday}=await import('/rewrite-engine/training-calendar.mjs');
            const check=(v,m)=>{if(!v)throw Error(m);};
            const concise=r=>({status:r.status,reason:r.reason,detail:r.detail});
            const built=api.generateNextCycleForShell({legacyExercises:api.EXERCISES,seed:7010,templateId:'auto_coach',
                config:{...config,goal:'hypertrophy',split:'ulppl',days:5,session:'s120',equipment:[...config.equipment,'inclinebench'],noSupersets:true,noBodyweight:true,progressionStyle:'double'},
                adaptTrainingSplit:false,makeId:ids('unchanged-coach')});
            const fixed=api.generateNextProgramForShell({legacyExercises:api.EXERCISES,seed:7010,
                config:{...config,goal:'hypertrophy',weeks:2,deload:false,progressionStyle:'double',noSupersets:true,noBodyweight:true},
                makeId:ids('fixed-current')}).program;
            // A third source is completed and must stay in the archive,
            // not appear in Home/Plan or interfere with renewal authority.
            const finished=api.generateNextCycleForShell({legacyExercises:api.EXERCISES,seed:7010,templateId:'custom',
                blocks:[{phase:'hypertrophy_accumulation',weeks:4},{phase:'strength_accumulation',weeks:3}],
                config:{...config,split:'ulppl',days:5,session:'s90',noSupersets:true},
                adaptBetweenBlocks:false,adaptTrainingSplit:false,makeId:ids('completed-cycle-archive-browser')});
            const archivedCycle={...finished.cycle,done:true,activeBlock:finished.blocks.length-1,name:'Completed archive fixture'};
            const archivedDay=finished.blocks[0].days[0];
            const archivedRecord={id:'completed-archive-browser-session',programId:finished.blocks[0].id,dayId:archivedDay.id,weekIndex:1,date:1000,unit:'lb',
                perf:{[archivedDay.exercises[0]]:{sets:[{done:true,w:40,r:10}]}}};
            const raw=JSON.stringify({v:api.STORE_VERSION,savedAt:1000,saved:[fixed,...built.blocks,...finished.blocks],cycles:[built.cycle,archivedCycle],
                history:[archivedRecord],custom:[],drafts:{},pinnedId:fixed.id,unit:'lb',warmupCard:false});
            localStorage.setItem('wpb:v1',raw);
            const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
            const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
            let store;
            try{
                const source=reviewAutoCoachUnchangedRequest(built.cycle);
                check(built.cycle.nextEngineCycle.pendingPreferences===undefined,'no synthetic queued edit');
                const inventory=await reviewInitialLegacyTransfer(localStorage,{ownership:owner});
                check(inventory.status==='initial_transfer_inventory_ready'&&inventory.sources.find(s=>s.current)?.id===fixed.id,JSON.stringify(concise(inventory)));
                const common={currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:false,manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',techniqueMigrationMode:'reviewed_replacement'};
                const q={kind:'cycle',sourceId:built.cycle.id,...common,configuration:continuousPreset('auto_coach',{volume:true,deload:true,exercises:true,phase:true,split:false,frequency:false}).configuration};
                const args={ownership:owner,baseCatalog:api.EXERCISES,inventoryFingerprint:inventory.inventoryFingerprint};
                const preview=await reviewInitialContinuousSource(localStorage,{...args,...q});
                check(preview.status==='initial_continuous_source_review'&&preview.unchangedRenewal&&preview.queuedPreferences===null&&preview.queuedTranslationOptions?.unchanged,JSON.stringify(concise(preview)));
                check(preview.queuedTranslationOptions.defaults.split==='ulppl'&&
                    preview.queuedTranslationOptions.defaults.volumeApproach===undefined,
                    'exact split prefill; ambiguous standard volume remains a choice');
                console.log('UNCHANGED_AUTO_COACH_SAVED_DEFAULTS',JSON.stringify(preview.queuedTranslationOptions.defaults));
                const queuedRenewalChoices={split:'ulppl',volumeApproach:'balanced',strengthStyle:'straight_curve',allowTricepsOnLower:true,phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
                const translated=await reviewInitialContinuousSource(localStorage,{...args,...q,queuedRenewalChoices});
                check(translated.status==='initial_continuous_source_review'&&translated.queuedRenewalReview?.status==='queued_renewal_review',JSON.stringify({status:translated.status,reason:translated.reason,detail:translated.detail,renewal:translated.queuedRenewalReview}).slice(0,4000));
                check(inventory.sources.find(s=>s.id===archivedCycle.id)?.completedArchiveReady===true,'completed inactive source preselection');
                const choices=[{kind:'program',sourceId:fixed.id,disposition:'migrate_suffix',...common},
                    {...q,disposition:'migrate_continuous_rehearsal',acceptInactiveSourceArchive:true,queuedRenewalChoices},
                    {kind:'cycle',sourceId:archivedCycle.id,disposition:'archive_completed_cycle'}];
                const intent={inventoryFingerprint:inventory.inventoryFingerprint,choices,baseCatalog:api.EXERCISES};
                const programming=await reviewInitialTransferProgramming(localStorage,{...intent,ownership:owner});
                check(programming.status==='initial_transfer_programming_review'&&programming.unresolvedSources===0,JSON.stringify(concise(programming)));
                const today='2026-12-01',calendarRequest={...intent,today,programmingFingerprint:programming.reviewFingerprint,
                    sourceCalendars:choices.filter(c=>c.disposition!=='archive_completed_cycle').map(c=>({kind:c.kind,sourceId:c.sourceId,mode:'flexible'}))};
                const continuity=await reviewInitialTransferContinuity(localStorage,{...calendarRequest,ownership:owner});
                check(continuity.status==='initial_transfer_continuity_review',JSON.stringify(concise(continuity)));
                const assemblyRequest={...calendarRequest,continuityFingerprint:continuity.reviewFingerprint,operationId:'unchanged-assembly',settings:{gym:null,injuries:false,profile:null}};
                const assembly=await reviewInitialTransferAssembly(localStorage,{...assemblyRequest,ownership:owner});
                check(assembly.status==='initial_transfer_assembly_review',JSON.stringify(concise(assembly)));
                store=await open();
                const saved=await store.initializeReviewedTransfer({storage:localStorage,request:assemblyRequest,review:assembly,approval:{accepted:true,fingerprint:assembly.approvalFingerprint}});
                check(saved.status==='initial_transfer_saved',JSON.stringify(concise(saved)));
                const initial=await store.read(),initialHash=await fingerprint(initial);
                check(initial.plans.length===2&&initial.legacyLibraryMaterialization.selectedPlanId===assembly.proposal.selectedPlanId,'both sources and selected fixed plan retained');
                store.close();store=null;await owner.release();
                // Use the actual production startup and rendered confirmation,
                // rather than directly calling the handoff transaction.
                const frame=document.createElement('iframe');
                frame.style.cssText='width:393px;height:852px;border:0';
                frame.src='/startup/index.html#engine-transfer-review';document.body.append(frame);
                try{
                    const wait=async(fn,description)=>{
                        const until=performance.now()+45000;
                        while(performance.now()<until){
                            const doc=frame.contentDocument,value=doc&&fn(doc);
                            if(value)return value;
                            await new Promise(r=>setTimeout(r,30));
                        }
                        throw Error(description+': '+frame.contentDocument?.body?.textContent?.slice(-2500));
                    };
                    const button=(doc,title,scope='button')=>[...doc.querySelectorAll(scope)].find(b=>b.textContent.trim()===title&&!b.disabled);
                    const click=async(title,scope)=>(await wait(doc=>button(doc,title,scope),title)).click();
                    const review=await wait(doc=>doc.querySelector('[data-initial-activation-review]'),'automatic activation preview');
                    check(review.textContent.includes('Current plan:')&&review.textContent.includes('Next workout:')&&review.textContent.includes('2 training plans'),'named summary and exact library count');
                    check(localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null&&localStorage.getItem('wpb:v1')===raw&&
                        await fingerprint(await inspectExistingEngineWorkspace(indexedDB))===initialHash,'automatic activation review is read-only');
                    await click('Cancel activation review');
                    await wait(doc=>!doc.querySelector('[data-initial-activation-review]'),'cancel activation');
                    check(localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null&&
                        await fingerprint(await inspectExistingEngineWorkspace(indexedDB))===initialHash,'canceled review preserves candidate');
                    await click('Review engine activation');await click('Activate reviewed engine');
                    await wait(doc=>doc.querySelector('[data-next-session]'),'actual rewritten Home');
                    await click('Profile','.wpb-rewrite-nav button');
                    const management=await wait(doc=>doc.querySelector('[data-rewrite-engine-management]'),'rewritten engine management');
                    check(management.textContent.includes('Rewritten engine active')&&management.textContent.includes('no separately verified candidate available'),'truthful active engine identity');
                    console.log('UNCHANGED_AUTO_COACH_RENDERED_ACTIVATION',JSON.stringify({automaticPreview:true,readOnly:true,cancelPreserved:true,explicitActivation:true,engineManagement:true}));
                    const activatedHash=await fingerprint(await inspectExistingEngineWorkspace(indexedDB));
                    await click('History','.wpb-rewrite-nav button');
                    const archive=await wait(doc=>doc.querySelector('[data-completed-cycle-archive]'),'rendered completed cycle archive');
                    const item=[...archive.querySelectorAll('[data-archived-cycle-id]')].find(e=>e.getAttribute('data-archived-cycle-id')===archivedCycle.id);
                    check(item?.textContent.includes('Completed archive fixture')&&item.textContent.includes('2 saved blocks')&&
                        item.textContent.includes('1 original workout records'),'completed cycle name, block and workout coverage');
                    const record=await wait(doc=>doc.querySelector('[data-archived-history-ordinal="0"]'),'original archived workout');
                    check(record.textContent.includes(archivedRecord.id),'original archived workout details');
                    check(await fingerprint(await inspectExistingEngineWorkspace(indexedDB))===activatedHash&&localStorage.getItem('wpb:v1')===raw,
                        'archive screen is read-only');
                    console.log('UNCHANGED_AUTO_COACH_RENDERED_ARCHIVE',JSON.stringify({cycles:1,blocks:2,records:1,readOnly:true}));
                }finally{
                    frame.remove();
                    const until=performance.now()+5000;
                    while(true){try{await owner.acquire();break;}catch(error){
                        if(error.code!=='APP_STORAGE_BUSY'||performance.now()>until)throw error;
                        await new Promise(r=>setTimeout(r,30));
                    }}
                }
                store=await open();
                let current=await store.read();
                check((await resolveBrowserEngineAuthority(current,localStorage,owner)).status==='rewrite_authority_ready'&&localStorage.getItem('wpb:v1')===raw,'cold authority and original raw storage');
                console.log('UNCHANGED_AUTO_COACH_AUTHORITY',JSON.stringify({plans:current.plans.length,selected:current.legacyLibraryMaterialization.selectedPlanId,noQueue:true,sourceRequestFingerprint:await fingerprint(source.request)}));
                const plan=current.plans.find(p=>p.continuous?.preset==='auto_coach'),planId=plan.id,sessions=plan.weeks.reduce((n,w)=>n+w.sessions.length,0);
                const training=createBrowserTrainingController(store,{legacyMigration:{storage:localStorage,ownership:owner,baseCatalog:api.EXERCISES}});
                const selection=await training.selectTrainingPlan({planId,expectedWorkspaceRevision:current.revision});
                check(selection.status==='training_selection_ready',JSON.stringify(concise(selection)));current=await store.read();
                const trainRound=async({current,training,planId,today,sessions,prefix})=>{
                        for(let i=0;i<sessions;i++){
                            const date=new Date(Date.parse(today+'T15:00Z')+i*86400000).toISOString().slice(0,10),issuedAt=Date.parse(date+'T15:00Z');
                            const plan=current.plans.find(p=>p.id===planId),next=calendarToday(plan,date).next;
                            const week=plan.weeks.find(w=>w.id===next.weekId),session=week.sessions.find(s=>s.dayId===next.dayId);
                            const equipment=session.exercises.map(e=>{
                                const instance='round-stock-'+e.exerciseId,prior=(current.coachingReceipts??[]).some(r=>r.identity.slotId===e.slotId&&
                                    r.identity.exerciseId===e.exerciseId&&r.identity.equipmentInstanceId===instance);
                                return {slotId:e.slotId,gymId:'browser-endless-test-gym',equipmentInstanceId:instance,attachmentId:'none',
                                    inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:2.5},...(!prior?{calibrationLoad:40}:{})};
                            });
                            const preview=await training.reviewStart({expectedWorkspaceRevision:current.revision,expectedPlanRevision:plan.revision,
                                planId,sessionId:next.id,today:date,issuedAt,workoutId:prefix+i,equipment});
                            check(preview.status==='workout_start_review',JSON.stringify(concise(preview)));
                            const started=await training.start(preview.request);check(started.status==='training_ready',JSON.stringify(concise(started)));
                            current=started.workspace;
                            let guard=0;
                            while(current.activeWorkout.rows.some(r=>r.status==='pending')){
                                const state=current.activeWorkout,row=state.rows.find(r=>r.status==='pending');
                                check(++guard<=200,'bounded browser session');
                                const completed=await training.event({expectedWorkspaceRevision:current.revision,today:date,event:{
                                    id:state.workoutId+':'+(state.revision+1),workoutId:state.workoutId,type:'complete',
                                    expectedRevision:state.revision,at:state.lastEventAt+1000,rowId:row.id,
                                    actual:{load:row.issuedTarget.load,reps:row.issuedTarget.reps,rir:Math.max(row.issuedTarget.rir??2,3),unit:'lb'}}});
                                check(completed.status==='training_ready',JSON.stringify(concise(completed)));current=completed.workspace;
                            }
                            const state=current.activeWorkout,finished=await training.event({expectedWorkspaceRevision:current.revision,today:date,event:{
                                id:state.workoutId+':finish',workoutId:state.workoutId,type:'finish',expectedRevision:state.revision,at:state.lastEventAt+1000}});
                            check(finished.status==='training_ready',JSON.stringify(concise(finished)));current=finished.workspace;
                        }
                        return current;
                        };
                        
                current=await trainRound({current,training,planId,today,sessions,prefix:'unchanged-actual-'});
                const before=await store.read(),active=before.plans.find(p=>p.id===planId),asOf=Date.parse(today+'T15:00Z')+sessions*86400000;
                const request={operation:'advance_legacy_queued_round',sourcePlanId:planId,expectedWorkspaceRevision:before.revision,expectedPlanRevision:active.revision,targetPolicyVersion:active.policyVersion,asOf,userDirectedChanges:[]};
                const record=before.legacyLibraryStage.batch.results.find(r=>r.newPlanId===planId);
                const schedule=w=>w.sessions.map(s=>[s.dayId,s.intent]);
                console.log('UNCHANGED_AUTO_COACH_TOPOLOGY',JSON.stringify({productive:schedule(active.weeks.findLast(w=>!['peak','recovery'].includes(w.phase))),terminal:schedule(active.weeks.at(-1)),renewal:schedule(record.candidate.queuedRenewalReview.preview.weeks[0])}));
                const review=await training.reviewPlan(request);
                check(review.status==='operation_review',JSON.stringify(concise(review)).slice(0,7000));
                const t=review.proposal.transition,approved={accepted:true,fingerprint:review.approvalFingerprint,queuedPreferenceFingerprint:t.preferenceFingerprint,queuedDoseLossFingerprint:t.doseLossFingerprint};
                const denied=await training.acceptPlan(review,{...approved,queuedDoseLossFingerprint:undefined},'unchanged-advance');
                check(denied.status!=='transaction_committed'&&await fingerprint(await store.read())===await fingerprint(before),'no dose consent no write');
                const applied=await training.acceptPlan(review,approved,'unchanged-advance');
                check(applied.status==='transaction_committed',JSON.stringify(concise(applied)));
                store.close();store=await open();
                const cold=await store.read(),renewed=cold.plans.find(p=>p.id===planId);
                check((await resolveBrowserEngineAuthority(cold,localStorage,owner)).status==='rewrite_authority_ready'&&localStorage.getItem('wpb:v1')===raw,'cold renewed authority');
                check(await fingerprint(cold.finishedWorkouts)===await fingerprint(before.finishedWorkouts)&&await fingerprint(cold.coachingReceipts)===await fingerprint(before.coachingReceipts),'actuals preserved');
                check(renewed.legacyQueuedRenewal&&renewed.preferences.split==='ulppl'&&renewed.preferences.days===5,'exact unchanged split and frequency');
                return {sessions,receipts:cold.coachingReceipts.length,appended:renewed.weeks.length-active.weeks.length,plans:cold.plans.length,sourceUnchanged:true,coldAuthority:true,fixtureRaw:raw};
            }finally{store?.close();await owner.release();}
        });
        const {fixtureRaw,...metrics}=evidence;
        console.log('UNCHANGED_AUTO_COACH_RENEWAL',JSON.stringify(metrics));
        assert.ok(evidence.sessions>0&&evidence.appended>0&&evidence.plans===2&&evidence.coldAuthority);
        if(packaged){
            execFileSync(process.execPath,['scripts/engine-rehearsal-package.mjs','verify',packageDir,
                process.env.PACKAGE_DIGEST,process.env.PACKAGE_REVISION],{stdio:'inherit'});
            console.log('ENGINE_HTTPS_REHEARSAL_PASSED',JSON.stringify({origin,packageDigest:process.env.PACKAGE_DIGEST,...metrics,packageUnchanged:true}));
            if(incumbentSite)await verifyIncumbentBackupRestore(browser,origin,fixtureRaw);
        }
    }finally{await context.close();}
}finally{await browser?.close();await new Promise(r=>server.close(r));}
