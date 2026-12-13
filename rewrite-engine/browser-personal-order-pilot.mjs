// Isolated real Chromium IndexedDB acceptance; no invented actuals.
export async function runBrowserPersonalOrderPilot({combined=false,sameWeek=false}={}){
    const {openBrowserWorkspaceStore}=await import('./browser-workspace-store.mjs');
    const {createAppStorageOwnership}=await import('../modules/app-storage-ownership.js');
    const {EXERCISES}=await import('../modules/next-engine/exercise-db.js');
    const {createBrowserTrainingController}=await import('./browser-training-controller.mjs');
    const {createTrainingScreenSession}=await import('./browser-training-screen.mjs');
    const {RewriteTrainingScreen}=await import('./browser-training-view.mjs');
    const {liveCustomExerciseSnapshots}=await import('./custom-exercise-catalog.mjs');
    const {restoreWorkout,workoutReceipts}=await import('./session-runtime.mjs');
    const {createElement}=await import('react'),{createRoot}=await import('react-dom/client');
    const {navigateTrainingPage}=await import('./browser-ui-navigation-pilot.mjs');
    const check=(v,m)=>{if(!v)throw Error(m);},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const owner=createAppStorageOwnership(navigator.locks);
    await owner.acquire();
    const {readPresentationTheme,applyPresentationTheme}=await import('../modules/presentation-theme.js');
    const {installAppMotion}=await import('../modules/ui-motion.js'),{installNoticeLayout}=await import('../modules/ui-layout.js');
    let store,controller,root,host,disposeMotion,disposeLayout,serial=0;
    const legacy=localStorage.getItem('wpb:v1'),live=localStorage.getItem('wpb:live');
    const open=()=>openBrowserWorkspaceStore({indexedDB,ownership:owner});
    const capture=async(name,el)=>{
        el?.scrollIntoView({block:'center',behavior:'instant'});
        await new Promise(r=>setTimeout(r,160));
        if(globalThis.captureCustomShort)await globalThis.captureCustomShort(sameWeek?'same-week-'+name:combined?'combined-'+name:name);
    };
    const wait=async(fn,msg)=>{const until=performance.now()+15000;
        while(performance.now()<until){const x=fn();if(x)return x;await new Promise(r=>setTimeout(r,25));}
        throw Error(msg+' '+(host?.innerText??'').slice(-7000));
    };
    const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
    const click=async title=>(await wait(()=>button(title),title)).click();
    const unmount=()=>{root?.unmount();disposeLayout?.();disposeMotion?.();host?.remove();root=null;host=null;disposeMotion=null;disposeLayout=null;};
    const id='custom:mounted-personal-order',slot='upper:personal-curl',name='Personal cable curl',planId='mounted-personal-order';
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'initialize isolated workspace');
        controller=createBrowserTrainingController(store);
        let date='2026-12-01';const at=Date.parse(date+'T12:00Z');
        const def=await controller.reviewProfileChange({workspaceRevision:(await store.read()).revision,id:'personal-order-definition',
            type:'custom_exercise',at,previousEventId:null,value:{exerciseId:id,name,baseExerciseId:'cable_curl',notes:'Exact setup',archived:false}});
        check(def.status==='profile_change_review',JSON.stringify(def));
        check((await controller.saveProfileEvent(def.proposal.request)).status==='profile_event_ready','saved definition');
        const gym={id:'g',label:'Personal cable gym',active:true,equipment:['cable'],
            stocks:[{id:'stock',label:'Stock',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}}],
            movements:[{exerciseId:id,defaultId:'A',variants:[{id:'A',label:'Personal cable',stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]}]};
                gym.movements.push({exerciseId:'cable_triceps',defaultId:'T',variants:[{id:'T',label:'Triceps station',stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]});
        const gq={operationId:'personal-order-gym',expectedWorkspaceRevision:(await store.read()).revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'g'};
        const gr=await controller.reviewGyms(gq);check(gr.status==='gym_registry_review',JSON.stringify(gr));
        check((await controller.saveGyms({request:gq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','saved stock');
        const snapshot=liveCustomExerciseSnapshots(await store.read()).find(x=>x.entry.id===id);
        const preferences={split:'full_body',focus:['biceps'],allowSupersets:false,includeWarmups:false};
        const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:[...EXERCISES,snapshot.entry],
            equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],athleteDoseBounds:[{id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3}],
            phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
                visits:[{id:slot,exerciseId:id,dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
                minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]}};
        construction.input.athleteDoseBounds.push({id:'direct.triceps',min:3000,preferred:3000,max:3000,weight:3});
        const phase=construction.input.phases[0];
        phase.visits.push({...phase.visits[0],id:'upper:triceps',exerciseId:'cable_triceps'});
        phase.minimumWorkingSets=phase.maximumWorkingSets=6;
        const created=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:(await store.read()).revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences,construction,calendar:{},recordConstructionRecipe:true});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,4000));
        check((await controller.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'personal-order-plan')).status==='transaction_committed','saved personal program');
        const original=await store.read(),plan=original.plans[0];


        const day=plan.weeks[0].sessions[0],order=day.exercises.map(e=>e.slotId),reversed=[...order].reverse();
        check(order.length===2&&day.exercises.every(e=>e.sets===3)&&!(day.executionGroups?.length),'ordinary six-set order fixture');
        const names=new Map(day.exercises.map(e=>[e.slotId,e.exerciseId===id?name:EXERCISES.find(x=>x.id===e.exerciseId)?.name]));
        let sample={timebaseId:'personal-order',wallMs:Date.parse(date+'T15:00Z'),elapsedMs:0};
        const idle=()=>wait(()=>host.querySelector('[data-rewrite-page][aria-busy="false"]'),'settled screen');
        const mount=async()=>{
            const session=createTrainingScreenSession(controller,{today:()=>date,clock:()=>sample,newId:()=> 'personal-order-ui-'+(++serial)});
            let selected=await session.read();
            if(!selected.selectionLocked&&selected.selectedPlanId!==planId)selected=await session.select(planId);
            check(selected.status==='training_screen_ready'&&selected.selectedPlanId===planId,'selected exact order plan');
            check(!document.getElementById('root'),'isolated order root');
            host=document.createElement('div');host.id='root';document.body.append(host);
            applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});
            disposeMotion=installAppMotion(host);disposeLayout=installNoticeLayout(host);root=createRoot(host);
            // Observe only the exact proposal issued through the public screen.
                // The original session still owns all review and commit authority.
                const presented={...session,reviewPlanSettings:async request=>{
                    const result=await session.reviewPlanSettings(request);
                    if(result.status==='operation_review')presented.lastSettingsReview=structuredClone(result);
                    return result;
                },reviewStart:async request=>{
                    const result=await session.reviewStart(request);
                    if(result.status==='workout_start_review')presented.lastStartReview=structuredClone(result);
                    return result;
                }};
                root.render(createElement(RewriteTrainingScreen,{session:presented}));await idle();return presented;
        };
        const mountedSession=await mount();await navigateTrainingPage(document,'Program');
        const reviewOrder=async()=>{
            const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'program week picker');
            picker.value=plan.weeks[0].id;picker.dispatchEvent(new Event('change',{bubbles:true}));
            const editor=await wait(()=>host.querySelector('[data-program-exercise-order]'),'exercise order editor');editor.open=true;
            const row=await wait(()=>editor.querySelector('[data-program-order-slot="'+order[1]+'"]'),'second exact slot');
            const earlier=await wait(()=>row.querySelector('[data-order-direction="-1"]:not(:disabled)'),'move earlier button');
            earlier.click();const proposal=await wait(()=>host.querySelector('[data-exercise-order-review]'),'order review');await idle();
            check(proposal.textContent.includes('Week 1 · 6 working sets')&&
                same([...proposal.querySelectorAll('[data-program-order-list="before"] [data-program-order-review-slot]')].map(n=>[n.dataset.programOrderReviewSlot,n.textContent]),order.map(x=>[x,names.get(x)]))&&
                same([...proposal.querySelectorAll('[data-program-order-list="after"] [data-program-order-review-slot]')].map(n=>[n.dataset.programOrderReviewSlot,n.textContent]),reversed.map(x=>[x,names.get(x)]))&&
                proposal.textContent.includes('Sets, reps, effort and estimated workout time stay the same.'),'exact named order review '+proposal.textContent);
            return proposal;
        };
        await reviewOrder();check(same(original,await store.read()),'read-only order preview');
        const cancelledFingerprint=mountedSession.lastSettingsReview?.approvalFingerprint;
        check(typeof cancelledFingerprint==='string','actual cancelled order fingerprint');
        await click('Cancel review');await idle();
        check(!host.querySelector('[data-exercise-order-review]')&&same(original,await store.read()),'cancel immutable');
        const cancelled=await mountedSession.acceptPlanSettings({accepted:true,fingerprint:cancelledFingerprint});
        check(cancelled.reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(original,await store.read()),'cancelled exact order approval refused '+JSON.stringify(cancelled));
        const proposal=await reviewOrder();await capture('personal-order-review',proposal);
        await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'order commit');await idle();
        const committed=await store.read(),edited=committed.plans[0];
        check(same(edited.weeks[0].sessions[0].exercises,[...day.exercises].reverse())&&same(edited.weeks[0].audit,plan.weeks[0].audit),'exact unchanged dose and audit');
        check(same(edited.weeks.slice(1),plan.weeks.slice(1)),'unrelated week unchanged');
        await click('Undo last settings change');await idle();
        const undone=await store.read();check(same(undone.plans[0].weeks,plan.weeks),'exact order undo');
        await reviewOrder();await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'order reapply');await idle();
        const reapplied=await store.read();check(same(reapplied.plans[0].weeks,edited.weeks),'exact order reapply');
        const {restoreSavedConstruction,reviewPlanOperation}=await import('./plan-operations.mjs');
        const recipe=await restoreSavedConstruction(reapplied.plans[0],EXERCISES);check(recipe.status==='saved_construction_ready','exact saved order recipe');
        for(const operation of ['optimize','refresh']){
            const result=await reviewPlanOperation(reapplied,{operation,expectedWorkspaceRevision:reapplied.revision,
                sourcePlanId:planId,expectedPlanRevision:reapplied.plans[0].revision,targetPolicyVersion:plan.policyVersion,
                scopeWeekIds:reapplied.plans[0].weeks.map(w=>w.id),construction:recipe.construction,recordConstructionRecipe:true});
            check(result.status==='operation_unchanged','order '+operation+' '+JSON.stringify(result));
        }
        unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(reapplied,await store.read()),'cold edited order');
        await mount();await navigateTrainingPage(document,'Home');
        await click('Start workout');await wait(()=>host.querySelector('select[name=sessionDuration]:not(:disabled)'),'full-session equipment');
        for(const slotId of order){
            const load=await wait(()=>[...host.querySelectorAll('input')].find(e=>e.name===slotId&&!e.disabled),'calibration '+slotId);load.value='25';
        }
        await click('Review prescribed sets');await wait(()=>button('Start reviewed workout'),'reviewed start');await idle();
        check(same(reapplied,await store.read()),'issuance preview immutable');
        await click('Start reviewed workout');await wait(()=>host.querySelector('[data-row-id]'),'actual order logger');await idle();
        const active=(await store.read()).activeWorkout;
        check(same(active.rows.map(r=>r.identity.slotId),reversed.flatMap(x=>Array(3).fill(x)))&&active.rows.every(r=>r.kind==='working'&&r.status==='pending'),'exact actual issued order');
        check(active.issuance.exercises.some(e=>same(e.customCatalog,snapshot)),'exact personal snapshot');
        await capture('personal-order-logger',host.querySelector('[data-row-id][data-active="1"]'));
        for(const row of active.rows){
            const rowEl=()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id&&e.dataset.active==='1');
            const form=await wait(()=>rowEl()?.querySelector('form button[type=submit]:not(:disabled)')?.form,'actual ordered row '+row.id);
            form.elements.reps.value=String(row.target.reps);form.elements.rir.value=String(row.target.rir);
            sample={...sample,wallMs:sample.wallMs+180000,elapsedMs:sample.elapsedMs+180000};
            form.requestSubmit();await idle();
            await wait(()=>[...host.querySelectorAll('[data-row-id]')].some(e=>e.dataset.rowId===row.id&&e.dataset.rowStatus==='performed'),'actual ordered completion '+row.id);
            await idle();
        }
        await click('Finish workout');await wait(()=>host.querySelector('[data-workout-completion]'),'actual order completion');await idle();
        const done=await store.read(),finished=done.finishedWorkouts.at(-1);
        check(done.coachingReceipts.length===2&&same(workoutReceipts(finished).receipts,done.coachingReceipts),'exact two receipts');
        check(same(finished.rows.map(r=>r.identity.slotId),reversed.flatMap(x=>Array(3).fill(x)))&&finished.rows.every(r=>r.status==='performed'),'exact completed row order');
        check(same(restoreWorkout(finished).state,finished),'completed replay');
        check(same(done.plans[0].weeks.map(w=>w.sessions),edited.weeks.map(w=>w.sessions))&&same(done.history,original.history),'immutable prescription and original history');
        (await wait(()=>host.querySelector('[data-workout-completion-history]:not(:disabled)'),'completion History')).click();
        const card=await wait(()=>host.querySelector('[data-history-workout="'+finished.workoutId+'"]'),'actual ordered History');
        const details=card.querySelector('[data-history-recorded-rows]');details.open=true;
        check(details.querySelectorAll('[data-history-row]').length===6,'exact six History rows');
        await capture('personal-order-history',details);check(same(done,await store.read()),'History read-only');
        unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
        check(same(done,await store.read())&&legacy===localStorage.getItem('wpb:v1')&&live===localStorage.getItem('wpb:live'),'cold completed and original storage untouched');
        if(combined){
            // The earlier reversed six-set workout is now durable. Review
            // week two from actual History, not a fresh synthetic program.
            date='2026-12-08';
            sample={timebaseId:'personal-order-prescription',wallMs:Date.parse(date+'T15:00Z'),elapsedMs:0};
            let session=await mount();await navigateTrainingPage(document,'Program');
            const nextWeek=done.plans[0].weeks[1],nextDay=nextWeek.sessions[0],personal=nextDay.exercises.find(e=>e.slotId===slot);
            const prior=personal.prescription,reps=[Math.min(prior.reps[0]+1,prior.reps[1]),prior.reps[1]],rir=prior.rir===5?4:prior.rir+1;
            const reviewPrescription=async()=>{
                const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'next week picker');
                picker.value=nextWeek.id;picker.dispatchEvent(new Event('change',{bubbles:true}));
                const editor=await wait(()=>host.querySelector('[data-program-prescription-editor]'),'combined prescription editor');editor.open=true;
                const form=await wait(()=>editor.querySelector('[data-program-prescription-slot="'+slot+'"]'),'combined personal form');
                check(form.textContent.includes(name)&&!form.elements.method,'exact named personal form and retained method');
                form.elements.sets.value=String(personal.sets);form.elements.repMin.value=String(reps[0]);
                form.elements.repMax.value=String(reps[1]);form.elements.rir.value=String(rir);form.requestSubmit();
                const review=await wait(()=>host.querySelector('[data-program-prescription-review]'),'combined named review');await idle();
                const comparison=review.querySelector('[data-program-change-comparison]');
                check(review.textContent.includes('Week 2 · '+name)&&review.textContent.includes('Weight progression continues from your recorded workouts.')&&
                    comparison?.querySelector('[data-program-change-metric]')?.textContent==='Sets, reps and effort'&&
                    comparison.querySelector('[data-program-change-before]')?.textContent===personal.sets+' × '+prior.reps.join('–')+' · '+prior.rir+' RIR'&&
                    comparison.querySelector('[data-program-change-after]')?.textContent===personal.sets+' × '+reps.join('–')+' · '+rir+' RIR'&&
                    !review.querySelector('[data-reviewed-progression-method]'),'named reviewed change with exact unchanged-method comparison');
                return review;
            };
            await reviewPrescription();check(same(done,await store.read()),'combined read-only review');
            const stale=session.lastSettingsReview?.approvalFingerprint;check(typeof stale==='string','actual combined cancelled fingerprint');
            await click('Cancel review');await idle();
            check((await session.acceptPlanSettings({accepted:true,fingerprint:stale})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(done,await store.read()),'cancelled combined approval refused');
            const review=await reviewPrescription();await capture('prescription-review',review);
            await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'combined commit');await idle();
            let changed=await store.read();const changedWeek=changed.plans[0].weeks[1],changedRow=changedWeek.sessions[0].exercises.find(e=>e.slotId===slot);
            check(same(changed.plans[0].weeks[0],done.plans[0].weeks[0])&&same(changedWeek.audit,nextWeek.audit),'first week and audited dose retained');
            check(same(changed.plans[0].customCatalogSnapshots,done.plans[0].customCatalogSnapshots)&&same(changed.gymRegistry,done.gymRegistry),'exact catalog and stock retained');
            check(same(changed.finishedWorkouts,done.finishedWorkouts)&&same(changed.coachingReceipts,done.coachingReceipts),'immutable actual predecessors');
            check(changedRow.sets===3&&same(changedRow.prescription.reps,reps)&&changedRow.prescription.rir===rir&&changedRow.prescription.progressionMethod===prior.progressionMethod,'exact new prescription');
            let orderCancelled=false,orderUndo=false,orderReapply=false;
            if(sameWeek){
                const authored=changed,authoredOrder=changedWeek.sessions[0].exercises.map(e=>e.slotId),newOrder=[...authoredOrder].reverse();
                const reviewSameWeek=async()=>{
                    const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'same-week picker');
                    picker.value=nextWeek.id;picker.dispatchEvent(new Event('change',{bubbles:true}));
                    const editor=await wait(()=>host.querySelector('[data-program-exercise-order]'),'same-week order editor');editor.open=true;
                    const row=await wait(()=>editor.querySelector('[data-program-order-slot="'+authoredOrder[1]+'"]'),'same-week second slot');
                    (await wait(()=>row.querySelector('[data-order-direction="-1"]:not(:disabled)'),'authored row can move')).click();
                    const proposal=await wait(()=>host.querySelector('[data-exercise-order-review]'),'same-week order review');await idle();
                    check(proposal.textContent.includes('Week 2 · 6 working sets')&&
                        same([...proposal.querySelectorAll('[data-program-order-list="before"] [data-program-order-review-slot]')].map(n=>[n.dataset.programOrderReviewSlot,n.textContent]),authoredOrder.map(x=>[x,names.get(x)]))&&
                        same([...proposal.querySelectorAll('[data-program-order-list="after"] [data-program-order-review-slot]')].map(n=>[n.dataset.programOrderReviewSlot,n.textContent]),newOrder.map(x=>[x,names.get(x)])),'exact same-week order disclosure');
                    return proposal;
                };
                await reviewSameWeek();check(same(authored,await store.read()),'read-only same-week order');
                const cancelled=session.lastSettingsReview?.approvalFingerprint;check(typeof cancelled==='string','same-week actual cancelled fingerprint');
                await click('Cancel review');await idle();
                check((await session.acceptPlanSettings({accepted:true,fingerprint:cancelled})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(authored,await store.read()),'same-week stale order refused');orderCancelled=true;
                const review=await reviewSameWeek();await capture('order-review',review);
                await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'same-week order committed');await idle();
                const ordered=await store.read(),week=ordered.plans[0].weeks[1];
                check(same(week.sessions[0].exercises,[...changedWeek.sessions[0].exercises].reverse())&&same(week.audit,changedWeek.audit)&&same(week.protectedSlotIds,changedWeek.protectedSlotIds),'exact owned row and lock preserved');
                check(same(ordered.plans[0].weeks[0],authored.plans[0].weeks[0])&&same(ordered.plans[0].customCatalogSnapshots,authored.plans[0].customCatalogSnapshots)&&same(ordered.gymRegistry,authored.gymRegistry)&&same(ordered.coachingReceipts,authored.coachingReceipts)&&same(ordered.finishedWorkouts,authored.finishedWorkouts),'same-week immutable predecessors');
                await click('Undo last settings change');await idle();
                const undone=await store.read();check(same(undone.plans[0].weeks,authored.plans[0].weeks)&&same(undone.coachingReceipts,authored.coachingReceipts),'same-week exact undo');orderUndo=true;
                await reviewSameWeek();await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'same-week reapply');await idle();
                changed=await store.read();check(same(changed.plans[0].weeks,ordered.plans[0].weeks),'same-week exact reapply');orderReapply=true;
            }
            const saved=await restoreSavedConstruction(changed.plans[0],EXERCISES);check(saved.status==='saved_construction_ready','combined saved recipe');
            for(const operation of ['optimize','refresh']){
                const result=await reviewPlanOperation(changed,{operation,expectedWorkspaceRevision:changed.revision,sourcePlanId:planId,
                    expectedPlanRevision:changed.plans[0].revision,targetPolicyVersion:plan.policyVersion,scopeWeekIds:[nextWeek.id],
                    construction:saved.construction,recordConstructionRecipe:true});
                check(result.status==='operation_unchanged','combined '+operation+' '+JSON.stringify({reason:result.reason,detail:result.detail}));
            }
            unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(changed,await store.read()),'cold combined edit');session=await mount();await navigateTrainingPage(document,'Home');
            await click('Start workout');await wait(()=>host.querySelector('select[name=sessionDuration]:not(:disabled)'),'combined registered equipment');
            await click('Review prescribed sets');await wait(()=>button('Start reviewed workout'),'combined reviewed start');await idle();
            const start=session.lastStartReview;
            check(start?.reviews?.length===2&&done.coachingReceipts.every(r=>start.reviews.some(v=>v.slotId===r.identity.slotId&&v.referenceId===r.receiptId)),'both exact prior receipt references '+JSON.stringify(start?.reviews));
            check(start.rows.length===6&&same(changed,await store.read()),'six reviewed sets read only');
            await capture('prescription-start',host.querySelector('[data-preview-row]'));
            await click('Start reviewed workout');await wait(()=>host.querySelector('[data-row-id]'),'combined actual logger');await idle();
            const issued=(await store.read()).activeWorkout,context=issued.issuance.exercises.find(e=>e.identity.slotId===slot);
            check(same(context.customCatalog,snapshot)&&same(context.progressionContext.reps,reps)&&context.progressionContext.rir===rir&&context.progressionContext.method===prior.progressionMethod,'exact issued catalog and progression context');
            check(same(issued.rows.map(r=>r.identity.slotId),changed.plans[0].weeks[1].sessions[0].exercises.flatMap(e=>Array(e.sets).fill(e.slotId))),'second actual order');
            check(issued.rows.filter(r=>r.identity.slotId===slot).every(r=>r.issuedTarget.rir===rir&&r.issuedTarget.reps>=reps[0]&&r.issuedTarget.reps<=reps[1]&&[20,25,30].includes(r.issuedTarget.load)),'exact new targets');
            for(const [index,row] of issued.rows.entries()){
                const rowEl=()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id);
                const form=await wait(()=>rowEl()?.querySelector('form button[type=submit]:not(:disabled)')?.form,'combined actual row '+row.id);
                form.elements.reps.value=String(row.target.reps);form.elements.rir.value=String(row.target.rir);
                sample={...sample,wallMs:sample.wallMs+180000,elapsedMs:sample.elapsedMs+180000};
                form.requestSubmit();await wait(()=>rowEl()?.dataset.rowStatus==='performed','combined performed row');await idle();
                if(index===0){
                    const state=await store.read();check(state.activeWorkout.timer.deadline-state.activeWorkout.timer.startedAt===90000,'exact 90 second timer');
                    await capture('prescription-logger',rowEl());unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
                    await mount();await wait(()=>host.querySelector('[data-row-id]'),'combined cold active workout');
                    check(same(state,await store.read()),'cold active timer and first actual row');
                }
            }
            await click('Finish workout');await wait(()=>host.querySelector('[data-workout-completion]'),'combined second completion');await idle();
            const final=await store.read(),second=final.finishedWorkouts.at(-1);
            check(final.finishedWorkouts.length===2&&final.finishedWorkouts.every(w=>w.rows.length===6&&w.rows.every(r=>r.status==='performed')),'two real six-set completions');
            check(final.coachingReceipts.length===4&&same(workoutReceipts(second).receipts,final.coachingReceipts.slice(2))&&same(final.coachingReceipts.slice(0,2),done.coachingReceipts),'four exact receipts');
            check(same(final.finishedWorkouts[0],finished)&&same(final.history,original.history)&&same(final.plans[0].weeks.map(w=>w.sessions),changed.plans[0].weeks.map(w=>w.sessions)),'immutable history and reviewed prescriptions');
            check(final.finishedWorkouts.every(w=>same(restoreWorkout(JSON.parse(JSON.stringify(w))).state,w)),'both workouts replay');
            (await wait(()=>host.querySelector('[data-workout-completion-history]:not(:disabled)'),'combined completion History')).click();
            const secondCard=await wait(()=>host.querySelector('[data-history-workout="'+second.workoutId+'"]'),'combined second History');
            const secondDetails=secondCard.querySelector('[data-history-recorded-rows]');secondDetails.open=true;
            check(secondDetails.querySelectorAll('[data-history-row]').length===6,'six second History rows');
            await capture('prescription-history',secondDetails);check(same(final,await store.read()),'combined History read only');
            unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(final,await store.read())&&legacy===localStorage.getItem('wpb:v1')&&live===localStorage.getItem('wpb:live'),'combined cold completion and original storage untouched');
            if(sameWeek)return {actual:true,workouts:2,sets:12,receipts:4,priorReferences:2,exactCatalog:true,methodRetained:true,
                exactTargets:true,firstOrder:true,secondOrder:true,publicReview:true,staleRefused:true,optimize:true,refresh:true,
                exactTimer:true,history:true,coldReplay:true,immutable:true,exactAuthoredRow:true,orderCancelled,orderUndo,orderReapply};
            return {actual:true,workouts:2,sets:12,receipts:4,priorReferences:2,exactCatalog:true,methodRetained:true,
                exactTargets:true,firstOrder:true,secondOrder:true,publicReview:true,staleRefused:true,optimize:true,refresh:true,
                exactTimer:true,history:true,coldReplay:true,immutable:true};
        }
        return {actual:true,publicReview:true,cancel:true,commit:true,undo:true,reapply:true,recipe:true,sets:6,unchangedAudit:true,
            unchangedOtherWeeks:true,optimize:true,refresh:true,actualOrder:true,receipts:2,coldReplay:true,immutable:true};
    }finally{unmount();store?.close();owner.release();}
}
