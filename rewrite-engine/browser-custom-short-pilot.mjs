// Isolated real Chromium IndexedDB acceptance; no invented actuals.
export async function runBrowserCustomShortPilot({readinessMode=false}={}){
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
        if(globalThis.captureCustomShort)await globalThis.captureCustomShort(readinessMode?'readiness-'+name:name);
    };
    const wait=async(fn,msg)=>{const until=performance.now()+15000;
        while(performance.now()<until){const x=fn();if(x)return x;await new Promise(r=>setTimeout(r,25));}
        throw Error(msg+' '+(host?.innerText??'').slice(-7000));
    };
    const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
    const click=async title=>(await wait(()=>button(title),title)).click();
    const unmount=()=>{root?.unmount();disposeLayout?.();disposeMotion?.();host?.remove();root=null;host=null;disposeMotion=null;disposeLayout=null;};
    const id='custom:mounted-short',slot='upper:personal-curl',name='Personal cable curl',planId='mounted-custom-short';
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'initialize isolated workspace');
        controller=createBrowserTrainingController(store);
        const date='2026-12-01',at=Date.parse(date+'T12:00Z');
        const def=await controller.reviewProfileChange({workspaceRevision:(await store.read()).revision,id:'custom-short-definition',
            type:'custom_exercise',at,previousEventId:null,value:{exerciseId:id,name,baseExerciseId:'cable_curl',notes:'Exact setup',archived:false}});
        check(def.status==='profile_change_review',JSON.stringify(def));
        check((await controller.saveProfileEvent(def.proposal.request)).status==='profile_event_ready','saved definition');
        const gym={id:'g',label:'Personal cable gym',active:true,equipment:['cable'],
            stocks:[{id:'stock',label:'Stock',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}}],
            movements:[{exerciseId:id,defaultId:'A',variants:[{id:'A',label:'Personal cable',stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]}]};
        const gq={operationId:'custom-short-gym',expectedWorkspaceRevision:(await store.read()).revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'g'};
        const gr=await controller.reviewGyms(gq);check(gr.status==='gym_registry_review',JSON.stringify(gr));
        check((await controller.saveGyms({request:gq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','saved stock');
        const snapshot=liveCustomExerciseSnapshots(await store.read()).find(x=>x.entry.id===id);
        const preferences={split:'full_body',focus:['biceps'],allowSupersets:false,includeWarmups:false,...(readinessMode?{readinessMode:'off',readinessBudgets:[{dimension:'systemic',hours:24,maximumPoints:60}],readinessMuscleBudgets:[{id:'biceps-direct',muscle:'biceps',kind:'direct',hours:24,maximumMilliSets:7000}]}:{})};
        const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:[...EXERCISES,snapshot.entry],
            equipment:['cable'],allowBodyweight:false,excludedExerciseIds:[],athleteDoseBounds:[{id:'direct.biceps',min:6000,preferred:6000,max:6000,weight:3}],
            phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:2,doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
                visits:[{id:slot,exerciseId:id,dayId:'upper',requiredSets:6,minimumVisitSets:6,maximumSets:6,setupSeconds:500,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
                minimumWorkingSets:6,maximumWorkingSets:6,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]}};
        const created=await controller.reviewPlan({operation:'create_program',expectedWorkspaceRevision:(await store.read()).revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences,construction,calendar:{},recordConstructionRecipe:true});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,4000));
        check((await controller.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'custom-short-plan')).status==='transaction_committed','saved personal program');
        const original=await store.read(),plan=original.plans[0];
        let shortFinished,shortReceipt,retainedSeconds,readinessEvidence;
        for(const [index,day] of [date,readinessMode?'2026-12-02':'2026-12-08'].entries()){
            let sample={timebaseId:'custom-short-'+index,wallMs:Date.parse(day+(readinessMode&&index===1?'T14:00Z':'T15:00Z')),elapsedMs:0};
            const mount=async()=>{
                const session=createTrainingScreenSession(controller,{today:()=>day,clock:()=>sample,newId:()=> 'custom-short-ui-'+(++serial)});
                // Cold active reopen must read the workout-owned selection,
                // not attempt an explicitly forbidden plan-selection command.
                let selected=await session.read();
                if(!selected.selectionLocked&&selected.selectedPlanId!==planId)selected=await session.select(planId);
                check(selected.status==='training_screen_ready'&&selected.selectedPlanId===planId,'selected exact custom plan '+JSON.stringify({status:selected.status,reason:selected.reason,selectedPlanId:selected.selectedPlanId,selectionLocked:selected.selectionLocked}));
                check(!document.getElementById('root'),'isolated fixture owns its root');
                host=document.createElement('div');host.id='root';document.body.append(host);
                applyPresentationTheme(readPresentationTheme(),{storage:{setItem(){}}});
                disposeMotion=installAppMotion(host);disposeLayout=installNoticeLayout(host);root=createRoot(host);
                // Record the exact UI-issued proposals only for refusal probes.
                // The real screen session retains all approval authority.
                const presented={...session,reviewPlanSettings:async request=>{
                    const result=await session.reviewPlanSettings(request);
                    if(result.status==='operation_review')presented.lastSettingsReview=structuredClone(result);
                    return result;
                },reviewStart:async request=>{
                    const result=await session.reviewStart(request);
                    if(result.status==='workout_start_review')presented.lastStartReview=structuredClone(result);
                    return result;
                }};
                root.render(createElement(RewriteTrainingScreen,{session:presented}));
                return presented;
            };
            const mountedSession=await mount();
            if(readinessMode&&index===0){
                // Configure through the public settings route, not a
                // direct workspace edit. Keep the saved thresholds and
                // exact construction; cancellation must be read-only.
                await navigateTrainingPage(document,'Settings');
                (await wait(()=>host.querySelector('[data-settings-directory-key="workout"]:not(:disabled)'),'workout settings')).click();
                const initial=await store.read();
                const selectMode=async()=>{
                    const select=await wait(()=>host.querySelector('[data-readiness-mode-preferences] select:not(:disabled)'),'readiness preference');
                    select.value='review';select.dispatchEvent(new Event('change',{bubbles:true}));
                    await click('Review readiness preference');
                    const proposed=await wait(()=>host.querySelector('[data-workout-permissions-review]'),'readiness mode proposal');
                    check(proposed.textContent.includes('Off → Require acknowledgement when flagged'),'exact mode proposal');
                    check(same(initial,await store.read()),'mode preview read only');
                    return proposed;
                };
                await selectMode();
                const oldFingerprint=mountedSession.lastSettingsReview?.approvalFingerprint;
                check(typeof oldFingerprint==='string','exact cancelled settings fingerprint');
                await click('Cancel review');
                await wait(()=>!host.querySelector('[data-workout-permissions-review]')&&host.querySelector('[data-rewrite-page][aria-busy="false"]'),'cancelled mode proposal');
                const staleSettings=await mountedSession.acceptPlanSettings({accepted:true,fingerprint:oldFingerprint});
                check(staleSettings.reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED','cancelled exact settings refused '+JSON.stringify(staleSettings));
                check(same(initial,await store.read()),'mode cancel immutable');
                const proposal=await selectMode();await capture('custom-readiness-setting',proposal);
                await click('Apply reviewed settings');
                await wait(()=>button('Undo last settings change'),'mode committed');
                const configured=await store.read(),configuredPlan=configured.plans[0];
                check(configuredPlan.preferences.readinessMode==='review'&&same(configuredPlan.preferences,{...initial.plans[0].preferences,readinessMode:'review'}),'exact mode committed');
                check(same(configuredPlan.weeks,initial.plans[0].weeks)&&same(configuredPlan.customCatalogSnapshots,initial.plans[0].customCatalogSnapshots),'unchanged personal program');
                check(configuredPlan.constructionRecipe.inputFingerprint===initial.plans[0].constructionRecipe.inputFingerprint&&configuredPlan.constructionRecipe.executionFingerprint===initial.plans[0].constructionRecipe.executionFingerprint,'unchanged executable recipe');
                await navigateTrainingPage(document,'Home');
                console.log('M3E_MOUNTED_READINESS_PREFERENCES',JSON.stringify({actual:true,publicSettings:true,exactReview:true,readOnly:true,cancel:true,committed:true,recipeUnchanged:true,personalProgramUnchanged:true}));
            }
            const before=await store.read();
            await click('Start workout');
            const duration=await wait(()=>host.querySelector('select[name=sessionDuration]:not(:disabled)'),'duration selector');
            if(index===0){
                const load=await wait(()=>[...host.querySelectorAll('input')].find(e=>e.name===slot&&!e.disabled),'exact calibration');
                load.value='25';duration.value='20';duration.dispatchEvent(new Event('change',{bubbles:true}));
            }
            await click('Review prescribed sets');
            if(readinessMode){
                const panel=await wait(()=>host.querySelector('[data-session-readiness-review]'),'readiness evidence');
                const muscle=panel.querySelector('[data-readiness-muscle="biceps-direct"]');
                check(muscle?.textContent.includes(index===0?'0 recent + 6 planned = 6 combined':'2 recent + 6 planned = 8 combined'),'exact displayed direct workload '+panel.textContent);
                if(index===0){
                    check(!panel.querySelector('[data-readiness-start-acknowledgement]')&&panel.textContent.includes('before time-limit omissions'),'advice without false consent requirement');
                }else{
                    const ack=await wait(()=>host.querySelector('[data-rewrite-page="Home"][aria-busy="false"]')&&panel.querySelector('[data-readiness-start-acknowledgement]:not(:disabled)'),'settled readiness acknowledgement');
                    check(ack&&!ack.checked&&!button('Start reviewed workout'),'unchecked readiness blocks start');
                    check(panel.querySelector('[data-readiness-signal="combined_muscle_workload"]'),'exact combined workload signal');
                    const unapproved=await mountedSession.acceptStart();
                    check(unapproved.reason==='EXACT_SESSION_READINESS_APPROVAL_REQUIRED','screen refuses direct unapproved start '+JSON.stringify(unapproved));
                    check((await mountedSession.acceptStart({readinessAccepted:true,readinessReview:{}})).reason==='EXACT_SESSION_READINESS_APPROVAL_REQUIRED','screen refuses forged review');
                    check(same(before,await store.read()),'readiness refusals immutable');
                    await capture('custom-readiness-review',panel);
                    const cancelledReview=mountedSession.lastStartReview?.request.readiness?.review;
                    check(cancelledReview?.reviewRequired===true,'exact readiness evidence captured');
                    ack.click();await wait(()=>button('Start reviewed workout'),'readiness acknowledged');
                    await click('Cancel workout review');
                    await wait(()=>!host.querySelector('[data-session-readiness-review]')&&host.querySelector('[data-rewrite-page="Home"][aria-busy="false"]'),'readiness preview cancelled');
                    const staleStart=await mountedSession.acceptStart({readinessAccepted:true,readinessReview:cancelledReview});
                    check(staleStart.reason==='WORKOUT_START_REVIEW_REQUIRED','cancel revokes exact start authority '+JSON.stringify(staleStart));
                    check(same(before,await store.read()),'cancelled readiness immutable');
                    await click('Review prescribed sets');
                    const fresh=await wait(()=>host.querySelector('[data-rewrite-page="Home"][aria-busy="false"]')&&host.querySelector('[data-readiness-start-acknowledgement]:not(:disabled)'),'fresh readiness acknowledgement');
                    check(!fresh.checked&&!button('Start reviewed workout'),'fresh consent required after cancellation');
                    fresh.click();
                    await wait(()=>host.querySelector('[data-readiness-start-acknowledgement]:checked:not(:disabled)')&&button('Start reviewed workout'),'fresh consent granted');
                    check(mountedSession.lastStartReview?.request.readiness?.accepted===true,'fresh exact reviewed request');
                    console.log('M3E_MOUNTED_READINESS_REVOCATION',JSON.stringify({actual:true,cancelled:true,staleRefused:true,freshUnchecked:true,freshAccepted:true,immutable:true}));
                }
            }
            await wait(()=>button('Start reviewed workout'),'start review');
            if(index===0){
                const review=await wait(()=>host.querySelector('[data-short-session-review]'),'mounted short review');
                check(review.textContent.includes(name)&&review.textContent.includes('2 / 6 sets')&&review.textContent.includes('4 working sets omitted'),'exact named review '+review.textContent);
                check([...host.querySelectorAll('[data-preview-row]')].filter(r=>r.textContent.includes('Omitted for time')).length===4,'four preview omissions');
                check([...host.querySelectorAll('[data-scheduled-review-explanations] [data-prescription-explanation] > summary')].some(el=>el.textContent.trim()===name),'exact personal prescription explanation name');
                await capture('custom-short-review',review);
            }else check(!host.querySelector('[data-short-session-review]'),'full session default');
            check(same(before,await store.read()),'preview read only');
            await click('Start reviewed workout');await wait(()=>host.querySelector('[data-row-id]'),'mounted actual logger');
            const issued=await store.read(),active=issued.activeWorkout;
            if(readinessMode&&index===1){
                readinessEvidence=active.issuance.readiness;
                check(readinessEvidence?.reviewRequired&&readinessEvidence.historyComplete&&same(readinessEvidence.reviewedWorkoutIds,[shortFinished.workoutId]),'exact issued readiness source');
                check(same(readinessEvidence.muscleWorkload.map(m=>[m.recentMilliSets,m.plannedMilliSets,m.combinedMilliSets]),[[2000,6000,8000]]),'exact issued readiness dose');
                check(same(restoreWorkout(active).state,active),'readiness active replay');
            }
            check(same(active.issuance.exercises[0].customCatalog,snapshot),'exact saved personal snapshot');
            check(active.rows.length===6&&active.rows.every(r=>r.identity.exerciseId===id&&r.identity.equipmentInstanceId==='A'&&r.target.load===25),'exact six registered targets');
            const omitted=active.rows.filter(r=>r.omissionReason==='TIME_LIMIT');
            check(index===0?omitted.length===4&&omitted.every(r=>r.status==='skipped'&&r.actual===null):omitted.length===0,'exact omitted positions');
            if(index===0){
                retainedSeconds=active.issuance.shortSession.estimatedSeconds;
                const omittedRows=[...host.querySelectorAll('[data-row-status="skipped"]')];
                check(omittedRows.length===4&&omittedRows.every(el=>el.textContent.includes('Omitted for time')&&!el.querySelector('form')&&[...el.querySelectorAll('button')].filter(b=>b.textContent==='Undo set').every(b=>b.disabled)),'logger distinguishes time omissions and locks omitted rows');
                check(omittedRows.every((el,i)=>el.hasAttribute('data-time-limit-omission')&&el.textContent.includes('Set '+(i+3))&&
                    el.querySelector('[data-target]')?.textContent.includes('25 lb')&&!el.querySelector('button,input,select,textarea')&&
                    el.getBoundingClientRect().height<=76&&el.scrollWidth<=el.clientWidth+1),'compact immutable omission layout');

                await capture('custom-short-logger',omittedRows[0]);
                unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
                await mount();await wait(()=>host.querySelector('[data-row-id]'),'cold active reopen');
                check(same(issued,await store.read()),'exact cold active state');
            }else await capture('custom-short-full-return',host.querySelector('[data-workout-header]'));
            for(const row of active.rows.filter(r=>r.status==='pending')){
                const rowEl=()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id);
                const form=await wait(()=>rowEl()?.querySelector('form button[type=submit]:not(:disabled)')?.form,'actual row form');
                form.elements.reps.value=String(row.target.reps);form.elements.rir.value=String(row.target.rir);
                sample={...sample,wallMs:sample.wallMs+180000,elapsedMs:sample.elapsedMs+180000};
                form.requestSubmit();await wait(()=>rowEl()?.dataset.rowStatus==='performed','persisted actual');
            }
            await click('Finish workout');await wait(()=>host.querySelector('[data-workout-completion]'),'actual completion');
            const done=await store.read(),finished=done.finishedWorkouts.at(-1),receipt=done.coachingReceipts.at(-1);
            check(same(workoutReceipts(finished).receipts,[receipt])&&same(restoreWorkout(finished).state,finished),'exact replayed receipts');
            check(same(done.plans[0].weeks.map(w=>w.sessions),plan.weeks.map(w=>w.sessions)),'immutable prescription');
            // An initialized empty workspace can omit collections until
            // the first actual workout. Compare the actual predecessor
            // collection rather than absent-vs-empty representation.
            check(same(done.finishedWorkouts.slice(0,-1),before.finishedWorkouts??[]),'immutable finished predecessors');
            check(same(done.coachingReceipts.slice(0,-1),before.coachingReceipts??[]),'immutable receipt predecessors');
            if(index===0){
                shortFinished=finished;shortReceipt=receipt;
                (await wait(()=>host.querySelector('[data-workout-completion-history]:not(:disabled)'),'completion History')).click();
                const card=await wait(()=>host.querySelector('[data-history-workout="'+finished.workoutId+'"]'),'exact completed History');
                const details=card.querySelector('[data-history-recorded-rows]');details.open=true;
                check(details.querySelectorAll('[data-history-row]').length===6&&[...details.querySelectorAll('[data-history-row] h4')].every(e=>e.textContent.includes(name)),'all six named History rows');
                const skipped=[...details.querySelectorAll('[data-history-actual]')].filter(e=>e.textContent==='Omitted for time · no set logged');
                check(skipped.length===4,'four explicit History omissions');await capture('custom-short-history',skipped[0]);
                check(same(done,await store.read()),'History read only');
            }else check(same(done.finishedWorkouts[0],shortFinished)&&same(done.coachingReceipts[0],shortReceipt),'exact retained first workout');
            unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(done,await store.read()),'cold completed workspace exact');
        }
        check(legacy===localStorage.getItem('wpb:v1')&&live===localStorage.getItem('wpb:live'),'original storage untouched');
        if(readinessMode)return {actual:true,readOnly:true,shortAdvice:true,exactSource:true,uncheckedRefused:true,forgedRefused:true,explicitConsent:true,
            recentMilliSets:2000,plannedMilliSets:6000,combinedMilliSets:8000,fullDose:6,heldLoad:25,coldReplay:true,immutable:true};
        return {actual:true,registeredStock:true,namedReview:true,exactOmissions:true,readOnlyPreview:true,coldActive:true,
            actualHistory:true,exactReceipts:true,fullReturn:true,coldCompleted:true,immutable:true,planned:6,retained:2,load:25,retainedSeconds};
    }finally{unmount();store?.close();owner.release();}
}
