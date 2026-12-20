// Actual scheduled short-bodyweight changed-dose journey; synthetic isolated
// workspace, registered physical zero stock, ordinary logger and immutable receipts.
export async function runBrowserShortBodyweightDosePilot(){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
    const {readPresentationTheme,applyPresentationTheme}=await import('../modules/presentation-theme.js');
    const {installAppMotion}=await import('../modules/ui-motion.js'),{installNoticeLayout}=await import('../modules/ui-layout.js');
    const check=(v,m)=>{if(!v)throw Error(m);},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const owner=createAppStorageOwnership(navigator.locks);await owner.acquire();
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    let store,controller,root,host,disposeMotion,disposeLayout,serial=0;
    const unmount=()=>{root?.unmount();disposeLayout?.();disposeMotion?.();host?.remove();root=null;host=null;disposeLayout=null;disposeMotion=null;};
    const legacy=localStorage.getItem('wpb:v1'),live=localStorage.getItem('wpb:live');
    const wait=async(fn,msg)=>{const until=performance.now()+15000;while(performance.now()<until){
        const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}throw Error(msg+' '+(host?.innerText??'').slice(-7000));};
    const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
    const click=async title=>(await wait(()=>button(title),title)).click();
    const idle=()=>wait(()=>host.querySelector('[data-rewrite-page][aria-busy="false"]'),'settled screen');
    const capture=async(name,el)=>{el?.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>setTimeout(r,160));if(globalThis.captureShortBodyweight)await globalThis.captureShortBodyweight(name);};
    const planId='mounted-short-bodyweight-dose',ids=['db_curl','bodyweight_crunch'],slots=['upper:a-curl','upper:b-crunch'],slot=slots[1];
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'isolated workspace');
        controller=createBrowserTrainingController(store);
        const gym={id:'g',label:'Dumbbells and mat',active:true,equipment:['dumbbell','bodyweight'],
            stocks:[{id:'db',label:'Dumbbells',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}},
                {id:'mat',label:'Bodyweight only',inventory:{kind:'exact',unit:'lb',loads:[0]}}],
            movements:ids.map((id,i)=>({exerciseId:id,defaultId:id,variants:[{id,label:i?'Mat':'Dumbbells',stockId:i?'mat':'db',active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
        const gq={operationId:'short-bw-gym',expectedWorkspaceRevision:(await store.read()).revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'g'};
        const gr=await controller.reviewGyms(gq);check(gr.status==='gym_registry_review',JSON.stringify(gr));
        check((await controller.saveGyms({request:gq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','exact zero stock registered');
        const preferences={split:'full_body',focus:['biceps'],allowBodyweight:true,allowSupersets:false,includeWarmups:false};
        const phase=(id,coreSets)=>({id,phase:'hypertrophy_accumulation',weeks:1,doseCurve:{entryPermille:1000,exitPermille:1000},
            targetCurves:{'direct.core':{entryPermille:coreSets*250,exitPermille:coreSets*250}},
            days:[{id:'upper',maximumSeconds:1800,overheadSeconds:420,maxVisits:4,maxBarbellVisits:0}],
            visits:ids.map((exerciseId,i)=>({id:slots[i],exerciseId,dayId:'upper',requiredSets:i?coreSets:4,minimumVisitSets:i?coreSets:4,maximumSets:i?coreSets:4,
                setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation',
                ...(i?{loadingMode:'bodyweight',progressionSelection:{status:'method_selected',method:'ladder',source:'auto',reason:'BODYWEIGHT_REP_PROGRESSION'}}:{})})),
            minimumWorkingSets:4+coreSets,maximumWorkingSets:4+coreSets,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null});
        const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,
            equipment:['dumbbell','bodyweight'],allowBodyweight:true,allowSupersets:false,excludedExerciseIds:[],
            athleteDoseBounds:['biceps','core'].map(m=>({id:'direct.'+m,min:4000,preferred:4000,max:4000,weight:3})),
            phases:[phase('h1',4),phase('h2',2)]}};
        const created=await controller.reviewPlan({operation:'create_cycle',expectedWorkspaceRevision:(await store.read()).revision,targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences,construction,calendar:{},recordConstructionRecipe:true});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,4000));
        check((await controller.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'short-bw-plan')).status==='transaction_committed','saved cycle');
        const baseline=await store.read(),sessions=baseline.plans[0].weeks.map(w=>w.sessions);
        check(same(sessions.map(s=>s[0].exercises.map(e=>e.sets)),[[4,4],[4,2]])&&sessions.every(s=>s[0].exercises[1].prescription.progressionMethod==='ladder'),'exact saved bodyweight dose');
        const nextReps=sessions[1][0].exercises[1].prescription.reps[0];
        check(nextReps===15,'canonical crunch rep floor');
        let first,sourceReceipt;
        for(const [index,day] of ['2026-12-01','2026-12-08'].entries()){
            let sample={timebaseId:'short-bw-'+index,wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0},presented;
            const mount=async()=>{
                const session=createTrainingScreenSession(controller,{today:()=>day,clock:()=>sample,newId:()=> 'short-bw-ui-'+(++serial)});
                let selected=await session.read();if(!selected.selectionLocked&&selected.selectedPlanId!==planId)selected=await session.select(planId);
                check(selected.status==='training_screen_ready'&&selected.selectedPlanId===planId,'selected bodyweight cycle');
                host=document.createElement('div');host.id='root';document.body.append(host);
                applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});
                disposeMotion=installAppMotion(host);disposeLayout=installNoticeLayout(host);root=createRoot(host);
                presented={...session,reviewStart:async request=>{const result=await session.reviewStart(request);
                    if(result.status==='workout_start_review')presented.lastStartReview=structuredClone(result);return result;}};
                root.render(createElement(RewriteTrainingScreen,{session:presented}));await idle();
            };
            await mount();const predecessor=await store.read();
            let retainedSetup=null;
            const setupValues=()=>{const form=host.querySelector('[data-scheduled-preparation] form');return form?[...new FormData(form).entries()]:null;};
            const review=async()=>{
                const returning=retainedSetup!==null;
                if(!returning)await click('Start workout');
                const duration=await wait(()=>host.querySelector('select[name=sessionDuration]:not(:disabled)'),'duration');
                if(returning){
                    check(host.querySelector('[data-scheduled-focused-preparation]')&&duration.value==='20'&&same(setupValues(),retainedSetup),'cancel returns to the exact retained workout setup');
                }else if(index===0){
                    const load=await wait(()=>[...host.querySelectorAll('input')].find(e=>e.name===slots[0]&&!e.disabled),'dumbbell calibration');load.value='25';
                    const body=[...host.querySelectorAll('input')].find(e=>e.name===slot&&!e.disabled);if(body)body.value='0';
                    duration.value='20';duration.dispatchEvent(new Event('change',{bubbles:true}));
                }
                if(index===0&&!returning)retainedSetup=setupValues();
                await click('Review prescribed sets');await wait(()=>button('Start reviewed workout'),'reviewed start');await idle();
                check(same(predecessor,await store.read()),'read-only preview');
            };
            await review();
            if(index===0){
                const panel=await wait(()=>host.querySelector('[data-short-session-review]'),'short review');
                const q=presented.lastStartReview.issuance.shortSession;
                check(panel.textContent.includes('2 working sets omitted')&&same(q.selections.map(x=>[x.slotId,x.selectedSets]),[[slots[0],4],[slot,2]])&&q.estimatedSeconds===1080,'exact visible shortened bodyweight dose '+JSON.stringify(q));
                check(panel.textContent.includes('Dumbbell Curl · 4 / 4 sets')&&panel.textContent.includes('Bodyweight Crunch · 2 / 4 sets'),'canonical exercise names in shortened review');
                await capture('short-bodyweight-review',panel);await click('Cancel workout review');await idle();
                check((await presented.acceptStart()).reason==='WORKOUT_START_REVIEW_REQUIRED'&&same(predecessor,await store.read()),'cancel exact short review');
                await review();
            }else{
                check(!host.querySelector('[data-short-session-review]'),'full saved smaller dose');
                const next=presented.lastStartReview,ref=next.reviews.find(r=>r.slotId===slot);
                check(ref.reason==='SHORT_EXPOSURE_CHANGED_CONTEXT_HOLD'&&ref.referenceId===sourceReceipt.receiptId&&
                    same(ref.shortOmissionReference,{receiptId:sourceReceipt.receiptId,observedPositions:[1,2],omittedPositions:[3,4]})&&
                    same(next.rows.filter(r=>r.identity?.slotId===slot||r.slotId===slot).map(r=>[r.target.load,r.target.reps]),[[0,nextReps],[0,nextReps]]),'exact retained bodyweight actual reference '+JSON.stringify(ref));
                for(const receipt of first.coachingReceipts)check(next.reviews.find(r=>r.slotId===receipt.identity.slotId)?.referenceId===receipt.receiptId,'exact prior references');
                await capture('short-bodyweight-held-preview',host.querySelector('[data-preview-row]'));
            }
            await click('Start reviewed workout');await wait(()=>host.querySelector('[data-row-id]'),'original logger');await idle();
            const active=(await store.read()).activeWorkout,omitted=active.rows.filter(r=>r.omissionReason==='TIME_LIMIT'),body=active.rows.filter(r=>r.identity.slotId===slot);
            check(body.length===(index===0?4:2)&&body.every(r=>r.issuedTarget.load===0)&&omitted.length===(index===0?2:0)&&omitted.every(r=>r.identity.slotId===slot&&r.actual===null),'zero-only and actual omissions');
            for(const row of active.rows.filter(r=>r.status==='pending')){
                const rowEl=()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id);
                if(host.querySelector('[data-selected-workout-slot]')?.dataset.selectedWorkoutSlot!==row.identity.slotId){
                    (await wait(()=>host.querySelectorAll('[aria-label="Workout exercises"] button')[slots.indexOf(row.identity.slotId)],'exercise rail')).click();}
                const form=await wait(()=>rowEl()?.querySelector('form button[type=submit]:not(:disabled)')?.form,'working row');
                form.elements.reps.value=String(row.identity.slotId===slot?20:row.target.reps);form.elements.rir.value=String(row.identity.slotId===slot?3:row.target.rir);
                sample={...sample,wallMs:sample.wallMs+180000,elapsedMs:sample.elapsedMs+180000};
                form.requestSubmit();await wait(()=>rowEl()?.dataset.rowStatus==='performed','performed');await idle();
                if(row.identity.slotId===slot&&row.position===1){
                    const saved=await store.read();await capture(index?'short-bodyweight-held-logger':'short-bodyweight-logger',rowEl());unmount();store.close();store=await open();controller=createBrowserTrainingController(store);await mount();await wait(()=>host.querySelector('[data-row-id]'),'cold logger');check(same(saved,await store.read()),'cold active replay');}
            }
            await click('Finish workout');await wait(()=>host.querySelector('[data-workout-completion]'),'completion');await idle();
            const done=await store.read(),finished=done.finishedWorkouts.at(-1),receipts=done.coachingReceipts.slice(-2),receipt=receipts.find(r=>r.identity.slotId===slot);
            check(same(workoutReceipts(finished).receipts,receipts)&&same(restoreWorkout(finished).state,finished),'exact actual receipts');
            check(same(done.plans[0].weeks.map(w=>w.sessions),sessions)&&same(done.coachingReceipts.slice(0,-2),predecessor.coachingReceipts??[])&&same(done.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[]),'immutable actuals and prescriptions');
            if(index===0){first=done;sourceReceipt=receipt;check(receipt.shortened===true&&same(receipt.sets.filter(s=>s.status==='performed').map(s=>[s.position,s.load]),[[1,0],[2,0]])&&same(receipt.sets.filter(s=>s.status==='skipped').map(s=>[s.position,s.issuedLoad,s.omissionReason]),[[3,0,'TIME_LIMIT'],[4,0,'TIME_LIMIT']]),'exact shortened receipt');}
            else check(receipt.sets.length===2&&receipt.sets.every(s=>s.status==='performed'&&s.load===0),'exact held completion');
            (await wait(()=>host.querySelector('[data-workout-completion-history]:not(:disabled)'),'History')).click();
            const card=await wait(()=>host.querySelector('[data-history-workout="'+finished.workoutId+'"]'),'History card');
            const details=card.querySelector('[data-history-recorded-rows]');details.open=true;
            check(details.querySelectorAll('[data-history-row]').length===(index?6:8)&&[...details.querySelectorAll('[data-history-actual]')].filter(e=>e.textContent==='Omitted for time · no set logged').length===(index?0:2),'exact History rows');
            const recordedRows=[...details.querySelectorAll('[data-history-row]')];
            const outerSummary=details.querySelector(':scope>summary');
            const historyControls=recordedRows.flatMap(row=>[...row.querySelectorAll('summary')]);
            check(outerSummary.classList.contains('wpb-ui-disclosure-summary')&&outerSummary.getBoundingClientRect().height>=47.5&&
                historyControls.length>0&&historyControls.every(el=>el.classList.contains('wpb-ui-disclosure-inline')&&el.getBoundingClientRect().height>=47.5),'shared History disclosure touch geometry');
            check(recordedRows.every(row=>row.dataset.historyRowStatus&&row.querySelector('[data-history-issued]')&&row.querySelector('[data-history-actual]'))&&
                recordedRows.filter(row=>row.dataset.historyRowStatus==='performed').length===6,'exact issued/actual visual roles');
            console.log('M3E_HISTORY_SHARED_DISCLOSURES',JSON.stringify({actual:true,workout:index+1,rows:recordedRows.length,performed:6,omitted:index?0:2,sharedOuter:true,inlineControls:historyControls.length,touch:true,exactRows:true}));
            await capture(index?'short-bodyweight-held-history':'short-bodyweight-history',details);
            check(same(done,await store.read()),'read-only History');
            unmount();store.close();store=await open();controller=createBrowserTrainingController(store);check(same(done,await store.read()),'cold completed replay');
        }
        const final=await store.read(),working=final.finishedWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working'&&r.status==='performed'));
        check(final.finishedWorkouts.length===2&&working.length===12&&final.coachingReceipts.length===4&&working.filter(r=>r.identity.slotId===slot).length===4,'actual two-workout continuity');
        check(legacy===localStorage.getItem('wpb:v1')&&live===localStorage.getItem('wpb:live'),'original storage unchanged');
        return {actual:true,workouts:2,sets:12,receipts:4,sourcePerformed:2,sourceOmitted:2,nextSets:2,zeroAddedLoad:true,nextReps,exactReference:true,exactOmissionReference:true,cancel:true,history:true,coldReplay:true,immutable:true};
    }finally{unmount();store?.close();owner.release();}
}
