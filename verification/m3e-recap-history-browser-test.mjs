// Actual finished-workout data through the screen session and definitive Recap.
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
    page.on('console',m=>{if(m.text().startsWith('M3E_STRICT_ISSUANCE_DIAGNOSTIC'))console.log(m.text());});
    await page.goto(origin+'/ui-next/dev.html?empty&today=2026-12-15',{waitUntil:'load'});
    await page.waitForFunction(()=>document.documentElement.dataset.devReady==='1'&&!!globalThis.__nx,{timeout:120000});

    const proof=await page.evaluate(async()=>{
        const d=globalThis.__dev,{controller,store}=d;
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const {readRecapHistory}=await import('/ui-next/models/recap-history.mjs');
        const {RecapAdapter}=await import('/ui-next/adapters/Recap.js');
        const {SessionAdapter}=await import('/ui-next/adapters/Session.js');
        const {HistoryEditAdapter}=await import('/ui-next/adapters/HistoryEdit.js');
        const {setPendingCorrections,clearPendingCorrections,pendingCorrections}=await import('/ui-next/models/history-edit.mjs');
        const gymId='recap-test-gym',exerciseId='db_curl',equipmentInstanceId='recap-test-dumbbells',attachmentId='none';
        const prior=await store.read(),gymView=await controller.readGyms();
        const gym={id:gymId,label:'Synthetic recap test',active:true,equipment:['dumbbell'],
            stocks:[{id:'recap-stock',label:'Dumbbells',inventory:{kind:'exact',unit:'lb',loads:[15,20,25]}},
                {id:'recap-kg-stock',label:'Metric dumbbells',inventory:{kind:'exact',unit:'kg',loads:[5,10,15]}}],
            movements:[{exerciseId,defaultId:equipmentInstanceId,variants:[{id:equipmentInstanceId,label:'Dumbbells',
                active:true,stockId:'recap-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId},
                {id:'metric-curl',label:'Metric curls',active:true,stockId:'recap-kg-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]},
                {exerciseId:'db_lateral_raise',defaultId:'metric-db',variants:[{id:'metric-db',label:'Metric dumbbells',active:true,stockId:'recap-kg-stock',attachments:[attachmentId],defaultAttachmentId:attachmentId}]}]};
        const request={operationId:'recap-gym-review',expectedWorkspaceRevision:prior.revision,
            expectedRegistryRevision:gymView.registry.revision,defaultGymId:gymId,gyms:[...gymView.registry.gyms,gym]};
        const review=await controller.reviewGyms(request);
        const saved=await controller.saveGyms({request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
        if(saved.status!=='gym_registry_update_ready')throw Error(JSON.stringify(saved));
        const ids=[];
        for(const day of ['2026-11-02','2026-11-03','2026-12-14']){
            const baseTime=Date.parse(day+'T12:00:00Z'),timebaseId=crypto.randomUUID();let elapsedMs=0;
            const session=createTrainingScreenSession(controller,{newId:()=>crypto.randomUUID(),today:()=>day,
                clock:()=>({timebaseId,wallMs:baseTime+elapsedMs,elapsedMs})});
            const targets=[{load:20,unit:'lb',reps:12,rir:2,restSeconds:60},{load:20,unit:'lb',reps:11,rir:2,restSeconds:60}];
            const choices=day==='2026-12-14'?[{exerciseId,gymId,equipmentInstanceId,attachmentId,targets:[targets[0]]},
                {exerciseId:'db_lateral_raise',gymId,equipmentInstanceId:'metric-db',attachmentId,targets:[{load:10,unit:'kg',reps:12,rir:2,restSeconds:60}]}]:
                [{exerciseId,gymId,equipmentInstanceId,attachmentId,targets}];
            const start=await session.reviewFreestyleStart({workspaceRevision:(await session.read()).workspaceRevision,choices});
            const accepted=await session.acceptFreestyleStart({review:start,accepted:true});
            if(accepted.status!=='training_ready')throw Error(JSON.stringify(accepted));
            ids.push((await store.read()).activeWorkout.workoutId);
            for(const target of choices.flatMap(c=>c.targets)){
                elapsedMs+=120000;
                const w=await store.read(),row=w.activeWorkout.rows.find(r=>r.kind==='working'&&r.status==='pending');
                const result=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,
                    type:'complete',rowId:row.id,actual:{load:target.load,unit:target.unit,reps:target.reps,rir:target.rir,rirSource:'reported'}});
                if(result.status!=='training_ready')throw Error(JSON.stringify(result));
            }
            elapsedMs+=120000;const w=await store.read();
            const done=await session.event({workspaceRevision:w.revision,workoutRevision:w.activeWorkout.revision,type:'finish'});
            if(done.status!=='training_ready')throw Error(JSON.stringify(done));
        }
        const before=JSON.stringify(await store.read()),screen=await d.session.read();
        const model=await readRecapHistory(q=>d.session.readHistory(q),screen.workspaceRevision,ids[0]);
        if(model.status!=='training_history_ready')throw Error(JSON.stringify(model));
        const a=new RecapAdapter({session:d.session,screen,params:{workoutId:ids[0]}});
        await a.load();
        const missing=await readRecapHistory(q=>d.session.readHistory(q),screen.workspaceRevision,'missing-workout');
        const detail=new SessionAdapter({session:d.session,screen,params:{workoutId:ids[2]}});
        await detail.load();const detailView=detail.renderVals();
        const mixedRecap=new RecapAdapter({session:d.session,screen,params:{workoutId:ids[2]}});
        await mixedRecap.load();const mixedView=mixedRecap.renderVals();
        const row=detail.workout().rows.find(r=>r.kind==='working'&&r.status==='performed');
        setPendingCorrections(ids[2],{[row.id]:{w:''}},{workoutRevision:detail.workout().revision,workspaceRevision:screen.workspaceRevision});
        const edit=new HistoryEditAdapter({session:d.session,screen,params:{workoutId:ids[2]}});
        await edit.load();const rejected=edit.state.reviews[0]?.r?.reason;
        await edit.save();clearPendingCorrections();
        // Actual engine review with a controlled delayed delivery to the
        // original adapter. Identical replacement must be a different owner.
        const revision={workoutRevision:detail.workout().revision,workspaceRevision:screen.workspaceRevision};
        const edits={[row.id]:{r:String(row.actual.reps-1)}};
        setPendingCorrections(ids[2],edits,revision);
        let pause=false,acceptCalls=0,goCalls=0,entered,release;
        const started=new Promise(r=>{entered=r;}),hold=new Promise(r=>{release=r;});
        const wrapped={...d.session,reviewHistoryCorrection:async q=>{
            const r=await d.session.reviewHistoryCorrection(q);
            if(pause){entered(r);await hold;}
            return r;
        },acceptHistoryCorrection:async q=>{acceptCalls++;return d.session.acceptHistoryCorrection(q);}};
        const old=new HistoryEditAdapter({session:wrapped,screen,params:{workoutId:ids[2]},go:()=>{goCalls++;}});
        await old.load();
        if(old.state.reviews[0]?.r?.status!=='history_correction_review')throw Error(JSON.stringify(old.state.reviews));
        const oldCancel=old.renderVals().cancel,oldGeneration=pendingCorrections.generation;
        pause=true;
        const saving=old.save();
        const inFlight=await Promise.race([started.then(r=>({entered:true,review:r})),saving.then(()=>({entered:false}))]);
        if(!inFlight.entered||inFlight.review.status!=='history_correction_review'){release();throw Error(JSON.stringify(inFlight));}
        setPendingCorrections(ids[2],edits,revision);
        const replacement=pendingCorrections.generation;
        old.unmount();oldCancel();release();await saving;
        const current=new HistoryEditAdapter({session:d.session,screen,params:{workoutId:ids[2]}});
        await current.load();
        const draftRace={distinctOwner:replacement!==oldGeneration,retained:pendingCorrections.generation===replacement,
            oldAcceptCalls:acceptCalls,oldNavigation:goCalls,replacementReview:current.state.reviews[0]?.r?.status,
            noWrites:before===JSON.stringify(await store.read())};
        current.unmount();clearPendingCorrections(replacement);
        globalThis.__nx.go('Recap',{workoutId:ids[0]});
        return {draftRace,sourceWorkoutId:ids[0],newestWorkoutId:ids[2],detailVolume:detailView.stats[1],mixedRecap:mixedView.hero[2],detailBreakdown:detailView.volumeDetail,detailUnits:detailView.lifts.flatMap(l=>l.sets.map(s=>s.note)).sort(),rejected,volume:a.renderVals().hero[2],exact:a.workout()?.workoutId===ids[0],week:model.workouts.map(w=>w.workoutId).sort(),
            expected:ids.slice(0,2).sort(),missing:missing.reason,sets:a.workout()?.rows.filter(r=>r.kind==='working'&&r.status==='performed').length,
            unchanged:before===JSON.stringify(await store.read())};
    });
    assert.equal(proof.exact,true);assert.equal(proof.sets,2);assert.deepEqual(proof.week,proof.expected);
    assert.equal(proof.missing,'HISTORY_WORKOUT_UNAVAILABLE');assert.equal(proof.unchanged,true);
    assert.deepEqual(proof.detailVolume,{v:'Mixed',l:'load groups'});assert.deepEqual(proof.mixedRecap,proof.detailVolume);
    assert.match(proof.detailBreakdown,/120 kg × reps/);assert.match(proof.detailBreakdown,/240 lb × reps/);
    assert.deepEqual(proof.detailUnits,['kg','lb']);assert.equal(proof.rejected,'ENTER_VALID_WEIGHT_AND_REPS');
    assert.deepEqual(proof.draftRace,{distinctOwner:true,retained:true,oldAcceptCalls:0,oldNavigation:0,
        replacementReview:'history_correction_review',noWrites:true});
    console.log('M3E_HISTORY_CORRECTION_DRAFT_RACE',JSON.stringify(proof.draftRace));
    try{
        await page.waitForFunction(()=>document.querySelector('[data-route="Recap"]')&&document.body.textContent.includes('2/2'),{timeout:120000});
    }catch(error){
        console.error('M3E_RECAP_MOUNT_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>({
            route:document.querySelector('[data-ui-next]')?.getAttribute('data-route'),
            screenStatus:globalThis.__nx?.screen?.status,hasPlanView:!!globalThis.__nx?.screen?.view,
            actualBoard:!!document.querySelector('.b-Recap,.b-RecapTablet'),text:document.body.textContent.slice(0,900)
        }))));
        throw error;
    }
    assert.deepEqual(proof.volume,{v:'460',l:'lb × reps'});
    console.log('M3E_EXACT_RECAP',JSON.stringify({...proof,actualBoard:true}));
    // Same-route identity changes must reload and never display another workout.
    await page.evaluate(id=>globalThis.__nx.go('Recap',{workoutId:id}),proof.newestWorkoutId);
    await page.waitForFunction(()=>document.querySelector('[data-route="Recap"]')&&
        document.body.textContent.includes('Dec 14')&&document.body.textContent.includes('2/2'),{timeout:30000});
    await page.evaluate(()=>globalThis.__nx.go('Recap',{workoutId:'missing-workout'}));
    await page.waitForFunction(()=>document.querySelector('[data-route="Recap"]')&&
        document.body.textContent.includes('History unavailable')&&!document.body.textContent.includes('2/2'),{timeout:30000});
    await page.evaluate(id=>globalThis.__nx.go('Recap',{workoutId:id}),proof.sourceWorkoutId);
    await page.waitForFunction(()=>document.querySelector('[data-route="Recap"]')&&
        document.body.textContent.includes('Nov 2')&&document.body.textContent.includes('2/2'),{timeout:30000});
    console.log('M3E_RECAP_ROUTE_IDENTITY',JSON.stringify({sameRouteSwitch:true,missingRefused:true,exactReturn:true}));
    // Same actual finished source; no invented routine or copied history.
    const routine=await page.evaluate(async id=>{
        const {store,session}=globalThis.__dev;
        const initial=await store.read(),source=initial.finishedWorkouts.find(w=>w.workoutId===id);
        const request=()=>({workspaceRevision:initial.revision,action:'save',sourceWorkoutId:id,sourceRevision:source.revision,name:'Historical curl routine'});
        const first=await session.reviewFreestyleRoutineChange(request());
        if(first.status!=='freestyle_routine_change_review')throw Error(JSON.stringify(first));
        const unchangedReview=JSON.stringify(await store.read())===JSON.stringify(initial);
        const forged=await session.acceptFreestyleRoutineChange({review:{...first,routineCount:999},accepted:true});
        await session.cancelFreestyleRoutineChange();
        const cancelled=await session.acceptFreestyleRoutineChange({review:first,accepted:true});
        const unchangedRefusal=JSON.stringify(await store.read())===JSON.stringify(initial);
        const review=await session.reviewFreestyleRoutineChange(request());
        if(review.status!=='freestyle_routine_change_review')throw Error(JSON.stringify(review));
        const saved=await session.acceptFreestyleRoutineChange({review,accepted:true});
        if(saved.status!=='training_ready')throw Error(JSON.stringify(saved));
        const after=await store.read(),routine=review.event.routine;
        const dashboard=await session.readFreestyleDashboard({workspaceRevision:after.revision});
        const listed=dashboard.routines?.find(r=>r.routineId===routine.routineId);
        const repeat=await session.reviewFreestyleStart({workspaceRevision:after.revision,routineId:routine.routineId});
        await session.cancelFreestyleStart();
        const remove=await session.reviewFreestyleRoutineChange({workspaceRevision:after.revision,action:'remove',routineId:routine.routineId,saveOperationId:routine.saveOperationId});
        if(remove.status!=='freestyle_routine_change_review')throw Error(JSON.stringify(remove));
        const removed=await session.acceptFreestyleRoutineChange({review:remove,accepted:true});
        if(removed.status!=='training_ready')throw Error(JSON.stringify(removed));
        const final=await store.read(),last=await session.readFreestyleDashboard({workspaceRevision:final.revision});
        return {unchangedReview,unchangedRefusal,forged:forged.reason,cancelled:cancelled.reason,
            listed:!!listed,repeat:repeat.status,targets:routine.choices.flatMap(c=>c.targets),
            saveRevision:after.revision-initial.revision,removeRevision:final.revision-after.revision,
            historyUnchanged:JSON.stringify(initial.finishedWorkouts)===JSON.stringify(final.finishedWorkouts)&&JSON.stringify(initial.coachingReceipts)===JSON.stringify(final.coachingReceipts),
            removed:!last.routines?.some(r=>r.routineId===routine.routineId)};
    },proof.sourceWorkoutId);
    for(const key of ['unchangedReview','unchangedRefusal','listed','historyUnchanged','removed'])assert.equal(routine[key],true,key);
    assert.equal(routine.forged,'EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
    assert.equal(routine.cancelled,'EXACT_FREESTYLE_ROUTINE_APPROVAL_REQUIRED');
    assert.equal(routine.repeat,'freestyle_issuance_review');
    assert.equal(routine.targets.length,2);assert.deepEqual(routine.targets.map(t=>t.reps),[12,11]);
    assert.equal(routine.saveRevision,1);assert.equal(routine.removeRevision,1);
    console.log('M3E_REVIEWED_HISTORICAL_ROUTINE',JSON.stringify(routine));
    // Real global-search click → exact exercise detail; same-route identity
    // replacement must never retain the old sheet or select an arbitrary row.
    const discovery=await page.evaluate(async()=>{
        const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
        const {SearchAdapter}=await import('/ui-next/adapters/Search.js');
        const {ExercisesAdapter}=await import('/ui-next/adapters/Exercises.js');
        const {session,store}=globalThis.__dev,screen=await session.read();
        const before=JSON.stringify(await store.read());
        const first=EXERCISES.find(e=>e.id==='db_curl'),second=EXERCISES.find(e=>e.id==='db_lateral_raise');
        const search=new SearchAdapter({session,screen,params:{}});
        search.setState({q:first.name});const result=search.renderVals().groups.find(g=>g.t==='Exercises')?.items?.[0];
        const links=search.renderVals().groups.flatMap(g=>g.items).map(x=>x.href);
        const a=new ExercisesAdapter({session,screen,params:{exerciseId:first.id}});
        await a.load();const av=a.renderVals();
        const b=new ExercisesAdapter({session,screen,params:{exerciseId:second.id}});
        await b.load();const bv=b.renderVals();
        globalThis.__nx.go('Search');
        return {first:first.name,second:second.name,exactHref:result?.href,
            exactFirst:av.sel.n===first.name,exactSecond:bv.sel.n===second.name,
            units:[av.unit,bv.unit],top:[av.sel.top,bv.sel.top],readOnly:before===JSON.stringify(await store.read()),before};
    });
    assert.equal(discovery.exactHref,'Exercises.dc.html?exerciseId=db_curl');
    assert.equal(discovery.exactFirst,true);assert.equal(discovery.exactSecond,true);
    assert.deepEqual(discovery.units,['lb','kg']);assert.deepEqual(discovery.top,['20','10']);
    assert.equal(discovery.readOnly,true);
    await page.waitForSelector('[data-route="Search"] input[type="search"]',{timeout:30000});
    await page.type('[data-route="Search"] input[type="search"]',discovery.first);
    await page.waitForFunction(name=>[...document.querySelectorAll('[data-route="Search"] a.li')].some(a=>a.textContent.includes(name)),{timeout:30000},discovery.first);
    await page.evaluate(name=>[...document.querySelectorAll('[data-route="Search"] a.li')].find(a=>a.textContent.includes(name)).click(),discovery.first);
    await page.waitForFunction(name=>document.querySelector('[data-route="Exercises"] [role="dialog"]')?.getAttribute('aria-label')===name+' details',{timeout:30000},discovery.first);
    await page.evaluate(()=>globalThis.__nx.go('Exercises',{exerciseId:'db_lateral_raise'}));
    await page.waitForFunction(name=>document.querySelector('[data-route="Exercises"] [role="dialog"]')?.getAttribute('aria-label')===name+' details',{timeout:30000},discovery.second);
    await page.evaluate(()=>globalThis.__nx.go('Exercises',{exerciseId:'missing-exercise'}));
    await page.waitForFunction(()=>document.querySelector('[data-route="Exercises"]')&&!document.querySelector('[data-route="Exercises"] [role="dialog"]'),{timeout:30000});
    assert.equal(await page.evaluate(async before=>JSON.stringify(await globalThis.__dev.store.read())===before,discovery.before),true);
    console.log('M3E_EXACT_DISCOVERY_ROUTE',JSON.stringify({actualSearchClick:true,exactSameRoute:true,missingRefused:true,units:discovery.units,top:discovery.top,readOnly:true}));

    const gymDiscovery=await page.evaluate(async()=>{
        const {reviewGymRegistryUpdate,applyGymRegistryUpdate,reviewGymBinding}=await import('/rewrite-engine/gym-registry.mjs');
        const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const {ExercisesAdapter}=await import('/ui-next/adapters/Exercises.js');
        const {ExerciseFiltersAdapter}=await import('/ui-next/adapters/ExerciseFilters.js');
        const {filters,clearFilters,setDiscoveryVariantActive}=await import('/ui-next/models/exercise-filters.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const variant=(id,active)=>({id,label:id,stockId:'stock',active,attachments:['none'],defaultAttachmentId:'none'});
        const movement=(exerciseId,active)=>({exerciseId,defaultId:active?'A':null,variants:[variant('A',active),variant('B',active)]});
        const gym=(id,unit,movements)=>({id,label:id,active:true,equipment:['dumbbell'],stocks:[{id:'stock',label:'Stock',inventory:{kind:'grid',unit,minimum:5,maximum:50,increment:5}}],movements});
        const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
        const request={operationId:'discovery-gyms',expectedWorkspaceRevision:0,expectedRegistryRevision:0,defaultGymId:'travel',
            gyms:[gym('home','lb',[movement('db_press',true)]),gym('travel','kg',[movement('db_curl',true),movement('db_lateral_raise',false)])]};
        const review=await reviewGymRegistryUpdate(empty,request);
        if(review.status!=='gym_registry_review')throw Error(JSON.stringify(review));
        const applied=await applyGymRegistryUpdate(empty,{request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}});
        if(applied.status!=='gym_registry_update_ready')throw Error(JSON.stringify(applied));
        let w=structuredClone(applied.workspace),writes=0,serial=0;
        const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
            if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
            w=structuredClone(next);writes++;return true;}};
        const session=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-16',
            clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'discovery-gym',elapsedMs:0}),newId:()=> 'gym-discovery-'+(++serial)});
        const savedFilters=structuredClone(filters);
        try{
            clearFilters();filters.here=true;
            const screen=await session.read(),a=new ExercisesAdapter({session,screen,params:{q:'db'}});
            const b=new ExerciseFiltersAdapter({session,screen,params:{}});b.setState({q:'db'});
            await a.load();await b.load();
            const directory=a.renderVals(),sheet=b.renderVals();
            const unavailable=new ExercisesAdapter({session,screen,params:{q:'db'}}).renderVals();
            const exact=directory.list.length===1&&directory.list[0].n.includes('Curl')&&sheet.showT==='Show 1 result';
            const closed=unavailable.list.length===0;
            const unchanged=JSON.stringify(w)===JSON.stringify(applied.workspace)&&writes===0;
            const dashboard=await session.readGymDashboard({workspaceRevision:w.revision}),gs=structuredClone(dashboard.registry.gyms);
            const m=gs.find(g=>g.id==='travel').movements.find(x=>x.exerciseId==='db_curl');
            if(!setDiscoveryVariantActive(m,'A',false))throw Error('Default reassignment refused');
            const rv=await session.reviewGymChange({workspaceRevision:w.revision,registryRevision:dashboard.registry.revision,gyms:gs,defaultGymId:'travel'});
            if(rv.status!=='gym_registry_review')throw Error(JSON.stringify(rv));
            const accepted=await session.acceptGymChange({fingerprint:rv.approvalFingerprint,accepted:true});
            if(accepted.status!=='gym_registry_update_ready')throw Error(JSON.stringify(accepted));
            const binding=reviewGymBinding(w,{exerciseId:'db_curl',slotId:'curl'});
            const archived=reviewGymBinding(w,{exerciseId:'db_curl',slotId:'curl',equipmentInstanceId:'A'});
            const fresh=await session.read(),after=new ExercisesAdapter({session,screen:fresh,params:{q:'db'}});
            await after.load();
            const stillExact=after.renderVals().list.length===1;
            const alternative=new ExercisesAdapter({session,screen:fresh,params:{exerciseId:'cable_curl'}});
            await alternative.load();const alt=alternative.renderVals().alts;
            if(alt.length!==1||alt[0].exerciseId!=='db_curl'||alt[0].s!=='Registered'||!alt[0].m.includes('Review before swap'))throw Error('Unexpected catalog alternatives '+JSON.stringify(alt));
            const unavailableAlternative=new ExercisesAdapter({session,screen:fresh,params:{exerciseId:'cable_curl'}}).renderVals().alts;
            if(!unavailableAlternative.length||unavailableAlternative.some(x=>x.s!=='Setup unverified'))throw Error('Unverified setup was claimed available');
            console.log('M3E_ACTUAL_CATALOG_ALTERNATIVES',JSON.stringify({registered:alt[0].exerciseId,unit:binding.binding?.inventory?.unit,unverified:unavailableAlternative.length,reviewOnly:true,writes}));
            alternative.unmount();a.unmount();b.unmount();after.unmount();
            return {exact,closed,unchanged,stillExact,defaultVariant:binding.binding?.equipmentInstanceId,unit:binding.binding?.inventory?.unit,
                archived:archived.reason,writes,historyUnchanged:JSON.stringify(w.history)===JSON.stringify(applied.workspace.history)};
        }finally{Object.assign(filters,savedFilters);}
    });
    assert.deepEqual(gymDiscovery,{exact:true,closed:true,unchanged:true,stillExact:true,defaultVariant:'B',unit:'kg',
        archived:'ACTIVE_EQUIPMENT_INSTANCE_REQUIRED',writes:1,historyUnchanged:true});
    console.log('M3E_ACTUAL_GYM_DISCOVERY',JSON.stringify(gymDiscovery));

    const gymCoverage=await page.evaluate(async()=>{
        const {runPlanGymCoveragePilot}=await import('/rewrite-engine/plan-gym-coverage-pilot.mjs');
        return runPlanGymCoveragePilot();
    });
    assert.equal(gymCoverage.home.registered,8);assert.equal(gymCoverage.travel.confirm_loads,4);assert.equal(gymCoverage.travel.setup_required,4);assert.equal(gymCoverage.writes,0);
    console.log('M3E_BROWSER_PLAN_GYM_COVERAGE',JSON.stringify(gymCoverage));

    // Real engine reads: supersede a delayed scoped history response with a
    // fresh request. The old request may complete, but cannot publish its data.
    const liftRace=await page.evaluate(async()=>{
        const {LiftDetailAdapter}=await import('/ui-next/adapters/LiftDetail.js');
        const {session,store}=globalThis.__dev,screen=await session.read();
        const before=JSON.stringify(await store.read());
        const dash=await session.readPerformanceDashboard({workspaceRevision:screen.workspaceRevision});
        const scope=dash.scopes.find(s=>s.exerciseId==='db_curl'&&s.unit==='lb')?.id;
        if(!scope)throw Error('Expected actual curl scope');
        let entered,release,first=true;
        const started=new Promise(r=>{entered=r;}),hold=new Promise(r=>{release=r;});
        const revisions=[];
        const wrapped={...session,readHistory:async q=>{
            revisions.push(q.workspaceRevision);
            const h=await session.readHistory(q);
            if(first){first=false;entered(h);await hold;}
            return h;
        }};
        const a=new LiftDetailAdapter({session:wrapped,screen,params:{exerciseId:'db_curl'}});
        const old=a.load(scope);
        const start=await Promise.race([started.then(h=>({status:h.status,entered:true})),old.then(()=>({entered:false}))]);
        if(!start.entered||start.status!=='training_history_ready'){release();throw Error(JSON.stringify(start));}
        await a.load(scope);
        const freshDash=a.dash,freshHist=a.hist;
        release();await old;
        const proof={exactScope:a.state.scope===scope,newReadRetained:!!freshDash&&a.dash===freshDash&&a.hist===freshHist,
            workouts:freshHist?.length,allSameRevision:revisions.every(r=>r===screen.workspaceRevision),noWrites:before===JSON.stringify(await store.read())};
        a.unmount();return proof;
    });
    assert.deepEqual(liftRace,{exactScope:true,newReadRetained:true,workouts:3,allSameRevision:true,noWrites:true});
    console.log('M3E_LIFT_SCOPED_READ_RACE',JSON.stringify(liftRace));
    const paging=await page.evaluate(async()=>{
        const {readCompleteScopedHistory}=await import('/ui-next/models/discovery-trends.mjs');
        const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
        const {session,store}=globalThis.__dev,screen=await session.read(),base=await store.read();
        const filter={exerciseId:'db_curl'},before=JSON.stringify(base),offsets=[];
        const request=(offset,limit)=>session.readHistory({workspaceRevision:screen.workspaceRevision,offset,limit,filter});
        const all=await readCompleteScopedHistory((offset,limit)=>{offsets.push(offset);return request(offset,limit);},
            {limit:1,workspaceRevision:screen.workspaceRevision,filter});
        if(all.status!=='training_history_ready'||all.workouts.length!==3)throw Error(JSON.stringify(all));
        let changed=structuredClone(base);
        const matching=new Set(all.workouts.map(x=>x.workoutId));
        const other=changed.finishedWorkouts.find(x=>!matching.has(x.workoutId));
        // If every workout happens to contain curls, use an exact selected
        // workout and corrupt a different one; the selected recap stays usable.
        const selected=all.workouts[0].workoutId;
        const unrelated=other??changed.finishedWorkouts.find(x=>x.workoutId!==selected);
        if(!unrelated)throw Error('Missing unrelated workout');
        const actual=unrelated.rows.find(x=>x.actual);
        actual.actual.reps+=1;
        const isolated={read:async()=>structuredClone(changed),compareAndSwap:async()=>{throw Error('Unexpected write');}};
        const control=createBrowserTrainingController(isolated);
        const recap=await control.readHistory({filter:{workoutId:selected}});
        const mixed=await readCompleteScopedHistory(async(offset,limit)=>offset?control.readHistory({offset,limit,filter}):request(offset,limit),
            {limit:1,workspaceRevision:screen.workspaceRevision,filter});
        // The corrupted workout may itself be the next page; either explicit
        // replay refusal or snapshot mismatch must suppress aggregate results.
        return {pages:offsets,workouts:all.workouts.length,exactRecapAvailable:recap.status==='training_history_ready',
            globalPRWithheld:recap.workouts?.[0]?.recapEvidence?.records?.available===false,
            mixedRefused:mixed.status!=='training_history_ready'&&!mixed.workouts,
            noWrites:before===JSON.stringify(await store.read())};
    });
    assert.deepEqual(paging,{pages:[0,1,2],workouts:3,exactRecapAvailable:true,globalPRWithheld:true,mixedRefused:true,noWrites:true});
    console.log('M3E_ACTUAL_SCOPED_PAGINATION_INTEGRITY',JSON.stringify(paging));
    const cacheProof=await page.evaluate(async()=>{
        const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
        const {issueWorkout,reduceWorkout}=await import('/rewrite-engine/session-runtime.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const {store}=globalThis.__dev;
        const base=await store.read(),original=JSON.stringify(base),w=structuredClone(base);
        // Actual reducer-issued/completed, disposable history; not seeded
        // analytics. Preserve the existing real workouts and their receipts.
        const sample=w.finishedWorkouts[0],row=sample.rows.find(r=>r.kind==='working'&&r.actual);
        const identity=row.identity,unit=row.actual.unit;
        const start=Math.max(...w.finishedWorkouts.map(x=>x.finishedAt))+10000;
        for(let i=0;i<130;i++){
            let result=issueWorkout({workoutId:'page-stress-'+i,planRevision:'page-stress',issuedAt:start+i*100000,
                exercises:[{identity:{...identity,slotId:'page-stress-'+i},unit,
                    progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:1,reps:[6,10],rir:2},
                    targets:[{kind:'working',load:20+i%10,reps:6,rir:2,unit,restSeconds:60,owner:'prescription'}]}]});
            if(result.status!=='session_ready')throw Error(JSON.stringify(result));
            let state=result.state;
            for(const [type,extra] of [['complete',{rowId:state.rows[0].id,actual:{load:20+i%10,reps:6,unit,rir:2}}],['finish',{}]]){
                result=reduceWorkout(state,{id:'page-stress-'+i+'-'+type,workoutId:state.workoutId,type,expectedRevision:state.revision,at:state.lastEventAt+1000,...extra});
                if(result.status!=='session_ready')throw Error(JSON.stringify(result));state=result.state;
            }
            w.finishedWorkouts.push(state);
        }
        let saved=structuredClone(w),writes=0;const measures=[];
        const isolated={read:async()=>structuredClone(saved),compareAndSwap:async()=>{writes++;throw Error('Read-only');}};
        const control=createBrowserTrainingController(isolated,{historyReadMetrics:m=>measures.push(m)});
        const cold=createBrowserTrainingController(isolated);
        const hashStart=performance.now();await fingerprint(saved);const canonicalHashMs=performance.now()-hashStart;
        const q={filter:{exerciseId:identity.exerciseId},limit:50};
        const pages=[],times=[];
        for(const offset of [0,50,100]){
            const t=performance.now(),p=await control.readHistory({...q,offset});times.push(performance.now()-t);
            if(p.status!=='training_history_ready')throw Error(JSON.stringify(p));
            pages.push(p);
        }
        const repeat=await control.readHistory(q),expected=await cold.readHistory(q);
        const equal=JSON.stringify(repeat)===JSON.stringify(expected)&&JSON.stringify(repeat)===JSON.stringify(pages[0]);
        const detached=structuredClone(repeat);repeat.workouts[0].recapEvidence.records.groups.push({fake:true});
        const clean=await control.readHistory(q);
        const cleanEqual=JSON.stringify(clean)===JSON.stringify(detached);
        const selected=pages[0].workouts[0].workoutId;
        const other=saved.finishedWorkouts.find(x=>x.workoutId!==selected);
        const reordered=Object.fromEntries(Object.entries(other).reverse());
        saved.finishedWorkouts[saved.finishedWorkouts.indexOf(other)]=reordered;
        const reorderedResult=await control.readHistory({filter:{workoutId:selected}});
        const reorderRefused=reorderedResult.status==='training_history_ready'&&reorderedResult.workouts[0].recapEvidence.records.available===false;
        saved=structuredClone(w);
        const corrupt=saved.finishedWorkouts.find(x=>x.workoutId!==selected);
        corrupt.rows.find(x=>x.actual).actual.reps+=1;
        const invalid=await control.readHistory({filter:{workoutId:selected}});
        const invalidRepeat=await control.readHistory({filter:{workoutId:selected}});
        saved=structuredClone(w);
        const restored=await control.readHistory(q);
        const scope=JSON.stringify([identity.exerciseId,identity.gymId,identity.equipmentInstanceId,identity.attachmentId,unit]);
        const dash=await control.readPerformanceDashboard({scope});
        const {completeLiftStrengthEvidence,readCompleteScopedHistory}=await import('/ui-next/models/discovery-trends.mjs');
        const scopedFilter={exerciseId:identity.exerciseId,equipmentScope:scope};
        const full=await readCompleteScopedHistory((offset,limit)=>cold.readHistory({offset,limit,filter:scopedFilter}),
            {workspaceRevision:saved.revision,filter:scopedFilter});
        const strength=completeLiftStrengthEvidence(full,dash,scope);
        const {LiftDetailAdapter}=await import('/ui-next/adapters/LiftDetail.js');
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const session=createTrainingScreenSession(cold,{today:()=> '2026-12-25',clock:()=>({wallMs:Date.parse('2026-12-25T12:00Z'),timebaseId:'history-range',elapsedMs:0}),newId:()=>crypto.randomUUID()});
        const lift=new LiftDetailAdapter({session,screen:await session.read(),params:{exerciseId:identity.exerciseId}});
        await lift.load(scope);lift.setState({range:2});
        const chart=lift.renderVals();lift.unmount();
        const {ExercisesAdapter}=await import('/ui-next/adapters/Exercises.js');
        const directory=new ExercisesAdapter({session,screen:await session.read(),params:{exerciseId:identity.exerciseId}});
        await directory.load();const detail=directory.renderVals();
        const discoveryHistory={visits:directory.historyProjection?.scopes.get(scope)?.sessions.length,
            expected:full.workouts.length,exactTop:detail.sel.top===String(dash.records.heaviestLoad.value/100),
            exactEstimate:detail.sel.e1===String(Math.round(dash.records.estimated1RM.value/100)),
            full:directory.hist?.workouts.length};directory.unmount();
        const priorPasses=measures.map(m=>m.globalReplayPasses);
        const incrementalStart=measures.length;
        // A new workspace revision with identical finished workouts must
        // recompute global evidence, but can reuse all verified local receipts.
        saved={...structuredClone(w),revision:w.revision+1};
        const metadata=await control.readHistory(q),metadataCold=await cold.readHistory(q);
        const removed=saved.finishedWorkouts.pop();
        saved.revision++;
        const removedPage=await control.readHistory(q),removedCold=await cold.readHistory(q);
        saved.finishedWorkouts.push(removed);saved.revision++;
        const appendedPage=await control.readHistory(q),appendedCold=await cold.readHistory(q);
        const incremental=measures.slice(incrementalStart).map(m=>m.receiptMetrics);
        const incrementalExact=[metadata,removedPage,appendedPage].every(p=>p.status==='training_history_ready')&&
            JSON.stringify(metadata)===JSON.stringify(metadataCold)&&JSON.stringify(removedPage)===JSON.stringify(removedCold)&&
            JSON.stringify(appendedPage)===JSON.stringify(appendedCold);
        return {discoveryHistory,incremental,incrementalExact,strengthPoints:strength.points?.length,sourceStrengthTotal:dash.strengthEvidenceTotal,recentSample:dash.strengthEvidence?.length,
            chartPoints:chart.dots.length,actualAdded:130,total:pages[0].total,counts:pages.map(p=>p.workouts.length),
            firstThree:measures.slice(0,3),canonicalHashMs,times,
            passes:priorPasses,exact:equal,detached:cleanEqual,
            originalAuthority:pages[0].workouts.every(x=>x.recapEvidence.records.available),
            reorderRefused,corruptRefused:invalid.status==='training_history_ready'&&invalid.workouts[0].recapEvidence.records.available===false,
            negativeCacheExact:JSON.stringify(invalid)===JSON.stringify(invalidRepeat),restored:JSON.stringify(restored)===JSON.stringify(pages[0]),
            writes,noOriginalMutation:original===JSON.stringify(await store.read())};
    });
    assert.equal(cacheProof.actualAdded,130);assert.ok(cacheProof.total>=130);
    assert.ok(cacheProof.strengthPoints>=130);assert.equal(cacheProof.strengthPoints,cacheProof.sourceStrengthTotal);
    assert.equal(cacheProof.recentSample,30);assert.equal(cacheProof.chartPoints,cacheProof.strengthPoints);
    assert.deepEqual(cacheProof.counts.slice(0,2),[50,50]);assert.ok(cacheProof.counts[2]>=30);
    assert.deepEqual(cacheProof.passes,[1,0,0,0,0,1,1,0,1]);
    assert.equal(cacheProof.incrementalExact,true);
    assert.equal(cacheProof.discoveryHistory.visits,cacheProof.discoveryHistory.expected);assert.ok(cacheProof.discoveryHistory.visits>=130);
    assert.equal(cacheProof.discoveryHistory.full,133);assert.equal(cacheProof.discoveryHistory.exactTop,true);assert.equal(cacheProof.discoveryHistory.exactEstimate,true);
    assert.deepEqual(cacheProof.incremental.map(m=>[m.replayed,m.reused]),[[0,133],[0,132],[1,132]]);
    for(const k of ['exact','detached','originalAuthority','reorderRefused','corruptRefused','negativeCacheExact','restored','noOriginalMutation'])
        assert.equal(cacheProof[k],true,k+': '+JSON.stringify(cacheProof));
    assert.equal(cacheProof.writes,0);
    console.log('M3E_EXACT_HISTORY_RECORD_CACHE',JSON.stringify(cacheProof));

    // Actual three finished quick workouts, no selected program: the
    // existing Progress model must show all six recorded working sets,
    // not invent a weekly planned target for them.
    const weekly=await page.evaluate(async()=>{
        const {session,store}=globalThis.__dev;
        const {ProgressAdapter}=await import('/ui-next/adapters/Progress.js');
        const screen=await session.read(),before=await store.read();
        const a=new ProgressAdapter({session,screen,params:{tab:'vol'},wide:false});
        await a.load();
        const v=a.renderVals(),e=v.volumeEvidence;
        a.unmount();
        return {scope:e?.scope,sets:e?.rows.reduce((n,w)=>n+w.actual,0),rows:e?.rows.length,
            targetsUnknown:e?.rows.every(w=>w.planned===null),markersHidden:v.weeksV.every(w=>!w.plannedKnown),
            noWrites:JSON.stringify(before)===JSON.stringify(await store.read())};
    });
    assert.deepEqual(weekly,{scope:'all_recorded',sets:6,rows:8,targetsUnknown:true,markersHidden:true,noWrites:true});
    console.log('M3E_ACTUAL_WEEKLY_VOLUME',JSON.stringify(weekly));

    // Start a real quick workout with no selected program. Same exercise as
    // three prior workouts, but a different registered equipment/unit scope.
    const quickResume=await page.evaluate(async()=>{
        const {session,store}=globalThis.__dev;
        const {todayModel}=await import('/ui-next/models/today.mjs');
        const {WorkoutAdapter}=await import('/ui-next/adapters/Workout.js');
        const initial=await session.read();
        const start=await session.reviewFreestyleStart({workspaceRevision:initial.workspaceRevision,choices:[
            {exerciseId:'db_curl',gymId:'recap-test-gym',equipmentInstanceId:'metric-curl',attachmentId:'none',
            targets:[{load:10,unit:'kg',reps:6,rir:2,restSeconds:60},{load:10,unit:'kg',reps:6,rir:2,restSeconds:60}]}]});
        if(start.status!=='freestyle_issuance_review')throw Error(JSON.stringify(start));
        const accepted=await session.acceptFreestyleStart({review:start,accepted:true});
        if(accepted.status!=='training_ready')throw Error(JSON.stringify(accepted));
        const screen=await session.read(),before=JSON.stringify(await store.read()),m=todayModel(screen);
        const a=new WorkoutAdapter({session,screen,params:{}});
        await a.loadHistory();
        const ex=a.model()[0],history=a.sessions(ex),best=a.best(ex);
        const proof={state:m.state,title:m.title,dose:m.dose,noPlan:!screen.selectedPlanId,
            unit:ex.unit,priorWorkouts:a.hist?.workouts?.length,matchingHistory:history.length,best,
            noWrites:before===JSON.stringify(await store.read())};
        await globalThis.__nx.refresh();globalThis.__nx.go('Main');
        return proof;
    });
    assert.deepEqual(quickResume,{state:'resume',title:'Quick workout',dose:'0 of 2 working sets logged',
        noPlan:true,unit:'kg',priorWorkouts:3,matchingHistory:0,best:null,noWrites:true});
    await page.waitForSelector('[data-route="Main"] [data-today-primary="resume"]',{timeout:30000});
    console.log('M3E_TODAY_QUICK_RESUME_LOGGER_SCOPE',JSON.stringify({...quickResume,mountedToday:true}));

    // Actual two-set quick workout. Hold completion response after the
    // durable commit, issue another tap, then reopen on a new timebase.
    const reliability=await page.evaluate(async()=>{
        const {session,store,controller}=globalThis.__dev;
        const {WorkoutAdapter}=await import('/ui-next/adapters/Workout.js');
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const screen=await session.read(),initial=await store.read();
        const row=initial.activeWorkout.rows.find(r=>r.status==='pending'&&r.kind==='working');
        const actual={load:10,unit:'kg',reps:6,rir:2,rirSource:'reported'};
        let entered,release,calls=0;
        const started=new Promise(r=>{entered=r;}),hold=new Promise(r=>{release=r;});
        const wrapped={...session,event:async q=>{calls++;const r=await session.event(q);entered(r);await hold;return r;}};
        const a=new WorkoutAdapter({session:wrapped,screen,params:{},refresh:()=>session.read()});
        const save=a.ev('complete',{rowId:row.id,actual});
        const first=await Promise.race([started.then(r=>({entered:true,status:r.status})),save.then(r=>({entered:false,status:r.status}))]);
        if(!first.entered||first.status!=='training_ready'){release();throw Error(JSON.stringify(first));}
        const duplicate=await a.ev('complete',{rowId:row.id,actual}),busyNotSuccess=a.fail(duplicate);
        release();const saved=await save;
        if(saved.status!=='training_ready')throw Error(JSON.stringify(saved));
        const after=await store.read();a.unmount();
        if(!after.activeWorkout.timer)throw Error('Expected ordinary rest countdown');
        let elapsedMs=0,wallDrift=0;const wall=after.activeWorkout.lastEventAt+120000,timebaseId=crypto.randomUUID();
        const cold=createTrainingScreenSession(controller,{newId:()=>crypto.randomUUID(),today:()=> '2026-12-15',
            clock:()=>({timebaseId,wallMs:wall+elapsedMs+wallDrift,elapsedMs})});
        const coldScreen=await cold.read(),clockBefore=await cold.reviewClock();
        const b=new WorkoutAdapter({session:cold,screen:coldScreen,params:{},refresh:()=>cold.read()});
        let delivered=0;b.deliverRestAlert=()=>{delivered++;};
        await b.restAlert();const beforeRecoveryDelivery=delivered;
        const recovered=await b.recover();
        if(!recovered)throw Error(JSON.stringify(b.lastResult));
        const projected=await cold.reviewClock(),recoveredStore=await store.read();
        // Exercise the existing board's numeric binding with a real engine
        // projection: a wall jump must not consume remaining measured rest.
        elapsedMs=15000;wallDrift=3600000;
        const beforeDisplay=await store.read();
        await b.restAlert();
        const {loggerClockValues}=await import('/ui-next/models/logger-clock.mjs');
        const values=loggerClockValues(b.active,b.screen.workspaceRevision,b.clockProjection);
        const board=b.renderVals();
        const display={remaining:values.left,boardRest:board.restTxt,boardElapsed:board.elapsed,
            wallDiscontinuity:b.clockProjection?.wallDiscontinuity,over:values.over,
            readOnly:JSON.stringify(beforeDisplay)===JSON.stringify(await store.read())};
        if(display.remaining!==45||display.boardRest!=='0:45'||display.wallDiscontinuity!==true||
            display.over||!display.readOnly)throw Error(JSON.stringify(display));
        elapsedMs=61000;wallDrift=0;
        let reviewEntered,reviewRelease,ackCalls=0;
        const reviewStarted=new Promise(r=>{reviewEntered=r;}),reviewHold=new Promise(r=>{reviewRelease=r;});
        const delayed={...cold,reviewClock:async()=>{const r=await cold.reviewClock();reviewEntered(r);await reviewHold;return r;},
            acknowledgeRestAlert:async q=>{ackCalls++;return cold.acknowledgeRestAlert(q);}};
        const stale=new WorkoutAdapter({session:delayed,screen:await cold.read(),params:{},refresh:()=>cold.read()});
        stale.deliverRestAlert=()=>{delivered++;};
        const alert=stale.restAlert();
        const due=await Promise.race([reviewStarted.then(r=>({entered:true,due:!!r.restAlert})),alert.then(()=>({entered:false}))]);
        if(!due.entered||!due.due){reviewRelease();throw Error(JSON.stringify(due));}
        stale.unmount();reviewRelease();await alert;
        const beforeAck=await store.read();
        const beforeDue=await cold.reviewClock();
        if(beforeDue.status!=='workout_clock_ready'||!beforeDue.restAlert)
            throw Error('Exact due clock unavailable before ack: '+JSON.stringify({status:beforeDue.status,reason:beforeDue.reason,
                workspaceRevision:beforeAck.revision,adapterRevision:b.screen.workspaceRevision,ack:beforeAck.restAlertAcknowledgedId??null}));
        const attempts=[];
        b.ctx={...b.ctx,session:{...cold,acknowledgeRestAlert:async q=>{
            const result=await cold.acknowledgeRestAlert(q);
            attempts.push({status:result.status,reason:result.reason,detail:result.detail});
            return result;
        }}};
        await b.restAlert();await b.restAlert();
        const final=await store.read(),afterAck=await cold.reviewClock();
        if(delivered!==1||final.revision!==beforeAck.revision+1||afterAck.status!=='workout_clock_ready'||afterAck.restAlert||
            final.restAlertAcknowledgedId!==beforeDue.restAlert.id)
            throw Error('Durable rest alert acceptance: '+JSON.stringify({attempts,delivered,delta:final.revision-beforeAck.revision,
                adapterRevision:b.screen.workspaceRevision,adapterWorkoutRevision:b.active?.revision,projectionStatus:b.clockProjection?.status,
                projectionReason:b.clockProjection?.reason,afterStatus:afterAck.status,afterReason:afterAck.reason,
                ackMatches:final.restAlertAcknowledgedId===beforeDue.restAlert.id,afterDue:!!afterAck.restAlert}));
        b.unmount();
        globalThis.__keyboardLogger={session:cold,store,before:final,advance:()=>{elapsedMs+=1000;}};
        return {oneEvent:calls===1,duplicate:duplicate.status,busyNotSuccess,
            performed:after.activeWorkout.rows.filter(r=>r.status==='performed'&&r.kind==='working').length,
            firstRevisionDelta:after.revision-initial.revision,clockRefused:clockBefore.status!=='workout_clock_ready',
            beforeRecoveryDelivery,recovered,remaining:projected.remainingSeconds,
            actualPreserved:JSON.stringify(after.activeWorkout.rows)===JSON.stringify(recoveredStore.activeWorkout.rows),
            staleAckCalls:ackCalls,delivered,ackRevisionDelta:final.revision-beforeAck.revision,
            display,noRepeatedDue:!afterAck.restAlert,finalPerformed:final.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length};
    });
    assert.deepEqual(reliability,{oneEvent:true,duplicate:'busy',busyNotSuccess:true,performed:1,firstRevisionDelta:1,
        clockRefused:true,beforeRecoveryDelivery:0,recovered:true,remaining:60,actualPreserved:true,staleAckCalls:0,
        delivered:1,ackRevisionDelta:1,display:reliability.display,noRepeatedDue:true,finalPerformed:1});
    assert.equal(reliability.display.boardRest,'0:45');
    assert.equal(reliability.display.readOnly,true);
    console.log('M3E_LOGGER_MONOTONIC_BOARD',JSON.stringify(reliability.display));
    console.log('M3E_LOGGER_COLD_REST_DUPLICATE',JSON.stringify(reliability));

    const journeyFailures=[];
    try{
    // Actual existing mounted logger, keyboard edits and native keyboard
    // activation of its existing Log button (no new visual controls).
    await page.evaluate(async()=>{
        const {session,store}=globalThis.__keyboardLogger;
        const {NextApp}=await import('/ui-next/app.js');
        const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
        const host=document.createElement('div');host.id='keyboard-logger-mount';document.body.append(host);
        const root=createRoot(host);
        const calls=[];
        const traced={...session,event:async q=>{const result=await session.event(q);calls.push({type:q.type,rowId:q.rowId,actual:q.actual,status:result.status,reason:result.reason,detail:result.detail});return result;}};
        globalThis.__keyboardLogger.calls=calls;
        root.render(createElement(NextApp,{session:traced,initial:await session.read(),initialRoute:'Workout'}));
        Object.assign(globalThis.__keyboardLogger,{root,host});
    });
    const kroot='#keyboard-logger-mount';
    await page.waitForSelector(kroot+' input[aria-label="Set 2 reps"]',{timeout:30000});
    await page.focus(kroot+' input[aria-label="Set 2 reps"]');
    await page.keyboard.down('Control');await page.keyboard.press('a');await page.keyboard.up('Control');await page.keyboard.type('7');
    await page.waitForFunction(()=>document.querySelector('#keyboard-logger-mount input[aria-label="Set 2 reps"]')?.value==='7');
    await page.evaluate(()=>globalThis.__keyboardLogger.advance());
    await page.focus(kroot+' button[aria-label="Log set 2"]');
    await page.keyboard.press('Enter');
    await page.waitForFunction(async()=>{const w=await globalThis.__keyboardLogger.store.read();return w.activeWorkout?.rows.filter(r=>r.kind==='working'&&r.status==='performed').length===2;},{timeout:30000});
    const keyboard=await page.evaluate(async()=>{
        const k=globalThis.__keyboardLogger,w=await k.store.read(),row=w.activeWorkout.rows.filter(r=>r.kind==='working').at(-1);
        return {actual:row.actual.reps,unit:row.actual.unit,delta:w.revision-k.before.revision,oldPreserved:JSON.stringify(w.activeWorkout.rows[0].actual)===JSON.stringify(k.before.activeWorkout.rows[0].actual)};
    });
    assert.deepEqual(keyboard,{actual:7,unit:'kg',delta:1,oldPreserved:true});
    console.log('M3E_MOUNTED_LOGGER_KEYBOARD',JSON.stringify(keyboard));
    // Correct one field in the just-logged actual. The unedited reps
    // differ from the issued target and must not be silently reset.
    await page.waitForSelector(kroot+' button[aria-label="Log set 2"][aria-pressed="true"]',{timeout:30000});
    // Selecting a compact set replaces its inputs with the existing
    // expanded editor. Focus the replacement, not the removed element.
    await page.focus(kroot+' input[aria-label="Set 2 weight"]');
    await page.waitForSelector(kroot+' input.disp[aria-label="Set 2 weight"]',{timeout:30000});
    await page.focus(kroot+' input.disp[aria-label="Set 2 weight"]');
    await page.waitForFunction(()=>document.activeElement?.matches('#keyboard-logger-mount input.disp[aria-label="Set 2 weight"]'));
    await page.keyboard.down('Control');await page.keyboard.press('a');await page.keyboard.up('Control');await page.keyboard.type('15');
    await page.waitForFunction(()=>document.querySelector('#keyboard-logger-mount input.disp[aria-label="Set 2 weight"]')?.value==='15'&&document.querySelector('#keyboard-logger-mount button[aria-label="Log set 2"]')?.textContent.includes('Save'));
    await page.evaluate(()=>globalThis.__keyboardLogger.advance());
    await page.focus(kroot+' button[aria-label="Log set 2"]');await page.keyboard.press('Enter');
    await page.waitForFunction(async()=>{const w=await globalThis.__keyboardLogger.store.read();return w.activeWorkout?.rows.filter(r=>r.kind==='working').at(-1)?.actual?.load===15;},{timeout:30000});
    const corrected=await page.evaluate(async()=>{const k=globalThis.__keyboardLogger,w=await k.store.read(),r=w.activeWorkout.rows.filter(r=>r.kind==='working').at(-1);
        return {load:r.actual.load,reps:r.actual.reps,unit:r.actual.unit,delta:w.revision-k.before.revision,performed:w.activeWorkout.rows.filter(r=>r.kind==='working'&&r.status==='performed').length};});
    assert.deepEqual(corrected,{load:15,reps:7,unit:'kg',delta:2,performed:2});
    console.log('M3E_MOUNTED_LOGGER_ACTUAL_EDIT',JSON.stringify(corrected));
    // The mounted edit is durable before the shell's final asynchronous
    // refresh completes. Wait for acknowledgement and remove its live
    // timers before constructing the independent adapter race.
    await page.waitForSelector(kroot+' button[aria-label="Log set 2"][aria-pressed="true"]',{timeout:30000});
    await page.evaluate(()=>{const k=globalThis.__keyboardLogger;k.root.unmount();k.host.remove();});
    // Exercise the actual adapter with a held response after durable commit.
    // A newer draft must survive the earlier acknowledgement unchanged.
    const race=await page.evaluate(async()=>{
        const k=globalThis.__keyboardLogger,{WorkoutAdapter}=await import('/ui-next/adapters/Workout.js');
        const readReady=async()=>{
            for(let i=0;i<80;i++){
                const screen=await k.session.read();
                if(screen.reason!=='TRAINING_COMMAND_PENDING')return screen;
                await new Promise(r=>setTimeout(r,25));
            }
            throw Error('Independent logger screen remained pending');
        };
        const screen=await readReady();
        if(!['training_screen_ready','training_screen_selection_required'].includes(screen.status)||!screen.freestyleView?.activeWorkout&&!screen.view?.activeWorkout)
            throw Error('Independent logger screen unavailable: '+JSON.stringify({status:screen.status,reason:screen.reason}));
        let entered,release;const reached=new Promise(r=>entered=r),hold=new Promise(r=>release=r);
        // A transient busy refusal is NOT a durable edit acknowledgement.
        // Let the real adapter retry that refusal before holding the
        // first terminal response. Otherwise the test itself stalls the
        // retry while incorrectly calling a busy response a commit.
        let pendingAttempts=0,terminalAttempts=0;
        const traced={...k.session,event:async q=>{
            const result=await k.session.event(q);
            if(result?.reason==='TRAINING_COMMAND_PENDING'){pendingAttempts++;return result;}
            terminalAttempts++;entered(result);await hold;return result;
        }};
        const a=new WorkoutAdapter({session:traced,screen,params:{},refresh:readReady});
        const before=await k.store.read(),row=before.activeWorkout.rows.filter(r=>r.kind==='working').at(-1);
        a.setDraft(row,{w:'10'});k.advance();
        const tap=a.renderVals().sets.find(s=>s.label==='2').tap;
        // Real session contention, not a synthetic return value. read()
        // acquires the command lane synchronously until its async read
        // settles. The first tap must receive PENDING without writing.
        const competingRead=k.session.read();
        tap();
        await competingRead;
        const applied=await reached;
        if(applied.status!=='training_ready'){release();throw Error(JSON.stringify(applied));}
        a.setDraft(row,{w:'5'});
        release();
        for(let i=0;i<80&&(a.busy||a.eventBusy);i++)await new Promise(r=>setTimeout(r,25));
        const after=await k.store.read(),v=a.renderVals().sets.find(s=>s.label==='2');
        const result={committed:after.activeWorkout.rows.filter(r=>r.kind==='working').at(-1).actual.load,
            draft:v.w,reps:v.r,label:v.logLbl,revisionDelta:after.revision-before.revision,busy:!!(a.busy||a.eventBusy)};
        a.unmount();
        if(pendingAttempts<1||terminalAttempts!==1)throw Error('Actual command contention not demonstrated '+JSON.stringify({pendingAttempts,terminalAttempts}));
        console.log('M3E_LOGGER_REAL_COMMAND_CONTENTION',JSON.stringify({pendingAttempts,terminalAttempts,oneCommit:result.revisionDelta===1,newerDraft:result.draft==='5'}));
        return result;
    });
    assert.deepEqual(race,{committed:10,draft:'5',reps:'7',label:'Save',revisionDelta:1,busy:false});
    console.log('M3E_LOGGER_NEWER_DRAFT_OWNERSHIP',JSON.stringify(race));


    }catch(error){
        const diagnostic=await page.evaluate(async()=>{
            const k=globalThis.__keyboardLogger,w=await k.store.read(),root=k.host;
            const weight=root?.querySelector('input[aria-label="Set 2 weight"]'),reps=root?.querySelector('input[aria-label="Set 2 reps"]'),button=root?.querySelector('button[aria-label="Log set 2"]');
            const result={calls:k.calls,actual:w.activeWorkout?.rows.filter(r=>r.kind==='working').at(-1)?.actual,
                weight:weight?.value,reps:reps?.value,button:button?.textContent,pressed:button?.getAttribute('aria-pressed'),text:root?.innerText.slice(-1500)};
            if(k.host?.isConnected)k.root?.unmount();k.host?.remove();return result;
        });
        console.error('M3E_KEYBOARD_EDIT_DIAGNOSTIC',JSON.stringify(diagnostic));
        journeyFailures.push('keyboard: '+String(error));
    }

    try{
    // Independent disposable CAS workspace, reviewed explicit cycle and
    // strict calendar; no fabricated completed workouts or plan state.
    const cycle=await page.evaluate(async()=>{
        const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
        const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
        const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
        const {ProgressAdapter}=await import('/ui-next/adapters/Progress.js');
        const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
        const {NextApp}=await import('/ui-next/app.js');
        const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
        let w={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},serial=0,date='2026-11-30',elapsed=0;
        const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
            if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
            w=structuredClone(next);return true;}};
        const controller=createBrowserTrainingController(store);
        let timebase='cycle-0';
        const session=createTrainingScreenSession(controller,{today:()=>date,newId:()=> 'dose-'+(++serial),
            clock:()=>({timebaseId:timebase,wallMs:Date.parse(date+'T12:00:00Z')+elapsed,elapsedMs:elapsed})});
        const expect=(result,status,label)=>{if(result.status!==status)throw Error(label+': '+JSON.stringify({status:result.status,reason:result.reason,detail:result.detail}).slice(0,5000));return result;};
        const ids=['neutral_pulldown','overhead_cable_triceps','cable_curl'];
        const days=['d1','d2'].map(id=>({id,maximumSeconds:3600,overheadSeconds:420,maxVisits:4,maxBarbellVisits:0}));
        const phase=(id,phase,weeks,sets)=>({id,phase,weeks,days,
            visits:days.flatMap(d=>ids.map((exerciseId,i)=>({id:d.id+':'+exerciseId,exerciseId,dayId:d.id,
                role:i===0?'hypertrophy_compound':'hypertrophy_isolation',requiredSets:sets,minimumVisitSets:sets,maximumSets:sets,
                setupSeconds:45,activeSeconds:35,restSeconds:i===0?150:90}))),
            doseCurve:{entryPermille:1000,exitPermille:1000},minimumWorkingSets:6*sets,maximumWorkingSets:6*sets,
            minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null});
        const preferences={name:'Disposable weekly dose cycle',split:'custom',experience:'advanced',focus:['lats','triceps'],includeWarmups:false,allowSupersets:false,readinessMode:'advisory'};
        const initial=await session.read();
        const created=expect(await session.reviewCreatePlan({workspaceRevision:initial.workspaceRevision,operation:'create_cycle',kind:'explicit',preferences,
            input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
                athleteDoseBounds:[{id:'direct.lats',min:0,preferred:0,max:20000,weight:3},{id:'direct.triceps',min:0,preferred:0,max:20000,weight:3}],phases:[phase('h','hypertrophy_accumulation',2,4),phase('r','recovery',1,2)]},
            calendar:{mode:'strict',anchorDate:date,minimumGapDays:1,patterns:[{dayId:'d1',offset:0},{dayId:'d2',offset:3}]} }),
            'operation_review','create review');
        expect(await session.acceptPlanSettings({accepted:true,fingerprint:created.approvalFingerprint}),'transaction_committed','create');
        const gym={id:'dose-gym',label:'Disposable cable gym',active:true,equipment:['cable'],
            stocks:[{id:'stack',label:'Cable',inventory:{kind:'grid',unit:'lb',minimum:5,maximum:200,increment:5}}],
            movements:ids.map(exerciseId=>({exerciseId,defaultId:'A',variants:[{id:'A',label:'Cable',active:true,stockId:'stack',attachments:['none'],defaultAttachmentId:'none'}]}))};
        let screen=await session.read(),gymView=await controller.readGyms();
        const request={operationId:'dose-gym-create',expectedWorkspaceRevision:screen.workspaceRevision,expectedRegistryRevision:gymView.registry.revision,defaultGymId:gym.id,gyms:[gym]};
        const review=await controller.reviewGyms(request);
        expect(await controller.saveGyms({request,review,approval:{accepted:true,fingerprint:review.approvalFingerprint}}),'gym_registry_update_ready','gym');
        const change=async(calendar)=>{
            const screen=await session.read();
            const rev=expect(await session.reviewPlanSettings({workspaceRevision:screen.workspaceRevision,kind:'calendar',calendar}),'operation_review','calendar '+calendar.action);
            expect(await session.acceptPlanSettings({accepted:true,fingerprint:rev.approvalFingerprint}),'transaction_committed','calendar commit');
        };
        const setDate=d=>{date=d;elapsed=0;timebase='cycle-'+d;};
        const perform=async(maximumMinutes=null)=>{
            const screen=await session.read();
            // Review a known starting load for every first-session slot.
            // Time-limited omissions must have issued intent, not inferred
            // load from an unperformed first-exposure row.
            const calibrations=date==='2026-11-30'?screen.view.nextSession.session.exercises.map(e=>({slotId:e.slotId,load:40})):[];
            let start;
            for(let i=0;i<12;i++){
                start=await session.reviewStart({workspaceRevision:screen.workspaceRevision,calibrations,maximumMinutes});
                if(start.status==='workout_start_review')break;
                if(start.reason!=='LOAD_REVIEW_REQUIRED'||start.detail?.reviewed?.reason!=='CALIBRATION_REQUIRED')break;
                calibrations.push({slotId:start.detail.slotId,load:40});
            }
            if(start.status!=='workout_start_review'){
                const current=await store.read(),plan=current.plans.find(p=>p.id===screen.selectedPlanId);
                console.log('M3E_STRICT_ISSUANCE_DIAGNOSTIC',JSON.stringify({date,reason:start.detail?.reviewed?.reason,
                    slotId:start.detail?.slotId,session:screen.view.nextSession?.session?.exercises?.find(e=>e.slotId===start.detail?.slotId),
                    receipts:current.coachingReceipts.filter(r=>r.identity?.slotId===start.detail?.slotId).slice(-3),
                    planRevision:plan?.revision}));
            }
            expect(start,'workout_start_review','start '+date);
            const rd=start.request?.readiness;
            expect(await session.acceptStart(rd?.accepted===true?{readinessAccepted:true,readinessReview:rd.review}:{}),'training_ready','accept '+date);
            const issued=(await store.read()).activeWorkout;
            const omitted=issued.rows.filter(r=>r.kind==='working'&&r.status==='skipped').length;
            let performed=0;
            for(let i=0;i<100;i++){
                const current=await store.read(),active=current.activeWorkout,row=active.rows.find(r=>r.status==='pending');
                if(!row)break;
                elapsed+=120000;
                const t=row.target??row.issuedTarget;
                expect(await session.event({workspaceRevision:current.revision,workoutRevision:active.revision,type:'complete',rowId:row.id,
                    actual:{load:t.load??40,unit:t.unit,reps:Array.isArray(t.reps)?t.reps[0]:t.reps,rir:row.kind==='warmup'?null:t.rir??2,
                        ...(row.kind==='warmup'?{}:{rirSource:'reported'})}}),'training_ready','complete '+date);
                if(row.kind==='working')performed++;
            }
            elapsed+=120000;
            const current=await store.read();
            expect(await session.event({workspaceRevision:current.revision,workoutRevision:current.activeWorkout.revision,type:'finish'}),'training_ready','finish '+date);
            return {performed,omitted};
        };
        const first=await perform(20);
        if(first.omitted<=0||first.performed<=0||first.performed+first.omitted!==12)throw Error('Expected shortened issuance: '+JSON.stringify(first));
        setDate('2026-12-01');
        const readyScreen=await session.read(),readinessBefore=JSON.stringify(await store.read());
        const readinessRequest={workspaceRevision:readyScreen.workspaceRevision,planId:readyScreen.selectedPlanId,
            planRevision:readyScreen.view.planRevision,sessionId:readyScreen.view.calendar.next.id};
        const readiness=expect(await session.readTodayReadiness(readinessRequest),'today_readiness_ready','actual recent readiness');
        const staleRead=await session.readTodayReadiness({...readinessRequest,workspaceRevision:readinessRequest.workspaceRevision-1});
        if(readiness.review.reviewedWorkoutIds.length!==1||!readiness.review.historyComplete||readiness.mayAutoApply!==false||
            staleRead.reason!=='TODAY_READINESS_VIEW_STALE_OR_ACTIVE'||readinessBefore!==JSON.stringify(await store.read()))
            throw Error('Invalid read-only readiness evidence: '+JSON.stringify({readiness,staleRead}));
        const readinessProof={actualWorkouts:readiness.review.reviewedWorkoutIds.length,historyComplete:readiness.review.historyComplete,
            staleRefused:true,readOnly:true,mayAutoApply:false};
        setDate('2026-12-03');
        await change({action:'skip',sessionId:(await session.read()).view.calendar.next.id,reason:'disposable test skip'});
        setDate('2026-12-07');
        await change({action:'move_session',sessionId:(await session.read()).view.calendar.next.id,date:'2026-12-08'});
        setDate('2026-12-08');const second=await perform();
        setDate('2026-12-10');await change({action:'skip',sessionId:(await session.read()).view.calendar.next.id,reason:'disposable test skip'});
        setDate('2026-12-14');const third=await perform();
        setDate('2026-12-16');
        screen=await session.read();const before=JSON.stringify(await store.read());
        const adapter=new ProgressAdapter({session,screen,params:{tab:'vol'},wide:false});
        await adapter.load();
        const v=adapter.renderVals(),e=v.volumeEvidence;
        if(!e)throw Error('Missing weekly evidence');
        const latest=e.rows.slice(-3).map(x=>({date:x.date,planned:x.planned,actual:x.actual,skipped:x.skippedPlanned,extra:x.extraActual}));
        const plan=screen.view.plan,coachRequest={workspaceRevision:screen.workspaceRevision,planId:plan.id,planRevision:plan.revision};
        const hEvidence=expect(await session.readCoachBlockEvidence({...coachRequest,blockId:plan.weeks[0].blockId}),'coach_block_evidence_ready','hypertrophy Coach evidence');
        const rEvidence=expect(await session.readCoachBlockEvidence({...coachRequest,blockId:plan.weeks[2].blockId}),'coach_block_evidence_ready','recovery Coach evidence');
        const {createBrowserTrainingController:coachController}=await import('/rewrite-engine/browser-training-controller.mjs');
        const isolatedCoach=structuredClone(await store.read()),selectedRecovery=plan.weeks[2].id;
        const unrelatedCoach=isolatedCoach.finishedWorkouts.find(x=>x.issuance.weekId!==selectedRecovery);
        unrelatedCoach.rows.find(x=>x.actual).actual.reps+=1;
        let coachWrites=0;
        const coachRead=coachController({read:async()=>structuredClone(isolatedCoach),compareAndSwap:async()=>{coachWrites++;throw Error('Unexpected write');}});
        const blockRequest={...coachRequest,blockId:plan.weeks[2].blockId,asOf:Date.parse('2026-12-26T12:00Z')};
        const corruptCoach=await coachRead.readCoachBlockEvidence(blockRequest);
        const futureCoach=await coachRead.readCoachBlockEvidence({...blockRequest,asOf:1});
        const coachScopeProof={localDose:corruptCoach.performed,globalRecordsWithheld:corruptCoach.recordGroups===null,
            historicalNoAssessment:hEvidence.assessment===null,futureRefused:futureCoach.reason==='COACH_BLOCK_REPLAY_REQUIRED',writes:coachWrites};
        const staleCoach=await session.readCoachBlockEvidence({...coachRequest,workspaceRevision:coachRequest.workspaceRevision-1,blockId:plan.weeks[0].blockId});
        const {CoachAdapter}=await import('/ui-next/adapters/Coach.js');
        const coach=new CoachAdapter({session,screen,params:{},go:()=>{}});await coach.load();
        const coachRows=coach.renderVals().evidence;coach.unmount();
        const summary=e=>({scheduled:e.scheduledPlanned,resolved:e.resolvedPlanned,performed:e.performed,skippedDose:e.skippedPlanned,completed:e.completed,skipped:e.skipped,remaining:e.remaining,mayAutoApply:e.mayAutoApply});
        const coachProof={hypertrophy:summary(hEvidence),recovery:summary(rEvidence),scope:coachScopeProof,stale:staleCoach.reason,display:coachRows[0]?.v,noWrites:before===JSON.stringify(await store.read())};
        const result={latest,first,second,third,readinessProof,coachProof,workouts:w.finishedWorkouts.length,phases:screen.view.plan.weeks.map(x=>x.phase),
            rescheduled:screen.view.plan.calendar.entries.some(x=>x.date==='2026-12-08'&&x.status==='completed'),
            noWrites:before===JSON.stringify(await store.read())};
        // Actual mounted replacement route, separate root, no changes to
        // designer components. Existing shell uses exact same session.
        const host=document.createElement('div');host.id='dose-cycle-mount';document.body.append(host);
        const mounted=createRoot(host);mounted.render(createElement(NextApp,{session,initial:screen,initialRoute:'Progress'}));
        globalThis.__doseCycle={session,store,before,mounted,host};
        adapter.unmount();
        return result;
    });
    assert.deepEqual(cycle.latest,[
        {date:'2026-11-30',planned:24,actual:cycle.first.performed,skipped:12,extra:0},
        {date:'2026-12-07',planned:24,actual:12,skipped:12,extra:0},
        {date:'2026-12-14',planned:12,actual:6,skipped:0,extra:0}]);
    assert.deepEqual(cycle.phases,['hypertrophy_accumulation','hypertrophy_accumulation','recovery']);
    assert.equal(cycle.workouts,3);assert.equal(cycle.rescheduled,true);assert.equal(cycle.noWrites,true);
    assert.deepEqual(cycle.coachProof.hypertrophy,{scheduled:48,resolved:48,performed:18,skippedDose:24,completed:2,skipped:2,remaining:0,mayAutoApply:false});
    assert.deepEqual(cycle.coachProof.recovery,{scheduled:12,resolved:6,performed:6,skippedDose:0,completed:1,skipped:0,remaining:1,mayAutoApply:false});
    assert.deepEqual(cycle.coachProof.scope,{localDose:6,globalRecordsWithheld:true,historicalNoAssessment:true,futureRefused:true,writes:0});
    assert.equal(cycle.coachProof.stale,'COACH_BLOCK_VIEW_STALE_OR_ACTIVE');assert.equal(cycle.coachProof.display,'6 / 6');assert.equal(cycle.coachProof.noWrites,true);
    console.log('M3E_ACTUAL_COACH_BLOCK_EVIDENCE',JSON.stringify(cycle.coachProof));
    console.log('M3E_ACTUAL_STRICT_PHASE_DATA',JSON.stringify(cycle));
    console.log('M3E_ACTUAL_TODAY_READINESS',JSON.stringify(cycle.readinessProof));
    await page.waitForFunction(()=>document.querySelector('#dose-cycle-mount [data-route="Progress"]'),{timeout:30000});
    await page.waitForSelector('#dose-cycle-mount [role="tab"]',{timeout:30000});
    await page.evaluate(()=>[...document.querySelectorAll('#dose-cycle-mount [role="tab"]')].find(x=>x.textContent==='Volume').click());
    await page.waitForFunction(()=>document.querySelector('#dose-cycle-mount')?.textContent.includes('Selected program · logged vs dated plan'),{timeout:30000});
    assert.equal(await page.evaluate(async()=>globalThis.__doseCycle.before===JSON.stringify(await globalThis.__doseCycle.store.read())),true);
    console.log('M3E_STRICT_PROGRESS_PHONE_MOUNTED');
    await page.setViewport({width:1024,height:900,isMobile:true,hasTouch:true});
    await page.waitForFunction(()=>matchMedia('(min-width: 840px)').matches&&!!document.querySelector('#dose-cycle-mount [role="tablist"][data-wide="true"]')&&!!document.querySelector('#dose-cycle-mount [role="tab"]'),{timeout:30000});
    await page.evaluate(()=>[...document.querySelectorAll('#dose-cycle-mount [role="tab"]')].find(x=>x.textContent==='Volume').click());
    await page.waitForFunction(()=>document.querySelector('#dose-cycle-mount')?.textContent.includes('Selected program · logged vs dated plan'),{timeout:30000});
    assert.equal(await page.evaluate(async()=>globalThis.__doseCycle.before===JSON.stringify(await globalThis.__doseCycle.store.read())),true);
    // Dedicated tablet Volume is separate from its overview chart.
    // It must expose the same selected-program data, never prototype copy,
    // and only render planned markers when dated targets are known.
    const tablet=await page.evaluate(()=>{
        const host=document.querySelector('#dose-cycle-mount');
        const text=host.innerText;
        // B1117: Progress follows the Android layout; a planned marker is the
        // bar's .plan tick, placed at the dated target's share of the chart.
        const markerNodes=[...host.querySelectorAll('.nx-wk .track .plan[data-planned]')];
        return {scope:text.includes('Selected program · logged vs dated plan'),note:text.includes('Skipped sessions retain planned dose.'),
            obsolete:text.includes('Week 5 is in progress'),markers:markerNodes.length,
            markerBottoms:markerNodes.map(x=>parseFloat(x.style.bottom)),
            volumeSelected:[...host.querySelectorAll('[role="tab"]')].find(x=>x.textContent==='Volume')?.getAttribute('aria-selected')};
    });
    assert.equal(tablet.scope,true);assert.equal(tablet.note,true);assert.equal(tablet.obsolete,false);
    assert.equal(tablet.volumeSelected,'true');assert.equal(tablet.markers,3);
    assert.ok(Math.abs(tablet.markerBottoms[0]-tablet.markerBottoms[1])<0.1);
    assert.ok(Math.abs(tablet.markerBottoms[2]*2-tablet.markerBottoms[0])<0.1);
    console.log('M3E_STRICT_PROGRESS_TABLET_MARKERS',JSON.stringify(tablet));
    assert.deepEqual(cycle.readinessProof,{actualWorkouts:1,historyComplete:true,staleRefused:true,readOnly:true,mayAutoApply:false});
    console.log('M3E_ACTUAL_TODAY_READINESS',JSON.stringify(cycle.readinessProof));
    console.log('M3E_ACTUAL_STRICT_PHASE_VOLUME',JSON.stringify({...cycle,phoneMounted:true,tabletMounted:true}));
    await page.evaluate(()=>{globalThis.__doseCycle.mounted.unmount();globalThis.__doseCycle.host.remove();});
    await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    await page.evaluate(async()=>{
        const d=globalThis.__doseCycle,{NextApp}=await import('/ui-next/app.js');
        const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
        const host=document.createElement('div');host.id='exact-coach-mount';document.body.append(host);
        const root=createRoot(host);root.render(createElement(NextApp,{session:d.session,initial:await d.session.read(),initialRoute:'Coach'}));
        d.coachHost=host;d.coachRoot=root;
    });
    await page.waitForFunction(()=>{
        const host=document.querySelector('#exact-coach-mount');
        return !!host?.querySelector('[data-route="Coach"]')&&host.innerText.includes('6 / 6')&&host.innerText.includes('working sets / resolved target');
    },{timeout:30000});
    const mountedCoach=await page.evaluate(async()=>{
        const d=globalThis.__doseCycle,text=d.coachHost.innerText;
        return {exactRecovery:text.includes('6 / 6'),resolvedTarget:text.includes('working sets / resolved target'),
            noWrites:d.before===JSON.stringify(await d.store.read())};
    });
    assert.deepEqual(mountedCoach,{exactRecovery:true,resolvedTarget:true,noWrites:true});
    console.log('M3E_MOUNTED_COACH_BLOCK_EVIDENCE',JSON.stringify(mountedCoach));
    await page.evaluate(()=>{const d=globalThis.__doseCycle;d.coachRoot.unmount();d.coachHost.remove();});


    }catch(error){journeyFailures.push('strict cycle: '+String(error));console.error('M3E_STRICT_CYCLE_FAILURE',String(error),error.stack);
        console.error('M3E_STRICT_MOUNT_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>({innerWidth,wide:matchMedia('(min-width: 840px)').matches,route:document.querySelector('#dose-cycle-mount [data-route]')?.dataset.route,boards:[...document.querySelectorAll('link[data-board]')].map(x=>x.dataset.board),tabs:[...document.querySelectorAll('#dose-cycle-mount [role="tab"]')].map(x=>({text:x.textContent,selected:x.getAttribute('aria-selected')})),text:document.querySelector('#dose-cycle-mount')?.innerText.slice(0,2000)}))));}
    try{
        await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
        // Mount the real logger against an independent copy of the actual
        // active quick workout plus reducer-replayed sparse history.
        await page.evaluate(async()=>{
            const k=globalThis.__keyboardLogger;
            const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
            const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
            const {issueWorkout,reduceWorkout}=await import('/rewrite-engine/session-runtime.mjs');
            const {NextApp}=await import('/ui-next/app.js');
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
            let w=structuredClone(await k.store.read()),reads=0,writes=0;
            const active=w.activeWorkout,row=active.rows.find(r=>r.kind==='working'),id=row.identity;
            const {unit}=row.actual;
            const scope=JSON.stringify([id.exerciseId,id.gymId,id.equipmentInstanceId,id.attachmentId,unit]);
            const start=active.issuance.issuedAt-10000000;
            for(let i=0;i<56;i++){
                const identity={...id,slotId:'sparse-'+i,exerciseId:i<4||i===55?id.exerciseId:'db_lateral_raise',
                    equipmentInstanceId:i===55?'different-machine':id.equipmentInstanceId};
                const load=i<4?15:5,reps=i<4?7+i:6;
                let result=issueWorkout({workoutId:'sparse-history-'+i,planRevision:'disposable-history',issuedAt:start+i*100000,
                    exercises:[{identity,unit,progressionContext:{phase:'hypertrophy_accumulation',method:'double',sets:1,reps:[6,10],rir:2},
                        targets:[{kind:'working',load,reps,rir:2,unit,restSeconds:60,owner:'prescription'}]}]});
                if(result.status!=='session_ready')throw Error(JSON.stringify(result));
                let state=result.state;
                for(const [type,extra] of [['complete',{rowId:state.rows[0].id,actual:{load,reps,unit,rir:2}}],['finish',{}]]){
                    result=reduceWorkout(state,{id:'sparse-'+i+'-'+type,workoutId:state.workoutId,type,expectedRevision:state.revision,at:state.lastEventAt+1000,...extra});
                    if(result.status!=='session_ready')throw Error(JSON.stringify(result));state=result.state;
                }
                w.finishedWorkouts.push(state);
            }
            const store={read:async()=>{reads++;return structuredClone(w);},compareAndSwap:async()=>{writes++;throw Error('Read-only mount');}};
            const controller=createBrowserTrainingController(store);
            const session=createTrainingScreenSession(controller,{newId:()=>crypto.randomUUID(),today:()=> '2026-12-15',
                clock:()=>({timebaseId:'sparse-cold',wallMs:active.lastEventAt+1000,elapsedMs:0})});
            const screen=await session.read(),before=JSON.stringify(w),counts={logger:0,history:0,performance:0},durations=[];
            let last=null;
            const traced={...session,readLoggerHistory:async q=>{counts.logger++;const t=performance.now();last=await session.readLoggerHistory(q);durations.push(performance.now()-t);return last;},
                readHistory:async q=>{counts.history++;return session.readHistory(q);},
                readPerformanceDashboard:async q=>{counts.performance++;return session.readPerformanceDashboard(q);}};
            const host=document.createElement('div');host.id='sparse-logger-mount';document.body.append(host);
            const root=createRoot(host);
            root.render(createElement(NextApp,{session:traced,initial:screen,initialRoute:'Workout'}));
            globalThis.__sparseLogger={host,root,scope,counts,durations,getLast:()=>last,proof:()=>({readOnly:before===JSON.stringify(w),writes,reads})};
        });
        await page.waitForFunction(()=>globalThis.__sparseLogger?.getLast()?.status==='logger_history_ready',{timeout:30000});
        await page.waitForSelector('#sparse-logger-mount button',{timeout:30000});
        // The logger itself reads only the batched logger history. B1131: the
        // History shortcut opens the exercise info sheet, which reads this
        // lift's full scoped history and records on demand.
        const mountCalls=await page.evaluate(()=>({...globalThis.__sparseLogger.counts}));
        await page.evaluate(()=>[...document.querySelectorAll('#sparse-logger-mount button')].find(x=>x.textContent.trim()==='History').click());
        await page.waitForFunction(()=>document.querySelector('#sparse-logger-mount')?.innerText.includes('15 × 10'),{timeout:30000});
        const sparse=await page.evaluate(()=>{
            const s=globalThis.__sparseLogger,r=s.getLast(),record=r.byScope[s.scope];
            return {calls:{...s.counts},sessions:record.sessions.map(x=>x.workoutId),best:record.best,
                historyText:s.host.innerText.includes('15 × 10'),performanceReplays:r.performanceReplays,
                elapsedMs:Math.round(s.durations[0]*100)/100,...s.proof()};
        });
        assert.deepEqual(mountCalls,{logger:1,history:0,performance:0});
        assert.ok(sparse.calls.history>=1&&sparse.calls.performance>=1,'the info sheet reads on demand');
        assert.deepEqual(sparse.sessions,['sparse-history-3','sparse-history-2','sparse-history-1','sparse-history-0']);
        assert.equal(sparse.best,20);assert.equal(sparse.performanceReplays,1);assert.equal(sparse.historyText,true);
        assert.equal(sparse.writes,0);assert.equal(sparse.readOnly,true);
        console.log('M3E_MOUNTED_BATCHED_SPARSE_LOGGER',JSON.stringify(sparse));
        await page.evaluate(()=>{const s=globalThis.__sparseLogger;s.root.unmount();s.host.remove();});
    }catch(error){journeyFailures.push('sparse logger: '+String(error));console.error('M3E_SPARSE_LOGGER_FAILURE',String(error),error.stack);}

    try{
        // Independent disposable workspace. Seed only the earlier wizard
        // choices; exercise advanced controls and phase caps through mounted DOM.
        await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
        await page.evaluate(async()=>{
            const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
            const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
            const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
            const {NextApp}=await import('/ui-next/app.js');
            const {builderDraft,configureBuilderDraft}=await import('/ui-next/models/builder-draft.mjs');
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
            let w={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},writes=0,serial=0;
            const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
                if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
                w=structuredClone(next);writes++;return true;}};
            const session=createTrainingScreenSession(createBrowserTrainingController(store),{today:()=> '2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'mounted-builder',elapsedMs:0}),newId:()=> 'mounted-builder-'+(++serial)});
            const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
            const draftOptions={scope:'disposable-mounted-builder',storage};
            configureBuilderDraft(draftOptions);
            builderDraft.state={step:5,kind:1,goal:0,exp:1,days:3,len:120,split:'full_body',mus:{},review:null,msg:''};
            builderDraft.adv={volumeApproach:'minimalist',allowSupersets:false};
            builderDraft.blocks=[{phase:'hypertrophy_accumulation',weeks:2,deload:false},{phase:'hypertrophy_accumulation',weeks:2,deload:false}];
            const host=document.createElement('div');host.id='advanced-builder-mount';document.body.append(host);
            const root=createRoot(host);root.render(createElement(NextApp,{session,initial:await session.read(),initialRoute:'BuilderAdvanced'}));
            globalThis.__advancedBuilder={session,store,host,root,builderDraft,configureBuilderDraft,draftOptions,writes:()=>writes};
        });
        const host='#advanced-builder-mount';
        async function disclose(selector){
            const control=await page.waitForSelector(host+' '+selector);
            const summary=await control.evaluateHandle(el=>el.closest('details').querySelector('summary'));
            await summary.asElement().click();
            await page.waitForSelector(host+' '+selector,{visible:true});
        }
        const readiness='select[aria-label="Readiness review"]';
        await disclose(readiness);
        assert.equal(await page.$eval(host+' '+readiness,el=>el.value),'off');
        for(const mode of ['advisory','review']){
            await page.select(host+' '+readiness,mode);
            await page.waitForFunction(mode=>globalThis.__advancedBuilder.builderDraft.adv.readinessMode===mode,{},mode);
        }
        const lats='button[aria-label="Increase Lats"]',upper='button[aria-label="Increase Upper back"]';
        await disclose(lats);
        await page.click(host+' '+lats);
        await page.click(host+' '+upper);
        await page.waitForFunction(()=>globalThis.__advancedBuilder.builderDraft.adv.directMinimumSets?.upper_back===2);
        await page.click(host+' '+upper);
        await page.waitForFunction(()=>globalThis.__advancedBuilder.builderDraft.adv.directMinimumSets?.upper_back===3);
        await page.evaluate(()=>globalThis.__nx.go('CycleEditor'));
        await page.waitForSelector(host+' [data-block="0"]');
        for(const [i,n] of [[0,4],[1,5]]){
            await page.click(host+' [data-block="'+i+'"]');
            await page.waitForSelector(host+' [aria-label="Accessory sets per visit"]');
            await page.evaluate(n=>{
                const group=document.querySelector('#advanced-builder-mount [aria-label="Accessory sets per visit"]');
                const b=[...group.querySelectorAll('button')].find(x=>x.textContent.trim()===String(n));
                if(!b)throw Error('Missing cap '+n);b.click();
            },n);
            await page.waitForFunction((i,n)=>globalThis.__advancedBuilder.builderDraft.blocks[i].maximumAccessorySets===n,{},i,n);
            await page.evaluate(()=>{
                const buttons=[...document.querySelectorAll('#advanced-builder-mount button')].filter(x=>x.textContent.trim()==='Done');
                buttons.at(-1).click();
            });
            await page.waitForFunction(()=>!document.querySelector('#advanced-builder-mount [aria-label="Accessory sets per visit"]'));
        }
        const retained=await page.evaluate(async()=>{
            const d=globalThis.__advancedBuilder;d.root.unmount();
            const reopened=d.configureBuilderDraft(d.draftOptions);
            const result={reopened,adv:structuredClone(d.builderDraft.adv),blocks:structuredClone(d.builderDraft.blocks),review:d.builderDraft.state.review,writes:d.writes()};
            const {NextApp}=await import('/ui-next/app.js'),{createElement}=await import('react'),{createRoot}=await import('react-dom/client');
            d.root=createRoot(d.host);d.root.render(createElement(NextApp,{session:d.session,initial:await d.session.read(),initialRoute:'Builder'}));
            return result;
        });
        assert.equal(retained.reopened,true);assert.equal(retained.adv.readinessMode,'review');
        assert.deepEqual(retained.adv.directMinimumSets,{lats:2,upper_back:3});
        assert.deepEqual(retained.blocks.map(b=>b.maximumAccessorySets),[4,5]);assert.equal(retained.review,null);assert.equal(retained.writes,0);
        await page.waitForFunction(()=>[...document.querySelectorAll('#advanced-builder-mount button')].some(b=>b.textContent.trim()==='Create program'&&!b.disabled),{timeout:90000});
        await page.evaluate(()=>[...document.querySelectorAll('#advanced-builder-mount button')].find(b=>b.textContent.trim()==='Create program').click());
        await page.waitForFunction(async()=> (await globalThis.__advancedBuilder.store.read()).plans.length===1,{timeout:90000});
        const accepted=await page.evaluate(async()=>{
            const d=globalThis.__advancedBuilder,w=await d.store.read(),p=w.plans[0];
            return {readiness:p.preferences.readinessMode,minimums:p.preferences.reviewedDoseBounds.map(x=>[x.id,x.min]),
                weeks:p.weeks.length,audited:p.weeks.every(x=>x.audit.status==='pass'),
                capped:p.weeks.every((week,i)=>week.sessions.every(day=>day.exercises.every(ex=>ex.prescription.role!=='hypertrophy_isolation'||ex.sets<=(i<2?4:5)))),
                writes:d.writes(),history:w.history.length};
        });
        assert.equal(accepted.readiness,'review');assert.deepEqual(accepted.minimums,[['direct.lats',2000],['direct.upper_back',3000]]);
        assert.equal(accepted.weeks,4);assert.equal(accepted.audited,true);assert.equal(accepted.capped,true);assert.equal(accepted.writes,1);assert.equal(accepted.history,0);
        console.log('M3E_MOUNTED_ADVANCED_BUILDER',JSON.stringify({retained,accepted}));
    }catch(error){journeyFailures.push('advanced Builder: '+String(error));console.error('M3E_ADVANCED_BUILDER_FAILURE',String(error),error.stack);
        console.error('M3E_ADVANCED_BUILDER_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>({route:document.querySelector('#advanced-builder-mount [data-route]')?.dataset.route,text:document.querySelector('#advanced-builder-mount')?.innerText.slice(-3500)}))));}
    finally{await page.evaluate(()=>{const d=globalThis.__advancedBuilder;if(d){d.root.unmount();d.host.remove();d.configureBuilderDraft(null);}});}


    for(const reviewedDuration of [false,true])try{
        // Real scheduled workouts from the established volume fixture, not
        // fabricated Coach data. Mount the proposal against its actual session.
        await page.evaluate(async reviewedDuration=>{
            const {createVolumeFixtureBaseline,preferences}=await import('/rewrite-engine/volume-experiment-pilot.mjs');
            const {reviewCoachPhaseStrategy}=await import('/rewrite-engine/coach-phase.mjs');
            const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
            const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
            const {fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
            const {NextApp}=await import('/ui-next/app.js');
            const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
            const strategy=reviewCoachPhaseStrategy('hypertrophy',[{phase:'hypertrophy_accumulation',weeks:5}]);
            const {workspace:baseline}=await createVolumeFixtureBaseline({revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null},async()=>{},
                reviewedDuration?{reviewedPreferences:{...preferences,goal:'hypertrophy',phaseStrategy:strategy.phaseStrategy}}:{});
            let w=structuredClone(baseline),writes=0,serial=0,last=null,reviewCalls=0,unboundReads=0;
            const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
                if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
                w=structuredClone(next);writes++;return true;}};
            const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
                today:()=> '2026-12-25',clock:()=>({wallMs:Date.parse('2026-12-25T12:00Z'),timebaseId:'proposal-browser',elapsedMs:0}),
                newId:()=> 'proposal-browser-'+(++serial)});
            const actual=open(),session={...actual,reviewNextBlock:async q=>{reviewCalls++;last=await actual.reviewNextBlock(q);return last;},
                readCoachComparability:async q=>{unboundReads++;return actual.readCoachComparability(q);}};
            const host=document.createElement('div');host.id='actual-coach-proposal-mount';document.body.append(host);
            const root=createRoot(host);root.render(createElement(NextApp,{session,initial:await session.read(),initialRoute:'CoachProposal'}));
            globalThis.__actualProposal={baseline,store,open,host,root,read:()=>({last,reviewCalls,unboundReads,writes})};
        },reviewedDuration);
        await page.waitForFunction(()=>globalThis.__actualProposal?.read().last?.status==='renewal_review_ready',{timeout:90000});
        await page.waitForFunction(()=>document.querySelector('#actual-coach-proposal-mount')?.innerText.includes('Volume evidence: 4 workouts'),{timeout:30000});
        const drafted=await page.evaluate(async()=>{
            const d=globalThis.__actualProposal,{last,reviewCalls,unboundReads,writes}=d.read(),p=last.review.proposal,e=last.volumeEvidence;
            return {action:last.action,reviewCalls,unboundReads,writes,noMutation:JSON.stringify(await d.store.read())===JSON.stringify(d.baseline),
                source:e.planId===p.sourcePlanId&&e.planRevision===p.sourcePlanRevision,workouts:new Set(e.weeks.flatMap(w=>w.workoutIds)).size,
                comparable:e.comparability.contiguousComparableWeeks,required:e.comparability.requiredComparableWeeks,
                actual:d.baseline.finishedWorkouts.length,mayAutoApply:last.mayAutoApply};
        });
        assert.equal(drafted.action,'review_maintain_structure');assert.equal(drafted.reviewCalls,1);assert.equal(drafted.unboundReads,0);
        assert.equal(drafted.writes,0);assert.equal(drafted.noMutation,true);assert.equal(drafted.source,true);
        assert.equal(drafted.workouts,4);assert.equal(drafted.actual,4);assert.equal(drafted.mayAutoApply,false);
        // The definitive board places the reasoning on Summary; Details contains the dose comparison.
        await page.waitForFunction(()=>document.querySelector('#actual-coach-proposal-mount')?.innerText.includes('Steady weeks for volume'),{timeout:30000});
        const details=await page.evaluate(()=>{
            const d=globalThis.__actualProposal,text=d.host.innerText,e=d.read().last.volumeEvidence.comparability;
            return {exact:text.includes(e.contiguousComparableWeeks+' of '+e.requiredComparableWeeks),assessment:text.includes('Assessment'),noUnboundRead:d.read().unboundReads===0};
        });
        assert.deepEqual(details,{exact:true,assessment:true,noUnboundRead:true});
        const phaseDecision=await page.evaluate(()=>{
            const d=globalThis.__actualProposal,r=d.read().last,p=r.review.proposal,c=r.decisionContext;
            return {exact:c?.planId===p.sourcePlanId&&c?.planRevision===p.sourcePlanRevision&&c?.workspaceRevision===p.workspaceRevision,
                phase:c?.sourcePhase,reason:c?.phaseSelection?.reason,action:c?.action,mayAutoApply:c?.mayAutoApply,
                explanation:d.host.innerText.includes('Why stay in this phase?'),comparable:d.host.innerText.includes('Comparable work')};
        });
        assert.equal(phaseDecision.exact,true);assert.equal(phaseDecision.phase,'hypertrophy_accumulation');
        assert.ok(['COACH_PHASE_PERMISSION_REQUIRED','REVIEWED_PHASE_STRATEGY_REQUIRED','MINIMUM_PHASE_DURATION_NOT_MET'].includes(phaseDecision.reason));
        assert.equal(phaseDecision.action,'review_maintain_structure');assert.equal(phaseDecision.mayAutoApply,false);
        assert.equal(phaseDecision.explanation,true);assert.equal(phaseDecision.comparable,true);
        console.log('M3E_COACH_PHASE_DECISION',JSON.stringify(phaseDecision));
        if(reviewedDuration){
            const duration=await page.evaluate(()=>({context:globalThis.__actualProposal.read().last.decisionContext.phaseSelection.duration,
                rendered:globalThis.__actualProposal.host.innerText.includes('4 of 5 productive weeks completed. 1 more before the next phase can be reviewed.'),writes:globalThis.__actualProposal.read().writes}));
            assert.deepEqual(duration,{context:{phase:'hypertrophy_accumulation',productiveWeeks:4,requiredWeeks:5,remainingWeeks:1},rendered:true,writes:0});
            console.log('M3E_MOUNTED_COACH_PHASE_DURATION',JSON.stringify(duration));
        }
        await page.evaluate(()=>[...document.querySelectorAll('#actual-coach-proposal-mount button')].find(b=>b.textContent.trim()==='Details').click());
        await page.waitForFunction(()=>document.querySelector('#actual-coach-proposal-mount')?.innerText.includes('PER EXERCISE'));
        await page.evaluate(()=>[...document.querySelectorAll('#actual-coach-proposal-mount button')].find(b=>b.textContent.trim()==='Summary').click());
        await page.waitForFunction(()=>document.querySelector('#actual-coach-proposal-mount')?.innerText.includes('Steady weeks for volume'));
        // Approve the exact mounted review once; retain every completed workout.
        await page.evaluate(()=>[...document.querySelectorAll('#actual-coach-proposal-mount button')].find(b=>b.textContent.trim()==='Approve').click());
        await page.waitForFunction(()=>document.querySelector('#actual-coach-proposal-mount')?.innerText.includes('approved'),{timeout:90000});
        const accepted=await page.evaluate(async()=>{
            const d=globalThis.__actualProposal,w=await d.store.read(),source=d.baseline.plans[0],p=w.plans[0];
            return {writes:d.read().writes,appended:p.weeks.length-source.weeks.length,
                protectedWeeks:JSON.stringify(p.weeks.slice(0,source.weeks.length))===JSON.stringify(source.weeks),
                protectedReceipts:JSON.stringify(w.coachingReceipts)===JSON.stringify(d.baseline.coachingReceipts),
                protectedWorkouts:JSON.stringify(w.finishedWorkouts)===JSON.stringify(d.baseline.finishedWorkouts)};
        });
        assert.equal(accepted.writes,1);assert.ok(accepted.appended>0);assert.equal(accepted.protectedWeeks,true);assert.equal(accepted.protectedReceipts,true);assert.equal(accepted.protectedWorkouts,true);
        console.log('M3E_MOUNTED_CONTINUOUS_COACH_PROPOSAL',JSON.stringify({drafted,details,accepted}));
        await page.evaluate(()=>[...document.querySelectorAll('#actual-coach-proposal-mount button')].find(b=>b.textContent.trim()==='Undo').click());
        await page.waitForFunction(()=>document.querySelector('#actual-coach-proposal-mount')?.innerText.includes('Approval undone'),{timeout:30000});
        const undone=await page.evaluate(async()=>{
            const d=globalThis.__actualProposal,w=await d.store.read(),p=w.plans[0],base=d.baseline.plans[0];
            const commit=w.operationJournal.findLast(r=>r.kind==='commit'&&r.operation==='advance_continuous');
            const undo=w.operationJournal.findLast(r=>r.kind==='undo');
            return {writes:d.read().writes,exactReceipt:!!commit&&undo?.commitId===commit.id,
                protectedWeeks:JSON.stringify(p.weeks)===JSON.stringify(base.weeks),
                protectedReceipts:JSON.stringify(w.coachingReceipts)===JSON.stringify(d.baseline.coachingReceipts),
                protectedWorkouts:JSON.stringify(w.finishedWorkouts)===JSON.stringify(d.baseline.finishedWorkouts)};
        });
        assert.deepEqual(undone,{writes:2,exactReceipt:true,protectedWeeks:true,protectedReceipts:true,protectedWorkouts:true});
        console.log('M3E_MOUNTED_COACH_TARGETED_UNDO',JSON.stringify(undone));
    }catch(error){journeyFailures.push('continuous Coach proposal: '+String(error));console.error('M3E_CONTINUOUS_PROPOSAL_FAILURE',String(error),error.stack);
        console.error('M3E_CONTINUOUS_PROPOSAL_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>{
            const d=globalThis.__actualProposal,r=d?.read()?.last;return {status:r?.status,reason:r?.reason,action:r?.action,volume:r?.volumeEvidence?.status,text:d?.host?.innerText.slice(-3500)};
        })));}
    finally{await page.evaluate(()=>{const d=globalThis.__actualProposal;if(d){d.root.unmount();d.host.remove();}});}


    // Independently constructed finite and continuous plans. Exercise actual
    // Program controls, review/commit, exact receipts and stale source refusal.
    for(const continuous of [false,true]){
        try{
            await page.evaluate(async continuous=>{
                const {construction,preferences,accept}=await import('/rewrite-engine/volume-experiment-pilot.mjs');
                const {reviewPlanOperation,fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
                const {continuousPreset}=await import('/rewrite-engine/continuous-policy.mjs');
                const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
                const {NextApp}=await import('/ui-next/app.js'),{createElement}=await import('react'),{createRoot}=await import('react-dom/client');
                const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
                const rv=await reviewPlanOperation(empty,{operation:continuous?'create_continuous':'create_program',expectedWorkspaceRevision:0,
                    targetPolicyVersion:'rewrite-v1',newPlanId:'editor-fixture',preferences,construction:construction('editor',2),calendar:{},recordConstructionRecipe:true,
                    ...(continuous?{configuration:continuousPreset('auto_coach').configuration}:{})});
                if(rv.status!=='operation_review')throw Error(JSON.stringify(rv));
                const made=await accept(empty,rv);
                if(made.status!=='operation_applied_for_persistence')throw Error(JSON.stringify(made));
                const base=structuredClone(made.workspace);let w=structuredClone(base),writes=0,serial=0;
                const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
                    if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
                    w=structuredClone(next);writes++;return true;}};
                const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
                    today:()=> '2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'program-editor',elapsedMs:0}),
                    newId:()=> 'editor-'+(++serial)});
                const session=open(),host=document.createElement('div');host.id='actual-program-editor-mount';document.body.append(host);
                const root=createRoot(host);globalThis.__actualEditor={base,store,session,open,host,root,writes:()=>writes};
                root.render(createElement(NextApp,{session,initial:await session.read(),initialRoute:'ProgramEditor'}));
            },continuous);
            const host='#actual-program-editor-mount';
            await page.waitForSelector(host+' [data-program-editor]');
            const click=async selector=>{await page.waitForSelector(host+' '+selector);await page.click(host+' '+selector);};
            const button=async text=>page.evaluate(text=>{
                const b=[...document.querySelectorAll('#actual-program-editor-mount button')].find(b=>!b.disabled&&b.textContent.trim()===text);
                if(!b)throw Error('Missing button '+text);b.click();
            },text);
            // Rest-only edit on both planned weeks. No prescription is fabricated.
            await click('[data-slot="upper:db_curl"]');
            await click('[aria-label="More Rest"]:not(:disabled)');
            await button('Done');
            // Separate slot for method-only change; preserve every load/rep target.
            await click('[data-slot="upper:overhead_cable_triceps"]');
            const method=await page.evaluate(()=>{
                const g=document.querySelector('#actual-program-editor-mount [aria-label="Progression"]');
                const b=g?.querySelector('button[aria-checked="false"]');
                if(!b)throw Error('No alternative progression method');const label=b.textContent.trim();b.click();return label;
            });
            await button('Done');
            await click('[data-review]:not(:disabled)');
            await page.waitForSelector(host+' [data-save]:not(:disabled)');
            const before=await page.evaluate(()=>globalThis.__actualEditor.writes());assert.equal(before,0);
            if(!continuous){
                await click('[data-scenario-compare]:not(:disabled)');
                await page.waitForSelector(host+' [data-scenario="ready"]',{timeout:90000});
                const composed=await page.evaluate(async()=>{
                    const d=globalThis.__actualEditor,el=d.host.querySelector('[data-scenario="ready"]');
                    const base=d.base.plans[0],cur=await d.store.read();
                    return {weeks:[...el.querySelectorAll('[data-scenario-week]')].map(x=>x.innerText),writes:d.writes(),
                        exact:JSON.stringify(cur)===JSON.stringify(d.base),audits:base.weeks.map(w=>w.audit.workingSets)};
                });
                assert.equal(composed.weeks.length,2);
                assert.ok(composed.weeks.every(s=>s.includes('8 → 8 planned sets')&&s.includes('970 → 1015 s estimated weekly duration')));
                assert.deepEqual(composed.audits,[8,8]);assert.equal(composed.writes,0);assert.equal(composed.exact,true);
                console.log('M3E_MOUNTED_COMPOSED_PROGRAM_SCENARIO',JSON.stringify(composed));
            }
            await click('[data-save]:not(:disabled)');
            await page.waitForSelector(host+' [data-undo]',{timeout:90000});
            const accepted=await page.evaluate(async()=>{
                const d=globalThis.__actualEditor,w=await d.store.read(),p=w.plans[0],base=d.base.plans[0];
                return {writes:d.writes(),rest:p.weeks.map(x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:db_curl').prescription.restSeconds),
                    methods:p.weeks.map(x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:overhead_cable_triceps').prescription.progressionMethod),
                    previousMethods:base.weeks.map(x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:overhead_cable_triceps').prescription.progressionMethod),
                    audits:p.weeks.every(x=>x.audit.status==='pass'),history:JSON.stringify(w.finishedWorkouts)===JSON.stringify(d.base.finishedWorkouts),
                    journal:w.operationJournal.filter(x=>x.kind==='commit').map(x=>x.operation)};
            });
            assert.equal(accepted.writes,continuous?4:1);assert.deepEqual(accepted.rest,[105,105]);
            assert.ok(accepted.methods.every((m,i)=>m!==accepted.previousMethods[i]));assert.equal(accepted.methods[0],accepted.methods[1]);
            assert.equal(accepted.audits,true);assert.equal(accepted.history,true);
            assert.equal(accepted.journal.at(-1),continuous?'edit_program_prescription':'edit_program_batch');
            await click('[data-undo]');
            await page.waitForFunction(n=>globalThis.__actualEditor.writes()===n,{timeout:30000},accepted.writes+1);
            const undone=await page.evaluate(async()=>{
                const d=globalThis.__actualEditor,w=await d.store.read(),u=w.operationJournal.at(-1),c=w.operationJournal.at(-2);
                return {exact:u.kind==='undo'&&u.commitId===c.id,restored:JSON.stringify(w.plans[0].weeks)===JSON.stringify(d.base.plans[0].weeks)};
            });
            assert.equal(undone.exact,true);assert.equal(undone.restored,!continuous);
            // Stage another rest change then commit an unrelated reviewed rename
            // through an independent session, without refreshing the mounted view.
            await click('[data-slot="upper:db_curl"]');await click('[aria-label="More Rest"]:not(:disabled)');await button('Done');
            await click('[data-review]:not(:disabled)');
            const external=await page.evaluate(async()=>{
                const d=globalThis.__actualEditor,s=d.open(),cur=await s.read();
                const r=await s.reviewPlanSettings({workspaceRevision:cur.workspaceRevision,kind:'rename_program',programName:'Independent rename'});
                if(r.status!=='operation_review')throw Error(JSON.stringify(r));
                const a=await s.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});return a.status;
            });assert.equal(external,'transaction_committed');
            // Save must either be disabled or refuse the stale source without a write.
            await page.evaluate(()=>document.querySelector('#actual-program-editor-mount [data-save]:not(:disabled)')?.click());
            await page.waitForFunction(()=>document.querySelector('#actual-program-editor-mount')?.innerText.includes('Program changed')||
                document.querySelector('#actual-program-editor-mount')?.innerText.includes('The program changed')||
                document.querySelector('#actual-program-editor-mount [data-save]')?.disabled,{timeout:30000});
            assert.equal(await page.evaluate(()=>globalThis.__actualEditor.writes()),accepted.writes+2);
            console.log('M3E_MOUNTED_PROGRAM_EDITOR',JSON.stringify({continuous,method,accepted,undone,staleRefused:true}));
        }catch(error){journeyFailures.push('Program editor '+continuous+': '+String(error));console.error('M3E_PROGRAM_EDITOR_FAILURE',continuous,String(error),error.stack);
            console.error('M3E_PROGRAM_EDITOR_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>({text:globalThis.__actualEditor?.host?.innerText.slice(-4500),writes:globalThis.__actualEditor?.writes()}))));}
        finally{await page.evaluate(()=>{const d=globalThis.__actualEditor;if(d){d.root.unmount();d.host.remove();delete globalThis.__actualEditor;}});}
    }


    try{
        // Two different planned phases; one actual time-constrained block.
            await page.evaluate(async continuous=>{
                const {construction,preferences,accept}=await import('/rewrite-engine/volume-experiment-pilot.mjs');
                const {reviewPlanOperation,fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
                const {continuousPreset}=await import('/rewrite-engine/continuous-policy.mjs');
                const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
                const {NextApp}=await import('/ui-next/app.js'),{createElement}=await import('react'),{createRoot}=await import('react-dom/client');
                const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
                const c=construction('editor',2);c.input.phases[0].days[0].maximumSeconds=1150;
                c.input.phases.push({...structuredClone(c.input.phases[0]),id:'later',phase:'intensification',days:[{...c.input.phases[0].days[0],maximumSeconds:1800}]});
                const rv=await reviewPlanOperation(empty,{operation:continuous?'create_continuous':'create_cycle',expectedWorkspaceRevision:0,
                    targetPolicyVersion:'rewrite-v1',newPlanId:'editor-fixture',preferences,construction:c,calendar:{},recordConstructionRecipe:true,
                    ...(continuous?{configuration:continuousPreset('auto_coach').configuration}:{})});
                if(rv.status!=='operation_review')throw Error(JSON.stringify(rv));
                const made=await accept(empty,rv);
                if(made.status!=='operation_applied_for_persistence')throw Error(JSON.stringify(made));
                const base=structuredClone(made.workspace);let w=structuredClone(base),writes=0,serial=0;
                const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
                    if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
                    w=structuredClone(next);writes++;return true;}};
                const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
                    today:()=> '2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'program-editor',elapsedMs:0}),
                    newId:()=> 'editor-'+(++serial)});
                const session=open(),host=document.createElement('div');host.id='actual-program-editor-mount';document.body.append(host);
                const root=createRoot(host);globalThis.__actualEditor={base,store,session,open,host,root,writes:()=>writes};
                root.render(createElement(NextApp,{session,initial:await session.read(),initialRoute:'ProgramEditor'}));
            },false);
        const host='#actual-program-editor-mount';
        await page.waitForSelector(host+' [data-program-editor]');
        const click=async selector=>{await page.waitForSelector(host+' '+selector);await page.click(host+' '+selector);};
        const button=async text=>page.evaluate(text=>{
            const host=document.querySelector('#actual-program-editor-mount'),scope=host.querySelector('[role="dialog"]')??host;
            const b=[...scope.querySelectorAll('button')].find(b=>!b.disabled&&b.textContent.trim().replace(/^✓ /,'')===text);
            if(!b)throw Error('Missing button '+text);b.click();
        },text);
        await click('[data-slot="upper:db_curl"]');await click('[aria-label="More Rest"]:not(:disabled)');
        await button('Week 1 only');await button('Done');
        await button('Week 2');await click('[data-slot="upper:db_curl"]');
        for(let i=0;i<6;i++)await click('[aria-label="More Rest"]:not(:disabled)');
        await button('Done');
        await click('[data-review]:not(:disabled)');await click('[data-save]:not(:disabled)');
        await page.waitForSelector(host+' [data-undo]',{timeout:90000});
        const partial=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read();
            return {writes:d.writes(),rests:w.plans[0].weeks.map(x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:db_curl').prescription.restSeconds),
                retained:d.host.innerText.includes('1 unsaved change'),reason:d.host.innerText.includes('still in your draft'),audited:w.plans[0].weeks.every(x=>x.audit.status==='pass')};
        });
        assert.deepEqual(partial,{writes:1,rests:[105,90,90,90],retained:true,reason:true,audited:true});
        console.log('M3E_PROGRAM_PARTIAL_INITIAL',JSON.stringify(partial));
        // Correct only the residual target; the saved week is not re-applied.
        await click('[data-slot="upper:db_curl"]');
        for(let i=0;i<5;i++)await click('[aria-label="Less Rest"]:not(:disabled)');
        await button('Done');await click('[data-review]:not(:disabled)');await click('[data-save]:not(:disabled)');
        await page.waitForFunction(()=>globalThis.__actualEditor.writes()===2,{timeout:90000});
        await page.waitForFunction(()=>!document.querySelector('#actual-program-editor-mount')?.innerText.includes('unsaved change'));
        const retried=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read();
            return {rests:w.plans[0].weeks.map(x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:db_curl').prescription.restSeconds),writes:d.writes()};
        });assert.deepEqual(retried,{rests:[105,105,90,90],writes:2});
        // Access a later phase through real Program controls, not a synthetic route.
        await click('[aria-label="Training block"] button:nth-child(2)');
        await page.waitForFunction(()=>document.querySelector('#actual-program-editor-mount')?.innerText.includes('Weeks 3–4'));
        await click('[data-slot="upper:overhead_cable_triceps"]');
        await click('[aria-label="More Effort (reps in reserve)"]:not(:disabled)');
        await button('Done');await click('[data-review]:not(:disabled)');
        await page.waitForSelector(host+' [data-preview-week]');
        const phaseReview=await page.evaluate(()=>[...document.querySelectorAll('#actual-program-editor-mount [data-preview-week]')].map(e=>e.innerText));
        assert.equal(phaseReview.length,2);assert.ok(phaseReview.every(t=>t.includes('intensification')&&t.includes('RIR')));
        await click('[data-save]:not(:disabled)');await page.waitForFunction(()=>globalThis.__actualEditor.writes()===3,{timeout:90000});
        await page.waitForFunction(()=>!document.querySelector('#actual-program-editor-mount')?.innerText.includes('unsaved change'));
        await page.waitForSelector(host+' [data-undo]',{timeout:90000});
        const phase=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read(),p=w.plans[0],b=d.base.plans[0];
            const row=x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:overhead_cable_triceps');
            return {writes:d.writes(),rir:p.weeks.map(x=>row(x).prescription.rir),before:b.weeks.map(x=>row(x).prescription.rir),
                sets:p.weeks.map(x=>row(x).sets),audits:p.weeks.every(x=>x.audit.status==='pass')};
        });
        assert.equal(phase.writes,3);assert.deepEqual(phase.rir,phase.before.map((n,i)=>n+(i>=2?1:0)));assert.deepEqual(phase.sets,[4,4,4,4]);assert.equal(phase.audits,true);
        // A different real commit supersedes the displayed Undo. The old
        // card must not undo the rename or claim it reversed the phase edit.
        const external=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,s=d.open(),cur=await s.read();
            const r=await s.reviewPlanSettings({workspaceRevision:cur.workspaceRevision,kind:'rename_program',programName:'Unrelated phase rename'});
            if(r.status!=='operation_review')throw Error(JSON.stringify(r));
            const a=await s.acceptPlanSettings({accepted:true,fingerprint:r.approvalFingerprint});
            return {status:a.status,workspace:await d.store.read()};
        });assert.equal(external.status,'transaction_committed');
        await click('[data-undo]');
        await page.waitForFunction(()=>document.querySelector('#actual-program-editor-mount')?.innerText.includes("Can't undo"));
        const after=await page.evaluate(async()=>({writes:globalThis.__actualEditor.writes(),workspace:await globalThis.__actualEditor.store.read()}));
        assert.equal(after.writes,4);assert.deepEqual(after.workspace,external.workspace);
        console.log('M3E_PROGRAM_PARTIAL_PHASE_UNDO',JSON.stringify({partial,retried,phase,phaseReview,unrelatedUndoRefused:true,externalPreserved:true}));
    }catch(error){journeyFailures.push('Program partial phase: '+String(error));console.error('M3E_PROGRAM_PARTIAL_PHASE_FAILURE',String(error),error.stack);
        console.error('M3E_PROGRAM_PARTIAL_PHASE_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>({text:globalThis.__actualEditor?.host?.innerText.slice(-4500),writes:globalThis.__actualEditor?.writes()}))));}
    finally{await page.evaluate(()=>{const d=globalThis.__actualEditor;if(d){d.root.unmount();d.host.remove();delete globalThis.__actualEditor;}});}


    try{
        // Independent real planned peak, not a modified prescription projection.
            await page.evaluate(async continuous=>{
                const {construction,preferences,accept}=await import('/rewrite-engine/volume-experiment-pilot.mjs');
                const {reviewPlanOperation,fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
                const {continuousPreset}=await import('/rewrite-engine/continuous-policy.mjs');
                const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
                const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
                const {NextApp}=await import('/ui-next/app.js'),{createElement}=await import('react'),{createRoot}=await import('react-dom/client');
                const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
                const c=construction('editor',2);
                c.input.phases.push({...structuredClone(c.input.phases[0]),id:'later',phase:'peak',days:[{...c.input.phases[0].days[0],maximumSeconds:1800}]});
                const rv=await reviewPlanOperation(empty,{operation:continuous?'create_continuous':'create_cycle',expectedWorkspaceRevision:0,
                    targetPolicyVersion:'rewrite-v1',newPlanId:'editor-fixture',preferences,construction:c,calendar:{},recordConstructionRecipe:true,
                    ...(continuous?{configuration:continuousPreset('auto_coach').configuration}:{})});
                if(rv.status!=='operation_review')throw Error(JSON.stringify(rv));
                const made=await accept(empty,rv);
                if(made.status!=='operation_applied_for_persistence')throw Error(JSON.stringify(made));
                const base=structuredClone(made.workspace);let w=structuredClone(base),writes=0,serial=0;
                const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
                    if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
                    w=structuredClone(next);writes++;return true;}};
                const open=()=>createTrainingScreenSession(createBrowserTrainingController(store),{
                    today:()=> '2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'program-editor',elapsedMs:0}),
                    newId:()=> 'editor-'+(++serial)});
                const session=open(),host=document.createElement('div');host.id='actual-program-editor-mount';document.body.append(host);
                const root=createRoot(host);globalThis.__actualEditor={base,store,session,open,host,root,writes:()=>writes};
                root.render(createElement(NextApp,{session,initial:await session.read(),initialRoute:'ProgramEditor'}));
            },false);
        const host='#actual-program-editor-mount';
        await page.waitForSelector(host+' [data-program-editor]');
        const click=async selector=>{await page.waitForSelector(host+' '+selector);await page.click(host+' '+selector);};
        const button=async text=>page.evaluate(text=>{
            const host=document.querySelector('#actual-program-editor-mount'),scope=host.querySelector('[role="dialog"]')??host;
            const b=[...scope.querySelectorAll('button')].find(b=>!b.disabled&&b.textContent.trim().replace(/^✓ /,'')===text);
            if(!b)throw Error('Missing button '+text);b.click();
        },text);
        await click('[aria-label="Training block"] button:nth-child(2)');
        await page.waitForFunction(()=>document.querySelector('#actual-program-editor-mount')?.innerText.includes('Weeks 3–4'));
        await button('Week 4');await click('[data-slot="upper:db_curl"]');
        const controls=await page.evaluate(()=>{
            const d=document.querySelector('#actual-program-editor-mount [role="dialog"]');
            const enabled=l=>!!d.querySelector('[aria-label="'+l+'"]:not(:disabled)');
            return {disclosed:d.innerText.includes('Peak accessories can be made easier'),lighter:enabled('More Effort (reps in reserve)'),
                harder:enabled('Less Effort (reps in reserve)'),moreSets:enabled('More Sets'),lessSets:enabled('Less Sets'),
                method:!!d.querySelector('[aria-label="Progression"]')};
        });
        assert.deepEqual(controls,{disclosed:true,lighter:true,harder:false,moreSets:false,lessSets:false,method:false});
        await click('[aria-label="More Effort (reps in reserve)"]:not(:disabled)');await button('Done');
        await click('[data-review]:not(:disabled)');
        const preview=await page.evaluate(()=>[...document.querySelectorAll('#actual-program-editor-mount [data-preview-week]')].map(e=>e.innerText));
        assert.deepEqual(preview,['Week 4 · peak · RIR 4 → 5']);
        await click('[data-save]:not(:disabled)');
        await page.waitForFunction(()=>globalThis.__actualEditor.writes()===1,{timeout:90000});
        await page.waitForSelector(host+' [data-undo]');
        const accepted=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read(),p=w.plans[0],b=d.base.plans[0];
            const before=b.weeks.at(-1).sessions[0].exercises[0],after=p.weeks.at(-1).sessions[0].exercises[0];
            return {writes:d.writes(),rir:after.prescription.rir,before:before.prescription.rir,sets:after.sets===before.sets,
                reps:JSON.stringify(after.prescription.reps)===JSON.stringify(before.prescription.reps),method:after.prescription.progressionMethod===before.prescription.progressionMethod,
                prior:JSON.stringify(p.weeks.slice(0,-1))===JSON.stringify(b.weeks.slice(0,-1)),
                audit:JSON.stringify(p.weeks.at(-1).audit)===JSON.stringify(b.weeks.at(-1).audit)};
        });
        assert.deepEqual(accepted,{writes:1,rir:5,before:4,sets:true,reps:true,method:true,prior:true,audit:true});
        await click('[data-undo]');await page.waitForFunction(()=>globalThis.__actualEditor.writes()===2);
        const undone=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read(),u=w.operationJournal.at(-1),c=w.operationJournal.at(-2);
            return {exact:u.kind==='undo'&&u.commitId===c.id,restored:JSON.stringify(w.plans[0].weeks)===JSON.stringify(d.base.plans[0].weeks)};
        });assert.deepEqual(undone,{exact:true,restored:true});
        console.log('M3E_MOUNTED_PEAK_EFFORT',JSON.stringify({controls,preview,accepted,undone}));
        // Reapply across the full remaining peak block, then restore just
        // the terminal week to its canonical automatic prescription.
        await page.waitForFunction(()=>document.querySelector('#actual-program-editor-mount')?.innerText.includes('Last change undone'));
        await button('Week 3 · next');await click('[data-slot="upper:db_curl"]');
        await click('[aria-label="More Effort (reps in reserve)"]:not(:disabled)');
        await button('Done');await click('[data-review]:not(:disabled)');
        const blockPreview=await page.evaluate(()=>[...document.querySelectorAll('#actual-program-editor-mount [data-preview-week]')].map(e=>e.innerText));
        // Peak accessories hold 3 RIR, then 4 in the last week (SekuFit plan).
        assert.deepEqual(blockPreview,['Week 3 · peak · RIR 3 → 4','Week 4 · peak · RIR 4 → 5']);
        await click('[data-save]:not(:disabled)');await page.waitForFunction(()=>globalThis.__actualEditor.writes()===3);
        await page.waitForSelector(host+' [data-undo]');
        const batch=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read(),p=w.plans[0],b=d.base.plans[0];
            const row=x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:db_curl');
            return {rir:p.weeks.slice(-2).map(x=>row(x).prescription.rir),before:b.weeks.slice(-2).map(x=>row(x).prescription.rir),
                audit:p.weeks.every((x,i)=>JSON.stringify(x.audit)===JSON.stringify(b.weeks[i].audit)),
                op:w.operationJournal.at(-1).operation};
        });
        assert.deepEqual(batch,{rir:[4,5],before:[3,4],audit:true,op:'edit_program_batch'});
        await button('Week 4');await click('[data-slot="upper:db_curl"]');
        await click('[data-auto]:not(:disabled)');
        await page.waitForFunction(()=>globalThis.__actualEditor.writes()===4,{timeout:90000});
        await page.waitForFunction(()=>document.querySelector('#actual-program-editor-mount')?.innerText.includes('back to automatic · saved'));
        const reset=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read(),p=w.plans[0],b=d.base.plans[0];
            return {terminal:JSON.stringify(p.weeks.at(-1))===JSON.stringify(b.weeks.at(-1)),
                priorRir:p.weeks.at(-2).sessions[0].exercises[0].prescription.rir,op:w.operationJournal.at(-1).operation,
                earlier:JSON.stringify(p.weeks.slice(0,-2))===JSON.stringify(b.weeks.slice(0,-2))};
        });assert.deepEqual(reset,{terminal:true,priorRir:4,op:'reset_program_prescription',earlier:true});
        await button('Undo');await page.waitForFunction(()=>globalThis.__actualEditor.writes()===5);
        const resetUndo=await page.evaluate(async()=>{
            const d=globalThis.__actualEditor,w=await d.store.read(),u=w.operationJournal.at(-1),c=w.operationJournal.at(-2);
            return {exact:u.kind==='undo'&&u.commitId===c.id,rir:w.plans[0].weeks.slice(-2).map(x=>x.sessions[0].exercises[0].prescription.rir)};
        });assert.deepEqual(resetUndo,{exact:true,rir:[4,5]});
        console.log('M3E_MOUNTED_PEAK_BLOCK_RESET',JSON.stringify({blockPreview,batch,reset,resetUndo}));

    }catch(error){journeyFailures.push('Peak effort: '+String(error));console.error('M3E_PEAK_EFFORT_FAILURE',String(error),error.stack);
        console.error('M3E_PEAK_EFFORT_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>({text:globalThis.__actualEditor?.host?.innerText.slice(-4500),writes:globalThis.__actualEditor?.writes()}))));}
    finally{await page.evaluate(()=>{const d=globalThis.__actualEditor;if(d){d.root.unmount();d.host.remove();delete globalThis.__actualEditor;}});}


    try{
        // One actual engine fixture, used by both existing production-route
        // components. Neither outlook nor comparison may write the workspace.
        await page.evaluate(async()=>{
            const {construction,preferences,accept}=await import('/rewrite-engine/volume-experiment-pilot.mjs');
            const {reviewPlanOperation,fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
            const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
            const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
            const {NextApp}=await import('/ui-next/app.js'),{createElement}=await import('react'),{createRoot}=await import('react-dom/client');
            const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
            const r=await reviewPlanOperation(empty,{operation:'create_cycle',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
                newPlanId:'premium-mounted',preferences,construction:construction('premium',2),calendar:{},recordConstructionRecipe:true});
            const made=await accept(empty,r);
            if(made.status!=='operation_applied_for_persistence')throw Error(JSON.stringify(made));
            const base=structuredClone(made.workspace);let w=structuredClone(base),writes=0,serial=0;
            const {reviewProgramScenario}=await import('/rewrite-engine/program-scenario.mjs');
            const plan=base.plans[0],catalog=construction('premium',2).input.catalog;
            const request={workspaceRevision:base.revision,planId:plan.id,planRevision:plan.revision,
                steps:plan.weeks.map(week=>({operation:'edit_program_rest',restEdit:{weekId:week.id,
                    dayId:week.sessions[0].dayId,slotId:'upper:db_curl',restSeconds:105}}))};
            const intact=await reviewProgramScenario(base,request,catalog);
            if(intact.status!=='program_scenario_ready'||intact.weeks.length!==2||intact.weeks.some(x=>x.delta.auditedPlannedSeconds!==45))
                throw Error('Intact scenario failed independent audit: '+JSON.stringify(intact));
            for(const kind of ['timing','dose','laterWeek']){
                const changed=structuredClone(base),audit=changed.plans[0].weeks[kind==='laterWeek'?1:0].audit;
                if(kind==='dose')audit.ledgers.find(x=>x.id==='direct.biceps').actual+=1000;
                else audit.days[0].seconds+=60;
                const original=JSON.stringify(changed),refusal=await reviewProgramScenario(changed,request,catalog);
                if(refusal.reason!=='PROGRAM_SCENARIO_SOURCE_AUDIT_MISMATCH'||JSON.stringify(changed)!==original)
                    throw Error('Scenario audit corruption not safely refused: '+kind+' '+JSON.stringify(refusal));
            }
            const final=plan.weeks.at(-1),curl=final.sessions[0].exercises.find(x=>x.slotId==='upper:db_curl');
            const invalid=await reviewProgramScenario(base,{...request,steps:[{operation:'edit_program_prescription',
                prescriptionEdit:{weekId:final.id,dayId:final.sessions[0].dayId,slotId:curl.slotId,sets:99,reps:curl.prescription.reps,rir:curl.prescription.rir}}]},catalog);
            if(invalid.status!=='program_scenario_unresolved'||invalid.proposal||invalid.approvalFingerprint)
                throw Error('Invalid dose scenario gained authority: '+JSON.stringify(invalid));
            if(intact.weeks.some(x=>x.before.days[0].workingSets!==8||x.after.days[0].workingSets!==8))
                throw Error('Missing exact day dose');
            console.log('M3E_PREMIUM_SCENARIO_EXACT_AUDIT',JSON.stringify({intact:true,timingRefused:true,doseRefused:true,laterWeekRefused:true,invalidDoseRefused:true,dayDose:8,readOnly:true}));
            const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
                if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
                w=structuredClone(next);writes++;return true;}};
            const session=createTrainingScreenSession(createBrowserTrainingController(store),{
                today:()=> '2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'premium-mounted',elapsedMs:0}),
                newId:()=> 'premium-mounted-'+(++serial)});
            const host=document.createElement('div');host.id='premium-mounted';document.body.append(host);
            const initial=await session.read();let root=createRoot(host);
            const mount=route=>{root.unmount();root=createRoot(host);root.render(createElement(NextApp,{session,initial,initialRoute:route}));};
            globalThis.__premium={base,store,session,host,mount,writes:()=>writes,unmount:()=>root.unmount(),
                tamper:()=>{w.plans[0].weeks[0].audit.days[0].seconds+=60;},restore:()=>{w=structuredClone(base);}};
            root.render(createElement(NextApp,{session,initial,initialRoute:'Main'}));
        });
        const host='#premium-mounted';
        await page.waitForSelector(host+' [data-today-outlook="ready"]');
        const outlook=await page.evaluate(async()=>{
            const d=globalThis.__premium,section=d.host.querySelector('[data-today-outlook="ready"]');
            return {text:section.innerText,targets:[...section.querySelectorAll('[data-outlook-target]')].map(e=>[e.dataset.outlookTarget,e.innerText]),
                writes:d.writes(),unchanged:JSON.stringify(await d.store.read())===JSON.stringify(d.base)};
        });
        assert.ok(outlook.text.includes('1 workout to go'));
        assert.ok(outlook.text.includes('About 17 min'));
        assert.equal(outlook.targets.length,2);assert.ok(outlook.targets.every(x=>x[1].includes('4 sets')));
        assert.deepEqual(outlook.targets.map(x=>x[0]).sort(),['direct.biceps','direct.triceps']);
        assert.equal(outlook.writes,0);assert.equal(outlook.unchanged,true);
        await page.evaluate(()=>{const d=globalThis.__premium;d.tamper();d.mount('Main');});
        await page.waitForSelector(host+' [data-today-outlook="unavailable"]');
        assert.equal(await page.evaluate(()=>globalThis.__premium.host.querySelector('[data-today-outlook="ready"]')===null),true);
        await page.evaluate(()=>{const d=globalThis.__premium;d.restore();d.mount('ProgramEditor');});
        await page.waitForSelector(host+' [data-program-editor]');
        const click=async selector=>{await page.waitForSelector(host+' '+selector);await page.click(host+' '+selector);};
        const button=async text=>page.evaluate(text=>{
            const host=document.querySelector('#premium-mounted'),scope=host.querySelector('[role="dialog"]')??host;
            const b=[...scope.querySelectorAll('button')].find(b=>!b.disabled&&b.textContent.trim().replace(/^✓ /,'')===text);
            if(!b)throw Error('Missing button '+text);b.click();
        },text);
        await click('[data-slot="upper:db_curl"]');await click('[aria-label="More Rest"]:not(:disabled)');await button('Done');
        await click('[data-review]:not(:disabled)');
        await click('[data-scenario-compare]:not(:disabled)');
        await page.waitForSelector(host+' [data-scenario="ready"]');
        const scenario=await page.evaluate(async()=>{
            const d=globalThis.__premium,el=d.host.querySelector('[data-scenario="ready"]');
            return {text:el.innerText,weeks:[...el.querySelectorAll('[data-scenario-week]')].map(e=>e.innerText),
                writes:d.writes(),unchanged:JSON.stringify(await d.store.read())===JSON.stringify(d.base)};
        });
        assert.equal(scenario.weeks.length,2);assert.ok(scenario.weeks.every(t=>t.includes('8 → 8 planned sets')&&t.includes('970 → 1015 s estimated weekly duration')));
        assert.ok(scenario.text.includes('Audited scenario · not saved'));assert.ok(scenario.text.includes('A fresh review is required to save'));
        assert.equal(scenario.writes,0);assert.equal(scenario.unchanged,true);
        await click('[data-save]:not(:disabled)');await page.waitForFunction(()=>globalThis.__premium.writes()===1);
        await page.waitForSelector(host+' [data-undo]');
        const saved=await page.evaluate(async()=>{
            const d=globalThis.__premium,w=await d.store.read();
            return {rests:w.plans[0].weeks.map(x=>x.sessions[0].exercises.find(e=>e.slotId==='upper:db_curl').prescription.restSeconds),
                seconds:w.plans[0].weeks.map(x=>x.audit.days[0].seconds),op:w.operationJournal.at(-1).operation};
        });
        assert.deepEqual(saved,{rests:[105,105],seconds:[1015,1015],op:'edit_program_batch'});
        await click('[data-undo]');await page.waitForFunction(()=>globalThis.__premium.writes()===2);
        const undone=await page.evaluate(async()=>{
            const d=globalThis.__premium,w=await d.store.read(),u=w.operationJournal.at(-1),c=w.operationJournal.at(-2);
            return {exact:u.kind==='undo'&&u.commitId===c.id,restored:JSON.stringify(w.plans[0].weeks)===JSON.stringify(d.base.plans[0].weeks)};
        });assert.deepEqual(undone,{exact:true,restored:true});
        console.log('M3E_MOUNTED_PREMIUM_OUTLOOK_SCENARIO',JSON.stringify({outlook,corruptUnavailable:true,scenario,saved,undone}));
    }catch(error){journeyFailures.push('Premium mounted: '+String(error));console.error('M3E_PREMIUM_MOUNTED_FAILURE',String(error),error.stack);
        console.error('M3E_PREMIUM_MOUNTED_DIAGNOSTIC',JSON.stringify(await page.evaluate(()=>({text:globalThis.__premium?.host?.innerText.slice(-4500),writes:globalThis.__premium?.writes()}))));}
    finally{await page.evaluate(()=>{const d=globalThis.__premium;if(d){d.unmount();d.host.remove();delete globalThis.__premium;}});}

    try{
        // Same exact 3→4 catalog isolation construction already exercised
        // by the engine F5 reviewed-dose/rest acceptance. This time drive
        // the actual comparison and separate transaction through Program.
        await page.evaluate(async()=>{
            const {EXERCISES}=await import('/modules/next-engine/exercise-db.js');
            const {reviewPlanOperation,applyPlanOperation,fingerprint}=await import('/rewrite-engine/plan-operations.mjs');
            const {reviewProgramScenario}=await import('/rewrite-engine/program-scenario.mjs');
            const {createBrowserTrainingController}=await import('/rewrite-engine/browser-training-controller.mjs');
            const {createTrainingScreenSession}=await import('/rewrite-engine/browser-training-screen.mjs');
            const {NextApp}=await import('/ui-next/app.js'),{createElement}=await import('react'),{createRoot}=await import('react-dom/client');
            const preferences={split:'upper_lower',focus:['triceps'],allowSupersets:false};
            const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,
                equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],
                athleteDoseBounds:[{id:'direct.triceps',min:3000,preferred:3000,max:4000,weight:3}],
                phases:[{id:'specialize',phase:'hypertrophy_accumulation',weeks:1,doseCurve:{entryPermille:1000,exitPermille:1000},
                    days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
                    visits:[{id:'upper:extension',exerciseId:'overhead_cable_triceps',dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:4,
                        setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
                    minimumWorkingSets:3,maximumWorkingSets:4,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]}};
            const empty={revision:0,plans:[],history:[],coachingReceipts:[],finishedWorkouts:[],activeWorkout:null};
            const r=await reviewPlanOperation(empty,{operation:'create_program',expectedWorkspaceRevision:0,targetPolicyVersion:'rewrite-v1',
                newPlanId:'specialization-scenario',preferences,construction,calendar:{},recordConstructionRecipe:true});
            if(r.status!=='operation_review')throw Error(JSON.stringify(r));
            const made=await applyPlanOperation(empty,r,{accepted:true,fingerprint:r.approvalFingerprint});
            if(made.status!=='operation_applied_for_persistence')throw Error(JSON.stringify(made));
            const base=structuredClone(made.workspace),p=base.plans[0],week=p.weeks[0],row=week.sessions[0].exercises[0];
            if(row.sets!==3)throw Error('Unexpected construction baseline');
            const step={operation:'edit_program_prescription',prescriptionEdit:{weekId:week.id,dayId:'upper',slotId:row.slotId,
                sets:4,reps:row.prescription.reps,rir:row.prescription.rir}};
            const rest={operation:'edit_program_rest',restEdit:{weekId:week.id,dayId:'upper',slotId:row.slotId,restSeconds:105}};
            const request={workspaceRevision:base.revision,planId:p.id,planRevision:p.revision,steps:[step,rest]};
            const comparison=await reviewProgramScenario(base,request,EXERCISES);
            const reversed=await reviewProgramScenario(base,{...request,steps:[rest,step]},EXERCISES);
            const invalid=await reviewProgramScenario(base,{...request,steps:[{...step,prescriptionEdit:{...step.prescriptionEdit,sets:5}}]},EXERCISES);
            if(comparison.status!=='program_scenario_ready'||reversed.status!=='program_scenario_ready'||
                JSON.stringify(comparison.weeks)!==JSON.stringify(reversed.weeks)||invalid.status!=='program_scenario_unresolved')
                throw Error(JSON.stringify({comparison,reversed,invalid}));
            const result=comparison.weeks[0];
            if(result.before.workingSets!==3||result.after.workingSets!==4||result.delta.directMilliSets['direct.triceps']!==1000||
                result.delta.auditedPlannedSeconds!==170||result.capacity.direct[0].max!==4000||result.capacity.days[0].maximumSeconds!==1800)
                throw Error(JSON.stringify(result));
            let w=structuredClone(base),writes=0,serial=0;
            const store={read:async()=>structuredClone(w),compareAndSwap:async(q,next)=>{
                if(q.revision!==w.revision||q.fingerprint!==await fingerprint(w))return false;
                w=structuredClone(next);writes++;return true;}};
            const session=createTrainingScreenSession(createBrowserTrainingController(store),{
                today:()=> '2026-12-16',clock:()=>({wallMs:Date.parse('2026-12-16T12:00Z'),timebaseId:'specialization-scenario',elapsedMs:0}),
                newId:()=> 'specialization-'+(++serial)});
            const host=document.createElement('div');host.id='specialization-scenario-mount';document.body.append(host);
            const root=createRoot(host);root.render(createElement(NextApp,{session,initial:await session.read(),initialRoute:'ProgramEditor'}));
            globalThis.__specializationScenario={base,store,host,root,result,invalid:invalid.reason,writes:()=>writes};
        });
        const host='#specialization-scenario-mount';
        const click=async selector=>{await page.waitForSelector(host+' '+selector,{timeout:30000});await page.click(host+' '+selector);};
        await click('[data-slot="upper:extension"]');
        await click('[aria-label="More Sets"]:not(:disabled)');await click('[aria-label="More Rest"]:not(:disabled)');
        await page.evaluate(()=>{const h=document.querySelector('#specialization-scenario-mount [role="dialog"]');[...h.querySelectorAll('button')].find(b=>b.textContent.trim()==='Done').click();});
        await click('[data-review]:not(:disabled)');await click('[data-scenario-compare]:not(:disabled)');
        await page.waitForSelector(host+' [data-scenario="ready"]',{timeout:90000});
        const compared=await page.evaluate(async()=>{
            const d=globalThis.__specializationScenario,e=d.host.querySelector('[data-scenario="ready"]'),text=e.innerText;
            return {dose:text.includes('3 → 4 planned sets')&&text.includes('triceps: 3 → 4 direct planned sets'),
                capacity:!!e.querySelector('[data-scenario-capacity="upper"]')&&e.querySelector('[data-scenario-target-bound="direct.triceps"]')?.textContent.includes('3–4 direct sets'),
                seconds:d.result.delta.auditedPlannedSeconds,invalid:d.invalid,readOnly:JSON.stringify(await d.store.read())===JSON.stringify(d.base),writes:d.writes()};
        });
        assert.equal(compared.dose,true);assert.equal(compared.capacity,true);assert.equal(compared.seconds,170);
        assert.equal(compared.readOnly,true);assert.equal(compared.writes,0);
        await click('[data-save]:not(:disabled)');await page.waitForSelector(host+' [data-undo]',{timeout:90000});
        const saved=await page.evaluate(async()=>{const d=globalThis.__specializationScenario,w=await d.store.read(),week=w.plans[0].weeks[0],row=week.sessions[0].exercises[0];
            return {sets:row.sets,rest:row.prescription.restSeconds,audit:week.audit.workingSets,seconds:week.audit.days[0].seconds,
                expected:d.result.after.auditedPlannedSeconds,op:w.operationJournal.at(-1).operation,writes:d.writes()};});
        assert.deepEqual(saved,{sets:4,rest:105,audit:4,seconds:saved.expected,expected:saved.expected,op:'edit_program_batch',writes:1});
        await click('[data-undo]');await page.waitForFunction(()=>globalThis.__specializationScenario.writes()===2);
        const undone=await page.evaluate(async()=>{const d=globalThis.__specializationScenario,w=await d.store.read(),u=w.operationJournal.at(-1),c=w.operationJournal.at(-2);
            return {exact:u.kind==='undo'&&u.commitId===c.id,restored:JSON.stringify(w.plans[0].weeks)===JSON.stringify(d.base.plans[0].weeks)};});
        assert.deepEqual(undone,{exact:true,restored:true});
        console.log('M3E_MOUNTED_SPECIALIZATION_SCENARIO',JSON.stringify({compared,saved,undone}));
    }catch(error){journeyFailures.push('Specialization scenario: '+String(error));console.error('M3E_SPECIALIZATION_SCENARIO_FAILURE',String(error),error.stack);}
    finally{await page.evaluate(()=>{const d=globalThis.__specializationScenario;if(d){d.root.unmount();d.host.remove();delete globalThis.__specializationScenario;}});}

    if(journeyFailures.length)throw Error(journeyFailures.join('\n'));
}finally{await browser?.close();await new Promise(r=>server.close(r));}
