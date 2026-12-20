// Public mounted short-session review and normal logger; actual receipts only.
export async function runBrowserShortPairPilot(){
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
    const unmount=()=>{root?.unmount();disposeLayout?.();disposeMotion?.();host?.remove();root=null;host=null;disposeMotion=null;disposeLayout=null;};
    const legacy=localStorage.getItem('wpb:v1'),live=localStorage.getItem('wpb:live');
    const wait=async(fn,msg)=>{const until=performance.now()+15000;
        while(performance.now()<until){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,25));}
        throw Error(msg+' '+(host?.innerText??'').slice(-7000));};
    const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
    const click=async title=>(await wait(()=>button(title),title)).click();
    const idle=()=>wait(()=>host.querySelector('[data-rewrite-page][aria-busy="false"]'),'settled screen');
    const capture=async(name,el)=>{el?.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>setTimeout(r,160));
        if(globalThis.captureShortPair)await globalThis.captureShortPair(name);};
    const planId='mounted-short-pair',ids=['db_curl','overhead_cable_triceps','db_lateral_raise'],
        slots=['upper:curl','upper:triceps','upper:delts'];
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'empty isolated workspace');
        controller=createBrowserTrainingController(store);
        const gym={id:'g',label:'Pair gym',active:true,equipment:['dumbbell','cable'],
            stocks:[{id:'stock',label:'Stock',inventory:{kind:'grid',unit:'lb',minimum:20,maximum:60,increment:2.5}}],
            movements:ids.map(id=>({exerciseId:id,defaultId:id,variants:[{id,label:id,stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]}))};
        const gq={operationId:'short-pair-gym',expectedWorkspaceRevision:(await store.read()).revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'g'};
        const gr=await controller.reviewGyms(gq);check(gr.status==='gym_registry_review',JSON.stringify(gr));
        check((await controller.saveGyms({request:gq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','registered stock');
        const preferences={split:'full_body',focus:['side_delts'],allowSupersets:true,includeWarmups:false};
        const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:EXERCISES,
            equipment:['dumbbell','cable'],allowBodyweight:false,allowSupersets:true,excludedExerciseIds:[],
            athleteDoseBounds:['biceps','triceps','side_delts'].map(m=>({id:'direct.'+m,min:4000,preferred:4000,max:4000,weight:3})),
            phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:1800,overheadSeconds:420,maxVisits:4,maxBarbellVisits:0}],
                visits:ids.map((exerciseId,i)=>({id:slots[i],exerciseId,dayId:'upper',requiredSets:4,minimumVisitSets:4,maximumSets:4,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'})),
                pairs:[{id:'short-pair',kind:'superset',optionIds:slots.slice(0,2),transitionSeconds:10}],
                minimumWorkingSets:12,maximumWorkingSets:12,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}] }};
        const created=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:(await store.read()).revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences,construction,calendar:{},recordConstructionRecipe:true});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,4000));
        check((await controller.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'short-pair-plan')).status==='transaction_committed','saved exact pair');
        const baseline=await store.read(),sessions=baseline.plans[0].weeks.map(w=>w.sessions);
        check(sessions.every(s=>s[0].executionGroups[0].schedule.savedSeconds===365&&s[0].exercises.length===3),'exact audited pair '+JSON.stringify(sessions));
        let first;
        for(const [index,day] of ['2026-12-01','2026-12-08'].entries()){
            let sample={timebaseId:'short-pair-'+index,wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0},presented;
            const mount=async()=>{
                const session=createTrainingScreenSession(controller,{today:()=>day,clock:()=>sample,newId:()=> 'short-pair-ui-'+(++serial)});
                let selected=await session.read();if(!selected.selectionLocked&&selected.selectedPlanId!==planId)selected=await session.select(planId);
                check(selected.status==='training_screen_ready'&&selected.selectedPlanId===planId,'selected pair plan');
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
                    for(const slot of slots){const load=await wait(()=>[...host.querySelectorAll('input')].find(e=>e.name===slot&&!e.disabled),'calibration '+slot);load.value='40';}
                    duration.value='20';duration.dispatchEvent(new Event('change',{bubbles:true}));
                }
                if(index===0&&!returning)retainedSetup=setupValues();
                await click('Review prescribed sets');await wait(()=>button('Start reviewed workout'),'reviewed start');await idle();
                check(same(predecessor,await store.read()),'read-only preview');
            };
            await review();
            if(index===0){
                const panel=await wait(()=>host.querySelector('[data-short-session-review]'),'short review');
                check(panel.textContent.includes('Includes reviewed superset timing')&&panel.textContent.includes('2 working sets omitted')&&panel.textContent.includes('4 / 4 sets')&&panel.textContent.includes('2 / 4 sets'),'exact public disclosure '+panel.textContent);
                const q=presented.lastStartReview.issuance.shortSession;
                check(q.pairSavedSeconds===365&&q.estimatedSeconds===1170,'exact short timing '+JSON.stringify(q));
                await capture('short-review',panel);await click('Cancel workout review');await idle();
                check((await presented.acceptStart()).reason==='WORKOUT_START_REVIEW_REQUIRED'&&same(predecessor,await store.read()),'cancel revokes start');
                await review();
            }else{
                check(!host.querySelector('[data-short-session-review]'),'full default');
                for(const receipt of first.coachingReceipts)check(presented.lastStartReview.reviews.find(r=>r.slotId===receipt.identity.slotId)?.referenceId===receipt.receiptId,'exact prior reference');
                await capture('full-return',host.querySelector('[data-preview-row]'));
            }
            await click('Start reviewed workout');await wait(()=>host.querySelector('[data-row-id]'),'original logger');await idle();
            const active=(await store.read()).activeWorkout,group=active.executionGroups[0],omitted=active.rows.filter(r=>r.omissionReason==='TIME_LIMIT');
            check(group.rowIds.length===8&&same(group.rowIds.map(id=>active.rows.find(r=>r.id===id).identity.slotId),Array.from({length:4},()=>slots.slice(0,2)).flat()),'exact alternating group');
            check(omitted.length===(index===0?2:0)&&omitted.every(r=>r.identity.slotId===slots[2]&&r.actual===null),'only accessory omitted');
            const order=[...group.rowIds,...active.rows.filter(r=>r.identity.slotId===slots[2]&&r.status==='pending').map(r=>r.id)];
            for(const [position,rowId] of order.entries()){
                const row=active.rows.find(r=>r.id===rowId),rowEl=()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===rowId);
                const selected=host.querySelector('[data-selected-workout-slot]')?.dataset.selectedWorkoutSlot;
                if(selected!==row.identity.slotId){
                    const rail=await wait(()=>host.querySelectorAll('[aria-label="Workout exercises"] button')[slots.indexOf(row.identity.slotId)],'exercise rail');
                    rail.click();
                }
                const form=await wait(()=>rowEl()?.querySelector('form button[type=submit]:not(:disabled)')?.form,'working form '+rowId);
                form.elements.reps.value=String(row.target.reps);form.elements.rir.value=String(row.target.rir);
                sample={...sample,wallMs:sample.wallMs+180000,elapsedMs:sample.elapsedMs+180000};
                form.requestSubmit();await wait(()=>rowEl()?.dataset.rowStatus==='performed','performed row');await idle();
                const saved=await store.read();
                if(position<7)check(saved.activeWorkout.timer?.executionGroupId===group.id&&saved.activeWorkout.timer.nextRowId===order[position+1],'exact pair timer target');
                if(index===0&&position===0){
                    await capture('short-logger',rowEl());unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
                    await mount();await wait(()=>host.querySelector('[data-row-id]'),'cold logger');check(same(saved,await store.read()),'cold active replay');
                }
            }
            await click('Finish workout');await wait(()=>host.querySelector('[data-workout-completion]'),'actual completion');await idle();
            const done=await store.read(),finished=done.finishedWorkouts.at(-1),receipts=done.coachingReceipts.slice(-3);
            check(same(workoutReceipts(finished).receipts,receipts)&&same(restoreWorkout(finished).state,finished),'exact receipts');
            check(same(done.plans[0].weeks.map(w=>w.sessions),sessions)&&same(done.coachingReceipts.slice(0,-3),predecessor.coachingReceipts??[])&&same(done.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[]),'immutable predecessors');
            if(index===0){
                first=done;
                (await wait(()=>host.querySelector('[data-workout-completion-history]:not(:disabled)'),'completion History')).click();
                const card=await wait(()=>host.querySelector('[data-history-workout="'+finished.workoutId+'"]'),'actual History');
                const details=card.querySelector('[data-history-recorded-rows]');details.open=true;
                check(details.querySelectorAll('[data-history-row]').length===12&&[...details.querySelectorAll('[data-history-actual]')].filter(e=>e.textContent==='Omitted for time · no set logged').length===2,'exact History omissions');
                await capture('short-history',details);check(same(done,await store.read()),'History read only');
            }
            unmount();store.close();store=await open();controller=createBrowserTrainingController(store);check(same(done,await store.read()),'cold completed replay');
        }
        const final=await store.read(),working=final.finishedWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working'&&r.status==='performed'));
        check(final.finishedWorkouts.length===2&&working.length===22&&final.coachingReceipts.length===6&&working.filter(r=>slots.slice(0,2).includes(r.identity.slotId)).length===16,'actual full return');
        check(legacy===localStorage.getItem('wpb:v1')&&live===localStorage.getItem('wpb:live'),'original storage unchanged');
        return {actual:true,workouts:2,sets:22,receipts:6,pairedSets:16,omittedSets:2,publicDisclosure:true,savedSeconds:365,estimatedSeconds:1170,
            exactAlternation:true,exactReferences:3,cancel:true,history:true,coldReplay:true,immutable:true};
    }finally{unmount();store?.close();owner.release();}
}
