// Isolated real Chromium IndexedDB acceptance; no invented actuals.
export async function runBrowserPersonalPrescriptionPilot({composition=null,methodSwitch=false,sequential=null,alternating=false,continuousMethod=false,canonicalReset=false,exerciseRenewal=false}={}){
    if(sequential!==null&&(!['pair-first','method-first'].includes(sequential)||composition!==null||methodSwitch!==true))throw Error('Invalid sequential method pilot options');
    if(alternating&&!sequential)throw Error('Alternating method fixture requires an authoring direction');
    if(continuousMethod&&(methodSwitch!==true||sequential!==null||composition!==null&&!['rest-then-prescription','prescription-then-rest'].includes(composition)))throw Error('Invalid continuous method pilot options');
    if(canonicalReset&&(!continuousMethod||!composition))throw Error('Invalid canonical method reset pilot options');
    if(exerciseRenewal&&(!continuousMethod||canonicalReset||composition!=='rest-then-prescription'))throw Error('Invalid composed renewal fixture');
    const otherSlot='upper:triceps',expectedSets=sequential?(alternating?6:5):3,expectedReceipts=sequential?2:1;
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
        if(globalThis.captureCustomShort)await globalThis.captureCustomShort(continuousMethod?'continuous-method-'+(canonicalReset?'reset-':'')+(composition?composition+'-':'')+name:sequential?(alternating?'alternating-':'')+sequential+'-'+name:methodSwitch?(methodSwitch==='reverse'?'method-reverse-':'method-switch-')+name:composition?composition+'-'+name:name);
    };
    const wait=async(fn,msg)=>{const until=performance.now()+15000;
        while(performance.now()<until){const x=fn();if(x)return x;await new Promise(r=>setTimeout(r,25));}
        throw Error(msg+' '+(host?.innerText??'').slice(-7000));
    };
    const button=title=>[...host.querySelectorAll('button')].find(b=>b.textContent===title&&!b.disabled);
    const click=async title=>(await wait(()=>button(title),title)).click();
    const exactComparison=(proposal,description,before,after)=>{
        const row=[...proposal.querySelectorAll('[data-program-change-comparison]')].find(e=>e.getAttribute('aria-label')===description);
        return row?.querySelector('[data-program-change-metric]')?.textContent===description&&row?.querySelector('[data-program-change-before]')?.textContent===before&&row?.querySelector('[data-program-change-after]')?.textContent===after;
    };
    const focusedReview=proposal=>{
        const main=host.querySelector('[data-program-focused-review]');
        check(main?.contains(proposal)&&main.querySelector('.wpb-root-header h1')?.textContent==='Review changes'&&
            main.querySelector('.wpb-root-back')&&!main.querySelector('[data-program-directory-shortcut]'),'focused Program review header and cancellation');
        const editor=main.querySelector('[data-program-section="week"]');
        check(main.querySelector('[data-program-edit-week]')&&editor&&getComputedStyle(editor).display==='none','Program editor remains mounted but hidden during review');
        const surface=proposal.closest('section.wpb-rewrite-card');
        check(surface&&surface.getBoundingClientRect().height>0&&[...main.children].filter(el=>el.matches('section')&&getComputedStyle(el).display!=='none').length===1,'only the approval surface is visible');
    };
    const unmount=()=>{root?.unmount();disposeLayout?.();disposeMotion?.();host?.remove();root=null;host=null;disposeMotion=null;disposeLayout=null;};
    const id='custom:mounted-personal-prescription',slot='upper:personal-curl',name='Personal cable curl',planId='mounted-personal-prescription';
    try{
        store=await open();check(await store.initializeEmpty({accepted:true}),'initialize isolated workspace');
        controller=createBrowserTrainingController(store);
        const date='2026-12-01',at=Date.parse(date+'T12:00Z');
        const def=await controller.reviewProfileChange({workspaceRevision:(await store.read()).revision,id:'personal-prescription-definition',
            type:'custom_exercise',at,previousEventId:null,value:{exerciseId:id,name,baseExerciseId:'cable_curl',notes:'Exact setup',archived:false}});
        check(def.status==='profile_change_review',JSON.stringify(def));
        check((await controller.saveProfileEvent(def.proposal.request)).status==='profile_event_ready','saved definition');
        const gym={id:'g',label:'Personal cable gym',active:true,equipment:['cable'],
            stocks:[{id:'stock',label:'Stock',inventory:{kind:'exact',unit:'lb',loads:[20,25,30]}}],
            movements:[{exerciseId:id,defaultId:'A',variants:[{id:'A',label:'Personal cable',stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]}]};
        if(sequential)gym.movements.push({exerciseId:'cable_triceps',defaultId:'T',variants:[{id:'T',label:'Triceps station',stockId:'stock',active:true,attachments:['none'],defaultAttachmentId:'none'}]});
        const gq={operationId:'personal-prescription-gym',expectedWorkspaceRevision:(await store.read()).revision,expectedRegistryRevision:0,gyms:[gym],defaultGymId:'g'};
        const gr=await controller.reviewGyms(gq);check(gr.status==='gym_registry_review',JSON.stringify(gr));
        check((await controller.saveGyms({request:gq,review:gr,approval:{accepted:true,fingerprint:gr.approvalFingerprint}})).status==='gym_registry_update_ready','saved stock');
        const snapshot=liveCustomExerciseSnapshots(await store.read()).find(x=>x.entry.id===id);
        const preferences={split:'full_body',focus:['biceps'],allowSupersets:alternating,includeWarmups:false};
        const construction={kind:'explicit',preferences,input:{policyVersion:'explicit-phase-curves-v1',catalog:[...EXERCISES,snapshot.entry],
            equipment:['cable'],allowSupersets:alternating,allowBodyweight:false,excludedExerciseIds:[],athleteDoseBounds:[{id:'direct.biceps',min:3000,preferred:3000,max:3000,weight:3}],
            phases:[{id:'h',phase:'hypertrophy_accumulation',weeks:continuousMethod?5:sequential?3:2,doseCurve:{entryPermille:1000,exitPermille:1000},
                days:[{id:'upper',maximumSeconds:1800,overheadSeconds:60,maxVisits:4,maxBarbellVisits:0}],
                visits:[{id:slot,exerciseId:id,dayId:'upper',requiredSets:3,minimumVisitSets:3,maximumSets:3,setupSeconds:45,activeSeconds:35,restSeconds:90,role:'hypertrophy_isolation'}],
                minimumWorkingSets:3,maximumWorkingSets:3,minimumPreviousSetRatioPermille:0,maximumPreviousSetRatioPermille:null}]}};
        if(sequential){
            const phase=construction.input.phases[0];
            const otherSets=alternating?3:2;
            construction.input.athleteDoseBounds.push({id:'direct.triceps',min:otherSets*1000,preferred:otherSets*1000,max:otherSets*1000,weight:3});
            phase.visits.push({...phase.visits[0],id:otherSlot,exerciseId:'cable_triceps',requiredSets:otherSets,minimumVisitSets:otherSets,maximumSets:otherSets});
            phase.minimumWorkingSets=phase.maximumWorkingSets=expectedSets;
        }
        if(methodSwitch==='reverse'){
            const visit=construction.input.phases[0].visits[0];
            visit.progressionSelection={status:'method_selected',method:'dynamic',source:'manual',reason:'EXPLICIT_METHOD_RETAINED'};
            visit.loadingMode='external_load';
        }
        const {continuousPreset}=await import('./continuous-policy.mjs');
        const created=await controller.reviewPlan({operation:continuousMethod?'create_continuous':'create_program',
            ...(continuousMethod?{configuration:continuousPreset('guided').configuration}:{}),expectedWorkspaceRevision:(await store.read()).revision,
            targetPolicyVersion:'rewrite-v1',newPlanId:planId,preferences,construction,calendar:{},recordConstructionRecipe:true});
        check(created.status==='operation_review',JSON.stringify(created).slice(0,4000));
        check((await controller.acceptPlan(created,{accepted:true,fingerprint:created.approvalFingerprint},'personal-prescription-plan')).status==='transaction_committed','saved personal program');
        const original=await store.read(),plan=original.plans[0];

        let firstFinished,firstReceipt,firstReceipts,previousReceipt,editedSessions,baselineTargets,editedTargets,timerChecks=0,returnTimers=0,resetVerified=false,methodResetVerified=false,pairRevoked=false,pairUndo=false,pairReapply=false,boundaryProtected=false;
        const dates=continuousMethod&&!canonicalReset?[date,'2026-12-08','2026-12-15']:[date,'2026-12-08'];
        if(exerciseRenewal)dates.push('2026-12-22','2026-12-29','2027-01-05');
        let renewalBoundary,renewedSessions,renewalTimers=0;
        for(const [index,day] of dates.entries()){
            let sample={timebaseId:'personal-prescription-'+index,wallMs:Date.parse(day+'T15:00Z'),elapsedMs:0};
            const idle=()=>wait(()=>host.querySelector('[data-rewrite-page][aria-busy="false"]'),'settled screen');
            const mount=async()=>{
                const session=createTrainingScreenSession(controller,{today:()=>day,clock:()=>sample,newId:()=> 'personal-prescription-ui-'+(++serial)});
                let selected=await session.read();
                if(!selected.selectionLocked&&selected.selectedPlanId!==planId)selected=await session.select(planId);
                check(selected.status==='training_screen_ready'&&selected.selectedPlanId===planId,'selected exact personal rest plan');
                check(!document.getElementById('root'),'isolated rest root');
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
            let mountedSession=await mount();
            const startReview=async()=>{
                await click('Start workout');
                await wait(()=>host.querySelector('select[name=sessionDuration]:not(:disabled)'),'full-session equipment');
                if(index===0){
                    for(const slotId of sequential?[slot,otherSlot]:[slot]){
                        const load=await wait(()=>[...host.querySelectorAll('input')].find(e=>e.name===slotId&&!e.disabled),'calibration '+slotId);
                        load.value='25';
                    }
                }
                await click('Review prescribed sets');await wait(()=>button('Start reviewed workout'),'reviewed start');await idle();
                return [...host.querySelectorAll('[data-preview-row]')].map(el=>el.textContent);
            };
            if(index===1){
                const originalBefore=await store.read(),weekId=originalBefore.plans[0].weeks[1].id;let before=originalBefore;
                check(before.plans[0].weeks[0].status==='completed'&&before.plans[0].weeks[1].status==='planned','completed predecessor and editable next week');
                baselineTargets=await startReview();
                const originalIssuedTargets=structuredClone(mountedSession.lastStartReview.rows.map(r=>r.target));
                check(baselineTargets.length===expectedSets&&same(before,await store.read()),'original full-dose preview read only');
                await click('Cancel workout review');await navigateTrainingPage(document,'Program');
                if(continuousMethod){
                    const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'continuous method week picker');
                    picker.value=before.plans[0].weeks.at(-1).id;picker.dispatchEvent(new Event('change',{bubbles:true}));
                    await wait(()=>host.querySelector('[data-personal-prescription-protected]'),'renewal week protected');
                    check(!host.querySelector('[data-personal-method-switch]'),'renewal method control unavailable');boundaryProtected=true;
                    picker.value=weekId;picker.dispatchEvent(new Event('change',{bubbles:true}));
                    await wait(()=>host.querySelector('[data-program-prescription-editor]'),'interior method available');
                }
                const editPair=async()=>{
                    const baseline=await store.read(),oldWeek=baseline.plans[0].weeks[1];
                    const reviewPair=async()=>{
                        const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'sequential week picker');
                        picker.value=weekId;picker.dispatchEvent(new Event('change',{bubbles:true}));
                        const editor=await wait(()=>host.querySelector('[data-exercise-pair-editor]'),'public pair editor');editor.open=true;
                        const select=async(label,value)=>{
                            const el=await wait(()=>[...editor.querySelectorAll('label')].find(e=>e.firstChild?.textContent===label)?.querySelector('select:not(:disabled)'),'pair '+label);
                            el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
                            await wait(()=>el.value===value,'pair selected '+label);
                        };
                        await select('Scope','week');await select('First exercise',slot);await select('Second exercise',otherSlot);
                        if(alternating){
                            await select('Execution','superset');
                            const input=await wait(()=>[...editor.querySelectorAll('label')].find(e=>e.firstChild?.textContent==='Transition seconds')?.querySelector('input'),'pair transition');
                            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'10');
                            input.dispatchEvent(new Event('input',{bubbles:true}));
                            await wait(()=>input.value==='10','10-second transition');
                        }
                        await click('Review pair change');
                        const proposal=await wait(()=>host.querySelector('[data-pair-edit-review]'),'public sequential review');await idle();
                        focusedReview(proposal);
                        const diff=mountedSession.lastSettingsReview.proposal.diff[0];
                        const slotsFor=kind=>[...proposal.querySelectorAll('[data-program-order-list="'+kind+'"] [data-program-order-review-slot]')].map(el=>el.dataset.programOrderReviewSlot);
                        check(same(slotsFor('before'),diff.beforeOrder)&&same(slotsFor('after'),diff.afterOrder),'exact visible before and after slot order');
                        check(proposal.textContent.includes(expectedSets+' sets')&&proposal.textContent.includes('Personal cable curl')&&
                            proposal.textContent.includes('No working sets or exercise prescriptions changed.'),'exact visible unequal sequence');
                        return proposal;
                    };
                    await reviewPair();check(same(baseline,await store.read()),'pair review read only');
                    const fingerprint=mountedSession.lastSettingsReview?.approvalFingerprint;check(typeof fingerprint==='string','exact pair fingerprint');
                    await click('Cancel review');await idle();
                    check((await mountedSession.acceptPlanSettings({accepted:true,fingerprint})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(baseline,await store.read()),'cancelled pair approval refused');pairRevoked=true;
                    const review=await reviewPair();await capture('pair-review',review);
                    await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'pair commit');await idle();
                    const committed=await store.read(),week=committed.plans[0].weeks[1],group=week.sessions[0].executionGroups[0];
                    check(group.kind===(alternating?'superset':'ordered_sequence')&&same(group.optionIds,[slot,otherSlot])&&
                        same(week.sessions[0].exercises.map(e=>[e.slotId,e.sets]),[[slot,3],[otherSlot,alternating?3:2]])&&
                        (alternating?group.schedule?.rounds===3&&group.schedule.transitionSeconds===10&&group.schedule.savedSeconds===240&&week.audit.days[0].seconds===oldWeek.audit.days[0].seconds-240&&week.audit.workingSets===oldWeek.audit.workingSets:same(week.audit,oldWeek.audit)&&group.schedule===null),'exact paired schedule and audit');
                    check(same(committed.coachingReceipts,baseline.coachingReceipts)&&same(committed.finishedWorkouts,baseline.finishedWorkouts)&&
                        same(committed.plans[0].weeks.filter(w=>w.id!==weekId),baseline.plans[0].weeks.filter(w=>w.id!==weekId)),'pair preserves history and other weeks');
                    await click('Undo last settings change');await idle();check(same((await store.read()).plans[0].weeks,baseline.plans[0].weeks),'pair undo');pairUndo=true;
                    await reviewPair();await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'pair reapply');await idle();
                    // A newly reviewed group receives a new ID. Verify the
                    // identical semantic group and unchanged rows, not ID reuse.
                    const reapplied=(await store.read()).plans[0].weeks[1],again=reapplied.sessions[0].executionGroups[0];
                    check(again.kind===group.kind&&same(again.optionIds,group.optionIds)&&same(again.schedule,group.schedule)&&
                        same(reapplied.sessions[0].exercises,week.sessions[0].exercises)&&same(reapplied.audit,week.audit),'pair reapply exact intent');pairReapply=true;
                };
                if(sequential==='pair-first'){await editPair();before=await store.read();}
                let restRevoked=false,restUndo=false,restReapply=false;
                const editRest=async()=>{
                    const baseline=await store.read(),baseWeek=baseline.plans[0].weeks[1],seconds=baseWeek.audit.days[0].seconds;
                    const reviewRest=async()=>{
                        const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'composed week picker');
                        picker.value=weekId;picker.dispatchEvent(new Event('change',{bubbles:true}));
                        const editor=await wait(()=>host.querySelector('[data-program-rest-editor]'),'composed rest editor');editor.open=true;
                        const form=await wait(()=>editor.querySelector('[data-program-rest-slot="'+slot+'"]'),'composed rest form');
                        check(!form.elements.restSeconds.disabled,'composed rest editable');
                        form.elements.restSeconds.value='120';form.requestSubmit();
                        const proposal=await wait(()=>host.querySelector('[data-program-rest-review]'),'composed rest review');await idle();
                        focusedReview(proposal);
                        check(proposal.textContent.includes('Week 2 · '+name)&&exactComparison(proposal,'Rest between sets','90 seconds','120 seconds')&&
                            proposal.textContent.includes('Estimated workout time '+seconds+' → '+(seconds+60)+' seconds; 3 working sets unchanged.'),'exact composed rest review '+proposal.textContent);
                        if(composition==='prescription-then-rest'){
                            const owned=baseWeek.sessions[0].exercises[0];
                            check(proposal.querySelector('[data-retained-personal-prescription]')?.textContent.includes('Your reviewed prescription stays at '+owned.sets+' × '+owned.prescription.reps.join('–')+' · '+owned.prescription.rir+' RIR.'),'exact retained prescription disclosure');
                        }
                        return proposal;
                    };
                    await reviewRest();check(same(baseline,await store.read()),'rest review read only');
                    const fingerprint=mountedSession.lastSettingsReview?.approvalFingerprint;check(typeof fingerprint==='string','exact rest cancelled approval');
                    await click('Cancel review');await idle();
                    check((await mountedSession.acceptPlanSettings({accepted:true,fingerprint})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(baseline,await store.read()),'composed stale rest refused');restRevoked=true;
                    const proposal=await reviewRest();await capture('rest-review',proposal);
                    await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'composed rest commit');await idle();
                    const committed=await store.read(),edited=committed.plans[0].weeks[1],previous=baseWeek.sessions[0].exercises[0];
                    const retained=structuredClone(edited.sessions[0].exercises[0]);retained.prescription.restSeconds=90;delete retained.prescription.restAdjustment;
                    check(same(retained,previous)&&edited.audit.days[0].seconds===seconds+60&&same(edited.protectedSlotIds,baseWeek.protectedSlotIds),'rest-only row and lock retained');
                    check(same(committed.finishedWorkouts,baseline.finishedWorkouts)&&same(committed.coachingReceipts,baseline.coachingReceipts),'rest predecessors protected');
                    await click('Undo last settings change');await idle();
                    check(same((await store.read()).plans[0].weeks,baseline.plans[0].weeks),'composed rest undo');restUndo=true;
                    await reviewRest();await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'composed rest reapply');await idle();
                    check(same((await store.read()).plans[0].weeks,committed.plans[0].weeks),'composed rest reapply exact');restReapply=true;
                };
                if(composition==='rest-then-prescription'){await editRest();before=await store.read();}
                const oldRow=before.plans[0].weeks[1].sessions[0].exercises[0],prior=oldRow.prescription;
                const reps=methodSwitch?[...prior.reps]:[Math.min(prior.reps[0]+1,prior.reps[1]),prior.reps[1]],rir=methodSwitch?prior.rir:prior.rir<5?prior.rir+1:4;
                const method=methodSwitch?(prior.progressionMethod==='double'?'dynamic':'double'):prior.progressionMethod;
                const reviewPrescription=async()=>{
                    const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'program week picker');
                    picker.value=weekId;picker.dispatchEvent(new Event('change',{bubbles:true}));
                    const editor=await wait(()=>host.querySelector('[data-program-prescription-editor]'),'prescription editor');editor.open=true;
                    const form=await wait(()=>editor.querySelector('[data-program-prescription-slot="'+slot+'"]'),'personal prescription form');
                    check(form.textContent.includes(name)&&!form.elements?.method,'named personal editor retains method');
                    if(methodSwitch){
                        if(methodSwitch==='reverse'||sequential==='pair-first'||continuousMethod)check(!form.querySelector('[name=sets]'),'protected method exposes no dose editor');
                        const control=await wait(()=>form.querySelector('[data-personal-method-switch]:not(:disabled)'),'public method switch');control.click();
                    }else{
                        form.elements.sets.value='3';form.elements.repMin.value=String(reps[0]);form.elements.repMax.value=String(reps[1]);form.elements.rir.value=String(rir);
                        form.requestSubmit();
                    }
                    const proposal=await wait(()=>host.querySelector('[data-program-prescription-review]'),'personal prescription proposal');await idle();
                    focusedReview(proposal);
                    check(proposal.textContent.includes('Week 2 · '+name)&&
                        exactComparison(proposal,'Sets, reps and effort','3 × '+prior.reps.join('–')+' · '+prior.rir+' RIR','3 × '+reps.join('–')+' · '+rir+' RIR')&&
                        proposal.textContent.includes('Weight progression continues from your recorded workouts.'),'exact visible prescription proposal '+proposal.textContent);
                    if(methodSwitch){const methodReview=proposal.querySelector('[data-reviewed-progression-method]');
                        check(methodReview?.textContent.includes('Double')&&methodReview.textContent.includes('Dynamic'),'explicit method boundary disclosure');}
                    if(alternating&&sequential==='pair-first'){
                        const detail=proposal.querySelector('[data-retained-alternating-method]');
                        check(detail?.textContent.includes('3 alternating rounds')&&detail.textContent.includes('10-second transition')&&detail.textContent.includes('240 seconds'),'exact retained alternating disclosure');
                    }
                    if(continuousMethod)check(proposal.querySelector('[data-continuous-week-method-review]')?.textContent.includes('Coach renewal keep their original progression method'),'explicit continuous renewal disclosure');
                    if(composition==='rest-then-prescription')
                        check(proposal.querySelector('[data-retained-personal-rest]')?.textContent==='Your reviewed rest stays at 120 seconds.','exact retained rest disclosure');
                    return proposal;
                };
                await reviewPrescription();check(same(before,await store.read()),'prescription review read only');
                const cancelledFingerprint=mountedSession.lastSettingsReview?.approvalFingerprint;
                check(typeof cancelledFingerprint==='string','exact cancelled prescription fingerprint');
                (await wait(()=>host.querySelector('[data-program-focused-review] .wpb-root-back'),'focused review Back')).click();await idle();
                check(!host.querySelector('[data-program-focused-review]')&&!host.querySelector('[data-program-prescription-review]')&&same(before,await store.read()),'prescription back cancels without writing');
                const stale=await mountedSession.acceptPlanSettings({accepted:true,fingerprint:cancelledFingerprint});
                check(stale.reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(before,await store.read()),'cancelled exact prescription refused');
                const proposal=await reviewPrescription();await capture('personal-prescription-review',proposal);
                await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'prescription commit');await idle();
                const committed=await store.read(),row=committed.plans[0].weeks[1].sessions[0].exercises[0];
                check(row.sets===3&&same(row.prescription.reps,reps)&&row.prescription.rir===rir&&row.prescription.progressionMethod===method&&row.userOwned===true&&(!methodSwitch||row.reviewedPrescription.method===method),'durable reviewed prescription');
                check(same(committed.plans[0].weeks[0],before.plans[0].weeks[0])&&same(committed.plans[0].weeks[1].audit,before.plans[0].weeks[1].audit),'completed week and dose audit protected');
                check(same(committed.finishedWorkouts,before.finishedWorkouts)&&same(committed.coachingReceipts,before.coachingReceipts),'prescription commit preserves history');
                if(continuousMethod){
                    const a=before.plans[0],b=committed.plans[0];
                    check(same(a.continuous,b.continuous)&&same(a.weeks.filter(w=>w.id!==weekId),b.weeks.filter(w=>w.id!==weekId))&&
                        same(a.weeks[1].protectedSlotIds,b.weeks[1].protectedSlotIds)&&same(a.weeks[1].exerciseSwapSelections,b.weeks[1].exerciseSwapSelections),'continuous identity lock, permissions and renewal unchanged');
                }
                await click('Undo last settings change');await idle();
                const undone=await store.read();
                check(same(undone.plans[0].weeks,before.plans[0].weeks)&&same(undone.plans[0].customCatalogSnapshots,before.plans[0].customCatalogSnapshots),'exact prescription undo');
                check(same(undone.finishedWorkouts,before.finishedWorkouts)&&same(undone.coachingReceipts,before.coachingReceipts),'prescription undo preserves history');
                await reviewPrescription();await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'prescription reapply');await idle();
                let reapplied=await store.read();check(same(reapplied.plans[0].weeks,committed.plans[0].weeks),'exact prescription reapply');
                if(composition==='prescription-then-rest'){await editRest();reapplied=await store.read();}
                if(sequential==='method-first'){await editPair();reapplied=await store.read();}
                if(composition){const week=reapplied.plans[0].weeks[1],row=week.sessions[0].exercises[0];
                    check(restRevoked&&restUndo&&restReapply&&row.prescription.restSeconds===120&&same(row.prescription.reps,reps)&&row.prescription.rir===rir&&row.prescription.progressionMethod===(continuousMethod?method:prior.progressionMethod)&&week.protectedSlotIds.includes(slot)&&week.audit.days[0].seconds-originalBefore.plans[0].weeks[1].audit.days[0].seconds===60,'exact composed row and audited timing');
                    check(same(reapplied.finishedWorkouts,originalBefore.finishedWorkouts)&&same(reapplied.coachingReceipts,originalBefore.coachingReceipts)&&same(reapplied.plans[0].customCatalogSnapshots,originalBefore.plans[0].customCatalogSnapshots),'composed immutable predecessors and catalog');}
                if(composition){
                    // Use the real dedicated reset control; do not synthesize
                    // a settings call or remove the authored prescription lock.
                    const baseline=reapplied,week=baseline.plans[0].weeks[1],row=week.sessions[0].exercises[0];
                    const reviewReset=async()=>{
                        const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'reset week picker');
                        picker.value=weekId;picker.dispatchEvent(new Event('change',{bubbles:true}));
                        const editor=await wait(()=>host.querySelector('[data-program-rest-editor]'),'reset rest editor');editor.open=true;
                        const form=await wait(()=>editor.querySelector('[data-program-rest-slot="'+slot+'"]'),'reset personal form');
                        const reset=await wait(()=>form.querySelector('[data-program-rest-reset]:not(:disabled)'),'actual reference-rest reset control');
                        reset.click();const proposal=await wait(()=>host.querySelector('[data-program-rest-review]'),'reset rest review');await idle();
                        check(exactComparison(proposal,'Rest between sets','120 seconds','90 seconds')&&proposal.querySelector('[data-retained-personal-prescription]')?.textContent.includes('Your reviewed prescription stays at '+row.sets+' × '+row.prescription.reps.join('–')+' · '+row.prescription.rir+' RIR.'),'exact reset review and retained prescription');
                        return proposal;
                    };
                    await reviewReset();check(same(baseline,await store.read()),'reset preview read only');
                    const fingerprint=mountedSession.lastSettingsReview?.approvalFingerprint;check(typeof fingerprint==='string','actual reset fingerprint');
                    await click('Cancel review');await idle();
                    check((await mountedSession.acceptPlanSettings({accepted:true,fingerprint})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(baseline,await store.read()),'reset cancelled approval refused');
                    const review=await reviewReset();await capture('rest-reset-review',review);
                    await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'reset committed');await idle();
                    const reset=await store.read(),resetWeek=reset.plans[0].weeks[1],expected=structuredClone(row);
                    expected.prescription.restSeconds=90;delete expected.prescription.restAdjustment;
                    check(same(resetWeek.sessions[0].exercises[0],expected)&&same(resetWeek.protectedSlotIds,week.protectedSlotIds)&&resetWeek.audit.days[0].seconds===week.audit.days[0].seconds-60,'exact reset row lock and duration');
                    check(same(reset.finishedWorkouts,baseline.finishedWorkouts)&&same(reset.coachingReceipts,baseline.coachingReceipts),'reset predecessors untouched');
                    await click('Undo last settings change');await idle();
                    reapplied=await store.read();
                    check(same(reapplied.plans[0].weeks,baseline.plans[0].weeks)&&same(reapplied.coachingReceipts,baseline.coachingReceipts),'exact reset undo before actual 120-second session');
                    resetVerified=true;
                    if(!continuousMethod)console.log('M3E_MOUNTED_PERSONAL_REST_RESET_REVIEW',JSON.stringify({direction:composition,publicControl:true,review:true,staleRefused:true,commit:true,exactRow:true,lockRetained:true,durationRestored:true,undo:true,immutable:true}));
                }
                if(canonicalReset){
                    const baseline=reapplied,week=baseline.plans[0].weeks[1],row=week.sessions[0].exercises[0];
                    const reviewMethodReset=async()=>{
                        const picker=await wait(()=>host.querySelector('[data-program-edit-week]:not(:disabled)'),'method reset week');
                        picker.value=weekId;picker.dispatchEvent(new Event('change',{bubbles:true}));
                        const editor=await wait(()=>host.querySelector('[data-program-prescription-editor]'),'method reset editor');editor.open=true;
                        const form=await wait(()=>editor.querySelector('[data-program-prescription-slot="'+slot+'"]'),'method reset personal row');
                        check(!form.querySelector('[name=sets]'),'reset does not expose dose editor');
                        (await wait(()=>form.querySelector('[data-personal-method-reset]:not(:disabled)'),'actual method reset control')).click();
                        const review=await wait(()=>host.querySelector('[data-program-prescription-review]'),'actual method reset proposal');await idle();
                        check(review.querySelector('[data-canonical-method-reset-review]')?.textContent.includes('programmed rest stay unchanged')&&
                            review.querySelector('[data-retained-personal-rest]')?.textContent==='Your reviewed rest stays at 120 seconds.'&&
                            review.querySelector('[data-reviewed-progression-method]')?.textContent.includes('Dynamic')&&
                            review.querySelector('[data-reviewed-progression-method]')?.textContent.includes('Double'),'exact canonical method reset disclosure');
                        return review;
                    };
                    await reviewMethodReset();check(same(baseline,await store.read()),'method reset review read only');
                    const fp=mountedSession.lastSettingsReview?.approvalFingerprint;check(typeof fp==='string','exact method reset fingerprint');
                    await click('Cancel review');await idle();
                    check((await mountedSession.acceptPlanSettings({accepted:true,fingerprint:fp})).reason==='EXACT_PLAN_SETTINGS_APPROVAL_REQUIRED'&&same(baseline,await store.read()),'cancelled method reset authority refused');
                    const proposal=await reviewMethodReset();await capture('method-reset-review',proposal);
                    await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'method reset committed');await idle();
                    const reset=await store.read(),resetWeek=reset.plans[0].weeks[1],expected=structuredClone(originalBefore.plans[0].weeks[1].sessions[0].exercises[0]);
                    expected.prescription.restSeconds=120;expected.prescription.restAdjustment=structuredClone(row.prescription.restAdjustment);
                    check(same(resetWeek.sessions[0].exercises[0],expected)&&same(resetWeek.audit,week.audit)&&
                        same(resetWeek.protectedSlotIds,week.protectedSlotIds)&&same(resetWeek.exerciseSwapSelections,week.exerciseSwapSelections),'exact canonical row with retained rest and lock');
                    check(same(reset.plans[0].continuous,baseline.plans[0].continuous)&&same(reset.plans[0].weeks.filter(w=>w.id!==weekId),baseline.plans[0].weeks.filter(w=>w.id!==weekId))&&
                        same(reset.finishedWorkouts,baseline.finishedWorkouts)&&same(reset.coachingReceipts,baseline.coachingReceipts),'method reset history and renewal immutable');
                    await click('Undo last settings change');await idle();
                    check(same((await store.read()).plans[0].weeks,baseline.plans[0].weeks),'method reset undo');
                    await reviewMethodReset();await click('Apply reviewed settings');await wait(()=>button('Undo last settings change'),'method reset reapply');await idle();
                    reapplied=await store.read();check(same(reapplied.plans[0].weeks,reset.plans[0].weeks),'exact method reset reapply');
                    methodResetVerified=true;
                }
                const {restoreSavedConstruction,reviewPlanOperation}=await import('./plan-operations.mjs');
                const saved=await restoreSavedConstruction(reapplied.plans[0],EXERCISES);check(saved.status==='saved_construction_ready','exact edited recipe');
                for(const operation of ['optimize','refresh']){
                    const recon=await reviewPlanOperation(reapplied,{operation,expectedWorkspaceRevision:reapplied.revision,sourcePlanId:planId,
                        expectedPlanRevision:reapplied.plans[0].revision,targetPolicyVersion:plan.policyVersion,scopeWeekIds:[weekId],construction:saved.construction,recordConstructionRecipe:true});
                    check(recon.status==='operation_unchanged',operation+' exact no-op '+JSON.stringify(recon));
                }
                editedSessions=reapplied.plans[0].weeks.map(w=>w.sessions);editedTargets={reps,rir,method:canonicalReset?prior.progressionMethod:method};
                unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
                check(same(reapplied,await store.read()),'cold edited prescription');
                mountedSession=await mount();await startReview();
                const next=mountedSession.lastStartReview;
                const personalReview=sequential?next?.reviews.find(r=>r.slotId===slot):next?.reviews[0];
                check(personalReview?.referenceId===firstReceipt.receiptId,'exact first receipt progression reference '+JSON.stringify(next?.reviews));
                if(sequential)for(const receipt of firstReceipts)check(next.reviews.find(r=>r.slotId===receipt.identity.slotId)?.referenceId===receipt.receiptId,'independent prior reference');
                const personalRows=sequential?next.rows.filter(r=>r.identity?.slotId===slot||r.slotId===slot):next.rows;
                check(next.rows.length===expectedSets&&personalRows.length===3&&personalRows.every(r=>r.target.rir===rir&&r.target.reps>=reps[0]&&r.target.reps<=reps[1]&&[20,25,30].includes(r.target.load)),'exact new issued targets');
                if(canonicalReset)check(same(personalRows.map(r=>r.target),originalIssuedTargets.map(t=>({...t,restSeconds:120}))),'canonical reset equals original verified-history issuance except reviewed rest');
                else if(methodSwitch)check(personalReview.reason==='CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD'&&personalRows.every(r=>r.target.load===(methodSwitch==='reverse'?20:25)&&r.target.reps===reps[0]),'exact method boundary hold');
                await capture('personal-prescription-start',host.querySelector('[data-preview-row]'));
            }else{
                if(continuousMethod&&index===2){
                    const state=await store.read(),current=state.plans[0],week=current.weeks[2];
                    const {restoreSavedConstruction,reviewPlanOperation}=await import('./plan-operations.mjs');
                    const saved=await restoreSavedConstruction(current,EXERCISES);check(saved.status==='saved_construction_ready','exact canonical return recipe');
                    for(const operation of ['optimize','refresh']){
                        const recon=await reviewPlanOperation(state,{operation,expectedWorkspaceRevision:state.revision,sourcePlanId:planId,
                            expectedPlanRevision:current.revision,targetPolicyVersion:current.policyVersion,scopeWeekIds:[week.id],construction:saved.construction,recordConstructionRecipe:true});
                        check(recon.status==='operation_unchanged',operation+' canonical return '+JSON.stringify(recon));
                    }
                    await startReview();
                    const next=mountedSession.lastStartReview,canonical=plan.weeks[2].sessions[0].exercises[0].prescription;
                    check(canonical.progressionMethod==='double'&&next.reviews[0].referenceId===previousReceipt.receiptId&&
                        next.reviews[0].reason==='CHANGED_PRESCRIPTION_CONSERVATIVE_HOLD'&&next.rows.length===3&&
                        next.rows.every(r=>r.target.load===25&&r.target.reps===canonical.reps[0]&&r.target.rir===canonical.rir),
                        'exact canonical return target and actual prior reference '+JSON.stringify({reviews:next.reviews,rows:next.rows.map(r=>r.target),canonical}));
                    await capture('return-start',host.querySelector('[data-preview-row]'));
                }else{
                    if(exerciseRenewal&&index===5){
                        renewalBoundary=await store.read();
                        check(renewalBoundary.plans[0].weeks.every(w=>w.status==='completed')&&renewalBoundary.finishedWorkouts.length===5,'five real completed weeks');
                        await navigateTrainingPage(document,'Program');await click('Open coaching workspace');
                        await wait(()=>host.querySelector('[data-coach-workspace]'),'Coach renewal workspace');
                        await click('Review next training block');await wait(()=>host.querySelector('[data-settings-review]'),'maintenance proposal');
                        check(same(renewalBoundary,await store.read()),'renewal review is read only');
                        await click('Cancel review');await wait(()=>!host.querySelector('[data-settings-review]'),'cancel maintenance review');
                        check(same(renewalBoundary,await store.read()),'cancel preserves completed block');
                        await click('Review next training block');await wait(()=>host.querySelector('[data-settings-review]'),'second maintenance proposal');
                        await capture('renewal-review',host.querySelector('[data-settings-review]'));
                        await click('Apply reviewed plan');await wait(()=>!host.querySelector('[data-settings-review]'),'commit reviewed renewal');await idle();
                        const after=await store.read(),renewed=after.plans[0],exit=renewalBoundary.plans[0].weeks.at(-1),next=renewed.weeks.at(-1);
                        check(renewed.weeks.length===6&&same(renewed.weeks.slice(0,5),renewalBoundary.plans[0].weeks)&&same(next.sessions,exit.sessions),'canonical renewal and immutable historical customization');
                        check(same(after.coachingReceipts,renewalBoundary.coachingReceipts)&&same(after.finishedWorkouts,renewalBoundary.finishedWorkouts)&&same(renewed.customCatalogSnapshots,plan.customCatalogSnapshots)&&same(renewed.continuous,plan.continuous),'reviewed renewal preserves receipts, catalog and permissions');
                        renewedSessions=renewed.weeks.map(w=>w.sessions);
                        for(const operation of ['optimize','refresh']){
                            const recon=await mountedSession.reviewReconstruction({workspaceRevision:after.revision,operation,fromWeekId:next.id});
                            check(recon.status==='operation_unchanged'&&same(after,await store.read()),'renewed '+operation+' exact no-op');
                        }
                        await navigateTrainingPage(document,'Home');await idle();
                    }
                    await startReview();
                    if(exerciseRenewal&&index>=3)check(mountedSession.lastStartReview.reviews[0].referenceId===previousReceipt.receiptId,'latest canonical predecessor');
                }
            }
            const predecessor=await store.read();
            await click('Start reviewed workout');await wait(()=>host.querySelector('[data-row-id]'),'actual rest logger');await idle();
            const issued=await store.read(),active=issued.activeWorkout,restSeconds=index===1&&composition?120:90;
            check(active.rows.length===expectedSets&&active.rows.every(row=>row.kind==='working'&&row.status==='pending'&&row.issuedTarget.restSeconds===restSeconds&&(row.identity.exerciseId===id||sequential&&row.identity.exerciseId==='cable_triceps')),'exact issued rest and working sets');
            if(sequential&&index===1)check(same(active.executionGroups[0].rowIds.map(id=>active.rows.find(r=>r.id===id).identity.slotId),alternating?[slot,otherSlot,slot,otherSlot,slot,otherSlot]:[slot,slot,slot,otherSlot,otherSlot]),'exact actual pair order');
            check(same(active.issuance.exercises.find(e=>e.identity.slotId===slot).customCatalog,snapshot),'exact issued personal definition');
            if(index===1){const context=active.issuance.exercises.find(e=>e.identity.slotId===slot).progressionContext;check(same(context.reps,editedTargets.reps)&&context.rir===editedTargets.rir&&context.method===editedTargets.method,'exact durable new progression context');}
            if(continuousMethod&&index>=2){const context=active.issuance.exercises[0].progressionContext,canonical=(renewedSessions??editedSessions)[index][0].exercises[0].prescription;
                check(context.method==='double'&&same(context.reps,canonical.reps)&&context.rir===canonical.rir,'exact durable canonical return context');}
            const executionRows=alternating&&index===1?active.executionGroups[0].rowIds.map(id=>active.rows.find(r=>r.id===id)):active.rows;
            for(const [position,row] of executionRows.entries()){
                if(alternating){const selected=host.querySelector('[data-selected-workout-slot]')?.dataset.selectedWorkoutSlot;
                    if(selected!==row.identity.slotId){const rail=await wait(()=>host.querySelectorAll('[aria-label="Workout exercises"] button')[[slot,otherSlot].indexOf(row.identity.slotId)],'pair exercise rail');rail.click();}}
                const rowEl=()=>[...host.querySelectorAll('[data-row-id]')].find(e=>e.dataset.rowId===row.id);
                const form=await wait(()=>rowEl()?.querySelector('form button[type=submit]:not(:disabled)')?.form,'actual rest row form');
                if(index===0&&methodSwitch==='reverse')form.elements.load.value=String([25,20,25][position]);
                form.elements.reps.value=String(row.target.reps);form.elements.rir.value=String(row.target.rir);
                // Model the actual elapsed interval between completed sets:
                // 10s transition + 35s work, then 45s recovery + 35s work.
                // The runtime timer uses these actual timestamps, not plan estimates.
                const elapsed=alternating&&index===1&&position>0?(position%2===1?45000:80000):180000;
                sample={...sample,wallMs:sample.wallMs+elapsed,elapsedMs:sample.elapsedMs+elapsed};
                form.requestSubmit();await wait(()=>rowEl()?.dataset.rowStatus==='performed','performed rest row');await idle();
                const saved=await store.read();
                if(alternating&&index===1&&position<executionRows.length-1){
                    const timer=saved.activeWorkout.timer,group=active.executionGroups[0];
                    check(timer?.executionGroupId===group.id&&timer.nextRowId===executionRows[position+1].id,'exact alternating timer target');
                    check(timer.deadline-timer.startedAt===(position%2===0?group.schedule.transitionSeconds:group.schedule.waitSeconds+group.schedule.transitionSeconds)*1000,'exact alternating timer interval');
                    timerChecks++;
                }else if(!(alternating&&index===1)&&(sequential?active.rows.slice(position+1).some(r=>r.identity.slotId===row.identity.slotId):position<2)){
                    check(saved.activeWorkout.timer.deadline-saved.activeWorkout.timer.startedAt===restSeconds*1000,'exact actual timer');
                    if(index===1)timerChecks++;
                    if(continuousMethod&&index===2)returnTimers++;
                    if(exerciseRenewal&&index===5)renewalTimers++;
                }
                if((index===1||continuousMethod&&index===2)&&position===0){
                    await capture(index===2?'return-logger':'personal-prescription-logger',rowEl());
                    unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
                    await mount();await wait(()=>host.querySelector('[data-row-id]'),'cold actual timer');
                    check(same(saved,await store.read()),'cold timer and actual replay');
                }
            }
            await click('Finish workout');await wait(()=>host.querySelector('[data-workout-completion]'),'actual rest completion');await idle();
            const done=await store.read(),finished=done.finishedWorkouts.at(-1),receipts=done.coachingReceipts.slice(-expectedReceipts),receipt=receipts.find(r=>r.identity.slotId===slot);
            check(same(workoutReceipts(finished).receipts,receipts)&&same(restoreWorkout(finished).state,finished),'exact completed rest receipts');
            check(same(done.finishedWorkouts.slice(0,-1),predecessor.finishedWorkouts??[])&&same(done.coachingReceipts.slice(0,-expectedReceipts),predecessor.coachingReceipts??[]),'immutable rest predecessors');
            check(same(done.plans[0].weeks.map(w=>w.sessions),index===0?plan.weeks.map(w=>w.sessions):(renewedSessions??editedSessions)),'exact reviewed prescriptions retained');
            if(index===0){firstFinished=finished;firstReceipt=receipt;firstReceipts=receipts;if(methodSwitch==='reverse')check(same(receipt.sets.map(s=>s.load),[25,20,25]),'actual unequal positional source');}
            else{
                check(same(done.finishedWorkouts[0],firstFinished)&&same(done.coachingReceipts.slice(0,expectedReceipts),firstReceipts),'first workout immutable');
                (await wait(()=>host.querySelector('[data-workout-completion-history]:not(:disabled)'),'completion History')).click();
                const card=await wait(()=>host.querySelector('[data-history-workout="'+finished.workoutId+'"]'),'actual edited History');
                const details=card.querySelector('[data-history-recorded-rows]');details.open=true;
                check(details.querySelectorAll('[data-history-row]').length===expectedSets,'actual three History rows');
                if(index<3||index===5)await capture(index===5?'renewal-history':index===2?'return-history':'personal-prescription-history',details);
                check(same(done,await store.read()),'History read only');
            }
            previousReceipt=receipt;
            if(continuousMethod&&index<4)check(same(done.plans[0].continuous,plan.continuous)&&same(done.plans[0].weeks.at(-1),plan.weeks.at(-1)),'unchanged renewal week and permission state');
            unmount();store.close();store=await open();controller=createBrowserTrainingController(store);
            check(same(done,await store.read()),'cold completed rest workspace');
        }
        check(timerChecks===(sequential?(alternating?5:3):2)&&legacy===localStorage.getItem('wpb:v1')&&live===localStorage.getItem('wpb:live'),'exact timer and original storage untouched');
        if(continuousMethod){
            if(exerciseRenewal){
                const final=await store.read(),working=final.finishedWorkouts.flatMap(w=>w.rows.filter(r=>r.kind==='working'));
                check(working.length===18&&working.every(r=>r.status==='performed')&&renewalTimers===2&&final.coachingReceipts.length===6&&final.finishedWorkouts.length===6,'six workouts and receipts with exact renewed timers');
                check(same(final.plans[0].weeks.slice(0,5),renewalBoundary.plans[0].weeks)&&same(final.finishedWorkouts.slice(0,5),renewalBoundary.finishedWorkouts)&&same(final.coachingReceipts.slice(0,5),renewalBoundary.coachingReceipts),'historical block and actuals survive cold reopen');
                await globalThis.reportComposedRenewal({workouts:6,sets:working.length,receipts:6,cancel:true,commit:true,canonicalNext:true,optimize:true,refresh:true,priorReference:true,exactTimers:2,coldReplay:true,immutable:true});
            }
            if(canonicalReset){
                check(boundaryProtected&&methodResetVerified&&resetVerified&&timerChecks===2,'both independent reset controls and exact timers');
                return {direction:composition,actual:true,workouts:2,sets:6,receipts:2,publicMethodReset:true,staleRefused:true,
                    undo:true,reapply:true,canonicalMethod:true,exactRest:120,exactDose:true,identityLock:true,referenceIssuance:true,
                    priorReference:true,renewalUnchanged:true,permissionsUnchanged:true,boundaryProtected:true,optimize:true,refresh:true,
                    exactTimers:2,history:true,coldReplay:true,immutable:true};
            }
            check(boundaryProtected&&returnTimers===2,'boundary protected and exact return timers');
            if(composition){
                check(resetVerified,'actual separate rest reset verified');
                return {direction:composition,actual:true,workouts:3,sets:9,receipts:3,publicRest:true,publicMethod:true,
                    staleRefused:true,undo:true,reapply:true,exactDose:true,exactCatalog:true,identityLock:true,renewalUnchanged:true,
                    permissionsUnchanged:true,boundaryProtected:true,heldLoad:25,priorReferences:2,optimize:true,refresh:true,
                    exactTimers:4,addedSeconds:60,reset:true,canonicalReturn:true,history:true,coldReplay:true,immutable:true};
            }
            return {actual:true,workouts:3,sets:9,receipts:3,publicReview:true,staleRefused:true,undo:true,reapply:true,
                exactDose:true,exactCatalog:true,identityLock:true,renewalUnchanged:true,permissionsUnchanged:true,boundaryProtected:true,
                heldLoad:25,priorReferences:2,optimize:true,refresh:true,exactTimers:4,canonicalReturn:true,history:true,coldReplay:true,immutable:true};
        }
        if(sequential){
            check(pairRevoked&&pairUndo&&pairReapply,'actual pair cancellation, undo and reapply');
            if(alternating)return {direction:sequential,actual:true,workouts:2,sets:12,receipts:4,publicPair:true,publicMethod:true,retainedDisclosure:sequential==='pair-first',staleRefused:true,
                undo:true,reapply:true,exactEqualSets:true,exactOrder:true,exactDose:true,exactCatalog:true,heldLoad:25,
                priorReferences:2,optimize:true,refresh:true,exactTimers:5,history:true,coldReplay:true,immutable:true};
            return {direction:sequential,actual:true,workouts:2,sets:10,receipts:4,publicPair:true,publicMethod:true,staleRefused:true,
                undo:true,reapply:true,exactUnequalSets:true,exactOrder:true,exactDose:true,exactCatalog:true,heldLoad:25,
                priorReferences:2,optimize:true,refresh:true,exactTimers:3,history:true,coldReplay:true,immutable:true};
        }
        if(methodSwitch)return {actual:true,workouts:2,sets:6,receipts:2,publicReview:true,staleRefused:true,undo:true,reapply:true,exactDose:true,exactCatalog:true,conservativeHold:true,priorReference:true,optimize:true,refresh:true,exactTimers:2,history:true,coldReplay:true,immutable:true};
        if(composition)return {direction:composition,actual:true,workouts:2,sets:6,receipts:2,priorReference:true,exactCatalog:true,methodRetained:true,exactTargets:true,restSeconds:120,addedSeconds:60,exactTimers:2,publicReviews:true,staleRefused:true,undo:true,reapply:true,optimize:true,refresh:true,history:true,coldReplay:true,immutable:true};
        return {actual:true,publicReview:true,cancel:true,staleRefused:true,commit:true,undo:true,reapply:true,recipe:true,sets:3,unchangedAudit:true,optimize:true,refresh:true,progressionReference:true,exactTargets:true,exactReceipts:true,coldReplay:true,immutable:true};
    }finally{unmount();store?.close();owner.release();}
}
