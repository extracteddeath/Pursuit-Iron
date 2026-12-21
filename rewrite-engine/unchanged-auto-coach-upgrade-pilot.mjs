import assert from 'node:assert/strict';
import {createServer as createHttpServer} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {createHash,X509Certificate} from 'node:crypto';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,extname,sep} from 'node:path';
import puppeteer from 'puppeteer-core';
// B1114 makes the new design the default. These pilots cover the classic
// replacement screens, which stay one switch away.
const classicScreens=async page=>{await page.evaluateOnNewDocument(()=>{try{localStorage.setItem('pi:ui-next','0');}catch{}});return page;};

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
        // This is a synthetic, fully reviewed gym and profile for the
        // acceptance athlete, not an assumption about a real user's gym.
        const fixtureGym={id:'rehearsal-gym',name:'Rehearsal gym',equipment:[...new Set(source.saved.flatMap(p=>p.config.equipment??[]))],
            limitUnit:'lb',limits:{},inventory:{dumbbell:[5,10,15,20,25,30,35,40,45,50,60,70,80,90,100]},
            barWeights:{unit:'lb',barbell:45,smith:25},platePairs:{lb:{'2.5':2,'5':2,'10':2,'25':2,'45':4}},machineVariants:{}};
        Object.assign(source,{gyms:[fixtureGym],activeGymId:fixtureGym.id,bodyweight:180,sex:'male',birth:'1990-01-01',
            birthEst:false,bwLog:[],measurements:{}});
        const makePage=async(context,raw)=>{
            const p=await classicScreens(await context.newPage());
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
        // Close the rendered inventory document before acquiring the same
        // exclusive lease through the real review API. Keep restored bytes
        // untouched. Reuse existing authority/assembly owners, not a second
        // migration implementation. Explicit fixture choices below are
        // consent for this synthetic athlete only.
        await restoredPage.goto(origin+'/',{waitUntil:'load'});
        const staged=await restoredPage.evaluate(async(expectedRaw)=>{
            const api=await import('/modules/engine-api.js');
            const {openExclusiveTransferReview}=await import('/rewrite-engine/browser-training-bootstrap.mjs');
            const {inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
            const {continuousPreset}=await import('/rewrite-engine/continuous-policy.mjs');
            const {legacyStockCompatible}=await import('/rewrite-engine/load-inventory.mjs');
            const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
            const check=(ok,label,result)=>{if(!ok)throw Error(label+': '+JSON.stringify({status:result?.status,reason:result?.reason,detail:result?.detail,blockers:result?.proposal?.blockers}));};
            check(localStorage.getItem('wpb:v1')===expectedRaw&&localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null,'exact restored source');
            let transfer;
            const until=performance.now()+5000;
            do{
                transfer=await openExclusiveTransferReview({storage:localStorage,indexedDB,locks:navigator.locks,baseCatalog:api.EXERCISES});
                if(transfer.status==='exclusive_transfer_review_ready')break;
                if(transfer.reason!=='APP_STORAGE_BUSY'||performance.now()>until)break;
                await new Promise(r=>setTimeout(r,30));
            }while(true);
            check(transfer.status==='exclusive_transfer_review_ready','exclusive restored review',transfer);
            try{
                const inventory=await transfer.readInventory();
                check(inventory.status==='initial_transfer_inventory_ready','restored inventory',inventory);
                const data=JSON.parse(expectedRaw),active=inventory.sources.find(s=>s.current);
                const coach=inventory.sources.find(s=>s.kind==='cycle'&&s.issues.includes('AUTO_COACH_CONTINUATION_REQUIRES_REVIEW'));
                const completed=inventory.sources.find(s=>s.completedArchiveReady);
                check(active?.id===data.pinnedId&&coach&&completed&&inventory.sources.length===3,'restored source identities');
                const common={currentWeekMode:'include_unstarted',engineRirResolution:'upper',includeWarmups:data.warmupCard===true,
                    manualRirMode:'preserve_range',effortProfileMode:'reviewed_profile',techniqueMigrationMode:'reviewed_replacement'};
                check(active.nextWorkout?.currentWeekMode==='include_unstarted','exact fixture active cursor');
                const q={kind:'cycle',sourceId:coach.id,...common,configuration:continuousPreset('auto_coach',{volume:true,deload:true,exercises:true,phase:true,split:false,frequency:false}).configuration};
                const queuedRenewalChoices={split:'ulppl',volumeApproach:'balanced',strengthStyle:'straight_curve',allowTricepsOnLower:true,phases:[{phase:'hypertrophy_accumulation',weeks:4}],anchors:[]};
                const choices=[{kind:active.kind,sourceId:active.id,disposition:'migrate_suffix',...common},
                    {...q,disposition:'migrate_continuous_rehearsal',acceptInactiveSourceArchive:true,queuedRenewalChoices},
                    {kind:completed.kind,sourceId:completed.id,disposition:'archive_completed_cycle'}];
                const intent={inventoryFingerprint:inventory.inventoryFingerprint,choices};
                const programming=await transfer.readProgramming(intent);
                check(programming.status==='initial_transfer_programming_review'&&programming.unresolvedSources===0,'restored programming',programming);
                const today=new Date().toISOString().slice(0,10),calendarRequest={...intent,today,programmingFingerprint:programming.reviewFingerprint,
                    sourceCalendars:choices.filter(c=>c.disposition!=='archive_completed_cycle').map(c=>({kind:c.kind,sourceId:c.sourceId,mode:'flexible'}))};
                const continuity=await transfer.readContinuity(calendarRequest);
                check(continuity.status==='initial_transfer_continuity_review','restored continuity',continuity);
                const continuityRequest={...calendarRequest,continuityFingerprint:continuity.reviewFingerprint};
                const settings=await transfer.readSettings(continuityRequest);
                check(settings.status==='initial_transfer_settings_review'&&!settings.proposal.blockers.length,'restored settings',settings);
                const p=settings.proposal,old=p.gym.gyms[0];
                check(p.gym.gyms.length===1&&old.gymId==='rehearsal-gym'&&p.gym.defaultGymId===old.gymId,'restored exact gym identity');
                check(old.issues.length===0&&old.machineVariants.length===0,'fixture stock must already be exact, no fabricated resolutions',{detail:old.issues});
                check(p.profile.present&&p.profile.currentWeight?.value==180&&p.profile.currentWeight?.unit==='lb'&&p.profile.reference==='male'&&p.profile.birth==='1990-01-01'&&
                    !p.profile.needsProfileUnit&&!p.profile.needsBirthReview&&!p.profile.missingWeightUnits.length&&!p.profile.missingMeasurementUnits.length,'restored exact profile');
                const stocks=structuredClone(old.stocks);
                // Only this fixture has a declared exact cable/machine
                // loading grid and bodyweight stock. Each remaining
                // movement is explicitly reviewed against its convention.
                const fixtureInventories=[
                    {id:'fixture-machine-stack',label:'Fixture machine stack',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:300,increment:5}},
                    {id:'fixture-cable-stack',label:'Fixture cable stack',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}},
                    {id:'fixture-external-load',label:'Fixture external load',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:100,increment:5}},
                    {id:'fixture-bodyweight',label:'Fixture bodyweight',inventory:{kind:'exact',unit:'lb',loads:[0]}}
                ];
                stocks.push(...fixtureInventories);
                const stockIds={barbell_total:'bar:barbell',smith_total:'bar:smith',dumbbell_per_hand:'rack:dumbbell',
                    machine_stack:'fixture-machine-stack',cable_stack:'fixture-cable-stack',external_load:'fixture-external-load',bodyweight:'fixture-bodyweight'};
                const movements=p.requiredMovements.map(m=>{
                    check(m.loadingConventions.length===1,'one exact load convention',{detail:m});
                    const stockId=stockIds[m.loadingConventions[0]];
                    check(legacyStockCompatible(stocks.find(s=>s.id===stockId),m.loadingConventions),'reviewed fixture stock compatible',{detail:m});
                    return {exerciseId:m.id,defaultId:'reviewed',variants:[{id:'reviewed',label:m.name,active:true,stockId,attachments:['none'],defaultAttachmentId:'none'}]};
                });
                const settingsChoices={gym:{gyms:[{id:old.gymId,label:old.label,active:true,equipment:old.equipment,stocks,movements}],
                    defaultGymId:old.gymId,mappings:[],resolutions:[]},injuries:p.injuries.count>0,
                    profile:{at:Date.now(),missingWeightUnits:[],missingMeasurementUnits:[]}};
                const request={...continuityRequest,settingsFingerprint:settings.reviewFingerprint,operationId:'restored-incumbent-assembly',settings:settingsChoices};
                const assembly=await transfer.reviewAssembly(request);
                check(assembly.status==='initial_transfer_assembly_review'&&assembly.proposal.planCount===2&&assembly.proposal.archivedHistoryCount===1,'restored assembly',assembly);
                check(localStorage.getItem('wpb:v1')===expectedRaw&&localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null&&
                    (await inspectExistingEngineWorkspace(indexedDB))===null,'all restored reviews are read-only');
                const saved=await transfer.saveAssembly({request,review:assembly,approval:{accepted:true,fingerprint:assembly.approvalFingerprint}});
                check(saved.status==='initial_transfer_saved','restored assembly save',saved);
                const workspace=await inspectExistingEngineWorkspace(indexedDB);
                check(workspace?.plans.length===2&&workspace.gymRegistry?.defaultGymId===old.gymId&&workspace.legacyProfileImport&&
                    localStorage.getItem('wpb:v1')===expectedRaw&&localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)===null,'saved settings and original source');
                return {selectedPlanId:assembly.proposal.selectedPlanId,workspaceFingerprint:await fingerprint(workspace),
                    movements:movements.length,stocks:stocks.length,profilePreserved:true,sourceUnchanged:true};
            }finally{await transfer.close();}
        },raw);
        console.log('INCUMBENT_1098_RESTORED_ASSEMBLY',JSON.stringify(staged));
        await restoredPage.goto(origin+'/startup/index.html#engine-transfer-review',{waitUntil:'load'});
        await restoredPage.waitForSelector('[data-initial-activation-review]',{visible:true,timeout:45000});
        assert.equal(await restoredPage.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
        await click(restoredPage,'Activate reviewed engine');
        await restoredPage.waitForSelector('[data-next-session]',{visible:true,timeout:45000});
        const next=await restoredPage.$eval('[data-next-session]',e=>e.getAttribute('data-next-session'));
        const checkActivated=async()=>restoredPage.evaluate(async(expectedRaw,selectedPlanId)=>{
            const {inspectExistingEngineWorkspace,ENGINE_AUTHORITY_FENCE_KEY}=await import('/modules/app-storage-ownership.js');
            const {verifyLibraryMaterialization,readArchivedLegacyHistory}=await import('/rewrite-engine/legacy-library-stage.mjs');
            const w=await inspectExistingEngineWorkspace(indexedDB);
            const archive=await readArchivedLegacyHistory(w);
            return {sourceUnchanged:localStorage.getItem('wpb:v1')===expectedRaw,authority:!!localStorage.getItem(ENGINE_AUTHORITY_FENCE_KEY)&&!!w?.engineAuthority,
                selected:w?.legacyLibraryMaterialization?.selectedPlanId===selectedPlanId,plans:w?.plans.length,
                archive:archive.records?.length,archiveVerified:await verifyLibraryMaterialization(w),
                gym:w?.gymRegistry?.defaultGymId==='rehearsal-gym',profile:!!w?.legacyProfileImport};
        },raw,staged.selectedPlanId);
        const expected={sourceUnchanged:true,authority:true,selected:true,plans:2,archive:1,archiveVerified:true,gym:true,profile:true};
        assert.deepEqual(await checkActivated(),expected);
        await restoredPage.reload({waitUntil:'load'});
        await restoredPage.waitForSelector('[data-next-session]',{visible:true,timeout:45000});
        assert.equal(await restoredPage.$eval('[data-next-session]',e=>e.getAttribute('data-next-session')),next,'cold Home retains exact next session');
        assert.deepEqual(await checkActivated(),expected);
        console.log('INCUMBENT_1098_RESTORED_ACTIVATION',JSON.stringify({...expected,next,coldReopen:true,explicitActivation:true,fixtureBackup:true}));
    }finally{
        await donor.close();await target.close();await rm(temp,{recursive:true,force:true});
    }
}
// Use the same independently verified synthetic screenshot fixture.
// Exercise the real rendered choices, then submit the exact reviewed
// physical fixture inventory via the exclusive API, not fabricated UI
// shortcuts or a prepopulated replacement database.
async function verifyScreenshotArchive(browser,origin){
    const fixture=JSON.parse(await readFile(process.env.SCREENSHOT_ARCHIVE_FIXTURE,'utf8'));
    const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
    try{
        await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
        await page.goto(origin+'/',{waitUntil:'load'});
        await page.evaluate(raw=>localStorage.setItem('wpb:v1',raw),fixture.raw);
        await page.goto(origin+'/startup/index.html#engine-transfer-review',{waitUntil:'load'});
        const click=async label=>{
            await page.waitForFunction(label=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()===label&&!b.disabled),{timeout:45000},label);
            await page.evaluate(label=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===label&&!b.disabled).click(),label);
        };
        await click('Review saved training');
        await page.waitForFunction(()=>document.body.textContent.includes('2 saved training sources · 84 history records'),{timeout:45000});
        assert.match(await page.$eval('[data-transfer-active-source]',e=>e.textContent),/Week 10.*Upper/i);
        const consent='[data-draft-archive-choice] input[type="checkbox"]';
        await page.waitForSelector(consent,{visible:true,timeout:30000});
        assert.equal(await page.$eval(consent,e=>e.checked),false);
        await page.select('[data-shared-transfer-effort] select','upper');
        const snapshot=()=>page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Review candidate programming')?.disabled);
        assert.equal(await snapshot(),true);
        await page.click(consent);
        assert.equal(await snapshot(),true,'archive choice must also be explicit');
        const inactive=await page.evaluate(()=>[...document.querySelectorAll('fieldset')].find(e=>e.querySelector('legend')?.textContent==='Night Shift fixture')?.querySelector('input[type="checkbox"]')?.checked);
        assert.equal(inactive,false);
        await page.evaluate(()=>[...document.querySelectorAll('fieldset')].find(e=>e.querySelector('legend')?.textContent==='Night Shift fixture').querySelector('input[type="checkbox"]').click());
        await page.evaluate(()=>{const f=[...document.querySelectorAll('fieldset')].find(e=>e.querySelector('legend')?.textContent.includes('SekuFit fixture'));
            for(const box of f.querySelectorAll('details input[type="checkbox"]'))if(!box.checked)box.click();});
        await click('Review candidate programming');
        await page.waitForSelector('[data-transfer-pair-diagnostic]',{visible:true,timeout:45000});
        assert.match(await page.$eval('[data-transfer-pair-diagnostic]',e=>e.textContent),/transition/i);
        const timing='[data-transfer-pair-diagnostic] input';
        await page.click(timing);
        await page.keyboard.type('1');
        await page.waitForFunction(sel=>document.querySelector(sel)?.value==='1',{timeout:10000},timing);
        assert.equal(await page.$eval(timing,e=>e===document.activeElement),true,'first keystroke retains focus');
        assert.equal(await page.$('[data-transfer-programming-review]'),null,'edited timing invalidates prior programming review');
        await page.keyboard.type('0');
        await page.waitForFunction(sel=>document.querySelector(sel)?.value==='10',{timeout:10000},timing);
        assert.equal(await page.$eval(timing,e=>e===document.activeElement),true,'second keystroke retains focus');
        console.log('SCREENSHOT_PAIR_DIAGNOSTIC_EDIT',JSON.stringify({multiDigit:true,focusRetained:true,staleReviewInvalidated:true}));
        await click('Review candidate programming');
        await page.waitForFunction(()=>document.querySelector('[data-transfer-programming-review]')?.textContent.includes('2 reviewed · 0 unresolved'),{timeout:45000});
        await click('Use flexible scheduling for remaining unreviewed plans');
        await click('Review calendar continuity');
        await page.waitForFunction(()=>document.querySelector('[data-transfer-continuity-review]')?.textContent.includes('Next workout continuity verified'),{timeout:45000});
        assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:v1')),fixture.raw);
        assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
        console.log('SCREENSHOT_ARCHIVE_RENDERED_CONSENT',JSON.stringify({draftExplicit:true,inactiveExplicit:true,programmingReviewed:2,week:10,sourceUnchanged:true}));
        // Reopen under the exclusive review owner and complete the actual
        // save using the independently reviewed fixture settings. The UI
        // above proves the user's choices are reachable and valid.
        await page.goto(origin+'/',{waitUntil:'load'});
        const result=await page.evaluate(async f=>{
            const api=await import('/modules/engine-api.js');
            const {openExclusiveTransferReview}=await import('/rewrite-engine/browser-training-bootstrap.mjs');
            const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
            const check=(ok,label,r)=>{if(!ok)throw Error(label+': '+JSON.stringify({status:r?.status,reason:r?.reason,detail:r?.detail}));};
            const transfer=await openExclusiveTransferReview({storage:localStorage,indexedDB,locks:navigator.locks,baseCatalog:api.EXERCISES});
            check(transfer.status==='exclusive_transfer_review_ready','exclusive review',transfer);
            try{
                const inventory=await transfer.readInventory(),intent={inventoryFingerprint:inventory.inventoryFingerprint,choices:f.choices};
                const programming=await transfer.readProgramming(intent);
                check(programming.status==='initial_transfer_programming_review'&&programming.unresolvedSources===0,'programming',programming);
                const today=new Date().toISOString().slice(0,10),calendarRequest={...intent,today,programmingFingerprint:programming.reviewFingerprint,
                    sourceCalendars:[{kind:'cycle',sourceId:f.activeId,mode:'flexible'}]};
                const continuity=await transfer.readContinuity(calendarRequest);
                check(continuity.status==='initial_transfer_continuity_review','continuity',continuity);
                const c=continuity.sources.find(s=>s.sourceId===f.activeId);
                check(c.next.weekIndex===10&&c.next.dayId===f.nextDay,'exact active cursor');
                const request={...calendarRequest,continuityFingerprint:continuity.reviewFingerprint};
                const settings=await transfer.readSettings(request);
                check(settings.status==='initial_transfer_settings_review','settings',settings);
                const input={...request,settingsFingerprint:settings.reviewFingerprint,operationId:'screenshot-browser-archive',settings:f.settings};
                const assembly=await transfer.reviewAssembly(input);
                check(assembly.status==='initial_transfer_assembly_review'&&assembly.proposal.archivedHistoryCount===84&&assembly.proposal.planCount===1,'assembly',assembly);
                check((await inspectExistingEngineWorkspace(indexedDB))===null,'no database before save');
                const saved=await transfer.saveAssembly({request:input,review:assembly,approval:{accepted:true,fingerprint:assembly.approvalFingerprint}});
                check(saved.status==='initial_transfer_saved','save',saved);
                return {selected:assembly.proposal.selectedPlanId};
            }finally{await transfer.close();}
        },fixture);
        await page.goto(origin+'/startup/index.html#engine-transfer-review',{waitUntil:'load'});
        await page.waitForSelector('[data-initial-activation-review]',{visible:true,timeout:45000});
        assert.equal(await page.evaluate(()=>localStorage.getItem('wpb:engine-authority-v1')),null);
        await click('Activate reviewed engine');
        await page.waitForSelector('[data-next-session]',{visible:true,timeout:45000});
        const next=await page.$eval('[data-next-session]',e=>e.getAttribute('data-next-session'));
        assert.equal(next,fixture.nextDay);
        const check=()=>page.evaluate(async(f,selected)=>{
            const {inspectExistingEngineWorkspace}=await import('/modules/app-storage-ownership.js');
            const {verifyLibraryMaterialization,readArchivedLegacyHistory}=await import('/rewrite-engine/legacy-library-stage.mjs');
            const w=await inspectExistingEngineWorkspace(indexedDB),a=await readArchivedLegacyHistory(w,{limit:100}),raw=JSON.parse(f.raw);
            return {sourceUnchanged:localStorage.getItem('wpb:v1')===f.raw,authority:!!w?.engineAuthority,selected:w.legacyLibraryMaterialization.selectedPlanId===selected,
                plans:w.plans.length,records:a.total,unknown:a.records.filter(r=>r.record.programId==='deleted-program').length,
                exactHistory:JSON.stringify(a.records.map(r=>r.record))===JSON.stringify(raw.history),gyms:w.gymRegistry.gyms.length,
                draftExact:JSON.stringify(a.drafts?.[0]?.draft)===JSON.stringify(raw.drafts[f.draftId]),
                inactive:a.inactiveCycles?.[0]?.id===f.inactiveId,verified:await verifyLibraryMaterialization(w),
                blockEligibility:JSON.stringify(w.plans[0].weeks.map(w=>({allowBodyweight:w.constructionLimits.swapPolicy.allowBodyweight,excludedExerciseIds:w.constructionLimits.swapPolicy.excludedExerciseIds,allowSupersets:w.constructionLimits.swapPolicy.allowSupersets})))===JSON.stringify(f.eligibility)};
        },fixture,result.selected);
        const expected={sourceUnchanged:true,authority:true,selected:true,plans:1,records:84,unknown:39,exactHistory:true,gyms:2,draftExact:true,inactive:true,verified:true,blockEligibility:true};
        assert.deepEqual(await check(),expected);
        await page.reload({waitUntil:'load'});await page.waitForSelector('[data-next-session]',{visible:true,timeout:45000});
        assert.equal(await page.$eval('[data-next-session]',e=>e.getAttribute('data-next-session')),next);
        assert.deepEqual(await check(),expected);
        console.log('SCREENSHOT_ARCHIVE_RENDERED_ACTIVATION',JSON.stringify({...expected,week:10,next,coldReopen:true}));
    }finally{await context.close();}
}
let browser;
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',
        headless:true,protocolTimeout:600000,args:['--no-sandbox','--disable-dev-shm-usage',
            ...(certificatePin?['--ignore-certificate-errors-spki-list='+certificatePin]:[])]});
    const context=await browser.createBrowserContext(),page=await classicScreens(await context.newPage());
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
        if(packaged&&process.env.SCREENSHOT_ARCHIVE_FIXTURE)await verifyScreenshotArchive(browser,origin);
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
                    const {navigateTrainingPage}=await import('/rewrite-engine/browser-ui-navigation-pilot.mjs');
                    await navigateTrainingPage(frame.contentDocument,'Settings');
                    const management=await wait(doc=>doc.querySelector('[data-rewrite-engine-management]'),'rewritten engine management');
                    check(management.textContent.includes('Rewritten engine active')&&management.textContent.includes('no separately verified candidate available'),'truthful active engine identity');
                    console.log('UNCHANGED_AUTO_COACH_RENDERED_ACTIVATION',JSON.stringify({automaticPreview:true,readOnly:true,cancelPreserved:true,explicitActivation:true,engineManagement:true}));
                    const activatedHash=await fingerprint(await inspectExistingEngineWorkspace(indexedDB));
                    await navigateTrainingPage(frame.contentDocument,'History');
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
